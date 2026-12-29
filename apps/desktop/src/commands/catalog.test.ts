import { describe, expect, it } from "vitest";
import { VIEW_LABEL } from "../lib/routes";
import { BACKORDER_TOGGLE_LABEL } from "../lib/status";
import {
  COMMAND_COPY,
  COMMAND_DEFINITIONS,
  COMMAND_GROUP_ORDER,
  COMMAND_SHORTCUTS,
  GROUP_LABELS,
  SHELL_COPY,
} from "./catalog";

const EXPECTED_IDS = [
  "new-order",
  "go-overview",
  "go-requests",
  "go-backorders",
  "go-suppliers",
  "go-whats-new",
  "go-settings",
  "appearance-light",
  "appearance-dark",
  "toggle-theme",
  "request-advance",
  "request-cancel",
  "backorder-toggle",
  "shortcut-help",
  "open-palette",
] as const;

function definition(id: (typeof EXPECTED_IDS)[number]) {
  const found = COMMAND_DEFINITIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Missing command definition: ${id}`);
  return found;
}

describe("command catalog", () => {
  it("defines the exact command ids and groups", () => {
    expect(COMMAND_DEFINITIONS.map((item) => item.id)).toEqual(EXPECTED_IDS);
    expect(
      Object.fromEntries(
        COMMAND_DEFINITIONS.map((item) => [item.id, item.group]),
      ),
    ).toEqual({
      "new-order": "order",
      "go-overview": "go",
      "go-requests": "go",
      "go-backorders": "go",
      "go-suppliers": "go",
      "go-whats-new": "go",
      "go-settings": "go",
      "appearance-light": "appearance",
      "appearance-dark": "appearance",
      "toggle-theme": "appearance",
      "request-advance": "request",
      "request-cancel": "request",
      "backorder-toggle": "request",
      "shortcut-help": "help",
      "open-palette": "shortcut-only",
    });
  });

  it("defines labels, search terms, icons, descriptions, and placements", () => {
    for (const item of COMMAND_DEFINITIONS) {
      expect(item.keywords.length).toBeGreaterThan(0);
      expect(item.keywords.every((keyword) => keyword.length > 0)).toBe(true);
      expect(item.icon).toBeDefined();
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.surfaces.length).toBeGreaterThan(0);
    }

    expect(
      Object.fromEntries(
        COMMAND_DEFINITIONS.filter(
          (item) => item.id.startsWith("go-") && item.group === "go",
        ).map((item) => [item.id, item.label]),
      ),
    ).toEqual({
      "go-overview": VIEW_LABEL.overview,
      "go-requests": VIEW_LABEL.requests,
      "go-backorders": VIEW_LABEL.backorders,
      "go-suppliers": VIEW_LABEL.suppliers,
      "go-whats-new": VIEW_LABEL.whatsNew,
      "go-settings": VIEW_LABEL.settings,
    });

    expect(definition("new-order").label).toBe("New special order");
    expect(definition("appearance-light").label).toBe("Light");
    expect(definition("appearance-dark").label).toBe("Dark");
    expect(definition("toggle-theme").label).toBe("Toggle theme");
    expect(definition("request-cancel").label).toBe("Cancel request");
    expect(definition("shortcut-help").label).toBe("Keyboard shortcuts");
    expect(definition("open-palette").label).toBe("Open command palette");
    expect(typeof definition("request-advance").label).toBe("function");
    expect(typeof definition("backorder-toggle").label).toBe("function");

    expect(
      Object.fromEntries(
        COMMAND_DEFINITIONS.map((item) => [item.id, item.surfaces]),
      ),
    ).toEqual({
      "new-order": ["menu", "palette", "help"],
      "go-overview": ["menu", "palette", "help"],
      "go-requests": ["menu", "palette", "help"],
      "go-backorders": ["menu", "palette", "help"],
      "go-suppliers": ["menu", "palette", "help"],
      "go-whats-new": ["menu", "palette", "help"],
      "go-settings": ["menu", "palette", "help"],
      "appearance-light": ["menu", "palette"],
      "appearance-dark": ["menu", "palette"],
      "toggle-theme": ["menu", "palette", "help"],
      "request-advance": ["palette", "request-context", "help"],
      "request-cancel": ["palette", "request-context"],
      "backorder-toggle": ["backorder-context"],
      "shortcut-help": ["menu", "palette", "help"],
      "open-palette": ["help"],
    });
  });

  it("defines the exact shortcut map with no duplicate keys", () => {
    expect(COMMAND_SHORTCUTS).toEqual([
      { id: "new-order", shortcut: "mod+n" },
      { id: "go-overview", shortcut: "mod+1" },
      { id: "go-requests", shortcut: "mod+2" },
      { id: "go-backorders", shortcut: "mod+3" },
      { id: "go-suppliers", shortcut: "mod+4" },
      { id: "go-whats-new", shortcut: "mod+5" },
      { id: "go-settings", shortcut: "mod+6" },
      { id: "toggle-theme", shortcut: "mod+shift+l" },
      { id: "request-advance", shortcut: "mod+enter" },
      { id: "shortcut-help", shortcut: "f1" },
      { id: "open-palette", shortcut: "mod+k" },
    ]);

    const keys = COMMAND_SHORTCUTS.map((item) => item.shortcut);
    expect(new Set(keys).size).toBe(keys.length);

    const keyedIds = COMMAND_DEFINITIONS.filter((item) => item.shortcut).map(
      (item) => item.id,
    );
    expect(keyedIds).toEqual(COMMAND_SHORTCUTS.map((item) => item.id));
  });

  it("leaves appearance choices, cancel, and backorder toggle keyless", () => {
    const keyless = COMMAND_DEFINITIONS.filter(
      (item) => item.shortcut === undefined,
    ).map((item) => item.id);
    expect(keyless).toEqual([
      "appearance-light",
      "appearance-dark",
      "request-cancel",
      "backorder-toggle",
    ]);
  });

  it("marks only the advance arrow as mirrored in right to left layout", () => {
    const mirrored = COMMAND_DEFINITIONS.filter(
      (item) => item.mirrorInRtl,
    ).map((item) => item.id);
    expect(mirrored).toEqual(["request-advance"]);
  });

  it("exports the group headings and interface copy constants", () => {
    expect(GROUP_LABELS).toEqual({
      order: "Order",
      go: "Go to",
      appearance: "Appearance",
      request: "Request",
      help: "Help",
      "shortcut-only": "General",
    });
    expect(COMMAND_GROUP_ORDER).toEqual([
      "order",
      "go",
      "appearance",
      "request",
      "help",
      "shortcut-only",
    ]);
    expect(Object.keys(GROUP_LABELS)).toEqual(COMMAND_GROUP_ORDER);

    expect(COMMAND_COPY.advanceRequestFallback).toBe("Advance request");
    expect(SHELL_COPY.appMenuTrigger).toBe("Application menu");
    expect(SHELL_COPY.paletteTitle).toBe("Command palette");
    expect(SHELL_COPY.paletteSearchLabel).toBe("Search commands");
    expect(SHELL_COPY.paletteEmpty).toBe("No matching commands");
    expect(SHELL_COPY.shortcutsTitle).toBe("Keyboard shortcuts");
    expect(SHELL_COPY.paletteDescription.length).toBeGreaterThan(0);
    expect(SHELL_COPY.paletteClose.length).toBeGreaterThan(0);
    expect(SHELL_COPY.shortcutsDescription.length).toBeGreaterThan(0);
    expect(SHELL_COPY.shortcutsClose.length).toBeGreaterThan(0);
    expect(SHELL_COPY.requestContextMenu).toBe("Request actions");
    expect(SHELL_COPY.backorderContextMenu).toBe("Backorder actions");
  });

  it("exports the shared Resolve and Reopen label mapping", () => {
    expect(BACKORDER_TOGGLE_LABEL).toEqual({
      active: "Resolve",
      resolved: "Reopen",
    });
  });
});
