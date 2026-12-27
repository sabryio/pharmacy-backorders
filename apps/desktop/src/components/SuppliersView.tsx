import {
  Clock,
  ClipboardList,
  Mail,
  Package,
  Phone,
  User,
} from "lucide-react";
import { cn, scrollArea } from "../lib/cn";
import { initials } from "../lib/format";
import { isActiveStatus } from "../lib/status";
import type { Backorder, SpecialRequest, Supplier } from "../lib/types";
import { PageHeader } from "./PageHeader";
import { cardVariants, StatusBadge } from "./ui";

interface SuppliersViewProps {
  suppliers: Supplier[];
  requests: SpecialRequest[];
  backorders: Backorder[];
}

const STAT_BOX =
  "flex flex-col gap-1 rounded-card border border-line-card bg-surface-subtle p-3 dark:border-line-card-dark dark:bg-surface-subtle-dark";

const INFO_LABEL =
  "text-[10.5px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark";

export function SuppliersView({
  suppliers,
  requests,
  backorders,
}: SuppliersViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Suppliers"
        subtitle="Wholesale partners, lead times, and the orders waiting with them."
      />

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto pr-0.5",
          scrollArea,
        )}
      >
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {suppliers.map((supplier) => {
            const openOrders = requests.filter(
              (request) =>
                request.supplierId === supplier.id &&
                isActiveStatus(request.status),
            ).length;
            const activeShortages = backorders.filter(
              (backorder) =>
                backorder.supplierId === supplier.id &&
                backorder.state === "active",
            ).length;
            return (
              <article
                key={supplier.id}
                className={cn(cardVariants(), "flex flex-col gap-4 p-4")}
              >
                <div className="flex items-start gap-3">
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-panel bg-accent font-display text-[15px] font-semibold text-on-accent shadow-card dark:bg-accent-dark dark:text-on-accent-dark"
                    aria-hidden="true"
                  >
                    {initials(supplier.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-[15px] font-semibold text-ink dark:text-ink-dark">
                      {supplier.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                      <User
                        className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
                        aria-hidden="true"
                      />
                      {supplier.contactName}
                    </p>
                  </div>
                  <StatusBadge
                    tone="info"
                    dot={false}
                    icon={<Clock className="size-3" aria-hidden="true" />}
                  >
                    {supplier.leadTimeDays}{" "}
                    {supplier.leadTimeDays === 1 ? "day" : "days"} lead time
                  </StatusBadge>
                </div>

                <div className="flex flex-col gap-2 rounded-card border border-line-card bg-surface-subtle p-3 dark:border-line-card-dark dark:bg-surface-subtle-dark">
                  <p className="flex items-center gap-2 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                    <Phone
                      className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">{supplier.phone}</span>
                  </p>
                  <p className="flex items-center gap-2 text-[12px] text-ink-secondary dark:text-ink-secondary-dark">
                    <Mail
                      className="size-3.5 shrink-0 text-ink-tertiary dark:text-ink-tertiary-dark"
                      aria-hidden="true"
                    />
                    <span className="break-all">{supplier.email}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className={STAT_BOX}>
                    <p className="flex items-center gap-1.5 text-accent-text dark:text-accent-text-dark">
                      <ClipboardList
                        className="size-3.5"
                        aria-hidden="true"
                      />
                      <span className={INFO_LABEL}>Open orders</span>
                    </p>
                    <p className="font-display text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                      {openOrders}
                    </p>
                  </div>
                  <div className={STAT_BOX}>
                    <p
                      className={cn(
                        "flex items-center gap-1.5",
                        activeShortages > 0
                          ? "text-warning dark:text-warning-dark"
                          : "text-ink-tertiary dark:text-ink-tertiary-dark",
                      )}
                    >
                      <Package className="size-3.5" aria-hidden="true" />
                      <span className={INFO_LABEL}>Active shortages</span>
                    </p>
                    <p className="font-display text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                      {activeShortages}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
