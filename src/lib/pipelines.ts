export interface PipelineStageLike {
  id: string;
  position: number;
}

export interface PipelineDealLike {
  id: string;
  stageId: string;
  value: string | number;
  status: string;
  closedAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export interface PipelineAnalyticsSummary {
  totalActiveCount: number;
  openCount: number;
  totalValue: number;
  avgDealValue: number;
  weightedForecast: number;
  winRatePercent: number;
  wonThisMonth: number;
  lostThisMonth: number;
}

/**
 * Sorts pipeline stages ascending by `position`.
 */
export function sortStagesByPosition<T extends PipelineStageLike>(stages: readonly T[]): T[] {
  return [...stages].sort((a, b) => a.position - b.position);
}

/**
 * Computes win probability (0..1) for a stage by its position:
 * first stage = 0.10, intermediate stages interpolate up to 0.90,
 * final stage = 1.00.
 */
export function computeStageProbability<T extends PipelineStageLike>(
  stageId: string,
  sortedStages: readonly T[],
): number {
  const n = sortedStages.length;
  if (n === 0) return 0;
  if (n === 1) return 1;

  const index = sortedStages.findIndex((s) => s.id === stageId);
  if (index < 0) return 0;
  if (index === n - 1) return 1;

  const slots = n - 1;
  if (slots <= 1) return 0.1;
  const t = index / (slots - 1);
  return 0.1 + t * 0.8;
}

/**
 * Computes pipeline forecasting and conversion metrics from stages and deals.
 */
export function computePipelineAnalytics(
  stages: readonly PipelineStageLike[],
  deals: readonly PipelineDealLike[],
  now: Date = new Date(),
): PipelineAnalyticsSummary {
  const sortedStages = sortStagesByPosition(stages);
  const active = deals.filter((d) => d.status !== "lost");
  const openDeals = active.filter((d) => d.status === "open");

  const totalActiveCount = active.length;
  const openCount = openDeals.length;
  const totalValue = active.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const avgDealValue = totalActiveCount > 0 ? totalValue / totalActiveCount : 0;

  const weightedForecast = openDeals.reduce((sum, d) => {
    const prob = computeStageProbability(d.stageId, sortedStages);
    return sum + (Number(d.value) || 0) * prob;
  }, 0);

  const wonTotal = deals.filter((d) => d.status === "won").length;
  const lostTotal = deals.filter((d) => d.status === "lost").length;
  const closedTotal = wonTotal + lostTotal;
  const winRatePercent = closedTotal > 0 ? Math.round((wonTotal / closedTotal) * 100) : 0;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const inCurrentMonth = (d: PipelineDealLike) => {
    const ts = d.closedAt ?? d.createdAt;
    if (!ts) return false;
    return new Date(ts) >= monthStart;
  };

  const wonThisMonth = deals.filter((d) => d.status === "won" && inCurrentMonth(d)).length;
  const lostThisMonth = deals.filter((d) => d.status === "lost" && inCurrentMonth(d)).length;

  return {
    totalActiveCount,
    openCount,
    totalValue,
    avgDealValue,
    weightedForecast,
    winRatePercent,
    wonThisMonth,
    lostThisMonth,
  };
}
