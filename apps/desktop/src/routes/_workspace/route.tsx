import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { Sidebar } from "../../components/Sidebar";
import { useWorkspaceContext } from "../../context/workspace";
import { isActiveStatus } from "../../lib/status";

export const Route = createFileRoute("/_workspace")({
  component: WorkspaceLayout,
});

function WorkspaceLayout() {
  const { theme, setTheme, requests, backorders } = useWorkspaceContext();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const reduceMotion = useReducedMotion();

  const openRequestCount = requests.filter((request) =>
    isActiveStatus(request.status),
  ).length;
  const activeBackorderCount = backorders.filter(
    (backorder) => backorder.state === "active",
  ).length;

  return (
    <>
      <Sidebar
        openRequestCount={openRequestCount}
        activeBackorderCount={activeBackorderCount}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />

      <main
        data-workspace-main=""
        tabIndex={-1}
        className="relative z-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-5 pt-3.75 pb-4.5"
      >
        <motion.div
          key={pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : {
                  duration: 0.24,
                  ease: [0.22, 1, 0.36, 1] as const,
                }
          }
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <Outlet />
        </motion.div>
      </main>
    </>
  );
}
