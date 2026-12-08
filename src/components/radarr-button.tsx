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
          <form action={action} className="flex items-stretch">
            <button
              className={`btn-ghost ${profiles.length > 0 ? "rounded-r-none border-r-0" : ""}`}
              disabled={pending}
            >
              {pending ? "Sending…" : buttonText}
            </button>
            {profiles.length > 0 && (
              <select
                name="profileId"
                aria-label="Quality profile"
                defaultValue={currentProfile ?? undefined}
                disabled={pending}
                className="rounded-r-lg border border-border bg-surface-2 px-3 text-sm text-foreground transition hover:bg-surface-2/70 disabled:opacity-50"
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
