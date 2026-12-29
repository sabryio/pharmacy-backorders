import { describe, expect, it } from "vitest";
import { dialogBackdropVariants } from "./dialog";

describe("dialog smoke overlay", () => {
  it("uses a flat 30% black scrim in both themes", () => {
    const className = dialogBackdropVariants();
    expect(className.split(/\s+/)).toContain("bg-black/30");
    expect(className).not.toContain("backdrop-blur");
    expect(className).not.toContain("bg-black/35");
    expect(className).not.toContain("bg-black/55");
    expect(className).not.toContain("dark:bg-black");
  });

  it("keeps enter and exit opacity transitions with reduced motion support", () => {
    const className = dialogBackdropVariants();
    expect(className).toContain("transition-opacity");
    expect(className).toContain("data-[starting-style]:opacity-0");
    expect(className).toContain("data-[ending-style]:opacity-0");
    expect(className).toContain("motion-reduce:transition-none");
  });
});
