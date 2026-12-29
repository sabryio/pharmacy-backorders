import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { Check, RotateCcw } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { VIEW_PATH } from "../lib/routes";
import type {
  Backorder,
  RequestStatus,
  SpecialRequest,
} from "../lib/types";
import {
  COMMAND_COPY,
  GROUP_LABELS,
  resolveCommands,
} from "./index";
import type {
  CommandRuntime,
  CommandWorkspaceState,
  ResolvedCommand,
} from "./types";

const READY_WORKSPACE: CommandWorkspaceState = {
  hasSnapshot: true,
  loading: false,
  failed: false,
};

function makeRequest(overrides: Partial<SpecialRequest> = {}): SpecialRequest {
  return {
    id: "REQ-1",
    medicine: "Amoxicillin",
    strength: "500 mg",
    form: "Capsule",
    quantity: 1,
    customerId: "CUS-1",
    supplierId: "SUP-1",
    status: "requested",
    priority: "routine",
    requestedAt: "2026-01-01T00:00:00.000Z",
    expectedAt: null,
    notes: "",
    activity: [],
    ...overrides,
  };
}

function makeBackorder(overrides: Partial<Backorder> = {}): Backorder {
  return {
    id: "BO-1",
    medicine: "Amoxicillin",
    strength: "500 mg",
    form: "Capsule",
    supplierId: "SUP-1",
    state: "active",
    startedAt: "2026-01-01T00:00:00.000Z",
    expectedAt: null,
    affectedRequestIds: [],
    note: "",
    ...overrides,
  };
}

function createRuntime(
  overrides: Partial<CommandRuntime> = {},
): CommandRuntime {
  return {
    pathname: "/requests",
    workspace: READY_WORKSPACE,
    requests: [makeRequest()],
    backorders: [makeBackorder()],
    selectedRequestId: "REQ-1",
    theme: "light",
    menuOpenCount: 0,
    navigate: vi.fn(),
    setTheme: vi.fn(),
    toggleTheme: vi.fn(),
    handleAdvance: vi.fn(),
    handleCancel: vi.fn(),
    handleToggleBackorder: vi.fn(),
    openPalette: vi.fn(),
    openShortcutsHelp: vi.fn(),
    ...overrides,
  };
}

function ids(commands: ResolvedCommand[]): string[] {
  return commands.map((command) => command.id);
}

function byId(
  commands: ResolvedCommand[],
  id: ResolvedCommand["id"],
): ResolvedCommand {
  const found = commands.find((command) => command.id === id);
  if (!found) throw new Error(`Missing resolved command: ${id}`);
  return found;
}

function expectShortcut(command: ResolvedCommand, keys: string) {
  expect(command.shortcut).toBe(keys);
  expect(command.hint).toBe(formatShortcut(keys));
  expect(command.ariaKeyshortcuts).toBe(ariaKeyshortcuts(keys));
}

function expectNoShortcutHint(command: ResolvedCommand) {
  expect(command.hint).toBeUndefined();
  expect(command.ariaKeyshortcuts).toBeUndefined();
}

const GLOBAL_IDS = [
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
  "shortcut-help",
] as const;

const GO_COMMANDS = [
  ["go-overview", "overview", "mod+1"],
  ["go-requests", "requests", "mod+2"],
  ["go-backorders", "backorders", "mod+3"],
  ["go-suppliers", "suppliers", "mod+4"],
  ["go-whats-new", "whatsNew", "mod+5"],
  ["go-settings", "settings", "mod+6"],
] as const;

