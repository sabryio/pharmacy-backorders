import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { InvokeArgs } from "@tauri-apps/api/core";
import { TauriLink } from "../src/index";

type InvokeCall = {
  command: string;
  args: InvokeArgs | undefined;
};

const originalWindow = globalThis.window;

beforeAll(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      __TAURI_INTERNALS__: {
        transformCallback: () => 1,
        unregisterCallback: () => undefined,
      },
    },
  });
});

afterAll(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: originalWindow,
    });
  }
});

describe("TauriLink unary calls", () => {
  test("invokes the procedure command with the input object", async () => {
    const calls: InvokeCall[] = [];
    const link = new TauriLink({
      invoke: async (command, args) => {
        calls.push({ command, args });
        return { id: "SO-2049" } as never;
      },
    });

    const result = await link.call(
      ["request_create"],
      { input: { medicine: "Amoxicillin" } },
      { context: {} },
    );

    expect(result).toEqual({ id: "SO-2049" });
    expect(calls).toEqual([
      {
        command: "request_create",
        args: { input: { medicine: "Amoxicillin" } },
      },
    ]);
  });

  test("supports a command override", async () => {
    const commands: string[] = [];
    const link = new TauriLink({
      commands: { workspace_reset: "custom_reset" },
      invoke: async (command) => {
        commands.push(command);
        return { schemaVersion: 1 } as never;
      },
    });

    await link.call(["workspace_reset"], undefined, { context: {} });

    expect(commands).toEqual(["custom_reset"]);
  });

  test("maps a structured invoke error to an ORPCError", async () => {
    const cause = JSON.stringify({
      code: "NOT_FOUND",
      message: "SO-9999 was not found.",
      data: { entity: "Special order", id: "SO-9999" },
    });
    const link = new TauriLink({
      invoke: async () => {
        throw cause;
      },
    });

    const error = await link
      .call(["request_advance"], { input: { id: "SO-9999" } }, { context: {} })
      .catch((reason: unknown) => reason);

    expect(error).toMatchObject({
      name: "ORPCError",
      code: "NOT_FOUND",
      defined: true,
      message: "SO-9999 was not found.",
      data: { entity: "Special order", id: "SO-9999" },
    });
    expect((error as Error).cause).toBe(cause);
  });

  test("preserves an explicit defined flag and object error payload", async () => {
    const link = new TauriLink({
      invoke: async () => {
        throw {
          code: "INVALID_INPUT",
          defined: false,
          message: "Enter a quantity of 99 or less.",
          data: { reason: "Quantity is too high." },
        };
      },
    });

    const error = await link
      .call(["request_create"], {}, { context: {} })
      .catch((reason: unknown) => reason);

    expect(error).toMatchObject({
      name: "ORPCError",
      code: "INVALID_INPUT",
      defined: false,
      message: "Enter a quantity of 99 or less.",
      data: { reason: "Quantity is too high." },
    });
  });

  test("turns a plain invoke failure into an Error with its message", async () => {
    const link = new TauriLink({
      invoke: async () => {
        throw "Command missing_command not found";
      },
    });

    const error = await link
      .call(["missing_command"], {}, { context: {} })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toMatchObject({ name: "ORPCError" });
    expect((error as Error).message).toBe("Command missing_command not found");
  });

  test("uses a fallback message for an unreadable invoke failure", async () => {
    const link = new TauriLink({
      invoke: async () => {
        throw { detail: "ignored" };
      },
    });

    const error = await link
      .call(["broken"], {}, { context: {} })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("TauriLink channel streams", () => {
  test("yields channel values and unsubscribes when the iterator closes", async () => {
    const calls: InvokeCall[] = [];
    const link = new TauriLink({
      streams: {
        workspace_watch: {
          command: "workspace_subscribe",
          channelArg: "onEvent",
        },
      },
      invoke: async (command, args) => {
        calls.push({ command, args });
        if (command === "workspace_subscribe") {
          const channel = (args as Record<string, unknown>).onEvent as {
            onmessage?: (message: unknown) => void;
          };
          queueMicrotask(() => {
            channel.onmessage?.({ count: 1 });
            channel.onmessage?.({ count: 2 });
          });
          return { id: 41 } as never;
        }
        return undefined as never;
      },
    });

    const stream = (await link.call(
      ["workspace_watch"],
      { input: {} },
      { context: {} },
    )) as AsyncIterable<{ count: number }>;
    const iterator = stream[Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ done: false, value: { count: 1 } });
    expect(await iterator.next()).toEqual({ done: false, value: { count: 2 } });
    await iterator.return?.();

    expect(calls[0]?.command).toBe("workspace_subscribe");
    expect(calls[0]?.args).toMatchObject({ input: {} });
    expect((calls[0]?.args as Record<string, unknown>).onEvent).toBeDefined();
    expect(calls[1]).toEqual({
      command: "plugin:stream-hub|unsubscribe",
      args: { input: { id: 41 } },
    });
  });

  test("propagates a subscription error as an ORPCError", async () => {
    const commands: string[] = [];
    const link = new TauriLink({
      streams: { workspace_watch: { command: "workspace_subscribe" } },
      invoke: async (command) => {
        commands.push(command);
        throw JSON.stringify({
          code: "INVALID_STATE",
          message: "The workspace stream is unavailable.",
          data: { reason: "Store is busy." },
        });
      },
    });

    const stream = (await link.call(
      ["workspace_watch"],
      { input: {} },
      { context: {} },
    )) as AsyncIterable<never>;
    const error = await stream[Symbol.asyncIterator]().next().catch(
      (reason: unknown) => reason,
    );

    expect(error).toMatchObject({
      name: "ORPCError",
      code: "INVALID_STATE",
      defined: true,
      message: "The workspace stream is unavailable.",
      data: { reason: "Store is busy." },
    });
    expect(commands).toEqual(["workspace_subscribe"]);
  });

  test("does not subscribe when the signal is already aborted", async () => {
    let invoked = false;
    const link = new TauriLink({
      streams: { workspace_watch: { command: "workspace_subscribe" } },
      invoke: async () => {
        invoked = true;
        return { id: 1 } as never;
      },
    });
    const controller = new AbortController();
    controller.abort();

    const stream = (await link.call(
      ["workspace_watch"],
      { input: {} },
      { context: {}, signal: controller.signal },
    )) as AsyncIterable<never>;

    expect(await stream[Symbol.asyncIterator]().next()).toEqual({
      done: true,
      value: undefined,
    });
    expect(invoked).toBe(false);
  });

  test("aborts an active stream and removes the Rust subscription", async () => {
    const calls: InvokeCall[] = [];
    const controller = new AbortController();
    const link = new TauriLink({
      streams: { workspace_watch: { command: "workspace_subscribe" } },
      invoke: async (command, args) => {
        calls.push({ command, args });
        if (command === "workspace_subscribe") {
          const channel = (args as Record<string, unknown>).onEvent as {
            onmessage?: (message: unknown) => void;
          };
          queueMicrotask(() => channel.onmessage?.({ count: 1 }));
          return { id: 7 } as never;
        }
        return undefined as never;
      },
    });

    const stream = (await link.call(
      ["workspace_watch"],
      { input: {} },
      { context: {}, signal: controller.signal },
    )) as AsyncIterable<{ count: number }>;
    const iterator = stream[Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ done: false, value: { count: 1 } });
    controller.abort();
    expect(await iterator.next()).toEqual({
      done: true,
      value: undefined,
    });
    expect(calls[1]).toEqual({
      command: "plugin:stream-hub|unsubscribe",
      args: { input: { id: 7 } },
    });
  });
});
