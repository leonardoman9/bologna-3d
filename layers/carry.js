// Picking things and fallen people up with one's hands (G), putting them down (G) and throwing them (E or click).
// Nothing is copied: a held thing stays the body its owner already draws (lib/physics.js, lib/indoor.js, the ragdoll of
// layers/people.js), moved by hand while it is held and let go with a velocity that depends on its mass. So whatever it
// does afterwards (bounce, lie, be run over) is what loose things already do; here only the blows of what was thrown are
// added. This layer runs before the physics ones, so that they draw the held thing where it is this frame.
import { unhorse } from '../lib/rider-punch.js';
import { behindWall } from '../lib/reach.js';
import { ON } from '../lib/vehicles.js';
import * as THREE from 'three';
import { engine } from '../lib/physics.js';
import { makeArm } from '../lib/fp-kit.js';
import { Shape, bodyShape, indoorShape, dropShape } from '../lib/hold-shape.js';
import { damageVehicle, hooks } from '../lib/vehicle-damage.js';
import { K } from '../lib/people-pose.js';
import { Shoulder } from '../lib/shoulder.js';
import { materialFor, materialForHint, bodyMaterial } from '../lib/prop-audio.js';

const DROPPED = { umbrella: 'l’ombrello', shopping: 'la borsa della spesa', handbag: 'la borsetta', phone: 'il telefono', camera: 'la macchina fotografica', drink: 'il bicchiere', cap: 'il cappello', sunhat: 'il cappello', trolley: 'il trolley' };
const EYE = 1.7, THROW = 1800;          // joules an arm puts into a throw
const ARM = .036, FOREARM = .28;        // radius and length of the drawn forearm
const TOO_HEAVY = 140, DRAG = 45;      // kg
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = k => k * k * (3 - 2 * k);
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const NAMES = { chair: 'la sedia', table: 'il tavolino', bin: 'il cestino', bike: 'la bici', box: 'lo scatolone', crate: 'la cassetta', cone: 'il cono', flowers: 'i fiori', menu: 'la lavagna', parasol: 'l’ombrellone', barrier: 'la transenna', bench: 'la panchina', planter: 'la fioriera', sign: 'il cartello', post: 'il palo' };
export const throwSpeed = mass => clamp(Math.sqrt(2 * THROW / mass), 8, 28);

