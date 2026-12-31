// node test/far-traffic.mjs — the pretend traffic far off (lib/far-traffic.js) and its data (data/traffic-far.bin), without
// a browser.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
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

// ---- weather and blasts
const bad2 = { x: -272, z: 831, cx: -272, cz: 831, night: 1, quality: 2, hour: 18.5, density: 2, radius: 290, open: false, mode: 'walk', beyond: 0, fog: 0, reach: 1e9 };
const sky = new FarTraffic(D, null, random); let sum = 0, pushed = 0, farthest = 0;
const meter = { push: (x, y, z, s, r) => { sum += r; pushed++; farthest = Math.max(farthest, Math.hypot(x - bad2.x, z - bad2.z)); } };
const frames = seconds => { for (let f = 0; f < seconds * 60; f++) { sum = pushed = farthest = 0; sky.update(1 / 60, bad2, meter); } };
frames(5); const clearSum = sum, clearCount = sky.count; bad2.fog = .5; frames(1 / 60);
check('mezza nebbia: circa metà luce', Math.abs(sum / clearSum - .5) < .08, (sum / clearSum).toFixed(2));
bad2.fog = 1; frames(1);
check('nebbia fitta: nessuna auto, niente da calcolare né da disegnare', sky.count === 0 && pushed === 0);
bad2.fog = .25; bad2.reach = 750; frames(20);
check('neve: nessuna luce oltre quanto si vede', pushed > 0 && farthest < 753, `${farthest.toFixed(0)} m su ${clearCount} auto`);
bad2.fog = 0; bad2.reach = 1e9; frames(20);
let target = -1; for (let c = 0; c < sky.edge.length && target < 0; c++) if (sky.edge[c] >= 0 && Math.hypot(sky.x[c] - bad2.x, sky.z[c] - bad2.z) > 600) target = c;
const bx = sky.x[target], bz = sky.z[target], inside = () => { let n = 0; for (let c = 0; c < sky.edge.length; c++) if (sky.edge[c] >= 0 && Math.hypot(sky.x[c] - bx, sky.z[c] - bz) < 100) n++; return n; };
const was = inside(); sky.bang(bx, bz); frames(2);
check('uno scoppio toglie le auto lì attorno', was > 0 && inside() === 0, `${was} → ${inside()}`);
frames(60); check('e le strade restano chiuse', inside() === 0 && sky.shut.some(q => q === 1), `${inside()}`);
bad2.x = bad2.cx = bx + 2000; bad2.z = bad2.cz = bz; frames(1); check('lasciata la zona si riaprono', !sky.shut.some(q => q === 1));

