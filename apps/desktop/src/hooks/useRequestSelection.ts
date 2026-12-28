import { useEffect, useState } from "react";
import { resolveRequestSelection } from "../lib/request-selection";
import type { WorkspaceSnapshot } from "../rpc/schemas";

export function useRequestSelection(snapshot: WorkspaceSnapshot | undefined) {
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!snapshot) return;
    setSelectedRequestId((current) =>
      resolveRequestSelection(current, snapshot.requests),
    );
  }, [snapshot]);

  return [selectedRequestId, setSelectedRequestId] as const;
}
