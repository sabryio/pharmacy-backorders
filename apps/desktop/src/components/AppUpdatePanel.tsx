import {
  AlertTriangle,
  Check,
  Download,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { useAppUpdate, type UpdateClient } from "../hooks/useAppUpdate";
import {
  downloadPercent,
  formatDownloadProgress,
  isUpdateBusy,
  releaseNotesText,
  type UpdateInfo,
} from "../lib/app-update";
import { cn } from "../lib/cn";
import { formatFullDate } from "../lib/format";
import { Button, Notice } from "./ui";

interface AppUpdatePanelProps {
  client?: UpdateClient;
  devBuild?: boolean;
}

function Spinner() {
  return (
    <LoaderCircle
      className="size-4 motion-safe:animate-spin motion-reduce:animate-none"
      aria-hidden="true"
    />
  );
}

function updateHeading(update: UpdateInfo): string {
  return `Version ${update.version} is available`;
}

export function AppUpdatePanel({
  client,
  devBuild = import.meta.env.DEV,
}: AppUpdatePanelProps) {
  const { state, checkForUpdates, installUpdate } = useAppUpdate(client);
  const busy = isUpdateBusy(state);
  const checkDisabled = devBuild || busy;

  return (
    <div className="flex flex-col gap-2.5 border-t border-line-card pt-3 dark:border-line-card-dark">
      <div>
        <p className="text-[12.5px] font-semibold text-ink dark:text-ink-dark">
          App updates
        </p>
        <p className="mt-0.5 text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
          Updates are checked only when you ask. Nothing runs in the
          background.
        </p>
      </div>

      {state.status === "idle" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={checkForUpdates}
            disabled={checkDisabled}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Check for updates
          </Button>
          {devBuild ? (
            <p className="text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
              Update checks are available in packaged builds.
            </p>
          ) : null}
        </div>
      ) : null}

      {state.status === "checking" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled>
            <Spinner />
            Checking for updates
          </Button>
        </div>
      ) : null}

      {state.status === "upToDate" ? (
        <div className="flex flex-col gap-2">
          <Notice tone="success" icon={<Check className="size-4" />}>
            Pharmacy Backorders is up to date.
          </Notice>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={checkForUpdates}
              disabled={checkDisabled}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Check again
            </Button>
            {devBuild ? (
              <p className="text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
                Update checks are available in packaged builds.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.status === "available" ? (
        <div className="flex flex-col gap-2">
          <Notice tone="info" icon={<Download className="size-4" />}>
            <p className="font-semibold text-ink dark:text-ink-dark">
              {updateHeading(state.update)}
            </p>
            {state.update.date ? (
              <p className="mt-0.5 text-[11px] text-ink-tertiary dark:text-ink-tertiary-dark">
                Released {formatFullDate(state.update.date)}
              </p>
            ) : null}
            {releaseNotesText(state.update) ? (
              <p className="mt-2 whitespace-pre-line text-[12px] leading-[1.5] text-ink-secondary dark:text-ink-secondary-dark">
                {releaseNotesText(state.update)}
              </p>
            ) : null}
          </Notice>
          <div>
            <Button
              variant="primary"
              onClick={installUpdate}
              disabled={busy}
            >
              <Download className="size-4" aria-hidden="true" />
              Download and install
            </Button>
          </div>
        </div>
      ) : null}

      {state.status === "downloading" ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 text-[11.5px] text-ink-secondary dark:text-ink-secondary-dark">
              <Spinner />
              {formatDownloadProgress(
                state.downloadedBytes,
                state.totalBytes,
              )}
            </span>
            <ProgressBar
              downloadedBytes={state.downloadedBytes}
              totalBytes={state.totalBytes}
            />
          </div>
          <div>
            <Button variant="primary" disabled>
              <Spinner />
              Downloading update
            </Button>
          </div>
        </div>
      ) : null}

      {state.status === "installing" ? (
        <div className="flex flex-col gap-2">
          <Notice tone="info" icon={<Spinner />}>
            Installing version {state.update.version}. The app will close and
            reopen with the new version when the installer finishes.
          </Notice>
          <div>
            <Button variant="primary" disabled>
              <Spinner />
              Installing update
            </Button>
          </div>
        </div>
      ) : null}

      {state.status === "error" ? (
        <div className="flex flex-col gap-2">
          <Notice
            tone="danger"
            icon={<AlertTriangle className="size-4" />}
          >
            {state.message}
          </Notice>
          <div>
            <Button
              variant="primary"
              onClick={
                state.stage === "check" ? checkForUpdates : installUpdate
              }
              disabled={state.stage === "check" ? checkDisabled : busy}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProgressBar({
  downloadedBytes,
  totalBytes,
}: {
  downloadedBytes: number;
  totalBytes: number | null;
}) {
  const percent = downloadPercent(downloadedBytes, totalBytes);
  return (
    <div
      role="progressbar"
      aria-label="Downloading update"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
      className="h-1.5 overflow-hidden rounded-full bg-surface-subtle-pressed dark:bg-surface-subtle-pressed-dark"
    >
      {percent !== null ? (
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out motion-reduce:transition-none dark:bg-accent-dark"
          style={{ width: `${percent}%` }}
        />
      ) : (
        <div
          className={cn(
            "h-full w-1/3 rounded-full bg-accent dark:bg-accent-dark",
            "motion-safe:animate-pulse motion-reduce:w-1/2",
          )}
        />
      )}
    </div>
  );
}
