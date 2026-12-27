import type { RequestStatus, SpecialRequest } from "./types";

const DAY_MS = 86_400_000;

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function dayOffset(date: Date, reference: Date = new Date()): number {
  return Math.round(
    (startOfDay(date).getTime() - startOfDay(reference).getTime()) / DAY_MS,
  );
}

export function isToday(iso: string | null): boolean {
  if (!iso) return false;
  return dayOffset(new Date(iso)) === 0;
}

const CLOSED_STATUSES: RequestStatus[] = [
  "ready",
  "collected",
  "cancelled",
];

const RELATIVE_DAY_LABELS: Record<number, string> = {
  0: "Today",
  1: "Tomorrow",
  [-1]: "Yesterday",
};

export function isOverdue(request: SpecialRequest): boolean {
  if (CLOSED_STATUSES.includes(request.status)) return false;
  if (!request.expectedAt) return false;
  return startOfDay(new Date(request.expectedAt)) < startOfDay(new Date());
}

export function formatDay(iso: string | null): string {
  if (!iso) return "No date set";
  const date = new Date(iso);
  return (
    RELATIVE_DAY_LABELS[dayOffset(date)] ??
    date.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    })
  );
}

export function formatFullDate(iso: string | null): string {
  if (!iso) return "No date set";
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatLongDate(date: Date = new Date()): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const RELATIVE_STEPS = [
  { limitMs: 3_600_000, unitMs: 60_000, suffix: "m" },
  { limitMs: 86_400_000, unitMs: 3_600_000, suffix: "h" },
  { limitMs: 604_800_000, unitMs: 86_400_000, suffix: "d" },
];

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "Just now";
  const step = RELATIVE_STEPS.find(({ limitMs }) => diff < limitMs);
  if (!step) {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  }
  return `${Math.floor(diff / step.unitMs)}${step.suffix} ago`;
}

export function progressPercent(
  startIso: string,
  endIso: string | null,
): number {
  if (!endIso) return 0;
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (end <= start) return 100;
  const value = ((Date.now() - start) / (end - start)) * 100;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
