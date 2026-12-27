import { implement } from "@orpc/server";
import { contract } from "../contract";
import {
  SCHEMA_VERSION,
  workspaceSnapshotSchema,
  type CreateRequestInput,
  type RequestPriority,
  type RequestStatus,
  type SpecialRequest,
  type Supplier,
  type WorkspaceSnapshot,
} from "../schemas";
import { createSeedWorkspace } from "./seed";

const STORAGE_KEY = "pharmacy-backorders.workspace.v1";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function latency(): Promise<void> {
  return sleep(110 + Math.random() * 150);
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function cloneSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return structuredClone(snapshot);
}

let cache: WorkspaceSnapshot | null = null;
let revision = 0;
const listeners = new Set<() => void>();

function parseStoredWorkspace(raw: string): WorkspaceSnapshot | null {
  const parsed = workspaceSnapshotSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) return null;
  if (parsed.data.schemaVersion !== SCHEMA_VERSION) return null;
  return parsed.data;
}

function readStoredWorkspace(): WorkspaceSnapshot | null {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return parseStoredWorkspace(raw);
  } catch {
    // Fall through to a clean seeded workspace.
    return null;
  }
}

function loadWorkspace(): WorkspaceSnapshot {
  if (cache) {
    return cache;
  }
  const stored = readStoredWorkspace();
  if (stored) {
    cache = stored;
    return cache;
  }
  cache = createSeedWorkspace();
  persist(cache);
  return cache;
}

function persist(snapshot: WorkspaceSnapshot): void {
  cache = snapshot;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Persistence is best-effort when storage is full or unavailable.
  }
  revision += 1;
  for (const listener of [...listeners]) listener();
}

function commit(mutator: (draft: WorkspaceSnapshot) => void): WorkspaceSnapshot {
  const draft = cloneSnapshot(loadWorkspace());
  mutator(draft);
  draft.updatedAt = new Date().toISOString();
  persist(draft);
  return cloneSnapshot(draft);
}

