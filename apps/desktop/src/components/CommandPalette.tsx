import type { KeyboardEvent } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandShortcut,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Search, X } from "lucide-react";
import {
  COMMAND_DEFINITIONS,
  COMMAND_GROUP_ORDER,
  GROUP_LABELS,
  SHELL_COPY,
} from "../commands/catalog";
import { useCommandShell } from "../commands/shell-context";
import type {
  CommandGroup as CommandGroupId,
  CommandId,
  ResolvedCommand,
} from "../commands/types";
import { cn } from "../lib/cn";
import {
  dialogBackdropVariants,
  dialogCloseVariants,
  dialogContentVariants,
  dialogPaletteListVariants,
  menuGroupLabelVariants,
  menuItemIconVariants,
  menuItemVariants,
  menuShortcutVariants,
} from "./ui";

const COMMAND_KEYWORDS = new Map<CommandId, readonly string[]>(
  COMMAND_DEFINITIONS.map((definition) => [
    definition.id,
    definition.keywords,
  ]),
);

const PALETTE_GROUPS = COMMAND_GROUP_ORDER.filter(
  (group) => group !== "shortcut-only",
);

function PaletteCommandItem({ command }: { command: ResolvedCommand }) {
  const Icon = command.icon;
  const keywords = COMMAND_KEYWORDS.get(command.id);
  return (
    <CommandItem
      value={command.id}
      label={command.label}
      keywords={keywords ? [...keywords] : undefined}
      disabled={!command.enabled}
      aria-keyshortcuts={command.ariaKeyshortcuts}
      className={menuItemVariants()}
    >
      <CommandItemIcon
        mirror={command.mirrorInRtl}
        className={menuItemIconVariants()}
      >
        <Icon aria-hidden="true" />
      </CommandItemIcon>
      <CommandItemText className="min-w-0 flex-1 truncate [&_mark]:bg-accent-tint [&_mark]:text-inherit dark:[&_mark]:bg-accent-tint-dark">
        {command.label}
      </CommandItemText>
      {command.hint ? (
        <CommandShortcut dir="ltr" className={menuShortcutVariants()}>
          {command.hint}
        </CommandShortcut>
      ) : null}
    </CommandItem>
  );
}

export function CommandPalette() {
  const { paletteOpen, paletteCommands, closePalette, run } =
    useCommandShell();

  const byId = new Map(paletteCommands.map((command) => [command.id, command]));
  const groups = PALETTE_GROUPS.flatMap((group) => {
    const commands = paletteCommands.filter(
      (command) => command.group === group,
    );
    return commands.length > 0 ? [{ group, commands }] : [];
  });

  function handleAction(value: string) {
    const command = byId.get(value as CommandId);
    if (!command?.enabled) return;
    closePalette();
    run(command.id);
  }

  function handleOpenChange(open: boolean) {
    if (!open) closePalette();
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closePalette();
  }

  return (
    <Dialog open={paletteOpen} onOpenChange={handleOpenChange}>
      <DialogBackdrop className={dialogBackdropVariants()} />
      <DialogContent
        initialFocus="#command-palette-search"
        finalFocus="none"
        className={cn(dialogContentVariants({ size: "palette" }), "p-0")}
      >
        <DialogTitle className="sr-only">{SHELL_COPY.paletteTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          {SHELL_COPY.paletteDescription}
        </DialogDescription>
        <Command
          className="flex min-h-0 flex-1 flex-col"
          onAction={(value) => handleAction(String(value))}
        >
          <div
            data-slot="row"
            className="flex items-center gap-2 border-b border-line-card px-3 dark:border-line-card-dark"
          >
            <Search
              aria-hidden="true"
              className="size-4 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
            />
            <CommandInput
              id="command-palette-search"
              aria-label={SHELL_COPY.paletteSearchLabel}
              placeholder={SHELL_COPY.paletteSearchLabel}
              onKeyDown={handleSearchKeyDown}
              className="h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] text-ink outline-none placeholder:text-ink-tertiary dark:text-ink-dark dark:placeholder:text-ink-tertiary-dark"
            />
            <DialogClose
              aria-label={SHELL_COPY.paletteClose}
              className={dialogCloseVariants()}
            >
              <X aria-hidden="true" className="size-4" />
            </DialogClose>
          </div>
          <CommandEmpty className="px-4 py-6 text-center text-[13px] text-ink-secondary dark:text-ink-secondary-dark">
            {SHELL_COPY.paletteEmpty}
          </CommandEmpty>
          <CommandList className={dialogPaletteListVariants()}>
            {groups.map(({ group, commands }) => (
              <CommandGroup key={group}>
                <CommandGroupLabel className={menuGroupLabelVariants()}>
                  {GROUP_LABELS[group as CommandGroupId]}
                </CommandGroupLabel>
                {commands.map((command) => (
                  <PaletteCommandItem key={command.id} command={command} />
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
