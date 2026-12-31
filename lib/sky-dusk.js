// The arithmetic of dawns and dusks, without three.js (test/sky.mjs runs it as it is): the window of the low sun, the
// clock that goes half as fast inside it, and what sort of sky each day brings. The colours are in lib/sky-palette.js.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const LAT = 44.494 * Math.PI / 180, DEC = 18 * Math.PI / 180, NOON = 13.2;      // a mid-May day
const SS = Math.sin(LAT) * Math.sin(DEC), CC = Math.cos(LAT) * Math.cos(DEC);
// sine of the height of the sun at hour t
export const elevation = t => SS + CC * Math.cos((t - NOON) * Math.PI / 12);
// 1 while the sun is low, 0 at noon and in the night: everything new is multiplied by it
export const windowAt = e => smooth(e, -.24, -.16) * (1 - smooth(e, .30, .38));

const H0 = Math.acos(-Math.tan(LAT) * Math.tan(DEC)) * 12 / Math.PI;      // half the day, in hours
export const DAY_SECONDS = 600, NIGHT_SECONDS = 600, SLOW = .5;
const dayRate = 2 * H0 / DAY_SECONDS, nightRate = (24 - 2 * H0) / NIGHT_SECONDS;      // hours of the game per real second
const hourOf = e => Math.acos(clamp((e - SS) / CC, -1, 1)) * 12 / Math.PI;      // hours from noon when the sun is that high
const HI = hourOf(.38), LO = hourOf(-.24);      // the two windows of a day are NOON -+ [HI, LO]
const MARKS = [NOON - LO, NOON - H0, NOON - HI, NOON + HI, NOON + H0, NOON + LO].map(h => (h + 24) % 24).sort((a, b) => a - b);
const isDay = t => Math.abs(((t - NOON + 36) % 24) - 12) < H0;
export const rateAt = t => (isDay(t) ? dayRate : nightRate) * (1 - SLOW * windowAt(elevation(t)));

// the hour of the clock `seconds` real seconds after hour t (before it, if negative). Outside the windows it is the
// plain product as ever; inside them it is added up in short steps
export function after(t, seconds) {
  let left = Math.abs(seconds); const way = seconds < 0 ? -1 : 1;
  t = ((t % 24) + 24) % 24;
  for (let i = 0; i < 40000 && left > 1e-9; i++) {
    let to = 24;      // hours to the next place where the pace changes its rule
    for (let k = 0; k < MARKS.length; k++) { const d = (((MARKS[k] - t) * way) % 24 + 24) % 24; if (d > 1e-7 && d < to) to = d; }
    const probe = (t + way * Math.min(to / 2, 1e-4) + 24) % 24, h = Math.abs(((probe - NOON + 36) % 24) - 12), flat = h < HI || h > LO;
    let sec, hours;
    if (flat) { const r = isDay(probe) ? dayRate : nightRate; sec = Math.min(left, to / r); hours = sec * r; }
    else {
      sec = Math.min(left, .25); hours = sec * rateAt((t + way * sec * rateAt(t) / 2 + 24) % 24);      // the pace half way through the step
      if (hours > to) { sec *= to / hours; hours = to; }
    }
    t = (t + way * hours + 24) % 24; left -= sec;
  }
  return t;
}
// real seconds of a whole day and night
export function cycleSeconds() { let s = 0; for (let t = 0; t < 24; t += .002) s += .002 / rateAt(t + .001); return s; }

// what sort of dawn and dusk day n brings; the same day always gives the same
const hash = (n, k) => { let h = Math.imul(n | 0, 374761393) ^ Math.imul(k + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const half = (n, k, out) => {
  const u = hash(n, k);      // how strong: a quarter of the days are quiet, about one in eight is one to stop and look at
  out.q = u < .25 ? .12 + .2 * u / .25 : u > .875 ? .85 + .15 * (u - .875) / .125 : .35 + .35 * (u - .25) / .625;
  out.tint = hash(n, k + 1);      // 0 orange .. 1 rose
  out.cloud = (hash(n, k + 2) - .5) * .24;
  out.veil = Math.max(0, hash(n, k + 3) * 1.8 - .8);      // thin high cloud, on fewer than half the days
  out.mist = hash(n, k + 4);      // low haze (read at dawn)
  return out;
};
export function dayLook(n, out = { day: 0, am: {}, pm: {} }) { out.day = n; half(n, 0, out.am); half(n, 16, out.pm); return out; }
