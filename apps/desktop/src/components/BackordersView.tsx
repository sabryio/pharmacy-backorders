import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Menu,
  MenuContent,
  MenuContextTrigger,
} from "@ui-sdk/react/menu";
import {
  CalendarDays,
  Check,
  ClipboardList,
  Package,
  RotateCcw,
  Search,
  type LucideIcon,
} from "lucide-react";
import { SHELL_COPY } from "../commands/catalog";
import { useMenuOpenReporter } from "../commands/menu-open";
import { resolveCommands } from "../commands/resolver";
import { useCommandShell } from "../commands/shell-context";
import { cn, focusVisual, scrollArea } from "../lib/cn";
import {
  formatDay,
  formatFullDate,
  progressPercent,
} from "../lib/format";
import { expectedTime } from "../lib/ordering";
import {
  BACKORDER_STATE_META,
  BACKORDER_TOGGLE_LABEL,
  REQUEST_STATUS_META,
} from "../lib/status";
import type {
  Backorder,
  BackorderState,
  SpecialRequest,
  Supplier,
} from "../lib/types";
import { CommandMenuItem } from "./CommandMenuItem";
import { FilterChips } from "./FilterChips";
import { PageHeader } from "./PageHeader";
import { SearchField } from "./SearchField";
import {
  Button,
  cardVariants,
  EmptyState,
  menuContentVariants,
  StatusBadge,
} from "./ui";

type BackorderFilter = "all" | "active" | "resolved";

const FILTERS: { id: BackorderFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "resolved", label: "Resolved" },
];

const INFO_BOX =
  "rounded-card border border-line-card bg-surface-subtle px-3 py-2.5 dark:border-line-card-dark dark:bg-surface-subtle-dark";

const INFO_LABEL =
  "text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark";

function supplierName(suppliers: Supplier[], id: string): string {
  return suppliers.find((supplier) => supplier.id === id)?.name ?? "Supplier";
}

interface BackordersViewProps {
  suppliers: Supplier[];
  backorders: Backorder[];
  requests: SpecialRequest[];
  onToggleState: (id: string) => void;
  onOpenRequest: (id: string) => void;
}


interface BackorderCardTheme {
  iconBox: string;
  actionVariant: "secondary" | "ghost";
  actionIcon: LucideIcon;
  progressLabel: string;
  progressText: string;
  bar: string;
}

const CARD_THEME: Record<BackorderState, BackorderCardTheme> = {
  active: {
    iconBox:
      "bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark",
    actionVariant: "secondary",
    actionIcon: Check,
    progressLabel: "Shortage window",
    progressText: "text-warning dark:text-warning-dark",
    bar: "bg-warning dark:bg-warning-dark",
  },
  resolved: {
    iconBox:
      "bg-success-bg text-success dark:bg-success-bg-dark dark:text-success-dark",
    actionVariant: "ghost",
    actionIcon: RotateCcw,
    progressLabel: "Shortage resolved",
    progressText: "text-success dark:text-success-dark",
    bar: "bg-success dark:bg-success-dark",
  },
};

function backorderPercent(backorder: Backorder): number {
  return backorder.state === "active"
    ? progressPercent(backorder.startedAt, backorder.expectedAt)
    : 100;
}

function progressSummary(backorder: Backorder, percent: number): string {
  return backorder.state === "active"
    ? `${formatDay(backorder.expectedAt)} · ${percent}% elapsed`
    : "Complete";
}

function progressCaption(backorder: Backorder, suppliers: Supplier[]): string {
  return backorder.state === "active"
    ? `Started ${formatDay(backorder.startedAt)} with ${supplierName(suppliers, backorder.supplierId)}.`
    : "Marked as resolved by the pharmacy team.";
}

function affectedRequests(
  backorder: Backorder,
  requests: SpecialRequest[],
): SpecialRequest[] {
  return backorder.affectedRequestIds
    .map((id) => requests.find((request) => request.id === id))
    .filter((request): request is SpecialRequest => Boolean(request));
}

