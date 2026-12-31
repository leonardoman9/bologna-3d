// node test/treni-urti.mjs — what a train meets: light things are shoved and take next to nothing off it, lorries, buses
// and other trains take their share by weight, and only above the thresholds of lib/train-impact.js the rails let go.
import { scene } from './treni-scene.mjs';
const { meet, together, rubbleAhead, DERAIL_OVER, BUS_MASS } = await import('../lib/train-impact.js'), { at, local } = await import('../lib/station-plan.js'), { TRAINS } = await import('../layers/treni.js');
let fails = 0; const ok = (pass, what) => { console.log(pass ? 'ok  ' : 'NO  ', what); if (!pass) fails++; };

// the second train of the list laid on the track of the first, 12 m beyond its eastern end
const A = TRAINS[0], B = TRAINS[1]; B.d = A.d; B.u = A.u + A.cars.reduce((s, c) => s + c[1], 0) + 12;
let S, ctx, runs, drive, r, other;
// a new station after every derailment
async function fresh() { S = await scene(); ({ ctx, runs, drive } = S); [r, other] = runs.runs; drive.take(r, 1); Object.assign(ctx.player, { x: r.own.at(-1).x, z: r.own.at(-1).z + 20 }); }
await fresh();
const M = r.own.reduce((s, c) => s + c.mass, 0), M2 = other.own.reduce((s, c) => s + c.mass, 0);
const lead = () => r.own.reduce((a, c) => c.x > a.x ? c : a);      // the car towards +u
const wrecks = () => S.events.filter(e => e[0] === 'audio' && e[1] === 'crash').length;
function against(kind, mass, speed) {
  const c = lead(); Object.assign(ctx.player, { x: c.x, z: c.z + 30 }); const o = { t: { mass }, x: 0, z: 0 }, [u, d] = local(c.x, c.z), [x, z] = at(u + c.L / 2 + .4, d + .5);
  const m = { kind, x, z, yaw: Math.PI / 2, hw: .9, hl: 2.1, vx: 0, vz: 0, ref: kind === 'bus' ? { r: null } : o }; o.x = x; o.z = z; o.m = m;
  ctx.movers.list = [m]; r.v = speed; drive.update(1 / 60);
  const v = r.v; ctx.movers.list = [];
  const [u2, d2] = local(o.x, o.z), [cu, cd] = local(lead().x, lead().z);
  return { v, out: kind === 'bus' || Math.abs(d2 - cd) >= c.hw + m.hw, off: !!r.wreck, loss: 1 - v / speed };
}
const rolling = speed => { r.v = speed; drive.update(1 / 60); return 1 - r.v / speed; };      // what rolling alone takes off it in a frame
for (const [name, mass] of [['una bici', 90], ['una moto', 250], ['un’auto', 1300]]) for (const speed of [5, 15, 30]) {
  const base = rolling(speed), q = against('car', mass, speed);
  ok(!q.off && q.loss - base < .005 && q.out, `${name} a ${speed} m/s: scansata, ${(100 * (q.loss - base)).toFixed(2)}% di velocità in meno, fuori dalla sagoma`);
}
for (const [name, kind, mass] of [['un camion', 'car', 7000], ['un autobus', 'bus', BUS_MASS]]) {
  let base = rolling(6); let q = against(kind, mass, 6);
  ok(!q.off && Math.abs(q.loss - base - mass / (M + mass)) < .004, `${name} a 6 m/s: resta sui binari e perde per massa (${(100 * q.loss).toFixed(1)}% su un treno di ${M / 1000} t)`);
  q = against(kind, mass, 10); ok(q.off, `${name} a 10 m/s (oltre ${DERAIL_OVER.heavy}): il treno deraglia`); await fresh();
}
ok(!meet(M, 7000, 8).derail && meet(M, 7000, 8.1).derail && !meet(M, 37000, 4, 'rail').derail && meet(M, 37000, 4.1, 'rail').derail && !meet(M, 1300, 60).derail, 'soglie: camion oltre 8, treno o tram oltre 4, un’auto mai');

// another train standing on the same track
function ram(speed, hard) {
  r.v = speed; let t = 0;
  while (t++ < 60 * 40) { drive.update(1 / 60); if (other.drive && !hard || r.wreck) break; if (r.v < speed * .9) r.v = speed; }
  return t;
}
Object.assign(ctx.player, { x: other.own[0].x, z: other.own[0].z + 20 });
const before = other.own.map(c => c.x);
const n = ram(3);
ok(other.drive && !r.wreck && Math.abs(r.v - together(M, 3, M2, 0)) < .15 && Math.abs(other.v - r.v) < .05, `treno fermo urtato a 3 m/s: si va avanti insieme a ${r.v.toFixed(2)} m/s (atteso ${together(M, 3, M2, 0).toFixed(2)}), dopo ${(n / 60).toFixed(0)} s`);
let worst = 1e9; for (let i = 0; i < 60 * 30; i++) { drive.update(1 / 60); worst = Math.min(worst, drive.clearance(r, false)); }
ok(other.v === 0 && r.v === 0 && other.own[0].x > before[0] + .3, `spinto per ${(other.own[0].x - before[0]).toFixed(1)} m, poi i freni fermano tutti e due`);
ok(worst > -.1, `mai uno dentro l’altro (minimo ${worst.toFixed(2)} m)`);
// backed off, then at them again fast
r.v = -4; for (let i = 0; i < 60 * 3; i++) { if (r.v > -3) r.v = -3; drive.update(1 / 60); } r.v = 0;
ram(9, true); ok(!!r.wreck && !!other.wreck, `a 9 m/s (oltre ${DERAIL_OVER.rail}): deragliano tutti e due`);

// the heap of a fallen building
const heap = { h: new Map([[1, 1]]), at: x => x > 20 && x < 24 ? .6 : 0 };
ok(rubbleAhead({ towers: { fall: { heap } } }, d => ({ x: d, z: 0 }), 40) === 21 && rubbleAhead({ towers: { fall: { heap } } }, d => ({ x: d, z: 0 }), 15) === Infinity && rubbleAhead({}, () => ({ x: 0, z: 0 }), 40) === Infinity, 'macerie sui binari viste a 21 m, niente se non ce ne sono');
console.log(fails ? `${fails} prove fallite` : 'tutto a posto'); process.exit(fails ? 1 : 0);
