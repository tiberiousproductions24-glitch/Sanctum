// Sanctum Shout Band player — schedules the "Finish Strong Praise" arrangement on Sanctum's sample
// engine using REAL recorded instruments (content/shout-band/samples, rendered from FluidR3_GM's
// recorded piano / B3 organ / finger bass / brass / trumpet / guitar / acoustic kit). No oscillators.
import type { Engine } from '../audio/engine';
import { FINISH_STRONG, SHOUT_KEYS, type ShoutKey, type Section, chordSymbol, keyIndex, sectionById } from './arrangement';
import { renderBar, barSeconds, type BandEvent, type Inst, type Part, PARTS } from './arranger';

export const SAMPLES_URL = './content/shout-band/samples.json';
const SAMPLE_DIR = './content/shout-band/samples/';

interface SampleManifest {
  source: string; synthesized: boolean; sampleRate: number;
  instruments: Record<string, { program: number; notes: number[]; layers: { velocity: number; ids: string[] }[] }>;
  drums: Record<string, { gmKey: number; soft: string; hard: string }>;
}
export interface ShoutBandState {
  playing: boolean; loaded: boolean; loading: boolean; progress: number; error: string | null;
  key: ShoutKey; bpm: number; auto: boolean; humanize: number;
  mutes: Record<Part, boolean>;
  sectionId: string; barIndex: number; rep: number; queued: string | null; ending: boolean;
  nowSection: string; nowBar: number; nowChord: string;
}
const STORE = 'sanctum.shoutband.v1';

/** Pick the nearest recorded note and the playback rate that lands it on pitch (max ±1.5 semitones). */
export function pickSample(m: SampleManifest, inst: string, note: number, vel: number): { id: string; rate: number } | null {
  const I = m.instruments[inst]; if (!I) return null;
  let bi = 0; for (let i = 1; i < I.notes.length; i++) if (Math.abs(I.notes[i] - note) < Math.abs(I.notes[bi] - note)) bi = i;
  const layer = I.layers.length > 1 && vel >= 0.62 ? I.layers[I.layers.length - 1] : I.layers[0];
  return { id: layer.ids[bi], rate: Math.pow(2, (note - I.notes[bi]) / 12) };
}

export class ShoutBand {
  state: ShoutBandState;
  manifest: SampleManifest | null = null;
  onChange?: () => void;
  private timer: number | null = null;
  private nextBarTime = 0;
  private orderPos = 0;
  private prevVoicing: number[] | null = null;
  private seed = (Math.random() * 2 ** 31) | 0;
  private noteN = 0;
  private timeline: { t: number; section: string; bar: number; chords: { t: number; name: string }[] }[] = [];

  private engine: Engine;
  constructor(engine: Engine) {
    this.engine = engine;
    const saved = this.load();
    this.state = {
      playing: false, loaded: false, loading: false, progress: 0, error: null,
      key: saved?.key ?? FINISH_STRONG.referenceKey, bpm: saved?.bpm ?? FINISH_STRONG.bpm,
      auto: saved?.auto ?? true, humanize: saved?.humanize ?? 1,
      mutes: { drums: false, bass: false, organ: false, piano: false, horns: false, guitar: false, ...(saved?.mutes || {}) },
      sectionId: 'intro', barIndex: 0, rep: 0, queued: null, ending: false,
      nowSection: 'intro', nowBar: 0, nowChord: '—',
    };
  }
  private load(): Partial<ShoutBandState> | null { try { const r = localStorage.getItem(STORE); return r ? JSON.parse(r) : null; } catch { return null; } }
  private save() { const s = this.state; try { localStorage.setItem(STORE, JSON.stringify({ key: s.key, bpm: s.bpm, auto: s.auto, humanize: s.humanize, mutes: s.mutes })); } catch {} }
  private emit() { this.onChange?.(); }

