// Sanctum Shout Band screen — "Finish Strong Praise" live acoustic shout band in all 12 keys.
import type { App } from '../app';
import { h, toast, slider } from '../ui/dom';
import { ShoutBand } from './band';
import { FINISH_STRONG, SHOUT_KEYS, chartForKey, sectionById, type ShoutKey } from './arrangement';
import { PARTS, type Part } from './arranger';
import './shoutband.css';

const PART_LABEL: Record<Part, string> = { drums: 'Drums', bass: 'Bass', organ: 'B3 Organ', piano: 'Piano', horns: 'Horns', guitar: 'Guitar' };

export class ShoutBandUI {
  root: HTMLElement | null = null;
  band: ShoutBand;
  private els: Record<string, HTMLElement> = {};

  constructor(private app: App) {
    this.band = new ShoutBand(app.engine);
    this.band.onChange = () => this.refresh();
  }

  async open() {
    if (!this.app.started) await this.app.start();
    this.mount();
    this.band.ensureLoaded().catch((e) => toast('Shout Band: ' + (e as Error).message));
  }
  close() { this.band.stop(); this.root?.remove(); this.root = null; }

  private mount() {
    this.root?.remove();
    const b = this.band, s = b.state;
    const root = h('div', { class: 'shoutband', id: 'sanctum-shoutband', role: 'dialog', 'aria-label': 'Shout Band — Finish Strong Praise' });
    const top = h('header', { class: 'sb-top' },
      h('button', { class: 'sb-back', 'aria-label': 'Back', onclick: () => this.close() }, '←'),
      h('div', { class: 'sb-title' }, h('b', {}, 'SHOUT BAND'), h('span', {}, FINISH_STRONG.title + ' · live acoustic band · all 12 keys')));
    const now = h('div', { class: 'sb-now', 'aria-live': 'polite' }, h('span', { class: 'sb-chord' }, '—'), h('span', { class: 'sb-sec' }, ''));
    const play = h('button', { class: 'sb-play', onclick: () => (b.state.playing ? b.stop() : b.play().catch((e) => toast((e as Error).message))) }, 'PLAY');
    const end = h('button', { class: 'sb-end', onclick: () => { if (b.state.playing) b.end(); } }, 'ENDING');
    const status = h('div', { class: 'sb-status' }, '');

    const keys = h('div', { class: 'sb-keys', role: 'group', 'aria-label': 'Key' });
    for (const k of SHOUT_KEYS) keys.append(h('button', { class: 'sb-key', 'data-key': k, 'aria-label': 'Key ' + k, onclick: () => { b.setKey(k as ShoutKey); this.renderChart(); } }, k));

    const tempo = slider('Tempo', FINISH_STRONG.bpmRange[0] - 20, FINISH_STRONG.bpmRange[1] + 15, 1, s.bpm, (v) => Math.round(v) + ' BPM', (v) => b.setBpm(v));
    const feel = slider('Live feel', 0, 100, 1, Math.round(s.humanize * 100), (v) => (v === 0 ? 'Quantized' : Math.round(v) + '%'), (v) => b.setHumanize(v / 100));

    const secs = h('div', { class: 'sb-secs', role: 'group', 'aria-label': 'Sections' });
    for (const sec of FINISH_STRONG.sections) secs.append(h('button', { class: 'sb-secbtn', 'data-sec': sec.id, title: sec.name + ' (heard ' + sec.heardAt + ')', onclick: () => { b.queue(sec.id); if (sec.id === 'ending') b.end(); } }, sec.short));
    const auto = h('label', { class: 'sb-auto' }, h('input', { type: 'checkbox', checked: s.auto, onchange: (e: Event) => b.setAuto((e.target as HTMLInputElement).checked) }), 'Live band auto-arrange');

    const parts = h('div', { class: 'sb-parts', role: 'group', 'aria-label': 'Band parts' });
    for (const p of PARTS) parts.append(h('button', { class: 'sb-part', 'data-part': p, onclick: () => b.toggleMute(p) }, PART_LABEL[p]));

    const chart = h('div', { class: 'sb-chart' });
    const credit = h('p', { class: 'sb-credit' }, 'Real recorded instruments only — acoustic grand piano, B3 drawbar + percussive organ, finger bass, brass section, trumpet, rhythm guitar and an acoustic drum kit (FluidR3 GM sample set, MIT licence). No oscillator synthesis. Groove: ', String(FINISH_STRONG.bpm), ' BPM reference in ', FINISH_STRONG.referenceKey, ', from ', FINISH_STRONG.reference, '.');

    root.append(top, now, h('div', { class: 'sb-transport' }, play, end, status), h('h3', {}, 'Key'), keys, tempo, feel,
      h('h3', {}, 'Sections'), auto, secs, h('h3', {}, 'Band'), parts, h('h3', {}, 'Chart'), chart, credit);
    document.body.appendChild(root);
    this.root = root;
    this.els = { now, play, status, keys, secs, parts, chart };
    this.els.chart.dataset.key = s.key;
    this.renderChart(); this.refresh();
  }

  private renderChart() {
    const c = this.els.chart; if (!c) return; c.innerHTML = '';
    for (const sec of chartForKey(this.band.state.key)) {
      const meta = sectionById(sec.id)!;
      c.append(h('div', { class: 'sb-row', 'data-sec': sec.id }, h('b', {}, meta.short), h('span', { class: 'sb-bars' }, '| ' + sec.bars.join(' | ') + ' |'),
        meta.confidence === 'check-by-ear' ? h('i', { class: 'sb-cbe' }, 'check by ear') : null));
    }
  }

  refresh() {
    if (!this.root) return;
    const s = this.band.state; const e = this.els;
    if (e.chart && e.chart.dataset.key !== s.key) { e.chart.dataset.key = s.key; this.renderChart(); }
    (e.play as HTMLButtonElement).textContent = s.playing ? 'STOP' : 'PLAY';
    e.play.classList.toggle('on', s.playing);
    e.status.textContent = s.error ? 'Error: ' + s.error : s.loading ? 'Loading live band ' + Math.round(s.progress * 100) + '%' : s.loaded ? (s.queued ? 'Next: ' + (sectionById(s.queued)?.short ?? '') : 'Ready') : '';
    const chordEl = e.now.querySelector('.sb-chord')!, secEl = e.now.querySelector('.sb-sec')!;
    const sec = sectionById(s.playing ? s.nowSection : s.sectionId);
    chordEl.textContent = s.playing ? s.nowChord : s.key;
    secEl.textContent = sec ? sec.name + (s.playing ? ' · bar ' + (s.nowBar + 1) + '/' + sec.bars.length : '') : '';
    e.keys.querySelectorAll<HTMLElement>('.sb-key').forEach((k) => k.classList.toggle('on', k.dataset.key === s.key));
    e.secs.querySelectorAll<HTMLElement>('.sb-secbtn').forEach((k) => { k.classList.toggle('on', s.playing && k.dataset.sec === s.nowSection); k.classList.toggle('queued', k.dataset.sec === s.queued); });
    e.parts.querySelectorAll<HTMLElement>('.sb-part').forEach((k) => k.classList.toggle('off', !!s.mutes[k.dataset.part as Part]));
    e.chart.querySelectorAll<HTMLElement>('.sb-row').forEach((r) => r.classList.toggle('on', s.playing && r.dataset.sec === s.nowSection));
  }
}
