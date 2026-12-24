// Blows rock vehicles and can put them over; steering never does. From the blow until it settles, a vehicle is a
// rigid body in cannon-es (vendor/, MIT): gravity, corners digging in, bouncing and coming to rest are all the engine's.
// Where the vehicle is along the ground stays the game's own business, so walls keep stopping it.
// v.tip = { a: roll, p: pitch, y, ox, oz: how to draw it, up: how upright (1 = on its wheels) }.
import * as CANNON from '../vendor/cannon-es.js';
import * as THREE from 'three';

const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3();
export const upright = v => !v.tip || v.tip.up > .9;
export const lift = v => v.tip ? v.tip.y : 0;
export const prime = v => v.seen ||= { vx: v.vx || 0, vz: v.vz || 0 };

export function tumble(v, dt, ctx) {
  if (dt <= 0) return;
  const s = prime(v), dx = v.vx - s.vx, dz = v.vz - s.vz; s.vx = v.vx; s.vz = v.vz;
  // every blow counts, big or small (a metre or two a second is not one: that is steering, braking and kerbs; above 40 it is
  // a jump on the map). What it does follows from the momentum it brought and the shape of the vehicle.
  const jolt = Math.hypot(dx, dz), c = Math.cos(v.yaw), n = Math.sin(v.yaw);
  if (jolt > 2 && jolt < 40) strike(v, dx * c - dz * n, -dx * n - dz * c);
  const t = v.tip; if (!t?.world) return;
  const b = t.body, h = Math.min(dt, .05); v.rest = 0;
  b.position.x = v.x; b.position.z = v.z; b.velocity.x = v.vx; b.velocity.z = v.vz;
  const fall = b.velocity.y;
  t.world.step(1 / 120, h, 8);
  if (t.body.position.y < t.com + .9) { const k = Math.exp(-(t.up > .9 ? .6 : 1.5) * h); b.velocity.x *= k; b.velocity.z *= k; b.angularVelocity.y *= k; }      // scraping along
  s.vx = v.vx = b.velocity.x; s.vz = v.vz = b.velocity.z;
  if (fall < -2 && b.velocity.y > fall * .4) {                  // hits the ground
    ctx.audio?.play?.('crash', Math.min(.8, -fall * .15), v); ctx.fx?.sparks?.(v.x, .2, v.z, v.vx, v.vz, 8, 3);
    if (v.panels && !two) { const i = t.a > 0 ? 2 : 3; v.panels[i] = Math.min(1, v.panels[i] + .08); v.dmg = Math.min(1, (v.dmg || 0) + .04); }
  }
  Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); P.set(0, t.com, 0).applyQuaternion(Q);
  v.yaw = E.y; t.p = E.x; t.a = E.z; t.up = P.y / t.com; t.ox = -P.x; t.oz = -P.z; t.y = b.position.y - P.y; t.time += h;
  if (t.up < .3) t.roofed ||= t.up < -.8;
  t.calm = b.velocity.length() < .6 && b.angularVelocity.length() < .5 ? t.calm + h : 0;
  if (t.calm > .4 || t.time > 9) { t.world = t.body = null; if (t.up > .9 || v.t.two) v.tip = null; else v.vx = v.vz = s.vx = s.vz = 0; }      // a two-wheeler then lies as it always has
}

// The tyres hold the bottom while the blow pushes above them, so part of the momentum (GRIP) turns the vehicle about the
// wheels on the far side: angular momentum m dv h over the moment of inertia about that edge. It then either falls back
// or goes over, according to whether that energy lifts its centre of mass past the edge: tall and narrow things go over
// easily, low and wide ones hardly ever, and no car flips end over end.
const GRIP = .45;
const about = (dv, h, half, H) => dv * GRIP * h / (((2 * half) ** 2 + H * H) / 12 + h * h + half * half);
function strike(v, side, ahead) {
  const two = v.t.two, H = two ? 1.1 : v.t.h || 1.5, com = H * (two ? .45 : .38), half = two ? .3 : v.hw * .92;
  const roll = about(side, com, half, H), pitch = about(ahead, com, v.hl * .9, H);
  if (!v.tip?.world) {
    if (Math.abs(roll) < .5 && Math.abs(pitch) < .5) return;              // too little to be seen: the springs take it
    start(v, H, com, half);
  }
  const b = v.tip.body, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
  b.angularVelocity.x += fx * roll - fz * pitch; b.angularVelocity.z += fz * roll + fx * pitch;      // the top goes the way it was pushed
  b.velocity.y += Math.min(4, Math.abs(roll) * half * .7 + Math.abs(pitch) * .4);                    // the centre rises as it pivots
  b.wakeUp(); v.tip.time = v.tip.calm = 0;
}

function start(v, H, com, half) {
  const was = v.tip, world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
  const road = new CANNON.Material('road'), paint = new CANNON.Material('paint');
  // no friction in the engine: on a box sliding flat on its corners it trips it far too readily; the slide is slowed above
  world.addContactMaterial(new CANNON.ContactMaterial(road, paint, { friction: 0, restitution: .05 }));
  const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), material: road }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); world.addBody(ground);
  const body = new CANNON.Body({ mass: v.t.mass || 1400, material: paint, angularDamping: .08, linearDamping: .02 });
  body.addShape(new CANNON.Box(new CANNON.Vec3(half, H / 2, v.hl * .9)), new CANNON.Vec3(0, H / 2 - com, 0));
  Q.setFromEuler(E.set(was?.p || 0, v.yaw, was?.a || 0, 'YXZ')); body.quaternion.set(Q.x, Q.y, Q.z, Q.w);
  P.set(0, com, 0).applyQuaternion(Q); body.position.set(v.x, (was?.y || 0) + P.y + .01, v.z);
  body.velocity.set(v.vx, 0, v.vz);
  world.addBody(body);
  v.tip = { world, body, com, a: was?.a || 0, p: was?.p || 0, y: was?.y || 0, ox: 0, oz: 0, up: was?.up ?? 1, calm: 0, time: 0, roofed: was?.roofed };
}
