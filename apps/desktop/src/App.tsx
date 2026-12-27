import { useCallback, useState } from "react";
import { motion } from "motion/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { NewRequestDialog } from "./components/NewRequestDialog";
import { TitleBar } from "./components/TitleBar";
import { WorkspaceContent } from "./components/WorkspaceContent";
import { WorkspaceToast } from "./components/WorkspaceToast";
import { Button, cardVariants } from "./components/ui";
import { useRequestSelection } from "./hooks/useRequestSelection";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { useWindowReveal } from "./hooks/useWindowReveal";
import { useWorkspaceActions } from "./hooks/useWorkspaceActions";
import { useWorkspaceRealtime } from "./hooks/useWorkspaceRealtime";
import { cn } from "./lib/cn";
import { isOverdue } from "./lib/format";
import { isActiveStatus } from "./lib/status";
import type {
  Backorder,
  SpecialRequest,
  Supplier,
  ViewId,
} from "./lib/types";
import { resolveTitleStatus } from "./lib/workspace-status";
import { errorMessage, useWorkspace } from "./rpc/hooks";
import type { WorkspaceSnapshot } from "./rpc/schemas";

const VIEW_LABEL: Record<ViewId, string> = {
  overview: "Overview",
  requests: "Special orders",
  backorders: "Backorders",
  suppliers: "Suppliers",
  settings: "Settings",
};

const NO_REQUESTS: SpecialRequest[] = [];
const NO_BACKORDERS: Backorder[] = [];
const NO_SUPPLIERS: Supplier[] = [];

function workspaceData(snapshot: WorkspaceSnapshot | undefined) {
  if (!snapshot) {
    return {
      requests: NO_REQUESTS,
      backorders: NO_BACKORDERS,
      suppliers: NO_SUPPLIERS,
    };
  }
  return {
    requests: snapshot.requests,
    backorders: snapshot.backorders,
    suppliers: snapshot.suppliers,
  };
}

function activeRequestsOf(requests: SpecialRequest[]): SpecialRequest[] {
  return requests.filter((request) => isActiveStatus(request.status));
}

function activeBackorderCountOf(backorders: Backorder[]): number {
  return backorders.filter((backorder) => backorder.state === "active").length;
}

function workspaceFailed(isError: boolean, hasSnapshot: boolean): boolean {
  return isError && !hasSnapshot;
}

function WorkspaceLoading() {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <div className="h-6 w-32 rounded-control bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
          <div className="h-3.5 w-52 rounded-full bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
        </div>
        <div className="h-8 w-36 rounded-control bg-surface-subtle motion-safe:animate-pulse dark:bg-surface-subtle-dark" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className={cn(cardVariants(), "h-[118px] motion-safe:animate-pulse")}
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(270px,1fr)]">
        <div className={cn(cardVariants(), "h-[360px] motion-safe:animate-pulse")} />
        <div className="flex flex-col gap-4">
          <div className={cn(cardVariants(), "h-[88px] motion-safe:animate-pulse")} />
          <div className={cn(cardVariants(), "h-[200px] motion-safe:animate-pulse")} />
        </div>
      </div>
      <span className="sr-only">Loading workspace</span>
    </div>
  );
}

function WorkspaceError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="grid min-h-0 flex-1 place-items-center">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        role="alert"
        className={cn(
          cardVariants(),
          "flex w-full max-w-[440px] flex-col items-center gap-3 p-6 text-center",
        )}
      >
        <span
          className="grid size-11 place-items-center rounded-panel bg-danger-bg text-danger dark:bg-danger-bg-dark dark:text-danger-dark"
          aria-hidden="true"
        >
          <AlertTriangle className="size-5" />
        </span>
        <h1 className="font-display text-[18px] font-semibold tracking-[-0.015em] text-ink dark:text-ink-dark">
          Workspace could not load
        </h1>
        <p className="max-w-[360px] text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
          {message}
        </p>
        <Button variant="primary" onClick={onRetry} disabled={retrying}>
          <RefreshCw
            className={cn(
              "size-4",
              retrying &&
                "motion-safe:animate-spin motion-reduce:animate-none",
            )}
            aria-hidden="true"
          />
          {retrying ? "Trying again" : "Try again"}
        </Button>
      </motion.div>
    </div>
  );
}