function BackorderHeader({
  backorder,
  onToggleState,
}: {
  backorder: Backorder;
  onToggleState: (id: string) => void;
}) {
  const stateMeta = BACKORDER_STATE_META[backorder.state];
  const theme = CARD_THEME[backorder.state];
  const ActionIcon = theme.actionIcon;
  const actionLabel = BACKORDER_TOGGLE_LABEL[backorder.state];
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-panel",
            theme.iconBox,
          )}
          aria-hidden="true"
        >
          <Package className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px] font-medium tracking-wide text-ink-tertiary dark:text-ink-tertiary-dark">
              {backorder.id}
            </span>
            <StatusBadge tone={stateMeta.tone}>
              {stateMeta.label}
            </StatusBadge>
          </div>
          <h2 className="mt-1 font-display text-[15px] font-semibold text-ink dark:text-ink-dark">
            {backorder.medicine}
          </h2>
          <p className="mt-0.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
            {backorder.strength} · {backorder.form}
          </p>
        </div>
      </div>

      <Button
        variant={theme.actionVariant}
        size="sm"
        onClick={() => onToggleState(backorder.id)}
      >
        <ActionIcon className="size-3.5" aria-hidden="true" />
        {actionLabel}
      </Button>
    </div>
  );
}

function BackorderFacts({
  backorder,
  suppliers,
}: {
  backorder: Backorder;
  suppliers: Supplier[];
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className={INFO_BOX}>
        <p className={INFO_LABEL}>Supplier</p>
        <p className="mt-1 truncate text-[14px] font-semibold text-ink dark:text-ink-dark">
          {supplierName(suppliers, backorder.supplierId)}
        </p>
      </div>
      <div className={INFO_BOX}>
        <p className={INFO_LABEL}>Expected release</p>
        <p className="mt-1 truncate text-[14px] font-semibold text-ink dark:text-ink-dark">
          {formatFullDate(backorder.expectedAt)}
        </p>
      </div>
    </div>
  );
}

function BackorderProgress({
  backorder,
  suppliers,
  reduceMotion,
}: {
  backorder: Backorder;
  suppliers: Supplier[];
  reduceMotion: boolean | null;
}) {
  const theme = CARD_THEME[backorder.state];
  const percent = backorderPercent(backorder);
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="text-ink-tertiary dark:text-ink-tertiary-dark">
          {theme.progressLabel}
        </span>
        <span className={cn("font-semibold", theme.progressText)}>
          {progressSummary(backorder, percent)}
        </span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-subtle-pressed dark:bg-surface-subtle-pressed-dark"
        role="presentation"
      >
        <motion.div
          className={cn("h-full rounded-full", theme.bar)}
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{
            duration: reduceMotion ? 0 : 0.45,
            ease: "easeOut",
          }}
        />
      </div>
      <p className="mt-1.5 text-[12px] text-ink-tertiary dark:text-ink-tertiary-dark">
        {progressCaption(backorder, suppliers)}
      </p>
    </div>
  );
}

function AffectedOrderRow({
  request,
  onOpenRequest,
}: {
  request: SpecialRequest;
  onOpenRequest: (id: string) => void;
}) {
  const meta = REQUEST_STATUS_META[request.status];
  return (
    <button
      type="button"
      onClick={() => onOpenRequest(request.id)}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-control border border-line-card bg-surface-control px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-surface-card-strong dark:border-line-card-dark dark:bg-surface-control-dark dark:hover:bg-surface-subtle-hover-dark",
        focusVisual,
      )}
    >
      <span className="min-w-0 truncate text-[12px] font-medium text-ink dark:text-ink-dark">
        {request.medicine} {request.strength}{" "}
        <span className="font-mono text-[12px] text-ink-tertiary dark:text-ink-tertiary-dark">
          {request.id}
        </span>
      </span>
      <StatusBadge tone={meta.tone}>{meta.short}</StatusBadge>
    </button>
  );
}

