// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
  useRouterState,
} from "@tanstack/react-router";
import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMMAND_COPY,
  CommandShellProvider,
  GROUP_LABELS,
  SHELL_COPY,
  useCommandShell,
  type CommandShellValue,
  type CommandWorkspaceState,
} from "../commands";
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

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const READY: CommandWorkspaceState = {
  hasSnapshot: true,
  loading: false,
  failed: false,
};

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

interface HarnessOptions {
  pathname?: string;
  workspaceState?: CommandWorkspaceState;
  requests?: SpecialRequest[];
  selectedRequestId?: string | null;
  destinationMain?: boolean;
}

interface HarnessControls {
  setWorkspace: (state: CommandWorkspaceState) => void;
  setRequests: (requests: SpecialRequest[]) => void;
  setSelectedRequestId: (id: string | null) => void;
}

interface MountedHarness {
  container: HTMLDivElement;
  controls: HarnessControls;
  latest: () => CommandShellValue;
  pathname: () => string;
  handlers: {
    advance: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    toggleBackorder: ReturnType<typeof vi.fn>;
  };
  cleanup: () => Promise<void>;
}

async function mountHarness(
  options: HarnessOptions = {},
): Promise<MountedHarness> {
  const initialPathname = options.pathname ?? "/";
  const initialWorkspace = options.workspaceState ?? READY;
  const initialRequests = options.requests ?? [];
  const initialSelected = options.selectedRequestId ?? null;
  const destinationMain = options.destinationMain ?? true;
  const handlers = {
    advance: vi.fn(),
    cancel: vi.fn(),
    toggleBackorder: vi.fn(),
  };
  const stateActions: {
    setWorkspace?: (state: CommandWorkspaceState) => void;
    setRequests?: (requests: SpecialRequest[]) => void;
    setSelectedRequestId?: (id: string | null) => void;
  } = {};
  let latestValue: CommandShellValue | null = null;

  function Probe() {
    latestValue = useCommandShell();
    return null;
  }

  function Harness() {
    const { theme, setTheme, toggleTheme } = useTheme();
    const pathname = useRouterState({
      select: (state) => state.location.pathname,
    });
    const [workspaceState, setWorkspaceState] = useState(initialWorkspace);
    const [requests, setRequestsState] = useState(initialRequests);
    const [selectedRequestId, setSelectedRequestIdState] =
      useState(initialSelected);
    stateActions.setWorkspace = setWorkspaceState;
    stateActions.setRequests = setRequestsState;
    stateActions.setSelectedRequestId = setSelectedRequestIdState;

    const value: WorkspaceContextValue = {
      theme,
      setTheme,
      toggleTheme,
      workspaceState,
      realtimeStatus: "live",
      customers: [],
      suppliers: [],
      requests,
      backorders: [] as Backorder[],
      selectedRequestId,
      setSelectedRequestId: setSelectedRequestIdState,
      handleCreate: vi.fn(async () => null),
      handleAdvance: handlers.advance,
      handleCancel: handlers.cancel,
      handleToggleBackorder: handlers.toggleBackorder,
      handleReset: vi.fn(async () => true),
    };

    return (
      <WorkspaceContext.Provider value={value}>
        <CommandShellProvider>
          <button
            type="button"
            data-app-menu-trigger=""
            aria-label={SHELL_COPY.appMenuTrigger}
          >
            {SHELL_COPY.appMenuTrigger}
          </button>
          {pathname === initialPathname ? (
            <button type="button" data-testid="opener">
              Opener
            </button>
          ) : null}
          {destinationMain ? (
            <main data-workspace-main="" tabIndex={-1}>
              Workspace
            </main>
          ) : null}
          <Probe />
        </CommandShellProvider>
      </WorkspaceContext.Provider>
    );
  }

  const rootRoute = createRootRoute({ component: Harness });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [initialPathname] }),
  });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(<RouterProvider router={router as never} /> as ReactNode);
    await router.load();
    await Promise.resolve();
  });

  return {
    container,
    controls: {
      setWorkspace: (state) => stateActions.setWorkspace?.(state),
      setRequests: (requests) => stateActions.setRequests?.(requests),
      setSelectedRequestId: (id) => stateActions.setSelectedRequestId?.(id),
    },
    latest: () => {
      if (!latestValue) throw new Error("Shell has not rendered yet");
      return latestValue;
    },
    pathname: () => router.state.location.pathname,
    handlers,
    cleanup: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function flush() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function settleTimers() {
  return act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
}

function key(
  target: EventTarget,
  name: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function dialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"]');
}

function requireDialog(): HTMLElement {
  const element = dialog();
  if (!element) throw new Error("Missing command palette dialog");
  return element;
}

function paletteInput(root: HTMLElement = requireDialog()): HTMLInputElement {
  const element = root.querySelector(
    "#command-palette-search",
  ) as HTMLInputElement | null;
  if (!element) throw new Error("Missing command palette search input");
  return element;
}

function allRows(root: HTMLElement = requireDialog()): HTMLElement[] {
  return Array.from(root.querySelectorAll('[role="option"]')).filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );
}

