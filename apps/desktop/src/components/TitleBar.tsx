import type { ReactNode, Ref } from "react";
import { useWindowControls } from "../hooks/useWindowControls";
import { cn, focusVisualInset } from "../lib/cn";
import type { Tone } from "../lib/types";
import { DragRegion } from "./ui";

function MinimizeGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 8h10" />
    </svg>
  );
}

function MaximizeGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="3" width="10" height="10" rx="1.2" />
    </svg>
  );
}

function RestoreGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="5.5" width="7.5" height="7.5" rx="1.2" />
      <path d="M5.5 5.5V4.2C5.5 3.54 6.04 3 6.7 3h4.6c.66 0 1.2.54 1.2 1.2v4.6c0 .66-.54 1.2-1.2 1.2H10" />
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.2 3.2l9.6 9.6M12.8 3.2l-9.6 9.6" />
    </svg>
  );
}

const PILL_TONE: Record<Tone, string> = {
  neutral:
    "border-line-card bg-titlebar-status text-ink-secondary dark:border-line-card-dark dark:bg-titlebar-status-dark dark:text-ink-secondary-dark",
  info: "border-line-card bg-titlebar-status text-ink-secondary dark:border-line-card-dark dark:bg-titlebar-status-dark dark:text-ink-secondary-dark",
  success:
    "border-success-line bg-success-bg text-success dark:border-success-line-dark dark:bg-success-bg-dark dark:text-success-dark",
  warning:
    "border-warning-line bg-warning-bg text-warning dark:border-warning-line-dark dark:bg-warning-bg-dark dark:text-warning-dark",
  danger:
    "border-danger-line bg-danger-bg text-danger dark:border-danger-line-dark dark:bg-danger-bg-dark dark:text-danger-dark",
};

const DOT_TONE: Record<Tone, string> = {
  neutral: "bg-ink-tertiary dark:bg-ink-tertiary-dark",
  info: "bg-accent dark:bg-accent-dark",
  success: "bg-success dark:bg-success-dark",
  warning: "bg-warning dark:bg-warning-dark",
  danger: "bg-danger dark:bg-danger-dark",
};

const CONTROL_BASE = cn(
  "inline-flex h-full w-[46px] items-center justify-center border-0 transition-colors duration-150",
  focusVisualInset,
);

const CONTROL_INACTIVE = "text-ink-tertiary dark:text-ink-tertiary-dark";

const CAPTION_ACTIVE =
  "text-ink-secondary hover:bg-titlebar-hover hover:text-ink active:bg-titlebar-active dark:text-ink-secondary-dark dark:hover:bg-titlebar-hover-dark dark:hover:text-ink-dark dark:active:bg-titlebar-active-dark";

const CLOSE_ACTIVE =
  "text-ink-secondary hover:bg-window-close hover:text-white active:bg-window-close-active dark:text-ink-secondary-dark dark:hover:bg-window-close dark:hover:text-white dark:active:bg-window-close-active";

function MaximizeButton({
  maximized,
  onClick,
  buttonRef,
  hovered,
  pressed,
  focused,
}: {
  maximized: boolean;
  onClick: () => void;
  buttonRef: Ref<HTMLButtonElement>;
  hovered: boolean;
  pressed: boolean;
  focused: boolean;
}) {
  const nativeState = focused
    ? pressed
      ? "bg-titlebar-active text-ink dark:bg-titlebar-active-dark dark:text-ink-dark"
      : hovered
        ? "bg-titlebar-hover text-ink dark:bg-titlebar-hover-dark dark:text-ink-dark"
        : null
    : null;

  return (
    <button
      ref={buttonRef}
      type="button"
      className={cn(
        CONTROL_BASE,
        focused ? CAPTION_ACTIVE : CONTROL_INACTIVE,
        nativeState,
      )}
      aria-label={maximized ? "Restore window" : "Maximize window"}
      title={maximized ? "Restore" : "Maximize"}
      onClick={onClick}
    >
      {maximized ? <RestoreGlyph /> : <MaximizeGlyph />}
    </button>
  );
}

