// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TitleBar } from "./TitleBar";

const mocks = vi.hoisted(() => ({
  focused: true,
  focusHandler: null as ((event: { payload: boolean }) => void) | null,
  snapHandler: null as ((event: { payload: string }) => void) | null,
  focusUnlisten: vi.fn(),
  toggleMaximize: vi.fn(async () => {}),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: vi.fn(async () => undefined),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (_event: string, handler: (event: { payload: string }) => void) => {
    mocks.snapHandler = handler;
    return () => {};
  }),
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    minimize: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    toggleMaximize: mocks.toggleMaximize,
    isMaximized: vi.fn(async () => false),
    isFocused: vi.fn(async () => mocks.focused),
    onFocusChanged: vi.fn(
      async (handler: (event: { payload: boolean }) => void) => {
        mocks.focusHandler = handler;
        return mocks.focusUnlisten;
      },
    ),
    onResized: vi.fn(async () => () => {}),
    onScaleChanged: vi.fn(async () => () => {}),
  }),
}));

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

describe("TitleBar focus states", () => {
  let container: HTMLDivElement;
  let root: Root;
  let mounted = false;

  beforeEach(async () => {
    mocks.focused = true;
    mocks.focusHandler = null;
    mocks.snapHandler = null;
    mocks.focusUnlisten.mockClear();
    mocks.toggleMaximize.mockClear();
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => {});
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mounted = true;
    await act(async () => {
      root.render(
        <TitleBar
          viewLabel="Overview"
          statusLabel="4 open"
          statusTone="info"
          statusTitle="4 open orders"
          statusBusy={false}
        />,
      );
      await Promise.resolve();
    });
  });

  afterEach(async () => {
    if (mounted) {
      await act(async () => {
        root.unmount();
      });
    }
    container.remove();
    vi.unstubAllGlobals();
  });

  it("applies and clears inactive title bar and caption states on focus changes", async () => {
    const header = container.querySelector("header");
    const titleGroup = header?.firstElementChild as HTMLElement | null;
    const statusPill = container.querySelector('[role="status"]') as HTMLElement | null;
    const minimize = container.querySelector(
      'button[aria-label="Minimize window"]',
    ) as HTMLButtonElement | null;
    const maximize = container.querySelector(
      'button[aria-label="Maximize window"]',
    ) as HTMLButtonElement | null;
    const close = container.querySelector(
      'button[aria-label="Close window"]',
    ) as HTMLButtonElement | null;

    expect(header?.dataset.focused).toBe("true");
    expect(titleGroup?.className).not.toContain("opacity-55");
    expect(statusPill?.className).not.toContain("opacity-55");
    expect(minimize?.className).toContain("hover:bg-titlebar-hover");
    expect(close?.className).toContain("hover:bg-window-close");

    await act(async () => {
      mocks.snapHandler?.({ payload: "mouseenter" });
    });
    expect(maximize?.className).toContain("bg-titlebar-hover");
    await act(async () => {
      mocks.snapHandler?.({ payload: "mouseleave" });
    });

    await act(async () => {
      mocks.focusHandler?.({ payload: false });
    });

    expect(header?.dataset.focused).toBe("false");
    expect(titleGroup?.className).toContain("opacity-55");
    expect(statusPill?.className).toContain("opacity-55");
    expect(minimize?.className).toContain("text-ink-tertiary");
    expect(minimize?.className).not.toContain("hover:bg-titlebar-hover");
    expect(maximize?.className).toContain("text-ink-tertiary");
    expect(maximize?.className).not.toContain("hover:bg-titlebar-hover");
    expect(close?.className).toContain("text-ink-tertiary");
    expect(close?.className).not.toContain("hover:bg-window-close");

    await act(async () => {
      mocks.snapHandler?.({ payload: "mouseenter" });
      mocks.snapHandler?.({ payload: "mousedown" });
    });
    expect(maximize?.className).not.toContain("bg-titlebar-hover");
    expect(maximize?.className).not.toContain("bg-titlebar-active");

    await act(async () => {
      mocks.focusHandler?.({ payload: true });
    });

    expect(header?.dataset.focused).toBe("true");
    expect(titleGroup?.className).not.toContain("opacity-55");
    expect(statusPill?.className).not.toContain("opacity-55");
    expect(minimize?.className).toContain("hover:bg-titlebar-hover");
    expect(maximize?.className).toContain("hover:bg-titlebar-hover");
    expect(close?.className).toContain("hover:bg-window-close");

    await act(async () => {
      root.unmount();
    });
    mounted = false;
    expect(mocks.focusUnlisten).toHaveBeenCalledTimes(1);
  });

  it("places the app menu at the logical start of the brand cluster before the icon", async () => {
    await act(async () => {
      root.render(
        <TitleBar
          viewLabel="Overview"
          statusLabel="4 open"
          statusTone="info"
          statusTitle="4 open orders"
          statusBusy={false}
          appMenu={<button type="button">Application menu</button>}
        />,
      );
      await Promise.resolve();
    });

    const header = container.querySelector("header");
    const titleGroup = header?.firstElementChild as HTMLElement | null;
    expect(titleGroup?.className).toContain("gap-2");
    expect(titleGroup?.className).toContain("sm:gap-2.5");
    expect(titleGroup?.className).toContain("pe-2");
    expect(titleGroup?.className).toContain("sm:pe-3");
    expect(titleGroup?.className).not.toContain("pr-3");
    expect(header?.className).toContain("ps-3");
    expect(header?.className).toContain("pe-0");
    expect(header?.className).toContain("minmax(138px,1fr)");

    const first = titleGroup?.firstElementChild as HTMLElement | null;
    const second = titleGroup?.children[1] as HTMLElement | null;
    expect(first?.tagName).toBe("BUTTON");
    expect(second?.tagName).toBe("IMG");
  });

  it("keeps the narrow title bar budget at 330 pixels with truncating brand text", async () => {
    const header = container.querySelector("header") as HTMLElement;
    const titleGroup = header.firstElementChild as HTMLElement;
    const status = container.querySelector('[role="status"]') as HTMLElement;
    const brand = titleGroup.querySelector("span.truncate") as HTMLElement;
    const controls = container.querySelector(
      '[role="group"][aria-label="Window controls"]',
    ) as HTMLElement;

    const headerPadding = 12;
    const windowControls = 3 * 46;
    const statusMax = Math.min(0.28 * 330, 320);
    const brandFixed = 32 + 2 * 8 + 24 + 8;
    expect(header.className).toContain("ps-3");
    expect(header.className).toContain("grid-cols-[minmax(0,1fr)_auto_minmax(138px,1fr)]");
    expect(status.className).toContain("max-w-[min(28vw,320px)]");
    expect(status.className).toContain("min-w-0");
    expect(brand.className).toContain("min-w-0");
    expect(brand.className).toContain("truncate");
    expect(titleGroup.className).toContain("min-w-0");
    expect(controls.className).toContain("justify-self-end");
    expect(headerPadding + brandFixed + statusMax + windowControls).toBeLessThanOrEqual(330);
  });

  it("does not maximize when the app menu button is double clicked", async () => {
    await act(async () => {
      root.render(
        <TitleBar
          viewLabel="Overview"
          statusLabel="4 open"
          statusTone="info"
          statusTitle="4 open orders"
          statusBusy={false}
          appMenu={<button type="button">Application menu</button>}
        />,
      );
      await Promise.resolve();
    });

    const button = container.querySelector(
      'button[aria-label="Application menu"], header button',
    ) as HTMLButtonElement;
    await act(async () => {
      button.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });
    expect(mocks.toggleMaximize).not.toHaveBeenCalled();

    await act(async () => {
      const header = container.querySelector("header") as HTMLElement;
      header.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });
    expect(mocks.toggleMaximize).toHaveBeenCalledTimes(1);
  });
});
