/**
 * Sheep voices: the pure mapping from what a sheep is (age, sex, size, temperament, id) to how it bleats.
 * No WebAudio here, so it can be unit-tested; `engine.ts` turns a Voice into sound.
 *
 * Every sheep gets a stable voice: the same sheep always sounds the same, and two sheep of the same kind
 * still differ a little (pitch, vowel, wobble speed) by a hash of their id. Lambs squeak high and short,
 * ewes sit in the middle, rams are low and long; bigger sheep are a touch lower. Temperament shapes the
 * delivery: shy is soft, breathy and falling (sometimes one tiny "meh"), calm a steady mellow "baaa",
 * curious rises like a question and often bleats twice, bold is loud and rough and sometimes goes "BAA-A-A".
 */

export type VoicePersonality = "shy" | "calm" | "curious" | "bold";
export type AgeClass = "lamb" | "adult" | "old";

export interface VoiceInput {
  id: string;
  sex: "ewe" | "ram";
  adult: boolean;
  /** Age in seasons (optional). Adults of three years or more get a slightly older, wobblier voice. */
  ageSeasons?: number;
  /** kg, typically 40–80 */
  size: number;
  personality?: VoicePersonality;
  /**
   * Fondness 0–100 (optional). A sheep that is fond of you sounds warmer: smoother, less breathy, a little
   * rising, and says more (an extra happy bleat now and then). It never changes pitch, vowel or length, so a
   * sheep keeps its own voice.
   */
  fondness?: number;
}

/** Farm animals that aren't sheep. */
export type PetVoiceKind = "terrier" | "collie" | "maremma" | "cat";
/** The native birds (Phase 9). */
export type BirdVoiceKind = "piwakawaka" | "tui" | "kaka" | "ruru" | "kiwi" | "kea";

export interface Voice {
  id: string;
  age: AgeClass;
  sex: "ewe" | "ram";
  personality: VoicePersonality;
  /** fundamental frequency at the start of the bleat (Hz) */
  pitch: number;
  /** pitch glide over one bleat, semitones (+ rises like a question, − falls) */
  glide: number;
  /** seconds for one bleat */
  duration: number;
  /** 0..1 peak level before the master volume */
  loudness: number;
  /** 0..1: pitch jitter, growl and drive */
  roughness: number;
  /** 0..1: breath noise mixed in */
  breath: number;
  /** vibrato / bleat tremolo rate (Hz) */
  vibratoRate: number;
  /** vibrato depth in semitones */
  vibratoDepth: number;
  /** amplitude tremolo depth 0..1 (the "a-a-a" in a baa) */
  tremolo: number;
  /** formant centres (Hz): F1, F2, F3 of the vowel */
  formants: [number, number, number];
  /** "baa" opens from a lip closure (fast attack); "meh" hums in through the nose (soft attack) */
  vowel: "baa" | "meh";
  /** attack time (s) */
  attack: number;
  /** 0..1: how warm (fond of you) the voice is; adds happy extra bleats (absent = 0). */
  warmth?: number;
  /** What is speaking (absent = a sheep). */
  species?: "sheep" | "dog" | "cat" | "bird";
  /** A bird's call pattern (Phase 9). */
  call?: BirdVoiceKind;
}

