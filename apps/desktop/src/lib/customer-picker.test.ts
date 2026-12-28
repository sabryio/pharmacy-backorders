import { describe, expect, it } from "vitest";
import { customerPickerItems } from "./customer-picker";
import type { Customer } from "./types";

const CUSTOMERS: Customer[] = [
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
];

describe("customerPickerItems", () => {
  it("uses the customer ID as the value and name and phone as the label", () => {
    expect(customerPickerItems(CUSTOMERS)).toEqual([
      {
        value: "CUS-0001",
        label: "Maya Thompson · +1 (555) 013 4471",
      },
      {
        value: "CUS-0004",
        label: "Noah Williams · +1 (555) 011 8317",
      },
    ]);
  });

  it("keeps snapshot order", () => {
    const items = customerPickerItems(CUSTOMERS);
    expect(items.map((item) => item.value)).toEqual(["CUS-0001", "CUS-0004"]);
  });
});
