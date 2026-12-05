/**
 * Strips all non-digit characters for canonical E.164-like storage/deduplication.
 */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * Generates candidate phone formats for Meta error 131030 retries
 * (e.g., stripping leading '+' or handling regional mobile prefixes).
 */
export function phoneVariants(rawPhone: string): string[] {
  const digits = normalizePhone(rawPhone);
  if (!digits) return [];

  const variants = new Set<string>([digits]);
  if (digits.startsWith("0") && digits.length > 1) {
    variants.add(digits.slice(1));
  }
  return Array.from(variants);
}
