import { NEXT_STEP } from "../lib/status";
import type {
  Backorder,
  CreateRequestInput,
  RequestStatus,
  SpecialRequest,
} from "../lib/types";
import type { WorkspaceSnapshot } from "../rpc/schemas";

type MutationKey =
  | "advance"
  | "cancel"
  | "toggleBackorder"
  | "create"
  | "reset"
  | "delete";

interface QueryState {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
}

interface Calls {
  advance: string[];
  cancel: string[];
  toggleBackorder: string[];
  create: CreateRequestInput[];
  reset: number;
  delete: number;
}

let version = 0;
const listeners = new Set<() => void>();
let snapshot: WorkspaceSnapshot | undefined;
let queryState: QueryState = {
  isPending: true,
  isError: false,
  error: null,
  isFetching: true,
};
let pendingError: Partial<Record<MutationKey, Error>> = {};
let calls: Calls = emptyCalls();

function emptyCalls(): Calls {
  return {
    advance: [],
    cancel: [],
    toggleBackorder: [],
    create: [],
    reset: 0,
    delete: 0,
  };
}

function notify(): void {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function currentVersion(): number {
  return version;
}

function query() {
  return {
    data: snapshot,
    isPending: queryState.isPending,
    isError: queryState.isError,
    error: queryState.error,
    isFetching: queryState.isFetching,
    refetch: async () => {
      if (queryState.isError && snapshot) {
        queryState = {
          isPending: false,
          isError: false,
          error: null,
          isFetching: false,
        };
        notify();
      }
      return { data: snapshot };
    },
  };
}

function setReady(next: WorkspaceSnapshot): void {
  snapshot = next;
  queryState = {
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
  };
  notify();
}

function setLoading(): void {
  snapshot = undefined;
  queryState = {
    isPending: true,
    isError: false,
    error: null,
    isFetching: true,
  };
  notify();
}

function setFailed(error: unknown): void {
  snapshot = undefined;
  queryState = {
    isPending: false,
    isError: true,
    error,
    isFetching: false,
  };
  notify();
}

function reset(): void {
  snapshot = undefined;
  queryState = {
    isPending: true,
    isError: false,
    error: null,
    isFetching: true,
  };
  pendingError = {};
  calls = emptyCalls();
  version = 0;
}

function failNext(key: MutationKey, error: Error): void {
  pendingError = { ...pendingError, [key]: error };
}

function takeError(key: MutationKey): Error | undefined {
  const error = pendingError[key];
  if (!error) return undefined;
  const rest = { ...pendingError };
  delete rest[key];
  pendingError = rest;
  return error;
}

function replaceRequest(
  id: string,
  update: (request: SpecialRequest) => SpecialRequest,
): WorkspaceSnapshot {
  if (!snapshot) throw new Error("No workspace snapshot is loaded.");
  const next: WorkspaceSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
    requests: snapshot.requests.map((request) =>
      request.id === id ? update(request) : request,
    ),
  };
  setReady(next);
  return next;
}

function replaceBackorder(
  id: string,
  update: (backorder: Backorder) => Backorder,
): WorkspaceSnapshot {
  if (!snapshot) throw new Error("No workspace snapshot is loaded.");
  const next: WorkspaceSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
    backorders: snapshot.backorders.map((backorder) =>
      backorder.id === id ? update(backorder) : backorder,
    ),
  };
  setReady(next);
  return next;
}

async function advance(id: string): Promise<WorkspaceSnapshot> {
  calls.advance.push(id);
  const error = takeError("advance");
  if (error) throw error;
  if (!snapshot) throw new Error("No workspace snapshot is loaded.");
  const request = snapshot.requests.find((item) => item.id === id);
  const nextStatus: RequestStatus | undefined = request
    ? NEXT_STEP[request.status]?.next
    : undefined;
  if (!nextStatus) return snapshot;
  return replaceRequest(id, (request) => ({
    ...request,
    status: nextStatus,
  }));
}

async function cancel(id: string): Promise<WorkspaceSnapshot> {
  calls.cancel.push(id);
  const error = takeError("cancel");
  if (error) throw error;
  return replaceRequest(id, (request) => ({
    ...request,
    status: "cancelled",
  }));
}

async function toggleBackorder(id: string): Promise<WorkspaceSnapshot> {
  calls.toggleBackorder.push(id);
  const error = takeError("toggleBackorder");
  if (error) throw error;
  return replaceBackorder(id, (backorder) => ({
    ...backorder,
    state: backorder.state === "active" ? "resolved" : "active",
  }));
}

async function create(
  input: CreateRequestInput,
): Promise<WorkspaceSnapshot> {
  calls.create.push(input);
  const error = takeError("create");
  if (error) throw error;
  if (!snapshot) throw new Error("No workspace snapshot is loaded.");
  return snapshot;
}

async function resetWorkspace(): Promise<WorkspaceSnapshot> {
  calls.reset += 1;
  const error = takeError("reset");
  if (error) throw error;
  if (!snapshot) throw new Error("No workspace snapshot is loaded.");
  setReady(snapshot);
  return snapshot;
}

async function deleteWorkspace(): Promise<void> {
  calls.delete += 1;
  const error = takeError("delete");
  if (error) throw error;
}

export const appQuery = {
  subscribe,
  version: currentVersion,
  query,
  setReady,
  setLoading,
  setFailed,
  reset,
  failNext,
  advance,
  cancel,
  toggleBackorder,
  create,
  resetWorkspace,
  deleteWorkspace,
  get calls(): Calls {
    return calls;
  },
};
