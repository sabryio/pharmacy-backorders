import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BackordersView } from "../../components/BackordersView";
import { useWorkspaceContext } from "../../context/workspace";
import { VIEW_LABEL } from "../../lib/routes";

export const Route = createFileRoute("/_workspace/backorders")({
  staticData: { title: VIEW_LABEL.backorders },
  component: BackordersRoute,
});

function BackordersRoute() {
  const {
    suppliers,
    backorders,
    requests,
    handleToggleBackorder,
    setSelectedRequestId,
  } = useWorkspaceContext();
  const navigate = useNavigate();

  const openRequest = (id: string) => {
    setSelectedRequestId(id);
    void navigate({ to: "/requests" });
  };

  return (
    <BackordersView
      suppliers={suppliers}
      backorders={backorders}
      requests={requests}
      onToggleState={handleToggleBackorder}
      onOpenRequest={openRequest}
    />
  );
}
