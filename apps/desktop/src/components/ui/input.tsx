import { cva } from "class-variance-authority";
import { controlBase } from "./control";

export const inputVariants = cva(controlBase, {
  variants: {
    size: {
      md: "h-8",
      lg: "h-9",
    },
  },
  defaultVariants: {
    size: "md",
  },
});
