import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Menu,
  MenuContent,
  MenuContextTrigger,
} from "@ui-sdk/react/menu";
import { AlertTriangle, ClipboardList, Plus, Search } from "lucide-react";
import { SHELL_COPY } from "../commands/catalog";
import { useMenuOpenReporter } from "../commands/menu-open";
import { resolveCommands } from "../commands/resolver";
import { useCommandShell } from "../commands/shell-context";
import type { CommandId } from "../commands/types";
import { cn, focusVisual, scrollArea } from "../lib/cn";
import { formatDay, isOverdue } from "../lib/format";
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
} from "../lib/types";
import { CommandMenuItem } from "./CommandMenuItem";
import { FilterChips } from "./FilterChips";
import { PageHeader } from "./PageHeader";
import { RequestDetail } from "./RequestDetail";
import { SearchField } from "./SearchField";
import {
  Button,
  cardVariants,
  EmptyState,
  menuContentVariants,
  StatusBadge,
} from "./ui";

type FilterId = "all" | "active" | "waiting" | "ready" | "closed";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "waiting", label: "Waiting" },
  { id: "ready", label: "Ready" },
  { id: "closed", label: "Closed" },
];

const FILTER_TESTS: Record<FilterId, (request: SpecialRequest) => boolean> = {
  all: () => true,
  active: (request) => isActiveStatus(request.status),
  waiting: (request) => WAITING_STATUSES.includes(request.status),
  ready: (request) => request.status === "ready",
  closed: (request) =>
    request.status === "collected" || request.status === "cancelled",
};

function supplierName(suppliers: Supplier[], id: string): string {
  return suppliers.find((supplier) => supplier.id === id)?.name ?? "";
}

function resolveCustomer(
  customers: Customer[],
  id: string,
): Customer | undefined {
  return customers.find((customer) => customer.id === id);
}

