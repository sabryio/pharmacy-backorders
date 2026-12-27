import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ToastState, ToastTone } from "../hooks/useToast";
import { cn } from "../lib/cn";

const TOAST_TONE: Record<
  ToastTone,
  {
    role: "alert" | "status";
    live: "assertive" | "polite";
    border: string;
  }
> = {
  danger: {
    role: "alert",
    live: "assertive",
    border: "border-danger-line dark:border-danger-line-dark",
  },
  success: {
    role: "status",
    live: "polite",
    border: "border-line-card dark:border-line-card-dark",
  },
};

export function WorkspaceToast({ toast }: { toast: ToastState | null }) {
  return (
    <AnimatePresence>
      {toast ? (
        <motion.div
          key={toast.id}
          role={TOAST_TONE[toast.tone].role}
          aria-live={TOAST_TONE[toast.tone].live}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className={cn(
            "fixed right-5 bottom-5 z-60 flex max-w-[min(360px,calc(100vw-40px))] items-center gap-2.5 rounded-panel border bg-surface-flyout px-3.5 py-2.5 text-[12.5px] font-medium text-ink shadow-flyout dark:bg-surface-flyout-dark dark:text-ink-dark dark:shadow-flyout-dark",
            TOAST_TONE[toast.tone].border,
          )}
        >
          {toast.tone === "danger" ? (
            <AlertCircle
              className="size-4 shrink-0 text-danger dark:text-danger-dark"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="size-4 shrink-0 text-success dark:text-success-dark"
              aria-hidden="true"
            />
          )}
          <span className="min-w-0">{toast.message}</span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
