import { describe, expect, test } from "vitest";
import { useWorkspaceRealtime } from "./useWorkspaceRealtime";

describe("useWorkspaceRealtime", () => {
  test("reports error when the query has failed", () => {
    expect(useWorkspaceRealtime(true, false)).toBe("error");
  });

  test("reports connecting while the query is pending", () => {
    expect(useWorkspaceRealtime(false, true)).toBe("connecting");
  });

  test("reports live once the query is settled", () => {
    expect(useWorkspaceRealtime(false, false)).toBe("live");
  });
});
