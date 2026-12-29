import { cva } from "class-variance-authority";
import { focusVisualInset, scrollArea } from "../../lib/cn";

const FIT_VIEWPORT_DIALOG =
  "flex max-h-[calc(100vh-24px)] w-[min(560px,calc(100vw-24px))] flex-col";
const DIALOG_LIST = `${scrollArea} min-h-0 flex-1`;

export const dialogBackdropVariants = cva(
  "fixed inset-0 z-40 bg-black/30 transition-opacity duration-150 ease-out data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none",
);

export const dialogContentVariants = cva(
  "fixed inset-0 z-50 m-auto h-fit overflow-hidden rounded-dialog border border-line-card bg-surface-flyout text-ink shadow-flyout transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 motion-reduce:transition-none dark:border-line-card-dark dark:bg-surface-flyout-dark dark:text-ink-dark dark:shadow-flyout-dark",
  {
    variants: {
      size: {
        sm: "max-h-[calc(100vh-40px)] w-[min(440px,calc(100vw-32px))]",
        lg: "max-h-[calc(100vh-40px)] w-[min(560px,calc(100vw-32px))]",
        palette: FIT_VIEWPORT_DIALOG,
        help: FIT_VIEWPORT_DIALOG,
      },
    },
    defaultVariants: {
      size: "sm",
    },
  },
);

export const dialogCloseVariants = cva(
  `inline-flex size-7 shrink-0 items-center justify-center rounded-control border-0 bg-transparent p-0 text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle-hover hover:text-ink active:bg-surface-subtle-pressed dark:text-ink-secondary-dark dark:hover:bg-surface-subtle-hover-dark dark:hover:text-ink-dark dark:active:bg-surface-subtle-pressed-dark ${focusVisualInset}`,
);

export const dialogPaletteListVariants = cva(`${DIALOG_LIST} p-1`);

export const dialogHelpListVariants = cva(`${DIALOG_LIST} p-1.5`);
