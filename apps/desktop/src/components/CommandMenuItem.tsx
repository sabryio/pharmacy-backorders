import {
  MenuItem,
  MenuItemIcon,
  MenuShortcut,
} from "@ui-sdk/react/menu";
import type { ResolvedCommand } from "../commands/types";
import {
  menuItemIconVariants,
  menuItemVariants,
  menuShortcutVariants,
} from "./ui";

export function CommandMenuItemContent({
  command,
}: {
  command: ResolvedCommand;
}) {
  const Icon = command.icon;
  return (
    <>
      <MenuItemIcon
        mirror={command.mirrorInRtl}
        className={menuItemIconVariants()}
      >
        <Icon aria-hidden="true" />
      </MenuItemIcon>
      <span className="min-w-0 flex-1 truncate">{command.label}</span>
      {command.hint ? (
        <MenuShortcut dir="ltr" className={menuShortcutVariants()}>
          {command.hint}
        </MenuShortcut>
      ) : null}
    </>
  );
}

export function CommandMenuItem({ command }: { command: ResolvedCommand }) {
  return (
    <MenuItem
      value={command.id}
      label={command.label}
      disabled={!command.enabled}
      aria-keyshortcuts={command.ariaKeyshortcuts}
      aria-description={command.description}
      className={menuItemVariants()}
    >
      <CommandMenuItemContent command={command} />
    </MenuItem>
  );
}