function matchesQuery(
  request: SpecialRequest,
  customers: Customer[],
  suppliers: Supplier[],
  needle: string,
): boolean {
  if (!needle) return true;
  const customer = resolveCustomer(customers, request.customerId);
  const haystack = [
    request.id,
    request.medicine,
    request.strength,
    request.form,
    customer?.name ?? "",
    customer?.phone ?? "",
    request.notes,
    supplierName(suppliers, request.supplierId),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

function countFor(requests: SpecialRequest[], filter: FilterId): number {
  return requests.filter(FILTER_TESTS[filter]).length;
}

function activeRank(request: SpecialRequest): number {
  return isActiveStatus(request.status) ? 0 : 1;
}

function overdueRank(request: SpecialRequest): number {
  return isOverdue(request) ? 0 : 1;
}

function newestFirst(left: SpecialRequest, right: SpecialRequest): number {
  return (
    new Date(right.requestedAt).getTime() - new Date(left.requestedAt).getTime()
  );
}

function listOrder(left: SpecialRequest, right: SpecialRequest): number {
  const activeOrder = activeRank(left) - activeRank(right);
  if (activeOrder !== 0) return activeOrder;
  const overdueOrder = overdueRank(left) - overdueRank(right);
  if (overdueOrder !== 0) return overdueOrder;
  return byPriorityThenExpected(left, right) || newestFirst(left, right);
}

function findSelection(
  requests: SpecialRequest[],
  suppliers: Supplier[],
  selectedId: string | null,
) {
  const selected =
    requests.find((request) => request.id === selectedId) ?? null;
  if (!selected) return { selected: null, supplier: undefined };
  const supplier = suppliers.find((item) => item.id === selected.supplierId);
  return { selected, supplier };
}

const ROW_CLASS = cn(
  "relative flex w-full cursor-pointer flex-col gap-1 rounded-nav border px-3 py-2.5 text-left transition-colors duration-150",
  focusVisual,
);

const ROW_SELECTED =
  "border-accent-line bg-accent-tint dark:border-accent-line-dark dark:bg-accent-tint-dark";

const ROW_IDLE =
  "border-transparent hover:bg-surface-subtle-hover dark:hover:bg-surface-subtle-hover-dark";

function SelectedMark() {
  return (
    <span
      className="absolute top-1/2 left-0 h-6 w-0.75 -translate-y-1/2 rounded-full bg-accent dark:bg-accent-dark"
      aria-hidden="true"
    />
  );
}

function RowTime({
  request,
  overdue,
}: {
  request: SpecialRequest;
  overdue: boolean;
}) {
  return (
    <span
      className={cn(
        "flex items-center gap-1 font-medium",
        overdue
          ? "text-danger dark:text-danger-dark"
          : "text-ink-tertiary dark:text-ink-tertiary-dark",
      )}
    >
      {overdue ? <AlertTriangle className="size-3" aria-hidden="true" /> : null}
      {overdue
        ? `Overdue · ${formatDay(request.expectedAt)}`
        : `Expected ${formatDay(request.expectedAt)}`}
    </span>
  );
}

function RequestListRow({
  request,
  customer,
  selected,
  onSelect,
}: {
  request: SpecialRequest;
  customer: Customer | undefined;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const meta = REQUEST_STATUS_META[request.status];
  const overdue = isOverdue(request);
  const { runtime } = useCommandShell();
  const reportMenuOpen = useMenuOpenReporter();
  const commands = useMemo(
    () =>
      resolveCommands(runtime, "request-context", {
        kind: "request",
        id: request.id,
      }),
    [request.id, runtime],
  );
  const commandsById = useMemo(
    () => new Map(commands.map((command) => [command.id, command])),
    [commands],
  );

  function runCommand(value: string) {
    const command = commandsById.get(value as CommandId);
    if (command?.enabled) command.run();
  }

  return (
    <Menu onOpenChange={reportMenuOpen} onAction={runCommand}>
      <MenuContextTrigger
        payload={request.id}
        render={(triggerProps) => (
          <motion.button
            {...triggerProps}
            type="button"
            layout="position"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            data-selected={selected}
            aria-pressed={selected}
            aria-haspopup="menu"
            onClick={() => onSelect(request.id)}
            className={cn(ROW_CLASS, selected ? ROW_SELECTED : ROW_IDLE)}
          >
            {selected ? <SelectedMark /> : null}
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-[14px] font-semibold text-ink dark:text-ink-dark">
                {request.medicine}{" "}
                <span className="font-normal text-ink-secondary dark:text-ink-secondary-dark">
                  {request.strength}
                </span>
              </p>
              <StatusBadge tone={meta.tone}>{meta.short}</StatusBadge>
            </div>
            <p className="truncate text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
              {request.form} · Qty {request.quantity} ·{" "}
              {customer?.name ?? "Unknown customer"}
            </p>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-mono text-ink-tertiary dark:text-ink-tertiary-dark">
                {request.id}
              </span>
              <RowTime request={request} overdue={overdue} />
            </div>
          </motion.button>
        )}
      />
      <MenuContent
        aria-label={SHELL_COPY.requestContextMenu}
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

interface RequestsViewProps {
  customers: Customer[];
  suppliers: Supplier[];
  requests: SpecialRequest[];
  backorders: Backorder[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onAdvance: (id: string) => void;
  onCancel: (id: string) => void;
}

export function RequestsView({
  customers,
  suppliers,
  requests,
  backorders,
  selectedId,
  onSelect,
  onNew,
  onAdvance,
  onCancel,
}: RequestsViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");

  const counts = useMemo(
    () => ({
      all: requests.length,
      active: countFor(requests, "active"),
      waiting: countFor(requests, "waiting"),
      ready: countFor(requests, "ready"),
      closed: countFor(requests, "closed"),
    }),
    [requests],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return requests
      .filter(FILTER_TESTS[filter])
      .filter((request) => matchesQuery(request, customers, suppliers, needle))
      .sort(listOrder);
  }, [customers, filter, query, requests, suppliers]);

  const { selected, supplier: selectedSupplier } = findSelection(
    requests,
    suppliers,
    selectedId,
  );

  const selectedCustomer = selected
    ? resolveCustomer(customers, selected.customerId)
    : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Special orders"
        subtitle="Customer requests for items we do not keep on the shelf."
      >
        <Button variant="primary" onClick={onNew}>
          <Plus className="size-4" aria-hidden="true" />
          New special order
        </Button>
      </PageHeader>

      <div className="flex min-h-0 flex-1 gap-4">
        <section
          className={cn(
            cardVariants(),
            "flex w-[320px] shrink-0 flex-col overflow-hidden xl:w-92",
          )}
          aria-label="Special order list"
        >
          <div className="flex flex-col gap-2.5 border-b border-line-card p-3 dark:border-line-card-dark">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search medicine, customer, or reference"
              label="Search special orders"
            />
            <FilterChips
              items={FILTERS}
              counts={counts}
              selected={filter}
              onSelect={setFilter}
            />
          </div>

          <div className={cn("min-h-0 flex-1 p-2", scrollArea)}>
            {visible.length === 0 ? (
              <EmptyState
                icon={<Search className="size-5" />}
                title="No requests match"
                body="Try a medicine, customer name, or reference number, or clear the filters."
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
            ) : (
              <div className="flex flex-col gap-1">
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((request) => (
                    <RequestListRow
                      key={request.id}
                      request={request}
                      customer={resolveCustomer(customers, request.customerId)}
                      selected={request.id === selectedId}
                      onSelect={onSelect}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </section>

        <section
          className={cn(cardVariants(), "min-w-0 flex-1 overflow-hidden")}
          aria-label="Special order details"
        >
          <div className={cn("h-full", scrollArea)}>
            {selected ? (
              <motion.div
                key={selected.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                <RequestDetail
                  request={selected}
                  customer={selectedCustomer}
                  supplier={selectedSupplier}
                  suppliers={suppliers}
                  backorders={backorders}
                  onAdvance={onAdvance}
                  onCancel={onCancel}
                />
              </motion.div>
            ) : (
              <EmptyState
                className="h-full"
                icon={<ClipboardList className="size-5" />}
                title="Select a special order"
                body="Choose a request from the list to see supplier progress, customer details, and the activity trail."
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
