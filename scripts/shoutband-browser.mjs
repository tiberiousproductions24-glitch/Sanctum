// Shout Band browser E2E: real Chrome, real AudioWorklet engine, real recorded samples. Records the
// band's actual output and checks it is audible, on tempo and in the chosen key.
//   node scripts/shoutband-browser.mjs   (needs google-chrome; optional: python3 + librosa for the key/tempo check)
import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const PORT = 5199; const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const OUT = process.env.SHOUTBAND_OUT || 'release';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (info ? '  — ' + info : '')); };
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
const up = async () => { for (let i = 0; i < 100; i++) { try { if ((await fetch('http://localhost:' + PORT + '/scripts/shoutband-harness.html')).ok) return true; } catch {} await sleep(150); } return false; };
const browser = await (async () => { if (!(await up())) throw new Error('vite did not start'); return puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); })();
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
  await page.goto('http://localhost:' + PORT + '/scripts/shoutband-harness.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__harness, { timeout: 20000 });
  const init = await page.evaluate(() => window.__harness());
  ok('engine up + every recorded sample decoded', init.loaded && init.samples >= 150 && init.mode === 'worklet', JSON.stringify(init));
  fs.mkdirSync(OUT, { recursive: true });
  for (const [key, expect] of [['Bb', 'Bb'], ['E', 'E']]) {
    await page.evaluate((k) => { const b = window.__band; b.setAuto(false); b.setHumanize(1); b.setKey(k); b.queue('shout'); return b.play(); }, key);
    const b64 = await page.evaluate(() => window.__record(9000));
    const st = await page.evaluate(() => ({ ...window.__engine.stats, chord: window.__band.state.nowChord, playing: window.__band.state.playing }));
    await page.evaluate(() => window.__band.stop()); await sleep(400);
    const webm = OUT + '/shoutband-browser-' + key + '.webm'; fs.writeFileSync(webm, Buffer.from(b64, 'base64'));
    const f = webm.replace(/\.webm$/, '.wav'); try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-ac', '1', f]); } catch {}
    ok(key + ': band plays (voices, no late events)', st.playing && st.voices > 0 && st.late === 0, JSON.stringify(st));
    try {
      const py = "import sys,librosa,numpy as np\ny,sr=librosa.load(sys.argv[1],sr=22050)\nn=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B']\nM=np.array([6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88])\nC=librosa.feature.chroma_cqt(y=y[sr:],sr=sr).mean(1)\no=librosa.onset.onset_strength(y=y,sr=sr,hop_length=256)\nt,_=librosa.beat.beat_track(onset_envelope=o,sr=sr,hop_length=256,start_bpm=160,tightness=400)\nprint(n[int(np.argmax([np.corrcoef(np.roll(M,i),C)[0,1] for i in range(12)]))],float(np.atleast_1d(t)[0]),float(np.sqrt((y**2).mean())))";
      const [k, bpm, rms] = execFileSync('python3', ['-c', py, f]).toString().trim().split(' ');
      ok(key + ': recorded output is audible', Number(rms) > 0.01, 'rms=' + Number(rms).toFixed(3));
      ok(key + ': recorded output on tempo (165 ±3)', Math.abs(Number(bpm) - 165) < 3 || Math.abs(Number(bpm) / 2 - 165) < 3, 'bpm=' + Number(bpm).toFixed(1));
      ok(key + ': recorded output in key ' + expect + ' (or its IV — the shout sits on IV)', k === expect || k === ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'].indexOf(expect) + 5) % 12], 'detected=' + k);
    } catch (e) { console.log('(skip DSP check: ' + String(e.message).split('\n')[0] + ')'); }
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally { await browser.close(); vite.kill(); }
console.log('shoutband:browser ' + pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' PASS'));
process.exit(fail ? 1 : 0);
