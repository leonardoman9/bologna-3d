// Every radio comes out at the same loudness. The stations are far apart as they come (15 dB between the loudest and the
// faintest): each has a gain that brings it to TARGET. It starts from a measurement made once (`lufs` in
// lib/radio-stations.js) and, for the stations whose sound the browser lets us read, follows what is actually heard,
// slowly (nothing pumps) and remembered from one visit to the next. A `raw` station cannot be read: the measurement only.
import { STATIONS } from './radio-stations.js';

export const TARGET = -16;      // LUFS. No higher: a `raw` station can be raised only as far as the mixer's own level leaves room
const LOW = -12, HIGH = 10;      // dB a station is turned down or up at most
const PRIOR = 30, MEMORY = 300;      // seconds the first measurement is worth; the longest stretch the live one averages over
const SILENCE = -50, DIP = 20;      // quieter than this, or this far under the station's own, is a pause: not counted
const KEY = 'bologna-radio-levels';
const loudness = ms => -.691 + 10 * Math.log10(ms);
export const gainFor = lufs => lufs == null ? 1 : 10 ** (Math.max(LOW, Math.min(HIGH, TARGET - lufs)) / 20);

const stored = () => { try { return typeof window === 'object' ? window.localStorage : null; } catch { return null; } };
export function createLevels(stations, storage = stored()) {
  let heard = {}, unsaved = 0;      // by station name: { ms: mean power heard, s: seconds of it }
  try { heard = JSON.parse(storage?.getItem(KEY)) || {}; } catch {}
  const save = () => { unsaved = 0; try { storage?.setItem(KEY, JSON.stringify(heard)); } catch {} };
  const lufs = i => {
    const s = stations[i], h = heard[s.name];
    if (!h || !(h.s > 1) || s.raw) return s.lufs ?? null;
    return s.lufs == null ? loudness(h.ms) : (s.lufs * PRIOR + loudness(h.ms) * h.s) / (PRIOR + h.s);      // (in dB, or the louder of the two would rule)
  };
  return {
    lufs, gain: i => gainFor(lufs(i)),
    // ms: the mean power of the last dt seconds of station i, as its meter reads it
    feed(i, ms, dt) {
      if (!(ms > 0)) return; const name = stations[i].name, h = heard[name] || (heard[name] = { ms, s: 0 }), now = loudness(ms);
      if (now < SILENCE || h.s > 3 && now < loudness(h.ms) - DIP) return;
      h.s = Math.min(MEMORY, h.s + dt); h.ms += (ms - h.ms) * Math.min(1, dt / h.s);
      if ((unsaved += dt) > 10) save();
    },
    reset() { heard = {}; save(); },
  };
}
export const radioLevels = createLevels(STATIONS);

// A meter on a source, before any volume of ours: the ear's weighting (roughly that of EBU R128: less bass, more treble)
// and the power of both speakers together. read() allocates nothing.
export function meter(ac, source) {
  const low = ac.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 60; low.Q.value = -6;
  const high = ac.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 1500; high.gain.value = 4;
  const an = ac.createAnalyser(); an.fftSize = 4096; const data = new Float32Array(an.fftSize);
  source.connect(low).connect(high).connect(an);
  return { read() { an.getFloatTimeDomainData(data); let q = 0; for (let i = 0; i < data.length; i++) q += data[i] * data[i]; return 2 * q / data.length; } };
}
