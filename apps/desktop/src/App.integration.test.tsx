// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { shortcuts } from "@ui-sdk/react/shortcuts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMMAND_COPY,
  COMMAND_DEFINITIONS,
  COMMAND_SHORTCUTS,
  GROUP_LABELS,
  SHELL_COPY,
} from "./commands/catalog";
import { routeTree } from "./routeTree.gen";
import type {
  Backorder,
  Customer,
  RequestStatus,
  SpecialRequest,
  Supplier,
} from "./lib/types";
import { VIEW_LABEL, VIEW_PATH } from "./lib/routes";
import type { WorkspaceSnapshot } from "./rpc/schemas";
import { appQuery } from "./test-support/app-query";

const tauriMock = vi.hoisted(() => ({
  isTauri: false,
  minimize: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  toggleMaximize: vi.fn(async () => {}),
  invoke: vi.fn(async () => undefined),
  relaunch: vi.fn(async () => {}),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => tauriMock.isTauri,
  invoke: tauriMock.invoke,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    minimize: tauriMock.minimize,
    close: tauriMock.close,
    toggleMaximize: tauriMock.toggleMaximize,
    isMaximized: vi.fn(async () => false),
    isFocused: vi.fn(async () => true),
    onFocusChanged: vi.fn(async () => () => {}),
    onResized: vi.fn(async () => () => {}),
    onScaleChanged: vi.fn(async () => () => {}),
    setTheme: vi.fn(async () => {}),
    show: vi.fn(async () => {}),
  }),
}));

vi.mock("@tauri-apps/api/app", () => ({
  getVersion: vi.fn(async () => "0.2.3"),
}));

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: vi.fn(async () => null),
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: tauriMock.relaunch,
}));

vi.mock("./rpc/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./rpc/hooks")>();
  const { useSyncExternalStore } = await import("react");
  return {
    ...actual,
    useWorkspace: () => {
      useSyncExternalStore(appQuery.subscribe, appQuery.version);
      return appQuery.query();
    },
    useCreateRequest: () => ({
      mutateAsync: appQuery.create,
      isPending: false,
    }),
    useAdvanceRequest: () => ({
      mutateAsync: appQuery.advance,
      isPending: false,
    }),
    useCancelRequest: () => ({
      mutateAsync: appQuery.cancel,
      isPending: false,
    }),
    useToggleBackorder: () => ({
      mutateAsync: appQuery.toggleBackorder,
      isPending: false,
    }),
    useResetWorkspace: () => ({
      mutateAsync: appQuery.resetWorkspace,
      isPending: false,
    }),
    useDeleteWorkspace: () => ({
      mutateAsync: appQuery.deleteWorkspace,
      isPending: false,
    }),
  };
});

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const CUSTOMERS: Customer[] = [
  {
    id: "CUS-1",
    name: "Layla Haddad",
    phone: "555-0100",
    address: "12 Cedar Street",
  },
  {
    id: "CUS-2",
    name: "Samir Nasser",
    phone: "555-0101",
    address: "8 Olive Road",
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
  overrides: Partial<SpecialRequest> = {},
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
    ...overrides,
  };
}

function makeBackorder(
  id: string,
  state: Backorder["state"] = "active",
  medicine = `Medicine ${id}`,
  overrides: Partial<Backorder> = {},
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
    ...overrides,
  };
}

function makeSnapshot(
  overrides: Partial<WorkspaceSnapshot> = {},
): WorkspaceSnapshot {
  return {
    schemaVersion: 2,
    updatedAt: "2026-01-01T00:00:00.000Z",
    customers: CUSTOMERS,
    suppliers: SUPPLIERS,
    requests: [],
    backorders: [],
    counters: { request: 10, customer: 10 },
    ...overrides,
  };
}

interface AppHandle {
  container: HTMLDivElement;
  pathname: () => string;
  cleanup: () => Promise<void>;
}

interface MountOptions {
  pathname?: string;
  snapshot?: WorkspaceSnapshot;
  loading?: boolean;
  failed?: unknown;
}

let currentCleanup: (() => Promise<void>) | null = null;
let activeRouter: { load: () => Promise<void> } | null = null;

async function mountApp(options: MountOptions = {}): Promise<AppHandle> {
  if (options.failed !== undefined) appQuery.setFailed(options.failed);
  else if (options.loading) appQuery.setLoading();
  else appQuery.setReady(options.snapshot ?? makeSnapshot());
  const initialPathname = options.pathname ?? "/";
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPathname] }),
  });
  activeRouter = router;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render((<RouterProvider router={router as never} />) as ReactNode);
    await router.load();
    await Promise.resolve();
  });
  await flush();
  const handle: AppHandle = {
    container,
    pathname: () => router.state.location.pathname,
    cleanup: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      if (activeRouter === router) activeRouter = null;
    },
  };
  currentCleanup = handle.cleanup;
  return handle;
}

function flush() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    if (activeRouter) await activeRouter.load();
    await Promise.resolve();
  });
}

function settleTimers() {
  return act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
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

async function press(
  target: EventTarget,
  name: string,
  init: KeyboardEventInit = {},
) {
  const event = key(target, name, init);
  await flush();
  await settleTimers();
  return event;
}

function modKey(keyName: string, extras: KeyboardEventInit = {}) {
  return { key: keyName, ctrlKey: true, ...extras };
}

async function pressShortcut(
  target: EventTarget,
  keyName: string,
  extras: KeyboardEventInit = {},
) {
  return press(target, keyName, modKey(keyName, extras));
}

function click(element: Element) {
  act(() => {
    (element as HTMLElement).click();
  });
  return flush();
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
  return flush();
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
  return flush();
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
  return flush();
}

function typeInto(input: HTMLInputElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return flush();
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
  return flush();
}

function appMenuTrigger(): HTMLButtonElement {
  const trigger = document.querySelector(
    "[data-app-menu-trigger]",
  ) as HTMLButtonElement | null;
  if (!trigger) throw new Error("Missing app menu trigger");
  return trigger;
}

async function openAppMenu(): Promise<HTMLElement> {
  const trigger = appMenuTrigger();
  act(() => trigger.focus());
  await pointerClick(trigger);
  await settleTimers();
  return appMenuContent();
}

function visibleMenuContents(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[data-slot="menu-content"]'),
  ).filter(
    (element) =>
      !element.hasAttribute("hidden") && !element.closest("[hidden]"),
  );
}

function appMenuContent(): HTMLElement {
  const content = visibleMenuContents()[0];
  if (!content) throw new Error("Missing open app menu");
  return content;
}

function menuItems(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemradio"], [data-slot="menu-trigger"]',
    ),
  );
}

function menuItemByText(root: HTMLElement, text: string): HTMLElement {
  const item = menuItems(root).find((candidate) =>
    candidate.textContent?.includes(text),
  );
  if (!item) {
    throw new Error(
      `Missing menu item: ${text}. Found: ${menuItems(root)
        .map((candidate) => candidate.textContent)
        .join(", ")}`,
    );
  }
  return item;
}

function paletteDialog(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).find(
      (dialog) => dialog.querySelector("#command-palette-search"),
    ) ?? null
  );
}

function requirePalette(): HTMLElement {
  const dialog = paletteDialog();
  if (!dialog) throw new Error("Missing command palette dialog");
  return dialog;
}

function paletteInput(root: HTMLElement = requirePalette()): HTMLInputElement {
  const input = root.querySelector(
    "#command-palette-search",
  ) as HTMLInputElement | null;
  if (!input) throw new Error("Missing command palette input");
  return input;
}

function paletteRows(root: HTMLElement = requirePalette()): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[role="option"]'));
}

function paletteVisibleRows(
  root: HTMLElement = requirePalette(),
): HTMLElement[] {
  return paletteRows(root).filter(
    (row) => !row.hasAttribute("hidden") && !row.closest("[hidden]"),
  );
}

function paletteRowLabel(row: HTMLElement): string {
  return (
    row.querySelector('[data-slot="command-item-text"]')?.textContent?.trim() ??
    row.textContent?.trim() ??
    ""
  );
}

