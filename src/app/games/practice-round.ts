/**
 * A practice round that lives in the browser: the same rules as the server's actions
 * (src/app/night/actions.ts and each game's own actions), played against sample data and
 * never saved. Each game on /games gets its own round.
 */
import type { CycleEvent } from "@/lib/realtime-shared";
import type { CycleEventSource } from "@/lib/use-cycle-events";
import { RACE_HEAT, finalOrder, finalVariant, type RaceMode } from "@/lib/race-shared";
import { nextMatchup, type BracketMatchup, type VoteState } from "@/lib/bracket-shared";
import type { DoorView, MysteryMode } from "@/lib/doors-shared";
import type { SelectorId } from "@/lib/selectors";
import type { GameActions } from "../night/shared/game-backend";
import { SAMPLE_MEMBERS, type SampleMovie } from "./sample";

/** You, in the practice round */
const ME = "You";

/** The wheel's exits, as the server draws them. */
const EXITS = [
  "burn",
  "shatter",
  "rejected",
  "projector",
  "trapdoor",
  "anvil",
  "abducted",
  "sniped",
  "guillotine",
  "dynamite",
  "uppercut",
  "freeze",
  "fireball",
  "groundpound",
  "gameover",
  "shotdown",
  "glitch",
  "bricks",
];

