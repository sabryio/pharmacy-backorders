import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Flag,
  Package,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { cn, scrollArea } from "../lib/cn";
import {
  dayOffset,
  formatDay,
  formatLongDate,
  isOverdue,
  isToday,
  relativeTime,
} from "../lib/format";
import { byPriorityThenExpected } from "../lib/ordering";
import {
  isActiveStatus,
  REQUEST_STATUS_META,
  WAITING_STATUSES,
} from "../lib/status";
import type {
  Backorder,
  Customer,
  SpecialRequest,
  Supplier,
  Tone,
  ViewId,
} from "../lib/types";
import { PageHeader } from "./PageHeader";
import { Button, cardVariants, StatusBadge } from "./ui";

type StatTone = Exclude<Tone, "neutral">;

const STAT_TONE: Record<StatTone, string> = {
  info: "bg-accent-tint text-accent-text dark:bg-accent-tint-dark dark:text-accent-text-dark",
  success:
    "bg-success-bg text-success dark:bg-success-bg-dark dark:text-success-dark",
  warning:
    "bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark",
  danger:
    "bg-danger-bg text-danger dark:bg-danger-bg-dark dark:text-danger-dark",
};

const STAT_GLOW: Record<StatTone, string> = {
  info: "bg-accent-tint",
  success: "bg-success-bg",
  warning: "bg-warning-bg",
  danger: "bg-danger-bg",
};

function supplierName(id: string, suppliers: Supplier[]): string {
  return suppliers.find((supplier) => supplier.id === id)?.name ?? "Supplier";
}

function customerName(id: string, customers: Customer[]): string {
  return (
    customers.find((customer) => customer.id === id)?.name ?? "Unknown customer"
  );
}

function attentionOrder(left: SpecialRequest, right: SpecialRequest): number {
  const leftOverdue = isOverdue(left) ? 0 : 1;
  const rightOverdue = isOverdue(right) ? 0 : 1;
  if (leftOverdue !== rightOverdue) return leftOverdue - rightOverdue;
  return byPriorityThenExpected(left, right);
}

interface OverviewViewProps {
  customers: Customer[];
  suppliers: Supplier[];
  requests: SpecialRequest[];
  backorders: Backorder[];
  onOpenRequest: (id: string) => void;
  onNavigate: (view: ViewId) => void;
  onNew: () => void;
}

interface Stat {
  label: string;
  value: number;
  context: string;
  icon: LucideIcon;
  tone: StatTone;
}

function buildStats({
  openCount,
  urgentCount,
  waitingCount,
  readyCount,
  weekCount,
  expectedTodayCount,
  overdueCount,
}: {
  openCount: number;
  urgentCount: number;
  waitingCount: number;
  readyCount: number;
  weekCount: number;
  expectedTodayCount: number;
  overdueCount: number;
}): Stat[] {
  const hasOverdue = overdueCount > 0;
  return [
    {
      label: "Open requests",
      value: openCount,
      context: `${urgentCount} marked urgent`,
      icon: ClipboardList,
      tone: "info",
    },
    {
      label: "Waiting on supplier",
      value: waitingCount,
      context: `${readyCount} ready for pickup`,
      icon: Clock,
      tone: "warning",
    },
    {
      label: "Expected this week",
      value: weekCount,
      context: `${expectedTodayCount} expected today`,
      icon: CalendarDays,
      tone: "success",
    },
    {
      label: "Overdue",
      value: overdueCount,
      context: hasOverdue
        ? "Needs a supplier follow up today"
        : "Nothing past its expected date",
      icon: hasOverdue ? AlertTriangle : CheckCircle2,
      tone: hasOverdue ? "danger" : "success",
    },
  ];
}

function StatsGrid({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <article
            key={stat.label}
            className={cn(cardVariants(), "relative overflow-hidden p-4")}
          >
            <span
              className={cn(
                "pointer-events-none absolute -top-10 -right-10 size-28 rounded-full blur-2xl",
                STAT_GLOW[stat.tone],
              )}
              aria-hidden="true"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
                {stat.label}
              </span>
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-card",
                  STAT_TONE[stat.tone],
                )}
                aria-hidden="true"
              >
                <Icon className="size-4" />
              </span>
            </div>
            <div className="relative mt-2.5">
              <p className="font-display text-[30px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                {stat.value}
              </p>
              <p className="mt-2 text-[11.5px] text-ink-secondary dark:text-ink-secondary-dark">
                {stat.context}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function attentionVisual(
  request: SpecialRequest,
  overdue: boolean,
): { box: string; icon: LucideIcon } {
  if (overdue) {
    return {
      box: "bg-danger-bg text-danger dark:bg-danger-bg-dark dark:text-danger-dark",
      icon: AlertTriangle,
    };
  }
  if (request.priority === "urgent") {
    return {
      box: "bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark",
      icon: Flag,
    };
  }
  return { box: STAT_TONE.info, icon: Clock };
}

