// Glass gives way to a fist: any pane, anywhere (lib/punch-hit.js already tells glass from the rest). Two kinds: a shop window
// painted on a facade gets a ragged black hole laid over it (there is nothing behind a painting); a real pane (the venues)
// is taken out of its mesh. Shards fall either way. Layers that care listen for bus 'glass' {x, y, z} (a door may now be
// walked through, lib/luoghi-kit.js). What was broken comes back far behind one's back (layers/mend.js).
// A blast breaks glass through the same code (blast): what it reaches unshielded, on its own level, a few panes a frame.
import * as THREE from 'three';
import { Pieces } from './debris-pieces.js';
import { prewarmLater } from './prewarm.js';
import { registeredOpeningAt } from './openings.js';
import { glassRays, glassAlong } from './punch-hit.js';
import { otherLevel } from './geo.js';
import { shopWindow } from './facade-panes.js';
import { getActiveGeometry } from './breach-geometry.js';

// the look of a broken window: dark inside, teeth of glass left round the frame, a few cracks
function broken() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let n = 7;
  const R = () => (n = (n * 16807) % 2147483647) / 2147483647;
  g.fillStyle = 'rgba(14,11,10,.93)'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(176,205,214,.55)'; g.strokeStyle = 'rgba(232,244,248,.85)'; g.lineWidth = 1.5;
  const edge = (t, d) => [[t, d], [256 - d, t], [256 - t, 256 - d], [d, 256 - t]];
  for (let side = 0; side < 4; side++) for (let t = 0; t < 256;) { const w = 14 + R() * 34, tip = edge(t + R() * w, 10 + R() * R() * 70)[side];
    g.beginPath(); g.moveTo(...edge(t, 0)[side]); g.lineTo(...tip); g.lineTo(...edge(t + w, 0)[side]); g.closePath(); g.fill(); g.stroke(); t += w; }
  g.lineWidth = 1; for (let i = 0; i < 14; i++) { let x = i % 2 ? R() * 256 : (R() < .5 ? 0 : 256), y = i % 2 ? (R() < .5 ? 0 : 256) : R() * 256; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) g.lineTo(x += (128 - x) * R() * .35 + R() * 30 - 15, y += (128 - y) * R() * .35 + R() * 30 - 15); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// a blast: how far it breaks glass, how long after it starts looking, panes at most, panes a frame, shards a pane,
// milliseconds of looking a frame; and how many broken panes are remembered in all
const REACH_GLASS = 8, DELAY = .45, PER_BLAST = 12, PER_FRAME = 2, SHARDS = 9, BUDGET = 1.5, KEPT = 96;

