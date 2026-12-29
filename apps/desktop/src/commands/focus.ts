import { SHELL_COPY } from "./catalog";

const WORKSPACE_MAIN_SELECTOR = "main[data-workspace-main], main";

function focusElement(element: Element | null): boolean {
  if (!element?.isConnected) return false;
  const target = element as HTMLElement;
  if (typeof target.focus !== "function") return false;
  target.focus();
  return element.ownerDocument.activeElement === element;
}

function appMenuTrigger(root: Document): HTMLElement | null {
  return (
    root.querySelector<HTMLElement>("[data-app-menu-trigger]") ??
    root.querySelector<HTMLElement>(
      `button[aria-label="${SHELL_COPY.appMenuTrigger}"]`,
    )
  );
}

export function restoreAfterPaletteClose(
  opener: Element | null,
  root: Document = document,
): void {
  if (focusElement(opener)) return;

  const main =
    root.querySelector<HTMLElement>("main[data-workspace-main]") ??
    root.querySelector<HTMLElement>(WORKSPACE_MAIN_SELECTOR);
  if (focusElement(main)) return;

  focusElement(appMenuTrigger(root));
}

export function restoreAfterHelpClose(
  opener: Element | null,
  root: Document = document,
): void {
  if (focusElement(opener)) return;
  focusElement(appMenuTrigger(root));
}
