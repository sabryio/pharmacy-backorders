import type { Tone } from "./types";

interface TitleStatusInput {
  failed: boolean;
  hasSnapshot: boolean;
  overdueCount: number;
  activeCount: number;
}

export interface TitleStatus {
  label: string;
  tone: Tone;
  title: string;
}

function orderNoun(count: number): string {
  return count === 1 ? "order" : "orders";
}

function overdueStatus(count: number): TitleStatus {
  const verb = count === 1 ? "is" : "are";
  return {
    label: `${count} overdue`,
    tone: "danger",
    title: `${count} special ${orderNoun(count)} ${verb} past the expected date`,
  };
}

function openStatus(count: number): TitleStatus {
  return {
    label: `${count} open`,
    tone: "info",
    title: `${count} open special ${orderNoun(count)}`,
  };
}

function readyStatus(overdueCount: number, activeCount: number): TitleStatus {
  if (overdueCount > 0) return overdueStatus(overdueCount);
  if (activeCount > 0) return openStatus(activeCount);
  return {
    label: "All caught up",
    tone: "success",
    title: "No open special orders",
  };
}

export function resolveTitleStatus({
  failed,
  hasSnapshot,
  overdueCount,
  activeCount,
}: TitleStatusInput): TitleStatus {
  if (failed) {
    return {
      label: "Workspace unavailable",
      tone: "danger",
      title: "The workspace could not be loaded",
    };
  }
  if (!hasSnapshot) {
    return {
      label: "Loading workspace",
      tone: "info",
      title: "Loading the pharmacy workspace",
    };
  }
  return readyStatus(overdueCount, activeCount);
}
