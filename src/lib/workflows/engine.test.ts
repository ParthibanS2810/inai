import { describe, expect, it } from "vitest";
import { chunkText } from "@/lib/ai/chunker";
import { evaluateConditionNode, validateWorkflowGraph } from "./engine";

describe("workflow graph validation & conditions", () => {
  it("requires exactly one trigger node and rejects self-loops", () => {
    const errors = validateWorkflowGraph(
      [
        {
          id: "n1",
          type: "send_text",
          label: "Send",
          config: {},
          position: { x: 0, y: 0 },
        },
      ],
      [{ id: "e1", source: "n1", target: "n1" }],
    );

    expect(errors).toHaveLength(2);
  });

  it("evaluates keyword condition case-insensitively", () => {
    expect(evaluateConditionNode({ keyword: "pricing" }, "Hi, what is your PRICING?")).toBe(true);
    expect(evaluateConditionNode({ keyword: "pricing" }, "Hello there")).toBe(false);
  });
});

describe("ai chunker", () => {
  it("splits long documents into overlapping chunks", () => {
    const longText = "a".repeat(1500);
    const chunks = chunkText(longText, 800, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]).toHaveLength(800);
  });
});
