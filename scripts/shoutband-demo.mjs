// Offline demo of the Shout Band through the SAME arranger the app uses, played by the same recorded
// FluidR3 GM instruments (fluidsynth). Writes MIDI + MP3.
//   node --import ./scripts/ts-ext-resolve.mjs scripts/shoutband-demo.mjs [outDir] [--key Bb] [--tour]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FINISH_STRONG, SHOUT_KEYS, sectionById } from '../src/shoutband/arrangement.ts';
import { renderBar, barSeconds } from '../src/shoutband/arranger.ts';

const args = process.argv.slice(2);
const outDir = args.find((a) => !a.startsWith('--') && !SHOUT_KEYS.includes(a)) || 'release';
const key = args.includes('--key') ? args[args.indexOf('--key') + 1] : 'Bb';
const tour = args.includes('--tour');
const SF2 = process.env.SF2 || '/usr/share/sounds/sf2/FluidR3_GM.sf2';
const PROG = { piano: [0, 0], organ: [1, 16], organp: [2, 17], bass: [3, 33], brass: [4, 61], tpt: [5, 56], gtr: [6, 27] };
const VOL = { piano: 92, organ: 78, organp: 74, bass: 118, brass: 88, tpt: 90, gtr: 64, drums: 112 };
const PAN = { piano: 84, organ: 46, organp: 46, bass: 64, brass: 76, tpt: 70, gtr: 36, drums: 64 };
const GM = { kick: 36, snare: 38, stick: 37, hhc: 42, hhp: 44, hho: 46, crash: 49, crash2: 57, ride: 51, bell: 53, tamb: 54, clap: 39, tom1: 41, tom2: 45, tom3: 48, tom4: 50 };

// running order: live set (or one shout phrase per key for the 12-key tour), then the ending
const plan = [];
if (tour) { plan.push({ id: 'intro', key: 'C', rep: 0 }); for (const k of SHOUT_KEYS) plan.push({ id: 'shout', key: k, rep: 1 }); plan.push({ id: 'ending', key: 'B', rep: 0 }); }
else { const reps = {}; let prev = null; for (const id of FINISH_STRONG.liveOrder) { const rep = id === prev ? (reps[id] ?? 0) + 1 : 0; reps[id] = rep; prev = id; plan.push({ id, key, rep }); } plan.push({ id: 'ending', key, rep: 0 }); }

const notes = []; let t0 = 0.3; let pv = null; const bpm = FINISH_STRONG.bpm;
plan.forEach((p, pi) => {
  const s = sectionById(p.id); const next = plan[pi + 1];
  s.bars.forEach((b, i) => {
    const nextBar = i < 3 ? s.bars[i + 1] : next ? sectionById(next.id).bars[0] : null;
    const { events, voicing } = renderBar({ section: s, barIndex: i, rep: p.rep, key: p.key, bpm, swing: FINISH_STRONG.swing, seed: 2026 + pi, nextSectionId: i === 3 ? (next?.id ?? null) : s.id, nextBar, prevVoicing: pv });
    pv = voicing;
    for (const e of events) notes.push({ ...e, t: t0 + e.t });
    t0 += barSeconds(bpm);
  });
});

// --- tiny MIDI writer (format 0, 960 ticks per second) ---
const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const msgs = [];
for (const [inst, [ch, prog]] of Object.entries(PROG)) { msgs.push([0, [0xc0 | ch, prog]], [0, [0xb0 | ch, 7, VOL[inst]]], [0, [0xb0 | ch, 10, PAN[inst]]], [0, [0xb0 | ch, 91, 40]]); }
msgs.push([0, [0xb9, 7, VOL.drums]], [0, [0xb9, 91, 30]]);
for (const n of notes) {
  const ch = n.inst === 'drums' ? 9 : PROG[n.inst][0]; const key = n.inst === 'drums' ? GM[n.drum] : n.note;
  const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
  msgs.push([Math.round(n.t * 960), [0x90 | ch, key, vel]], [Math.round((n.t + n.dur) * 960), [0x80 | ch, key, 0]]);
}
msgs.sort((a, b) => a[0] - b[0] || (a[1][0] & 0xf0) - (b[1][0] & 0xf0));
const trk = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20]; let last = 0;
for (const [tick, m] of msgs) { trk.push(...vlq(tick - last), ...m); last = tick; }
trk.push(...vlq(960 * 4), 0xff, 0x2f, 0x00);
const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
const len = trk.length; const mid = Buffer.from([...hdr, 0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...trk]);
fs.mkdirSync(outDir, { recursive: true });
const base = path.join(outDir, tour ? 'finish-strong-shout-band-12-key-tour' : 'finish-strong-shout-band-' + key);
fs.writeFileSync(base + '.mid', mid);
execFileSync('fluidsynth', ['-ni', '-q', '-g', '0.55', '-r', '44100', '-F', base + '.wav', '-o', 'synth.reverb.room-size=0.5', '-o', 'synth.reverb.level=0.35', SF2, base + '.mid']);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', base + '.wav', '-af', 'loudnorm=I=-14:TP=-1.2', '-b:a', '192k', base + '.mp3']);
fs.unlinkSync(base + '.wav');
console.log('wrote', base + '.mp3', notes.length, 'notes', t0.toFixed(1) + 's');
