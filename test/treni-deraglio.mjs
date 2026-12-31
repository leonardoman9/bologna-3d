// node test/treni-deraglio.mjs — a train off its rails: the struck car first and the others one at a time, couplings
// that hold and bend no more than they can, all at rest before long, nothing inside platforms, other trains or past the
// walls under the ground; the player hurt by how hard it was; the line cleared once far away.
import { scene } from './treni-scene.mjs';
const { at, local } = await import('../lib/station-plan.js'), { PLATFORMS } = await import('../lib/binari-surface.js'), { edge0, edge1, AV } = await import('../lib/binari-plan.js');
let fails = 0; const ok = (pass, what) => { console.log(pass ? 'ok  ' : 'NO  ', what); if (!pass) fails++; };
const S = await scene(), { ctx, runs, drive } = S;
const hurts = []; ctx.hurt = { health: 1, hit(a, x, z, blow) { hurts.push([a, blow]); this.health -= a; } };
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// how deep a point of any car of the run is inside a platform (or past the walls of the underground station)
function sunk(r) {
  let worst = 0;
  for (const c of r.own) for (let k = -.95; k <= 1; k += .475) for (const side of [-1, 1]) {
    const cs = Math.cos(c.turn), sn = Math.sin(c.turn), x = c.x + cs * k * c.L / 2 + sn * side * c.hw, z = c.z - sn * k * c.L / 2 + cs * side * c.hw, [u, d] = local(x, z);
    if (c.av) { if (u > AV.u0 && u < AV.u1) { for (const [a, b] of AV.platforms) if (d > a && d < b) worst = Math.max(worst, Math.min(d - a, b - d)); worst = Math.max(worst, AV.pits[0][0] - d, d - AV.pits.at(-1)[1]); } }
    else for (const p of PLATFORMS) if (u > p.u0 && u < p.u1) { const a = edge0(p, u), b = edge1(p, u); if (d > a && d < b) worst = Math.max(worst, Math.min(d - a, b - d)); }
  }
  return worst;
}
// follow a wreck until it lies still
function follow(v) {
  const q = { t: 0, gap: 0, bend: 0, deep: 0, order: [], out: 0 };
  while (!v.rest && q.t < 40) {
    drive.update(1 / 60); q.t += 1 / 60;
    for (let i = 0; i + 1 < v.off.length; i++) { const a = v.off[i], b = v.off[i + 1]; if (a.held && b.held) continue;
      const ha = v.cars[i].L / 2, hb = v.cars[i + 1].L / 2;
      q.gap = Math.max(q.gap, Math.hypot(a.x + Math.sin(a.yaw) * ha - (b.x - Math.sin(b.yaw) * hb), a.z + Math.cos(a.yaw) * ha - (b.z - Math.cos(b.yaw) * hb)));
      q.bend = Math.max(q.bend, Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)))); }
    v.off.forEach((o, i) => { if (!o.held && !q.order.includes(i)) q.order.push(i); });
    q.deep = Math.max(q.deep, sunk(v.r));
  }
  return q;
}
const lead = r => r.own.reduce((a, c) => c.x > a.x ? c : a);
function far() { Object.assign(ctx.player, { x: 0, z: 0 }); for (let i = 0; i < 90; i++) drive.update(1 / 60); }
function lorry(r, speed) {
  const c = lead(r), [u, d] = local(c.x, c.z), [x, z] = at(u + c.L / 2 + .4, d + .5), o = { t: { mass: 7000 }, x, z };
  o.m = { kind: 'car', x, z, hw: 1.2, hl: 3.4, vx: 0, vz: 0, ref: o }; ctx.movers.list = [o.m]; r.v = speed; drive.update(1 / 60); ctx.movers.list = [];
}
function report(name, v, q) {
  ok(v.rest && q.t < 20, `${name}: fermi dopo ${q.t.toFixed(1)} s`);
  ok(q.gap < .5 && q.bend < .82, `${name}: agganci entro ${q.gap.toFixed(2)} m, piega massima ${q.bend.toFixed(2)} rad`);
  ok(q.deep < .35, `${name}: dentro banchine o muri al massimo ${q.deep.toFixed(2)} m`);
  console.log('      fuori dai binari:', q.order.join(' '), '| rollio', v.cars.map(c => c.roll.toFixed(1)).join(' '));
}

