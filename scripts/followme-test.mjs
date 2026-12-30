// Follow Me / Preacher Assist — primary Beat Theory 12-key library tests.
//   node --import ./scripts/ts-ext-resolve.mjs scripts/followme-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FollowMeEngine, assertShoutMapShape, assertChartsShape, assertReferenceChartsShape, normalizeKeyName,
  FOLLOW_ME_PROGRESSION_IDS, FOLLOW_ME_NAME, FOLLOW_ME_SUBTITLE,
} from '../src/followme/engine.ts';
import { HOUSE_PRESETS } from '../src/pulpit/library.ts';
import { keyName, parseKey } from '../src/pulpit/theory.ts';

const DEFAULT_PAD_BANKS = [
  'live.organ', 'live.bass', 'ext.shout-guitar', 'ext.neo-soul-sunday',
  'shout.kit', 'ext.amapiano-praise', 'ext.trap-sanctuary', 'combo.drill-fx',
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shoutPath = path.join(root, 'chord-maps/shout-iv-v-bvii.json');
const chartsPath = path.join(root, 'chord-maps/pulpit-12key-charts.json');
const theoryPath = path.join(root, 'content/theory/beat-theory-maps.json');
const namingPath = path.join(root, 'chord-maps/PULPIT_NAMING.md');
const chartsMdPath = path.join(root, 'chord-maps/PULPIT_CHARTS.md');
const previewPath = path.join(root, 'chord-maps/PREVIEW_PULPIT.txt');
const loadSrc = fs.readFileSync(path.join(root, 'src/followme/load.ts'), 'utf8');
const uiSrc = fs.readFileSync(path.join(root, 'src/pulpit/ui.ts'), 'utf8');

let pass = 0, fail = 0; const out = [];
const check = (name, got, want) => {
  const ok = typeof want === 'function' ? !!want(got) : JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; out.push(`FAIL ${name}: got ${JSON.stringify(got)} want ${typeof want === 'function' ? '<pred>' : JSON.stringify(want)}`); }
};

const missing = [];
for (const p of [shoutPath, chartsPath, theoryPath, namingPath, chartsMdPath, previewPath]) {
  if (!fs.existsSync(p)) missing.push(p);
}
check('required library files exist', missing, []);
if (missing.length) {
  console.log(`FAIL ${pass}/${pass + fail}`);
  for (const line of out) console.log(line);
  process.exit(1);
}

const shout = JSON.parse(fs.readFileSync(shoutPath, 'utf8'));
const charts = JSON.parse(fs.readFileSync(chartsPath, 'utf8'));
const theory = JSON.parse(fs.readFileSync(theoryPath, 'utf8'));
const preview = fs.readFileSync(previewPath, 'utf8');
const contentShout = path.join(root, 'content/chord-maps/shout-iv-v-bvii.json');
const contentCharts = path.join(root, 'content/chord-maps/pulpit-12key-charts.json');

check('feature name', FOLLOW_ME_NAME, 'Follow Me');
check('subtitle', FOLLOW_ME_SUBTITLE, 'Preacher Assist');
check('content shout mirror exists', fs.existsSync(contentShout), true);
check('content charts mirror exists', fs.existsSync(contentCharts), true);
check('content charts mirror matches', JSON.stringify(JSON.parse(fs.readFileSync(contentCharts, 'utf8'))), JSON.stringify(charts));
check('loader uses primary 12-key charts', /CHARTS_URL = '\.\/content\/chord-maps\/pulpit-12key-charts\.json'/.test(loadSrc), true);
check('loader still names shout map', /SHOUT_URL = '\.\/content\/chord-maps\/shout-iv-v-bvii\.json'/.test(loadSrc), true);
check('loader still names beat-theory maps', /THEORY_URL = '\.\/content\/theory\/beat-theory-maps\.json'/.test(loadSrc), true);

const sErr = assertShoutMapShape(shout);
check('shout map shape', sErr, []);
check('shout 12 keys', Object.keys(shout.resolvedAllKeys).length, 12);
check('shout 8 patterns', shout.patterns.length, 8);

const cErr = assertChartsShape(charts);
check('charts shape', cErr, []);
check('charts feature', charts.feature, 'Follow Me');
check('charts subtitle', charts.featureSubtitle, 'Preacher Assist');
check('charts 15 progressions', charts.progressions.length, 15);
check('charts ids', charts.progressions.map((p) => p.id), FOLLOW_ME_PROGRESSION_IDS);
check('intensity shout 1-4 only', Object.keys(charts.intensityWiring.shoutLevel), ['1', '2', '3', '4']);
check('intensity worship 1-4 only', Object.keys(charts.intensityWiring.worshipLevel), ['1', '2', '3', '4']);

