import { useEffect, type FormEvent } from "react";
import { useForm } from "@tanstack/react-form";
import type { CreateRequestInput, RequestPriority } from "../lib/types";
import { createRequestInputSchema } from "../rpc/schemas";

interface FormState {
  medicine: string;
  strength: string;
  form: string;
  quantity: string;
  customerName: string;
  customerPhone: string;
  supplierId: string;
  priority: RequestPriority;
  notes: string;
}

const TEXT_SCHEMAS = {
  medicine: createRequestInputSchema.shape.medicine,
  strength: createRequestInputSchema.shape.strength,
  form: createRequestInputSchema.shape.form,
  customerName: createRequestInputSchema.shape.customerName,
  customerPhone: createRequestInputSchema.shape.customerPhone,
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
  if (!Number.isInteger(quantity)) {
    return "Enter a whole number of 1 or more.";
  }
  return parseMessage(createRequestInputSchema.shape.quantity.safeParse(quantity));
}

function blankForm(defaultSupplierId: string): FormState {
  return {
    medicine: "",
    strength: "",
    form: "",
    quantity: "1",
    customerName: "",
    customerPhone: "",
    supplierId: defaultSupplierId,
    priority: "routine",
    notes: "",
  };
}

function buildInput(form: FormState): CreateRequestInput {
  return {
    medicine: form.medicine.trim(),
    strength: form.strength.trim(),
    form: form.form.trim(),
    quantity: Number(form.quantity),
    customerName: form.customerName.trim(),
    customerPhone: form.customerPhone.trim(),
    supplierId: form.supplierId,
    priority: form.priority,
    notes: form.notes.trim(),
  };
}

interface NewRequestFormOptions {
  open: boolean;
  defaultSupplierId: string;
  onSubmit: (input: CreateRequestInput) => Promise<boolean>;
  onClose: () => void;
}

export function useNewRequestForm({
  open,
  defaultSupplierId,
  onSubmit,
  onClose,
}: NewRequestFormOptions) {
  const form = useForm({
    defaultValues: blankForm(defaultSupplierId),
    onSubmit: async ({ value }) => {
      const created = await onSubmit(buildInput(value));
      if (!created) return;
      form.reset(blankForm(defaultSupplierId));
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset(blankForm(defaultSupplierId));
  }, [defaultSupplierId, form, open]);

  const handleOpenChange = (next: boolean) => {
    if (next || form.state.isSubmitting) return;
    form.reset(blankForm(defaultSupplierId));
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit();
  };

  return { form, handleOpenChange, handleSubmit };
}
