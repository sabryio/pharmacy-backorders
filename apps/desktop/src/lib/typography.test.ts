import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sourceRoot = resolve(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\./.test(entry.name)) return [];
    return [path];
  });
}

describe("Windows type ramp", () => {
  it("keeps regular text at 12px or larger and semibold text at 14px or larger", () => {
    const violations: string[] = [];
    for (const file of sourceFiles(sourceRoot)) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        const semibold = /\bfont-semibold\b/.test(line);
        for (const match of line.matchAll(/\btext-\[([0-9.]+)px\]/g)) {
          const size = Number(match[1]);
          if (size < 12 || (semibold && size < 14)) {
            violations.push(
              `${relative(sourceRoot, file)}:${index + 1} ${match[0]}${semibold ? " semibold" : ""}`,
            );
          }
        }
        if (semibold && /\btext-xs\b/.test(line)) {
          violations.push(
            `${relative(sourceRoot, file)}:${index + 1} text-xs semibold`,
          );
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
