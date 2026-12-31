// Dawns and dusks without a browser: the pace of the clock, the days, the colours. node test/sky.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url).href, ctx) : next(spec, ctx) });
import * as D from '../lib/sky-dusk.js';
import { PAL, skyColor } from '../lib/sky-palette.js';

const near = (a, b, tol, what) => assert.ok(Math.abs((((a - b) % 24) + 36) % 24 - 12) < tol, `${what}: ${a} vs ${b}`);
// noon and deep night are outside the window: nothing new there
for (const t of [12, 13.2, 1, 3, 23.5, 10]) assert.equal(D.windowAt(D.elevation(t)), 0, `no window at ${t}`);
// outside the windows after() is the plain product it replaces, to the last bit
for (const [t, s] of [[12, 145], [10, 25], [1, 145], [14, -60], [23.9, 80]]) near(D.after(t, s), (t + s * D.rateAt(t) + 24) % 24, 1e-9, `plain at ${t}`);
// across a window it agrees with the running clock, stepped frame by frame
const run = (t, s) => { for (let left = s; left > 1e-9; left -= 1 / 60) t = D.after(t, Math.min(1 / 60, left)); return t; };
for (const [t, s] of [[17.5, 300], [18.9, 145], [4.5, 400], [6.5, 120], [20, 200]]) {
  near(D.after(t, s), run(t, s), .004, `clock and board from ${t} over ${s} s`);
  near(D.after(D.after(t, s), -s), t, .004, `there and back from ${t}`);
  // two hops arrive where one does (a train's departure worked out before the window and read inside it)
  near(D.after(D.after(t, s / 3), s * 2 / 3), D.after(t, s), .004, `in two hops from ${t}`);
}
const cycle = D.cycleSeconds();
let warm = 0, horizon = 0; for (let t = 13.2; t < 24; t += .001) { const e = D.elevation(t), s = .001 / D.rateAt(t); if (e < .24 && e > -.1) warm += s; if (Math.abs(e) < .03) horizon += s; }
console.log(`cycle ${(cycle / 60).toFixed(1)} min, warm evening light ${warm.toFixed(0)} s, sun on the horizon ${horizon.toFixed(0)} s`);
assert.ok(cycle > 24 * 60 && cycle < 27 * 60); assert.ok(warm > 170); assert.ok(horizon > 32);

// the same day, the same sky; five days running, five different evenings; the great ones rare
assert.deepEqual(D.dayLook(7), D.dayLook(7));
assert.equal(new Set([0, 1, 2, 3, 4].map(n => JSON.stringify(D.dayLook(n).pm))).size, 5);
let great = 0, quiet = 0; const N = 4000; for (let n = 0; n < N; n++) { const q = D.dayLook(n).pm.q; if (q >= .85) great++; if (q < .35) quiet++; }
console.log(`great evenings ${(great / N * 100).toFixed(1)}%, quiet ${(quiet / N * 100).toFixed(1)}%`);
assert.ok(great / N < .16); assert.ok(quiet / N > .2);

// no bright violet, on any ramp, height or day
const hsl = ([r, g, b]) => { const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2; let h = 0; if (d) h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
let worst = 0; const out = [0, 0, 0];
for (const half of ['am', 'pm']) for (const what of Object.keys(PAL[half])) for (let n = 0; n < 200; n++) for (let e = -.2; e <= .35; e += .01) {
  const [h, s] = hsl(skyColor(half, what, e, D.dayLook(n)[half], out));
  if (h > 250 && h < 325) worst = Math.max(worst, s);
}
console.log(`most saturated violet ${(worst * 100).toFixed(0)}%`);
assert.ok(worst <= .35);
// the board and the arriving trains: what later() of lib/train-run.js works out before a window comes true inside it
{ let t = 18.4; const dep = D.after(t, 500); let s = 0; while (((dep - t + 36) % 24) - 12 > 0) { t = D.after(t, 1 / 30); s += 1 / 30; assert.ok(s < 600, 'the train never leaves'); }
  assert.ok(Math.abs(s - 500) < 2, `left after ${s.toFixed(1)} s instead of 500`); }
// the bells ring once at each third hour, window or not
{ const { crossedHour } = await import('../layers/church-bells.js').catch(() => ({})); if (crossedHour) { let t = 17, n = 0; const clock = { playing: true, held: false, minutesPerSecond: 1 };
    while (t < 22) { const u = D.after(t, 1 / 30); clock.minutesPerSecond = D.rateAt(u) * 60; if (crossedHour(t, u, 1 / 30, clock) && Math.floor(u) % 3 === 0) n++; t = u; } assert.equal(n, 2, 'bells at 18 and 21'); console.log('bells: ok'); } }
console.log('sky: ok');
