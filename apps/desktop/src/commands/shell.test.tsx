// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CommandShellProvider,
  useCommandShell,
  type CommandShellValue,
} from "./index";
import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from "../context/workspace";
import { useTheme } from "../hooks/useTheme";
import type {
  Backorder,
  RequestStatus,
  SpecialRequest,
} from "../lib/types";
import type { CommandWorkspaceState } from "./types";

function makeRequest(
  id: string,
  status: RequestStatus = "requested",
): SpecialRequest {
  return {
    id,
    medicine: "Amoxicillin",
    strength: "500 mg",
    form: "Capsule",
    quantity: 1,
    customerId: "CUS-1",
    supplierId: "SUP-1",
    status,
    priority: "routine",
    requestedAt: "2026-01-01T00:00:00.000Z",
    expectedAt: null,
    notes: "",
    activity: [],
  };
}

function makeBackorder(id: string): Backorder {
  return {
    id,
    medicine: "Amoxicillin",
    strength: "500 mg",
    form: "Capsule",
    supplierId: "SUP-1",
    state: "active",
    startedAt: "2026-01-01T00:00:00.000Z",
    expectedAt: null,
    affectedRequestIds: ["REQ-1"],
    note: "",
  };
}

interface ShellHarnessOptions {
  pathname?: string;
  workspaceState?: CommandWorkspaceState;
  requests?: SpecialRequest[];
  backorders?: Backorder[];
  selectedRequestId?: string | null;
}

interface ShellHarnessResult {
  router: ReturnType<typeof createRouter>;
  latest: () => CommandShellValue;
  handlers: {
    advance: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    toggleBackorder: ReturnType<typeof vi.fn>;
  };
  cleanup: () => Promise<void>;
}

const READY: CommandWorkspaceState = {
  hasSnapshot: true,
  loading: false,
  failed: false,
};

async function renderShell(
  options: ShellHarnessOptions = {},
): Promise<ShellHarnessResult> {
  const handlers = {
    advance: vi.fn(),
    cancel: vi.fn(),
    toggleBackorder: vi.fn(),
  };
  let latestValue: CommandShellValue | null = null;

  function Probe() {
    latestValue = useCommandShell();
    return null;
  }

  function Harness() {
    const { theme, setTheme, toggleTheme } = useTheme();
    const value: WorkspaceContextValue = {
      theme,
      setTheme,
      toggleTheme,
      workspaceState: options.workspaceState ?? READY,
      realtimeStatus: "live",
      customers: [],
      suppliers: [],
      requests: options.requests ?? [],
      backorders: options.backorders ?? [],
      selectedRequestId: options.selectedRequestId ?? null,
      setSelectedRequestId: vi.fn(),
      handleCreate: vi.fn(async () => null),
      handleAdvance: handlers.advance,
      handleCancel: handlers.cancel,
      handleToggleBackorder: handlers.toggleBackorder,
      handleReset: vi.fn(async () => true),
    };
    return (
      <WorkspaceContext.Provider value={value}>
        <CommandShellProvider>
          <Probe />
        </CommandShellProvider>
      </WorkspaceContext.Provider>
    );
  }

  const rootRoute = createRootRoute({ component: Harness });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({
      initialEntries: [options.pathname ?? "/"],
    }),
  });

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <RouterProvider router={router as never} /> as ReactNode,
    );
    await router.load();
    await Promise.resolve();
  });

  return {
    router: router as never,
    latest: () => {
      if (!latestValue) throw new Error("Shell has not rendered yet");
      return latestValue;
    },
    handlers,
    cleanup: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function pressKey(
  key: string,
  options: {
    ctrlKey?: boolean;
    shiftKey?: boolean;
    metaKey?: boolean;
    target?: EventTarget;
  } = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: options.ctrlKey ?? false,
    shiftKey: options.shiftKey ?? false,
    metaKey: options.metaKey ?? false,
    bubbles: true,
    cancelable: true,
  });
  act(() => {
    (options.target ?? document.body).dispatchEvent(event);
  });
  return event;
}

