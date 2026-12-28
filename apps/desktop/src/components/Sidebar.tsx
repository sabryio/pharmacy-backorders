import { motion } from "motion/react";
import {
  ClipboardList,
  LayoutGrid,
  Moon,
  Package,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Truck,
} from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { cn, scrollArea } from "../lib/cn";
import { isViewPathActive, VIEW_PATH } from "../lib/routes";
import type { Theme, ViewId } from "../lib/types";
import { Button } from "./ui";

interface SidebarProps {
  openRequestCount: number;
  activeBackorderCount: number;
  theme: Theme;
  onToggleTheme: () => void;
}

const NAV_ROW =
  "group relative flex w-full items-center gap-2.5 rounded-nav px-2.5 py-2 text-left text-[14px] font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle-hover active:bg-surface-subtle-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-[selected=true]:bg-surface-subtle-pressed data-[selected=true]:font-semibold dark:text-ink-dark dark:hover:bg-surface-subtle-hover-dark dark:active:bg-surface-subtle-pressed-dark dark:data-[selected=true]:bg-surface-subtle-pressed-dark dark:focus-visible:outline-focus-dark";

const SWITCH_CLASS =
  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-switch-track p-0 transition-colors duration-150 after:absolute after:-inset-1.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-[checked]:bg-accent dark:bg-switch-track-dark dark:data-[checked]:bg-accent-dark dark:focus-visible:outline-focus-dark";

const SWITCH_THUMB_CLASS =
  "block size-3.5 translate-x-[3px] rounded-full bg-switch-thumb shadow-sm transition-transform duration-150 data-[checked]:translate-x-[18px] dark:bg-switch-thumb-dark";

function NavIndicator({ selected }: { selected: boolean }) {
  return selected ? (
    <motion.span
      layoutId="sidebar-nav-indicator"
      className="absolute top-1/2 left-0 h-4 w-0.75 -translate-y-1/2 rounded-full bg-accent dark:bg-accent-dark"
      transition={{ type: "spring", stiffness: 520, damping: 40 }}
      aria-hidden="true"
    />
  ) : null;
}

function NavCount({ selected, count }: { selected: boolean; count: number }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[14px] font-semibold tabular-nums",
        selected
          ? "bg-accent-tint text-accent-text dark:bg-accent-tint-dark dark:text-accent-text-dark"
          : "bg-surface-subtle text-ink-tertiary dark:bg-surface-subtle-dark dark:text-ink-tertiary-dark",
      )}
    >
      {count}
    </span>
  );
}

interface SidebarNavItemProps {
  currentPath: string;
  id: ViewId;
  label: string;
  Icon: typeof LayoutGrid;
  count?: number;
}

function SidebarNavItem({
  currentPath,
  id,
  label,
  Icon,
  count,
}: SidebarNavItemProps) {
  const selected = isViewPathActive(currentPath, id);
  return (
    <Link
      to={VIEW_PATH[id]}
      aria-current={selected ? "page" : undefined}
      data-selected={selected}
      className={NAV_ROW}
    >
      <NavIndicator selected={selected} />
      <Icon
        className={cn(
          "size-4 shrink-0 transition-colors duration-150",
          selected
            ? "text-accent dark:text-accent-dark"
            : "text-ink-secondary dark:text-ink-secondary-dark",
        )}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count === undefined ? null : (
        <NavCount selected={selected} count={count} />
      )}
    </Link>
  );
}

export function Sidebar({
  openRequestCount,
  activeBackorderCount,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const dark = theme === "dark";
  const currentPath = useRouterState({
    select: (state) => state.location.pathname,
  });

  return (
    <aside className="relative z-10 flex min-h-0 w-58 shrink-0 flex-col gap-4 border-r border-line-card bg-surface-sidebar px-3 pt-4 pb-3.5 backdrop-blur-[30px] backdrop-saturate-140 dark:border-line-card-dark dark:bg-surface-sidebar-dark">
      <div className={cn("flex min-h-0 flex-1 flex-col gap-4", scrollArea)}>
        <Button
          variant="primary"
          className="w-full justify-start shadow-card"
          render={<Link to="/requests/new" />}
        >
          <Plus className="size-4" aria-hidden="true" />
          New special order
        </Button>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <p className="px-2.5 text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
              Workspace
            </p>
            <nav
              aria-label="Workspace navigation"
              className="flex flex-col gap-0.5"
            >
              <SidebarNavItem
                currentPath={currentPath}
                id="overview"
                label="Overview"
                Icon={LayoutGrid}
              />
              <SidebarNavItem
                currentPath={currentPath}
                id="requests"
                label="Special orders"
                Icon={ClipboardList}
                count={openRequestCount}
              />
              <SidebarNavItem
                currentPath={currentPath}
                id="backorders"
                label="Backorders"
                Icon={Package}
                count={activeBackorderCount}
              />
              <SidebarNavItem
                currentPath={currentPath}
                id="suppliers"
                label="Suppliers"
                Icon={Truck}
              />
            </nav>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="px-2.5 text-[14px] font-semibold tracking-[0.055em] text-ink-tertiary uppercase dark:text-ink-tertiary-dark">
              System
            </p>
            <nav
              aria-label="System navigation"
              className="flex flex-col gap-0.5"
            >
              <SidebarNavItem
                currentPath={currentPath}
                id="whatsNew"
                label="What's new"
                Icon={Sparkles}
              />
              <SidebarNavItem
                currentPath={currentPath}
                id="settings"
                label="Settings"
                Icon={Settings}
              />
            </nav>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2.5">
        <div className="flex flex-col gap-1.5 rounded-card border border-line-card bg-surface-subtle p-3 dark:border-line-card-dark dark:bg-surface-subtle-dark">
          <div className="flex items-center gap-2">
            <span
              className="size-1.5 shrink-0 rounded-full bg-success ring-[3px] ring-success-bg motion-safe:animate-pulse dark:bg-success-dark dark:ring-success-bg-dark"
              aria-hidden="true"
            />
            <span className="text-[14px] font-semibold text-ink dark:text-ink-dark">
              Workspace ready
            </span>
          </div>
          <p className="text-[12px] leading-4 text-ink-tertiary dark:text-ink-tertiary-dark">
            Orders are saved on this device.
          </p>
        </div>

        <div className="flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2">
          <span className="flex items-center gap-2 text-[14px] font-semibold text-ink-secondary dark:text-ink-secondary-dark">
            {dark ? (
              <Moon
                className="size-4 text-accent dark:text-accent-dark"
                aria-hidden="true"
              />
            ) : (
              <Sun
                className="size-4 text-accent dark:text-accent-dark"
                aria-hidden="true"
              />
            )}
            {dark ? "Dark theme" : "Light theme"}
          </span>
          <Switch
            checked={dark}
            onCheckedChange={(checked) => {
              if (checked !== dark) onToggleTheme();
            }}
            aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
            className={SWITCH_CLASS}
          >
            <SwitchThumb className={SWITCH_THUMB_CLASS} />
          </Switch>
        </div>
      </div>
    </aside>
  );
}
