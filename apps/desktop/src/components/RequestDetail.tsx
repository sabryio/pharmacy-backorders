import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  Flag,
  Mail,
  Package,
  Phone,
  Pill,
  User,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../lib/cn";
import {
  formatDay,
  formatFullDate,
  formatTime,
  isOverdue,
  relativeTime,
} from "../lib/format";
import {
  BACKORDER_STATE_META,
  NEXT_STEP,
  REQUEST_STATUS_META,
  STATUS_FLOW,
} from "../lib/status";
import type {
  Backorder,
  Customer,
  SpecialRequest,
  Supplier,
} from "../lib/types";
import { Button, cardVariants, Notice, StatusBadge } from "./ui";

interface RequestDetailProps {
  request: SpecialRequest;
  customer: Customer | undefined;
  supplier: Supplier | undefined;
  suppliers: Supplier[];
  backorders: Backorder[];
  onAdvance: (id: string) => void;
  onCancel: (id: string) => void;
}

function supplierName(suppliers: Supplier[], id: string): string {
  return suppliers.find((item) => item.id === id)?.name ?? "Unknown supplier";
}

const INFO_CARD =
  "rounded-card border border-line-card bg-surface-subtle p-3.5 dark:border-line-card-dark dark:bg-surface-subtle-dark";

const INFO_LABEL =
  "text-[11px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark";

function RequestBadges({
  request,
  overdue,
}: {
  request: SpecialRequest;
  overdue: boolean;
}) {
  const statusMeta = REQUEST_STATUS_META[request.status];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] font-medium tracking-wide text-ink-tertiary dark:text-ink-tertiary-dark">
        {request.id}
      </span>
      <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
      {request.priority === "urgent" ? (
        <StatusBadge
          tone="danger"
          dot={false}
          icon={<Flag className="size-3" aria-hidden="true" />}
        >
          Urgent
        </StatusBadge>
      ) : null}
      {overdue ? (
        <StatusBadge
          tone="danger"
          dot={false}
          icon={<AlertTriangle className="size-3" aria-hidden="true" />}
        >
          Overdue
        </StatusBadge>
      ) : null}
    </div>
  );
}

