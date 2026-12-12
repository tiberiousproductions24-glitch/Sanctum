// Shout Band tests: chart integrity, 12-key transposition, real-sample coverage, arranger behaviour.
//   node --import ./scripts/ts-ext-resolve.mjs scripts/shoutband-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINISH_STRONG, SHOUT_KEYS, chordSymbol, bassMidi, voiceChord, keyIndex, mod12, QUALITY_TONES, chartForKey, sectionById } from '../src/shoutband/arrangement.ts';
import { renderBar, stepTime, PARTS } from '../src/shoutband/arranger.ts';
import { pickSample } from '../src/shoutband/band.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0; const fails = [];
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; fails.push('FAIL ' + name + (info ? ' — ' + info : '')); } };

// --- chart integrity ---
ok('reference key Bb', FINISH_STRONG.referenceKey === 'Bb');
ok('tempo 165', FINISH_STRONG.bpm === 165);
ok('7 sections', FINISH_STRONG.sections.length === 7, String(FINISH_STRONG.sections.length));
for (const s of FINISH_STRONG.sections) {
  ok(s.id + ' has 4 bars', s.bars.length === 4);
  s.bars.forEach((b, i) => {
    ok(s.id + ' bar ' + (i + 1) + ' = 4 beats', b.chords.reduce((a, c) => a + c.beats, 0) === 4);
    ok(s.id + ' bar ' + (i + 1) + ' bass has 8 eighths', b.bass.length === 8);
  });
}
ok('live order sections exist', FINISH_STRONG.liveOrder.every((id) => !!sectionById(id)));
ok('12 keys', SHOUT_KEYS.length === 12);

// --- verbatim reference chart in Bb ---
const bb = Object.fromEntries(chartForKey('Bb').map((s) => [s.id, s.bars]));
ok('Bb shout bar 1 = Eb9', bb.shout[0] === 'Eb9', bb.shout[0]);
ok('Bb shout bar 2 = Eb9 E°7', bb.shout[1] === 'Eb9 E°7', bb.shout[1]);
ok('Bb descent = Eb9 Bb6/9/D | Db°7 Cm9', bb.descent[0] === 'Eb9 Bb6/9/D' && bb.descent[1] === 'Db°7 Cm9', bb.descent.join(' | '));
ok('Bb turnaround = C9 Db°7 | G9 | Gb9 F9 | Bb6/9', bb.turnaround.join(' | ') === 'C9 Db°7 | G9 | Gb9 F9 | Bb6/9', bb.turnaround.join(' | '));
ok('Bb ending bVI–bVII–I', bb.ending[2] === 'Gbmaj7 Ab9' && bb.ending[3] === 'Bb6/9');
const sh = sectionById('shout');
ok('Bb shout bass Eb Eb D Eb', sh.bars[0].bass.slice(0, 4).map((r) => mod12(10 + r)).join() === [3, 3, 2, 3].join());

// --- 12-key transposition: every chord/bass note shifts by exactly the key interval ---
let transOk = true, rangeOk = true, voiceOk = true; let prev = null;
for (const k of SHOUT_KEYS) {
  const t = keyIndex(k);
  for (const s of FINISH_STRONG.sections) for (const b of s.bars) {
    for (const c of b.chords) {
      const v = voiceChord(c, k, prev); prev = v;
      const want = new Set(QUALITY_TONES[c.q].map((x) => mod12(t + c.deg + x)));
      if (!v.every((n) => want.has(mod12(n)))) voiceOk = false;
      if (v.some((n) => n < 48 || n > 80)) rangeOk = false;
      const sym = chordSymbol(c, k); if (!sym || sym.includes('undefined')) transOk = false;
    }
    for (const r of b.bass) if (r != null) { const m = bassMidi(r, k); if (mod12(m) !== mod12(t + r)) transOk = false; if (m < 28 || m > 55) rangeOk = false; }
  }
}
ok('all 12 keys transpose exactly', transOk); ok('voicings use only chord tones', voiceOk); ok('bass + voicings stay in instrument range', rangeOk);
ok('E key bass tonic = E1', bassMidi(0, 'E') === 28); ok('Eb key bass tonic = Eb2', bassMidi(0, 'Eb') === 39);
ok('sharp keys spelled with sharps (A: IV9 = D9, #iv°7 = D#°7)', chartForKey('A').find((s) => s.id === 'shout').bars[1] === 'D9 D#°7');
const json = JSON.parse(fs.readFileSync(path.join(root, 'content/shout-band/finish-strong-praise.json'), 'utf8'));
ok('exported chart has 12 keys', Object.keys(json.keys).length === 12);
ok('exported chart matches source (C shout)', json.keys.C.find((s) => s.id === 'shout').bars[0].chords[0].symbol === 'F9');

// --- real recorded samples: present, non-silent, cover every note the arranger plays ---
const man = JSON.parse(fs.readFileSync(path.join(root, 'content/shout-band/samples.json'), 'utf8'));
ok('samples are recorded, not synthesized', man.synthesized === false && /FluidR3/.test(man.source));
const ids = [...Object.values(man.instruments).flatMap((I) => I.layers.flatMap((l) => l.ids)), ...Object.values(man.drums).flatMap((d) => [d.soft, d.hard])];
ok('sample count >= 150', ids.length >= 150, String(ids.length));
let missing = ids.filter((id) => !fs.existsSync(path.join(root, 'content/shout-band/samples', id + '.ogg')) || !fs.existsSync(path.join(root, 'content/shout-band/samples', id + '.mp3')));
ok('every sample has ogg + mp3', missing.length === 0, missing.slice(0, 5).join());
const small = ids.filter((id) => fs.statSync(path.join(root, 'content/shout-band/samples', id + '.ogg')).size < 2500);
ok('no empty/silent sample files', small.length === 0, small.join());
ok('instruments: piano organ organp bass brass tpt gtr', ['piano', 'organ', 'organp', 'bass', 'brass', 'tpt', 'gtr'].every((i) => man.instruments[i]));

