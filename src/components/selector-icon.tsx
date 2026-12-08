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

/** Each selector's icon, drawn in currentColor. */
export function SelectorIcon({ id, className }: { id: SelectorId; className?: string }) {
  if (id === "headToHead") return <BracketIcon className={className} />;
  return <WheelIcon className={className} />;
}
