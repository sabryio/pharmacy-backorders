import { asyncIteratorObject, oc } from "@orpc/contract";
import { z } from "zod";
import { createRequestInputSchema, workspaceSnapshotSchema } from "./schemas";

/**
 * Shared oRPC contract for the pharmacy workspace.
 *
 * Every procedure carries the `{ input }` envelope sent as Tauri command
 * arguments by the desktop link, so every screen and derived type shares the
 * same contract.
 */

const appErrors = {
  NOT_FOUND: {
    message: "The requested record no longer exists.",
    data: z.object({ entity: z.string(), id: z.string() }),
  },
  INVALID_STATE: {
    message: "This action is not available for the record's current state.",
    data: z.object({ reason: z.string() }),
  },
  CONFLICT: {
    message: "The request conflicts with existing records.",
    data: z.object({ reason: z.string() }),
  },
  INVALID_INPUT: {
    message: "The input is not valid.",
  },
  INTERNAL: {
    message: "The workspace could not complete the request.",
  },
} as const;

const inputEnvelope = <T extends z.ZodType>(schema: T) =>
  z.object({ input: schema });

const emptyInput = inputEnvelope(z.object({}));

const snapshotOutput = workspaceSnapshotSchema;

const requestIdInput = inputEnvelope(z.object({ id: z.string().min(1) }));

export const contract = {
  /**
   * Streams the workspace snapshot. The first snapshot arrives on subscribe,
   * then every committed change pushes a fresh snapshot.
   */
  workspace_watch: oc
    .input(emptyInput)
    .output(asyncIteratorObject(snapshotOutput))
    .errors(appErrors),

  /** Restores the seeded demonstration workspace. */
  workspace_reset: oc
    .input(emptyInput)
    .output(snapshotOutput)
    .errors(appErrors),

  /** Deletes the workspace file after a startup schema mismatch. Only succeeds when startup failed. */
  workspace_delete: oc.input(emptyInput).output(z.void()).errors(appErrors),

  /** Creates a new special order and returns the updated workspace. */
  request_create: oc
    .input(inputEnvelope(createRequestInputSchema))
    .output(snapshotOutput)
    .errors(appErrors),

  /** Moves a special order to the next step in its status flow. */
  request_advance: oc
    .input(requestIdInput)
    .output(snapshotOutput)
    .errors(appErrors),

  /** Cancels a special order that has not reached the pickup shelf. */
  request_cancel: oc
    .input(requestIdInput)
    .output(snapshotOutput)
    .errors(appErrors),

  /** Marks an active backorder as resolved, or reopens a resolved one. */
  backorder_toggle: oc
    .input(requestIdInput)
    .output(snapshotOutput)
    .errors(appErrors),
};
