import { describe, expect, it } from "vitest";
import {
  computePipelineAnalytics,
  computeStageProbability,
  sortStagesByPosition,
} from "./pipelines";

const STAGES = [
  { id: "s4", position: 3 },
  { id: "s1", position: 0 },
  { id: "s3", position: 2 },
  { id: "s2", position: 1 },
];

describe("sortStagesByPosition", () => {
  it("sorts stages ascending without mutating input", () => {
    const sorted = sortStagesByPosition(STAGES);
    expect(sorted.map((s) => s.id)).toEqual(["s1", "s2", "s3", "s4"]);
    expect(STAGES[0].id).toBe("s4");
  });
});

describe("computeStageProbability", () => {
  it("interpolates 10% -> 50% -> 90% -> 100% across 4 stages", () => {
    const sorted = sortStagesByPosition(STAGES);
    expect(computeStageProbability("s1", sorted)).toBeCloseTo(0.1);
    expect(computeStageProbability("s2", sorted)).toBeCloseTo(0.5);
    expect(computeStageProbability("s3", sorted)).toBeCloseTo(0.9);
    expect(computeStageProbability("s4", sorted)).toBe(1);
    expect(computeStageProbability("missing", sorted)).toBe(0);
  });
});

describe("computePipelineAnalytics", () => {
  it("computes active value, weighted forecast, win rate, and monthly counts", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    const deals = [
      { id: "d1", stageId: "s1", value: "1000", status: "open" },
      { id: "d2", stageId: "s2", value: "2000", status: "open" },
      {
        id: "d3",
        stageId: "s4",
        value: "5000",
        status: "won",
        closedAt: "2026-12-10T10:00:00.000Z",
      },
      {
        id: "d4",
        stageId: "s2",
        value: "3000",
        status: "lost",
        closedAt: "2026-12-05T10:00:00.000Z",
      },
    ];

    const summary = computePipelineAnalytics(STAGES, deals, now);
    expect(summary.totalActiveCount).toBe(3);
    expect(summary.openCount).toBe(2);
    expect(summary.totalValue).toBe(8000);
    expect(summary.avgDealValue).toBeCloseTo(8000 / 3);
    // Weighted forecast for open deals only: 1000*0.1 + 2000*0.5 = 1100
    expect(summary.weightedForecast).toBeCloseTo(1100);
    expect(summary.winRatePercent).toBe(50);
    expect(summary.wonThisMonth).toBe(1);
    expect(summary.lostThisMonth).toBe(1);
  });
});
