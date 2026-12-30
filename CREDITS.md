# Sanctum Credits

## Audio
All built-in drum kits, Stage FX, church-bank loops, and **Follow Me** (Preacher Assist) tones
(organ, Rhodes, bass, pad, drum grooves, organ runs/slides) are **original synthesis**
by Tiberious Productions / Lawrence Davis Sr. No third-party sample packs. No commercial
backing-track audio is included.

### Modern banks (v0.3.1)
**Trap Sanctuary, Drill Sanctuary, Amapiano Praise, Neo-Soul Sunday, Stage FX Modern**: 80 pads,
**synthesized by Tiberious Productions / Sanctum** with `content/church-banks/_build/synth_modern.py`
(numpy/scipy, 48 kHz). They contain no samples, no recorded voices (the "choir" is formant synthesis),
and no audio downloaded or ripped from YouTube or anywhere else. CC0 audio: none used.
The genre research in `docs/modern-sound-research.md` is only a functional/sonic reference. No recording was used as a source.
The Follow Me **Modern 808** band mode is synthesized in-app (`src/pulpit/tones.ts`).
Live MIDI organ and bass pads are synthesized in all 12 keys. Bank E uses the real recorded kick and snare already shipped with Shout Band (FluidR3_GM, MIT).

## Hymn cue words (Follow Me singer mode)
Public-domain hymn texts only (e.g. Amazing Grace — John Newton, 1779; Blessed
Assurance — Fanny Crosby, 1873; This Little Light of Mine — traditional spiritual).
Arrangements and chord sequences are original to Sanctum.

## Research attribution
Functional research notes in `docs/whoop-triggerz-research.md` cite Whoop Triggerz® /
Whoop Triggerz Plus® / The C-Dub Brand® (Carlton "C-Dub" Whitfield) for *feature-shape
reference only*. That name, branding, artwork, collections, and audio do **not** appear
in the Sanctum app UI, sounds, or end-user Manual.

## Libraries
See package.json. Ableton Link via the Sanctum native relay. Icons and Keystone S mark
are original Sanctum branding.

### Shout Band (v0.3.5)
Real recorded instrument samples, rendered one note at a time from **FluidR3_GM.sf2** by Frank Wen (MIT licence) with `content/shout-band/_build/render_samples.py`. The instruments are acoustic grand piano, drawbar and percussive organ, finger bass, brass section, trumpet, clean guitar, and the acoustic drum kit. This path uses no synthesis.
The "Finish Strong Praise" chord and bass chart is a transcription of the progression, used as a musical reference (Korey Mickie). No audio from the recording ships in the app.