// --- arranger: every key x section x rep renders, all events resolvable to a real sample within ±1.5 st ---
let evCount = 0, unresolved = 0, maxShift = 0, badTime = 0, drumsMissing = 0;
const parts = new Set();
for (const k of SHOUT_KEYS) for (const s of FINISH_STRONG.sections) for (let rep = 0; rep < 2; rep++) {
  let pv = null;
  s.bars.forEach((b, i) => {
    const { events, voicing } = renderBar({ section: s, barIndex: i, rep, key: k, bpm: 165, swing: FINISH_STRONG.swing, seed: 1234, nextSectionId: 'shout', nextBar: s.bars[(i + 1) % 4], prevVoicing: pv });
    pv = voicing;
    for (const e of events) {
      evCount++; parts.add(e.inst);
      if (e.t < 0 || e.t > 4 * 60 / 165 + 0.1) badTime++;
      if (e.inst === 'drums') { if (!man.drums[e.drum]) drumsMissing++; continue; }
      const p = pickSample(man, e.inst, e.note, e.vel);
      if (!p) { unresolved++; continue; }
      maxShift = Math.max(maxShift, Math.abs(12 * Math.log2(p.rate)));
    }
  });
}
ok('arranger renders events in all keys', evCount > 10000, String(evCount));
ok('all pitched events map to a recorded sample', unresolved === 0, String(unresolved));
ok('max repitch <= 1.5 semitones (stays natural)', maxShift <= 1.5 + 1e-9, maxShift.toFixed(2));
ok('all drum hits map to recorded kit pieces', drumsMissing === 0, String(drumsMissing));
ok('events stay inside the bar', badTime === 0, String(badTime));
ok('full band present (drums bass organ piano horns guitar)', ['drums', 'bass', 'organ', 'organp', 'piano', 'brass', 'tpt', 'gtr'].every((p) => parts.has(p)), [...parts].join());

// humanization: live feel moves timing/velocity a little; quantized is exact; deterministic per seed
const s0 = sectionById('peak');
const a = renderBar({ section: s0, barIndex: 0, rep: 1, key: 'Bb', bpm: 165, swing: 0.56, seed: 7 }).events;
const a2 = renderBar({ section: s0, barIndex: 0, rep: 1, key: 'Bb', bpm: 165, swing: 0.56, seed: 7 }).events;
const q = renderBar({ section: s0, barIndex: 0, rep: 1, key: 'Bb', bpm: 165, swing: 0.56, seed: 7, humanize: 0 }).events;
ok('deterministic per seed', JSON.stringify(a) === JSON.stringify(a2));
const kicks = q.filter((e) => e.drum === 'kick').map((e) => e.t.toFixed(4));
ok('quantized peak kick = four on the floor', kicks.join() === [0, 1, 2, 3].map((b) => (b * 60 / 165).toFixed(4)).join(), kicks.join());
const hk = a.filter((e) => e.drum === 'kick');
const dev = hk.map((e, i) => Math.abs(e.t - i * 60 / 165));
ok('humanized timing within ±25 ms', dev.every((d) => d < 0.025), dev.map((d) => (d * 1000).toFixed(1)).join());
ok('humanized timing not robotic (some deviation)', dev.some((d) => d > 0.0005));
ok('swing pushes offbeat 8th late', stepTime(2, 165, 0.56) > stepTime(2, 165, 0.5));
const rA = renderBar({ section: sectionById('shout'), barIndex: 0, rep: 0, key: 'Bb', bpm: 165, swing: 0.56, seed: 3 }).events;
const rB = renderBar({ section: sectionById('shout'), barIndex: 0, rep: 1, key: 'Bb', bpm: 165, swing: 0.56, seed: 3 }).events;
ok('repeats vary (not a static loop)', JSON.stringify(rA.map((e) => [e.inst, e.note, e.drum])) !== JSON.stringify(rB.map((e) => [e.inst, e.note, e.drum])));
ok('horns enter on the shout repeat', !rA.some((e) => e.inst === 'brass') && rB.some((e) => e.inst === 'brass'));
const muted = renderBar({ section: s0, barIndex: 0, rep: 1, key: 'Bb', bpm: 165, swing: 0.56, seed: 7, mutes: { horns: true, guitar: true } }).events;
ok('part mutes work', !muted.some((e) => e.inst === 'brass' || e.inst === 'gtr' || e.inst === 'tpt'));
const brk = renderBar({ section: sectionById('break'), barIndex: 0, rep: 0, key: 'Bb', bpm: 165, swing: 0.56, seed: 3 }).events;
ok('break bar = band stops (hits on 1 and 3 + claps)', brk.filter((e) => e.drum === 'kick').length === 2 && brk.some((e) => e.drum === 'clap'));
ok('PARTS list', PARTS.length === 6);

// --- no synthesis in the Shout Band code path ---
const src = ['arrangement.ts', 'arranger.ts', 'band.ts', 'ui.ts'].map((f) => fs.readFileSync(path.join(root, 'src/shoutband', f), 'utf8')).join('\n');
ok('Shout Band never imports the synth tone generators', !/pulpit\/tones|audio\/synth|createOscillator/.test(src));

for (const f of fails) console.log(f);
console.log('shoutband:test ' + pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' PASS'));
process.exit(fail ? 1 : 0);
