import { createFileRoute } from "@tanstack/react-router";
import { SettingsView } from "../../components/SettingsView";
import { useWorkspaceContext } from "../../context/workspace";
import { VIEW_LABEL } from "../../lib/routes";

export const Route = createFileRoute("/_workspace/settings")({
  staticData: { title: VIEW_LABEL.settings },
  component: SettingsRoute,
});

function SettingsRoute() {
  const {
    theme,
    setTheme,
    realtimeStatus,
    requests,
    backorders,
    handleReset,
  } = useWorkspaceContext();

  return (
    <SettingsView
      theme={theme}
      realtimeStatus={realtimeStatus}
      onSetTheme={setTheme}
      requestCount={requests.length}
      backorderCount={backorders.length}
      onResetData={handleReset}
    />
  );
}
