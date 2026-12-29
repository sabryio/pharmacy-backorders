import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { focusVisual, focusVisualInset, focusVisualWithin } from "./cn";

const sourceRoot = resolve(process.cwd(), "src");
const stylesheet = readFileSync(join(sourceRoot, "styles.css"), "utf8");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\./.test(entry.name)) return [];
    return [path];
  });
}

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

describe("WinUI focus visual contract", () => {
  it("exports the shared focus utility classes", () => {
    expect(focusVisual).toBe("focus-visual");
    expect(focusVisualInset).toBe("focus-visual-inset");
    expect(focusVisualWithin).toBe("focus-visual-within");
  });

  it("defines a 2px outer border and 1px inner border with a 1px margin", () => {
    const utility = stylesheet.match(
      /@utility focus-visual\s*\{[\s\S]*?\n\}/,
    )?.[0];
    expect(utility).toContain("outline: 2px solid var(--focus-visual-outer)");
    expect(utility).toContain("outline-offset: 1px");
    expect(utility).toContain("box-shadow: 0 0 0 1px var(--focus-visual-inner)");

    const inset = stylesheet.match(
      /@utility focus-visual-inset\s*\{[\s\S]*?\n\}/,
    )?.[0];
    expect(inset).toContain("inset 0 0 0 1px var(--focus-visual-inner)");
    expect(inset).toContain("inset 0 0 0 3px var(--focus-visual-outer)");

    const within = stylesheet.match(
      /@utility focus-visual-within\s*\{[\s\S]*?\n\}/,
    )?.[0];
    expect(within).toContain("&:has(:focus-visible)");
    expect(within).toContain("outline: 2px solid var(--focus-visual-outer)");
    expect(within).toContain("box-shadow: 0 0 0 1px var(--focus-visual-inner)");
  });

  it("uses contrasting theme tokens instead of the accent color", () => {
    expect(stylesheet).toContain(
      "--focus-visual-outer: var(--color-focus-outer)",
    );
    expect(stylesheet).toContain(
      "--focus-visual-inner: var(--color-focus-inner)",
    );
    expect(stylesheet).toContain(
      '--focus-visual-outer: var(--color-focus-outer-dark)',
    );
    expect(stylesheet).toContain(
      "--focus-visual-inner: var(--color-focus-inner-dark)",
    );
    for (const pair of [
      ["color-focus-outer", "color-focus-inner"],
      ["color-focus-outer-dark", "color-focus-inner-dark"],
    ]) {
      const outer = token(pair[0]);
      const inner = token(pair[1]);
      expect(outer).not.toBe(inner);
      expect(contrast(outer, inner)).toBeGreaterThanOrEqual(21);
    }
  });

  it("does not keep an accent focus color on the phone input", () => {
    const phoneInput = stylesheet.match(/\.app-phone-input\s*\{[\s\S]*?\n\}/)?.[0];
    expect(phoneInput).toContain(
      "--PhoneInput-color--focus: var(--focus-visual-outer)",
    );
    expect(phoneInput).not.toContain("--color-accent");
  });

  it("leaves no per-component focus-visible outlines", () => {
    const violations: string[] = [];
    for (const file of sourceFiles(sourceRoot)) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        if (/\bfocus-visible:/.test(line) && /outline/.test(line)) {
          violations.push(
            `${relative(sourceRoot, file)}:${index + 1} ${line.trim()}`,
          );
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
