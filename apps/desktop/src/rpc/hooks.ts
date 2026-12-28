import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { z } from "zod";
import { EMPTY_INPUT, orpc, rpc, WORKSPACE_QUERY_KEY } from "./client";
import type { CreateRequestInput, WorkspaceSnapshot } from "./schemas";

/**
 * Subscribes to the workspace snapshot stream every screen reads from.
 * TanStack Query's live query replaces the cache with each snapshot.
 */
export function useWorkspace() {
  return useQuery({
    ...orpc.workspace_watch.liveOptions({ input: EMPTY_INPUT }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
}

/**
 * Wraps a snapshot-returning mutation so the React Query cache is replaced
 * atomically with the authoritative state returned by the API.
 */
function useSnapshotMutation<TInput>(
  mutationFn: (input: TInput) => Promise<WorkspaceSnapshot>,
  options?: {
    onSuccess?: (snapshot: WorkspaceSnapshot, input: TInput) => void;
  },
): UseMutationResult<WorkspaceSnapshot, Error, TInput> {
  const queryClient = useQueryClient();
  return useMutation<WorkspaceSnapshot, Error, TInput>({
    mutationFn,
    onSuccess: (snapshot, input) => {
      queryClient.setQueryData(WORKSPACE_QUERY_KEY, snapshot);
      options?.onSuccess?.(snapshot, input);
    },
  });
}

export function useCreateRequest() {
  return useSnapshotMutation<CreateRequestInput>((input) =>
    rpc.request_create({ input }),
  );
}

export function useAdvanceRequest() {
  return useSnapshotMutation<string>((id) =>
    rpc.request_advance({ input: { id } }),
  );
}

export function useCancelRequest() {
  return useSnapshotMutation<string>((id) =>
    rpc.request_cancel({ input: { id } }),
  );
}

export function useToggleBackorder() {
  return useSnapshotMutation<string>((id) =>
    rpc.backorder_toggle({ input: { id } }),
  );
}

export function useResetWorkspace() {
  const queryClient = useQueryClient();
  return useMutation<WorkspaceSnapshot, Error, void>({
    mutationFn: () => rpc.workspace_reset({ input: {} }),
    onSuccess: (snapshot) => {
      queryClient.setQueryData(WORKSPACE_QUERY_KEY, snapshot);
    },
  });
}

export function useDeleteWorkspace() {
  return useMutation<void, Error, void>({
    mutationFn: () => rpc.workspace_delete({ input: {} }),
  });
}

const nonEmptyTextSchema = z.string().trim().min(1);

const errorPayloadSchema = z.object({
  message: nonEmptyTextSchema.optional().catch(undefined),
  data: z
    .object({
      reason: nonEmptyTextSchema.optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

/** Extracts a readable message from oRPC, Zod, or unknown errors. */
export function errorMessage(error: unknown): string {
  const text = nonEmptyTextSchema.safeParse(error);
  if (text.success) return text.data;

  const payload = errorPayloadSchema.safeParse(error);
  if (!payload.success) return "Something went wrong. Please try again.";

  return (
    payload.data.data?.reason ??
    payload.data.message ??
    "Something went wrong. Please try again."
  );
}
