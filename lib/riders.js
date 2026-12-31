// Everybody who sits in, on or beside a vehicle: the same bodies, clothes and shaders as the pedestrians (lib/people-*.js).
// A body is described by where its hips, hands and feet are, measured from the vehicle; arms and legs are solved from that, so
// hands stay on the bars, feet on the pedals or on the ground, also half-way through getting in or falling off.
import { makeEarphones } from './earphones.js';
import { asPlayer, outfitViews } from './people-avatars.js';
import * as THREE from 'three';
import { peopleMaterials, ROW, W } from './people-shader.js';
import { groundOf } from './treads.js';
import { OUTFITS, JOINTS, PART } from './people-body.js';
import { dress } from './people-look.js';
import { shared } from './people-view.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 6.283185307; while (a < -Math.PI) a += 6.283185307; return a; };
const CRANK = .17, L1 = .30, L2 = .315, T1 = .41, T2 = .405, bit = k => 1 << (PART[k] - 1), VISOR = 1 << 18;
// Figure: F.x/y/z hips (the point 5 cm above the hip joints), yaw against the vehicle, trunk, head, hands, ankles, tilt of the feet,
// grip (hands turned palm down), hold (1 = leans with the vehicle, 0 = upright on the ground)
export const F = { x: 0, y: 1, z: 2, yaw: 3, pitch: 4, roll: 5, twist: 6, nod: 7, turn: 8, hL: 9, hR: 12, fL: 15, fR: 18, aL: 21, aR: 22, grip: 23, hold: 24, tip: 25 }, NF = 26;
export const figure = () => new Float32Array(NF);
export function mix(a, b, k, o) { for (let i = 0; i < NF; i++) o[i] = a[i] + (b[i] - a[i]) * k; o[F.yaw] = a[F.yaw] + wrap(b[F.yaw] - a[F.yaw]) * k; return o; }
const put = (f, i, x, y, z) => { f[i] = x; f[i+1] = y; f[i+2] = z; };
// Reuse one update-range object per attribute: Three's addUpdateRange would allocate a new one every frame.
const range = (a, count) => { const r = a._trafficRange || (a._trafficRange = { start: 0, count: 0 }); r.start = 0; r.count = count; a.updateRanges[0] = r; a.updateRanges.length = 1; a.needsUpdate = true; };
// Standing beside the vehicle at (x, z), facing yaw; arms hang. s: size of the person
export function standing(f, x, z, yaw, s = 1, y = 0) {
  f.fill(0); f[F.x] = x; f[F.y] = y + .945 * s; f[F.z] = z; f[F.yaw] = yaw; const c = Math.cos(yaw), n = Math.sin(yaw), at = (i, a, h, b) => put(f, i, x + (c*a + n*b) * s, y + h * s, z + (-n*a + c*b) * s);
  at(F.hL, -.25, .84, -.07); at(F.hR, .25, .84, -.07); at(F.fL, -.1, .085, .02); at(F.fR, .1, .085, -.02); return f;
}
//            hip joint y, z       hands (from the axis)  ankles           lean  steering axis
const TWO = { scooter: [.88, .2, .3, 1.06, -.36, .13, .42, -.17, .08, -.52], moto: [.95, .25, .32, 1.04, -.38, .17, .42, .14, .40, -.55], bike: [.99, .24, .28, 1.05, -.31, .115, .385, .15, .24, -.45], cargo: [.99, .24, .28, 1.05, -.31, .115, .385, .15, .16, -.45], kick: [1.05, .10, .22, 1.17, -.31, .05, .262, .06, .06, -.44] }; TWO.ebike = TWO.bike;
export function riding(v, f, s, time = 0, seed = 0) {
  const t = v.t, st = v.steer || 0; f.fill(0); f[F.grip] = f[F.hold] = 1;
  if (t.two) {
    const q = v.ride || TWO[t.n], arm = q[10] || CRANK, pedal = t.kind === 'bike' && t.n !== 'kick', kick = t.n === 'kick', c = Math.cos(st), n = Math.sin(st), down = v.foot || 0, a = v.crank || 0;
    f[F.y] = q[0] + .05 * s - (kick ? (1 - s) * -.0 : 0); f[F.z] = q[1]; f[F.pitch] = q[8]; f[F.nod] = -q[8] * .75; f[F.turn] = clamp(st * .55, -.5, .5);
    // wheelie and hop (lib/stunts.js): the bicycle turns under the rider, who stays over it; crouch before a jump, stand in the air
    const w = Math.max(0, v.wheelie || 0), low = Math.max(0, -(v.hop || 0)), up = Math.max(0, v.hop || 0);
    if (w || low || up) { f[F.y] += .11 * up - .09 * low; f[F.z] += .11 * w + .05 * up; f[F.pitch] += .5 * w + .24 * low + .16 * up; f[F.nod] -= .34 * w + .2 * low + .14 * up; }
    if (kick) f[F.y] = q[6] + (.945 - .085) * s; else if (pedal) f[F.x] = Math.sin(a) * .012 * (1 - down);
    for (let t = 0; t < 2; t++) { const k = t ? 1 : -1, i = k < 0 ? F.hL : F.hR, dz = q[4] - q[9]; put(f, i, c * k * q[2] + n * dz, q[3] + .02, q[9] - n * k * q[2] + c * dz); }
    for (let t = 0; t < 2; t++) { const k = t ? 1 : -1, i = k < 0 ? F.fL : F.fR; if (kick) { put(f, i, k * .045, q[6], q[7] + k * -.13); if (k < 0) f[F.fL] -= .02; continue; } const w = a + (k < 0 ? Math.PI : 0); put(f, i, k * q[5], q[6] + (pedal ? arm * Math.cos(w) : 0), q[7] - (pedal ? arm * Math.sin(w) : 0)); if (pedal) f[k < 0 ? F.aL : F.aR] = -.16 - .2 * Math.sin(w - .5); }
    if (pedal && v.sprint) { const g = v.sprint * (1 - down); f[F.y] += .06 * g; f[F.z] -= .13 * g; f[F.pitch] -= .2 * g; f[F.nod] += .14 * g; }      // sprinting: out of the saddle, over the bars
    // waiting: the left foot is on the ground and the hips come over to that side
    if (down > 0) { const g = down * down * (3 - 2 * down), x = kick ? -.2 : -.27, z = q[1] - (kick ? .02 : .12), lift = Math.sin(down * Math.PI) * .06; f[F.x] -= .045 * g; f[F.fL] += (x - f[F.fL]) * g; f[F.fL+1] += (.09 - f[F.fL+1]) * g + lift; f[F.fL+2] += (z - f[F.fL+2]) * g; f[F.aL] *= 1 - g; if (!kick) f[F.y] -= .03 * g; }
    f[F.roll] = -clamp(v.roll || 0, -.6, .6) * .22;
  } else {
    // in a modelled car the seat is where that model has it: under the eyes of whoever drives it, and under its roof
    const m = v.model && v.view; if (m) { const y = Math.min(m[1] - .07, (v.roof || 9) - .2), d = t.drv; sitAt(f, m[0], y - .675 * s, m[2] + .05, st, s, d[4], time, seed, v); return within(f, y, v, s, -(v.hl || 9)); }
    const d = t.drv, e = t.eye, high = e[1] > 1.6, top = -.66 * s, lean = high ? -.06 : t.n === 'ferraresi' ? -.34 : -.2; f[F.x] = d[0]; f[F.y] = e[1] - (high ? .70 : .675) * s; f[F.z] = e[2] - (high ? .05 : .03); f[F.pitch] = lean; f[F.nod] = -lean * .5; f[F.turn] = clamp(st * .9, -.6, .6);
    const turn = clamp(st * 3.4, -.75, .75), r = d[4]; for (let t = 0; t < 2; t++) { const k = t ? 1 : -1, a = (k > 0 ? .30 : Math.PI - .30) + turn, X = Math.cos(a) * r, Y = Math.sin(a) * r; put(f, k < 0 ? F.hL : F.hR, d[0] + X, d[1] + Y * .9, d[2] - Y * .435 + .03); }
    const y = high ? -.47 : -.27, z = high ? -.50 : -.72; put(f, F.fL, d[0] - .13, f[F.y] + y * s, f[F.z] + z * s); put(f, F.fR, d[0] + .11, f[F.y] + y * s, f[F.z] + z * s); f[F.aL] = f[F.aR] = high ? .1 : .5;
  }
  if (time && !(v.dr?.still)) { f[F.turn] += .22 * Math.sin(time * .37 + seed * 40) * Math.max(0, Math.sin(time * .13 + seed * 9)); f[F.y] += .004 * Math.sin(time * 1.6 + seed * 30); }
  return f;
}
// Low cars: hips and feet stay above the floor pan (`under`, lib/model-cars.js), and on the cushion (`seat`), where they would show with the car on its
// roof. The room lost up to the head (`top`) is made up by leaning back, hips forward: the head stays where it was.
function within(f, top, v, s, nose) {
  const under = v.under || 0, hip = Math.max(under + .2 * s, (v.seat || 0) + .07), sole = Math.max(under + .1, v.sole || 0) + .06 * s;
  if (f[F.y] < hip) { const was = Math.sin(-f[F.pitch]), back = Math.max(-f[F.pitch], Math.min(.95, Math.acos(clamp((top - hip) / (.675 * s), .5, 1)))); f[F.y] = hip; f[F.pitch] = -back; f[F.nod] = back * .5; f[F.z] -= .675 * s * (Math.sin(back) - was); }
  f[F.fL+1] = f[F.fR+1] = v.sole ? sole : Math.max(sole, f[F.fL+1]);      // heels on the floor
  // legs out in front, but never through the nose of a cab as short as a kei truck's: there the knees come up instead
  const reach = Math.max(f[F.z] - .72 * s, nose + .3); f[F.fL+2] = f[F.fR+2] = reach;
  return f;
}
function sitAt(f, x, y, z, st, s, r, time, seed, v) {
  f[F.x] = x; f[F.y] = y; f[F.z] = z; f[F.pitch] = -.2; f[F.nod] = .1; f[F.turn] = clamp(st * .9, -.6, .6);
  const turn = clamp(st * 3.4, -.75, .75); for (let t = 0; t < 2; t++) { const k = t ? 1 : -1, a = (k > 0 ? .30 : Math.PI - .30) + turn; put(f, k < 0 ? F.hL : F.hR, x + Math.cos(a) * r, y + .34 * s + Math.sin(a) * r * .9, z - .42 * s); }
  put(f, F.fL, x - .13, y - .25 * s, z - .7 * s); put(f, F.fR, x + .11, y - .25 * s, z - .7 * s); f[F.aL] = f[F.aR] = .5;
  if (time && !(v.dr?.still)) f[F.turn] += .22 * Math.sin(time * .37 + seed * 40) * Math.max(0, Math.sin(time * .13 + seed * 9));
  return f;
}
const TURN = new THREE.Quaternion(), ANGLES = new THREE.Euler(), SEAT = new THREE.Vector3();
// In the passenger seat, or on a bench in a bus: hands in the lap
export function seated(f, x, y, z, s, seed = 0) { f.fill(0); f[F.hold] = 1; f[F.x] = x; f[F.y] = y; f[F.z] = z; f[F.pitch] = -.06; f[F.turn] = (seed - .5) * 1.1; f[F.nod] = seed > .7 ? .45 : .05; for (let t = 0; t < 2; t++) { const k = t ? 1 : -1; put(f, k < 0 ? F.hL : F.hR, x + k * .09, y + .10 * s, z - .30 * s); put(f, k < 0 ? F.fL : F.fR, x + k * (.1 + seed * .03), y - .44 * s, z - (.42 + .06 * k * (seed - .5)) * s); } return f; }

