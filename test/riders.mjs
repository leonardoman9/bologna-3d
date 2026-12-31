// node test/riders.mjs — whoever sits in a car that leans, rolls onto its side or roof, or sags on a lost wheel goes with the
// bodywork (lib/riders.js, Riders.pose), without a browser. It does not see what is drawn.
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
const THREE = await import('three'), { Riders, riding, figure, F } = await import('../lib/riders.js'), { ROW } = await import('../lib/people-shader.js');
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

const ctx = { geo: { height: () => 12, vfloor: () => .15 }, carModels: null };
const riders = Object.assign(Object.create(Riders.prototype), { ctx, ox: 64, oz: -64, q: [0, 0, 0], o: [0, 0, 0, 0] });
const person = () => ({ scale: 1, outfit: 0, key: 'x', row: new Float32Array(96) });
const car = o => ({ t: { n: 'utilitaria', kind: 'car', drv: [-.35, .9, -.2, -.45, .17], eye: [-.35, 1.2, 0] }, x: 70, z: -50, y: .02, yaw: .8, roll: 0, rollS: 0, pitch: 0, nod: 0, heave: 0, steer: 0, hl: 2, ...o });
// where the hips are and which way is up, as the row will be drawn (rows are Ry(yaw) Rz(side) Rx(-tilt))
function drawn(v, p) { const f = riding(v, figure(), 1); riders.pose(p, f, v); const r = p.row;
  return { f, hips: new THREE.Vector3(r[ROW.x] + riders.ox, r[ROW.y] + .95, r[ROW.z] + riders.oz), up: new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(-r[ROW.tilt], r[ROW.yaw], r[ROW.side], 'YZX')) }; }
// the same from the bodywork: the car as it is drawn
function body(v, f, tip = v.tip) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((v.pitch || 0) + (tip?.p || 0), v.yaw, (v.rollS || 0) + (v.roll || 0) + (tip?.a || 0), 'YXZ'));
  return { hips: new THREE.Vector3(f[F.x], f[F.y], f[F.z]).applyQuaternion(q).add(new THREE.Vector3(v.x + (tip?.ox || 0), 12 + .15 + v.y + (tip?.y || 0), v.z + (tip?.oz || 0))), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q) }; }
const near = (a, b, d) => a.distanceTo(b) < d;
for (const [name, o] of [['piegata di poco', { tip: { a: .3, p: 0, y: .05, ox: .1, oz: 0 } }], ['su un fianco', { tip: { a: Math.PI / 2, p: 0, y: .8, ox: .3, oz: -.2 } }],
  ['sul tetto', { tip: { a: Math.PI, p: 0, y: 1.4, ox: 0, oz: 0 } }], ['di muso', { tip: { a: .1, p: -.6, y: .5, ox: 0, oz: 0 } }], ['senza una ruota', { noWheel: 1, rollS: .12, pitch: -.08 }]]) {
  const v = car(o), d = drawn(v, person()), b = body(v, d.f);
  check(`auto ${name}: chi guida è al suo sedile e inclinato come lei`, near(d.hips, b.hips, .01) && d.up.angleTo(b.up) < .01, `scarto ${(d.hips.distanceTo(b.hips) * 100).toFixed(1)} cm, ${(d.up.angleTo(b.up) * 57.3).toFixed(1)} gradi`);
}
{ // a modelled car: what counts is the group as drawn this frame
  const group = new THREE.Group(); group.position.set(71, .4, -49); group.rotation.set(.2, 1.1, 1.3, 'YXZ');
  const v = car({ tip: { a: 1.3, p: .2, y: .4, ox: 0, oz: 0 }, model: 1 }); ctx.carModels = { frame: 5, shown: new Map([[v, { frame: 5, group }]]) };
  const d = drawn(v, person()), want = new THREE.Vector3(d.f[F.x], d.f[F.y], d.f[F.z]).applyQuaternion(group.quaternion).add(group.position); want.y += 12;
  check('auto col modello: si segue il disegno', near(d.hips, want, .01)); ctx.carModels = null;
}
{ const flat = drawn(car({}), person()); check('auto dritta: in piedi sul sedile, come sempre', flat.up.angleTo(new THREE.Vector3(0, 1, 0)) < .01 && Math.abs(flat.hips.y - (12 + .15 + .02 + flat.f[F.y])) < .01); }
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
