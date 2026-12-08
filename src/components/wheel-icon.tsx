/**
 * A small prize wheel, line-drawn: a rim with pegs, eight spokes, a hub and the pointer on
 * top, like the one on the spinner. Drawn in currentColor, so it takes the text color of
 * whatever it sits in.
 */
const CX = 12;
const CY = 13;
const RIM = 8.5;

const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [+(CX + r * Math.cos(a)).toFixed(2), +(CY + r * Math.sin(a)).toFixed(2)] as const;
};

const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
// Spokes sit between slices, so the pointer lands in the middle of one.
const SPOKES = ANGLES.map((deg) => [at(deg + 22.5, 2.2), at(deg + 22.5, RIM)] as const);
const PEGS = ANGLES.map((deg) => at(deg + 22.5, RIM));

export function WheelIcon({ className = "size-[1.15em]" }: { className?: string }) {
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
      <circle cx={CX} cy={CY} r={RIM} />
      {SPOKES.map(([[x1, y1], [x2, y2]]) => (
        <line key={`${x2}-${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="1.1" />
      ))}
      {PEGS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={0.9} fill="currentColor" stroke="none" />
      ))}
      <circle cx={CX} cy={CY} r={2.2} />
      <path d="M9.6 1.6h4.8L12 5.6z" fill="currentColor" />
    </svg>
  );
}
