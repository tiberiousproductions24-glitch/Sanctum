// Gospel service banks: live MIDI organ/bass in all 12 keys, Bank E shout kit with
// real recorded kick/snare, and the default A–H assignment of the 9 shipped soundbanks.
import { chordIn, parseKey, keyName, KEY_NAMES, bassNote, voice, type Key } from '../pulpit/theory';
import { organNote, bassTone, organRun } from '../pulpit/tones';
import type { Credit, SoundBank, SoundDef } from './kits';

const LIVE: Credit = {
  author: 'Tiberious Productions / Sanctum',
  license: 'Original work — live MIDI synthesis, no sampled stems',
  source: 'src/audio/service-banks.ts',
};
const KIT: Credit = {
  author: 'FluidR3_GM (Frank Wen) drum kit, rendered for Sanctum Shout Band',
  license: 'MIT',
  source: 'content/shout-band/samples',
  note: 'Real recorded acoustic kick and snare already shipped with Sanctum.',
};

const live = (id: string, name: string, short: string, gen: string, params: Record<string, number | string> = {}): SoundDef =>
  ({ id, name, short, kind: 'oneshot', gen, params, credit: LIVE });

const ORGAN_PADS: Array<[string, string, string]> = [
  ['I7', 'I7', 'I7'],
  ['IV7', 'IV7', 'IV7'],
  ['V7', 'V7', 'V7'],
  ['bVII7', 'bVII7', 'bVII'],
  ['I9', 'I9', 'I9'],
  ['IV9', 'IV9', 'IV9'],
  ['V13', 'V13', 'V13'],
  ['IVmaj7', 'IVmaj7', 'IVmaj7'],
  ['I7', 'Talk stab', 'TALK'],
  ['#ivdim7', '#iv°7', '#IVdim'],
  ['I/5', 'I/5', 'I/5'],
  ['run-down', 'Mixo down', 'RUN DN'],
  ['run-up', 'Gliss up', 'RUN UP'],
  ['blues', 'Blues fill', 'BLUES'],
  ['Imaj9', 'Pad Imaj9', 'PAD'],
  ['V7sus', 'V7sus', 'V7SUS'],
];

const BASS_PADS: Array<[string, string, string]> = [
  ['root', 'Root', 'ROOT'],
  ['fifth', 'Fifth', 'FIFTH'],
  ['octave', 'Octave pop', 'OCT'],
  ['chrom-to-5-0', 'Walk to 5 · 1', 'W5-1'],
  ['chrom-to-5-1', 'Walk to 5 · 2', 'W5-2'],
  ['chrom-to-5-2', 'Walk to 5 · 3', 'W5-3'],
  ['chrom-to-5-3', 'Walk to 5 · 4', 'W5-4'],
  ['chrom-to-4-0', 'Walk to 4 · 1', 'W4-1'],
  ['chrom-to-4-1', 'Walk to 4 · 2', 'W4-2'],
  ['chrom-to-4-2', 'Walk to 4 · 3', 'W4-3'],
  ['chrom-to-4-3', 'Walk to 4 · 4', 'W4-4'],
  ['ghost', 'Ghost shout', 'GHOST'],
  ['I', 'Bass I', 'BASS I'],
  ['IV', 'Bass IV', 'BASS IV'],
  ['V', 'Bass V', 'BASS V'],
  ['bVII', 'Bass bVII', 'BASS b7'],
];

export const LIVE_ORGAN: SoundBank = {
  id: 'live.organ',
  name: 'Follow Me Organ (live MIDI)',
  status: 'ready',
  description: 'Organ chords and runs synthesized in all 12 keys. Follows the session key. Not the G/C/D/A sampled stems.',
  sounds: ORGAN_PADS.map(([token, name, short], i) => live(`live.organ.${i + 1}`, name, short, token.startsWith('run') || token === 'blues' ? 'live-run' : 'live-organ', { token })),
  group: 'service',
};

export const LIVE_BASS: SoundBank = {
  id: 'live.bass',
  name: 'Follow Me Bass (live MIDI)',
  status: 'ready',
  description: 'Bass roots, fifths, octave pops, and chromatic walks synthesized in all 12 keys.',
  sounds: BASS_PADS.map(([token, name, short], i) => live(`live.bass.${i + 1}`, name, short, 'live-bass', { token })),
  group: 'service',
};

/** Gospel-first default map. Bank H holds two of the nine shipped soundbanks (Drill Sanctuary + Stage FX Modern). */
export const DEFAULT_PAD_BANKS = [
  'live.organ',
  'live.bass',
  'ext.shout-guitar',
  'ext.neo-soul-sunday',
  'shout.kit',
  'ext.amapiano-praise',
  'ext.trap-sanctuary',
  'combo.drill-fx',
] as const;

export const BANK_MAP_DOC = [
  { bank: 'A', banks: ['Follow Me Organ (live MIDI)'], note: 'Gospel organ in all 12 keys' },
  { bank: 'B', banks: ['Follow Me Bass (live MIDI)'], note: 'Gospel bass walks in all 12 keys' },
  { bank: 'C', banks: ['Shout Guitar'], note: 'Shipped shout guitar' },
  { bank: 'D', banks: ['Neo-Soul Sunday'], note: 'Gospel-usable worship keys and organ stabs' },
  { bank: 'E', banks: ['Shout Kit'], note: 'Real recorded kick and snare plus shout percussion' },
  { bank: 'F', banks: ['Amapiano Praise'], note: 'Praise drums and log drums' },
  { bank: 'G', banks: ['Trap Sanctuary'], note: 'Modern kit' },
  { bank: 'H', banks: ['Drill Sanctuary', 'Stage FX Modern'], note: 'One pad bank holds two shipped soundbanks (pads 1–8 drill, 9–16 FX)' },
];

