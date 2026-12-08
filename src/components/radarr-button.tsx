"use client";

import { useActionState } from "react";
import type { QualityProfile, RadarrStatus } from "@/lib/radarr";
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
  profiles,
  defaultProfileId,
}: {
  status: RadarrStatus;
  tmdbId: number;
  localId: number;
  canRequest: boolean;
  profiles: QualityProfile[];
  defaultProfileId: number | null;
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

  const buttonText = status.state === "missing" ? "⬇ Download" : "Search again";
  const currentProfile = "profileId" in status ? status.profileId : defaultProfileId;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        {label && (
          <span
            className={`inline-flex min-h-[42px] items-center text-sm ${status.state === "downloaded" ? "text-gold" : "text-muted"}`}
            title={status.state === "error" ? status.message : undefined}
          >
            {label}
          </span>
        )}
        {canRequest && (
          <form
            action={action}
            className="inline-flex items-stretch overflow-hidden rounded-lg border border-border transition focus-within:border-muted"
          >
            <button
              className="inline-flex items-center gap-2 px-4 py-2 text-foreground transition hover:bg-surface-2 disabled:opacity-50"
              disabled={pending}
            >
              {pending ? "Sending…" : buttonText}
            </button>
            {profiles.length > 0 && (
              <select
                name="profileId"
                aria-label="Quality profile"
                title="Quality profile"
                defaultValue={currentProfile ?? undefined}
                disabled={pending}
                className="select border-l border-border bg-transparent py-2 pl-3 text-sm text-muted outline-none transition hover:bg-surface-2 hover:text-foreground disabled:opacity-50 [&>option]:bg-surface [&>option]:text-foreground"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </form>
        )}
      </div>
      {result && (
        <p className={`text-xs ${result.ok ? "text-muted" : "text-red-400"}`}>{result.message}</p>
      )}
    </div>
  );
}
