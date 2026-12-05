import { cn } from "@/lib/utils";

interface InaiLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

/**
 * Geometric SVG mark for Inai (இணை — connect, sync, pair).
 * Two interlocking chat-link arcs forming a unified communication bridge.
 */
export function InaiLogo({
  className,
  size = 28,
  showWordmark = true,
  subtitle,
}: InaiLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 ease-out group-hover:scale-105"
      >
        <rect width="32" height="32" rx="8" className="fill-emerald-600" />
        {/* Left interlocking chat-link arc */}
        <path
          d="M14.5 9.5C10.91 9.5 8 12.41 8 16C8 17.64 8.61 19.14 9.62 20.28L8.5 22.5L11.28 21.74C12.24 22.22 13.34 22.5 14.5 22.5H16"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Right interlocking chat-link arc */}
        <path
          d="M17.5 22.5C21.09 22.5 24 19.59 24 16C24 14.36 23.39 12.86 22.38 11.72L23.5 9.5L20.72 10.26C19.76 9.78 18.66 9.5 17.5 9.5H16"
          stroke="white"
          strokeOpacity="0.9"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Central connection node */}
        <circle cx="16" cy="16" r="2.2" fill="white" />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Inai
            </span>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              இணை
            </span>
          </div>
          {subtitle && (
            <span className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
