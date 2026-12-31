// The automatic weather, without a browser: the cycle is simulated with a fixed seed on the game's own clock (ten
// minutes of day, ten of night) and fog must take between 15% and 20% of the time; snow never comes by itself.
import assert from 'node:assert/strict';
import { PRESETS, NEXT, DURATION, nextWeather } from '../lib/weather-state.js';

let seed = 1905;
const rnd = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// sunrise and sunset of the game's mid-May day (layers/sky.js)
const half = Math.acos(-Math.tan(44.494 * Math.PI / 180) * Math.tan(18 * Math.PI / 180)) * 12 / Math.PI, rise = 13.2 - half;
const hourAt = s => { const c = s % 1200; return (c < 600 ? rise + c / 600 * 2 * half : rise + 2 * half + (c - 600) / 600 * (24 - 2 * half)) % 24; };

const time = Object.fromEntries(Object.keys(PRESETS).map(k => [k, 0]));
let state = 'clear', clock = 0;
for (let i = 0; i < 600000; i++) {
  state = nextWeather(state, hourAt(clock), rnd);
  const [a, b] = DURATION[state], d = a + rnd() * (b - a); time[state] += d; clock += d;
}
const share = k => time[k] / clock * 100;
console.log(Object.keys(time).map(k => `${k} ${share(k).toFixed(1)}%`).join('  '));
assert.ok(share('fog') >= 15 && share('fog') <= 20, 'fog between 15% and 20%');
assert.equal(share('snow'), 0, 'snow only from the menu');
for (const k in NEXT) for (const to in NEXT[k]) assert.ok(PRESETS[to], `unknown weather ${to}`);
assert.ok(PRESETS.fog.far <= 110, 'fog closes at about 105 m');
console.log('weather: ok');
