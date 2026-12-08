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
    <section className="card min-w-0 p-4 text-sm">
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
        <p className="mt-3 text-xs text-muted">{roundsLine(selector, mode, spins)}</p>
      )}
    </section>
  );
}

/**
 * One line of the story: a marker in a fixed column (★ for the pick, the round it went
 * out, the door), the title on one line, and the details quietly underneath.
 */
function Row({
  mark,
  title,
  sub,
  pick = false,
}: {
  mark: React.ReactNode;
  title: string;
  sub?: React.ReactNode;
  pick?: boolean;
}) {
  return (
    <li className="flex items-start gap-3">
      <span
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center justify-center rounded text-[0.7rem] tabular-nums ${
          pick ? "bg-gold/15 text-gold" : "bg-surface-2 text-muted"
        }`}
      >
        {mark}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate ${pick ? "font-semibold" : "text-foreground/80"}`} title={title}>
          {title}
        </p>
        {sub && <p className="truncate text-xs text-muted">{sub}</p>}
      </div>
    </li>
  );
}

/** Nominees in the order they went out; whoever's left at the top. */
function Knockouts({ nominees, finalRace }: { nominees: Nominee[]; finalRace: boolean }) {
  const standing = nominees.filter((n) => n.eliminatedRound === null);
  const out = nominees
    .filter((n) => n.eliminatedRound !== null)
    .sort((a, b) => b.eliminatedRound! - a.eliminatedRound!);
  return (
    <ul className="mt-3 space-y-2.5">
      {standing.map((n) => (
        <Row key={n.title} pick mark="★" title={n.title} sub={`${n.by}’s pick · the winner`} />
      ))}
      {out.map((n, i) => (
        <Row
          key={n.title}
          mark={finalRace ? ordinal(standing.length + i + 1) : `R${n.eliminatedRound}`}
          title={n.title}
          sub={`${n.by}’s pick · ${
            finalRace
              ? `finished ${ordinal(standing.length + i + 1)}`
              : `out in round ${n.eliminatedRound}`
          }`}
        />
      ))}
    </ul>
  );
}

function Bracket({ rounds }: { rounds: Extract<GameStory, { kind: "bracket" }>["rounds"] }) {
  return (
    <div className="mt-3 space-y-4">
      {[...rounds].reverse().map((r) => (
        <div key={r.name}>
          <p className="text-xs uppercase tracking-widest text-muted">{r.name}</p>
          <ul className="mt-1.5 space-y-2">
            {r.matchups.map((m, i) => (
              <li key={i} className="rounded-lg bg-surface-2/60 px-3 py-2">
                {m.b === null ? (
                  <Side title={m.a} won note="free pass" />
                ) : (
                  <>
                    <Side title={m.a} won={m.winner === m.a} note={m.votes?.[0]} />
                    <Side title={m.b} won={m.winner === m.b} note={m.votes?.[1]} />
                    {m.decidedBy && (
                      <p className="mt-1 text-xs text-muted">Called by {m.decidedBy}</p>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** One movie in a matchup: ✓ if it went through, its votes (or a note) on the right. */
function Side({ title, won, note }: { title: string; won: boolean; note?: React.ReactNode }) {
  return (
    <p className={`flex items-center gap-2 ${won ? "" : "text-muted"}`}>
      <span className={`w-3 shrink-0 text-center text-xs ${won ? "text-emerald-300" : ""}`}>
        {won ? "✓" : ""}
      </span>
      <span className={`min-w-0 flex-1 truncate ${won ? "font-semibold" : ""}`} title={title}>
        {title}
      </span>
      {note !== undefined && (
        <span className="shrink-0 text-xs tabular-nums text-muted">{note}</span>
      )}
    </p>
  );
}

function Doors({
  opened,
  closed,
  knockout,
}: Omit<Extract<GameStory, { kind: "doors" }>, "kind"> & { knockout: boolean }) {
  const last = knockout && closed.length === 1 ? closed[0] : null;
  return (
    <>
      <ul className="mt-3 space-y-2.5">
        {last && (
          <Row
            pick
            mark={`#${last.number}`}
            title={last.title}
            sub="The last door left · the pick"
          />
        )}
        {[...opened].reverse().map((d) => (
          <Row
            key={d.number}
            pick={!knockout}
            mark={`#${d.number}`}
            title={d.title}
            sub={[knockout ? "Out" : "The pick", d.by && `opened by ${d.by}`]
              .filter(Boolean)
              .join(" · ")}
          />
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        {opened.length} of {opened.length + closed.length} doors opened
      </p>
    </>
  );
}
