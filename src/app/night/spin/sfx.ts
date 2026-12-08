/**
 * The show's sound effects, synthesized with Web Audio: nothing to download or license.
 * Browsers only allow audio after the user has interacted with the page, so the context
 * is created (or resumed) lazily; until then every effect is silently skipped.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}

/** Call from any user gesture (click, key) so later effects can play. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

function audio() {
  if (muted || !ctx || !master || ctx.state !== "running") return null;
  return { ctx, out: master, t: ctx.currentTime };
}

function noise(c: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

/** An envelope: quick attack to `peak`, exponential decay over `decay` seconds. */
function env(c: AudioContext, at: number, peak: number, decay: number, attack = 0.005) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function tone(
  type: OscillatorType,
  freq: number,
  at: number,
  peak: number,
  decay: number,
  endFreq?: number,
) {
  const a = audio();
  if (!a) return;
  const o = a.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, at + decay);
  const g = env(a.ctx, at, peak, decay);
  o.connect(g).connect(a.out);
  o.start(at);
  o.stop(at + decay + 0.05);
}

function burst(
  at: number,
  peak: number,
  decay: number,
  filter: BiquadFilterType,
  freq: number,
  endFreq?: number,
  q = 1,
) {
  const a = audio();
  if (!a) return;
  const src = noise(a.ctx);
  const f = a.ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, at + decay);
  const g = env(a.ctx, at, peak, decay);
  src.connect(f).connect(g).connect(a.out);
  src.start(at, Math.random());
  src.stop(at + decay + 0.05);
}

const now = () => audio()?.t ?? 0;