// A wounded rider flinches; a dead occupant slumps over in the seat instead of vanishing.
function shotPose(f, health, at, now, scale) {
  if (health == null || health >= 100) return;
  if (health > 0) { const j = Math.max(0, 1 - (now - at) * 2.5); f[F.pitch] += .22 * j; f[F.nod] += .3 * j; return; }
  const k = clamp((now - at) / 1.1, 0, 1); f[F.pitch] += .7 * k; f[F.roll] -= .35 * k; f[F.nod] += .65 * k; f[F.grip] *= 1 - k;
  f[F.hL] -= .06 * k; f[F.hL+1] -= .32 * scale * k; f[F.hL+2] += .12 * k;
  f[F.hR] += .06 * k; f[F.hR+1] -= .32 * scale * k; f[F.hR+2] += .12 * k;
}

export class Riders {
  constructor(ctx, max = 340) {
    this.ctx = ctx; this.max = max; this.playerEarRig = new THREE.Group(); this.playerEarRig.name = 'player-earphones-vehicle'; this.playerEarphones = makeEarphones(); this.playerEarRig.add(this.playerEarphones); this.playerEarRig.visible = false; ctx.scene.add(this.playerEarRig); const m = this.m = peopleMaterials(ctx.uniforms, max), src = ctx.people.view; this.group = new THREE.Group(); ctx.scene.add(this.group); this.near = [0, 0];
    const mat = (j, detail) => { const a = m.body(j, detail), f = a.onBeforeCompile; a.onBeforeCompile = s => { f(s); s.vertexShader = '#define NO_TERRAIN\n' + s.vertexShader; }; a.customProgramCacheKey = () => 'riders' + (detail ? 1 : 0); return a; };
    const own = OUTFITS.map(o => o.av && m.avatar(o, true));
    const near = JOINTS.map(j => mat(j, true)), far = JOINTS.map(j => mat(j, false));
    this.lod = [0, 1, 2].map(l => OUTFITS.map((o, i) => { const g = shared(src.lod[l][i].geometry); const a = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iId', a); g.instanceCount = 0; const q = new THREE.Mesh(g, o.av ? own[i] : (l < 2 ? near : far)[o.sex]); q.frustumCulled = false; q.visible = false; q.receiveShadow = true; q.userData = { n: 0, a }; this.group.add(q); return q; }));
    this.all = this.lod.flat(); this.stride = W * 4; this.rows = Array.from({ length: max }, (_, id) => ({ id, stride: W * 4, row: m.data.subarray(id * W * 4, (id + 1) * W * 4), key: null, used: -1e9, scale: 1, outfit: 0 })); this.map = new Map(); this.frame = 0; this.hand = 0; this.f = figure(); this.drawn = 0; this.q = [0, 0, 0]; this.o = [0, 0, 0, 0];
    outfitViews.add(this);
  }
  // one of the story's characters, fetched late: they too can be carried to a seat (ctx.people.view builds its own first)
  addOutfit(i) {
    const mat = this.m.avatar(OUTFITS[i], true), src = this.ctx.people.view;
    for (let l = 0; l < 3; l++) { const g = shared(src.lod[l][i].geometry), a = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iId', a); g.instanceCount = 0; const q = new THREE.Mesh(g, mat); q.frustumCulled = false; q.visible = false; q.receiveShadow = true; q.userData = { n: 0, a }; this.group.add(q); this.lod[l][i] = q; this.all.push(q); }
  }
  begin() { this.thing?.hide(); this.playerEarRig.visible = false; this.frame++; const f = this.ctx.focus; this.ox = Math.round(f.x / 64) * 64; this.oz = Math.round(f.z / 64) * 64; this.group.position.set(this.ox, 0, this.oz); for (let i = 0; i < this.all.length; i++) this.all[i].userData.n = 0; this.near[0] = this.near[1] = 0; this.drawn = 0; }
  // The person who belongs to this key: always the same one while the key lives
  who(key, seed, kind) {
    let p = this.map.get(key); if (p) { if (p.kind !== kind) this.wear(p, kind); p.used = this.frame; return p; }
    for (let i = 0; i < this.max; i++) { const q = this.rows[this.hand = (this.hand + 1) % this.max]; if (q.used < this.frame - 90) { p = q; break; } } if (!p) return null;
    if (p.key !== null) this.map.delete(p.key); p.shotVehicle = p.shotSection = p.shotSeat = null; p.key = key; p.used = this.frame; this.map.set(key, p); let s = (Math.floor(seed * 2147483000) % 2147483646) + 1; const R = () => (s = s * 16807 % 2147483647) / 2147483647; R(); R();
    const two = kind !== 'car' && kind !== 'bus' && kind !== 'player', woman = R() < (kind === 'moto' ? .22 : .46), o = this.opt ||= { plain: 1 }; o.age = R() < (kind === 'bike' ? .08 : .16) ? 2 : 1; o.woman = kind === 'player' ? false : woman; p.prop = null;
    for (let k = 0; k < 9; k++) { dress(p, this.m.data, R, kind === 'moto' ? 6 : 0, this.ctx.time ?? 12, o); if (kind === 'player' ? p.oname === 'jacket' : !two || p.oname === 'jacket' || p.oname === 'shirt' || p.oname === 'tee' || kind === 'bike' && (p.oname === 'skirt' || p.oname === 'shorts') && k > 2) break; }
    if (kind === 'player') asPlayer(p, p.row, ROW);
    p.hel = false; p.seed = R(); p.base = p.flags; this.wear(p, kind); p.row[ROW.phase] = p.row[ROW.walk] = p.row[ROW.run] = 0; p.row[ROW.stride] = 1; p.row[ROW.fade] = 1; return p;
  }
  // Helmets on scooters and motorbikes, sometimes on bicycles; nothing in the hands
  wear(p, kind) {
    p.kind = kind; let f = p.base & ~(bit('phone') | bit('shopping') | bit('handbag') | bit('stick') | bit('camera') | bit('drink') | bit('sunhat')); if (kind === 'car' || kind === 'bus') f &= ~bit('backpack'); const helmet = p.hel || kind === 'scooter' || kind === 'moto' || kind === 'bike' && p.seed < .22;
    if (helmet) { f = f & ~bit('cap') | bit('helmet'); if (kind === 'moto') f |= VISOR; const c = [0x17181b, 0xe6e4de, 0x9a2f28, 0x2b4668, 0xc9c5ba, 0x2f3134][Math.floor(p.seed * 97) % 6]; p.row[ROW.accent] = c; }
    p.flags = f; p.row[ROW.flags] = f;
  }
  // The player looking at the phone, as others see them: the right hand brings it up in front of the chest, the head bends to
  // it, the thumb keeps moving. The other hand stays where it was, on the wheel or the bar.
  phone(p, f, time) {
    const on = !!this.ctx.phone?.isOpen; if (on !== !!(p.flags & bit('phone'))) { p.flags ^= bit('phone'); p.row[ROW.flags] = p.flags; }
    if (!on) return; const s = p.scale, c = Math.cos(f[F.yaw]), n = Math.sin(f[F.yaw]), t = Math.sin(time * 9) * Math.max(0, Math.sin(time * 1.7)) * .006;
    const X = .07 * s, Z = -.27 * s; f[F.hR] = f[F.x] + c * X + n * Z; f[F.hR+1] = f[F.y] + .27 * s + t; f[F.hR+2] = f[F.z] - n * X + c * Z;
    f[F.nod] = .5 + Math.sin(time * .8) * .03; f[F.turn] = .06;
  }
  // A vehicle-local point in world space (without the height of the ground)
  local(v, x, y, z, hold, o) {
    const yaw = v.yaw, two = v.t?.two; if (hold > 0) { const r = (two ? v.roll || 0 : v.roll || 0) + (v.rollS || 0), n = (v.pitch || 0) - (two ? 0 : v.nod || 0); const a = Math.sin(r * hold), A = Math.cos(r * hold), X = x * A - y * a, Y = x * a + y * A, b = Math.sin(n * hold), B = Math.cos(n * hold); x = X; y = Y * B - z * b + (two ? 0 : v.heave || 0) * hold; z = Y * b + z * B; }
    const c = Math.cos(yaw), s = Math.sin(yaw); o[0] = v.x + c*x + s*z; o[1] = y + (v.y || 0) * hold; o[2] = v.z - s*x + c*z; return o;
  }
  // Solve the limbs of figure f and write the person's row
  pose(p, f, v, fade = 1) {
    p.row[ROW.walk] = 0; const r = p.row, s = p.scale, hold = f[F.hold], geo = this.ctx.geo, build = r[ROW.build], J = OUTFITS[p.outfit].J || JOINTS[OUTFITS[p.outfit].sex], q = this.local(v, f[F.x], f[F.y], f[F.z], hold, this.q); let roll = ((v.roll || 0) + (v.rollS || 0)) * hold, tilt = -((v.pitch || 0) - (v.t?.two ? 0 : v.nod || 0)) * hold;
    r[ROW.x] = q[0] - this.ox; r[ROW.y] = q[1] - .95 * s + (geo.height ? geo.height(hold > .5 ? v.x : q[0], hold > .5 ? v.z : q[2]) : 0) + geo.vfloor(v, v.x, v.z) + groundOf(geo, v) * (v.rig ? 1 : 1 - hold); r[ROW.z] = q[2] - this.oz; r[ROW.yaw] = v.yaw + f[F.yaw]; r[ROW.fade] = fade;
    if (hold > .5 && !v.t?.two && (v.tip || v.noWheel)) {      // tipped, or sagging on a lost wheel: the seat goes with the bodywork as it is drawn
      const cars = this.ctx.carModels, s0 = v.model && cars?.shown.get(v), drawn = s0 && s0.frame === cars.frame ? s0.group : null, tip = v.tip;
      if (drawn) TURN.setFromEuler(drawn.rotation); else TURN.setFromEuler(ANGLES.set((v.pitch || 0) + (tip?.p || 0), v.yaw, (v.rollS || 0) + (v.roll || 0) + (tip?.a || 0), 'YXZ'));
      SEAT.set(f[F.x], f[F.y], f[F.z]).applyQuaternion(TURN); ANGLES.setFromQuaternion(TURN, 'YZX'); const up = geo.height ? geo.height(v.x, v.z) : 0;
      if (drawn) { r[ROW.x] = drawn.position.x + SEAT.x - this.ox; r[ROW.z] = drawn.position.z + SEAT.z - this.oz; r[ROW.y] = drawn.position.y + SEAT.y - .95 * s + up; }
      else { r[ROW.x] = v.x + (tip?.ox || 0) + SEAT.x - this.ox; r[ROW.z] = v.z + (tip?.oz || 0) + SEAT.z - this.oz; r[ROW.y] = SEAT.y - .95 * s + (v.y || 0) + (tip?.y || 0) + up + geo.vfloor(v, v.x, v.z); }
      r[ROW.yaw] = ANGLES.y + f[F.yaw]; tilt = -ANGLES.x; roll = ANGLES.z;
    }
    const pit = r[ROW.pitch] = f[F.pitch], rol = r[ROW.roll] = f[F.roll], twi = r[ROW.twist] = f[F.twist]; r[ROW.drop] = 0; r[ROW.nod] = f[F.nod]; r[ROW.turn] = f[F.turn]; r[ROW.tip] = f[F.tip] - (v.t?.two ? roll * .55 : 0); r[ROW.tilt] = tilt; r[ROW.side] = roll; r[ROW.shift] = 0; r[ROW.swL] = r[ROW.swR] = 0;
    if (p.key === 'player') { const rig = this.playerEarRig, ears = this.playerEarphones; rig.visible = ((this.ctx.phoneMusic?.index ?? -1) >= 0 || !!this.ctx.phoneMusic?.radio) && fade > 0; if (rig.visible) { rig.position.set(r[ROW.x] + this.ox, r[ROW.y] + .95 * s, r[ROW.z] + this.oz); rig.rotation.set(-r[ROW.pitch] - r[ROW.tilt], r[ROW.yaw], r[ROW.roll] + r[ROW.side], 'YXZ'); ears.position.set(0, -.95 * s, 0); ears.scale.setScalar(s); ears.visible = true; } }
    const cy = Math.cos(f[F.yaw]), sy = Math.sin(f[F.yaw]), g = f[F.grip]; r[ROW.hLt] = -1.35 * g; r[ROW.hRt] = 1.35 * g;
    for (let k = 0; k < 2; k++) {
      const S = k ? 1 : -1; { let i = k ? F.hR : F.hL, x = f[i] - f[F.x], y = f[i+1] - f[F.y], z = f[i+2] - f[F.z], X = (cy*x - sy*z) / s, Z = (sy*x + cy*z) / s, Y = y / s + .95 - 1.04;       // into the person's own axes, then into the trunk's
        let c = Math.cos(-rol), n = Math.sin(-rol), a = X*c - Y*n, b = X*n + Y*c; X = a; Y = b; c = Math.cos(pit); n = Math.sin(pit); a = Y*c - Z*n; b = Y*n + Z*c; Y = a; Z = b; c = Math.cos(-twi); n = Math.sin(-twi); a = X*c + Z*n; b = -X*n + Z*c; X = a; Z = b;
        this.arm(X - S * J.sh * build, Y + 1.04 - 1.415, Z, S, g); const o = this.o, w = k ? ROW.aRp : ROW.aLp; r[w] = o[0]; r[w+1] = o[1]; r[w+2] = o[2]; r[w+3] = o[3]; }
      { const i = k ? F.fR : F.fL, x = f[i] - f[F.x], y = f[i+1] - f[F.y], z = f[i+2] - f[F.z], X = (cy*x - sy*z) / s - S * J.hip * build, Y = y / s + .05, Z = (sy*x + cy*z) / s, D = Math.hypot(X, Y) || .01, d = Math.min(Math.hypot(D, Z), T1 + T2 - .002), o = clamp(Math.atan2(X, -Y), -1.5, 1.5);
        const a = Math.atan2(-Z, D) + Math.acos(clamp((T1*T1 + d*d - T2*T2) / (2*T1*d), -1, 1)), n = Math.PI - Math.acos(clamp((T1*T1 + T2*T2 - d*d) / (2*T1*T2), -1, 1)), w = k ? ROW.lRp : ROW.lLp; r[w] = a; r[w+1] = S * o - .012; r[w+2] = n; r[w+3] = f[k ? F.aR : F.aL] - (a - n); }
    }
  }
  // Two-bone arm: elbow angle from the distance, elbow turned outwards, then the shoulder that brings the hand to (x, y, z)
  arm(x, y, z, S, grip) {
    const o = this.o, d = clamp(Math.hypot(x, y, z), .12, L1 + L2 - .004), e = Math.acos(clamp((d*d - L1*L1 - L2*L2) / (2*L1*L2), -1, 1)), k = d / (Math.hypot(x, y, z) || 1); x *= k; y *= k; z *= k; const t = S * (.25 + .5 * grip), se = Math.sin(e) * L2, qx = -Math.sin(t) * se, qy = -(L1 + Math.cos(e) * L2), qz = -Math.cos(t) * se, A = Math.hypot(qx, qy), ph = Math.atan2(qy, qx), ac = Math.acos(clamp(x / A, -1, 1));
    let b = -ph - ac, c = -ph + ac; b = wrap(b); c = wrap(c); if (Math.abs(c) < Math.abs(b)) b = c; const Y = qx * Math.sin(b) + qy * Math.cos(b); o[0] = wrap(Math.atan2(z, y) - Math.atan2(qz, Y)); o[1] = S * b; o[2] = t; o[3] = e; return o;
  }
  draw(p, d) { const Q = this.ctx.quality, n = this.near, l = d < (Q > 1 ? 9 : 5) && n[0] < 5 ? (n[0]++, 0) : d < (Q > 1 ? 30 : 16) && n[1] < 26 ? (n[1]++, 1) : 2, u = this.lod[l][p.outfit].userData; u.a.array[u.n++] = p.id; this.drawn++; }
  // The person at the controls of a vehicle, as they sit there normally; v.act takes over during an animation
  put(v, d, time) {
    const t = v.t, two = t.two; if (d > (two ? 190 : 60)) return; if (v.m?.ref === 'player') { const p = this.who('player', .6137, 'player'); if (!p) return; const h = two && t.kind !== 'bike'; if (p.hel !== h) { p.hel = h; this.wear(p, 'player'); } riding(v, this.f, p.scale); this.phone(p, this.f, time); this.thing?.hand(this.f, p.scale); this.pose(p, this.f, v); this.thing?.place(this, v, this.f, p.scale); p.row[ROW.walk] = 0; this.draw(p, d); return; }
    const kind = t.n === 'scooter' || t.n === 'moto' ? t.n : t.kind === 'bike' ? 'bike' : 'car', p = this.who(v.dr || v, v.dr?.seed ?? v.seed0 ?? (v.seed0 = Math.random()), kind); if (!p) return;
    riding(v, this.f, p.scale, d < 40 ? time : 0, p.seed); shotPose(this.f, v.shotHealth?.driver, v.driverShotAt || v.driverHitAt || time, time, p.scale); this.pose(p, this.f, v); this.draw(p, d);
  }
  passenger(v, d, time) { const p = this.who(v.m, ((v.seed0 ?? .5) * 7.31) % 1, 'car'); if (!p) return; const t = v.t, m = v.model && v.view, e = t.eye, top = m ? Math.min(m[1] - .12, (v.roof || 9) - .22) : e[1]; seated(this.f, m ? -m[0] : -t.drv[0], top - .675 * p.scale, m ? m[2] + .05 : e[2] + .03, p.scale, p.seed); this.f[F.pitch] = -.2; this.f[F.fL+2] -= .22; this.f[F.fR+2] -= .22; this.f[F.fL+1] += .16; this.f[F.fR+1] += .16; if (m) within(this.f, top, v.under || 0, p.scale); shotPose(this.f, v.shotHealth?.passenger, v.passengerShotAt || v.passengerHitAt || time, time, p.scale); this.pose(p, this.f, v); this.draw(p, d); }
  look(key) { const p = this.map.get(key); return p ? { row: p.row.slice(), outfit: p.outfit, scale: p.scale, flags: p.flags, age: p.age, woman: p.woman, oname: p.oname, x: p.row[0] + this.ox, z: p.row[2] + this.oz } : null; }
  end() { let n = 0; for (let i = 0; i < this.all.length; i++) { const o = this.all[i], c = o.userData.n; o.visible = c > 0; o.geometry.instanceCount = c; if (c) { range(o.userData.a, c); n++; } } this.calls = n; if (n) this.m.tex.needsUpdate = true; }
}
