// The car in three dimensions. The one being driven is, all the time, a rigid body in cannon-es (vendor/, MIT) standing on
// the four sprung wheels of its RaycastVehicle; any other vehicle becomes one from the moment something hits it until it
// has settled. So leaning, diving, squatting, hopping and going over are one motion and nothing decides them: the engine
// does, from gravity, the springs, the pull of the tyres at road level and the momentum of blows.
// Where the car goes along the ground (engine, steering, grip, walls) stays the game's (lib/driving.js).
// v.tip = { a: roll, p: pitch, y, ox, oz: how to draw it, up: how upright (1 = on its wheels) }.
import * as CANNON from '../vendor/cannon-es.js';
import * as THREE from 'three';
import { LOST } from './vehicles.js';
import { lose } from './vehicle-damage.js';

const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3();
const STIFF = 34, REST = .3, G = 9.81;
export const upright = v => !v.tip || v.tip.up > .9;
export const lift = v => v.tip ? v.tip.y : 0;
export const prime = v => v.seen ||= { vx: v.vx || 0, vz: v.vz || 0 };
// is this vehicle's body being simulated (so its own makeshift springs must keep quiet)?
export const sprung = v => !!v.tip?.world && !v.t.two;

export function tumble(v, dt, ctx) {
  if (dt <= 0) return;
  const s = prime(v), dx = v.vx - s.vx, dz = v.vz - s.vz; s.vx = v.vx; s.vz = v.vz;
  const h = Math.min(dt, .05), jolt = Math.hypot(dx, dz), two = v.t.two, mine = ctx.traffic?.driving?.v === v;
  if (mine && !two && !v.tip?.world) build(v);
  // a change of speed too sudden for any tyre or brake is a blow (above 40 m/s it is a jump on the map)
  const blow = jolt > Math.max(1.2, 14 * h) && jolt < 40;
  if (blow) strike(v, dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw), -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw));
  const t = v.tip; if (!t?.world) return;
  const b = t.body; v.rest = 0;
  // the tyres push at road level, below the centre of mass: the body leans out of bends, dives and squats
  if (!blow && !two && t.up > .9 && t.ground) {
    const k = Math.min(1, 1.1 * G * h / (jolt || 1));
    b.applyImpulse(new CANNON.Vec3(dx * k * b.mass, 0, dz * k * b.mass), new CANNON.Vec3(0, -t.com, 0));
  }
  if (t.up > .9) {                       // on its wheels it heads where the steering says; tipped, the body says
    Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); E.y = v.yaw; Q.setFromEuler(E);
    b.quaternion.set(Q.x, Q.y, Q.z, Q.w); b.angularVelocity.y *= Math.exp(-12 * h);
  }
  b.position.x = v.x; b.position.z = v.z; b.velocity.x = v.vx; b.velocity.z = v.vz;
  const fall = b.velocity.y;
  b.wakeUp(); t.world.step(1 / 120, h, 8);
  if (t.up <= .9) { const k = Math.exp(-1.5 * h); if (b.position.y < t.com + .9) { b.velocity.x *= k; b.velocity.z *= k; b.angularVelocity.y *= k; } s.vx = v.vx = b.velocity.x; s.vz = v.vz = b.velocity.z; }      // scraping along
  if (fall < -2.5 && b.velocity.y > fall * .4) {                  // hits the ground
    ctx.audio?.play?.('crash', Math.min(.8, -fall * .15), v);
    if (t.up < .7) { ctx.fx?.sparks?.(v.x, .2, v.z, v.vx, v.vz, 8, 3); if (v.panels && !two) { const i = t.a > 0 ? 2 : 3; v.panels[i] = Math.min(1, v.panels[i] + .08); v.dmg = Math.min(1, (v.dmg || 0) + .04); } }
  }
  read(v, t);
  t.ground = t.car ? t.car.wheelInfos.some(w => w.isInContact) : false;
  if (t.up < -.8 && !t.roofed) { t.roofed = true; if (!two && !v.bus) lose(v, LOST.ROOF, 8); }      // landed on it
  t.calm = b.velocity.length() < .5 && b.angularVelocity.length() < .4 ? t.calm + h : 0; t.time += h;
  if (mine || !(t.calm > .5 || t.time > 9)) return;
  t.world = t.body = t.car = null; if (t.up > .9 || two) v.tip = null; else v.vx = v.vz = s.vx = s.vz = 0;      // a two-wheeler then lies as it always has
}

// where and how to draw it: the body's place and turn, as the game's angles
function read(v, t) {
  const b = t.body; Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); E.setFromQuaternion(Q, 'YXZ'); P.set(0, t.com, 0).applyQuaternion(Q);
  v.yaw = E.y; t.p = E.x; t.a = E.z; t.up = P.y / t.com; t.ox = -P.x; t.oz = -P.z; t.y = b.position.y - P.y;
}

// The tyres hold the bottom while a blow pushes above them, so part of its momentum (GRIP) turns the vehicle about the
// wheels on the far side: angular momentum m dv h over the moment of inertia about that edge. Whether it falls back or
// goes over is then a matter of energy and shape.
const GRIP = .45;
const about = (dv, h, half, H) => dv * GRIP * h / (((2 * half) ** 2 + H * H) / 12 + h * h + half * half);
const shape = v => { const two = v.t.two, H = two ? 1.1 : v.t.h || 1.5; return { H, com: H * (two ? .45 : .38), half: two ? .3 : v.hw * .92 }; };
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
  // no friction in the engine: on a box sliding flat on its corners it trips it far too readily; the slide is slowed above
  world.addContactMaterial(new CANNON.ContactMaterial(road, paint, { friction: 0, restitution: .05 }));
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