  /** Fetch + decode every recorded one-shot into the engine (idempotent). */
  async ensureLoaded(): Promise<void> {
    if (this.state.loaded || this.state.loading) return;
    this.state.loading = true; this.state.error = null; this.emit();
    try {
      const r = await fetch(SAMPLES_URL, { cache: 'no-cache' }); if (!r.ok) throw new Error('samples.json ' + r.status);
      const m = (await r.json()) as SampleManifest; this.manifest = m;
      const ids = new Set<string>();
      for (const I of Object.values(m.instruments)) for (const l of I.layers) l.ids.forEach((id) => ids.add(id));
      for (const d of Object.values(m.drums)) { ids.add(d.soft); ids.add(d.hard); }
      const list = [...ids]; let done = 0;
      const one = async (id: string) => {
        if (this.engine.has('sb:' + id)) { done++; return; }
        let buf: ArrayBuffer | null = null;
        for (const ext of ['ogg', 'mp3']) {
          try { const res = await fetch(SAMPLE_DIR + id + '.' + ext); if (!res.ok) continue; buf = await res.arrayBuffer(); const ch = await this.engine.decode(buf); this.engine.register('sb:' + id, ch, this.engine.sampleRate); buf = null; done++; this.state.progress = done / list.length; return; } catch { /* try next format */ }
        }
        throw new Error('could not load ' + id);
      };
      for (let i = 0; i < list.length; i += 8) { await Promise.all(list.slice(i, i + 8).map(one)); this.emit(); }
      this.state.loaded = true;
    } catch (e) { this.state.error = (e as Error).message; throw e; }
    finally { this.state.loading = false; this.emit(); }
  }

  section(): Section { return sectionById(this.state.sectionId) ?? FINISH_STRONG.sections[0]; }

  async play() {
    if (this.state.playing) return;
    await this.engine.resume();
    await this.ensureLoaded();
    const s = this.state;
    s.playing = true; s.ending = false; s.barIndex = 0; s.rep = 0; this.prevVoicing = null; this.timeline = [];
    if (s.auto) { s.sectionId = FINISH_STRONG.liveOrder[0]; this.orderPos = 1; }
    this.nextBarTime = this.engine.now + 0.15;
    this.tick();
    this.timer = setInterval(() => this.tick(), 25) as unknown as number;
    this.emit();
  }
  stop() {
    if (this.timer != null) clearInterval(this.timer); this.timer = null;
    if (this.state.playing) this.engine.stopAll();
    this.state.playing = false; this.state.queued = null; this.state.ending = false; this.emit();
  }
  /** Queue a section for the end of the current phrase (live-band style). */
  queue(id: string) { if (!sectionById(id)) return; if (!this.state.playing) { this.state.sectionId = id; this.state.barIndex = 0; this.state.rep = 0; } else this.state.queued = id; this.emit(); }
  end() { this.queue('ending'); this.state.ending = true; this.emit(); }
  setKey(k: ShoutKey) { if (keyIndex(k) < 0) return; this.state.key = k; this.prevVoicing = null; this.save(); this.emit(); }   // applies on the next bar
  setBpm(b: number) { this.state.bpm = Math.max(FINISH_STRONG.bpmRange[0] - 20, Math.min(FINISH_STRONG.bpmRange[1] + 15, b)); this.save(); this.emit(); }
  setAuto(v: boolean) { this.state.auto = v; this.save(); this.emit(); }
  setHumanize(v: number) { this.state.humanize = Math.max(0, Math.min(1, v)); this.save(); }
  toggleMute(p: Part) { this.state.mutes[p] = !this.state.mutes[p]; this.save(); this.emit(); }

  private upcoming(): { id: string; rep: number } {
    const s = this.state;
    if (s.sectionId === 'ending') return { id: '__stop', rep: 0 };
    if (s.queued) return { id: s.queued, rep: s.queued === s.sectionId ? s.rep + 1 : 0 };
    if (s.auto) { const id = FINISH_STRONG.liveOrder[this.orderPos % FINISH_STRONG.liveOrder.length]; return { id, rep: id === s.sectionId ? s.rep + 1 : 0 }; }
    return { id: s.sectionId, rep: s.rep + 1 };
  }