function attentionTime(
  request: SpecialRequest,
  overdue: boolean,
): { className: string; label: string } {
  if (overdue) {
    return {
      className: "font-semibold text-danger dark:text-danger-dark",
      label: `Overdue · ${formatDay(request.expectedAt)}`,
    };
  }
  return {
    className: "text-ink-tertiary dark:text-ink-tertiary-dark",
    label: `Expected ${formatDay(request.expectedAt)}`,
  };
}

function AttentionRow({
  request,
  customers,
  suppliers,
  onOpenRequest,
}: {
  request: SpecialRequest;
  customers: Customer[];
  suppliers: Supplier[];
  onOpenRequest: (id: string) => void;
}) {
  const meta = REQUEST_STATUS_META[request.status];
  const overdue = isOverdue(request);
  const visual = attentionVisual(request, overdue);
  const VisualIcon = visual.icon;
  const time = attentionTime(request, overdue);
  return (
    <motion.button
      type="button"
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      onClick={() => onOpenRequest(request.id)}
      className="group flex w-full items-center gap-3 rounded-nav px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-surface-subtle-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus dark:hover:bg-surface-subtle-hover-dark dark:focus-visible:outline-focus-dark"
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-card",
          visual.box,
        )}
        aria-hidden="true"
      >
        <VisualIcon className="size-4" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-ink dark:text-ink-dark">
          {request.medicine}{" "}
          <span className="font-normal text-ink-secondary dark:text-ink-secondary-dark">
            {request.strength}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-ink-secondary dark:text-ink-secondary-dark">
          {request.id} · {customerName(request.customerId, customers)} ·{" "}
          {supplierName(request.supplierId, suppliers)}
        </span>
      </span>

      <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
        <StatusBadge tone={meta.tone}>{meta.short}</StatusBadge>
        <span className={cn("text-[11px]", time.className)}>{time.label}</span>
      </span>

      <ChevronRight
        className="size-4 shrink-0 text-ink-tertiary transition-transform duration-150 group-hover:translate-x-0.5 dark:text-ink-tertiary-dark"
        aria-hidden="true"
      />
    </motion.button>
  );
}

