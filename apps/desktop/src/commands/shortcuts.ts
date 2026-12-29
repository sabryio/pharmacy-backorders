import { useRef } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { COMMAND_DEFINITIONS, COMMAND_SHORTCUTS } from "./catalog";
import type { ResolvedCommand } from "./types";

const SHORTCUT_BINDINGS = COMMAND_SHORTCUTS.map((entry) => {
  const definition = COMMAND_DEFINITIONS.find(
    (candidate) => candidate.id === entry.id,
  );
  if (!definition) {
    throw new Error(`Missing command definition for shortcut: ${entry.id}`);
  }
  return {
    id: entry.id,
    shortcut: entry.shortcut,
    description: definition.description,
  };
});

export function useCommandShortcuts(
  commands: readonly ResolvedCommand[],
  menuOpen: number,
): void {
  const latest = useRef({ commands, menuOpen });
  latest.current = { commands, menuOpen };

  for (const binding of SHORTCUT_BINDINGS) {
    useShortcut(
      binding.shortcut,
      () => {
        const current = latest.current;
        if (current.menuOpen > 0) return;
        const command = current.commands.find(
          (candidate) => candidate.id === binding.id,
        );
        if (command?.enabled) command.run();
      },
      {
        description: binding.description,
        allowInInput: binding.shortcut === "f1" ? true : undefined,
        when: () => {
          if (latest.current.menuOpen > 0) return false;
          const command = latest.current.commands.find(
            (candidate) => candidate.id === binding.id,
          );
          return Boolean(command?.enabled);
        },
      },
    );
  }
}
