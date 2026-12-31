// node test/cadute.mjs — the bodies that fall (lib/ragdoll.js), without a browser: a hand-made world, a fixed seed, many falls
// per case. It does not see what is drawn: that is the pictures' job.
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url), at = f => new URL(f, root).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const { Ragdolls } = await import(at('lib/ragdoll.js')), { POSE } = await import(at('lib/people-pose.js')), { Geo } = await import(at('lib/geo.js')), { Solids } = await import(at('lib/people-phys.js')), { K } = await import(at('lib/people-pose.js')), { floors } = await import(at('lib/places.js'));
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

const person = (o = {}) => ({ x: 0, z: 0, y: 0, yaw: Math.random() * 6.28, scale: 1, seed: Math.random(), fl: 0, pose: Float32Array.from(o.pose || POSE.stand), row: new Float32Array(64), ...o, ...o.pose && { pose: Float32Array.from(o.pose) } });
const world = (geo = new Geo(), more = {}) => ({ geo, quality: 2, bus: { emit() {} }, ...more });
const q = (a, k) => a.slice().sort((u, v) => u - v)[Math.min(a.length - 1, Math.floor(a.length * k))];
// steps the body until it comes to rest; returns the seconds it took
function settle(d, p, each) { let t = 0; while (t < 25) { each?.(); t += 1 / 60; if (d.step(p, 1 / 60)) break; } return t; }
const nan = x => x.some(v => !Number.isFinite(v));
const BLAST = { h: 1.1, spread: 1.4, base: .7, up: 1 };

// ---- C1: each on its own level
{
  const fall = (y0, y1, fl = 0, far = 1) => {
    const geo = new Geo(); if (fl < 0) { floors(geo); geo.addStorey({ has: () => true, floor: (x, z, y) => fl <= y + .75 ? fl : null }); } if (y0 !== null) geo.addWall([-30, -.8 * far], [30, -.8 * far], 0, null, y0, y1);
    const D = []; let bad = 0; seed = 7;
    for (let n = 0; n < 200; n++) { const d = new Ragdolls(world(geo), []), p = person({ fl }); d.start(p, 0, -5, BLAST); settle(d, p); const x = p.rag.x; if (nan(x)) bad++; let far = 0; for (let i = 2; i < 39; i += 3) far = Math.min(far, x[i]); D.push({ mid: -p.z, far: -far }); }
    return { mid: q(D.map(v => v.mid), .5), far: q(D.map(v => v.far), .99), bad };
  };
  const free = fall(null), under = fall(-9, -5), over = fall(5, 9), own = fall(undefined, undefined), below = fall(-9, -5, -8);
  check('un muro di sotto non ferma chi cade in strada', Math.abs(under.mid - free.mid) < .3, `${under.mid.toFixed(2)} m, senza muro ${free.mid.toFixed(2)} m`);
  check('un muro di sopra non ferma chi cade in strada', Math.abs(over.mid - free.mid) < .3, `${over.mid.toFixed(2)} m`);
  check('un muro del proprio piano ferma tutto il corpo, anche i due capi', own.far < .82, `il punto più in là è a ${own.far.toFixed(2)} m, muro a 0,80`);
  check('chi è sotto trova i muri di sotto', below.far < .82, `${below.far.toFixed(2)} m`);
  check('nessun NaN', !(free.bad + under.bad + over.bad + own.bad + below.bad));
}

// the same for whoever is posed and not simulated (lib/people-phys.js)
{
  const geo = new Geo(); geo.addWall([-30, -1], [30, -1], 0, null, -9, -5); const S = new Solids(world(geo), []);
  const p = person(); p.vx = 0; p.vz = -4; S.move(p, 0, -2);
  const u = person({ fl: -8 }); u.vx = 0; u.vz = -4; S.move(u, 0, -2);
  check('chi è in posa fissa trova solo i muri del suo piano', Math.abs(p.z + 2) < .01 && u.z > -.75, `in strada ${p.z.toFixed(2)}, sotto ${u.z.toFixed(2)}`);
}

