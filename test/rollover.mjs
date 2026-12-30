// node test/rollover.mjs [-v] — cars struck, tripped, dropped, sliding and coming to rest, without a browser: the real code of
// the driven one (lib/driving.js), of the loose ones (lib/vehicles-ai.js) and of their world (lib/vehicle-world.js), on an
// empty flat road. The cases and their limits come from piani/ribaltamento-astra.md. -v prints every case, FPS=30 another rate.
import { registerHooks } from 'node:module';
const at = f => new URL('../' + f, import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const say = console.log, bad = []; console.warn = () => {}; console.error = (...a) => { if (!/fetch|people|\.glb/.test(a.join(' '))) bad.push(a.join(' ')); };
const { TYPES } = await import(at('lib/vehicles.js')), { Driving } = await import(at('lib/driving.js')), AI = await import(at('lib/vehicles-ai.js')), { startVehicles } = await import(at('lib/vehicle-world.js')), { struck } = await import(at('lib/blow.js')), { bodyOf } = await import(at('lib/vehicle-spec.js'));
const Traffic = Object.values(AI).find(c => c?.prototype?.slide), G = 9.81, deg = a => a * 180 / Math.PI, type = n => TYPES.find(t => t.n === n), verbose = process.argv.includes('-v'), FPS = +process.env.FPS || 60;
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

const cars = [], walls = [], posts = [], cells = l => ({ get: k => l.length ? l : undefined }), news = [];
const ctx = { bus: { emit: (n, e) => news.push([n, e]) }, city: {}, mode: 'walk', geo: { walls: { m: cells(walls) }, posts: { m: cells(posts) }, inBuilding: () => false, vfloor: () => 0 },
  movers: { near: (x, z, r, out) => { out.length = 0; for (const c of cars) if (Math.hypot(c.x - x, c.z - z) < r + c.hl) out.push(c.m); return out; }, update() {} } };
let edge = 1e9, hill = 0;
const T = ctx.traffic = Object.assign(Object.create(Traffic.prototype), { ctx, now: 0, cars, solid: [], reg() {}, release() {}, leavePath() {}, rejoin() {}, sync(v) { v.m.x = v.x; v.m.z = v.z; v.m.yaw = v.yaw; v.m.vx = v.vx; v.m.vz = v.vz; }, slope: (x, z, yaw) => -Math.sin(yaw) * hill });
const W = await startVehicles(ctx);
function clear() { for (const r of [...W.rigs]) W.leave(r); cars.length = walls.length = posts.length = news.length = 0; edge = 1e9; hill = 0; ctx.geo.height = undefined; T.now = 0; W.advance(T, 1 / 60); T.driving = { offRoad: x => x > edge }; }
function car(n, x, z, yaw, vx = 0, vz = 0, free = false) {
  const t = type(n), v = { t, type: TYPES.indexOf(t), hw: t.hw, hl: t.hl, x, z, yaw, y: 0, vx, vz, w: 0, r: 0, u: 0, spin: 0, steer: 0, roll: 0, nod: 0, heave: 0, dmg: 0, missing: 0, mode: 1, claims: [], q: [], flags: 0, driver: free ? false : true, free, age: 0 };
  v.m = { x, z, yaw, hw: t.hw, hl: t.hl, vx, vz, kind: t.kind, ref: v }; cars.push(v); return v;
}
const parked = (n, x, z, yaw) => { const v = car(n, x, z, yaw); v.mode = 3; return v; };
const lean = v => deg(Math.acos(Math.max(-1, Math.min(1, v.tip?.up ?? 1))));
function energy() {
  let e = 0; for (const r of W.rigs) { const s = r.s, a = r.av, m = r.m, w = [m[0]*a.x + m[3]*a.y + m[6]*a.z, m[1]*a.x + m[4]*a.y + m[7]*a.z, m[2]*a.x + m[5]*a.y + m[8]*a.z];
    e += s.m * (r.lv.x**2 + r.lv.y**2 + r.lv.z**2) / 2 + (s.I.x*w[0]**2 + s.I.y*w[1]**2 + s.I.z*w[2]**2) / 2 + s.m * G * (r.p.y - s.com); for (const q of r.wheels) e += s.k * q.c * q.c / 2; e -= 2 * s.k * s.sag * s.sag; }
  return e;
}
// run until everything rests, watching `v`
function run(v, { secs = 14, input = null, after = null, passive = !input } = {}) {
  const dt = 1 / FPS, o = { angle: 0, high: 0, grow: 0, stop: 0, turns: 0, nan: false, spin: 0 }; let least = 0, first = 0, a0 = null, wob = 0;
  for (let t = 0; t < secs; t += dt) {
    T.now += dt; if (input) { const i = input(t, v); T.driving.move(v, dt, i); T.driving.springs(dt, v); T.driving.jolts(v); } else W.advance(T, dt);
    for (const c of cars) if (c.mode === 1) T.slide(c, dt); after?.(t, v);
    if (passive) { const e = energy(); if (!first) first = least = Math.max(e, 1); o.grow = Math.max(o.grow, (e - least) / first); least = Math.min(least, e); }
    const a = lean(v); o.angle = Math.max(o.angle, a); const p = v.rig; if (p) { o.high = Math.max(o.high, p.p.y - p.s.com); if (a0 !== null) o.turns += Math.abs(Math.atan2(Math.sin(v.tip.a - a0), Math.cos(v.tip.a - a0))); a0 = v.tip.a; if (t > secs - 2) wob = Math.max(wob, Math.hypot(p.av.x, p.av.y, p.av.z), Math.abs(p.lv.y)); if (Math.hypot(v.vx, v.vz) > .1) o.stop = t; }
    if (!Number.isFinite(v.x + v.z + v.yaw + v.vx + v.vz + (v.tip?.a || 0) + (v.tip?.y || 0))) o.nan = true; o.spin = Math.max(o.spin, Math.abs(v.w || 0));
  }
  o.tall = v.t.h; o.end = lean(v); o.x = v.x; o.z = v.z; o.far = Math.hypot(v.x, v.z); o.wob = wob; o.awake = W.rigs.length; return o;
}
const all = [], note = (name, o) => { all.push([name, o]); if (verbose) say(`     ${name.padEnd(52)} max ${o.angle.toFixed(0).padStart(4)}°  fine ${o.end.toFixed(0).padStart(4)}°  alto ${o.high.toFixed(2)}  fermo ${o.stop.toFixed(1)} s  a ${o.far.toFixed(1)} m  energia +${(o.grow * 100).toFixed(1)}%`); return o; };
let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; say(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); };
const over = o => o.end > 60, flat = o => o.end < 12;

