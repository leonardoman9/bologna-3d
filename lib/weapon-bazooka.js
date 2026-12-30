// The bazooka: held in one's arms in first person, the rocket in flight and what happens where it lands. The model is
// "Bazooka" by CreativeTrio (CC0, models/CREDITS.txt); its warhead is split off and is the rocket. 200 rockets (this pre pre alpha).
// The blast itself is layers/fire.js (people, vehicles, furniture, trees, columns, facades), craters are lib/craters.js.
// A weapon is { id, name, create(ctx) -> { update(dt, up), fire() } } registered in layers/weapons.js.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { makeArm } from './fp-kit.js';
import { shatter, seen, breakthrough } from './shatter.js';
import { spans, BELOW } from './geo.js';
import { traceDamage, commitDamage, damageApplied, makeDamageEvent, hitOwnerTower, storeOwnsOpening } from './breach-hit.js';
import { damageVehicle } from './vehicle-damage.js';
import { struck } from './blow.js';
import { SMOKE, FLAME } from './vehicle-fx.js';
import { prewarmLater } from './prewarm.js';
import { MODE } from './game-mode.js';
import { buildingId } from './breach-spaces.js';
import { destructionOn } from './damage-switch.js';

const AMMO = 200;
const SPEED = 62, RANGE = 320, RELOAD = 1.25, STEP = .35, SCALE = .4;
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// camera-attached things: not lifted by the terrain (lib/terrain.js), and drawn over the world, so that neither the tube nor the
// hands ever sink into a wall, while they still hide their own far side
function overMaterial(params) {
  const m = new THREE.MeshLambertMaterial(params); m.userData.noTerrain = true;
  const flat = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) { flat.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;'); };
  m.customProgramCacheKey = () => 'held';
  return m;
}

