interface DeleteWorkspaceOptions {
  deleteWorkspace: () => Promise<unknown>;
  relaunch: () => Promise<void>;
  formatError: (error: unknown) => string;
}

/** Deletes the workspace file and restarts, returning a readable error if either step fails. */
export async function deleteWorkspaceAndRelaunch({
  deleteWorkspace,
  relaunch,
  formatError,
}: DeleteWorkspaceOptions): Promise<string | null> {
  try {
    await deleteWorkspace();
    await relaunch();
    return null;
  } catch (error) {
    return formatError(error);
  }
}