// 1. driving into a lorry
const r = runs.runs[0], home = r.own.map(c => [c.x, c.z]);
drive.take(r, 1); Object.assign(ctx.player, { x: lead(r).x, z: lead(r).z + 20 }); lorry(r, 14);
let v = r.wreck; ok(!!v && r.phase === 'manual' && !drive.held.length, 'camion a 14 m/s: il treno deraglia');
let q = follow(v); report('camion', v, q);
ok(q.order[0] === 0 && q.order.every((n, i) => n === i), 'prima la testa, poi le altre in fila');
for (let i = 0; i < 120; i++) drive.update(1 / 60);
ok(!drive.run && !hurts.length, 'il guidatore è messo fuori; una frenata così non ferisce');
ok(drive.blocks(runs.runs[1]) === false, 'un treno di un altro binario non si ferma');
far(); ok(!r.wreck && !drive.wrecks.list.length && r.own.every(c => !c.roll && !c.wreck), 'giocatore lontano: la linea è sgombra e il treno torna in orario');

// 2. blasts
const blast = (c, deep) => { const [u, d] = local(c.x, c.z), [x, z] = at(u + 1, d + c.hw + .5); ctx.bus.emit('impact', { x, z, r: 4, by: 'explosion', deep }); };
const b = runs.runs[3]; b.phase = 'stop'; b.v = 0;
const c = b.own[2]; Object.assign(ctx.player, { x: c.x, z: c.z + 40 });
blast(c); ok(!b.wreck, 'treno fermo, un razzo: resta sui binari');
const t0 = performance.now(); while (performance.now() - t0 < 80);
blast(c); v = b.wreck; ok(!!v, 'un secondo razzo sulla stessa carrozza entro 3 s: deraglia');
if (v) { q = follow(v); ok(v.rest && v.off.filter(o => !o.held).length === 1 && Math.abs(c.roll) > 1.3, `si rovescia solo quella (${c.roll.toFixed(2)} rad)`); }
far();
// on the move
const m = runs.runs[5]; drive.take(m, 1); Object.assign(ctx.player, { x: lead(m).x, z: lead(m).z + 20 }); m.v = 9; blast(m.own[4]);
v = m.wreck; ok(!!v, 'treno in moto a 9 m/s colpito di fianco: deraglia'); if (v) report('razzo', v, follow(v));
for (let i = 0; i < 120; i++) drive.update(1 / 60); far();

// 3. under the ground
const av = runs.runs[11]; ctx.binari = { state: { inside: true, y: -23 }, jump() {}, resume() {} };
drive.take(av, 1); Object.assign(ctx.player, { x: lead(av).x, z: lead(av).z }); av.v = 18; drive.wreck(av, 'prova');
v = av.wreck; ok(!!v, 'Alta Velocità a 18 m/s'); if (v) report('sottoterra', v, follow(v));
for (let i = 0; i < 120; i++) drive.update(1 / 60);
ok(!drive.run, 'fuori anche sottoterra');ok(!drive.run, 'fuori anche sottoterra'); far();
// struck by another train at speed: the driver is thrown about
const n = runs.runs[7]; n.phase = 'stop'; drive.take(n, 1); Object.assign(ctx.player, { x: lead(n).x, z: lead(n).z + 20 }); hurts.length = 0; ctx.hurt.health = .3; n.v = 16; drive.wreck(n, 'prova', { speed: 3 });
for (let i = 0; i < 60 * 20; i++) drive.update(1 / 60);
ok(hurts.length === 1 && hurts[0][0] > 0 && ctx.hurt.health >= .2 - 1e-9, `da 16 a 3 m/s di colpo: ferito (${hurts[0]?.[0].toFixed(2)}) ma mai ucciso`);
console.log(fails ? `${fails} prove fallite` : 'tutto a posto'); process.exit(fails ? 1 : 0);
