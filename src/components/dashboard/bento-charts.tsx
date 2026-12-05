"use client";

import { useEffect, useState } from "react";

/**
 * Animated SVG ring gauge for Bento Dashboard metrics.
 */
export function RingGauge({
  percent,
  label,
  valueText,
}: {
  percent: number;
  label: string;
  valueText: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(4, Math.min(100, percent));
  const offset = mounted ? circumference * (1 - clamped / 100) : circumference;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            className="text-zinc-200/80 dark:text-zinc-800"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="url(#inaiRingGrad)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
          <defs>
            <linearGradient id="inaiRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular-nums text-base font-semibold">{valueText}</span>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
        <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
          SSE + BullMQ active
        </p>
      </div>
    </div>
  );
}

/**
 * Interactive 7-bar activity visualizer with hover tooltips.
 */
export function ActivityBars({ values }: { values: number[] }) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const max = Math.max(...values, 1);

  return (
    <div className="flex h-32 items-end justify-between gap-2 pt-4">
      {values.map((v, idx) => {
        const heightPct = Math.max(12, Math.round((v / max) * 100));
        return (
          <div key={days[idx]} className="group flex flex-1 flex-col items-center gap-1.5">
            <div className="relative flex h-24 w-full items-end justify-center">
              <div
                className="w-full max-w-[26px] rounded-t-lg bg-gradient-to-t from-emerald-600 to-emerald-400/90 shadow-sm transition-all duration-300 group-hover:scale-y-105 group-hover:from-emerald-500 group-hover:to-teal-300"
                style={{ height: `${heightPct}%` }}
                title={`${days[idx]}: ${v}`}
              />
            </div>
            <span className="tabular-nums text-[10px] font-medium text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200">
              {days[idx]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
