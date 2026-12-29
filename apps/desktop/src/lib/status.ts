import type {
  BackorderState,
  RequestStatus,
  Tone,
} from "./types";

export const REQUEST_STATUS_META: Record<
  RequestStatus,
  { label: string; short: string; tone: Tone }
> = {
  requested: { label: "Requested", short: "Requested", tone: "info" },
  confirmed: {
    label: "Supplier confirmed",
    short: "Confirmed",
    tone: "warning",
  },
  ordered: { label: "Ordered", short: "Ordered", tone: "info" },
  in_transit: { label: "In transit", short: "In transit", tone: "info" },
  ready: { label: "Ready for pickup", short: "Ready", tone: "success" },
  collected: { label: "Collected", short: "Collected", tone: "neutral" },
  cancelled: { label: "Cancelled", short: "Cancelled", tone: "neutral" },
};

export const STATUS_FLOW: RequestStatus[] = [
  "requested",
  "confirmed",
  "ordered",
  "in_transit",
  "ready",
];

const ACTIVE_STATUSES: RequestStatus[] = [
  "requested",
  "confirmed",
  "ordered",
  "in_transit",
  "ready",
];

export const WAITING_STATUSES: RequestStatus[] = [
  "requested",
  "confirmed",
];

export function isActiveStatus(status: RequestStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export const NEXT_STEP: Partial<
  Record<RequestStatus, { next: RequestStatus; label: string }>
> = {
  requested: { next: "confirmed", label: "Confirm with supplier" },
  confirmed: { next: "ordered", label: "Mark as ordered" },
  ordered: { next: "in_transit", label: "Mark in transit" },
  in_transit: { next: "ready", label: "Mark ready for pickup" },
  ready: { next: "collected", label: "Mark collected" },
};


export const BACKORDER_STATE_META: Record<
  BackorderState,
  { label: string; tone: Tone }
> = {
  active: { label: "Active shortage", tone: "warning" },
  resolved: { label: "Resolved", tone: "success" },
};

export const BACKORDER_TOGGLE_LABEL: Record<BackorderState, string> = {
  active: "Resolve",
  resolved: "Reopen",
};
