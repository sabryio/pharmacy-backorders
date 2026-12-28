import { useCallback, useRef } from "react";
import { NEXT_STEP, REQUEST_STATUS_META } from "../lib/status";
import type {
  Backorder,
  CreateRequestInput,
  Customer,
  RequestStatus,
  SpecialRequest,
} from "../lib/types";
import {
  errorMessage,
  useAdvanceRequest,
  useCancelRequest,
  useCreateRequest,
  useResetWorkspace,
  useToggleBackorder,
} from "../rpc/hooks";
import type { ToastTone } from "./useToast";

interface WorkspaceActionsOptions {
  requests: SpecialRequest[];
  backorders: Backorder[];
  showToast: (message: string, tone?: ToastTone) => void;
  onReset: () => void;
}

function nextStatusFor(
  requests: SpecialRequest[],
  id: string,
): RequestStatus | undefined {
  const request = requests.find((item) => item.id === id);
  return request ? NEXT_STEP[request.status]?.next : undefined;
}

function resolveCustomerName(
  customers: Customer[],
  customerId: string,
): string {
  return customers.find((c) => c.id === customerId)?.name ?? "Unknown customer";
}

export function useWorkspaceActions({
  requests,
  backorders,
  showToast,
  onReset,
}: WorkspaceActionsOptions) {
  const createMutation = useCreateRequest();
  const advanceMutation = useAdvanceRequest();
  const cancelMutation = useCancelRequest();
  const toggleBackorderMutation = useToggleBackorder();
  const resetMutation = useResetWorkspace();
  const busyRef = useRef(false);

  const runExclusive = useCallback(
    async <Result>(action: () => Promise<Result>) => {
      if (busyRef.current) return undefined;
      busyRef.current = true;
      try {
        return await action();
      } catch (error) {
        showToast(errorMessage(error), "danger");
        return undefined;
      } finally {
        busyRef.current = false;
      }
    },
    [showToast],
  );

  const handleCreate = useCallback(
    async (input: CreateRequestInput): Promise<SpecialRequest | null> => {
      const previousIds = new Set(requests.map((request) => request.id));
      const next = await runExclusive(() => createMutation.mutateAsync(input));
      if (!next) return null;
      const created = next.requests.find(
        (request) => !previousIds.has(request.id),
      );
      if (!created) return null;
      const customerName = resolveCustomerName(
        next.customers,
        created.customerId,
      );
      showToast(`${created.id} created for ${customerName}.`);
      return created;
    },
    [createMutation, requests, runExclusive, showToast],
  );

  const handleAdvance = useCallback(
    async (id: string) => {
      const next = nextStatusFor(requests, id);
      if (!next) return;
      const snapshot = await runExclusive(() =>
        advanceMutation.mutateAsync(id),
      );
      if (!snapshot) return;
      showToast(
        `${id} moved to ${REQUEST_STATUS_META[next].label.toLowerCase()}.`,
      );
    },
    [advanceMutation, requests, runExclusive, showToast],
  );

  const handleCancel = useCallback(
    async (id: string) => {
      const snapshot = await runExclusive(() => cancelMutation.mutateAsync(id));
      if (snapshot) showToast(`${id} cancelled.`);
    },
    [cancelMutation, runExclusive, showToast],
  );

  const handleToggleBackorder = useCallback(
    async (id: string) => {
      const backorder = backorders.find((item) => item.id === id);
      if (!backorder) return;
      const snapshot = await runExclusive(() =>
        toggleBackorderMutation.mutateAsync(id),
      );
      if (!snapshot) return;
      showToast(
        backorder.state === "active"
          ? `${id} marked as resolved.`
          : `${id} reopened as an active shortage.`,
      );
    },
    [backorders, runExclusive, showToast, toggleBackorderMutation],
  );

  const handleReset = useCallback(async (): Promise<boolean> => {
    const snapshot = await runExclusive(() => resetMutation.mutateAsync());
    if (!snapshot) return false;
    onReset();
    showToast("Sample workspace restored.");
    return true;
  }, [onReset, resetMutation, runExclusive, showToast]);

  return {
    handleCreate,
    handleAdvance,
    handleCancel,
    handleToggleBackorder,
    handleReset,
  };
}
