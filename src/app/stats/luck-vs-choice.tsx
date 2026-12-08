import type { PickedHow, ScoreGroup, Stats } from "@/lib/stats";
import { FAMILIES } from "@/lib/selectors";
import { BarList } from "./bar-list";

const HOW: Record<PickedHow, { icon: string; label: string }> = {
  chance: { icon: FAMILIES.chance.icon, label: "Left to chance" },
  together: { icon: FAMILIES.together.icon, label: "Decided together" },
  overruled: { icon: "🚨", label: "We overruled the game" },
  justPicked: { icon: "👉", label: "Just picked, no game" },
};

/** The headline: whether luck or the group picks better movies. */
function verdict(chance: ScoreGroup, together: ScoreGroup) {
  if (chance.avg === null || together.avg === null) {
    return "Rate nights picked both ways (a game of chance and a group game) to see which picks better.";
  }
  const gap = chance.avg - together.avg;
  const lead =
    Math.abs(gap) < 0.05
      ? "Dead even."
      : gap > 0
        ? `Luck is ahead by ${gap.toFixed(1)}.`
        : `Choice is ahead by ${(-gap).toFixed(1)}.`;
  return `Chance picks average ${chance.avg.toFixed(1)}, group picks ${together.avg.toFixed(1)}. ${lead}`;
}

/**
 * Luck vs. choice: the group's average score for movies picked by chance, picked
 * together, overruled, or just picked, and for each game.
 */
export function LuckVsChoice({ luck }: { luck: Stats["luck"] }) {
  return (
    <>
      <p className="text-lg">{verdict(luck.how.chance, luck.how.together)}</p>
      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        {(Object.keys(HOW) as PickedHow[]).map((h) => {
          const g = luck.how[h];
          return (
            <div key={h} className="card flex flex-col p-4">
              <p className="text-sm text-muted">
                <span aria-hidden>{HOW[h].icon}</span> {HOW[h].label}
              </p>
              <p className="mt-auto pt-1 text-3xl font-semibold">
                {g.avg?.toFixed(1) ?? "–"}
                {g.avg !== null && <span className="text-base font-normal text-muted">/10</span>}
              </p>
              <p className="text-xs text-muted">
                {g.nights} night{g.nights === 1 ? "" : "s"}
              </p>
            </div>
          );
        })}
      </div>
      <div className="mt-8 max-w-xl">
        <h3 className="mb-2 text-sm text-muted">Average score by game (when its pick stuck)</h3>
        <BarList
          bars={luck.games.map((g) => ({
            label: g.name,
            value: g.avg,
            hint: `${g.nights} night${g.nights === 1 ? "" : "s"}`,
          }))}
          max={10}
          digits={1}
          unit={["out of 10", "out of 10"]}
        />
      </div>
    </>
  );
}
