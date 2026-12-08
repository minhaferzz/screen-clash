"use client";

import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { useAwardsEvents } from "@/lib/use-cycle-events";
import type { NomineeKind } from "@/lib/awards-shared";

export type ThumbNominee = { label: string; img: string | null; kind: NomineeKind; userId?: number | null };

/** A nominee's picture: a poster or headshot (2:3), a member's avatar, or a write-in card. */
export function Thumb({ n, className = "" }: { n: ThumbNominee; className?: string }) {
  const box = `aspect-[2/3] overflow-hidden rounded-lg bg-surface-2 ${className}`;
  if (n.kind === "member" && n.userId != null) {
    return (
      <div className={`${box} grid place-items-center`}>
        <Avatar userId={n.userId} name={n.label} url={n.img} size="lg" />
      </div>
    );
  }
  if (!n.img) {
    return (
      <div className={`${box} grid place-items-center p-2 text-center font-display text-lg leading-tight text-muted`}>
        {n.kind === "writein" ? `“${n.label}”` : n.label}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={n.img} alt="" loading="lazy" className={`${box} object-cover`} />;
}

/** Re-render when anyone changes this event; shows whether live updates are on. */
export function LiveAwards({ eventId }: { eventId: number }) {
  const router = useRouter();
  const connected = useAwardsEvents(eventId, (e) => {
    if (e.type === "changed") router.refresh();
  });
  return (
    <span
      title={connected ? "Live updates on" : "Live updates off — refresh to see changes"}
      className={`inline-block h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
    />
  );
}

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`rounded-md bg-gold px-4 py-2 font-semibold text-black transition hover:bg-gold-dark disabled:opacity-50 ${props.className ?? ""}`}
    />
  );
}
