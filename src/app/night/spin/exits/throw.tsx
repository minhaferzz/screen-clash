import { PIVOT_Y, type ExitProps } from "./kit";

/** The original exit: a short shake, then the slice is flung off the wheel, tumbling. */
export function Throw({ p, body, wedge }: ExitProps) {
  return (
    <g transform={throwTransform(p)} opacity={throwOpacity(p)}>
      {body}
      <path
        d={wedge}
        fill="none"
        stroke="#e8364f"
        strokeWidth={6}
        opacity={Math.max(0, 1 - p / 0.25)}
      />
    </g>
  );
}

/**
 * The throw, in the slice's own coordinates (outward = up): a short shake, then it
 * launches outward, tumbling and growing slightly as it flies off.
 */
function throwTransform(p: number) {
  const shakeEnd = 0.22;
  if (p < shakeEnd) {
    const q = p / shakeEnd;
    const x = Math.sin(q * Math.PI * 7) * 6 * (1 - q * 0.5);
    const lift = -8 * q; // pops loose
    return `translate(${x} ${lift})`;
  }
  const q = (p - shakeEnd) / (1 - shakeEnd);
  const e = q * q; // accelerate away
  const distance = 8 + e * 950;
  const spin = e * 420;
  const scale = 1 + e * 0.35;
  return `translate(0 ${-distance}) rotate(${spin} 0 ${PIVOT_Y}) translate(0 ${PIVOT_Y}) scale(${scale}) translate(0 ${-PIVOT_Y})`;
}

function throwOpacity(p: number) {
  return p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.4);
}