function paletteRowByLabel(
  label: string,
  root: HTMLElement = requirePalette(),
): HTMLElement {
  const row = paletteVisibleRows(root).find(
    (candidate) => paletteRowLabel(candidate) === label,
  );
  if (!row) {
    throw new Error(
      `Missing palette row: ${label}. Found: ${paletteVisibleRows(root)
        .map(paletteRowLabel)
        .join(", ")}`,
    );
  }
  return row;
}

function paletteLabels(root: HTMLElement = requirePalette()): string[] {
  return paletteVisibleRows(root).map(paletteRowLabel);
}

function paletteGroupLabels(root: HTMLElement = requirePalette()): string[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>('[data-slot="command-group-label"]'),
  )
    .filter((element) => !element.closest("[hidden]"))
    .map((element) => element.textContent?.trim() ?? "");
}

function helpDialog(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).find(
      (dialog) => dialog.querySelector('[data-slot="shortcut-list"]'),
    ) ?? null
  );
}

function requireHelp(): HTMLElement {
  const dialog = helpDialog();
  if (!dialog) throw new Error("Missing keyboard shortcuts help dialog");
  return dialog;
}

function helpRow(
  id: string,
  root: HTMLElement = requireHelp(),
): HTMLElement | null {
  return root.querySelector(
    `[data-slot="shortcut-row"][data-command-id="${id}"]`,
  ) as HTMLElement | null;
}

function alertDialogByTitle(title: string): HTMLElement | null {
  return (
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="alertdialog"], [role="dialog"]',
      ),
    ).find((dialog) => dialog.textContent?.includes(title)) ?? null
  );
}

async function openPaletteFrom(target: HTMLElement | null = null) {
  const eventTarget = target ?? document.body;
  if (target) act(() => target.focus());
  await pressShortcut(eventTarget, "k");
  return requirePalette();
}

async function openHelpFrom(target: HTMLElement | null = null) {
  const eventTarget = target ?? document.body;
  if (target) act(() => target.focus());
  await press(eventTarget, "F1");
  return requireHelp();
}

async function closeDialogWithEscape(dialog: HTMLElement) {
  await press(dialog, "Escape");
  await settleTimers();
}

function requestsRows(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      'button[data-slot="menu-context-trigger"]',
    ),
  );
}

function requestRow(id: string): HTMLButtonElement {
  const row = requestsRows().find((candidate) =>
    candidate.textContent?.includes(id),
  );
  if (!row) throw new Error(`Missing request row: ${id}`);
  return row;
}

function selectedRequestRow(): HTMLButtonElement | null {
  return (
    requestsRows().find(
      (candidate) => candidate.getAttribute("aria-pressed") === "true",
    ) ?? null
  );
}

function backorderCards(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      'article[data-slot="menu-context-trigger"]',
    ),
  );
}

function backorderCard(id: string): HTMLElement {
  const card = backorderCards().find((candidate) =>
    candidate.textContent?.includes(id),
  );
  if (!card) throw new Error(`Missing backorder card: ${id}`);
  return card;
}

function backorderActionButton(card: HTMLElement): HTMLButtonElement {
  const button = Array.from(
    card.querySelectorAll<HTMLButtonElement>("button"),
  ).find((candidate) => {
    const label = candidate.textContent?.trim();
    return label === "Resolve" || label === "Reopen";
  });
  if (!button) throw new Error("Missing backorder action button");
  return button;
}

function activeToast(): HTMLElement | null {
  const toasts = Array.from(
    document.querySelectorAll<HTMLElement>('[role="status"], [role="alert"]'),
  ).filter((element) => element.className.includes("fixed"));
  return toasts.at(-1) ?? null;
}

function toastMessage(): string {
  return activeToast()?.textContent?.trim() ?? "";
}

function toastRole(): string | null {
  return activeToast()?.getAttribute("role") ?? null;
}

function highlightedIn(root: HTMLElement): string {
  return (
    root.querySelector<HTMLElement>("[data-highlighted]")?.textContent ?? ""
  );
}

function buttonByText(text: string): HTMLButtonElement {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>("button"),
  ).find((candidate) => candidate.textContent?.trim() === text);
  if (!button) throw new Error(`Missing button: ${text}`);
  return button;
}

function detailHeading(): string {
  return (
    document.querySelector('section[aria-label="Special order details"] h2')
      ?.textContent ?? ""
  );
}

function assertShortcutDisplay(element: HTMLElement, commandId: string) {
  const definition = definitionById(commandId);
  if (!definition.shortcut) {
    throw new Error(`Command has no shortcut: ${commandId}`);
  }
  expect(element.getAttribute("aria-keyshortcuts")).toBe(
    ariaKeyshortcuts(definition.shortcut),
  );
  const hint = element.querySelector<HTMLElement>(
    '[data-slot="menu-shortcut"], [data-slot="command-shortcut"], [data-slot="shortcut-hint"]',
  );
  expect(hint?.textContent).toBe(formatShortcut(definition.shortcut));
  expect(hint?.getAttribute("dir")).toBe("ltr");
}

function accessibleName(element: HTMLElement): string {
  return (
    element.getAttribute("aria-label") ??
    element
      .querySelector('[data-slot="command-item-text"]')
      ?.textContent?.trim() ??
    element.textContent?.trim() ??
    ""
  );
}

function definitionById(id: string) {
  const definition = COMMAND_DEFINITIONS.find(
    (candidate) => candidate.id === id,
  );
  if (!definition) throw new Error(`Missing command definition: ${id}`);
  return definition;
}