// ---- a blow by itself, in the air: what the laws say
{ const free = (y, z = 0) => { clear(); const v = car('hatch', 0, 0, 0, .001); const r = W.enter(v); r.rb.setTranslation({ x: 0, y: 50, z: 0 }, true); r.read(); r.tell(); r.sx = v.x; const j = 6000; F.x = j; r.rb.applyImpulseAtPoint({ x: j, y: 0, z: 0 }, { x: 0, y: 50 + y, z }, true); r.read(); return r; }; const F = {};
  const a = free(0), s = bodyOf(a.v); check('al centro sposta e non gira', Math.abs(a.lv.x - 5) < .05 && Math.hypot(a.av.x, a.av.y, a.av.z) < .02, `${a.lv.x.toFixed(2)} m/s`);
  const up = free(.3).av.z, lo = free(-.3).av.z, want = 6000 * .3 / s.I.z; check('sopra e sotto il centro gira al contrario', Math.abs(up + want) < want * .04 && Math.abs(lo - want) < want * .04, `${up.toFixed(2)} e ${lo.toFixed(2)} rad/s`);
  check('sul parafango gira la coda', Math.abs(free(0, -1.5).av.y) > 3 && Math.abs(free(0, 0).av.y) < .02); }
// ---- struck on the flank by another car
const flank = (who, by, kmh, z = 0) => { clear(); const v = parked(who, 0, 0, 0), s = kmh / 3.6; car(by, -(v.hw + type(by).hl + 2), z, -Math.PI / 2, s, 0); return note(`${by} contro il fianco di ${who}, ${kmh} km/h${z ? ', davanti' : ''}`, run(v)); };
const C = {}; for (const [who, by] of [['hatch', 'hatch'], ['hatch', 'suv'], ['hatch', 'van'], ['hatch', 'lorry'], ['van', 'hatch'], ['van', 'suv'], ['ferraresi', 'van'], ['lorry', 'hatch']]) for (const k of [35, 60, 100]) if (k / 3.6 < type(by).max * 1.1) C[`${who}<${by}@${k}`] = flank(who, by, k);
check('un urto di lato la sposta', C['hatch<hatch@60'].far > 1.5, `${C['hatch<hatch@60'].far.toFixed(1)} m a 60 km/h`);
{ const a = flank('saloon', 'hatch', 60), b = flank('saloon', 'hatch', 60, -1.5), c = flank('saloon', 'hatch', 60, 1.5); check('portiera, muso e coda reagiscono in tre modi', b.spin > a.spin + .5 && c.spin > a.spin + .5, `gira a ${a.spin.toFixed(1)}, ${b.spin.toFixed(1)}, ${c.spin.toFixed(1)} rad/s`); }
// ---- sideways into a kerb
const kerb = (n, kmh) => { clear(); const v = car(n, 0, 0, 0, kmh / 3.6, 0); edge = 1.5; return note(`${n} di traverso sul cordolo, ${kmh} km/h`, run(v)); };
const K = {}, speeds = [20, 30, 39, 50, 60, 70, 80, 95, 110, 130]; for (const n of ['ferraresi', 'hatch', 'saloon', 'suv', 'van', 'lorry']) for (const k of speeds) K[n + k] = kerb(n, k);
const least = n => speeds.find(k => K[n + k].angle > 60) || 999, where = ['ferraresi', 'hatch', 'saloon', 'suv', 'van', 'lorry'].map(n => `${n} ${least(n)}`).join(', ');
check('sul cordolo una sportiva tiene più di un’utilitaria; furgoni e camion cedono solo a velocità alta', least('ferraresi') > least('hatch') && ['van', 'lorry'].every(n => least(n) >= 60 && least(n) < 999), where);
// ---- walls
const wall = (n, kmh, yaw, y1) => { clear(); const v = car(n, 0, 4, yaw, kmh / 3.6, 0, true); walls.push({ a: [7, -4], b: [7, 12], y1 }); return note(`${n} ${yaw ? 'di fronte' : 'di fianco'} contro un muro${y1 ? ` di ${y1} m` : ''}, ${kmh} km/h`, run(v)); };
const M = {}; for (const n of ['ferraresi', 'hatch', 'van']) { for (const k of [36, 60, 100]) M[n + k] = wall(n, k, -Math.PI / 2); for (const k of [30, 60]) M[n + 's' + k] = wall(n, k, 0); for (const k of [25, 60]) M[n + 'l' + k] = wall(n, k, 0, .35); }
check('di fronte a un muro si ferma, non si ribalta', ['ferraresi', 'hatch', 'van'].every(n => [36, 60, 100].every(k => flat(M[n + k]) && M[n + k].x < 7)), all.filter(([k, o]) => /di fronte/.test(k) && !(flat(o) && o.x < 7)).map(([k]) => k).join('; '));
{ clear(); const v = car('hatch', 0, 0, 0, 2, -.5, true); v.w = 2; walls.push({ a: [-20, -2.12], b: [20, -2.12] }); check('strisciando su un muro non guadagna energia', run(v, { secs: 1.5 }).grow < .02); }
{ clear(); const v = car('hatch', 0, 4, -Math.PI / 2, 25, 0, true); posts.push({ x: 7, z: 4, r: .2 }); check('non attraversa un palo a 90 km/h', note('hatch contro un palo, 90 km/h', run(v)).x < 7); }
// ---- a lamp post that gives way: it goes, the car goes on (the author's choice)
for (const [n, kmh] of [['hatch', 50], ['hatch', 100], ['van', 60]]) { clear(); const v = car(n, 0, 0, -Math.PI / 2, kmh / 3.6, 0, true), p = { x: 9, z: .3, r: .12, h: 7, lamp: 1 }; posts.push(p); let lost = 0; const o = run(v, { secs: 1.2, after: () => { if (p.r < 0 && !lost) lost = Math.hypot(v.vx, v.vz) * 3.6 / kmh; } }); check(`${n} a ${kmh} km/h abbatte un lampione e tira dritto`, p.r < 0 && lost > .85 && o.angle < 6 && Math.abs(v.z) < .3 && v.x > 9.5, `le resta il ${(lost * 100).toFixed(0)}% della velocità, si inclina di ${o.angle.toFixed(0)}°`); }
// ---- dropped, sliding on the roof or the side
const lay = (n, a, y, vx, h = 0) => { clear(); const v = car(n, 0, 0, vx ? -Math.PI / 2 : 0, vx, 0, true); if (h) { hill = h; ctx.geo.height = () => 0; } v.tip = { a, p: 0, y, ox: 0, oz: 0, up: Math.cos(a) }; W.enter(v); return v; };
const D = { roof: note('caduta sul tetto da 1 m', run(lay('hatch', 3.1, type('hatch').h + 1, 0))), slide: note('striscia sul tetto a 65 km/h', run(lay('hatch', Math.PI, 1.48, 18))), up: note('la stessa in salita del 10%', run(lay('hatch', Math.PI, 1.48, 18, .1))), down: note('la stessa in discesa del 10%', run(lay('hatch', Math.PI, 1.48, 18, -.1))), side: note('ferma sul fianco', run(lay('hatch', Math.PI / 2, .9, 0))), wheels: note('caduta sulle ruote da 30 cm', run(lay('hatch', 0, .3, 0), { secs: 4 })) };
check('sul tetto striscia e si ferma per attrito', Math.abs(D.slide.far - 39.3) < 6 && D.slide.end > 150, `${D.slide.far.toFixed(0)} m`);
check('in salita si ferma prima, in discesa dopo', D.up.far < D.slide.far * .93 && D.down.far > D.slide.far * 1.12, `${D.up.far.toFixed(0)}, ${D.slide.far.toFixed(0)}, ${D.down.far.toFixed(0)} m`);
check('sul fianco sta ferma', D.side.far < 1 && D.side.end > 60 && D.side.end < 120, `${D.side.end.toFixed(0)}°, si sposta di ${D.side.far.toFixed(2)} m`); check('caduta sulle ruote ci resta', flat(D.wheels) && D.wheels.awake === 0);
{ clear(); const v = lay('hatch', Math.PI, 4, 0); W.advance(T, 1 / 60); check('il tetto si rompe solo quando tocca', !v.tip.roofed && !v.topDent); run(v, { secs: 4 }); check('e allora si ammacca', !!v.topDent); }
// ---- the same turning on either side of 26°
{ const turn = a => { const v = lay('hatch', a * Math.PI / 180, 8, 0); v.w = 1; const y = v.yaw; for (let i = 0; i < 20; i++) W.advance(T, 1 / 60); return v.rig.av.y; }; const a = turn(25.5), b = turn(26.5); check('nessuno scatto a 26°', Math.abs(a - b) < .03, `${a.toFixed(3)} e ${b.toFixed(3)} rad/s`); }
// ---- the driven one
function drive(n, kmh, secs, input, extra = null) {
  clear(); const v = car(n, 0, 0, 0, 0, -kmh / 3.6); v.mode = 2; v.driver = false; v.m.ref = 'player'; v.u = kmh / 3.6;
  const D = T.driving = Object.assign(Object.create(Driving.prototype), { ctx, traffic: T, v, walls, posts, mov: [], pads: {}, board: {}, stunts: { shaky: () => false, air: false }, slopeF: 0, slopeR: 0, gas: 0, bite: 0, drift: 0, slip: 0, cut: 0, ped: 0, rollV: 0, nodV: 0, heaveV: 0, acc: 0, hiT: 0, hiSteer: 0, gear: 1, rev: 0, bump: 0, w: 0 }); D.offRoad = x => x > edge;
  extra?.(v, D); return run(v, { secs, input });
}
const S = {}, not = { x: 0, y: 0, brake: false }; for (const n of ['ferraresi', 'mini', 'hatch', 'suv', 'van', 'lorry']) { for (const k of [50, 100]) if (k / 3.6 < type(n).max * 1.05) S[n + k] = note(`${n} guidata, sterzo tutto a ${k} km/h`, drive(n, k, 5, () => ({ x: 1, y: .6, brake: false }))); S[n + 'z'] = note(`${n} guidata, sterzate alterne a 90 km/h`, drive(n, 90, 6, t => ({ x: t % 1.6 < .8 ? 1 : -1, y: .8, brake: false }))); S[n + 'h'] = note(`${n} guidata, freno a mano a 90 km/h`, drive(n, 90, 6, t => ({ x: 1, y: 0, brake: t < 1.5 }))); }
check('sterzando su strada piana nessuno si ribalta', Object.values(S).every(o => o.angle < 40), 'al massimo ' + Math.max(...Object.values(S).map(o => o.angle)).toFixed(0) + '°');
const still = drive('hatch', 0, 20, () => not); check('da ferma non trema e non si sposta', still.wob < .02 && still.far < .02, `${still.wob.toFixed(4)}, ${still.far.toFixed(3)} m`);
{ const o = drive('hatch', 80, 3, () => ({ x: 0, y: 1, brake: false }), v => { v.tip = { a: 0, p: 0, y: 12, ox: 0, oz: 0, up: 1 }; }), q = drive('hatch', 80, 1.2, () => ({ x: 1, y: 0, brake: false }), v => { v.tip = { a: 0, p: 0, y: 12, ox: 0, oz: 0, up: 1 }; }); check('in aria lo sterzo inclina ma non spinge', q.angle > 15 && Math.abs(q.x) < .5, `${q.angle.toFixed(0)}°, di lato ${Math.abs(q.x).toFixed(2)} m`); }
for (const [n, a] of [['hatch', Math.PI], ['hatch', Math.PI / 2], ['ferraresi', Math.PI], ['van', Math.PI / 2]]) {
  const put = v => { v.tip = { a, p: 0, y: a > 2 ? v.t.h + .02 : v.hw, ox: 0, oz: 0, up: Math.cos(a) }; }, idle = drive(n, 0, 6, () => not, put); let way = 1, count = 0, last = 0;
  // like a player: hold one side, and change when it stops going that way
  const o = drive(n, 0, 25, (t, v) => { const r = v.rig, roll = r ? -(r.av.x * r.m[2] + r.av.y * r.m[5] + r.av.z * r.m[8]) : 0; if (lean(v) < 30) return not; if (t - last > .55 && roll * way < .05) { way = -way; last = t; count++; } return { x: way, y: 0, brake: false }; }, put);
  check(`${n} ${a > 2 ? 'sul tetto: ferma resta, dondolando si raddrizza' : 'sul fianco: ferma resta, spingendo si raddrizza'}`, idle.end > 60 && flat(o) && (a < 2 || count > 0 && count < 14), `${count} oscillazioni, fine ${o.end.toFixed(0)}°`); }
