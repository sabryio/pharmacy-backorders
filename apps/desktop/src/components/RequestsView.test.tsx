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
  COMMAND_COPY,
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
  Customer,
  RequestStatus,
  SpecialRequest,
  Supplier,
} from "../lib/types";
import { RequestsView } from "./RequestsView";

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

const CUSTOMERS: Customer[] = [
  {
    id: "CUS-1",
    name: "Layla Haddad",
    phone: "555-0100",
    address: "12 Cedar Street",
  },
];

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

function makeRequest(
  id: string,
  status: RequestStatus = "requested",
  medicine = `Medicine ${id}`,
): SpecialRequest {
  return {
    id,
    medicine,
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
}

interface MountedHarness {
  container: HTMLDivElement;
  latest: () => CommandShellValue;
  handlers: {
    select: ReturnType<typeof vi.fn>;
  };
  showToast: ReturnType<typeof vi.fn>;
  unmountRequests: () => Promise<void>;
  cleanup: () => Promise<void>;
}

async function mountHarness(
  options: HarnessOptions = {},
): Promise<MountedHarness> {
  const initialPathname = options.pathname ?? "/requests";
  const initialWorkspace = options.workspaceState ?? READY;
  const initialRequests = options.requests ?? [];
  const initialSelected = options.selectedRequestId ?? null;
  const handlers = {
    select: vi.fn(),
  };
  const showToast = vi.fn();
  let latestValue: CommandShellValue | null = null;
  let setRequestsVisibleRef: (visible: boolean) => void = () => {};

  function Probe() {
    latestValue = useCommandShell();
    return null;
  }

  function Harness() {
    const { theme, setTheme, toggleTheme } = useTheme();
    const [requests] = useState(initialRequests);
    const [selectedRequestId, setSelectedRequestIdState] =
      useState(initialSelected);
    const [workspaceState] = useState(initialWorkspace);
    const [requestsVisible, setRequestsVisible] = useState(true);
    setRequestsVisibleRef = setRequestsVisible;
    const actions = useWorkspaceActions({
      requests,
      backorders: [],
      showToast,
      onReset: () => {},
    });

    function selectRequest(id: string | null) {
      handlers.select(id);
      setSelectedRequestIdState(id);
    }

    const value: WorkspaceContextValue = {
      theme,
      setTheme,
      toggleTheme,
      workspaceState,
      realtimeStatus: "live",
      customers: CUSTOMERS,
      suppliers: SUPPLIERS,
      requests,
      backorders: [] as Backorder[],
      selectedRequestId,
      setSelectedRequestId: selectRequest,
      handleCreate: actions.handleCreate,
      handleAdvance: actions.handleAdvance,
      handleCancel: actions.handleCancel,
      handleToggleBackorder: actions.handleToggleBackorder,
      handleReset: actions.handleReset,
    };

    return (
      <WorkspaceContext.Provider value={value}>
        <CommandShellProvider>
          {requestsVisible ? (
            <RequestsView
              customers={CUSTOMERS}
              suppliers={SUPPLIERS}
              requests={requests}
              backorders={[]}
              selectedId={selectedRequestId}
              onSelect={selectRequest}
              onNew={vi.fn()}
              onAdvance={actions.handleAdvance}
              onCancel={actions.handleCancel}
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
    unmountRequests: async () => {
      await act(async () => {
        setRequestsVisibleRef(false);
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

function rows(container: ParentNode = document): HTMLButtonElement[] {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      'button[data-slot="menu-context-trigger"]',
    ),
  );
}

function rowFor(id: string, container: ParentNode = document): HTMLButtonElement {
  const row = rows(container).find((candidate) =>
    candidate.textContent?.includes(id),
  );
  if (!row) throw new Error(`Missing request row: ${id}`);
  return row;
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
  const item = items.find((candidate) => candidate.textContent?.includes(label));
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

function detailHeading(): string {
  const detail = document.querySelector(
    'section[aria-label="Special order details"]',
  );
  const heading = detail?.querySelector("h2");
  return heading?.textContent ?? "";
}

describe("RequestListRow context menu", () => {
  let cleanup: (() => Promise<void>) | null = null;

  beforeEach(() => {
    rpcMocks.advance.mockReset().mockResolvedValue({});
    rpcMocks.cancel.mockReset().mockResolvedValue({});
    rpcMocks.create.mockReset().mockResolvedValue(null);
    rpcMocks.toggleBackorder.mockReset().mockResolvedValue(null);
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

  it("opens on pointer right click without changing selection and acts on the clicked row id", async () => {
    const harness = await mountHarness({
      requests: [
        makeRequest("REQ-1", "ordered", "Amoxicillin"),
        makeRequest("REQ-2", "requested", "Ibuprofen"),
      ],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    expect(detailHeading()).toBe("Amoxicillin");
    const targetRow = rowFor("REQ-2");
    expect(targetRow.getAttribute("aria-pressed")).toBe("false");

    rightClick(targetRow);
    await flush();

    expect(rowFor("REQ-1").getAttribute("aria-pressed")).toBe("true");
    expect(rowFor("REQ-2").getAttribute("aria-pressed")).toBe("false");
    expect(harness.handlers.select).not.toHaveBeenCalled();
    expect(detailHeading()).toBe("Amoxicillin");

    expect(menuItem("Confirm with supplier")).toBeTruthy();
    expect(menuItem("Cancel request")).toBeTruthy();
    expect(menuContent().textContent).not.toContain("Mark in transit");

    pointerClick(menuItem("Confirm with supplier"));
    await flush();
    await flush();
    expect(rpcMocks.advance).toHaveBeenCalledTimes(1);
    expect(rpcMocks.advance).toHaveBeenCalledWith("REQ-2");
    expect(rpcMocks.cancel).not.toHaveBeenCalled();
    expect(harness.handlers.select).not.toHaveBeenCalled();
    expect(harness.showToast).toHaveBeenCalledWith(
      "REQ-2 moved to supplier confirmed.",
    );
    expect(detailHeading()).toBe("Amoxicillin");
    expect(harness.latest().menuOpenCount).toBe(0);
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();

    rightClick(rowFor("REQ-2"));
    await flush();
    pointerClick(menuItem("Cancel request"));
    await flush();
    await flush();
    expect(rpcMocks.cancel).toHaveBeenCalledTimes(1);
    expect(rpcMocks.cancel).toHaveBeenCalledWith("REQ-2");
    expect(rpcMocks.advance).toHaveBeenCalledTimes(1);
    expect(harness.showToast).toHaveBeenCalledWith("REQ-2 cancelled.");
    expect(detailHeading()).toBe("Amoxicillin");
  });

  it("opens from the keyboard, returns focus on Escape, and keeps normal row activation", async () => {
    const harness = await mountHarness({
      requests: [
        makeRequest("REQ-1", "requested", "Amoxicillin"),
        makeRequest("REQ-2", "ordered", "Ibuprofen"),
      ],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    const targetRow = rowFor("REQ-2");
    expect(targetRow.tagName).toBe("BUTTON");
    expect(targetRow.className).toContain("focus-visual");
    targetRow.focus();
    expect(document.activeElement).toBe(targetRow);

    key(targetRow, "F10", { shiftKey: true });
    keyboardContextMenu(targetRow);
    await flush();
    expect(menuItem("Mark in transit")).toBeTruthy();
    expect(harness.handlers.select).not.toHaveBeenCalled();
    expect(detailHeading()).toBe("Amoxicillin");

    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(document.activeElement).toBe(targetRow);
    expect(harness.latest().menuOpenCount).toBe(0);

    key(targetRow, "ContextMenu");
    keyboardContextMenu(targetRow);
    await flush();
    expect(menuItem("Mark in transit")).toBeTruthy();
    key(document.activeElement ?? menuContent(), "Escape");
    await flush();
    expect(document.activeElement).toBe(targetRow);

    pointerClick(rowFor("REQ-1"));
    await flush();
    expect(harness.handlers.select).toHaveBeenCalledWith("REQ-1");
    expect(detailHeading()).toBe("Amoxicillin");

    const nextRow = rowFor("REQ-2");
    activateNativeButton(nextRow, "Enter");
    await flush();
    expect(harness.handlers.select).toHaveBeenCalledWith("REQ-2");
    expect(detailHeading()).toBe("Ibuprofen");

    activateNativeButton(rowFor("REQ-1"), " ");
    await flush();
    expect(harness.handlers.select).toHaveBeenLastCalledWith("REQ-1");
    expect(detailHeading()).toBe("Amoxicillin");
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
  });

  it("uses the terminal fallback label, disables unavailable actions, and hides shortcut hints", async () => {
    const harness = await mountHarness({
      requests: [
        makeRequest("REQ-1", "collected", "Terminal medicine"),
        makeRequest("REQ-2", "ready", "Ready medicine"),
      ],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    rightClick(rowFor("REQ-1"));
    await flush();
    const terminalAdvance = menuItem(COMMAND_COPY.advanceRequestFallback);
    const terminalCancel = menuItem("Cancel request");
    expect(terminalAdvance.getAttribute("aria-disabled")).toBe("true");
    expect(terminalCancel.getAttribute("aria-disabled")).toBe("true");
    expect(terminalAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(terminalCancel.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      menuContent().querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    expect(menuContent().textContent).not.toContain("Ctrl");
    expect(menuContent().textContent).not.toContain("Enter");

    pointerClick(terminalAdvance);
    pointerClick(terminalCancel);
    await flush();
    expect(rpcMocks.advance).not.toHaveBeenCalled();
    expect(rpcMocks.cancel).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    key(menuContent(), "Escape");
    await flush();

    rightClick(rowFor("REQ-2"));
    await flush();
    const readyAdvance = menuItem("Mark collected");
    const readyCancel = menuItem("Cancel request");
    expect(readyAdvance.getAttribute("aria-disabled")).toBeNull();
    expect(readyCancel.getAttribute("aria-disabled")).toBe("true");
    expect(
      menuContent().querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    pointerClick(readyCancel);
    await flush();
    expect(rpcMocks.cancel).not.toHaveBeenCalled();
    pointerClick(readyAdvance);
    await flush();
    await flush();
    expect(rpcMocks.advance).toHaveBeenCalledWith("REQ-2");
    expect(harness.showToast).toHaveBeenCalledWith(
      "REQ-2 moved to collected.",
    );
  });

  it("disables workspace actions while the workspace is not ready", async () => {
    const harness = await mountHarness({
      workspaceState: { hasSnapshot: false, loading: true, failed: false },
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    rightClick(rowFor("REQ-1"));
    await flush();
    expect(
      menuItem("Confirm with supplier").getAttribute("aria-disabled"),
    ).toBe("true");
    expect(menuItem("Cancel request").getAttribute("aria-disabled")).toBe(
      "true",
    );
    pointerClick(menuItem("Confirm with supplier"));
    pointerClick(menuItem("Cancel request"));
    await flush();
    expect(rpcMocks.advance).not.toHaveBeenCalled();
    expect(rpcMocks.cancel).not.toHaveBeenCalled();
  });

  it("moves with arrow keys and supports typeahead through the SDK menu", async () => {
    const harness = await mountHarness({
      requests: [makeRequest("REQ-1", "ordered", "Amoxicillin")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    const row = rowFor("REQ-1");
    rightClick(row);
    await flush();
    const content = menuContent();
    expect(content.textContent).toContain("Mark in transit");
    expect(content.textContent).toContain("Cancel request");

    key(content, "ArrowDown");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Mark in transit");
    key(content, "ArrowDown");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Cancel request");
    key(content, "ArrowUp");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Mark in transit");

    key(content, "c");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Cancel request");
    key(content, "Enter");
    await flush();
    await flush();
    expect(rpcMocks.cancel).toHaveBeenCalledTimes(1);
    expect(rpcMocks.cancel).toHaveBeenCalledWith("REQ-1");
    expect(rpcMocks.advance).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
  });

  it("keeps the workspace error toast when a menu action fails", async () => {
    const harness = await mountHarness({
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;
    rpcMocks.cancel.mockRejectedValueOnce(new Error("Workspace unavailable."));

    rightClick(rowFor("REQ-1"));
    await flush();
    pointerClick(menuItem("Cancel request"));
    await flush();
    await flush();

    expect(rpcMocks.cancel).toHaveBeenCalledWith("REQ-1");
    expect(rpcMocks.advance).not.toHaveBeenCalled();
    expect(harness.showToast).toHaveBeenCalledWith(
      "Workspace unavailable.",
      "danger",
    );
    expect(document.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("clears open state if a row unmounts while its menu is open", async () => {
    const harness = await mountHarness({
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    rightClick(rowFor("REQ-1"));
    await flush();
    expect(harness.latest().menuOpenCount).toBe(1);

    await harness.unmountRequests();
    expect(harness.latest().menuOpenCount).toBe(0);
  });

  it("pauses shell shortcuts while the menu is open and clears state on close", async () => {
    const harness = await mountHarness({
      requests: [makeRequest("REQ-1", "requested")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    const shortcutsBefore = harness.latest().activeShortcuts.length;
    expect(shortcutsBefore).toBeGreaterThan(0);
    expect(harness.latest().menuOpenCount).toBe(0);

    rightClick(rowFor("REQ-1"));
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
  });

  it("uses catalog labels, logical alignment, and mirrored directional icons in right to left layout", async () => {
    document.documentElement.dir = "rtl";
    const harness = await mountHarness({
      requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      selectedRequestId: "REQ-1",
    });
    cleanup = harness.cleanup;

    const row = rowFor("REQ-1");
    expect(row.tagName).toBe("BUTTON");
    expect(row.textContent).toContain("Amoxicillin");
    expect(row.textContent).toContain("REQ-1");

    rightClick(row);
    await flush();
    const content = menuContent();
    expect(content.className).not.toContain("left-");
    expect(content.className).not.toContain("right-");

    expect(row.getAttribute("aria-haspopup")).toBe("menu");
    const advance = menuItem("Confirm with supplier");
    const cancel = menuItem("Cancel request");
    expect(advance.className).toContain("text-start");
    expect(cancel.className).toContain("text-start");
    expect(advance.getAttribute("aria-label") ?? advance.textContent).toContain(
      "Confirm with supplier",
    );
    expect(cancel.getAttribute("aria-label") ?? cancel.textContent).toContain(
      "Cancel request",
    );
    expect(advance.getAttribute("aria-description")).toBe(
      "Advance the request to the next step.",
    );
    expect(cancel.getAttribute("aria-description")).toBe(
      "Cancel the request and keep it for reference.",
    );
    expect(advance.querySelector('[data-mirror]')).not.toBeNull();
    expect(cancel.querySelector('[data-mirror]')).toBeNull();
    expect(advance.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
  });
});