function drumFile(id: string, name: string, short: string, stem: string): SoundDef {
  return {
    id, name, short, kind: 'oneshot',
    file: `./content/shout-band/samples/${stem}.ogg`,
    fallbackFile: `./content/shout-band/samples/${stem}.mp3`,
    credit: KIT,
  };
}

/** Bank E: real kick/snare from shipped Shout Band kit, then shout percussion. */
export function buildShoutKit(perc?: SoundBank | null): SoundBank {
  const percSounds = perc?.sounds || [];
  const sounds: (SoundDef | null)[] = Array(16).fill(null);
  sounds[0] = drumFile('kit.kick', 'Kick', 'KICK', 'dr_kick_h');
  sounds[1] = drumFile('kit.snare', 'Snare', 'SNARE', 'dr_snare_h');
  sounds[2] = drumFile('kit.snare2', 'Snare Soft', 'SNARE 2', 'dr_snare_s');
  sounds[3] = percSounds[4] || drumFile('kit.clap', 'Clap', 'CLAP', 'dr_clap_h');
  sounds[4] = drumFile('kit.hhc', 'Closed Hat', 'CL HAT', 'dr_hhc_h');
  sounds[5] = drumFile('kit.hho', 'Open Hat', 'OP HAT', 'dr_hho_h');
  sounds[6] = percSounds[2] || drumFile('kit.tamb', 'Tambourine', 'TAMB', 'dr_tamb_h');
  sounds[7] = percSounds[0] || null;
  sounds[8] = percSounds[5] || percSounds[6] || null;
  sounds[9] = percSounds[8] || null;
  sounds[10] = percSounds[9] || null;
  sounds[11] = percSounds[10] || null;
  sounds[12] = percSounds[11] || null;
  sounds[13] = percSounds[1] || null;
  sounds[14] = drumFile('kit.hhp', 'Pedal Hat', 'PD HAT', 'dr_hhp_h');
  sounds[15] = drumFile('kit.snare.return', 'Snare Return', 'SN RET', 'dr_snare_h');
  return {
    id: 'shout.kit',
    name: 'Shout Kit',
    status: 'external',
    description: 'Bank E service kit: real recorded kick and snare, hats, clap, tambourine, and shout percussion loops.',
    sounds,
    group: 'service',
  };
}

export function combineBanks(a: SoundBank, b: SoundBank, id: string, name: string): SoundBank {
  const sounds: (SoundDef | null)[] = Array(16).fill(null);
  for (let i = 0; i < 8; i++) sounds[i] = a.sounds[i] || null;
  for (let i = 0; i < 8; i++) sounds[8 + i] = b.sounds[i] || null;
  return {
    id, name, status: a.status === 'external' || b.status === 'external' ? 'external' : 'ready',
    description: `${a.name} on pads 1–8 and ${b.name} on pads 9–16.`,
    sounds, group: 'modern',
  };
}

export function sessionKey(name = 'Ab'): Key {
  return parseKey(name) || { tonic: 8, mode: 'major' };
}

export function renderLivePad(sr: number, sound: SoundDef, keyNameOrKey: string | Key, walkMidi?: Record<string, number[]>): Float32Array[] {
  const key = typeof keyNameOrKey === 'string' ? sessionKey(keyNameOrKey) : keyNameOrKey;
  const token = String(sound.params?.token || 'I');
  if (sound.gen === 'live-run') {
    const root = 48 + key.tonic;
    if (token === 'run-up') return organRun(sr, root, 12, 0.55);
    if (token === 'blues') return organRun(sr, root, 7, 0.7);
    return organRun(sr, root + 12, -12, 0.55);
  }
  if (sound.gen === 'live-bass') {
    let midi = bassNote(chordIn('I', key), 28);
    if (token === 'fifth') midi = bassNote(chordIn('V', key), 28);
    else if (token === 'octave') midi = bassNote(chordIn('I', key), 28) + 12;
    else if (token === 'ghost') midi = (walkMidi?.['ghost-shout']?.[0]) || midi;
    else if (token.startsWith('chrom-to-5-')) midi = walkMidi?.['chrom-to-5']?.[Number(token.slice(-1))] ?? midi;
    else if (token.startsWith('chrom-to-4-')) midi = walkMidi?.['chrom-to-4']?.[Number(token.slice(-1))] ?? midi;
    else if (['I', 'IV', 'V', 'bVII'].includes(token)) midi = bassNote(chordIn(token, key), 28);
    return bassTone(sr, midi, 0.9, 0.9);
  }
  const ch = chordIn(token === 'IVmaj7' ? 'IVmaj7' : token, key);
  const notes = voice(ch, 48, 5);
  const L = organNote(sr, notes[0], 1.8, 0.9);
  for (const n of notes.slice(1)) {
    const part = organNote(sr, n, 1.8, 0.75);
    for (let c = 0; c < L.length; c++) {
      const len = Math.min(L[c].length, part[c]?.length || 0);
      for (let i = 0; i < len; i++) L[c][i] += part[c][i] * 0.7;
    }
  }
  return L;
}

export function livePadCacheId(sound: SoundDef, key: string) {
  return `${sound.id}@${key}`;
}

export { KEY_NAMES, keyName };
