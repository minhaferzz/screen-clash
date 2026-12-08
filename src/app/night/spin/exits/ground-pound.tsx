import { seg, easeIn, CX, CY, screenFrame, Glove, type ExitProps } from "./kit";

/** A giant stone fist slams down and craters the slice. */
export function GroundPound({ p, screenAngle, body }: ExitProps) {
  const drop = seg(p, 0, 0.3);
  const squash = seg(p, 0.3, 0.38);
  const lift = seg(p, 0.55, 0.85);
  const gone = seg(p, 0.72, 1);
  const fistY = -700 + 690 * easeIn(drop) + 60 * squash - 760 * easeIn(lift);
  const dust = seg(p, 0.3, 0.85);
  return (
    <g>
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`} opacity={1 - gone}>
        {/* Crater and cracks */}
        {squash > 0 && (
          <>
            <ellipse cy={75} rx={150 * squash} ry={30 * squash} fill="#000" opacity={0.55} />
            {[-150, -110, -60, -20, 25, 70, 115, 155].map((a, i) => {
              const len = (70 + (i % 3) * 35) * squash;
              const rad = (a * Math.PI) / 180;
              return (
                <path
                  key={a}
                  d={`M${Math.cos(rad) * 60} ${75 + Math.sin(rad) * 14} l${Math.cos(rad) * len * 0.5} ${Math.sin(rad) * len * 0.12 + 4} l${Math.cos(rad) * len * 0.5} ${Math.sin(rad) * len * 0.12 - 3}`}
                  fill="none"
                  stroke="#000"
                  strokeWidth={4}
                  opacity={0.7}
                />
              );
            })}
          </>
        )}
      </g>
      <g
        opacity={1 - gone}
        transform={screenFrame(
          screenAngle,
          `translate(${CX} ${CY + 70 * squash}) scale(${1 + 0.4 * squash} ${1 - 0.88 * squash}) translate(${-CX} ${-CY})`,
        )}
      >
        {body}
      </g>
      <g transform={`translate(${CX} ${CY}) rotate(${-screenAngle})`}>
        {drop > 0 && squash === 0 && (
          <ellipse cy={75} rx={110 * drop} ry={20 * drop} fill="#000" opacity={0.45 * drop} />
        )}
        {dust > 0 &&
          dust < 1 &&
          [-1, 1].map((dir) =>
            [0, 1, 2, 3].map((i) => (
              <circle
                key={`${dir}${i}`}
                cx={dir * (60 + dust * (120 + i * 40))}
                cy={70 - i * 14 - dust * 40}
                r={14 + dust * 24 - i * 3}
                fill="#9c9286"
                opacity={0.75 * (1 - dust)}
              />
            )),
          )}
        {lift < 1 && (
          <g transform={`translate(0 ${fistY}) rotate(180) scale(1.9)`}>
            <Glove fill="#7d7f8c" shade="#4a4c57" cuff="#5d5f6b" />
          </g>
        )}
      </g>
    </g>
  );
}
