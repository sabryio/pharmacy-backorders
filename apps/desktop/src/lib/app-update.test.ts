import { describe, expect, it } from "vitest";
import {
  CHECK_ERROR_MESSAGE,
  INITIAL_UPDATE_STATE,
  INSTALL_ERROR_MESSAGE,
  applyDownloadEvent,
  canStartCheck,
  downloadPercent,
  failCheck,
  failInstall,
  formatDownloadProgress,
  isUpdateBusy,
  releaseNotesText,
  resolveCheck,
  startCheck,
  startInstall,
  startInstalling,
  updateInfoFromState,
  type UpdateInfo,
  type UpdateState,
} from "./app-update";

const update: UpdateInfo = {
  version: "1.2.3",
  notes: "Fixes the backorder sync.",
  date: "2026-12-28T10:00:00Z",
};

describe("app update state", () => {
  it("starts idle and only allows checks from idle, up to date, or check errors", () => {
    expect(INITIAL_UPDATE_STATE).toEqual({ status: "idle" });
    expect(canStartCheck(INITIAL_UPDATE_STATE)).toBe(true);
    expect(canStartCheck({ status: "upToDate" })).toBe(true);
    expect(canStartCheck(failCheck())).toBe(true);
    expect(canStartCheck({ status: "available", update })).toBe(false);
    expect(canStartCheck(startInstall(update))).toBe(false);
    expect(canStartCheck(startInstalling(update))).toBe(false);
    expect(canStartCheck(failInstall(update))).toBe(false);
    expect(startCheck({ status: "checking" })).toBeNull();
    expect(startCheck(INITIAL_UPDATE_STATE)).toEqual({ status: "checking" });
  });

  it("resolves checks to up to date or available", () => {
    expect(resolveCheck(null)).toEqual({ status: "upToDate" });
    expect(resolveCheck(update)).toEqual({ status: "available", update });
    expect(failCheck()).toEqual({
      status: "error",
      stage: "check",
      message: CHECK_ERROR_MESSAGE,
      update: null,
    });
  });

  it("moves from available to downloading to installing on download events", () => {
    const downloading = startInstall(update);
    expect(downloading).toEqual({
      status: "downloading",
      update,
      downloadedBytes: 0,
      totalBytes: null,
    });

    const started = applyDownloadEvent(downloading, {
      event: "Started",
      data: { contentLength: 1000 },
    });
    expect(started).toEqual({
      status: "downloading",
      update,
      downloadedBytes: 0,
      totalBytes: 1000,
    });

    const halfway = applyDownloadEvent(started, {
      event: "Progress",
      data: { chunkLength: 500 },
    });
    expect(halfway).toEqual({
      status: "downloading",
      update,
      downloadedBytes: 500,
      totalBytes: 1000,
    });

    const finished = applyDownloadEvent(halfway, { event: "Finished" });
    expect(finished).toEqual({ status: "installing", update });
  });

  it("keeps total unknown when the download does not report a size", () => {
    const downloading = startInstall(update);
    const started = applyDownloadEvent(downloading, {
      event: "Started",
      data: {},
    });
    expect(started).toEqual({
      status: "downloading",
      update,
      downloadedBytes: 0,
      totalBytes: null,
    });
    const progressed = applyDownloadEvent(started, {
      event: "Progress",
      data: { chunkLength: 120 },
    });
    expect(progressed).toEqual({
      status: "downloading",
      update,
      downloadedBytes: 120,
      totalBytes: null,
    });
  });

  it("ignores download events outside the downloading state", () => {
    expect(
      applyDownloadEvent({ status: "available", update }, { event: "Finished" }),
    ).toEqual({ status: "available", update });
  });

  it("keeps the update info on install failure and marks busy states", () => {
    expect(failInstall(update)).toEqual({
      status: "error",
      stage: "install",
      message: INSTALL_ERROR_MESSAGE,
      update,
    });
    expect(isUpdateBusy({ status: "checking" })).toBe(true);
    expect(isUpdateBusy(startInstall(update))).toBe(true);
    expect(isUpdateBusy(startInstalling(update))).toBe(true);
    expect(isUpdateBusy({ status: "available", update })).toBe(false);
    expect(isUpdateBusy(failInstall(update))).toBe(false);
    expect(updateInfoFromState(failInstall(update))).toEqual(update);
    expect(updateInfoFromState({ status: "idle" })).toBeNull();
  });
});

describe("update progress formatting", () => {
  it("returns a rounded percentage only when the total is known", () => {
    expect(downloadPercent(0, null)).toBeNull();
    expect(downloadPercent(0, 0)).toBeNull();
    expect(downloadPercent(0, 1000)).toBe(0);
    expect(downloadPercent(333, 1000)).toBe(33);
    expect(downloadPercent(500, 1000)).toBe(50);
    expect(downloadPercent(2000, 1000)).toBe(100);
  });

  it("formats progress text with and without a total", () => {
    expect(formatDownloadProgress(500, 1000)).toBe("Downloading update 50%");
    expect(formatDownloadProgress(500, null)).toBe("Downloading update");
  });

  it("trims release notes and treats empty notes as absent", () => {
    expect(releaseNotesText(update)).toBe("Fixes the backorder sync.");
    expect(releaseNotesText({ ...update, notes: "  \n " })).toBeNull();
    expect(releaseNotesText({ ...update, notes: null })).toBeNull();
  });

  it("keeps the state shape stable through a full failure path", () => {
    const states: UpdateState[] = [
      INITIAL_UPDATE_STATE,
      { status: "checking" },
      failCheck(),
      startInstall(update),
      failInstall(update),
      startInstalling(update),
    ];
    expect(states.map((state) => state.status)).toEqual([
      "idle",
      "checking",
      "error",
      "downloading",
      "error",
      "installing",
    ]);
  });
});
