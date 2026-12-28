/**
 * Frontend normalization and validation helpers for customer fields.
 *
 * These rules mirror the backend domain exactly:
 * - Name: trim, collapse whitespace runs to one space, then check length.
 * - Phone: trim only, then check length and ASCII digit presence.
 * - Address: trim only, then check length.
 * - Length counts Unicode code points, matching Rust `chars().count()`.
 */

/** Counts Unicode code points, matching Rust `chars().count()`. */
export function codePointCount(text: string): number {
  return Array.from(text).length;
}

/** Trims and collapses consecutive whitespace runs to a single space. */
export function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Returns true when the string contains at least one ASCII digit. */
export function hasAsciiDigit(text: string): boolean {
  return /[0-9]/.test(text);
}

export function customerNameError(raw: string): string | undefined {
  const name = collapseWhitespace(raw);
  if (name.length === 0) return "Enter the customer name.";
  if (codePointCount(name) > 80) return "Keep the customer name under 80 characters.";
  return undefined;
}

export function customerPhoneError(raw: string): string | undefined {
  const phone = raw.trim();
  if (phone.length === 0) return "Enter the customer phone number.";
  if (codePointCount(phone) > 40) return "Keep the phone number under 40 characters.";
  if (!hasAsciiDigit(phone)) return "Enter a phone number that includes digits.";
  return undefined;
}

export function customerAddressError(raw: string): string | undefined {
  const address = raw.trim();
  if (codePointCount(address) > 200) return "Keep the address under 200 characters.";
  return undefined;
}
