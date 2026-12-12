// Sanctum Shout Band — "Finish Strong Praise" (Korey Mickie) shout progression, transcribed from
// Lawrence's 12 Dec 2026 screen recording (YouTube Music playback + talk-over, 16 kHz phone-mic audio).
// Everything is stored RELATIVE TO THE TONIC (semitones), so one chart plays cleanly in all 12 keys.
// Reference key: Bb major · 165 BPM · 4/4 · driving quarter-note chops with triplet-leaning offbeats.
// See chord-maps/shout-band/ANALYSIS.md for the DSP evidence and confidence per section.

export const SHOUT_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export type ShoutKey = typeof SHOUT_KEYS[number];
const SHARP_KEYS = new Set(['D', 'E', 'G', 'A', 'B']);
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export type Quality = '6/9' | 'm9' | '9' | '9sus' | 'dim7' | 'maj7' | 'm6' | '7';
/** Chord tones (semitones above the chord root) used for gospel voicings. */
export const QUALITY_TONES: Record<Quality, number[]> = {
  '6/9': [0, 4, 7, 9, 14],
  'm9': [0, 3, 7, 10, 14],
  '9': [0, 4, 7, 10, 14],
  '9sus': [0, 5, 7, 10, 14],
  'dim7': [0, 3, 6, 9],
  'maj7': [0, 4, 7, 11],
  'm6': [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
};
const QUALITY_SUFFIX: Record<Quality, string> = { '6/9': '6/9', 'm9': 'm9', '9': '9', '9sus': '9sus', 'dim7': '°7', 'maj7': 'maj7', 'm6': 'm6', '7': '7' };

export interface ChordSpec {
  /** Roman-numeral token in the reference chart, e.g. "IV9", "#iv°7", "I/3". */
  token: string;
  deg: number;          // chord root, semitones above tonic
  q: Quality;
  bass?: number;        // slash bass, semitones above tonic (defaults to deg)
  beats: number;        // duration in beats (bar = 4)
}
export type LickId = 'shout-run' | 'iv-dance' | 'dim-run' | 'turn-down' | 'horn-call';
export interface BarSpec {
  chords: ChordSpec[];
  /** 8 eighth notes, semitones relative to the key's low tonic (can be negative / >12 for direction). null = rest. */
  bass: (number | null)[];
  lick?: LickId;
  /** Band "hits" (stops): only these 16th steps are played by the rhythm section. */
  stops?: number[];
}
export type Feel = 'vamp' | 'shout' | 'walk' | 'break' | 'peak' | 'ending';
export interface Section {
  id: string; name: string; short: string; feel: Feel;
  heardAt: string;                     // where in the recording it was heard
  confidence: 'high' | 'medium' | 'check-by-ear';
  bars: BarSpec[];
}

const C = (token: string, deg: number, q: Quality, beats: number, bass?: number): ChordSpec => ({ token, deg, q, beats, ...(bass != null ? { bass } : {}) });
const I = (b = 4) => C('I6/9', 0, '6/9', b);
const I3 = (b = 2) => C('I/3', 0, '6/9', b, 4);
const ii = (b = 2) => C('ii9', 2, 'm9', b);
const II9 = (b = 4) => C('II9', 2, '9', b);
const bIIIo = (b = 2) => C('bIII°7', 3, 'dim7', b);
const IV = (b = 4) => C('IV9', 5, '9', b);
const sivo = (b = 2) => C('#iv°7', 6, 'dim7', b);
const Vsus = (b = 2) => C('V9sus', 7, '9sus', b);
const V9 = (b = 2) => C('V9', 7, '9', b);
const bVI9 = (b = 2) => C('bVI9', 8, '9', b);
const bVImaj = (b = 2) => C('bVImaj7', 8, 'maj7', b);
const VI9 = (b = 4) => C('VI9', 9, '9', b);
const vi = (b = 2) => C('vi9', 9, 'm9', b);
const bVII = (b = 2) => C('bVII9', 10, '9', b);
const _ = null;

/** The verbatim form, in heard order. Bass numbers: Bb=0 C=2 Db=3 D=4 Eb=5 E=6 F=7 Gb=8 G=9 Ab=10 A=11 (reference key Bb). */
export const FINISH_STRONG_SECTIONS: Section[] = [
  { id: 'intro', name: 'Intro Vamp (I – vi, bVII–I hit)', short: 'INTRO', feel: 'vamp', heardAt: '0:00–0:08', confidence: 'high', bars: [
    { chords: [I(4)], bass: [0, 0, 12, 0, 0, 0, 12, 0] },
    { chords: [bVII(2), I(2)], bass: [-2, -2, 10, -2, 0, 0, 12, 0] },
    { chords: [I(2), vi(2)], bass: [0, 0, 12, 0, -3, -3, 9, -3] },
    { chords: [I(4)], bass: [0, 0, 2, 1, 2, 3, 4, 4], lick: 'shout-run' },        // Bb C B C Db D → Eb walkup
  ] },
  { id: 'shout', name: 'Shout Groove (IV dance + #iv°7 walk-up)', short: 'SHOUT', feel: 'shout', heardAt: '0:08–0:12, 0:20–0:29, 0:36–0:44', confidence: 'medium', bars: [
    { chords: [IV(4)], bass: [5, 5, 4, 5, 5, 5, 4, 5] },                            // Eb Eb D Eb ×2
    { chords: [IV(2), sivo(2)], bass: [5, 5, 4, 6, 6, 6, 6, 6], lick: 'iv-dance' },  // push E on 2&
    { chords: [Vsus(2), V9(2)], bass: [7, 7, 7, 7, 7, 7, 6, 6] },                    // Bb/F feel: F9sus → F9
    { chords: [sivo(2), I3(2)], bass: [6, 6, 6, 4, 4, 4, 4, 4], lick: 'dim-run' },   // E°7 → Bb/D, D steps into Eb
  ] },
  { id: 'descent', name: 'Chromatic Walk-Down (IV – I/3 – bIII°7 – ii – V)', short: 'WALK DOWN', feel: 'walk', heardAt: '0:20–0:26, 0:43–0:45, 1:00–1:02', confidence: 'medium', bars: [
    { chords: [IV(2), I3(2)], bass: [5, 5, 5, 4, 4, 4, 4, 4] },                      // Eb → D
    { chords: [bIIIo(2), ii(2)], bass: [3, 3, 3, 2, 2, 2, 2, 2] },                   // Db → C
    { chords: [Vsus(2), V9(2)], bass: [7, 7, 7, 7, 7, 7, 9, 11], lick: 'turn-down' },// F … G A walk
    { chords: [I(2), bVII(1), I(1)], bass: [12, 12, 0, 12, 10, 10, 12, 12] },        // bVII → I hit
  ] },
  { id: 'turnaround', name: 'Gospel Turnaround (II9 – VI9 – bVI9 – V9 – I)', short: 'TURNAROUND', feel: 'walk', heardAt: '0:12–0:20', confidence: 'check-by-ear', bars: [
    { chords: [II9(2), bIIIo(2)], bass: [2, 2, 2, 3, 3, 3, 3, 3] },                  // C9 → Db°7
    { chords: [VI9(4)], bass: [9, 9, 9, 9, 9, 9, 10, 9] },                           // G G G G G G Ab G
    { chords: [bVI9(2), V9(2)], bass: [8, 8, 8, 7, 7, 7, 7, 7], lick: 'turn-down' }, // Gb9 → F9
    { chords: [I(4)], bass: [0, 0, 12, 0, 2, 3, 4, 4] },                             // walk back to IV
  ] },
  { id: 'break', name: 'Call & Response Break (I – vi, band stops)', short: 'BREAK', feel: 'break', heardAt: '0:45–0:52', confidence: 'medium', bars: [
    { chords: [I(2), vi(2)], bass: [0, _, _, _, -3, _, _, _], stops: [0, 8] },
    { chords: [I(2), vi(2)], bass: [0, 0, 12, 0, -3, -3, 9, -3], lick: 'horn-call' },
    { chords: [I(2), bVII(2)], bass: [0, _, _, _, -2, _, _, _], stops: [0, 8] },
    { chords: [II9(4)], bass: [2, 2, 14, 2, 2, 3, 4, 4], lick: 'horn-call' },        // C9 walks up to Eb
  ] },
  { id: 'peak', name: 'Shout Peak (IV vamp, full band + horns)', short: 'PEAK', feel: 'peak', heardAt: '0:29–0:32, 0:53–1:00', confidence: 'high', bars: [
    { chords: [IV(4)], bass: [5, 5, 5, 4, 5, 5, 5, 3] },                             // Eb Eb Eb D Eb Eb Eb Db
    { chords: [IV(2), sivo(2)], bass: [3, 6, 7, 5, 6, 6, 6, 6], lick: 'iv-dance' },  // Db E F Eb | E E E E
    { chords: [IV(4)], bass: [7, 7, 5, 4, 6, 5, 5, 5] },                             // F F Eb D | E Eb Eb Eb
    { chords: [IV(2), I3(2)], bass: [4, 4, 5, 5, 6, 5, 4, 4], lick: 'shout-run' },   // D D Eb Eb | E Eb D D
  ] },
  { id: 'ending', name: 'Shout Ending (#iv°7 – IV – bVI – bVII – I)', short: 'ENDING', feel: 'ending', heardAt: '0:34–0:35, 1:02–1:09', confidence: 'check-by-ear', bars: [
    { chords: [sivo(2), I3(2)], bass: [6, 6, 6, 4, 4, 4, 4, 4] },
    { chords: [IV(2), Vsus(2)], bass: [5, 5, 5, 7, 7, 7, 7, 7] },
    { chords: [bVImaj(2), bVII(2)], bass: [8, 8, 8, 10, 10, 10, 10, 10] },
    { chords: [I(4)], bass: [12, _, _, _, _, _, _, _], stops: [0] },
  ] },
];

/** Live-band running order (auto-arrange). Repeats are where the band varies the groove. */
export const LIVE_ORDER: string[] = ['intro', 'shout', 'shout', 'descent', 'shout', 'turnaround', 'peak', 'peak', 'descent', 'break', 'shout', 'peak', 'peak', 'turnaround'];

export const FINISH_STRONG = {
  id: 'finish-strong-praise',
  title: 'Finish Strong Praise',
  reference: 'Korey Mickie — "Finish Strong Praise" (YouTube Music), from Lawrence\'s screen recording 12 Dec 2026',
  referenceKey: 'Bb' as ShoutKey,
  bpm: 165,
  bpmRange: [140, 185] as [number, number],
  swing: 0.56,           // offbeat 8ths lean toward the triplet (detected 2/3-beat onset bias)
  timeSig: '4/4',
  sections: FINISH_STRONG_SECTIONS,
  liveOrder: LIVE_ORDER,
};

export const mod12 = (n: number) => ((n % 12) + 12) % 12;
export function keyIndex(k: string): number {
  const i = (SHOUT_KEYS as readonly string[]).indexOf(k);
  if (i >= 0) return i;
  const alias: Record<string, string> = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb', 'Cb': 'B', 'Fb': 'E', 'E#': 'F', 'B#': 'C' };
  return alias[k] ? (SHOUT_KEYS as readonly string[]).indexOf(alias[k]) : -1;
}
export function noteName(pc: number, key: ShoutKey): string { return (SHARP_KEYS.has(key) ? SHARP_NAMES : FLAT_NAMES)[mod12(pc)]; }
export function chordSymbol(ch: ChordSpec, key: ShoutKey): string {
  const t = keyIndex(key); const root = noteName(t + ch.deg, key);
  const s = root + QUALITY_SUFFIX[ch.q];
  return ch.bass != null && mod12(ch.bass) !== mod12(ch.deg) ? s + '/' + noteName(t + ch.bass, key) : s;
}
/** Low tonic for the bass: E1 (28) … Eb2 (39). */
export function bassTonicMidi(key: ShoutKey): number { return 28 + mod12(keyIndex(key) - 4); }
export function bassMidi(rel: number, key: ShoutKey): number {
  let m = bassTonicMidi(key) + rel; while (m < 28) m += 12; while (m > 55) m -= 12; return m;
}
/** Close gospel voicing (rootless when the bass has the root) in E3–G4 with smooth voice-leading. */
export function voiceChord(ch: ChordSpec, key: ShoutKey, prev: number[] | null, lo = 52, hi = 72): number[] {
  const t = keyIndex(key);
  const tones = QUALITY_TONES[ch.q].map((x) => mod12(t + ch.deg + x));
  const pcs = [...new Set(ch.q === 'dim7' ? tones : tones.slice(1))]; // drop root (bass plays it), keep 9ths/6ths
  const base = pcs.map((pc) => { let m = lo + mod12(pc - lo); return m; }).sort((a, b) => a - b);
  // candidate inversions
  const cands: number[][] = [];
  for (let r = 0; r < pcs.length; r++) {
    const v = base.map((m, i) => (i < r ? m + 12 : m)).sort((a, b) => a - b);
    if (v[v.length - 1] <= hi + 5) cands.push(v);
  }
  if (!prev || !prev.length) return cands[Math.min(1, cands.length - 1)];
  const center = prev.reduce((a, b) => a + b, 0) / prev.length;
  return cands.reduce((best, v) => (Math.abs(v.reduce((a, b) => a + b, 0) / v.length - center) < Math.abs(best.reduce((a, b) => a + b, 0) / best.length - center) ? v : best), cands[0]);
}
export function sectionById(id: string): Section | undefined { return FINISH_STRONG_SECTIONS.find((s) => s.id === id); }

/** Chart text for one key: "| Eb9 | Eb9 E°7 | ..." per section. */
export function chartForKey(key: ShoutKey): { id: string; name: string; bars: string[] }[] {
  return FINISH_STRONG_SECTIONS.map((s) => ({ id: s.id, name: s.name, bars: s.bars.map((b) => b.chords.map((c) => chordSymbol(c, key)).join(' ')) }));
}
