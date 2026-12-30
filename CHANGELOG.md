## v0.4.0 — 30 Dec 2026

### Release candidate
- Public bank name **Drill Sanctuary** replaces Drill Pulpit. Saved projects that still reference `ext.drill-pulpit` load the renamed bank.
- Follow Me chart picker keeps the 12-key library as the default and offers the v0.3.4 **Classic shout reference** as a separate library.
- Sounds lists Foundation Kit, Stage FX & 808, live organ/bass, shout kit, church shout banks, and modern banks. Empty coming-soon placeholders are hidden.
- Modern bank decode is peak-limited so playback stays under −0.9 dBFS.
- Shout Band chart redraws when the key changes.
- Smoke skips Link checks when the native relay is not built, and skips the Timing Lab tap check when headless jitter is too high. Both still need a device or a Link-capable machine.
- Android `versionName` 0.4.0 / `versionCode` 8. `npm run android:bundle` builds a release AAB when `android-signing/keystore.properties` is present.
- Privacy policy: `PRIVACY.md` and `public/privacy.html`. Owner Play steps: `RELEASE_CHECKLIST.md`.

## v0.3.6 — 26 Dec 2026

### Follow Me / Preacher Assist
- Primary library is again `pulpit-12key-charts.json`: 15 progressions × 12 keys, plus shout map and Beat Theory drop-in.
- User-facing chrome is **Follow Me** with subtitle **Preacher Assist**. Easy Play, Follow Voice, Preaching hold, Shout 1–4, Worship 1–4.
- Easy Play prefers chart MIDI (`notesMidi`, `bassMidi`); `setKey()` keeps parallel-minor names; hook chords, bass walks, organ-run cues, and shout endings are wired.
- House presets: Ab 72, Bb 76, Eb 80, F 84. Intensity stays on Shout/Worship 1–4.
- Default pad banks A–H put gospel-usable banks first. Bank E uses real recorded kick and snare. Organ and bass pads are live MIDI in all 12 keys. Bank H holds Drill Sanctuary and Stage FX Modern.
- Tests: `npm run followme:test`.

