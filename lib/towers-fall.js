// One tower coming down. It groans and sheds dust, then the part above the break tips about the edge of its stump as one
// (an inverted pendulum, so the taller the slower), breaks at its joints into rigid bodies (lib/physics.js) that fall on
// their own, and each of those bursts into masonry where it strikes. The blows on whatever is below are dealt one a frame.
import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { cuttable, cutMeshSteps, collectCuttable, cutRim } from './towers-cut.js';
import { removeHole } from './holes.js';
import { Dust, Heap, Rubble, Masonry, BRICKS, inset, rumble } from './towers-fx.js';
import { edge } from './towers-list.js';
import { inPoly } from './geo.js';
import { towerCrush } from './towers-crush.js';
import { damageVehicle } from './vehicle-damage.js';
import { prewarm, deferBoot } from './prewarm.js';
import { towerRecutQueue } from './tower-recut-queue.js';

const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, WARN = 3.2, Y = new THREE.Vector3(0, 1, 0);
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const _box = new THREE.Box3();
function meshBoundsOf(o) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); o.updateWorldMatrix(true, false); return _box.copy(g.boundingBox).applyMatrix4(o.matrixWorld); }

export function towerFall(ctx) {
  const dust = new Dust(ctx), heap = new Heap(ctx);
  // below a lump in flight: the roof of a house (or what is left of it), the ground and its heaps; NaN against a taller wall.
  // Thousands ask at once: the answer is kept for each half metre, until a roof gives way
  const seen = new Map();
  const surface = (x, z, y) => {
    const key = Math.floor(x * 2) * 131072 + Math.floor(z * 2); let e = seen.get(key);
    if (!e) {
      let roof = 0; const low = crusher.floorAt(x, z);
      if (low === undefined) for (const b of ctx.geo.solid.near(x, z)) if (b.h > 3 && b.h > roof && b.p && inPoly(x, z, b.p)) roof = b.h;
      seen.set(key, e = { low, roof, ground: ctx.geo.floor?.(x, z) || 0 });
    }
    if (e.low !== undefined) return e.low;
    return !e.roof ? e.ground : e.roof < y + 1.5 ? e.roof : NaN;
  };
  // big lumps on the ground are walked over
  const chunks = new Rubble(ctx, surface, s => { if (s.g < 1 && R() < .09) heap.mound(s.x, s.z, 1.1, .14, open, 0); });
  chunks.broke = s => { if (R() < .06) dust.add(s.x, s.y + .5, s.z, s.vx * .4, 1 + R(), s.vz * .4, 1.5 + R() * 2, 2, 3 + R() * 3, .7); };
  let pool = null;
  const bodies = () => { if (pool) return pool; pool = createPhysics(ctx, (x, z) => !!ctx.geo.inBuilding(x, z), 24); pool.life = 16; pool.onRest = b => { write(b); b.o.body = null; }; pool.onWake = b => { b.o.body = b; }; return pool; };
  const falls = [], done = [], events = [];
  let version = 0, clock = 0, eventAt = 0;
  const brickMat = Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { defines: { NO_BREACH: '' } });
  const crusher = towerCrush(ctx, brickMat);
  deferBoot(ctx, 5600, () => {
    const g = new Masonry(); g.brick(0, 0, 0, .1, .1, .1, 0, BRICKS[0]); const m = new THREE.Mesh(g.geometry(), brickMat);
    return Promise.allSettled([prewarm(ctx, m).finally(() => m.geometry.dispose()), prewarm(ctx, chunks.mesh)]);
  });
  const quality = () => [.4, .65, 1][ctx.quality] ?? 1;

  // what stands under a falling thing: the roof of a house, or the ground with its steps and heaps
  // (a footprint far taller than the thing is beside it, another tower, not under it)
  function under(x, z, own, y = 1e9) {
    const low = crusher.floorAt(x, z); if (low !== undefined) return low;
    for (const b of ctx.geo.solid.near(x, z)) if (!own.includes(b) && b.h > 3 && b.h < y + 6 && inPoly(x, z, b.p)) return b.h;
    return ctx.geo.floor?.(x, z) || 0;
  }
  const open = (x, z) => !ctx.geo.inBuilding(x, z);

  // ---- where it gives way: the height where the blows are thickest, and the side of the shaft they opened there
  function weakest(def, hits) {
    const share = (h, y) => (h.w || 1) * Math.exp(-(((h.y - y) / 3) ** 2));
    let at = hits[0].y, most = 0; for (const a of hits) { const s = hits.reduce((s, h) => s + share(h, a.y), 0); if (s > most) { most = s; at = a.y; } }
    let y = 0, x = 0, z = 0, sum = 0; for (const h of hits) { const k = share(h, at); sum += k; y += h.y * k; x += h.nx * k; z += h.nz * k; }
    // blows that cancel out all round: the rest of the damage decides, then the lean of the tower
    if (Math.hypot(x, z) < sum * .15) { for (const h of hits) { x += h.nx * .2; z += h.nz * .2; } if (def.lean) { x += def.lean[0] * sum * .2; z += def.lean[1] * sum * .2; } }
    return { y: clamp(y / sum, def.min, def.H - 3), x, z };
  }
  // towards the damaged side
  function direction(def, weak, length) {
    const a = Math.atan2(weak.z, weak.x); return [Math.cos(a), Math.sin(a)];
  }

  // bites: the holes of the blows (lib/towers-fx.js); they go with whatever their wall goes with
  function start(def, hits, bites = []) {
    const weak = weakest(def, hits), stump = weak.y, L = def.H - stump, dir = direction(def, weak, L); if (!dir) return null;
    const n = clamp(Math.round(L / clamp(def.width * 1.8, 7, 13)), 1, 7), seed = R() * 100;
    const jag = (i, x, z) => { const a = Math.atan2(z - def.z, x - def.x); return Math.sin(a * 3 + seed + i * 2.1) * .75 + Math.sin(a * 7 + seed * 1.7 + i) * .4 + Math.sin(a * 17 + i * 5) * .2; };
    const plan = { def, stump, n, lowest: stump - 1.6, lift: ctx.geo.height?.(def.x, def.z) ?? 0, low: (x, z) => stump + jag(0, x, z), bounds: (i, x, z) => stump + L * i / n + jag(i, x, z) };
    // those in reach of the break are no longer places in the air: they are taken out of the meshes themselves
    const baked = bites.filter(q => q.hole.y + q.hole.b * 1.2 > plan.lowest);
    plan.holes = baked.map(q => q.hole); for (const h of plan.holes) plan.lowest = Math.min(plan.lowest, h.low);
    const f = { def, plan, dir, baked, t: 0, phase: 'warn', theta: .01, omega: .012, results: [], segments: [], hit: new Set(), job: null, next: 0 };
    f.job = prepare(f); falls.push(f);
    rumble(ctx, def.x, def.z, 4.5, .8); ctx.audio?.play?.('rubble', 1, { x: def.x, z: def.z });
    return f;
  }

  // the meshes are cut a few at a time while the tower groans, and swapped all together when it starts to go
  function* prepare(f) {
    const { def, plan } = f, list = [];
    // Pre-order scene walk in slices (same order as scene.traverse), then each mesh cut in slices: every slice
    // respects the caller's frame budget, so a large tower mesh no longer stalls one frame.
    yield* collectCuttable(ctx.scene, ctx.camera, plan.lowest, def.box, list);
    for (const mesh of list) { yield; const from = mesh.geometry, r = yield* cutMeshSteps(mesh, plan, shown(mesh)); if (r) f.results.push({ mesh, from, ...r }); else mark(from).add(def.id); }      // (nothing of it there: no need to look again)
    yield* build(f);
  }
  const mark = g => (g.userData.towers ||= new Set());
  function swap(mesh, next) { const old = mesh.geometry, set = new Set(old.userData.towers); next.userData.towers = set; mesh.userData.whole ||= old; mesh.geometry = next; old.dispose(); return set; }

  // ---- the falling pieces and the broken top of the stump, made ready one a frame while it still stands
  function* build(f) {
    const { def, plan } = f, { stump, n } = plan;
    // the level the drawn walls stand at: the falling and broken parts must match it
    for (const r of f.results) for (const part of r.parts) { const a = part?.find(q => q.name === 'aGround'); if (a && a.data[0] > 0) { plan.lift = a.data[0] - 4096; break; } }
    const lift = 4096 + plan.lift, ground = g => g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lift), 1));
    const half = y => def.ring(y);
    const rims = f.baked.map(q => ({ q, material: q.mesh.material, parts: cutRim(q.mesh.geometry, plan) }));
    const rimPart = (p, lifted) => { const g = new THREE.BufferGeometry(); for (const k in p) g.setAttribute(k, new THREE.Float32BufferAttribute(p[k], 3)); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(p.position.length / 3).fill(lifted), 1)); return g; };
    // (what stays of each rim on the stump keeps its own level)
    f.rims = rims.map(r => ({ q: r.q, stump: r.parts[0] && rimPart(r.parts[0], r.q.mesh.geometry.attributes.aGround.array[0]) }));
    for (let i = 1; i <= n; i++) {
      const y0 = plan.bounds(i - 1, def.x, def.z - 5), Y0 = stump + (def.H - stump) * (i - 1) / n, Y1 = stump + (def.H - stump) * i / n, ym = (Y0 + Y1) / 2, ring = half(ym);
      const c = new THREE.Vector3(ring.reduce((s, p) => s + p[0] / ring.length, 0), ym, ring.reduce((s, p) => s + p[1] / ring.length, 0));
      const u = [ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]], v = [ring[2][0] - ring[1][0], ring[2][1] - ring[1][1]], yaw = Math.atan2(-u[1], u[0]);
      const group = new THREE.Group(); group.position.copy(c); group.quaternion.setFromAxisAngle(Y, yaw);
      const back = new THREE.Matrix4().makeRotationY(-yaw).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)), turn = new THREE.Matrix3().setFromMatrix4(back);
      let source = 0, roof = -1e9;      // how high the drawn walls of this piece really reach
      for (const r of f.results) {
        const part = r.parts[i - 1]; if (!part) continue; const g = new THREE.BufferGeometry();
        for (const a of part) { if (a.name === 'aAnchor' || a.name === 'aGround') continue; g.setAttribute(a.name, new THREE.BufferAttribute(new a.type(a.data), a.size, a.norm)); }
        g.getAttribute('position').applyMatrix4(back); const nor = g.getAttribute('normal'); if (nor) nor.applyNormalMatrix(turn);
        ground(g); source += g.attributes.position.count; const pos = part.find(a => a.name === 'position').data; for (let k = 1; k < pos.length; k += 3) if (pos[k] > roof) roof = pos[k]; const m = new THREE.Mesh(g, r.mesh.material); group.add(m);
        yield;
      }
      for (const r of rims) if (r.parts[i]) { const g = rimPart(r.parts[i], lift); g.applyMatrix4(back); group.add(new THREE.Mesh(g, r.material)); }
      yield;
      // inner walls and broken ends
      const shell = new Masonry(), wall = Math.min(.9, def.width * .13);
      const Y2 = i === n && source >= 60 ? Math.min(Y1, roof) - 1.8 : Y1 - .5;
      if (Y2 > Y0 + 1) shell.tube(inset(half(Y0), wall), inset(half(Y2), wall), Y0 + .5, Y2, BRICKS[2]);
      if (source < 60) shell.tube(inset(half(Y0), .05), inset(half(Y1), .05), Y0, Y1, BRICKS[1]);      // nothing of it was drawn from here
      shell.crown(half(Y0), (x, z) => plan.bounds(i - 1, x, z) + .1, wall + .3, -1);
      if (i < n) shell.crown(half(Y1), (x, z) => plan.bounds(i, x, z) - .1, wall + .3, 1);
      const g = shell.geometry(); g.applyMatrix4(back); ground(g); group.add(new THREE.Mesh(g, brickMat));
      group.traverse(m => { m.userData.loose = true; m.frustumCulled = false; if (m.isMesh) { m.receiveShadow = true; m.layers.enableAll(); } });
      yield; yield;
      f.segments.push({ i, group, c, yaw, home: group.quaternion.clone(), hx: Math.hypot(...u) / 2, hy: (Y1 - Y0) / 2, hz: Math.hypot(...v) / 2, body: null, x: c.x, z: c.z, y: Y0, age: 0 });
      yield;
    }
    // the stump: broken top and the rubble that fills it, and what stops things there
    const top = new Masonry(), wall = Math.min(1.1, def.width * .16), r = half(stump);
    top.crown(r, (x, z) => plan.low(x, z) - .15, wall + .35, 1);
    top.tube(inset(r, wall), inset(r, wall), Math.max(0, stump - 3.5), stump - .4, BRICKS[2]);
    { const rr = inset(r, wall); for (let k = 0; k < 150 * quality(); k++) { const i = R() * 4 | 0, a = rr[i % rr.length], b = rr[(i + 1) % rr.length], p = R(), q = Math.sqrt(R()), x = def.x + (a[0] + (b[0] - a[0]) * p - def.x) * q, z = def.z + (a[1] + (b[1] - a[1]) * p - def.z) * q; top.brick(x, Math.max(.2, stump - 1.9) + R() * .7 + (1 - q) * .5, z, .5 + R() * .9, .3 + R() * .4, .4 + R() * .7, R() * 6.28, BRICKS[R() * BRICKS.length | 0], 1.1); } }
    const tg = top.geometry(); ground(tg); const stumpMesh = new THREE.Mesh(tg, brickMat); stumpMesh.userData.loose = true; stumpMesh.receiveShadow = true; stumpMesh.layers.enableAll(); f.stumpMesh = stumpMesh;
    f.results.forEach(r => { r.parts = null; });
  }

  // ---- a tower met by another one falling: a solid thing to it, for as long as it stands
  function solid(f, def) {
    if (f?.solid || !ctx.physics) return f?.solid;
    const pts = []; for (const y of [Math.min(8, def.H / 3), def.H]) for (const p of def.ring(y)) pts.push(p[0], y, p[1]);
    const c = ctx.physics.hull(new Float32Array(pts)); if (f) f.solid = c; return c;
  }
  function unsolid(f) { if (f.solid) ctx.physics.world.removeCollider(f.solid, false); f.solid = null; }
  // the falling one comes off it: the pieces that met it are thrown back, the others are left to the physics
  function bounce(f, at) {
    if (f.phase === 'hinge') release(f);
    for (const s of f.segments) {
      const b = s.body; if (s.gone || !b?.rb) continue;
      const near = Math.hypot(b.px - at.x, b.py - at.y, b.pz - at.z) < s.hy + 5;
      const v = b.rb.linvel(), along = v.x * f.dir[0] + v.z * f.dir[1], k = along > 0 ? (near ? 1.6 : 1.25) * along : 0;
      b.rb.setLinvel({ x: v.x - f.dir[0] * k, y: v.y, z: v.z - f.dir[1] * k }, true); s.age = -.45;      // (it has time to be seen rebounding before it bursts)
    }
    ctx.audio?.play?.('boom', 1, { x: at.x, z: at.z }); ctx.audio?.play?.('rubble', 1, { x: at.x, z: at.z }); rumble(ctx, at.x, at.z, 4, 1);
    for (let i = 0; i < 30 * quality(); i++) { dust.add(at.x + (R() - .5) * 3, at.y + (R() - .5) * 3, at.z + (R() - .5) * 3, (R() - .5) * 6, R() * 2, (R() - .5) * 6, 2 + R() * 2, 2, 4 + R() * 3, .8); chunks.add(at.x, at.y + (R() - .5) * 2, at.z, R() * 6.28, .26, .11, .14, 8, BRICKS[R() * BRICKS.length | 0], (R() - .5) * 9 - f.dir[0] * 4, R() * 4, (R() - .5) * 9 - f.dir[1] * 4); }
  }

  // ---- the moment it lets go
  function detach(f) {
    const { def, plan } = f, { stump, n } = plan, half = y => def.ring(y);
    for (const r of f.results) if (r.mesh.geometry === r.from) swap(r.mesh, r.geometry).add(def.id);
    plan.tall = def.parts.map(q => q.h); done.push(plan); version++; recuts.scan(); for (const q of def.parts) q.h = Math.min(q.h, stump);      // (the walls of the map stop what flies no higher than this)
    unsolid(f);
    for (const s of f.segments) ctx.scene.add(s.group);
    ctx.scene.add(f.stumpMesh);
    for (const { q, stump: left } of f.rims) { removeHole(q.hole); q.baked = true; q.mesh.geometry.dispose(); if (left) q.mesh.geometry = left; else ctx.scene.remove(q.mesh); }
    const pts = []; for (const y of [0, Math.max(.8, stump - 3)]) for (const p of half(y)) pts.push(p[0], y, p[1]); f.hull = ctx.physics?.hull(new Float32Array(pts));
    // whatever hung on it
    for (let y = stump + 2; y < def.H; y += 7) { const rr = half(y), cx = (rr[0][0] + rr[2][0]) / 2, cz = (rr[0][1] + rr[2][1]) / 2; ctx.lights?.blast?.(cx, y, cz, 6); ctx.balconies?.hit(cx, y, cz, 5); }
    const gone = (x, y, z) => y > stump - 1 && edge(def.ring(Math.min(y, def.H)), x, z).d < 2.5;
    for (const m of (ctx.cavities || []).slice()) if (gone(m.position.x, m.geometry.boundingSphere?.center.y ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere.center.y), m.position.z)) { ctx.scene.remove(m); m.geometry.dispose(); ctx.cavities.splice(ctx.cavities.indexOf(m), 1); }
    ctx.fire?.unscar?.(gone);
    // the edge it turns on
    let far = 0; for (const p of half(stump)) far = Math.max(far, (p[0] - def.x) * f.dir[0] + (p[1] - def.z) * f.dir[1]);
    f.pivot = new THREE.Vector3(def.x + f.dir[0] * far, stump, def.z + f.dir[1] * far);
    f.axis = new THREE.Vector3(f.dir[1], 0, -f.dir[0]);
    f.results = null; f.phase = 'hinge'; ctx.shadowsDirty = true;
    rumble(ctx, def.x, def.z, 6, 1); ctx.audio?.play?.('rubble', 1, { x: def.x, z: def.z });
    jets(f, stump, 26, 1.6);
  }
  function jets(f, y, n, k = 1) {
    const r = f.def.ring(y);
    for (let i = 0; i < n * quality(); i++) { const a = r[i % r.length], b = r[(i + 1) % r.length], u = R(), x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, ox = x - f.def.x, oz = z - f.def.z, l = Math.hypot(ox, oz) || 1, s = (1 + R() * 3) * k; dust.add(x, y + (R() - .5) * 1.5, z, ox / l * s, (R() - .3) * 1.2, oz / l * s, (.8 + R() * 1.4) * k, 1.5 * k, 2.5 + R() * 2.5, .75); }
  }
  function brickDrop(f, y, n, speed = 1) {
    const r = f.def.ring(y);
    for (let i = 0; i < n * quality(); i++) { const a = r[R() * r.length | 0], x = a[0] + (R() - .5) * 2, z = a[1] + (R() - .5) * 2, ox = x - f.def.x, oz = z - f.def.z, l = Math.hypot(ox, oz) || 1; chunks.add(x + ox / l * .6, y + (R() - .5) * 2, z + oz / l * .6, R() * 6.28, .26, .11, .14, 8, BRICKS[R() * BRICKS.length | 0], ox / l * speed * (1 + R() * 2), R() * 1.5, oz / l * speed * (1 + R() * 2)); }
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3();
  function hinge(f, dt) {
    const L = f.def.H - f.plan.stump, n = Math.ceil(dt / .02);
    for (let i = 0; i < n; i++) { f.omega += 1.5 * 9.81 / L * Math.sin(f.theta) * dt / n; f.theta += f.omega * dt / n; }
    Q.setFromAxisAngle(f.axis, f.theta); const shake = Math.max(0, .12 - f.theta * .4);
    for (const s of f.segments) { s.group.position.copy(s.c).sub(f.pivot).applyQuaternion(Q).add(f.pivot); s.group.position.x += (R() - .5) * shake; s.group.position.z += (R() - .5) * shake; s.group.quaternion.copy(Q).multiply(s.home); }
    if ((f.next -= dt) < 0) { f.next = .12; jets(f, f.plan.stump, 4, 1); brickDrop(f, f.plan.stump, 4, 1.5); if (R() < .4) brickDrop(f, f.plan.stump + R() * L, 3, .5); if (R() < .15) ctx.audio?.play?.('rubble', .6, { x: f.def.x, z: f.def.z }); }
    // one body all the way down: it parts only when it strikes (a short top just drops off the edge)
    if (f.theta > (L < 14 ? .75 : 1.45) || struckBy(f)) release(f);
  }
  function struckBy(f) {
    if (f.theta < .2) return false; const L = f.def.H - f.plan.stump;
    for (const s of f.segments) for (const dy of [-s.hy, s.hy]) for (const dx of [-s.hx, 0, s.hx]) for (const dz of [-s.hz, 0, s.hz]) {
      P.set(dx, dy, dz).applyQuaternion(s.group.quaternion).add(s.group.position);
      if (s.c.y + dy - f.plan.stump > L * .35 && P.y < under(P.x, P.z, f.def.parts, P.y) + .3) return true;
    }
    return false;
  }
  function release(f) {
    const pool = bodies(), k = f.axis;
    for (const s of f.segments) {
      const at = s.group.position, q = s.group.quaternion, lag = 1 + (R() - .5) * .08, w = f.omega * lag;
      V.copy(k).multiplyScalar(f.omega).cross(P.copy(at).sub(f.pivot)).multiplyScalar(lag);
      M.compose(at, q, P.set(1, 1, 1));
      const box = { min: { x: -s.hx + .2, y: -s.hy + .25, z: -s.hz + .2 }, max: { x: s.hx - .2, y: s.hy - .25, z: s.hz - .2 } };
      s.body = pool.add(s.obj = { m: M.elements.slice(), q: [q.x, q.y, q.z, q.w], seg: s }, box, 40000, V.x + (R() - .5), V.y, V.z + (R() - .5), k.x * w + (R() - .5) * .12, (R() - .5) * .14, k.z * w + (R() - .5) * .12, { restitution: .04, friction: .9, damping: .06, calm: .8 });
      s.group.matrixAutoUpdate = false; s.age = .36; write(s.body);      // (what already touches may burst at once)
    }
    f.phase = 'free'; f.t = 0;
    jets(f, f.plan.stump + 1, 20, 1.4); ctx.audio?.play?.('rubble', 1, { x: f.def.x, z: f.def.z });
  }
  function write(b) { const s = b.o.seg; if (!s?.group.parent) return; pool.matrix(b, s.group.matrix.elements, 0); s.group.matrixWorldNeedsUpdate = true; s.x = b.px; s.y = b.py; s.z = b.pz; s.pose = { px: b.px, py: b.py, pz: b.pz, r: b.r.slice(), hx: b.hx, hy: b.hy, hz: b.hz, vx: 0, vy: 0, vz: 0, q: b.q.slice() }; }

  // a segment that struck something hard: it is masonry, it bursts. The lumps take its place, its bulk and the way it was going
  const SQ = new THREE.Quaternion(), FQ = new THREE.Quaternion(), H = Math.PI / 2;
  const FACES = [[1, 0, new THREE.Euler(0, 0, -H)], [-1, 0, new THREE.Euler(0, 0, H)], [0, 1, new THREE.Euler(H, 0, 0)], [0, -1, new THREE.Euler(-H, 0, 0)]];
  function burst(f, s, b) {
    const r = b.r, q = quality(), own = f.def.parts, w = Math.max(s.hx, s.hz), pv = b.pv, fast = pv && Math.hypot(pv.x, pv.y, pv.z) > Math.hypot(b.vx, b.vy, b.vz);
    const vx = fast ? pv.x : b.vx, vy = fast ? pv.y : b.vy, vz = fast ? pv.z : b.vz, om = b.rb?.angvel() || { x: 0, y: 0, z: 0 }, speed = Math.hypot(vx, vy, vz);
    SQ.set(b.q[0], b.q[1], b.q[2], b.q[3]);
    // (x, y, z) in the frame of the segment -> one lump there, going as that point was going
    const lump = (x, y, z, sx, sy, sz, turn) => {
      const rx = r[0] * x + r[1] * y + r[2] * z, ry = r[3] * x + r[4] * y + r[5] * z, rz = r[6] * x + r[7] * y + r[8] * z;
      chunks.add(b.px + rx, b.py + ry, b.pz + rz, 0, sx, sy, sz, 0, BRICKS[R() * BRICKS.length | 0],
        vx * .75 + (om.y * rz - om.z * ry) * .75 + (R() - .5) * (6 + speed * .3), vy * .55 + (om.z * rx - om.x * rz) * .55 + R() * (3 + speed * .12), vz * .75 + (om.x * ry - om.y * rx) * .75 + (R() - .5) * (6 + speed * .3), turn);
    };
    const cell = 1.05 / Math.sqrt(q), wall = Math.min(.9, f.def.width * .13), ny = Math.max(1, Math.round(s.hy * 2 / cell)), ch = s.hy * 2 / ny;
    for (const [fx, fz, turn] of FACES) {      // its four walls, in slabs
      const along = fx ? s.hz : s.hx, nu = Math.max(1, Math.round(along * 2 / cell)), cu = along * 2 / nu; FQ.setFromEuler(turn).premultiply(SQ);
      for (let i = 0; i < nu; i++) for (let j = 0; j < ny; j++) { const u = -along + cu * (i + .5), a = cu * (.7 + R() * .4), h = ch * (.65 + R() * .45), t = wall * (.45 + R() * .4);
        lump(fx ? fx * (s.hx - wall / 2) : u, -s.hy + ch * (j + .5), fx ? u : fz * (s.hz - wall / 2), fx ? h : a, t, fx ? a : h, FQ); }
    }
    for (let k = 0; k < 110 * q; k++) { const e = .18 + R() * R() * .45; lump((R() - .5) * 2 * s.hx, (R() - .5) * 2 * s.hy, (R() - .5) * 2 * s.hz, e * 1.3, e * .6, e); }
    const n = Math.max(2, Math.round(s.hy * 2 / 2.6));
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n * s.hy * 2 - s.hy, x = b.px + r[1] * t, y = b.py + r[4] * t, z = b.pz + r[7] * t, g = under(x, z, own, y);
      for (let k = 0; k < 6 * q; k++) { const a = R() * 6.28, out = 1.5 + R() * 6; dust.add(x + Math.cos(a) * w, Math.max(g, y - w) + .6 + R() * 2, z + Math.sin(a) * w, Math.cos(a) * out + vx * .15, R() * 1.6, Math.sin(a) * out + vz * .15, 2.5 + R() * 3, 3 + R() * 2, 5 + R() * 6, .85, R() < .5 ? 0xb9a48e : 0xa88b74); }
      if (g < 1.5 && y - g < 6) heap.mound(x, z, w * 1.5 + 1, 1.1, open, Math.round(50 * q));
      // the houses it came down on
      if (y - w - 2 < g) for (const [ox, oz] of [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]]) for (const h of ctx.geo.solid.near(x + ox, z + oz)) if (h.p && !own.includes(h) && h.h <= y + 4 && inPoly(x + ox, z + oz, h.p)) f.hit.add(h);
      events.push({ x, z, y: g, vx: vx / (speed || 1), vz: vz / (speed || 1), f });
    }
    drop(s);
    ctx.audio?.play?.('boom', .8, { x: b.px, z: b.pz }); ctx.audio?.play?.('rubble', 1, { x: b.px, z: b.pz }); rumble(ctx, b.px, b.pz, 3, .9);
    const d = Math.hypot(ctx.camera.position.x - b.px, ctx.camera.position.z - b.pz); if (ctx.hurt && d < 80) ctx.hurt.shake = Math.max(ctx.hurt.shake, clamp(1.1 - d / 80, 0, 1));
  }
  // the houses it struck give way, one a frame; what was lying on their roofs goes down with them
  function caveIn(f) {
    const b = f.hit.values().next().value; f.hit.delete(b);
    let half = 0; for (const p of f.def.ring(f.plan.stump)) half = Math.max(half, Math.abs((p[0] - f.def.x) * -f.dir[1] + (p[1] - f.def.z) * f.dir[0]));
    const n = crusher.crush(b, [f.def.x, f.def.z], f.dir, half + 1, half + .8, f.def.H + 4); if (!n) return;
    seen.clear();
    chunks.wake((x, y, z) => y > n.low + .6 && crusher.inNotch(x, y, z));
    for (const s of f.segments) if (!s.gone && s.pose && crusher.inNotch(s.pose.px, s.pose.py, s.pose.pz)) burst(f, s, s.body || s.pose);
    for (let i = 0; i < 40 * quality(); i++) { const u = (R() - .5) * 2 * n.a, w = (R() * (n.front + n.back)) - n.back, x = n.x - n.nz * u + n.nx * w, z = n.z + n.nx * u + n.nz * w; if (crusher.tall(x, z) > n.low) dust.add(x, n.low + R() * 3, z, (R() - .5) * 4, 1 + R() * 2, (R() - .5) * 4, 3 + R() * 3, 3, 5 + R() * 5, .85); }
  }
  function drop(s) {
    const b = s.body; if (b?.on && b.o.seg === s) { const fn = pool.onRest; pool.onRest = null; pool.sleep(b); pool.onRest = fn; } if (s.obj) { ctx.loose?.forget(s.obj); ctx.physics?.forget(s.obj); }      // (or what it left solid would be an unseen block)
    s.body = null; ctx.scene.remove(s.group); s.group.traverse(m => m.geometry?.dispose()); s.gone = true;
  }
  function watch(f, dt) {
    let flying = 0;
    for (const s of f.segments) {
      if (s.gone) continue;
      if (!s.body) { if (s.pose) burst(f, s, s.pose); continue; }      // none is left lying whole
      const b = s.body;
      // come to rest up on the stump: it cannot stay balanced there, it breaks up and goes over
      if (b.py > f.plan.stump + Math.min(s.hx, s.hy) * .8 && edge(f.def.ring(f.plan.stump), b.px, b.pz).d < .5 && s.age > 1 && (!b.on || Math.hypot(b.vx, b.vy, b.vz) < 2.5)) { burst(f, s, b); continue; }
      if (!b.on) { burst(f, s, b); continue; }
      flying++; write(b); s.age += dt;
      // its eight corners against what is below
      const r = b.r; let gap = 1e9;
      for (let k = 0; k < 8; k++) { const a = k & 1 ? b.hx : -b.hx, c = k & 2 ? b.hy : -b.hy, e = k & 4 ? b.hz : -b.hz, x = b.px + r[0] * a + r[1] * c + r[2] * e, y = b.py + r[3] * a + r[4] * c + r[5] * e, z = b.pz + r[6] * a + r[7] * c + r[8] * e; if (s.age > .6 || edge(f.def.ring(f.plan.stump), x, z).d > .5) gap = Math.min(gap, y - under(x, z, f.def.parts, b.py)); }
      const speed = Math.hypot(b.vx, b.vy, b.vz), struck = s.age > .35 && (gap < .6 && speed > 6.5 || b.hit > 7);
      if (struck || s.age > 3) burst(f, s, b);
    }
    if ((f.next -= dt) < 0 && flying) { f.next = .18; for (const s of f.segments) if (!s.gone && s.body) { dust.add(s.x, s.y, s.z, (R() - .5) * 2, R(), (R() - .5) * 2, 2.5 + R() * 2, 1.5, 3 + R() * 2, .5); if (R() < .5) chunks.add(s.x + (R() - .5) * 3, s.y + (R() - .5) * 4, s.z + (R() - .5) * 3, R() * 6, .3, .14, .18, 12, BRICKS[R() * 4 | 0], s.body.vx * .7, s.body.vy * .7, s.body.vz * .7); } }
    // (the roofs give way once the great pieces are down, so that none is seen cut in two in the air)
    if (f.hit.size && (!flying || f.t > 3)) caveIn(f);
    else if (!f.hit.size && !flying && f.t > 1) f.phase = 'done';
    // the cloud that rolls out from the foot as it all lands
    if (!f.cloud && f.segments.filter(s => s.gone).length > f.segments.length / 3) { f.cloud = true; for (let i = 0; i < 40 * quality(); i++) { const a = R() * 6.28, out = 3 + R() * 7; dust.add(f.def.x + Math.cos(a) * 4, 1 + R() * 4, f.def.z + Math.sin(a) * 4, Math.cos(a) * out, R() * 1.5, Math.sin(a) * out, 4 + R() * 4, 3.5, 8 + R() * 6, .8); } }
  }

  // ---- what the fall does to what was there: one spot a frame, everything that already knows how to be damaged
  const near = [];
  function strike(e) {
    const { x, z, y, f } = e; 
    f.blows = (f.blows || 0) + 1;
    if (f.blows <= 18) ctx.fire?.blast?.(x, z, { own: false, power: 1.3, height: y, quiet: true });
    ctx.bus.emit('impact', { x, z, r: 6, vx: e.vx * 6, vz: e.vz * 6, mass: 20000, by: 'explosion' });
    // what is right underneath is crushed
    ctx.movers.near(x, z, 6, near);
    for (const m of near.slice()) {
      if (m.kind === 'ped' || y > 2.5 || Math.hypot(m.x - x, m.z - z) > 4.5) continue;
      if (m.kind === 'bus' || m.kind === 'tram') { const v = m.ref; if (ctx.transit?.dent) for (let i = 0; i < 4; i++) ctx.transit.dent(v, x + (R() - .5) * 3, z + (R() - .5) * 3, 22, 2.6); ctx.transit?.alarm?.(v, x, z); continue; }
      let v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref; if (!v) continue; if (v.slot) v = ctx.traffic?.wake(v); if (!v?.t) continue;
      for (const [ox, oz] of [[x, z], [v.x * 2 - x, v.z * 2 - z]]) damageVehicle(v, 24, ox, oz);
      if (v.t.two) ctx.traffic?.knock(v, (R() - .5) * 8, (R() - .5) * 8, (R() - .5) * 6);
    }
  }

  // ---- meshes built or rebuilt later (a place drawn again as one comes near) lose the tower too
  const recuts = towerRecutQueue(ctx.scene, ctx.camera, o => {
    if (!cuttable(o) || o.geometry.userData.tv === version) return;
    return (function* () {
      let set = mark(o.geometry);
      for (const plan of done) {
        if (set.has(plan.def.id)) continue;
        const b = meshBoundsOf(o), [x0, z0, x1, z1] = plan.def.box;
        if (!(b.max.y < plan.lowest || b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1)) {
          const r = yield* cutMeshSteps(o, plan, false);
          if (r) { set = swap(o, r.geometry); ctx.shadowsDirty = true; }
        }
        set.add(plan.def.id);
        yield;
      }
      o.geometry.userData.tv = version;
    })();
  });

  // every tower as it was: walls, heights, meshes; what fell is taken away
  function mend() {
    recuts.clear();
    for (const f of falls) { for (const s of f.segments) if (!s.gone) drop(s); if (f.stumpMesh) { ctx.scene.remove(f.stumpMesh); f.stumpMesh.geometry.dispose(); } if (f.hull) ctx.physics.world.removeCollider(f.hull, false); }
    for (const plan of done) plan.def.parts.forEach((q, i) => { q.h = plan.tall[i]; });
    ctx.scene.traverse(o => { if (!o.geometry) return; const whole = o.userData.whole; if (whole) { o.geometry.dispose(); o.geometry = whole; delete o.userData.whole; } delete o.geometry.userData.towers; delete o.geometry.userData.tv; });
    for (const f of falls) unsolid(f);
    crusher.mend(); heap.clear(); chunks.clear();
    falls.length = done.length = events.length = 0; version++; ctx.shadowsDirty = true;
  }

  function update(dt) {
    clock += dt;
    for (const f of falls) {
      if (f.phase === 'done') continue; f.t += dt;
      if (f.phase === 'warn') {
        const t0 = performance.now(); while (f.job && performance.now() - t0 < (f.warn === undefined ? 4 : 14)) if (f.job.next().done) f.job = null;
        if ((f.next -= dt) < 0) { f.next = .16; jets(f, f.plan.stump, 3 + f.t * 2, .7 + f.t * .2); brickDrop(f, f.plan.stump + R() * (f.def.H - f.plan.stump) * .7, 2 + f.t * 2, .7); }
        const d = Math.hypot(ctx.camera.position.x - f.def.x, ctx.camera.position.z - f.def.z); if (ctx.hurt && d < 60) ctx.hurt.shake = Math.max(ctx.hurt.shake, .12 + f.t * .05);
        if (f.t > (f.warn ?? WARN) && !f.job) { detach(f); ctx.people?.panic?.(f.def.x, f.def.z, f.def.H + 20, 10); ctx.people?.panic?.(f.def.x + f.dir[0] * f.def.H * .6, f.def.z + f.dir[1] * f.def.H * .6, f.def.H * .6, 10); }
      } else if (f.phase === 'hinge') hinge(f, dt);
      else watch(f, dt);
    }
    if (events.length && clock >= eventAt) { eventAt = clock + .07; strike(events.shift()); }
    recuts.update();
    if (pool?.count) { pool.step(dt); for (const b of pool.bodies) if (b.on) write(b); }
    chunks.update(dt); dust.update(dt);
  }
  return { start, update, mend, solid, bounce, falls, done, dust, heap, chunks, events, crusher };
}