// ---- C2: the floor under every point
const RAD = [.11, .11, .09, .09, .11, .06, .06, .05, .05, .07, .07, .06, .06];
const stepped = (h, storey) => { const geo = new Geo(); floors(geo); geo.addSurface(h); if (storey) geo.addStorey(storey); return geo; };
// how far each point of a body at rest is over (+) or inside (-) the floor under it
function gaps(geo, p) { const x = p.rag.x, out = []; for (let i = 0; i < 13; i++) { const y = p.fl + x[i*3+1]; out.push(y - RAD[i] * p.scale - geo.floor(x[i*3], x[i*3+2], y)); } return out; }
for (const [name, up] of [['in su', 1], ['in giù', -1]]) {
  const h = (x, z) => Math.max(0, Math.min(40, Math.floor((6 - up * z) / .3) * (up > 0 ? 1 : 1))) * .16, geo = stepped(h);
  const sunk = [], high = []; let bad = 0, asked = 0, frames = 0; seed = 11;
  for (let n = 0; n < 200; n++) {
    const d = new Ragdolls(world(geo), []), p = person(); p.fl = geo.floor(0, 0); d.start(p, 0, n % 2 ? -2.5 : 2.5, { h: 1.5, spread: .5, base: .15, up: .4 });
    let t = 0; while (t < 25) { t += 1 / 60; frames++; const done = d.step(p, 1 / 60); if (done) break; }
    asked += d.asked; if (nan(p.rag.x)) bad++;
    const g = gaps(geo, p); sunk.push(Math.min(...g)); high.push(Math.max(g[0], g[1], g[4], g[11], g[12]));
  }
  check(`scala ${name}: nessun punto più di 6 cm dentro il gradino`, q(sunk, .02) > -.06, `peggiore ${q(sunk, 0).toFixed(3)} m, 2° percentile ${q(sunk, .02).toFixed(3)}`);
  check(`scala ${name}: testa, bacino e piedi non oltre 20 cm sopra`, q(high, .9) < .2, `mediana ${q(high, .5).toFixed(2)} m, p90 ${q(high, .9).toFixed(2)}`);
  check(`scala ${name}: nessun NaN, richieste di pavimento contate`, !bad, `${(asked / frames).toFixed(1)} per corpo per fotogramma`);
}
{ // over a parapet: 1.5 m down to the street; against a step 1 m high: stopped like a wall
  const roof = stepped((x, z) => z > -.6 ? 1.5 : 0), d = new Ragdolls(world(roof), []), p = person({ fl: 1.5 });
  d.start(p, 0, -6, BLAST); const before = p.fl; let steady = true; while (!d.step(p, 1 / 60)) steady &&= p.fl === before; d.settle(p);
  check('dal bordo si cade davvero, il pavimento del corpo cambia solo a riposo', p.z < -1 && Math.abs(p.fl) < .02 && steady, `z ${p.z.toFixed(2)}, pavimento ${p.fl.toFixed(2)}`);
  const step = stepped((x, z) => z < -1 ? 1 : 0); let inside = 0, top = 0; seed = 3;
  for (let n = 0; n < 100; n++) { const d = new Ragdolls(world(step), []), p = person(); d.start(p, 0, -3, { h: .7, spread: .6, base: .3, up: .2 }); settle(d, p); inside = Math.min(inside, ...gaps(step, p)); top = Math.max(top, p.fl + p.rag.floor[0]); }
  // (the head and trunk of somebody standing are over a metre up: they may well come to lie on top of it)
  check('contro uno scalino alto un metro: nessuno ci finisce dentro, il bacino non ci sale', inside > -.06 && top < .01, `il peggiore dentro di ${(-inside).toFixed(3)} m`);
}
{ // down a stairwell: the storey takes the body, the street over it is open
  const geo = stepped(() => 0, { has: (x, z) => z < -.6 && z > -8, cut: (x, z) => z < -.6 && z > -8, floor: (x, z, y) => -3 <= y + .75 ? -3 : null }), d = new Ragdolls(world(geo), []), p = person();
  d.start(p, 0, -4, BLAST); settle(d, p); const g = p.rag.x[1] + p.fl; d.settle(p);
  check('dentro un\'apertura si cade al piano di sotto, e la figura non salta', Math.abs(p.fl + 3) < .05 && Math.abs((.95 - p.pose[K.drop]) + p.fl - g) < .25, `pavimento ${p.fl.toFixed(2)}, bacino a ${g.toFixed(2)}`);
}
{ // a place of their own with its floor (the trains, below the station)
  const d = new Ragdolls(world(), []), p = person({ fl: 1.2, own: { floor: () => 1.2, room: () => true } }); d.start(p, 0, -3, BLAST); settle(d, p); d.settle(p);
  check('in una carrozza si resta sul suo pavimento', Math.abs(p.fl - 1.2) < .02);
}