function AttentionSection({
  attention,
  customers,
  suppliers,
  onOpenRequest,
  onNavigate,
}: {
  attention: SpecialRequest[];
  customers: Customer[];
  suppliers: Supplier[];
  onOpenRequest: (id: string) => void;
  onNavigate: (view: ViewId) => void;
}) {
  return (
    <section className={cn(cardVariants(), "overflow-hidden")}>
      <div className="flex items-center justify-between gap-3 border-b border-line-card px-4 py-3.5 dark:border-line-card-dark">
        <div>
          <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
            Needs attention
          </h2>
          <p className="mt-0.5 text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
            Overdue and urgent orders to follow up first.
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onNavigate("requests")}
        >
          All orders
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>

      {attention.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
          <span
            className="grid size-9 place-items-center rounded-card bg-success-bg text-success dark:bg-success-bg-dark dark:text-success-dark"
            aria-hidden="true"
          >
            <CheckCircle2 className="size-4" />
          </span>
          <p className="text-[13px] font-semibold text-ink dark:text-ink-dark">
            Nothing needs attention
          </p>
          <p className="text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
            Every open order is on track with its supplier.
          </p>
        </div>
      ) : (
        <div className="flex flex-col p-1.5">
          <AnimatePresence initial={false}>
            {attention.map((request) => (
              <AttentionRow
                key={request.id}
                request={request}
                customers={customers}
                suppliers={suppliers}
                onOpenRequest={onOpenRequest}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

function shortageNoun(count: number): string {
  return count === 1 ? "shortage" : "shortages";
}

function waitingVerb(count: number): string {
  return count === 1 ? "order is" : "orders are";
}

function BackorderSummaryCard({
  activeCount,
  affectedCount,
  onNavigate,
}: {
  activeCount: number;
  affectedCount: number;
  onNavigate: (view: ViewId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onNavigate("backorders")}
      className={cn(
        cardVariants(),
        "group flex w-full items-start gap-3 p-4 text-left transition-colors duration-150 hover:bg-surface-card-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus dark:hover:bg-surface-subtle-hover-dark dark:focus-visible:outline-focus-dark",
      )}
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-card bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark"
        aria-hidden="true"
      >
        <Package className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-ink dark:text-ink-dark">
            {activeCount} supplier {shortageNoun(activeCount)}
          </span>
          <ArrowRight
            className="size-4 shrink-0 text-ink-tertiary transition-transform duration-150 group-hover:translate-x-0.5 dark:text-ink-tertiary-dark"
            aria-hidden="true"
          />
        </span>
        <span className="mt-0.5 block text-[11.5px] leading-4 text-ink-secondary dark:text-ink-secondary-dark">
          {affectedCount} {waitingVerb(affectedCount)} waiting on stock. Review
          expected release dates.
        </span>
      </span>
    </button>
  );
}

function ExpectedTodayRow({
  request,
  customers,
  suppliers,
  onOpenRequest,
}: {
  request: SpecialRequest;
  customers: Customer[];
  suppliers: Supplier[];
  onOpenRequest: (id: string) => void;
}) {
  const meta = REQUEST_STATUS_META[request.status];
  return (
    <button
      type="button"
      onClick={() => onOpenRequest(request.id)}
      className="flex w-full items-center gap-2.5 rounded-nav px-2.5 py-2 text-left transition-colors duration-150 hover:bg-surface-subtle-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus dark:hover:bg-surface-subtle-hover-dark dark:focus-visible:outline-focus-dark"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-semibold text-ink dark:text-ink-dark">
          {request.medicine} {request.strength}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-ink-secondary dark:text-ink-secondary-dark">
          {customerName(request.customerId, customers)} ·{" "}
          {supplierName(request.supplierId, suppliers)}
        </span>
      </span>
      <StatusBadge tone={meta.tone}>{meta.short}</StatusBadge>
    </button>
  );
}

function ExpectedTodaySection({
  expectedToday,
  customers,
  suppliers,
  nextArrival,
  onOpenRequest,
}: {
  expectedToday: SpecialRequest[];
  customers: Customer[];
  suppliers: Supplier[];
  nextArrival: SpecialRequest | undefined;
  onOpenRequest: (id: string) => void;
}) {
  return (
    <section className={cn(cardVariants(), "overflow-hidden")}>
      <div className="flex items-center justify-between gap-3 border-b border-line-card px-4 py-3 dark:border-line-card-dark">
        <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
          Expected today
        </h2>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-subtle px-1.5 text-[10px] font-semibold text-ink-tertiary tabular-nums dark:bg-surface-subtle-dark dark:text-ink-tertiary-dark">
          {expectedToday.length}
        </span>
      </div>

      {expectedToday.length === 0 ? (
        <p className="px-4 py-5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
          No deliveries or pickups are scheduled for today.
        </p>
      ) : (
        <div className="flex flex-col p-1.5">
          {expectedToday.map((request) => (
            <ExpectedTodayRow
              key={request.id}
              request={request}
              customers={customers}
              suppliers={suppliers}
              onOpenRequest={onOpenRequest}
            />
          ))}
        </div>
      )}

      {nextArrival ? (
        <div className="flex items-center gap-2 border-t border-line-card px-4 py-2.5 text-[11.5px] text-ink-secondary dark:border-line-card-dark dark:text-ink-secondary-dark">
          <CalendarDays
            className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
            aria-hidden="true"
          />
          <span className="truncate">
            Next arrival:{" "}
            <span className="font-semibold text-ink dark:text-ink-dark">
              {nextArrival.medicine} {nextArrival.strength}
            </span>{" "}
            · {formatDay(nextArrival.expectedAt)}
          </span>
        </div>
      ) : null}
    </section>
  );
}

interface ActivityRow {
  entry: SpecialRequest["activity"][number];
  request: SpecialRequest;
}

function RecentActivityRow({
  entry,
  request,
  onOpenRequest,
}: {
  entry: SpecialRequest["activity"][number];
  request: SpecialRequest;
  onOpenRequest: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpenRequest(request.id)}
      className="flex w-full items-start gap-2.5 rounded-nav px-2.5 py-2 text-left transition-colors duration-150 hover:bg-surface-subtle-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus dark:hover:bg-surface-subtle-hover-dark dark:focus-visible:outline-focus-dark"
    >
      <span
        className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent ring-[3px] ring-accent-tint dark:bg-accent-dark dark:ring-accent-tint-dark"
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[12px] font-semibold text-ink dark:text-ink-dark">
            {entry.title}
          </span>
          <span className="shrink-0 text-[10.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
            {relativeTime(entry.at)}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-ink-secondary dark:text-ink-secondary-dark">
          {request.medicine} · {request.id}
        </span>
      </span>
    </button>
  );
}

function RecentActivitySection({
  activity,
  onOpenRequest,
}: {
  activity: ActivityRow[];
  onOpenRequest: (id: string) => void;
}) {
  return (
    <section className={cn(cardVariants(), "overflow-hidden")}>
      <div className="border-b border-line-card px-4 py-3 dark:border-line-card-dark">
        <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
          Recent activity
        </h2>
      </div>
      <div className="flex flex-col p-1.5">
        {activity.map(({ entry, request }) => (
          <RecentActivityRow
            key={entry.id}
            entry={entry}
            request={request}
            onOpenRequest={onOpenRequest}
          />
        ))}
      </div>
    </section>
  );
}

export function OverviewView({
  customers,
  suppliers,
  requests,
  backorders,
  onOpenRequest,
  onNavigate,
  onNew,
}: OverviewViewProps) {
  const active = requests.filter((request) => isActiveStatus(request.status));
  const openCount = active.length;
  const urgentCount = active.filter(
    (request) => request.priority === "urgent",
  ).length;
  const waitingCount = requests.filter((request) =>
    WAITING_STATUSES.includes(request.status),
  ).length;
  const readyCount = requests.filter(
    (request) => request.status === "ready",
  ).length;
  const overdueRequests = active.filter(isOverdue);
  const overdueCount = overdueRequests.length;
  const expectedToday = active
    .filter((request) => isToday(request.expectedAt))
    .sort(attentionOrder);
  const weekCount = active.filter((request) => {
    if (!request.expectedAt) return false;
    const offset = dayOffset(new Date(request.expectedAt));
    return offset >= 0 && offset <= 7;
  }).length;

  const nextArrival = active
    .filter((request) => {
      if (!request.expectedAt) return false;
      return dayOffset(new Date(request.expectedAt)) > 0;
    })
    .sort(attentionOrder)[0];

  const attention = [...active].sort(attentionOrder).slice(0, 5);

  const activeBackorders = backorders.filter(
    (backorder) => backorder.state === "active",
  );
  const affectedIds = new Set(
    activeBackorders.flatMap((backorder) => backorder.affectedRequestIds),
  );
  const affectedCount = active.filter((request) =>
    affectedIds.has(request.id),
  ).length;

  const recentActivity = requests
    .flatMap((request) => request.activity.map((entry) => ({ entry, request })))
    .sort(
      (left, right) =>
        new Date(right.entry.at).getTime() - new Date(left.entry.at).getTime(),
    )
    .slice(0, 5);

  const stats = buildStats({
    openCount,
    urgentCount,
    waitingCount,
    readyCount,
    weekCount,
    expectedTodayCount: expectedToday.length,
    overdueCount,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Overview"
        subtitle={`${formatLongDate()} · Greenfield Pharmacy`}
      >
        <Button variant="primary" onClick={onNew}>
          <Plus className="size-4" aria-hidden="true" />
          New special order
        </Button>
      </PageHeader>

      <div
        className={cn("flex min-h-0 flex-1 flex-col gap-4 pr-0.5", scrollArea)}
      >
        <StatsGrid stats={stats} />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(270px,1fr)]">
          <AttentionSection
            attention={attention}
            customers={customers}
            suppliers={suppliers}
            onOpenRequest={onOpenRequest}
            onNavigate={onNavigate}
          />

          <div className="flex min-w-0 flex-col gap-4">
            <BackorderSummaryCard
              activeCount={activeBackorders.length}
              affectedCount={affectedCount}
              onNavigate={onNavigate}
            />

            <ExpectedTodaySection
              expectedToday={expectedToday}
              customers={customers}
              suppliers={suppliers}
              nextArrival={nextArrival}
              onOpenRequest={onOpenRequest}
            />

            <RecentActivitySection
              activity={recentActivity}
              onOpenRequest={onOpenRequest}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
