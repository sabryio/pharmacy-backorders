import { useCallback, useMemo } from "react";
import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  CommandShellProvider,
  useCommandShell,
  type CommandWorkspaceState,
} from "./commands";
import { AppMenu } from "./components/AppMenu";
import { ShortcutsHelp } from "./components/ShortcutsHelp";
import { TitleBar } from "./components/TitleBar";
import { WorkspaceError } from "./components/WorkspaceError";
import { WorkspaceLoading } from "./components/WorkspaceLoading";
import { WorkspaceToast } from "./components/WorkspaceToast";
import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from "./context/workspace";
import { useRequestSelection } from "./hooks/useRequestSelection";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { useWindowReveal } from "./hooks/useWindowReveal";
import { useWorkspaceActions } from "./hooks/useWorkspaceActions";
import { useWorkspaceRealtime } from "./hooks/useWorkspaceRealtime";
import { isOverdue } from "./lib/format";
import { isViewPathActive, selectRouteTitle, VIEW_PATH } from "./lib/routes";
import { isActiveStatus } from "./lib/status";
import type {
  Backorder,
  Customer,
  SpecialRequest,
  Supplier,
  ViewId,
} from "./lib/types";
import { resolveTitleStatus } from "./lib/workspace-status";
import { errorMessage, useWorkspace } from "./rpc/hooks";
import type { WorkspaceSnapshot } from "./rpc/schemas";

const NO_REQUESTS: SpecialRequest[] = [];
const NO_BACKORDERS: Backorder[] = [];
const NO_SUPPLIERS: Supplier[] = [];
const NO_CUSTOMERS: Customer[] = [];

function workspaceData(snapshot: WorkspaceSnapshot | undefined) {
  if (!snapshot) {
    return {
      customers: NO_CUSTOMERS,
      requests: NO_REQUESTS,
      backorders: NO_BACKORDERS,
      suppliers: NO_SUPPLIERS,
    };
  }
  return {
    customers: snapshot.customers,
    requests: snapshot.requests,
    backorders: snapshot.backorders,
    suppliers: snapshot.suppliers,
  };
}

function activeRequestsOf(requests: SpecialRequest[]): SpecialRequest[] {
  return requests.filter((request) => isActiveStatus(request.status));
}

function workspaceFailed(isError: boolean, hasSnapshot: boolean): boolean {
  return isError && !hasSnapshot;
}

function currentViewOf(pathname: string): ViewId | null {
  for (const view of Object.keys(VIEW_PATH) as ViewId[]) {
    if (isViewPathActive(pathname, view)) return view;
  }
  return null;
}

interface AppTitleBarProps {
  viewLabel: string;
  statusLabel: string;
  statusTone: "neutral" | "info" | "success" | "warning" | "danger";
  statusTitle: string;
  statusBusy: boolean;
}

function AppTitleBar(props: AppTitleBarProps) {
  const { menuCommands, runtime, onMenuOpenChange } = useCommandShell();
  return (
    <>
      <TitleBar
        {...props}
        appMenu={
          <AppMenu
            commands={menuCommands}
            currentView={currentViewOf(runtime.pathname)}
            theme={runtime.theme}
            onOpenChange={onMenuOpenChange}
          />
        }
      />
      <ShortcutsHelp />
    </>
  );
}

export default function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const viewLabel = useRouterState({
    select: (state) => selectRouteTitle(state.matches),
  });
  useWindowReveal();

  const workspaceQuery = useWorkspace();
  const snapshot = workspaceQuery.data;
  const realtimeStatus = useWorkspaceRealtime(
    workspaceQuery.isError,
    workspaceQuery.isPending,
  );
  const { customers, requests, backorders, suppliers } =
    workspaceData(snapshot);

  const [selectedRequestId, setSelectedRequestId] =
    useRequestSelection(snapshot);
  const { toast, showToast } = useToast();

  const handleResetDone = useCallback(() => {
    setSelectedRequestId(null);
    void navigate({ to: "/" });
  }, [navigate, setSelectedRequestId]);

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
    onReset: handleResetDone,
  });

  const failed = workspaceFailed(workspaceQuery.isError, Boolean(snapshot));
  const loading = workspaceQuery.isPending;
  const workspaceState = useMemo<CommandWorkspaceState>(
    () => ({
      hasSnapshot: Boolean(snapshot),
      loading,
      failed,
    }),
    [snapshot, loading, failed],
  );

  const workspaceValue = useMemo<WorkspaceContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      workspaceState,
      realtimeStatus,
      customers,
      suppliers,
      requests,
      backorders,
      selectedRequestId,
      setSelectedRequestId,
      handleCreate,
      handleAdvance,
      handleCancel,
      handleToggleBackorder,
      handleReset,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      workspaceState,
      realtimeStatus,
      customers,
      suppliers,
      requests,
      backorders,
      selectedRequestId,
      setSelectedRequestId,
      handleCreate,
      handleAdvance,
      handleCancel,
      handleToggleBackorder,
      handleReset,
    ],
  );

  const activeRequests = activeRequestsOf(requests);
  const overdueCount = activeRequests.filter(isOverdue).length;
  const titleStatus = resolveTitleStatus({
    failed,
    hasSnapshot: Boolean(snapshot),
    overdueCount,
    activeCount: activeRequests.length,
  });

  return (
    <WorkspaceContext.Provider value={workspaceValue}>
      <CommandShellProvider>
        <div className="flex h-screen flex-col overflow-hidden bg-surface bg-mica-light bg-fixed font-sans text-[13.5px] leading-[1.45] text-ink selection:bg-accent-tint-strong antialiased dark:bg-surface-dark dark:bg-mica-dark dark:text-ink-dark dark:selection:bg-accent-tint-strong-dark">
          <AppTitleBar
            viewLabel={viewLabel}
            statusLabel={titleStatus.label}
            statusTone={titleStatus.tone}
            statusTitle={titleStatus.title}
            statusBusy={loading}
          />

          <div className="relative z-1 flex min-h-0 flex-1">
            {snapshot ? (
              <Outlet />
            ) : (
              <main
                data-workspace-main=""
                tabIndex={-1}
                className="relative z-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-5 pt-3.75 pb-4.5"
              >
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

          <WorkspaceToast toast={toast} />
        </div>
      </CommandShellProvider>
    </WorkspaceContext.Provider>
  );
}
