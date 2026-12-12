// Export the Shout Band "Finish Strong Praise" chart (all 12 keys) to content/shout-band/finish-strong-praise.json.
//   node --import ./scripts/ts-ext-resolve.mjs scripts/shoutband-export.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINISH_STRONG, SHOUT_KEYS, chordSymbol, bassMidi, noteName, keyIndex } from '../src/shoutband/arrangement.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'content/shout-band/finish-strong-praise.json');
export function buildChart() {
  const keys = {};
  for (const k of SHOUT_KEYS) {
    keys[k] = FINISH_STRONG.sections.map((s) => ({
      id: s.id,
      bars: s.bars.map((b) => ({
        chords: b.chords.map((c) => ({ token: c.token, symbol: chordSymbol(c, k), beats: c.beats })),
        bass: b.bass.map((r) => (r == null ? null : noteName(keyIndex(k) + r, k) + Math.floor(bassMidi(r, k) / 12 - 1))),
        ...(b.lick ? { lick: b.lick } : {}), ...(b.stops ? { stops: b.stops } : {}),
      })),
    }));
  }
  return {
    version: 1, id: FINISH_STRONG.id, title: FINISH_STRONG.title, reference: FINISH_STRONG.reference,
    referenceKey: FINISH_STRONG.referenceKey, bpm: FINISH_STRONG.bpm, bpmRange: FINISH_STRONG.bpmRange, swing: FINISH_STRONG.swing, timeSig: FINISH_STRONG.timeSig,
    instruments: 'Real recorded samples (FluidR3 GM, MIT): acoustic grand piano, B3 drawbar + percussive organ, finger bass, brass section, trumpet, clean rhythm guitar, acoustic drum kit. No oscillator synthesis.',
    sections: FINISH_STRONG.sections.map((s) => ({ id: s.id, name: s.name, short: s.short, feel: s.feel, heardAt: s.heardAt, confidence: s.confidence, roman: s.bars.map((b) => b.chords.map((c) => c.token).join(' ')) })),
    liveOrder: FINISH_STRONG.liveOrder,
    keys,
  };
}
const json = JSON.stringify(buildChart(), null, 1) + '\n';
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (cur !== json) { console.error('finish-strong-praise.json is stale — run npm run shoutband:export'); process.exit(1); }
  console.log('finish-strong-praise.json up to date');
} else { fs.writeFileSync(out, json); console.log('wrote', path.relative(root, out), json.length, 'bytes'); }