interface TitleBarProps {
  viewLabel: string;
  statusLabel: string;
  statusTone: Tone;
  statusTitle: string;
  statusBusy: boolean;
  appMenu?: ReactNode;
}

export function TitleBar({
  viewLabel,
  statusLabel,
  statusTone,
  statusTitle,
  statusBusy,
  appMenu,
}: TitleBarProps) {
  const {
    focused,
    maximized,
    maximizeHovered,
    maximizePressed,
    maximizeButtonRef,
    minimizeWindow,
    closeWindow,
    toggle: handleToggleMaximize,
    handleDoubleClick,
  } = useWindowControls();

  return (
    <header
      className="relative z-30 grid h-10.5 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(138px,1fr)] items-center border-b border-titlebar-line bg-titlebar pe-0 ps-3 backdrop-blur-[28px] backdrop-saturate-160 select-none dark:border-titlebar-line-dark dark:bg-titlebar-dark"
      data-focused={focused}
      aria-label="Window title bar"
      onDoubleClick={handleDoubleClick}
    >
      <div
        className={cn(
          "flex min-w-0 items-center gap-2 self-stretch pe-2 transition-opacity duration-150 sm:gap-2.5 sm:pe-3",
          !focused && "opacity-55",
        )}
      >
        {appMenu}
        <DragRegion
          as="img"
          src="/app-icon.svg"
          alt=""
          width={24}
          height={24}
          draggable={false}
          className="block size-6 shrink-0 rounded-md shadow-[0_2px_6px_-1px_rgba(4,35,90,0.45)]"
        />
        <DragRegion
          as="span"
          className="min-w-0 truncate font-display text-[14px] font-semibold tracking-[-0.01em] text-ink dark:text-ink-dark"
        >
          Pharmacy Backorders
        </DragRegion>
        <DragRegion
          as="span"
          className="hidden h-3.5 w-px shrink-0 bg-line-control lg:block dark:bg-line-control-dark"
          aria-hidden="true"
        />
        <DragRegion
          as="span"
          className="hidden truncate text-[12px] font-medium text-ink-tertiary lg:inline dark:text-ink-tertiary-dark"
        >
          {viewLabel}
        </DragRegion>
      </div>

      <DragRegion
        role="status"
        aria-live="polite"
        title={statusTitle}
        className={cn(
          "inline-flex h-6 max-w-[min(28vw,320px)] min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border px-2.5 text-[14px] font-semibold transition-opacity duration-150",
          PILL_TONE[statusTone],
          !focused && "opacity-55",
        )}
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            DOT_TONE[statusTone],
            statusBusy &&
              "motion-safe:animate-pulse motion-reduce:animate-none",
          )}
          aria-hidden="true"
        />
        <span className="truncate">{statusLabel}</span>
      </DragRegion>

      <div
        className="flex h-full self-stretch justify-self-end"
        role="group"
        aria-label="Window controls"
      >
        <button
          type="button"
          className={cn(
            CONTROL_BASE,
            focused ? CAPTION_ACTIVE : CONTROL_INACTIVE,
          )}
          aria-label="Minimize window"
          title="Minimize"
          onClick={minimizeWindow}
        >
          <MinimizeGlyph />
        </button>
        <MaximizeButton
          maximized={maximized}
          onClick={handleToggleMaximize}
          buttonRef={maximizeButtonRef}
          hovered={maximizeHovered}
          pressed={maximizePressed}
          focused={focused}
        />
        <button
          type="button"
          className={cn(
            CONTROL_BASE,
            focused ? CLOSE_ACTIVE : CONTROL_INACTIVE,
          )}
          aria-label="Close window"
          title="Close"
          onClick={closeWindow}
        >
          <CloseGlyph />
        </button>
      </div>
    </header>
  );
}
