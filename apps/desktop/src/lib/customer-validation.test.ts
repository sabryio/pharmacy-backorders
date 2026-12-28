import { describe, expect, it } from "vitest";
import {
  codePointCount,
  collapseWhitespace,
  customerAddressError,
  customerNameError,
  customerPhoneError,
  hasAsciiDigit,
} from "./customer-validation";

describe("codePointCount", () => {
  it("counts ASCII characters", () => {
    expect(codePointCount("hello")).toBe(5);
  });

  it("counts each emoji as one code point", () => {
    expect(codePointCount("👋")).toBe(1);
    expect(codePointCount("👋👋")).toBe(2);
  });

  it("counts each CJK character as one code point", () => {
    expect(codePointCount("日本語")).toBe(3);
  });

  it("returns zero for empty string", () => {
    expect(codePointCount("")).toBe(0);
  });
});

describe("collapseWhitespace", () => {
  it("trims leading and trailing whitespace", () => {
    expect(collapseWhitespace("  hello  ")).toBe("hello");
  });

  it("collapses internal whitespace runs to one space", () => {
    expect(collapseWhitespace("Maya  Thompson")).toBe("Maya Thompson");
    expect(collapseWhitespace("Maya\t\tThompson")).toBe("Maya Thompson");
  });

  it("handles already clean strings unchanged", () => {
    expect(collapseWhitespace("Maya Thompson")).toBe("Maya Thompson");
  });
});

describe("hasAsciiDigit", () => {
  it("returns true when at least one digit is present", () => {
    expect(hasAsciiDigit("+1 (555) 013 4471")).toBe(true);
    expect(hasAsciiDigit("1")).toBe(true);
  });

  it("returns false when no digit is present", () => {
    expect(hasAsciiDigit("phone")).toBe(false);
    expect(hasAsciiDigit("")).toBe(false);
  });
});

describe("customerNameError", () => {
  it("returns error for blank name", () => {
    expect(customerNameError("")).toBe("Enter the customer name.");
    expect(customerNameError("   ")).toBe("Enter the customer name.");
  });

  it("returns error for name over 80 code points after collapse", () => {
    const longName = "a".repeat(81);
    expect(customerNameError(longName)).toBe(
      "Keep the customer name under 80 characters.",
    );
  });

  it("accepts name with internal whitespace that collapses under 80", () => {
    const paddedName = "a".repeat(40) + "   " + "b".repeat(39);
    expect(customerNameError(paddedName)).toBeUndefined();
  });

  it("rejects name whose collapsed form is over 80 Unicode characters", () => {
    const paddedName = "a".repeat(40) + "   " + "b".repeat(41);
    expect(customerNameError(paddedName)).toBe(
      "Keep the customer name under 80 characters.",
    );
  });

  it("counts Unicode code points, not UTF-16 units", () => {
    const eightyEmoji = "👋".repeat(80);
    expect(customerNameError(eightyEmoji)).toBeUndefined();
    const eightyOneEmoji = "👋".repeat(81);
    expect(customerNameError(eightyOneEmoji)).toBe(
      "Keep the customer name under 80 characters.",
    );
  });

  it("returns undefined for valid name", () => {
    expect(customerNameError("Maya Thompson")).toBeUndefined();
  });
});

describe("customerPhoneError", () => {
  it("returns error for blank phone", () => {
    expect(customerPhoneError("")).toBe("Enter the customer phone number.");
    expect(customerPhoneError("   ")).toBe("Enter the customer phone number.");
  });

  it("returns error for phone over 40 characters after trim", () => {
    expect(customerPhoneError("1".repeat(41))).toBe(
      "Keep the phone number under 40 characters.",
    );
  });

  it("returns error when no ASCII digit is present", () => {
    expect(customerPhoneError("no digits here")).toBe(
      "Enter a phone number that includes digits.",
    );
  });

  it("returns undefined for valid phone", () => {
    expect(customerPhoneError("+1 (555) 013 4471")).toBeUndefined();
  });

  it("counts Unicode code points for the length check", () => {
    const fortyChars = "🔢".repeat(39) + "1";
    expect(customerPhoneError(fortyChars)).toBeUndefined();
    const fortyOneChars = "🔢".repeat(40) + "1";
    expect(customerPhoneError(fortyOneChars)).toBe(
      "Keep the phone number under 40 characters.",
    );
  });
});

describe("customerAddressError", () => {
  it("returns undefined for blank address (optional field)", () => {
    expect(customerAddressError("")).toBeUndefined();
    expect(customerAddressError("   ")).toBeUndefined();
  });

  it("returns error for address over 200 code points after trim", () => {
    expect(customerAddressError("a".repeat(201))).toBe(
      "Keep the address under 200 characters.",
    );
  });

  it("accepts address of exactly 200 characters", () => {
    expect(customerAddressError("a".repeat(200))).toBeUndefined();
  });

  it("returns undefined for valid address", () => {
    expect(customerAddressError("12 Rosewood Lane")).toBeUndefined();
  });
});
