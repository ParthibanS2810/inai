import { normalizePhone } from "@/lib/whatsapp/phone";

export interface ParsedVcfContact {
  name: string;
  phone: string;
  phoneNormalized: string;
  email: string | null;
  company: string | null;
}

/**
 * Unfolds RFC 6350 / RFC 2426 continuation lines (lines starting with space or tab).
 */
function unfoldVcfLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const unfolded = normalized.replace(/\n[ \t]/g, "");
  return unfolded.split("\n");
}

function unescapeVcfValue(value: string): string {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

/**
 * Parses a `.vcf` (vCard 2.1 / 3.0 / 4.0) string into deduplicated contact records.
 * Contacts without a valid phone number are skipped.
 */
export function parseVcfContacts(vcfText: string, maxContacts = 2000): ParsedVcfContact[] {
  const lines = unfoldVcfLines(vcfText);
  const results: ParsedVcfContact[] = [];
  const seenPhones = new Set<string>();

  let inCard = false;
  let fn = "";
  let structuredName = "";
  let phones: string[] = [];
  let email: string | null = null;
  let company: string | null = null;

  const flushCard = () => {
    if (!inCard) return;
    const displayName = fn || structuredName || phones[0] || "";
    for (const rawPhone of phones) {
      if (results.length >= maxContacts) break;
      const phoneNormalized = normalizePhone(rawPhone);
      if (phoneNormalized.length < 4 || seenPhones.has(phoneNormalized)) {
        continue;
      }
      seenPhones.add(phoneNormalized);
      results.push({
        name: displayName || rawPhone,
        phone: rawPhone,
        phoneNormalized,
        email,
        company,
      });
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      inCard = true;
      fn = "";
      structuredName = "";
      phones = [];
      email = null;
      company = null;
      continue;
    }

    if (/^END:VCARD$/i.test(trimmed)) {
      flushCard();
      inCard = false;
      continue;
    }

    if (!inCard) continue;

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const keyPart = trimmed.slice(0, colonIdx).toUpperCase();
    const rawValue = trimmed.slice(colonIdx + 1);
    const propName = keyPart.split(";")[0].replace(/^ITEM\d+\./, "");

    if (propName === "FN" && !fn) {
      fn = unescapeVcfValue(rawValue);
    } else if (propName === "N" && !structuredName) {
      const parts = rawValue
        .split(";")
        .map((p) => unescapeVcfValue(p))
        .filter(Boolean);
      if (parts.length > 0) {
        // N format: Family;Given;Middle;Prefix;Suffix
        const [family, given] = parts;
        structuredName = [given, family].filter(Boolean).join(" ") || parts[0];
      }
    } else if (propName === "TEL") {
      const cleanedTel = unescapeVcfValue(rawValue.replace(/^tel:/i, ""));
      if (cleanedTel) phones.push(cleanedTel);
    } else if (propName === "EMAIL" && !email) {
      const cleanedEmail = unescapeVcfValue(rawValue);
      if (cleanedEmail.includes("@")) email = cleanedEmail;
    } else if (propName === "ORG" && !company) {
      const orgName = unescapeVcfValue(rawValue.split(";")[0] ?? "");
      if (orgName) company = orgName;
    }
  }

  return results;
}
