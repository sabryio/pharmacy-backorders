import { invoke } from "@tauri-apps/api/core";
import { ChannelStream } from "./channel-stream";

const UNSUBSCRIBE_COMMAND = "plugin:stream-hub|unsubscribe";

interface StreamSubscription {
  id: number;
}

export type TauriInvoke = typeof invoke;

export interface TauriStreamOptions {
  /** Rust command that registers the channel and sends the first value. */
  subscribeCommand: string;
  /** Extra arguments for the subscribe command, without the channel. */
  args?: Record<string, unknown>;
  /** Name of the channel parameter in the subscribe command. */
  channelArg?: string;
  /** Replaces Tauri invoke, for tests or custom transports. */
  invoke?: TauriInvoke;
  signal?: AbortSignal;
  onSubscribeError?: (error: unknown) => never;
}

/**
 * Opens a Tauri channel stream as an async iterable.
 *
 * Rust pushes values through the channel while this generator yields them.
 * Closing the generator or aborting the signal closes the channel and removes
 * the Rust subscription through the stream hub plugin.
 */
export async function* watchTauriStream<T>(
  options: TauriStreamOptions,
): AsyncGenerator<T> {
  if (options.signal?.aborted) return;

  const call = options.invoke ?? invoke;
  const stream = new ChannelStream<T>();
  let subscription: StreamSubscription | null = null;
  const closeStream = () => stream.close();
  options.signal?.addEventListener("abort", closeStream, { once: true });

  try {
    try {
      subscription = await call<StreamSubscription>(options.subscribeCommand, {
        ...options.args,
        [options.channelArg ?? "onEvent"]: stream.channel,
      });
    } catch (error) {
      if (options.onSubscribeError) options.onSubscribeError(error);
      throw error;
    }
    for await (const value of stream) {
      if (options.signal?.aborted) break;
      yield value;
    }
  } finally {
    options.signal?.removeEventListener("abort", closeStream);
    stream.close();
    if (subscription) {
      const id = subscription.id;
      subscription = null;
      await call(UNSUBSCRIBE_COMMAND, { input: { id } }).catch(
        () => undefined,
      );
    }
  }
}
