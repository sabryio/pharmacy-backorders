import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle: string;
  children?: ReactNode;
}

export function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h1 className="font-display text-[20px] leading-tight font-semibold tracking-tight text-ink dark:text-ink-dark">
          {title}
        </h1>
        <p className="truncate text-[12.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
          {subtitle}
        </p>
      </div>
      {children ? (
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      ) : null}
    </header>
  );
}