// ---- the tall ones as they are in the game: hard steering, one way and the other, and a brake at the end, never lay them down
{ const Q = {}; for (const [n, roof, hw, hl] of [['van', 2.4, 1, 2.8], ['van', 2.8, 1, 3], ['lorry', 3.3, 1.25, 4.5], ['lorry', 3.8, 1.25, 5]]) for (const k of [40, 60, 80, 100]) Q[`${n} alto ${roof} m a ${k}`] = drive(n, 0, 5, t => ({ x: t < .8 ? 1 : t < 1.7 ? -1 : t < 2.4 ? 1 : 0, y: t < 2.4 ? 1 : 0, brake: t > 2.6 }), v => { Object.assign(v, { roof, hw, hl }); v.vx = -Math.sin(v.yaw) * k / 3.6; v.vz = -Math.cos(v.yaw) * k / 3.6; v.u = k / 3.6; });
  const off = Object.entries(Q).filter(([, o]) => o.angle > 45).map(([k, o]) => `${k}: ${o.angle.toFixed(0)}°`); check('furgoni e camion alti non si ribaltano sterzando', !off.length, off.join('; ') || 'al massimo ' + Math.max(...Object.values(Q).map(o => o.angle)).toFixed(0) + '°'); }
// ---- the seven steps of San Petronio, driven at from every side: up them, or stopped by them, but never a dance
{ ctx.geo.floor = (x, z) => z < -10 ? Math.min(7, Math.floor((-10 - z) / .42) + 1) * 1.2 / 7 : 0; const Q = {};
  for (const n of ['ferraresi', 'hatch', 'van']) for (const k of [20, 50, 90]) for (const a of [0, 45, 80]) { const yaw = a * Math.PI / 180; let wild = 0; const o = drive(n, k, 5, t => ({ x: 0, y: t < 1.5 ? 1 : 0, brake: false }), v => { v.x = Math.tan(Math.min(yaw, 1)) * 6; v.z = -2; v.yaw = yaw; v.vx = -Math.sin(yaw) * k / 3.6; v.vz = -Math.cos(yaw) * k / 3.6; }); Q[`${n} guidata sulla scala, ${k} km/h a ${a}°`] = o; if (verbose) note(`${n} guidata sulla scala, ${k} km/h a ${a}°`, o); }
  const off = Object.entries(Q).filter(([k, o]) => o.angle > (k.includes(' 90 km') ? 130 : 60) || o.high > 2 || o.nan).map(([k, o]) => `${k}: ${o.angle.toFixed(0)}°, ${o.high.toFixed(1)} m`); check('sulle scale non decolla, e fino a 50 km/h non si ribalta (a 90 può finire su un fianco)', !off.length, off.join('; ')); delete ctx.geo.floor; }
