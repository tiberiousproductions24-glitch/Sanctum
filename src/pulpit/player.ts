// Follow Me performance engine: Easy Play, levels, mutes, quantized key change, band modes.
import type { Engine } from '../audio/engine';
import type { Clock } from '../seq/transport';
import { chordIn, parseKey, keyName, shiftKey, KEY_NAMES, type Key, type Chord } from './theory';
import { PROGRESSIONS, FEELS, HOUSE_PRESETS, SHOUT_SETS, type Progression, type Step } from './library';
import { renderChord, drumBar, organRun, bassTone } from './tones';
import type { FollowMeEngine, IntensityCue } from '../followme';
import { FOLLOW_ME_NAME } from '../followme';

export type BandMode = 'full' | 'duo' | 'modern';
export type PulpitLane = 'none' | 'shout' | 'worship';

export interface PulpitState {
  open: boolean;
  key: Key;
  pendingKey: Key | null;       // quantized key change waiting for next beat/bar
  bpm: number;
  band: BandMode;
  progressionId: string;
  stepIndex: number;
  customSteps: Step[] | null;   // pads-view editable sequence (autosaved)
  shoutLevel: number;           // 0 = off, 1..4
  worshipLevel: number;         // 0 = off, 1..4
  drumsMute: boolean;
  musicMute: boolean;
  stageLock: boolean;
  playing: boolean;
  followVoice: boolean;
  /** Follow Me (Preacher Assist) Beat Theory pattern id, or null = library progression. */
  followMePatternId: string | null;
  /** Follow Me intensity 1–4 (matches Shout/Worship; no fifth detent). */
  followMeIntensity: number;
  lastChord: Chord | null;
  cue: string;
  activity: string;
}

const STORE = 'sanctum.pulpit.v1';

export class PulpitPlayer {
  state: PulpitState;
  private chordCache = new Map<string, string>(); // cacheKey -> sample id
  private drumId: string | null = null;
  private drumFeel: string | null = null;
  private sampleN = 0;
  private ready = false;
  onChange?: () => void;
  onKey?: (keyName: string) => void;
  /** Beat Theory Follow Me engine (set by UI/boot once maps load). */
  followMe: FollowMeEngine | null = null;
  lastIntensityCue: IntensityCue | null = null;

  constructor(private engine: Engine, private clock: () => Clock, private projectBpm: () => number, private linkEnabled: () => boolean) {
    this.state = this.load() || {
      open: false, key: parseKey('Ab')!, pendingKey: null, bpm: 72, band: 'full',
      progressionId: 'whoop-14', stepIndex: 0, customSteps: null,
      shoutLevel: 0, worshipLevel: 0, drumsMute: false, musicMute: false,
      stageLock: false, playing: false, followVoice: false,
      followMePatternId: null, followMeIntensity: 3,
      lastChord: null, cue: '', activity: 'Ready',
    };
  }

  private load(): PulpitState | null {
    try {
      const raw = localStorage.getItem(STORE); if (!raw) return null;
      const o = JSON.parse(raw);
      const key = parseKey(o.keyName || 'Ab') || { tonic: 8, mode: 'major' as const };
      return {
        open: false, key, pendingKey: null, bpm: o.bpm || 72, band: o.band === 'duo' || o.band === 'modern' ? o.band : 'full',
        progressionId: o.progressionId || 'whoop-14', stepIndex: 0,
        customSteps: Array.isArray(o.customSteps) ? o.customSteps : null,
        shoutLevel: Math.max(0, Math.min(4, o.shoutLevel | 0)), worshipLevel: Math.max(0, Math.min(4, o.worshipLevel | 0)),
        drumsMute: !!o.drumsMute, musicMute: !!o.musicMute, stageLock: false,
        playing: false, followVoice: false,
        followMePatternId: typeof o.followMePatternId === 'string' ? o.followMePatternId : null,
        followMeIntensity: Math.max(1, Math.min(4, (o.followMeIntensity | 0) || 3)),
        lastChord: null, cue: '', activity: 'Ready',
      };
    } catch { return null; }
  }
  save() {
    const s = this.state;
    try {
      localStorage.setItem(STORE, JSON.stringify({
        keyName: keyName(s.key), bpm: s.bpm, band: s.band, progressionId: s.progressionId,
        customSteps: s.customSteps, shoutLevel: s.shoutLevel, worshipLevel: s.worshipLevel,
        drumsMute: s.drumsMute, musicMute: s.musicMute,
        followMePatternId: s.followMePatternId, followMeIntensity: s.followMeIntensity,
      }));
    } catch {}
  }
  private emit(activity?: string) {
    if (activity) this.state.activity = activity;
    this.onChange?.();
  }