const eng = new FollowMeEngine(shout, charts);
const classicPath = path.join(root, 'content/chord-maps/follow-me-shout-reference.json');
check('classic shout reference exists', fs.existsSync(classicPath), true);
if (fs.existsSync(classicPath)) {
  const classic = JSON.parse(fs.readFileSync(classicPath, 'utf8'));
  const classicEng = new FollowMeEngine(shout, charts, classic);
  classicEng.setChartLibrary('classic');
  const classicId = classicEng.firstProgressionId();
  const majorSteps = classicEng.chartSteps(classicId, 'F');
  const minorSteps = classicEng.chartSteps(classicId, 'Fm');
  check('classic chart resolves in F', !!majorSteps?.length, true);
  check('classic chart resolves when the locked key is Fm', JSON.stringify(minorSteps), JSON.stringify(majorSteps));
  check('classic Easy Play stays on the selected chart in Fm', classicEng.stepsForEasyPlay({ key: 'Fm', mode: 'minor', progressionId: classicId }).length > 0, true);
  const playerSrc = fs.readFileSync(path.join(root, 'src/pulpit/player.ts'), 'utf8');
  const attach = playerSrc.slice(playerSrc.indexOf('attachFollowMe'), playerSrc.indexOf('setFollowMePattern'));
  check('reload keeps the saved key mode', /this\.state\.key = \{ tonic: this\.state\.key\.tonic, mode: cp\.mode \}/.test(attach), false);
}
check('engine feature', eng.featureName(), 'Follow Me');
check('engine subtitle', eng.featureSubtitle(), 'Preacher Assist');
check('engine default progression', eng.progressionId, 'whoop-14');
check('engine list ids', eng.listChartProgressions().map((p) => p.id), FOLLOW_ME_PROGRESSION_IDS);

const abBreak = eng.previewAbFullBreak();
check('Ab full-break names (shout map)', abBreak.names, ['Ab7', 'Db7', 'Eb7', 'Gb7']);

const whoop = eng.previewAbWhoop14();
check('Ab whoop-14 symbols', whoop.symbols, ['Ab9', 'Db9', 'Ab9', 'Db9']);
check('Ab whoop-14 notes I9', whoop.notes[0], [56, 60, 63, 66, 70]);
check('Ab whoop-14 bass I9', whoop.bass[0], 32);
check('preview file has Ab9/Db9', /I9\s+Ab9/.test(preview) && /IV9\s+Db9/.test(preview), true);
check('preview file has I7 Ab7', /I7\s+Ab7/.test(preview) && /bVII7\s+Gb7/.test(preview), true);
check('preview relative minor Fm', /Relative minor of Ab = Fm/.test(preview), true);

const iv = eng.stepsForEasyPlay({ key: 'Ab', progressionId: 'i-iv-v-bvii' });
check('Ab i-iv-v-bvii cues', iv.map((s) => s.cue), ['Ab7', 'Db7', 'Eb7', 'Gb7']);

const MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR = ['Cm', 'Dbm', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Abm', 'Am', 'Bbm', 'Bm'];
let allKeys = true;
for (const p of charts.progressions) {
  const keys = p.mode === 'minor' ? MINOR : MAJOR;
  for (const k of keys) {
    const st = eng.chartSteps(p.id, k);
    if (!st || st.length !== p.tokens.length || st.some((x) => !x.notesMidi?.length || x.bassMidi < 28)) allKeys = false;
    const easy = eng.stepsForEasyPlay({ key: k, progressionId: p.id, mode: p.mode });
    const wantLen = p.tokens.length + (p.ending?.length || 0);
    if (easy.length !== wantLen || easy.some((x) => !x.notesMidi?.length)) allKeys = false;
  }
}
check('all 15 progressions × 12 keys (and parallel minors) resolve', allKeys, true);

check('minor-whoop Fm i9', eng.chartSteps('minor-whoop', 'Fm')?.[0]?.symbol, 'Fm9');
check('Fm bass walk chrom-to-5 uses parallel table', eng.bassWalk('chrom-to-5', 'Fm').length, 4);
check('Fm chrom-to-5 flattens the opening third', eng.bassWalk('chrom-to-5', 'Fm')[0], eng.bassWalk('chrom-to-5', 'F')[0] - 1);
check('Fm chrom-to-4 keeps degree 2', eng.bassWalk('chrom-to-4', 'Fm'), eng.bassWalk('chrom-to-4', 'F'));
check('Fm hook chords have MIDI', eng.hookChordDetails('Fm').every((h) => h.notesMidi.length > 0), true);
check('Fm hook I is minor', /Fm/.test(eng.hookChordDetails('Fm').find((h) => h.role === 'I')?.symbol || ''), true);
check('keyName Fm', keyName(parseKey('Fm')), 'Fm');
check('normalize Fm', normalizeKeyName('Fm', true), 'Fm');
check('normalize Ab', normalizeKeyName('Ab'), 'Ab');

const shoutCue = eng.intensityCue('shout', 4);
check('shout4 density', shoutCue.densityScale, 1);
check('shout4 name has text', typeof shoutCue.name === 'string' && shoutCue.name.length > 0, true);
check('no fifth detent', eng.intensityCue('shout', 5).level, 4);
const worshipCue = eng.intensityCue('worship', 2);
check('worship2 density', worshipCue.densityScale, 0.5);
check('talk-stab at shout 2', eng.organRunsForLevel('shout', 2).some((c) => c.id === 'talk-stab'), true);
check('mixo-down locked below 3', eng.organRunsForLevel('shout', 2).some((c) => c.id === 'mixo-down'), false);
check('mixo-down at shout 3', eng.organRunsForLevel('shout', 3).some((c) => c.id === 'mixo-down'), true);
check('blues-fill at shout 4', eng.organRunsForLevel('shout', 4).some((c) => c.id === 'blues-fill'), true);

check('hook Ab I9', eng.hookChordDetails('Ab').find((h) => h.role === 'I')?.symbol, 'Ab9');
check('bass walk chrom-to-5 Ab', eng.bassWalk('chrom-to-5', 'Ab'), [36, 37, 38, 39]);
check('bass walk chrom-to-4 all keys', MAJOR.every((k) => eng.bassWalk('chrom-to-4', k).length > 0), true);
check('bass walk octave-pops all keys', MAJOR.every((k) => eng.bassWalk('octave-pops', k).length > 0), true);
check('bass walk ghost-shout all keys', MAJOR.every((k) => eng.bassWalk('ghost-shout', k).length > 0), true);

const shout14 = eng.chartProgression('shout-14');
check('shout-14 ending', shout14?.ending, ['IV9', '#ivdim7', 'I/5', 'V7#9', 'I9']);
check('shout-14 calls', shout14?.calls?.length > 0, true);
check('shout-14 beatsPerChord', shout14?.beatsPerChord, 4);
check('shout-14 bpm', shout14?.bpm, 132);
check('shout-14 endingCharts Ab', eng.endingSteps('shout-14', 'Ab').map((s) => s.symbol), ['Db9', 'Ddim7', 'Ab/Eb', 'Eb7#9', 'Ab9']);

check('house presets', HOUSE_PRESETS.map((p) => [p.key, p.bpm]), [['Ab', 72], ['Bb', 76], ['Eb', 80], ['F', 84]]);
const bankMapSrc = fs.readFileSync(path.join(root, 'src/audio/service-banks.ts'), 'utf8');
check('default pad banks A-H', DEFAULT_PAD_BANKS.every((id) => bankMapSrc.includes(`'${id}'`)), true);
check('bank H holds two soundbanks', /Drill Sanctuary/.test(bankMapSrc) && /Stage FX Modern/.test(bankMapSrc), true);
check('bank map has no Drill Pulpit label', /Drill Pulpit/.test(bankMapSrc), false);
check('Bank E uses shipped kick/snare samples', /dr_kick_h/.test(bankMapSrc) && /dr_snare_h/.test(bankMapSrc), true);

check('beat-theory maps load', theory.progressions.length >= 15, true);
check('beat-theory has whoop-14', theory.progressions.some((p) => p.id === 'whoop-14'), true);
check('beat-theory has shout-full-break', theory.progressions.some((p) => p.id === 'shout-full-break'), true);

check('UI title Follow Me', /FOLLOW ME/.test(uiSrc) && /aria-label': 'Follow Me — Preacher Assist'/.test(uiSrc), true);
check('UI has no PULPIT title', /'PULPIT'/.test(uiSrc) || />PULPIT</.test(uiSrc), false);
check('UI has Follow Voice', /FOLLOW VOICE/.test(uiSrc), true);
check('UI has Easy Play', /EASY PLAY/.test(uiSrc), true);

const refPath = path.join(root, 'chord-maps/lawrence/progressions.json');
if (fs.existsSync(refPath)) {
  const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  check('reference transcription still parses', assertReferenceChartsShape(ref).length === 0, true);
}

console.log(fail ? `FAIL ${pass}/${pass + fail}` : `PASS ${pass}/${pass + fail}`);
for (const line of out) console.log(line);
process.exit(fail ? 1 : 0);
