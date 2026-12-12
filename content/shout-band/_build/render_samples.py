#!/usr/bin/env python3
"""Render Sanctum Shout Band one-shots from REAL recorded instrument samples.

Source: FluidR3_GM.sf2 (Frank Wen, MIT licence) -- a SoundFont built from recorded
acoustic/electric instruments (grand piano, drawbar/percussive organ, finger bass,
brass section, trumpet, clean guitar, acoustic drum kit). Nothing here is oscillator
synthesis: fluidsynth only plays back the recorded wavetables at their sampled pitch.

Usage: python3 content/shout-band/_build/render_samples.py [/path/to/FluidR3_GM.sf2]
Writes content/shout-band/samples/<id>.ogg (+ .mp3 Safari fallback) and samples.json.
"""
import json, os, subprocess, sys, tempfile
import numpy as np, mido, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'samples'))
SF2 = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/sounds/sf2/FluidR3_GM.sf2'
SR = 44100
SLOT = 4.0  # seconds between notes in the render MIDI

# (instrument id, GM program, channel, notes, hold seconds, keep seconds, velocities)
INSTR = [
    ('piano',  0, 0, list(range(36, 97, 3)), 2.6, 3.0, [55, 105]),
    ('organ', 16, 0, list(range(36, 97, 3)), 2.6, 2.8, [100]),      # drawbar organ (B3 style)
    ('organp', 17, 0, list(range(36, 85, 3)), 0.6, 0.9, [105]),     # percussive organ chops
    ('bass',  33, 0, list(range(28, 56, 3)), 1.4, 1.6, [80, 118]),  # electric finger bass
    ('brass', 61, 0, list(range(52, 92, 3)), 0.9, 1.2, [110]),      # brass section
    ('tpt',   56, 0, list(range(58, 89, 3)), 0.7, 0.9, [105]),      # trumpet (licks)
    ('gtr',   27, 0, list(range(48, 80, 3)), 0.35, 0.6, [100]),     # clean guitar (scratch chops)
]
DRUMS = {  # GM percussion key -> id
    36: 'kick', 38: 'snare', 37: 'stick', 42: 'hhc', 44: 'hhp', 46: 'hho', 49: 'crash', 57: 'crash2',
    51: 'ride', 53: 'bell', 54: 'tamb', 39: 'clap', 41: 'tom1', 45: 'tom2', 48: 'tom3', 50: 'tom4',
}
DRUM_KEEP = {'crash': 3.0, 'crash2': 3.0, 'ride': 2.0, 'hho': 1.0}

def render(events, program, channel, total):
    mid = mido.MidiFile(ticks_per_beat=480)
    tr = mido.MidiTrack(); mid.tracks.append(tr)
    tr.append(mido.MetaMessage('set_tempo', tempo=500000))  # 120 bpm: 1 s = 960 ticks
    if channel != 9:
        tr.append(mido.Message('program_change', program=program, channel=channel, time=0))
    msgs = []
    for (t, note, vel, hold) in events:
        msgs.append((t, 'on', note, vel)); msgs.append((t + hold, 'off', note, 0))
    msgs.sort(key=lambda m: (m[0], m[1] == 'on'))
    last = 0
    for t, kind, note, vel in msgs:
        tick = int(round(t * 960)); dt = tick - last; last = tick
        tr.append(mido.Message('note_on' if kind == 'on' else 'note_off', note=note, velocity=vel, channel=channel, time=dt))
    tr.append(mido.MetaMessage('end_of_track', time=int(2 * 960)))
    with tempfile.TemporaryDirectory() as td:
        mp = os.path.join(td, 'r.mid'); wp = os.path.join(td, 'r.wav'); mid.save(mp)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-F', wp,
                        '-o', 'synth.reverb.active=1', '-o', 'synth.reverb.room-size=0.42',
                        '-o', 'synth.reverb.level=0.28', '-o', 'synth.reverb.damp=0.35',
                        '-o', 'synth.chorus.active=0', SF2, mp], check=True)
        y, sr = sf.read(wp, dtype='float32')
    return y.mean(axis=1) if y.ndim == 2 else y

def fade(x, ms=25):
    n = min(len(x), int(SR * ms / 1000)); x = x.copy(); x[-n:] *= np.linspace(1, 0, n); return x

def trim_start(x, thr=1e-4):
    nz = np.flatnonzero(np.abs(x) > thr); s = max(0, (nz[0] - 16) if len(nz) else 0); return x[s:]

def write(id_, x):
    wav = os.path.join(OUT, id_ + '.wav'); sf.write(wav, x, SR, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', os.path.join(OUT, id_ + '.ogg')], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '112k', os.path.join(OUT, id_ + '.mp3')], check=True)
    os.remove(wav)

def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = {'source': 'FluidR3_GM.sf2 (Frank Wen) — recorded instrument samples, MIT licence',
                'synthesized': False, 'sampleRate': SR, 'instruments': {}, 'drums': {}}
    for (iid, prog, ch, notes, hold, keep, vels) in INSTR:
        ev = []; slots = []
        for v in vels:
            for n in notes:
                t = len(slots) * SLOT; ev.append((t + 0.1, n, v, hold)); slots.append((n, v))
        y = render(ev, prog, ch, len(slots) * SLOT)
        cut = [y[int((i * SLOT + 0.1) * SR): int((i * SLOT + 0.1 + keep) * SR)] for i in range(len(slots))]
        peak = max(float(np.max(np.abs(c))) for c in cut) or 1.0
        layers = []
        for li, v in enumerate(vels):
            ids = []
            for n in notes:
                i = slots.index((n, v)); x = fade(trim_start(cut[i]) / peak * 0.89)
                sid = f'{iid}_{"pf"[li] if len(vels) > 1 else "x"}_{n}'; write(sid, x); ids.append(sid)
            layers.append({'velocity': v, 'ids': ids})
        manifest['instruments'][iid] = {'program': prog, 'notes': notes, 'layers': layers, 'hold': hold}
        print(iid, len(slots), 'samples')
    ev = []; keys = []
    for v in (62, 118):
        for k in DRUMS:
            ev.append((len(keys) * SLOT + 0.1, k, v, 0.3)); keys.append((k, v))
    y = render(ev, 0, 9, len(keys) * SLOT)
    cut = []
    for i, (k, v) in enumerate(keys):
        keep = DRUM_KEEP.get(DRUMS[k], 1.4); cut.append(y[int((i * SLOT + 0.1) * SR): int((i * SLOT + 0.1 + keep) * SR)])
    peak = max(float(np.max(np.abs(c))) for c in cut) or 1.0
    for i, (k, v) in enumerate(keys):
        sid = f'dr_{DRUMS[k]}_{"s" if v < 100 else "h"}'; write(sid, fade(trim_start(cut[i]) / peak * 0.92, 40))
        manifest['drums'].setdefault(DRUMS[k], {'gmKey': k, 'soft': None, 'hard': None})['soft' if v < 100 else 'hard'] = sid
    with open(os.path.join(OUT, '..', 'samples.json'), 'w') as f: json.dump(manifest, f, indent=1)
    print('drums', len(keys))

if __name__ == '__main__':
    main()
