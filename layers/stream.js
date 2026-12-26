import * as THREE from 'three';
import { SUB } from '../lib/tiles.js';
import { drape } from '../lib/terrain.js';
// Full detail near the focus, simplified city everywhere else. Work is spread over frames to keep movement smooth.
export async function add(ctx) {
  const { scene, tiles, camera } = ctx;
  const near = new Map(), far = new Map(), jobs = [];
  const dist = (k, p) => { const [i, j] = k.split(',').map(Number), dx = Math.max(i*SUB - p.x, 0, p.x - (i+1)*SUB), dz = Math.max(j*SUB - p.z, 0, p.z - (j+1)*SUB); return Math.hypot(dx, dz); };
  const drop = g => { scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); };
  function* build(k, e) {                    // detailed tile
    if (near.get(k) !== e) return;           // the viewer jumped away before the work began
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
    scene.add(g); e.ready = true; const F = far.get(k); if (F) F.visible = false; ctx.shadowsDirty = true;
  }
  function* buildFar(d) {
    const order = Object.keys(d).sort((a, b) => dist(a, ctx.focus) - dist(b, ctx.focus));
    for (const k of order) { const [i, j] = k.split(',').map(Number), g = new THREE.Group(); g.position.set(i*SUB, 0, j*SUB); g.userData.k = k;
      for (const f of ctx.far) yield* f(d[k], g); if (!g.children.length) continue; g.updateMatrixWorld(); ctx.terrain?.settle(g, i*SUB, j*SUB); far.set(k, g); g.visible = !near.get(k)?.ready; scene.add(g); delete d[k]; }
    ctx.shadowsDirty = true; ctx.farReady = true;
  }
  const run = ms => { const t = performance.now(); while (jobs.length && performance.now() - t < ms) if (jobs[0].next().done) jobs.shift(); ctx.busy = jobs.length > 0; };
  function plan() {
    const p = ctx.focus, h = camera.position.y, r = ctx.mode === 'walk' ? (ctx.zone?.reach ?? (ctx.viewHigh ? 520 : 330)) : h > 900 ? -1 : 450;
    for (const [k, e] of near) if (dist(k, p) > Math.max(r, 330) + 420) { near.delete(k); if (e.ready) { e.off?.(); e.off = null; drop(e.g); const F = far.get(k); if (F) F.visible = true; ctx.shadowsDirty = true; } }
    if (r < 0) return; const want = [];
    for (let i = Math.floor((p.x-r)/SUB); i <= Math.floor((p.x+r)/SUB); i++) for (let j = Math.floor((p.z-r)/SUB); j <= Math.floor((p.z+r)/SUB); j++) { const k = i+','+j; if (dist(k, p) <= r && !near.has(k)) want.push(k); }
    want.sort((a, b) => dist(a, p) - dist(b, p));
    for (const k of want) { if (!tiles.subs.has(k)) { const [i, j] = k.split(',').map(Number); tiles.load(tiles.key(i*SUB, j*SUB)); continue; } const e = {}; near.set(k, e); jobs.unshift(build(k, e)); }
  }
  ctx.nearTiles = near; ctx.farTiles = far;
  // First view: build the tiles around the start before the curtain opens
  await tiles.ensure(ctx.focus.x, ctx.focus.z, 330); plan(); while (jobs.length) { run(40); await new Promise(r => setTimeout(r, 0)); }
  if (ctx.zone) ctx.farReady = true; else ctx.json('far').then(d => jobs.push(buildFar(d))).catch(e => console.warn('far view', e.message));
  let t = 0; return dt => { if ((t += dt) > .25) { t = 0; plan(); } run(ctx.farReady ? 5 : 8); };
}
