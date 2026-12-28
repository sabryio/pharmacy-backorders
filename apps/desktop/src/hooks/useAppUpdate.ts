import { useCallback, useRef, useState } from "react";
import { check as checkForTauriUpdate } from "@tauri-apps/plugin-updater";
import { relaunch as relaunchApp } from "@tauri-apps/plugin-process";
import {
  INITIAL_UPDATE_STATE,
  UPDATE_CHECK_TIMEOUT_MS,
  applyDownloadEvent,
  failCheck,
  failInstall,
  isUpdateBusy,
  resolveCheck,
  startCheck,
  startInstall,
  startInstalling,
  updateInfoFromState,
  type UpdateDownloadEvent,
  type UpdateInfo,
  type UpdateState,
} from "../lib/app-update";

export interface UpdateHandle {
  version: string;
  notes: string | null;
  date: string | null;
  downloadAndInstall: (
    onEvent: (event: UpdateDownloadEvent) => void,
  ) => Promise<void>;
}

export interface UpdateClient {
  check: (options: { timeout: number }) => Promise<UpdateHandle | null>;
  relaunch: () => Promise<void>;
}

const defaultUpdateClient: UpdateClient = {
  check: async (options) => {
    const update = await checkForTauriUpdate(options);
    if (!update) return null;
    return {
      version: update.version,
      notes: update.body ?? null,
      date: update.date ?? null,
      downloadAndInstall: async (onEvent) => {
        await update.downloadAndInstall(onEvent);
      },
    };
  },
  relaunch: () => relaunchApp(),
};

function infoOf(handle: UpdateHandle): UpdateInfo {
  return {
    version: handle.version,
    notes: handle.notes,
    date: handle.date,
  };
}

export function useAppUpdate(client: UpdateClient = defaultUpdateClient) {
  const [state, setState] = useState<UpdateState>(INITIAL_UPDATE_STATE);
  const stateRef = useRef<UpdateState>(INITIAL_UPDATE_STATE);
  const updateRef = useRef<UpdateHandle | null>(null);

  const apply = useCallback((next: UpdateState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (isUpdateBusy(stateRef.current)) return;
    const checking = startCheck(stateRef.current);
    if (!checking) return;
    apply(checking);
    try {
      const found = await client.check({ timeout: UPDATE_CHECK_TIMEOUT_MS });
      updateRef.current = found;
      apply(resolveCheck(found ? infoOf(found) : null));
    } catch (error) {
      console.error("Update check failed", error);
      updateRef.current = null;
      apply(failCheck());
    }
  }, [apply, client]);

  const installUpdate = useCallback(async () => {
    const current = stateRef.current;
    if (isUpdateBusy(current)) return;
    let updateInfo: UpdateInfo | null = null;
    if (current.status === "available") updateInfo = current.update;
    else if (current.status === "error" && current.stage === "install") {
      updateInfo = current.update;
    }
    if (!updateInfo) return;

    const handle = updateRef.current;
    if (!handle) {
      apply(failInstall(updateInfo));
      return;
    }

    apply(startInstall(updateInfo));
    try {
      await handle.downloadAndInstall((event) => {
        const next = applyDownloadEvent(stateRef.current, event);
        if (next !== stateRef.current) apply(next);
      });
      const afterDownload = stateRef.current;
      if (afterDownload.status === "downloading") {
        apply(startInstalling(afterDownload.update));
      }
      await client.relaunch();
    } catch (error) {
      console.error("Update install failed", error);
      apply(failInstall(updateInfoFromState(stateRef.current) ?? updateInfo));
    }
  }, [apply, client]);

  return {
    state,
    checkForUpdates,
    installUpdate,
  };
}
