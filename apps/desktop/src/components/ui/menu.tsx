import { cva } from "class-variance-authority";
import { focusVisual } from "../../lib/cn";

export const menuContentVariants = cva(
  "z-[70] min-w-[220px] max-w-[min(320px,calc(100vw-16px))] max-h-[min(var(--available-height,360px),calc(100vh-16px))] overflow-y-auto rounded-card border border-line-card bg-surface-flyout p-1 text-ink shadow-flyout transition-[opacity,transform] duration-150 ease-out [transform-origin:var(--transform-origin)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none dark:border-line-card-dark dark:bg-surface-flyout-dark dark:text-ink-dark dark:shadow-flyout-dark",
);

export const menuItemVariants = cva(
  `group flex w-full cursor-pointer items-center gap-2 rounded-control px-2.5 py-1.5 text-start text-[14px] text-ink outline-none transition-colors duration-100 data-[highlighted]:bg-surface-subtle-hover dark:text-ink-dark dark:data-[highlighted]:bg-surface-subtle-hover-dark dark:data-[open]:bg-surface-subtle-hover-dark data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[open]:bg-surface-subtle-hover ${focusVisual}`,
);

export const menuGroupLabelVariants = cva(
  "px-2.5 pt-1.5 pb-1 text-[12px] font-medium tracking-[0.045em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark",
);

export const menuSeparatorVariants = cva(
  "my-1 h-px bg-line-card dark:bg-line-card-dark",
);

export const menuItemIconVariants = cva(
  "flex size-4 shrink-0 items-center justify-center text-ink-secondary dark:text-ink-secondary-dark [&>svg]:size-4",
);

export const menuItemIndicatorVariants = cva(
  "flex size-4 shrink-0 items-center justify-center text-accent dark:text-accent-dark data-[unchecked]:invisible",
);

export const menuShortcutVariants = cva(
  "ms-auto shrink-0 ps-4 text-[12px] font-medium whitespace-nowrap text-ink-tertiary dark:text-ink-tertiary-dark",
);
