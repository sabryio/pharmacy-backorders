import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { RequestsView } from "../../../components/RequestsView";
import { useWorkspaceContext } from "../../../context/workspace";
import { VIEW_LABEL } from "../../../lib/routes";

export const Route = createFileRoute("/_workspace/requests/")({
  staticData: { title: VIEW_LABEL.requests },
  component: RequestsRoute,
});

function RequestsRoute() {
  const {
    customers,
    suppliers,
    requests,
    backorders,
    selectedRequestId,
    setSelectedRequestId,
    handleAdvance,
    handleCancel,
  } = useWorkspaceContext();
  const navigate = useNavigate();

  return (
    <RequestsView
      customers={customers}
      suppliers={suppliers}
      requests={requests}
      backorders={backorders}
      selectedId={selectedRequestId}
      onSelect={setSelectedRequestId}
      onNew={() => void navigate({ to: "/requests/new" })}
      onAdvance={handleAdvance}
      onCancel={handleCancel}
    />
  );
}
