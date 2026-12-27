import { isTauri } from "@tauri-apps/api/core";
import { createORPCClient } from "@orpc/client";
import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { TauriLink } from "tauri-orpc-link";
import { contract } from "./contract";
import { mockRouter } from "./mock/router";

/**
 * Typed client for the workspace API.
 *
 * The desktop app routes every procedure through Tauri `invoke` commands and
 * channel streams backed by the Rust workspace store. A plain browser preview
 * falls back to the in-process mock router with localStorage persistence.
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

const tauriClient: RouterContractClient<typeof contract> =
  createORPCClient(tauriLink);

export const rpc: RouterContractClient<typeof contract> = isTauri()
  ? tauriClient
  : createRouterClient(mockRouter);

export const orpc = createTanstackQueryUtils(rpc);

export const WORKSPACE_QUERY_KEY = orpc.workspace_watch.liveKey({
  input: EMPTY_INPUT,
});
