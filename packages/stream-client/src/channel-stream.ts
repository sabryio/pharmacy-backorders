import { Channel } from "@tauri-apps/api/core";

interface Waiter<T> {
  resolve: (result: IteratorResult<T>) => void;
}

/**
 * Wraps a Tauri `Channel` as a TypeScript `AsyncIterable`.
 *
 * Rust pushes through `channel.send`, while TypeScript consumes the stream
 * with `for await`. Messages that arrive before iteration starts are queued so
 * the first value is never lost.
 */
export class ChannelStream<T> implements AsyncIterable<T> {
  readonly channel: Channel<T>;
  private readonly queue: T[] = [];
  private readonly waiters: Waiter<T>[] = [];
  private closed = false;

  constructor() {
    this.channel = new Channel<T>((message) => this.enqueue(message));
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T> {
    try {
      while (true) {
        const result = await this.pull();
        if (result.done) return;
        yield result.value;
      }
    } finally {
      this.close();
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.queue.length = 0;
    for (const waiter of this.waiters.splice(0)) {
      waiter.resolve({ value: undefined, done: true });
    }
  }

  private enqueue(message: T): void {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter.resolve({ value: message, done: false });
      return;
    }
    this.queue.push(message);
  }

  private pull(): Promise<IteratorResult<T>> {
    if (this.queue.length > 0) {
      const value = this.queue.shift() as T;
      return Promise.resolve({ value, done: false });
    }
    if (this.closed) {
      return Promise.resolve({ value: undefined, done: true });
    }
    return new Promise<IteratorResult<T>>((resolve) => {
      this.waiters.push({ resolve });
    });
  }
}
