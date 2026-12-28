import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { OverviewView } from "../../components/OverviewView";
import { useWorkspaceContext } from "../../context/workspace";
import { VIEW_LABEL, VIEW_PATH } from "../../lib/routes";
import type { ViewId } from "../../lib/types";

export const Route = createFileRoute("/_workspace/")({
  staticData: { title: VIEW_LABEL.overview },
  component: OverviewRoute,
});

function OverviewRoute() {
  const {
    customers,
    suppliers,
    requests,
    backorders,
    setSelectedRequestId,
  } = useWorkspaceContext();
  const navigate = useNavigate();

  const openRequest = (id: string) => {
    setSelectedRequestId(id);
    void navigate({ to: "/requests" });
  };

  const navigateTo = (view: ViewId) => {
    void navigate({ to: VIEW_PATH[view] });
  };

  return (
    <OverviewView
      customers={customers}
      suppliers={suppliers}
      requests={requests}
      backorders={backorders}
      onOpenRequest={openRequest}
      onNavigate={navigateTo}
      onNew={() => void navigate({ to: "/requests/new" })}
    />
  );
}
