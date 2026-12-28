import { cardVariants } from "./ui";
import { cn } from "../lib/cn";

export function WorkspaceLoading() {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <div className="h-6 w-32 rounded-control bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
          <div className="h-3.5 w-52 rounded-full bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
        </div>
        <div className="h-8 w-36 rounded-control bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className={cn(cardVariants(), "h-29.5 motion-safe:animate-pulse")}
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(270px,1fr)]">
        <div className={cn(cardVariants(), "h-90 motion-safe:animate-pulse")} />
        <div className="flex flex-col gap-4">
          <div
            className={cn(cardVariants(), "h-22 motion-safe:animate-pulse")}
          />
          <div
            className={cn(cardVariants(), "h-50 motion-safe:animate-pulse")}
          />
        </div>
      </div>
      <span className="sr-only">Loading workspace</span>
    </div>
  );
}