describe("command shell shortcuts", () => {
  let cleanup: (() => Promise<void>) | null = null;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("dir");
  });

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    vi.restoreAllMocks();
  });

  it("registers every catalog shortcut once without duplicate warnings", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const harness = await renderShell();
    cleanup = harness.cleanup;

    expect(harness.latest().globalCommands.length).toBeGreaterThanOrEqual(11);
    expect(warn.mock.calls.some((call) => String(call[0]).includes("registered twice"))).toBe(
      false,
    );
  });

  it("navigates with new order and view shortcuts", async () => {
    const harness = await renderShell({ pathname: "/" });
    cleanup = harness.cleanup;

    pressKey("n", { ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/requests/new");

    pressKey("n", { ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/requests/new");

    for (const [key, path] of [
      ["1", "/"],
      ["2", "/requests"],
      ["3", "/backorders"],
      ["4", "/suppliers"],
      ["5", "/whats-new"],
      ["6", "/settings"],
    ] as const) {
      pressKey(key, { ctrlKey: true });
      await act(async () => {
        await Promise.resolve();
      });
      expect(harness.router.state.location.pathname).toBe(path);
    }
  });

  it("toggles and persists the theme with mod+shift+l", async () => {
    localStorage.setItem("pharmacy-backorders.theme", "light");
    const harness = await renderShell();
    cleanup = harness.cleanup;

    expect(harness.latest().runtime.theme).toBe("light");
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().runtime.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("advances only on exact /requests with an eligible selected request", async () => {
    const eligible = await renderShell({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = eligible.cleanup;

    pressKey("Enter", { ctrlKey: true });
    expect(eligible.handlers.advance).toHaveBeenCalledWith("REQ-1");

    await eligible.cleanup();
    cleanup = null;

    const newPage = await renderShell({
      pathname: "/requests/new",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = newPage.cleanup;
    pressKey("Enter", { ctrlKey: true });
    expect(newPage.handlers.advance).not.toHaveBeenCalled();

    await newPage.cleanup();
    cleanup = null;

    const terminal = await renderShell({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "cancelled")],
      selectedRequestId: "REQ-1",
    });
    cleanup = terminal.cleanup;
    pressKey("Enter", { ctrlKey: true });
    expect(terminal.handlers.advance).not.toHaveBeenCalled();
  });

  it("opens palette and help state with mod+k and f1", async () => {
    const harness = await renderShell();
    cleanup = harness.cleanup;
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);

    pressKey("k", { ctrlKey: true });
    expect(harness.latest().paletteOpen).toBe(true);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);

    pressKey("F1");
    expect(harness.latest().shortcutsHelpOpen).toBe(false);

    act(() => {
      harness.latest().closePalette();
    });
    pressKey("F1");
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
  });

  it("keeps theme, help, and palette active while workspace commands are disabled", async () => {
    const loading = await renderShell({
      workspaceState: { hasSnapshot: false, loading: true, failed: false },
    });
    cleanup = loading.cleanup;

    pressKey("n", { ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(loading.router.state.location.pathname).toBe("/");

    pressKey("2", { ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(loading.router.state.location.pathname).toBe("/");

    pressKey("F1");
    expect(loading.latest().shortcutsHelpOpen).toBe(true);
    act(() => {
      loading.latest().closeShortcutsHelp();
    });
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(loading.latest().runtime.theme).toBe("dark");

    pressKey("k", { ctrlKey: true });
    expect(loading.latest().paletteOpen).toBe(true);
    pressKey("F1");
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(loading.latest().shortcutsHelpOpen).toBe(false);
    expect(loading.latest().runtime.theme).toBe("dark");
  });

  it("keeps workspace commands disabled after a workspace load failure", async () => {
    const failed = await renderShell({
      workspaceState: { hasSnapshot: false, loading: false, failed: true },
    });
    cleanup = failed.cleanup;

    pressKey("n", { ctrlKey: true });
    pressKey("2", { ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(failed.router.state.location.pathname).toBe("/");

    pressKey("F1");
    expect(failed.latest().shortcutsHelpOpen).toBe(true);
    act(() => {
      failed.latest().closeShortcutsHelp();
    });
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(failed.latest().runtime.theme).toBe("dark");

    pressKey("k", { ctrlKey: true });
    expect(failed.latest().paletteOpen).toBe(true);
    pressKey("F1");
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(failed.latest().shortcutsHelpOpen).toBe(false);
    expect(failed.latest().runtime.theme).toBe("dark");
  });

  it("runs target commands through the shell action", async () => {
    const harness = await renderShell({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      backorders: [makeBackorder("BO-1")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    act(() => {
      harness.latest().run("request-advance");
    });
    expect(harness.handlers.advance).toHaveBeenCalledWith("REQ-1");

    act(() => {
      harness.latest().run("request-cancel");
      harness.latest().run("backorder-toggle", {
        kind: "backorder",
        id: "BO-1",
      });
    });
    expect(harness.handlers.cancel).toHaveBeenCalledWith("REQ-1");
    expect(harness.handlers.toggleBackorder).toHaveBeenCalledWith("BO-1");

    act(() => {
      harness.latest().run("go-settings");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/settings");
  });

  it("follows input rules for modifier shortcuts and f1", async () => {
    const harness = await renderShell();
    cleanup = harness.cleanup;

    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    pressKey("n", { ctrlKey: true, target: input });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/requests/new");

    pressKey("F1", { target: input });
    expect(harness.latest().shortcutsHelpOpen).toBe(true);

    pressKey("n", { target: input });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/requests/new");

    pressKey("4");
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.router.state.location.pathname).toBe("/requests/new");
    input.remove();
  });

  it("exposes active shortcuts with descriptions for enabled commands", async () => {
    const harness = await renderShell({ pathname: "/requests/new" });
    cleanup = harness.cleanup;

    const keys = harness.latest().activeShortcuts.map((entry) => entry.keys);
    expect(keys).toContain("mod+k");
    expect(keys).toContain("f1");
    expect(keys).toContain("mod+shift+l");
    expect(keys).not.toContain("mod+n");
    const helpShortcut = harness.latest().activeShortcuts.find(
      (entry) => entry.keys === "f1",
    );
    expect(helpShortcut?.description).toBe(
      "Show the keyboard shortcuts that are active right now.",
    );
    expect(helpShortcut?.hint).toContain("F1");

    act(() => {
      harness.latest().onMenuOpenChange(true);
    });
    expect(harness.latest().activeShortcuts).toEqual([]);
  });

  it("blocks global shortcuts while a menu is open", async () => {
    const harness = await renderShell();
    cleanup = harness.cleanup;

    act(() => {
      harness.latest().onMenuOpenChange(true);
    });
    expect(harness.latest().menuOpenCount).toBe(1);

    pressKey("k", { ctrlKey: true });
    pressKey("F1");
    pressKey("l", { ctrlKey: true, shiftKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    expect(harness.latest().runtime.theme).toBe("light");

    act(() => {
      harness.latest().onMenuOpenChange(false);
    });
    expect(harness.latest().menuOpenCount).toBe(0);
    pressKey("k", { ctrlKey: true });
    expect(harness.latest().paletteOpen).toBe(true);
  });
});
