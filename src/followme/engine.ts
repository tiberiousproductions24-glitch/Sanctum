// Pure Follow Me engine — no DOM / AudioContext. Safe for node strip-type tests.
import type {
  ChartProgression, ChartStep, EasyPlayStep, FollowMePattern, IntensityCue,
  HookChord, PadLaunch, PulpitChartsFile, ResolvedChord, ShoutChordMap,
} from './types';
import { FOLLOW_ME_NAME, FOLLOW_ME_SUBTITLE } from './types';
import { chordIn, parseKey, voice, bassNote } from '../pulpit/theory';

export { FOLLOW_ME_NAME, FOLLOW_ME_SUBTITLE };

const KEY_ORDER = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function normalizeKeyName(key: string, preferMinor = false): string {
  const raw = (key || 'Ab').trim();
  const m = raw.match(/^([A-Ga-g])([#b]?)(m|min|minor)?$/i);
  if (!m) return preferMinor ? 'Fm' : 'Ab';
  let letter = m[1].toUpperCase();
  const acc = m[2] === '#' ? '#' : m[2] === 'b' ? 'b' : '';
  const name = letter + acc;
  const alias: Record<string, string> = {
    'C#': 'Db', 'D#': 'Eb', 'G#': 'Ab', 'A#': 'Bb', Gb: 'F#',
  };
  const major = alias[name] || name;
  const minor = !!(m[3] || preferMinor);
  if (!minor) return major;
  // parallel minor spelling used by charts (Fm, Dbm, …)
  if (major === 'F#') return 'F#m';
  return major + 'm';
}

export class FollowMeEngine {
  shout: ShoutChordMap;
  charts: PulpitChartsFile;
  classicCharts: PulpitChartsFile | null;
  chartLibrary: 'primary' | 'classic';
  patternId: string | null;
  progressionId: string | null;
  keyName: string;

  constructor(shout: ShoutChordMap, charts: PulpitChartsFile, classicCharts: PulpitChartsFile | null = null) {
    this.shout = shout;
    this.charts = charts;
    this.classicCharts = classicCharts;
    this.chartLibrary = 'primary';
    this.patternId = null;
    this.progressionId = charts.progressions?.[0]?.id || null;
    this.keyName = normalizeKeyName(charts.progressions?.[0]?.defaultKey || 'Ab');
  }

  featureName() { return this.charts.feature || FOLLOW_ME_NAME; }
  featureSubtitle() { return this.charts.featureSubtitle || FOLLOW_ME_SUBTITLE; }
  sourceLabel() {
    if (this.chartLibrary === 'classic') return this.classicCharts?.sourceLabel || 'Classic shout reference transcription';
    return this.charts.sourceLabel || 'Follow Me 12-key charts';
  }
  firstProgressionId(): string | null { return this.activeCharts().progressions?.[0]?.id || null; }
  activeCharts(): PulpitChartsFile { return this.chartLibrary === 'classic' && this.classicCharts ? this.classicCharts : this.charts; }
  setChartLibrary(lib: 'primary' | 'classic') {
    if (lib === 'classic' && !this.classicCharts) return this.chartLibrary;
    this.chartLibrary = lib;
    const first = this.firstProgressionId();
    if (first) this.setChartProgression(first);
    return this.chartLibrary;
  }
  listClassicProgressions(): ChartProgression[] { return this.classicCharts?.progressions?.slice() || []; }

  listShoutPatterns(): FollowMePattern[] {
    return this.shout.patterns.slice();
  }

  listChartProgressions(): ChartProgression[] {
    return this.activeCharts().progressions?.slice() || [];
  }

  listKeys(mode: 'major' | 'minor' = 'major'): string[] {
    if (mode === 'minor') {
      return KEY_ORDER.map((k) => (k === 'F#' ? 'F#m' : k + 'm'));
    }
    return [...KEY_ORDER];
  }

  shoutPattern(id: string) {
    return this.shout.patterns.find((p) => p.id === id);
  }

  chartProgression(id: string) {
    return this.activeCharts().progressions?.find((p) => p.id === id)
      || this.charts.progressions?.find((p) => p.id === id)
      || this.classicCharts?.progressions?.find((p) => p.id === id);
  }

  setShoutPattern(id: string) {
    const p = this.shoutPattern(id);
    if (!p) throw new Error('Unknown shout pattern: ' + id);
    this.patternId = id;
    this.progressionId = null;
    return p;
  }

  setChartProgression(id: string) {
    const p = this.chartProgression(id);
    if (!p) throw new Error('Unknown Follow Me progression: ' + id);
    this.progressionId = id;
    this.patternId = null;
    return p;
  }

  setKey(key: string, mode: 'major' | 'minor' = /m$/i.test(key) ? 'minor' : 'major') {
    this.keyName = normalizeKeyName(key, mode === 'minor');
    return this.keyName;
  }

  /** Resolve shout I7–IV7–V7–bVII7 (etc.) for a key from shout map. */
  resolveShoutProgression(key = this.keyName, patternId = this.patternId || 'shout-full-break'): ResolvedChord[] {
    const kn = normalizeKeyName(key);
    const p = this.shoutPattern(patternId);
    if (!p) throw new Error('Unknown pattern ' + patternId);
    const table = this.shout.resolvedAllKeys[kn];
    if (!table) throw new Error('No resolvedAllKeys for ' + kn);
    const byTok = new Map(table.map((c) => [c.token, c]));
    return p.tokens.map((tok) => {
      const hit = byTok.get(tok);
      if (hit) return { ...hit };
      const base = tok.split('/')[0];
      const soft = byTok.get(base);
      if (soft) return { ...soft, token: tok };
      return { token: tok, name: tok, root: -1, notesMidi: [], bassMidi: 0 };
    });
  }

  /** Look up a chart row. Major-only libraries fall back to the parallel major when the key is minor. */
  private chartRow(table: Record<string, ChartStep[]> | undefined, prog: { mode?: string }, key: string): ChartStep[] | null {
    if (!table) return null;
    const preferMinor = prog.mode === 'minor';
    const kn = normalizeKeyName(key, preferMinor);
    const major = normalizeKeyName(String(key || '').replace(/(m|min|minor)$/i, ''), false);
    return table[kn] || table[key] || table[major] || null;
  }

  chartSteps(progressionId: string, key: string): ChartStep[] | null {
    const prog = this.chartProgression(progressionId);
    if (!prog?.charts) return null;
    return this.chartRow(prog.charts, prog, key);
  }

  /** Easy Play steps: chart lookup preferred; shout pattern fallback; else empty. */
  stepsForEasyPlay(opts: {
    key: string;
    mode?: 'major' | 'minor';
    progressionId?: string | null;
    shoutPatternId?: string | null;
  }): EasyPlayStep[] {
    const { key, mode } = opts;
    const progId = opts.progressionId ?? this.progressionId;
    const patId = opts.shoutPatternId ?? this.patternId;

    if (progId) {
      const prog = this.chartProgression(progId);
      const steps = this.chartSteps(progId, key);
      if (steps?.length) {
        const beats = prog?.beatsPerChord || 4;
        const mapped = steps.map((s) => ({
          c: s.token,
          beats,
          cue: s.symbol,
          notesMidi: s.notesMidi,
          bassMidi: s.bassMidi,
          intensityCue: s.intensityCue,
          hit: s.intensityCue === 'hit' || undefined,
          run: s.intensityCue === 'run' || undefined,
        }));
        const ending = this.endingSteps(progId, key);
        for (const s of ending) {
          mapped.push({
            c: s.token,
            beats: prog?.beatsPerChord || 4,
            cue: s.symbol,
            notesMidi: s.notesMidi,
            bassMidi: s.bassMidi,
            intensityCue: s.intensityCue,
            hit: undefined,
            run: undefined,
          });
        }
        return mapped;
      }
    }
    if (patId) {
      return this.resolveShoutProgression(normalizeKeyName(key, mode === 'minor'), patId).map((c) => ({
        c: c.token, beats: 4, cue: c.name, notesMidi: c.notesMidi, bassMidi: c.bassMidi,
      }));
    }
    return [];
  }

  /** Intensity cue from charts intensityWiring (Shout/Worship 1–4). */
  intensityCue(lane: 'shout' | 'worship' | 'none', level: number): IntensityCue {
    const lv = Math.max(0, Math.min(4, level | 0));
    if (lane === 'none' || lv === 0) {
      return {
        level: 0, lane: 'none', name: 'Off', velocityScale: 0.5, densityScale: 0,
        organRunEveryBars: null, chordDensity: '', bass: '', drums: '', organ: '', harmonicRhythm: '',
      };
    }
    const row = this.charts.intensityWiring?.[lane === 'shout' ? 'shoutLevel' : 'worshipLevel']?.[String(lv)];
    const densityScale = lv / 4;
    const organRunEveryBars = lane === 'shout' ? (lv >= 4 ? 4 : lv >= 3 ? 8 : null) : null;
    return {
      level: lv,
      lane,
      name: row?.name || `${lane} ${lv}`,
      velocityScale: 0.5 + 0.5 * densityScale,
      densityScale,
      organRunEveryBars,
      chordDensity: row?.chordDensity || '',
      bass: row?.bass || '',
      drums: row?.drums || '',
      organ: row?.organ || '',
      harmonicRhythm: row?.harmonicRhythm || '',
    };
  }

  patternLaunchPads(): PadLaunch[] {
    const bankA = this.shout.midiPadMap?.banks?.find((b) => b.letter === 'A');
    return (bankA?.pads || []).filter((p) => p.role === 'pattern' || (p.triggers || []).some((t) => String(t).startsWith('shout-')));
  }

  chordStabPads(): PadLaunch[] {
    const bankC = this.shout.midiPadMap?.banks?.find((b) => b.letter === 'C');
    return bankC?.pads?.slice() || [];
  }

  hookChords(key = this.keyName): string[] {
    return this.hookChordDetails(key).map((h) => h.token);
  }

  private tableKey(key: string): string {
    const minor = /m$/i.test(key);
    return normalizeKeyName(key, minor).replace(/m$/, '');
  }

  hookChordDetails(key = this.keyName): HookChord[] {
    const minor = /m$/i.test(key);
    const kn = normalizeKeyName(key, minor);
    const fromCharts = this.charts.hookChords?.byKey?.[kn] || this.charts.hookChords?.byKey?.[key];
    if (fromCharts?.length) return fromCharts.map((h) => ({ ...h }));
    if (minor) {
      const parsed = parseKey(kn);
      if (parsed) {
        const roles: Array<[string, string]> = [
          ['I', 'i9'], ['IV', 'iv9'], ['V', 'V7'], ['bVII', 'bVII7'], ['ii', 'iim7b5'],
          ['vi', 'bVImaj7'], ['I7', 'i7'], ['V7#9', 'V7#9'], ['#ivdim7', '#ivdim7'], ['I/5', 'i/5'],
        ];
        return roles.map(([role, token]) => {
          try {
            const ch = chordIn(token, parsed);
            return { role, token, symbol: ch.name, notesMidi: voice(ch, 48, 5), bassMidi: bassNote(ch, 28) };
          } catch {
            return { role, token, symbol: token, notesMidi: [], bassMidi: 0 };
          }
        });
      }
    }
    const table = this.shout.resolvedAllKeys[this.tableKey(key)];
    if (table?.length) {
      return table.map((c) => ({ role: c.token, token: c.token, symbol: c.name, notesMidi: c.notesMidi, bassMidi: c.bassMidi }));
    }
    return ['I7', 'IV7', 'V7', 'bVII7'].map((token) => ({ role: token, token, symbol: token, notesMidi: [], bassMidi: 0 }));
  }

  bassWalk(id: string, key = this.keyName): number[] {
    const minor = /m$/i.test(key);
    const kn = normalizeKeyName(key, minor);
    const walk = this.charts.bassWalks?.walks?.find((w) => w.id === id);
    const table = this.tableKey(kn);
    const midi = walk?.exampleMidi?.[kn] || walk?.exampleMidi?.[table] || walk?.exampleMidi?.[key] || [];
    if (!minor || !midi.length) return midi.slice();
    // Walk tables are stored for major keys. chrom-to-5 opens on the major third;
    // natural minor flattens that approach. chrom-to-4 opens on degree 2, which is unchanged.
    if (id === 'chrom-to-5' && midi.length) return [midi[0] - 1, ...midi.slice(1)];
    return midi.slice();
  }

  endingSteps(progressionId: string, key: string): ChartStep[] {
    const prog = this.chartProgression(progressionId);
    if (!prog?.endingCharts) return [];
    return this.chartRow(prog.endingCharts, prog, key) || [];
  }

  organRunsForLevel(lane: 'shout' | 'worship', level: number) {
    return (this.charts.organRunCues || []).filter((c) => c.lane === lane && level >= c.minLevel);
  }

  /** Ab I7–IV7–V7–bVII7 sanity from shout map (PREVIEW.txt). */
  previewAbFullBreak() {
    const resolved = this.resolveShoutProgression('Ab', 'shout-full-break');
    return {
      names: resolved.map((c) => c.name),
      notes: resolved.map((c) => c.notesMidi),
      bass: resolved.map((c) => c.bassMidi),
    };
  }

  /** Gb shout-cadence sanity from the reference transcription charts. */
  previewGbShoutCadence() {
    const steps = this.chartSteps('lw-shout-cadence', 'Gb') || [];
    return { symbols: steps.map((s) => s.symbol), tokens: steps.map((s) => s.token), notes: steps.map((s) => s.notesMidi), bass: steps.map((s) => s.bassMidi) };
  }

  /** Ab preaching 1–4 sanity from the Beat Theory charts (PREVIEW_PULPIT.txt). */
  previewAbWhoop14() {
    const steps = this.chartSteps('whoop-14', 'Ab') || [];
    return {
      symbols: steps.map((s) => s.symbol),
      tokens: steps.map((s) => s.token),
      notes: steps.map((s) => s.notesMidi),
      bass: steps.map((s) => s.bassMidi),
    };
  }
}

export function assertShoutMapShape(map: ShoutChordMap): string[] {
  const errs: string[] = [];
  if (!map.patterns || map.patterns.length !== 8) errs.push(`expected 8 patterns, got ${map.patterns?.length}`);
  const keys = Object.keys(map.resolvedAllKeys || {});
  if (keys.length !== 12) errs.push(`expected 12 keys in resolvedAllKeys, got ${keys.length}`);
  for (const k of KEY_ORDER) if (!map.resolvedAllKeys?.[k]) errs.push('missing key ' + k);
  return errs;
}

export const FOLLOW_ME_PROGRESSION_IDS = [
  'whoop-14', 'whoop-145', 'two-five-one', 'one-six-two-five', 'passing-walk',
  'minor-whoop', 'minor-walk', 'band-hits', 'tune-up', 'altar-call',
  'shout-14', 'shout-1415', 'shout-minor', 'shout-fast-1625', 'i-iv-v-bvii',
];
const MAJOR_CHART_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_CHART_KEYS = ['Cm', 'Dbm', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Abm', 'Am', 'Bbm', 'Bm'];

/** Primary Follow Me library: Beat Theory 15 progressions × 12 keys. */
export function assertChartsShape(charts: PulpitChartsFile): string[] {
  return assertLegacyChartsShape(charts);
}

/** Beat Theory charts (pulpit-12key-charts.json). */
export function assertLegacyChartsShape(charts: PulpitChartsFile): string[] {
  const errs: string[] = [];
  const progs = charts.progressions || [];
  if (charts.feature && charts.feature !== 'Follow Me') errs.push('feature should be Follow Me, got ' + charts.feature);
  if (charts.featureSubtitle && charts.featureSubtitle !== 'Preacher Assist') errs.push('featureSubtitle should be Preacher Assist');
  if (progs.length !== 15) errs.push(`expected 15 progressions, got ${progs.length}`);
  for (const id of FOLLOW_ME_PROGRESSION_IDS) if (!progs.find((p) => p.id === id)) errs.push('missing progression ' + id);
  for (const p of progs) {
    const keys = p.mode === 'minor' ? MINOR_CHART_KEYS : MAJOR_CHART_KEYS;
    for (const k of keys) {
      const c = p.charts?.[k];
      if (!c || c.length !== p.tokens.length) { errs.push(`${p.id} chart ${k} missing/short`); continue; }
      for (const s of c) {
        if (!s.notesMidi?.length) errs.push(`${p.id} ${k} ${s.token} missing notesMidi`);
        if (s.bassMidi < 28 || s.bassMidi > 39) errs.push(`${p.id} ${k} ${s.token} bassMidi ${s.bassMidi} outside 28–39`);
        if (s.notesMidi?.some((n) => n < 48)) errs.push(`${p.id} ${k} ${s.token} voice below 48`);
      }
    }
    if (p.ending?.length) {
      for (const k of keys) {
        const end = p.endingCharts?.[k];
        if (!end || end.length !== p.ending.length) errs.push(`${p.id} endingCharts ${k} missing/short`);
      }
    }
  }
  const ab = progs.find((p) => p.id === 'whoop-14')?.charts?.['Ab'];
  if (!ab || ab.length < 4) errs.push('whoop-14 Ab chart missing');
  else if (ab[0].symbol !== 'Ab9' || ab[1].symbol !== 'Db9') {
    errs.push(`whoop-14 Ab expected Ab9/Db9 got ${ab[0].symbol}/${ab[1].symbol}`);
  }
  const iv = progs.find((p) => p.id === 'i-iv-v-bvii')?.charts?.['Ab'];
  if (!iv) errs.push('i-iv-v-bvii Ab chart missing');
  else {
    const names = iv.map((s) => s.symbol);
    if (JSON.stringify(names) !== JSON.stringify(['Ab7', 'Db7', 'Eb7', 'Gb7'])) {
      errs.push('i-iv-v-bvii Ab expected Ab7 Db7 Eb7 Gb7 got ' + names.join(' '));
    }
  }
  if (!charts.intensityWiring?.shoutLevel?.['4'] || !charts.intensityWiring?.worshipLevel?.['4']) {
    errs.push('intensityWiring needs shoutLevel/worshipLevel 1–4');
  }
  if (charts.intensityWiring?.shoutLevel?.['5'] || charts.intensityWiring?.worshipLevel?.['5']) {
    errs.push('intensityWiring must stay on 1–4 (no fifth detent)');
  }
  const hooks = charts.hookChords?.byKey || {};
  for (const k of MAJOR_CHART_KEYS) if (!hooks[k]?.length) errs.push('hookChords missing key ' + k);
  const walks = charts.bassWalks?.walks || [];
  for (const id of ['chrom-to-5', 'chrom-to-4', 'octave-pops', 'ghost-shout']) {
    const w = walks.find((x) => x.id === id);
    if (!w) errs.push('missing bass walk ' + id);
    else for (const k of MAJOR_CHART_KEYS) if (!w.exampleMidi?.[k]?.length) errs.push(`bass walk ${id} missing ${k}`);
  }
  const cues = charts.organRunCues || [];
  const minById: Record<string, number> = { 'talk-stab': 2, 'mixo-down': 3, 'gliss-up': 3, 'blues-fill': 4 };
  for (const [id, min] of Object.entries(minById)) {
    const cue = cues.find((c) => c.id === id);
    if (!cue) errs.push('missing organ run cue ' + id);
    else if (cue.minLevel !== min) errs.push(`organ cue ${id} minLevel ${cue.minLevel} want ${min}`);
  }
  return errs;
}

/** v0.3.4 chart source: shout reference transcription (chord-maps/lawrence/progressions.json). */
export const REFERENCE_PROGRESSION_IDS = [
  'lw-shout-cadence', 'lw-shout-cadence-vi7', 'lw-aug-lick', 'lw-turnaround-lift', 'lw-half-step-lift',
  'lw-walkup-low', 'lw-two-chromatic-low', 'lw-lift-shout', 'lw-lift-shout-ext', 'lw-lift-tag',
];
export const CHECK_BY_EAR_IDS = ['lw-walkup-low', 'lw-two-chromatic-low'];
const REFERENCE_CHART_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function assertReferenceChartsShape(charts: PulpitChartsFile): string[] {
  const errs: string[] = [];
  const progs = charts.progressions || [];
  if (charts.source !== 'reference-transcription') errs.push('source should be reference-transcription, got ' + charts.source);
  if (!charts.sourceLabel || !/reference transcription/i.test(charts.sourceLabel)) errs.push('sourceLabel must say "reference transcription"');
  if (progs.length !== REFERENCE_PROGRESSION_IDS.length) errs.push(`expected ${REFERENCE_PROGRESSION_IDS.length} progressions, got ${progs.length}`);
  for (const id of REFERENCE_PROGRESSION_IDS) if (!progs.find((p) => p.id === id)) errs.push('missing progression ' + id);
  for (const p of progs) {
    for (const k of [...REFERENCE_CHART_KEYS, 'F#']) {
      const c = p.charts?.[k];
      if (!c || c.length !== p.tokens.length) { errs.push(`${p.id} chart ${k} missing/short`); continue; }
      for (const s of c) {
        if (!s.notesMidi?.length || s.bassMidi < 28 || s.bassMidi > 39) errs.push(`${p.id} ${k} ${s.token} bad voicing`);
      }
    }
    if (!!p.checkByEar !== CHECK_BY_EAR_IDS.includes(p.id)) errs.push(`${p.id} checkByEar flag wrong`);
  }
  return errs;
}
