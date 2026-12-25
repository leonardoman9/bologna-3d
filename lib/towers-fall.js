// One tower coming down. It groans and sheds dust, then the part above the break tips about the edge of its stump as one
// (an inverted pendulum, so the taller the slower), breaks at its joints into rigid bodies (lib/physics.js) that fall on
// their own, and each of those bursts into masonry where it strikes. The blows on whatever is below are dealt one a frame.
import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { Pieces } from './debris-pieces.js';
import { cuttable, cutMesh, meshBounds } from './towers-cut.js';
import { Dust, Heap, Masonry, BRICKS, inset, rumble, lumpGeometry, brickTexture } from './towers-fx.js';
import { edge } from './towers-list.js';
import { isProtected } from './protected.js';
import { inPoly } from './geo.js';
import { shatter } from './shatter.js';
import { damageVehicle } from './vehicle-damage.js';
import { prewarm } from './prewarm.js';

const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, WARN = 3.2, BREAK = .36, Y = new THREE.Vector3(0, 1, 0);
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

export function towerFall(ctx, others = []) {
  const dust = new Dust(ctx), heap = new Heap(ctx), chunks = new Pieces(ctx, [90, 170, 300]);
  chunks.mesh.geometry.dispose(); chunks.mesh.geometry = lumpGeometry(); chunks.mesh.material.map = brickTexture();
  let pool = null;
  const bodies = () => { if (pool) return pool; pool = createPhysics(ctx, (x, z) => !!ctx.geo.inBuilding(x, z), 24); pool.life = 16; pool.onRest = b => { write(b); b.o.body = null; }; pool.onWake = b => { b.o.body = b; }; return pool; };
  const falls = [], done = [], events = [], spawns = [];
  let version = 0, clock = 0, eventAt = 0;
  const brickMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  setTimeout(() => { const g = new Masonry(); g.brick(0, 0, 0, .1, .1, .1, 0, BRICKS[0]); const m = new THREE.Mesh(g.geometry(), brickMat); prewarm(ctx, m).finally(() => m.geometry.dispose()); prewarm(ctx, chunks.mesh); }, 5600);
  const quality = () => [.4, .65, 1][ctx.quality] ?? 1;

  // what stands under a falling thing: the roof of a house, or the ground with its steps and heaps
  // (a footprint far taller than the thing is beside it, another tower, not under it)
  function under(x, z, own, y = 1e9) {
    for (const b of ctx.geo.solid.near(x, z)) if (!own.includes(b) && b.h > 3 && b.h < y + 6 && inPoly(x, z, b.p)) return b.h;
    return ctx.geo.floor?.(x, z) || 0;
  }
  const open = (x, z) => !ctx.geo.inBuilding(x, z) && !isProtected(x, z, 2);

  // ---- which way: towards the side that was struck (that is where it is weak), leaning its own way; never onto a place of remembrance
  function direction(def, hits) {
    let x = 0, z = 0; for (const h of hits) { x += h.nx; z += h.nz; }
    const l = Math.hypot(x, z) || 1; x /= l; z /= l; if (def.lean) { x += def.lean[0] * 1.3; z += def.lean[1] * 1.3; }
    const base = Math.atan2(z, x), safe = a => { for (let d = 4; d < def.H * 1.15; d += 4) for (const s of [-9, 0, 9]) if (isProtected(def.x + Math.cos(a) * d - Math.sin(a) * s, def.z + Math.sin(a) * d + Math.cos(a) * s, 5)) return false; return true; };
    const clear = a => others.every(o => { if (o.id === def.id) return true; const dx = o.x - def.x, dz = o.z - def.z, along = dx * Math.cos(a) + dz * Math.sin(a), side = Math.abs(dz * Math.cos(a) - dx * Math.sin(a)); return along < 0 || along > def.H || side > o.width / 2 + def.width / 2 + 3; });
    for (const good of [a => safe(a) && clear(a), safe]) for (let i = 0; i < 24; i++) { const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 12; if (good(a)) return [Math.cos(a), Math.sin(a)]; }
    return null;
  }

  function start(def, hits) {
    const dir = direction(def, hits); if (!dir) return null;
    const mean = hits.reduce((s, h) => s + h.y, 0) / (hits.length || 1), stump = clamp(mean, def.base, def.top), L = def.H - stump;
    const n = clamp(Math.round(L / clamp(def.width * 1.8, 7, 13)), 2, 7), seed = R() * 100;
    const jag = (i, x, z) => { const a = Math.atan2(z - def.z, x - def.x); return Math.sin(a * 3 + seed + i * 2.1) * .75 + Math.sin(a * 7 + seed * 1.7 + i) * .4 + Math.sin(a * 17 + i * 5) * .2; };
    const plan = { def, stump, n, lowest: stump - 1.6, lift: ctx.geo.height?.(def.x, def.z) ?? 0, low: (x, z) => stump + jag(0, x, z), bounds: (i, x, z) => stump + L * i / n + jag(i, x, z) };
    const f = { def, plan, dir, t: 0, phase: 'warn', theta: .022, omega: .035, results: [], segments: [], job: null, next: 0 };
    f.job = prepare(f); falls.push(f);
    rumble(ctx, def.x, def.z, 4.5, .8); ctx.audio?.play?.('rubble', 1, { x: def.x, z: def.z });
    return f;
  }

  // the meshes are cut a few at a time while the tower groans, and swapped all together when it starts to go
  function* prepare(f) {
    const { def, plan } = f, [x0, z0, x1, z1] = def.box, list = [];
    ctx.scene.traverse(o => { if (o === ctx.camera || !cuttable(o)) return; const b = meshBounds(o); if (b.max.y < plan.lowest || b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1) return; list.push(o); });
    for (const mesh of list) { yield; const from = mesh.geometry, r = cutMesh(mesh, plan, shown(mesh)); if (r) f.results.push({ mesh, from, ...r }); else mark(from).add(def.id); }      // (nothing of it there: no need to look again)
    yield* build(f);
  }
  const mark = g => (g.userData.towers ||= new Set());
  function swap(mesh, next) { const old = mesh.geometry, set = new Set(old.userData.towers); next.userData.towers = set; mesh.geometry = next; old.dispose(); return set; }

  // ---- the falling pieces and the broken top of the stump, made ready one a frame while it still stands
  function* build(f) {
    const { def, plan } = f, { stump, n } = plan;
    // the level the drawn walls stand at: the falling and broken parts must match it
    for (const r of f.results) for (const part of r.parts) { const a = part?.find(q => q.name === 'aGround'); if (a && a.data[0] > 0) { plan.lift = a.data[0] - 4096; break; } }
    const lift = 4096 + plan.lift, ground = g => g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lift), 1));
    const half = y => def.ring(y);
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
      }
      // inner walls and broken ends
      const shell = new Masonry(), wall = Math.min(.9, def.width * .13);
      const Y2 = i === n && source >= 60 ? Math.min(Y1, roof) - 1.8 : Y1 - .5;
      if (Y2 > Y0 + 1) shell.tube(inset(half(Y0), wall), inset(half(Y2), wall), Y0 + .5, Y2, BRICKS[2]);
      if (source < 60) shell.tube(inset(half(Y0), .05), inset(half(Y1), .05), Y0, Y1, BRICKS[1]);      // nothing of it was drawn from here
      shell.crown(half(Y0), (x, z) => plan.bounds(i - 1, x, z) + .1, wall + .3, -1);
      if (i < n) shell.crown(half(Y1), (x, z) => plan.bounds(i, x, z) - .1, wall + .3, 1);
      const g = shell.geometry(); g.applyMatrix4(back); ground(g); group.add(new THREE.Mesh(g, brickMat));
      group.traverse(m => { m.userData.loose = true; m.frustumCulled = false; if (m.isMesh) { m.receiveShadow = true; m.layers.enableAll(); } });
      yield;
      f.segments.push({ i, group, c, yaw, home: group.quaternion.clone(), hx: Math.hypot(...u) / 2, hy: (Y1 - Y0) / 2, hz: Math.hypot(...v) / 2, body: null, x: c.x, z: c.z, y: Y0, age: 0 });
      yield;
    }
    // the stump: broken top and the rubble that fills it, and what stops things there
    const top = new Masonry(), wall = Math.min(1.1, def.width * .16), r = half(stump);
    top.crown(r, (x, z) => plan.low(x, z) - .15, wall + .35, 1);
    top.tube(inset(r, wall), inset(r, wall), stump - 3.5, stump - .4, BRICKS[2]);
    { const rr = inset(r, wall); for (let k = 0; k < 150 * quality(); k++) { const i = R() * 4 | 0, a = rr[i % rr.length], b = rr[(i + 1) % rr.length], p = R(), q = Math.sqrt(R()), x = def.x + (a[0] + (b[0] - a[0]) * p - def.x) * q, z = def.z + (a[1] + (b[1] - a[1]) * p - def.z) * q; top.brick(x, stump - 1.9 + R() * .7 + (1 - q) * .5, z, .5 + R() * .9, .3 + R() * .4, .4 + R() * .7, R() * 6.28, BRICKS[R() * BRICKS.length | 0], 1.1); } }
    const tg = top.geometry(); ground(tg); const stumpMesh = new THREE.Mesh(tg, brickMat); stumpMesh.userData.loose = true; stumpMesh.receiveShadow = true; stumpMesh.layers.enableAll(); f.stumpMesh = stumpMesh;
    f.results.forEach(r => { r.parts = null; });
  }

  // ---- the moment it lets go
  function detach(f) {
    const { def, plan } = f, { stump, n } = plan, half = y => def.ring(y);
    for (const r of f.results) if (r.mesh.geometry === r.from) swap(r.mesh, r.geometry).add(def.id);
    done.push(plan); version++; for (const q of def.parts) q.h = Math.min(q.h, stump);      // (the walls of the map stop what flies no higher than this)
    for (const s of f.segments) ctx.scene.add(s.group);
    ctx.scene.add(f.stumpMesh);
    const pts = []; for (const y of [0, stump - 3]) for (const p of half(y)) pts.push(p[0], y, p[1]); ctx.physics?.hull(new Float32Array(pts));
    // whatever hung on it
    for (let y = stump + 2; y < def.H; y += 7) { const rr = half(y), cx = (rr[0][0] + rr[2][0]) / 2, cz = (rr[0][1] + rr[2][1]) / 2; ctx.lights?.blast?.(cx, y, cz, 6); ctx.balconies?.hit(cx, y, cz, 5); }
    const gone = (x, y, z) => y > stump - 1 && edge(def.ring(Math.min(y, def.H)), x, z).d < 2.5;
    for (const m of (ctx.cavities || []).slice()) if (gone(m.position.x, m.geometry.boundingSphere?.center.y ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere.center.y), m.position.z)) { ctx.scene.remove(m); m.geometry.dispose(); ctx.cavities.splice(ctx.cavities.indexOf(m), 1); }
    ctx.fire?.unscar?.(gone);
    // the edge it turns on
    let far = 0; for (const p of half(stump)) far = Math.max(far, (p[0] - def.x) * f.dir[0] + (p[1] - def.z) * f.dir[1]);
    f.pivot = new THREE.Vector3(def.x + f.dir[0] * far * .8, stump, def.z + f.dir[1] * far * .8);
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
    if (f.theta > BREAK) release(f);
  }
  function release(f) {
    const pool = bodies(), k = f.axis;
    for (const s of f.segments) {
      const at = s.group.position, q = s.group.quaternion, lag = 1 - .25 * (s.i - 1) / f.plan.n + (R() - .5) * .16, w = f.omega * lag;
      V.copy(k).multiplyScalar(f.omega).cross(P.copy(at).sub(f.pivot)).multiplyScalar(.9 + lag * .1);
      M.compose(at, q, P.set(1, 1, 1));
      const box = { min: { x: -s.hx + .2, y: -s.hy + .25, z: -s.hz + .2 }, max: { x: s.hx - .2, y: s.hy - .25, z: s.hz - .2 } };
      s.body = pool.add({ m: M.elements.slice(), q: [q.x, q.y, q.z, q.w], seg: s }, box, 40000, V.x + (R() - .5), V.y, V.z + (R() - .5), k.x * w + (R() - .5) * .12, (R() - .5) * .14, k.z * w + (R() - .5) * .12, { restitution: .04, friction: .9, damping: .06, calm: .8 });
      s.group.matrixAutoUpdate = false; write(s.body);
    }
    f.phase = 'free'; f.t = 0;
    jets(f, f.plan.stump + 1, 20, 1.4); ctx.audio?.play?.('rubble', 1, { x: f.def.x, z: f.def.z });
  }
  function write(b) { const s = b.o.seg; if (!s?.group.parent) return; pool.matrix(b, s.group.matrix.elements, 0); s.group.matrixWorldNeedsUpdate = true; s.x = b.px; s.y = b.py; s.z = b.pz; }

  // a segment that struck something hard: it is masonry, it bursts
  function burst(f, s, b) {
    const r = b.r, q = quality(), own = f.def.parts, w = Math.max(s.hx, s.hz), n = Math.max(2, Math.round(s.hy * 2 / 2.6));
    const vx = b.vx, vy = b.vy, vz = b.vz, speed = Math.max(Math.hypot(vx, vy, vz), Math.hypot(b.pv?.x || 0, b.pv?.y || 0, b.pv?.z || 0));
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n * s.hy * 2 - s.hy, x = b.px + r[1] * t, y = b.py + r[4] * t, z = b.pz + r[7] * t, g = under(x, z, own, y), Yg = Math.max(g + .4, Math.min(y, g + w * 1.4));
      for (let k = 0; k < 11 * q; k++) {
        const big = k < 2.5 * q, a = R() * 6.28, out = 1 + R() * 5, sx = big ? 1.4 + R() * 1.6 : .2 + R() * R() * .9, sy = big ? .5 + R() * .6 : sx * (.4 + R() * .4), sz = big ? .9 + R() * 1.2 : sx * (.5 + R() * .7);
        spawns.push([x + (R() - .5) * w * 1.8, Yg + R() * 1.5, z + (R() - .5) * w * 1.8, a, sx, sy, sz, Math.min(900, sx * sy * sz * 1700), BRICKS[R() * BRICKS.length | 0], vx * .25 + Math.cos(a) * out, 1 + R() * 5, vz * .25 + Math.sin(a) * out, big ? 150 + R() * 200 : 25 + R() * 30]);
      }
      for (let k = 0; k < 6 * q; k++) { const a = R() * 6.28, out = 1.5 + R() * 6; dust.add(x + Math.cos(a) * w, g + .6 + R() * 2, z + Math.sin(a) * w, Math.cos(a) * out + vx * .15, R() * 1.6, Math.sin(a) * out + vz * .15, 2.5 + R() * 3, 3 + R() * 2, 5 + R() * 6, .85, R() < .5 ? 0xb9a48e : 0xa88b74); }
      if (g < 1.5) heap.mound(x, z, w * 1.5 + 1, 1.1, open, Math.round(80 * q));
      else for (let k = 0; k < 30 * q; k++) { const sx = .2 + R() * .6; heap.lump(x + (R() - .5) * w * 2.4, g + .1, z + (R() - .5) * w * 2.4, sx * 1.4, sx * .5, sx, BRICKS[R() * BRICKS.length | 0]); }
      events.push({ x, z, y: g, vx: vx / (speed || 1), vz: vz / (speed || 1), f });
    }
    drop(s);
    ctx.audio?.play?.('boom', .8, { x: b.px, z: b.pz }); ctx.audio?.play?.('rubble', 1, { x: b.px, z: b.pz }); rumble(ctx, b.px, b.pz, 3, .9);
    const d = Math.hypot(ctx.camera.position.x - b.px, ctx.camera.position.z - b.pz); if (ctx.hurt && d < 80) ctx.hurt.shake = Math.max(ctx.hurt.shake, clamp(1.1 - d / 80, 0, 1));
  }
  function drop(s) {
    const b = s.body; if (b?.on && b.o.seg === s) { const fn = pool.onRest; pool.onRest = null; pool.sleep(b); pool.onRest = fn; } if (b) { ctx.loose?.forget(b.o); ctx.physics?.forget(b.o); }
    s.body = null; ctx.scene.remove(s.group); s.group.traverse(m => m.geometry?.dispose()); s.gone = true;
  }
  function watch(f, dt) {
    let flying = 0;
    for (const s of f.segments) {
      if (s.gone || !s.body) continue; const b = s.body;
      // come to rest up on the stump: it cannot stay balanced there, it breaks up and goes over
      if (b.py - s.hy * .5 > f.plan.stump * .6 && s.age > 1 && (!b.on || Math.hypot(b.vx, b.vy, b.vz) < 2.5)) { burst(f, s, b); continue; }
      if (!b.on) { s.body = null; continue; }
      flying++; write(b); s.age += dt;
      // its eight corners against what is below
      const r = b.r; let gap = 1e9;
      for (let k = 0; k < 8; k++) { const a = k & 1 ? b.hx : -b.hx, c = k & 2 ? b.hy : -b.hy, e = k & 4 ? b.hz : -b.hz, x = b.px + r[0] * a + r[1] * c + r[2] * e, y = b.py + r[3] * a + r[4] * c + r[5] * e, z = b.pz + r[6] * a + r[7] * c + r[8] * e; if (s.age > .6 || edge(f.def.ring(f.plan.stump), x, z).d > .5) gap = Math.min(gap, y - under(x, z, f.def.parts, b.py)); }
      const speed = Math.hypot(b.vx, b.vy, b.vz), struck = s.age > .35 && (gap < .6 && speed > 6.5 || b.hit > 7);
      // the lowest one falls from low and mostly holds together: it stays lying, a great broken length of wall
      if (struck && (s.i > 1 || speed > 19)) burst(f, s, b);
      else if (struck && !s.thumped) { s.thumped = true; for (let k = -1; k <= 1; k++) { const x = b.px + r[1] * k * s.hy * .7, z = b.pz + r[7] * k * s.hy * .7, g = under(x, z, f.def.parts, b.py); heap.mound(x, z, Math.max(s.hx, s.hz) + 1.2, .7, open, Math.round(40 * quality())); events.push({ x, z, y: g, vx: 0, vz: 0, f }); for (let j = 0; j < 8 * quality(); j++) { const a = R() * 6.28; dust.add(x + Math.cos(a) * 3, g + 1, z + Math.sin(a) * 3, Math.cos(a) * 5, R(), Math.sin(a) * 5, 3, 3, 6, .8); } } ctx.audio?.play?.('boom', .7, { x: b.px, z: b.pz }); }
    }
    if ((f.next -= dt) < 0 && flying) { f.next = .18; for (const s of f.segments) if (!s.gone && s.body) { dust.add(s.x, s.y, s.z, (R() - .5) * 2, R(), (R() - .5) * 2, 2.5 + R() * 2, 1.5, 3 + R() * 2, .5); if (R() < .5) chunks.add(s.x + (R() - .5) * 3, s.y + (R() - .5) * 4, s.z + (R() - .5) * 3, R() * 6, .3, .14, .18, 12, BRICKS[R() * 4 | 0], s.body.vx * .7, s.body.vy * .7, s.body.vz * .7); } }
    if (!flying && f.t > 1) f.phase = 'done';
    // the cloud that rolls out from the foot as it all lands
    if (!f.cloud && f.segments.filter(s => s.gone).length > f.segments.length / 3) { f.cloud = true; for (let i = 0; i < 40 * quality(); i++) { const a = R() * 6.28, out = 3 + R() * 7; dust.add(f.def.x + Math.cos(a) * 4, 1 + R() * 4, f.def.z + Math.sin(a) * 4, Math.cos(a) * out, R() * 1.5, Math.sin(a) * out, 4 + R() * 4, 3.5, 8 + R() * 6, .8); } }
  }

  // ---- what the fall does to what was there: one spot a frame, everything that already knows how to be damaged
  const near = [];
  function strike(e) {
    const { x, z, y, f } = e; if (isProtected(x, z, 3)) return;
    f.blows = (f.blows || 0) + 1;
    if (f.blows <= 18) ctx.fire?.blast?.(x, z, { own: false, power: 1.3, height: y, quiet: true });
    ctx.bus.emit('impact', { x, z, r: 6, vx: e.vx * 6, vz: e.vz * 6, mass: 20000, by: 'explosion' });
    // what is right underneath is crushed
    ctx.movers.near(x, z, 6, near);
    for (const m of near.slice()) {
      if (m.kind === 'ped' || y > 2.5 || Math.hypot(m.x - x, m.z - z) > 4.5 || isProtected(m.x, m.z, 1)) continue;
      if (m.kind === 'bus' || m.kind === 'tram') { const v = m.ref; if (ctx.transit?.dent) for (let i = 0; i < 4; i++) ctx.transit.dent(v, x + (R() - .5) * 3, z + (R() - .5) * 3, 22, 2.6); ctx.transit?.alarm?.(v, x, z); continue; }
      let v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref; if (!v) continue; if (v.slot) v = ctx.traffic?.wake(v); if (!v?.t) continue;
      for (const [ox, oz] of [[x, z], [v.x * 2 - x, v.z * 2 - z]]) damageVehicle(v, 24, ox, oz);
      if (v.t.two) ctx.traffic?.knock(v, (R() - .5) * 8, (R() - .5) * 8, (R() - .5) * 6);
    }
    const hard = y > 1.5 || ctx.geo.wallDistance(x, z, 4) < 4;
    if (hard && (f.bites = (f.bites || 0) + 1) <= 6 && shatter(ctx, x, Math.max(2, y), z, 3)) { for (let i = 0; i < 8; i++) dust.add(x, Math.max(2, y), z, (R() - .5) * 6, R() * 2, (R() - .5) * 6, 2, 2.5, 4, .8); }
    if ((f.breached || 0) < 3 && ctx.breach) for (const w of ctx.geo.walls.near(x, z, 3)) {
      if (w.off || !w.building || f.def.parts.includes(w.building) || w.kind === 1 || w.kind === 2 || !ctx.breach.covers(w, true)) continue;
      const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L = Math.hypot(ex, ez); if (L < 2) continue; const u = clamp(((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (L * L), .15, .85), cx = w.a[0] + ex * u, cz = w.a[1] + ez * u;
      let nx = -ez / L, nz = ex / L; if (nx * (x - cx) + nz * (z - cz) < 0) { nx = -nx; nz = -nz; }
      ctx.breach.hit({ wall: w, x: cx, z: cz, nx, nz, speed: 26, mass: 6000, vehicle: null, up: clamp(y, 1, Math.max(1, (w.building.h || 8) - 1)), blast: true }); f.breached = (f.breached || 0) + 1; break;
    }
  }

  // ---- meshes built or rebuilt later (a place drawn again as one comes near) lose the tower too
  function recut() {
    const t0 = performance.now();
    const look = o => {
      if (o === ctx.camera || performance.now() - t0 > 3) return;
      if (o.isMesh && o.geometry.userData.tv !== version && cuttable(o)) {
        let set = mark(o.geometry);
        for (const plan of done) {
          if (set.has(plan.def.id)) continue; const b = meshBounds(o), [x0, z0, x1, z1] = plan.def.box;
          if (!(b.max.y < plan.lowest || b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1)) { const r = cutMesh(o, plan, false); if (r) { set = swap(o, r.geometry); } }
          set.add(plan.def.id);
        }
        o.geometry.userData.tv = version;
      }
      for (const c of o.children) look(c);
    };
    look(ctx.scene);
  }

  function update(dt) {
    clock += dt;
    for (const f of falls) {
      if (f.phase === 'done') continue; f.t += dt;
      if (f.phase === 'warn') {
        const t0 = performance.now(); while (f.job && performance.now() - t0 < 4) if (f.job.next().done) f.job = null;
        if ((f.next -= dt) < 0) { f.next = .16; jets(f, f.plan.stump, 3 + f.t * 2, .7 + f.t * .2); brickDrop(f, f.plan.stump + R() * (f.def.H - f.plan.stump) * .7, 2 + f.t * 2, .7); }
        const d = Math.hypot(ctx.camera.position.x - f.def.x, ctx.camera.position.z - f.def.z); if (ctx.hurt && d < 60) ctx.hurt.shake = Math.max(ctx.hurt.shake, .12 + f.t * .05);
        if (f.t > WARN && !f.job) { detach(f); ctx.people?.panic?.(f.def.x, f.def.z, f.def.H + 20, 10); ctx.people?.panic?.(f.def.x + f.dir[0] * f.def.H * .6, f.def.z + f.dir[1] * f.def.H * .6, f.def.H * .6, 10); }
      } else if (f.phase === 'hinge') hinge(f, dt);
      else watch(f, dt);
    }
    if (events.length && clock >= eventAt) { eventAt = clock + .07; strike(events.shift()); }
    if (done.length) recut();
    if (pool?.count) { pool.step(dt); for (const b of pool.bodies) if (b.on) write(b); }
    for (let i = 0; i < 9 && spawns.length; i++) { const a = spawns.shift(), p = chunks.add(...a.slice(0, 12)); if (p) p.life = a[12]; }
    chunks.update(dt); dust.update(dt);
  }
  return { start, update, falls, done, dust, heap, chunks, events };
}