  progression(): Progression {
    return PROGRESSIONS.find((p) => p.id === this.state.progressionId) || PROGRESSIONS[0];
  }
  steps(): Step[] {
    if (this.state.customSteps?.length) return this.state.customSteps;
    if (this.followMe) {
      const kn = keyName(this.state.key);
      const mode = this.state.key.mode;
      const fromMaps = this.followMe.stepsForEasyPlay({
        key: kn,
        mode,
        progressionId: this.state.followMePatternId ? null : this.state.progressionId,
        shoutPatternId: this.state.followMePatternId,
      });
      if (fromMaps.length) return fromMaps as Step[];
    }
    return this.progression().steps;
  }
  setProgression(id: string) {
    this.state.progressionId = id; this.state.stepIndex = 0; this.state.customSteps = null;
    this.state.followMePatternId = null;
    try { this.followMe?.setChartProgression(id); } catch { /* charts may omit id */ }
    const lib = PROGRESSIONS.find((p) => p.id === id);
    const cp = this.followMe?.chartProgression(id);
    if (cp?.bpm) this.state.bpm = cp.bpm;
    else {
      const shout = SHOUT_SETS.find((s) => s.id === id);
      if (shout) this.state.bpm = shout.bpm;
      else if (lib) { const feel = FEELS[lib.feel]; if (feel) this.state.bpm = feel.bpm; }
    }
    const mode = cp?.mode || lib?.mode;
    if (mode && this.state.key.mode !== mode) {
      this.state.key = { tonic: this.state.key.tonic, mode };
      this.onKey?.(keyName(this.state.key));
    }
    if (cp?.defaultKey) {
      const parsed = parseKey(cp.defaultKey);
      if (parsed && !this.state.customSteps) {
        // Keep the musician's current tonic; only adopt minor/major from the chart.
        this.state.key = { tonic: this.state.key.tonic, mode: parsed.mode };
      }
    }
    this.refreshIntensityCue();
    this.save(); this.emit('Loaded ' + (cp?.name || lib?.name || id));
  }
  attachFollowMe(engine: FollowMeEngine | null) {
    this.followMe = engine;
    if (engine) {
      if (!this.state.followMePatternId && engine.listClassicProgressions().some((p) => p.id === this.state.progressionId)) {
        engine.setChartLibrary('classic');
      }
      if (!this.state.followMePatternId && !engine.chartProgression(this.state.progressionId)) {
        const first = engine.firstProgressionId() || 'whoop-14';
        if (first) {
          this.state.progressionId = first; this.state.stepIndex = 0; this.state.customSteps = null;
          const cp = engine.chartProgression(first);
          if (cp?.bpm) this.state.bpm = cp.bpm;
        }
      }
      try {
        if (this.state.followMePatternId) engine.setShoutPattern(this.state.followMePatternId);
        else engine.setChartProgression(this.state.progressionId);
        const cp = this.state.followMePatternId ? null : engine.chartProgression(this.state.progressionId);
        if (cp?.mode && this.state.key.mode !== cp.mode) {
          this.state.key = { tonic: this.state.key.tonic, mode: cp.mode };
          this.onKey?.(keyName(this.state.key));
        }
        engine.setKey(keyName(this.state.key), this.state.key.mode);
      } catch { /* stale id */ }
      this.refreshIntensityCue();
    }
    this.emit(engine ? (FOLLOW_ME_NAME + ' ready') : undefined);
  }
  setFollowMePattern(id: string | null) {
    if (!id) {
      this.state.followMePatternId = null; this.state.stepIndex = 0; this.state.customSteps = null;
      try { this.followMe?.setChartProgression(this.state.progressionId); } catch {}
      this.refreshIntensityCue();
      this.save(); this.emit('Library progression'); return;
    }
    if (!this.followMe) { this.emit(FOLLOW_ME_NAME + ' maps not loaded'); return; }
    const p = this.followMe.setShoutPattern(id);
    this.state.followMePatternId = id;
    this.state.stepIndex = 0; this.state.customSteps = null;
    this.state.bpm = p.defaultBpm || this.state.bpm;
    // Peak shout pattern → nudge shout lane (HANDOFF: stay on 1–4, no 5th detent)
    if (this.state.shoutLevel === 0 && this.state.worshipLevel === 0) this.state.shoutLevel = Math.min(4, Math.max(1, p.intensity - 1));
    this.refreshIntensityCue();
    this.drumFeel = null; this.rebuildDrums();
    this.save(); this.emit(FOLLOW_ME_NAME + ': ' + p.name);
  }
  /** Sync intensityWiring row from current shout/worship levels (scale = level/4). */
  refreshIntensityCue(): IntensityCue | null {
    if (!this.followMe) { this.lastIntensityCue = null; return null; }
    const s = this.state;
    const lane = s.shoutLevel > 0 ? 'shout' : s.worshipLevel > 0 ? 'worship' : 'none';
    const level = lane === 'shout' ? s.shoutLevel : lane === 'worship' ? s.worshipLevel : 0;
    this.lastIntensityCue = this.followMe.intensityCue(lane, level);
    return this.lastIntensityCue;
  }
  setCustomSteps(steps: Step[]) {
    this.state.customSteps = steps.map((s) => ({ ...s }));
    this.state.stepIndex = Math.min(this.state.stepIndex, Math.max(0, steps.length - 1));
    this.save(); this.emit('Sequence saved');
  }