export function panes(ctx) {
  const copies = new Map(), done = [], shard = new THREE.Color(); let material = null, pieces = null;
  const R = Math.random, at = (A, i) => new THREE.Vector3().fromBufferAttribute(A, i);

  function shards(centre, w, h, n, count = 26) {
    pieces ||= new Pieces(ctx, [30, 60, 90]);
    for (let i = 0; i < count; i++) { const u = (R() - .5) * w, y = Math.max(.1, centre.y + (R() - .5) * h), side = R() < .7 ? 1 : -1;
      const s = pieces.add(centre.x - n.z * u + n.x * .08 * side, y, centre.z + n.x * u + n.z * .08 * side, R() * 6.3, .04 + R() * .11, .008, .03 + R() * .08, .05, shard.setHex(R() < .5 ? 0xb8d4dc : 0xdcebef), n.x * side * (.3 + R()), R() * .8, n.z * side * (.3 + R()));
      if (s) s.life = 40 + R() * 40; }
  }

  // ---- a painted window: its rectangle, from the same numbers the shader of the facade paints it with (lib/facade.js)
  function painted({ mesh, a, b, c, u, v }, eye = ctx.camera.position) {
    const g = mesh.geometry, P = g.attributes.position, U = g.attributes.aUv, I = g.attributes.aInfo, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), q = [a, b, c].map(i => [U.getX(i), U.getY(i)]);
    const x = q[0][0] * (1 - u - v) + q[1][0] * u + q[2][0] * v, y = q[0][1] * (1 - u - v) + q[1][1] * u + q[2][1] * v;
    const kind = Math.floor(I.getY(a) + .5), w = I.getW(a), d1 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], d2 = [q[2][0] - q[0][0], q[2][1] - q[0][1]], det = d1[0] * d2[1] - d2[0] * d1[1];
    const e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]), n = e1.clone().cross(e2).normalize();
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    let corner;
    const bay = kind === 9 ? 0 : Math.floor(x), seed = Math.round(I.getZ(a) * 1000) / 1000, shop = w > .9 && Math.abs(det) > 1e-7 ? shopWindow(kind, seed, w, bay) : null;
    if (shop) {
      const du = e1.clone().multiplyScalar(d2[1]).addScaledVector(e2, -d1[1]).divideScalar(det), dv = e2.clone().multiplyScalar(d1[0]).addScaledVector(e1, -d2[0]).divideScalar(det);
      const mid = bay + .5, hw = shop.hw / w, lo = shop.lo, hi = shop.hi;
      corner = (i, j) => p[0].clone().addScaledVector(du, mid + hw * i - q[0][0]).addScaledVector(dv, (j < 0 ? lo : hi) - q[0][1]);
    } else {      // glass of some other make: a hole the size of a fist and a bit more, round the blow
      const hit = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      corner = (i, j) => hit.clone().addScaledVector(side, i * .45).setY(hit.y + j * .45);
    }
    const four = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], centre = four[0].clone().add(four[2]).multiplyScalar(.5);
    if (done.some(o => o.centre.distanceTo(centre) < .5)) return null;
    const geo = new THREE.BufferGeometry(), pos = [], uv = [], order = [0, 1, 2, 0, 2, 3], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const k of order) { const s = four[k].clone().addScaledVector(n, .012); pos.push(s.x, s.y, s.z); uv.push(...UV[k]); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [n.x, n.y, n.z]), 3));
    if (G) geo.setAttribute('aGround', new THREE.Float32BufferAttribute(new Array(6).fill(G.getX(a)), 1));
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const hole = new THREE.Mesh(geo, material); hole.userData.noPunch = true; hole.userData.loose = true; ctx.scene.add(hole);
    return { centre, n, w: four[0].distanceTo(four[1]), h: Math.abs(four[2].y - four[1].y), undo() { ctx.scene.remove(hole); geo.dispose(); } };
  }

  // ---- a real pane: the piece of the mesh that hangs together with the triangle struck
  // which triangles hang together (by place, to 2 mm): worked out once for a geometry and kept
  const pieced = new WeakMap();
  function pieces_(g) {
    let q = pieced.get(g); if (q) return q;
    const P = g.attributes.position, I = g.index?.array, count = I ? I.length : P.count, ids = new Map(), weld = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`; let id = ids.get(k); if (id === undefined) ids.set(k, id = ids.size); weld[i] = id; }
    const up = new Int32Array(ids.size).map((_, i) => i), root = k => { while (up[k] !== k) { up[k] = up[up[k]]; k = up[k]; } return k; };
    for (let t = 0; t + 2 < count; t += 3) { const a = weld[I ? I[t] : t]; for (let j = 1; j < 3; j++) up[root(weld[I ? I[t + j] : t + j])] = root(a); }
    const tris = new Map(); for (let t = 0; t + 2 < count; t += 3) { const r = root(weld[I ? I[t] : t]); let l = tris.get(r); if (!l) tris.set(r, l = []); l.push(t); }
    pieced.set(g, q = { of: v => root(weld[v]), tris }); return q;
  }
  // a copy that shares the vertices and has an index of its own, which is all a pane that goes changes
  function ownIndex(g) {
    const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
    const n = g.index ? g.index.count : g.attributes.position.count, I = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) I[i] = g.index ? g.index.array[i] : i;
    c.setIndex(new THREE.BufferAttribute(I, 1)); for (const q of g.groups) c.addGroup(q.start, q.count, q.materialIndex);
    c.boundingSphere = g.boundingSphere; c.boundingBox = g.boundingBox; return c;
  }
  function real({ mesh, a }) {
    let own = copies.get(mesh); const g = mesh.geometry, whole = own && own.cut === g ? own.whole : g, P = whole.attributes.position, W = whole.index?.array;
    const q = pieced.get(whole) || pieces_(whole), tris = q.tris.get(q.of(a)), box = new THREE.Box3(); if (!tris) return null;
    for (const t of tris) for (let i = 0; i < 3; i++) box.expandByPoint(at(P, W ? W[t + i] : t + i).applyMatrix4(mesh.matrixWorld));
    const size = box.getSize(new THREE.Vector3()); if (Math.max(size.x, size.y, size.z) > 5) return null;      // not one pane: left alone
    // the geometry may be shared: the first pane to go makes the copy, the others cut that same copy
    if (!own || own.cut !== g) { own = { whole: g, cut: ownIndex(g), left: 0 }; copies.set(mesh, own); mesh.geometry = own.cut; }
    const cut = own.cut, I = cut.index, first = I.array[tris[0]], was = [];
    if (tris.every(t => I.array[t + 1] === I.array[t] && I.array[t + 2] === I.array[t])) return null;      // gone already
    for (const t of tris) { was.push(t, I.array[t], I.array[t + 1], I.array[t + 2]); I.array[t] = I.array[t + 1] = I.array[t + 2] = first; }
    I.needsUpdate = true; own.left++;
    const n = size.x < size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    return { centre: box.getCenter(new THREE.Vector3()), n, w: Math.hypot(size.x, size.z), h: size.y, undo() {
      for (let k = 0; k < was.length; k += 4) I.array.set(was.slice(k + 1, k + 4), was[k]);
      I.needsUpdate = true;
      if (--own.left <= 0) { if (mesh.geometry === cut) mesh.geometry = own.whole; cut.dispose(); copies.delete(mesh); }
      mesh.dispatchEvent({ type: 'towergeometrychanged' }); } };
  }

  // ---- glass that is part of a wall or a guard rail (the stations): it cracks and breaks where struck, and what it closes stays closed
  function patch({ mesh, a, b, c, u, v }, eye = ctx.camera.position, apart = .5) {
    const g = mesh.geometry, P = g.attributes.position, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    const centre = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(-n.z, 0, n.x).normalize();
    if (done.some(o => o.centre.distanceTo(centre) < apart)) return null;
    const geo = new THREE.BufferGeometry(), pos = [], uv = [], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const s = centre.clone().addScaledVector(side, (UV[k][0] - .5) * .9).addScaledVector(n, .02); s.y += (UV[k][1] - .5) * .9; pos.push(s.x, s.y, s.z); uv.push(...UV[k]); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
    if (G) geo.setAttribute('aGround', new THREE.Float32BufferAttribute(new Array(6).fill(G.getX(a)), 1));
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const hole = new THREE.Mesh(geo, material); hole.userData.noPunch = true; hole.userData.loose = true;
    hole.layers.mask = mesh.layers.mask; hole.renderOrder = mesh.renderOrder + .1; hole.frustumCulled = mesh.frustumCulled; ctx.scene.add(hole);
    return { centre, n, w: .9, h: .9, undo() { ctx.scene.remove(hole); geo.dispose(); } };
  }

  (ctx.menders ||= []).push(far => { if (!done.length || !done.every(o => far(o.centre.x, o.centre.z))) return; for (const o of done.reverse()) o.undo(); done.length = 0; });
  // a punched pane leaves a jagged hole: its material and texture are made only when needed, so warm them in the background
  prewarmLater(ctx, () => {
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const g = new THREE.PlaneGeometry(.3, .3); g.setAttribute('aGround', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
    return new THREE.Mesh(g, material);
  }, 5600);

  const isKit = t => { const m = t.mesh.material, I = t.mesh.geometry.attributes.aInfo; return !!(m?.userData?.kitGlass && I && Math.round(I.getY(t.a)) === m.userData.kitGlass); };
  // where the triangle was struck, when the blow did not say
  function struckAt(hit, t) {
    if (hit.x != null && hit.y != null && hit.z != null) return [hit.x, hit.y, hit.z];
    const P = t.mesh.geometry.attributes.position, u = t.u ?? 0, v = t.v ?? 0;
    const p = at(P, t.a).multiplyScalar(1 - u - v).addScaledVector(at(P, t.b), u).addScaledVector(at(P, t.c), v).applyMatrix4(t.mesh.matrixWorld);
    return [p.x, p.y, p.z];
  }
  // the one way a pane breaks, by fist or by blast: returns what broke (to undo it), or null
  function breakPane(hit, eye, apart) {
    const t = hit.tri, m = t.mesh.material, kit = isKit(t);
    const o = kit || m?.userData?.decal ? patch(t, eye, apart) : m === ctx.facade ? painted(t, eye) : m?.transparent ? real(t) : null; if (!o) return null;
    if (kit || m?.userData?.decal || m === ctx.facade) { o.mesh = t.mesh; o.at = struckAt(hit, t); }      // a hole laid over a wall goes with the wall
    done.push(o);
    if (done.length > KEPT) { const i = done.findIndex(q => q.mesh); if (i >= 0) done.splice(i, 1)[0].undo(); }      // the oldest sticker is taken off
    ctx.bus?.emit('glass', { x: o.centre.x, y: o.centre.y, z: o.centre.z }); ctx.shadowsDirty = true;
    return o;
  }

  // ---- blasts: a scan of what each one reaches (lib/punch-hit.js), then the panes it found, a few a frame
  const scans = [], queue = [];
  function blast({ x, y, z, radius = 9, power = 1, low = 0, deep = false } = {}) {
    if (![x, y, z].every(Number.isFinite) || scans.some(s => Math.hypot(s.x - x, s.z - z) < 2 && Math.abs(s.y - y) < 2)) return false;
    if (scans.length >= 4) scans.shift();
    const s = { x, y, z, deep, low, r: Math.min(radius, REACH_GLASS) * Math.min(1.2, Math.sqrt(power)), wait: DELAY, taken: 0, broke: 0, seen: [], it: null };
    s.it = glassRays(ctx, x, y, z, s.r, hit => take(s, hit));
    scans.push(s); return true;
  }
  const near = [];
  function take(s, hit) {
    if (s.taken >= PER_BLAST * 3 ||      // (rays on one pane that the next step finds gone already)
       Math.abs(hit.y - s.y) > s.r) return;
    const floor = ctx.geo.floor?.(hit.x, hit.z, hit.y) ?? 0;
    if (s.deep ? Math.abs(floor - s.low) > 2.6 : otherLevel(floor, s.low, false)) return;      // another level
    for (const q of s.seen) if (Math.hypot(q[0] - hit.x, q[1] - hit.y, q[2] - hit.z) < .7) return;
    // the glass of a vehicle is its own business (lib/vehicle-damage.js)
    near.length = 0; ctx.movers?.near?.(hit.x, hit.z, 1.5, near);
    for (const m of near) if (m.kind !== 'ped' && Math.hypot(m.x - hit.x, m.z - hit.z) < Math.max(m.hw || 0, m.hl || 0) + .3) return;
    const t = hit.tri, m = t.mesh.material;
    if (t.mesh.parent?.name === 'breach' || !(isKit(t) || m?.userData?.decal || m === ctx.facade || m?.transparent)) return;
    s.seen.push([hit.x, hit.y, hit.z]); s.taken++; queue.push({ s, hit: { ...hit, tri: { ...t } } });
  }
  // the pane whose turn it is: gone already (the wall was opened meanwhile, or another blow had it) costs nothing
  function breakNext() {
    const { s, hit } = queue.shift(), t = hit.tri;
    if (s.broke >= PER_BLAST || !t.mesh.parent || registeredOpeningAt(t.mesh, hit.x, hit.y, hit.z)) return false;
    const P = t.mesh.geometry.attributes.position, a = at(P, t.a), b = at(P, t.b), c = at(P, t.c);
    if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-10) return false;
    const o = breakPane(hit, new THREE.Vector3(s.x, s.y, s.z), 1.2); if (!o) return false;
    s.broke++; shards(o.centre, o.w, o.h, o.n.clone().negate(), SHARDS);      // away from the blast
    if (!s.sounds || s.sounds < 3) { s.sounds = (s.sounds || 0) + 1; ctx.audio?.play?.('glass', 1, { x: o.centre.x, z: o.centre.z }); }
    return true;
  }
  // a sticker over a wall that has since been opened would hang in the air: one looked at each frame
  let looked = 0;
  function loose() {
    if (!done.length) return;
    const i = looked++ % done.length, o = done[i]; if (!o.mesh) return;
    if (!o.mesh.parent || registeredOpeningAt(o.mesh, ...o.at)) { o.undo(); done.splice(i, 1); }
  }
  function step(dt) {
    loose();
    for (let i = 0, broke = 0; queue.length && broke < PER_FRAME && i < 4; i++) if (breakNext()) broke++;
    const s = scans[0]; if (!s) return;
    if (s.wait > 0) { s.wait -= dt; return; }      // the walls the blast opens are down by then
    const t0 = performance.now();
    do if (s.it.next().done) { scans.shift(); return; } while (performance.now() - t0 < BUDGET);
  }

  return ctx.panes = {
    get count() { return done.length; },
    get pending() { return scans.length + queue.length; },
    blast,
    // something that flies along a line (a bullet, a thrown thing): the glass it meets first breaks as by a fist
    along(x, y, z, dx, dy, dz, reach) { const hit = glassAlong(ctx, x, y, z, dx, dy, dz, reach); return !!hit && this.punch(hit); },
    // hit: what punchSurface found (lib/punch-hit.js)
    punch(hit) {
      if (hit?.what === 'indoor') ctx.indoorProps?.punch(hit, ctx.blowPower);
      const t = hit?.tri; if (!t || t.mesh.parent?.name === 'breach') return false;
      if (hit.surface !== 'glass' && !isKit(t)) return false;
      // if a registered breach opening already removed this pane, do not paint a fake broken panel over
      // the real hole; only the shards and the sound are still played
      if (getActiveGeometry(ctx)) {
        const [x, y, z] = struckAt(hit, t);
        if (registeredOpeningAt(t.mesh, x, y, z)) {
          const n = new THREE.Vector3(0, 0, 1), c = new THREE.Vector3(x, y, z);
          shards(c, .9, .9, n); ctx.audio?.play?.('glass', 1, { x, z });
          ctx.bus?.emit('glass', { x, y, z }); return true;
        }
      }
      const o = breakPane(hit); if (!o) return false;
      shards(o.centre, o.w, o.h, o.n); ctx.audio?.play?.('glass', 1, { x: o.centre.x, z: o.centre.z });
      return true;
    },
    update(dt) { step(dt); pieces?.update(dt); },
  };
}
