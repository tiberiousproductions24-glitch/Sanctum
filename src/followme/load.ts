// Load Follow Me chord maps for web + Capacitor (content/ copied into dist by Vite).
import type { PulpitChartsFile, ShoutChordMap } from './types';
import { FollowMeEngine, assertChartsShape, assertShoutMapShape } from './engine';

const SHOUT_URL = './content/chord-maps/shout-iv-v-bvii.json';
// Primary Follow Me library: Beat Theory 15 progressions × 12 keys.
const CHARTS_URL = './content/chord-maps/pulpit-12key-charts.json';
// v0.3.4 shout-reference transcription kept in the repo for rollback, not the primary library.
const REFERENCE_CHARTS_URL = './content/chord-maps/follow-me-shout-reference.json';
const THEORY_URL = './content/theory/beat-theory-maps.json';

let cachedEngine: FollowMeEngine | null = null;
let loadPromise: Promise<FollowMeEngine> | null = null;

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

/** Load shout map + Follow Me 12-key charts (Beat Theory primary library). Idempotent. */
export async function loadFollowMe(): Promise<FollowMeEngine> {
  if (cachedEngine) return cachedEngine;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const [shout, charts, classic] = await Promise.all([
      fetchJson<ShoutChordMap>(SHOUT_URL),
      fetchJson<PulpitChartsFile>(CHARTS_URL),
      fetchJson<PulpitChartsFile>(REFERENCE_CHARTS_URL),
    ]);
    if (!shout) throw new Error('Follow Me: shout map missing at ' + SHOUT_URL);
    if (!charts) throw new Error('Follow Me: charts missing at ' + CHARTS_URL);
    const sErr = assertShoutMapShape(shout);
    const cErr = assertChartsShape(charts);
    if (sErr.length) throw new Error('Follow Me: shout map invalid: ' + sErr.join('; '));
    if (cErr.length) throw new Error('Follow Me: charts invalid: ' + cErr.join('; '));
    cachedEngine = new FollowMeEngine(shout, charts, classic);
    return cachedEngine;
  })();
  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

export function getFollowMe(): FollowMeEngine | null {
  return cachedEngine;
}

export function installFollowMe(shout: ShoutChordMap, charts: PulpitChartsFile): FollowMeEngine {
  cachedEngine = new FollowMeEngine(shout, charts);
  return cachedEngine;
}

export async function loadBeatTheoryMapsFromContent(): Promise<boolean> {
  const data = await fetchJson<any>(THEORY_URL);
  if (!data) return false;
  const { loadBeatTheoryMaps } = await import('../chords/theory-ext');
  loadBeatTheoryMaps(data);
  return true;
}

export { SHOUT_URL, CHARTS_URL, REFERENCE_CHARTS_URL, THEORY_URL };