function AffectedOrders({
  backorder,
  requests,
  onOpenRequest,
}: {
  backorder: Backorder;
  requests: SpecialRequest[];
  onOpenRequest: (id: string) => void;
}) {
  const affected = affectedRequests(backorder, requests);
  if (affected.length === 0) {
    return (
      <div>
        <p className={INFO_LABEL}>Affected customer orders</p>
        <p className="mt-1 text-[12px] text-ink-tertiary dark:text-ink-tertiary-dark">
          No customer orders are waiting on this item.
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className={INFO_LABEL}>Affected customer orders</p>
      <div className="mt-1.5 flex flex-col gap-1.5">
        {affected.map((request) => (
          <AffectedOrderRow
            key={request.id}
            request={request}
            onOpenRequest={onOpenRequest}
          />
        ))}
      </div>
    </div>
  );
}

interface BackorderCardProps {
  backorder: Backorder;
  suppliers: Supplier[];
  requests: SpecialRequest[];
  reduceMotion: boolean | null;
  onToggleState: (id: string) => void;
  onOpenRequest: (id: string) => void;
}

function BackorderCard({
  backorder,
  suppliers,
  requests,
  reduceMotion,
  onToggleState,
  onOpenRequest,
}: BackorderCardProps) {
  const stateMeta = BACKORDER_STATE_META[backorder.state];
  const cardLabel = `${backorder.medicine} ${backorder.strength}, reference ${backorder.id}, ${stateMeta.label}`;
  const { runtime } = useCommandShell();
  const reportMenuOpen = useMenuOpenReporter();
  const commands = useMemo(
    () =>
      resolveCommands(runtime, "backorder-context", {
        kind: "backorder",
        id: backorder.id,
      }),
    [backorder.id, runtime],
  );

  function runCommand(value: string) {
    const command = commands.find((candidate) => candidate.id === value);
    if (command?.enabled) command.run();
  }

  return (
    <Menu onOpenChange={reportMenuOpen} onAction={runCommand}>
      <MenuContextTrigger
        payload={backorder.id}
        render={(triggerProps) => (
          <motion.article
            {...triggerProps}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            tabIndex={0}
            aria-label={cardLabel}
            aria-haspopup="menu"
            className={cn(
              cardVariants(),
              "flex flex-col gap-3.5 p-4",
              focusVisual,
            )}
          >
            <BackorderHeader
              backorder={backorder}
              onToggleState={onToggleState}
            />
            <BackorderFacts backorder={backorder} suppliers={suppliers} />
            <BackorderProgress
              backorder={backorder}
              suppliers={suppliers}
              reduceMotion={reduceMotion}
            />
            <div className={INFO_BOX}>
              <p className={INFO_LABEL}>Supplier note</p>
              <p className="mt-1 text-[12px] leading-[1.45] text-ink-secondary dark:text-ink-secondary-dark">
                {backorder.note}
              </p>
            </div>
            <AffectedOrders
              backorder={backorder}
              requests={requests}
              onOpenRequest={onOpenRequest}
            />
          </motion.article>
        )}
      />
      <MenuContent
        aria-label={SHELL_COPY.backorderContextMenu}
        align="start"
        sideOffset={4}
        collisionPadding={8}
        finalFocus="trigger"
        className={menuContentVariants()}
      >
        {commands.map((command) => (
          <CommandMenuItem key={command.id} command={command} />
        ))}
      </MenuContent>
    </Menu>
  );
}

export function BackordersView({
  suppliers,
  backorders,
  requests,
  onToggleState,
  onOpenRequest,
}: BackordersViewProps) {
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BackorderFilter>("all");

  const activeBackorders = backorders.filter(
    (backorder) => backorder.state === "active",
  );
  const activeAffectedIds = new Set(
    activeBackorders.flatMap((backorder) => backorder.affectedRequestIds),
  );
  const activeAffectedCount = requests.filter((request) =>
    activeAffectedIds.has(request.id),
  ).length;
  const nextRelease = activeBackorders
    .filter((backorder) => backorder.expectedAt)
    .sort(
      (left, right) =>
        new Date(left.expectedAt as string).getTime() -
        new Date(right.expectedAt as string).getTime(),
    )[0];

  const counts: Record<BackorderFilter, number> = {
    all: backorders.length,
    active: activeBackorders.length,
    resolved: backorders.length - activeBackorders.length,
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return backorders
      .filter((backorder) => {
        if (filter === "all") return true;
        return backorder.state === filter;
      })
      .filter((backorder) => {
        if (!needle) return true;
        const haystack = [
          backorder.id,
          backorder.medicine,
          backorder.strength,
          backorder.form,
          backorder.note,
          supplierName(suppliers, backorder.supplierId),
          ...backorder.affectedRequestIds,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(needle);
      })
      .sort((left, right) => {
        if (left.state !== right.state) {
          return left.state === "active" ? -1 : 1;
        }
        return expectedTime(left) - expectedTime(right);
      });
  }, [backorders, filter, query, suppliers]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Backorders"
        subtitle="Supply shortages that are delaying customer orders."
      />

      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 pr-0.5",
          scrollArea,
        )}
      >
        <div className="grid gap-3.5 sm:grid-cols-3">
          <article className={cn(cardVariants(), "flex items-start gap-3 p-4")}>
            <span
              className="grid size-9 shrink-0 place-items-center rounded-card bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark"
              aria-hidden="true"
            >
              <Package className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
                Active shortages
              </p>
              <p className="mt-1 font-display text-[24px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                {activeBackorders.length}
              </p>
              <p className="mt-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                {counts.resolved} resolved recently
              </p>
            </div>
          </article>

          <article className={cn(cardVariants(), "flex items-start gap-3 p-4")}>
            <span
              className="grid size-9 shrink-0 place-items-center rounded-card bg-accent-tint text-accent-text dark:bg-accent-tint-dark dark:text-accent-text-dark"
              aria-hidden="true"
            >
              <ClipboardList className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
                Orders affected
              </p>
              <p className="mt-1 font-display text-[24px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                {activeAffectedCount}
              </p>
              <p className="mt-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                Customer orders waiting on stock
              </p>
            </div>
          </article>

          <article className={cn(cardVariants(), "flex items-start gap-3 p-4")}>
            <span
              className="grid size-9 shrink-0 place-items-center rounded-card bg-success-bg text-success dark:bg-success-bg-dark dark:text-success-dark"
              aria-hidden="true"
            >
              <CalendarDays className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
                Next release
              </p>
              <p className="mt-1 font-display text-[20px] leading-none font-semibold tracking-[-0.02em] text-ink dark:text-ink-dark">
                {nextRelease
                  ? formatDay(nextRelease.expectedAt)
                  : "None scheduled"}
              </p>
              <p className="mt-1.5 truncate text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                {nextRelease
                  ? `${nextRelease.medicine} ${nextRelease.strength}`
                  : "All shortages are resolved"}
              </p>
            </div>
          </article>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-85">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search medicine, supplier, or reference"
              label="Search backorders"
            />
          </div>

          <FilterChips
            items={FILTERS}
            counts={counts}
            selected={filter}
            onSelect={setFilter}
            size="md"
          />
        </div>

        {visible.length === 0 ? (
          <section className={cn(cardVariants(), "overflow-hidden")}>
            <EmptyState
              icon={<Search className="size-5" />}
              title="No backorders match"
              body="Try another medicine, supplier, or reference, or clear the active filters."
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          </section>
        ) : (
          <motion.div layout className="grid items-start gap-4 xl:grid-cols-2">
            <AnimatePresence initial={false} mode="popLayout">
              {visible.map((backorder) => (
                <BackorderCard
                  key={backorder.id}
                  backorder={backorder}
                  suppliers={suppliers}
                  requests={requests}
                  reduceMotion={reduceMotion}
                  onToggleState={onToggleState}
                  onOpenRequest={onOpenRequest}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </div>
  );
}