function RequestActions({
  request,
  onAdvance,
  onCancel,
}: {
  request: SpecialRequest;
  onAdvance: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const nextStep = NEXT_STEP[request.status];
  const canCancel =
    STATUS_FLOW.includes(request.status) && request.status !== "ready";
  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2">
      {nextStep ? (
        <Button variant="primary" onClick={() => onAdvance(request.id)}>
          {nextStep.label}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
      {canCancel ? (
        <Button variant="danger" onClick={() => onCancel(request.id)}>
          <Ban className="size-4" aria-hidden="true" />
          Cancel
        </Button>
      ) : null}
    </div>
  );
}

function RequestHeader({
  request,
  overdue,
  onAdvance,
  onCancel,
}: {
  request: SpecialRequest;
  overdue: boolean;
  onAdvance: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-panel bg-accent-tint text-accent-text dark:bg-accent-tint-dark dark:text-accent-text-dark"
          aria-hidden="true"
        >
          <Pill className="size-5" />
        </span>
        <div className="min-w-0">
          <RequestBadges request={request} overdue={overdue} />
          <h2 className="mt-1.5 font-display text-[20px] leading-tight font-semibold tracking-tight text-ink dark:text-ink-dark">
            {request.medicine}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-ink-secondary dark:text-ink-secondary-dark">
            {request.strength} · {request.form} · Quantity {request.quantity}
          </p>
        </div>
      </div>
      <RequestActions
        request={request}
        onAdvance={onAdvance}
        onCancel={onCancel}
      />
    </div>
  );
}

type StepState = "reached" | "current" | "upcoming";

const STEP_BAR: Record<StepState, string> = {
  reached: "bg-accent dark:bg-accent-dark",
  current: "bg-accent dark:bg-accent-dark",
  upcoming: "bg-surface-subtle-pressed dark:bg-surface-subtle-pressed-dark",
};

const STEP_LABEL: Record<StepState, string> = {
  reached: "text-ink-secondary dark:text-ink-secondary-dark",
  current: "text-accent-text dark:text-accent-text-dark",
  upcoming: "text-ink-tertiary dark:text-ink-tertiary-dark",
};

function progressState(
  index: number,
  activeIndex: number,
  collected: boolean,
): StepState {
  if (index > activeIndex) return "upcoming";
  if (index < activeIndex) return "reached";
  return collected ? "reached" : "current";
}

function ProgressStep({ label, state }: { label: string; state: StepState }) {
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <span
        className={cn(
          "h-1.5 rounded-full transition-colors duration-200",
          STEP_BAR[state],
        )}
        aria-hidden="true"
      />
      <span
        className={cn(
          "truncate text-[10.5px] font-semibold",
          STEP_LABEL[state],
        )}
      >
        {label}
      </span>
    </li>
  );
}

function activeStepIndex(
  isCancelled: boolean,
  isCollected: boolean,
  currentIndex: number,
): number {
  if (isCancelled) return -1;
  if (isCollected) return STATUS_FLOW.length - 1;
  return currentIndex;
}

function followUpName(supplier: Supplier | undefined): string {
  return supplier?.name ?? "the supplier";
}

function ProgressSummary({
  isCollected,
  request,
}: {
  isCollected: boolean;
  request: SpecialRequest;
}) {
  if (isCollected) {
    return (
      <span className="text-[11.5px] font-semibold text-success dark:text-success-dark">
        Handed to customer
      </span>
    );
  }
  return (
    <span className="text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
      Expected {formatDay(request.expectedAt)}
    </span>
  );
}

function OverdueNote({
  overdue,
  supplierName,
}: {
  overdue: boolean;
  supplierName: string;
}) {
  if (!overdue) return null;
  return (
    <p className="mt-3 flex items-center gap-1.5 text-[11.5px] font-medium text-danger dark:text-danger-dark">
      <AlertTriangle className="size-3.5" aria-hidden="true" />
      Past the expected date. Follow up with {supplierName} today.
    </p>
  );
}

function OrderProgress({
  request,
  supplier,
  overdue,
  isCollected,
  isCancelled,
  currentIndex,
}: {
  request: SpecialRequest;
  supplier: Supplier | undefined;
  overdue: boolean;
  isCollected: boolean;
  isCancelled: boolean;
  currentIndex: number;
}) {
  const activeIndex = activeStepIndex(isCancelled, isCollected, currentIndex);
  return (
    <div className={cn(cardVariants({ tone: "strong" }), "p-4")}>
      <div className="flex items-center justify-between gap-3">
        <p className={INFO_LABEL}>Order progress</p>
        <ProgressSummary isCollected={isCollected} request={request} />
      </div>
      <ol className="mt-3 grid grid-cols-5 gap-1.5">
        {STATUS_FLOW.map((step, index) => (
          <ProgressStep
            key={step}
            label={REQUEST_STATUS_META[step].short}
            state={progressState(index, activeIndex, isCollected)}
          />
        ))}
      </ol>
      <OverdueNote overdue={overdue} supplierName={followUpName(supplier)} />
    </div>
  );
}

function InfoCardHeader({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 text-ink-tertiary dark:text-ink-tertiary-dark">
      <Icon className="size-3.5" aria-hidden="true" />
      <p className={INFO_LABEL}>{label}</p>
    </div>
  );
}

function CustomerCard({ customer }: { customer: Customer | undefined }) {
  return (
    <section className={INFO_CARD} aria-label="Customer">
      <InfoCardHeader icon={User} label="Customer" />
      <p className="mt-2 text-[13.5px] font-semibold text-ink dark:text-ink-dark">
        {customer?.name ?? "Unknown customer"}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
        <Phone
          className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
          aria-hidden="true"
        />
        <span className="tabular-nums">
          {customer?.phone || "No phone number"}
        </span>
      </p>
      {customer?.address ? (
        <p className="mt-1 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
          {customer.address}
        </p>
      ) : null}
    </section>
  );
}

function RequestFactsCard({
  request,
  overdue,
}: {
  request: SpecialRequest;
  overdue: boolean;
}) {
  return (
    <section className={INFO_CARD} aria-label="Request details">
      <InfoCardHeader icon={Package} label="Request" />
      <dl className="mt-2 flex flex-col gap-1.5 text-[12px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-tertiary dark:text-ink-tertiary-dark">
            Requested
          </dt>
          <dd className="text-right font-medium text-ink-secondary dark:text-ink-secondary-dark">
            {formatFullDate(request.requestedAt)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-tertiary dark:text-ink-tertiary-dark">
            Expected
          </dt>
          <dd
            className={cn(
              "text-right font-medium",
              overdue
                ? "text-danger dark:text-danger-dark"
                : "text-ink-secondary dark:text-ink-secondary-dark",
            )}
          >
            {formatFullDate(request.expectedAt)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-tertiary dark:text-ink-tertiary-dark">
            Priority
          </dt>
          <dd className="text-right font-medium text-ink-secondary dark:text-ink-secondary-dark">
            {request.priority === "urgent" ? "Urgent" : "Routine"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function supplierDisplayName(supplier: Supplier | undefined): string {
  return supplier?.name ?? "Not assigned";
}

function leadTimeLabel(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"} lead time`;
}

function SupplierDetails({ supplier }: { supplier: Supplier }) {
  return (
    <>
      <p className="mt-1 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
        {supplier.contactName} · {leadTimeLabel(supplier.leadTimeDays)}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
        <Phone
          className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
          aria-hidden="true"
        />
        <span className="tabular-nums">{supplier.phone}</span>
      </p>
      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
        <Mail
          className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
          aria-hidden="true"
        />
        <span className="truncate text-[11.5px]" title={supplier.email}>
          {supplier.email}
        </span>
      </p>
    </>
  );
}

function SupplierCard({ supplier }: { supplier: Supplier | undefined }) {
  return (
    <section className={INFO_CARD} aria-label="Supplier">
      <InfoCardHeader icon={Building2} label="Supplier" />
      <p className="mt-2 text-[13.5px] font-semibold text-ink dark:text-ink-dark">
        {supplierDisplayName(supplier)}
      </p>
      {supplier ? <SupplierDetails supplier={supplier} /> : null}
    </section>
  );
}

function NotesSection({ notes }: { notes: string }) {
  return (
    <section className={INFO_CARD} aria-label="Counter notes">
      <p className={INFO_LABEL}>Counter notes</p>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
        {notes}
      </p>
    </section>
  );
}

function BackorderNotice({
  backorder,
  suppliers,
}: {
  backorder: Backorder;
  suppliers: Supplier[];
}) {
  const meta = BACKORDER_STATE_META[backorder.state];
  return (
    <Notice
      tone={backorder.state === "active" ? "warning" : "success"}
      icon={<Package className="size-4" />}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-ink dark:text-ink-dark">
            Linked backorder {backorder.id}
          </p>
          <p className="mt-0.5">
            {backorder.medicine} {backorder.strength} from{" "}
            {supplierName(suppliers, backorder.supplierId)}. {meta.label}.
            {backorder.expectedAt
              ? ` Expected release ${formatDay(backorder.expectedAt)}.`
              : ""}
          </p>
        </div>
        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
      </div>
    </Notice>
  );
}

function ActivityItem({
  entry,
  last,
}: {
  entry: SpecialRequest["activity"][number];
  last: boolean;
}) {
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {last ? null : (
        <span
          className="absolute top-4 -bottom-1 left-[3.5px] w-px bg-line-card dark:bg-line-card-dark"
          aria-hidden="true"
        />
      )}
      <span
        className="relative mt-1.5 size-2 shrink-0 rounded-full bg-accent ring-4 ring-accent-tint dark:bg-accent-dark dark:ring-accent-tint-dark"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-[12.5px] font-semibold text-ink dark:text-ink-dark">
            {entry.title}
          </p>
          <p
            className="text-[11px] text-ink-tertiary dark:text-ink-tertiary-dark"
            title={new Date(entry.at).toLocaleString("en-GB")}
          >
            {relativeTime(entry.at)}
          </p>
        </div>
        {entry.detail ? (
          <p className="mt-0.5 text-[12px] leading-[1.45] text-ink-secondary dark:text-ink-secondary-dark">
            {entry.detail}
          </p>
        ) : null}
        <p className="mt-0.5 text-[11px] text-ink-tertiary dark:text-ink-tertiary-dark">
          {entry.actor} · {formatTime(entry.at)}
        </p>
      </div>
    </li>
  );
}

function ActivityTimeline({
  activity,
}: {
  activity: SpecialRequest["activity"];
}) {
  return (
    <section aria-label="Activity">
      <h3 className="text-[11px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
        Activity
      </h3>
      <ol className="mt-3 flex flex-col">
        {activity.map((entry, index) => (
          <ActivityItem
            key={entry.id}
            entry={entry}
            last={index === activity.length - 1}
          />
        ))}
      </ol>
    </section>
  );
}

export function RequestDetail({
  request,
  customer,
  supplier,
  suppliers,
  backorders,
  onAdvance,
  onCancel,
}: RequestDetailProps) {
  const overdue = isOverdue(request);
  const isCollected = request.status === "collected";
  const isCancelled = request.status === "cancelled";
  const linkedBackorders = backorders.filter((backorder) =>
    backorder.affectedRequestIds.includes(request.id),
  );
  const activity = [...request.activity].sort(
    (left, right) => new Date(right.at).getTime() - new Date(left.at).getTime(),
  );
  const currentIndex = STATUS_FLOW.indexOf(
    isCollected ? "ready" : request.status,
  );

  return (
    <div className="flex flex-col gap-5 p-5">
      <RequestHeader
        request={request}
        overdue={overdue}
        onAdvance={onAdvance}
        onCancel={onCancel}
      />

      {isCancelled ? (
        <Notice tone="neutral" icon={<Ban className="size-4" />}>
          This request was cancelled and is kept for reference. No further
          actions are needed.
        </Notice>
      ) : (
        <OrderProgress
          request={request}
          supplier={supplier}
          overdue={overdue}
          isCollected={isCollected}
          isCancelled={isCancelled}
          currentIndex={currentIndex}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <CustomerCard customer={customer} />
        <RequestFactsCard request={request} overdue={overdue} />
        <SupplierCard supplier={supplier} />
      </div>

      {request.notes ? <NotesSection notes={request.notes} /> : null}

      {linkedBackorders.map((backorder) => (
        <BackorderNotice
          key={backorder.id}
          backorder={backorder}
          suppliers={suppliers}
        />
      ))}

      <ActivityTimeline activity={activity} />
    </div>
  );
}
