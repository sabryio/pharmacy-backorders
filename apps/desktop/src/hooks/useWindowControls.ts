import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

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

export function useWindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => subscribeMaximized(setMaximized), []);

  const toggle = useCallback(() => toggleMaximized(setMaximized), []);

  const handleDoubleClick = useCallback((event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    toggleMaximized(setMaximized);
  }, []);

  return {
    maximized,
    minimizeWindow,
    closeWindow,
    toggle,
    handleDoubleClick,
  };
}
