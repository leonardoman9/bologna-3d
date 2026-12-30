// The car in three dimensions. The one being driven is, all the time, a rigid body in cannon-es (vendor/, MIT) standing on
// the four sprung wheels of its RaycastVehicle; any other vehicle becomes one from the moment something hits it hard enough
// to lean until it has settled. So leaning, diving, squatting and going over are one motion and nothing decides them: they
// come from gravity, the springs, the pull of the tyres at road level (no more than their grip), the impulses of blows at
// the height where they land (lib/blow.js) and, once off its wheels, dry friction where the bodywork touches the road.
// Where the car goes along the ground (engine, steering, grip, walls) stays the game's (lib/driving.js, lib/vehicle-hit.js).
// v.tip = { a: roll, p: pitch, y, ox, oz: how to draw it, up: how upright (1 = on its wheels) }.
import * as CANNON from '../vendor/cannon-es.js';
import * as THREE from 'three';
import { LOST } from './vehicles.js';
import { lose } from './vehicle-damage.js';
import { centre, struck, touch, forget } from './blow.js';

const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3();
const STIFF = 34, REST = .3, G = 9.81, STEP = 1 / 120;
const SCRAPE = .45, RUBBER = .9;           // friction on the road: sheet metal, a tyre dragged sideways
const PRESS = 14;                          // N per kg of car
const TURNS = .2;                          // of the energy a blow uses up, what may turn the vehicle: the rest bends metal
const N = new CANNON.Vec3(), R = new CANNON.Vec3(), D = new CANNON.Vec3(), V = new CANNON.Vec3(), W = new CANNON.Vec3();
export const upright = v => !v.tip || v.tip.up > .9;
export const lift = v => v.tip ? v.tip.y : 0;
const last = v => v.seen ||= { vx: v.vx || 0, vz: v.vz || 0 };
// about to be knocked: what it was doing long ago is no part of the blow
export function prime(v) {
  const s = last(v);
  if (v.mode !== 1 && v.mode !== 2 && !v.blow?.n) { s.vx = v.vx || 0; s.vz = v.vz || 0; }
}
// is this vehicle's body being simulated (so its own makeshift springs must keep quiet)?
export const sprung = v => !!v.tip?.world && !v.t.two;

