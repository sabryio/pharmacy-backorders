import { z } from "zod";

/**
 * Domain schemas for the pharmacy workspace.
 *
 * Zod is the single source of truth: contract inputs and outputs, the Tauri
 * wire payloads, and UI code all derive their types with `z.infer`.
 */

const SCHEMA_VERSION = 2;

/* -------------------------------------------------------------------------- */
/*  UI enums                                                                  */
/* -------------------------------------------------------------------------- */

const themeSchema = z.enum(["light", "dark"]);
export type Theme = z.infer<typeof themeSchema>;

const viewIdSchema = z.enum([
  "overview",
  "requests",
  "backorders",
  "suppliers",
  "whatsNew",
  "settings",
]);
export type ViewId = z.infer<typeof viewIdSchema>;

const toneSchema = z.enum(["neutral", "info", "success", "warning", "danger"]);
export type Tone = z.infer<typeof toneSchema>;

/* -------------------------------------------------------------------------- */
/*  Domain enums                                                              */
/* -------------------------------------------------------------------------- */

const requestStatusSchema = z.enum([
  "requested",
  "confirmed",
  "ordered",
  "in_transit",
  "ready",
  "collected",
  "cancelled",
]);
export type RequestStatus = z.infer<typeof requestStatusSchema>;

const requestPrioritySchema = z.enum(["routine", "urgent"]);
export type RequestPriority = z.infer<typeof requestPrioritySchema>;

const backorderStateSchema = z.enum(["active", "resolved"]);
export type BackorderState = z.infer<typeof backorderStateSchema>;

/* -------------------------------------------------------------------------- */
/*  Records                                                                   */
/* -------------------------------------------------------------------------- */

const activityEntrySchema = z.object({
  id: z.string().min(1),
  at: z.string().min(1),
  actor: z.string(),
  title: z.string(),
  detail: z.string().optional(),
});

const customerSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
});
export type Customer = z.infer<typeof customerSchema>;

const specialRequestSchema = z.object({
  id: z.string().min(1),
  medicine: z.string(),
  strength: z.string(),
  form: z.string(),
  quantity: z.number().int().min(1),
  customerId: z.string(),
  supplierId: z.string(),
  status: requestStatusSchema,
  priority: requestPrioritySchema,
  requestedAt: z.string(),
  expectedAt: z.string().nullable(),
  notes: z.string(),
  activity: z.array(activityEntrySchema),
});
export type SpecialRequest = z.infer<typeof specialRequestSchema>;

const supplierSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  contactName: z.string(),
  phone: z.string(),
  email: z.string(),
  leadTimeDays: z.number().int().min(1),
});
export type Supplier = z.infer<typeof supplierSchema>;

const backorderSchema = z.object({
  id: z.string().min(1),
  medicine: z.string(),
  strength: z.string(),
  form: z.string(),
  supplierId: z.string(),
  state: backorderStateSchema,
  startedAt: z.string(),
  expectedAt: z.string().nullable(),
  affectedRequestIds: z.array(z.string()),
  note: z.string(),
});
export type Backorder = z.infer<typeof backorderSchema>;

/* -------------------------------------------------------------------------- */
/*  Commands                                                                  */
/* -------------------------------------------------------------------------- */

const existingCustomerInputSchema = z.object({
  mode: z.literal("existing"),
  customerId: z.string().trim().min(1, "Choose a customer."),
});

const newCustomerInputSchema = z.object({
  mode: z.literal("new"),
  name: z
    .string()
    .min(1, "Enter the customer name.")
    .max(80, "Keep the customer name under 80 characters."),
  phone: z
    .string()
    .min(1, "Enter the customer phone number.")
    .max(40, "Keep the phone number under 40 characters."),
  address: z.string().max(200, "Keep the address under 200 characters."),
});

export const createRequestInputSchema = z.object({
  medicine: z
    .string()
    .trim()
    .min(1, "Enter the medicine or product name.")
    .max(80, "Keep the medicine name under 80 characters."),
  strength: z.string().trim().max(40, "Keep the strength under 40 characters."),
  form: z.string().trim().max(40, "Keep the form under 40 characters."),
  quantity: z
    .number()
    .int("Enter a whole number of 1 or more.")
    .min(1, "Enter a whole number of 1 or more.")
    .max(99, "Enter a quantity of 99 or less."),
  customer: z.discriminatedUnion("mode", [
    existingCustomerInputSchema,
    newCustomerInputSchema,
  ]),
  supplierId: z.string().min(1, "Choose a supplier."),
  priority: requestPrioritySchema,
  notes: z.string().trim().max(400, "Keep the notes under 400 characters."),
});
export type CreateRequestInput = z.infer<typeof createRequestInputSchema>;

/* -------------------------------------------------------------------------- */
/*  Workspace snapshot                                                        */
/* -------------------------------------------------------------------------- */

const workspaceCountersSchema = z.object({
  request: z.number().int().min(1),
  customer: z.number().int().min(1),
});

export const workspaceSnapshotSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  updatedAt: z.string(),
  customers: z.array(customerSchema),
  suppliers: z.array(supplierSchema),
  requests: z.array(specialRequestSchema),
  backorders: z.array(backorderSchema),
  counters: workspaceCountersSchema,
});
export type WorkspaceSnapshot = z.infer<typeof workspaceSnapshotSchema>;
