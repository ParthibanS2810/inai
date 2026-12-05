import { describe, expect, it } from "vitest";
import { parseVcfContacts } from "./vcf";

describe("parseVcfContacts", () => {
  it("parses vCard 3.0/4.0 blocks with FN, TEL, EMAIL, ORG, and folded lines", () => {
    const vcf = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "FN:Ananya Krishnan",
      "TEL;TYPE=CELL:+91 98765 43210",
      "EMAIL;TYPE=INTERNET:ananya@example.com",
      "ORG:Kaveri Labs;Engineering",
      "END:VCARD",
      "BEGIN:VCARD",
      "VERSION:4.0",
      "N:Raja;Karthik;;;",
      "TEL;VALUE=uri:tel:+1-415-555-0199",
      "ORG:Inai",
      " Co.",
      "END:VCARD",
    ].join("\r\n");

    const contacts = parseVcfContacts(vcf);
    expect(contacts).toHaveLength(2);
    expect(contacts[0]).toEqual({
      name: "Ananya Krishnan",
      phone: "+91 98765 43210",
      phoneNormalized: "919876543210",
      email: "ananya@example.com",
      company: "Kaveri Labs",
    });
    expect(contacts[1]).toEqual({
      name: "Karthik Raja",
      phone: "+1-415-555-0199",
      phoneNormalized: "14155550199",
      email: null,
      company: "InaiCo.",
    });
  });

  it("deduplicates repeated phone numbers and skips cards without valid phones", () => {
    const vcf = [
      "BEGIN:VCARD",
      "FN:No Phone",
      "EMAIL:nophone@example.com",
      "END:VCARD",
      "BEGIN:VCARD",
      "FN:Duplicate One",
      "TEL:+91 98765 43210",
      "END:VCARD",
      "BEGIN:VCARD",
      "FN:Duplicate Two",
      "TEL:919876543210",
      "END:VCARD",
    ].join("\n");

    const contacts = parseVcfContacts(vcf);
    expect(contacts).toHaveLength(1);
    expect(contacts[0].name).toBe("Duplicate One");
  });
});
