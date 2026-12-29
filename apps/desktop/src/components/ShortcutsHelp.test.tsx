// @vitest-environment jsdom
import { act, useMemo, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { shortcuts } from "@ui-sdk/react/shortcuts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMMAND_DEFINITIONS,
  COMMAND_SHORTCUTS,
} from "../commands/catalog";
import {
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
import { isViewPathActive, VIEW_PATH } from "../lib/routes";
import type {
  Backorder,
  RequestStatus,
  SpecialRequest,
  ViewId,
} from "../lib/types";
import { AppMenu } from "./AppMenu";
import { ShortcutsHelp } from "./ShortcutsHelp";

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const READY: CommandWorkspaceState = {
  hasSnapshot: true,
  loading: false,
  failed: false,
};

const LOADING: CommandWorkspaceState = {
  hasSnapshot: false,
  loading: true,
  failed: false,
};

const FAILED: CommandWorkspaceState = {
  hasSnapshot: false,
  loading: false,
  failed: true,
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

function currentViewOf(pathname: string): ViewId | null {
  for (const view of Object.keys(VIEW_PATH) as ViewId[]) {
    if (isViewPathActive(pathname, view)) return view;
  }
  return null;
}

interface HarnessOptions {
  pathname?: string;
  workspaceState?: CommandWorkspaceState;
  requests?: SpecialRequest[];
  selectedRequestId?: string | null;
}

interface HarnessControls {
  setWorkspace: (state: CommandWorkspaceState) => void;
  setRequests: (requests: SpecialRequest[]) => void;
  setSelectedRequestId: (id: string | null) => void;
  navigate: (path: string) => void;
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
  const navigateRef: { current?: (path: string) => void } = {};
  let latestValue: CommandShellValue | null = null;

  function Chrome() {
    const shell = useCommandShell();
    latestValue = shell;
    return (
      <>
        <AppMenu
          commands={shell.menuCommands}
          currentView={currentViewOf(shell.runtime.pathname)}
          theme={shell.runtime.theme}
          onOpenChange={shell.onMenuOpenChange}
        />
        <ShortcutsHelp />
      </>
    );
  }

  function Harness() {
    const { theme, setTheme, toggleTheme } = useTheme();
    const pathname = useRouterState({
      select: (state) => state.location.pathname,
    });
    const navigate = useNavigate();
    navigateRef.current = (path) => {
      void navigate({ to: path } as Parameters<typeof navigate>[0]);
    };
    const [workspaceState, setWorkspaceState] = useState(initialWorkspace);
    const [requests, setRequestsState] = useState(initialRequests);
    const [selectedRequestId, setSelectedRequestIdState] =
      useState(initialSelected);
    stateActions.setWorkspace = setWorkspaceState;
    stateActions.setRequests = setRequestsState;
    stateActions.setSelectedRequestId = setSelectedRequestIdState;

    const value = useMemo<WorkspaceContextValue>(
      () => ({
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
      }),
      [theme, setTheme, toggleTheme, workspaceState, requests, selectedRequestId],
    );

    return (
      <WorkspaceContext.Provider value={value}>
        <CommandShellProvider>
          <Chrome />
          <button type="button" data-testid="opener">
            Opener
          </button>
          <input type="text" data-testid="search" aria-label="Search" />
          <main data-workspace-main="" tabIndex={-1} data-route={pathname}>
            Workspace
          </main>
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
      navigate: (path) => navigateRef.current?.(path),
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
    await new Promise((resolve) => setTimeout(resolve, 25));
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

function pointerClick(element: Element) {
  act(() => {
    element.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, button: 0 }),
    );
    element.dispatchEvent(
      new PointerEvent("pointerup", { bubbles: true, button: 0 }),
    );
    (element as HTMLElement).click();
  });
}

function click(element: Element) {
  act(() => {
    (element as HTMLElement).click();
  });
  return flush();
}

function helpDialog(): HTMLElement | null {
  const dialogs = Array.from(
    document.querySelectorAll('[role="dialog"]'),
  ) as HTMLElement[];
  return (
    dialogs.find((dialog) =>
      dialog.textContent?.includes(SHELL_COPY.shortcutsTitle),
    ) ?? null
  );
}

function requireHelpDialog(): HTMLElement {
  const dialog = helpDialog();
  if (!dialog) throw new Error("Missing keyboard shortcuts help dialog");
  return dialog;
}

async function openHelpFromF1(target: EventTarget): Promise<HTMLElement> {
  if (target instanceof HTMLElement) {
    act(() => target.focus());
  }
  key(target, "F1");
  await flush();
  await settleTimers();
  return requireHelpDialog();
}

async function closeHelpWithEscape(dialog: HTMLElement) {
  key(dialog, "Escape");
  await flush();
  await settleTimers();
}

function rowById(
  id: string,
  root: HTMLElement = requireHelpDialog(),
): HTMLElement | null {
  return root.querySelector(
    `[data-slot="shortcut-row"][data-command-id="${id}"]`,
  ) as HTMLElement | null;
}

function requireRow(
  id: string,
  root: HTMLElement = requireHelpDialog(),
): HTMLElement {
  const row = rowById(id, root);
  if (!row) throw new Error(`Missing shortcut row: ${id}`);
  return row;
}

function rowLabel(row: HTMLElement): string {
  return (
    row.querySelector('[data-slot="shortcut-label"]')?.textContent?.trim() ?? ""
  );
}

function rowHint(row: HTMLElement): string {
  return (
    row.querySelector('[data-slot="shortcut-hint"]')?.textContent?.trim() ?? ""
  );
}

function groupInfo(root: HTMLElement = requireHelpDialog()): {
  group: string;
  label: string;
  ids: string[];
}[] {
  return Array.from(
    root.querySelectorAll('[data-slot="shortcut-group"]'),
  ).map((section) => ({
    group: section.getAttribute("data-group") ?? "",
    label:
      section
        .querySelector('[data-slot="shortcut-group-label"]')
        ?.textContent?.trim() ?? "",
    ids: Array.from(
      section.querySelectorAll('[data-slot="shortcut-row"]'),
    ).map((row) => row.getAttribute("data-command-id") ?? ""),
  }));
}

function menuContent(): HTMLElement {
  const element = document.querySelector(
    '[data-slot="menu-content"]',
  ) as HTMLElement | null;
  if (!element) throw new Error("Missing open app menu content");
  return element;
}

function menuItemByText(
  text: string,
  root: HTMLElement = menuContent(),
): HTMLElement {
  const items = Array.from(
    root.querySelectorAll(
      '[role="menuitem"], [role="menuitemradio"], [data-slot="menu-trigger"]',
    ),
  ) as HTMLElement[];
  const found = items.find((item) => item.textContent?.includes(text));
  if (!found) throw new Error(`Missing menu item: ${text}`);
  return found;
}

function paletteInput(): HTMLInputElement {
  const element = document.querySelector(
    "#command-palette-search",
  ) as HTMLInputElement | null;
  if (!element) throw new Error("Missing command palette input");
  return element;
}

function paletteRowByLabel(label: string): HTMLElement {
  const dialog = Array.from(
    document.querySelectorAll('[role="dialog"]'),
  ).find((element) => element.querySelector("#command-palette-search"));
  if (!dialog) throw new Error("Missing command palette dialog");
  const rows = Array.from(
    dialog.querySelectorAll('[role="option"]'),
  ) as HTMLElement[];
  const row = rows.find((item) => {
    const text =
      item.querySelector('[data-slot="command-item-text"]')?.textContent?.trim() ??
      item.textContent?.trim();
    return text === label;
  });
  if (!row) throw new Error(`Missing palette row: ${label}`);
  return row;
}

describe("ShortcutsHelp", () => {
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
    vi.restoreAllMocks();
  });

  it("opens from F1 on the page and in an input with accessible copy and focus return", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    const dialog = await openHelpFromF1(opener);

    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    expect(dialog.getAttribute("role")).toBe("dialog");
    const title = document.getElementById(
      dialog.getAttribute("aria-labelledby") ?? "",
    );
    expect(title?.textContent).toBe(SHELL_COPY.shortcutsTitle);
    const description = document.getElementById(
      dialog.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe(SHELL_COPY.shortcutsDescription);
    expect(dialog.contains(document.activeElement)).toBe(true);

    const close = dialog.querySelector(
      `button[aria-label="${SHELL_COPY.shortcutsClose}"]`,
    ) as HTMLButtonElement | null;
    expect(close).not.toBeNull();
    close?.focus();
    key(close as HTMLButtonElement, "Tab");
    expect(dialog.contains(document.activeElement)).toBe(true);

    await click(close as HTMLButtonElement);
    await settleTimers();
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(opener);

    const input = document.createElement("input");
    document.body.appendChild(input);
    const secondDialog = await openHelpFromF1(input);
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    expect(secondDialog.contains(document.activeElement)).toBe(true);

    input.remove();
    await closeHelpWithEscape(secondDialog);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    const trigger = harness.container.querySelector(
      "[data-app-menu-trigger]",
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(trigger);
    expect(
      warn.mock.calls.some((call) =>
        String(call[0]).includes("registered twice"),
      ),
    ).toBe(false);
  });

  it("lists only active catalog shortcuts grouped with labels, icons, descriptions, and hints", async () => {
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const dialog = await openHelpFromF1(document.body);

    const groups = groupInfo(dialog);
    expect(groups.map((group) => group.label)).toEqual([
      GROUP_LABELS.order,
      GROUP_LABELS.go,
      GROUP_LABELS.appearance,
      GROUP_LABELS.request,
      GROUP_LABELS.help,
      GROUP_LABELS["shortcut-only"],
    ]);
    expect(
      groups.find((group) => group.group === "shortcut-only")?.ids,
    ).toEqual(["open-palette"]);
    expect(groups.map((group) => group.ids)).toEqual([
      ["new-order"],
      [
        "go-overview",
        "go-requests",
        "go-backorders",
        "go-suppliers",
        "go-whats-new",
        "go-settings",
      ],
      ["toggle-theme"],
      ["request-advance"],
      ["shortcut-help"],
      ["open-palette"],
    ]);

    const definitions = new Map(
      COMMAND_DEFINITIONS.map((definition) => [definition.id, definition]),
    );
    for (const group of groups) {
      for (const id of group.ids) {
        const definition = definitions.get(id as typeof COMMAND_DEFINITIONS[number]["id"]);
        expect(definition).toBeDefined();
        if (!definition?.shortcut) throw new Error(`Keyless row: ${id}`);
        const row = requireRow(id, dialog);
        if (id === "request-advance") {
          expect(rowLabel(row)).toBe("Confirm with supplier");
        } else {
          expect(rowLabel(row)).toBe(definition.label);
        }
        expect(
          row.querySelector('[data-slot="shortcut-description"]')?.textContent,
        ).toBe(definition.description);
        expect(
          row.querySelector('[data-slot="shortcut-icon"] svg'),
        ).not.toBeNull();
        expect(rowHint(row)).toBe(formatShortcut(definition.shortcut));
        expect(
          row.querySelector('[data-slot="shortcut-hint"]')?.getAttribute("dir"),
        ).toBe("ltr");
        expect(row.getAttribute("aria-keyshortcuts")).toBe(
          ariaKeyshortcuts(definition.shortcut),
        );
      }
    }

    for (const keyless of [
      "appearance-light",
      "appearance-dark",
      "request-cancel",
      "backorder-toggle",
    ]) {
      expect(rowById(keyless, dialog)).toBeNull();
    }
    expect(dialog.textContent).not.toContain("Cancel request");
    expect(dialog.textContent).not.toContain("Resolve or Reopen");
    expect(
      requireRow("request-advance", dialog).querySelector("[data-mirror]"),
    ).not.toBeNull();
  });

  it("adds Advance only on exact /requests with an eligible selection and refreshes while open", async () => {
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const dialog = await openHelpFromF1(document.body);
    expect(rowById("request-advance", dialog)).not.toBeNull();

    await act(async () => {
      harness.controls.setRequests([makeRequest("REQ-1", "cancelled")]);
    });
    await flush();
    expect(rowById("request-advance", dialog)).toBeNull();
    expect(groupInfo(dialog).map((group) => group.label)).not.toContain(
      GROUP_LABELS.request,
    );

    await act(async () => {
      harness.controls.setRequests([makeRequest("REQ-1", "requested")]);
    });
    await flush();
    expect(rowLabel(requireRow("request-advance", dialog))).toBe(
      "Confirm with supplier",
    );

    await act(async () => {
      harness.controls.setSelectedRequestId(null);
    });
    await flush();
    expect(rowById("request-advance", dialog)).toBeNull();

    await act(async () => {
      harness.controls.setSelectedRequestId("REQ-1");
    });
    await flush();
    expect(rowById("request-advance", dialog)).not.toBeNull();

    await act(async () => {
      harness.controls.navigate("/requests/new");
      await Promise.resolve();
    });
    await flush();
    expect(rowById("request-advance", dialog)).toBeNull();
    expect(rowById("new-order", dialog)).toBeNull();
    expect(rowById("go-overview", dialog)).not.toBeNull();
  });

  it("works while loading or failed and drops workspace only shortcuts per route", async () => {
    const harness = await mountHarness({
      pathname: "/requests/new",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const dialog = await openHelpFromF1(document.body);

    expect(groupInfo(dialog).map((group) => group.label)).toEqual([
      GROUP_LABELS.go,
      GROUP_LABELS.appearance,
      GROUP_LABELS.help,
      GROUP_LABELS["shortcut-only"],
    ]);
    expect(rowById("new-order", dialog)).toBeNull();
    expect(rowById("request-advance", dialog)).toBeNull();
    expect(rowById("toggle-theme", dialog)).not.toBeNull();
    expect(rowById("shortcut-help", dialog)).not.toBeNull();
    expect(rowById("open-palette", dialog)).not.toBeNull();

    await closeHelpWithEscape(dialog);
    await act(async () => {
      harness.controls.setWorkspace(LOADING);
    });
    await flush();

    const loadingDialog = await openHelpFromF1(document.body);
    expect(groupInfo(loadingDialog).map((group) => group.label)).toEqual([
      GROUP_LABELS.appearance,
      GROUP_LABELS.help,
      GROUP_LABELS["shortcut-only"],
    ]);
    for (const id of [
      "new-order",
      "go-overview",
      "go-settings",
      "request-advance",
    ]) {
      expect(rowById(id, loadingDialog)).toBeNull();
    }

    await act(async () => {
      harness.controls.setWorkspace(FAILED);
    });
    await flush();
    expect(groupInfo(loadingDialog).map((group) => group.ids)).toEqual([
      ["toggle-theme"],
      ["shortcut-help"],
      ["open-palette"],
    ]);
  });

  it("matches the active SDK shortcuts and pauses page shortcuts while open", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    await flush();

    const catalogKeys = new Set(
      COMMAND_SHORTCUTS.map((entry) => entry.shortcut),
    );
    const sdkEntries = shortcuts
      .list()
      .filter((entry) => catalogKeys.has(entry.keys));
    const active = harness.latest().activeShortcuts;
    expect(active.map((entry) => entry.keys).sort()).toEqual(
      sdkEntries.map((entry) => entry.keys).sort(),
    );
    const sdkByKeys = new Map(sdkEntries.map((entry) => [entry.keys, entry]));
    for (const entry of active) {
      expect(entry).toEqual(sdkByKeys.get(entry.keys));
    }

    const dialog = await openHelpFromF1(document.body);
    const shortcutsBefore = active.length;
    key(dialog, "k", { ctrlKey: true });
    key(dialog, "n", { ctrlKey: true });
    key(dialog, "2", { ctrlKey: true });
    key(dialog, "l", { ctrlKey: true, shiftKey: true });
    key(dialog, "Enter", { ctrlKey: true });
    key(dialog, "F1");
    await flush();
    await settleTimers();

    expect(harness.pathname()).toBe("/requests");
    expect(harness.latest().runtime.theme).toBe("light");
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    expect(harness.handlers.advance).not.toHaveBeenCalled();
    expect(harness.latest().activeShortcuts.length).toBe(shortcutsBefore);

    await closeHelpWithEscape(dialog);
    key(document.body, "k", { ctrlKey: true });
    await flush();
    await settleTimers();
    expect(harness.latest().paletteOpen).toBe(true);
    expect(
      warn.mock.calls.some((call) =>
        String(call[0]).includes("registered twice"),
      ),
    ).toBe(false);
  });

  it("opens from the title bar Help menu item with an F1 hint and returns focus to the menu button", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const trigger = harness.container.querySelector(
      "[data-app-menu-trigger]",
    ) as HTMLButtonElement;

    pointerClick(trigger);
    await flush();
    const content = menuContent();
    expect(content.textContent).toContain(GROUP_LABELS.help);
    const item = menuItemByText(SHELL_COPY.shortcutsTitle, content);
    expect(item.getAttribute("aria-keyshortcuts")).toBe(
      ariaKeyshortcuts("f1"),
    );
    const hint = item.querySelector('[data-slot="menu-shortcut"]');
    expect(hint?.textContent).toBe(formatShortcut("f1"));
    expect(hint?.getAttribute("dir")).toBe("ltr");

    pointerClick(item);
    await flush();
    await settleTimers();
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    const dialog = requireHelpDialog();

    await closeHelpWithEscape(dialog);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens from the palette Help row and keeps focus in help until it closes", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    opener.focus();
    key(opener, "k", { ctrlKey: true });
    await flush();
    await settleTimers();
    expect(harness.latest().paletteOpen).toBe(true);
    expect(paletteInput()).toBeTruthy();

    await click(paletteRowByLabel(SHELL_COPY.shortcutsTitle));
    await flush();
    await settleTimers();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(harness.latest().shortcutsHelpOpen).toBe(true);
    const dialog = requireHelpDialog();
    expect(document.querySelectorAll('[role="dialog"]').length).toBe(1);
    expect(dialog.contains(document.activeElement)).toBe(true);

    await closeHelpWithEscape(dialog);
    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    const trigger = harness.container.querySelector(
      "[data-app-menu-trigger]",
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on outside press and returns focus to the opener", async () => {
    const harness = await mountHarness();
    cleanup = harness.cleanup;
    const opener = harness.container.querySelector(
      '[data-testid="opener"]',
    ) as HTMLButtonElement;
    await openHelpFromF1(opener);

    act(() => {
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 1,
          clientY: 1,
        }),
      );
      document.body.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          clientX: 1,
          clientY: 1,
        }),
      );
    });
    await flush();
    await settleTimers();

    expect(harness.latest().shortcutsHelpOpen).toBe(false);
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("fits the viewport with internal scrolling and logical RTL alignment with LTR hints", async () => {
    document.documentElement.dir = "rtl";
    const harness = await mountHarness({
      pathname: "/requests",
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    const dialog = await openHelpFromF1(document.body);

    expect(dialog.className).toContain("w-[min(560px,calc(100vw-24px))]");
    expect(dialog.className).toContain("max-h-[calc(100vh-24px)]");
    expect(dialog.className).toContain("flex-col");
    expect(dialog.className).not.toContain("left-");
    expect(dialog.className).not.toContain("right-");

    const list = dialog.querySelector('[data-slot="shortcut-list"]');
    expect(list?.className).toContain("overflow-y-auto");
    expect(list?.className).toContain("min-h-0");
    expect(list?.className).toContain("flex-1");

    const heading = dialog.querySelector('[data-slot="shortcut-group-label"]');
    expect(heading?.className).toContain("text-start");
    expect(heading?.className).not.toContain("text-left");

    const advance = requireRow("request-advance", dialog);
    expect(advance.className).toContain("text-start");
    const icon = advance.querySelector('[data-slot="shortcut-icon"]');
    expect(icon?.getAttribute("data-mirror")).toBe("");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    const hint = advance.querySelector('[data-slot="shortcut-hint"]');
    expect(hint?.getAttribute("dir")).toBe("ltr");
    expect(hint?.textContent).toBe(formatShortcut("mod+enter"));

    const overviewIcon = requireRow("go-overview", dialog).querySelector(
      '[data-slot="shortcut-icon"]',
    );
    expect(overviewIcon?.hasAttribute("data-mirror")).toBe(false);
  });
});
