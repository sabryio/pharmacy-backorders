// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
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
  type CommandWorkspaceState,
} from "../commands";
import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from "../context/workspace";
import { useTheme } from "../hooks/useTheme";
import { useWorkspaceActions } from "../hooks/useWorkspaceActions";
import type {
  Backorder,
  BackorderState,
  Customer,
  Supplier,
} from "../lib/types";
import { BackordersView } from "./BackordersView";

const rpcMocks = vi.hoisted(() => ({
  advance: vi.fn(),
  cancel: vi.fn(),
  create: vi.fn(),
  toggleBackorder: vi.fn(),
  reset: vi.fn(),
}));

vi.mock("../rpc/hooks", () => ({
  errorMessage: (error: unknown) =>
    error instanceof Error ? error.message : "Something went wrong.",
  useCreateRequest: () => ({ mutateAsync: rpcMocks.create }),
  useAdvanceRequest: () => ({ mutateAsync: rpcMocks.advance }),
  useCancelRequest: () => ({ mutateAsync: rpcMocks.cancel }),
  useToggleBackorder: () => ({ mutateAsync: rpcMocks.toggleBackorder }),
  useResetWorkspace: () => ({ mutateAsync: rpcMocks.reset }),
}));

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const READY: CommandWorkspaceState = {
  hasSnapshot: true,
  loading: false,
  failed: false,
};

const CUSTOMERS: Customer[] = [];

const SUPPLIERS: Supplier[] = [
  {
    id: "SUP-1",
    name: "MedSupply Co",
    contactName: "Omar Saleh",
    phone: "555-0200",
    email: "omar@example.test",
    leadTimeDays: 3,
  },
];

function makeBackorder(
  id: string,
  state: BackorderState = "active",
  medicine = `Medicine ${id}`,
): Backorder {
  return {
    id,
    medicine,
    strength: "500 mg",
    form: "Capsule",
    supplierId: "SUP-1",
    state,
    startedAt: "2026-01-01T00:00:00.000Z",
    expectedAt: "2026-01-10T00:00:00.000Z",
    affectedRequestIds: [],
    note: "Shortage note",
  };
}

interface HarnessOptions {
  pathname?: string;
  workspaceState?: CommandWorkspaceState;
  backorders?: Backorder[];
  selectedRequestId?: string | null;
}

interface MountedHarness {
  container: HTMLDivElement;
  latest: () => CommandShellValue;
  handlers: {
    openRequest: ReturnType<typeof vi.fn>;
    selectRequest: ReturnType<typeof vi.fn>;
  };
  showToast: ReturnType<typeof vi.fn>;
  unmountView: () => Promise<void>;
  cleanup: () => Promise<void>;
}

