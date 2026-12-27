import { cva } from "class-variance-authority";

export const tooltipVariants = cva(
  "z-[130] rounded-md bg-[#2b2b2b] px-2 py-1 text-[11px] leading-[1.35] font-medium text-white shadow-flyout transition-[opacity,transform] duration-100 [transform-origin:var(--transform-origin)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none dark:bg-[#e9edf5] dark:text-[#15181e]",
);