  private tick() {
    if (!this.state.playing) return;
    const now = this.engine.now;
    while (this.state.playing && this.nextBarTime < now + 0.3) this.scheduleBar();
    // display: which bar/chord is sounding now
    let cur = null; for (const b of this.timeline) if (b.t <= now) cur = b;
    if (cur) {
      let name = cur.chords[0].name; for (const c of cur.chords) if (c.t <= now) name = c.name;
      if (cur.section !== this.state.nowSection || cur.bar !== this.state.nowBar || name !== this.state.nowChord) {
        this.state.nowSection = cur.section; this.state.nowBar = cur.bar; this.state.nowChord = name; this.emit();
      }
    }
    this.timeline = this.timeline.filter((b) => b.t > now - 8);
  }

  private scheduleBar() {
    const s = this.state; const sec = this.section();
    const last = s.barIndex === sec.bars.length - 1;
    const up = last ? this.upcoming() : null;
    const nextSec = up && up.id !== '__stop' ? sectionById(up.id) : sec;
    const nextBar = last ? (nextSec && up?.id !== '__stop' ? nextSec.bars[0] : null) : sec.bars[s.barIndex + 1];
    const { events, voicing } = renderBar({
      section: sec, barIndex: s.barIndex, rep: s.rep, key: s.key, bpm: s.bpm, swing: FINISH_STRONG.swing, seed: this.seed,
      nextSectionId: up ? (up.id === '__stop' ? null : up.id) : sec.id, nextBar, prevVoicing: this.prevVoicing,
      mutes: s.mutes, humanize: s.humanize,
    });
    this.prevVoicing = voicing;
    const t0 = this.nextBarTime;
    for (const e of events) this.trigger(e, t0);
    const beat = 60 / s.bpm; let b = 0;
    this.timeline.push({ t: t0, section: sec.id, bar: s.barIndex, chords: sec.bars[s.barIndex].chords.map((c) => { const r = { t: t0 + b * beat, name: chordSymbol(c, s.key) }; b += c.beats; return r; }) });
    this.nextBarTime = t0 + barSeconds(s.bpm);
    if (!last) { s.barIndex++; return; }
    if (up!.id === '__stop') { const endAt = this.nextBarTime + 3.5; setTimeout(() => { if (this.state.sectionId === 'ending') this.stop(); }, Math.max(0, (endAt - this.engine.now) * 1000)); this.nextBarTime = Infinity; return; }
    if (s.queued) s.queued = null; else if (s.auto) this.orderPos++;
    s.sectionId = up!.id; s.rep = up!.rep; s.barIndex = 0;
    this.emit();
  }

  private trigger(e: BandEvent, t0: number) {
    const m = this.manifest; if (!m) return;
    let id: string, rate = 1;
    if (e.inst === 'drums') {
      const d = m.drums[e.drum!]; if (!d) return; id = e.vel < 0.6 ? d.soft : d.hard;
    } else {
      const p = pickSample(m, e.inst, e.note, e.vel); if (!p) return; id = p.id; rate = p.rate;
    }
    const key = 'sb' + (this.noteN++ % 100000);
    const gain = ({ drums: 0.9, bass: 1.0, organ: 0.55, organp: 0.5, piano: 0.62, brass: 0.6, tpt: 0.62, gtr: 0.45 } as Record<Inst, number>)[e.inst];
    const pan = ({ drums: 0, bass: 0, organ: -0.25, organp: -0.25, piano: 0.28, brass: 0.18, tpt: 0.1, gtr: -0.4 } as Record<Inst, number>)[e.inst];
    const choke = e.drum === 'hhc' || e.drum === 'hhp' || e.drum === 'hho' ? 'sb-hh' : undefined; // closed hat chokes the open hat
    this.engine.trigger({ at: t0 + e.t, id: 'sb:' + id, vel: e.vel, gain, pan, rate, key, choke });
    this.engine.stop({ key, at: t0 + e.t + e.dur });
  }
}

export { SHOUT_KEYS, PARTS };
