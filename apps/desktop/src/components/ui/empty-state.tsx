import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-10 text-center",
        className,
      )}
    >
      <span
        className="grid size-10 place-items-center rounded-panel bg-surface-subtle text-ink-tertiary dark:bg-surface-subtle-dark dark:text-ink-tertiary-dark"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div>
        <p className="text-[14px] font-semibold text-ink dark:text-ink-dark">
          {title}
        </p>
        <p className="mt-1 max-w-90 text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
          {body}
        </p>
      </div>
      {action}
    </div>
  );
}
