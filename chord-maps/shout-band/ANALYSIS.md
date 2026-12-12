# Finish Strong Praise (Korey Mickie): shout transcription for Sanctum Shout Band

Source: Lawrence's screen recording (12 Dec 2026), `shout-progression.mp4`, 70.8 s. It shows YouTube Music playing "Finish Strong Praise" with Lawrence talking over it.
The audio is **16 kHz mono phone-mic audio**. Energy below 120 Hz sits about 30 dB under the mids, and demucs (htdemucs) bass and drum stems came out essentially silent.
Bass notes were therefore inferred from harmonics: HPSS CQT harmonic-sum salience at 8th-note resolution, plus beat-synced chroma template matching.

| Item | Result | Evidence |
| --- | --- | --- |
| Tempo | **165 BPM** (felt 82.5 half-time) | Beat-track linear fit gives 165.08 (0–20 s 165.5, 20–40 s 165.0, 40–70 s 165.2). Drum-onset fit gives 165.02. |
| Key | **Bb major** (shout sits on IV = Eb) | Krumhansl correlation: Bb maj 0.71 overall, 0.66 on the clean 0:00–0:08. |
| Feel | Quarter-note organ/clap chops on every beat. "a" 16th pickups. Bass push on the "2&". Offbeats lean toward the triplet (swing ≈ 0.56). | Onset phase analysis |

## Form (reference key Bb)

| Section | Heard | Chords | Bass (8ths) | Confidence |
| --- | --- | --- | --- | --- |
| Intro vamp | 0:00–0:08 | Bb6/9 · Ab9→Bb (bVII–I hit) · Bb–Gm9 · Bb | Bb pedal, walk Bb C B C Db D → Eb | high |
| Shout groove | 0:08–0:12, 0:20–0:29, 0:36–0:44 | Eb9 · Eb9 E°7 · F9sus F9 · E°7 Bb/D | Eb Eb D Eb (dance), push E, F…, E→D | medium |
| Walk-down | 0:20–0:26, 0:43–0:45, 1:00–1:02 | Eb9 Bb/D · Db°7 Cm9 · F9sus F9 · Bb Ab9 Bb | Eb→D→Db→C, F G A walk, bVII–I | medium |
| Turnaround | 0:12–0:20 | C9 Db°7 · G9 · Gb9 F9 · Bb | C Db · G G G G G G Ab G · Gb F | check by ear |
| Call/response break | 0:45–0:52 | Bb Gm9 (stops) · Bb Gm9 · Bb Ab9 (stops) · C9 | hits on 1 and 3, C walks up to Eb | medium |
| Shout peak | 0:29–0:32, 0:53–1:00 | Eb9 vamp, Eb9 E°7, Eb9 Bb/D | Eb Eb Eb D Eb Eb Eb Db · Db E F Eb E E E E · F F Eb D E Eb Eb Eb · D D Eb Eb E Eb D D | high |
| Ending | 0:34–0:35, 1:02–1:09 | E°7 Bb/D · Eb9 F9sus · Gbmaj7 Ab9 · Bb6/9 (hit) | | check by ear |

The data lives in `src/shoutband/arrangement.ts`, stored tonic-relative. The 12-key export is `content/shout-band/finish-strong-praise.json`.
