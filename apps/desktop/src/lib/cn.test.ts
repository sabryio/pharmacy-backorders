import { describe, expect, it } from "vitest";
import { scrollArea } from "./cn";

describe("scrollArea", () => {
  it("uses the WebKit scrollbar path without standard scrollbar properties", () => {
    expect(scrollArea).toContain("[&::-webkit-scrollbar]:w-2.5");
    expect(scrollArea).toContain("[&::-webkit-scrollbar-thumb]:border-[3px]");
    expect(scrollArea).toContain("[&::-webkit-scrollbar-thumb]:bg-clip-content");
    expect(scrollArea).not.toContain("scrollbar-width");
    expect(scrollArea).not.toContain("scrollbar-color");
  });

  it("keeps the intended 10px track and 4px visible thumb", () => {
    expect(scrollArea).toContain("[&::-webkit-scrollbar]:w-2.5");
    expect(scrollArea).toContain("[&::-webkit-scrollbar]:h-2.5");
    expect(scrollArea).toContain("[&::-webkit-scrollbar-thumb]:border-[3px]");
  });
});
