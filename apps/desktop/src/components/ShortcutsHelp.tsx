import { useId } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { X } from "lucide-react";
import {
  COMMAND_GROUP_ORDER,
  GROUP_LABELS,
  SHELL_COPY,
} from "../commands/catalog";
import { useCommandShell } from "../commands/shell-context";
import type { CommandGroup, ResolvedCommand } from "../commands/types";
import { cn } from "../lib/cn";
import {
  dialogBackdropVariants,
  dialogCloseVariants,
  dialogContentVariants,
  dialogHelpListVariants,
  menuGroupLabelVariants,
  menuItemIconVariants,
  menuShortcutVariants,
} from "./ui";

function ShortcutRow({ command }: { command: ResolvedCommand }) {
  const Icon = command.icon;
  return (
    <li
      data-slot="shortcut-row"
      data-command-id={command.id}
      aria-keyshortcuts={command.ariaKeyshortcuts}
      className="flex items-start gap-2.5 rounded-control px-2.5 py-2 text-start"
    >
      <span
        data-slot="shortcut-icon"
        data-mirror={command.mirrorInRtl ? "" : undefined}
        aria-hidden="true"
        className={cn(menuItemIconVariants(), "mt-0.5")}
      >
        <Icon aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <span
            data-slot="shortcut-label"
            className="min-w-0 flex-1 break-words text-start text-[14px] font-medium text-ink dark:text-ink-dark"
          >
            {command.label}
          </span>
          {command.hint ? (
            <kbd
              data-slot="shortcut-hint"
              dir="ltr"
              className={cn(menuShortcutVariants(), "font-sans")}
            >
              {command.hint}
            </kbd>
          ) : null}
        </div>
        <p
          data-slot="shortcut-description"
          className="mt-0.5 text-start text-[12.5px] leading-snug text-ink-secondary dark:text-ink-secondary-dark"
        >
          {command.description}
        </p>
      </div>
    </li>
  );
}

function ShortcutGroup({
  group,
  commands,
  idPrefix,
}: {
  group: CommandGroup;
  commands: readonly ResolvedCommand[];
  idPrefix: string;
}) {
  const headingId = `${idPrefix}-${group}`;
  return (
    <section
      data-slot="shortcut-group"
      data-group={group}
      aria-labelledby={headingId}
      className="py-1"
    >
      <h3
        id={headingId}
        data-slot="shortcut-group-label"
        className={cn(menuGroupLabelVariants(), "text-start")}
      >
        {GROUP_LABELS[group]}
      </h3>
      <ul className="flex flex-col gap-0.5">
        {commands.map((command) => (
          <ShortcutRow key={command.id} command={command} />
        ))}
      </ul>
    </section>
  );
}

export function ShortcutsHelp() {
  const { shortcutsHelpOpen, closeShortcutsHelp, helpCommands } =
    useCommandShell();
  const idPrefix = useId();

  const groups = COMMAND_GROUP_ORDER.flatMap((group) => {
    const commands = helpCommands.filter(
      (command) =>
        command.group === group &&
        command.enabled &&
        command.shortcut !== undefined &&
        command.hint !== undefined &&
        command.ariaKeyshortcuts !== undefined,
    );
    return commands.length > 0 ? [{ group, commands }] : [];
  });

  function handleOpenChange(open: boolean) {
    if (!open) closeShortcutsHelp();
  }

  return (
    <Dialog open={shortcutsHelpOpen} onOpenChange={handleOpenChange}>
      <DialogBackdrop className={dialogBackdropVariants()} />
      <DialogContent
        initialFocus="content"
        finalFocus="none"
        className={cn(dialogContentVariants({ size: "help" }), "p-0")}
      >
        <div
          data-slot="row"
          className="flex shrink-0 items-start gap-3 border-b border-line-card px-4 py-3 text-start dark:border-line-card-dark"
        >
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-[15px] font-semibold text-ink dark:text-ink-dark">
              {SHELL_COPY.shortcutsTitle}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-[13px] text-ink-secondary dark:text-ink-secondary-dark">
              {SHELL_COPY.shortcutsDescription}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label={SHELL_COPY.shortcutsClose}
            className={dialogCloseVariants()}
          >
            <X aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>
        <div data-slot="shortcut-list" className={dialogHelpListVariants()}>
          {groups.map(({ group, commands }) => (
            <ShortcutGroup
              key={group}
              group={group}
              commands={commands}
              idPrefix={idPrefix}
            />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