  /** Ensure drum + a few reference samples exist. Call after audio engine is running. */
  ensureSamples() {
    if (this.ready || !this.engine.ctx) return;
    this.rebuildDrums();
    // Warm organ run samples at C
    const sr = this.engine.sampleRate;
    this.engine.register('pulpit.run.up', organRun(sr, 60, 7, 0.5));
    this.engine.register('pulpit.run.down', organRun(sr, 67, -7, 0.5));
    this.engine.register('pulpit.run.slide', organRun(sr, 58, 12, 0.7));
    this.ready = true;
  }

  private rebuildDrums() {
    const s = this.state;
    const intensity = Math.max(s.shoutLevel, s.worshipLevel) / 4;
    const feel = s.band === 'modern' ? 'modern' : s.shoutLevel > 0 ? 'shout' : s.worshipLevel > 0 ? (s.worshipLevel >= 3 ? 'praise' : 'worship') : 'hold';
    const key = `${feel}:${s.bpm}:${intensity.toFixed(2)}`;
    if (this.drumFeel === key && this.drumId) return;
    const id = 'pulpit.drums.' + (++this.sampleN);
    const ch = drumBar(this.engine.sampleRate || 48000, s.bpm, intensity, feel);
    this.engine.register(id, ch);
    // stop old loop, start new if playing
    if (this.drumId) this.engine.stop({ key: 'pulpit-drums' });
    this.drumId = id; this.drumFeel = key;
    if (s.playing && !s.drumsMute) this.startDrumLoop();
  }

  private startDrumLoop() {
    if (!this.drumId || this.state.drumsMute) return;
    const rate = 1; // rendered at current bpm
    this.engine.trigger({ at: 0, id: this.drumId, vel: 0.85, loop: true, choke: 'pulpit-drums', key: 'pulpit-drums', mono: true, rate });
  }

  private chordSample(ch: Chord, hit: boolean, step?: Step): string {
    const s = this.state;
    const level = Math.max(s.shoutLevel, s.worshipLevel);
    const intensity = level / 4;
    const cue = this.lastIntensityCue;
    const density = level > 0 ? cue?.chordDensity : '';
    const cacheKey = `${ch.name}|${s.band}|${hit}|${intensity.toFixed(2)}|${(step?.notesMidi || []).join(',')}|${step?.bassMidi || ''}|${density || ''}`;
    const cached = this.chordCache.get(cacheKey);
    if (cached && this.engine.has(cached)) return cached;
    const id = 'pulpit.ch.' + (++this.sampleN);
    const buf = renderChord(this.engine.sampleRate || 48000, ch, s.band, Math.max(intensity, 0.25), hit, {
      notesMidi: step?.notesMidi,
      bassMidi: step?.bassMidi,
      density: density || undefined,
    });
    this.engine.register(id, buf);
    this.chordCache.set(cacheKey, id);
    // Bound cache size
    if (this.chordCache.size > 64) {
      const first = this.chordCache.keys().next().value!;
      this.chordCache.delete(first);
    }
    return id;
  }

