import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

const SNAP_BUTTON_EVENT = "window-chrome://snap-button";
const SET_MAXIMIZE_BOUNDS_COMMAND = "set_maximize_button_bounds";

type SnapButtonEvent =
  | "mouseenter"
  | "mouseleave"
  | "mousedown"
  | "mouseup"
  | "click";

function minimizeWindow(): void {
  if (!isTauri()) return;
  void getCurrentWindow()
    .minimize()
    .catch(() => {});
}

function closeWindow(): void {
  if (!isTauri()) return;
  void getCurrentWindow()
    .close()
    .catch(() => {});
}

function toggleMaximized(onChange: (value: boolean) => void): void {
  if (!isTauri()) return;
  const appWindow = getCurrentWindow();
  void appWindow
    .toggleMaximize()
    .then(() => appWindow.isMaximized())
    .then(onChange)
    .catch(() => {});
}

function subscribeFocus(onChange: (value: boolean) => void): () => void {
  if (!isTauri()) return () => {};
  const appWindow = getCurrentWindow();
  let disposed = false;
  let unlisten: UnlistenFn | undefined;

  void appWindow
    .isFocused()
    .then((next) => {
      if (!disposed) onChange(next);
    })
    .catch(() => {});
  void appWindow
    .onFocusChanged(({ payload }) => {
      if (!disposed) onChange(payload);
    })
    .then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    })
    .catch(() => {});

  return () => {
    disposed = true;
    unlisten?.();
  };
}

function subscribeMaximized(onChange: (value: boolean) => void): () => void {
  if (!isTauri()) return () => {};
  const appWindow = getCurrentWindow();
  let disposed = false;
  let unlisten: (() => void) | undefined;

  const sync = () => {
    void appWindow
      .isMaximized()
      .then((next) => {
        if (!disposed) onChange(next);
      })
      .catch(() => {});
  };

  sync();
  void appWindow
    .onResized(sync)
    .then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    })
    .catch(() => {});

  return () => {
    disposed = true;
    unlisten?.();
  };
}

function reportMaximizeBounds(button: HTMLButtonElement): Promise<void> {
  const rect = button.getBoundingClientRect();
  return invoke(SET_MAXIMIZE_BOUNDS_COMMAND, {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
  });
}

function useMaximizeSnapBounds(
  buttonRef: RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    const button = buttonRef.current;
    if (!button || !isTauri()) return;

    const appWindow = getCurrentWindow();
    let disposed = false;
    let frame = 0;
    let unlistenResize: UnlistenFn | undefined;
    let unlistenScale: UnlistenFn | undefined;

    const report = () => {
      frame = 0;
      void reportMaximizeBounds(button).catch(() => {});
    };
    const scheduleReport = () => {
      if (disposed || frame !== 0) return;
      frame = requestAnimationFrame(report);
    };

    scheduleReport();
    window.addEventListener("resize", scheduleReport);
    const resizeObserver = new ResizeObserver(scheduleReport);
    resizeObserver.observe(button);
    resizeObserver.observe(document.documentElement);
    const directionObserver = new MutationObserver(scheduleReport);
    directionObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir", "lang"],
    });

    void appWindow
      .onResized(scheduleReport)
      .then((stop) => {
        if (disposed) stop();
        else unlistenResize = stop;
      })
      .catch(() => {});
    void appWindow
      .onScaleChanged(scheduleReport)
      .then((stop) => {
        if (disposed) stop();
        else unlistenScale = stop;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (frame !== 0) cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleReport);
      resizeObserver.disconnect();
      directionObserver.disconnect();
      unlistenResize?.();
      unlistenScale?.();
    };
  }, [buttonRef]);
}

function useSnapButtonEvents(
  onClick: () => void,
  onHoverChange: (value: boolean) => void,
  onPressChange: (value: boolean) => void,
) {
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: UnlistenFn | undefined;

    void listen<SnapButtonEvent>(SNAP_BUTTON_EVENT, ({ payload }) => {
      switch (payload) {
        case "mouseenter":
          onHoverChange(true);
          break;
        case "mouseleave":
          onHoverChange(false);
          onPressChange(false);
          break;
        case "mousedown":
          onPressChange(true);
          break;
        case "mouseup":
          onPressChange(false);
          break;
        case "click":
          onClick();
          break;
      }
    })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [onClick, onHoverChange, onPressChange]);
}

export function useWindowControls() {
  const [focused, setFocused] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [maximizeHovered, setMaximizeHovered] = useState(false);
  const [maximizePressed, setMaximizePressed] = useState(false);
  const maximizeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => subscribeFocus(setFocused), []);
  useEffect(() => subscribeMaximized(setMaximized), []);
  useMaximizeSnapBounds(maximizeButtonRef);

  const toggle = useCallback(() => toggleMaximized(setMaximized), []);
  useSnapButtonEvents(toggle, setMaximizeHovered, setMaximizePressed);

  const handleDoubleClick = useCallback((event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    toggleMaximized(setMaximized);
  }, []);

  return {
    focused,
    maximized,
    maximizeHovered,
    maximizePressed,
    maximizeButtonRef,
    minimizeWindow,
    closeWindow,
    toggle,
    handleDoubleClick,
  };
}
