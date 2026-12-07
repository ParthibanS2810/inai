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
 * Official Inai (இணை) interlocking WhatsApp bubbles + Dual-Node Sync core mark.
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
  const bridgeGradId = `${uid}-bridgeGrad`;
  const topClipId = `${uid}-topClip`;
  const bottomClipId = `${uid}-bottomClip`;
  const leftPathId = `${uid}-leftPath`;
  const rightPathId = `${uid}-rightPath`;

  const svgWidth = Math.round(size * 1.66);

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={svgWidth}
        height={size}
        viewBox="0 0 300 180"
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

          <linearGradient id={bridgeGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1E9E63" />
            <stop offset="50%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#0088B8" />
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

        <g transform="translate(-150, -46)">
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

          {/* Dual-Node Sync Core */}
          <line
            x1="230"
            y1="126"
            x2="230"
            y2="152"
            stroke="#1E9E63"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <circle cx="230" cy="105" r="6.5" fill="#1E9E63" />

          <line
            x1="370"
            y1="102"
            x2="370"
            y2="128"
            stroke="#0088B8"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <circle cx="370" cy="149" r="6.5" fill="#00B4D8" />

          <path
            d="M 230 139 C 285 139, 315 115, 370 115"
            fill="none"
            className="stroke-white dark:stroke-zinc-950"
            strokeWidth="17"
            strokeLinecap="round"
          />
          <path
            d="M 230 139 C 285 139, 315 115, 370 115"
            fill="none"
            stroke={`url(#${bridgeGradId})`}
            strokeWidth="10"
            strokeLinecap="round"
          />
        </g>
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-bold tracking-tight text-[#0A5C3B] dark:text-emerald-400">
              இணை
            </span>
            <span className="text-[15px] font-bold tracking-tight text-[#091E36] dark:text-slate-50">
              inai
            </span>
          </div>
          {subtitle && (
            <span className="mt-0.5 text-[11px] font-medium text-zinc-500 dark:text-slate-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
