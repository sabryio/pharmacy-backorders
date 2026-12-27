import { useEffect, useState } from "react";
import { isOverdue } from "../lib/format";
import { isActiveStatus } from "../lib/status";
import type { SpecialRequest } from "../lib/types";
import type { WorkspaceSnapshot } from "../rpc/schemas";

function pickInitialRequest(requests: SpecialRequest[]): string | null {
  const overdue = requests.find(isOverdue);
  if (overdue) return overdue.id;
  const active = requests.find((request) => isActiveStatus(request.status));
  if (active) return active.id;
  const first = requests[0];
  if (first) return first.id;
  return null;
}

function resolveSelection(
  current: string | null,
  requests: SpecialRequest[],
): string | null {
  if (current && requests.some((request) => request.id === current)) {
    return current;
  }
  return pickInitialRequest(requests);
}

export function useRequestSelection(snapshot: WorkspaceSnapshot | undefined) {
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!snapshot) return;
    setSelectedRequestId((current) =>
      resolveSelection(current, snapshot.requests),
    );
  }, [snapshot]);

  return [selectedRequestId, setSelectedRequestId] as const;
}
