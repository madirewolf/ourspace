/**
 * What the sound room hears.
 *
 * One shared reading of the music, refreshed in stop-motion steps (12 a
 * second) so everything in the room moves on the same frames. While a track
 * plays, the reading comes from the track itself. While nothing plays, the
 * room hums quietly to itself. Notes plucked on the floor go through the same
 * ear, so the room answers them too.
 */

export const BANDS = 18;
export const STEPS_PER_SECOND = 12;

export interface Hearing {
  /** Loudness per band, low to high, 0..1. */
  bands: Float32Array;
  /** Overall loudness, 0..1. */
  level: number;
  /** A thump that jumps on each beat and falls away, 0..1. */
  kick: number;
  /** Counts beats, so patterns can change on the beat. */
  beat: number;
  /** The stop-motion frame number. Changes 12 times a second. */
  step: number;
  /** Time of the current stop-motion frame, in seconds. */
  time: number;
  /** True while real sound (a track or plucked notes) is being heard. */
  live: boolean;
}

export const hearing: Hearing = {
  bands: new Float32Array(BANDS),
  level: 0,
  kick: 0,
  beat: 0,
  step: -1,
  time: 0,
  live: false,
};

let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let spectrum: Uint8Array<ArrayBuffer> | null = null;
const wired = new WeakSet<HTMLMediaElement>();
const playing = new Set<HTMLMediaElement>();
let lastPluck = -10;
let slowBass = 0;
let lastKickAt = 0;
let quietBeat = 0;
let tapped = false;
/** People who ask their device for less motion get a much gentler room. */
const calm =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function ear(): { context: AudioContext; analyser: AnalyserNode } | null {
  if (context && analyser) return { context, analyser };
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    analyser.connect(context.destination);
    spectrum = new Uint8Array(analyser.frequencyBinCount);
  } catch {
    context = null;
    analyser = null;
    return null;
  }
  return { context, analyser };
}

const wanted = new Set<HTMLMediaElement>();

function wireWanted() {
  if (!context || !analyser || context.state !== "running") return;
  for (const element of wanted) {
    if (wired.has(element)) continue;
    try {
      context.createMediaElementSource(element).connect(analyser);
      wired.add(element);
    } catch {
      // Already wired elsewhere, or not allowed: the track still plays normally.
    }
  }
  wanted.clear();
}

/**
 * Let the room hear a track. Only for sound the browser lets us read (same
 * site, or shared with us); anything else must be left alone or it would go
 * silent. The track is only routed through the ear once the ear is awake, so
 * a browser that holds sound back until a tap never mutes the music.
 */
export function listenTo(element: HTMLMediaElement) {
  const heard = ear();
  if (!heard || wired.has(element)) return;
  wanted.add(element);
  void heard.context.resume().then(wireWanted, () => undefined);
}

/** Call on any tap: wakes the ear if the browser was holding it back. */
export function wake() {
  if (!context || wanted.size === 0) return;
  void context.resume().then(wireWanted, () => undefined);
}

export function markPlaying(element: HTMLMediaElement, on: boolean) {
  if (on) playing.add(element);
  else playing.delete(element);
}

/** A warm five-note scale, so any taps in any order sound fine together. */
const SCALE = [0, 2, 4, 7, 9];

/** Pluck one soft, felt-mallet note. `index` walks up the scale. */
export function pluck(index: number) {
  const heard = ear();
  if (!heard) return;
  const { context: audio, analyser: out } = heard;
  void audio.resume().then(wireWanted, () => undefined);
  const octave = Math.floor(index / SCALE.length);
  const semitone = (SCALE[index % SCALE.length] ?? 0) + octave * 12;
  const frequency = 196 * 2 ** (semitone / 12);
  const now = audio.currentTime;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
  gain.connect(out);
  const tone = audio.createOscillator();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(frequency, now);
  tone.connect(gain);
  const shimmer = audio.createOscillator();
  shimmer.type = "sine";
  shimmer.frequency.setValueAtTime(frequency * 2.01, now);
  const shimmerGain = audio.createGain();
  shimmerGain.gain.setValueAtTime(0.25, now);
  shimmer.connect(shimmerGain).connect(gain);
  tone.start(now);
  shimmer.start(now);
  tone.stop(now + 1.15);
  shimmer.stop(now + 1.15);
  lastPluck = performance.now() / 1000;
  tapped = true;
}

function humTo(time: number) {
  // Nothing is playing: a slow, quiet pulse so the room breathes instead of freezing.
  const beats = (time * 76) / 60;
  const count = Math.floor(beats);
  const phase = beats - count;
  if (count !== quietBeat) {
    quietBeat = count;
    hearing.beat++;
  }
  hearing.kick = 0.42 * Math.exp(-phase * 3.2);
  let sum = 0;
  for (let band = 0; band < BANDS; band++) {
    const body =
      0.36 + 0.24 * Math.sin(time * 0.9 + band * 0.42) * Math.sin(time * 0.53 + band * 0.17);
    const low = Math.max(0, 1 - band / 6) * hearing.kick * 0.5;
    const value = Math.max(0.05, body + low);
    hearing.bands[band] = value;
    sum += value;
  }
  hearing.level = sum / BANDS;
}

function listen(time: number) {
  if (!analyser || !spectrum) return false;
  analyser.getByteFrequencyData(spectrum);
  // Up to about 11 kHz, spaced so low notes get as much room as high ones.
  const usable = Math.floor(spectrum.length * 0.5);
  let sum = 0;
  let from = 1;
  for (let band = 0; band < BANDS; band++) {
    const to = Math.max(from + 1, Math.round(usable ** ((band + 1) / BANDS)));
    let total = 0;
    for (let bin = from; bin < to && bin < spectrum.length; bin++) total += spectrum[bin] ?? 0;
    // Squared, so quiet and loud passages look different instead of both filling the loom.
    const raw = total / (to - from) / 255;
    const value = Math.min(1, raw * raw * (0.95 + band * 0.07));
    hearing.bands[band] = value;
    sum += value;
    from = to;
  }
  const level = sum / BANDS;
  if (level < 0.01) return false;
  hearing.level = level;
  const bass = ((hearing.bands[0] ?? 0) + (hearing.bands[1] ?? 0) + (hearing.bands[2] ?? 0)) / 3;
  const jump = bass - slowBass;
  slowBass += (bass - slowBass) * 0.25;
  if (jump > 0.07 && time - lastKickAt > 0.2) {
    lastKickAt = time;
    hearing.beat++;
    hearing.kick = Math.min(1, 0.55 + jump * 3);
  } else {
    hearing.kick *= 0.62;
  }
  return true;
}

/** Call every frame. Returns true when a new stop-motion frame began. */
export function hear(time: number): boolean {
  const step = Math.floor(time * STEPS_PER_SECOND);
  if (step === hearing.step) return false;
  hearing.step = step;
  hearing.time = step / STEPS_PER_SECOND;
  const mayBeLive = playing.size > 0 || performance.now() / 1000 - lastPluck < 1.4;
  hearing.live = mayBeLive && listen(hearing.time);
  if (!hearing.live) humTo(hearing.time);
  if (tapped) {
    // A tap on the floor thumps the whole room once.
    tapped = false;
    hearing.beat++;
    hearing.kick = Math.max(hearing.kick, 0.85);
  }
  if (calm) {
    hearing.kick *= 0.2;
    hearing.level *= 0.4;
  }
  return true;
}

/** True when the browser will let us read this sound without silencing it. */
export function readable(src: string): boolean {
  if (src.startsWith("blob:") || src.startsWith("data:")) return true;
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}
