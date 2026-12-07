import { useId } from "react";
import { cn } from "@/lib/utils";

interface InaiLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

const LEFT_BUBBLE_PATH =
  "M 252 60 H 222 A 58 58 0 0 0 164 118 V 136 A 58 58 0 0 0 183 179 L 175 212 L 213 193 A 58 58 0 0 0 222 194 H 252 A 58 58 0 0 0 310 136 V 118 A 58 58 0 0 0 252 60 Z M 252 84 A 34 34 0 0 1 286 118 V 136 A 34 34 0 0 1 252 170 H 222 A 34 34 0 0 1 188 136 V 118 A 34 34 0 0 1 222 84 Z";

const RIGHT_BUBBLE_PATH =
  "M 348 60 H 378 A 58 58 0 0 1 436 118 V 136 A 58 58 0 0 1 417 179 L 425 212 L 387 193 A 58 58 0 0 1 378 194 H 348 A 58 58 0 0 1 290 136 V 118 A 58 58 0 0 1 348 60 Z M 348 84 A 34 34 0 0 0 314 118 V 136 A 34 34 0 0 0 348 170 H 378 A 34 34 0 0 0 412 136 V 118 A 34 34 0 0 0 378 84 Z";

/**
 * Interlocking emerald & cyan speech-bubble SVG mark for Inai (இணை).
 */
export function InaiLogo({
  className,
  size = 34,
  showWordmark = true,
  subtitle,
}: InaiLogoProps) {
  const uid = useId().replace(/:/g, "");
  const leftGradId = `${uid}-leftGrad`;
  const rightGradId = `${uid}-rightGrad`;
  const topClipId = `${uid}-topClip`;
  const bottomClipId = `${uid}-bottomClip`;
  const leftPathId = `${uid}-leftPath`;
  const rightPathId = `${uid}-rightPath`;

  const svgWidth = Math.round(size * 1.45);

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={svgWidth}
        height={size}
        viewBox="152 48 296 176"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 ease-out group-hover:scale-105"
      >
        <defs>
          <linearGradient id={leftGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0D6E52" />
            <stop offset="55%" stopColor="#1E9E63" />
            <stop offset="100%" stopColor="#3CD070" />
          </linearGradient>

          <linearGradient id={rightGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0088B8" />
            <stop offset="55%" stopColor="#00B4D8" />
            <stop offset="100%" stopColor="#2CE6C8" />
          </linearGradient>

          <clipPath id={topClipId}>
            <rect x="200" y="30" width="140" height="80" />
          </clipPath>

          <clipPath id={bottomClipId}>
            <rect x="260" y="145" width="120" height="70" />
          </clipPath>

          <path id={leftPathId} d={LEFT_BUBBLE_PATH} />
          <path id={rightPathId} d={RIGHT_BUBBLE_PATH} />
        </defs>

        <use href={`#${leftPathId}`} fill={`url(#${leftGradId})`} />
        <use href={`#${rightPathId}`} fill={`url(#${rightGradId})`} />

        <g clipPath={`url(#${topClipId})`}>
          <use
            href={`#${leftPathId}`}
            fill="none"
            className="stroke-white dark:stroke-zinc-950"
            strokeWidth="10"
            strokeLinejoin="round"
          />
          <use href={`#${leftPathId}`} fill={`url(#${leftGradId})`} />
        </g>

        <g clipPath={`url(#${bottomClipId})`}>
          <use
            href={`#${rightPathId}`}
            fill="none"
            className="stroke-white dark:stroke-zinc-950"
            strokeWidth="10"
            strokeLinejoin="round"
          />
          <use href={`#${rightPathId}`} fill={`url(#${rightGradId})`} />
        </g>
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-bold tracking-tight text-emerald-900 dark:text-emerald-400">
              இணை
            </span>
            <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              inai
            </span>
          </div>
          {subtitle && (
            <span className="mt-0.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