// ---- C3: arms
function arms(d, p) {
  const x = p.rag.x, F = d.frame(x), out = [];
  for (const [a, b] of [[2, 5], [3, 6]]) { const v = [0, 1, 2].map(j => x[b*3+j] - x[a*3+j]), l = Math.hypot(...v); out.push(Math.acos(Math.max(-1, Math.min(1, -(v[0]*F[3] + v[1]*F[4] + v[2]*F[5]) / l))) * 57.3); }
  return out;
}
for (const [name, vx, vz, hit, car] of [['auto a 50 km/h', 0, -5.9, { h: .55, spread: .5, base: .2, up: .98 }, 14], ['auto a 20 km/h', 0, -2.5, { h: .55, spread: .5, base: .2, up: .42 }], ['scoppio', 0, -9, { h: 1.1, spread: 1.4, base: .7, up: 2.6 }], ['morte', 0, -1.6, { h: 1.5, spread: .5, base: .15, up: .2 }]]) {
  const A = [], T = [], D = []; let bad = 0; seed = 5;
  for (let n = 0; n < 200; n++) {
    const V = car ? [{ kind: 'car', x: 0, z: 3, yaw: 0, hw: .9, hl: 2.2, vx: 0, vz: -car }] : [], d = new Ragdolls(world(), V), p = person(); d.start(p, vx, vz, hit);
    T.push(settle(d, p, () => { for (const m of V) m.z += m.vz / 60; })); if (nan(p.rag.x)) bad++; const [l, r] = arms(d, p); A.push(l, r); D.push(Math.abs(l - r));
  }
  const wide = A.filter(a => a > 75).length / A.length;
  check(`braccia, ${name}: mediana tra 20 e 50 gradi`, q(A, .5) > 18 && q(A, .5) < 50, `${q(A, .5).toFixed(0)} gradi, p90 ${q(A, .9).toFixed(0)}`);
  check(`braccia, ${name}: oltre 75 gradi in meno del 5%`, wide < .05, `${(wide * 100).toFixed(1)}%`);
  check(`braccia, ${name}: destra e sinistra diverse, tutti fermi entro 5 s`, q(D, .5) > 4 && q(T, 1) <= 5 && !bad, `differenza mediana ${q(D, .5).toFixed(0)} gradi, fermi al più in ${q(T, 1).toFixed(2)} s`);
}

// ---- C4: every vehicle goes over whoever lies in the road
for (const [kind, hw, hl] of [['car', .9, 2.2], ['bus', 1.25, 6], ['tram', 1.2, 9], ['moto', .4, 1.05], ['bike', .3, .9]]) {
  const D = [], H = []; let bad = 0, ran = 0; seed = 13;
  for (const v of [1.5, 3, 8, 14, 26]) for (let n = 0; n < 40; n++) {
    const m = { kind, x: (Math.random() - .5) * hw * 1.4, z: hl + 3, yaw: 0, hw, hl, vx: 0, vz: -v }, d = new Ragdolls(world(new Geo(), { bus: { emit: () => ran++ } }), [m]), p = person({ pose: n & 1 ? POSE.back : POSE.front });
    d.start(p, 0, 0, { h: .2, spread: .6, base: 0 }); p.rag.lying = true; const x0 = p.x, z0 = p.z; let h = 0;
    for (let t = 0; t < (2 * hl + 6) / v + 2; t += 1 / 60) { m.z += m.vz / 60; d.step(p, 1 / 60); h = Math.max(h, p.rag.x[1]); }
    if (nan(p.rag.x)) bad++; D.push(Math.hypot(p.x - x0, p.z - z0)); H.push(h);
  }
  check(`${kind} da 5 a 94 km/h: passa sopra senza trascinare`, q(D, 1) < .7 && q(H, 1) < .5 && !bad, `spostamento mediano ${q(D, .5).toFixed(2)} m, massimo ${q(D, 1).toFixed(2)}, alto al più ${q(H, 1).toFixed(2)}, ${ran} sobbalzi`);
}
{ // a standing person hit at 94 km/h: what a vehicle leaves going upwards (mean of the points; the bones add a little)
  seed = 17;
  for (const [kind, hw, hl] of [['car', .9, 2.2], ['moto', .4, 1.05], ['bus', 1.25, 6], ['tram', 1.2, 9]]) {
    const V = [];
    for (let n = 0; n < 60; n++) { const m = { kind, x: 0, z: hl + .8, yaw: 0, hw, hl, vx: 0, vz: -26 }, d = new Ragdolls(world(), [m]), p = person(); d.start(p, 0, -7, { h: .55, spread: .5, base: .2, up: 1.1 }); let best = 0;
      for (let t = 0; t < 3; t += 1 / 60) { m.z += m.vz / 60; d.step(p, 1 / 60); let u = 0; for (let i = 1; i < 39; i += 3) u += (p.rag.x[i] - p.rag.o[i]) * 120; best = Math.max(best, u / 13); }
      V.push(best); }
    check(`investito in piedi (${kind}, 94 km/h): niente lancio in aria (le ossa aggiungono qualcosa al limite di 3 m/s)`, q(V, .5) < 5 && q(V, 1) < 10, `mediana ${q(V, .5).toFixed(1)}, massimo ${q(V, 1).toFixed(1)} m/s`);
  }
}

