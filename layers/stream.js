import * as THREE from 'three';
import { SUB } from '../lib/tiles.js';
import { drape } from '../lib/terrain.js';
// The far walls of nine tiles are drawn as one mesh: one draw call instead of nine. The tile whose detailed version is on show
// drops out of it by having its triangles collapsed, and comes back when the detail goes.
const BLOCK = 3;
function farWalls(scene) {
  const parts = new Map();
  function show(k, on) {
    const p = parts.get(k); if (!p || p.on === on) return; p.on = on;
    if (on) p.index.array.set(p.own, p.at); else p.index.array.fill(0, p.at, p.at + p.own.length);
    p.index.addUpdateRange(p.at, p.own.length); p.index.needsUpdate = true;
  }
  function* join(far) {
    const blocks = new Map();
    for (const [k, g] of far) { const [i, j] = k.split(',').map(Number), mesh = g.children.find(o => o.isMesh && !o.isInstancedMesh); if (!mesh) continue;
      const id = Math.floor(i / BLOCK) + ',' + Math.floor(j / BLOCK); (blocks.get(id) || blocks.set(id, []).get(id)).push({ k, g, mesh }); }
    for (const [id, list] of blocks) {
      if (list.length < 2) continue;
      const [bi, bj] = id.split(',').map(Number), ox = bi * BLOCK * SUB, oz = bj * BLOCK * SUB;
      let V = 0, I = 0; for (const q of list) { V += q.mesh.geometry.attributes.position.count; I += q.mesh.geometry.index.count; }
      const out = new THREE.BufferGeometry(), index = new THREE.BufferAttribute(new Uint32Array(I), 1);
      for (const name in list[0].mesh.geometry.attributes) { const a = list[0].mesh.geometry.attributes[name]; out.setAttribute(name, new THREE.BufferAttribute(new a.array.constructor(V * a.itemSize), a.itemSize, a.normalized)); }
      out.setIndex(index);
      let v = 0, at = 0; const own = [];
      for (const { k, g, mesh } of list) {
        const G = mesh.geometry, n = G.attributes.position.count;
        for (const name in out.attributes) if (G.attributes[name]) out.attributes[name].array.set(G.attributes[name].array, v * out.attributes[name].itemSize);
        const P = out.attributes.position.array; for (let i = v; i < v + n; i++) { P[i * 3] += g.position.x - ox; P[i * 3 + 2] += g.position.z - oz; }
        const mine = Uint32Array.from(G.index.array, q => q + v); index.array.set(mine, at); own.push([k, { index, at, own: mine, on: true }]);
        v += n; at += mine.length;
      }
      out.computeBoundingSphere();
      const M = new THREE.Mesh(out, list[0].mesh.material); M.position.set(ox, 0, oz); M.castShadow = M.receiveShadow = true; M.renderOrder = .5;      // after what stands in front of it
      M.updateMatrixWorld(); scene.add(M);
      for (const { g, mesh } of list) { g.remove(mesh); mesh.geometry.dispose(); }
      for (const [k, p] of own) { parts.set(k, p); if (!far.get(k).visible) show(k, false); }
      yield;
    }
  }
  return { show, join };
}
// Full detail near the focus, simplified city everywhere else. Work is spread over frames to keep movement smooth.
export async function add(ctx) {
  const { scene, tiles, camera } = ctx;
  const near = new Map(), far = new Map(), jobs = [], walls = farWalls(scene); let lastView = -1;
  const dist = (k, p) => { const [i, j] = k.split(',').map(Number), dx = Math.max(i*SUB - p.x, 0, p.x - (i+1)*SUB), dz = Math.max(j*SUB - p.z, 0, p.z - (j+1)*SUB); return Math.hypot(dx, dz); };
  // View priority: the tile under the focus first, then those ahead of the camera, the sides, those behind. The direction
  // is read once per plan (or when far tiles start) into a vector made once; cost() allocates nothing.
  const fwd = new THREE.Vector3(); let dirX = 0, dirZ = 0, camX = 0, camZ = 0;
  const aim = () => {
    camera.getWorldDirection(fwd); const l = Math.hypot(fwd.x, fwd.z);
    if (l > 1e-3) { dirX = fwd.x / l; dirZ = fwd.z / l; } else dirX = dirZ = 0;
    camX = camera.position.x; camZ = camera.position.z;
  };
  const cost = (i, j, p) => {
    const cx = (i + .5) * SUB, cz = (j + .5) * SUB, dx = cx - p.x, dz = cz - p.z;
    if (Math.abs(dx) < SUB * .5 && Math.abs(dz) < SUB * .5) return -1;      // the tile the focus is in
    const dc = Math.hypot(dx, dz);
    if (!dirX && !dirZ) return dc;
    const vx = cx - camX, vz = cz - camZ, l = Math.hypot(vx, vz), a = l > 1e-6 ? (vx * dirX + vz * dirZ) / l : 0;
    return dc * (1.5 - .5 * Math.max(-1, Math.min(1, a)));
  };
  const drop = g => { scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); };
  function* build(k, e) {                    // detailed tile
    if (near.get(k) !== e) return;           // the viewer jumped away before the work began
    const t0 = performance.now(); ctx.perf?.mark?.('tile-build-start', { tile: k, ms: t0 - (e.t ?? t0) });
    const s = tiles.subs.get(k), g = new THREE.Group(); e.g = g; const T = ctx.terrain;
    const current = () => near.get(k) === e;
    try {
      for (const f of ctx.detail) {
        for (const part of f(s, g, e)) { yield part; if (!current()) return; }
      }
      if (T) {                             // level the buildings, lay the paving on the slope
        T.settle(g); yield; if (!current()) return;
        const flat = []; g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.renderOrder < 0) flat.push(o); });
        for (const o of flat) { [o.geometry] = yield* drape(T, o.geometry); yield; if (!current()) return; }
      }
      if (T) g.add = (...objects) => { for (const o of objects) T.adopt(o); return THREE.Group.prototype.add.apply(g, objects); }; // for what layers add from now on
    } finally {                            // partial tile builders own their registrations until they finish
      if (!current()) { e.off?.(); e.off = null; drop(g); }
    }
    if (!current()) return;
    scene.add(g); e.ready = true; showFar(k, false); ctx.shadowsDirty = true;
    ctx.perf?.mark?.('tile-build-end', { tile: k, ms: performance.now() - t0 });
  }
  const showFar = (k, on) => { const F = far.get(k); if (F) F.visible = on; walls.show(k, on); };
  const dropNear = (k, e) => { near.delete(k); ctx.perf?.mark?.('tile-drop', { tile: k }); if (e.ready) { e.off?.(); e.off = null; drop(e.g); showFar(k, true); ctx.shadowsDirty = true; } };
  function* buildFar(d) {
    aim(); const p = ctx.focus;
    const order = Object.keys(d).sort((a, b) => {
      const [ai, aj] = a.split(',').map(Number), [bi, bj] = b.split(',').map(Number);
      return cost(ai, aj, p) - cost(bi, bj, p);
    });
    for (const k of order) { const [i, j] = k.split(',').map(Number), g = new THREE.Group(); g.position.set(i*SUB, 0, j*SUB); g.userData.k = k;
      for (const f of ctx.far) yield* f(d[k], g); if (!g.children.length) continue; g.updateMatrixWorld(); ctx.terrain?.settle(g, i*SUB, j*SUB); far.set(k, g); g.visible = !near.get(k)?.ready; scene.add(g); delete d[k]; }
    yield* walls.join(far);
    ctx.shadowsDirty = true; ctx.farReady = true;
    ctx.perf?.mark?.('far-ready', { tiles: far.size });
  }
  const run = ms => { const t = performance.now(); while (jobs.length && performance.now() - t < ms) if (jobs[0].next().done) jobs.shift(); ctx.busy = jobs.length > 0; };
  function plan() {
    const p = ctx.focus, h = camera.position.y, g = ctx.gfx, maxV = g ? g.maxViewDistance() : 600;
    const r = ctx.mode === 'walk' ? (ctx.zone?.reach ?? (g ? g.viewDistance() : ctx.viewHigh ? 520 : 330)) : h > 900 ? -1 : g ? Math.max(350, g.viewDistance()) : 450;
    const open = g ? g.isOpen() : ctx.mode !== 'walk' || (ctx.viewHigh || 0) > 12;
    const keep = r < 0 ? 750 : r + (open ? 420 : 260);        // ground: the fog ends right here; high/fly: more hysteresis
    if (maxV !== lastView) { const was = lastView; lastView = maxV; if (was >= 0 && r >= 0) for (const [k, e] of near) if (dist(k, p) > r) dropNear(k, e); }      // a shorter view distance drops far tiles at once
    for (const [k, e] of near) if (dist(k, p) > keep) dropNear(k, e);
    if (r < 0) { ctx.perf?.mark?.('tiles-plan', { count: 0, near: near.size }); return; } aim(); const want = [];
    for (let i = Math.floor((p.x-r)/SUB); i <= Math.floor((p.x+r)/SUB); i++) for (let j = Math.floor((p.z-r)/SUB); j <= Math.floor((p.z+r)/SUB); j++) {
      const k = i+','+j; if (near.has(k)) continue;
      const dx = Math.max(i*SUB - p.x, 0, p.x - (i+1)*SUB), dz = Math.max(j*SUB - p.z, 0, p.z - (j+1)*SUB), d = Math.hypot(dx, dz);
      if (d <= r) want.push({ k, i, j, c: cost(i, j, p) });
    }
    want.sort((a, b) => a.c - b.c);
    if (want.length) ctx.perf?.mark?.('tiles-plan', { count: want.length, near: near.size });
    // jobs.unshift puts each new build at the front: walk the list backwards so the best tile is built first
    for (let n = want.length - 1; n >= 0; n--) { const { k, i, j } = want[n]; if (!tiles.subs.has(k)) { tiles.load(tiles.key(i*SUB, j*SUB)); continue; } const e = { t: performance.now() }; near.set(k, e); jobs.unshift(build(k, e)); }
  }
  ctx.nearTiles = near; ctx.farTiles = far;
  // First view: build the tiles around the start before the curtain opens
  await tiles.ensure(ctx.focus.x, ctx.focus.z, ctx.zone?.reach ?? Math.max(200, Math.min(330, ctx.gfx ? ctx.gfx.viewDistance() : 330)));
  plan(); while (jobs.length) { run(40); await new Promise(r => setTimeout(r, 0)); }
  if (ctx.zone) ctx.farReady = true; else ctx.json('far').then(d => jobs.push(buildFar(d))).catch(e => console.warn('far view', e.message));
  let t = 0; return dt => { if ((t += dt) > .25) { t = 0; plan(); } run(ctx.farReady ? 5 : 8); };
}
