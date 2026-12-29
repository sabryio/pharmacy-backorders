import { createContext, useContext } from "react";
import type { CommandWorkspaceState } from "../commands/types";
import type { WorkspaceRealtimeStatus } from "../hooks/useWorkspaceRealtime";
import type {
  Backorder,
  CreateRequestInput,
  Customer,
  SpecialRequest,
  Supplier,
  Theme,
} from "../lib/types";

export interface WorkspaceContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  workspaceState: CommandWorkspaceState;
  realtimeStatus: WorkspaceRealtimeStatus;
  customers: Customer[];
  suppliers: Supplier[];
  requests: SpecialRequest[];
  backorders: Backorder[];
  selectedRequestId: string | null;
  setSelectedRequestId: (id: string | null) => void;
  handleCreate: (input: CreateRequestInput) => Promise<SpecialRequest | null>;
  handleAdvance: (id: string) => void;
  handleCancel: (id: string) => void;
  handleToggleBackorder: (id: string) => void;
  handleReset: () => Promise<boolean>;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);

export function useWorkspaceContext(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspaceContext must be used inside the workspace route");
  }
  return context;
}
