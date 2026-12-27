import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  ChevronDown,
  ClipboardPlus,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import {
  quantityFieldError,
  textFieldError,
  useNewRequestForm,
} from "../hooks/useNewRequestForm";
import { cn, scrollArea } from "../lib/cn";
import type { CreateRequestInput, Supplier } from "../lib/types";
import {
  Button,
  dialogBackdropVariants,
  dialogCloseVariants,
  dialogContentVariants,
  fieldDescriptionVariants,
  fieldErrorVariants,
  fieldLabelVariants,
  inputVariants,
  selectChevronVariants,
  selectContentVariants,
  selectItemVariants,
  selectTriggerVariants,
  selectValueVariants,
  textareaVariants,
  tooltipVariants,
} from "./ui";

const PRIORITY_OPTIONS = [
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
];

function ErrorMessage({ message }: { message?: string }) {
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.div
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
        >
          <FieldError match className={fieldErrorVariants()}>
            {message}
          </FieldError>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function fieldMessage(meta: {
  isTouched: boolean;
  errors: readonly unknown[];
}): string | undefined {
  if (!meta.isTouched) return undefined;
  return meta.errors.find((error): error is string => typeof error === "string");
}

interface SelectOption {
  value: string;
  label: string;
}

function SelectOptions({ options }: { options: SelectOption[] }) {
  return (
    <>
      {options.map((option) => (
        <SelectItem
          key={option.value}
          value={option.value}
          className={selectItemVariants()}
        >
          <span className="truncate">{option.label}</span>
          <SelectItemIndicator className="inline-flex shrink-0 text-accent dark:text-accent-dark">
            <Check className="size-3.5" aria-hidden="true" />
          </SelectItemIndicator>
        </SelectItem>
      ))}
    </>
  );
}

interface NewRequestDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreateRequestInput) => Promise<boolean>;
  suppliers: Supplier[];
}

function optionalValue(value: string): string | null {
  return value === "" ? null : value;
}

