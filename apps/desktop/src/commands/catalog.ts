import {
  ArrowRight,
  Ban,
  Building2,
  Check,
  ClipboardList,
  Keyboard,
  LayoutDashboard,
  Moon,
  Package,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  SunMoon,
  type LucideIcon,
} from "lucide-react";
import { VIEW_LABEL, VIEW_PATH } from "../lib/routes";
import {
  BACKORDER_TOGGLE_LABEL,
  NEXT_STEP,
  STATUS_FLOW,
} from "../lib/status";
import type {
  Backorder,
  RequestStatus,
  SpecialRequest,
  ViewId,
} from "../lib/types";
import type {
  CommandContext,
  CommandDefinition,
  CommandGroup,
  CommandId,
} from "./types";

const REQUESTS_PATH = "/requests";
const NEW_ORDER_PATH = "/requests/new";

export const COMMAND_COPY = {
  advanceRequestFallback: "Advance request",
} as const;

export const GROUP_LABELS: Record<CommandGroup, string> = {
  order: "Order",
  go: "Go to",
  appearance: "Appearance",
  request: "Request",
  help: "Help",
  "shortcut-only": "General",
};

export const COMMAND_GROUP_ORDER: readonly CommandGroup[] = [
  "order",
  "go",
  "appearance",
  "request",
  "help",
  "shortcut-only",
];

export const SHELL_COPY = {
  appMenuTrigger: "Application menu",
  paletteTitle: "Command palette",
  paletteDescription: "Search and run commands.",
  paletteSearchLabel: "Search commands",
  paletteEmpty: "No matching commands",
  paletteClose: "Close command palette",
  shortcutsTitle: "Keyboard shortcuts",
  shortcutsDescription: "Shortcuts that work right now on this screen.",
  shortcutsClose: "Close keyboard shortcuts",
  requestContextMenu: "Request actions",
  backorderContextMenu: "Backorder actions",
} as const;

function isCancellableRequest(status: RequestStatus): boolean {
  return STATUS_FLOW.includes(status) && status !== "ready";
}

function requestForContext(context: CommandContext): SpecialRequest | undefined {
  const { runtime, placement, target } = context;
  if (runtime.pathname !== REQUESTS_PATH) return undefined;

  let requestId: string | null | undefined;
  if (placement === "request-context") {
    requestId = target?.kind === "request" ? target.id : undefined;
  } else if (placement === "palette" || placement === "help") {
    requestId = runtime.selectedRequestId;
  } else {
    return undefined;
  }

  if (!requestId) return undefined;
  return runtime.requests.find((request) => request.id === requestId);
}

function backorderForContext(context: CommandContext): Backorder | undefined {
  const { runtime, placement, target } = context;
  if (placement !== "backorder-context" || target?.kind !== "backorder") {
    return undefined;
  }
  return runtime.backorders.find((backorder) => backorder.id === target.id);
}

function advanceLabel(context: CommandContext): string {
  const request = requestForContext(context);
  if (!request) return COMMAND_COPY.advanceRequestFallback;
  return NEXT_STEP[request.status]?.label ?? COMMAND_COPY.advanceRequestFallback;
}

function backorderLabel(context: CommandContext): string {
  const backorder = backorderForContext(context);
  return backorder
    ? BACKORDER_TOGGLE_LABEL[backorder.state]
    : BACKORDER_TOGGLE_LABEL.active;
}

function backorderIcon(context: CommandContext): LucideIcon {
  const backorder = backorderForContext(context);
  return backorder?.state === "resolved" ? RotateCcw : Check;
}

function goToDefinition({
  id,
  view,
  shortcut,
  icon,
  keywords,
  description,
}: {
  id: CommandId;
  view: ViewId;
  shortcut: string;
  icon: LucideIcon;
  keywords: readonly string[];
  description: string;
}): CommandDefinition {
  return {
    id,
    group: "go",
    label: VIEW_LABEL[view],
    keywords,
    icon,
    mirrorInRtl: false,
    shortcut,
    description,
    surfaces: ["menu", "palette", "help"],
    resolve: (context) => ({
      visible: true,
      enabled: context.workspaceReady,
      run: () => context.runtime.navigate(VIEW_PATH[view]),
    }),
  };
}