export function tumble(v, dt, ctx) {
  if (dt <= 0) return;
  const mine = ctx.traffic?.driving?.v === v, two = v.t.two, q = v.blow;
  if (mine && !two && !v.tip?.world) { build(v); const s = last(v); if (!q?.n) { s.vx = v.vx; s.vz = v.vz; } }
  if (two || v.bus) return topple(v, dt, ctx, mine);
  const s = last(v), dx = v.vx - s.vx, dz = v.vz - s.vz, m = v.t.mass || 1400, h = Math.min(dt, .05); s.vx = v.vx; s.vz = v.vz;
  // what the known blows do not explain is the tyres; if it is too sudden for any tyre or brake it is a blow nobody has
  // placed, and lands on whatever sticks out on that side (above 40 m/s it is a jump on the map)
  let tx = dx - (q?.n ? q.jx / m : 0), tz = dz - (q?.n ? q.jz / m : 0), pull = Math.hypot(tx, tz);
  if (pull > Math.max(1.2, 14 * h)) { if (pull < 40) struck(v, tx * m, tz * m, touch(v, v.x - tx, v.z - tz), .33 * m * pull * pull); tx = tz = pull = 0; }
  if (v.blow?.n) land(v, v.blow, m);
  const t = v.tip; if (!t?.world) return;
  const b = t.body, spin = mine ? 'r' : 'w', over = t.up <= .9; v.rest = 0;
  if (!over) {                           // on its wheels it heads where the steering says; tipped, the body says
    Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); E.y = v.yaw; Q.setFromEuler(E);
    b.quaternion.set(Q.x, Q.y, Q.z, Q.w); b.angularVelocity.y = 0; b.updateInertiaWorld(true);
    // the tyres push at road level, below the centre of mass: the body leans out of bends, dives and squats
    if (t.ground && pull > 0) { const k = Math.min(1, 1.12 * (v.t.grip || 8) * h / pull) * m; R.set(0, -b.position.y, 0); N.set(tx * k, 0, tz * k); R.cross(N, W); b.invInertiaWorld.vmult(W, D); b.angularVelocity.vadd(D, b.angularVelocity); b.angularVelocity.y = 0; }
  } else b.angularVelocity.y = v[spin] || 0;
  b.position.x = v.x; b.position.z = v.z; b.velocity.x = v.vx; b.velocity.z = v.vz;
  const fall = b.velocity.y, n = Math.max(1, Math.round(h / STEP)), sub = h / n; let scrape = 0;
  // a wheel carries what its spring can (PRESS); lying down, the wheels point at nothing
  for (let i = 0; i < 4; i++) t.car.wheelInfos[i].maxSuspensionForce = PRESS * m * Math.max(0, Math.min(1, (t.up - .15) / .2));
  b.wakeUp(); for (let i = 0; i < n; i++) { t.world.step(sub); if (over) scrape += rub(t, b, sub); }
  read(v, t);
  if (over) { s.vx = v.vx = b.velocity.x; s.vz = v.vz = b.velocity.z; }
  if (t.up <= .9) v[spin] = over ? b.angularVelocity.y : v[spin] || 0;
  if (fall < -2.5 && b.velocity.y > fall * .4) {                  // hits the ground
    ctx.audio?.play?.('crash', Math.min(.8, -fall * .15), v);
    if (t.up < .7) { ctx.fx?.sparks?.(v.x, .2, v.z, v.vx, v.vz, 8, 3); if (v.panels) { const i = t.a > 0 ? 2 : 3; v.panels[i] = Math.min(1, v.panels[i] + .08); v.dmg = Math.min(1, (v.dmg || 0) + .04); } }
  } else if (scrape && Math.hypot(v.vx, v.vz) > 3 && (t.spark = (t.spark || 0) - h) < 0) { t.spark = .09; ctx.fx?.sparks?.(v.x + t.ox * .5, .12, v.z + t.oz * .5, -v.vx, -v.vz, 3, 2.5); }
  t.ground = grounded(t.car);
  if (t.up < -.8 && !t.roofed) { t.roofed = true; lose(v, LOST.ROOF, 8); }      // landed on it
  const still = b.velocity.length() < .3; t.calm = still && b.angularVelocity.length() < .12 ? t.calm + h : 0; t.time += h;
  if (mine || !(t.calm > .5 || t.time > 9 && still || t.time > 40)) return;
  t.world = t.body = t.car = null; if (t.up > .9) v.tip = null; else v.vx = v.vz = v.w = s.vx = s.vz = 0;
}
const grounded = car => { if (car) for (let i = 0; i < 4; i++) if (car.wheelInfos[i].isInContact) return true; return false; };

// The blows since the last frame. Their momentum along the ground is in v.vx, v.vz already; what is left is their moment
// about the centre of mass, which turns the body as its inertia allows.
function land(v, q, m) {
  if (!v.tip?.world) {
    const H = v.t.h || 1.5, c = centre(v.t), k = m * (4 * v.hw * v.hw + H * H) / 12;
    if (Math.hypot(q.mx - c * q.jz, q.mz + c * q.jx) / k < .25 && Math.hypot(q.jx, q.jz) < 2.5 * m && !q.jy) return forget(q);            // too little to be seen
    build(v);
  }
  const t = v.tip, b = t.body, w = b.angularVelocity, c = b.position.y; W.set(q.mx - c * q.jz, 0, q.mz + c * q.jx);
  b.updateInertiaWorld(true); b.invInertiaWorld.vmult(W, D);
  // the point that is struck gives way as the body turns, so it takes less of a push than one level with the middle;
  // once it is rolling, whatever it runs into meets now one side of it now another, and mostly just stops it
  const flat = q.jx * q.jx + q.jz * q.jz; if (!q.jy && flat > 0) { const k = (t.up > .8 ? 1 : Math.max(.2, t.up / .8)) / (1 + W.dot(D) * m / flat); W.scale(k, W); D.scale(k, D); }
  const half = W.dot(D) / 2, along = w.dot(W), most = q.e * TURNS;      // the energy it would take, and the most there is for it
  if (half > 0 && half + along > most) D.scale((Math.sqrt(along * along + 4 * half * most) - along) / (2 * half), D);
  w.vadd(D, w); b.velocity.y += q.jy / m; if (q.jy || flat > .04 * m * m) t.time = t.calm = 0; forget(q);
}