// ---- everybody
const slow = all.filter(([k]) => / (20|25|30|35|36|39) km\/h/.test(k)); check('sotto i 40 km/h nessuno si ribalta', !slow.some(([, o]) => over(o)), slow.filter(([, o]) => over(o)).map(([k]) => k).join('; '));
const loose = all.filter(([k]) => !k.includes('guidata')); check('nessun NaN, nessun errore', !all.some(([, o]) => o.nan) && !bad.length, bad[0]);
check('l’energia non cresce', loose.every(([k, o]) => /discesa/.test(k) || o.grow < .03), loose.filter(([k, o]) => !/discesa/.test(k) && o.grow >= .03).map(([k, o]) => `${k} +${(o.grow * 100).toFixed(1)}%`).join('; '));
check('tutti si fermano e si addormentano', loose.every(([, o]) => o.stop < 13 && o.awake === 0), loose.filter(([, o]) => !(o.stop < 13 && o.awake === 0)).map(([k, o]) => `${k} ${o.stop.toFixed(1)} s, svegli ${o.awake}`).join('; '));
check('niente salti senza motivo', loose.every(([, o]) => o.high < o.tall * 1.05), 'al massimo ' + Math.max(...loose.map(([, o]) => o.high / o.tall)).toFixed(2) + ' volte la propria altezza');
check('alla fine poggiano sulle ruote, su un fianco o sul tetto', loose.every(([, o]) => o.end < 12 || Math.abs(o.end - 90) < 32 || o.end > 140), loose.filter(([, o]) => !(o.end < 12 || Math.abs(o.end - 90) < 32 || o.end > 140)).map(([k, o]) => `${k} ${o.end.toFixed(0)}°`).join('; '));
{ clear(); const list = []; for (let i = 0; i < 12; i++) list.push(car(i % 3 ? 'hatch' : 'van', (i % 4) * 5, Math.floor(i / 4) * 5.5, i, 12 * Math.cos(i), 12 * Math.sin(i))); const t0 = performance.now(); for (let i = 0; i < 120; i++) { W.advance(T, 1 / 60); for (const c of cars) if (c.mode === 1) T.slide(c, 1 / 60); } say(`     12 auto coinvolte: ${((performance.now() - t0) / 120).toFixed(2)} ms per fotogramma`); }
say(failed ? `${failed} prove non passate` : 'tutto a posto'); process.exit(failed ? 1 : 0);
