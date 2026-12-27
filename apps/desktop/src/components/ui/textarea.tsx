import { cva } from "class-variance-authority";
import { controlBase } from "./control";

export const textareaVariants = cva(controlBase, {
  variants: {
    size: {
      md: "min-h-24 resize-y py-2",
    },
  },
  defaultVariants: {
    size: "md",
  },
});
