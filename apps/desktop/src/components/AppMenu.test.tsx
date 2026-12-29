// @vitest-environment jsdom
import { act, useMemo, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveCommands,
  type CommandRuntime,
} from "../commands";
import { isViewPathActive, VIEW_PATH } from "../lib/routes";
import type {
  Backorder,
  SpecialRequest,
  Theme,
  ViewId,
} from "../lib/types";
import { AppMenu } from "./AppMenu";

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

function makeRuntime(
  overrides: Partial<CommandRuntime> = {},
): CommandRuntime {
  const requests: SpecialRequest[] = [];
  const backorders: Backorder[] = [];
  return {
    pathname: "/",
    workspace: { hasSnapshot: true, loading: false, failed: false },
    requests,
    backorders,
    selectedRequestId: null,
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

function currentViewOf(pathname: string): ViewId | null {
  for (const view of Object.keys(VIEW_PATH) as ViewId[]) {
    if (isViewPathActive(pathname, view)) return view;
  }
  return null;
}

interface MenuHarnessProps {
  initialPathname?: string;
  initialTheme?: Theme;
  workspaceState?: CommandRuntime["workspace"];
  onOpenChange?: (open: boolean) => void;
  onOpenShortcutsHelp?: () => void;
  onState?: (state: { pathname: string; theme: Theme }) => void;
}

function MenuHarness({
  initialPathname = "/",
  initialTheme = "light",
  workspaceState,
  onOpenChange,
  onOpenShortcutsHelp,
  onState,
}: MenuHarnessProps) {
  const [pathname, setPathname] = useState(initialPathname);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const runtime = useMemo<CommandRuntime>(
    () =>
      makeRuntime({
        pathname,
        theme,
        workspace: workspaceState ?? {
          hasSnapshot: true,
          loading: false,
          failed: false,
        },
        navigate: (path) => setPathname(path),
        setTheme: (next) => setThemeState(next),
        toggleTheme: () =>
          setThemeState((current) => (current === "dark" ? "light" : "dark")),
        openShortcutsHelp: () => onOpenShortcutsHelp?.(),
      }),
    [pathname, theme, workspaceState, onOpenShortcutsHelp],
  );
  onState?.({ pathname, theme });
  const commands = useMemo(() => resolveCommands(runtime, "menu"), [runtime]);
  return (
    <AppMenu
      commands={commands}
      currentView={currentViewOf(pathname)}
      theme={theme}
      onOpenChange={onOpenChange}
    />
  );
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

function key(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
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

describe("AppMenu", () => {
  let container: HTMLDivElement;
  let root: Root;
  let mounted = false;

  beforeEach(() => {
    localStorage.clear();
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
    if (!HTMLElement.prototype.showPopover) {
      HTMLElement.prototype.showPopover = () => {};
      HTMLElement.prototype.hidePopover = () => {};
    }
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = () => {};
    }
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mounted = true;
  });

  afterEach(async () => {
    if (mounted) {
      await act(async () => {
        root.unmount();
      });
    }
    container.remove();
    document.documentElement.removeAttribute("dir");
    vi.unstubAllGlobals();
  });

  async function render(element: React.ReactElement) {
    await act(async () => {
      root.render(element);
      await Promise.resolve();
    });
  }

  function trigger(): HTMLButtonElement {
    const element = container.querySelector(
      'button[aria-label="Application menu"]',
    ) as HTMLButtonElement | null;
    if (!element) throw new Error("Missing application menu trigger");
    return element;
  }

  function menuContent(rootNode: ParentNode = document): HTMLElement {
    const element = rootNode.querySelector(
      '[data-slot="menu-content"]',
    ) as HTMLElement | null;
    if (!element) throw new Error("Missing open menu content");
    return element;
  }

  function menuItemByText(
    text: string,
    rootNode: ParentNode = document,
  ): HTMLElement {
    const items = Array.from(
      rootNode.querySelectorAll(
        '[role="menuitem"], [role="menuitemradio"], [data-slot="menu-trigger"]',
      ),
    ) as HTMLElement[];
    const found = items.find((item) => item.textContent?.includes(text));
    if (!found) throw new Error(`Missing menu item: ${text}`);
    return found;
  }

  it("renders a 32 pixel trigger at the start of the title bar brand cluster", async () => {
    await render(<MenuHarness />);
    const trigger = container.querySelector(
      'button[aria-label="Application menu"]',
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.className).toContain("size-8");
    expect(trigger?.className).toContain("h-8");
    expect(trigger?.className).toContain("w-8");
    expect(trigger?.className).toContain("focus-visual-inset");
    expect(trigger?.getAttribute("type")).toBe("button");
    expect(trigger?.hasAttribute("data-tauri-drag-region")).toBe(false);
  });

  it("opens by pointer and exposes catalog commands, views, theme, and hints", async () => {
    const onOpenChange = vi.fn();
    await render(
      <MenuHarness initialPathname="/requests" onOpenChange={onOpenChange} />,
    );
    const trigger = container.querySelector(
      'button[aria-label="Application menu"]',
    ) as HTMLButtonElement;
    pointerClick(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(true);

    const content = document.querySelector(
      '[data-slot="menu-content"]',
    ) as HTMLElement | null;
    expect(content).not.toBeNull();
    expect(content?.textContent).toContain("New special order");
    expect(content?.textContent).toContain("Go to");
    expect(content?.textContent).toContain("Appearance");
    expect(content?.textContent).toContain("Light");
    expect(content?.textContent).toContain("Dark");
    expect(content?.textContent).toContain("Toggle theme");
    expect(content?.textContent).toContain("Help");
    expect(content?.textContent).toContain("Keyboard shortcuts");

    const newOrder = document.querySelector(
      '[data-slot="menu-item"]',
    ) as HTMLElement | null;
    expect(newOrder?.textContent).toContain("New special order");
    expect(newOrder?.getAttribute("aria-keyshortcuts")).toBeTruthy();
    expect(
      newOrder?.querySelector('[data-slot="menu-shortcut"]')?.getAttribute("dir"),
    ).toBe("ltr");

    const helpItem = menuItemByText("Keyboard shortcuts", menuContent());
    expect(helpItem.getAttribute("aria-keyshortcuts")).toBeTruthy();
    expect(
      helpItem.querySelector('[data-slot="menu-shortcut"]')?.textContent,
    ).toContain("F1");
    expect(
      helpItem.querySelector('[data-slot="menu-shortcut"]')?.getAttribute("dir"),
    ).toBe("ltr");

    key(trigger, "Escape");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(document.activeElement).toBe(trigger);
  });

  it("opens with Enter and Space and closes with Escape returning focus", async () => {
    const onOpenChange = vi.fn();
    await render(<MenuHarness onOpenChange={onOpenChange} />);
    const button = trigger();
    button.focus();

    activateNativeButton(button, "Enter");
    await act(async () => {
      await Promise.resolve();
    });
    expect(menuContent()).toBeTruthy();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    key(menuContent(), "Escape");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(document.activeElement).toBe(button);

    activateNativeButton(button, " ");
    await act(async () => {
      await Promise.resolve();
    });
    expect(menuContent()).toBeTruthy();
    key(menuContent(), "Escape");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(document.activeElement).toBe(button);
  });

  it("checks the current view in the Go to submenu and navigates on choice", async () => {
    const onOpenChange = vi.fn();
    let latest: { pathname: string; theme: Theme } = {
      pathname: "/requests",
      theme: "light",
    };
    await render(
      <MenuHarness
        initialPathname="/requests"
        onOpenChange={onOpenChange}
        onState={(state) => {
          latest = state;
        }}
      />,
    );

    pointerClick(trigger());
    const content = menuContent();
    const goTrigger = menuItemByText("Go to", content);
    pointerClick(goTrigger);
    const subcontent = document.querySelectorAll(
      '[data-slot="menu-content"]',
    )[1] as HTMLElement;
    expect(subcontent).toBeTruthy();

    const requestsItem = menuItemByText("Special orders", subcontent);
    expect(requestsItem.getAttribute("role")).toBe("menuitemradio");
    expect(requestsItem.getAttribute("aria-checked")).toBe("true");
    expect(requestsItem.hasAttribute("data-checked")).toBe(true);
    expect(requestsItem.querySelector('[data-slot="menu-shortcut"]')).not.toBeNull();

    const suppliersItem = menuItemByText("Suppliers", subcontent);
    expect(suppliersItem.getAttribute("aria-checked")).toBe("false");
    pointerClick(suppliersItem);

    expect(latest.pathname).toBe("/suppliers");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("reflects and updates the theme radio choices and closes after each command", async () => {
    const onOpenChange = vi.fn();
    let latest: { pathname: string; theme: Theme } = {
      pathname: "/",
      theme: "light",
    };
    await render(
      <MenuHarness
        onOpenChange={onOpenChange}
        onState={(state) => {
          latest = state;
        }}
      />,
    );

    pointerClick(trigger());
    let content = menuContent();
    const light = menuItemByText("Light", content);
    const dark = menuItemByText("Dark", content);
    expect(light.getAttribute("aria-checked")).toBe("true");
    expect(dark.getAttribute("aria-checked")).toBe("false");

    pointerClick(dark);
    expect(latest.theme).toBe("dark");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.activeElement).toBe(trigger());

    pointerClick(trigger());
    content = menuContent();
    expect(menuItemByText("Dark", content).getAttribute("aria-checked")).toBe(
      "true",
    );
    pointerClick(menuItemByText("Toggle theme", content));
    expect(latest.theme).toBe("light");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("closes after starting a new order and disables workspace commands while loading", async () => {
    const onOpenChange = vi.fn();
    let latest: { pathname: string; theme: Theme } = {
      pathname: "/",
      theme: "light",
    };
    await render(
      <MenuHarness
        onOpenChange={onOpenChange}
        onState={(state) => {
          latest = state;
        }}
      />,
    );

    pointerClick(trigger());
    pointerClick(menuItemByText("New special order", menuContent()));
    expect(latest.pathname).toBe("/requests/new");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.activeElement).toBe(trigger());

    await render(
      <MenuHarness
        workspaceState={{ hasSnapshot: false, loading: true, failed: false }}
        onOpenChange={onOpenChange}
        onState={(state) => {
          latest = state;
        }}
      />,
    );
    pointerClick(trigger());
    const content = menuContent();
    const newOrder = menuItemByText("New special order", content);
    expect(newOrder.getAttribute("aria-disabled")).toBe("true");
    expect(newOrder.querySelector('[data-slot="menu-shortcut"]')).toBeNull();
    pointerClick(newOrder);
    expect(latest.pathname).toBe("/requests/new");
    expect(content.isConnected).toBe(true);
    key(content, "Escape");

    pointerClick(trigger());
    const goTrigger = menuItemByText("Go to", menuContent());
    pointerClick(goTrigger);
    const subcontent = document.querySelectorAll(
      '[data-slot="menu-content"]',
    )[1] as HTMLElement;
    const overview = menuItemByText("Overview", subcontent);
    expect(overview.getAttribute("aria-disabled")).toBe("true");
    pointerClick(overview);
    expect(latest.pathname).toBe("/requests/new");
  });

  it("opens keyboard shortcuts from the Help group and closes the menu", async () => {
    const onOpenChange = vi.fn();
    const onOpenShortcutsHelp = vi.fn();
    await render(
      <MenuHarness
        onOpenChange={onOpenChange}
        onOpenShortcutsHelp={onOpenShortcutsHelp}
      />,
    );
    pointerClick(trigger());
    pointerClick(menuItemByText("Keyboard shortcuts", menuContent()));
    expect(onOpenShortcutsHelp).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("moves with arrow keys, opens the Go to submenu, and supports typeahead", async () => {
    await render(<MenuHarness />);
    pointerClick(trigger());
    await act(async () => {
      await Promise.resolve();
    });
    const content = menuContent();
    key(content, "ArrowDown");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("New special order");

    key(content, "ArrowDown");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Go to");

    key(content, "ArrowRight");
    await act(async () => {
      await Promise.resolve();
    });
    const menus = document.querySelectorAll('[role="menu"]');
    expect(menus.length).toBe(2);
    const submenu = menus[1] as HTMLElement;
    expect(submenu.textContent).toContain("Overview");

    key(submenu, "ArrowLeft");
    expect(
      document.querySelector('[data-highlighted]')?.textContent,
    ).toContain("Go to");

    key(content, "t");
    const highlighted = document.querySelector(
      '[data-highlighted]',
    ) as HTMLElement | null;
    expect(highlighted?.textContent).toContain("Toggle theme");
    expect(highlighted?.className).toContain("focus-visual");
  });

  it("keeps hints left to right and logical alignment in a right to left document", async () => {
    document.documentElement.dir = "rtl";
    await render(<MenuHarness />);
    pointerClick(trigger());
    const content = menuContent();
    expect(menuItemByText("New special order", content).className).toContain(
      "text-start",
    );
    expect(
      content.querySelector('[data-slot="menu-shortcut"]')?.getAttribute("dir"),
    ).toBe("ltr");
    expect(
      content.querySelector('[data-mirror]')?.getAttribute("data-mirror"),
    ).toBe("");
  });
});
