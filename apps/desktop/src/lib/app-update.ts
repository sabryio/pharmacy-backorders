export interface UpdateInfo {
  version: string;
  notes: string | null;
  date: string | null;
}

export type UpdateDownloadEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength: number } }
  | { event: "Finished" };

export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "upToDate" }
  | { status: "available"; update: UpdateInfo }
  | {
      status: "downloading";
      update: UpdateInfo;
      downloadedBytes: number;
      totalBytes: number | null;
    }
  | { status: "installing"; update: UpdateInfo }
  | {
      status: "error";
      stage: "check" | "install";
      message: string;
      update: UpdateInfo | null;
    };

export const UPDATE_CHECK_TIMEOUT_MS = 15000;
export const CHECK_ERROR_MESSAGE =
  "Could not check for updates. Check your connection and try again.";
export const INSTALL_ERROR_MESSAGE =
  "Could not download or install the update. Check your connection and try again.";

export const INITIAL_UPDATE_STATE: UpdateState = { status: "idle" };

export function isUpdateBusy(state: UpdateState): boolean {
  return (
    state.status === "checking" ||
    state.status === "downloading" ||
    state.status === "installing"
  );
}

export function canStartCheck(state: UpdateState): boolean {
  return (
    state.status === "idle" ||
    state.status === "upToDate" ||
    (state.status === "error" && state.stage === "check")
  );
}

export function startCheck(state: UpdateState): UpdateState | null {
  if (!canStartCheck(state)) return null;
  return { status: "checking" };
}

export function resolveCheck(result: UpdateInfo | null): UpdateState {
  if (result === null) return { status: "upToDate" };
  return { status: "available", update: result };
}

export function failCheck(): UpdateState {
  return {
    status: "error",
    stage: "check",
    message: CHECK_ERROR_MESSAGE,
    update: null,
  };
}

export function startInstall(update: UpdateInfo): UpdateState {
  return {
    status: "downloading",
    update,
    downloadedBytes: 0,
    totalBytes: null,
  };
}

export function applyDownloadEvent(
  state: UpdateState,
  event: UpdateDownloadEvent,
): UpdateState {
  if (state.status !== "downloading") return state;
  if (event.event === "Started") {
    const contentLength = event.data.contentLength;
    const totalBytes =
      typeof contentLength === "number" &&
      Number.isFinite(contentLength) &&
      contentLength > 0
        ? contentLength
        : null;
    return { ...state, totalBytes };
  }
  if (event.event === "Progress") {
    const chunk = Number.isFinite(event.data.chunkLength)
      ? Math.max(0, event.data.chunkLength)
      : 0;
    return { ...state, downloadedBytes: state.downloadedBytes + chunk };
  }
  return { status: "installing", update: state.update };
}

export function startInstalling(update: UpdateInfo): UpdateState {
  return { status: "installing", update };
}

export function failInstall(update: UpdateInfo | null): UpdateState {
  return {
    status: "error",
    stage: "install",
    message: INSTALL_ERROR_MESSAGE,
    update,
  };
}

export function updateInfoFromState(state: UpdateState): UpdateInfo | null {
  if (
    state.status === "available" ||
    state.status === "downloading" ||
    state.status === "installing"
  ) {
    return state.update;
  }
  if (state.status === "error") return state.update;
  return null;
}

export function downloadPercent(
  downloadedBytes: number,
  totalBytes: number | null,
): number | null {
  if (totalBytes === null || totalBytes <= 0) return null;
  const raw = (downloadedBytes / totalBytes) * 100;
  if (!Number.isFinite(raw)) return null;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function formatDownloadProgress(
  downloadedBytes: number,
  totalBytes: number | null,
): string {
  const percent = downloadPercent(downloadedBytes, totalBytes);
  return percent === null
    ? "Downloading update"
    : `Downloading update ${percent}%`;
}

export function releaseNotesText(info: UpdateInfo): string | null {
  const notes = info.notes?.trim();
  return notes ? notes : null;
}
