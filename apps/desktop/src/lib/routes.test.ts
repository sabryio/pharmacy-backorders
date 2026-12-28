import { describe, expect, it } from "vitest";
import { isViewPathActive, selectRouteTitle } from "./routes";

describe("selectRouteTitle", () => {
  it("returns the deepest route title", () => {
    expect(
      selectRouteTitle([
        { staticData: { title: "Overview" } },
        { staticData: { title: "New special order" } },
      ]),
    ).toBe("New special order");
  });

  it("falls back to overview when no route sets a title", () => {
    expect(selectRouteTitle([{}, {}])).toBe("Overview");
  });
});

describe("isViewPathActive", () => {
  it("keeps special orders active on its nested new-order page", () => {
    expect(isViewPathActive("/requests", "requests")).toBe(true);
    expect(isViewPathActive("/requests/new", "requests")).toBe(true);
    expect(isViewPathActive("/requests/new/", "requests")).toBe(true);
    expect(isViewPathActive("/backorders", "requests")).toBe(false);
  });

  it("matches other views exactly", () => {
    expect(isViewPathActive("/", "overview")).toBe(true);
    expect(isViewPathActive("/settings/", "settings")).toBe(true);
    expect(isViewPathActive("/settings/other", "settings")).toBe(false);
  });
});
