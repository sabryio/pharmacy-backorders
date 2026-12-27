import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn";
import { controlBase } from "./control";

export const selectTriggerVariants = cva(
  cn(
    controlBase,
    "flex cursor-pointer items-center justify-between gap-2 pr-2 text-left data-[open]:border-accent data-[open]:bg-surface-card-strong data-[open]:ring-2 data-[open]:ring-accent-tint dark:data-[open]:border-accent-dark dark:data-[open]:bg-surface-card-strong-dark dark:data-[open]:ring-accent-tint-dark",
  ),
  {
    variants: {
      size: {
        md: "h-8",
        lg: "h-9",
      },
    },
    defaultVariants: {
      size: "md",
    },
  },
);

export const selectValueVariants = cva(
  "min-w-0 flex-1 truncate text-[13px] data-[placeholder]:text-ink-tertiary dark:data-[placeholder]:text-ink-tertiary-dark",
);

export const selectChevronVariants = cva(
  "size-3.5 shrink-0 text-ink-tertiary transition-transform duration-150 group-data-[open]:rotate-180 dark:text-ink-tertiary-dark",
);

export const selectContentVariants = cva(
  "z-[70] max-h-[min(280px,var(--available-height,280px))] min-w-[max(var(--anchor-width,220px),160px)] max-w-[min(360px,var(--available-width,360px))] overflow-y-auto rounded-card border border-line-card bg-surface-flyout p-1 text-ink shadow-flyout transition-[opacity,transform] duration-150 ease-out [transform-origin:var(--transform-origin)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none dark:border-line-card-dark dark:bg-surface-flyout-dark dark:text-ink-dark dark:shadow-flyout-dark [scrollbar-width:thin]",
);

export const selectItemVariants = cva(
  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-1.5 text-[12.5px] text-ink outline-none transition-colors duration-100 data-[highlighted]:bg-surface-subtle-hover data-[selected]:bg-accent-tint data-[selected]:font-semibold data-[selected]:text-accent-text dark:text-ink-dark dark:data-[highlighted]:bg-surface-subtle-hover-dark dark:data-[selected]:bg-accent-tint-dark dark:data-[selected]:text-accent-text-dark",
);