export const sfx = {
  /** The pointer clicking over a divider. */
  tick() {
    const t = now();
    tone("square", 1900, t, 0.08, 0.025);
  },
  whoosh() {
    const t = now();
    burst(t, 0.35, 0.6, "bandpass", 300, 2400, 2);
  },
  beep(high = false) {
    const t = now();
    tone("sine", high ? 1320 : 880, t, 0.25, 0.25);
  },
  burn() {
    const t = now();
    burst(t, 0.4, 1.2, "lowpass", 2000, 300);
    for (let i = 0; i < 14; i++) burst(t + Math.random() * 1.1, 0.25, 0.03, "highpass", 3000);
  },
  shatter() {
    const t = now();
    burst(t, 0.6, 0.5, "highpass", 4000, 6000);
    for (let i = 0; i < 8; i++) {
      tone("sine", 2500 + Math.random() * 3500, t + Math.random() * 0.35, 0.08, 0.3);
    }
  },
  stamp() {
    const t = now();
    tone("sine", 140, t, 0.9, 0.35, 45);
    burst(t, 0.5, 0.12, "lowpass", 900);
  },
  projector() {
    const a = audio();
    if (!a) return;
    const t = a.t;
    const o = a.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 1.3);
    const lfo = a.ctx.createOscillator();
    lfo.frequency.value = 9;
    const lfoGain = a.ctx.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain).connect(o.frequency);
    const f = a.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    const g = env(a.ctx, t, 0.25, 1.3, 0.02);
    o.connect(f).connect(g).connect(a.out);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.4);
    lfo.stop(t + 1.4);
    for (let i = 0; i < 10; i++) burst(t + i * 0.09, 0.2, 0.02, "bandpass", 2500, undefined, 4);
  },
  trapdoor() {
    const t = now();
    burst(t, 0.5, 0.1, "lowpass", 600);
    tone("sine", 1400, t + 0.05, 0.3, 0.9, 180);
  },
  /** A cartoon anvil: falling whistle, then a heavy clang. */
  anvil() {
    const t = now();
    tone("sine", 1800, t, 0.18, 0.45, 500);
    // Inharmonic partials read as metal.
    for (const [f, peak] of [
      [220, 0.5],
      [587, 0.3],
      [1031, 0.2],
      [1657, 0.12],
    ] as const) {
      tone("square", f, t + 0.5, peak * 0.4, 0.9);
    }
    burst(t + 0.5, 0.5, 0.25, "lowpass", 700);
  },
  /** Sci-fi tractor beam warble rising. */
  abducted() {
    const a = audio();
    if (!a) return;
    const t = a.t;
    const o = a.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 1.8);
    const lfo = a.ctx.createOscillator();
    lfo.frequency.value = 14;
    const depth = a.ctx.createGain();
    depth.gain.value = 60;
    lfo.connect(depth).connect(o.frequency);
    const g = env(a.ctx, t, 0.18, 1.9, 0.15);
    o.connect(g).connect(a.out);
    o.start(t);
    lfo.start(t);
    o.stop(t + 2);
    lfo.stop(t + 2);
  },
  /** Three rifle shots. */
  sniped() {
    const t = now();
    for (const d of [0, 0.18, 0.36]) {
      burst(t + d, 0.9, 0.18, "lowpass", 3500, 400);
      tone("sine", 120, t + d, 0.6, 0.15, 50);
    }
  },
  /** Blade sliding down its track, then the chop. */
  guillotine() {
    const t = now();
    burst(t, 0.25, 0.32, "bandpass", 5000, 2500, 6);
    tone("sine", 110, t + 0.32, 0.9, 0.3, 45);
    burst(t + 0.32, 0.6, 0.12, "lowpass", 1500);
  },
  /** Fuse hiss, then a big boom. */
  dynamite() {
    const t = now();
    burst(t, 0.15, 0.75, "highpass", 6000);
    burst(t + 0.75, 1, 1.6, "lowpass", 900, 60);
    tone("sine", 70, t + 0.75, 1, 1.2, 30);
  },
  // ── Arcade finishers. Each takes the exit's length in seconds and times its beats to it. ──
  /** A body blow. */
  punch() {
    const t = now();
    burst(t, 0.8, 0.12, "lowpass", 1200, 200);
    tone("sine", 160, t, 0.8, 0.18, 50);
  },
  /** The FINISH IT! sting: a low brass stab over a boom. */
  finishIt() {
    const t = now();
    for (const f of [98, 147, 196]) tone("sawtooth", f, t, 0.12, 1);
    burst(t, 0.6, 0.3, "lowpass", 800);
    tone("sine", 55, t, 0.8, 0.8, 40);
  },
  /** K.O.: a heavy hit with a ringing bell. */
  ko() {
    const t = now();
    tone("sine", 90, t, 1, 0.6, 35);
    burst(t, 0.7, 0.25, "lowpass", 1500);
    for (const f of [880, 1320, 2093]) tone("triangle", f, t + 0.04, 0.12, 1.4);
  },
  uppercut(len = 1.6) {
    const t = now();
    const hit = t + 0.15 * len;
    burst(t, 0.2, 0.15 * len, "bandpass", 400, 1600, 2);
    burst(hit, 0.9, 0.14, "lowpass", 1400, 200);
    tone("sine", 170, hit, 0.9, 0.2, 50);
    burst(hit, 0.35, 0.5, "bandpass", 500, 3000, 2);
    for (let i = 0; i < 7; i++) {
      tone("sine", 2000 + Math.random() * 3000, t + len * (0.62 + Math.random() * 0.3), 0.06, 0.2);
    }
  },
  freeze(len = 1.5) {
    const t = now();
    for (let i = 0; i < 10; i++) tone("sine", 2500 + i * 280, t + i * 0.035 * len, 0.05, 0.3);
    burst(t, 0.12, 0.4 * len, "highpass", 7000);
    burst(t + 0.42 * len, 0.6, 0.08, "highpass", 2500);
    burst(t + 0.5 * len, 0.6, 0.5, "highpass", 4000, 6000);
    for (let i = 0; i < 8; i++) {
      tone("sine", 3000 + Math.random() * 3000, t + len * (0.5 + Math.random() * 0.3), 0.07, 0.25);
    }
  },
  fireball(len = 1.4) {
    const t = now();
    const hit = t + 0.35 * len;
    burst(t, 0.35, 0.35 * len, "bandpass", 200, 1500, 1.5);
    burst(hit, 0.9, 0.9, "lowpass", 1200, 80);
    tone("sine", 80, hit, 0.8, 0.7, 35);
    for (let i = 0; i < 12; i++)
      burst(hit + Math.random() * 0.5 * len, 0.2, 0.03, "highpass", 3000);
  },
  groundpound(len = 1.3) {
    const t = now();
    const hit = t + 0.3 * len;
    tone("sine", 600, t, 0.12, 0.3 * len, 150);
    tone("sine", 55, hit, 1, 1.2, 25);
    burst(hit, 1, 0.9, "lowpass", 500, 60);
    burst(hit + 0.05, 0.4, 0.6, "bandpass", 300, undefined, 0.7);
  },
  // ── Video game exits: square-wave chiptune. ──
  /** A sad descending jingle while the pixels crumble. */
  gameover(len = 1.5) {
    const t = now();
    const notes = [523, 494, 466, 440, 349, 262];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      tone("square", f, t + 0.2 * len + i * 0.14 * len * 0.6, 0.07, last ? 0.6 : 0.12);
    });
    for (let i = 0; i < 10; i++)
      burst(t + len * (0.3 + Math.random() * 0.5), 0.12, 0.03, "bandpass", 900, undefined, 3);
  },
  /** Pew, pew, pew, then an 8-bit explosion and a score blip. */
  shotdown(len = 1.5) {
    const t = now();
    for (const d of [0.18, 0.26, 0.34]) tone("square", 1600, t + d * len, 0.08, 0.12, 300);
    const boom = t + 0.45 * len;
    burst(boom, 0.7, 0.6, "lowpass", 2500, 150, 0.7);
    tone("square", 90, boom, 0.2, 0.4, 40);
    tone("square", 988, boom + 0.35, 0.06, 0.08);
    tone("square", 1319, boom + 0.45, 0.06, 0.25);
  },
  /** Digital stutter, then the CRT power-down. */
  glitch(len = 1.3) {
    const t = now();
    for (let i = 0; i < 9; i++) {
      const at = t + Math.random() * 0.5 * len;
      burst(at, 0.25, 0.04, "bandpass", 400 + Math.random() * 4000, undefined, 6);
      if (i % 3 === 0) tone("square", 200 + Math.random() * 1500, at, 0.05, 0.05);
    }
    tone("sine", 1800, t + 0.55 * len, 0.15, 0.3 * len, 80);
    burst(t + 0.55 * len, 0.3, 0.05, "highpass", 3000);
  },
  /** Brick hits and paddle bonks, roughly in step with the ball. */
  bricks(len = 1.7) {
    const t = now();
    const beats = 14;
    for (let k = 0; k < beats; k++) {
      const at = t + len * (0.12 + (0.72 * k) / (beats - 1));
      const paddle = k % 3 === 0;
      tone("square", paddle ? 330 : 660 + (k % 4) * 110, at, 0.07, 0.07);
    }
    const end = t + 0.86 * len;
    for (const [f, d] of [
      [784, 0],
      [988, 0.08],
      [1175, 0.16],
      [1568, 0.24],
    ] as const)
      tone("square", f, end + d, 0.06, d === 0.24 ? 0.3 : 0.07);
  },
  /** One lub-dub. */
  heartbeat() {
    const t = now();
    tone("sine", 70, t, 0.9, 0.18, 40);
    tone("sine", 60, t + 0.22, 0.6, 0.2, 35);
  },
  /** Snare roll building for `seconds`, ending on a cymbal crash. */
  drumroll(seconds: number) {
    const t = now();
    const hits = Math.floor(seconds * 28);
    for (let i = 0; i < hits; i++) {
      burst(t + i / 28, 0.08 + 0.3 * (i / hits), 0.05, "bandpass", 1800, undefined, 0.8);
    }
    burst(t + seconds, 0.5, 1.8, "highpass", 5000);
  },
  fanfare() {
    const t = now();
    const notes = [
      [523, 0],
      [659, 0.14],
      [784, 0.28],
      [1047, 0.42],
    ] as const;
    for (const [f, d] of notes) {
      tone("sawtooth", f, t + d, 0.12, d === 0.42 ? 1.2 : 0.3);
      tone("square", f / 2, t + d, 0.05, d === 0.42 ? 1.2 : 0.3);
    }
    // Final chord
    for (const f of [523, 659, 784]) tone("sawtooth", f, t + 0.42, 0.07, 1.4);
  },
  /** The record scratch before an OBJECTION. */
  scratch() {
    const t = now();
    burst(t, 0.6, 0.18, "bandpass", 600, 3000, 3);
    burst(t + 0.18, 0.6, 0.22, "bandpass", 3000, 400, 3);
  },
};
