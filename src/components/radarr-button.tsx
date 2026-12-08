"use client";

import { useActionState } from "react";
import type { RadarrStatus } from "@/lib/radarr";
import { sendToRadarr, type RadarrActionState } from "@/app/movies/actions";

const LABELS: Record<RadarrStatus["state"], string | null> = {
  off: null,
  error: "Radarr unreachable",
  missing: null,
  unmonitored: "In Radarr (not monitored)",
  wanted: "Wanted — waiting for a release",
  downloading: "Downloading",
  downloaded: "✓ On the server",
};

export function RadarrButton({
  status,
  tmdbId,
  localId,
  canRequest,
}: {
  status: RadarrStatus;
  tmdbId: number;
  localId: number;
  canRequest: boolean;
}) {
  const [result, action, pending] = useActionState<RadarrActionState, FormData>(
    sendToRadarr.bind(null, tmdbId, localId),
    null,
  );

  if (status.state === "off") return null;

  let label = LABELS[status.state];
  if (status.state === "downloading" && status.progress !== null) {
    label = `Downloading ${status.progress}%`;
  }

  const showButton =
    canRequest && (status.state === "missing" || status.state === "wanted" || status.state === "unmonitored");
  const buttonText = status.state === "missing" ? "⬇ Download via Radarr" : "Search again";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        {label && (
          <span
            className={`text-sm ${status.state === "downloaded" ? "text-gold" : "text-muted"}`}
            title={status.state === "error" ? status.message : undefined}
          >
            {label}
          </span>
        )}
        {showButton && (
          <form action={action}>
            <button className="btn-ghost" disabled={pending}>
              {pending ? "Sending…" : buttonText}
            </button>
          </form>
        )}
      </div>
      {result && (
        <p className={`text-xs ${result.ok ? "text-muted" : "text-red-400"}`}>{result.message}</p>
      )}
    </div>
  );
}
