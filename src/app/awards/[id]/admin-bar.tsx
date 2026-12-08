"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import {
  closeNominations,
  closeVoting,
  deleteEvent,
  renameEvent,
  reopenNominations,
  reopenVoting,
} from "../actions";

const primary = "rounded-md bg-gold px-4 py-2 font-semibold text-black transition hover:bg-gold-dark disabled:opacity-50";
const secondary = "rounded-md border border-border px-3 py-2 text-sm text-muted hover:text-foreground disabled:opacity-50";

/** Admins move the awards along by hand; deadlines are just something you say in the group chat. */
export function AdminBar({
  eventId,
  name,
  status,
  revealStep,
  votedCount,
  memberCount,
}: {
  eventId: number;
  name: string;
  status: "nominating" | "voting" | "revealed";
  revealStep: number;
  votedCount: number;
  memberCount: number;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(name);
  const [pending, start] = useTransition();
  const [renameError, setRenameError] = useState<string | null>(null);

  return (
    <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">Admin</p>
      <div className="flex flex-wrap items-start gap-3">
        {status === "nominating" && (
          <ActionButton
            className={primary}
            action={() => closeNominations(eventId)}
            confirm="Close nominations? The 5 most-nominated in each category make the ballot, and voting opens."
          >
            Close nominations, open voting →
          </ActionButton>
        )}
        {status === "voting" && (
          <>
            <ActionButton
              className={primary}
              action={() => closeVoting(eventId)}
              confirm={`Close voting? ${votedCount} of ${memberCount} have voted in every category. The envelopes get sealed for the reveal.`}
            >
              Close voting, seal the envelopes →
            </ActionButton>
            <ActionButton
              className={secondary}
              action={() => reopenNominations(eventId)}
              confirm="Back to nominations? The ballot gets redrawn when they close again, so every vote so far is thrown out."
            >
              ← Back to nominations
            </ActionButton>
          </>
        )}
        {status === "revealed" && revealStep === 0 && (
          <ActionButton
            className={secondary}
            action={() => reopenVoting(eventId)}
            confirm="Reopen voting? Votes so far are kept."
          >
            ← Reopen voting
          </ActionButton>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted hover:text-foreground">Rename or delete</summary>
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <form
            className="flex min-w-0 flex-1 flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setRenameError(null);
              start(async () => {
                const out = await renameEvent(eventId, draft);
                if (out.error) setRenameError(out.error);
              });
            }}
          >
            <input
              value={draft}
              maxLength={80}
              aria-label="Awards name"
              onChange={(e) => setDraft(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-1.5 outline-none focus:border-gold"
            />
            <button type="submit" disabled={pending || draft.trim() === name} className={secondary}>
              Rename
            </button>
            {renameError && <span className="w-full text-xs text-marquee">{renameError}</span>}
          </form>
          <ActionButton
            className="rounded-md border border-marquee/50 px-3 py-2 text-sm text-marquee hover:bg-marquee/10"
            action={async () => {
              const out = await deleteEvent(eventId);
              if (out.href) router.push(out.href);
              return out;
            }}
            confirm={`Delete ${name}? Every nomination, ballot and result in it is gone for good.`}
          >
            Delete these awards
          </ActionButton>
        </div>
      </details>
    </section>
  );
}
