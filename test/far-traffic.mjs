// node test/far-traffic.mjs — the pretend traffic far off (lib/far-traffic.js) and its data (data/traffic-far.bin), without
// a browser.
import { readFileSync } from 'node:fs';
import { read, UNIT } from '../lib/far-data.js';
import { FarTraffic, CAPS } from '../lib/far-traffic.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const file = readFileSync(new URL('../data/traffic-far.bin', import.meta.url)), D = read(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

// ---- the data
check('strade grandi di tutta la città', D.n > 4000 && D.m > 20000 && file.length < 300000, `${D.n} tratti, ${D.m} punti, ${file.length} byte`);
const endX = (i, end) => D.p[(D.first[i] + (end ? D.count[i] - 1 : 0)) * 2] * UNIT, endZ = (i, end) => D.p[(D.first[i] + (end ? D.count[i] - 1 : 0)) * 2 + 1] * UNIT;
let wrong = 0, apart = 0, none = 0, ways = 0;
for (let i = 0; i < D.n; i++) for (const [list, lanes, end] of [[D.nextB, D.lf, 1], [D.nextA, D.lb, 0]]) {
  if (!lanes[i]) { if (list[i] !== -1) wrong++; continue; }
  ways++; const v = list[i]; if (v < 0) { none++; continue; }
  const j = v >> 1, back = v & 1; if (!(back ? D.lb : D.lf)[j]) wrong++;
  if (Math.hypot(endX(j, back ? 1 : 0) - endX(i, end), endZ(j, back ? 1 : 0) - endZ(i, end)) > 1) apart++;
}
check('nessun tratto successivo contro un senso unico', wrong === 0, `${wrong}`);
check('il tratto successivo comincia dove finisce questo', apart === 0, `${apart}`);
check('quasi tutte le strade continuano', none < ways * .1, `${none} senza seguito su ${ways}`);

// ---- the cars
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const far = new FarTraffic(D, null, random), arrays = [far.edge, far.x, far.z, far.fade, far.all, far.rim];
// what each car shows in a frame: the light of one lamp of a pair
const light = new Float32Array(far.edge.length), before = new Float32Array(far.edge.length), who = new Float64Array(far.edge.length).fill(-1), px = new Float32Array(far.edge.length), pz = new Float32Array(far.edge.length);
let now = -1, drawn = 0, bad = 0; const lamps = far.lamps.bind(far);
const sink = { push: (x, y, z, size, r, g, b) => { if (![x, y, z, r, g, b].every(Number.isFinite)) bad++; light[now] += r / 2; drawn++; } };
far.lamps = (c, ...a) => { now = c; lamps(c, ...a); };
const state = { x: -272, z: 831, cx: -272, cz: 831, night: 1, quality: 2, hour: 18.5, density: 1, radius: 290, open: false, mode: 'walk', beyond: 0 };
let near = 0, step = 0, leap = 0, against = 0, over = 0, popped = 0, dim = 0;
const run = (seconds, move = 0) => {
  for (let f = 0; f < seconds * 60; f++) {
    state.x += move / 60; state.cx = state.x; light.fill(0); far.update(1 / 60, state, sink);
    for (let c = 0; c < far.edge.length; c++) {
      const e = far.edge[c], born = e >= 0 && who[c] !== far.seed[c];
      if (e >= 0) {
        if (!Number.isFinite(far.x[c] + far.z[c])) bad++;
        if (!far.lanes(e, far.dir[c]) || far.lane[c] >= far.lanes(e, far.dir[c]) || far.lane[c] < 0) against++;
        if (light[c] > .004 && Math.hypot(far.x[c] - state.x, far.z[c] - state.z) < far.FLOOR) near++;
        if (!born && f) { const m = Math.hypot(far.x[c] - px[c], far.z[c] - pz[c]); if (m > D.kmh[e] / 3.6 * 1.1 / 60 + .6) leap++; }
      }
      // (a place freed or filled again counts as going to and coming from nothing)
      if (f) { const was = born ? 0 : before[c], is = born ? 0 : light[c]; if (Math.abs(is - was) > step) step = Math.abs(is - was); if (born) { if (light[c] > .1) popped++; if (before[c] > .1) popped++; } if (e < 0 && before[c] > .1) popped++; }
      before[c] = light[c]; who[c] = e < 0 ? -1 : far.seed[c]; px[c] = far.x[c]; pz[c] = far.z[c];
    }
    if (far.count > CAPS[2] + 64) over++;
  }
};
run(1); const full = far.count;
check('subito dopo l’avvio le strade sono popolate', full > 80 && full <= CAPS[2], `${full} auto, obiettivo ${far.target}`);
run(600);
check('10 minuti fermi: nessun NaN', bad === 0 && drawn > 0);
check('nessuna luce sotto i 330 m', near === 0 && far.FLOOR === 330, `${near}`);
check('sensi unici e corsie rispettati', against === 0, `${against}`);
check('la luce di un’auto non cambia mai di più di 0,1 in un fotogramma', step <= .1, step.toFixed(3));
check('nessuna auto si accende o si spegne di colpo', popped === 0, `${popped}`);
check('nessuno scatto di posizione', leap === 0, `${leap}`);
check('le auto restano in strada', far.count > far.target * .7, `${far.count} su ${far.target}`);
step = popped = leap = near = 0; run(60, 14);
check('in movimento (14 m/s): stessi limiti', step <= .1 && popped === 0 && leap === 0 && near === 0, `luce ${step.toFixed(3)}, scatti ${popped}/${leap}, vicine ${near}, ${far.count} auto`);
check('stessi vettori dopo oltre 10.000 passi', [far.edge, far.x, far.z, far.fade, far.all, far.rim].every((a, i) => a === arrays[i]));
state.quality = 0; run(20); check('qualità bassa: al massimo 120', far.count <= CAPS[0] + 8, `${far.count}`); state.quality = 2;
state.hour = 3; run(5); const nightly = far.target; state.hour = 18.5; run(5); check('meno auto a notte fonda, mai meno di un quarto', nightly < far.target && nightly >= Math.floor(far.target * .24), `${nightly} / ${far.target}`);
state.night = 0; run(1); check('di giorno niente auto finte', far.count === 0); state.night = 1;

// ---- the time it takes (node: the work of the processor, without drawing)
far.lamps = lamps; state.open = true; state.quality = 3; state.hour = 18.5; state.density = 4;
const sinkless = { push() {} }; for (let f = 0; f < 600; f++) far.update(1 / 60, state, sinkless);
const N = 6000, t0 = performance.now(); for (let f = 0; f < N; f++) far.update(1 / 60, state, sinkless);
const ms = (performance.now() - t0) / N; check('700 auto costano meno di 0,4 ms a fotogramma', far.count > 600 && ms < .4, `${far.count} auto, ${ms.toFixed(3)} ms`);

console.log(failed ? `${failed} falliti` : 'tutto a posto');
process.exit(failed ? 1 : 0);