  /** Easy Play: advance one step and sound immediately (never quantized). */
  easyPlay() {
    this.ensureSamples();
    this.applyPendingKeyIfDue(true); // immediate apply on tap if somehow pending and user wants next chord in new key? Keep pending for beat.
    const steps = this.steps();
    if (!steps.length) return;
    const step = steps[this.state.stepIndex % steps.length];
    this.state.stepIndex = (this.state.stepIndex + 1) % steps.length;
    this.fireStep(step, true);
    if (!this.state.playing) this.start();
    this.save();
  }

  /** Fire a stab / hit without advancing. */
  hit() {
    this.ensureSamples();
    const steps = this.steps();
    const step = steps[Math.max(0, this.state.stepIndex - 1)] || steps[0] || { c: 'I', hit: true };
    this.fireStep({ ...step, hit: true }, false);
  }

  fireStep(step: Step, advanceCue: boolean) {
    let ch: Chord;
    try { ch = chordIn(step.c, this.state.key); }
    catch {
      ch = { token: step.c, root: this.state.key.tonic, bass: this.state.key.tonic, intervals: [0, 4, 7], name: step.cue || step.c, degree: 0 };
    }
    if (step.cue) ch = { ...ch, name: step.cue };
    this.state.lastChord = ch;
    if (advanceCue) this.state.cue = step.cue || ch.name;
    if (!this.state.musicMute) {
      const id = this.chordSample(ch, !!step.hit, step);
      this.engine.trigger({ at: 0, id, vel: step.hit ? 1 : 0.9, choke: 'pulpit-music', key: 'pulpit-music', mono: true });
    }
    this.maybeBassWalk(ch, step);
    this.maybeOrganCue(ch, step);
    if (step.run && !this.state.musicMute) {
      const root = 48 + ((ch.root) % 12);
      // pitch-shift pre-rendered C runs via rate
      const rate = Math.pow(2, (root - 60) / 12);
      this.engine.trigger({ at: 0, id: 'pulpit.run.up', vel: 0.85, rate, choke: 'pulpit-run', key: 'pulpit-run' });
    }
    const shout = !this.state.followMePatternId ? this.followMe?.chartProgression(this.state.progressionId) : null;
    const call = shout?.calls?.length ? shout.calls[Math.max(0, this.state.stepIndex - 1) % shout.calls.length] : '';
    this.emit(step.hit ? `Hit ${ch.name}` : (call ? `${ch.name} · ${call}` : ch.name));
  }

  private nextDegree(token?: string): 'IV' | 'V' | '' {
    const t = (token || '').replace(/^~/, '').replace(/!$/, '');
    if (/^(IV|iv|4)/.test(t)) return 'IV';
    if (/^(V|v|5)(?!I|i)/.test(t)) return 'V';
    return '';
  }

  private maybeBassWalk(ch: Chord, step: Step) {
    if (this.state.musicMute || !this.followMe || !this.engine.ctx) return;
    const level = Math.max(this.state.shoutLevel, this.state.worshipLevel);
    if (level < 2) return;
    const steps = this.steps();
    const next = steps[this.state.stepIndex % Math.max(1, steps.length)];
    const deg = this.nextDegree(next?.c);
    let walkId = '';
    if (this.state.shoutLevel >= 4) walkId = 'ghost-shout';
    else if (this.state.shoutLevel >= 3 && deg === 'V') walkId = 'chrom-to-5';
    else if (level >= 2 && deg === 'IV') walkId = 'chrom-to-4';
    else if (this.state.worshipLevel >= 3) walkId = 'octave-pops';
    if (!walkId) return;
    const midi = this.followMe.bassWalk(walkId, keyName(this.state.key));
    if (!midi.length) return;
    const sr = this.engine.sampleRate || 48000;
    midi.forEach((n, i) => {
      const id = `pulpit.walk.${walkId}.${n}`;
      if (!this.engine.has(id)) this.engine.register(id, bassTone(sr, n, 0.28, 0.8));
      this.engine.trigger({ at: this.engine.now + 0.12 * (i + 1), id, vel: 0.55 + level * 0.08, key: `pulpit-walk-${i}` });
    });
  }

