"use client";

import { useSyncExternalStore } from "react";
import { setMuted } from "./sfx";

export type Intensity = "chill" | "normal" | "hollywood";
export type ShowSettings = {
  intensity: Intensity;
  muted: boolean;
  /** Cartoon-violence exits (sniped, guillotine, dynamite, arcade finishers); off swaps in tame ones */
  violence: boolean;
};

const KEY = "mn-show";
const DEFAULTS: ShowSettings = { intensity: "normal", muted: false, violence: false };
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: ShowSettings } | null = null;

function read(): ShowSettings {
  const raw = window.localStorage.getItem(KEY);
  if (cached?.raw === raw) return cached.value;
  let value = DEFAULTS;
  try {
    if (raw) value = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}
  cached = { raw, value };
  setMuted(value.muted);
  return value;
}

export function updateShowSettings(patch: Partial<ShowSettings>) {
  window.localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  listeners.forEach((l) => l());
}

/** Per-viewer show settings, kept in this browser. */
export function useShowSettings() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => DEFAULTS,
  );
}

/** The intensity actually used: reduced motion always gets the chill show. */
export function effectiveIntensity(s: ShowSettings): Intensity {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "chill";
  }
  return s.intensity;
}

export const TIMING: Record<
  Intensity,
  {
    spin: number;
    exit: number;
    close: number;
    countdown: boolean;
    faceOff: number;
    drumroll: number;
    curtains: boolean;
    fakeOut: number;
    shake: boolean;
    /** Health bar + FINISH IT! before an arcade finisher, ms; 0 skips it */
    finishIntro: number;
  }
> = {
  chill: {
    spin: 2600,
    exit: 800,
    close: 450,
    countdown: false,
    faceOff: 0,
    drumroll: 0,
    curtains: false,
    fakeOut: 0,
    shake: false,
    finishIntro: 0,
  },
  normal: {
    spin: 4500,
    exit: 1300,
    close: 700,
    countdown: false,
    faceOff: 2400,
    drumroll: 1.4,
    curtains: true,
    fakeOut: 0.12,
    shake: true,
    finishIntro: 1500,
  },
  hollywood: {
    spin: 6000,
    exit: 1700,
    close: 800,
    countdown: true,
    faceOff: 3600,
    drumroll: 2.4,
    curtains: true,
    fakeOut: 0.25,
    shake: true,
    finishIntro: 2100,
  },
};
