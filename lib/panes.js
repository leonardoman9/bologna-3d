// Glass gives way: any pane, anywhere (lib/punch-hit.js already tells glass from the rest), found from the triangle drawn.
// Its state is kept here (whole, cracked, broken); what each kind does and what is drawn of it is in lib/glass.js. A shop
// window painted on a facade gets cracks and then a dark hollow laid over it (there is nothing behind a painting); a real
// pane (the venues) is taken out of its mesh. Layers that care listen for bus 'glass' {x, y, z}, sent when it gives way (a
// door may now be walked through, lib/luoghi-kit.js). What was broken comes back far behind one's back (layers/mend.js).
// A blast breaks glass through the same code (blast): what it reaches unshielded, on its own level, a few panes a frame.
import * as THREE from 'three';
import { Pieces, SmallDebris } from './debris-pieces.js';
import { prewarmLater } from './prewarm.js';
import { registeredOpeningAt } from './openings.js';
import { glassRays, glassAlong, drawnAcross } from './punch-hit.js';
import { otherLevel } from './geo.js';
import { shopWindow } from './facade-panes.js';
import { Overlay, KINDS, kindOf, glassMaterial, dresser } from './glass.js';
import { getActiveGeometry } from './breach-geometry.js';

// a blast: how far it breaks glass, how long after it starts looking, panes at most, panes a frame, shards a pane,
// milliseconds of looking a frame; and how many broken panes are remembered in all
const RUN = 5, REACH_GLASS = 8, DELAY = .45, PER_BLAST = 12, PER_FRAME = 2, SHARDS = 9, BUDGET = 1.5, KEPT = 96;

