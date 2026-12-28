import { createFileRoute } from "@tanstack/react-router";
import bundledChangelog from "../../data/changelog.json";
import { parseChangelog, buildTimeline } from "../../lib/changelog";
import { VIEW_LABEL } from "../../lib/routes";
import { WhatsNewView } from "../../components/WhatsNewView";
import { useAppVersion } from "../../hooks/useAppVersion";

const parseResult = parseChangelog(bundledChangelog);
const parsedReleases = parseResult.ok ? parseResult.releases : null;

export const Route = createFileRoute("/_workspace/whats-new")({
  staticData: { title: VIEW_LABEL.whatsNew },
  component: WhatsNewRoute,
});

function WhatsNewRoute() {
  const runtimeVersion = useAppVersion();
  const entries =
    parsedReleases !== null
      ? buildTimeline(parsedReleases, runtimeVersion)
      : null;
  return <WhatsNewView entries={entries} />;
}