// Dry friction of a car off its wheels, wherever it touches the road: at each point no more than the weight there allows,
// and never more than stops that point.
function hold(b, f, ax, az) {
  b.angularVelocity.cross(R, V); const s = (V.x + b.velocity.x) * ax + (V.z + b.velocity.z) * az; if (!s) return;
  D.set(ax, 0, az); R.cross(D, W); b.invInertiaWorld.vmult(W, N);
  const j = -Math.sign(s) * Math.min(f, Math.abs(s) / (b.invMass + W.dot(N)));
  b.velocity.x += j * ax * b.invMass; b.velocity.z += j * az * b.invMass; N.scale(j, N); b.angularVelocity.vadd(N, b.angularVelocity);
}
function rub(t, b, h) {
  let touching = 0; const C = t.world.contacts;
  for (let i = 0; i < C.length; i++) {
    const c = C[i], f = c.multiplier * h; if (!(f > 0)) continue; touching++;
    const r = c.bj === b ? c.rj : c.ri; R.set(r.x, r.y, r.z); b.angularVelocity.cross(R, V);
    const x = V.x + b.velocity.x, z = V.z + b.velocity.z, l = Math.hypot(x, z); if (l > 1e-5) hold(b, SCRAPE * f, x / l, z / l);
  }
  // still on some of its wheels: they roll, and are dragged sideways
  D.set(1, 0, 0); b.quaternion.vmult(D, D); const l = Math.hypot(D.x, D.z), ax = D.x / l, az = D.z / l;
  if (l > .05) for (let i = 0; i < 4; i++) {
    const w = t.car.wheelInfos[i], f = Math.min(w.suspensionForce, w.maxSuspensionForce) * h; if (!w.isInContact || !(f > 0)) continue;
    w.raycastResult.hitPointWorld.vsub(b.position, R); hold(b, RUBBER * f, ax, az); hold(b, .03 * f, -az, ax);
  }
  return touching;
}

// where and how to draw it: the body's place and turn, as the game's angles
function read(v, t) {
  const b = t.body; Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); P.set(0, t.com, 0).applyQuaternion(Q);
  v.yaw = E.y; t.p = E.x; t.a = E.z; t.up = P.y / t.com; t.ox = -P.x; t.oz = -P.z; t.y = b.position.y - P.y;
}

// Two wheels and buses: they topple by a plainer rule, as they always have. A share (GRIP) of the momentum of the blow
// turns them about the wheels on the far side: angular momentum m dv h over the moment of inertia about that edge.
const GRIP = .45;
const about = (dv, h, half, H) => dv * GRIP * h / (((2 * half) ** 2 + H * H) / 12 + h * h + half * half);
const shape = v => { const two = v.t.two, H = two ? 1.1 : v.t.h || 1.5; return { H, com: two ? H * .45 : v.bus ? H * .38 : centre(v.t), half: two ? .3 : v.hw * .92 }; };
function topple(v, dt, ctx, mine) {
  if (v.blow?.n) forget(v.blow);
  const s = last(v), dx = v.vx - s.vx, dz = v.vz - s.vz; s.vx = v.vx; s.vz = v.vz;
  const h = Math.min(dt, .05), jolt = Math.hypot(dx, dz), two = v.t.two, blow = jolt > Math.max(1.2, 14 * h) && jolt < 40;
  if (blow) strike(v, dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw), -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw));
  const t = v.tip; if (!t?.world) return;
  const b = t.body; v.rest = 0;
  if (!blow && !two && t.up > .9 && t.ground) { const k = Math.min(1, 1.1 * G * h / (jolt || 1)); N.set(dx * k * b.mass, 0, dz * k * b.mass); R.set(0, -t.com, 0); b.applyImpulse(N, R); }
  if (t.up > .9) {
    Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); E.y = v.yaw; Q.setFromEuler(E);
    b.quaternion.set(Q.x, Q.y, Q.z, Q.w); b.angularVelocity.y *= Math.exp(-12 * h);
  }
  b.position.x = v.x; b.position.z = v.z; b.velocity.x = v.vx; b.velocity.z = v.vz;
  const fall = b.velocity.y;
  b.wakeUp(); t.world.step(STEP, h, 8);
  if (t.up <= .9) { const k = Math.exp(-1.5 * h); if (b.position.y < t.com + .9) { b.velocity.x *= k; b.velocity.z *= k; b.angularVelocity.y *= k; } s.vx = v.vx = b.velocity.x; s.vz = v.vz = b.velocity.z; }
  if (fall < -2.5 && b.velocity.y > fall * .4) {
    ctx.audio?.play?.('crash', Math.min(.8, -fall * .15), v);
    if (t.up < .7) { ctx.fx?.sparks?.(v.x, .2, v.z, v.vx, v.vz, 8, 3); if (v.panels && !two) { const i = t.a > 0 ? 2 : 3; v.panels[i] = Math.min(1, v.panels[i] + .08); v.dmg = Math.min(1, (v.dmg || 0) + .04); } }
  }
  read(v, t);
  t.ground = grounded(t.car);
  if (t.up < -.8 && !t.roofed) t.roofed = true;
  t.calm = b.velocity.length() < .5 && b.angularVelocity.length() < .4 ? t.calm + h : 0; t.time += h;
  if (mine || !(t.calm > .5 || t.time > 9)) return;
  t.world = t.body = t.car = null; if (t.up > .9 || two) v.tip = null; else v.vx = v.vz = s.vx = s.vz = 0;      // a two-wheeler then lies as it always has
}
function strike(v, side, ahead) {
  const { H, com, half } = shape(v), roll = about(side, com, half, H), pitch = about(ahead, com, v.hl * .9, H);
  if (!v.tip?.world) {
    if (Math.abs(roll) < .25 && Math.abs(pitch) < .25) return;            // too little to be seen
    build(v);
  }
  const b = v.tip.body, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
  b.angularVelocity.x += fx * roll - fz * pitch; b.angularVelocity.z += fz * roll + fx * pitch;      // the top goes the way it was pushed
  b.velocity.y += Math.min(4, Math.abs(roll) * half * .7 + Math.abs(pitch) * .4);                    // the centre rises as it pivots
  v.tip.time = v.tip.calm = 0;
}

