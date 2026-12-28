import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  LoaderCircle,
  UserPlus,
} from "lucide-react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  useFieldControl,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemText,
  ComboboxList,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import PhoneInput from "react-phone-number-input";
import {
  customerAddressError,
  customerIdFieldError,
  customerNameError,
  customerPhoneError,
  quantityFieldError,
  textFieldError,
  useNewRequestForm,
} from "../hooks/useNewRequestForm";
import { cn, scrollArea } from "../lib/cn";
import { customerPickerItems } from "../lib/customer-picker";
import type { CreateRequestInput, Customer, Supplier } from "../lib/types";
import { PageHeader } from "./PageHeader";
import {
  Button,
  cardVariants,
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
} from "./ui";
import { controlBase } from "./ui/control";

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
  return meta.errors.find(
    (error): error is string => typeof error === "string",
  );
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

interface CustomerComboboxProps {
  customers: Customer[];
  value: string;
  onChange: (id: string) => void;
  onBlur: () => void;
  invalid: boolean;
}

function CustomerCombobox({
  customers,
  value,
  onChange,
  onBlur,
  invalid,
}: CustomerComboboxProps) {
  const items = customerPickerItems(customers);

  return (
    <Combobox
      items={items}
      value={value === "" ? null : value}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next);
        else if (next === null) onChange("");
      }}
    >
      <div className="relative">
        <ComboboxInput
          render={(props) => (
            <input
              {...props}
              onBlur={(e) => {
                props.onBlur?.(e);
                onBlur();
              }}
              aria-invalid={invalid || undefined}
              autoComplete="off"
              placeholder="Search by name or phone"
              className={cn(controlBase, "h-8 pe-8")}
            />
          )}
        />
        <ComboboxTrigger
          className="absolute inset-y-0 end-0 flex items-center pe-2 text-ink-tertiary dark:text-ink-tertiary-dark"
          aria-label="Open customer list"
        >
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </ComboboxTrigger>
      </div>
      <ComboboxContent className={cn(selectContentVariants(), "z-80")}>
        <ComboboxList>
          <ComboboxEmpty className="px-3 py-4 text-center text-[12.5px] text-ink-secondary dark:text-ink-secondary-dark">
            No customers match.
          </ComboboxEmpty>
          {items.map((item) => (
            <ComboboxItem
              key={item.value}
              value={item.value}
              label={item.label}
              className={selectItemVariants()}
            >
              <ComboboxItemText className="truncate" />
              <ComboboxItemIndicator className="inline-flex shrink-0 text-accent dark:text-accent-dark">
                <Check className="size-3.5" aria-hidden="true" />
              </ComboboxItemIndicator>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

const PhoneTextField = forwardRef<
  HTMLInputElement,
  ComponentProps<"input">
>(function PhoneTextField({ className, ...props }, ref) {
  const field = useFieldControl();
  const input = {
    ...props,
    ref,
    name: field?.name,
    dir: "ltr",
    inputMode: "tel" as const,
    "data-slot": "phone-input",
    className: cn(
      "h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-ink outline-none placeholder:text-ink-tertiary tabular-nums disabled:cursor-not-allowed disabled:opacity-55 dark:text-ink-dark dark:placeholder:text-ink-tertiary-dark",
      className,
    ),
  };
  return <input {...(field ? field.props(input) : input)} />;
});

interface PhoneNumberFieldProps {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  invalid: boolean;
}

/** Egypt is the default country; the library stores the number in E.164 format. */
function PhoneNumberField({
  value,
  onChange,
  onBlur,
  invalid,
}: PhoneNumberFieldProps) {
  return (
    <PhoneInput
      defaultCountry="EG"
      value={value === "" ? undefined : value}
      onChange={(next) => onChange(next ?? "")}
      onBlur={onBlur}
      aria-invalid={invalid || undefined}
      placeholder="010 1234 5678"
      autoComplete="tel"
      className={cn(
        controlBase,
        "app-phone-input flex h-8 items-center gap-1.5 focus-within:border-accent focus-within:bg-surface-card-strong focus-within:ring-2 focus-within:ring-accent-tint dark:focus-within:border-accent-dark dark:focus-within:bg-surface-card-strong-dark dark:focus-within:ring-accent-tint-dark",
        invalid && "border-danger dark:border-danger-dark",
      )}
      inputComponent={PhoneTextField}
    />
  );
}

function FormCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(cardVariants(), "flex flex-col gap-4 p-4")}>
      <div>
        <h2 className="font-display text-[14px] font-semibold text-ink dark:text-ink-dark">
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function optionalValue(value: string): string | null {
  return value === "" ? null : value;
}

interface NewRequestPageProps {
  onSubmit: (input: CreateRequestInput) => Promise<boolean>;
  onCancel: () => void;
  customers: Customer[];
  suppliers: Supplier[];
}

export function NewRequestPage({
  onSubmit,
  onCancel,
  customers,
  suppliers,
}: NewRequestPageProps) {
  const defaultSupplierId = suppliers[0]?.id ?? "";
  const {
    form,
    customerMode,
    setCustomerMode,
    reset,
    handleSubmit,
  } = useNewRequestForm({ defaultSupplierId, onSubmit });

  const supplierOptions = suppliers.map((supplier) => ({
    value: supplier.id,
    label: supplier.name,
  }));

  const cancel = () => {
    if (form.state.isSubmitting) return;
    reset();
    onCancel();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="New special order"
        subtitle="For a customer item that is not on the shelf. We will track it from supplier confirmation to pickup."
      />

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className={cn("min-h-0 flex-1 overflow-y-auto pe-0.5", scrollArea)}>
          <div className="mx-auto grid w-full max-w-215 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.9fr)]">
            <div className="flex flex-col gap-4">
              <FormCard
                title="Order details"
                description="What the customer needs and any counter notes."
              >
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
                            autoComplete="off"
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
                            autoComplete="off"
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
                            autoComplete="off"
                            className={cn(inputVariants(), "tabular-nums")}
                          />
                          <ErrorMessage message={message} />
                        </Field>
                      );
                    }}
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
                          autoComplete="off"
                          placeholder="Anything the team should know at pickup or when calling the supplier."
                          className={textareaVariants()}
                        />
                        <ErrorMessage message={message} />
                        <FieldDescription
                          className={fieldDescriptionVariants()}
                        >
                          Optional. Shown on the order detail so the team has
                          context at pickup.
                        </FieldDescription>
                      </Field>
                    );
                  }}
                </form.Field>
              </FormCard>
            </div>

            <div className="flex flex-col gap-4">
              <FormCard
                title="Customer"
                description="Pick a saved customer or add a new one."
              >
                <AnimatePresence mode="wait" initial={false}>
                  {customerMode === "existing" ? (
                    <motion.div
                      key="existing-customer"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="flex flex-col gap-2"
                    >
                      <form.Field
                        name="customerId"
                        validators={{
                          onChange: ({ value }) =>
                            customerIdFieldError(value),
                        }}
                      >
                        {(field) => {
                          const message = fieldMessage(field.state.meta);
                          return (
                            <Field name="customerId" invalid={Boolean(message)}>
                              <div className="flex items-center justify-between gap-2">
                                <FieldLabel
                                  className={cn(
                                    fieldLabelVariants(),
                                    "mb-0 flex-1",
                                  )}
                                >
                                  Choose a customer{" "}
                                  <span
                                    className="text-danger dark:text-danger-dark"
                                    aria-hidden="true"
                                  >
                                    *
                                  </span>
                                </FieldLabel>
                                <Button
                                  variant="link"
                                  size="inline"
                                  onClick={() => setCustomerMode("new")}
                                >
                                  <UserPlus
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                  New customer
                                </Button>
                              </div>
                              <CustomerCombobox
                                customers={customers}
                                value={field.state.value}
                                onChange={field.handleChange}
                                onBlur={field.handleBlur}
                                invalid={Boolean(message)}
                              />
                              <ErrorMessage message={message} />
                            </Field>
                          );
                        }}
                      </form.Field>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="new-customer"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={fieldLabelVariants()}>
                          New customer
                        </span>
                        <Button
                          variant="link"
                          size="inline"
                          onClick={() => setCustomerMode("existing")}
                        >
                          <ChevronLeft
                            className="size-3.5 rtl:rotate-180"
                            aria-hidden="true"
                          />
                          Choose existing customer
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        <form.Field
                          name="customerName"
                          validators={{
                            onChange: ({ value }) => customerNameError(value),
                          }}
                        >
                          {(field) => {
                            const message = fieldMessage(field.state.meta);
                            return (
                              <Field
                                name="customerName"
                                invalid={Boolean(message)}
                              >
                                <FieldLabel className={fieldLabelVariants()}>
                                  Name{" "}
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
                                  autoComplete="off"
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
                            onChange: ({ value }) => customerPhoneError(value),
                          }}
                        >
                          {(field) => {
                            const message = fieldMessage(field.state.meta);
                            return (
                              <Field
                                name="customerPhone"
                                invalid={Boolean(message)}
                              >
                                <FieldLabel className={fieldLabelVariants()}>
                                  Phone{" "}
                                  <span
                                    className="text-danger dark:text-danger-dark"
                                    aria-hidden="true"
                                  >
                                    *
                                  </span>
                                </FieldLabel>
                                <PhoneNumberField
                                  value={field.state.value}
                                  onChange={field.handleChange}
                                  onBlur={field.handleBlur}
                                  invalid={Boolean(message)}
                                />
                                <ErrorMessage message={message} />
                              </Field>
                            );
                          }}
                        </form.Field>
                      </div>

                      <form.Field
                        name="customerAddress"
                        validators={{
                          onChange: ({ value }) => customerAddressError(value),
                        }}
                      >
                        {(field) => {
                          const message = fieldMessage(field.state.meta);
                          return (
                            <Field
                              name="customerAddress"
                              invalid={Boolean(message)}
                            >
                              <FieldLabel className={fieldLabelVariants()}>
                                Address
                              </FieldLabel>
                              <Input
                                value={field.state.value}
                                onValueChange={field.handleChange}
                                onBlur={field.handleBlur}
                                placeholder="Street address (optional)"
                                autoComplete="off"
                                className={inputVariants()}
                              />
                              <ErrorMessage message={message} />
                            </Field>
                          );
                        }}
                      </form.Field>
                      <p className="text-[11.5px] leading-5 text-ink-secondary dark:text-ink-secondary-dark">
                        If the name and phone match an existing customer, the
                        order uses that customer and keeps the saved address.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </FormCard>

              <FormCard
                title="Supplier and priority"
                description="Lead time sets the expected date."
              >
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
                            if (typeof next === "string")
                              field.handleChange(next);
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
                          if (next === "routine" || next === "urgent")
                            field.handleChange(next);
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
              </FormCard>
            </div>
          </div>
        </div>

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <div className="mx-auto mt-3 flex w-full max-w-215 shrink-0 flex-wrap items-center justify-between gap-3 rounded-panel border border-line-card bg-surface-card px-4 py-3 shadow-card backdrop-blur-[22px] backdrop-saturate-[140%] dark:border-line-card-dark dark:bg-surface-card-dark">
              <p className="text-[11.5px] text-ink-tertiary dark:text-ink-tertiary-dark">
                Expected date follows the supplier lead time.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={cancel}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={submitting}
                  onClick={(event) => {
                    event.preventDefault();
                    return form.handleSubmit();
                  }}
                >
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
    </div>
  );
}
