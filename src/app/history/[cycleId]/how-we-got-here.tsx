import type { GameStory } from "@/lib/history-games";
import { isSelectorId, SELECTORS } from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";

type Nominee = { title: string; by: string; eliminatedRound: number | null };

const ORDINAL = ["1st", "2nd", "3rd"];
const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}th`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How a chance game's rounds are counted, e.g. "5 heats". */
function roundsLine(selector: string | null, mode: string | null, n: number) {
  if (n === 0) return null;
  if (selector === "race") return mode === "final" ? "One big race" : plural(n, "heat", "heats");
  if (selector === "hotPotato") return plural(n, "fuse lit", "fuses lit");
  if (selector === "prizeDrop") return plural(n, "token dropped", "tokens dropped");
  return `${plural(n, "spin", "spins")} of the wheel`;
}

/**
 * The night page's account of how the round got to its movie, told the way its game
 * played: the knockout order for chance games, the bracket for head to head, the doors
 * for mystery pick.
 */
export function HowWeGotHere({
  selector,
  mode,
  nominees,
  spins,
  story,
}: {
  selector: string | null;
  mode: string | null;
  nominees: Nominee[];
  /** Knockout rounds that count (not undone) */
  spins: number;
  story: GameStory;
}) {
  if (nominees.length === 0) return null;
  const game = isSelectorId(selector) ? SELECTORS[selector] : null;

  return (
    <section className="card p-4 text-sm">
      <h2 className="font-display text-2xl tracking-wide text-gold">How we got here</h2>
      {game && (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          <SelectorIcon id={game.id} className="size-4 text-gold" />
          {game.name}
          {game.id === "mystery" && mode === "knockout" && " · door by door"}
          {game.id === "race" && mode === "final" && " · one big race"}
        </p>
      )}
      {story?.kind === "bracket" ? (
        <Bracket rounds={story.rounds} />
      ) : story?.kind === "doors" ? (
        <Doors opened={story.opened} closed={story.closed} knockout={mode === "knockout"} />
      ) : (
        <Knockouts nominees={nominees} finalRace={selector === "race" && mode === "final"} />
      )}
      {!story && spins > 0 && (
        <p className="mt-2 text-xs text-muted">{roundsLine(selector, mode, spins)}</p>
      )}
    </section>
  );
}

/** Nominees in the order they went out; whoever's left at the top. */
function Knockouts({ nominees, finalRace }: { nominees: Nominee[]; finalRace: boolean }) {
  const standing = nominees.filter((n) => n.eliminatedRound === null);
  const out = nominees
    .filter((n) => n.eliminatedRound !== null)
    .sort((a, b) => b.eliminatedRound! - a.eliminatedRound!);
  return (
    <ul className="mt-2 space-y-1">
      {standing.map((n) => (
        <li key={n.title}>
          {n.title} <span className="text-muted">· {n.by}</span>
        </li>
      ))}
      {out.map((n, i) => (
        <li key={n.title} className="text-muted">
          {n.title} · {n.by} ·{" "}
          {finalRace
            ? `finished ${ordinal(standing.length + i + 1)}`
            : `out in round ${n.eliminatedRound}`}
        </li>
      ))}
    </ul>
  );
}

function Bracket({ rounds }: { rounds: Extract<GameStory, { kind: "bracket" }>["rounds"] }) {
  return (
    <div className="mt-2 space-y-3">
      {[...rounds].reverse().map((r) => (
        <div key={r.name}>
          <p className="text-xs uppercase tracking-widest text-muted">{r.name}</p>
          <ul className="mt-1 space-y-1">
            {r.matchups.map((m, i) =>
              m.b === null ? (
                <li key={i} className="text-muted">
                  {m.a} · free pass
                </li>
              ) : (
                <li key={i}>
                  <span className={m.winner === m.a ? "" : "text-muted"}>{m.a}</span>
                  <span className="text-muted"> vs </span>
                  <span className={m.winner === m.b ? "" : "text-muted"}>{m.b}</span>
                  {m.votes && (
                    <span className="text-muted">
                      {" "}
                      ({m.votes[0]}–{m.votes[1]})
                    </span>
                  )}
                  {m.decidedBy && (
                    <span className="block text-xs text-muted">called by {m.decidedBy}</span>
                  )}
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Doors({
  opened,
  closed,
  knockout,
}: Omit<Extract<GameStory, { kind: "doors" }>, "kind"> & { knockout: boolean }) {
  return (
    <>
      <ul className="mt-2 space-y-1">
        {opened.map((d) => (
          <li key={d.number} className={knockout ? "text-muted" : ""}>
            Door {d.number}: {d.title}
            <span className="text-muted">
              {" "}
              · {knockout ? "out" : "the pick"}
              {d.by && `, opened by ${d.by}`}
            </span>
          </li>
        ))}
        {knockout &&
          closed.length === 1 &&
          closed.map((d) => (
            <li key={d.number}>
              Door {d.number}: {d.title}
              <span className="text-muted"> · last door left, the pick</span>
            </li>
          ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {opened.length} of {opened.length + closed.length} doors opened
      </p>
    </>
  );
}