const randomInt = (n: number) => Math.floor(Math.random() * n);
function shuffle<T>(xs: readonly T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Spin = { id: number; round: number; movieId: number; variant: string };
type Matchup = BracketMatchup & { decidedAt: number | null; shown: boolean };
type Door = { number: number; movieId: number; openedAt: number | null; openedBy: string | null };

export type PracticeState = {
  movies: (SampleMovie & { eliminatedRound: number | null })[];
  spins: Spin[];
  raceMode: RaceMode;
  mysteryMode: MysteryMode;
  liveVotes: boolean;
  matchups: Matchup[];
  /** Votes on each matchup: member name → movie id */
  votes: Record<number, Record<string, number>>;
  doors: Door[];
  pick: number | null;
};

type Result = { error?: string };
const ok = async <T extends object>(out: T) => out;

export class PracticeRound implements CycleEventSource {
  /** Fake round id: the events and the games only need it to match. */
  readonly cycleId: number;
  private state: PracticeState;
  private ids = 1;
  private clock = 0;
  private listeners = new Set<(e: CycleEvent) => void>();
  private watchers = new Set<() => void>();

  constructor(
    readonly selector: SelectorId,
    private readonly lineup: SampleMovie[],
  ) {
    this.cycleId = -1 - randomInt(1_000_000);
    // Spin ids seed each show's moves; start somewhere different every time.
    this.ids = 1 + randomInt(100_000);
    this.state = this.fresh();
  }

  private fresh(): PracticeState {
    const s: PracticeState = {
      movies: this.lineup.map((m) => ({ ...m, eliminatedRound: null })),
      spins: [],
      raceMode: this.state?.raceMode ?? "heats",
      mysteryMode: this.state?.mysteryMode ?? "pick",
      liveVotes: this.state?.liveVotes ?? false,
      matchups: [],
      votes: {},
      doors: shuffle(this.lineup).map((m, i) => ({
        number: i + 1,
        movieId: m.movieId,
        openedAt: null,
        openedBy: null,
      })),
      pick: null,
    };
    if (this.selector === "headToHead") {
      s.matchups = layoutRoundOne(this.lineup.map((m) => m.movieId)).map((m) => ({
        id: this.ids++,
        round: 1,
        slot: m.slot,
        a: m.a,
        b: m.b,
        winner: m.b === null ? m.a : null,
        decidedBy: null,
        decidedAt: m.b === null ? this.clock++ : null,
        shown: false,
      }));
      this.advance(s);
    }
    return s;
  }

  // ── Store plumbing (useSyncExternalStore and the games' event feed) ──

  getState = () => this.state;
  watch = (onChange: () => void) => {
    this.watchers.add(onChange);
    return () => void this.watchers.delete(onChange);
  };
  subscribe = (listener: (e: CycleEvent) => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private set(next: PracticeState, event?: CycleEvent) {
    this.state = next;
    this.watchers.forEach((w) => w());
    // Like the live connection: other screens hear about it a moment later.
    if (event) window.setTimeout(() => this.listeners.forEach((l) => l(event)), 0);
  }

  private edit(change: (s: PracticeState) => void, event?: CycleEvent) {
    const next = structuredClone(this.state);
    change(next);
    this.set(next, event);
  }

  // ── What the page shows ──

  /** The doors as a viewer may see them: closed doors stay secret until the game is over. */
  doorViews(): DoorView[] {
    const over = this.state.pick !== null;
    return this.state.doors.map((d) => ({
      number: d.number,
      movieId: d.openedAt !== null || over ? d.movieId : null,
      open: d.openedAt !== null,
      openedBy: d.openedBy,
    }));
  }

  /** Votes on the current matchup, as you may see them. */
  voteState(): VoteState | null {
    const current = nextMatchup(this.state.matchups);
    if (!this.state.liveVotes || !current) return null;
    const votes = this.state.votes[current.id] ?? {};
    const m = this.state.matchups.find((x) => x.id === current.id)!;
    let tally: Record<number, number> | null = null;
    if (m.shown) {
      tally = {};
      for (const movieId of Object.values(votes)) tally[movieId] = (tally[movieId] ?? 0) + 1;
    }
    return {
      matchupId: current.id,
      count: Object.keys(votes).length,
      members: SAMPLE_MEMBERS.length + 1,
      mine: votes[ME] ?? null,
      tally,
    };
  }

  // ── The actions ──

  /** Same shape as the server actions; the round id is ignored. */
  readonly actions: GameActions = {
    spin: async () => this.spin(),
    respin: async () => {
      const error = this.undoLastSpin(false);
      return error ? { error } : this.spin();
    },
    undoSpin: async () => {
      const error = this.undoLastSpin(true);
      return error ? { error } : {};
    },
    resetRound: async () => {
      this.set(this.fresh(), { type: "reset", cycleId: this.cycleId, by: ME });
      return {};
    },
    setRaceMode: async (_c, mode) => {
      if (this.state.spins.length) return { error: "The race has started" };
      this.edit((s) => void (s.raceMode = mode), { type: "status", cycleId: this.cycleId, by: ME });
      return {};
    },
    pickWinner: async (_c, matchupId, movieId) => this.pickWinner(matchupId, movieId),
    undoPick: async () => this.undoPick(),
    castVote: async (_c, matchupId, movieId) => this.castVote(matchupId, movieId),
    showVotes: async (_c, matchupId) => {
      this.edit(
        (s) => {
          const m = s.matchups.find((x) => x.id === matchupId);
          if (m) m.shown = true;
        },
        { type: "vote", cycleId: this.cycleId, matchupId },
      );
      return {};
    },
    setLiveVotes: async (_c, on) => {
      this.edit((s) => void (s.liveVotes = on), {
        type: "vote",
        cycleId: this.cycleId,
        matchupId: null,
      });
      return {};
    },
    openDoor: async (_c, number) => this.openDoor(number),
    undoDoor: async () => this.undoDoor(),
    setMysteryMode: async (_c, mode) => {
      if (this.state.doors.some((d) => d.openedAt !== null))
        return { error: "A door is already open" };
      this.edit((s) => void (s.mysteryMode = mode), {
        type: "status",
        cycleId: this.cycleId,
        by: ME,
      });
      return {};
    },
  };

  // ── Chance games: one knockout per round, stored as spins ──

  private spin() {
    const s = this.state;
    const left = s.movies.filter((m) => m.eliminatedRound === null);
    if (left.length < 2) return ok({ error: "Need at least two movies on the wheel" });
    const round = (s.spins.at(-1)?.round ?? 0) + 1;

    let out: typeof left;
    let variant: string;
    if (this.selector === "race" && s.raceMode === "final") {
      const order = shuffle(left); // finishing order, winner first
      out = order.slice(1).reverse();
      variant = finalVariant(order.map((m) => m.movieId));
    } else {
      out = [left[randomInt(left.length)]];
      variant =
        this.selector === "hotPotato"
          ? `hops:${9 + randomInt(6)}`
          : this.selector === "prizeDrop"
            ? "drop"
            : this.selector === "race"
              ? RACE_HEAT
              : EXITS[randomInt(EXITS.length)];
    }

    const spins = out.map((m, i) => ({
      id: this.ids++,
      round: round + i,
      movieId: m.movieId,
      variant,
    }));
    const event: Extract<CycleEvent, { type: "spin" }> = {
      type: "spin",
      cycleId: this.cycleId,
      spinId: spins[0].id,
      round,
      eliminatedMovieId: out[0].movieId,
      wheel: left.map((m) => m.movieId),
      variant,
      by: ME,
    };
    this.edit((n) => {
      for (const sp of spins) {
        n.spins.push(sp);
        n.movies.find((m) => m.movieId === sp.movieId)!.eliminatedRound = sp.round;
      }
      const survivors = n.movies.filter((m) => m.eliminatedRound === null);
      n.pick = survivors.length === 1 ? survivors[0].movieId : null;
    }, event);
    return ok({ event });
  }

  private undoLastSpin(announce: boolean): string | null {
    const last = this.state.spins.at(-1);
    if (!last) return "Nothing to undo";
    // One big race is undone as a whole.
    const batch = finalOrder(last.variant)
      ? this.state.spins.filter((sp) => sp.variant === last.variant)
      : [last];
    const ids = new Set(batch.map((b) => b.id));
    const back = new Set(batch.map((b) => b.movieId));
    this.edit(
      (n) => {
        n.spins = n.spins.filter((sp) => !ids.has(sp.id));
        for (const m of n.movies) if (back.has(m.movieId)) m.eliminatedRound = null;
        n.pick = null;
      },
      announce ? { type: "undo", cycleId: this.cycleId, by: ME } : undefined,
    );
    return null;
  }

  // ── Head to head ──

  /** Create every matchup whose two feeders are decided; set the pick once the final is. */
  private advance(s: PracticeState) {
    const at = new Map(s.matchups.map((m) => [`${m.round}:${m.slot}`, m]));
    const first = s.matchups.filter((m) => m.round === 1).length;
    for (let round = 1, count = first; count >= 1; round++, count /= 2) {
      if (count === 1) {
        s.pick = at.get(`${round}:0`)?.winner ?? null;
        return;
      }
      for (let k = 0; k < count / 2; k++) {
        const left = at.get(`${round}:${2 * k}`);
        const right = at.get(`${round}:${2 * k + 1}`);
        if (!left?.winner || !right?.winner || at.has(`${round + 1}:${k}`)) continue;
        const made: Matchup = {
          id: this.ids++,
          round: round + 1,
          slot: k,
          a: left.winner,
          b: right.winner,
          winner: null,
          decidedBy: null,
          decidedAt: null,
          shown: false,
        };
        s.matchups.push(made);
        at.set(`${round + 1}:${k}`, made);
      }
    }
    s.matchups.sort((x, y) => x.round - y.round || x.slot - y.slot);
  }

  private pickWinner(matchupId: number, movieId: number) {
    const m = this.state.matchups.find((x) => x.id === matchupId);
    if (!m) return ok({ error: "Matchup not found" });
    if (m.winner !== null) return ok({ error: "Someone already picked this one" });
    if (movieId !== m.a && movieId !== m.b) return ok({ error: "Not in this matchup" });
    const loser = movieId === m.a ? m.b! : m.a;
    let champion = false;
    this.edit((n) => {
      const x = n.matchups.find((y) => y.id === matchupId)!;
      x.winner = movieId;
      x.decidedBy = ME;
      x.decidedAt = this.clock++;
      n.movies.find((mv) => mv.movieId === loser)!.eliminatedRound = x.round;
      this.advance(n);
      champion = n.pick !== null;
    });
    const event: Extract<CycleEvent, { type: "matchup" }> = {
      type: "matchup",
      cycleId: this.cycleId,
      matchupId,
      winnerMovieId: movieId,
      loserMovieId: loser,
      champion,
      by: ME,
    };
    this.set(this.state, event);
    return ok({ event });
  }

  private undoPick(): Promise<Result> {
    const last = this.state.matchups
      .filter((m) => m.decidedAt !== null && m.b !== null)
      .sort((x, y) => x.decidedAt! - y.decidedAt!)
      .at(-1);
    if (!last) return ok({ error: "Nothing to undo" });
    this.edit(
      (n) => {
        n.matchups = n.matchups.filter(
          (m) => !(m.round === last.round + 1 && m.slot === Math.floor(last.slot / 2)),
        );
        const x = n.matchups.find((m) => m.id === last.id)!;
        const loser = x.winner === x.a ? x.b : x.a;
        x.winner = null;
        x.decidedAt = null;
        x.decidedBy = null;
        n.movies.find((mv) => mv.movieId === loser)!.eliminatedRound = null;
        n.pick = null;
      },
      { type: "undo", cycleId: this.cycleId, by: ME },
    );
    return ok({});
  }

  /** Your vote, and the sample members chiming in so there's a tally to show. */
  private castVote(matchupId: number, movieId: number): Promise<Result> {
    const m = this.state.matchups.find((x) => x.id === matchupId);
    if (!m || m.b === null || m.winner !== null) return ok({ error: "Matchup not found" });
    if (movieId !== m.a && movieId !== m.b) return ok({ error: "Not in this matchup" });
    this.edit(
      (n) => {
        const votes = (n.votes[matchupId] ??= {});
        votes[ME] = movieId;
        for (const name of SAMPLE_MEMBERS.slice(0, 3 + randomInt(SAMPLE_MEMBERS.length - 2))) {
          votes[name] ??= Math.random() < 0.5 ? m.a : m.b!;
        }
      },
      { type: "vote", cycleId: this.cycleId, matchupId },
    );
    return ok({});
  }

  // ── Mystery pick ──

  private openDoor(number: number) {
    const s = this.state;
    if (s.pick !== null) return ok({ error: "The doors have already chosen" });
    const door = s.doors.find((d) => d.number === number);
    if (!door) return ok({ error: "No such door" });
    if (door.openedAt !== null) return ok({ error: "Someone already opened that door" });

    let done = false;
    this.edit((n) => {
      const d = n.doors.find((x) => x.number === number)!;
      d.openedAt = this.clock++;
      d.openedBy = ME;
      if (n.mysteryMode === "knockout") {
        const opened = n.doors.filter((x) => x.openedAt !== null).length;
        n.movies.find((m) => m.movieId === d.movieId)!.eliminatedRound = opened;
        const closed = n.doors.filter((x) => x.openedAt === null);
        if (closed.length === 1) {
          n.pick = closed[0].movieId;
          done = true;
        }
      } else {
        for (const m of n.movies) if (m.movieId !== d.movieId) m.eliminatedRound = 1;
        n.pick = d.movieId;
        done = true;
      }
    });
    const event: Extract<CycleEvent, { type: "door" }> = {
      type: "door",
      cycleId: this.cycleId,
      door: number,
      movieId: door.movieId,
      done,
      by: ME,
    };
    this.set(this.state, event);
    return ok({ event });
  }

  private undoDoor(): Promise<Result> {
    const last = this.state.doors
      .filter((d) => d.openedAt !== null)
      .sort((x, y) => x.openedAt! - y.openedAt!)
      .at(-1);
    if (!last) return ok({ error: "Nothing to undo" });
    this.edit(
      (n) => {
        const d = n.doors.find((x) => x.number === last.number)!;
        d.openedAt = null;
        d.openedBy = null;
        for (const m of n.movies) {
          if (n.mysteryMode !== "knockout" || m.movieId === last.movieId) m.eliminatedRound = null;
        }
        n.pick = null;
      },
      { type: "undo", cycleId: this.cycleId, by: ME },
    );
    return ok({});
  }
}

/** Round 1 of a bracket, as the server lays it out (free passes spread out). */
function layoutRoundOne(movieIds: number[]) {
  const shuffled = shuffle(movieIds);
  let size = 2;
  while (size < shuffled.length) size *= 2;
  const slots = size / 2;
  const passes = size - shuffled.length;
  const out: { slot: number; a: number; b: number | null }[] = [];
  let next = 0;
  for (let slot = 0; slot < slots; slot++) {
    const isPass = Math.floor(((slot + 1) * passes) / slots) > Math.floor((slot * passes) / slots);
    const a = shuffled[next++];
    const b = isPass ? null : shuffled[next++];
    out.push({ slot, a, b });
  }
  return out;
}