export const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  {
    id: "new-order",
    group: "order",
    label: "New special order",
    keywords: ["new", "order", "special", "request", "create"],
    icon: Plus,
    mirrorInRtl: false,
    shortcut: "mod+n",
    description: "Start a new special order.",
    surfaces: ["menu", "palette", "help"],
    resolve: (context) => ({
      visible: true,
      enabled:
        context.workspaceReady && context.runtime.pathname !== NEW_ORDER_PATH,
      run: () => context.runtime.navigate(NEW_ORDER_PATH),
    }),
  },
  goToDefinition({
    id: "go-overview",
    view: "overview",
    shortcut: "mod+1",
    icon: LayoutDashboard,
    keywords: ["go", "overview", "home", "dashboard"],
    description: "Open the overview.",
  }),
  goToDefinition({
    id: "go-requests",
    view: "requests",
    shortcut: "mod+2",
    icon: ClipboardList,
    keywords: ["go", "special orders", "requests", "orders"],
    description: "Open special orders.",
  }),
  goToDefinition({
    id: "go-backorders",
    view: "backorders",
    shortcut: "mod+3",
    icon: Package,
    keywords: ["go", "backorders", "shortages"],
    description: "Open backorders.",
  }),
  goToDefinition({
    id: "go-suppliers",
    view: "suppliers",
    shortcut: "mod+4",
    icon: Building2,
    keywords: ["go", "suppliers", "vendors"],
    description: "Open suppliers.",
  }),
  goToDefinition({
    id: "go-whats-new",
    view: "whatsNew",
    shortcut: "mod+5",
    icon: Sparkles,
    keywords: ["go", "what's new", "whats new", "changelog", "updates"],
    description: "Open what's new.",
  }),
  goToDefinition({
    id: "go-settings",
    view: "settings",
    shortcut: "mod+6",
    icon: Settings,
    keywords: ["go", "settings", "preferences"],
    description: "Open settings.",
  }),
  {
    id: "appearance-light",
    group: "appearance",
    label: "Light",
    keywords: ["appearance", "theme", "light"],
    icon: Sun,
    mirrorInRtl: false,
    description: "Use the light theme.",
    surfaces: ["menu", "palette"],
    resolve: (context) => ({
      visible: true,
      enabled: true,
      run: () => context.runtime.setTheme("light"),
    }),
  },
  {
    id: "appearance-dark",
    group: "appearance",
    label: "Dark",
    keywords: ["appearance", "theme", "dark"],
    icon: Moon,
    mirrorInRtl: false,
    description: "Use the dark theme.",
    surfaces: ["menu", "palette"],
    resolve: (context) => ({
      visible: true,
      enabled: true,
      run: () => context.runtime.setTheme("dark"),
    }),
  },
  {
    id: "toggle-theme",
    group: "appearance",
    label: "Toggle theme",
    keywords: ["appearance", "theme", "toggle", "light", "dark"],
    icon: SunMoon,
    mirrorInRtl: false,
    shortcut: "mod+shift+l",
    description: "Switch between the light and dark themes.",
    surfaces: ["menu", "palette", "help"],
    resolve: (context) => ({
      visible: true,
      enabled: true,
      run: () => context.runtime.toggleTheme(),
    }),
  },
  {
    id: "request-advance",
    group: "request",
    label: advanceLabel,
    keywords: ["request", "advance", "next", "step", "progress"],
    icon: ArrowRight,
    mirrorInRtl: true,
    shortcut: "mod+enter",
    description: "Advance the request to the next step.",
    surfaces: ["palette", "request-context", "help"],
    resolve: (context) => {
      const request = requestForContext(context);
      return {
        visible: Boolean(request),
        enabled: Boolean(
          request &&
            context.workspaceReady &&
            NEXT_STEP[request.status],
        ),
        run: () => {
          if (request) context.runtime.handleAdvance(request.id);
        },
      };
    },
  },
  {
    id: "request-cancel",
    group: "request",
    label: "Cancel request",
    keywords: ["request", "cancel", "stop"],
    icon: Ban,
    mirrorInRtl: false,
    description: "Cancel the request and keep it for reference.",
    surfaces: ["palette", "request-context"],
    resolve: (context) => {
      const request = requestForContext(context);
      return {
        visible: Boolean(request),
        enabled: Boolean(
          request &&
            context.workspaceReady &&
            isCancellableRequest(request.status),
        ),
        run: () => {
          if (request) context.runtime.handleCancel(request.id);
        },
      };
    },
  },
  {
    id: "backorder-toggle",
    group: "request",
    label: backorderLabel,
    keywords: ["backorder", "resolve", "reopen", "shortage"],
    icon: Check,
    resolveIcon: backorderIcon,
    mirrorInRtl: false,
    description: "Resolve or reopen this backorder.",
    surfaces: ["backorder-context"],
    resolve: (context) => {
      const backorder = backorderForContext(context);
      return {
        visible: Boolean(backorder),
        enabled: Boolean(backorder && context.workspaceReady),
        run: () => {
          if (backorder) context.runtime.handleToggleBackorder(backorder.id);
        },
      };
    },
  },
  {
    id: "shortcut-help",
    group: "help",
    label: SHELL_COPY.shortcutsTitle,
    keywords: ["help", "keyboard", "shortcuts", "keys"],
    icon: Keyboard,
    mirrorInRtl: false,
    shortcut: "f1",
    description: "Show the keyboard shortcuts that are active right now.",
    surfaces: ["menu", "palette", "help"],
    resolve: (context) => ({
      visible: true,
      enabled: true,
      run: () => context.runtime.openShortcutsHelp(),
    }),
  },
  {
    id: "open-palette",
    group: "shortcut-only",
    label: "Open command palette",
    keywords: ["command", "palette", "search", "open"],
    icon: Search,
    mirrorInRtl: false,
    shortcut: "mod+k",
    description: "Search and run commands.",
    surfaces: ["help"],
    resolve: (context) => ({
      visible: true,
      enabled: true,
      run: () => context.runtime.openPalette(),
    }),
  },
];

export const COMMAND_SHORTCUTS: readonly {
  id: CommandId;
  shortcut: string;
}[] = COMMAND_DEFINITIONS.flatMap((definition) =>
  definition.shortcut
    ? [{ id: definition.id, shortcut: definition.shortcut }]
    : [],
);
