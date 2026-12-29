import type { LucideIcon } from "lucide-react";
import type { Backorder, SpecialRequest, Theme } from "../lib/types";

export type CommandId =
  | "new-order"
  | "go-overview"
  | "go-requests"
  | "go-backorders"
  | "go-suppliers"
  | "go-whats-new"
  | "go-settings"
  | "appearance-light"
  | "appearance-dark"
  | "toggle-theme"
  | "request-advance"
  | "request-cancel"
  | "backorder-toggle"
  | "shortcut-help"
  | "open-palette";

export type CommandGroup =
  | "order"
  | "go"
  | "appearance"
  | "request"
  | "help"
  | "shortcut-only";

export type CommandSurface =
  | "menu"
  | "palette"
  | "request-context"
  | "backorder-context"
  | "help";

export type CommandTarget =
  | { kind: "request"; id: string }
  | { kind: "backorder"; id: string };

export interface CommandWorkspaceState {
  hasSnapshot: boolean;
  loading: boolean;
  failed: boolean;
}

export interface CommandRuntime {
  pathname: string;
  workspace: CommandWorkspaceState;
  requests: SpecialRequest[];
  backorders: Backorder[];
  selectedRequestId: string | null;
  theme: Theme;
  menuOpenCount: number;
  navigate: (path: string) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  handleAdvance: (id: string) => void;
  handleCancel: (id: string) => void;
  handleToggleBackorder: (id: string) => void;
  openPalette: () => void;
  openShortcutsHelp: () => void;
}

export interface CommandContext {
  runtime: CommandRuntime;
  placement: CommandSurface;
  target?: CommandTarget;
  workspaceReady: boolean;
}

export interface CommandAvailability {
  visible: boolean;
  enabled: boolean;
  run: () => void;
}

export interface CommandDefinition {
  id: CommandId;
  group: CommandGroup;
  label: string | ((context: CommandContext) => string);
  keywords: readonly string[];
  icon: LucideIcon;
  resolveIcon?: (context: CommandContext) => LucideIcon;
  mirrorInRtl: boolean;
  shortcut?: string;
  description: string;
  surfaces: readonly CommandSurface[];
  resolve: (context: CommandContext) => CommandAvailability;
}

export interface ResolvedCommand {
  id: CommandId;
  group: CommandGroup;
  groupLabel: string;
  label: string;
  icon: LucideIcon;
  mirrorInRtl: boolean;
  description: string;
  shortcut: string | undefined;
  hint: string | undefined;
  ariaKeyshortcuts: string | undefined;
  enabled: boolean;
  run: () => void;
}
