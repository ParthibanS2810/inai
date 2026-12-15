"use client";

import { BarChart3, DollarSign, Percent, Target, TrendingUp, Trophy } from "lucide-react";
import { useMemo } from "react";
import {
  computePipelineAnalytics,
  type PipelineDealLike,
  type PipelineStageLike,
} from "@/lib/pipelines";

interface PipelineAnalyticsBarProps {
  stages: PipelineStageLike[];
  deals: PipelineDealLike[];
  currency?: string;
}

export function PipelineAnalyticsBar({
  stages,
  deals,
  currency = "USD",
}: PipelineAnalyticsBarProps) {
  const stats = useMemo(() => computePipelineAnalytics(stages, deals), [stages, deals]);

  const formatMoney = (amount: number) =>
    `${currency} ${Math.round(amount).toLocaleString()}`;

  const cards = [
    {
      label: "Active Deals",
      value: String(stats.totalActiveCount),
      sub: `${stats.openCount} open`,
      icon: BarChart3,
      accent: "text-zinc-600 dark:text-zinc-300",
    },
    {
      label: "Pipeline Value",
      value: formatMoney(stats.totalValue),
      sub: "Open + Won",
      icon: DollarSign,
      accent: "text-emerald-600",
    },
    {
      label: "Weighted Forecast",
      value: formatMoney(stats.weightedForecast),
      sub: "Stage probability",
      icon: TrendingUp,
      accent: "text-sky-600",
    },
    {
      label: "Avg Deal Size",
      value: formatMoney(stats.avgDealValue),
      sub: "Per active deal",
      icon: Target,
      accent: "text-amber-600",
    },
    {
      label: "Win Rate",
      value: `${stats.winRatePercent}%`,
      sub: "Won vs closed",
      icon: Percent,
      accent: "text-emerald-600",
    },
    {
      label: "This Month",
      value: `${stats.wonThisMonth}W / ${stats.lostThisMonth}L`,
      sub: "Closed outcomes",
      icon: Trophy,
      accent: "text-violet-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="glass-panel rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>{card.label}</span>
              <Icon className={`h-3.5 w-3.5 ${card.accent}`} strokeWidth={1.5} />
            </div>
            <p className="mt-1.5 text-base font-bold tabular-nums">{card.value}</p>
            <p className="mt-0.5 text-[11px] text-zinc-400">{card.sub}</p>
          </div>
        );
      })}
    </div>
  );
}
