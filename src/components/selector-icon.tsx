import type { SelectorId } from "@/lib/selectors";
import { WheelIcon } from "./wheel-icon";

/** A line-drawn tournament bracket: four entries narrowing to one. */
export function BracketIcon({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d="M2 4h5v5H2M7 6.5h4v5M2 15h5v5H2M7 17.5h4v-6M11 11.5h5" />
      <rect x="16" y="8.5" width="6" height="6" rx="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A line-drawn door, ajar, with a question mark behind it. */
export function DoorIcon({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d="M4 21h16M6 21V3h12v18" />
      <path d="M6 3l6 2v18" fill="currentColor" fillOpacity="0.25" />
      <path d="M13.6 9.3a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.8.6-.8 1.1v.4" strokeWidth="1.4" />
      <circle cx="15.2" cy="14.6" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="10" cy="13" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * A round bomb with a lit fuse. Shaded body, a solid cap and a curly fuse so it can't be
 * mistaken for a magnifying glass (a hollow circle with a straight handle).
 */
export function FuseIcon({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      <circle cx="10" cy="14.5" r="6.8" fill="currentColor" fillOpacity="0.3" />
      {/* the cap the fuse comes out of */}
      <rect
        x="13.9"
        y="7.2"
        width="2.8"
        height="4.2"
        rx="0.6"
        transform="rotate(-45 15.3 9.3)"
        fill="currentColor"
        stroke="none"
      />
      {/* a curly fuse, then the spark */}
      <path d="M16.6 7.9c.9-.9.2-2.2 1.3-2.9s2 .3 2.7-.5" strokeWidth="1.4" />
      <path d="M21.3 1.2v1.2M23 3.6h-1.2M22.5 1.9l-.8.8M20.1 1.9l.5.5" strokeWidth="1.2" />
      {/* shine */}
      <path d="M6.4 12.6a3.8 3.8 0 0 1 2.7-2.6" strokeWidth="1.3" />
    </svg>
  );
}

/** A line-drawn peg board with a token falling into a slot. */
export function PegsIcon({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d="M3 15v6h18v-6M9 17v4M15 17v4" />
      {[
        [6, 6],
        [12, 6],
        [18, 6],
        [9, 10],
        [15, 10],
        [6, 14],
        [12, 14],
        [18, 14],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.9" fill="currentColor" stroke="none" />
      ))}
      <circle cx="12" cy="2.6" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A line-drawn chequered flag. */
export function FlagIcon({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d="M5 21V3" />
      <path d="M5 4h14v10H5" />
      <path
        d="M5 4h3.5v3.33H5zM12 4h3.5v3.33H12zM8.5 7.33H12v3.34H8.5zM15.5 7.33H19v3.34h-3.5zM5 10.67h3.5V14H5zM12 10.67h3.5V14H12z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

/** Each selector's icon, drawn in currentColor. */
export function SelectorIcon({ id, className }: { id: SelectorId; className?: string }) {
  if (id === "headToHead") return <BracketIcon className={className} />;
  if (id === "mystery") return <DoorIcon className={className} />;
  if (id === "hotPotato") return <FuseIcon className={className} />;
  if (id === "prizeDrop") return <PegsIcon className={className} />;
  if (id === "race") return <FlagIcon className={className} />;
  return <WheelIcon className={className} />;
}
