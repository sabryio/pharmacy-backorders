import { isOverdue } from "./format";
import { isActiveStatus } from "./status";
import type { SpecialRequest } from "./types";

function pickInitialRequest(requests: SpecialRequest[]): string | null {
  const overdue = requests.find(isOverdue);
  if (overdue) return overdue.id;
  const active = requests.find((request) => isActiveStatus(request.status));
  if (active) return active.id;
  return requests[0]?.id ?? null;
}

/** Keeps a requested order selected when it exists, otherwise picks the first focus order. */
export function resolveRequestSelection(
  requestedId: string | null,
  requests: SpecialRequest[],
): string | null {
  if (
    requestedId &&
    requests.some((request) => request.id === requestedId)
  ) {
    return requestedId;
  }
  return pickInitialRequest(requests);
}
