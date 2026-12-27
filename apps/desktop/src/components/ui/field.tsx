import { cva } from "class-variance-authority";

export const fieldLabelVariants = cva(
  "mb-1.5 block text-[12px] font-semibold text-ink-secondary dark:text-ink-secondary-dark",
);

export const fieldErrorVariants = cva(
  "mt-1 text-[11.5px] font-medium text-danger dark:text-danger-dark",
);

export const fieldDescriptionVariants = cva(
  "mt-1 text-[11px] text-ink-tertiary dark:text-ink-tertiary-dark",
);