// the model turned to point along -z with the grips down, its tube on the axis; split into launcher and warhead
async function load() {
  const gltf = await new GLTFLoader().loadAsync(new URL('../models/weapons/bazooka.glb', import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);
  let mesh = null; gltf.scene.traverse(o => { if (o.isMesh) mesh ||= o; });
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  g.translate(.09, 0, 0).rotateZ(-Math.PI / 2).scale(SCALE, SCALE, SCALE);
  const P = g.attributes.position, I = g.index.array, body = [], head = [];
  for (let t = 0; t < I.length; t += 3) (Math.max(P.getZ(I[t]), P.getZ(I[t + 1]), P.getZ(I[t + 2])) < -.95 * SCALE ? head : body).push(I[t], I[t + 1], I[t + 2]);
  const part = idx => { const out = g.clone(); out.setIndex(idx); return out; };
  return { body: part(body), head: part(head), map: mesh.material.map };
}

export function createBazooka(ctx) {
  const { scene, camera, geo } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0;
  const hold = new THREE.Group(); hold.visible = false; camera.add(hold); if (!camera.parent) scene.add(camera);
  const tube = new THREE.Group(); hold.add(tube);
  const order = 995;
  let rocketSeq = 0;
  let warhead = null, model = null, rocketMat = null, rocketGeo = null;
  const arms = [];
  function makeArms() {
    for (const s of [-1, 1]) {
      const arm = makeArm(hold, s, 'bar', true), m = overMaterial({ map: arm.hand.material.map, emissive: 0xffffff, emissiveMap: arm.hand.material.map, emissiveIntensity: .12, side: THREE.DoubleSide });
      arm.hand.material = m; arm.hand.renderOrder = order; hold.traverse(o => o.layers.enableAll()); arms.push(arm);
    }
  }
  const loading = load().then(got => {
    model = got; makeArms();
    const m = overMaterial({ map: got.map, emissive: 0xffffff, emissiveMap: got.map, emissiveIntensity: .16 });
    const put = geometry => { const o = new THREE.Mesh(geometry, m); o.layers.enableAll(); o.frustumCulled = false; o.renderOrder = order; o.userData.noPunch = true; tube.add(o); return o; };
    put(got.body); warhead = put(got.head);
    rocketMat = new THREE.MeshLambertMaterial({ map: got.map, emissive: 0xffffff, emissiveMap: got.map, emissiveIntensity: .2 });
    rocketGeo = got.head.clone(); rocketGeo.computeBoundingBox(); const c = rocketGeo.boundingBox.getCenter(V(0, 0, 0)); rocketGeo.translate(-c.x, -c.y, -c.z); rocketGeo.computeBoundingSphere();
    // the rocket in flight and the tube and hands in one's arms: ready in the background, never shown before their time
    prewarmLater(ctx, () => [new THREE.Mesh(rocketGeo, rocketMat), hold], 2200);
  });
  (ctx.trackBoot ? ctx.trackBoot(loading) : loading).catch(e => console.warn('bazooka', e.message || e));

  // ---- what a rocket meets between two points (flat coordinates: y = height above the local ground)
  const near = [], hitOut = {}, towerRayOut = {};
  const KIND_H = { car: 1.75, moto: 1.5, bike: 1.7, bus: 3.3, tram: 3.5, ped: 1.85 };
  function ours(m) { return m.ref === 'player' && !!ctx.driver; }
  // Turn the unified hit into the object burst()/towers/fire expect, keeping its store record.
  function structuralHit(o) {
    const h = { kind: o.surface ? (o.kind || 'wall') : o.kind, x: o.x, y: o.y, z: o.z, nx: o.nx, ny: o.ny, nz: o.nz,
      source: o.source, hit: o, surface: o.surface || null, slab: o.slab || null, wall: o.wall || null,
      building: o.building || null, owner: o.owner ?? null };
    if (o.source === 'legacy') Object.assign(h, { wall: o.wall, building: o.building, roof: o.roof, legacyVertical: o.legacyVertical, place: o.place, room: o.room, r: o.r, upRoom: o.upRoom, u: o.u, w: o.w });
    return h;
  }
  // intersection t of a segment with an axis-aligned box in a local frame
  function clipBox(o0x, o0y, o0z, dx, dy, dz, minX, maxX, minY, maxY, minZ, maxZ) {
    let tmin = 0, tmax = 1;
    const clip = (p, d, lo, hi) => {
      if (Math.abs(d) < 1e-12) return p >= lo - 1e-9 && p <= hi + 1e-9;
      let a = (lo - p) / d, b = (hi - p) / d; if (a > b) { const q = a; a = b; b = q; }
      if (a > tmin) tmin = a; if (b < tmax) tmax = b; return tmin <= tmax + 1e-9;
    };
    if (!clip(o0x, dx, minX, maxX) || !clip(o0y, dy, minY, maxY) || !clip(o0z, dz, minZ, maxZ)) return -1;
    return tmin;
  }
  // intersection t of a segment with a vertical cylinder (columns/posts/props)
  function clipCylinder(o0x, o0y, o0z, dx, dy, dz, cx, cz, rad, yLo, yHi) {
    let lo = 0, hi = 1;
    if (Math.abs(dy) < 1e-12) { if (o0y < yLo || o0y > yHi) return -1; }
    else { const a = (yLo - o0y) / dy, b = (yHi - o0y) / dy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); if (lo > hi) return -1; }
    const ax = o0x - cx, az = o0z - cz, A = dx * dx + dz * dz, B = 2 * (ax * dx + az * dz), C = ax * ax + az * az - rad * rad;
    if (A < 1e-12) return C <= 0 ? lo : -1;
    const disc = B * B - 4 * A * C; if (disc < 0) return -1;
    const sq = Math.sqrt(disc), r1 = (-B - sq) / (2 * A), r2 = (-B + sq) / (2 * A);
    const enter = Math.max(lo, r1), exit = Math.min(hi, r2);
    if (enter > exit + 1e-9) return -1;
    return enter < 0 ? 0 : enter;
  }
  function ceilingProbe(px, py, pz, x, y, z) {
    const fn = geo.ceiling; if (typeof fn !== 'function') return null;
    // Quick local reject: only buildings with a portico/passage floor have a ceiling. Keeps open street
    // rockets from sampling geo.ceiling on every march step.
    const mx = (px + x) * .5, mz = (pz + z) * .5, rad = Math.hypot(x - px, z - pz) * .5 + 1;
    if (typeof geo.solid?._near === 'function') {
      const list = geo.solid._near(mx, mz, rad);
      let has = false;
      for (let i = 0; i < list.length; i++) { const b = list[i]; if (b?.gf && ((b.gf.f && b.gf.f.length) || (b.gf.q && b.gf.q.length))) { has = true; break; } }
      if (!has) return null;
    }
    const safe = (cx, cz) => { try { const v = geo.masonryCeiling ? geo.masonryCeiling(cx, cz) : fn.call(geo, cx, cz); return Number.isFinite(v) ? v : Infinity; } catch { return Infinity; } };
    const c0 = safe(px, pz), c1 = safe(x, z);
    if (!Number.isFinite(c0) && !Number.isFinite(c1)) {
      // Both ends outside a ceiling polygon: a long direct probe may still cross one in the middle.
      // For short march steps (len <= .5 m) there is no room for a whole ceiling polygon in between.
      if (Math.hypot(x - px, z - pz) <= .5) return null;
    }
    if (Number.isFinite(c0) && Number.isFinite(c1) && py > c0 + .01 && y > c1 + .01) return null;
    const dx = x - px, dy = y - py, dz = z - pz, len = Math.hypot(dx, dy, dz);
    const N = Math.max(8, Math.min(64, Math.ceil(len * 2)));
    let prevT = 0, prevY = py, prevC = c0, prevBelow = Number.isFinite(c0) && py < c0 - .01;
    if (!prevBelow && !(Number.isFinite(c1) && y < c1 - .01) && len <= .5) return null;
    for (let k = 1; k <= N; k++) {
      const t = k / N, tx = px + dx * t, ty = py + dy * t, tz = pz + dz * t, c = safe(tx, tz);
      const below = Number.isFinite(c) && ty < c - .01;
      if (prevBelow && Number.isFinite(c) && ty >= c - .01) {
        let tc = t;
        const den = (ty - prevY) - (c - prevC);
        if (Math.abs(den) > 1e-6) { const u = (prevC - prevY) / den; if (u >= 0 && u <= 1) tc = prevT + (t - prevT) * u; }
        const hx = px + dx * tc, hy = py + dy * tc, hz = pz + dz * tc;
        return { kind: 'ceiling', portico: true, x: hx, y: hy, z: hz, nx: 0, ny: -1, nz: 0, t: tc };
      }
      prevT = t; prevY = ty; prevC = c; prevBelow = below;
    }
    return null;
  }
  function towerRelevant(px, py, pz, x, y, z) {
    const T = ctx.towers; if (!T?.probe) return false;
    if (!T.list) return true;
    if (Math.max(py, y) < 7.5) return false;
    const minX = Math.min(px, x) - 2, maxX = Math.max(px, x) + 2, minZ = Math.min(pz, z) - 2, maxZ = Math.max(pz, z) + 2;
    for (const tw of T.list) {
      if (tw.state && tw.state !== 'standing') continue;
      const b = tw.def?.box, H = tw.def?.H ?? 30;
      if (!b) return true;
      if (!(maxX < b[0] - 1 || minX > b[2] + 1 || maxZ < b[1] - 1 || minZ > b[3] + 1 || Math.max(py, y) < 0 || Math.min(py, y) > H + 2)) return true;
    }
    return false;
  }
  function probe(x, y, z, px, pz, py, live) {
    // below the street (lib/geo.js, storeys) the floors, walls and ceilings are those of the place one is in
    const street = geo.floor?.(x, z) || 0, place = geo.below(x, z, y, street) || geo.below(px, pz, py, geo.floor?.(px, pz) || 0), deep = !!place && y < BELOW;
    const dx = x - px, dy = y - py, dz = z - pz, len = Math.hypot(dx, dy, dz);
    let best = null, bestT = 2, towerAir = false, towerCand = null, towerCandT = 2, nativeHit = null, nativeT = 2;
    const offer = (h, t) => { if (h && t < bestT) { bestT = t; best = h; } };
    const offerTower = (h, t) => { if (h && t < towerCandT) { towerCandT = t; towerCand = h; } };
    // ground: linear crossing between the two endpoints' local floors
    if (!place) {
      // street surface only: geo.floor(x,z,y) includes the movement STEP tolerance and would return an upper slab
      const g0 = geo.floor?.(px, pz) || 0, g1 = geo.floor?.(x, z) || 0;
      const a0 = py - g0, a1 = y - g1;
      if (a1 <= .04 || a0 <= .04) {
        let t = 1;
        if (a0 <= .04) t = 0;
        else { const den = a0 - a1; if (den > 1e-9) t = clamp(a0 / den, 0, 1); }
        offer({ kind: 'ground' }, t);
      }
    }
    if (live) ctx.people?.wake?.(x, z, 1.4, y);
    // whatever moves or is parked: oriented 2D box extruded over its height
    if (len > 1e-9) for (const m of ctx.movers.near(x, z, 9, near)) {
      if (m.hidden || ours(m)) continue;
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw);
      const base = m.kind === 'ped' ? (m.fl || 0) + (m.y || 0) : geo.vfloor(m.ref?.t ? m.ref : m, m.x, m.z) || 0;
      const pad = m.kind === 'ped' ? .12 : .05;
      const h = m.kind === 'car' && m.ref?.t?.h ? m.ref.t.h + .15 : KIND_H[m.kind] || 1.7;
      const rx = px - m.x, rz = pz - m.z;
      const pA = -rx * s - rz * c, dA = -dx * s - dz * c;
      const pB = rx * c - rz * s, dB = dx * c - dz * s;
      const t = clipBox(pA, py, pB, dA, dy, dB, -(m.hl + pad), m.hl + pad, base - .3, base + h, -(m.hw + pad), m.hw + pad);
      if (t >= 0) offer({ kind: m.kind === 'ped' ? 'person' : 'vehicle', m }, t);
    } else {
      for (const m of ctx.movers.near(x, z, 9, near)) {
        if (m.hidden || ours(m)) continue;
        const rx2 = x - m.x, rz2 = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
        const base = m.kind === 'ped' ? (m.fl || 0) + (m.y || 0) : geo.vfloor(m.ref?.t ? m.ref : m, m.x, m.z) || 0;
        if (y < base - .3 || y > base + (m.kind === 'car' && m.ref?.t?.h ? m.ref.t.h + .15 : KIND_H[m.kind] || 1.7)) continue;
        const pad = m.kind === 'ped' ? .12 : .05;
        if (Math.abs(-rx2 * s - rz2 * c) < m.hl + pad && Math.abs(rx2 * c - rz2 * s) < m.hw + pad) offer({ kind: m.kind === 'ped' ? 'person' : 'vehicle', m }, 1);
      }
    }
    if (ctx.indoorProps?.hitAt(x, y + H(x, z), z)) offer({ kind: 'prop' }, 1);      // furniture, stalls, booths
    if (place) {
      const face = place.hit?.(x, y, z, px, py, pz);
      if (face) { face.place = place; offer(face, Number.isFinite(face.t) ? clamp(face.t, 0, 1) : 1); }
    }
    // leaning towers: point probe sampled along the segment, first hit gives its real t
    if (towerRelevant(px, py, pz, x, y, z)) {
      const steps = len > 1e-9 ? Math.max(1, Math.ceil(len / .12)) : 1;
      for (let k = 1; k <= steps; k++) {
        const ts = k / steps, res = ctx.towers.probe(px + dx * ts, py + dy * ts, pz + dz * ts);
        if (res === null) { towerAir = true; }
        else if (res !== undefined) { if (ts < nativeT) { nativeT = ts; nativeHit = res; } break; }
      }
      if (!nativeHit && ctx.towers.probe(x, y, z) === null) towerAir = true;
    }
    // walls, facades, roofs and slabs (unified registry + legacy while B registers everything)
    // (the slab under a house is its floor: it digs like the ground above, lib/craters.js, and is never holed)
    if (traceDamage(ctx, px, py, pz, x, y, z, hitOut) && hitOut.slab?.kind !== 'ground') {
      const h = structuralHit(hitOut), t = hitOut.t;
      if (hitOwnerTower(ctx, hitOut) || hitOwnerTower(ctx, h)) {
        offerTower(h, t);
        // A tower footprint may be phantom air around the leaning shaft: trace again without tower-owned
        // geometry so a house behind it can still be reached (generic best is not discarded by towerAir).
        if (traceDamage(ctx, px, py, pz, x, y, z, towerRayOut, { skipTower: true })) {
          const g = structuralHit(towerRayOut);
          if (!hitOwnerTower(ctx, towerRayOut) && !hitOwnerTower(ctx, g)) offer(g, towerRayOut.t);
        }
      } else offer(h, t);
    }
    if (len > 1e-9 && ctx.curated && !place) {      // the drawn faces of the hand-made places, where they stand before the walls
      const g0 = geo.height?.(px, pz) || 0, g1 = geo.height?.(x, z) || 0, face = ctx.curated.hit(px, py + g0, pz, x, y + g1, z, true);
      if (face) {
        const fy = face.y - (geo.height?.(face.x, face.z) || 0);
        // the floor of a hand-made place is ground; where a crater has taken it away there is nothing to hit
        const floor = !face.upright && Math.abs(fy - (geo.floor?.(face.x, face.z) || 0)) < .2;
        if (!ctx.craters?.cut?.(face.x, fy, face.z)) offer(floor ? { kind: 'ground', x: face.x, y: fy, z: face.z } : { kind: 'curated', face, x: face.x, y: fy, z: face.z, nx: face.nx, nz: face.nz }, face.t - .03);
      }
    }
    if (len > 1e-9) {
      for (const p of geo.posts.near(x, z, .6)) {
        if (p.off || !(p.r > 0)) continue;
        const yHi = Math.min(p.y1 ?? Infinity, p.tree ? 9 : 4.6), yLo = p.y0 ?? -1.5;
        const t = clipCylinder(px, py, pz, dx, dy, dz, p.x, p.z, p.r + .14, yLo, yHi);
        if (t >= 0) offer({ kind: 'post', post: p }, t);
      }
    } else {
      for (const p of geo.posts.near(x, z, .6)) if (!p.off && p.r > 0 && spans(p, y) && y < (p.tree ? 9 : 4.6) && Math.hypot(x - p.x, z - p.z) < p.r + .14) offer({ kind: 'post', post: p }, 1);
    }
    if (len > 1e-9 && ctx.props?.solidNear) {
      for (const o of ctx.props.solidNear(x, z, .5)) {
        const t = clipCylinder(px, py, pz, dx, dy, dz, o.x, o.z, o.r + .08, -1e9, 1.4);
        if (t >= 0) offer({ kind: 'prop' }, t);
      }
    } else if (y < 1.4 && ctx.props?.solidNear) for (const o of ctx.props.solidNear(x, z, .5)) if (Math.hypot(x - o.x, z - o.z) < o.r + .08) offer({ kind: 'prop' }, 1);
    if (!deep) { const ch = ceilingProbe(px, py, pz, x, y, z); if (ch) offer(ch, ch.t); }
    // Tower-owned geometry never overrides the tower's own probe/hit; if the sampled segment crossed open
    // air around the tower (null), drop the stale footprint hit so a building behind can still be reached.
    if (nativeHit) { if (nativeT < bestT) { best = nativeHit; bestT = nativeT; } }
    else if (towerCand && !towerAir && towerCandT < bestT) { best = towerCand; bestT = towerCandT; }
    if (!best && towerAir) return null;
    return best;
  }
  // march from a towards dir (real space) until something is met; returns { hit, p, flat y, travelled }
  function march(from, dir, far, live = false) {
    const lod = ctx.people?.lightRaycast?.(from.x,from.y,from.z,dir.x,dir.y,dir.z,far);
    const actor = lod?.actor, distance = lod?.distance;
    const p = from.clone(); let px = p.x, pz = p.z;
    for (let d = 0; d < far; d += STEP) {
      const py=p.y-H(px,pz), sample=actor?.active && d+STEP>=distance ? Math.max(0,distance) : d+STEP;
      p.copy(from).addScaledVector(dir,sample);
      const y = p.y - H(p.x, p.z), hit = probe(p.x, y, p.z, px, pz, py, live); if (hit) return { hit, p, y, d };
      if (actor?.active && d + STEP >= distance) {
        const m = live ? ctx.people.promoteLight(actor) : actor;
        if (m) return {hit:{kind:'person',m},p,y,d:sample};
      }
      px = p.x; pz = p.z;
    }
    return { hit: null, p, y: p.y - H(p.x, p.z), d: far };
  }

  // ---- the explosion
  function fireball(x, y, z, nx, nz) {
    const P = ctx.fx?.p; if (!P) return;
    for (let i = 0; i < 34; i++) { const a = R() * 6.28, k = 1 + R() * 6; P.add(FLAME, x + Math.cos(a) * .5 + nx * .3, y + (R() - .3) * .8, z + Math.sin(a) * .5 + nz * .3, Math.cos(a) * k + nx * 2, R() * 5, Math.sin(a) * k + nz * 2, .8 + R() * 1.3, .3 + R() * .55, 0, 1); }
    for (let i = 0; i < 30; i++) { const a = R() * 6.28, k = .5 + R() * 3.5; P.add(SMOKE, x + Math.cos(a) + nx * .5, y + R() * .9, z + Math.sin(a) + nz * .5, Math.cos(a) * k + nx, 1 + R() * 3, Math.sin(a) * k + nz, .7 + R() * .9, 2.2 + R() * 3, R() < .5 ? 0x282420 : 0x55483a, .75, 2.4); }
    ctx.fx.sparks(x, y + .1, z, 1, 0, 14, 13); ctx.fx.sparks(x, y + .1, z, -1, 0, 14, 13); ctx.fx.sparks(x, y + .1, z, nx, nz, 12, 9);
  }
  const chunk = new THREE.Color();
  function throwRubble(x, y, z, nx, nz, n, colours, tag = null) {
    const pool = ctx.breach?.rubble; if (!pool) return;
    for (let i = 0; i < n; i++) {
      const w = .07 + R() * .2, h = .05 + R() * .1, d = .07 + R() * .14, a = R() * 6.28;
      const s = pool.add(x + nx * (.3 + R() * .5) + Math.cos(a) * R(), Math.max(.1, y) + R() * .4, z + nz * (.3 + R() * .5) + Math.sin(a) * R(), a, w, h, d, Math.max(.2, w * h * d * 1900), chunk.setHex(colours[R() * colours.length | 0]), Math.cos(a) * R() * 4 + nx * (1 + R() * 5), 2 + R() * 5, Math.sin(a) * R() * 4 + nz * (1 + R() * 5), 'stone', tag);
      if (s) s.life = 90 + R() * 120;
    }
  }
  // a vehicle struck square on is wrecked: whoever drives it is thrown out, and it blows up
  function wreck(m, x, y, z) {
    let v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref;
    if (!v) return false;
    if (m.kind === 'bus' || m.kind === 'tram') {      // public transport cannot burn down: it is stove in all round where it was hit
      const t = ctx.transit; if (t?.dent) for (let i = 0; i < 5; i++) t.dent(v, x + (R() - .5) * 2.4, z + (R() - .5) * 2.4, 22, clamp(y + (R() - .5), .5, 2.6));
      ctx.fx?.shards(x, 1.8, z, 0, 0, 60); ctx.audio?.play?.('glass', 1, { x, z }); return true;
    }
    if (v.slot) v = ctx.traffic?.wake(v);
    if (!v?.t || v.burnt) return false;
    const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz) || 1;
    if (v.t.two) { ctx.traffic?.knock(v, dx / d * 9, dz / d * 9, (R() - .5) * 8); return true; }
    for (const [ox, oz] of [[x, z], [v.x * 2 - x, v.z * 2 - z]]) damageVehicle(v, 26, ox, oz);
    struck(v, dx / d * 3 * v.t.mass, dz / d * 3 * v.t.mass, clamp(y, .2, v.t.h || 1.5), 4.5 * v.t.mass);
    v.vx = (v.vx || 0) + dx / d * 3; v.vz = (v.vz || 0) + dz / d * 3;
    if (ctx.fx) { if (v.driver && ctx.traffic) ctx.fx.bail(v); ctx.fx.explode(v); }
    return true;
  }

  // above the arches of a portico the collision world has no wall: the side of the footprint the rocket came in by
  function facade(b, x, z, dir) {
    let best = null, bd = 1.2;
    b.p.forEach((ring, ri) => ring.forEach((a, i) => {
      if (b.w?.[ri]?.[i] === '2') return; const c = ring[(i + 1) % ring.length], ex = c[0] - a[0], ez = c[1] - a[1], L = Math.hypot(ex, ez); if (L < 1.1) return;
      const k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (L * L), 0, 1), X = a[0] + ex * k, Z = a[1] + ez * k, d = Math.hypot(X - x, Z - z); let nx = -ez / L, nz = ex / L;
      if (nx * dir.x + nz * dir.z > 0) { nx = -nx; nz = -nz; }
      if (d < bd) { bd = d; best = { wall: { a, b: c, kind: b.w?.[ri]?.[i] === '1' ? 1 : 0, building: b, virtual: true }, x: X, z: Z, nx, nz }; }
    }));
    return best;
  }
  function burst(shot, rocket) {
    const { hit, p, y } = shot;
    const rid = rocket?.id || (rocket ? (rocket.id = 'rocket-' + (++rocketSeq)) : 'rocket-' + (++rocketSeq));
    const x = hit?.x ?? p.x, z = hit?.z ?? p.z, hitY = Number.isFinite(hit?.y) ? hit.y : y;
    const deep = !!hit?.place || hit?.yl !== undefined || !!geo.below(x, z, hitY), up = deep ? hitY : Math.max(0, hitY);
    const porticoCeil = hit?.kind === 'ceiling' && hit?.portico === true;
    const towerOwner = hitOwnerTower(ctx, hit);
    const committed = new Set();
    const commitOnce = (key, event) => {
      if (key != null) { if (committed.has(key)) return null; committed.add(key); }
      return commitDamage(ctx, event);
    };
    const rubbleTag = hit?.building && Array.isArray(hit.building.p) ? buildingId(hit.building) : null;
    const stored = !towerOwner && hit?.source === 'store' && !!(hit.surface || hit.slab);
    const storedSlab = stored && !!hit.slab;
    const slabLike = storedSlab || porticoCeil || hit?.kind === 'ceiling' || hit?.kind === 'floor';
    const targetId = stored ? (hit.surface ? hit.surface.id : hit.slab.id) : null;
    if (storedSlab) {
      // a floor, ceiling or roof slab opened through the unified store (legacy structural momentum 26 * 6000)
      const opened = damageApplied(commitOnce(hit.slab.id, makeDamageEvent(rid, 'bazooka', hit.hit || hit, 26 * 6000, 2.4, true, rocket?.dir || null)));
      fireball(x, up, z, 0, 0); ctx.audio?.play?.('boom', 1, { x, z });
      if (!deep) throwRubble(x, up, z, 0, 0, opened ? 26 : 14, [0x9c4830, 0xa85a38, 0xc4b096, 0xb59a78, 0x8a7a66], rubbleTag);
      ctx.bus.emit('impact', { x, z, r: 4.5, vx: 0, vz: 0, mass: 900, by: 'explosion', deep, y: deep ? up : undefined });
      ctx.fire?.blast(x, z, { own: true, power: 1.7, height: up, crater: false, panicR: 45, panicT: 7, bang: false, deep, id: rid, targetId: opened ? targetId : null });
      if (!deep) ctx.bus?.emit?.('bang', { x, z, r: 70, kind: 'shot' });
      return;
    }
    if (!porticoCeil && (hit?.kind === 'ceiling' || hit?.kind === 'floor')) {
      ctx.breach?.breakVertical?.(hit);
      fireball(x, hit.y, z, 0, 0); ctx.audio?.play?.('boom', 1, { x, z });
      throwRubble(x, hit.y, z, 0, 0, 26, [0x9c4830, 0xa85a38, 0xc4b096, 0xb59a78, 0x8a7a66], rubbleTag);
      ctx.bus.emit('impact', { x, z, r: 4.5, vx: 0, vz: 0, mass: 900, by: 'explosion' });
      ctx.fire?.blast(x, z, { own: true, power: 1.7, height: hit.y, crater: false, panicR: 45, panicT: 7, bang: false, id: rid });
      ctx.bus?.emit?.('bang', { x, z, r: 70, kind: 'shot' });
      return;
    }
    // where the force comes from: a little before the face that was struck, on the side it was fired from
    let nx = hit?.nx, nz = hit?.nz; if (nx === undefined) { const l = Math.hypot(rocket.dir.x, rocket.dir.z) || 1; nx = -rocket.dir.x / l; nz = -rocket.dir.z / l; }
    const solid = porticoCeil || towerOwner || !!(hit?.surface || hit?.kind === 'wall' || hit?.kind === 'building' || hit?.kind === 'curated');
    // The underground effect starts on the air side of the struck surface, not in the solid wall or ceiling.
    const bx = deep ? x - rocket.dir.x * .2 : solid ? x + nx * .5 : x;
    const bz = deep ? z - rocket.dir.z * .2 : solid ? z + nz * .5 : z;
    const blastHeight = deep ? up - rocket.dir.y * .2 : up;
    if (!deep) fireball(x, up, z, nx, nz);
    if (!deep) ctx.towers?.hit(x, up, z, nx, nz);      // enough of these and a tower comes down (layers/towers.js)
    ctx.audio?.play?.('boom', 1, { x, z });
    let vehicleDelivered = false;
    if (hit?.kind === 'vehicle') vehicleDelivered = wreck(hit.m, x, up, z);
    let opened = false, blastTargetId = null;
    // below the street the structure is the station's: what was struck is broken there (lib/binari-damage.js)
    if (deep && hit?.kind !== 'vehicle') (hit?.place || geo.below(x, z, hitY))?.blast?.(x, hit?.yl ?? y, z, hit?.n, rocket.dir, hit?.yl === undefined);
    if (!stored && !towerOwner && !porticoCeil && ctx.breach?.deeper?.(x, z, undefined, up)) shake(x, p.y, z);
    if (hit?.kind === 'room') shake(x, p.y, z);
    if (hit?.kind === 'curated') {      // a hand-made place: the volume comes out of what is drawn, thick masonry behind
      opened = !!ctx.curated.carve(hit.face);
      if (!opened) ctx.fire?.scar?.(x + nx * .06, up, z + nz * .06, Math.atan2(nx, nz), 2.6 + R(), 2.2 + R());
    } else if (stored) {
      // the store is the single owner of the mutation: one commit per surface, same id as the blast;
      // the wall counts as open only when the commit actually applied (legacy structural momentum 26 * 6000)
      const res = commitOnce(targetId, makeDamageEvent(rid, 'bazooka', hit.hit || hit, 26 * 6000, 2.4, true, rocket?.dir || null));
      opened = damageApplied(res);
      if (!opened) ctx.fire?.scar?.(x + nx * .06, up, z + nz * .06, Math.atan2(nx, nz), 2.6 + R(), 2.2 + R());
    } else if (!towerOwner) {
      const face = hit?.kind === 'building' ? facade(hit.building, x, z, rocket.dir) : hit?.kind === 'wall' && hit.wall?.building ? { wall: hit.wall, x, z, nx, nz } : null;
      // what is drawn where it struck: a hand-made front is broken there, and the plain house hidden behind it is left alone
      const front = solid && !porticoCeil ? seen(ctx, x, up, z, -nx, -nz) : null;
      if (destructionOn() && face && ctx.breach?.covers(face.wall, true, true) && up < (face.wall.building.h ?? 8) - .2) {
        ctx.breach.hit({ wall: face.wall, x: face.x, z: face.z, nx: face.nx, nz: face.nz, speed: 26, mass: 6000, vehicle: null, up, blast: true }); opened = true;
      }
      if (solid && !porticoCeil) ctx.graffiti?.scrape(x, up, z, 1.8);
      if (solid && !porticoCeil) {
        // A wall of a breach room (building null, mine true) is not a hand-made front: cutting it with breakthrough() made an
        // indestructible brick-lined tunnel with collision walls the breach system cannot hit. Leave it to breach/deeper().
        const roomWall = hit?.kind === 'wall' && !!hit.wall && hit.wall.mine && !hit.wall.building;
        // Never fabricate a brick tunnel over an opening the unified store already owns (hand-made or procedural).
        const alreadyOpen = !stored && (storeOwnsOpening(ctx, x, up, z, nx, nz) || (!!front?.hand && storeOwnsOpening(ctx, front.x, up, front.z, nx, nz)));
        // hand-made fronts stand before a plain house of the map: opening that one alone shows nothing, so they are bitten too
        // Only a hand-made front is bitten with breakthrough(); a plain facade that breach refused must not become a brick tunnel.
        const bitten = !roomWall && !alreadyOpen && front?.hand && !opened ? breakthrough(ctx, front.x, up, front.z, nx, nz, x, z) : 0;
        if (!opened && !bitten && !alreadyOpen) {      // nothing there to take out: a black scar and masonry brought down
          ctx.fire?.scar?.(x + nx * .06, up, z + nz * .06, Math.atan2(nx, nz), 2.6 + R(), 2.2 + R());
        }
      }
    }
    if (solid) throwRubble(x, up, z, nx, nz, opened ? 14 : 30, [0x9c4830, 0xa85a38, 0xc4b096, 0xb59a78, 0x8a7a66], rubbleTag);
    if (destructionOn() && !solid && !opened && !deep && !towerOwner && hit?.kind !== 'room' && hit?.kind !== 'vehicle' && shatter(ctx, x, up, z, 2.2)) throwRubble(x, up, z, 0, 0, 20, [0xb8b0a0, 0x8a7a66, 0x6f6a62], rubbleTag);
    let crater = null;
    if (!deep && (up < 1.7 || hit?.kind === 'ground') && hit?.kind !== 'room' && !slabLike) {
      crater = ctx.craters?.make(bx, bz, solid ? 2.4 : 3.4, { y: hitY, kind: hit?.kind });
      if (crater && !solid) throwRubble(x, up, z, 0, 0, 22, [0x2e2b28, 0x3a3733, 0x5c412c, 0x8a7a62], rubbleTag);
    }
    ctx.bus.emit('impact', { x: bx, z: bz, r: 4.5, vx: -nx * 5, vz: -nz * 5, mass: 900, by: 'explosion', deep, y: deep ? up : undefined });      // (`deep`: below the street, not to be felt up there)
    // Deduplicate ONLY targets this burst actually delivered: an intact wall (commit refused), a pole or a
    // person is still delivered once by the radial wave; a wrecked vehicle or opened wall is not hit twice.
    if (stored && opened) blastTargetId = targetId;
    const direct = vehicleDelivered ? hit.m : (!stored && opened && (hit?.kind === 'wall' || hit?.kind === 'building')) ? (hit.wall || hit.building || null) : null;
    ctx.fire?.blast(bx, bz, { own: true, power: 1.7, height: blastHeight, crater: !!crater, deep, panicR: 45, panicT: 7, bang: false, id: rid, targetId: blastTargetId, direct });
    ctx.bus?.emit?.('bang', { x, z, r: 70, kind: 'shot' });
  }

  // ---- rockets in the air: a few meshes, used again
  const rockets = [], aim = V(0, 0, 0), eye = V(0, 0, 0), muzzle = V(0, 0, 0), dir = V(0, 0, 0), FWD = V(0, 0, -1);
  const ray = new THREE.Raycaster();
  function roomDistance(from, to) {      // real coordinates: rooms are not lifted by the terrain
    const d = to.clone().sub(from), l = d.length(); ray.set(from, d.normalize()); ray.far = 60; ray.camera = camera; ray.layers.mask = camera.layers.mask;
    for (const h of ray.intersectObjects(scene.children.filter(o => o !== camera && o.visible), true)) {
      const o = h.object; let seen = o.isMesh && !o.isSkinnedMesh && o.material?.visible !== false && o.material?.depthWrite !== false;
      for (let q = o; seen && q; q = q.parent) if (!q.visible) seen = false;
      if (seen && h.distance > .4) return h.distance;
    }
    return Math.min(60, Math.max(4, l));
  }
  // what stands loose in a room is thrown about
  function shake(x, y, z) {
    for (const p of ctx.indoorProps?.live || []) {
      if (!p.rb || p.opt.fixed || p.carried) continue; const dx = p.at.x - x, dy = p.at.y - y, dz = p.at.z - z, d = Math.hypot(dx, dy, dz); if (d > 5 || d < .01) continue;
      const k = 9 * (1 - d / 5) / d; p.rb.wakeUp?.(); p.rb.setLinvel({ x: dx * k, y: 2.5 + dy * k, z: dz * k }, true); ctx.indoorProps.displaced?.(p);
    }
  }
  function launch() {
    camera.updateMatrixWorld();
    eye.copy(camera.position); eye.y += H(eye.x, eye.z);      // (the camera is in flat coordinates outside drawing)
    dir.copy(FWD).applyQuaternion(camera.quaternion);
    aim.copy(march(eye, dir, RANGE).p);      // where the eyes are looking
    muzzle.set(.17, -.1, -1.05).applyQuaternion(camera.quaternion).add(eye);
    // the muzzle may already be through a wall or a car that is right in front
    const short = march(eye, dir, 1.5, true);
    let r = rockets.find(q => !q.on);
    if (!r) { r = { mesh: new THREE.Mesh(rocketGeo, rocketMat), dir: V(0, 0, 0), p: V(0, 0, 0) }; r.mesh.frustumCulled = false; r.mesh.layers.enableAll(); r.mesh.scale.setScalar(1.15); scene.add(r.mesh); rockets.push(r); }
    r.on = true; r.id = 'rocket-' + (++rocketSeq); r.max = !ctx.deep && !ctx.binari?.state.inside && (ctx.indoor || camera.layers.mask !== 1) ? roomDistance(muzzle, aim) : 0; r.d = 0; r.smoke = 0; r.p.copy(muzzle); r.dir.copy(aim).sub(muzzle).normalize(); r.mesh.quaternion.setFromUnitVectors(FWD, r.dir); r.mesh.visible = true;
    if (short.hit) { r.on = false; r.mesh.visible = false; burst(short, r); }
    else place(r);
    // the back-blast behind one's shoulder, and smoke at the muzzle
    const P = ctx.fx?.p; if (!P) return;
    const gy = eye.y - H(eye.x, eye.z);
    for (let i = 0; i < 22; i++) { const back = 1 + R() * 2.2, k = 2 + R() * 7; P.add(SMOKE, eye.x - dir.x * back, gy - .2 - dir.y * back, eye.z - dir.z * back, -dir.x * k + (R() - .5) * 2, (R() - .3) * 1.4, -dir.z * k + (R() - .5) * 2, .3 + R() * .4, 1.2 + R() * 1.6, 0xc9c5be, .45, 3); }
    for (let i = 0; i < 6; i++) P.add(FLAME, muzzle.x, muzzle.y - H(muzzle.x, muzzle.z), muzzle.z, r.dir.x * 6 + (R() - .5) * 2, r.dir.y * 6 + (R() - .5) * 2, r.dir.z * 6 + (R() - .5) * 2, .18 + R() * .15, .08 + R() * .08, 0, 1);
  }
  const place = r => r.mesh.position.set(r.p.x, r.p.y - H(r.p.x, r.p.z), r.p.z);
  function fly(r, dt) {
    if (r.max) {
      const step = Math.min(SPEED * dt, r.max - r.d); r.p.addScaledVector(r.dir, step); r.d += step; place(r);
      if (r.d >= r.max - .01) { r.on = false; r.mesh.visible = false; burst({ hit: { kind: 'room' }, p: r.p, y: r.p.y - H(r.p.x, r.p.z) }, r); }
      return;
    }
    const far = Math.min(SPEED * dt, RANGE - r.d), shot = march(r.p, r.dir, Math.max(STEP, far), true);
    const travelled = shot.hit ? shot.d : far;
    // the smoke trail
    const P = ctx.fx?.p;
    if (P) for (let d = 0; d < travelled; d += 1.1) { const x = r.p.x + r.dir.x * d, z = r.p.z + r.dir.z * d, y = r.p.y + r.dir.y * d - H(x, z); if (r.d + d < 1.5) continue; P.add(SMOKE, x + (R() - .5) * .1, y + (R() - .5) * .1, z + (R() - .5) * .1, (R() - .5) * .5, .15 + R() * .3, (R() - .5) * .5, .14 + R() * .12, .9 + R() * 1.1, 0xbdb9b2, .5, 3.2); P.add(FLAME, x, y, z, -r.dir.x * 3, -r.dir.y * 3, -r.dir.z * 3, .13, .06, 0, .9); }
    r.d += travelled; r.p.copy(shot.p); place(r);
    if (shot.hit || r.d >= RANGE - STEP) { r.on = false; r.mesh.visible = false; burst(shot, r); }
  }

  // ---- in one's arms
  let left = AMMO, raise = 0, kick = 0, cool = 0, phase = 0, dash = 0, sway = 0, swayY = 0, lastYaw = 0, lastPitch = 0, clock = 0;
  const UP = V(0, 1, 0), E = new THREE.Euler(), grip = V(0, 0, 0), wrist = V(0, 0, 0), sh = V(0, 0, 0), dirH = V(0, 0, 0), back = V(0, 0, 0), elbow = V(0, 0, 0), at = V(0, 0, 0);
  // grips of the model in the tube's own frame (metres): front (left hand) and rear, with the trigger (right hand)
  const GRIPS = [V(0, -.13, -.125), V(0, -.12, .075)];
  function pose(dt) {
    E.setFromQuaternion(camera.quaternion, 'YXZ');
    let turn = E.y - lastYaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); const tip = E.x - lastPitch; lastYaw = E.y; lastPitch = E.x;
    const k = 1 - Math.exp(-dt * 9);
    sway += (clamp(turn / Math.max(dt, .001) * .012, -.05, .05) - sway) * k; swayY += (clamp(tip / Math.max(dt, .001) * .012, -.04, .04) - swayY) * k;
    const speed = Math.min(9.5, ctx.player.speed || 0); phase += speed * dt * 1.9;
    const bob = Math.min(1, speed / 6), lift = ease(raise), load = cool > 0 ? Math.sin(Math.PI * clamp(1 - cool / RELOAD, 0, 1)) : 0;
    // running: the classic carry, the tube swung across the chest, muzzle to the left, rocking with the stride. Walking is 5.2 m/s,
    // running 9.5 (layers/controls.js); a shot brings it back up to the aim
    dash += ((cool > RELOAD - .6 ? 0 : clamp((speed - 6) / 2.5, 0, 1)) - dash) * (1 - Math.exp(-dt * 8));
    const d = ease(dash), stride = Math.sin(phase), step = Math.abs(stride);
    tube.position.set(
      .185 + sway + Math.cos(phase) * .012 * bob + d * (-.045 + stride * .035),
      -.15 - (1 - lift) * .42 - load * .07 - swayY * (1 - d) + step * .016 * bob + Math.sin(clock * 1.7) * .003 + d * (-.17 + step * .03),
      -.52 + kick * .12 + d * .02);
    tube.rotation.set(.015 + kick * .16 - load * .13 - (1 - lift) * .5 + d * (.06 + step * .05), .06 + sway * 1.5 + d * (1.22 + stride * .07), -.02 - load * .25 + d * (.16 + stride * .05));
    hold.rotation.x = -E.x * d;      // carried at the chest: its height stays put wherever one looks, up or down
    tube.updateMatrix();
    for (let i = 0; i < arms.length; i++) {
      const s = i ? 1 : -1;
      grip.copy(GRIPS[i]).applyMatrix4(tube.matrix);
      sh.set(i ? .3 : -.22, -.36 - (1 - lift) * .3, i ? .08 : .02);
      // the fingers wrap the grip from behind and outside
      dirH.set(i ? -.38 : .6, i ? .05 : .12, -.92).normalize(); back.set(s, .15, .1).normalize();
      dirH.applyEuler(tube.rotation); back.applyEuler(tube.rotation);      // follow the complete rotation, including the stride's pitch and roll
      wrist.copy(grip).addScaledVector(dirH, -.082 + d * .045).addScaledVector(back, .022 - d * .012);
      arms[i].rest(sh, wrist, dirH, back, elbow.set(i ? .55 : -.4, -.85, .1));
    }
    if (warhead) warhead.visible = left > 0 && cool <= RELOAD * .35;
  }

  return {
    get ready() { return !!warhead; },
    get ammoLabel() { return MODE.endless ? '∞' : String(left); },
    fire() {
      if (!warhead || raise < .85 || cool > 0) return false;
      if (left <= 0) { cool = .25; ctx.audio?.play?.('magnumDry', 1); return false; }
      if (!MODE.endless) left--; cool = RELOAD; kick = 1; launch(); ctx.audio?.play?.('rocket', 1);
      return true;
    },
    // up: whether it is to be in one's arms now
    update(dt, up) {
      clock += dt;
      for (const r of rockets) if (r.on) fly(r, dt);
      cool = Math.max(0, cool - dt); kick *= Math.exp(-7 * dt);
      raise = clamp(raise + (up ? dt / .3 : -dt / .2), 0, 1);
      hold.visible = !!warhead && raise > 0;
      if (hold.visible) pose(dt);
    },
    get rockets() { return rockets.filter(r => r.on).length; },
    probe,      // (what a rocket meets going from one spot to the next: test/run.mjs)
    _burst: burst,      // (offline test hook: exercise one impact without the WebGL model)
  };
}
export const bazooka = { id: 'bazooka', name: 'Bazooka', ammo: String(AMMO), owned: () => true, create: createBazooka };
