import { useEffect, useRef } from "react";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { Check, ChevronRight, Menu as MenuIcon } from "lucide-react";
import {
  GROUP_LABELS,
  SHELL_COPY,
  type CommandId,
  type ResolvedCommand,
} from "../commands";
import { focusVisualInset } from "../lib/cn";
import type { Theme, ViewId } from "../lib/types";
import { CommandMenuItemContent } from "./CommandMenuItem";
import {
  menuContentVariants,
  menuGroupLabelVariants,
  menuItemIndicatorVariants,
  menuItemVariants,
  menuSeparatorVariants,
} from "./ui";

const VIEW_COMMAND: Record<ViewId, CommandId> = {
  overview: "go-overview",
  requests: "go-requests",
  backorders: "go-backorders",
  suppliers: "go-suppliers",
  whatsNew: "go-whats-new",
  settings: "go-settings",
};

const THEME_COMMAND: Record<Theme, CommandId> = {
  light: "appearance-light",
  dark: "appearance-dark",
};

const TRIGGER_CLASS = `inline-flex h-8 w-8 size-8 shrink-0 items-center justify-center rounded-control border-0 bg-transparent p-0 text-ink-secondary transition-colors duration-150 hover:bg-titlebar-hover hover:text-ink active:bg-titlebar-active data-[open]:bg-titlebar-active data-[open]:text-ink dark:text-ink-secondary-dark dark:hover:bg-titlebar-hover-dark dark:hover:text-ink-dark dark:data-[open]:bg-titlebar-active-dark dark:data-[open]:text-ink-dark ${focusVisualInset}`;

export interface AppMenuProps {
  commands: readonly ResolvedCommand[];
  currentView: ViewId | null;
  theme: Theme;
  onOpenChange?: (open: boolean) => void;
}

function CommandItem({ command }: { command: ResolvedCommand }) {
  return (
    <MenuItem
      value={command.id}
      label={command.label}
      disabled={!command.enabled}
      aria-keyshortcuts={command.ariaKeyshortcuts}
      className={menuItemVariants()}
    >
      <CommandMenuItemContent command={command} />
    </MenuItem>
  );
}

function CommandRadioItem({ command }: { command: ResolvedCommand }) {
  return (
    <MenuRadioItem
      value={command.id}
      label={command.label}
      disabled={!command.enabled}
      closeOnSelect
      aria-keyshortcuts={command.ariaKeyshortcuts}
      className={menuItemVariants()}
    >
      <CommandMenuItemContent command={command} />
      <MenuItemIndicator
        keepMounted
        className={menuItemIndicatorVariants()}
      >
        <Check aria-hidden="true" />
      </MenuItemIndicator>
    </MenuRadioItem>
  );
}

export function AppMenu({
  commands,
  currentView,
  theme,
  onOpenChange,
}: AppMenuProps) {
  const openRef = useRef(false);
  const openChangeRef = useRef(onOpenChange);
  openChangeRef.current = onOpenChange;

  useEffect(() => {
    return () => {
      if (openRef.current) {
        openRef.current = false;
        openChangeRef.current?.(false);
      }
    };
  }, []);

  const orderCommands = commands.filter(
    (command) => command.group === "order",
  );
  const goCommands = commands.filter((command) => command.group === "go");
  const appearanceCommands = commands.filter(
    (command) => command.group === "appearance",
  );
  const helpCommands = commands.filter((command) => command.group === "help");
  const themeCommands = appearanceCommands.filter(
    (command) =>
      command.id === "appearance-light" || command.id === "appearance-dark",
  );
  const toggleThemeCommand = appearanceCommands.find(
    (command) => command.id === "toggle-theme",
  );

  const byId = new Map(commands.map((command) => [command.id, command]));
  const activeViewCommand = currentView ? VIEW_COMMAND[currentView] : null;
  const activeThemeCommand = THEME_COMMAND[theme];

  function runCommand(value: string) {
    const command = byId.get(value as CommandId);
    if (command?.enabled) command.run();
  }

  function handleOpenChange(open: boolean) {
    openRef.current = open;
    onOpenChange?.(open);
  }

  const hasPrimarySection = orderCommands.length > 0 || goCommands.length > 0;
  const hasMenuSection =
    hasPrimarySection || appearanceCommands.length > 0;

  return (
    <Menu onOpenChange={handleOpenChange} onAction={runCommand}>
      <MenuTrigger
        data-app-menu-trigger=""
        aria-label={SHELL_COPY.appMenuTrigger}
        title={SHELL_COPY.appMenuTrigger}
        className={TRIGGER_CLASS}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <MenuIcon className="size-4" aria-hidden="true" />
      </MenuTrigger>
      <MenuContent
        align="start"
        sideOffset={6}
        collisionPadding={8}
        className={menuContentVariants()}
      >
        {orderCommands.length > 0 ? (
          <MenuGroup>
            <MenuGroupLabel className={menuGroupLabelVariants()}>
              {GROUP_LABELS.order}
            </MenuGroupLabel>
            {orderCommands.map((command) => (
              <CommandItem key={command.id} command={command} />
            ))}
          </MenuGroup>
        ) : null}

        {goCommands.length > 0 ? (
          <>
            {orderCommands.length > 0 ? (
              <MenuSeparator className={menuSeparatorVariants()} />
            ) : null}
            <MenuSub>
              <MenuSubTrigger className={menuItemVariants()}>
                <span className="min-w-0 flex-1 truncate">
                  {GROUP_LABELS.go}
                </span>
                <ChevronRight
                  data-mirror=""
                  aria-hidden="true"
                  className="size-4 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
                />
              </MenuSubTrigger>
              <MenuSubContent
                sideOffset={4}
                alignOffset={-4}
                collisionPadding={8}
                className={menuContentVariants()}
              >
                <MenuRadioGroup
                  name="current-view"
                  value={activeViewCommand}
                  onValueChange={runCommand}
                >
                  {goCommands.map((command) => (
                    <CommandRadioItem key={command.id} command={command} />
                  ))}
                </MenuRadioGroup>
              </MenuSubContent>
            </MenuSub>
          </>
        ) : null}

        {appearanceCommands.length > 0 ? (
          <>
            {hasPrimarySection ? (
              <MenuSeparator className={menuSeparatorVariants()} />
            ) : null}
            <MenuGroup>
              <MenuGroupLabel className={menuGroupLabelVariants()}>
                {GROUP_LABELS.appearance}
              </MenuGroupLabel>
              {themeCommands.length > 0 ? (
                <MenuRadioGroup
                  name="appearance-theme"
                  value={activeThemeCommand}
                  onValueChange={runCommand}
                >
                  {themeCommands.map((command) => (
                    <CommandRadioItem key={command.id} command={command} />
                  ))}
                </MenuRadioGroup>
              ) : null}
              {toggleThemeCommand ? (
                <CommandItem command={toggleThemeCommand} />
              ) : null}
            </MenuGroup>
          </>
        ) : null}

        {helpCommands.length > 0 ? (
          <>
            {hasMenuSection ? (
              <MenuSeparator className={menuSeparatorVariants()} />
            ) : null}
            <MenuGroup>
              <MenuGroupLabel className={menuGroupLabelVariants()}>
                {GROUP_LABELS.help}
              </MenuGroupLabel>
              {helpCommands.map((command) => (
                <CommandItem key={command.id} command={command} />
              ))}
            </MenuGroup>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
