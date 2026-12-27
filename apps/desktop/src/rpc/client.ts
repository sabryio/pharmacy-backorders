import { createORPCClient } from "@orpc/client";
import type { RouterContractClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { TauriLink } from "tauri-orpc-link";
import { contract } from "./contract";

/**
 * Typed client for the workspace API.
 *
 * Every procedure routes through Tauri `invoke` commands and channel streams
 * backed by the Rust workspace store and its SQLite database.
 */
export const EMPTY_INPUT = { input: {} } as const;

const tauriLink = new TauriLink({
  streams: {
    workspace_watch: {
      command: "workspace_subscribe",
      channelArg: "onEvent",
    },
  },
});

export const rpc: RouterContractClient<typeof contract> =
  createORPCClient(tauriLink);

export const orpc = createTanstackQueryUtils(rpc);

export const WORKSPACE_QUERY_KEY = orpc.workspace_watch.liveKey({
  input: EMPTY_INPUT,
});
