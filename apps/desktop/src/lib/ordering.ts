import type { SpecialRequest } from "./types";

export function expectedTime(item: { expectedAt: string | null }): number {
  return item.expectedAt
    ? new Date(item.expectedAt).getTime()
    : Number.MAX_SAFE_INTEGER;
}

export function byPriorityThenExpected(
  left: SpecialRequest,
  right: SpecialRequest,
): number {
  if (left.priority !== right.priority) {
    return left.priority === "urgent" ? -1 : 1;
  }
  return expectedTime(left) - expectedTime(right);
}