function build(v) {
  const was = v.tip, two = v.t.two, { H, com, half } = shape(v), world = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
  const road = new CANNON.Material('road'), paint = new CANNON.Material('paint');
  // no friction in the engine: its own does not depend on how hard the two are pressed together, and trips a box far too readily; see rub()
  world.addContactMaterial(new CANNON.ContactMaterial(road, paint, { friction: 0, restitution: v.t.two || v.bus ? .05 : 0, contactEquationRelaxation: v.t.two || v.bus ? 3 : 12 }));      // slack: sheet metal crumples, it does not bounce
  const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), material: road }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); ground.aabbNeedsUpdate = true; world.addBody(ground);      // its bounding box was made while it still stood upright: without this, wheels at z > 0 find no road
  const body = new CANNON.Body({ mass: v.t.mass || 1400, material: paint, angularDamping: .12, linearDamping: 0 });
  const floor = two ? 0 : .22;           // the shell stops short of the road: the wheels are what stands on it
  body.addShape(new CANNON.Box(new CANNON.Vec3(half, (H - floor) / 2, v.hl * .9)), new CANNON.Vec3(0, (H + floor) / 2 - com, 0));
  Q.setFromEuler(E.set(was?.p || 0, v.yaw, was?.a || 0, 'YXZ')); body.quaternion.set(Q.x, Q.y, Q.z, Q.w);
  P.set(0, com, 0).applyQuaternion(Q); body.position.set(v.x, (was?.y || 0) + P.y, v.z);
  body.velocity.set(v.vx, 0, v.vz);
  let car = null;
  if (two) world.addBody(body);
  else {
    car = new CANNON.RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
    const r = v.t.wr || .32, sag = G / (4 * STIFF), wb = v.t.wb || v.hl * 1.3;
    for (const x of [-1, 1]) for (const z of [-1, 1]) car.addWheel({ radius: r, directionLocal: new CANNON.Vec3(0, -1, 0), axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(x * half, r + REST - sag - com, z * wb / 2), suspensionStiffness: STIFF, suspensionRestLength: REST, maxSuspensionTravel: .22,
      dampingCompression: 3.2, dampingRelaxation: 4.2, maxSuspensionForce: 1e6, frictionSlip: 0 });
    car.addToWorld(world);
  }
  v.tip = { world, body, car, com, ground: true, a: was?.a || 0, p: was?.p || 0, y: was?.y || 0, ox: 0, oz: 0, up: was?.up ?? 1, calm: 0, time: 0, roofed: was?.roofed };
}