export default function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  useWindowReveal();

  const workspaceQuery = useWorkspace();
  const snapshot = workspaceQuery.data;
  const realtimeStatus = useWorkspaceRealtime(
    workspaceQuery.isError,
    workspaceQuery.isPending,
  );
  const { requests, backorders, suppliers } = workspaceData(snapshot);

  const [view, setView] = useState<ViewId>("overview");
  const [selectedRequestId, setSelectedRequestId] = useRequestSelection(
    snapshot,
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast, showToast } = useToast();

  const handleCreated = useCallback(
    (created: SpecialRequest) => {
      setSelectedRequestId(created.id);
      setView("requests");
      showToast(`${created.id} created for ${created.customerName}.`);
    },
    [showToast],
  );

  const handleResetDone = useCallback(() => {
    setView("overview");
    setSelectedRequestId(null);
  }, []);

  const {
    handleCreate,
    handleAdvance,
    handleCancel,
    handleToggleBackorder,
    handleReset,
  } = useWorkspaceActions({
    requests,
    backorders,
    showToast,
    onCreated: handleCreated,
    onReset: handleResetDone,
  });

  const openDialog = useCallback(() => setDialogOpen(true), []);
  const closeDialog = useCallback(() => setDialogOpen(false), []);

  const openRequest = useCallback((id: string) => {
    setSelectedRequestId(id);
    setView("requests");
  }, []);

  const activeRequests = activeRequestsOf(requests);
  const overdueCount = activeRequests.filter(isOverdue).length;
  const activeBackorderCount = activeBackorderCountOf(backorders);

  const loading = workspaceQuery.isPending;
  const failed = workspaceFailed(workspaceQuery.isError, Boolean(snapshot));
  const titleStatus = resolveTitleStatus({
    failed,
    hasSnapshot: Boolean(snapshot),
    overdueCount,
    activeCount: activeRequests.length,
  });

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-surface bg-mica-light bg-fixed font-sans text-[13.5px] leading-[1.45] text-ink selection:bg-accent-tint-strong antialiased dark:bg-surface-dark dark:bg-mica-dark dark:text-ink-dark dark:selection:bg-accent-tint-strong-dark">
      <TitleBar
        viewLabel={VIEW_LABEL[view]}
        statusLabel={titleStatus.label}
        statusTone={titleStatus.tone}
        statusTitle={titleStatus.title}
        statusBusy={loading}
      />

      <div className="relative z-[1] flex min-h-0 flex-1">
        {snapshot ? (
          <WorkspaceContent
            view={view}
            theme={theme}
            realtimeStatus={realtimeStatus}
            suppliers={suppliers}
            requests={requests}
            backorders={backorders}
            selectedRequestId={selectedRequestId}
            openRequestCount={activeRequests.length}
            activeBackorderCount={activeBackorderCount}
            onNavigate={setView}
            onSelectRequest={setSelectedRequestId}
            onOpenRequest={openRequest}
            onNew={openDialog}
            onAdvance={handleAdvance}
            onCancel={handleCancel}
            onToggleBackorder={handleToggleBackorder}
            onToggleTheme={toggleTheme}
            onSetTheme={setTheme}
            onReset={handleReset}
          />
        ) : (
          <main className="relative z-[1] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-5 pt-[15px] pb-[18px]">
            {failed ? (
              <WorkspaceError
                message={errorMessage(workspaceQuery.error)}
                retrying={workspaceQuery.isFetching}
                onRetry={() => void workspaceQuery.refetch()}
              />
            ) : (
              <WorkspaceLoading />
            )}
          </main>
        )}
      </div>

      <NewRequestDialog
        open={dialogOpen}
        onClose={closeDialog}
        onSubmit={handleCreate}
        suppliers={suppliers}
      />

      <WorkspaceToast toast={toast} />
    </div>
  );
}
