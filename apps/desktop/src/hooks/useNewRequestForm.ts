import { useState, type FormEvent } from "react";
import { useForm } from "@tanstack/react-form";
import {
  customerAddressError,
  customerNameError,
  customerPhoneError,
} from "../lib/customer-validation";
import type { CreateRequestInput, RequestPriority } from "../lib/types";
import { createRequestInputSchema } from "../rpc/schemas";

type CustomerMode = "existing" | "new";

interface FormState {
  medicine: string;
  strength: string;
  form: string;
  quantity: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  supplierId: string;
  priority: RequestPriority;
  notes: string;
}

const TEXT_SCHEMAS = {
  medicine: createRequestInputSchema.shape.medicine,
  strength: createRequestInputSchema.shape.strength,
  form: createRequestInputSchema.shape.form,
  supplierId: createRequestInputSchema.shape.supplierId,
  notes: createRequestInputSchema.shape.notes,
};

type TextField = keyof typeof TEXT_SCHEMAS;

function parseMessage(
  result:
    | { success: true }
    | { success: false; error: { issues: Array<{ message: string }> } },
): string | undefined {
  if (result.success) return undefined;
  return result.error.issues[0]?.message;
}

export function textFieldError(
  field: TextField,
  value: string,
): string | undefined {
  return parseMessage(TEXT_SCHEMAS[field].safeParse(value));
}

export function quantityFieldError(value: string): string | undefined {
  const quantity = Number(value);
  if (!Number.isInteger(quantity)) return "Enter a whole number of 1 or more.";
  return parseMessage(
    createRequestInputSchema.shape.quantity.safeParse(quantity),
  );
}

export function customerIdFieldError(value: string): string | undefined {
  return value.trim().length === 0 ? "Choose a customer." : undefined;
}

export { customerNameError, customerPhoneError, customerAddressError };

function blankForm(defaultSupplierId: string): FormState {
  return {
    medicine: "",
    strength: "",
    form: "",
    quantity: "1",
    customerId: "",
    customerName: "",
    customerPhone: "",
    customerAddress: "",
    supplierId: defaultSupplierId,
    priority: "routine",
    notes: "",
  };
}

function buildInput(form: FormState, mode: CustomerMode): CreateRequestInput {
  const customer: CreateRequestInput["customer"] =
    mode === "existing"
      ? { mode: "existing", customerId: form.customerId.trim() }
      : {
          mode: "new",
          name: form.customerName,
          phone: form.customerPhone,
          address: form.customerAddress,
        };
  return {
    medicine: form.medicine.trim(),
    strength: form.strength.trim(),
    form: form.form.trim(),
    quantity: Number(form.quantity),
    customer,
    supplierId: form.supplierId,
    priority: form.priority,
    notes: form.notes.trim(),
  };
}

interface NewRequestFormOptions {
  defaultSupplierId: string;
  onSubmit: (input: CreateRequestInput) => Promise<boolean>;
}

export function useNewRequestForm({
  defaultSupplierId,
  onSubmit,
}: NewRequestFormOptions) {
  const [customerMode, setCustomerMode] = useState<CustomerMode>("existing");

  const form = useForm({
    defaultValues: blankForm(defaultSupplierId),
    onSubmit: async ({ value }) => {
      const created = await onSubmit(buildInput(value, customerMode));
      if (!created) return;
      form.reset(blankForm(defaultSupplierId));
      setCustomerMode("existing");
    },
  });

  const reset = () => {
    form.reset(blankForm(defaultSupplierId));
    setCustomerMode("existing");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit();
  };

  return {
    form,
    customerMode,
    setCustomerMode,
    reset,
    handleSubmit,
  };
}
