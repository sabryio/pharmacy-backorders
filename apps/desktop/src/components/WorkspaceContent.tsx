import type { ReactNode } from "react";
import { Activity } from "react";
import { motion } from "motion/react";
import type { WorkspaceRealtimeStatus } from "../hooks/useWorkspaceRealtime";
import type {
  Backorder,
  SpecialRequest,
  Supplier,
  Theme,
  ViewId,
} from "../lib/types";
import { BackordersView } from "./BackordersView";
import { OverviewView } from "./OverviewView";
import { RequestsView } from "./RequestsView";
import { SettingsView } from "./SettingsView";
import { Sidebar } from "./Sidebar";
import { SuppliersView } from "./SuppliersView";

const VIEW_ORDER: ViewId[] = [
  "overview",
  "requests",
  "backorders",
  "suppliers",
  "settings",
];

interface WorkspaceContentProps {
  view: ViewId;
  theme: Theme;
  realtimeStatus: WorkspaceRealtimeStatus;
  suppliers: Supplier[];
  requests: SpecialRequest[];
  backorders: Backorder[];
  selectedRequestId: string | null;
  openRequestCount: number;
  activeBackorderCount: number;
  onNavigate: (view: ViewId) => void;
  onSelectRequest: (id: string) => void;
  onOpenRequest: (id: string) => void;
  onNew: () => void;
  onAdvance: (id: string) => void;
  onCancel: (id: string) => void;
  onToggleBackorder: (id: string) => void;
  onToggleTheme: () => void;
  onSetTheme: (theme: Theme) => void;
  onReset: () => Promise<boolean>;
}

export function WorkspaceContent({
  view,
  theme,
  realtimeStatus,
  suppliers,
  requests,
  backorders,
  selectedRequestId,
  openRequestCount,
  activeBackorderCount,
  onNavigate,
  onSelectRequest,
  onOpenRequest,
  onNew,
  onAdvance,
  onCancel,
  onToggleBackorder,
  onToggleTheme,
  onSetTheme,
  onReset,
}: WorkspaceContentProps) {
  const views: Record<ViewId, ReactNode> = {
    overview: (
      <OverviewView
        suppliers={suppliers}
        requests={requests}
        backorders={backorders}
        onOpenRequest={onOpenRequest}
        onNavigate={onNavigate}
        onNew={onNew}
      />
    ),
    requests: (
      <RequestsView
        suppliers={suppliers}
        requests={requests}
        backorders={backorders}
        selectedId={selectedRequestId}
        onSelect={onSelectRequest}
        onNew={onNew}
        onAdvance={onAdvance}
        onCancel={onCancel}
      />
    ),
    backorders: (
      <BackordersView
        suppliers={suppliers}
        backorders={backorders}
        requests={requests}
        onToggleState={onToggleBackorder}
        onOpenRequest={onOpenRequest}
      />
    ),
    suppliers: (
      <SuppliersView
        suppliers={suppliers}
        requests={requests}
        backorders={backorders}
      />
    ),
    settings: (
      <SettingsView
        theme={theme}
        realtimeStatus={realtimeStatus}
        onSetTheme={onSetTheme}
        requestCount={requests.length}
        backorderCount={backorders.length}
        onResetData={onReset}
      />
    ),
  };

  return (
    <>
      <Sidebar
        view={view}
        onNavigate={onNavigate}
        openRequestCount={openRequestCount}
        activeBackorderCount={activeBackorderCount}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNewRequest={onNew}
      />

      <main className="relative z-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-5 pt-3.75 pb-4.5">
        {VIEW_ORDER.map((id) => {
          const active = view === id;
          return (
            <Activity
              key={id}
              mode={active ? "visible" : "hidden"}
              name={`${id} view`}
            >
              <motion.div
                initial={false}
                animate={{ opacity: active ? 1 : 0, y: active ? 0 : 6 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="flex min-h-0 flex-1 flex-col"
              >
                {views[id]}
              </motion.div>
            </Activity>
          );
        })}
      </main>
    </>
  );
}