export function NewRequestDialog({
  open,
  onClose,
  onSubmit,
  suppliers,
}: NewRequestDialogProps) {
  const defaultSupplierId = suppliers[0]?.id ?? "";
  const { form, handleOpenChange, handleSubmit } = useNewRequestForm({
    open,
    defaultSupplierId,
    onSubmit,
    onClose,
  });

  const supplierOptions = suppliers.map((supplier) => ({
    value: supplier.id,
    label: supplier.name,
  }));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogBackdrop className={dialogBackdropVariants()} />
      <DialogContent
        id="new-request-dialog"
        initialFocus={() =>
          document
            .getElementById("new-request-dialog")
            ?.querySelector<HTMLElement>("input") ?? null
        }
        className={cn(dialogContentVariants({ size: "lg" }), "flex flex-col")}
      >
        <div className="flex shrink-0 items-start gap-3 px-5 pt-5 pb-4">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-panel bg-accent-tint text-accent-text dark:bg-accent-tint-dark dark:text-accent-text-dark"
            aria-hidden="true"
          >
            <ClipboardPlus className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-display text-[18px] font-semibold tracking-[-0.015em] text-ink dark:text-ink-dark">
              New special order
            </DialogTitle>
            <DialogDescription className="mt-1 text-[12.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
              For a customer item that is not on the shelf. We will track it
              from supplier confirmation to pickup.
            </DialogDescription>
          </div>
          <Tooltip>
            <TooltipTrigger
              type="button"
              aria-label="Close dialog"
              title="Close dialog"
              className={dialogCloseVariants()}
              onClick={() => handleOpenChange(false)}
            >
              <X className="size-4" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6} className={tooltipVariants()}>
              Close
            </TooltipContent>
          </Tooltip>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit}
          noValidate
        >
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4",
              scrollArea,
            )}
          >
            <div className="flex flex-col gap-3.5">
              <form.Field
                name="medicine"
                validators={{
                  onChange: ({ value }) => textFieldError("medicine", value),
                }}
              >
                {(field) => {
                  const message = fieldMessage(field.state.meta);
                  return (
                    <Field name="medicine" invalid={Boolean(message)}>
                      <FieldLabel className={fieldLabelVariants()}>
                        Medicine or product{" "}
                        <span
                          className="text-danger dark:text-danger-dark"
                          aria-hidden="true"
                        >
                          *
                        </span>
                      </FieldLabel>
                      <Input
                        value={field.state.value}
                        onValueChange={field.handleChange}
                        onBlur={field.handleBlur}
                        placeholder="e.g. Amoxicillin"
                        autoComplete="off"
                        className={inputVariants({ size: "lg" })}
                      />
                      <ErrorMessage message={message} />
                    </Field>
                  );
                }}
              </form.Field>

              <div className="grid grid-cols-3 gap-3">
                <form.Field
                  name="strength"
                  validators={{
                    onChange: ({ value }) => textFieldError("strength", value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="strength" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Strength
                        </FieldLabel>
                        <Input
                          value={field.state.value}
                          onValueChange={field.handleChange}
                          onBlur={field.handleBlur}
                          placeholder="500 mg"
                          className={inputVariants()}
                        />
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
                <form.Field
                  name="form"
                  validators={{
                    onChange: ({ value }) => textFieldError("form", value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="form" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Form
                        </FieldLabel>
                        <Input
                          value={field.state.value}
                          onValueChange={field.handleChange}
                          onBlur={field.handleBlur}
                          placeholder="Capsules"
                          className={inputVariants()}
                        />
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
                <form.Field
                  name="quantity"
                  validators={{
                    onChange: ({ value }) => quantityFieldError(value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="quantity" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Quantity
                        </FieldLabel>
                        <Input
                          type="number"
                          min={1}
                          step={1}
                          value={field.state.value}
                          onValueChange={field.handleChange}
                          onBlur={field.handleBlur}
                          className={cn(inputVariants(), "tabular-nums")}
                        />
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <form.Field
                  name="customerName"
                  validators={{
                    onChange: ({ value }) =>
                      textFieldError("customerName", value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="customerName" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Customer name{" "}
                          <span
                            className="text-danger dark:text-danger-dark"
                            aria-hidden="true"
                          >
                            *
                          </span>
                        </FieldLabel>
                        <Input
                          value={field.state.value}
                          onValueChange={field.handleChange}
                          onBlur={field.handleBlur}
                          placeholder="Full name"
                          className={inputVariants()}
                        />
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
                <form.Field
                  name="customerPhone"
                  validators={{
                    onChange: ({ value }) =>
                      textFieldError("customerPhone", value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="customerPhone" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Phone
                        </FieldLabel>
                        <Input
                          type="tel"
                          value={field.state.value}
                          onValueChange={field.handleChange}
                          onBlur={field.handleBlur}
                          placeholder="+1 (555) 000 0000"
                          className={cn(inputVariants(), "tabular-nums")}
                        />
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <form.Field
                  name="supplierId"
                  validators={{
                    onChange: ({ value }) => textFieldError("supplierId", value),
                  }}
                >
                  {(field) => {
                    const message = fieldMessage(field.state.meta);
                    return (
                      <Field name="supplierId" invalid={Boolean(message)}>
                        <FieldLabel className={fieldLabelVariants()}>
                          Supplier
                        </FieldLabel>
                        <Select
                          items={supplierOptions}
                          value={optionalValue(field.state.value)}
                          onValueChange={(next) => {
                            if (typeof next === "string") {
                              field.handleChange(next);
                            }
                          }}
                          placeholder="Choose a supplier"
                        >
                          <SelectTrigger
                            className={cn(selectTriggerVariants(), "group")}
                          >
                            <SelectValue className={selectValueVariants()} />
                            <ChevronDown
                              className={selectChevronVariants()}
                              aria-hidden="true"
                            />
                          </SelectTrigger>
                          <SelectContent className={selectContentVariants()}>
                            <SelectOptions options={supplierOptions} />
                          </SelectContent>
                        </Select>
                        <ErrorMessage message={message} />
                      </Field>
                    );
                  }}
                </form.Field>
                <form.Field name="priority">
                  {(field) => (
                    <Field name="priority">
                      <FieldLabel className={fieldLabelVariants()}>
                        Priority
                      </FieldLabel>
                      <Select
                        items={PRIORITY_OPTIONS}
                        value={field.state.value}
                        onValueChange={(next) => {
                          if (next === "routine" || next === "urgent") {
                            field.handleChange(next);
                          }
                        }}
                        placeholder="Routine"
                      >
                        <SelectTrigger
                          className={cn(selectTriggerVariants(), "group")}
                        >
                          <SelectValue className={selectValueVariants()} />
                          <ChevronDown
                            className={selectChevronVariants()}
                            aria-hidden="true"
                          />
                        </SelectTrigger>
                        <SelectContent className={selectContentVariants()}>
                          <SelectOptions options={PRIORITY_OPTIONS} />
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </form.Field>
              </div>

              <form.Field
                name="notes"
                validators={{
                  onChange: ({ value }) => textFieldError("notes", value),
                }}
              >
                {(field) => {
                  const message = fieldMessage(field.state.meta);
                  return (
                    <Field name="notes" invalid={Boolean(message)}>
                      <FieldLabel className={fieldLabelVariants()}>
                        Counter notes
                      </FieldLabel>
                      <Textarea
                        value={field.state.value}
                        onValueChange={field.handleChange}
                        onBlur={field.handleBlur}
                        placeholder="Anything the team should know at pickup or when calling the supplier."
                        className={textareaVariants()}
                      />
                      <ErrorMessage message={message} />
                      <FieldDescription className={fieldDescriptionVariants()}>
                        Optional. Shown on the order detail so the team has
                        context at pickup.
                      </FieldDescription>
                    </Field>
                  );
                }}
              </form.Field>
            </div>
          </div>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line-card bg-surface-subtle px-5 py-3.5 dark:border-line-card-dark dark:bg-surface-subtle-dark">
                <p className="text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
                  Expected date follows the supplier lead time.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => handleOpenChange(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit" disabled={submitting}>
                    {submitting ? (
                      <LoaderCircle
                        className="size-4 motion-safe:animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                    ) : null}
                    Create special order
                  </Button>
                </div>
              </div>
            )}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  );
}
