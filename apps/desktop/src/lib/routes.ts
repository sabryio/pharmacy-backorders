import type { ViewId } from "./types";

export const VIEW_PATH = {
  overview: "/",
  requests: "/requests",
  backorders: "/backorders",
  suppliers: "/suppliers",
  whatsNew: "/whats-new",
  settings: "/settings",
} as const satisfies Record<ViewId, string>;

export const VIEW_LABEL = {
  overview: "Overview",
  requests: "Special orders",
  backorders: "Backorders",
  suppliers: "Suppliers",
  whatsNew: "What's new",
  settings: "Settings",
} as const satisfies Record<ViewId, string>;

interface MatchWithTitle {
  staticData?: {
    title?: string;
  };
}

/** Returns the deepest route title so the title bar follows the active page. */
export function selectRouteTitle(matches: readonly MatchWithTitle[]): string {
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const title = matches[index]?.staticData?.title;
    if (title) return title;
  }
  return VIEW_LABEL.overview;
}

/** Marks a sidebar item active across its nested pages, such as the new order page. */
export function isViewPathActive(pathname: string, view: ViewId): boolean {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  if (view === "requests") {
    return normalized === "/requests" || normalized === "/requests/new";
  }
  return normalized === VIEW_PATH[view];
}
