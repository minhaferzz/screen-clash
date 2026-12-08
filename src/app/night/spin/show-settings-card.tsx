"use client";

import { unlockAudio } from "./sfx";
import {
  effectiveIntensity,
  updateShowSettings,
  useShowSettings,
  type Intensity,
} from "./show-settings";

const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: "chill", label: "Chill" },
  { value: "normal", label: "Normal" },
  { value: "hollywood", label: "Hollywood" },
];

/** This viewer's own show settings: intensity, sound, and (on the wheel) violent exits. */
export function ShowSettingsCard({ violenceToggle = false }: { violenceToggle?: boolean }) {
  const settings = useShowSettings();
  const reduced = effectiveIntensity(settings) !== settings.intensity;
  return (
    <section className="card space-y-3 p-4">
      <header className="flex items-baseline justify-between">
        <h2 className="font-display text-xl tracking-wider text-gold">Your show</h2>
        <span className="text-xs text-muted">Just for you</span>
      </header>
      <div
        role="radiogroup"
        aria-label="Intensity"
        className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1"
      >
        {INTENSITIES.map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={settings.intensity === o.value}
            onClick={() => updateShowSettings({ intensity: o.value })}
            className={`rounded-md py-1.5 text-xs transition ${
              settings.intensity === o.value
                ? "bg-gold font-semibold text-black"
                : "text-muted hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {reduced && (
        <p className="text-xs text-muted">
          Your device asks for reduced motion, so it&apos;s Chill.
        </p>
      )}
      <Toggle
        label="Sound"
        on={!settings.muted}
        onChange={(on) => {
          unlockAudio();
          updateShowSettings({ muted: !on });
        }}
      />
      {violenceToggle && (
        <Toggle
          label="Violent exits"
          hint={
            settings.violence
              ? "Cartoon gore and arcade finishers"
              : "Swapped for family-friendly ones"
          }
          on={settings.violence}
          onChange={(on) => updateShowSettings({ violence: on })}
        />
      )}
    </section>
  );
}

/** A labelled on/off switch. */
function Toggle({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 text-left"
    >
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-gold" : "bg-surface-2 ring-1 ring-border"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full shadow transition-all ${on ? "left-[18px] bg-black" : "left-0.5 bg-muted"}`}
        />
      </span>
    </button>
  );
}