/** One bleat in a series: offsets relative to the voice. */
export interface BleatStep {
  /** seconds after the series starts */
  at: number;
  /** multiplies the voice duration */
  dur: number;
  /** multiplies the voice pitch */
  pitch: number;
  /** multiplies the loudness */
  gain: number;
  /** overrides the glide (semitones) */
  glide: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** FNV-1a, so voices don't depend on any other module's hash. */
export function voiceHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Small deterministic generator from the id (mulberry32). */
function idRng(id: string): () => number {
  let a = voiceHash(id) ^ 0xb1ea7;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Base { pitch: number; duration: number; formant: number; vibrato: number; loud: number }
/** By age and sex. Pitch ranges never overlap: the id and size nudges stay inside ±~14 %. */
const BASE: Record<"lamb-ewe" | "lamb-ram" | "ewe" | "ram", Base> = {
  "lamb-ewe": { pitch: 480, duration: 0.42, formant: 1.3, vibrato: 8.5, loud: 0.8 },
  "lamb-ram": { pitch: 445, duration: 0.45, formant: 1.26, vibrato: 8.2, loud: 0.82 },
  ewe: { pitch: 235, duration: 0.7, formant: 1.0, vibrato: 6.6, loud: 0.9 },
  ram: { pitch: 142, duration: 0.95, formant: 0.84, vibrato: 5.6, loud: 1.0 },
};

interface Temper {
  pitch: number; glide: number; duration: number; loudness: number; roughness: number;
  breath: number; vibDepth: number; tremolo: number; vowel: "baa" | "meh"; attack: number;
}
const TEMPER: Record<VoicePersonality, Temper> = {
  shy: { pitch: 1.06, glide: -3, duration: 0.62, loudness: 0.42, roughness: 0.06, breath: 0.55, vibDepth: 0.45, tremolo: 0.22, vowel: "meh", attack: 0.07 },
  calm: { pitch: 1.0, glide: -0.6, duration: 1.0, loudness: 0.66, roughness: 0.14, breath: 0.16, vibDepth: 0.3, tremolo: 0.32, vowel: "baa", attack: 0.035 },
  curious: { pitch: 1.03, glide: 3.5, duration: 0.82, loudness: 0.74, roughness: 0.22, breath: 0.14, vibDepth: 0.4, tremolo: 0.36, vowel: "baa", attack: 0.025 },
  bold: { pitch: 0.94, glide: -1.2, duration: 1.25, loudness: 1.0, roughness: 0.62, breath: 0.1, vibDepth: 0.6, tremolo: 0.5, vowel: "baa", attack: 0.015 },
};

/** Vowel formants for an adult ewe; scaled by the vocal-tract factor. */
const VOWEL: Record<"baa" | "meh", [number, number, number]> = {
  baa: [820, 1250, 2650],
  meh: [560, 1750, 2600],
};

/** The stable voice of one sheep. */
export function voiceFor(s: VoiceInput): Voice {
  const personality: VoicePersonality = s.personality ?? "calm";
  const age: AgeClass = !s.adult ? "lamb" : (s.ageSeasons ?? 0) >= 12 ? "old" : "adult";
  const base = BASE[age === "lamb" ? (s.sex === "ram" ? "lamb-ram" : "lamb-ewe") : s.sex];
  const T = TEMPER[personality];
  const r = idRng(s.id);
  const u = () => r() * 2 - 1; // −1..1
  const size = Number.isFinite(s.size) ? s.size : 60;
  // bigger sheep, lower voice: about −3 % per 10 kg, capped at ±7 %
  const sizeK = clamp(1 - (size - 60) * 0.0035, 0.93, 1.07);
  const idK = 1 + u() * 0.06;
  const oldK = age === "old" ? 0.95 : 1;
  const pitch = base.pitch * sizeK * idK * T.pitch * oldK;
  const tract = base.formant * (1 + u() * 0.05) * clamp(1 - (size - 60) * 0.002, 0.95, 1.05);
  const [f1, f2, f3] = VOWEL[T.vowel];
  // Fondness warms the delivery only (never pitch, vowel or length): from "friendly" (40) up to devoted.
  const w = clamp(((s.fondness ?? 0) - 40) / 60, 0, 1);
  return {
    id: s.id, age, sex: s.sex, personality,
    pitch: round(pitch, 1),
    glide: round(T.glide + u() * 0.6 + w * 1.2, 2),
    duration: round(base.duration * T.duration * (1 + u() * 0.08), 3),
    loudness: round(clamp(T.loudness * base.loud * (1 + u() * 0.05), 0.1, 1), 3),
    roughness: round(clamp((T.roughness + (s.sex === "ram" && s.adult ? 0.08 : 0) + (age === "old" ? 0.08 : 0) + u() * 0.04) * (1 - 0.4 * w), 0, 1), 3),
    breath: round(clamp((T.breath + (age === "old" ? 0.08 : 0) + u() * 0.04) * (1 - 0.3 * w), 0, 1), 3),
    vibratoRate: round(base.vibrato * (1 + u() * 0.12) * (age === "old" ? 0.85 : 1), 2),
    vibratoDepth: round(T.vibDepth * (1 + u() * 0.2) * (age === "old" ? 1.5 : 1), 3),
    tremolo: round(clamp(T.tremolo * (1 + u() * 0.2) + (age === "old" ? 0.1 : 0), 0, 0.85), 3),
    formants: [round(f1 * tract, 0), round(f2 * tract * (1 + u() * 0.04), 0), round(f3 * tract, 0)],
    vowel: T.vowel,
    attack: T.attack,
    warmth: round(w, 3),
  };
}

/**
 * A "series of sounds": one to three bleats. Mostly set by temperament, with a little cosmetic randomness
 * (`rnd` defaults to Math.random; pass a fixed function for tests or offline renders).
 */
export function bleatSeries(v: Voice, rnd: () => number = Math.random): BleatStep[] {
  if (v.species === "dog" || v.species === "cat") return petSeries(v, rnd);
  if (v.species === "bird") return birdSeries(v, rnd);
  const steps = sheepSeries(v, rnd);
  // A sheep that is fond of you often adds a little happy bleat, rising, after the rest.
  const w = v.warmth ?? 0;
  if (w > 0.3 && rnd() < w * 0.7) {
    const end = seriesLength(v, steps);
    steps.push({ at: end + 0.1, dur: v.personality === "shy" ? 0.4 : 0.5, pitch: 1.06, gain: 0.75, glide: Math.abs(v.glide) * 0.5 + 1.5 });
  }
  return steps;
}

/**
 * Being brushed (or patted): contented, soft and low. A sheep gives two short humming "mm"s that rise at the
 * end; a dog a soft, high "whuff" or two; the cat a long low mew (the nearest a synth gets to a purr). Always
 * quieter than a greeting. Deterministic (no randomness).
 */
export function happySeries(v: Voice): BleatStep[] {
  if (v.species === "dog") return [
    { at: 0, dur: 0.7, pitch: 1.12, gain: 0.45, glide: 2 },
    { at: v.duration * 0.7 + 0.12, dur: 0.6, pitch: 1.18, gain: 0.4, glide: 3 },
  ];
  if (v.species === "cat") return [{ at: 0, dur: 1.3, pitch: 0.82, gain: 0.5, glide: 1.5 }];
  return [
    { at: 0, dur: 0.38, pitch: 0.9, gain: 0.5, glide: 0.8 },
    { at: v.duration * 0.38 + 0.16, dur: 0.55, pitch: 0.95, gain: 0.55, glide: Math.abs(v.glide) * 0.4 + 2 },
  ];
}

function sheepSeries(v: Voice, rnd: () => number): BleatStep[] {
  const x = rnd();
  const one = (dur = 1): BleatStep[] => [{ at: 0, dur, pitch: 1, gain: 1, glide: v.glide }];
  switch (v.personality) {
    case "shy":
      // mostly one soft falling bleat; sometimes just a tiny "meh"
      return x < 0.35 ? [{ at: 0, dur: 0.45, pitch: 1.04, gain: 0.8, glide: v.glide * 0.5 }] : one();
    case "calm":
      return x < 0.8 ? one() : [
        { at: 0, dur: 0.8, pitch: 1, gain: 1, glide: v.glide },
        { at: v.duration * 0.8 + 0.22, dur: 1, pitch: 0.97, gain: 0.85, glide: v.glide - 0.5 },
      ];
    case "curious": {
      // a double bleat, the second asking the question
      if (x < 0.25) return one();
      return [
        { at: 0, dur: 0.55, pitch: 1, gain: 0.9, glide: 0.6 },
        { at: v.duration * 0.55 + 0.12, dur: 0.9, pitch: 1.05, gain: 1, glide: v.glide },
      ];
    }
    case "bold": {
      if (x < 0.45) return one();
      if (x < 0.75) return [
        { at: 0, dur: 0.6, pitch: 1.02, gain: 1, glide: -0.4 },
        { at: v.duration * 0.6 + 0.08, dur: 0.9, pitch: 0.98, gain: 0.95, glide: v.glide },
      ];
      // BAA-A-A: three quick punches, each a step lower
      const d = 0.42;
      return [0, 1, 2].map((i) => ({ at: i * (v.duration * d + 0.045), dur: i === 2 ? d * 1.5 : d, pitch: 1 - i * 0.04, gain: 1 - i * 0.07, glide: i === 2 ? v.glide : -0.3 }));
    }
  }
}

/** Seconds from the first bleat's start to the last bleat's end. */
export function seriesLength(v: Voice, steps: BleatStep[]): number {
  return steps.reduce((m, s) => Math.max(m, s.at + v.duration * s.dur), 0);
}

function round(v: number, dp: number): number {
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

// ---- Dogs and the cat --------------------------------------------------------

interface PetBase { pitch: number; duration: number; glide: number; loud: number; rough: number; breath: number; formants: [number, number, number]; vowel: "baa" | "meh"; attack: number; vib: number; vibDepth: number; tremolo: number }
const PET: Record<PetVoiceKind, PetBase> = {
  // a sharp little "yap": high, short, falling
  terrier: { pitch: 560, duration: 0.12, glide: -5, loud: 0.8, rough: 0.5, breath: 0.25, formants: [1000, 1700, 3000], vowel: "baa", attack: 0.004, vib: 0, vibDepth: 0, tremolo: 0 },
  // a friendly "woof"
  collie: { pitch: 340, duration: 0.17, glide: -6, loud: 0.9, rough: 0.55, breath: 0.2, formants: [720, 1250, 2500], vowel: "baa", attack: 0.006, vib: 0, vibDepth: 0, tremolo: 0 },
  // a deep, slow "WOOF"
  maremma: { pitch: 175, duration: 0.26, glide: -4, loud: 1, rough: 0.75, breath: 0.18, formants: [520, 980, 2250], vowel: "baa", attack: 0.01, vib: 0, vibDepth: 0, tremolo: 0 },
  // "mew": nasal, rising then falling, with a little vibrato
  cat: { pitch: 540, duration: 0.62, glide: -3.5, loud: 0.6, rough: 0.08, breath: 0.18, formants: [620, 1900, 3100], vowel: "meh", attack: 0.07, vib: 5.5, vibDepth: 0.35, tremolo: 0.08 },
};

/** The voice of a farm dog or the cat. Fondness warms it a little (a softer, happier bark; a longer purr-ish mew). */
export function petVoiceFor(kind: PetVoiceKind, fondness = 0): Voice {
  const b = PET[kind];
  const w = clamp((fondness - 40) / 60, 0, 1);
  return {
    id: `pet:${kind}`, age: "adult", sex: kind === "maremma" || kind === "cat" ? "ram" : "ewe", personality: kind === "terrier" ? "bold" : "calm",
    pitch: b.pitch, glide: round(b.glide + w * (kind === "cat" ? 2 : 1), 2), duration: b.duration,
    loudness: b.loud, roughness: round(b.rough * (1 - 0.3 * w), 3), breath: b.breath,
    vibratoRate: b.vib || 6, vibratoDepth: b.vibDepth, tremolo: b.tremolo, formants: b.formants, vowel: b.vowel, attack: b.attack,
    warmth: round(w, 3), species: kind === "cat" ? "cat" : "dog",
  };
}

// ---- Native birds (Phase 9): whistles and calls from the same synth (high, clean, little breath) ---------------------------

interface BirdBase { pitch: number; duration: number; glide: number; loud: number; rough: number; breath: number; formants: [number, number, number]; vib: number; vibDepth: number }
const BIRD: Record<BirdVoiceKind, BirdBase> = {
  // a quick, bright cheep
  piwakawaka: { pitch: 2400, duration: 0.07, glide: 6, loud: 0.45, rough: 0.05, breath: 0.05, formants: [2400, 3600, 5200], vib: 0, vibDepth: 0 },
  // a ringing chime (then a click)
  tui: { pitch: 1700, duration: 0.2, glide: 8, loud: 0.55, rough: 0.02, breath: 0.03, formants: [1700, 3400, 5000], vib: 9, vibDepth: 0.4 },
  // a loud, harsh screech
  kaka: { pitch: 900, duration: 0.34, glide: -4, loud: 0.42, rough: 0.6, breath: 0.3, formants: [1100, 2300, 3600], vib: 0, vibDepth: 0 },
  // "more-pork": two soft hoots, the second lower
  ruru: { pitch: 430, duration: 0.3, glide: 2, loud: 0.5, rough: 0.05, breath: 0.25, formants: [500, 900, 2400], vib: 0, vibDepth: 0 },
  // a shrill, rising whistle
  kiwi: { pitch: 1500, duration: 0.42, glide: 10, loud: 0.6, rough: 0.04, breath: 0.08, formants: [1500, 3000, 4500], vib: 0, vibDepth: 0 },
  // "keee-aa": a long, falling call
  kea: { pitch: 1250, duration: 0.5, glide: -7, loud: 0.65, rough: 0.3, breath: 0.12, formants: [1300, 2600, 4000], vib: 6, vibDepth: 0.3 },
};

/** The voice of a native bird. Fondness makes it a little more willing to sing (warmth), never another bird. */
export function birdVoiceFor(kind: BirdVoiceKind, fondness = 0): Voice {
  const b = BIRD[kind];
  const w = clamp((fondness - 40) / 60, 0, 1);
  return {
    id: `bird:${kind}`, age: "adult", sex: "ewe", personality: "calm",
    pitch: b.pitch, glide: b.glide, duration: b.duration, loudness: b.loud, roughness: b.rough, breath: b.breath,
    vibratoRate: b.vib || 6, vibratoDepth: b.vibDepth, tremolo: 0, formants: b.formants, vowel: "meh", attack: 0.004,
    warmth: round(w, 3), species: "bird", call: kind,
  };
}

function birdSeries(v: Voice, rnd: () => number): BleatStep[] {
  const step = (at: number, dur = 1, pitch = 1, gain = 1, glide = v.glide): BleatStep => ({ at, dur, pitch, gain, glide });
  const extra = (v.warmth ?? 0) > 0.4 && rnd() < 0.5;
  switch (v.call) {
    case "piwakawaka": return [0, 1, 2, 3].slice(0, extra ? 4 : 3).map((i) => step(i * 0.13, 1, 1 + (i % 2) * 0.08, 1 - i * 0.1));
    case "tui": return [step(0), step(0.26, 0.35, 0.45, 0.6, 0), ...(extra ? [step(0.5, 0.8, 1.2, 0.7, 4)] : [])]; // chime, click, (a second note)
    case "kaka": return extra ? [step(0), step(0.45, 0.8, 0.95, 0.8)] : [step(0)];
    case "ruru": return [step(0, 1, 1.05, 1, 3), step(0.42, 1.1, 0.88, 0.9, -3)]; // more … pork
    case "kiwi": return [0, 1, 2].slice(0, extra ? 3 : 2).map((i) => step(i * 0.55, 1, 1 + i * 0.03, 1 - i * 0.08));
    default: return [step(0)];
  }
}

function petSeries(v: Voice, rnd: () => number): BleatStep[] {
  const x = rnd();
  const step = (at: number, dur = 1, pitch = 1, gain = 1, glide = v.glide): BleatStep => ({ at, dur, pitch, gain, glide });
  if (v.species === "cat") {
    // "mrrp?" then "mew", or just "mew"; a fond cat adds a soft second mew
    const out = x < 0.4 ? [step(0, 0.35, 0.82, 0.6, 3), step(0.32, 1)] : [step(0)];
    if ((v.warmth ?? 0) > 0.4 && rnd() < 0.5) out.push(step(seriesLength(v, out) + 0.15, 0.7, 1.08, 0.7, -2));
    return out;
  }
  const gap = v.duration + 0.06;
  if (v.pitch > 450) return [0, 1, 2].slice(0, x < 0.3 ? 2 : 3).map((i) => step(i * gap, 1, 1 + (i % 2) * 0.05, 1 - i * 0.08)); // yap-yap-yap
  if (v.pitch > 250) return x < 0.3 ? [step(0)] : [step(0), step(gap + 0.08, 1, 0.96, 0.9)]; // woof woof
  return x < 0.7 ? [step(0)] : [step(0), step(gap + 0.35, 1.1, 0.95, 0.95)]; // WOOF … WOOF
}
