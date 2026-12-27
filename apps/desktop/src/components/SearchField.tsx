import { Search, X } from "lucide-react";
import { Input } from "@ui-sdk/react/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import { cn } from "../lib/cn";
import { inputVariants, tooltipVariants } from "./ui";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: SearchFieldProps) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 z-1 size-4 -translate-y-1/2 text-ink-tertiary dark:text-ink-tertiary-dark"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        onValueChange={onChange}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        className={cn(inputVariants({ size: "lg" }), "pr-9 pl-9")}
      />
      {value ? (
        <Tooltip>
          <TooltipTrigger
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => onChange("")}
            className="absolute top-1/2 right-1 z-2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-tertiary transition-colors duration-150 hover:bg-surface-subtle-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus dark:text-ink-tertiary-dark dark:hover:bg-surface-subtle-hover-dark dark:hover:text-ink-dark dark:focus-visible:outline-focus-dark"
          >
            <X className="size-3.5" aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            sideOffset={6}
            className={tooltipVariants()}
          >
            Clear search
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
