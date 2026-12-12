// Sanctum Shout Band arranger — turns one bar of the "Finish Strong Praise" chart into a live-band
// performance (drums, bass, B3 organ, piano, horns, guitar) with human timing and velocity.
// Pure + deterministic for a given seed, so tests and the offline demo render match the app exactly.
import { type BarSpec, type ChordSpec, type LickId, type Section, type ShoutKey, bassMidi, keyIndex, mod12, voiceChord } from './arrangement';

export type Inst = 'piano' | 'organ' | 'organp' | 'bass' | 'brass' | 'tpt' | 'gtr' | 'drums';
export type Part = 'drums' | 'bass' | 'organ' | 'piano' | 'horns' | 'guitar';
export const PARTS: Part[] = ['drums', 'bass', 'organ', 'piano', 'horns', 'guitar'];
export const PART_OF: Record<Inst, Part> = { piano: 'piano', organ: 'organ', organp: 'organ', bass: 'bass', brass: 'horns', tpt: 'horns', gtr: 'guitar', drums: 'drums' };
export type Drum = 'kick' | 'snare' | 'stick' | 'hhc' | 'hhp' | 'hho' | 'crash' | 'crash2' | 'ride' | 'bell' | 'tamb' | 'clap' | 'tom1' | 'tom2' | 'tom3' | 'tom4';

