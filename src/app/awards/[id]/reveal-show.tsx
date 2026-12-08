"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { finaleStep, revealPosition, type CountRound } from "@/lib/awards-shared";
import { useAwardsEvents } from "@/lib/use-cycle-events";
import { Thumb, PrimaryButton } from "../shared";
import { setRevealStep } from "../actions";
import type { BallotNominee } from "./ballot-board";

export type ShowAward = {
  id: number;
  name: string;
  nominees: BallotNominee[];
  /** Only once its envelope is open: */
  winnerId?: number | null;
  ballotCount?: number;
  rounds?: CountRound[];
};

const ENVELOPE_CSS = `
@keyframes env-flap { to { transform: rotateX(180deg); } }
@keyframes env-sink { to { transform: translateY(70%); opacity: 0; } }
@keyframes env-card { from { transform: translateY(35%) scale(.9); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes env-wobble { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-2deg) } 75% { transform: rotate(2deg) } }
.env-flap { animation: env-flap 600ms ease-in both; }
.env-sink { animation: env-sink 800ms 650ms ease-in both; }
.env-card { animation: env-card 700ms 550ms cubic-bezier(.2,.9,.3,1.2) both; }
.env-wobble:hover { animation: env-wobble 400ms ease-in-out; }
@media (prefers-reduced-motion: reduce) {
  .env-flap, .env-sink, .env-card, .env-wobble:hover { animation: none; }
  .env-sink { display: none; }
}`;

