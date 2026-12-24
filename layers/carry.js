// Picking things and fallen people up with one's hands (E), putting them down (E) and throwing them (click or Q).
// Nothing is copied: a held thing stays the body its owner already draws (lib/physics.js, lib/indoor.js, the ragdoll of
// layers/people.js), moved by hand while it is held and let go with a velocity that depends on its mass. So whatever it
// does afterwards (bounce, lie, be run over) is what loose things already do; here only the blows of what was thrown are
// added. This layer runs before the physics ones, so that they draw the held thing where it is this frame.
import * as THREE from 'three';
import { engine } from '../lib/physics.js';
import { makeArm } from '../lib/fp-kit.js';
import { damageVehicle, hooks } from '../lib/vehicle-damage.js';
import { quietZone } from '../lib/quiet-zones.js';
import { K } from '../lib/people-pose.js';

const EYE = 1.7, THROW = 420;          // joules an arm puts into a throw
const TOO_HEAVY = 140, DRAG = 45;      // kg
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = k => k * k * (3 - 2 * k);
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const NAMES = { chair: 'la sedia', table: 'il tavolino', bin: 'il cestino', bike: 'la bici', box: 'lo scatolone', crate: 'la cassetta', cone: 'il cono', flowers: 'i fiori', menu: 'la lavagna', parasol: 'l’ombrellone', barrier: 'la transenna', bench: 'la panchina', planter: 'la fioriera', sign: 'il cartello', post: 'il palo' };
export const throwSpeed = mass => clamp(Math.sqrt(2 * THROW / mass), 3.2, 15);