## v0.3.5 — 12 Dec 2026
- **Shout Band: "Finish Strong Praise"** (Korey Mickie reference, transcribed from Lawrence's screen recording): 165 BPM, Bb reference, 7 sections (Intro vamp, Shout groove, Walk-down, Turnaround, Call & Response break, Shout peak, Ending), playable in all 12 keys with a live auto-arranged running order.
- Live acoustic band built from **real recorded instrument samples** (FluidR3 GM, MIT): grand piano, B3 drawbar and percussive organ, finger bass, brass section, trumpet, rhythm guitar, and acoustic drum kit. There is no oscillator synthesis in this path. Humanized timing pocket, velocity, swing, ghost notes, fills, octave pops, voicing rotation, and horns entering on repeats.
- Open it from Menu → Shout Band, the drawer button "♫ Shout Band", or the SHOUT button on the Follow Me screen.
- Tests: shoutband:test 104/104 and shoutband:browser 10/10 (real Chrome recording checked for tempo and key).

## v0.3.4 — 2026-11-23 (America/Los_Angeles)

### Follow Me / Preacher Assist: new chord source
- Follow Me charts now load **`content/chord-maps/follow-me-shout-reference.json`** (built from `chord-maps/lawrence/progressions.json`). It is a **shout reference transcription from a live stream**: 10 progressions × 12 keys, plus an `F#` alias. It is **not** Lawrence's own playing, and the UI says so.
- This replaces Beat Theory's `pulpit-12key-charts.json` as the chart source for Easy Play steps, the chart list, hook chords and the 136 BPM defaults. The Beat Theory files stay in the repo and dist, unused, for rollback (`LEGACY_CHARTS_URL` in `src/followme/load.ts`).
- Shout/Worship 1–4 `intensityWiring` and organ-run cues are carried over unchanged. They are level semantics, not chords.
- Two low-confidence progressions (`lw-walkup-low`, `lw-two-chromatic-low`) are flagged **check by ear** in the data and the UI.
- Player: if a saved progression id (such as `whoop-14`) isn't in the new charts, it defaults to the first reference chart.
- Validator: `assertChartsShape()` now checks the reference set, and `assertLegacyChartsShape()` keeps checking the Beat Theory file. `followme:test` was rewritten.
- versionName 0.3.4 / versionCode 7. Web deploy only, no APK.

## v0.3.3 — 2026-11-05 (America/Los_Angeles)

### Follow Me / Preacher Assist
- Locked feature name: **Follow Me** (primary) with **Preacher Assist** (subtitle). Follow Me chrome, menu, and aria-labels renamed. No Whoop/Hook Trigger branding in UI.
- Wired Beat Theory maps: `chord-maps/shout-iv-v-bvii.json` (8 shout loops, pad map, intensity overlay) + `chord-maps/pulpit-12key-charts.json` (15 progressions × 12 keys, hookChords, intensityWiring Shout/Worship 1–4).
- Easy Play pulls `progressions[].charts[keyName]` when charts are loaded; shout-loop select still launches the 8 I7–IV7–V7–bVII7 patterns. Density scales by `shoutLevel/4` and `worshipLevel/4`.
- Boot loads `content/theory/beat-theory-maps.json` (30 progressions) into Chords theory.
- Tests: `npm run followme:test`. versionName 0.3.3 / versionCode 6. Web dist only (no signed APK this cut).

# Sanctum Changelog

## v0.3.2 — 2026-11-05 (America/Los_Angeles)

### Chords menu hookup
- **Menu → Chords** opens the Sanctum Chords sheet (Live / Import / Theory). The Chords feature shipped in an earlier commit; this release wires the menu button that was left uncommitted.
- Live: on-device mic/line-in chromagram chord detection (analysis only — never routed to speakers), confidence, key, Roman numerals, history, likely-next chords.
- Import: analyse a file, direct audio URL, or Sanctum church-bank loop into a timestamped chart (legal sources only).
- Theory: diatonic chords, relatives, gospel/jazz moves, Markov next-chord hints.
- Optional **Show chords on screen** pushes the current chord to Lampstand.

### Tests / packaging
- Smoke adds 3 checks (Menu lists Chords, Menu → Chords opens `#sanctum-chords`, no console errors) → **41/41**.
- Screenshots: `screenshots/phone-neon-chords.png`, `screenshots/tablet-landscape-neon-chords.png`.
- versionName 0.3.2 / versionCode 5. APK `release/Sanctum-v0.3.2.apk`. Web at https://tiberious-sanctum.netlify.app.


## v0.3.1 — 2026-11-05 (America/Los_Angeles)

### Modern banks (new)
Five new 16-pad banks, **synthesized by Tiberious Productions / Sanctum**. That's 80 original sounds with no samples, no recorded voices, and no downloaded or ripped audio. They're rendered at 48 kHz with `content/church-banks/_build/synth_modern.py`.
- **Trap Sanctuary** (Fm, 140): clicky kick, crack snare, stacked clap, rim, hats, 1/32 + triplet hat rolls, four distorted 808s in key, trap drums / 808 line / dark keys + synth-choir loops, 2-bar riser.
- **Drill Sanctuary** (Gm, 142): drill kick and snares, ghost snare, rim, tight hat, triplet roll, perc clack, reverse snare, sliding 808s (5th, octave, long, electro), drill drums / 808 slides / dark choir / 3-3-2 hats loops.
- **Amapiano Praise** (Dm, 112): FM log drums on D F G A C, piano kick, shaker, wood block, rim, open hat, conga, soft clap, deep sub, amapiano drums / log-drum line / praise keys loops.
- **Neo-Soul Sunday** (Eb, 84): brush kit, sub, Rhodes Ebmaj9 / Cm11 / Fm9 / Bb13sus, tonewheel organ stab + shout chop, tape-textured drums / Rhodes changes / sub line / Sunday organ loops.
- **Stage FX Modern**: two impacts, sub drop, reverse swell, tape stop, 4 s and 8 s risers, downlifter, four formant-choir pads (ooh/aah), supersaw pad, reese bass, shimmer swell, choir stab.
- Mastering: true peak at or below −1.05 dBTP (WAV and decoded OGG, 4× oversampled). One-shots start with no leading silence. Loops are sample-exact with wrapped tails, and their BPM is in the manifest so they tempo-sync.
- Default slots on first run: G = Trap Sanctuary, H = Drill Sanctuary (existing G/H choices are kept). ♫ Sounds shows a **Modern banks** section with NEW badges.
- Research notes: `docs/modern-sound-research.md`. Demo: `release/Sanctum-modern-banks-demo.mp3`.

### Follow Me
- New **Modern 808** band mode: electric piano + airy pad + distorted 808 bass, with a trap-gospel drum groove (half-time clap, 1/32 and triplet hat rolls).

### Tests / packaging
- `npm run smoke` adds 7 checks: the modern banks are present, all 80 decode and none are silent or clipping, loops have BPM and an exact decoded length, G/H default, pad 1 of each bank plays, touch on 808 F plays, and Follow Me Modern 808 plays. `SMOKE_PORT` env override.
- versionName 0.3.1 / versionCode 4. The APK ships OGG only.

## v0.3.0 — 2026-11-05 (America/Los_Angeles)

### Follow Me (new)
- New **Follow Me** screen for backing a preacher or singer from a phone or tablet: big Easy Play button (each tap = next chord), 12-key selector, live key change that lands on the next beat, tempo, Shout 1–4 and Worship 1–4, drums/music mute, stop/fade, HIT stab, Full Band or Organ + Drums.
- Original synthesized organ / Rhodes / bass / pad chords and drum grooves (any key). Organ runs and slides.
- Starter library of gospel progressions (preaching holds, 2–5–1s, shout vamps, altar call) plus public-domain hymn cue words. Build and autosave your own sequence.
- Hold a key ~1 second to listen with the mic and highlight the detected key (tap to lock). Works without mic permission (manual key pick).
- **Follow Voice**: on-device listening (no cloud). Syllable onsets drive phrase-end hits and shout/worship level (with hysteresis); pitch picks fitting chords; tempo hint when Link is off. Manual controls always win. Warns about speaker bleed.

### Pads / sequencer / stage
- Velocity feel presets (Soft / Linear / Hard / Punch) on top of the curve slider.
- Per-pad **Decay** (worklet envelope) alongside tune/pan/level.
- **Song mode**: chain patterns (e.g. 1 1 2 3) so the sequencer plays them in order.
- **Stage Mode** lock on Follow Me: blocks accidental navigation mid-service.
- Six colour themes (including high-contrast and neon). Share / Post panel. Latency chip still reports the honest WebView path.

### Link / sounds / packaging
- Follow Me tempo follows Ableton Link when Link is connected.
- Signed Android APK `Sanctum-v0.3.0.apk`. License gate unchanged (Ed25519 tokens).

## v0.2.0 — 2026-11-01 (America/Los_Angeles)

- First signed Android release (Capacitor 8): license gate with invite/admin tokens, neon hardware skin, haptics, native USB/BLE MIDI + clock, Link bridge address, Timing Lab, church shout banks, a11y pass. See PROGRESS.md for the full Nov 1 notes.
