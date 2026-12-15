import { describe, expect, it } from "vitest";
import {
  extractSlashQuery,
  filterQuickReplies,
  normalizeShortcut,
  renderQuickReply,
  type QuickReplyItem,
} from "./quick-replies";

describe("normalizeShortcut", () => {
  it("strips leading slashes and normalizes to lowercase slug", () => {
    expect(normalizeShortcut("/Pricing_Plan")).toBe("pricing_plan");
    expect(normalizeShortcut("///Refund Policy!")).toBe("refund-policy");
    expect(normalizeShortcut("   ")).toBeNull();
    expect(normalizeShortcut(null)).toBeNull();
  });
});

describe("extractSlashQuery", () => {
  it("extracts active slash query only at start without whitespace", () => {
    expect(extractSlashQuery("/")).toBe("");
    expect(extractSlashQuery("/Pri")).toBe("pri");
    expect(extractSlashQuery("/hello world")).toBeNull();
    expect(extractSlashQuery("hello /pri")).toBeNull();
    expect(extractSlashQuery("")).toBeNull();
  });
});

describe("renderQuickReply", () => {
  it("interpolates contact variables and preserves unknown placeholders", () => {
    const template =
      "Hi {{first_name}} ({{name}}), we reached out on {{phone}} / {{email}}. Ref: {{order_id}}";
    expect(
      renderQuickReply(template, {
        contactName: "Karthik Raja",
        contactPhone: "+919876543210",
        contactEmail: "karthik@example.com",
      }),
    ).toBe(
      "Hi Karthik (Karthik Raja), we reached out on +919876543210 / karthik@example.com. Ref: {{order_id}}",
    );
  });

  it("falls back gracefully when contact name is missing", () => {
    expect(renderQuickReply("Vanakkam {{first_name}}!", { contactPhone: "+919876543210" })).toBe(
      "Vanakkam +919876543210!",
    );
    expect(renderQuickReply("Hello {{ name }}!", {})).toBe("Hello there!");
  });
});

describe("filterQuickReplies", () => {
  const sample: QuickReplyItem[] = [
    {
      id: "1",
      title: "Pricing Tiers",
      shortcut: "pricing",
      category: "Sales",
      contentText: "Our starter plan is free.",
    },
    {
      id: "2",
      title: "Refund Policy",
      shortcut: "refund",
      category: "Support",
      contentText: "Refunds are processed within 5 business days.",
    },
  ];

  it("matches across shortcut, title, category, and body", () => {
    expect(filterQuickReplies(sample, "")).toHaveLength(2);
    expect(filterQuickReplies(sample, "pri").map((x) => x.id)).toEqual(["1"]);
    expect(filterQuickReplies(sample, "support").map((x) => x.id)).toEqual(["2"]);
    expect(filterQuickReplies(sample, "business days").map((x) => x.id)).toEqual(["2"]);
  });
});
