import { invoke } from "@tauri-apps/api/core";
import {
  createORPCErrorFromJson,
  type ClientContext,
  type ClientLink,
  type ClientOptions,
} from "@orpc/client";
import { watchTauriStream, type TauriInvoke } from "tauri-stream-client";
import { z } from "zod";

export interface TauriStreamRoute {
  /** Rust command that accepts the channel. Defaults to the procedure name. */
  command?: string;
  /** Channel parameter name in the Rust command. Defaults to `onEvent`. */
  channelArg?: string;
}

export interface TauriLinkOptions {
  /** Maps a procedure path such as `admin_sync` to a different Rust command. */
  commands?: Record<string, string>;
  /** Marks procedures that return an async iterator and stream over a channel. */
  streams?: Record<string, TauriStreamRoute>;
  /** Replaces the Tauri invoke function, for tests or custom transports. */
  invoke?: TauriInvoke;
}

const nonEmptyTextSchema = z.string().trim().min(1);

const invokeErrorSchema = z.object({
  defined: z.boolean().optional().catch(undefined),
  code: nonEmptyTextSchema.optional().catch(undefined),
  message: nonEmptyTextSchema.optional().catch(undefined),
  data: z.record(z.string(), z.unknown()).optional().catch(undefined),
});

const commandArgsSchema = z.record(z.string(), z.unknown());

function commandArgs(input: unknown): Record<string, unknown> | undefined {
  const parsed = commandArgsSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

function parseInvokeError(error: unknown): z.infer<typeof invokeErrorSchema> {
  const rawString = z.string().safeParse(error);
  if (rawString.success) {
    try {
      const parsed = invokeErrorSchema.safeParse(JSON.parse(rawString.data));
      if (parsed.success) return parsed.data;
    } catch {
      // Plain string command errors carry their message directly.
    }
    return { message: rawString.data };
  }
  const parsed = invokeErrorSchema.safeParse(error);
  return parsed.success ? parsed.data : {};
}

function toTauriError(error: unknown): Error {
  const payload = parseInvokeError(error);
  const message = payload.message ?? "Something went wrong. Please try again.";

  if (payload.code) {
    return createORPCErrorFromJson(
      {
        defined: payload.defined ?? true,
        code: payload.code,
        message,
        data: payload.data,
      },
      { cause: error },
    );
  }

  return new Error(message);
}

/**
 * oRPC link that calls Rust commands through Tauri.
 *
 * Unary procedures call `invoke` with the procedure name unless a command
 * override is configured. Stream procedures use a Tauri `Channel` and return
 * an async iterator. Procedure input is sent as the command arguments object.
 */
export class TauriLink<TContext extends ClientContext = object>
  implements ClientLink<TContext>
{
  private readonly options: TauriLinkOptions;
  private readonly invoke: TauriInvoke;

  constructor(options: TauriLinkOptions = {}) {
    this.options = options;
    this.invoke = options.invoke ?? invoke;
  }

  async call(
    path: string[],
    input: unknown,
    options: ClientOptions<TContext>,
  ): Promise<unknown> {
    const name = path.join(".");
    const procedure = path.at(-1) ?? name;
    const stream = this.options.streams?.[name];

    if (stream) {
      return watchTauriStream<unknown>({
        subscribeCommand:
          stream.command ?? this.options.commands?.[name] ?? procedure,
        args: commandArgs(input),
        channelArg: stream.channelArg,
        invoke: this.invoke,
        signal: options.signal,
        onSubscribeError: (error) => {
          throw toTauriError(error);
        },
      });
    }

    const command = this.options.commands?.[name] ?? procedure;
    try {
      return await this.invoke(command, commandArgs(input));
    } catch (error) {
      throw toTauriError(error);
    }
  }
}