export function panes(ctx) {
  const copies = new Map(), done = [], shard = new THREE.Color(), overlay = new Overlay(ctx), looks = dresser(ctx); let pieces = null;
  const R = Math.random, at = (A, i) => new THREE.Vector3().fromBufferAttribute(A, i);

  function shards(centre, w, h, n, count = 26) {
    pieces ||= new Pieces(ctx, [30, 60, 90]);
    for (let i = 0; i < count; i++) { const u = (R() - .5) * w, y = Math.max(.1, centre.y + (R() - .5) * h), side = R() < .7 ? 1 : -1;
      const s = pieces.add(centre.x - n.z * u + n.x * .08 * side, y, centre.z + n.x * u + n.z * .08 * side, R() * 6.3, .04 + R() * .11, .008, .03 + R() * .08, .05, shard.setHex(R() < .5 ? 0xb8d4dc : 0xdcebef), n.x * side * (.3 + R()), R() * .8, n.z * side * (.3 + R()));
      if (s) s.life = 40 + R() * 40; }
  }

  // ---- the small stuff: dice and crumbs (one draw for all of them), the crunch underfoot, the fright
  const DICE = [0xbfd8df, 0xd9eaee, 0xa9c6cf].map(c => new THREE.Color(c));
  let chips = null, nextLain = 0, stepX = 0, stepZ = 0, walked = 0; const lain = new Float32Array(32 * 2).fill(1e9);      // where glass lies: x, z of the last 32 panes
  // tone and weight by kind: thick glass rings lower, a small house pane higher
  const RATE = { tempered: 1.15, laminated: .85, common: 1.05 };
  function scatter(o, away) {
    chips ||= new SmallDebris(ctx, [80, 180, 300]);
    const k = ctx.quality === 0 ? .5 : 1, dice = o.kind === 'tempered', count = Math.round(Math.min(dice ? 90 : 24, o.w * o.h * (dice ? 40 : 8)) * k), n = away || o.n;
    for (let i = 0; i < count; i++) {
      const u = (R() - .5) * o.w, y = Math.max(.1, o.centre.y + (R() - .5) * o.h), side = away ? 1 : R() < .7 ? 1 : -1;
      chips.add(o.centre.x + n.z * u + n.x * .06 * side, y, o.centre.z - n.x * u + n.z * .06 * side, n.x * side * (.2 + R()) + (R() - .5) * .6, R() * .7, n.z * side * (.2 + R()) + (R() - .5) * .6, dice ? .018 + R() * .016 : .025 + R() * .04, DICE[i % 3], null, 25 + R() * 30);
    }
    lain[nextLain * 2] = o.centre.x + o.n.x * .6; lain[nextLain * 2 + 1] = o.centre.z + o.n.z * .6; nextLain = (nextLain + 1) % 32;
  }
  function sound(o, broke) {
    const size = Math.min(1, .5 + o.w * o.h / 6), x = o.centre.x, z = o.centre.z;
    if (broke) { ctx.audio?.play?.('glass', size, { x, z }); ctx.audio?.prop?.('glass', x, z, { gain: size, rate: RATE[o.kind] }); ctx.people?.panic?.(x, z, 8, 2); }
    else ctx.audio?.prop?.('hitGlass', x, z, { gain: .9, rate: RATE[o.kind] * 1.1 });
  }
  // glass crunches under one's feet; looked at once a step
  function crunch() {
    const P = ctx.player; if (!P || ctx.driver || ctx.mode !== 'walk') return;
    walked += Math.min(2, Math.hypot(P.x - stepX, P.z - stepZ)); stepX = P.x; stepZ = P.z;
    if (walked < .7 || (P.lift || 0) > .1) return; walked = 0;
    for (let i = 0; i < 64; i += 2) if (Math.abs(lain[i] - P.x) < 1 && Math.abs(lain[i + 1] - P.z) < 1) { ctx.audio?.prop?.('hitGlass', P.x, P.z, { gain: .22, rate: 1.5 + R() * .3 }); return; }
  }

  // ---- a painted window: its rectangle, from the same numbers the shader of the facade paints it with (lib/facade.js)
  function painted({ mesh, a, b, c, u, v }, eye = ctx.camera.position) {
    const g = mesh.geometry, P = g.attributes.position, U = g.attributes.aUv, I = g.attributes.aInfo, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), q = [a, b, c].map(i => [U.getX(i), U.getY(i)]);
    const x = q[0][0] * (1 - u - v) + q[1][0] * u + q[2][0] * v, y = q[0][1] * (1 - u - v) + q[1][1] * u + q[2][1] * v;
    const kind = Math.floor(I.getY(a) + .5), w = I.getW(a), d1 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], d2 = [q[2][0] - q[0][0], q[2][1] - q[0][1]], det = d1[0] * d2[1] - d2[0] * d1[1];
    const e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]), n = e1.clone().cross(e2).normalize();
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    let corner, upper = false;
    const bay = kind === 9 ? 0 : Math.floor(x), seed = Math.round(I.getZ(a) * 1000) / 1000, shop = w > .9 && Math.abs(det) > 1e-7 ? shopWindow(kind, seed, w, bay) : null;
    if (shop) {
      const du = e1.clone().multiplyScalar(d2[1]).addScaledVector(e2, -d1[1]).divideScalar(det), dv = e2.clone().multiplyScalar(d1[0]).addScaledVector(e1, -d2[0]).divideScalar(det);
      const mid = bay + .5, hw = shop.hw / w, lo = shop.lo, hi = shop.hi;
      corner = (i, j) => p[0].clone().addScaledVector(du, mid + hw * i - q[0][0]).addScaledVector(dv, (j < 0 ? lo : hi) - q[0][1]);
    } else {      // glass of some other make: a piece the size of a fist and a bit more, round the blow
      const at_ = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(n.z, 0, -n.x).normalize();
      corner = (i, j) => at_.clone().addScaledVector(side, i * .45).setY(at_.y + j * .45); upper = true;
    }
    return pane([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], n, { painted: true, upper, ground: G ? G.getX(a) : null });
  }
  // a pane as lib/glass.js wants it, the corners in order: bottom left, bottom right, top right, top left, seen from n
  function pane(four, n, more) {
    const right = new THREE.Vector3(n.z, 0, -n.x); if (four[1].clone().sub(four[0]).dot(right) < 0) { [four[0], four[1]] = [four[1], four[0]]; [four[2], four[3]] = [four[3], four[2]]; }
    return { four, n, centre: four[0].clone().add(four[2]).multiplyScalar(.5), w: four[0].distanceTo(four[1]), h: four[0].distanceTo(four[3]), ...more };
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
  function real({ mesh, a, b, c }, eye = ctx.camera.position) {
    let own = copies.get(mesh); const g = mesh.geometry, whole = own && own.cut === g ? own.whole : g, P = whole.attributes.position, W = whole.index?.array;
    const q = pieced.get(whole) || pieces_(whole), tris = q.tris.get(q.of(a)), box = new THREE.Box3(); if (!tris) return null;
    for (const t of tris) for (let i = 0; i < 3; i++) box.expandByPoint(at(P, W ? W[t + i] : t + i).applyMatrix4(mesh.matrixWorld));
    const size = box.getSize(new THREE.Vector3()); if (Math.max(size.x, size.y, size.z) > 5) return null;      // not one pane: left alone
    const gone = I_ => tris.every(t => I_[t + 1] === I_[t] && I_[t + 2] === I_[t]);
    if (own && own.cut === g && gone(own.cut.index.array)) return null;
    // the rectangle of the pane: upright, facing whoever struck
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])); n.y = 0;
    if (n.lengthSq() < 1e-12) n.set(0, 0, 1); n.normalize(); if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    const centre = box.getCenter(new THREE.Vector3()), side = new THREE.Vector3(n.z, 0, -n.x), corner = new THREE.Vector3(); let lo = 0, hi = 0;
    for (const t of tris) for (let i = 0; i < 3; i++) { const u = corner.fromBufferAttribute(P, W ? W[t + i] : t + i).applyMatrix4(mesh.matrixWorld).sub(centre).dot(side); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    const q4 = (u, y) => centre.clone().addScaledVector(side, u).setY(y), G = whole.attributes.aGround;
    return pane([q4(lo, box.min.y), q4(hi, box.min.y), q4(hi, box.max.y), q4(lo, box.max.y)], n, { ground: G ? G.getX(a) : null, apply: () => cut_(mesh, tris) });
  }
  function cut_(mesh, tris) {
    const g = mesh.geometry; let own = copies.get(mesh);
    // the geometry may be shared: the first pane to go makes the copy, the others cut that same copy
    if (!own || own.cut !== g) { own = { whole: g, cut: ownIndex(g), left: 0 }; copies.set(mesh, own); mesh.geometry = own.cut; }
    const cut = own.cut, I = cut.index, first = I.array[tris[0]], was = [];
    for (const t of tris) { was.push(t, I.array[t], I.array[t + 1], I.array[t + 2]); I.array[t] = I.array[t + 1] = I.array[t + 2] = first; }
    I.needsUpdate = true; own.left++;
    return () => {
      for (let k = 0; k < was.length; k += 4) I.array.set(was.slice(k + 1, k + 4), was[k]);
      I.needsUpdate = true;
      if (--own.left <= 0) { if (mesh.geometry === cut) mesh.geometry = own.whole; cut.dispose(); copies.delete(mesh); }
      mesh.dispatchEvent({ type: 'towergeometrychanged' }); };
  }

  // ---- glass that is part of a wall or a guard rail (the stations): it cracks and breaks where struck, and what it closes stays closed
  function patch({ mesh, a, b, c, u, v }, eye = ctx.camera.position) {
    const g = mesh.geometry, P = g.attributes.position, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    const centre = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(n.z, 0, -n.x).normalize();
    const corner = (i, j) => centre.clone().addScaledVector(side, i * .45).setY(centre.y + j * .45);
    return pane([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], n, { painted: true, ground: G ? G.getX(a) : null });
  }

  // takes a pane's record away: its drawing goes and the pane comes back
  function drop(o) { if (o.drawn) overlay.remove(o.drawn); o.back?.(); if (o.walls) for (const w of o.walls) w.off = false; }
  (ctx.menders ||= []).push(far => { if (!done.length || !done.every(o => far(o.centre.x, o.centre.z))) return; for (const o of done.reverse()) drop(o); done.length = 0; });
  // the one material of cracks and teeth and its picture, warmed in the background
  prewarmLater(ctx, () => {
    overlay.material ||= glassMaterial();
    const g = new THREE.PlaneGeometry(.3, .3); g.setAttribute('aGround', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
    return new THREE.Mesh(g, overlay.material);
  }, 5600);

  // a painted house front: the city's own, or a hand-made palace that wears the same shader under a material of its own
  const isFront = t => { const m = t.mesh.material, A = t.mesh.geometry.attributes; return m === ctx.facade || !!(A.aInfo && A.aUv && m && !m.transparent && t.mesh.parent?.name !== 'breach'); };
  const isKit = t => { const m = t.mesh.material, I = t.mesh.geometry.attributes.aInfo; return !!(m?.userData?.kitGlass && I && Math.round(I.getY(t.a)) === m.userData.kitGlass); };
  // where the triangle was struck, when the blow did not say
  function struckAt(hit, t) {
    if (hit.x != null && hit.y != null && hit.z != null) return [hit.x, hit.y, hit.z];
    const P = t.mesh.geometry.attributes.position, u = t.u ?? 0, v = t.v ?? 0;
    const p = at(P, t.a).multiplyScalar(1 - u - v).addScaledVector(at(P, t.b), u).addScaledVector(at(P, t.c), v).applyMatrix4(t.mesh.matrixWorld);
    return [p.x, p.y, p.z];
  }
  // A real pane that has gone is a way through: the collision walls lying on it go too, but only where nothing else is
  // drawn any more at the knee, the hip and the head (a sill, a frame or the pane next to it keeps its wall)
  const HEIGHTS = [.35, 1.1, 1.7], ALONG = [.2, .5, .8];
  function openWay(d) {
    const opened = [], { centre: c, n, w } = d, sx = n.z, sz = -n.x;
    for (const wall of ctx.geo.walls?.near?.(c.x, c.z, w / 2 + .5) || []) {
      if (wall.off) continue;
      const [ax, az] = wall.a, [bx, bz] = wall.b, off = (x, z) => Math.abs((x - c.x) * n.x + (z - c.z) * n.z), along = (x, z) => Math.abs((x - c.x) * sx + (z - c.z) * sz);
      if (off(ax, az) > .25 || off(bx, bz) > .25 || along(ax, az) > w / 2 + .15 || along(bx, bz) > w / 2 + .15) continue;      // not wholly on this pane
      const floor = ctx.geo.floor?.((ax + bx) / 2, (az + bz) / 2, c.y) ?? 0, rays = [];
      if (c.y + d.h / 2 < floor + 1 || c.y - d.h / 2 > floor + 1.7) continue;      // glass of another level, or well overhead
      for (const k of ALONG) for (const h of HEIGHTS) rays.push([ax + (bx - ax) * k + n.x * .4, floor + h, az + (bz - az) * k + n.z * .4, -n.x, -n.z]);
      if (drawnAcross(ctx, rays, .8)) continue;
      wall.off = true; opened.push(wall);
    }
    return opened;
  }

  // At a run one goes through: glass met head on while sprinting gives way
  let px = 0, pz = 0, pace = 0, hx = 0, hz = 0, since = 0;
  function charge(dt) {
    const P = ctx.player; if (!P || ctx.driver || ctx.mode !== 'walk' || !dt) return;
    const mx = P.x - px, mz = P.z - pz, l = Math.hypot(mx, mz); px = P.x; pz = P.z;
    if (l > 2) { pace = 0; return; }      // set down somewhere else
    if (l > .02) { hx = mx / l; hz = mz / l; }
    pace = Math.max(P.speed || 0, pace - dt * 14);      // (the wall itself stops one a frame before)
    if (pace < RUN || (since -= dt) > 0) return;
    const x = P.x + hx * .45, z = P.z + hz * .45; let wall = false;
    for (const q of ctx.geo.walls?.near?.(x, z, .3) || []) {
      if (q.off) continue; const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], u = Math.max(0, Math.min(1, ((x - q.a[0]) * ex + (z - q.a[1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - q.a[0] - ex * u, z - q.a[1] - ez * u) < .35) { wall = true; break; }
    }
    if (!wall) return;
    since = .25;
    const hit = glassAlong(ctx, P.x, (P.floor || 0) + 1.1, P.z, hx, 0, hz, .9); if (hit) blow(hit, 3);
  }

  // the one way a pane goes, whatever strikes it: `power` in blows of a fist. Returns { broke, centre, n, w, h }, or null
  // when there is no pane there or it is gone already
  function strike(hit, power = 1, eye, apart = .5) {
    const t = hit.tri, m = t.mesh.material, kit = isKit(t), sheet = kit || m?.userData?.decal;
    const d = sheet ? patch(t, eye) : isFront(t) ? painted(t, eye) : m?.transparent ? real(t, eye) : null; if (!d) return null;
    const spot = new THREE.Vector3(...struckAt(hit, t));
    // (on the sheets of the stations one square piece from another; elsewhere a pane is one, wherever it is struck)
    let o = done.find(q => q.centre.distanceTo(d.centre) < (sheet ? apart : .5));
    if (o?.broken) return null;
    if (!o) { o = { centre: d.centre, n: d.n, w: d.w, h: d.h, stage: 0, broken: false, drawn: null, back: null }; if (sheet || isFront(t)) { o.mesh = t.mesh; o.at = spot.toArray(); } done.push(o); }      // what is laid over a wall goes with the wall
    const kind = kindOf(d), K = KINDS[kind]; o.stage += power;
    const drawn = { four: d.four, n: d.n, hit: spot, stage: o.stage, broken: o.stage >= K.hits, dark: !!d.painted, teeth: K.teeth, ground: d.ground, mask: t.mesh.layers.mask, seed: 1 + Math.floor(Math.abs(d.centre.x * 31 + d.centre.z * 17 + d.centre.y * 7)) % 9973 };
    if (o.drawn) overlay.remove(o.drawn);
    o.drawn = overlay.add(drawn);
    if (drawn.broken) { o.broken = true; o.back = d.apply?.() || null; if (d.apply) o.walls = openWay(d); ctx.bus?.emit('glass', { x: d.centre.x, y: d.centre.y, z: d.centre.z }); ctx.shadowsDirty = true; }
    if (done.length > KEPT) { const i = done.findIndex(q => q.mesh && q !== o); if (i >= 0) drop(done.splice(i, 1)[0]); }      // the oldest painted one is made good
    return { broke: drawn.broken, kind, centre: d.centre, n: d.n, w: d.w, h: d.h };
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
    if (t.mesh.parent?.name === 'breach' || !(isKit(t) || m?.userData?.decal || isFront(t) || m?.transparent)) return;
    s.seen.push([hit.x, hit.y, hit.z]); s.taken++; queue.push({ s, hit: { ...hit, tri: { ...t } } });
  }
  // the pane whose turn it is: gone already (the wall was opened meanwhile, or another blow had it) costs nothing
  function breakNext() {
    const { s, hit } = queue.shift(), t = hit.tri;
    if (s.broke >= PER_BLAST || !t.mesh.parent || registeredOpeningAt(t.mesh, hit.x, hit.y, hit.z)) return false;
    const P = t.mesh.geometry.attributes.position, a = at(P, t.a), b = at(P, t.b), c = at(P, t.c);
    if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-10) return false;
    const o = strike(hit, 3, new THREE.Vector3(s.x, s.y, s.z), 1.2); if (!o?.broke) return false;
    s.broke++; const away = o.n.clone().negate();      // away from the blast
    if (o.kind !== 'tempered') shards(o.centre, o.w, o.h, away, SHARDS);
    scatter(o, away);
    if (!s.sounds || s.sounds < 3) { s.sounds = (s.sounds || 0) + 1; sound(o, true); }
    return true;
  }
  // cracks or a hollow over a wall that has since been opened would hang in the air: one looked at each frame
  let looked = 0;
  function loose() {
    if (!done.length) return;
    const i = looked++ % done.length, o = done[i]; if (!o.mesh) return;
    if (!o.mesh.parent || registeredOpeningAt(o.mesh, ...o.at)) { drop(o); done.splice(i, 1); }
  }
  function step(dt) {
    loose(); charge(dt); crunch(); chips?.update(dt);
    for (let i = 0, broke = 0; queue.length && broke < PER_FRAME && i < 4; i++) if (breakNext()) broke++;
    const s = scans[0]; if (s) {
      if (s.wait > 0) s.wait -= dt;      // the walls the blast opens are down by then
      else { const t0 = performance.now(); do if (s.it.next().done) { scans.shift(); break; } while (performance.now() - t0 < BUDGET); }
    }
    overlay.flush();
  }

  // by fist or anything else that strikes: cracks first, then it gives way
  function blow(hit, power) {
    const o = strike(hit, power); if (!o) return false;
    if (o.broke) { if (o.kind !== 'tempered') shards(o.centre, o.w, o.h, o.n, 18); scatter(o); }      // (tempered glass leaves nothing big)
    sound(o, o.broke);
    overlay.flush(); return true;
  }

  return ctx.panes = ctx.glass = {
    get count() { let n = 0; for (const o of done) if (o.broken) n++; return n; },
    get cracked() { let n = 0; for (const o of done) if (!o.broken) n++; return n; },
    get pending() { return scans.length + queue.length; },
    blast,
    // glass that another system owns has just gone (a shelter's): what falls and what is heard, in the one way
    burst(x, y, z, nx, nz, w, h, kind = 'tempered') { const o = { centre: new THREE.Vector3(x, y, z), n: new THREE.Vector3(nx, 0, nz).normalize(), w, h, kind }; scatter(o); sound(o, true); ctx.bus?.emit('glass', { x, y, z }); },
    // something that flies along a line (a bullet, a thrown thing): the glass it meets first breaks as by a fist
    along(x, y, z, dx, dy, dz, reach, power = 1) { const hit = glassAlong(ctx, x, y, z, dx, dy, dz, reach); return !!hit && this.punch(hit, power); },
    // hit: what punchSurface found (lib/punch-hit.js)
    punch(hit, power = 1) {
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
      return blow(hit, power);
    },
    update(dt) { step(dt); pieces?.update(dt); looks.update(dt); },
  };
}
