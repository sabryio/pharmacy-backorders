import { describe, expect, it } from "vitest";
import {
  createRequestInputSchema,
  workspaceSnapshotSchema,
} from "./schemas";

const BASE_ORDER = {
  medicine: "Amoxicillin",
  strength: "500 mg",
  form: "Capsules",
  quantity: 1,
  supplierId: "sup-1",
  priority: "routine" as const,
  notes: "",
};

describe("createRequestInputSchema — existing customer branch", () => {
  it("accepts a valid existing customer ID", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "existing", customerId: "CUS-0001" },
    });
    expect(result.success).toBe(true);
  });

  it("rejects blank customer ID", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "existing", customerId: "   " },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Choose a customer.");
  });

  it("trims the customer ID before the blank check", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "existing", customerId: "  CUS-0001  " },
    });
    expect(result.success).toBe(true);
    if (result.success && result.data.customer.mode === "existing") {
      expect(result.data.customer.customerId).toBe("CUS-0001");
    }
  });
});

describe("createRequestInputSchema — new customer branch", () => {
  it("accepts valid new customer input with an address", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: {
        mode: "new",
        name: "Maya Thompson",
        phone: "+1 (555) 013 4471",
        address: "12 Rosewood Lane",
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts valid new customer input with a blank address", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: {
        mode: "new",
        name: "Maya Thompson",
        phone: "+1 (555) 013 4471",
        address: "",
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects when the address key is missing", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "new", name: "Maya Thompson", phone: "+1 (555) 013 4471" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects blank name", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "new", name: "", phone: "+1 (555) 013 4471", address: "" },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Enter the customer name.");
  });

  it("rejects name over 80 characters", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: {
        mode: "new",
        name: "a".repeat(81),
        phone: "+1 (555) 013 4471",
        address: "",
      },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Keep the customer name under 80 characters.");
  });

  it("rejects blank phone", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: { mode: "new", name: "Maya Thompson", phone: "", address: "" },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Enter the customer phone number.");
  });

  it("rejects phone over 40 characters", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: {
        mode: "new",
        name: "Maya Thompson",
        phone: "1".repeat(41),
        address: "",
      },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Keep the phone number under 40 characters.");
  });

  it("rejects address over 200 characters", () => {
    const result = createRequestInputSchema.safeParse({
      ...BASE_ORDER,
      customer: {
        mode: "new",
        name: "Maya Thompson",
        phone: "+1 (555) 013 4471",
        address: "a".repeat(201),
      },
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Keep the address under 200 characters.");
  });
});

const SNAPSHOT = {
  schemaVersion: 2,
  updatedAt: "2026-01-02T03:04:05Z",
  customers: [
    {
      id: "CUS-0001",
      name: "Maya Thompson",
      phone: "+1 (555) 013 4471",
      address: "47 Elm Street",
    },
    {
      id: "CUS-0004",
      name: "Noah Williams",
      phone: "+1 (555) 011 8317",
      address: "",
    },
  ],
  suppliers: [
    {
      id: "sup-1",
      name: "MedLine Distribution",
      contactName: "Sarah Chen",
      phone: "+1 (555) 014 2231",
      email: "orders@medlinedist.example",
      leadTimeDays: 2,
    },
  ],
  requests: [
    {
      id: "SO-2049",
      medicine: "Amoxicillin",
      strength: "500 mg",
      form: "Capsules",
      quantity: 1,
      customerId: "CUS-0001",
      supplierId: "sup-1",
      status: "requested",
      priority: "routine",
      requestedAt: "2026-01-02T00:00:00Z",
      expectedAt: null,
      notes: "",
      activity: [],
    },
  ],
  backorders: [],
  counters: { request: 2050, customer: 10 },
};

describe("workspaceSnapshotSchema — version 2 contract", () => {
  it("accepts a version 2 snapshot with customers, counters, and customer IDs", () => {
    const result = workspaceSnapshotSchema.safeParse(SNAPSHOT);
    expect(result.success).toBe(true);
  });

  it("rejects schema version 1", () => {
    const result = workspaceSnapshotSchema.safeParse({
      ...SNAPSHOT,
      schemaVersion: 1,
    });
    expect(result.success).toBe(false);
  });

  it("requires the customers array", () => {
    const { customers: _customers, ...withoutCustomers } = SNAPSHOT;
    const result = workspaceSnapshotSchema.safeParse(withoutCustomers);
    expect(result.success).toBe(false);
  });

  it("requires counters with both request and customer values", () => {
    const result = workspaceSnapshotSchema.safeParse({
      ...SNAPSHOT,
      counters: { request: 2050 },
    });
    expect(result.success).toBe(false);
  });

  it("requires customerId on requests", () => {
    const { customerId: _customerId, ...withoutCustomerId } =
      SNAPSHOT.requests[0];
    const result = workspaceSnapshotSchema.safeParse({
      ...SNAPSHOT,
      requests: [withoutCustomerId],
    });
    expect(result.success).toBe(false);
  });
});