export function RevealShow({
  eventId,
  eventName,
  step,
  awards,
  isHost,
}: {
  eventId: number;
  eventName: string;
  step: number;
  awards: ShowAward[];
  isHost: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Play the envelope only when we watched it open, not when arriving at an opened award.
  const prevStep = useRef(step);
  const [justOpened, setJustOpened] = useState(false);
  useEffect(() => {
    const pos = revealPosition(step, awards.length);
    setJustOpened(pos.stage === "award" && pos.opened && step === prevStep.current + 1);
    prevStep.current = step;
  }, [step, awards.length]);
  useAwardsEvents(eventId, (e) => {
    if (e.type === "reveal") router.refresh();
  });

  const go = (to: number) => {
    setError(null);
    start(async () => {
      const out = await setRevealStep(eventId, to);
      if (out.error) setError(out.error);
    });
  };

  if (!awards.length) {
    return <p className="text-muted">Nothing made it to a ballot, so there&apos;s nothing to reveal.</p>;
  }
  const pos = revealPosition(step, awards.length);

  const hostBar = isHost && (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/5 px-4 py-3">
      <p className="text-sm text-gold">
        You&apos;re hosting: everyone&apos;s screen follows yours.
        {error && <span className="ml-2 text-marquee">{error}</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {step > 0 && (
          <button disabled={pending} onClick={() => go(step - 1)} className="rounded-md border border-border px-3 py-1.5 text-sm">
            ← Back
          </button>
        )}
        {pos.stage !== "finale" && step > 0 && (
          <button
            disabled={pending}
            onClick={() => window.confirm("Skip the show and reveal every winner at once?") && go(finaleStep(awards.length))}
            className="rounded-md border border-border px-3 py-1.5 text-sm text-muted"
          >
            Reveal all
          </button>
        )}
      </div>
    </div>
  );

  if (pos.stage === "lobby") {
    return (
      <section className="space-y-6">
        <style>{ENVELOPE_CSS}</style>
        <div className="rounded-2xl border border-border bg-surface p-6 text-center sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Voting is closed</p>
          <h2 className="mt-2 font-display text-4xl tracking-wide sm:text-5xl">The envelopes are sealed</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">
            {isHost
              ? "Start the show when everyone's together. Each envelope opens on everyone's screen at once."
              : "The show starts when the host is ready. Stay on this page: it follows along by itself."}
          </p>
          <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2 text-sm">
            {awards.map((a) => (
              <li key={a.id} className="rounded-full bg-surface-2 px-3 py-1">
                {a.name}
              </li>
            ))}
          </ul>
          {isHost && (
            <PrimaryButton className="mt-8 px-6 py-3 text-lg" disabled={pending} onClick={() => go(1)}>
              Start the show →
            </PrimaryButton>
          )}
        </div>
        {hostBar}
      </section>
    );
  }

  if (pos.stage === "finale") {
    return (
      <section className="space-y-6">
        <h2 className="text-center font-display text-5xl tracking-wide text-gold">The winners</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {awards.map((a) => {
            const w = a.nominees.find((n) => n.id === a.winnerId);
            return (
              <div key={a.id} className="space-y-2 rounded-xl border border-border bg-surface p-3 text-center">
                <p className="text-xs font-semibold uppercase tracking-widest text-gold">{a.name}</p>
                {w ? (
                  <>
                    <Thumb n={w} className="mx-auto w-24" />
                    <p className="truncate text-sm font-medium">{w.label}</p>
                    <p className="truncate text-xs text-muted">{w.sub}</p>
                  </>
                ) : (
                  <p className="py-8 text-sm text-muted">No votes</p>
                )}
              </div>
            );
          })}
        </div>
        <div className="space-y-2">
          {awards.map((a) => (
            <details key={a.id} className="rounded-xl border border-border bg-surface px-4 py-3">
              <summary className="cursor-pointer text-sm">
                <span className="font-semibold">{a.name}</span>
                <span className="text-muted"> · how the count went</span>
              </summary>
              <Count award={a} />
            </details>
          ))}
        </div>
        {hostBar}
      </section>
    );
  }

  const award = awards[pos.index];
  const winner = pos.opened ? award.nominees.find((n) => n.id === award.winnerId) : undefined;
  const isLast = pos.index === awards.length - 1;

  return (
    <section className="space-y-6">
      <style>{ENVELOPE_CSS}</style>
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
          {eventName} · award {pos.index + 1} of {awards.length}
        </p>
        <h2 className="font-display text-4xl tracking-wide sm:text-5xl">
          And the award for <span className="text-gold">{award.name}</span> goes to…
        </h2>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {award.nominees.map((n) => (
          <div
            key={n.id}
            className={`w-20 text-center transition duration-700 sm:w-24 ${pos.opened && n.id !== award.winnerId ? "opacity-30 grayscale" : ""}`}
          >
            <Thumb n={n} className={`w-full ${pos.opened && n.id === award.winnerId ? "ring-2 ring-gold" : ""}`} />
            <p className="mt-1 truncate text-xs text-muted">{n.label}</p>
          </div>
        ))}
      </div>

      <div className="relative mx-auto grid min-h-80 max-w-md place-items-center [perspective:900px]">
        {!pos.opened ? (
          <button
            onClick={() => isHost && go(step + 1)}
            disabled={!isHost || pending}
            className={`relative h-52 w-80 max-w-full rounded-md bg-[#efe3c2] shadow-[0_20px_60px_rgba(0,0,0,.6)] ${isHost ? "env-wobble cursor-pointer" : "cursor-default"}`}
            aria-label={isHost ? "Open the envelope" : "Sealed envelope"}
          >
            <span className="absolute inset-x-0 top-0 h-28 origin-top bg-[#e2d2a8] [clip-path:polygon(0_0,100%_0,50%_100%)]" aria-hidden />
            <span className="absolute left-1/2 top-[5.5rem] grid size-14 -translate-x-1/2 place-items-center rounded-full bg-marquee text-2xl shadow-md">
              🎬
            </span>
            <span className="absolute inset-x-0 bottom-5 text-center font-display text-xl tracking-widest text-[#6b5a35]">
              {isHost ? "Open the envelope" : "Waiting for the host…"}
            </span>
          </button>
        ) : (
          <div className="relative w-full">
            {justOpened && (
              <div className="env-sink pointer-events-none absolute inset-x-6 top-1/2 h-40 rounded-md bg-[#efe3c2]">
                <span className="env-flap absolute inset-x-0 top-0 h-24 origin-top bg-[#e2d2a8] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
              </div>
            )}
            <div
              className={`relative mx-auto max-w-xs space-y-3 rounded-xl border border-gold/60 bg-surface p-5 text-center shadow-[0_0_60px_rgba(245,196,81,.35)] ${justOpened ? "env-card" : ""}`}
            >
              {winner ? (
                <>
                  <Thumb n={winner} className="mx-auto w-36" />
                  <p className="font-display text-3xl tracking-wide text-gold">{winner.label}</p>
                  <p className="text-sm text-muted">{winner.sub}</p>
                </>
              ) : (
                <p className="py-10 font-display text-2xl tracking-wide text-muted">Nobody voted in this one</p>
              )}
            </div>
          </div>
        )}
      </div>

      {pos.opened && (
        <details className="mx-auto max-w-xl rounded-xl border border-border bg-surface px-4 py-3">
          <summary className="cursor-pointer text-sm text-gold">How the ranked-choice count went</summary>
          <Count award={award} />
        </details>
      )}

      {isHost && pos.opened && (
        <div className="flex justify-center">
          <PrimaryButton disabled={pending} onClick={() => go(step + 1)} className="px-6 py-3 text-lg">
            {isLast ? "All the winners →" : "Next award →"}
          </PrimaryButton>
        </div>
      )}
      {hostBar}
    </section>
  );
}

function Count({ award }: { award: ShowAward }) {
  const rounds = award.rounds ?? [];
  if (!rounds.length) return <p className="mt-3 text-sm text-muted">No ballots ranked anyone here.</p>;
  const name = (id: number) => award.nominees.find((n) => n.id === id)?.label ?? "?";
  return (
    <ol className="mt-3 space-y-4 text-sm">
      <li className="text-xs text-muted">
        {award.ballotCount} ballot{award.ballotCount === 1 ? "" : "s"}. Each round counts everyone&apos;s top choice
        still in; until someone has a majority, last place is out and those ballots move to their next choice.
      </li>
      {rounds.map((round, j) => {
        const live = round.tally.reduce((s, [, v]) => s + v, 0);
        return (
          <li key={j} className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Round {j + 1}</p>
            {round.tally.map(([id, v]) => (
              <div key={id} className="flex items-center gap-2">
                <span className={`w-40 truncate ${round.out.includes(id) ? "text-marquee line-through" : ""}`}>{name(id)}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span
                    className={`block h-full ${id === award.winnerId ? "bg-gold" : "bg-viz-axis"}`}
                    style={{ width: `${live ? (v / live) * 100 : 0}%` }}
                  />
                </span>
                <span className="w-6 text-right tabular-nums text-muted">{v}</span>
              </div>
            ))}
            {round.out.length > 0 && <p className="text-xs text-muted">{outLine(round, name)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function outLine(round: CountRound, name: (id: number) => string) {
  const names = round.out.map(name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  if (round.tally.find(([id]) => id === round.out[0])?.[1] === 0) {
    return `No majority yet. Nobody put ${list} first, so ${names.length > 1 ? "they're" : "that's"} out.`;
  }
  if (round.tiebreak) {
    return `No majority yet, and a tie for last: ${list} is out, ranked lower across all the ballots.`;
  }
  return `No majority yet, so ${list} is out.`;
}