function waitForWorkspaceChange(
  seenRevision: number,
  signal?: AbortSignal,
): Promise<void> {
  if (revision !== seenRevision || signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const finish = () => {
      listeners.delete(onChange);
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    const onChange = () => finish();
    const onAbort = () => finish();
    listeners.add(onChange);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function* watchWorkspace(
  signal?: AbortSignal,
): AsyncGenerator<WorkspaceSnapshot> {
  const first = cloneSnapshot(loadWorkspace());
  let seenRevision = revision;
  yield first;
  while (!signal?.aborted) {
    await waitForWorkspaceChange(seenRevision, signal);
    if (signal?.aborted) return;
    seenRevision = revision;
    yield cloneSnapshot(loadWorkspace());
  }
}

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function nextRequestCode(draft: WorkspaceSnapshot): string {
  let highest = draft.counters.request - 1;
  for (const request of draft.requests) {
    const value = Number(request.id.split("-")[1]);
    if (Number.isFinite(value) && value > highest) {
      highest = value;
    }
  }
  const next = highest + 1;
  draft.counters.request = next + 1;
  return `SO-${String(next).padStart(4, "0")}`;
}

const ADVANCE_STEP: Partial<Record<RequestStatus, RequestStatus>> = {
  requested: "confirmed",
  confirmed: "ordered",
  ordered: "in_transit",
  in_transit: "ready",
  ready: "collected",
};

const DEFAULT_ADVANCE_COPY = {
  title: "Status updated",
  detail: "Request status was updated.",
};

const ADVANCE_COPY: Partial<
  Record<RequestStatus, { title: string; detail: string }>
> = {
  confirmed: {
    title: "Supplier confirmed",
    detail: "Supplier confirmed stock and the dispatch window.",
  },
  ordered: {
    title: "Ordered",
    detail: "Purchase order sent to the supplier.",
  },
  in_transit: {
    title: "In transit",
    detail: "Supplier dispatched the item for delivery.",
  },
  ready: {
    title: "Ready for pickup",
    detail: "Customer notified that the item is ready to collect.",
  },
  collected: {
    title: "Collected",
    detail: "Handed to the customer and the pickup log was signed.",
  },
};

function advanceCopy(next: RequestStatus): { title: string; detail: string } {
  return ADVANCE_COPY[next] ?? DEFAULT_ADVANCE_COPY;
}

interface NotFoundErrors {
  NOT_FOUND: (options: {
    data: { entity: string; id: string };
    message?: string;
  }) => Error;
}

function findRequestOrThrow(
  draft: WorkspaceSnapshot,
  id: string,
  errors: NotFoundErrors,
): SpecialRequest {
  const request = draft.requests.find((item) => item.id === id);
  if (!request) {
    throw errors.NOT_FOUND({
      data: { entity: "Special order", id },
      message: `${id} was not found.`,
    });
  }
  return request;
}

function requireSupplier(
  draft: WorkspaceSnapshot,
  supplierId: string,
  errors: NotFoundErrors,
): Supplier {
  const supplier = draft.suppliers.find((item) => item.id === supplierId);
  if (!supplier) {
    throw errors.NOT_FOUND({
      data: { entity: "Supplier", id: supplierId },
      message: "The selected supplier was not found.",
    });
  }
  return supplier;
}

function textOr(value: string, fallback: string): string {
  return value || fallback;
}

function dayLabel(count: number): string {
  return count === 1 ? "day" : "days";
}

function leadDaysFor(supplier: Supplier, priority: RequestPriority): number {
  const adjustment = priority === "urgent" ? 1 : 0;
  return Math.max(1, supplier.leadTimeDays - adjustment);
}

function expectedDate(now: Date, leadDays: number): string {
  const expected = new Date(now);
  expected.setDate(expected.getDate() + leadDays);
  expected.setHours(12, 0, 0, 0);
  return expected.toISOString();
}

function createRequest(
  draft: WorkspaceSnapshot,
  values: CreateRequestInput,
  errors: NotFoundErrors,
): void {
  const supplier = requireSupplier(draft, values.supplierId, errors);
  const now = new Date();
  const createdAt = now.toISOString();
  const leadDays = leadDaysFor(supplier, values.priority);
  const id = nextRequestCode(draft);
  draft.requests.unshift({
    id,
    medicine: values.medicine,
    strength: textOr(values.strength, "Standard"),
    form: textOr(values.form, "Item"),
    quantity: values.quantity,
    customerName: values.customerName,
    customerPhone: values.customerPhone,
    supplierId: supplier.id,
    status: "requested",
    priority: values.priority,
    requestedAt: createdAt,
    expectedAt: expectedDate(now, leadDays),
    notes: values.notes,
    activity: [
      {
        id: uid("act"),
        at: createdAt,
        actor: "You",
        title: "Request created",
        detail: `Logged with ${supplier.name}. Supplier lead time is ${supplier.leadTimeDays} ${dayLabel(supplier.leadTimeDays)}.`,
      },
    ],
  });
}

/**
 * In-process mock implementation of the shared oRPC contract.
 *
 * The handlers validate the same Zod inputs the desktop commands will receive
 * and keep a seeded, localStorage-backed workspace so every screen is usable
 * before a native repository layer lands.
 */
function createMockRouter() {
  const os = implement(contract);

  return os.router({
    workspace_watch: os.workspace_watch.handler(({ signal }) =>
      watchWorkspace(signal),
    ),

    workspace_reset: os.workspace_reset.handler(async () => {
      await sleep(240);
      const fresh = createSeedWorkspace();
      persist(fresh);
      return cloneSnapshot(fresh);
    }),

    request_create: os.request_create.handler(async ({ input, errors }) => {
      await latency();
      return commit((draft) => createRequest(draft, input.input, errors));
    }),

    request_advance: os.request_advance.handler(async ({ input, errors }) => {
      await latency();
      return commit((draft) => {
        const request = findRequestOrThrow(draft, input.input.id, errors);
        const next = ADVANCE_STEP[request.status];
        if (!next) {
          throw errors.INVALID_STATE({
            data: { reason: "This request has no further status steps." },
            message: "This request cannot be advanced any further.",
          });
        }
        const copy = advanceCopy(next);
        request.status = next;
        request.activity = [
          ...request.activity,
          {
            id: uid("act"),
            at: nowIso(),
            actor: "You",
            title: copy.title,
            detail: copy.detail,
          },
        ];
      });
    }),

    request_cancel: os.request_cancel.handler(async ({ input, errors }) => {
      await latency();
      return commit((draft) => {
        const request = findRequestOrThrow(draft, input.input.id, errors);
        if (
          request.status === "ready" ||
          request.status === "collected" ||
          request.status === "cancelled"
        ) {
          throw errors.INVALID_STATE({
            data: {
              reason: "Ready, collected, or cancelled requests cannot be cancelled.",
            },
            message: "This request cannot be cancelled at this stage.",
          });
        }
        request.status = "cancelled";
        request.activity = [
          ...request.activity,
          {
            id: uid("act"),
            at: nowIso(),
            actor: "You",
            title: "Cancelled",
            detail: "Request cancelled by the pharmacy team.",
          },
        ];
      });
    }),

    backorder_toggle: os.backorder_toggle.handler(async ({ input, errors }) => {
      await latency();
      return commit((draft) => {
        const backorder = draft.backorders.find(
          (item) => item.id === input.input.id,
        );
        if (!backorder) {
          throw errors.NOT_FOUND({
            data: { entity: "Backorder", id: input.input.id },
            message: `${input.input.id} was not found.`,
          });
        }
        backorder.state = backorder.state === "active" ? "resolved" : "active";
      });
    }),
  });
}

export const mockRouter = createMockRouter();
