import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  Moon,
  RotateCcw,
  Sun,
} from "lucide-react";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import type { WorkspaceRealtimeStatus } from "../hooks/useWorkspaceRealtime";
import { useAppVersion } from "../hooks/useAppVersion";
import type { UpdateClient } from "../hooks/useAppUpdate";
import { cn, scrollArea } from "../lib/cn";
import type { Theme } from "../lib/types";
import { AppUpdatePanel } from "./AppUpdatePanel";
import { PageHeader } from "./PageHeader";
import {
  Button,
  cardVariants,
  dialogBackdropVariants,
  dialogContentVariants,
  StatusBadge,
} from "./ui";

const THEME_PREVIEW_TOKENS: Record<
  Theme,
  {
    frame: string;
    titlebar: string;
    accent: string;
    muted: string;
    sidebar: string;
    activeItem: string;
    idleItem: string;
    heading: string;
    card: string;
  }
> = {
  light: {
    frame: "border-line-card bg-surface",
    titlebar: "border-titlebar-line bg-titlebar",
    accent: "bg-accent",
    muted: "bg-ink-tertiary",
    sidebar: "border-line-card bg-surface-sidebar",
    activeItem: "bg-accent-tint-strong",
    idleItem: "bg-surface-subtle-hover",
    heading: "bg-ink",
    card: "border-line-card bg-surface-card",
  },
  dark: {
    frame: "border-line-card-dark bg-surface-dark",
    titlebar: "border-titlebar-line-dark bg-titlebar-dark",
    accent: "bg-accent-dark",
    muted: "bg-ink-tertiary-dark",
    sidebar: "border-line-card-dark bg-surface-sidebar-dark",
    activeItem: "bg-accent-tint-strong-dark",
    idleItem: "bg-surface-subtle-hover-dark",
    heading: "bg-ink-dark",
    card: "border-line-card-dark bg-surface-card-dark",
  },
};

function ThemePreview({ mode }: { mode: Theme }) {
  const tokens = THEME_PREVIEW_TOKENS[mode];
  return (
    <span
      className={cn(
        "block h-22 overflow-hidden rounded-card border",
        tokens.frame,
      )}
      aria-hidden="true"
    >
      <span
        className={cn(
          "flex h-4 items-center gap-1 border-b px-1.5",
          tokens.titlebar,
        )}
      >
        <span
          className={cn("size-1.5 rounded-xs", tokens.accent)}
        />
        <span
          className={cn("h-1 w-8 rounded-full", tokens.muted)}
        />
        <span className="ml-auto flex items-center gap-0.5">
          <span className={cn("h-1 w-2 rounded-full", tokens.muted)} />
          <span className={cn("h-1 w-2 rounded-full", tokens.muted)} />
        </span>
      </span>
      <span className="flex h-18">
        <span
          className={cn(
            "flex w-9 flex-col gap-1 border-r p-1.5",
            tokens.sidebar,
          )}
        >
          <span
            className={cn("h-1.5 w-full rounded-full", tokens.activeItem)}
          />
          <span
            className={cn("h-1 w-4/5 rounded-full", tokens.idleItem)}
          />
          <span
            className={cn("h-1 w-3/5 rounded-full", tokens.idleItem)}
          />
        </span>
        <span className="flex flex-1 flex-col gap-1.5 p-2">
          <span
            className={cn("h-1.5 w-14 rounded-full", tokens.heading)}
          />
          <span className="flex flex-1 gap-1.5">
            <span
              className={cn("flex-1 rounded-sm border", tokens.card)}
            />
            <span
              className={cn("flex flex-1 rounded-sm border", tokens.card)}
            />
          </span>
        </span>
      </span>
    </span>
  );
}

interface SettingsViewProps {
  theme: Theme;
  realtimeStatus: WorkspaceRealtimeStatus;
  onSetTheme: (theme: Theme) => void;
  requestCount: number;
  backorderCount: number;
  onResetData: () => Promise<boolean>;
  updateClient?: UpdateClient;
  versionReader?: () => Promise<string>;
}

const SECTION_LABEL =
  "text-[11px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark";

const REALTIME_BADGE: Record<
  WorkspaceRealtimeStatus,
  { label: string; tone: "neutral" | "info" | "success" | "danger" }
> = {
  connecting: { label: "Connecting", tone: "neutral" },
  live: { label: "Live", tone: "success" },
  error: { label: "Unavailable", tone: "danger" },
};

