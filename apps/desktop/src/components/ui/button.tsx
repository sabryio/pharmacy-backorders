import type { ComponentProps, ReactNode } from "react";
import { Button as SdkButton } from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-45 dark:focus-visible:outline-focus-dark",
  {
    variants: {
      variant: {
        primary:
          "border-accent bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed dark:border-accent-dark dark:bg-accent-dark dark:text-on-accent-dark dark:hover:bg-accent-hover-dark dark:active:bg-accent-pressed-dark",
        secondary:
          "border-line-control bg-surface-control text-ink shadow-sm hover:bg-surface-card-strong active:bg-surface-subtle-pressed dark:border-line-control-dark dark:bg-surface-control-dark dark:text-ink-dark dark:hover:bg-surface-subtle-hover-dark dark:active:bg-surface-subtle-pressed-dark",
        ghost:
          "border-transparent bg-transparent text-ink-secondary hover:bg-surface-subtle-hover hover:text-ink dark:text-ink-secondary-dark dark:hover:bg-surface-subtle-hover-dark dark:hover:text-ink-dark",
        danger:
          "border-danger-line bg-danger-bg text-danger hover:bg-danger-bg/80 dark:border-danger-line-dark dark:bg-danger-bg-dark dark:text-danger-dark",
        link: "border-transparent bg-transparent text-accent hover:bg-transparent hover:underline dark:text-accent-dark",
      },
      size: {
        sm: "h-7 px-2.5 text-[12px]",
        md: "h-8 px-3.5 text-[13px]",
        inline: "h-auto px-0 py-0 text-[12px]",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

type SdkButtonProps = ComponentProps<typeof SdkButton>;

interface ButtonProps
  extends Omit<SdkButtonProps, "variant" | "size">,
    VariantProps<typeof buttonVariants> {
  children?: ReactNode;
}

export function Button({
  variant,
  size,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <SdkButton
      type={type}
      className={cn(
        buttonVariants({ variant, size }),
        typeof className === "string" ? className : undefined,
      )}
      {...rest}
    >
      {children}
    </SdkButton>
  );
}
