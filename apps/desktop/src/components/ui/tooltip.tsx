import { cva } from "class-variance-authority";

export const tooltipVariants = cva(
  "z-[130] rounded-[4px] border border-tooltip-line bg-tooltip-bg px-2 py-1 text-[12px] leading-[1.35] font-medium text-tooltip-fg shadow-flyout transition-[opacity,transform] duration-100 [transform-origin:var(--transform-origin)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none dark:border-tooltip-line-dark dark:bg-tooltip-bg-dark dark:text-tooltip-fg-dark",
);