  private maybeOrganCue(ch: Chord, step: Step) {
    if (this.state.musicMute || !this.followMe) return;
    const lane = this.state.shoutLevel > 0 ? 'shout' : this.state.worshipLevel > 0 ? 'worship' : 'none';
    const level = lane === 'shout' ? this.state.shoutLevel : lane === 'worship' ? this.state.worshipLevel : 0;
    if (lane === 'none' || level < 2) return;
    const cues = this.followMe.organRunsForLevel(lane === 'worship' ? 'worship' : 'shout', level);
    if (!cues.length && !step.run) return;
    const cue = cues.length ? cues[this.state.stepIndex % cues.length] : null;
    if (!cue && !step.run) return;
    const every = this.lastIntensityCue?.organRunEveryBars;
    if (every && this.state.stepIndex % Math.max(1, every) !== 0 && !step.run) return;
    if (cue?.id === 'talk-stab') {
      const id = this.chordSample(ch, true, step);
      this.engine.trigger({ at: 0, id, vel: 0.85, choke: 'pulpit-talk', key: 'pulpit-talk' });
      return;
    }
    const root = 48 + ((ch.root) % 12);
    const rate = Math.pow(2, (root - 60) / 12);
    const id = cue?.id === 'gliss-up' ? 'pulpit.run.up' : cue?.id === 'mixo-down' ? 'pulpit.run.down' : 'pulpit.run.slide';
    this.engine.trigger({ at: 0, id, vel: 0.7, rate, choke: 'pulpit-run', key: 'pulpit-run' });
  }

  playHook(roleOrToken: string) {
    this.ensureSamples();
    const hooks = this.followMe?.hookChordDetails(keyName(this.state.key)) || [];
    const hit = hooks.find((h) => h.role === roleOrToken || h.token === roleOrToken);
    if (hit) {
      this.fireStep({ c: hit.token, notesMidi: hit.notesMidi, bassMidi: hit.bassMidi, cue: hit.symbol, hit: true }, true);
      return;
    }
    this.triggerToken(roleOrToken, { hit: true });
  }

  applyHousePreset(keyNamePreset: string) {
    const preset = HOUSE_PRESETS.find((p) => p.key === keyNamePreset);
    if (!preset) return;
    const k = parseKey(preset.key);
    if (k) this.setKey(k, 'immediate');
    this.setBpm(preset.bpm);
  }

  /** Trigger a chord token from Voice Follow / external (does not advance Easy Play index unless asked). */
  triggerToken(token: string, opts: { advance?: boolean; hit?: boolean } = {}) {
    const step: Step = { c: token, hit: opts.hit };
    if (opts.advance) {
      const steps = this.steps();
      this.state.stepIndex = (this.state.stepIndex + 1) % Math.max(1, steps.length);
    }
    this.fireStep(step, true);
    if (!this.state.playing) this.start();
  }

  start() {
    this.ensureSamples();
    this.state.playing = true;
    this.rebuildDrums();
    this.startDrumLoop();
    this.emit('Playing');
  }

  stop(fade = false) {
    this.state.playing = false;
    if (fade) {
      // soft stop: choke groups with a short delay — engine fade is ~3ms; trigger quiet silence by stopping
      const t = this.engine.now + 0.01;
      this.engine.stop({ key: 'pulpit-music', at: t });
      this.engine.stop({ key: 'pulpit-drums', at: t });
      this.engine.stop({ key: 'pulpit-run', at: t });
    } else {
      this.engine.stop({ key: 'pulpit-music' });
      this.engine.stop({ key: 'pulpit-drums' });
      this.engine.stop({ key: 'pulpit-run' });
    }
    this.emit(fade ? 'Fade out' : 'Stopped');
  }

