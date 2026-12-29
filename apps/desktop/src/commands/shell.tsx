import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CommandPalette } from "../components/CommandPalette";
import { useWorkspaceContext } from "../context/workspace";
import { restoreAfterHelpClose, restoreAfterPaletteClose } from "./focus";
import { resolveCommands } from "./resolver";
import {
  CommandShellContext,
  type CommandShellValue,
} from "./shell-context";
import { useCommandShortcuts } from "./shortcuts";
import type {
  CommandId,
  CommandRuntime,
  CommandSurface,
  CommandTarget,
  ResolvedCommand,
} from "./types";

type ShortcutList = ReturnType<
  typeof import("@ui-sdk/react/shortcuts").shortcuts.list
>;

function uniqueById(commands: readonly ResolvedCommand[]): ResolvedCommand[] {
  const byId = new Map<CommandId, ResolvedCommand>();
  for (const command of commands) {
    if (!byId.has(command.id)) byId.set(command.id, command);
  }
  return [...byId.values()];
}

function useCommands(
  paletteOpenerRef: { current: Element | null },
  helpOpenerRef: { current: Element | null },
): CommandShellValue {
  const workspaceContext = useWorkspaceContext();
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const [menuOpenCount, setMenuOpenCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);

  const openPalette = useCallback(() => {
    paletteOpenerRef.current = document.activeElement;
    setPaletteOpen(true);
  }, [paletteOpenerRef]);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openShortcutsHelp = useCallback(() => {
    helpOpenerRef.current = document.activeElement;
    setShortcutsHelpOpen(true);
  }, [helpOpenerRef]);
  const closeShortcutsHelp = useCallback(
    () => setShortcutsHelpOpen(false),
    [],
  );
  const onMenuOpenChange = useCallback((open: boolean) => {
    setMenuOpenCount((count) => Math.max(0, count + (open ? 1 : -1)));
  }, []);

  const {
    theme,
    setTheme,
    toggleTheme,
    workspaceState,
    requests,
    backorders,
    selectedRequestId,
    handleAdvance,
    handleCancel,
    handleToggleBackorder,
  } = workspaceContext;

  const goTo = useCallback(
    (path: string) => {
      void navigate({ to: path } as Parameters<typeof navigate>[0]);
    },
    [navigate],
  );

  const runtime = useMemo<CommandRuntime>(
    () => ({
      pathname,
      workspace: workspaceState,
      requests,
      backorders,
      selectedRequestId,
      theme,
      menuOpenCount,
      navigate: goTo,
      setTheme,
      toggleTheme,
      handleAdvance,
      handleCancel,
      handleToggleBackorder,
      openPalette,
      openShortcutsHelp,
    }),
    [
      pathname,
      workspaceState,
      requests,
      backorders,
      selectedRequestId,
      theme,
      menuOpenCount,
      goTo,
      setTheme,
      toggleTheme,
      handleAdvance,
      handleCancel,
      handleToggleBackorder,
      openPalette,
      openShortcutsHelp,
    ],
  );

  const menuCommands = useMemo(
    () => resolveCommands(runtime, "menu"),
    [runtime],
  );
  const paletteCommands = useMemo(
    () => resolveCommands(runtime, "palette"),
    [runtime],
  );
  const helpCommands = useMemo(
    () => resolveCommands(runtime, "help"),
    [runtime],
  );
  const globalCommands = useMemo(
    () => uniqueById([...paletteCommands, ...helpCommands]),
    [paletteCommands, helpCommands],
  );

  const activeShortcuts = useMemo<ShortcutList>(() => {
    if (menuOpenCount > 0) return [];
    return globalCommands.flatMap((command) => {
      if (!command.enabled || !command.shortcut) return [];
      if (!command.hint || !command.ariaKeyshortcuts) return [];
      return [
        {
          keys: command.shortcut,
          hint: command.hint,
          ariaKeyshortcuts: command.ariaKeyshortcuts,
          description: command.description,
          scope: undefined,
        },
      ];
    });
  }, [globalCommands, menuOpenCount]);

  const run = useCallback(
    (id: CommandId, target?: CommandTarget) => {
      const placement: CommandSurface =
        target?.kind === "request"
          ? "request-context"
          : target?.kind === "backorder"
            ? "backorder-context"
            : "palette";
      const command = resolveCommands(runtime, placement, target).find(
        (candidate) => candidate.id === id,
      );
      command?.run();
    },
    [runtime],
  );

  return useMemo<CommandShellValue>(
    () => ({
      runtime,
      menuCommands,
      paletteCommands,
      helpCommands,
      globalCommands,
      activeShortcuts,
      run,
      paletteOpen,
      shortcutsHelpOpen,
      menuOpenCount,
      setPaletteOpen,
      setShortcutsHelpOpen,
      openPalette,
      closePalette,
      openShortcutsHelp,
      closeShortcutsHelp,
      onMenuOpenChange,
    }),
    [
      runtime,
      menuCommands,
      paletteCommands,
      helpCommands,
      globalCommands,
      activeShortcuts,
      run,
      paletteOpen,
      shortcutsHelpOpen,
      menuOpenCount,
      openPalette,
      closePalette,
      openShortcutsHelp,
      closeShortcutsHelp,
      onMenuOpenChange,
    ],
  );
}

export function CommandShellProvider({ children }: { children: ReactNode }) {
  const paletteOpenerRef = useRef<Element | null>(null);
  const helpOpenerRef = useRef<Element | null>(null);
  const paletteWasOpenRef = useRef(false);
  const helpWasOpenRef = useRef(false);
  const shell = useCommands(paletteOpenerRef, helpOpenerRef);
  useCommandShortcuts(shell.globalCommands, shell.menuOpenCount);

  useEffect(() => {
    if (shell.paletteOpen) {
      paletteWasOpenRef.current = true;
      return;
    }
    if (!paletteWasOpenRef.current) return;
    paletteWasOpenRef.current = false;
    const opener = paletteOpenerRef.current;
    paletteOpenerRef.current = null;
    if (shell.shortcutsHelpOpen) return;
    restoreAfterPaletteClose(opener);
    const timer = setTimeout(() => {
      if (shell.shortcutsHelpOpen) return;
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) {
        restoreAfterPaletteClose(opener);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [shell.paletteOpen, shell.shortcutsHelpOpen]);

  useEffect(() => {
    if (shell.shortcutsHelpOpen) {
      helpWasOpenRef.current = true;
      return;
    }
    if (!helpWasOpenRef.current) return;
    helpWasOpenRef.current = false;
    const opener = helpOpenerRef.current;
    helpOpenerRef.current = null;
    restoreAfterHelpClose(opener);
  }, [shell.shortcutsHelpOpen]);

  return (
    <CommandShellContext.Provider value={shell}>
      {children}
      <CommandPalette />
    </CommandShellContext.Provider>
  );
}
