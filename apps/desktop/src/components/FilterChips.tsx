import { cva } from "class-variance-authority";

const filterChipVariants = cva(
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus dark:focus-visible:outline-focus-dark",
  {
    variants: {
      size: {
        sm: "h-6 px-2.5 text-[11px]",
        md: "h-7 px-3 text-[11.5px]",
      },
      state: {
        selected:
          "border-accent-line bg-accent-tint text-accent-text dark:border-accent-line-dark dark:bg-accent-tint-dark dark:text-accent-text-dark",
        idle: "border-line-control bg-surface-control text-ink-secondary hover:bg-surface-card-strong dark:border-line-control-dark dark:bg-surface-control-dark dark:text-ink-secondary-dark dark:hover:bg-surface-subtle-hover-dark",
      },
    },
    defaultVariants: {
      size: "sm",
      state: "idle",
    },
  },
);

interface FilterChipsProps<Id extends string> {
  items: { id: Id; label: string }[];
  counts: Record<Id, number>;
  selected: Id;
  onSelect: (id: Id) => void;
  size?: "sm" | "md";
}

export function FilterChips<Id extends string>({
  items,
  counts,
  selected,
  onSelect,
  size = "sm",
}: FilterChipsProps<Id>) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => {
        const state = selected === item.id ? "selected" : "idle";
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected === item.id}
            onClick={() => onSelect(item.id)}
            className={filterChipVariants({ size, state })}
          >
            {item.label}
            <span className="font-medium tabular-nums opacity-70">
              {counts[item.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
