import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { tooltipVariants } from "./tooltip";

const stylesheet = readFileSync(
  resolve(process.cwd(), "src/styles.css"),
  "utf8",
);

function token(name: string): string {
  const match = stylesheet.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`Missing token --${name}`);
  return match[1].trim();
}

function parseHex(value: string): [number, number, number] {
  const hex = value.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(`Expected a 6 digit hex color, got ${value}`);
  }
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function luminance([red, green, blue]: [number, number, number]): number {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrast(left: string, right: string): number {
  const first = luminance(parseHex(left));
  const second = luminance(parseHex(right));
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("tooltip theme contract", () => {
  it("uses tokens instead of hardcoded colors", () => {
    const className = tooltipVariants();
    expect(className).toContain("bg-tooltip-bg");
    expect(className).toContain("text-tooltip-fg");
    expect(className).toContain("border-tooltip-line");
    expect(className).toContain("dark:bg-tooltip-bg-dark");
    expect(className).toContain("dark:text-tooltip-fg-dark");
    expect(className).toContain("dark:border-tooltip-line-dark");
    expect(className).not.toMatch(/(?:bg|text|border)-\[#[0-9a-fA-F]+\]/);
  });

  it("uses a 1px flyout stroke, 4px radius, and 12px text", () => {
    const className = tooltipVariants();
    expect(className.split(/\s+/)).toContain("border");
    expect(className).toContain("rounded-[4px]");
    expect(className).toContain("text-[12px]");
  });

  it.each([
    {
      theme: "light",
      background: token("color-tooltip-bg"),
      foreground: token("color-tooltip-fg"),
      border: token("color-tooltip-line"),
    },
    {
      theme: "dark",
      background: token("color-tooltip-bg-dark"),
      foreground: token("color-tooltip-fg-dark"),
      border: token("color-tooltip-line-dark"),
    },
  ])(
    "uses a readable $theme flyout surface with a matching border token",
    ({ background, foreground, border }) => {
      expect(contrast(background, foreground)).toBeGreaterThanOrEqual(4.5);
      expect(border).toMatch(/^rgba\(/);
    },
  );

  it("keeps light tooltips light and dark tooltips dark", () => {
    const lightBackground = luminance(parseHex(token("color-tooltip-bg")));
    const lightForeground = luminance(parseHex(token("color-tooltip-fg")));
    const darkBackground = luminance(parseHex(token("color-tooltip-bg-dark")));
    const darkForeground = luminance(parseHex(token("color-tooltip-fg-dark")));
    expect(lightBackground).toBeGreaterThan(0.8);
    expect(lightForeground).toBeLessThan(0.05);
    expect(darkBackground).toBeLessThan(0.05);
    expect(darkForeground).toBeGreaterThan(0.8);
  });
});