describe("App cross surface integration", () => {
  beforeEach(() => {
    appQuery.reset();
    localStorage.clear();
    document.documentElement.removeAttribute("dir");
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    tauriMock.isTauri = false;
    tauriMock.minimize.mockClear();
    tauriMock.close.mockClear();
    tauriMock.toggleMaximize.mockClear();
    tauriMock.invoke.mockClear();
    tauriMock.relaunch.mockClear();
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
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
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
    if (currentCleanup) {
      await currentCleanup();
      currentCleanup = null;
    }
    document.documentElement.removeAttribute("dir");
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps keyless commands unbound and guards routes, terminal requests, and missing selection across surfaces", async () => {
    const snapshot = makeSnapshot({
      requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
    });
    const app = await mountApp({ pathname: "/requests/new", snapshot });

    await pressShortcut(document.body, "n");
    expect(app.pathname()).toBe("/requests/new");
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual([]);

    await openPaletteFrom();
    expect(paletteGroupLabels()).not.toContain(GROUP_LABELS.request);
    expect(paletteLabels()).not.toContain("Cancel request");
    expect(
      paletteRowByLabel("New special order").getAttribute("aria-disabled"),
    ).toBe("true");
    await closeDialogWithEscape(requirePalette());

    const newOrderRouteMenu = await openAppMenu();
    const disabledNewOrder = menuItemByText(
      newOrderRouteMenu,
      "New special order",
    );
    expect(disabledNewOrder.getAttribute("aria-disabled")).toBe("true");
    expect(disabledNewOrder.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      disabledNewOrder.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    await press(newOrderRouteMenu, "Escape");
    await settleTimers();
    expect(document.activeElement).toBe(appMenuTrigger());

    await openHelpFrom();
    expect(helpRow("request-advance")).toBeNull();
    expect(helpRow("new-order")).toBeNull();
    await closeDialogWithEscape(requireHelp());

    await pressShortcut(document.body, "1");
    expect(app.pathname()).toBe("/");
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual([]);
    await openPaletteFrom();
    expect(paletteGroupLabels()).not.toContain(GROUP_LABELS.request);
    await closeDialogWithEscape(requirePalette());
    await openHelpFrom();
    expect(helpRow("request-advance")).toBeNull();
    await closeDialogWithEscape(requireHelp());

    await pressShortcut(document.body, "2");
    expect(app.pathname()).toBe("/requests");
    await flush();
    expect(selectedRequestRow()?.textContent).toContain("REQ-1");
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual(["REQ-1"]);

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "cancelled", "Amoxicillin")],
      }),
    );
    await flush();
    await openPaletteFrom();
    const terminalAdvance = paletteRowByLabel(
      COMMAND_COPY.advanceRequestFallback,
    );
    expect(terminalAdvance.getAttribute("aria-disabled")).toBe("true");
    expect(terminalAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      terminalAdvance.querySelector('[data-slot="command-shortcut"]'),
    ).toBeNull();
    const terminalCancel = paletteRowByLabel("Cancel request");
    expect(terminalCancel.getAttribute("aria-disabled")).toBe("true");
    expect(terminalCancel.getAttribute("aria-keyshortcuts")).toBeNull();
    await closeDialogWithEscape(requirePalette());

    const terminalRow = requestRow("REQ-1");
    act(() => terminalRow.focus());
    await rightClick(terminalRow);
    const terminalMenu = visibleMenuContents()[0];
    const terminalContextAdvance = menuItemByText(
      terminalMenu,
      COMMAND_COPY.advanceRequestFallback,
    );
    const terminalContextCancel = menuItemByText(
      terminalMenu,
      "Cancel request",
    );
    expect(terminalContextAdvance.getAttribute("aria-disabled")).toBe("true");
    expect(terminalContextCancel.getAttribute("aria-disabled")).toBe("true");
    expect(terminalContextAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(terminalContextCancel.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      terminalMenu.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    await pointerClick(terminalContextAdvance);
    await pointerClick(terminalContextCancel);
    await flush();
    expect(appQuery.calls.advance).toEqual(["REQ-1"]);
    expect(appQuery.calls.cancel).toEqual([]);
    await press(terminalMenu, "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(terminalRow);

    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual(["REQ-1"]);
    await openHelpFrom();
    expect(helpRow("request-advance")).toBeNull();
    await closeDialogWithEscape(requireHelp());

    appQuery.setReady(makeSnapshot({ requests: [] }));
    await flush();
    await openPaletteFrom();
    expect(paletteGroupLabels()).not.toContain(GROUP_LABELS.request);
    expect(paletteLabels()).not.toContain(COMMAND_COPY.advanceRequestFallback);
    await closeDialogWithEscape(requirePalette());
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual(["REQ-1"]);
    await openHelpFrom();
    expect(helpRow("request-advance")).toBeNull();
    await closeDialogWithEscape(requireHelp());

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    );
    await flush();
    await flush();
    const row = requestRow("REQ-1");
    await rightClick(row);
    const menu = visibleMenuContents()[0];
    const cancelItem = menuItemByText(menu, "Cancel request");
    const advanceItem = menuItemByText(menu, "Confirm with supplier");
    expect(cancelItem.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(cancelItem.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
    expect(advanceItem.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
    await press(menu, "Escape");

    await press(document.body, "c", { ctrlKey: true });
    expect(appQuery.calls.cancel).toEqual([]);
    await openAppMenu();
    const appContent = appMenuContent();
    for (const label of ["Light", "Dark"]) {
      const item = menuItemByText(appContent, label);
      expect(item.getAttribute("aria-keyshortcuts")).toBeNull();
      expect(item.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
    }
    await press(appMenuContent(), "Escape");

    const keyless = COMMAND_DEFINITIONS.filter(
      (definition) => !definition.shortcut,
    ).map((definition) => definition.id);
    expect(keyless).toEqual([
      "appearance-light",
      "appearance-dark",
      "request-cancel",
      "backorder-toggle",
    ]);
  });

  it("runs the full shortcut map from valid contexts through one shell registration", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const register = vi.spyOn(shortcuts, "register");
    const snapshot = makeSnapshot({
      requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
    });
    const app = await mountApp({ snapshot });

    const catalogKeys = new Set(
      COMMAND_SHORTCUTS.map((entry) => entry.shortcut),
    );
    const definitions = new Map(
      COMMAND_DEFINITIONS.map((definition) => [definition.id, definition]),
    );
    const registrations = register.mock.calls.filter(
      ([keys]) => typeof keys === "string" && catalogKeys.has(keys),
    );
    expect(registrations.map(([keys]) => keys).sort()).toEqual(
      [...catalogKeys].sort(),
    );
    for (const [keys, , options] of registrations) {
      const entry = COMMAND_SHORTCUTS.find(
        (candidate) => candidate.shortcut === keys,
      );
      expect(entry).toBeDefined();
      expect(options?.description).toBe(
        definitions.get(entry!.id)?.description,
      );
    }
    const active = shortcuts
      .list()
      .filter((entry) => catalogKeys.has(entry.keys));
    expect(active.length).toBeGreaterThan(0);
    for (const entry of active) {
      expect(entry.description).toBeTruthy();
    }

    await pressShortcut(document.body, "3");
    expect(app.pathname()).toBe(VIEW_PATH.backorders);
    await pressShortcut(document.body, "4");
    expect(app.pathname()).toBe(VIEW_PATH.suppliers);
    await pressShortcut(document.body, "5");
    expect(app.pathname()).toBe(VIEW_PATH.whatsNew);
    await pressShortcut(document.body, "6");
    expect(app.pathname()).toBe(VIEW_PATH.settings);
    await pressShortcut(document.body, "1");
    expect(app.pathname()).toBe(VIEW_PATH.overview);
    await pressShortcut(document.body, "2");
    expect(app.pathname()).toBe(VIEW_PATH.requests);
    await flush();
    expect(selectedRequestRow()).not.toBeNull();
    expect(selectedRequestRow()?.textContent).toContain("REQ-1");

    await pressShortcut(document.body, "l", { shiftKey: true });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");

    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual(["REQ-1"]);
    expect(toastMessage()).toContain("REQ-1 moved to supplier confirmed.");

    await pressShortcut(document.body, "n");
    expect(app.pathname()).toBe("/requests/new");

    await pressShortcut(document.body, "k");
    const palette = requirePalette();
    await typeInto(paletteInput(palette), "settings");
    expect(paletteLabels(palette)).toContain("Settings");
    expect(paletteLabels(palette)).not.toContain("Suppliers");
    await typeInto(paletteInput(palette), "vendors");
    expect(paletteLabels(palette)).toContain("Suppliers");
    expect(paletteLabels(palette)).not.toContain("Settings");
    await closeDialogWithEscape(palette);
    expect(paletteDialog()).toBeNull();

    await press(document.body, "F1");
    expect(helpDialog()).not.toBeNull();
    await closeDialogWithEscape(requireHelp());
    expect(helpDialog()).toBeNull();

    expect(
      warn.mock.calls.some((call) =>
        String(call[0]).includes("registered twice"),
      ),
    ).toBe(false);
  });

  it("pauses shortcuts behind modal dialogs, menus, and submenus, honors input rules, and restores focus", async () => {
    const snapshot = makeSnapshot({
      requests: [
        makeRequest("REQ-1", "requested", "Amoxicillin"),
        makeRequest("REQ-2", "ordered", "Ibuprofen"),
      ],
      backorders: [makeBackorder("BO-1", "active", "Amoxicillin")],
    });
    const app = await mountApp({ pathname: "/requests", snapshot });
    await flush();

    const search = document.querySelector<HTMLInputElement>(
      'input[aria-label="Search special orders"]',
    );
    if (!search) throw new Error("Missing search input");

    act(() => search.focus());
    await pressShortcut(search, "k");
    const palette = requirePalette();
    expect(document.activeElement).toBe(paletteInput(palette));
    await pressShortcut(palette, "n");
    await pressShortcut(palette, "2");
    await pressShortcut(palette, "l", { shiftKey: true });
    await pressShortcut(palette, "Enter");
    await press(palette, "F1");
    expect(app.pathname()).toBe("/requests");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(helpDialog()).toBeNull();
    expect(appQuery.calls.advance).toEqual([]);
    await closeDialogWithEscape(palette);
    expect(paletteDialog()).toBeNull();
    expect(document.activeElement).toBe(search);

    const plainFromSearch = await press(search, "a");
    expect(plainFromSearch.defaultPrevented).toBe(false);
    expect(app.pathname()).toBe("/requests");
    const plainModifier = await press(search, "n", { ctrlKey: true });
    expect(plainModifier.defaultPrevented).toBe(true);
    expect(app.pathname()).toBe("/requests/new");
    await flush();
    act(() => search.blur());

    const medicine = document.querySelector<HTMLInputElement>(
      'input[placeholder="e.g. Amoxicillin"]',
    );
    if (!medicine) throw new Error("Missing new request medicine input");
    act(() => medicine.focus());
    const plainFromForm = await press(medicine, "x");
    expect(plainFromForm.defaultPrevented).toBe(false);
    await pressShortcut(medicine, "k");
    expect(paletteDialog()).not.toBeNull();
    await closeDialogWithEscape(requirePalette());
    expect(document.activeElement).toBe(medicine);
    const helpFromForm = await openHelpFrom(medicine);
    expect(helpFromForm.contains(document.activeElement)).toBe(true);
    await closeDialogWithEscape(helpFromForm);
    expect(document.activeElement).toBe(medicine);
    await pressShortcut(medicine, "2");
    expect(app.pathname()).toBe("/requests");
    await flush();
    const inputRuleSearch = document.querySelector<HTMLInputElement>(
      'input[aria-label="Search special orders"]',
    );
    if (!inputRuleSearch) throw new Error("Missing search input after return");
    act(() => inputRuleSearch.focus());
    await pressShortcut(inputRuleSearch, "3");
    expect(app.pathname()).toBe("/backorders");
    await flush();
    await flush();
    const backordersSearch = document.querySelector<HTMLInputElement>(
      'input[aria-label="Search backorders"]',
    );
    if (!backordersSearch) throw new Error("Missing backorders search input");
    act(() => backordersSearch.focus());
    const plainFromBackorders = await press(backordersSearch, "b");
    expect(plainFromBackorders.defaultPrevented).toBe(false);
    await pressShortcut(backordersSearch, "k");
    expect(paletteDialog()).not.toBeNull();
    await closeDialogWithEscape(requirePalette());
    expect(document.activeElement).toBe(backordersSearch);
    const backordersHelp = await openHelpFrom(backordersSearch);
    await closeDialogWithEscape(backordersHelp);
    expect(document.activeElement).toBe(backordersSearch);
    await pressShortcut(backordersSearch, "2");
    expect(app.pathname()).toBe("/requests");
    await flush();

    const searchAgain = document.querySelector<HTMLInputElement>(
      'input[aria-label="Search special orders"]',
    );
    if (!searchAgain) throw new Error("Missing search input for help");
    act(() => searchAgain.focus());
    const help = await openHelpFrom(searchAgain);
    expect(help.contains(document.activeElement)).toBe(true);
    await pressShortcut(help, "k");
    await pressShortcut(help, "3");
    await press(help, "F1");
    expect(paletteDialog()).toBeNull();
    expect(app.pathname()).toBe("/requests");
    expect(helpDialog()).not.toBeNull();
    await closeDialogWithEscape(help);
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(searchAgain);

    const trigger = appMenuTrigger();
    const menu = await openAppMenu();
    await press(menu, "ArrowDown");
    expect(highlightedIn(menu)).toContain("New special order");
    await press(menu, "ArrowDown");
    expect(highlightedIn(menu)).toContain("Go to");
    await press(menu, "ArrowRight");
    await settleTimers();
    const menus = document.querySelectorAll<HTMLElement>('[role="menu"]');
    expect(menus.length).toBe(2);
    const submenu = menus[1];
    await press(submenu, "ArrowDown");
    await press(submenu, "w");
    expect(highlightedIn(submenu)).toContain("What's new");
    await pressShortcut(submenu, "k");
    await pressShortcut(submenu, "3");
    await press(submenu, "F1");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    expect(app.pathname()).toBe("/requests");
    await press(submenu, "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    expect(document.activeElement?.textContent).toContain("Go to");
    await press(menu, "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(trigger);

    await pressShortcut(trigger, "k");
    expect(paletteDialog()).not.toBeNull();
    await closeDialogWithEscape(requirePalette());
    act(() => trigger.focus());
    await activateNativeButton(trigger, "Enter");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    const enterMenu = appMenuContent();
    await press(enterMenu, "Escape");
    await settleTimers();
    expect(document.activeElement).toBe(trigger);
    await activateNativeButton(trigger, " ");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    const spaceMenu = appMenuContent();
    await press(spaceMenu, "Escape");
    await settleTimers();
    expect(document.activeElement).toBe(trigger);
    const reopenedMenu = await openAppMenu();
    await pressShortcut(reopenedMenu, "k");
    await pressShortcut(reopenedMenu, "n");
    await pressShortcut(reopenedMenu, "4");
    await press(reopenedMenu, "F1");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    expect(app.pathname()).toBe("/requests");
    await press(reopenedMenu, "Escape");
    await settleTimers();
    expect(document.activeElement).toBe(trigger);

    const row = requestRow("REQ-2");
    act(() => row.focus());
    await rightClick(row);
    const context = visibleMenuContents()[0];
    await press(context, "ArrowDown");
    await press(context, "c");
    expect(highlightedIn(context)).toContain("Cancel request");
    await pressShortcut(context, "k");
    await pressShortcut(context, "3");
    await press(context, "F1");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    expect(app.pathname()).toBe("/requests");
    expect(appQuery.calls.cancel).toEqual([]);
    await press(context, "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(row);
    await pressShortcut(row, "3");
    expect(app.pathname()).toBe("/backorders");
    await flush();
    const guardCard = backorderCard("BO-1");
    act(() => guardCard.focus());
    await rightClick(guardCard);
    const guardMenu = visibleMenuContents()[0];
    await press(guardMenu, "ArrowDown");
    await press(guardMenu, "r");
    expect(highlightedIn(guardMenu)).toContain("Resolve");
    await pressShortcut(guardMenu, "k");
    await pressShortcut(guardMenu, "2");
    await press(guardMenu, "F1");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    expect(app.pathname()).toBe("/backorders");
    expect(appQuery.calls.toggleBackorder).toEqual([]);
    await press(guardMenu, "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(guardCard);
    await pressShortcut(guardCard, "6");
    expect(app.pathname()).toBe("/settings");
    await flush();

    const restoreButton = buttonByText("Restore sample data");
    act(() => restoreButton.focus());
    await click(restoreButton);
    await settleTimers();
    const restoreDialog = alertDialogByTitle("Restore sample data?");
    expect(restoreDialog).not.toBeNull();
    expect(restoreDialog?.getAttribute("role")).toBe("dialog");
    expect(restoreDialog?.contains(document.activeElement)).toBe(true);
    await pressShortcut(restoreDialog!, "k");
    await pressShortcut(restoreDialog!, "2");
    await press(restoreDialog!, "F1");
    expect(app.pathname()).toBe("/settings");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    await closeDialogWithEscape(restoreDialog!);
    expect(alertDialogByTitle("Restore sample data?")).toBeNull();
    expect(document.activeElement).toBe(restoreButton);
  });

  it("disables workspace commands while loading or failed and refreshes live targets without stale actions", async () => {
    let app = await mountApp({ pathname: "/", loading: true });
    expect(document.body.textContent).toContain("Loading workspace");
    const loadingMenu = await openAppMenu();
    const loadingNewOrder = menuItemByText(loadingMenu, "New special order");
    expect(loadingNewOrder.getAttribute("aria-disabled")).toBe("true");
    expect(loadingNewOrder.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      loadingNewOrder.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    expect(
      menuItemByText(loadingMenu, "Toggle theme").getAttribute("aria-disabled"),
    ).toBeNull();
    expect(
      menuItemByText(loadingMenu, "Keyboard shortcuts").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull();
    await press(loadingMenu, "Escape");
    await settleTimers();
    await pressShortcut(document.body, "1");
    await pressShortcut(document.body, "2");
    await pressShortcut(document.body, "n");
    expect(app.pathname()).toBe("/");
    await openPaletteFrom();
    for (const label of [
      "New special order",
      "Overview",
      "Special orders",
      "Settings",
    ]) {
      const row = paletteRowByLabel(label);
      expect(row.getAttribute("aria-disabled")).toBe("true");
      expect(row.getAttribute("aria-keyshortcuts")).toBeNull();
      expect(row.querySelector('[data-slot="command-shortcut"]')).toBeNull();
    }
    for (const label of [
      "Light",
      "Dark",
      "Toggle theme",
      "Keyboard shortcuts",
    ]) {
      expect(paletteRowByLabel(label).getAttribute("aria-disabled")).toBeNull();
    }
    await click(paletteRowByLabel("New special order"));
    expect(app.pathname()).toBe("/");
    expect(paletteDialog()).not.toBeNull();
    await click(paletteRowByLabel("Keyboard shortcuts"));
    await settleTimers();
    expect(paletteDialog()).toBeNull();
    const loadingHelp = requireHelp();
    expect(helpRow("new-order", loadingHelp)).toBeNull();
    expect(helpRow("go-overview", loadingHelp)).toBeNull();
    expect(helpRow("request-advance", loadingHelp)).toBeNull();
    expect(helpRow("toggle-theme", loadingHelp)).not.toBeNull();
    expect(helpRow("shortcut-help", loadingHelp)).not.toBeNull();
    await closeDialogWithEscape(loadingHelp);
    await openPaletteFrom();
    await click(paletteRowByLabel("Dark"));
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    expect(app.pathname()).toBe("/");

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    );
    await flush();
    await openPaletteFrom();
    expect(
      paletteRowByLabel("Special orders").getAttribute("aria-disabled"),
    ).toBeNull();
    await closeDialogWithEscape(requirePalette());
    await pressShortcut(document.body, "2");
    expect(app.pathname()).toBe("/requests");
    await flush();

    await openPaletteFrom();
    const advance = paletteRowByLabel("Confirm with supplier");
    expect(advance.getAttribute("aria-disabled")).toBeNull();
    assertShortcutDisplay(advance, "request-advance");
    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "cancelled", "Amoxicillin")],
      }),
    );
    await flush();
    const terminalAdvance = paletteRowByLabel(
      COMMAND_COPY.advanceRequestFallback,
    );
    expect(terminalAdvance.getAttribute("aria-disabled")).toBe("true");
    expect(terminalAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      terminalAdvance.querySelector('[data-slot="command-shortcut"]'),
    ).toBeNull();
    expect(
      paletteRowByLabel("Cancel request").getAttribute("aria-disabled"),
    ).toBe("true");
    await click(terminalAdvance);
    expect(appQuery.calls.advance).toEqual([]);
    expect(paletteDialog()).not.toBeNull();
    await closeDialogWithEscape(requirePalette());
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual([]);

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    );
    await flush();
    const liveHelp = await openHelpFrom();
    expect(helpRow("request-advance", liveHelp)?.textContent).toContain(
      "Confirm with supplier",
    );
    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "collected", "Amoxicillin")],
      }),
    );
    await flush();
    expect(helpRow("request-advance", liveHelp)).toBeNull();
    await closeDialogWithEscape(liveHelp);
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual([]);

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    );
    await flush();
    await openPaletteFrom();
    expect(paletteGroupLabels()).toContain(GROUP_LABELS.request);
    appQuery.setReady(makeSnapshot({ requests: [] }));
    await flush();
    expect(paletteGroupLabels()).not.toContain(GROUP_LABELS.request);
    expect(paletteLabels()).not.toContain(COMMAND_COPY.advanceRequestFallback);
    await closeDialogWithEscape(requirePalette());
    await pressShortcut(document.body, "Enter");
    expect(appQuery.calls.advance).toEqual([]);

    await app.cleanup();
    currentCleanup = null;

    app = await mountApp({
      pathname: "/",
      failed: "Workspace schema version 1 is not supported.",
    });
    expect(document.body.textContent).toContain("Workspace could not load");
    await pressShortcut(document.body, "2");
    await pressShortcut(document.body, "n");
    expect(app.pathname()).toBe("/");
    await openPaletteFrom();
    expect(paletteRowByLabel("Settings").getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(
      paletteRowByLabel("New special order").getAttribute("aria-disabled"),
    ).toBe("true");
    await click(paletteRowByLabel("Dark"));
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    expect(app.pathname()).toBe("/");
    const failedMenu = await openAppMenu();
    expect(
      menuItemByText(failedMenu, "New special order").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true");
    expect(
      menuItemByText(failedMenu, "Toggle theme").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull();
    expect(
      menuItemByText(failedMenu, SHELL_COPY.shortcutsTitle).getAttribute(
        "aria-disabled",
      ),
    ).toBeNull();
    await press(failedMenu, "Escape");
    await settleTimers();
    const failedHelp = await openHelpFrom();
    expect(helpRow("go-settings", failedHelp)).toBeNull();
    expect(helpRow("toggle-theme", failedHelp)).not.toBeNull();
    expect(helpRow("shortcut-help", failedHelp)).not.toBeNull();
    expect(helpRow("open-palette", failedHelp)).not.toBeNull();
    await closeDialogWithEscape(failedHelp);

    const deleteButton = buttonByText("Delete workspace file");
    act(() => deleteButton.focus());
    await click(deleteButton);
    await settleTimers();
    const deleteAlert = alertDialogByTitle("Delete workspace file?");
    expect(deleteAlert).not.toBeNull();
    expect(deleteAlert?.getAttribute("role")).toBe("alertdialog");
    expect(deleteAlert?.contains(document.activeElement)).toBe(true);
    await pressShortcut(deleteAlert!, "k");
    await pressShortcut(deleteAlert!, "2");
    await press(deleteAlert!, "F1");
    expect(app.pathname()).toBe("/");
    expect(paletteDialog()).toBeNull();
    expect(helpDialog()).toBeNull();
    await closeDialogWithEscape(deleteAlert!);
    expect(alertDialogByTitle("Delete workspace file?")).toBeNull();
    expect(document.activeElement).toBe(deleteButton);

    appQuery.setReady(
      makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    );
    await flush();
    await pressShortcut(document.body, "3");
    expect(app.pathname()).toBe("/backorders");
  });

  it("dispatches context actions to the opened target without changing selection and keeps backorder activation", async () => {
    const snapshot = makeSnapshot({
      requests: [
        makeRequest("REQ-1", "requested", "Amoxicillin"),
        makeRequest("REQ-2", "ordered", "Ibuprofen"),
      ],
      backorders: [
        makeBackorder("BO-1", "active", "Amoxicillin"),
        makeBackorder("BO-2", "resolved", "Ibuprofen"),
      ],
    });
    const app = await mountApp({ pathname: "/requests", snapshot });
    await flush();
    expect(selectedRequestRow()?.textContent).toContain("REQ-1");
    expect(detailHeading()).toBe("Amoxicillin");

    const target = requestRow("REQ-2");
    act(() => target.focus());
    await rightClick(target);
    const requestMenu = visibleMenuContents()[0];
    await pointerClick(menuItemByText(requestMenu, "Mark in transit"));
    await flush();
    await settleTimers();
    expect(appQuery.calls.advance).toEqual(["REQ-2"]);
    expect(selectedRequestRow()?.textContent).toContain("REQ-1");
    expect(detailHeading()).toBe("Amoxicillin");
    expect(toastMessage()).toContain("REQ-2 moved to in transit.");
    expect(toastRole()).toBe("status");

    const keyboardTarget = requestRow("REQ-2");
    act(() => keyboardTarget.focus());
    await press(keyboardTarget, "F10", { shiftKey: true });
    await keyboardContextMenu(keyboardTarget);
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    expect(
      menuItemByText(visibleMenuContents()[0], "Mark ready for pickup"),
    ).toBeTruthy();
    await press(visibleMenuContents()[0], "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(keyboardTarget);
    expect(selectedRequestRow()?.textContent).toContain("REQ-1");

    await pressShortcut(document.body, "3");
    expect(app.pathname()).toBe("/backorders");
    await flush();
    const targetCard = backorderCard("BO-2");
    act(() => targetCard.focus());
    await rightClick(targetCard);
    const backorderMenu = visibleMenuContents()[0];
    expect(menuItemByText(backorderMenu, "Reopen")).toBeTruthy();
    await pointerClick(menuItemByText(backorderMenu, "Reopen"));
    await flush();
    await settleTimers();
    expect(appQuery.calls.toggleBackorder).toEqual(["BO-2"]);
    expect(toastMessage()).toContain("BO-2 reopened as an active shortage.");
    expect(toastRole()).toBe("status");
    expect(visibleMenuContents().length).toBe(0);

    const cardForEscape = backorderCard("BO-2");
    act(() => cardForEscape.focus());
    await rightClick(cardForEscape);
    await press(visibleMenuContents()[0], "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(cardForEscape);

    const keyboardCard = backorderCard("BO-2");
    act(() => keyboardCard.focus());
    await press(keyboardCard, "ContextMenu");
    await keyboardContextMenu(keyboardCard);
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    expect(menuItemByText(visibleMenuContents()[0], "Resolve")).toBeTruthy();
    await press(visibleMenuContents()[0], "Escape");
    await settleTimers();
    expect(visibleMenuContents().length).toBe(0);
    expect(document.activeElement).toBe(keyboardCard);

    const cardInner = backorderCard("BO-2");
    const innerButton = backorderActionButton(cardInner);
    act(() => innerButton.focus());
    await press(innerButton, "F10", { shiftKey: true });
    await keyboardContextMenu(innerButton);
    await settleTimers();
    expect(visibleMenuContents().length).toBe(1);
    await press(visibleMenuContents()[0], "Escape");
    await settleTimers();
    expect([innerButton, cardInner]).toContain(document.activeElement);
    expect(visibleMenuContents().length).toBe(0);

    const activeCard = backorderCard("BO-1");
    const resolveButton = backorderActionButton(activeCard);
    await click(resolveButton);
    await flush();
    await settleTimers();
    expect(appQuery.calls.toggleBackorder).toEqual(["BO-2", "BO-1"]);
    expect(toastMessage()).toContain("BO-1 marked as resolved.");
    const resolvedCard = backorderCard("BO-1");
    const reopenButton = backorderActionButton(resolvedCard);
    expect(reopenButton.textContent?.trim()).toBe("Reopen");
    act(() => reopenButton.focus());
    await activateNativeButton(reopenButton, "Enter");
    await flush();
    await settleTimers();
    expect(appQuery.calls.toggleBackorder).toEqual(["BO-2", "BO-1", "BO-1"]);
    expect(toastMessage()).toContain("BO-1 reopened as an active shortage.");
    const reactivatedCard = backorderCard("BO-1");
    const resolveAgain = backorderActionButton(reactivatedCard);
    expect(resolveAgain.textContent?.trim()).toBe("Resolve");
    await activateNativeButton(resolveAgain, " ");
    await flush();
    await settleTimers();
    expect(appQuery.calls.toggleBackorder).toEqual([
      "BO-2",
      "BO-1",
      "BO-1",
      "BO-1",
    ]);
    expect(toastMessage()).toContain("BO-1 marked as resolved.");
  });

  it("restores palette and help focus to the opener, destination main, or title bar fallback", async () => {
    const snapshot = makeSnapshot({
      requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
    });
    const app = await mountApp({ pathname: "/requests", snapshot });
    await flush();

    const newOrderButton = buttonByText("New special order");
    act(() => newOrderButton.focus());
    await pressShortcut(newOrderButton, "k");
    const palette = requirePalette();
    await typeInto(paletteInput(palette), "settings");
    await press(paletteInput(palette), "Enter");
    await flush();
    await settleTimers();
    expect(app.pathname()).toBe("/settings");
    const main = document.querySelector<HTMLElement>(
      "main[data-workspace-main]",
    );
    expect(main?.tabIndex).toBe(-1);
    expect(newOrderButton.isConnected).toBe(false);
    expect(document.activeElement).toBe(main);

    await pressShortcut(document.body, "2");
    await flush();
    const secondButton = buttonByText("New special order");
    act(() => secondButton.focus());
    await pressShortcut(secondButton, "k");
    const secondPalette = requirePalette();
    await typeInto(paletteInput(secondPalette), "settings");
    const detachedMain = document.querySelector<HTMLElement>(
      "main[data-workspace-main]",
    );
    const parent = detachedMain?.parentElement ?? null;
    const nextSibling = detachedMain?.nextSibling ?? null;
    detachedMain?.remove();
    await press(paletteInput(secondPalette), "Enter");
    await flush();
    await settleTimers();
    expect(app.pathname()).toBe("/settings");
    expect(document.activeElement).toBe(appMenuTrigger());
    if (detachedMain && parent) {
      parent.insertBefore(detachedMain, nextSibling);
    }

    await pressShortcut(document.body, "2");
    await flush();
    const thirdButton = buttonByText("New special order");
    act(() => thirdButton.focus());
    await pressShortcut(thirdButton, "k");
    const thirdPalette = requirePalette();
    await click(paletteRowByLabel(SHELL_COPY.shortcutsTitle, thirdPalette));
    await settleTimers();
    expect(helpDialog()).not.toBeNull();
    expect(paletteDialog()).toBeNull();
    await closeDialogWithEscape(requireHelp());
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(appMenuTrigger());
  });

  it("keeps right to left alignment, narrow fit, accessible names, shortcuts, theme storage, and action toasts", async () => {
    document.documentElement.dir = "rtl";
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(330);
    const snapshot = makeSnapshot({
      requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      backorders: [makeBackorder("BO-1", "active", "Amoxicillin")],
    });
    const app = await mountApp({ pathname: "/requests", snapshot });
    await flush();

    expect(document.documentElement.dir).toBe("rtl");
    const header = document.querySelector<HTMLElement>("header");
    const titleGroup = header?.firstElementChild as HTMLElement | null;
    const status = document.querySelector<HTMLElement>(
      'header [role="status"]',
    );
    const brand = titleGroup?.querySelector<HTMLElement>("span.truncate");
    const controls = document.querySelector<HTMLElement>(
      '[role="group"][aria-label="Window controls"]',
    );
    expect(header?.className).toContain("ps-3");
    expect(header?.className).toContain("pe-0");
    expect(header?.className).toContain(
      "grid-cols-[minmax(0,1fr)_auto_minmax(138px,1fr)]",
    );
    expect(header?.getAttribute("data-tauri-drag-region")).toBeNull();
    // drag region lives on individual non-interactive children, not the header
    const dragElements = header?.querySelectorAll(
      '[data-tauri-drag-region="deep"]',
    );
    expect(dragElements?.length).toBeGreaterThan(0);
    expect(titleGroup?.className).toContain("pe-2");
    expect(titleGroup?.className).toContain("sm:pe-3");
    expect(titleGroup?.className).not.toContain("pr-");
    expect(titleGroup?.className).toContain("min-w-0");
    expect(status?.className).toContain("max-w-[min(28vw,320px)]");
    expect(brand?.className).toContain("truncate");
    expect(controls?.className).toContain("justify-self-end");
    const headerPadding = 12;
    const windowControls = 3 * 46;
    const statusMax = Math.min(0.28 * 330, 320);
    const brandFixed = 32 + 2 * 8 + 24 + 8;
    expect(
      headerPadding + brandFixed + statusMax + windowControls,
    ).toBeLessThanOrEqual(330);

    const trigger = appMenuTrigger();
    expect(trigger.getAttribute("aria-label")).toBe(SHELL_COPY.appMenuTrigger);
    expect(trigger.parentElement?.firstElementChild).toBe(trigger);
    expect(trigger.className).toContain("h-8");
    expect(trigger.className).toContain("w-8");
    expect(trigger.className).toContain("size-8");
    expect(trigger.hasAttribute("data-tauri-drag-region")).toBe(false);

    const appMenu = await openAppMenu();
    expect(appMenu.className).not.toContain("left-");
    expect(appMenu.className).not.toContain("right-");
    expect(appMenu.className).toContain("max-w-[min(320px,calc(100vw-16px))]");
    expect(appMenu.className).toContain("overflow-y-auto");
    expect(appMenu.getAttribute("role")).toBe("menu");
    const appMenuLabel = document.getElementById(
      appMenu.getAttribute("aria-labelledby") ?? "",
    );
    expect(appMenuLabel?.getAttribute("aria-label")).toBe(
      SHELL_COPY.appMenuTrigger,
    );
    const newOrderItem = menuItemByText(appMenu, "New special order");
    expect(newOrderItem.className).toContain("text-start");
    assertShortcutDisplay(newOrderItem, "new-order");
    expect(accessibleName(newOrderItem)).toContain(
      definitionById("new-order").label as string,
    );
    expect(
      menuItemByText(appMenu, "Light").getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      menuItemByText(appMenu, "Dark").getAttribute("aria-checked"),
    ).toBe("false");
    const toggleItem = menuItemByText(appMenu, "Toggle theme");
    expect(accessibleName(toggleItem)).toContain("Toggle theme");
    assertShortcutDisplay(toggleItem, "toggle-theme");
    const helpItem = menuItemByText(appMenu, SHELL_COPY.shortcutsTitle);
    expect(accessibleName(helpItem)).toContain(SHELL_COPY.shortcutsTitle);
    assertShortcutDisplay(helpItem, "shortcut-help");
    const goTrigger = menuItemByText(appMenu, "Go to");
    expect(goTrigger.classList.contains("text-start")).toBe(true);
    expect(goTrigger.querySelector("[data-mirror]")).not.toBeNull();
    await pointerClick(goTrigger);
    await settleTimers();
    const submenu = visibleMenuContents()[1];
    expect(submenu).toBeTruthy();
    const submenuLabel = document.getElementById(
      submenu.getAttribute("aria-labelledby") ?? "",
    );
    expect(submenuLabel?.textContent).toContain(GROUP_LABELS.go);
    const goDefinitions = COMMAND_DEFINITIONS.filter(
      (definition) => definition.group === "go",
    );
    expect(goDefinitions.length).toBe(6);
    for (const definition of goDefinitions) {
      const label =
        typeof definition.label === "string" ? definition.label : "";
      const viewItem = menuItemByText(submenu, label);
      expect(viewItem.getAttribute("role")).toBe("menuitemradio");
      expect(viewItem.getAttribute("aria-checked")).toBe(
        label === VIEW_LABEL.requests ? "true" : "false",
      );
      expect(viewItem.className).toContain("text-start");
      expect(accessibleName(viewItem)).toContain(label);
      assertShortcutDisplay(viewItem, definition.id);
    }
    await press(submenu, "Escape");
    await settleTimers();
    if (visibleMenuContents().length > 0) {
      await press(appMenu, "Escape");
      await settleTimers();
    }
    expect(visibleMenuContents().length).toBe(0);

    const palette = await openPaletteFrom();
    expect(palette.className).toContain("w-[min(560px,calc(100vw-24px))]");
    expect(palette.className).toContain("max-h-[calc(100vh-24px)]");
    expect(palette.className).toContain("flex-col");
    expect(palette.className).not.toContain("left-");
    expect(palette.className).not.toContain("right-");
    const paletteTitle = document.getElementById(
      palette.getAttribute("aria-labelledby") ?? "",
    );
    expect(paletteTitle?.textContent).toBe(SHELL_COPY.paletteTitle);
    const paletteDescription = document.getElementById(
      palette.getAttribute("aria-describedby") ?? "",
    );
    expect(paletteDescription?.textContent).toBe(SHELL_COPY.paletteDescription);
    expect(paletteInput(palette).getAttribute("aria-label")).toBe(
      SHELL_COPY.paletteSearchLabel,
    );
    expect(
      palette.querySelector(`button[aria-label="${SHELL_COPY.paletteClose}"]`),
    ).not.toBeNull();
    const paletteList = palette.querySelector('[role="listbox"]');
    expect(paletteList?.className).toContain("overflow-y-auto");
    expect(paletteList?.className).toContain("min-h-0");
    expect(paletteList?.className).toContain("flex-1");
    const paletteAdvance = paletteRowByLabel("Confirm with supplier", palette);
    expect(paletteAdvance.className).toContain("text-start");
    expect(paletteAdvance.querySelector("[data-mirror]")).not.toBeNull();
    const paletteExpected: readonly [string, string | null][] = [
      ["New special order", "new-order"],
      ["Overview", "go-overview"],
      ["Special orders", "go-requests"],
      ["Backorders", "go-backorders"],
      ["Suppliers", "go-suppliers"],
      ["What's new", "go-whats-new"],
      ["Settings", "go-settings"],
      ["Light", null],
      ["Dark", null],
      ["Toggle theme", "toggle-theme"],
      ["Confirm with supplier", "request-advance"],
      ["Cancel request", null],
      [SHELL_COPY.shortcutsTitle, "shortcut-help"],
    ];
    for (const [label, commandId] of paletteExpected) {
      const row = paletteRowByLabel(label, palette);
      expect(row.className).toContain("text-start");
      expect(accessibleName(row)).toBe(label);
      if (commandId) {
        assertShortcutDisplay(row, commandId);
      } else {
        expect(row.getAttribute("aria-keyshortcuts")).toBeNull();
        expect(
          row.querySelector('[data-slot="command-shortcut"]'),
        ).toBeNull();
      }
    }
    await closeDialogWithEscape(palette);

    const row = requestRow("REQ-1");
    act(() => row.focus());
    await rightClick(row);
    const requestMenu = visibleMenuContents()[0];
    expect(requestMenu.className).not.toContain("left-");
    expect(requestMenu.className).not.toContain("right-");
    expect(requestMenu.className).toContain(
      "max-w-[min(320px,calc(100vw-16px))]",
    );
    expect(requestMenu.className).toContain("overflow-y-auto");
    expect(requestMenu.getAttribute("role")).toBe("menu");
    expect(requestMenu.getAttribute("aria-label")).toBe(
      SHELL_COPY.requestContextMenu,
    );
    expect(accessibleName(row)).toContain("REQ-1");
    const requestAdvance = menuItemByText(requestMenu, "Confirm with supplier");
    expect(requestAdvance.className).toContain("text-start");
    expect(requestAdvance.querySelector("[data-mirror]")).not.toBeNull();
    expect(accessibleName(requestAdvance)).toContain("Confirm with supplier");
    expect(requestAdvance.getAttribute("aria-description")).toBe(
      definitionById("request-advance").description,
    );
    expect(requestAdvance.getAttribute("aria-keyshortcuts")).toBeNull();
    const requestCancel = menuItemByText(requestMenu, "Cancel request");
    expect(accessibleName(requestCancel)).toContain("Cancel request");
    expect(requestCancel.getAttribute("aria-description")).toBe(
      definitionById("request-cancel").description,
    );
    expect(requestCancel.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      requestCancel.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    await press(requestMenu, "Escape");
    await settleTimers();

    const help = await openHelpFrom();
    expect(help.className).toContain("w-[min(560px,calc(100vw-24px))]");
    expect(help.className).toContain("max-h-[calc(100vh-24px)]");
    expect(help.className).toContain("flex-col");
    expect(help.className).not.toContain("left-");
    expect(help.className).not.toContain("right-");
    expect(
      help.querySelector(`button[aria-label="${SHELL_COPY.shortcutsClose}"]`),
    ).not.toBeNull();
    const helpTitle = document.getElementById(
      help.getAttribute("aria-labelledby") ?? "",
    );
    expect(helpTitle?.textContent).toBe(SHELL_COPY.shortcutsTitle);
    const helpDescription = document.getElementById(
      help.getAttribute("aria-describedby") ?? "",
    );
    expect(helpDescription?.textContent).toBe(SHELL_COPY.shortcutsDescription);
    const helpList = help.querySelector('[data-slot="shortcut-list"]');
    expect(helpList?.className).toContain("overflow-y-auto");
    expect(helpList?.className).toContain("min-h-0");
    expect(helpList?.className).toContain("flex-1");
    const helpAdvance = helpRow("request-advance", help);
    if (!helpAdvance) throw new Error("Missing help advance row");
    expect(helpAdvance.className).toContain("text-start");
    expect(
      helpAdvance
        .querySelector('[data-slot="shortcut-icon"]')
        ?.getAttribute("data-mirror"),
    ).toBe("");
    expect(helpAdvance.getAttribute("aria-keyshortcuts")).toBe(
      ariaKeyshortcuts("mod+enter"),
    );
    const helpAdvanceHint = helpAdvance.querySelector<HTMLElement>(
      '[data-slot="shortcut-hint"]',
    );
    expect(helpAdvanceHint?.textContent).toBe(formatShortcut("mod+enter"));
    expect(helpAdvanceHint?.getAttribute("dir")).toBe("ltr");
    expect(
      helpAdvance.querySelector('[data-slot="shortcut-description"]')
        ?.textContent,
    ).toBe(definitionById("request-advance").description);
    const helpRows = Array.from(
      help.querySelectorAll<HTMLElement>('[data-slot="shortcut-row"]'),
    );
    expect(helpRows.length).toBeGreaterThan(0);
    for (const helpRowElement of helpRows) {
      const commandId = helpRowElement.getAttribute("data-command-id") ?? "";
      const definition = definitionById(commandId);
      if (!definition.shortcut) {
        throw new Error(`Help row without shortcut: ${commandId}`);
      }
      expect(helpRowElement.getAttribute("aria-keyshortcuts")).toBe(
        ariaKeyshortcuts(definition.shortcut),
      );
      const hint = helpRowElement.querySelector<HTMLElement>(
        '[data-slot="shortcut-hint"]',
      );
      expect(hint?.textContent).toBe(formatShortcut(definition.shortcut));
      expect(hint?.getAttribute("dir")).toBe("ltr");
      expect(
        helpRowElement.querySelector('[data-slot="shortcut-description"]')
          ?.textContent,
      ).toBe(definition.description);
      if (typeof definition.label === "string") {
        expect(
          helpRowElement.querySelector('[data-slot="shortcut-label"]')
            ?.textContent,
        ).toBe(definition.label);
      }
      expect(helpRowElement.className).toContain("text-start");
    }
    const helpGroupElements = Array.from(
      help.querySelectorAll<HTMLElement>('[data-slot="shortcut-group"]'),
    );
    expect(helpGroupElements.length).toBeGreaterThan(0);
    for (const groupElement of helpGroupElements) {
      const group = (groupElement.getAttribute("data-group") ??
        "") as keyof typeof GROUP_LABELS;
      const headingId = groupElement.getAttribute("aria-labelledby") ?? "";
      expect(document.getElementById(headingId)?.textContent).toBe(
        GROUP_LABELS[group],
      );
    }
    await closeDialogWithEscape(help);

    await pressShortcut(document.body, "3");
    await flush();
    const card = backorderCard("BO-1");
    expect(card.getAttribute("aria-label")).toContain("BO-1");
    act(() => card.focus());
    await rightClick(card);
    const backorderMenu = visibleMenuContents()[0];
    expect(backorderMenu.className).not.toContain("left-");
    expect(backorderMenu.className).not.toContain("right-");
    expect(backorderMenu.className).toContain(
      "max-w-[min(320px,calc(100vw-16px))]",
    );
    expect(backorderMenu.className).toContain("overflow-y-auto");
    expect(backorderMenu.getAttribute("role")).toBe("menu");
    expect(backorderMenu.getAttribute("aria-label")).toBe(
      SHELL_COPY.backorderContextMenu,
    );
    expect(accessibleName(card)).toContain("BO-1");
    const backorderItem = menuItemByText(backorderMenu, "Resolve");
    expect(backorderItem.className).toContain("text-start");
    expect(accessibleName(backorderItem)).toContain("Resolve");
    expect(backorderItem.getAttribute("aria-description")).toBe(
      definitionById("backorder-toggle").description,
    );
    expect(backorderItem.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(
      backorderItem.querySelector('[data-slot="menu-shortcut"]'),
    ).toBeNull();
    await press(backorderMenu, "Escape");
    await settleTimers();

    tauriMock.isTauri = true;
    act(() => {
      trigger.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true, cancelable: true }),
      );
    });
    expect(tauriMock.toggleMaximize).not.toHaveBeenCalled();
    act(() => {
      header?.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(tauriMock.toggleMaximize).toHaveBeenCalledTimes(1);
    tauriMock.isTauri = false;

    const themeMenu = await openAppMenu();
    const darkItem = menuItemByText(themeMenu, "Dark");
    expect(darkItem.className).toContain("text-start");
    expect(darkItem.getAttribute("aria-keyshortcuts")).toBeNull();
    await pointerClick(darkItem);
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
    const themedMenu = await openAppMenu();
    expect(
      menuItemByText(themedMenu, "Dark").getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      menuItemByText(themedMenu, "Light").getAttribute("aria-checked"),
    ).toBe("false");
    await pointerClick(menuItemByText(themedMenu, "Toggle theme"));
    await flush();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("light");
    await pressShortcut(document.body, "l", { shiftKey: true });
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");

    await pressShortcut(document.body, "6");
    expect(app.pathname()).toBe("/settings");
    await flush();
    const darkOption = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
    ).find((button) => button.textContent?.includes("Dark"));
    if (!darkOption) throw new Error("Missing dark theme option");
    await click(darkOption);
    await pressShortcut(document.body, "2");
    await flush();
    expect(app.pathname()).toBe("/requests");
    expect(document.activeElement).toBeTruthy();

    appQuery.failNext("advance", new Error("Workspace unavailable."));
    const beforeAdvance = appQuery.calls.advance.length;
    await openPaletteFrom();
    await click(paletteRowByLabel("Confirm with supplier"));
    await flush();
    await settleTimers();
    expect(appQuery.calls.advance.length).toBe(beforeAdvance + 1);
    expect(toastRole()).toBe("alert");
    expect(toastMessage()).toContain("Workspace unavailable.");
    await openPaletteFrom();
    await click(paletteRowByLabel("Confirm with supplier"));
    await flush();
    await settleTimers();
    expect(toastRole()).toBe("status");
    expect(toastMessage()).toContain("REQ-1 moved to supplier confirmed.");

    appQuery.failNext("cancel", new Error("Workspace unavailable."));
    const beforeCancel = appQuery.calls.cancel.length;
    await openPaletteFrom();
    await click(paletteRowByLabel("Cancel request"));
    await flush();
    await settleTimers();
    expect(appQuery.calls.cancel.length).toBe(beforeCancel + 1);
    expect(toastRole()).toBe("alert");
    expect(toastMessage()).toContain("Workspace unavailable.");
    await openPaletteFrom();
    await click(paletteRowByLabel("Cancel request"));
    await flush();
    await settleTimers();
    expect(toastRole()).toBe("status");
    expect(toastMessage()).toContain("REQ-1 cancelled.");

    await pressShortcut(document.body, "3");
    await flush();
    appQuery.failNext("toggleBackorder", new Error("Workspace unavailable."));
    const cardForError = backorderCard("BO-1");
    act(() => cardForError.focus());
    await rightClick(cardForError);
    await pointerClick(menuItemByText(visibleMenuContents()[0], "Resolve"));
    await flush();
    await settleTimers();
    expect(toastRole()).toBe("alert");
    expect(toastMessage()).toContain("Workspace unavailable.");
    const cardForSuccess = backorderCard("BO-1");
    act(() => cardForSuccess.focus());
    await rightClick(cardForSuccess);
    await pointerClick(menuItemByText(visibleMenuContents()[0], "Resolve"));
    await flush();
    await settleTimers();
    expect(toastRole()).toBe("status");
    expect(toastMessage()).toContain("BO-1 marked as resolved.");
  });

  it("restores a persisted theme from the existing storage key on mount", async () => {
    localStorage.setItem("pharmacy-backorders.theme", "dark");
    await mountApp({
      pathname: "/",
      snapshot: makeSnapshot({
        requests: [makeRequest("REQ-1", "requested", "Amoxicillin")],
      }),
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pharmacy-backorders.theme")).toBe("dark");
  });
});
