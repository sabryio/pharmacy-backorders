import { cva } from "class-variance-authority";

export const cardVariants = cva(
  "border shadow-card dark:border-line-card-dark dark:shadow-card-dark",
  {
    variants: {
      tone: {
        glass:
          "rounded-card border-line-card bg-surface-card backdrop-blur-[22px] backdrop-saturate-[140%] dark:bg-surface-card-dark",
        strong:
          "rounded-panel border-line-card bg-surface-card-strong dark:bg-surface-card-strong-dark",
      },
    },
    defaultVariants: {
      tone: "glass",
    },
  },
);
