import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { NewRequestPage } from "../../../components/NewRequestPage";
import { useWorkspaceContext } from "../../../context/workspace";
import type { CreateRequestInput } from "../../../lib/types";

export const Route = createFileRoute("/_workspace/requests/new")({
  staticData: { title: "New special order" },
  component: NewRequestRoute,
});

function NewRequestRoute() {
  const { customers, suppliers, handleCreate, setSelectedRequestId } =
    useWorkspaceContext();
  const navigate = useNavigate();
  const router = useRouter();

  const submit = async (input: CreateRequestInput): Promise<boolean> => {
    const created = await handleCreate(input);
    if (!created) return false;
    setSelectedRequestId(created.id);
    void navigate({ to: "/requests", replace: true });
    return true;
  };

  const cancel = () => {
    if (router.history.canGoBack()) {
      router.history.back();
    } else {
      void navigate({ to: "/requests" });
    }
  };

  return (
    <NewRequestPage
      onSubmit={submit}
      onCancel={cancel}
      customers={customers}
      suppliers={suppliers}
    />
  );
}
