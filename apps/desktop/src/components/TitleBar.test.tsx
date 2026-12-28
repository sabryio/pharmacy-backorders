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
    toggleMaximize: vi.fn(async () => {}),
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
});
