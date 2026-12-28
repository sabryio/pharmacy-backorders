import { useState } from "react";
import { motion } from "motion/react";
import { AlertTriangle, RefreshCw, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { cn } from "../lib/cn";
import { deleteWorkspaceAndRelaunch } from "../lib/workspace-delete";
import { errorMessage, useDeleteWorkspace } from "../rpc/hooks";
import {
  Button,
  cardVariants,
  dialogBackdropVariants,
  dialogContentVariants,
  Notice,
} from "./ui";

function isSchemaMismatch(message: string): boolean {
  return (
    message.includes("schema version") && message.includes("is not supported")
  );
}

interface WorkspaceErrorProps {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}

export function WorkspaceError({
  message,
  retrying,
  onRetry,
}: WorkspaceErrorProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteWorkspace = useDeleteWorkspace();
  const mismatch = isSchemaMismatch(message);

  async function handleDelete() {
    setDeleteError(null);
    const error = await deleteWorkspaceAndRelaunch({
      deleteWorkspace: () => deleteWorkspace.mutateAsync(),
      relaunch,
      formatError: errorMessage,
    });
    if (error) setDeleteError(error);
  }

  function handleDialogOpenChange(open: boolean) {
    setConfirmOpen(open);
    if (!open) setDeleteError(null);
  }

  return (
    <>
      <div className="grid min-h-0 flex-1 place-items-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          role="alert"
          className={cn(
            cardVariants(),
            "flex w-full max-w-110 flex-col items-center gap-3 p-6 text-center",
          )}
        >
          <span
            className="grid size-11 place-items-center rounded-panel bg-danger-bg text-danger dark:bg-danger-bg-dark dark:text-danger-dark"
            aria-hidden="true"
          >
            <AlertTriangle className="size-5" />
          </span>
          <h1 className="font-display text-[18px] font-semibold tracking-[-0.015em] text-ink dark:text-ink-dark">
            Workspace could not load
          </h1>
          <p className="max-w-90 text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
            {message}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {mismatch && (
              <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete workspace file
              </Button>
            )}
            <Button variant="primary" onClick={onRetry} disabled={retrying}>
              <RefreshCw
                className={cn(
                  "size-4",
                  retrying &&
                    "motion-safe:animate-spin motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              {retrying ? "Trying again" : "Try again"}
            </Button>
          </div>
        </motion.div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={handleDialogOpenChange}>
        <AlertDialogBackdrop className={dialogBackdropVariants()} />
        <AlertDialogContent className={dialogContentVariants()}>
          <div className="flex flex-col gap-4 p-6">
            <div className="flex flex-col gap-1.5">
              <AlertDialogTitle className="font-display text-[16px] font-semibold tracking-[-0.01em] text-ink dark:text-ink-dark">
                Delete workspace file?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
                This permanently deletes the old workspace file. The app will
                restart and create a fresh workspace. All existing orders in
                that file will be lost.
              </AlertDialogDescription>
            </div>
            {deleteError ? (
              <Notice
                tone="danger"
                icon={<AlertTriangle className="size-4" />}
              >
                {deleteError}
              </Notice>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setConfirmOpen(false)}
                disabled={deleteWorkspace.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleDelete}
                disabled={deleteWorkspace.isPending}
              >
                <Trash2
                  className={cn(
                    "size-4",
                    deleteWorkspace.isPending &&
                      "motion-safe:animate-pulse motion-reduce:animate-none",
                  )}
                  aria-hidden="true"
                />
                {deleteWorkspace.isPending ? "Deleting." : "Delete and restart"}
              </Button>
            </div>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