// ---- C5: when many go down
{
  for (const [quality, max] of [[0, 10], [1, 14], [2, 18]]) { const ctx = world(); ctx.quality = quality; const d = new Ragdolls(ctx, []); let n = 0; for (let i = 0; i < 30; i++) if (d.start(person({ x: i * 3 }), 0, -5, BLAST)) n++; check(`qualità ${quality}: al più ${max} corpi`, n === max && d.n === max && d.list.length === max); }
  const ctx = world(); ctx.quality = 0; const d = new Ragdolls(ctx, []), P = [], left = []; d.onFull = p => { left.push(p); d.settle(p); };
  for (let i = 0; i < 10; i++) { const p = person({ x: i * 3 }); d.start(p, 0, -5, BLAST); P.push(p); }
  P.forEach((p, i) => { p.rag.quiet = 0; p.rag.x[1] = .1; }); P[2].rag.quiet = .15; P[5].rag.quiet = .3; P[7].rag.quiet = .4; P[7].held = true; P[8].rag.quiet = .5; P[8].rag.x[1] = 1.4;
  const taken = d.start(person({ x: 90 }), 0, -5, BLAST);
  check('il posto si prende al più quieto a terra, mai a chi è in spalla o in aria', taken && left.length === 1 && left[0] === P[5] && !P[5].rag && P[7].rag && P[8].rag && d.n === 10);
  P[2].rag.quiet = 0; d.list.at(-1).rag.quiet = 0;
  check('se nessuno è quieto, niente posto', !d.start(person(), 0, -5, BLAST) && d.n === 10);
  const spread = V => Math.max(...V.flatMap(v => [v[K.aLo], v[K.aRo]]));
  check('pose fisse: braccia raccolte, quattro diverse per caso', [POSE.flails, POSE.backs, POSE.fronts].every(V => V.length === 4 && spread(V) <= .51 && new Set(V.map(v => v.join())).size === 4));
}
{ // 18 bodies on a stair: the time of a frame, and no memory piling up
  const geo = stepped((x, z) => Math.max(0, Math.min(40, Math.floor((6 - z) / .3))) * .16), d = new Ragdolls(world(geo), []), P = [];
  for (let i = 0; i < 18; i++) { const p = person({ x: i * .8 - 7, fl: geo.floor(0, 0) }); d.start(p, 0, -2.5, BLAST); P.push(p); }
  const again = p => { d.jab(p, p.rag.x[0], p.rag.x[1], p.rag.x[2], 1, 2, -1, 1); };
  const run = n => { for (let f = 0; f < n; f++) for (const p of P) { if (f % 90 === 0) again(p); d.step(p, 1 / 60); } };
  run(600); globalThis.gc?.(); const m0 = process.memoryUsage().heapUsed, asked = d.asked, t0 = performance.now(); run(1200); const ms = (performance.now() - t0) / 1200;
  run(8200); globalThis.gc?.(); const grown = (process.memoryUsage().heapUsed - m0) / 1e6;
  check('18 corpi su una scala: meno di 0,3 ms per fotogramma', ms < .3, `${ms.toFixed(3)} ms, ${((d.asked - asked) / 9400).toFixed(0)} richieste di pavimento`);
  check('memoria stabile dopo 10.000 fotogrammi', !globalThis.gc || grown < 8, `${grown.toFixed(1)} MB${globalThis.gc ? '' : ' (non giudicata: serve node --expose-gc)'}`);
}

console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
