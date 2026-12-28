import { AlertCircle } from "lucide-react";
import { cn, scrollArea } from "../lib/cn";
import { formatFullDate } from "../lib/format";
import type { TimelineEntry } from "../lib/changelog";
import { PageHeader } from "./PageHeader";
import { cardVariants, Notice, StatusBadge } from "./ui";

interface WhatsNewViewProps {
  entries: TimelineEntry[] | null;
}

export function WhatsNewView({ entries }: WhatsNewViewProps) {
  if (entries === null) {
    console.error("[WhatsNewView] bundled changelog failed validation");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="What's new"
        subtitle="Release history and notes for every published version."
      />

      <div className={cn("min-h-0 flex-1 overflow-y-auto pr-0.5", scrollArea)}>
        <div className="max-w-205">
          {entries === null ? (
            <Notice tone="danger" icon={<AlertCircle className="size-4" />}>
              Release history is unavailable.
            </Notice>
          ) : (
            <ol
              aria-label="Release history"
              className="relative flex flex-col gap-0 ps-10"
            >
              {entries.map((entry, index) => (
                <ReleaseCard
                  key={entry.release.version}
                  entry={entry}
                  showRail={index < entries.length - 1}
                />
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

function ReleaseCard({
  entry,
  showRail,
}: {
  entry: TimelineEntry;
  showRail: boolean;
}) {
  const { release, latest, installed } = entry;

  return (
    <li className="relative pb-4 last:pb-0">
      {showRail && (
        <span
          className="pointer-events-none absolute top-3.5 -bottom-3.5 start-[calc(-1.5rem_-_0.5px)] w-px bg-line-card dark:bg-line-card-dark"
          aria-hidden="true"
          data-timeline-part="rail"
        />
      )}
      {installed ? (
        <span
          className="absolute top-3.5 start-[-1.875rem] size-3 -translate-y-1/2 rounded-full border-2 border-accent bg-accent dark:border-accent-dark dark:bg-accent-dark ring-2 ring-accent-tint dark:ring-accent-tint-dark ring-offset-0"
          aria-hidden="true"
          data-timeline-part="marker"
        />
      ) : (
        <span
          className="absolute top-3.5 start-[-1.875rem] size-3 -translate-y-1/2 rounded-full border-2 border-line-card bg-surface-card dark:border-line-card-dark dark:bg-surface-card-dark"
          aria-hidden="true"
          data-timeline-part="marker"
        />
      )}

      <div className={cn(cardVariants(), "flex flex-col gap-2 p-4")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-[14px] font-semibold tracking-[-0.015em] text-ink dark:text-ink-dark">
            v{release.version}
          </span>
          <time
            dateTime={release.releasedAt}
            className="text-[12px] text-ink-tertiary dark:text-ink-tertiary-dark"
          >
            {formatFullDate(release.releasedAt)}
          </time>
          {latest && (
            <StatusBadge tone="info" dot={false}>
              Latest
            </StatusBadge>
          )}
          {installed && (
            <StatusBadge tone="success" dot={false}>
              Installed
            </StatusBadge>
          )}
        </div>
        <p
          dir="auto"
          className="whitespace-pre-line text-[12.5px] leading-relaxed text-ink-secondary dark:text-ink-secondary-dark"
        >
          {release.notes}
        </p>
      </div>
    </li>
  );
}
