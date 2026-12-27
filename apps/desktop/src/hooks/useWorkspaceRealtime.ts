import { isTauri } from "@tauri-apps/api/core";

export type WorkspaceRealtimeStatus =
  | "connecting"
  | "live"
  | "preview"
  | "error";

/**
 * Describes the live workspace snapshot stream the query is consuming.
 * The stream itself is owned by TanStack Query through the oRPC live options.
 */
export function useWorkspaceRealtime(
  hasError: boolean,
  isPending: boolean,
): WorkspaceRealtimeStatus {
  if (hasError) return "error";
  if (isPending) return isTauri() ? "connecting" : "preview";
  return isTauri() ? "live" : "preview";
}