export interface BandEvent { t: number; inst: Inst; note: number; drum?: Drum; vel: number; dur: number }
export interface BarContext {
  section: Section; barIndex: number; rep: number; key: ShoutKey; bpm: number; swing: number; seed: number;
  nextSectionId?: string | null; nextBar?: BarSpec | null; prevVoicing?: number[] | null;
  mutes?: Partial<Record<Part, boolean>>; humanize?: number; // 0 = quantized, 1 = live band (default)
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const LICKS: Record<LickId, { inst: 'lead' | 'tpt'; notes: [number, number, number?][] }> = {
  // [16th step, semitones above tonic (C4–B4 octave), length in 16ths]
  'shout-run': { inst: 'lead', notes: [[8, 15], [9, 16], [10, 12], [11, 9], [12, 7], [13, 9], [14, 12, 2]] },     // b3→3, 1, 6, 5, 6, 1
  'iv-dance': { inst: 'lead', notes: [[0, 17], [1, 18], [2, 19], [3, 22], [4, 24, 2], [6, 22], [7, 19]] },       // over IV: 4 #4 5 b7 8 b7 5
  'dim-run': { inst: 'lead', notes: [[0, 6], [1, 9], [2, 12], [3, 15], [4, 18], [5, 21], [6, 24, 2]] },          // #iv°7 arpeggio run up
  'turn-down': { inst: 'lead', notes: [[8, 19], [9, 17], [10, 16], [11, 14], [12, 12], [13, 11], [14, 9], [15, 7]] }, // V scale run down to I
  'horn-call': { inst: 'tpt', notes: [[0, 7, 2], [2, 9, 2], [4, 12, 3], [8, 14], [9, 12], [10, 9, 2], [12, 12, 4]] }, // call riff
};

/** Seconds from bar start for a 16th step, with triplet-leaning swing on the offbeats. */
export function stepTime(step: number, bpm: number, swing: number): number {
  const beat = 60 / bpm; const b = Math.floor(step / 4), s = step % 4;
  const off = [0, swing / 2, swing, swing + (1 - swing) / 2][s];
  return (b + off) * beat;
}
function chordAt(bar: BarSpec, step: number): ChordSpec {
  let beat = 0; for (const c of bar.chords) { if (step / 4 < beat + c.beats) return c; beat += c.beats; } return bar.chords[bar.chords.length - 1];
}
function chordStarts(bar: BarSpec): { c: ChordSpec; step: number; steps: number }[] {
  let beat = 0; return bar.chords.map((c) => { const r = { c, step: beat * 4, steps: c.beats * 4 }; beat += c.beats; return r; });
}

export function renderBar(ctx: BarContext): { events: BandEvent[]; voicing: number[] } {
  const { section, barIndex, rep, key, bpm, swing } = ctx;
  const bar = section.bars[barIndex];
  const rng = mulberry32((ctx.seed ^ (barIndex * 7919) ^ (rep * 104729)) >>> 0);
  const hz = ctx.humanize ?? 1;
  const gauss = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const beat = 60 / bpm, s16 = beat / 4;
  const ev: BandEvent[] = [];
  const feel = section.feel;
  const stops = bar.stops;
  const live = (step: number) => !stops || stops.includes(step);
  // per-instrument "pocket": bass sits a hair behind, horns lay back, drums on top
  const pocket: Record<Inst, [number, number]> = { drums: [0, 0.004], bass: [0.006, 0.006], organ: [0.002, 0.006], organp: [0.002, 0.005], piano: [0.003, 0.007], brass: [0.009, 0.009], tpt: [0.007, 0.01], gtr: [0.004, 0.006] };
  const add = (inst: Inst, step: number, note: number, vel: number, dur: number, drum?: Drum, extra = 0) => {
    if (ctx.mutes?.[PART_OF[inst]]) return;
    const [lag, sd] = pocket[inst];
    const t = Math.max(0, stepTime(step, bpm, swing) + extra + hz * (lag + gauss() * sd));
    const v = Math.max(0.05, Math.min(1, vel * (1 + hz * gauss() * 0.07)));
    ev.push({ t, inst, note, vel: v, dur, ...(drum ? { drum } : {}) });
  };
  const D = (step: number, drum: Drum, vel: number, dur = 0.5) => add('drums', step, 0, vel, dur, drum);

  // ---------- harmony / voicing ----------
  let voicing = ctx.prevVoicing ?? null;
  const voicings: { c: ChordSpec; step: number; steps: number; v: number[] }[] = [];
  for (const cs of chordStarts(bar)) {
    let v = voiceChord(cs.c, key, voicing);
    if ((feel === 'shout' || feel === 'peak') && rep % 2 === 1 && v[0] + 12 <= 76) v = [...v.slice(1), v[0] + 12]; // top-note rotation on repeats
    voicing = v; voicings.push({ ...cs, v });
  }
  const vAt = (step: number) => (voicings.find((x) => step >= x.step && step < x.step + x.steps) ?? voicings[voicings.length - 1]).v;

  // ---------- drums ----------
  const fill = barIndex === section.bars.length - 1 && feel !== 'ending' && !stops && (ctx.nextSectionId !== section.id || rep % 2 === 1);
  const fillType = Math.floor(rng() * 3);
  const lastStep = fill ? 8 : 16;
  if (stops) {
    for (const st of stops) {
      D(st, 'kick', 0.95); D(st, 'snare', 0.85); D(st, 'crash', 0.85, 2.6);
    }
    D(4, 'clap', 0.6); D(12, 'clap', 0.65); // the church keeps clapping through the stop
    if (feel === 'ending') { for (let s = 4; s < 16; s++) D(s, 'snare', 0.18 + s * 0.035, 0.2); D(15, 'tom4', 0.7); }
  } else {
    if (barIndex === 0 && feel !== 'vamp') D(0, rep % 2 ? 'crash2' : 'crash', 0.8, 2.6);
    const kicks = feel === 'peak' ? [0, 4, 8, 12] : feel === 'walk' ? [0, 8, ...(rng() < 0.5 ? [11] : [])] : [0, 8, ...(feel === 'shout' && rng() < 0.45 ? [6] : []), ...(feel === 'shout' && rng() < 0.3 ? [14] : [])];
    for (const k of kicks) if (k < lastStep) D(k, 'kick', k % 8 === 0 ? 0.95 : 0.8, 0.6);
    for (const sn of [4, 12]) if (sn < lastStep) D(sn, feel === 'vamp' && rep === 0 ? 'stick' : 'snare', feel === 'vamp' ? 0.72 : 0.95, 0.6);
    if (feel !== 'vamp') for (const g of [2, 7, 10, 15]) if (g < lastStep && rng() < 0.28) D(g, 'snare', 0.16 + rng() * 0.1, 0.2); // ghost notes
    for (let st = 0; st < lastStep; st += 2) {
      const off = st % 4 === 2;
      if (feel === 'walk') D(st, st % 4 === 0 && rep > 0 ? 'bell' : 'ride', off ? 0.5 : 0.62, 1.2);
      else if (feel === 'peak' && off) D(st, 'hho', 0.62, 0.32);
      else D(st, 'hhc', off ? 0.62 : 0.42, 0.2);
    }
    if (feel === 'shout' && barIndex % 2 === 1 && lastStep === 16) D(14, 'hho', 0.6, 0.3);
    if (feel !== 'vamp') { for (const c of [4, 12]) if (c < lastStep) { D(c, 'clap', 0.62, 0.5); D(c, 'tamb', 0.45, 0.4); } }
    if (feel === 'peak') for (let st = 2; st < lastStep; st += 4) D(st, 'tamb', 0.3, 0.3);
    if (fill) {
      if (fillType === 0) for (let s = 8; s < 16; s++) D(s, 'snare', 0.35 + (s - 8) * 0.08, 0.3);
      else if (fillType === 1) { const toms: Drum[] = ['tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3', 'tom4', 'tom4']; for (let s = 8; s < 16; s++) D(s, toms[s - 8], 0.6 + (s % 2 ? 0 : 0.15), 0.6); }
      else { for (const s of [8, 11, 14]) { D(s, 'kick', 0.95); D(s, 'snare', 0.9); } D(14, 'crash2', 0.6, 1.5); }
    }
  }

  // ---------- bass ----------
  bar.bass.forEach((rel, i) => {
    if (rel == null) return;
    const step = i * 2; if (!live(step) && stops) return;
    let note = bassMidi(rel, key); let vel = i % 2 === 0 ? 0.9 : 0.72; let dur = s16 * 2 * 0.86;
    const nextRest = i === 7 ? false : bar.bass[i + 1] == null;
    if (feel === 'ending' && stops) dur = 2.6;
    else if (nextRest) dur = s16 * 3;
    else if (i % 2 === 1 && rep > 0 && rng() < 0.18 && note + 12 <= 55) { note += 12; vel = 0.8; dur = s16 * 1.4; } // octave pop
    else if (i % 2 === 1 && rng() < 0.07) { vel = 0.35; dur = 0.05; }                                      // dead-note ghost
    add('bass', step, note, vel, dur);
  });

  // ---------- B3 organ: sustained drawbars + percussive chops on the beat ----------
  const padVel = ({ vamp: 0.42, shout: 0.4, walk: 0.46, break: 0.36, peak: 0.48, ending: 0.5 } as const)[feel];
  for (const x of voicings) {
    if (stops && !stops.includes(x.step)) continue;
    const dur = stops ? (feel === 'ending' ? 3.2 : 0.4) : x.steps * s16 * 0.97;
    x.v.forEach((n) => add('organ', x.step, n, padVel, dur));
  }
  if (!stops) {
    const chops = feel === 'vamp' ? [4, 12] : [0, 4, 8, 12];
    for (const st of chops) vAt(st).forEach((n) => add('organp', st, n, st % 8 === 4 ? 0.82 : 0.68, 0.16));
    if ((feel === 'shout' || feel === 'peak') && ctx.nextBar && rng() < 0.35) {
      const nv = voiceChord(ctx.nextBar.chords[0], key, voicing);
      nv.forEach((n) => add('organp', 15, n, 0.7, 0.12)); // "4-a" pickup into the next bar
    }
  }

  // ---------- piano: offbeat skanks, rolled vamp chords ----------
  if (!stops) {
    if (feel === 'vamp' || feel === 'break') vAt(0).forEach((n, i) => add('piano', 0, n + 12, 0.55, 1.1, undefined, i * 0.009));
    for (const st of [2, 6, 10, 14]) vAt(st).forEach((n, i) => add('piano', st, n + 12, feel === 'vamp' ? 0.45 : 0.58, 0.2, undefined, i * 0.006));
  } else if (feel === 'ending') {
    const v = vAt(0); [...v, ...v.map((n) => n + 12)].forEach((n, i) => add('piano', 0, n, 0.85, 3.2, undefined, i * 0.012));
  }

  // ---------- licks (organ / piano right hand, trumpet call) ----------
  const tonicHi = 60 + mod12(keyIndex(key));
  if (bar.lick && (rep > 0 || bar.lick === 'horn-call' || feel === 'vamp' || rng() < 0.5)) {
    const L = LICKS[bar.lick];
    const inst: Inst = L.inst === 'tpt' ? 'tpt' : (rep % 2 === 0 ? 'organ' : 'piano');
    for (const [st, rel, len = 1] of L.notes) add(inst, st, tonicHi + rel, inst === 'tpt' ? 0.8 : 0.72, s16 * len * 0.95);
  }

  // ---------- horns ----------
  const hornsOn = feel === 'peak' || (feel === 'shout' && rep > 0) || (feel === 'ending');
  if (hornsOn) {
    const top = (st: number) => vAt(st).slice(-3).map((n) => n + 12);
    const hits = stops ? stops : feel === 'peak' ? [0, 4, 8, 12, 14] : [0, 6, 14];
    for (const st of hits) top(st).forEach((n) => add('brass', st, n, st === 0 ? 0.88 : 0.74, stops && feel === 'ending' ? 2.8 : st === 14 ? 0.22 : 0.18));
  } else if (stops && feel === 'break') {
    for (const st of stops) vAt(st).slice(-3).forEach((n) => add('brass', st, n + 12, 0.85, 0.3));
  }

  // ---------- rhythm guitar: scratch chops on the "&" ----------
  if (!stops && (feel === 'shout' || feel === 'peak')) {
    for (const st of [2, 6, 10, 14]) vAt(st).slice(-3).forEach((n) => add('gtr', st, n, 0.5, 0.07));
    for (const st of [3, 7, 11, 15]) if (rng() < 0.5) vAt(st).slice(-2).forEach((n) => add('gtr', st, n, 0.22, 0.04));
  }

  ev.sort((a, b) => a.t - b.t);
  return { events: ev, voicing: voicing ?? [] };
}

/** Bar length in seconds. */
export const barSeconds = (bpm: number) => 4 * 60 / bpm;