function visibleRows(root: HTMLElement = requireDialog()): HTMLElement[] {
  return allRows(root).filter(
    (row) => !row.hasAttribute("hidden") && !row.closest("[hidden]"),
  );
}

function rowLabel(row: HTMLElement): string {
  return (
    row.querySelector('[data-slot="command-item-text"]')?.textContent?.trim() ??
    row.textContent?.trim() ??
    ""
  );
}

function rowByLabel(
  label: string,
  root: HTMLElement = requireDialog(),
): HTMLElement {
  const row = visibleRows(root).find((item) => rowLabel(item) === label);
  if (!row) {
    throw new Error(
      `Missing visible row: ${label}. Found: ${visibleRows(root)
        .map(rowLabel)
        .join(", ")}`,
    );
  }
  return row;
}

function visibleLabels(root: HTMLElement = requireDialog()): string[] {
  return visibleRows(root).map(rowLabel);
}

function groupLabels(root: HTMLElement = requireDialog()): string[] {
  return Array.from(
    root.querySelectorAll('[data-slot="command-group-label"]'),
  )
    .filter((element) => !element.closest("[hidden]"))
    .map((element) => element.textContent?.trim() ?? "");
}

function typeQuery(input: HTMLInputElement, query: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return flush();
}

async function openPalette(
  harness: MountedHarness,
  target?: HTMLElement | null,
): Promise<HTMLInputElement> {
  const trigger = target ?? harness.container.querySelector('[data-testid="opener"]');
  const eventTarget = trigger ?? document.body;
  if (trigger instanceof HTMLElement) {
    act(() => trigger.focus());
  }
  key(eventTarget, "k", { ctrlKey: true });
  await flush();
  await settleTimers();
  return paletteInput();
}

function click(element: Element) {
  act(() => {
    (element as HTMLElement).click();
  });
  return flush();
}