describe("resolveCommands", () => {
  describe("surface placements", () => {
    it("returns the global commands for the title bar menu", () => {
      const commands = resolveCommands(createRuntime(), "menu");
      expect(ids(commands)).toEqual(GLOBAL_IDS);
      expect(byId(commands, "new-order").groupLabel).toBe(
        GROUP_LABELS.order,
      );
      expect(byId(commands, "go-overview").groupLabel).toBe(GROUP_LABELS.go);
      expect(byId(commands, "appearance-light").groupLabel).toBe(
        GROUP_LABELS.appearance,
      );
      expect(byId(commands, "shortcut-help").groupLabel).toBe(
        GROUP_LABELS.help,
      );
      expect(ids(commands)).not.toContain("open-palette");
      expect(ids(commands)).not.toContain("request-advance");
    });

    it("returns global and selected request commands for the palette", () => {
      const commands = resolveCommands(createRuntime(), "palette");
      expect(ids(commands)).toEqual([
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
        "shortcut-help",
      ]);
      expect(byId(commands, "request-advance").groupLabel).toBe(
        GROUP_LABELS.request,
      );
    });

    it("returns only target commands for context menus", () => {
      const runtime = createRuntime();
      expect(
        ids(
          resolveCommands(runtime, "request-context", {
            kind: "request",
            id: "REQ-1",
          }),
        ),
      ).toEqual(["request-advance", "request-cancel"]);
      expect(
        ids(
          resolveCommands(runtime, "backorder-context", {
            kind: "backorder",
            id: "BO-1",
          }),
        ),
      ).toEqual(["backorder-toggle"]);
    });

    it("returns only active shortcuts for help under catalog groups", () => {
      const commands = resolveCommands(createRuntime(), "help");
      expect(ids(commands)).toEqual([
        "new-order",
        "go-overview",
        "go-requests",
        "go-backorders",
        "go-suppliers",
        "go-whats-new",
        "go-settings",
        "toggle-theme",
        "request-advance",
        "shortcut-help",
        "open-palette",
      ]);
      expect(byId(commands, "open-palette").group).toBe("shortcut-only");
      expect(byId(commands, "open-palette").groupLabel).toBe(
        GROUP_LABELS["shortcut-only"],
      );
      expect(byId(commands, "open-palette").label).toBe(
        "Open command palette",
      );
      expect(byId(commands, "request-advance").groupLabel).toBe(
        GROUP_LABELS.request,
      );
      expect(byId(commands, "shortcut-help").groupLabel).toBe(
        GROUP_LABELS.help,
      );
      for (const command of commands) {
        expect(command.groupLabel).toBe(GROUP_LABELS[command.group]);
        expectShortcut(command, command.shortcut as string);
      }
      expect(ids(commands)).not.toContain("appearance-light");
      expect(ids(commands)).not.toContain("appearance-dark");
      expect(ids(commands)).not.toContain("request-cancel");
      expect(ids(commands)).not.toContain("backorder-toggle");
    });
  });

  describe("route and selection rules", () => {
    it("never exposes request commands on /requests/new", () => {
      const runtime = createRuntime({
        pathname: "/requests/new",
        selectedRequestId: "REQ-1",
      });
      const palette = resolveCommands(runtime, "palette");
      expect(ids(palette)).not.toContain("request-advance");
      expect(ids(palette)).not.toContain("request-cancel");

      const context = resolveCommands(runtime, "request-context", {
        kind: "request",
        id: "REQ-1",
      });
      expect(context).toEqual([]);
    });

    it("requires pathname exactly /requests for request commands", () => {
      for (const pathname of ["/requests/", "/requests/new", "/backorders"]) {
        const runtime = createRuntime({ pathname });
        expect(ids(resolveCommands(runtime, "palette"))).not.toContain(
          "request-advance",
        );
        expect(
          ids(
            resolveCommands(runtime, "request-context", {
              kind: "request",
              id: "REQ-1",
            }),
          ),
        ).toEqual([]);
      }
    });

    it("shows the palette Request group only when a request is selected", () => {
      for (const selectedRequestId of [null, "MISSING"]) {
        const commands = resolveCommands(
          createRuntime({ selectedRequestId }),
          "palette",
        );
        expect(ids(commands)).not.toContain("request-advance");
        expect(ids(commands)).not.toContain("request-cancel");
      }
    });

    it("disables New special order on /requests/new and hides its hint", () => {
      const ready = resolveCommands(createRuntime(), "menu");
      const readyNewOrder = byId(ready, "new-order");
      expect(readyNewOrder.enabled).toBe(true);
      expectShortcut(readyNewOrder, "mod+n");

      const blocked = resolveCommands(
        createRuntime({ pathname: "/requests/new" }),
        "menu",
      );
      const blockedNewOrder = byId(blocked, "new-order");
      expect(blockedNewOrder.enabled).toBe(false);
      expect(blockedNewOrder.shortcut).toBe("mod+n");
      expectNoShortcutHint(blockedNewOrder);
    });

    it("keeps request commands available from the selected request in the palette", () => {
      const commands = resolveCommands(createRuntime(), "palette");
      const advance = byId(commands, "request-advance");
      expect(advance.enabled).toBe(true);
      expect(advance.label).toBe("Confirm with supplier");
      expectShortcut(advance, "mod+enter");
    });
  });

  describe("workspace readiness", () => {
    const NOT_READY_STATES: {
      label: string;
      workspace: CommandWorkspaceState;
    }[] = [
      {
        label: "absent",
        workspace: { hasSnapshot: false, loading: false, failed: false },
      },
      {
        label: "loading without a snapshot",
        workspace: { hasSnapshot: false, loading: true, failed: false },
      },
      {
        label: "failed",
        workspace: { hasSnapshot: false, loading: false, failed: true },
      },
      {
        label: "loading with a snapshot",
        workspace: { hasSnapshot: true, loading: true, failed: false },
      },
      {
        label: "failed with a snapshot",
        workspace: { hasSnapshot: true, loading: false, failed: true },
      },
    ];

    it.each(NOT_READY_STATES)(
      "disables workspace commands while $label",
      ({ workspace }) => {
        const runtime = createRuntime({ workspace });

        const menu = resolveCommands(runtime, "menu");
        expect(ids(menu)).toEqual(GLOBAL_IDS);
        expect(byId(menu, "new-order").enabled).toBe(false);
        for (const [id] of GO_COMMANDS) {
          expect(byId(menu, id).enabled).toBe(false);
          expectNoShortcutHint(byId(menu, id));
        }
        expectNoShortcutHint(byId(menu, "new-order"));
        expect(byId(menu, "appearance-light").enabled).toBe(true);
        expect(byId(menu, "appearance-dark").enabled).toBe(true);
        expect(byId(menu, "toggle-theme").enabled).toBe(true);
        expectShortcut(byId(menu, "toggle-theme"), "mod+shift+l");
        expect(byId(menu, "shortcut-help").enabled).toBe(true);
        expectShortcut(byId(menu, "shortcut-help"), "f1");

        const palette = resolveCommands(runtime, "palette");
        const advance = byId(palette, "request-advance");
        expect(advance.enabled).toBe(false);
        expect(advance.label).toBe("Confirm with supplier");
        expectNoShortcutHint(advance);
        expect(byId(palette, "request-cancel").enabled).toBe(false);
        expect(byId(palette, "toggle-theme").enabled).toBe(true);
        expect(byId(palette, "shortcut-help").enabled).toBe(true);

        const context = resolveCommands(runtime, "request-context", {
          kind: "request",
          id: "REQ-1",
        });
        expect(byId(context, "request-advance").enabled).toBe(false);
        expect(byId(context, "request-cancel").enabled).toBe(false);
        expectNoShortcutHint(byId(context, "request-advance"));

        const backorderContext = resolveCommands(runtime, "backorder-context", {
          kind: "backorder",
          id: "BO-1",
        });
        expect(byId(backorderContext, "backorder-toggle").enabled).toBe(false);

        expect(ids(resolveCommands(runtime, "help"))).toEqual([
          "toggle-theme",
          "shortcut-help",
          "open-palette",
        ]);
      },
    );
  });

  describe("request status rules", () => {
    const STATUS_CASES: {
      status: RequestStatus;
      advanceLabel: string;
      advanceEnabled: boolean;
      cancelEnabled: boolean;
    }[] = [
      {
        status: "requested",
        advanceLabel: "Confirm with supplier",
        advanceEnabled: true,
        cancelEnabled: true,
      },
      {
        status: "confirmed",
        advanceLabel: "Mark as ordered",
        advanceEnabled: true,
        cancelEnabled: true,
      },
      {
        status: "ordered",
        advanceLabel: "Mark in transit",
        advanceEnabled: true,
        cancelEnabled: true,
      },
      {
        status: "in_transit",
        advanceLabel: "Mark ready for pickup",
        advanceEnabled: true,
        cancelEnabled: true,
      },
      {
        status: "ready",
        advanceLabel: "Mark collected",
        advanceEnabled: true,
        cancelEnabled: false,
      },
      {
        status: "collected",
        advanceLabel: COMMAND_COPY.advanceRequestFallback,
        advanceEnabled: false,
        cancelEnabled: false,
      },
      {
        status: "cancelled",
        advanceLabel: COMMAND_COPY.advanceRequestFallback,
        advanceEnabled: false,
        cancelEnabled: false,
      },
    ];

    it.each(STATUS_CASES)(
      "resolves $status for palette and request context",
      ({ status, advanceLabel, advanceEnabled, cancelEnabled }) => {
        const runtime = createRuntime({
          requests: [makeRequest({ status })],
          selectedRequestId: "REQ-1",
        });

        const palette = resolveCommands(runtime, "palette");
        const paletteAdvance = byId(palette, "request-advance");
        const paletteCancel = byId(palette, "request-cancel");
        expect(paletteAdvance.label).toBe(advanceLabel);
        expect(paletteAdvance.enabled).toBe(advanceEnabled);
        expect(paletteCancel.label).toBe("Cancel request");
        expect(paletteCancel.enabled).toBe(cancelEnabled);
        if (advanceEnabled) {
          expectShortcut(paletteAdvance, "mod+enter");
        } else {
          expectNoShortcutHint(paletteAdvance);
        }
        expect(paletteCancel.shortcut).toBeUndefined();
        expectNoShortcutHint(paletteCancel);

        const context = resolveCommands(runtime, "request-context", {
          kind: "request",
          id: "REQ-1",
        });
        const contextAdvance = byId(context, "request-advance");
        const contextCancel = byId(context, "request-cancel");
        expect(contextAdvance.label).toBe(advanceLabel);
        expect(contextAdvance.enabled).toBe(advanceEnabled);
        expect(contextCancel.enabled).toBe(cancelEnabled);
        expect(contextAdvance.shortcut).toBe("mod+enter");
        expectNoShortcutHint(contextAdvance);
        expect(contextCancel.shortcut).toBeUndefined();
        expectNoShortcutHint(contextCancel);
      },
    );

    it("omits the advance shortcut from help when there is no next step", () => {
      const runtime = createRuntime({
        requests: [makeRequest({ status: "collected" })],
        selectedRequestId: "REQ-1",
      });
      const help = resolveCommands(runtime, "help");
      expect(ids(help)).not.toContain("request-advance");
    });

    it("uses the selected request fallback label when help has a next step", () => {
      const runtime = createRuntime({
        requests: [makeRequest({ status: "ready" })],
        selectedRequestId: "REQ-1",
      });
      const help = resolveCommands(runtime, "help");
      const advance = byId(help, "request-advance");
      expect(advance.label).toBe("Mark collected");
      expectShortcut(advance, "mod+enter");
    });
  });

  describe("context targets and live status", () => {
    it("runs actions for the context target id without reading selection", () => {
      const runtime = createRuntime({
        requests: [
          makeRequest({ id: "REQ-1", status: "requested" }),
          makeRequest({ id: "REQ-2", status: "ordered" }),
        ],
        selectedRequestId: "REQ-1",
      });
      const context = resolveCommands(runtime, "request-context", {
        kind: "request",
        id: "REQ-2",
      });
      const advance = byId(context, "request-advance");
      const cancel = byId(context, "request-cancel");
      expect(advance.label).toBe("Mark in transit");
      expect(advance.enabled).toBe(true);
      expect(cancel.enabled).toBe(true);

      advance.run();
      cancel.run();
      expect(runtime.handleAdvance).toHaveBeenCalledTimes(1);
      expect(runtime.handleAdvance).toHaveBeenCalledWith("REQ-2");
      expect(runtime.handleCancel).toHaveBeenCalledTimes(1);
      expect(runtime.handleCancel).toHaveBeenCalledWith("REQ-2");
    });

    it("resolves a terminal context target even when another request is active", () => {
      const runtime = createRuntime({
        requests: [
          makeRequest({ id: "REQ-1", status: "requested" }),
          makeRequest({ id: "REQ-2", status: "collected" }),
        ],
        selectedRequestId: "REQ-1",
      });
      const context = resolveCommands(runtime, "request-context", {
        kind: "request",
        id: "REQ-2",
      });
      const advance = byId(context, "request-advance");
      expect(advance.label).toBe("Advance request");
      expect(advance.enabled).toBe(false);
      expect(byId(context, "request-cancel").enabled).toBe(false);
      advance.run();
      expect(runtime.handleAdvance).not.toHaveBeenCalled();
    });

    it("resolves backorder state from the card target only", () => {
      const runtime = createRuntime({
        backorders: [
          makeBackorder({ id: "BO-1", state: "active" }),
          makeBackorder({ id: "BO-2", state: "resolved" }),
        ],
      });

      const active = resolveCommands(runtime, "backorder-context", {
        kind: "backorder",
        id: "BO-1",
      });
      const activeToggle = byId(active, "backorder-toggle");
      expect(activeToggle.label).toBe("Resolve");
      expect(activeToggle.icon).toBe(Check);
      expect(activeToggle.enabled).toBe(true);
      expect(activeToggle.shortcut).toBeUndefined();
      expectNoShortcutHint(activeToggle);

      const resolved = resolveCommands(runtime, "backorder-context", {
        kind: "backorder",
        id: "BO-2",
      });
      const resolvedToggle = byId(resolved, "backorder-toggle");
      expect(resolvedToggle.label).toBe("Reopen");
      expect(resolvedToggle.icon).toBe(RotateCcw);
      expect(resolvedToggle.enabled).toBe(true);

      resolvedToggle.run();
      expect(runtime.handleToggleBackorder).toHaveBeenCalledTimes(1);
      expect(runtime.handleToggleBackorder).toHaveBeenCalledWith("BO-2");
    });

    it("returns no context commands for missing or mismatched targets", () => {
      const runtime = createRuntime();
      expect(
        resolveCommands(runtime, "request-context", {
          kind: "request",
          id: "MISSING",
        }),
      ).toEqual([]);
      expect(
        resolveCommands(runtime, "request-context", {
          kind: "backorder",
          id: "BO-1",
        }),
      ).toEqual([]);
      expect(resolveCommands(runtime, "request-context")).toEqual([]);
      expect(
        resolveCommands(runtime, "backorder-context", {
          kind: "backorder",
          id: "MISSING",
        }),
      ).toEqual([]);
      expect(
        resolveCommands(runtime, "backorder-context", {
          kind: "request",
          id: "REQ-1",
        }),
      ).toEqual([]);
      expect(resolveCommands(runtime, "backorder-context")).toEqual([]);
    });
  });

  describe("shortcut hints and accessibility text", () => {
    it("uses the SDK formatter for menu hints and omits keyless hints", () => {
      const menu = resolveCommands(createRuntime(), "menu");
      expectShortcut(byId(menu, "new-order"), "mod+n");
      for (const [id, , shortcut] of GO_COMMANDS) {
        expectShortcut(byId(menu, id), shortcut);
      }
      expectShortcut(byId(menu, "toggle-theme"), "mod+shift+l");
      expectShortcut(byId(menu, "shortcut-help"), "f1");

      for (const id of ["appearance-light", "appearance-dark"] as const) {
        const command = byId(menu, id);
        expect(command.shortcut).toBeUndefined();
        expectNoShortcutHint(command);
      }
    });

    it("omits hints for disabled commands and context scoped bindings", () => {
      const blocked = resolveCommands(
        createRuntime({ pathname: "/requests/new" }),
        "menu",
      );
      expect(byId(blocked, "new-order").enabled).toBe(false);
      expectNoShortcutHint(byId(blocked, "new-order"));

      const terminalRuntime = createRuntime({
        requests: [makeRequest({ status: "cancelled" })],
        selectedRequestId: "REQ-1",
      });
      const palette = resolveCommands(terminalRuntime, "palette");
      const paletteAdvance = byId(palette, "request-advance");
      expect(paletteAdvance.enabled).toBe(false);
      expect(paletteAdvance.shortcut).toBe("mod+enter");
      expectNoShortcutHint(paletteAdvance);

      const context = resolveCommands(terminalRuntime, "request-context", {
        kind: "request",
        id: "REQ-1",
      });
      expect(byId(context, "request-advance").shortcut).toBe("mod+enter");
      expectNoShortcutHint(byId(context, "request-advance"));
    });

    it("shows active help entries with SDK hints and aria keyshortcuts", () => {
      const help = resolveCommands(createRuntime(), "help");
      for (const command of help) {
        expect(command.shortcut).toBeDefined();
        expectShortcut(command, command.shortcut as string);
      }
    });
  });

  describe("actions", () => {
    it("does not run handlers while resolving commands", () => {
      const runtime = createRuntime();
      resolveCommands(runtime, "menu");
      resolveCommands(runtime, "palette");
      resolveCommands(runtime, "request-context", {
        kind: "request",
        id: "REQ-1",
      });
      resolveCommands(runtime, "backorder-context", {
        kind: "backorder",
        id: "BO-1",
      });
      resolveCommands(runtime, "help");

      expect(runtime.navigate).not.toHaveBeenCalled();
      expect(runtime.setTheme).not.toHaveBeenCalled();
      expect(runtime.toggleTheme).not.toHaveBeenCalled();
      expect(runtime.handleAdvance).not.toHaveBeenCalled();
      expect(runtime.handleCancel).not.toHaveBeenCalled();
      expect(runtime.handleToggleBackorder).not.toHaveBeenCalled();
      expect(runtime.openPalette).not.toHaveBeenCalled();
      expect(runtime.openShortcutsHelp).not.toHaveBeenCalled();
    });

    it("runs menu commands through existing navigation, theme, and help handlers", () => {
      const runtime = createRuntime();
      const menu = resolveCommands(runtime, "menu");

      byId(menu, "new-order").run();
      expect(runtime.navigate).toHaveBeenLastCalledWith("/requests/new");

      for (const [id, view] of GO_COMMANDS) {
        byId(menu, id).run();
        expect(runtime.navigate).toHaveBeenLastCalledWith(VIEW_PATH[view]);
      }

      byId(menu, "appearance-light").run();
      expect(runtime.setTheme).toHaveBeenLastCalledWith("light");
      byId(menu, "appearance-dark").run();
      expect(runtime.setTheme).toHaveBeenLastCalledWith("dark");
      byId(menu, "toggle-theme").run();
      expect(runtime.toggleTheme).toHaveBeenCalledTimes(1);
      byId(menu, "shortcut-help").run();
      expect(runtime.openShortcutsHelp).toHaveBeenCalledTimes(1);
    });

    it("runs palette request and help commands through existing handlers", () => {
      const runtime = createRuntime();
      const palette = resolveCommands(runtime, "palette");
      byId(palette, "request-advance").run();
      expect(runtime.handleAdvance).toHaveBeenCalledWith("REQ-1");
      byId(palette, "request-cancel").run();
      expect(runtime.handleCancel).toHaveBeenCalledWith("REQ-1");

      const help = resolveCommands(runtime, "help");
      byId(help, "open-palette").run();
      expect(runtime.openPalette).toHaveBeenCalledTimes(1);
    });

    it("keeps appearance, help, and palette available while workspace commands are disabled", () => {
      const workspace: CommandWorkspaceState = {
        hasSnapshot: false,
        loading: true,
        failed: false,
      };
      const runtime = createRuntime({ workspace });
      const menu = resolveCommands(runtime, "menu");
      byId(menu, "new-order").run();
      byId(menu, "go-overview").run();
      expect(runtime.navigate).not.toHaveBeenCalled();

      byId(menu, "appearance-dark").run();
      expect(runtime.setTheme).toHaveBeenCalledWith("dark");
      byId(menu, "toggle-theme").run();
      expect(runtime.toggleTheme).toHaveBeenCalledTimes(1);
      byId(menu, "shortcut-help").run();
      expect(runtime.openShortcutsHelp).toHaveBeenCalledTimes(1);

      const palette = resolveCommands(runtime, "palette");
      byId(palette, "request-advance").run();
      byId(palette, "request-cancel").run();
      expect(runtime.handleAdvance).not.toHaveBeenCalled();
      expect(runtime.handleCancel).not.toHaveBeenCalled();

      const backorderContext = resolveCommands(runtime, "backorder-context", {
        kind: "backorder",
        id: "BO-1",
      });
      byId(backorderContext, "backorder-toggle").run();
      expect(runtime.handleToggleBackorder).not.toHaveBeenCalled();

      const help = resolveCommands(runtime, "help");
      byId(help, "open-palette").run();
      expect(runtime.openPalette).toHaveBeenCalledTimes(1);
    });

    it("does nothing when disabled commands are run", () => {
      const blockedRuntime = createRuntime({ pathname: "/requests/new" });
      const blockedMenu = resolveCommands(blockedRuntime, "menu");
      byId(blockedMenu, "new-order").run();
      expect(blockedRuntime.navigate).not.toHaveBeenCalled();

      const terminalRuntime = createRuntime({
        requests: [makeRequest({ status: "collected" })],
        selectedRequestId: "REQ-1",
      });
      const terminalContext = resolveCommands(
        terminalRuntime,
        "request-context",
        { kind: "request", id: "REQ-1" },
      );
      byId(terminalContext, "request-advance").run();
      byId(terminalContext, "request-cancel").run();
      expect(terminalRuntime.handleAdvance).not.toHaveBeenCalled();
      expect(terminalRuntime.handleCancel).not.toHaveBeenCalled();
    });
  });
});
