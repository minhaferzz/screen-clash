"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const KEY = "mn-upgrade-notice-2.0";
/** Why 2.0 needs /data, and the steps in full. */
const WHY_URL = "https://github.com/minhaferzz/screen-clash/issues/3";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function dismiss() {
  window.localStorage.setItem(KEY, "dismissed");
  listeners.forEach((l) => l());
}

/** The full how-to, at the top of Settings for admins until /data is mounted. */
export function UpgradeNotice() {
  return (
    <section
      id="upgrade"
      className="scroll-mt-4 space-y-2 rounded-xl border border-gold/40 bg-gold/10 p-5 text-sm md:p-6"
    >
      <h2 className="font-display text-2xl tracking-wide text-gold">Before updating to 2.0</h2>
      <p>
        Screen Clash 2.0 keeps everything in a data folder. Before updating, add a Path: container{" "}
        <Code>/data</Code> → host <Code>/mnt/user/appdata/screen-clash/data</Code> (Unraid: Docker
        tab → edit screen-clash → Add another Path).
      </p>
      <p>
        Compose: add <Code>- ./data:/data</Code> under the app&apos;s volumes.
      </p>
      <p className="text-muted">
        Keep your Database URL as it is; 2.0 copies your data over on first start.{" "}
        <a
          href={WHY_URL}
          target="_blank"
          rel="noreferrer"
          className="text-gold hover:underline"
        >
          Why? →
        </a>
      </p>
    </section>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs wrap-anywhere">{children}</code>
  );
}

/** A slim line on the home page pointing admins at the how-to; dismissed per browser. */
export function UpgradeNoticeLine() {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(KEY) === "dismissed",
    () => true, // Hidden until the browser says otherwise, so a dismissed line never flashes.
  );
  if (dismissed) return null;
  return (
    <div className="border-b border-gold/30 bg-gold/10 text-sm">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 sm:px-6">
        <Link href="/settings#upgrade" className="group flex min-w-0 flex-1 items-center gap-2">
          <span className="relative inline-flex h-2 w-2 shrink-0 rounded-full bg-gold" />
          <span className="min-w-0 truncate">
            <span className="font-semibold text-gold">Before updating to 2.0:</span> add a{" "}
            <code className="font-mono text-xs">/data</code> folder
            <span className="text-muted"> · see how in Settings</span>
          </span>
          <span aria-hidden className="shrink-0 text-gold transition group-hover:translate-x-0.5">
            →
          </span>
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="ml-auto shrink-0 rounded px-1.5 text-muted transition hover:text-foreground"
        >
          ×
        </button>
      </div>
    </div>
  );
}