  setKey(k: Key, quantize: 'immediate' | 'beat' | 'bar' = 'beat') {
    if (quantize === 'immediate' || !this.state.playing) {
      this.state.key = k; this.state.pendingKey = null;
      try { this.followMe?.setKey(keyName(k), k.mode); } catch {}
      this.onKey?.(keyName(k));
      this.save(); this.emit('Key ' + keyName(k)); return;
    }
    this.state.pendingKey = k; this.emit('Key → ' + keyName(k) + ' (next ' + quantize + ')');
    this.armKeyChange(quantize);
  }
  private keyTimer: number | undefined;
  private armKeyChange(q: 'beat' | 'bar') {
    clearTimeout(this.keyTimer);
    const clock = this.clock();
    const now = this.engine.now;
    const beat = clock.beatAt(now);
    const target = q === 'bar' ? Math.ceil(beat / 4) * 4 : Math.ceil(beat);
    const wait = Math.max(0.02, clock.timeAt(target) - now);
    this.keyTimer = window.setTimeout(() => this.applyPendingKeyIfDue(false), wait * 1000 + 5);
  }
  applyPendingKeyIfDue(_force: boolean) {
    if (!this.state.pendingKey) return;
    this.state.key = this.state.pendingKey; this.state.pendingKey = null;
    try { this.followMe?.setKey(keyName(this.state.key), this.state.key.mode); } catch {}
    this.onKey?.(keyName(this.state.key));
    this.save();
    this.emit('Key ' + keyName(this.state.key));
  }
  /** Poll from rAF — applies pending key when beat crosses. */
  tick() {
    if (!this.state.pendingKey || !this.state.playing) return;
    const clock = this.clock();
    const beat = clock.beatAt(this.engine.now);
    // Apply when within 30ms after an integer beat
    const frac = beat - Math.floor(beat);
    if (frac < 0.05 || frac > 0.98) this.applyPendingKeyIfDue(false);
  }

  setBpm(bpm: number) {
    bpm = Math.max(40, Math.min(200, bpm));
    this.state.bpm = bpm;
    this.drumFeel = null; this.rebuildDrums();
    this.save(); this.emit(`${bpm.toFixed(0)} BPM`);
  }
  setBand(b: BandMode) {
    const was = this.state.band; this.state.band = b;
    if ((was === 'modern') !== (b === 'modern') && this.ready) { this.drumFeel = null; this.rebuildDrums(); }
    this.save(); this.emit(b === 'full' ? 'Full Band' : b === 'modern' ? 'Modern (808 + trap groove)' : 'Organ + Drums');
  }
  setShout(level: number) {
    level = Math.max(0, Math.min(4, level | 0));
    this.state.shoutLevel = level;
    if (level > 0) this.state.worshipLevel = 0;
    const cue = this.refreshIntensityCue();
    this.drumFeel = null; this.rebuildDrums();
    this.save(); this.emit(level ? `Shout ${level}` + (cue?.name ? ` · ${cue.name}` : '') : 'Shout off');
  }
  setWorship(level: number) {
    level = Math.max(0, Math.min(4, level | 0));
    this.state.worshipLevel = level;
    if (level > 0) this.state.shoutLevel = 0;
    const cue = this.refreshIntensityCue();
    this.drumFeel = null; this.rebuildDrums();
    this.save(); this.emit(level ? `Worship ${level}` + (cue?.name ? ` · ${cue.name}` : '') : 'Worship off');
  }
  setDrumsMute(m: boolean) {
    this.state.drumsMute = m;
    if (m) this.engine.stop({ key: 'pulpit-drums' });
    else if (this.state.playing) this.startDrumLoop();
    this.save(); this.emit(m ? 'Drums muted' : 'Drums on');
  }
  setMusicMute(m: boolean) {
    this.state.musicMute = m;
    if (m) this.engine.stop({ key: 'pulpit-music' });
    this.save(); this.emit(m ? 'Music muted' : 'Music on');
  }
  setStageLock(on: boolean) { this.state.stageLock = on; this.emit(on ? 'Stage Mode locked' : 'Stage Mode off'); }
  setFollowVoice(on: boolean) { this.state.followVoice = on; this.emit(on ? 'Follow Voice on' : 'Follow Voice off'); }

  syncFromProject() {
    // Follow project tempo when Link is on (Pulpit tempo tracks the session)
    if (this.linkEnabled()) {
      const bpm = this.projectBpm();
      if (Math.abs(bpm - this.state.bpm) > 0.05) this.setBpm(bpm);
    }
  }

  allKeys() { return KEY_NAMES; }
}

export { keyName, parseKey, shiftKey, KEY_NAMES, HOUSE_PRESETS };
