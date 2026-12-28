import { cva } from "class-variance-authority";

export const fieldLabelVariants = cva(
  "mb-1.5 block text-[14px] font-semibold text-ink-secondary dark:text-ink-secondary-dark",
);

export const fieldErrorVariants = cva(
  "mt-1 text-[12px] font-medium text-danger dark:text-danger-dark",
);

export const fieldDescriptionVariants = cva(
  "mt-1 text-[12px] text-ink-tertiary dark:text-ink-tertiary-dark",
);
