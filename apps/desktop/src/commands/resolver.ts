import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { COMMAND_DEFINITIONS, GROUP_LABELS } from "./catalog";
import type {
  CommandContext,
  CommandSurface,
  CommandTarget,
  CommandRuntime,
  ResolvedCommand,
} from "./types";

const SHORTCUT_HINT_SURFACES: ReadonlySet<CommandSurface> = new Set([
  "menu",
  "palette",
  "help",
]);

export function resolveCommands(
  runtime: CommandRuntime,
  placement: CommandSurface,
  target?: CommandTarget,
): ResolvedCommand[] {
  const workspaceReady =
    runtime.workspace.hasSnapshot &&
    !runtime.workspace.loading &&
    !runtime.workspace.failed;
  const context: CommandContext = {
    runtime,
    placement,
    target,
    workspaceReady,
  };
  const resolved: ResolvedCommand[] = [];

  for (const definition of COMMAND_DEFINITIONS) {
    if (!definition.surfaces.includes(placement)) continue;

    const availability = definition.resolve(context);
    if (!availability.visible) continue;
    if (
      placement === "help" &&
      (!definition.shortcut || !availability.enabled)
    ) {
      continue;
    }

    const label =
      typeof definition.label === "function"
        ? definition.label(context)
        : definition.label;
    const icon = definition.resolveIcon
      ? definition.resolveIcon(context)
      : definition.icon;
    const showShortcut = Boolean(
      definition.shortcut &&
        availability.enabled &&
        SHORTCUT_HINT_SURFACES.has(placement),
    );
    const shortcut = definition.shortcut;

    resolved.push({
      id: definition.id,
      group: definition.group,
      groupLabel: GROUP_LABELS[definition.group],
      label,
      icon,
      mirrorInRtl: definition.mirrorInRtl,
      description: definition.description,
      shortcut,
      hint: showShortcut && shortcut ? formatShortcut(shortcut) : undefined,
      ariaKeyshortcuts:
        showShortcut && shortcut ? ariaKeyshortcuts(shortcut) : undefined,
      enabled: availability.enabled,
      run: () => {
        if (!availability.enabled) return;
        availability.run();
      },
    });
  }

  return resolved;
}
