import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

const noticeVariants = cva(
  "flex items-start gap-2.5 rounded-panel border px-3 py-2.5 text-[12px]",
  {
    variants: {
      tone: {
        neutral:
          "border-line-card bg-surface-subtle text-ink-secondary dark:border-line-card-dark dark:bg-surface-subtle-dark dark:text-ink-secondary-dark",
        info: "border-accent-line bg-accent-tint text-ink-secondary dark:border-accent-line-dark dark:bg-accent-tint-dark dark:text-ink-secondary-dark",
        success:
          "border-success-line bg-success-bg text-ink-secondary dark:border-success-line-dark dark:bg-success-bg-dark dark:text-ink-secondary-dark",
        warning:
          "border-warning-line bg-warning-bg text-ink-secondary dark:border-warning-line-dark dark:bg-warning-bg-dark dark:text-ink-secondary-dark",
        danger:
          "border-danger-line bg-danger-bg text-ink-secondary dark:border-danger-line-dark dark:bg-danger-bg-dark dark:text-ink-secondary-dark",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

const noticeIconVariants = cva("mt-px shrink-0", {
  variants: {
    tone: {
      neutral: "text-ink-tertiary dark:text-ink-tertiary-dark",
      info: "text-accent-text dark:text-accent-text-dark",
      success: "text-success dark:text-success-dark",
      warning: "text-warning dark:text-warning-dark",
      danger: "text-danger dark:text-danger-dark",
    },
  },
  defaultVariants: {
    tone: "neutral",
  },
});

type NoticeTone = NonNullable<VariantProps<typeof noticeVariants>["tone"]>;

const NOTICE_LIVE: Record<
  NoticeTone,
  { role: "alert" | "status"; live: "assertive" | "polite" }
> = {
  neutral: { role: "status", live: "polite" },
  info: { role: "status", live: "polite" },
  success: { role: "status", live: "polite" },
  warning: { role: "status", live: "polite" },
  danger: { role: "alert", live: "assertive" },
};

interface NoticeProps
  extends Omit<ComponentProps<"div">, "children">,
    VariantProps<typeof noticeVariants> {
  icon?: ReactNode;
  children: ReactNode;
}

export function Notice({
  tone,
  icon,
  children,
  className,
  ...rest
}: NoticeProps) {
  const resolvedTone = tone ?? "neutral";
  const live = NOTICE_LIVE[resolvedTone];
  return (
    <div
      {...rest}
      role={live.role}
      aria-live={live.live}
      className={cn(noticeVariants({ tone: resolvedTone }), className)}
    >
      {icon ? (
        <span
          className={noticeIconVariants({ tone: resolvedTone })}
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