export async function add(ctx) {
  const { camera, geo, scene } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0;
  if (!camera.parent) scene.add(camera);
  // ---- the arms, built once, in the camera's own space
  const rig = new THREE.Group(); rig.visible = false; camera.add(rig);
  const arms = [makeArm(rig, -1, 'open', true), makeArm(rig, 1, 'open', true)]; rig.traverse(o => o.layers.enableAll());

  const eye = V(), dir = V(), fwd = V(), right = V(), feet = { y: 0 }, c0 = V(), c1 = V(), tmp = V(), q0 = Q(), q1 = Q(), qy = Q(), e = new THREE.Euler();
  let held = null, target = null, scanT = 0, yaw = 0, pitch = 0, lastX = 0, lastZ = 0;
  const flights = [];

  const walking = () => ctx.mode === 'walk' && !ctx.handsBusy && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated);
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
  const blocked = (x, z, y) => !!ctx.physics?.crossed(eye.x, eye.z, x, z, y)
    || behindWall(ctx, eye.x, eye.z, x, z, feet.y)      // not through a wall or a shut door
    // where a building is solid as drawn (the Asinelli tower), by its own walls
    || !!ctx.shells?.some(s => s.has(eye.x, eye.z) && s.segment(eye.x, eye.y, eye.z, x - eye.x, y - eye.y, z - eye.z));
  function offer(score, make) { if (score >= 0 && score < bestScore) { const t = make(); if (t) { best = t; bestScore = score; } } }
  function scan() {
    best = null; bestScore = 1e9; const x = ctx.player.x, z = ctx.player.z;
    // fallen people: any point of the body will do
    for (const p of ctx.people?.list || []) {
      if (p.state !== 'fall' || p.hidden || p.fade < .5 || Math.abs(p.x - x) > 3.5 || Math.abs(p.z - z) > 3.5) continue;
      if (!p.rag && !p.up && !p.still && p.t < .4 || p.up && p.pose[K.drop] < .35 || Math.hypot(p.vx, p.vz) > 1.2) continue;      // nearly on their feet again: no
      const base = p.fl || 0; let s = -1;
      if (p.rag) { const P = p.rag.x; for (const i of [0, 2, 4, 9, 11]) { const v = aim(P[i*3], P[i*3+1] + base, P[i*3+2], .35); if (v >= 0 && (s < 0 || v < s)) s = v; } }
      else s = aim(p.x, base + Math.max(.3, (.95 - p.pose[K.drop]) * p.scale), p.z, .8);      // some lie on a floor high up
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
    // what people let go of: umbrellas, bags, hats
    for (const it of ctx.dropped?.items || []) {
      if (Math.abs(it.x - x) > 3 || Math.abs(it.z - z) > 3 || !it.rest && Math.hypot(it.vx, it.vz) > 1.5) continue;
      offer(aim(it.x, it.y - H(x, z) + H(it.x, it.z), it.z, .45), () => blocked(it.x, it.z, it.y) ? null : ({ kind: 'item', it, mass: .6, name: DROPPED[it.kind] || 'l’oggetto', soft: false }));
    }
    // inside rooms (heights there are absolute)
    const h = H(x, z);
    for (const p of ctx.indoorProps?.live || []) {
      if (!p.rb || p.opt.fixed) continue; const v = p.rb.linvel(); if (Math.hypot(v.x, v.y, v.z) > 1.5) continue;
      offer(aim(p.at.x, p.at.y - h, p.at.z, Math.max(p.rx, p.rz, p.height / 2)), () => blocked(p.at.x, p.at.z, p.at.y - h) ? null : ({ kind: 'indoor', p, mass: p.mass, name: 'l’oggetto', soft: !p.moved }));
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
      kind: 'body', name, mass: b.mass, half: [b.hx, b.hy, b.hz], q: Q().fromArray(b.q), at: out => out.set(b.px, b.py, b.pz), tris: () => bodyShape(b),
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
  function itemHold(it, mass, name) {
    it.held = true; it.rest = false; const q = it.g.quaternion.clone(); it.g.geometry?.computeBoundingBox?.();
    return {
      kind: 'item', name, mass, half: [.3, it.h, .3], q, tris: () => dropShape(it), at: out => out.set(it.x, it.y, it.z),
      ok: () => !it.gone,
      set(c, r) { it.x = c.x; it.y = c.y; it.z = c.z; it.age = 0; q.copy(r); it.g.position.copy(c); it.g.quaternion.copy(r); },
      free(vx, vy, vz) { it.held = false; it.rest = false; it.vx = vx; it.vy = vy; it.vz = vz; e.setFromQuaternion(q, 'YXZ'); it.yaw = e.y; it.tilt = e.x; it.spin = it.roll = 0; },
      motion(pos, vel) { pos.set(it.x, it.y, it.z); vel.set(it.vx, it.vy, it.vz); return !it.gone; },
      damp(k) { it.vx *= k; it.vz *= k; }, thrown() {}, size: it.h,
    };
  }
  function indoorHold(p, name) {
    const R = engine(), I = ctx.indoorProps; if (!R || !p.rb) return null;
    const rb = p.rb; rb.setBodyType(R.RigidBodyType.KinematicPositionBased, true); p.carried = true; p.floor0 ??= p.floor;
    for (const s of p.parts) { let m = s.mesh; if (m.isMesh) m.frustumCulled = false; else m.traverse(o => o.frustumCulled = false); }
    const h = () => H(ctx.player.x, ctx.player.z);
    return {
      kind: 'indoor', name, mass: p.mass, half: [p.rx, p.height / 2, p.rz], q: p.q.clone(), tris: () => indoorShape(p), at: out => out.copy(p.at).setY(p.at.y - h()),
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
  // a person goes over the shoulder: lib/shoulder.js poses them and the carrier's arms
  function personHold(p, mass) {
    const P = ctx.people; if (!P.hold(p)) return null; const rag = p.rag, s = new Shoulder(ctx, p); s.begin();
    const x = rag.x;
    return {
      kind: 'person', way: 'shoulder', name: 'la persona', mass, p, shoulder: s,
      ok: () => p.on && p.held && p.rag === rag,
      free(vx, vy, vz) { P.letGo(p, vx, vy, vz); },
      motion(pos, vel) { if (!p.on || !p.rag) return false; pos.set((x[0] + x[6]) / 2, (x[1] + x[7]) / 2 + (p.fl || 0), (x[2] + x[8]) / 2); P.motion(p, vel); return true; },
      damp(k) { P.slow(p, k); }, thrown() {}, size: .5,
      get pace() { return s.phase === 'carry' ? mass > 40 ? .5 : .65 : 0; }, noRun: true,
    };
  }

  // ---- a kick sends flying whatever on the ground has a body: fallen things, what was dropped, the light furniture of
  // the street and of rooms. power: 1 a plain kick, up to 2.6 wound up all the way.
  const booted = [], lying = [];
  function boot(yaw, power = 1) {
    look();
    const P = ctx.player, ux = -Math.sin(yaw), uz = -Math.cos(yaw), reach = 1.5 + (power - 1) * .25;
    const ahead = (x, z, size = 0) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return d < reach + size && (d < .5 + size || (dx * ux + dz * uz) / d > .5); };
    const send = h => {
      if (!h || h.mass > 400) return; const k = clamp(30 / (h.mass + 15), .2, 1.15), v = (3.2 + 3.8 * (power - 1)) * k;
      h.free(ux * v + (Math.random() - .5), (1.7 + 2 * (power - 1)) * k, uz * v + (Math.random() - .5), 3 + 4 * power); booted.push(h);
    };
    booted.length = 0;
    lying.length = 0; for (const e of ctx.loose?.near?.(P.x, P.z, reach + 1) || []) lying.push(e);      // (waking one changes the list)
    for (const e of lying) { if (e.carried || !ahead((e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, Math.min(.8, (e.x1 - e.x0 + e.z1 - e.z0) / 4))) continue; const b = e.on === undefined ? ctx.loose.wake(e) : e; if (b) send(bodyHold(b)); }
    for (const o of ctx.props?.near?.(P.x, P.z, reach + 1, near) || []) { if (o.state !== 0 || !o.M.mass || o.M.mass > 120 || o.hold > 160 * power || !ahead(o.x, o.z, o.r)) continue; const b = ctx.props.grab(o); if (b) send(bodyHold(b)); }
    for (const p of [...ctx.indoorProps?.live || []]) { if (!p.rb || p.opt.fixed || p.carried || !ahead(p.at.x, p.at.z, Math.max(p.rx, p.rz))) continue; send(indoorHold(p)); }
    for (const it of ctx.dropped?.items || []) if (!it.held && !it.gone && ahead(it.x, it.z, .2)) send(itemHold(it, .6));
    ctx.people?.boot?.(P.x, P.z, ux, uz, 2.5 + 3.3 * (power - 1), 1.5 + 2.1 * (power - 1), reach);
    if (booted.length) ctx.audio?.play?.('hitKick', Math.min(1, .4 + power * .25));
    return booted.length;
  }

  function pick() {
    const t = target; if (!t || held || !walking()) return;
    look();
    if (t.mass > TOO_HEAVY) { ctx.audio?.play?.('thud', .2); return; }
    let h = null;
    if (t.kind === 'person') h = personHold(t.p, t.mass);
    else if (t.kind === 'body') { const b = t.s.on === undefined ? ctx.loose.wake(t.s) : t.s; if (b) h = bodyHold(b, t.name); }
    else if (t.kind === 'prop') { const b = ctx.props.grab(t.o); if (b) h = bodyHold(b, t.name); }
    else if (t.kind === 'item') h = itemHold(t.it, t.mass, t.name);
    else h = indoorHold(t.p, t.name);
    if (!h) return;
    // what it is made of: the prop's material follows it into the hands (lib/prop-audio.js)
    h.mat = t.kind === 'prop' ? materialFor(t.o.type, t.o.M?.key) : t.kind === 'indoor' ? (t.p.mat || materialForHint(t.p.opt)) : t.kind === 'body' ? bodyMaterial(t.s?.o) : null;
    if (h.kind === 'person') { held = h; target = null; lastX = ctx.player.x; lastZ = ctx.player.z; carrier(); ctx.audio?.play?.('swing', .25); return; }
    // how it is carried
    const m = h.mass, long = Math.max(...h.half) > .85;
    h.way = m > DRAG ? 'drag' : m <= 5 && h.size < .24 ? 'hand' : 'two';
    h.pace = h.way === 'drag' ? .4 : m <= 5 ? 1 : m <= 25 ? .85 : .6;
    h.noRun = h.pace < .8; h.lift = 0; h.liftTime = .28 + Math.min(.55, m / 110); h.down = null;
    h.from = h.at(V()); h.low = h.from.y - feet.y < .9;
    // how it is turned in one's hands: stood upright and square to the body, or a long thing across it
    qy.setFromAxisAngle(UP, yaw); h.q0 = h.q.clone(); h.rel = qy.clone().invert().multiply(h.q);
    {
      const quarter = a => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
      if (long && h.way !== 'drag') { const i = h.half.indexOf(Math.max(...h.half)); h.rel.setFromAxisAngle(i === 1 ? tmp.set(0, 0, 1) : UP, Math.PI / 2 * (i === 1 || i === 2 ? 1 : 0)); }
      else if (h.kind === 'body' || h.way !== 'drag') { e.setFromQuaternion(h.rel, 'YXZ'); h.rel.setFromEuler(e.set(0, quarter(e.y), 0, 'YXZ')); }
      const tris = h.tris(); h.shape = new Shape(tris, h.rel);
      if (h.way === 'drag') {      // end on, the near end up in the hands and the far one on the ground
        if (h.shape.max.x - h.shape.min.x > h.shape.max.z - h.shape.min.z) h.rel.premultiply(rightQ.setFromAxisAngle(UP, Math.PI / 2));
        h.shape = new Shape(tris, h.rel); const len = h.shape.max.z - h.shape.min.z;
        if (len < .8) h.way = 'two';      // too short to trail: carried like anything else, only slowly
        else { h.rel.premultiply(rightQ.setFromAxisAngle(tmp.set(1, 0, 0), -Math.min(.5, Math.asin(Math.min(1, .55 / len))))); h.shape = new Shape(tris, h.rel); }
      }
      fit(h);
    }
    held = h; target = null; lastX = ctx.player.x; lastZ = ctx.player.z;
    ctx.audio?.play?.(h.kind === 'person' ? 'swing' : 'knock', .25);
    ctx.propAudio?.carry?.('grab', h, ctx.player.x, ctx.player.z);
  }

  // Where the arms go under a thing: two strips as far apart as it allows, or as deep as they can get into it (between
  // the legs of a chair, under its seat). Offsets are relative to the point it is held by.
  function fit(h) {
    const S = h.shape, half = (S.max.x - S.min.x) / 2, mid = (S.max.x + S.min.x) / 2, near = S.max.z;
    const z1 = near + (h.way === 'drag' ? 0 : .02), z0 = near - (h.way === 'drag' ? .2 : FOREARM + .06), low = x => { const y = S.under(x, z0, z1); return y === Infinity ? null : y; };
    if (h.way === 'hand') { const y = low(mid) ?? S.min.y; h.arms = [null, { x: mid, y }]; h.seat = y; return; }
    let best = null;
    for (const d of [.3, .24, .18, .13, .09]) {
      if (d > Math.max(.09, half - .02)) continue; const a = low(mid - d), b = low(mid + d); if (a === null || b === null) continue;
      if (!best || Math.min(a, b) > Math.min(best[0].y, best[1].y) + .03) best = [{ x: mid - d, y: a }, { x: mid + d, y: b }];
    }
    if (!best) { const y = low(mid) ?? S.min.y; best = [{ x: mid - .05, y }, { x: mid + .05, y }]; }
    h.arms = best; h.seat = Math.min(best[0].y, best[1].y);
  }
  const rightQ = Q();
  // where the held thing should be now: the arms come first, at a height where they are seen, and the thing lies on them
  function place(h, out, q) {
    qy.setFromAxisAngle(UP, yaw); q.copy(qy).multiply(h.rel);
    let d, side = 0, y, min;
    const tip = Math.tan(clamp(pitch, -.65, .5));
    {
      const S = h.shape, above = clamp(S.max.y - h.seat - .2, 0, 1);
      let n = .46 + above * .6;                                       // distance of its nearest point
      let drop = Math.min(.25 + above * .45, (n + .2) * .5);           // how far below the eyes the tops of the arms are
      if (h.way === 'hand') { n = .48; drop = .24; side = .16 - (S.max.x + S.min.x) / 2; }
      d = n + S.max.z; min = S.max.z + .28;
      y = h.way === 'drag' ? feet.y - S.min.y + .02 : Math.max(eye.y - drop + tip * (n + .15) - h.seat, feet.y - S.min.y + .02);
    }
    // never through a wall: brought in close instead
    let x, z; for (const k of [1, .65, .35, .1]) { const r = Math.max(min, d * k); x = eye.x + fwd.x * r + right.x * side; z = eye.z + fwd.z * r + right.z * side; if (!blocked(x, z, y) && !(geo.inBuilding(x, z) && !geo.inBuilding(eye.x, eye.z))) break; }
    return out.set(x, y, z);
  }
  // Loose things are lifted by the ground under them, the arms by the ground under the eyes: on a slope the difference
  // is taken out, so that the two stay together.
  const lifted = V();
  function hold(h, c, q, level = 1) { lifted.copy(c); if (h.kind !== 'indoor') lifted.y += (H(eye.x, eye.z) - H(c.x, c.z)) * level; h.set(lifted, q); }

  // ---- letting go
  function release() { const h = held; if (!h) return; drop(); if (h.ok()) h.free(0, 0, 0, 0); }
  function drop() { held = null; rig.visible = false; dip = 0; for (const a of arms) a.group.visible = true; unpose(); }
  function put() {
    const h = held; if (!h || h.down || !h.ok()) return;
    if (h.kind === 'person') { look(); carrier(); h.shoulder.put(); return; }
    h.down = { t: 0, from: V(), q: Q() }; h.lift = 1; place(h, h.down.from, h.down.q); h.rebase?.();
  }
  function toss() {
    const h = held; if (!h || h.down || !walking() || !h.ok()) return;
    if (h.kind === 'person') { look(); carrier(); if (h.shoulder.toss()) ctx.audio?.play?.('swing', .4); return; }
    if (h.lift < .7) return;
    look();
    fling(h);
  }
  function fling(h) {
    let speed = throwSpeed(h.mass); if (h.way === 'drag') speed = 6;
    const cp = Math.cos(pitch), up = h.way === 'drag' ? 2 : Math.max(.5, Math.sin(clamp(pitch, -.5, .8)) * speed + 1 + speed * .12);
    drop();
    h.free(fwd.x * cp * speed, up, fwd.z * cp * speed, h.kind === 'person' ? 0 : Math.min(6, speed * .45));
    h.thrown(true); flights.push({ h, t: 0, hit: new Set(), v: V(), at: V() });
    ctx.audio?.play?.('swing', .6);
    ctx.propAudio?.carry?.('throw', h, ctx.player.x, ctx.player.z);
  }

  // ---- what was thrown meets people, vehicles, shop windows and trees
  const movers = [], v = V(), pos = V();
  function hits(f) {
    const h = f.h; if (!h.motion(pos, v)) return false;
    const sp = v.length(); f.t += f.dt; if (f.t > .25 && sp < 1.6 || f.t > 3.5) return false;
    if (sp < 2) return true;
    const mass = h.mass, P = mass * sp, size = Math.min(.8, h.size), base = H(ctx.player.x, ctx.player.z);
    // people
    ctx.people?.wakeLight?.(pos.x,pos.z,size+.3,pos.y);
    for (const p of ctx.people?.list || []) {
      const dx = p.x - pos.x, dz = p.z - pos.z, R = size + .3; if (dx*dx + dz*dz > R*R || p === h.p || f.hit.has(p) || p.hidden || p.state === 'fall' || p.fade < .3) continue;
      const y = pos.y - (H(p.x, p.z) - base) - (p.fl || 0) - p.y; if (y < -size || y > 1.85 * p.scale + size) continue;
      f.hit.add(p);
      if (P >= 40) { const k = clamp(1.4 * mass / (mass + 50), .2, .85); ctx.people.knock(p, v.x * k, v.z * k, 0, { h: clamp(y, .1, 1.7), spread: .35, base: .15, up: .4 }); ctx.people.hurt?.(p, Math.min(90, P / 7), v.x / sp, v.z / sp, clamp(y, .3, 1.7)); h.damp(.55); ctx.audio?.play?.('punch', clamp(P / 150, .3, .9), p); }
      else if (P >= 5 && p.age !== 0) { ctx.people.blow?.(p, clamp(y, .3, 1.7), v.x / sp, v.z / sp, clamp(P / 3.5, 4, 12)); h.damp(.6); ctx.audio?.play?.('thud', clamp(P / 80, .2, .5), p); }      // too light to floor anybody at once: it hurts all the same
    }
    // somebody riding: the rider stands well above the machine's own box, and comes off like anybody hit on foot goes down
    if (P >= 40) for (const q of ctx.traffic?.cars || []) {
      if (!q.t.two || q.hid || q.driver === false || !(q.flags & ON.DRIVER) || f.hit.has(q.m)) continue;
      const dx = q.x - pos.x, dz = q.z - pos.z, R = size + .5; if (dx*dx + dz*dz > R*R) continue;
      const y = pos.y - (H(q.x, q.z) - base) - (q.y || 0); if (y < .5 - size || y > 1.95 + size) continue;
      f.hit.add(q.m); damageVehicle(q, 3 + P / 60, pos.x, pos.z); unhorse(ctx, q); h.damp(.55); ctx.audio?.play?.('punch', clamp(P / 150, .3, .9), q.m);
    }
    // vehicles (heavy bodies are already seen to by lib/lying.js)
    if (!(h.body && mass >= 12) && P >= 22) for (const m of ctx.movers.near(pos.x, pos.z, 8, movers)) {
      if (m.kind === 'ped' || m.hidden || !m.ref || f.hit.has(m)) continue;
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = pos.x - m.x, dz = pos.z - m.z, across = dx*c - dz*s, along = -dx*s - dz*c, tall = m.kind === 'bus' || m.kind === 'tram' ? 3 : (m.veh || m.ref)?.t?.h || 1.45;
      if (Math.abs(across) > m.hw + size || Math.abs(along) > m.hl + size || pos.y > tall + size) continue;
      f.hit.add(m);
      let car = m.ref === 'player' ? m.veh : m.ref; if (car?.slot) car = ctx.traffic?.wake(car);
      if (car?.r && car.sec) { f.hit.add(m); if (ctx.transit?.dent(car, pos.x, pos.z, 3 + P / 25, pos.y)) ctx.fx?.sparks(pos.x, pos.y, pos.z, -v.x / sp, -v.z / sp, 6, 2); h.damp(.4); ctx.audio?.play?.('thud', clamp(P / 200, .25, .8), m); continue; }
      if (!car?.t) continue;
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

  // ---- the arms: forearms flat under what is carried, c being where the thing (or the middle of the cradle) is
  const sh = V(), wrist = V(), bend = V(), fdir = V(), back = V(), inv = Q();
  function reach(h, c) {
    rig.visible = true; camera.updateMatrixWorld(true); inv.copy(camera.quaternion).invert();
    fdir.copy(fwd).applyQuaternion(inv); back.set(0, -1, 0).applyQuaternion(inv);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1; let x, y, ze, zw;      // across, height of the forearm's axis, how far ahead of the middle of the thing elbow and wrist are
      const a = h.arms[i]; arms[i].group.visible = !!a; if (!a) continue;
      const near = h.shape.max.z;      // towards oneself
      x = a.x; y = c.y + a.y - ARM; ze = -(near + (h.way === 'drag' ? .24 : .05)); zw = ze + FOREARM;
      wrist.set(c.x + right.x * x + fwd.x * zw, y, c.z + right.z * x + fwd.z * zw);
      bend.set(c.x + right.x * x + fwd.x * ze, y, c.z + right.z * x + fwd.z * ze);
      camera.worldToLocal(wrist); camera.worldToLocal(bend);
      sh.set(s * .27, -.42, .04);
      arms[i].lay(sh, bend, wrist, fdir, back);
    }
  }

  // ---- over the shoulder
  // the floors under whoever is carried: those of the room that walks the carrier (driver.floors), or, anywhere else
  // below the street, the engine's (geo.floor, with the height), and level with the carrier's feet where it knows none.
  // null: the city's own ground
  const below = { floor: (x, z, who) => { const at = who?.fl ?? feet.y, f = geo.floor?.(x, z, at) || 0; return f < -.4 ? f : feet.y; }, deep: true };
  function ground() {
    const own = ctx.driver?.floors?.(); if (own) return own;
    const P = ctx.player; return feet.y > (geo.floor?.(P.x, P.z) || 0) - .4 ? null : below;
  }
  const frame = { x: 0, z: 0, floor: 0, yaw: 0, scale: 1, fp: true, indoors: false };
  let dip = 0, posedFigure = null;
  const outside = () => ctx.photo?.state?.mode === 'ext';
  const unpose = () => { if (posedFigure) { posedFigure.posed = false; posedFigure = null; } };
  // where the carrier stands and how they are seen; the camera's pitch has nothing to do with a body on the shoulder
  function carrier() {
    const P = ctx.player, fig = outside() ? ctx.photo.figure : null;
    frame.x = P.x; frame.z = P.z; frame.floor = feet.y; frame.yaw = yaw; frame.fp = !outside(); frame.scale = fig?.scale || 1; frame.indoors = !!ctx.driver || ctx.geo.inBuilding(P.x, P.z) && !ctx.geo.free(P.x, P.z, .05, true);
    if (held?.kind === 'person') ctx.people.carriedTo(held.p, ground());
    held?.shoulder?.place(frame);
    return fig;
  }
  const sr = V(), el = V(), wr = V(), side = V(), up3 = V(), hands = [V(), V()];
  const toView = v => { v.y += H(ctx.player.x, ctx.player.z); return camera.worldToLocal(v); };
  // one's own arms: round the legs while carrying; both on the body while lifting and laying down
  function arm(S) {
    const k = S.reaching, both = k > .02;
    rig.visible = !outside(); if (!rig.visible) return;
    camera.position.y += H(ctx.player.x, ctx.player.z); camera.updateMatrixWorld(true); camera.position.y -= H(ctx.player.x, ctx.player.z);
    const grips = both ? S.grips() : null;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1; arms[i].group.visible = i === 1 || both; if (!arms[i].group.visible) continue;
      S.world(side.set(s * .24, 1.4 - S.dip + (S.phase === 'carry' ? 0 : -.04), .04), sr);
      if (i) S.hug(sr, el, wr); else { S.world(side.set(-.3, 1.1 - S.dip, -.1), el); el.sub(sr).setLength(.29).add(sr); S.world(side.set(-.26, .86 - S.dip, -.2), wr); wr.sub(el).setLength(.27).add(el); }
      if (both) {
        const g = hands[i].copy(grips[i]), d = Math.min(.55, g.distanceTo(sr)); g.sub(sr).setLength(d).add(sr);
        S.world(side.set(s * .5, -.3, .1), up3).sub(S.world(side.set(0, 0, 0), v)).normalize();
        v.copy(sr).add(g).multiplyScalar(.5).addScaledVector(up3, Math.sqrt(Math.max(0, .29 * .29 - d * d / 4))); el.lerp(v.sub(sr).setLength(.29).add(sr), k);
        wr.lerp(g, k); wr.sub(el).setLength(.27).add(el);
      }
      toView(v.copy(sr)); const E = toView(el.clone()), W = toView(wr.clone());
      inv.copy(camera.quaternion).invert(); fdir.copy(W).sub(E).normalize(); back.set(s * .3, .6, -.7).applyAxisAngle(UP, yaw).applyQuaternion(inv);
      arms[i].lay(v, E, W, fdir, back);
    }
  }
  function onShoulder(h, dt) {
    const S = h.shoulder, fig = carrier(), was = S.phase, t = S.t;
    // bend down to it: step up to the body and turn to it before it is lifted
    if (was === 'load' && t < .45) {
      const x = h.p.rag.x, bx = (x[0] + x[6]) / 2, bz = (x[2] + x[8]) / 2, P = ctx.player, dx = bx - P.x, dz = bz - P.z, d = Math.hypot(dx, dz);
      const k = Math.min(1, dt * 5);
      if (!ctx.driver && d > .75) { const [nx, nz] = ctx.geo.move(P.x, P.z, dx / d * (d - .7) * k, dz / d * (d - .7) * k, .3); ctx.placePlayer?.(nx, nz); P.x = nx; P.z = nz; lastX = nx; lastZ = nz; frame.x = nx; frame.z = nz; }
      let turn = d > .3 ? Math.atan2(-dx, -dz) - yaw : 0; turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2)); ctx.look?.(yaw + turn * k, pitch + (clamp(pitch, -.75, -.45) - pitch) * k);
    } else if (was === 'load' && pitch < -.2) ctx.look?.(yaw, pitch + (-.12 - pitch) * Math.min(1, dt * 3));
    else if (was === 'put' && pitch > -.6) ctx.look?.(yaw, pitch + (-.65 - pitch) * Math.min(1, dt * 3));
    const done = S.update(dt, frame);
    dip = outside() ? 0 : S.dip; if (!ctx.photo?.state) camera.position.y -= dip;
    if (fig) { fig.x = ctx.player.x; S.pose(fig); posedFigure = fig; } else unpose();
    arm(S);
    if (!done) return;
    if (was === 'put') { ctx.audio?.play?.('thud', .15, h.p); drop(); h.free(0, 0, 0); h.p.lie = 2 + Math.random() * 2; }
    else fling(h);
  }

  // ---- for the controls and the other layers
  ctx.carry = {
    get holding() { return !!held; }, get held() { return held; }, get target() { return target; }, flights,
    get pace() { return held ? held.pace : 1; }, get noRun() { return !!held?.noRun; }, get jump() { return held?.noRun ? 0 : 1; },
    // for one's own body (layers/firstperson.js): how far the knees are bent, and how many arms are busy with what is held
    // one's own arms go only while the others are drawn
    get dip() { return dip; }, get arms() { return !held || !rig.visible ? 0 : held.kind === 'person' && held.shoulder.reaching < .05 ? 1 : 2; },
    pick, put, toss, release, boot,
    // keys are taken here first, so that rooms that walk the player themselves get them too
    key(code) {
      if (!walking()) return false;
      if (held) { if (code === 'KeyG') { put(); return true; } if (code === 'KeyE') { toss(); return true; } return false; }
      if (target && code === 'KeyG') { pick(); return true; }
      return false;
    },
  };
  ctx.actions.push(() => {
    if (!walking()) return null;
    if (held) return held.down || held.shoulder && held.shoulder.phase !== 'carry' ? null : { key: 'g', label: held.kind === 'person' ? 'Posa' : 'Lascia', dist: -9, run: put };
    if (!target || target.mass > TOO_HEAVY) return null;
    // taking is always on G, so that E keeps its usual use (sit, open, talk) even on an item
    return { key: 'g', label: 'Prendi', dist: 0, run: pick };
  });
  ctx.actions.push(() => held && !held.down && (!held.shoulder || held.shoulder.phase === 'carry') && walking() ? { key: 'e', label: 'Lancia', dist: -10, run: toss } : null);

  return dt => {
    if (!ctx.photo?.state) look();      // the free camera of the photo mode is not the carrier's eyes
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
    if (!h.ok()) { drop(); return; }      // taken away by something else
    // whatever goes wrong, one is never left holding somebody one can neither throw nor walk with
    if (h.kind === 'person') { try { onShoulder(h, dt); } catch (e) { console.error(e); release(); } return; }
    place(h, c1, q1);
    if (h.down) {      // set down on the ground just ahead
      const d = h.down; d.t += dt; const k = ease(Math.min(1, d.t / h.liftTime));
      { c1.y = feet.y - h.shape.min.y + .015; c0.copy(d.from).lerp(c1, k); q0.copy(d.q).slerp(q1, k); hold(h, c0, q0, 1 - k); }
      if (h.low) camera.position.y -= .28 * Math.sin(Math.PI * k);
      reach(h, c0);
      if (d.t >= h.liftTime) { ctx.propAudio?.carry?.('put', h, c1.x, c1.z); h.free(0, 0, 0, 0); held = null; rig.visible = false; }
      return;
    }
    h.lift = Math.min(1, h.lift + dt / h.liftTime); const k = ease(h.lift);
    { c0.copy(h.from).lerp(c1, k); hold(h, c0, q0.copy(h.q0).slerp(q1, k), k); }
    if (h.low && h.lift < 1) camera.position.y -= .28 * Math.sin(Math.PI * h.lift);      // the knees bend to take it
    reach(h, c0);
  };
}
