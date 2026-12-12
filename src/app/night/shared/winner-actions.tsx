"use client";

import Link from "next/link";
import { useGameBackend } from "./game-backend";

const SIZE = {
  /** Under the champion, on the page */
  md: "h-11 px-5",
  /** On the full-screen reveal */
  lg: "h-12 px-6 text-lg",
};

/**
 * What you can do with the winner: lock it in, object, or close the reveal. Every
 * button in the row is the same height and text size.
 */
export function WinnerActions({
  size = "md",
  onLock,
  onObjection,
  onClose,
  className = "",
}: {
  size?: keyof typeof SIZE;
  /** Lock it in: a handler, "link" for a plain link to the lock page, or none */
  onLock?: (() => void) | "link";
  onObjection?: () => void;
  onClose?: () => void;
  className?: string;
}) {
  const s = SIZE[size];
  const primaryGlow = size === "lg" ? "shadow-lg shadow-gold/15" : "";
  const { demo, navigate } = useGameBackend();
  return (
    <div className={`flex flex-wrap justify-center gap-3 ${className}`}>
      {onLock === "link" && demo ? (
        <button className={`btn-primary ${s} ${primaryGlow}`} onClick={() => navigate("/night/lock")}>
          Lock it in →
        </button>
      ) : onLock === "link" ? (
        <Link href="/night/lock" className={`btn-primary ${s} ${primaryGlow}`}>
          Lock it in →
        </Link>
      ) : (
        onLock && (
          <button className={`btn-primary ${s} ${primaryGlow}`} onClick={onLock}>
            Lock it in →
          </button>
        )
      )}
      {onObjection && (
        <button
          className={`inline-flex items-center justify-center gap-2 rounded-lg border border-marquee/40 bg-marquee/10 font-medium text-rose-300 transition hover:border-marquee/60 hover:bg-marquee/20 ${s}`}
          onClick={onObjection}
        >
          Objection
        </button>
      )}
      {onClose && (
        <button className={`btn-secondary ${s}`} onClick={onClose}>
          Close
        </button>
      )}
    </div>
  );
}
