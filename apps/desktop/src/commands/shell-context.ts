import { createContext, useContext } from "react";
import type {
  CommandId,
  CommandRuntime,
  CommandTarget,
  ResolvedCommand,
} from "./types";

type ShortcutList = ReturnType<
  typeof import("@ui-sdk/react/shortcuts").shortcuts.list
>;

export interface CommandShellValue {
  runtime: CommandRuntime;
  menuCommands: ResolvedCommand[];
  paletteCommands: ResolvedCommand[];
  helpCommands: ResolvedCommand[];
  globalCommands: ResolvedCommand[];
  activeShortcuts: ShortcutList;
  run: (id: CommandId, target?: CommandTarget) => void;
  paletteOpen: boolean;
  shortcutsHelpOpen: boolean;
  menuOpenCount: number;
  setPaletteOpen: (open: boolean) => void;
  setShortcutsHelpOpen: (open: boolean) => void;
  openPalette: () => void;
  closePalette: () => void;
  openShortcutsHelp: () => void;
  closeShortcutsHelp: () => void;
  onMenuOpenChange: (open: boolean) => void;
}

export const CommandShellContext = createContext<CommandShellValue | null>(
  null,
);

export function useCommandShell(): CommandShellValue {
  const value = useContext(CommandShellContext);
  if (!value) {
    throw new Error("useCommandShell must be used inside the command shell");
  }
  return value;
}