describe("CommandPalette", () => {
  let cleanup: (() => Promise<void>) | null = null;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("dir");
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    HTMLElement.prototype.showPopover = function () {
      this.style.display = "block";
    };
    HTMLElement.prototype.hidePopover = function () {
      this.style.removeProperty("display");
    };
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = () => {};
    }
  });

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    document.documentElement.removeAttribute("dir");
    vi.unstubAllGlobals();
  });

  it("opens mod+k with catalog groups, copy, hints, and keyboard row operation", async () => {
    localStorage.setItem("pharmacy-backorders.theme", "light");
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const input = await openPalette(harness);

    expect(harness.latest().paletteOpen).toBe(true);
    const root = requireDialog();
    expect(root.getAttribute("aria-modal")).toBe("true");
    const titleId = root.getAttribute("aria-labelledby");
    const descriptionId = root.getAttribute("aria-describedby");
    expect(titleId).toBeTruthy();
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(titleId ?? "")?.textContent).toBe(
      SHELL_COPY.paletteTitle,
    );
    expect(document.getElementById(descriptionId ?? "")?.textContent).toBe(
      SHELL_COPY.paletteDescription,
    );
    expect(input.getAttribute("aria-label")).toBe(SHELL_COPY.paletteSearchLabel);
    expect(
      root.querySelector(`button[aria-label="${SHELL_COPY.paletteClose}"]`),
    ).not.toBeNull();
    expect(document.activeElement).toBe(input);

    expect(groupLabels(root)).toEqual([
      GROUP_LABELS.order,
      GROUP_LABELS.go,
      GROUP_LABELS.appearance,
      GROUP_LABELS.help,
    ]);
    expect(visibleLabels(root)).toEqual([
      "New special order",
      "Overview",
      "Special orders",
      "Backorders",
      "Suppliers",
      "What's new",
      "Settings",
      "Light",
      "Dark",
      "Toggle theme",
      "Keyboard shortcuts",
    ]);
    expect(visibleLabels(root)).not.toContain("Open command palette");

    const newOrder = rowByLabel("New special order", root);
    expect(newOrder.getAttribute("aria-keyshortcuts")).toBe(
      ariaKeyshortcuts("mod+n"),
    );
    const newOrderHint = newOrder.querySelector(
      '[data-slot="command-shortcut"]',
    );
    expect(newOrderHint?.textContent).toBe(formatShortcut("mod+n"));
    expect(newOrderHint?.getAttribute("dir")).toBe("ltr");
    expect(newOrder.className).toContain("focus-visual");

    const light = rowByLabel("Light", root);
    expect(light.querySelector('[data-slot="command-shortcut"]')).toBeNull();
    expect(light.getAttribute("aria-keyshortcuts")).toBeNull();

    const toggleTheme = rowByLabel("Toggle theme", root);
    expect(toggleTheme.getAttribute("aria-keyshortcuts")).toBe(
      ariaKeyshortcuts("mod+shift+l"),
    );
    expect(
      toggleTheme.querySelector('[data-slot="command-shortcut"]')?.textContent,
    ).toBe(formatShortcut("mod+shift+l"));

    await typeQuery(input, "toggle");
    expect(visibleLabels(root)).toEqual(["Toggle theme"]);
    const highlighted = root.querySelector('[role="option"][data-highlighted]');
    expect(highlighted).not.toBeNull();
    expect(highlighted?.getAttribute("aria-selected")).toBe("true");
    expect(highlighted?.className).toContain("focus-visual");

    key(input, "Enter");
    await flush();
    await settleTimers();
    expect(dialog()).toBeNull();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().runtime.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("filters by label and keywords, shows the empty state, and leaves plain input alone", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const input = await openPalette(harness);
    const root = requireDialog();

    await typeQuery(input, "shortage");
    expect(visibleLabels(root)).toEqual(["Backorders"]);
    expect(groupLabels(root)).toEqual([GROUP_LABELS.go]);

    await typeQuery(input, "settings");
    expect(visibleLabels(root)).toEqual(["Settings"]);

    await typeQuery(input, "nothing matches this");
    expect(visibleRows(root)).toEqual([]);
    const empty = root.querySelector('[data-slot="command-empty"]');
    expect(empty?.textContent).toBe(SHELL_COPY.paletteEmpty);
    expect(empty?.hasAttribute("data-empty")).toBe(true);

    await typeQuery(input, "dark");
    expect(input.value).toBe("dark");
    expect(visibleLabels(root)).toEqual(["Dark", "Toggle theme"]);
    expect(harness.pathname()).toBe("/");
    expect(harness.latest().runtime.theme).toBe("light");

    await typeQuery(input, "2");
    expect(input.value).toBe("2");
    expect(harness.pathname()).toBe("/");
    expect(harness.latest().runtime.theme).toBe("light");

    await click(
      root.querySelector(
        `button[aria-label="${SHELL_COPY.paletteClose}"]`,
      ) as HTMLButtonElement,
    );
    await flush();
    await settleTimers();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(dialog()).toBeNull();
    expect(harness.pathname()).toBe("/");
  });

  it("shows the Request group only on exact /requests with a selection and updates it live", async () => {
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const input = await openPalette(harness);
    const root = requireDialog();

    expect(groupLabels(root)).toEqual([
      GROUP_LABELS.order,
      GROUP_LABELS.go,
      GROUP_LABELS.appearance,
      GROUP_LABELS.request,
      GROUP_LABELS.help,
    ]);
    expect(rowLabel(rowByLabel("Confirm with supplier", root))).toBe(
      "Confirm with supplier",
    );
    expect(rowByLabel("Cancel request", root)).toBeTruthy();
    const advance = rowByLabel("Confirm with supplier", root);
    const cancel = rowByLabel("Cancel request", root);
    expect(advance.getAttribute("aria-disabled")).toBeNull();
    expect(cancel.getAttribute("aria-disabled")).toBeNull();
    expect(advance.getAttribute("aria-keyshortcuts")).toBe(
      ariaKeyshortcuts("mod+enter"),
    );
    expect(advance.querySelector('[data-mirror]')).not.toBeNull();
    expect(cancel.querySelector('[data-slot="command-shortcut"]')).toBeNull();

    await act(async () => {
      harness.controls.setRequests([makeRequest("REQ-1", "ready")]);
    });
    await flush();
    const readyAdvance = rowByLabel("Mark collected", root);
    expect(rowByLabel("Cancel request", root).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(readyAdvance.getAttribute("aria-disabled")).toBeNull();

    await act(async () => {
      harness.controls.setRequests([makeRequest("REQ-1", "cancelled")]);
    });
    await flush();
    const terminalAdvance = rowByLabel(
      COMMAND_COPY.advanceRequestFallback,
      root,
    );
    const terminalCancel = rowByLabel("Cancel request", root);
    expect(terminalAdvance.getAttribute("aria-disabled")).toBe("true");
    expect(terminalCancel.getAttribute("aria-disabled")).toBe("true");
    expect(terminalAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      terminalAdvance.querySelector('[data-slot="command-shortcut"]'),
    ).toBeNull();
    expect(visibleLabels(root)).not.toContain("Mark collected");

    await click(terminalAdvance);
    await click(terminalCancel);
    expect(harness.handlers.advance).not.toHaveBeenCalled();
    expect(harness.handlers.cancel).not.toHaveBeenCalled();
    expect(harness.latest().paletteOpen).toBe(true);
    expect(dialog()).not.toBeNull();

    await act(async () => {
      harness.controls.setSelectedRequestId(null);
    });
    await flush();
    expect(groupLabels(root)).toEqual([
      GROUP_LABELS.order,
      GROUP_LABELS.go,
      GROUP_LABELS.appearance,
      GROUP_LABELS.help,
    ]);
    expect(visibleLabels(root)).not.toContain("Cancel request");
    expect(visibleLabels(root)).not.toContain(
      COMMAND_COPY.advanceRequestFallback,
    );

    await act(async () => {
      harness.controls.setSelectedRequestId("REQ-1");
      harness.controls.setRequests([makeRequest("REQ-1", "requested")]);
    });
    await flush();
    expect(groupLabels(root)).toContain(GROUP_LABELS.request);
    expect(rowByLabel("Confirm with supplier", root)).toBeTruthy();
    expect(input.isConnected).toBe(true);
  });

  it("omits the Request group on other routes, /requests/new, and without a request", async () => {
    const cases: HarnessOptions[] = [
      {
        pathname: "/requests/new",
        requests: [makeRequest("REQ-1", "requested")],
        selectedRequestId: "REQ-1",
      },
      {
        pathname: "/backorders",
        requests: [makeRequest("REQ-1", "requested")],
        selectedRequestId: "REQ-1",
      },
      {
        pathname: "/requests",
        requests: [makeRequest("REQ-1", "requested")],
        selectedRequestId: null,
      },
      {
        pathname: "/requests",
        requests: [],
        selectedRequestId: "REQ-1",
      },
    ];

    for (const options of cases) {
      const harness = await mountHarness(options);
      cleanup = harness.cleanup;
      await openPalette(harness);
      const root = requireDialog();
      expect(groupLabels(root)).not.toContain(GROUP_LABELS.request);
      expect(visibleLabels(root)).not.toContain("Cancel request");
      expect(visibleLabels(root)).not.toContain(
        COMMAND_COPY.advanceRequestFallback,
      );
      await cleanup();
      cleanup = null;
    }
  });

  it("runs request actions with the selected id, runs navigation, and ignores disabled commands", async () => {
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    await openPalette(harness);

    await click(rowByLabel("Confirm with supplier"));
    expect(harness.handlers.advance).toHaveBeenCalledWith("REQ-1");
    expect(harness.latest().paletteOpen).toBe(false);

    await openPalette(harness);
    await click(rowByLabel("Cancel request"));
    expect(harness.handlers.cancel).toHaveBeenCalledWith("REQ-1");
    expect(harness.latest().paletteOpen).toBe(false);

    await openPalette(harness);
    await click(rowByLabel("New special order"));
    await flush();
    expect(harness.pathname()).toBe("/requests/new");
    expect(harness.latest().paletteOpen).toBe(false);

    await openPalette(harness);
    const newOrder = rowByLabel("New special order");
    expect(newOrder.getAttribute("aria-disabled")).toBe("true");
    expect(newOrder.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(newOrder.querySelector('[data-slot="command-shortcut"]')).toBeNull();
    await click(newOrder);
    expect(harness.pathname()).toBe("/requests/new");
    expect(harness.latest().paletteOpen).toBe(true);

    const settings = rowByLabel("Settings");
    await click(settings);
    await flush();
    expect(harness.pathname()).toBe("/settings");
    expect(harness.latest().paletteOpen).toBe(false);
  });

  it("closes the palette before opening help so dialogs do not stack", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    await openPalette(harness);
    expect(dialog()).not.toBeNull();

    await click(rowByLabel("Keyboard shortcuts"));
    await flush();
    await settleTimers();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    expect(document.querySelectorAll('[role="dialog"]').length).toBe(0);
  });

  it("closes with Escape without running commands and restores the connected opener", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    const input = await openPalette(harness, opener);
    await typeQuery(input, "dark");

    key(input, "Escape");
    await flush();
    await settleTimers();

    expect(harness.latest().paletteOpen).toBe(false);
    expect(dialog()).toBeNull();
    expect(harness.pathname()).toBe("/");
    expect(harness.latest().runtime.theme).toBe("light");
    expect(harness.handlers.advance).not.toHaveBeenCalled();
    expect(opener.isConnected).toBe(true);
    expect(document.activeElement).toBe(opener);
  });

  it("pauses global shortcuts while modal and keeps one runtime binding", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const shortcutsBefore = harness.latest().activeShortcuts.length;
    const input = await openPalette(harness);
    const root = requireDialog();

    key(input, "n", { ctrlKey: true });
    key(input, "2", { ctrlKey: true });
    key(input, "l", { ctrlKey: true, shiftKey: true });
    key(root, "Enter", { ctrlKey: true });
    key(input, "F1");
    await flush();
    await settleTimers();

    expect(harness.pathname()).toBe("/requests");
    expect(harness.latest().runtime.theme).toBe("light");
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    expect(harness.handlers.advance).not.toHaveBeenCalled();
    expect(harness.latest().activeShortcuts.length).toBe(shortcutsBefore);
    expect(
      warn.mock.calls.some((call) =>
        String(call[0]).includes("registered twice"),
      ),
    ).toBe(false);

    key(input, "Escape");
    await flush();
    await settleTimers();
    expect(dialog()).toBeNull();
    const afterInput = document.createElement("input");
    document.body.appendChild(afterInput);
    afterInput.focus();
    key(afterInput, "n", { ctrlKey: true });
    await flush();
    expect(harness.pathname()).toBe("/requests/new");
    afterInput.remove();
  });

  it("moves focus to the destination main landmark when a chosen command removes the opener", async () => {
    const harness = await mountHarness({ pathname: "/" });
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    const input = await openPalette(harness, opener);
    await typeQuery(input, "settings");

    key(input, "Enter");
    await flush();
    await settleTimers();

    const main = harness.container.querySelector(
      "main[data-workspace-main]",
    ) as HTMLElement;
    expect(main.tabIndex).toBe(-1);
    expect(opener.isConnected).toBe(false);
    expect(harness.pathname()).toBe("/settings");
    expect(document.activeElement).toBe(main);
  });

  it("falls back to the title bar menu button when the opener is removed and no destination main exists", async () => {
    const harness = await mountHarness({
      pathname: "/",
      destinationMain: false,
    });
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    const input = await openPalette(harness, opener);
    await typeQuery(input, "settings");

    key(input, "Enter");
    await flush();
    await settleTimers();

    const trigger = harness.container.querySelector(
      "[data-app-menu-trigger]",
    ) as HTMLButtonElement;
    expect(opener.isConnected).toBe(false);
    expect(harness.pathname()).toBe("/settings");
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps Appearance and Help usable and workspace commands disabled while loading or failed", async () => {
    const harness = await mountHarness({
      workspaceState: { hasSnapshot: false, loading: true, failed: false },
    });
    cleanup = harness.cleanup;
    await openPalette(harness);
    let root = requireDialog();

    for (const label of ["New special order", "Overview", "Settings"]) {
      const row = rowByLabel(label, root);
      expect(row.getAttribute("aria-disabled")).toBe("true");
      expect(row.getAttribute("aria-keyshortcuts")).toBeNull();
      expect(row.querySelector('[data-slot="command-shortcut"]')).toBeNull();
    }
    for (const label of ["Light", "Dark", "Toggle theme", "Keyboard shortcuts"]) {
      expect(rowByLabel(label, root).getAttribute("aria-disabled")).toBeNull();
    }

    await click(rowByLabel("New special order", root));
    expect(harness.pathname()).toBe("/");
    expect(harness.latest().paletteOpen).toBe(true);

    await act(async () => {
      harness.controls.setWorkspace({
        hasSnapshot: false,
        loading: false,
        failed: true,
      });
    });
    await flush();
    expect(rowByLabel("Settings", root).getAttribute("aria-disabled")).toBe(
      "true",
    );

    await click(rowByLabel("Keyboard shortcuts", root));
    await flush();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    act(() => harness.latest().closeShortcutsHelp());

    await openPalette(harness);
    root = requireDialog();
    await click(rowByLabel("Dark", root));
    await flush();
    expect(harness.latest().runtime.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.pathname()).toBe("/");
  });

  it("uses logical layout, left to right hints, mirroring, and the viewport fit recipe under RTL", async () => {
    document.documentElement.dir = "rtl";
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    await openPalette(harness);
    const root = requireDialog();

    expect(root.className).toContain(
      "w-[min(560px,calc(100vw-24px))]",
    );
    expect(root.className).toContain("max-h-[calc(100vh-24px)]");
    expect(root.className).toContain("flex-col");
    expect(root.className).not.toContain("left-");
    expect(root.className).not.toContain("right-");

    const list = root.querySelector('[role="listbox"]');
    expect(list?.className).toContain("overflow-y-auto");
    expect(list?.className).toContain("min-h-0");
    expect(list?.className).toContain("flex-1");

    const advance = rowByLabel("Confirm with supplier", root);
    expect(advance.className).toContain("text-start");
    expect(advance.querySelector('[data-mirror]')).not.toBeNull();
    const hint = rowByLabel("New special order", root).querySelector(
      '[data-slot="command-shortcut"]',
    );
    expect(hint?.getAttribute("dir")).toBe("ltr");
    expect(hint?.className).toContain("ms-auto");
    expect(hint?.className).toContain("ps-4");
  });
});
