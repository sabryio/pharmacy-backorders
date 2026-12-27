import { cva } from "class-variance-authority";

export const dialogBackdropVariants = cva(
  "fixed inset-0 z-40 bg-black/35 backdrop-blur-sm transition-opacity duration-150 ease-out data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none dark:bg-black/55",
);

export const dialogContentVariants = cva(
  "fixed inset-0 z-50 m-auto h-fit max-h-[calc(100vh-40px)] overflow-hidden rounded-dialog border border-line-card bg-surface-flyout text-ink shadow-flyout transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 motion-reduce:transition-none dark:border-line-card-dark dark:bg-surface-flyout-dark dark:text-ink-dark dark:shadow-flyout-dark",
  {
    variants: {
      size: {
        sm: "w-[min(440px,calc(100vw-32px))]",
        lg: "w-[min(560px,calc(100vw-32px))]",
      },
    },
    defaultVariants: {
      size: "sm",
    },
  },
);

export const dialogCloseVariants = cva(
  "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control border border-transparent text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus dark:text-ink-secondary-dark dark:hover:bg-surface-subtle-hover-dark dark:hover:text-ink-dark dark:focus-visible:outline-focus-dark",
);
