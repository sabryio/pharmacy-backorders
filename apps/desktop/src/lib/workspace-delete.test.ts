import { describe, expect, it, vi } from "vitest";
import { deleteWorkspaceAndRelaunch } from "./workspace-delete";

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}

describe("deleteWorkspaceAndRelaunch", () => {
  it("deletes the workspace and then relaunches", async () => {
    const calls: string[] = [];
    const result = await deleteWorkspaceAndRelaunch({
      deleteWorkspace: async () => {
        calls.push("delete");
      },
      relaunch: async () => {
        calls.push("relaunch");
      },
      formatError,
    });

    expect(result).toBeNull();
    expect(calls).toEqual(["delete", "relaunch"]);
  });

  it("returns the delete error without relaunching", async () => {
    const relaunch = vi.fn(async () => undefined);
    const result = await deleteWorkspaceAndRelaunch({
      deleteWorkspace: async () => {
        throw new Error("Could not delete the workspace file.");
      },
      relaunch,
      formatError,
    });

    expect(result).toBe("Could not delete the workspace file.");
    expect(relaunch).not.toHaveBeenCalled();
  });

  it("returns the relaunch error after deleting", async () => {
    const result = await deleteWorkspaceAndRelaunch({
      deleteWorkspace: async () => undefined,
      relaunch: async () => {
        throw new Error("Could not restart the app.");
      },
      formatError,
    });

    expect(result).toBe("Could not restart the app.");
  });
});
