import type { Customer } from "./types";

interface CustomerPickerItem {
  value: string;
  label: string;
}

/** Builds combobox options in snapshot order, labeled by name and phone. */
export function customerPickerItems(
  customers: Customer[],
): CustomerPickerItem[] {
  return customers.map((customer) => ({
    value: customer.id,
    label: `${customer.name} · ${customer.phone}`,
  }));
}