export function SettingsView({
  theme,
  realtimeStatus,
  onSetTheme,
  requestCount,
  backorderCount,
  onResetData,
  updateClient,
  versionReader,
}: SettingsViewProps) {
  const appVersion = useAppVersion(versionReader);
  const realtimeBadge = REALTIME_BADGE[realtimeStatus];
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleResetOpenChange = (next: boolean) => {
    if (!next && resetting) return;
    setResetOpen(next);
  };

  const confirmReset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      const restored = await onResetData();
      if (restored) setResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  const themeOptions: {
    id: Theme;
    label: string;
    description: string;
    icon: typeof Sun;
  }[] = [
    {
      id: "light",
      label: "Light",
      description: "Bright Mica canvas with deep ink text.",
      icon: Sun,
    },
    {
      id: "dark",
      label: "Dark",
      description: "Dim Mica canvas with soft cyan accents.",
      icon: Moon,
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Settings"
        subtitle="Appearance, local workspace data, and app information."
      />

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto pr-0.5",
          scrollArea,
        )}
      >
        <div className="flex max-w-205 flex-col gap-4">
          <section className={cn(cardVariants(), "flex flex-col gap-4 p-4")}>
            <div>
              <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
                Appearance
              </h2>
              <p className="mt-0.5 text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
                Choose how the workspace looks. Your choice is remembered on
                this device.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {themeOptions.map((option) => {
                const selected = theme === option.id;
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSetTheme(option.id)}
                    className={cn(
                      "flex flex-col gap-3 rounded-panel border p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus dark:focus-visible:outline-focus-dark",
                      selected
                        ? "border-accent bg-surface-card-strong ring-2 ring-accent-tint dark:border-accent-dark dark:bg-surface-card-strong-dark dark:ring-accent-tint-dark"
                        : "border-line-card bg-surface-subtle hover:bg-surface-card dark:border-line-card-dark dark:bg-surface-subtle-dark dark:hover:bg-surface-subtle-hover-dark",
                    )}
                  >
                    <ThemePreview mode={option.id} />
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-[13px] font-semibold text-ink dark:text-ink-dark">
                          <Icon
                            className="size-4 text-accent dark:text-accent-dark"
                            aria-hidden="true"
                          />
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[11.5px] text-ink-secondary dark:text-ink-secondary-dark">
                          {option.description}
                        </span>
                      </span>
                      <AnimatePresence initial={false}>
                        {selected ? (
                          <motion.span
                            initial={{ opacity: 0, scale: 0.6 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            transition={{ duration: 0.14, ease: "easeOut" }}
                            className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent dark:bg-accent-dark dark:text-on-accent-dark"
                            aria-hidden="true"
                          >
                            <Check className="size-3" />
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className={cn(cardVariants(), "flex flex-col gap-4 p-4")}>
            <div>
              <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
                Workspace data
              </h2>
              <p className="mt-0.5 text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
                Workspace data stays on this computer. Changes sync live across
                every open view.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className={SECTION_LABEL}>Live sync</span>
              <StatusBadge
                tone={realtimeBadge.tone}
                role="status"
                aria-live="polite"
              >
                {realtimeBadge.label}
              </StatusBadge>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:max-w-105">
              <div className="rounded-card border border-line-card bg-surface-subtle p-3 dark:border-line-card-dark dark:bg-surface-subtle-dark">
                <p className={SECTION_LABEL}>Special orders</p>
                <p className="mt-1 font-display text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                  {requestCount}
                </p>
              </div>
              <div className="rounded-card border border-line-card bg-surface-subtle p-3 dark:border-line-card-dark dark:bg-surface-subtle-dark">
                <p className={SECTION_LABEL}>Backorders</p>
                <p className="mt-1 font-display text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums dark:text-ink-dark">
                  {backorderCount}
                </p>
              </div>
            </div>

            <div>
              <Button variant="secondary" onClick={() => setResetOpen(true)}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Restore sample data
              </Button>
            </div>
          </section>

          <section className={cn(cardVariants(), "flex items-start gap-3 p-4")}>
            <img
              src="/app-icon.svg"
              alt=""
              width={40}
              height={40}
              className="block size-10 shrink-0 rounded-panel shadow-card"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
                    Pharmacy Backorders
                  </h2>
                  <StatusBadge tone="neutral" dot={false}>
                    {appVersion ? `Version ${appVersion}` : "Version unavailable"}
                  </StatusBadge>
                </div>
                <p className="mt-1 text-[12px] leading-[1.45] text-ink-secondary dark:text-ink-secondary-dark">
                  A calm desktop workspace for pharmacy special orders and
                  supplier backorders. Built with Tauri 2, React 19, and Tailwind
                  CSS v4 in the Windows 11 Fluent style.
                </p>
              </div>
              <AppUpdatePanel client={updateClient} />
            </div>
          </section>
        </div>
      </div>

      <Dialog open={resetOpen} onOpenChange={handleResetOpenChange}>
        <DialogBackdrop className={dialogBackdropVariants()} />
        <DialogContent
          className={cn(dialogContentVariants({ size: "sm" }), "p-5")}
        >
          <div className="flex items-start gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-panel bg-warning-bg text-warning dark:bg-warning-bg-dark dark:text-warning-dark"
              aria-hidden="true"
            >
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="font-display text-[16px] font-semibold tracking-[-0.015em] text-ink dark:text-ink-dark">
                Restore sample data?
              </DialogTitle>
              <DialogDescription className="mt-1 text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
                This replaces every special order and backorder on this device
                with the original sample set. Any orders or changes you made
                will be lost.
              </DialogDescription>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setResetOpen(false)}
              disabled={resetting}
            >
              Keep my data
            </Button>
            <Button
              variant="danger"
              onClick={confirmReset}
              disabled={resetting}
            >
              {resetting ? (
                <LoaderCircle
                  className="size-4 motion-safe:animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <RotateCcw className="size-4" aria-hidden="true" />
              )}
              Restore sample data
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