// ---- changing hands with the real traffic: the real graph, the real code of lib/vehicles-ai.js and lib/car-lamps.js
const at = f => new URL('../' + f, import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const { Graph } = await import(at('lib/roadgraph.js')), AI = await import(at('lib/vehicles-ai.js')), { carLamps } = await import(at('lib/car-lamps.js')), { TYPES, ON } = await import(at('lib/vehicles.js'));
const G = new Graph({}); for (const k of JSON.parse(readFileSync(new URL('../data/graph/index.json', import.meta.url)))) G.add(k, JSON.parse(readFileSync(new URL(`../data/graph/${k}.json`, import.meta.url))));
const ctx = { graph: G, movers: { near: (x, z, r, out) => { out.length = 0; return out; }, add() {}, update() {} }, geo: { inBuilding: () => false, free: () => true } };
const T = Object.assign(Object.create(AI.Traffic.prototype), { ctx, graph: G, cars: [], metrics: { riders: 0 }, target: 500, stats: { adopted: 0 }, id: 0, now: 0, isShut: () => false, dress() {}, enterPath() {}, release() {}, think() {} });

// a pretend car near enough becomes a real one, where it stands and as it looks
const hand = new FarTraffic(D, null, random); let tried = 0, made = 0, worst = 0, looks = 0, last = -1e9, soon = 0, frame = 0;
hand.adopt = c => {
  if (frame - last < 11) soon++; last = frame; tried++;
  const x = hand.x[c], z = hand.z[c], v = T.adopt(D.id[hand.edge[c]], x, z, hand.dir[c], hand.lane[c], 14, hand.type[c], hand.seed[c], null); if (!v) return false;
  made++; worst = Math.max(worst, Math.hypot(v.x - x, v.z - z)); if (v.seed !== hand.seed[c] || Math.sin(v.yaw) * -hand.place(c) + Math.cos(v.yaw) * -hand.dirZ(c) < .7) looks++; T.cars.length = 0; return true;
};
const walker = { x: -272, z: 831, cx: -272, cz: 831, night: 1, quality: 2, hour: 18.5, density: 2, radius: 290, open: false, mode: 'walk', beyond: 0 };
for (frame = 0; frame < 60 * 240; frame++) { walker.x = walker.cx = -272 + 600 * Math.sin(frame / 60 * 14 / 600); hand.update(1 / 60, walker, { push() {} }); }
check('da finta a vera: stesso punto entro 1 m, stesso verso e aspetto', made > 20 && worst < 1 && looks === 0, `${made} passate su ${tried}, scarto ${worst.toFixed(2)} m, ${looks} diverse`);
check('al massimo una ogni 0,2 s', soon === 0, `${soon}`);

// a real car let go for its distance goes on as a pretend one, with its lamps where they were
const keep = new FarTraffic(D, null, random), viewer = { ...walker, x: 0, z: 0, cx: 0, cz: 0, density: 0, hour: 3, beyond: 9999 };
keep.update(1 / 60, viewer, { push() {} });
const hatch = TYPES.find(t => t.n === 'hatch'), seen = [], keepSink = { push: (x, y, z, s, r) => seen.push({ x, y, z, r }) };
let off = 0, dimmer = 0, taken = 0, lost = 0;
for (let n = 0; n < 200; n++) {
  const i = Math.floor(random() * D.n), e = G.edges.get(D.id[i]), dir = D.lf[i] ? 1 : -1, p = G.lane(e, dir, 0), o = {}; if (p.L < 30) continue; p.at(p.L / 2, o);
  const v = { x: o.x, z: o.z, yaw: Math.atan2(-o.dx, -o.dz), q: [p], t: hatch, type: TYPES.indexOf(hatch), seed: random(), hw: .9, hl: 2.1, v: 10, mode: 0, flags: ON.DRIVER | ON.LIGHTS, missing: 0 };
  // the viewer 460 m away, ahead of the car or behind it
  const way = n % 2 ? 1 : -1; viewer.x = viewer.cx = o.x + o.dx * 460 * way; viewer.z = viewer.cz = o.z + o.dz * 460 * way; keep.px0 = viewer.x; keep.pz0 = viewer.z; keep.R = 1200;
  seen.length = 0; carLamps({ last: null, models: null, halo() {} }, keepSink, v, v.x, 0, v.z, v.yaw, 460, viewer.cx, viewer.cz, 1); const real = seen.slice();
  keep.clear(); if (!keep.take(v, 460)) { lost++; continue; } taken++; seen.length = 0; keep.update(0, viewer, keepSink);
  if (seen.length !== real.length) { dimmer++; continue; }
  for (const q of real) { const m = seen.reduce((a, b) => Math.hypot(b.x - q.x, b.z - q.z) < Math.hypot(a.x - q.x, a.z - q.z) ? b : a); off = Math.max(off, Math.hypot(m.x - q.x, m.z - q.z)); if (Math.abs(m.r - q.r) > .1) dimmer++; }
}
check('da vera a finta: fari entro 1 m, stessa luce', taken > 100 && !lost && off < 1 && dimmer === 0, `${taken} auto, scarto ${off.toFixed(2)} m, ${dimmer} diverse`);
const stray = { x: 500, z: 0, yaw: 0, q: [{ e: { id: -5 }, dir: 1 }], t: hatch, type: 1, seed: .2, hw: .9, hl: 2, v: 8, mode: 0, flags: 3 };
viewer.x = viewer.cx = 0; viewer.z = viewer.cz = 0; keep.clear(); keep.px0 = 0; keep.pz0 = 0; keep.R = 1200; keep.take(stray, 500); const kept = keep.count; for (let f = 0; f < 120; f++) keep.update(1 / 60, viewer, { push() {} });
check('una vera su una strada minore va avanti un momento e si spegne', kept === 1 && keep.count === 0);
check('sotto la distanza di passaggio o rotta non diventa finta', !keep.take(stray, 300) && !keep.take({ ...stray, mode: 1 }, 500));

console.log(failed ? `${failed} falliti` : 'tutto a posto');
process.exit(failed ? 1 : 0);