async function mountHarness(
  options: HarnessOptions = {},
): Promise<MountedHarness> {
  const initialPathname = options.pathname ?? "/backorders";
  const initialWorkspace = options.workspaceState ?? READY;
  const initialBackorders = options.backorders ?? [];
  const initialSelected = options.selectedRequestId ?? "REQ-1";
  const handlers = {
    openRequest: vi.fn(),
    selectRequest: vi.fn(),
  };
  const showToast = vi.fn();
  let latestValue: CommandShellValue | null = null;
  let setViewVisibleRef: (visible: boolean) => void = () => {};

  function Probe() {
    latestValue = useCommandShell();
    return null;
  }

  function Harness() {
    const { theme, setTheme, toggleTheme } = useTheme();
    const [backorders] = useState(initialBackorders);
    const [selectedRequestId, setSelectedRequestId] =
      useState<string | null>(initialSelected);
    const [workspaceState] = useState(initialWorkspace);
    const [viewVisible, setViewVisible] = useState(true);
    setViewVisibleRef = setViewVisible;
    const actions = useWorkspaceActions({
      requests: [],
      backorders,
      showToast,
      onReset: () => {},
    });

    const value: WorkspaceContextValue = {
      theme,
      setTheme,
      toggleTheme,
      workspaceState,
      realtimeStatus: "live",
      customers: CUSTOMERS,
      suppliers: SUPPLIERS,
      requests: [],
      backorders,
      selectedRequestId,
      setSelectedRequestId: (id) => {
        handlers.selectRequest(id);
        setSelectedRequestId(id);
      },
      handleCreate: actions.handleCreate,
      handleAdvance: actions.handleAdvance,
      handleCancel: actions.handleCancel,
      handleToggleBackorder: actions.handleToggleBackorder,
      handleReset: actions.handleReset,
    };

    return (
      <WorkspaceContext.Provider value={value}>
        <CommandShellProvider>
          {viewVisible ? (
            <BackordersView
              suppliers={SUPPLIERS}
              backorders={backorders}
              requests={[]}
              onToggleState={actions.handleToggleBackorder}
              onOpenRequest={handlers.openRequest}
            />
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
    latest: () => {
      if (!latestValue) throw new Error("Shell has not rendered yet");
      return latestValue;
    },
    handlers,
    showToast,
    unmountView: async () => {
      await act(async () => {
        setViewVisibleRef(false);
        await Promise.resolve();
      });
    },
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

function cards(container: ParentNode = document): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'article[data-slot="menu-context-trigger"]',
    ),
  );
}

function cardFor(
  id: string,
  container: ParentNode = document,
): HTMLElement {
  const card = cards(container).find((candidate) =>
    candidate.textContent?.includes(id),
  );
  if (!card) throw new Error(`Missing backorder card: ${id}`);
  return card;
}

function actionButton(card: HTMLElement): HTMLButtonElement {
  const button = Array.from(
    card.querySelectorAll<HTMLButtonElement>("button"),
  ).find((candidate) => {
    const label = candidate.textContent?.trim();
    return label === "Resolve" || label === "Reopen";
  });
  if (!button) throw new Error("Missing backorder action button");
  return button;
}

function menuContent(): HTMLElement {
  const content = document.querySelector(
    '[data-slot="menu-content"]',
  ) as HTMLElement | null;
  if (!content) throw new Error("Missing open context menu");
  return content;
}

function menuItem(label: string): HTMLElement {
  const items = Array.from(
    menuContent().querySelectorAll<HTMLElement>('[role="menuitem"]'),
  );
  const item = items.find((candidate) =>
    candidate.textContent?.includes(label),
  );
  if (!item) {
    throw new Error(
      `Missing menu item: ${label}. Found: ${items
        .map((candidate) => candidate.textContent)
        .join(", ")}`,
    );
  }
  return item;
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

function rightClick(element: Element) {
  act(() => {
    element.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: 40,
        clientY: 80,
      }),
    );
  });
}

function keyboardContextMenu(element: Element) {
  act(() => {
    element.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 0,
        ctrlKey: false,
      }),
    );
  });
}

