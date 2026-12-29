import { describe, expect, it } from "vitest";
import {
  dialogBackdropVariants,
  dialogContentVariants,
  dialogHelpListVariants,
  dialogPaletteListVariants,
} from "./dialog";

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

describe("dialog palette recipe", () => {
  it("fits a 330 pixel viewport with a capped height and column layout", () => {
    const className = dialogContentVariants({ size: "palette" });
    expect(className).toContain("w-[min(560px,calc(100vw-24px))]");
    expect(className).toContain("max-h-[calc(100vh-24px)]");
    expect(className).toContain("flex-col");
  });

  it("uses an internal scrolling list area", () => {
    const className = dialogPaletteListVariants();
    expect(className).toContain("overflow-y-auto");
    expect(className).toContain("min-h-0");
    expect(className).toContain("flex-1");
  });
});

describe("dialog help recipe", () => {
  it("fits a 330 pixel viewport with a capped height and scrolling list", () => {
    const content = dialogContentVariants({ size: "help" });
    expect(content).toContain("w-[min(560px,calc(100vw-24px))]");
    expect(content).toContain("max-h-[calc(100vh-24px)]");
    expect(content).toContain("flex-col");

    const list = dialogHelpListVariants();
    expect(list).toContain("overflow-y-auto");
    expect(list).toContain("min-h-0");
    expect(list).toContain("flex-1");
  });
});