export async function add(ctx) {
  const { camera, geo, scene } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0;
  if (!camera.parent) scene.add(camera);
  // ---- the arms, built once, in the camera's own space
  const rig = new THREE.Group(); rig.visible = false; camera.add(rig);
  const arms = [makeArm(rig, -1, 'open', true), makeArm(rig, 1, 'open', true)]; rig.traverse(o => o.layers.enableAll());

  const eye = V(), dir = V(), fwd = V(), right = V(), feet = { y: 0 }, c0 = V(), c1 = V(), tmp = V(), q0 = Q(), q1 = Q(), qy = Q(), e = new THREE.Euler();
  let held = null, target = null, scanT = 0, yaw = 0, pitch = 0, lastX = 0, lastZ = 0;
  const flights = [];

  const walking = () => ctx.mode === 'walk' && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
  function look() {
    eye.copy(camera.position); camera.getWorldDirection(dir); e.setFromQuaternion(camera.quaternion, 'YXZ'); yaw = e.y; pitch = e.x;
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); right.set(Math.cos(yaw), 0, -Math.sin(yaw)); feet.y = eye.y - EYE - (ctx.player.lift || 0);
  }

  // ---- what is being looked at
  let best = null, bestScore = 1e9;
  // is the line of sight within `size` of (x, y, z), close enough to reach?
  function aim(x, y, z, size, reach = 1.9) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, flat = Math.hypot(dx, dz);
    if (flat - size > reach || Math.abs(y - feet.y - .8) > 1.7) return -1;
    const t = clamp(dx * dir.x + dy * dir.y + dz * dir.z, 0, 4), miss = Math.hypot(dir.x * t - dx, dir.y * t - dy, dir.z * t - dz);
    return miss < clamp(size * .75 + .16, .24, 1.05) ? miss + t * .04 : -1;
  }
  const blocked = (x, z, y) => !!ctx.physics?.crossed(eye.x, eye.z, x, z, y);
  function offer(score, make) { if (score >= 0 && score < bestScore) { const t = make(); if (t) { best = t; bestScore = score; } } }
  function scan() {
    best = null; bestScore = 1e9; const x = ctx.player.x, z = ctx.player.z;
    // fallen people: any point of the body will do
    for (const p of ctx.people?.list || []) {
      if (p.state !== 'fall' || p.hidden || p.fade < .5 || Math.abs(p.x - x) > 3.5 || Math.abs(p.z - z) > 3.5) continue;
      if (!p.rag && !p.up && p.t < .4 || p.up && p.pose[K.drop] < .35 || Math.hypot(p.vx, p.vz) > 1.2) continue;      // nearly on their feet again: no
      const base = p.fl || 0; let s = -1;
      if (p.rag) { const P = p.rag.x; for (const i of [0, 2, 4, 9, 11]) { const v = aim(P[i*3], P[i*3+1] + base, P[i*3+2], .35); if (v >= 0 && (s < 0 || v < s)) s = v; } }
      else s = aim(p.x, base + .3, p.z, .8);
      if (s >= 0 && !blocked(p.x, p.z, base + .3)) offer(s * .7, () => ({ kind: 'person', p, mass: Math.round(70 * p.scale ** 3), name: 'la persona', soft: false }));
    }
    // knocked over, broken, dropped: whatever lies or slowly moves in the street
    const L = ctx.loose;
    if (L) for (const s of L.near(x, z, 3)) {
      const size = Math.max(s.hx, s.hy, s.hz); if (s.on === false || size > 6) continue;
      if (s.on && Math.hypot(s.vx, s.vy, s.vz) > 1.5) continue;
      offer(aim(s.px, s.py, s.pz, size), () => blocked(s.px, s.pz, s.py) ? null : ({ kind: 'body', s, mass: s.mass, name: nameOf(s.o), soft: false }));
    }
    // furniture and objects still standing
    for (const o of ctx.props?.near?.(x, z, 3, near) || []) {
      if (o.state !== 0 || !o.M.mass || !(o.hold < 400) || o.sitters) continue;      // bolted down, anchored, or in use
      const B = o.M.box, hy = (B.max.y - B.min.y) / 2 * o.s, size = Math.max(o.r, hy);
      offer(aim(o.x, H(o.x, o.z) - H(x, z) + hy, o.z, Math.min(.6, size * .8)), () => blocked(o.x, o.z, hy) ? null : ({ kind: 'prop', o, mass: o.M.mass, name: NAMES[o.type] || 'l’oggetto', soft: true }));
    }
    // inside rooms (heights there are absolute)
    const h = H(x, z);
    for (const p of ctx.indoorProps?.live || []) {
      if (!p.rb || p.opt.fixed) continue; const v = p.rb.linvel(); if (Math.hypot(v.x, v.y, v.z) > 1.5) continue;
      offer(aim(p.at.x, p.at.y - h, p.at.z, Math.max(p.rx, p.rz, p.height / 2)), () => ({ kind: 'indoor', p, mass: p.mass, name: 'l’oggetto', soft: !p.moved }));
    }
    target = best;
    if (best?.kind === 'person') ctx.people.stay(best.p);      // whoever is being reached for does not jump up meanwhile
  }
  const near = [];
  const nameOf = o => NAMES[o?.type] || (o?.sx !== undefined ? 'il pezzo' : o?.mesh ? 'il pezzo' : 'l’oggetto');

  // ---- taking hold: every kind becomes {mass, half (of its box), at(out), q, set(c, q), free(vx, vy, vz, spin), ok()}
  function bodyHold(b, name) {
    const R = engine(); if (!R || !b?.rb) return null;
    const rb = b.rb, o = b.o; rb.setBodyType(R.RigidBodyType.KinematicPositionBased, true); b.carried = o; b.thrown = null;
    return {
      kind: 'body', name, mass: b.mass, half: [b.hx, b.hy, b.hz], q: Q().fromArray(b.q), at: out => out.set(b.px, b.py, b.pz),
      ok: () => b.on && b.o === o && b.rb === rb,
      set(c, q) {
        rb.setTranslation(c, true); rb.setRotation(q, true); b.px = c.x; b.py = c.y; b.pz = c.z; q.toArray(b.q); b.pool.rot(b);
        b.vx = b.vy = b.vz = 0; b.calm = 0; b.age = 0; b.pv = null; if (o.life) o.age = 0;
        if (o.M) ctx.props?.moved?.(o, c.x, c.z);      // street furniture is listed by where it is
      },
      free(vx, vy, vz, spin) {
        rb.setBodyType(R.RigidBodyType.Dynamic, true); rb.setLinvel({ x: vx, y: vy, z: vz }, true); rb.setAngvel({ x: spin * fwd.z, y: spin * .3, z: -spin * fwd.x }, true);
        b.vx = vx; b.vy = vy; b.vz = vz; b.cap = Math.hypot(vx, vy, vz) + 4; b.young = 0; b.calm = 0; b.age = 0; b.carried = null;
      },
      motion(pos, vel) { pos.set(b.px, b.py, b.pz); vel.set(b.vx, b.vy, b.vz); return b.on && b.o === o; },
      damp(k) { if (!b.rb) return; b.vx *= k; b.vz *= k; rb.setLinvel({ x: b.vx, y: b.vy, z: b.vz }, true); },
      thrown(on) { b.thrown = on ? o : null; }, size: Math.max(b.hx, b.hy, b.hz), body: b,
    };
  }
  function indoorHold(p, name) {
    const R = engine(), I = ctx.indoorProps; if (!R || !p.rb) return null;
    const rb = p.rb; rb.setBodyType(R.RigidBodyType.KinematicPositionBased, true); p.carried = true; p.floor0 ??= p.floor;
    for (const s of p.parts) { let m = s.mesh; if (m.isMesh) m.frustumCulled = false; else m.traverse(o => o.frustumCulled = false); }
    const h = () => H(ctx.player.x, ctx.player.z);
    return {
      kind: 'indoor', name, mass: p.mass, half: [p.rx, p.height / 2, p.rz], q: p.q.clone(), at: out => out.copy(p.at).setY(p.at.y - h()),
      // the room it belongs to is no longer shown: it cannot be taken along out of it
      ok() { if (p.rb !== rb) return false; for (let m = p.parts[0]?.mesh; m; m = m.parent) if (!m.visible) return false; return true; },
      set(c, q) { tmp.copy(c); tmp.y += h(); rb.setTranslation(tmp, true); rb.setRotation(q, true); p.at.copy(tmp); p.q.copy(q); p.ok.copy(tmp); I.show(p); I.displaced(p); },
      free(vx, vy, vz, spin) {
        const floor = feet.y + h(); p.carried = false; p.away = true; p.floor = floor; p.lv = I.level(floor);
        for (let i = 0; i < rb.numColliders(); i++) rb.collider(i).setCollisionGroups((1 << 16) | 1 | (2 << (p.lv % 15)));
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) I.floor(p.at.x + a * 3, p.at.z + b * 3, p.lv);
        p.vmax = Math.max(12, Math.hypot(vx, vy, vz)); rb.setBodyType(R.RigidBodyType.Dynamic, true); rb.setLinvel({ x: vx, y: vy, z: vz }, true); rb.setAngvel({ x: spin * fwd.z, y: spin * .3, z: -spin * fwd.x }, true);
      },
      motion(pos, vel) { if (p.rb !== rb) return false; pos.copy(p.at).setY(p.at.y - h()); const v = rb.linvel(); vel.set(v.x, v.y, v.z); return true; },
      damp(k) { const v = rb.linvel(); rb.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true); },
      thrown() {}, size: Math.max(p.rx, p.rz, p.height / 2),
    };
  }
  // the carried body lies across one's arms, face up: [point, along the body to the right, towards oneself, up]
  const CRADLE = [[2, -.34, -.17, .03], [3, -.34, .17, .03], [0, .16, -.09, -.07], [1, .16, .09, -.07], [9, .56, -.07, .03], [10, .56, .07, .03]];
  function personHold(p, mass) {
    const P = ctx.people; if (!P.hold(p)) return null; const x = p.rag.x, rag = p.rag, s = p.scale;
    const from = CRADLE.map(([i]) => [x[i*3], x[i*3+1] + (p.fl || 0), x[i*3+2]]), pins = CRADLE.map(([i]) => [i, 0, 0, 0]);
    return {
      kind: 'person', name: 'la persona', mass, half: [.55, .2, .25], q: Q(), p, at: out => out.set((x[0] + x[3]) / 2, x[1] + (p.fl || 0), (x[2] + x[5]) / 2),
      ok: () => p.on && p.held && p.rag === rag,
      // c = the middle of the cradle; k = how far the lift (or the setting down) has gone
      set(c, q, k = 1) {
        CRADLE.forEach(([, u, w, y], n) => { const a = from[n], pin = pins[n]; pin[1] = a[0] + (c.x + right.x * u * s - fwd.x * w * s - a[0]) * k; pin[2] = a[1] + (c.y + y - a[1]) * k - (p.fl || 0); pin[3] = a[2] + (c.z + right.z * u * s - fwd.z * w * s - a[2]) * k; });
        P.carryTo(p, pins);
      },
      rebase() { CRADLE.forEach(([i], n) => { from[n][0] = x[i*3]; from[n][1] = x[i*3+1] + (p.fl || 0); from[n][2] = x[i*3+2]; }); },
      free(vx, vy, vz) { P.letGo(p, vx, vy, vz); },
      motion(pos, vel) { if (!p.on || !p.rag) return false; pos.set((p.rag.x[0] + p.rag.x[6]) / 2, (p.rag.x[1] + p.rag.x[7]) / 2 + (p.fl || 0), (p.rag.x[2] + p.rag.x[8]) / 2); P.motion(p, vel); return true; },
      damp(k) { P.slow(p, k); }, thrown() {}, size: .5,
    };
  }

  function pick() {
    const t = target; if (!t || held || !walking()) return;
    look();
    if (t.mass > TOO_HEAVY) { ctx.audio?.play?.('thud', .2); return; }
    let h = null;
    if (t.kind === 'person') h = personHold(t.p, t.mass);
    else if (t.kind === 'body') { const b = t.s.on === undefined ? ctx.loose.wake(t.s) : t.s; if (b) h = bodyHold(b, t.name); }
    else if (t.kind === 'prop') { const b = ctx.props.grab(t.o); if (b) h = bodyHold(b, t.name); }
    else h = indoorHold(t.p, t.name);
    if (!h) return;
    // how it is carried
    const m = h.mass, long = Math.max(...h.half) > .85;
    h.way = h.kind === 'person' ? 'cradle' : m > DRAG ? 'drag' : m <= 5 && h.size < .36 ? 'hand' : 'two';
    h.pace = h.way === 'cradle' ? (m > 40 ? .5 : .65) : h.way === 'drag' ? .4 : m <= 5 ? 1 : m <= 25 ? .85 : .6;
    h.noRun = h.pace < .8; h.lift = 0; h.liftTime = .28 + Math.min(.55, m / 110); h.down = null;
    h.from = h.at(V()); h.low = h.from.y - feet.y < .9;
    // how it is turned in one's hands: stood upright, or a long thing across the body
    qy.setFromAxisAngle(UP, yaw); h.q0 = h.q.clone(); h.rel = qy.clone().invert().multiply(h.q);
    if (h.way !== 'drag' && h.kind !== 'person') {
      if (long) { const i = h.half.indexOf(Math.max(...h.half)); h.rel.setFromAxisAngle(i === 1 ? tmp.set(0, 0, 1) : UP, i === 0 ? 0 : Math.PI / 2); }
      else if (h.kind === 'body') { e.setFromQuaternion(h.rel, 'YXZ'); h.rel.setFromEuler(e.set(0, e.y, 0, 'YXZ')); }
    }
    held = h; target = null; lastX = ctx.player.x; lastZ = ctx.player.z;
    ctx.audio?.play?.(h.kind === 'person' ? 'swing' : 'knock', .25);
  }

  // half extents of the held box along world axes when turned by q
  const m3 = new THREE.Matrix3(), m4 = new THREE.Matrix4();
  function extent(h, q, out) { m3.setFromMatrix4(m4.makeRotationFromQuaternion(q)); const a = m3.elements, [x, y, z] = h.half; return out.set(Math.abs(a[0])*x + Math.abs(a[3])*y + Math.abs(a[6])*z, Math.abs(a[1])*x + Math.abs(a[4])*y + Math.abs(a[7])*z, Math.abs(a[2])*x + Math.abs(a[5])*y + Math.abs(a[8])*z); }
  const ext = V(), rightQ = Q();
  // where the held thing should be now
  function place(h, out, q) {
    qy.setFromAxisAngle(UP, yaw); q.copy(qy).multiply(h.rel);
    let d, side = 0, y;
    if (h.kind === 'person') { d = .82; y = eye.y - .55 + Math.tan(clamp(pitch, -.6, .5)) * d * .8; }
    else {
      extent(h, q, ext); const depth = Math.min(1.2, Math.abs(ext.x * fwd.x) + Math.abs(ext.z * fwd.z));
      if (h.way === 'drag') { // the near end lifted, the far one trailing on the ground
        q.premultiply(rightQ.setFromAxisAngle(right, .16)); extent(h, q, ext); d = .55 + depth; y = feet.y + ext.y + .02; }
      // held where it is seen but does not hide the way ahead: below the middle of the view, following the eyes
      else if (h.way === 'hand') { d = .5 + depth; side = .2; y = eye.y - .26 - ext.y * .4 + Math.tan(clamp(pitch, -.7, .6)) * d * .85; }
      else { d = .66 + depth + Math.min(.6, ext.y) * .3; y = eye.y - .34 - Math.min(.7, ext.y) * .55 + Math.tan(clamp(pitch, -.7, .6)) * d * .85; }
      y = Math.max(y, feet.y + ext.y + .02);
    }
    // never through a wall: brought in close instead
    let x, z; for (const k of [1, .65, .35, .1]) { x = eye.x + fwd.x * d * k + right.x * side; z = eye.z + fwd.z * d * k + right.z * side; if (!blocked(x, z, y) && !(geo.inBuilding(x, z) && !geo.inBuilding(eye.x, eye.z))) break; }
    return out.set(x, y, z);
  }

  // ---- letting go
  function release() { if (!held) return; if (held.ok()) held.free(0, 0, 0, 0); held = null; rig.visible = false; }
  function put() {
    const h = held; if (!h || h.down || !h.ok()) return;
    h.down = { t: 0, from: V(), q: Q() }; h.lift = 1; place(h, h.down.from, h.down.q); h.rebase?.();
  }
  function toss() {
    const h = held; if (!h || h.down || h.lift < .7 || !walking() || !h.ok()) return;
    look();
    if (quietZone(ctx.player.x, ctx.player.z)) { put(); return; }      // by a memorial things are only put down
    let speed = throwSpeed(h.mass); if (h.way === 'drag') speed = 1.8;
    const cp = Math.cos(pitch), up = h.way === 'drag' ? .2 : Math.max(.5, Math.sin(pitch) * speed + 1 + speed * .12);
    held = null; rig.visible = false;
    h.free(fwd.x * cp * speed, up, fwd.z * cp * speed, h.kind === 'person' ? 0 : Math.min(6, speed * .45));
    h.thrown(true); flights.push({ h, t: 0, hit: new Set(), v: V(), at: V() });
    ctx.audio?.play?.('swing', .6);
  }

  // ---- what was thrown meets people, vehicles, shop windows and trees
  const movers = [], v = V(), pos = V();
  function hits(f) {
    const h = f.h; if (!h.motion(pos, v)) return false;
    const sp = v.length(); f.t += f.dt; if (f.t > .25 && sp < 1.6 || f.t > 3.5) return false;
    // nothing violent reaches a memorial: it runs out of speed before it gets there
    if (quietZone(pos.x + v.x * .15, pos.z + v.z * .15)) { h.damp(.1); return false; }
    if (sp < 2) return true;
    const mass = h.mass, P = mass * sp, size = Math.min(.8, h.size), base = H(ctx.player.x, ctx.player.z);
    // people
    for (const p of ctx.people?.list || []) {
      const dx = p.x - pos.x, dz = p.z - pos.z, R = size + .3; if (dx*dx + dz*dz > R*R || p === h.p || f.hit.has(p) || p.hidden || p.state === 'fall' || p.fade < .3) continue;
      const y = pos.y - (H(p.x, p.z) - base) - (p.fl || 0) - p.y; if (y < -size || y > 1.85 * p.scale + size) continue;
      f.hit.add(p);
      if (P >= 40) { const k = clamp(1.4 * mass / (mass + 50), .2, .85); ctx.people.knock(p, v.x * k, v.z * k, 0, { h: clamp(y, .1, 1.7), spread: .35, base: .15, up: .4 }); h.damp(.55); ctx.audio?.play?.('punch', clamp(P / 150, .3, .9), p); }
      else if (P >= 8) { p.jolt = .6; ctx.audio?.play?.('thud', .2, p); }
    }
    // vehicles (heavy bodies are already seen to by lib/lying.js)
    if (!(h.body && mass >= 12) && P >= 22) for (const m of ctx.movers.near(pos.x, pos.z, 8, movers)) {
      if (m.kind === 'ped' || m.hidden || !m.ref || f.hit.has(m)) continue;
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = pos.x - m.x, dz = pos.z - m.z, across = dx*c - dz*s, along = -dx*s - dz*c, tall = m.kind === 'bus' || m.kind === 'tram' ? 3 : (m.veh || m.ref)?.t?.h || 1.45;
      if (Math.abs(across) > m.hw + size || Math.abs(along) > m.hl + size || pos.y > tall + size) continue;
      f.hit.add(m);
      let car = m.ref === 'player' ? m.veh : m.ref; if (car?.slot) car = ctx.traffic?.wake(car); if (!car?.t) continue;
      damageVehicle(car, 3 + P / 60, pos.x, pos.z);
      if (pos.y > .85 && P >= 35) hooks.glass?.(car, Math.abs(along) / m.hl > Math.abs(across) / m.hw ? along > 0 ? 0 : 1 : across < 0 ? 2 : 3);
      h.damp(.4); ctx.audio?.play?.('thud', clamp(P / 200, .25, .8), m);
    }
    // shop windows: the wall it is flying into
    if (P >= 20 && !f.window && ctx.destruction?.glassHit) {
      const i = Math.floor(pos.x / 16), j = Math.floor(pos.z / 16);
      for (let a = i - 1; a <= i + 1 && !f.window; a++) for (let b = j - 1; b <= j + 1; b++) for (const w of geo.walls.m.get(a*4096 + b) || []) {
        if (w.off || !w.building) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L2 = ex*ex + ez*ez || 1, u = ((pos.x - w.a[0])*ex + (pos.z - w.a[1])*ez) / L2; if (u < 0 || u > 1) continue;
        const x = w.a[0] + ex*u, z = w.a[1] + ez*u; let nx = pos.x - x, nz = pos.z - z; const d = Math.hypot(nx, nz) || 1e-6; if (d > size + .35 || f.window) continue; nx /= d; nz /= d;
        const into = -(v.x*nx + v.z*nz); if (into < 4 || pos.y > 2.8) continue;
        if (ctx.destruction.glassHit({ x, z, y: pos.y, nx, nz, wall: w, speed: into, mass })) f.window = true;
      }
    }
    // trees and posts only give a thud: nothing an arm can throw breaks them
    if (!f.tree && sp > 3) for (const p of geo.posts.m.get(Math.floor(pos.x / 16)*4096 + Math.floor(pos.z / 16)) || []) if (p.tree && !p.off && Math.hypot(p.x - pos.x, p.z - pos.z) < p.r + size + .1) { f.tree = true; ctx.audio?.play?.('thud', clamp(P / 150, .2, .6), p); break; }
    return true;
  }

  // ---- the arms
  const sh = V(), wrist = V(), fdir = V(), back = V(), grip = V(), pull = V();
  function reach(h, c, q) {
    rig.visible = true; camera.updateMatrixWorld(true);
    if (h.kind !== 'person') extent(h, q, ext);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1; arms[i].group.visible = !(h.way === 'hand' && s < 0);
      if (h.kind === 'person') grip.copy(c).addScaledVector(right, i ? .24 : -.3).addScaledVector(fwd, .02).setY(c.y - .12);
      else if (h.way === 'hand') grip.set(c.x, c.y - ext.y * .7, c.z).addScaledVector(fwd, -.03);
      else { const half = clamp(Math.abs(ext.x * right.x) + Math.abs(ext.z * right.z), .06, .42); grip.copy(c).addScaledVector(right, s * half).addScaledVector(fwd, h.way === 'drag' ? -Math.min(1, Math.abs(ext.x * fwd.x) + Math.abs(ext.z * fwd.z)) : -.04).setY(c.y + ext.y * (h.way === 'drag' ? .6 : .05)); }
      camera.worldToLocal(grip);
      // the wrist a little short of the grip, so that the fingers close on it; far things stretch the arms rather than
      // leave them short, and what would fall below the view is brought up to its lower edge
      sh.set(s * .27, -.42, .04); wrist.copy(grip); wrist.z += .07; if (wrist.z > -.22) wrist.z = -.22;
      pull.copy(wrist).sub(sh); const d = pull.length(); if (d > .78) wrist.copy(sh).addScaledVector(pull, .78 / d);
      if (wrist.y < wrist.z * .56) wrist.y = wrist.z * .56;
      if (h.kind === 'person') { fdir.set(-s * .1, .12, -1); back.set(s * .3, -1, .1); }      // under the back and the knees, palms up
      else { fdir.set(-s * .2, h.way === 'drag' ? -.55 : .1, -1); back.set(s, .15, .25); }      // round the sides, palms in
      fdir.normalize(); back.normalize();
      arms[i].rest(sh, wrist, fdir, back);
    }
  }

  // ---- for the controls and the other layers
  ctx.carry = {
    get holding() { return !!held; }, get held() { return held; }, get target() { return target; }, flights,
    get pace() { return held ? held.pace : 1; }, get noRun() { return !!held?.noRun; }, get jump() { return held?.noRun ? 0 : 1; },
    pick, put, toss, release,
    // keys are taken here first, so that rooms that walk the player themselves get them too
    key(code) {
      if (!walking()) return false;
      if (held) { if (code === 'KeyE' || code === 'KeyG') { put(); return true; } if (code === 'KeyQ') { toss(); return true; } return false; }
      if (target && (code === 'KeyG' || code === 'KeyE' && !target.soft)) { pick(); return true; }
      return false;
    },
  };
  const kg = m => m < 1 ? '' : ` (${Math.round(m)} kg)`;
  ctx.actions.push(() => {
    if (!walking()) return null;
    if (held) return held.down ? null : { label: held.kind === 'person' ? 'Posa la persona' : `Posa ${held.name}`, dist: -10, run: put };
    if (!target) return null;
    const t = target, label = t.mass > TOO_HEAVY ? `Troppo pesante${kg(t.mass)}` : `${t.mass > DRAG && t.kind !== 'person' ? 'Trascina' : t.kind === 'person' ? 'Solleva' : 'Prendi'} ${t.name}${kg(t.mass)}`;
    // something standing may also be a seat or be next to a door: there E keeps its usual use and G picks it up
    if (t.soft && ctx.sit?.gaze?.()?.free) return { key: 'g', label, dist: 0, run: pick };      // E sits down on it
    return { label, dist: t.soft ? 50 : -1, alt: t.soft ? 'g' : undefined, run: pick };
  });
  ctx.actions.push(() => held && !held.down && walking() ? { key: 'q', label: quietZone(ctx.player.x, ctx.player.z) ? 'Qui si posa soltanto' : held.way === 'drag' ? 'Spingi via (clic)' : 'Lancia (clic)', dist: -10, run: toss } : null);

  return dt => {
    look();
    for (let i = flights.length - 1; i >= 0; i--) { const f = flights[i]; f.dt = dt; if (!hits(f)) { f.h.thrown(false); flights.splice(i, 1); } }
    if (!held) {
      rig.visible = false;
      if (!walking()) target = null; else if ((scanT += dt) > .1) { scanT = 0; scan(); }
      return;
    }
    const h = held, P = ctx.player;
    // getting into anything, sitting down, the phone, a jump across the city: it is let go of
    if (!walking() || Math.hypot(P.x - lastX, P.z - lastZ) > 3 || ctx.phone?.isOpen) return release();
    lastX = P.x; lastZ = P.z;
    if (!h.ok()) { held = null; rig.visible = false; return; }      // taken away by something else
    place(h, c1, q1);
    if (h.down) {      // set down on the ground just ahead
      const d = h.down; d.t += dt; const k = ease(Math.min(1, d.t / h.liftTime));
      if (h.kind === 'person') { c1.y = feet.y + .24; h.set(c1, q1, k); }
      else { extent(h, q1, ext); c1.y = feet.y + ext.y + .015; h.set(c0.copy(d.from).lerp(c1, k), q0.copy(d.q).slerp(q1, k)); }
      if (h.low) camera.position.y -= .28 * Math.sin(Math.PI * k);
      reach(h, h.kind === 'person' ? h.at(c0) : c0, q1);
      if (d.t >= h.liftTime) { h.free(0, 0, 0, 0); held = null; rig.visible = false; }
      return;
    }
    h.lift = Math.min(1, h.lift + dt / h.liftTime); const k = ease(h.lift);
    if (h.kind === 'person') { h.set(c1, q1, k); h.at(c0); }
    else h.set(c0.copy(h.from).lerp(c1, k), q0.copy(h.q0).slerp(q1, k));
    if (h.low && h.lift < 1) camera.position.y -= .28 * Math.sin(Math.PI * h.lift);      // the knees bend to take it
    reach(h, c0, q1);
  };
}
