import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

const statusBadgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[14px] leading-tight font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral:
          "border-line bg-surface-subtle text-ink-secondary dark:border-line-dark dark:bg-surface-subtle-dark dark:text-ink-secondary-dark",
        info: "border-accent-line bg-accent-tint text-accent-text dark:border-accent-line-dark dark:bg-accent-tint-dark dark:text-accent-text-dark",
        success:
          "border-success-line bg-success-bg text-success dark:border-success-line-dark dark:bg-success-bg-dark dark:text-success-dark",
        warning:
          "border-warning-line bg-warning-bg text-warning dark:border-warning-line-dark dark:bg-warning-bg-dark dark:text-warning-dark",
        danger:
          "border-danger-line bg-danger-bg text-danger dark:border-danger-line-dark dark:bg-danger-bg-dark dark:text-danger-dark",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

const statusBadgeDotVariants = cva("size-1.5 shrink-0 rounded-full", {
  variants: {
    tone: {
      neutral: "bg-ink-tertiary dark:bg-ink-tertiary-dark",
      info: "bg-accent dark:bg-accent-dark",
      success: "bg-success dark:bg-success-dark",
      warning: "bg-warning dark:bg-warning-dark",
      danger: "bg-danger dark:bg-danger-dark",
    },
  },
  defaultVariants: {
    tone: "neutral",
  },
});

interface StatusBadgeProps
  extends Omit<ComponentProps<"span">, "children">,
    VariantProps<typeof statusBadgeVariants> {
  children: ReactNode;
  dot?: boolean;
  icon?: ReactNode;
}

export function StatusBadge({
  tone,
  children,
  dot = true,
  icon,
  className,
  ...rest
}: StatusBadgeProps) {
  return (
    <span className={cn(statusBadgeVariants({ tone }), className)} {...rest}>
      {icon ??
        (dot ? (
          <span
            className={statusBadgeDotVariants({ tone })}
            aria-hidden="true"
          />
        ) : null)}
      {children}
    </span>
  );
}