function activateNativeButton(
  button: HTMLButtonElement,
  activationKey: "Enter" | " ",
) {
  act(() => {
    const down = new KeyboardEvent("keydown", {
      key: activationKey,
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(down);
    if (down.defaultPrevented) return;
    if (activationKey === "Enter") {
      button.click();
      return;
    }
    const up = new KeyboardEvent("keyup", {
      key: activationKey,
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(up);
    if (!up.defaultPrevented) button.click();
  });
}

function highlightedText(): string {
  return (
    document.querySelector("[data-highlighted]")?.textContent?.trim() ?? ""
  );
}

describe("BackorderCard context menu", () => {
  let cleanup: (() => Promise<void>) | null = null;

  beforeEach(() => {
    rpcMocks.advance.mockReset();
    rpcMocks.cancel.mockReset();
    rpcMocks.create.mockReset().mockResolvedValue(null);
    rpcMocks.toggleBackorder.mockReset().mockResolvedValue({});
    rpcMocks.reset.mockReset().mockResolvedValue({});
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

  it("opens on right click over the card and action button without toggling and acts on the card id", async () => {
    const harness = await mountHarness({
      backorders: [
        makeBackorder("BO-1", "active", "Amoxicillin"),
        makeBackorder("BO-2", "resolved", "Ibuprofen"),
      ],
    });
    cleanup = harness.cleanup;

    rightClick(cardFor("BO-1"));
    await flush();

    expect(rpcMocks.toggleBackorder).not.toHaveBeenCalled();
    expect(harness.handlers.openRequest).not.toHaveBeenCalled();
    expect(harness.handlers.selectRequest).not.toHaveBeenCalled();
    expect(harness.latest().menuOpenCount).toBe(1);
    expect(menuContent().querySelectorAll('[role="menuitem"]')).toHaveLength(1);
    expect(menuItem("Resolve")).toBeTruthy();

    pointerClick(menuItem("Resolve"));
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(1);
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledWith("BO-1");
    expect(harness.showToast).toHaveBeenCalledWith(
      "BO-1 marked as resolved.",
    );
    expect(harness.handlers.openRequest).not.toHaveBeenCalled();
    expect(harness.latest().menuOpenCount).toBe(0);
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();

    rightClick(actionButton(cardFor("BO-2")));
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(1);
    expect(harness.latest().menuOpenCount).toBe(1);
    expect(menuItem("Reopen")).toBeTruthy();

    pointerClick(menuItem("Reopen"));
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(2);
    expect(rpcMocks.toggleBackorder).toHaveBeenLastCalledWith("BO-2");
    expect(harness.showToast).toHaveBeenCalledWith(
      "BO-2 reopened as an active shortage.",
    );
    expect(harness.handlers.openRequest).not.toHaveBeenCalled();
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("focuses the card with a visible ring and accessible name and opens from the keyboard", async () => {
    const harness = await mountHarness({
      backorders: [
        makeBackorder("BO-1", "active", "Amoxicillin"),
        makeBackorder("BO-2", "resolved", "Ibuprofen"),
      ],
    });
    cleanup = harness.cleanup;

    const card = cardFor("BO-1");
    expect(card.tagName).toBe("ARTICLE");
    expect(card.tabIndex).toBe(0);
    expect(card.className).toContain("focus-visual");
    expect(card.getAttribute("aria-haspopup")).toBe("menu");
    const cardLabel = card.getAttribute("aria-label") ?? "";
    expect(cardLabel).toContain("Amoxicillin");
    expect(cardLabel).toContain("500 mg");
    expect(cardLabel).toContain("BO-1");
    expect(cardLabel).toContain("Active shortage");
    expect(card.textContent).toContain("MedSupply Co");
    expect(card.textContent).toContain("Shortage note");

    card.focus();
    expect(document.activeElement).toBe(card);

    key(card, "F10", { shiftKey: true });
    keyboardContextMenu(card);
    await flush();
    expect(menuItem("Resolve")).toBeTruthy();
    expect(harness.latest().menuOpenCount).toBe(1);
    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect(document.activeElement).toBe(card);
    expect(harness.latest().menuOpenCount).toBe(0);

    key(card, "ContextMenu");
    keyboardContextMenu(card);
    await flush();
    expect(menuItem("Resolve")).toBeTruthy();
    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect(document.activeElement).toBe(card);

    const button = actionButton(card);
    button.focus();
    expect(document.activeElement).toBe(button);
    key(button, "F10", { shiftKey: true });
    keyboardContextMenu(button);
    await flush();
    expect(menuItem("Resolve")).toBeTruthy();
    expect(rpcMocks.toggleBackorder).not.toHaveBeenCalled();
    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect([card, button]).toContain(document.activeElement);
    expect(harness.latest().menuOpenCount).toBe(0);

    button.focus();
    key(button, "ContextMenu");
    keyboardContextMenu(button);
    await flush();
    expect(menuItem("Resolve")).toBeTruthy();
    expect(rpcMocks.toggleBackorder).not.toHaveBeenCalled();
    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect([card, button]).toContain(document.activeElement);
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("keeps the inner action button label, click, Enter, Space, and toast behavior", async () => {
    const harness = await mountHarness({
      backorders: [
        makeBackorder("BO-1", "active", "Amoxicillin"),
        makeBackorder("BO-2", "resolved", "Ibuprofen"),
      ],
    });
    cleanup = harness.cleanup;

    const activeButton = actionButton(cardFor("BO-1"));
    const resolvedButton = actionButton(cardFor("BO-2"));
    expect(activeButton.textContent?.trim()).toBe("Resolve");
    expect(resolvedButton.textContent?.trim()).toBe("Reopen");

    pointerClick(activeButton);
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(1);
    expect(rpcMocks.toggleBackorder).toHaveBeenLastCalledWith("BO-1");
    expect(harness.showToast).toHaveBeenCalledWith(
      "BO-1 marked as resolved.",
    );
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(harness.latest().menuOpenCount).toBe(0);

    activateNativeButton(resolvedButton, "Enter");
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(2);
    expect(rpcMocks.toggleBackorder).toHaveBeenLastCalledWith("BO-2");
    expect(harness.showToast).toHaveBeenCalledWith(
      "BO-2 reopened as an active shortage.",
    );
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();

    activateNativeButton(activeButton, " ");
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledTimes(3);
    expect(rpcMocks.toggleBackorder).toHaveBeenLastCalledWith("BO-1");
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(harness.handlers.openRequest).not.toHaveBeenCalled();
  });

  it("disables the action item while workspace data is not ready", async () => {
    const harness = await mountHarness({
      workspaceState: { hasSnapshot: false, loading: true, failed: false },
      backorders: [makeBackorder("BO-1", "active")],
    });
    cleanup = harness.cleanup;

    rightClick(cardFor("BO-1"));
    await flush();
    const item = menuItem("Resolve");
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(item.getAttribute("aria-description")).toBe(
      "Resolve or reopen this backorder.",
    );
    expect(
      menuContent().querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();

    pointerClick(item);
    await flush();
    expect(rpcMocks.toggleBackorder).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    key(menuContent(), "Escape");
    await flush();
  });

  it("keeps the workspace error toast when a menu action fails", async () => {
    const harness = await mountHarness({
      backorders: [makeBackorder("BO-1", "active")],
    });
    cleanup = harness.cleanup;
    rpcMocks.toggleBackorder.mockRejectedValueOnce(
      new Error("Workspace unavailable."),
    );

    rightClick(cardFor("BO-1"));
    await flush();
    pointerClick(menuItem("Resolve"));
    await flush();
    await flush();

    expect(rpcMocks.toggleBackorder).toHaveBeenCalledWith("BO-1");
    expect(harness.showToast).toHaveBeenCalledWith(
      "Workspace unavailable.",
      "danger",
    );
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("pauses shell shortcuts while the menu is open and clears state on close and unmount", async () => {
    const harness = await mountHarness({
      backorders: [makeBackorder("BO-1", "active")],
    });
    cleanup = harness.cleanup;

    const shortcutsBefore = harness.latest().activeShortcuts.length;
    expect(shortcutsBefore).toBeGreaterThan(0);
    expect(harness.latest().menuOpenCount).toBe(0);

    rightClick(cardFor("BO-1"));
    await flush();
    expect(harness.latest().menuOpenCount).toBe(1);
    expect(harness.latest().activeShortcuts).toEqual([]);

    key(menuContent(), "k", { ctrlKey: true });
    key(menuContent(), "n", { ctrlKey: true });
    await flush();
    expect(harness.latest().paletteOpen).toBe(false);
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    key(menuContent(), "Escape");
    await flush();
    expect(harness.latest().menuOpenCount).toBe(0);
    expect(harness.latest().activeShortcuts.length).toBe(shortcutsBefore);

    key(document.body, "k", { ctrlKey: true });
    await flush();
    expect(harness.latest().paletteOpen).toBe(true);
    act(() => {
      harness.latest().closePalette();
    });
    await flush();

    rightClick(cardFor("BO-1"));
    await flush();
    expect(harness.latest().menuOpenCount).toBe(1);
    await harness.unmountView();
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("moves with arrow keys and typeahead and keeps logical alignment and accessible copy in RTL", async () => {
    document.documentElement.dir = "rtl";
    const harness = await mountHarness({
      backorders: [
        makeBackorder("BO-1", "active", "Amoxicillin"),
        makeBackorder("BO-2", "resolved", "Ibuprofen"),
      ],
    });
    cleanup = harness.cleanup;

    rightClick(cardFor("BO-1"));
    await flush();
    const activeContent = menuContent();
    expect(activeContent.className).not.toContain("left-");
    expect(activeContent.className).not.toContain("right-");
    const activeItem = menuItem("Resolve");
    expect(activeItem.className).toContain("text-start");
    expect(activeItem.getAttribute("aria-label") ?? activeItem.textContent).toContain(
      "Resolve",
    );
    expect(activeItem.getAttribute("aria-description")).toBe(
      "Resolve or reopen this backorder.",
    );
    expect(activeItem.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(activeItem.querySelector("[data-mirror]")).toBeNull();
    expect(activeContent.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
    expect(activeContent.textContent).not.toContain("Ctrl");
    const activeIcon = activeItem.querySelector("svg")?.innerHTML ?? "";
    expect(activeIcon).not.toBe("");

    key(activeContent, "ArrowDown");
    expect(highlightedText()).toContain("Resolve");
    key(activeContent, "r");
    expect(highlightedText()).toContain("Resolve");
    key(activeContent, "Enter");
    await flush();
    await flush();
    expect(rpcMocks.toggleBackorder).toHaveBeenCalledWith("BO-1");
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();

    rightClick(cardFor("BO-2"));
    await flush();
    const resolvedContent = menuContent();
    expect(resolvedContent.className).not.toContain("left-");
    expect(resolvedContent.className).not.toContain("right-");
    const resolvedItem = menuItem("Reopen");
    expect(resolvedItem.className).toContain("text-start");
    expect(resolvedItem.getAttribute("aria-description")).toBe(
      "Resolve or reopen this backorder.",
    );
    expect(resolvedItem.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(resolvedItem.querySelector("[data-mirror]")).toBeNull();
    expect(
      resolvedContent.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    expect(resolvedItem.querySelector("svg")?.innerHTML ?? "").not.toBe(
      activeIcon,
    );
  });
});
