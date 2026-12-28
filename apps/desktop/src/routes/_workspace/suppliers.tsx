import { createFileRoute } from "@tanstack/react-router";
import { SuppliersView } from "../../components/SuppliersView";
import { useWorkspaceContext } from "../../context/workspace";
import { VIEW_LABEL } from "../../lib/routes";

export const Route = createFileRoute("/_workspace/suppliers")({
  staticData: { title: VIEW_LABEL.suppliers },
  component: SuppliersRoute,
});

function SuppliersRoute() {
  const { suppliers, requests, backorders } = useWorkspaceContext();

  return (
    <SuppliersView
      suppliers={suppliers}
      requests={requests}
      backorders={backorders}
    />
  );
}
