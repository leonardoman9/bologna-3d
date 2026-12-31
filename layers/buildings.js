import * as THREE from 'three';
import { MeshBuilder } from '../lib/meshbuilder.js';
import { facadeMaterial, pavingMaterial, WINDOW_LIGHT } from '../lib/facade.js';
import { openable } from '../lib/openings.js';
import { inPoly } from '../lib/geo.js';
import { fallings } from '../lib/falling.js';
import { heights, porticoSteps } from '../lib/portico.js';
import { trimBuilding, closed, boardMaterial, boards } from '../lib/portico-trim.js';
import { detailSteps } from '../lib/facade-detail.js';
import { drape } from '../lib/terrain.js';
import { buildingsFar } from '../lib/far-geo.js';
import { batchIndexed, showRange } from '../lib/cell-batch.js';
import { surfaceSteps, surfaceFrame, createGeometry } from '../lib/breach-geometry.js';
import { damageStore } from '../lib/breach-store.js';
import { createSpaces, buildingId } from '../lib/breach-spaces.js';
import { destructionOn } from '../lib/damage-switch.js';
const col = a => a.map(h => new THREE.Color(h));
const OLD = col(['#cf8160', '#dca06c', '#c9735a', '#e0b77e', '#c27a5e', '#e3c090', '#d68f6c', '#dcab7a', '#cb8468', '#e6cda3', '#bf6a54', '#dfc4a0']);
const NEW = col(['#dfc9a6', '#d9b48c', '#c98d6d', '#e6d9c2', '#cfa27c', '#d8cdb9', '#c47d62', '#e3c79a', '#bfb5a4', '#d39f7f', '#e9dfcd', '#b98a70']);
const PLAIN = col(['#c9c3b6', '#b9b4a8', '#d3c8b2', '#b6a18c', '#c5b9a6', '#aeb0ad']), BRICK = col(['#b27a5c', '#a97155', '#ba8465']);
const TILES = col(['#b57355', '#bd7d5c', '#aa6b50', '#c08a68', '#b07c62']), GRAVEL = col(['#a9a49a', '#b8b1a4', '#9d9a93', '#b3a792']);
const pick = (l, r, k) => l[Math.floor(((r * k) % 1) * l.length)];
// style: 0 old town, 1 modern pitched, 2 modern flat, 3 industrial, 4 church (or palace) brick, 5 tower, gate, wall
const BENTIVOGLIO = new THREE.Color('#bd876a');
const wallOf = (st, r) => pick(st === 0 ? OLD : st < 3 ? NEW : st === 3 ? PLAIN : BRICK, r, 13);
const paintOf = new Map(), own = h => paintOf.get(h) || paintOf.set(h, new THREE.Color(h)).get(h);      // a front whose colour is known (tools/patch-moline.mjs)
const roofOf = (st, r) => pick(st === 2 || st === 3 ? GRAVEL : TILES, r, 29);

export async function add(ctx) {
  // Buildings load before the breach layer: boot A's store + B's geometry here, before any cell is
  // built, so every shell/fine/detail range registers against the real records from the start.
  const store = damageStore(ctx);
  const geometry = ctx.breachGeometry || createGeometry(ctx, store);
  store.geometry = geometry;
  ctx.breachGeometry = geometry;
  ctx.damageStore ||= store;
  ctx.breach ||= {};
  ctx.breach.store ||= store;
  // Boot the spatial model with the store, before any tile/cell registers surfaces against it.
  const spaces = store.spaces || createSpaces(ctx, store);
  store.spaces = spaces; ctx.spaces ||= spaces; ctx.breach.spaces ||= spaces;
  ctx.facade = facadeMaterial(ctx.uniforms);
  ctx.reflect?.(ctx.facade, { base: .07, rim: .6, rough: .03, mask: 'gGlass' });      // only the window panes
  const paving = pavingMaterial(ctx.uniforms), boardMat = boardMaterial(ctx.uniforms);
  // Two levels of detail inside a detailed tile. The shell (walls, roofs) is always there. Porticoes, balconies, awnings and so on
  // are real geometry only in cells near the camera, built on demand; further away the arches are painted on a flat wall.
  const CELL = 100, cells = new Set();
  ctx.boardMaterial = boardMat;
  const cellOf = (e, b) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of b.p[0]) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const k = Math.floor((x0+x1)/2/CELL) + ',' + Math.floor((z0+z1)/2/CELL); let c = e.cells.get(k); if (!c) e.cells.set(k, c = { list: [], x0, z0, x1, z1, paint: new MeshBuilder(), fine: null, state: 0 });
    c.list.push(b); c.x0 = Math.min(c.x0, x0); c.z0 = Math.min(c.z0, z0); c.x1 = Math.max(c.x1, x1); c.z1 = Math.max(c.z1, z1); return c; };
  // A building with openings at street level: whole walls above, and below only the closed stretches
  function shell(B, paint, b, wall, kind, seed) {
    const { porch, T } = heights(b); B.center(b.p[0]); paint.center(b.p[0]);
    b.p.forEach((ring, ri) => ring.forEach((a, i) => { if (!ri && b.bare?.has(i)) return;      // a hand-made place draws this wall
      const c = ring[(i+1)%ring.length], w = b.w[ri][i], k = kind ?? (w === '2' ? 3 : (w === '1' ? 2 : porch ? 12 : 1) + (b.pal ? .25 : b.gf.look && w === '1' ? .06 : 0)), L = Math.hypot(c[0]-a[0], c[1]-a[1]), parts = closed(b, ri, i, L);
      if (!parts) return B.wall(a, c, 0, b.h, wall, k, seed);
      const P = u => [a[0]+(c[0]-a[0])*u/L, a[1]+(c[1]-a[1])*u/L]; if (b.h > T + .02) B.wall(a, c, T, b.h, wall, k, seed);
      for (const [u, v] of parts) B.wall(P(u), P(v), 0, T, wall, k < 3 && k >= 2 ? k + 10 : k, seed, b.h);
      for (const [r, e, u, v, t] of b.gf.o) if (r === ri && e === i && t < 4) paint.wall(P(u), P(v), 0, T, wall, 2, seed, Math.max(b.h, 7)); }));
  }
  const mesh = (B, mat, shadow = true) => { const m = new THREE.Mesh(B.geometry(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
  // Registering the walls of a house as breakable takes milliseconds, and a street has hundreds: the builders stop for a
  // frame every SLICE ms instead of doing them all at once (long freezes while driving). Each registration runs inside
  // store.spread: a blast that comes between two slices finishes it before looking for walls (lib/breach-store.js).
  const SLICE = 2;
  const due = since => performance.now() - since > SLICE;
  // the ground a mesh covers, for store.spread (the slope moves only heights, so before or after levelling is the same)
  const boxOf = (...meshes) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const m of meshes) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const q = g.boundingBox; b[0] = Math.min(b[0], q.min.x + m.position.x); b[1] = Math.min(b[1], q.min.z + m.position.z); b[2] = Math.max(b[2], q.max.x + m.position.x); b[3] = Math.max(b[3], q.max.z + m.position.z); }
    return Number.isFinite(b[0]) ? b : null;
  };
  // surfacesFromRecords, stopping for a frame between two walls when the slice is over. since: [start of this slice]
  function* surfaces(records, meshes, opts, since) {
    const it = surfaceSteps(geometry, records, meshes, opts);
    while (!it.next().done) if (due(since[0])) { yield; since[0] = performance.now(); }
  }
  // Level a piece on the slope before it goes into its finished tile, a little at a time: added as it is, the tile would do it
  // all in the same frame (g.add in layers/stream.js). A tile still being built does it itself.
  function* level(g, o) {
    const T = ctx.terrain; if (!T || g.add === THREE.Group.prototype.add) return;
    const ms = []; o.traverse(m => { if (m.isMesh && !m.isInstancedMesh) ms.push(m); }); yield* store.spread(T.settleSteps(o), boxOf(...ms)); yield;
    const flat = []; o.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.renderOrder < 0) flat.push(m); });
    for (const m of flat) { [m.geometry] = yield* drape(T, m.geometry); m.userData.draped = true; yield; }
  }
  ctx.detail.push(function* (t, g, e) {
    const geo = geometry;
    let B = new MeshBuilder(), n = 0; e.cells = new Map(); let pending = []; const paintRanges = new Map();
    function* registerRanges(meshObj, list) {
      if (!geo) return;
      const since = [performance.now()];
      for (const p of list) {
        if (!p.count) continue;
        yield* surfaces([p.b], [meshObj], { first: p.first, count: p.count, role: 'facade' }, since);
        if (due(since[0])) { yield; since[0] = performance.now(); }
      }
    }
    function* flush() {
      if (!B.idx.length) { pending = []; return; }
      const m = mesh(B, ctx.facade), list = pending; g.add(m); pending = []; B = new MeshBuilder();
      yield* store.spread(registerRanges(m, list), boxOf(m));
    }
    const quad = b => (b.p[0][0][0] % 500 + 500) % 500 < 250 ? ((b.p[0][0][1] % 500 + 500) % 500 < 250 ? 0 : 1) : ((b.p[0][0][1] % 500 + 500) % 500 < 250 ? 2 : 3);
    const sorted = [...t.b].sort((a, b) => quad(a) - quad(b)); let q = 0;
    for (const b of sorted) {
      if (quad(b) !== q || B.idx.length > 160000) { yield* flush(); q = quad(b); yield; }
      const st = b.st, wall = b.col ? own(b.col) : b.gf?.look ? BENTIVOGLIO : wallOf(b.pal ? 4 : st, b.r), roof = roofOf(st, b.r), flat = st === 2 || st === 3;
      const kind = b.pal ? null : st === 4 ? 4 : b.k === 'gate' || b.k === 'tower' || b.k === 'wall' ? 5 : st === 3 ? 3 : null, tower = b.k === 'gate' || b.k === 'wall';
      const opt = { wall, roof, kind, flat, slope: flat || tower || b.mer ? 0 : b.k === 'tower' ? .25 : b.p[0].length > 40 ? .3 : .4, y0: b.k === 'roof' ? b.h - .4 : 0 };
      const c = b.gf || b.k === 'house' ? cellOf(e, b) : null;
      const start = B.idx.length;
      const paintStart = c?.paint ? c.paint.idx.length : 0;
      if (b.gf) { shell(B, c.paint, b, wall, kind, b.r); flat ? B.flat(b.p, b.h, roof, b.r, -1) : B.roof(b.p, b.h, roof, b.r, opt.slope); } else B.building(b, opt);
      if (tower || b.mer) b.p.forEach(r => B.merlons(r, b.h, wall));
      if (c?.paint) paintRanges.set(b, { first: paintStart, count: c.paint.idx.length - paintStart });
      pending.push({ b, first: start, count: B.idx.length - start });
      if (++n % 12 === 0) yield;
    }
    yield* flush(); yield;
    // The far paint of every 100 m cell is one static mesh per tile sharing ctx.facade: merge them into a single mesh
    // and keep a range of the index buffer for each cell (collapsed to 0 while its fine version is drawn), like the far walls.
    const farCells = [], farGeos = [];
    for (const c of e.cells.values()) { if (c.paint.idx.length) { farCells.push(c); farGeos.push(c.paint.geometry()); } c.paint = null; c.g = g; }
    if (farCells.length) {
      const batch = batchIndexed(farGeos), G = new THREE.BufferGeometry();
      for (const name in batch.attributes) { const a = batch.attributes[name]; G.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized)); }
      G.setIndex(new THREE.BufferAttribute(batch.index, 1)); G.computeBoundingSphere();
      const far = new THREE.Mesh(G, ctx.facade); far.castShadow = true; far.receiveShadow = true; g.add(far);
      // the ranges are declared before the surfaces, so that holes and derived copies follow the cell's level of detail
      const gates = farCells.map((c, i) => geo?.gateRange?.(far, batch.ranges[i].at, batch.ranges[i].count));
      if (geo) yield* store.spread((function* () {
        const since = [performance.now()];
        for (let i = 0; i < farCells.length; i++) {
          const c = farCells[i], rg = batch.ranges[i];
          for (const b of c.list) {
            if (due(since[0])) { yield; since[0] = performance.now(); }
            // only this building's own ground-floor paint range: a whole-cell range would let another
            // building's wall plane (different colour/seed) be registered as this facade's face
            const pr = paintRanges.get(b); if (!pr || !pr.count) continue;
            yield* surfaces([b], [far], { first: rg.at + pr.first, count: pr.count, role: 'facade' }, since);
          }
        }
      })(), boxOf(far));
      for (let i = 0; i < farCells.length; i++) { const c = farCells[i]; c.far = far; c.farShown = true; c.showFar = on => { if (c.farShown === on) return; c.farShown = on; gates[i] ? geo.showGate(gates[i], on) : showRange(G.index, batch.ranges[i], on); }; }
      for (const q of farGeos) q.dispose();
    }
    for (const c of e.cells.values()) cells.add(c);
    const off = e.off; e.off = () => { off?.(); for (const c of e.cells.values()) { cells.delete(c); c.state = -1; c.giveUp?.(); dropDetail(c); c.lamps?.forEach(l => l.remove?.()); } };
  });
  // Is this spot in front of a wall really open air, or covered by the house next door?
  const free = (x, z, b) => { for (const o of ctx.geo.solid.near(x, z)) if (o !== b && o.h > 2.5 && inPoly(x, z, o.p)) return false; return true; };
  // Support interval of an attachment on the nearest facade edge, in the real store record's frame/id.
  // The attachment's own building is preferred so two adjacent houses never exchange supports.
  function supportAt(list, maps, x, z, y, w, h, prefer = null) {
    const scan = cands => {
      let best = null;
      for (const b of cands) for (let ri = 0; ri < b.p.length; ri++) for (let i = 0; i < b.p[ri].length; i++) {
        const ring = b.p[ri], a = ring[i], c = ring[(i + 1) % ring.length]; if (!c) continue;
        const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < .4) continue;
        const ux = dx / L, uz = dz / L, u = Math.max(0, Math.min(L, (x - a[0]) * ux + (z - a[1]) * uz));
        const px = a[0] + ux * u, pz = a[1] + uz * u, d = Math.hypot(x - px, z - pz);
        if (best && d >= best.d) continue;
        const S = maps.get(b)?.get(`${ri}:${i}`); if (!S) continue;
        best = { d, S };
      }
      return best;
    };
    const best = (prefer ? scan([prefer]) : null) || scan(list);
    if (!best || best.d > 2.5) return null;
    const S = best.S, fr = surfaceFrame(S), u = (x - fr.ox) * fr.tx + (z - fr.oz) * fr.tz;
    const half = Math.max(.2, w / 2), hh = Math.max(.2, h / 2);
    return { surfaceId: S.id, supports: [{ surfaceId: S.id, u0: u - half, u1: u + half, y0: y - hh, y1: y + hh }], owners: S.owners || [] };
  }
  function* fine(c) {                        // the nearby version of one cell
    const geo = geometry;
    const B = new MeshBuilder(), floor = new MeshBuilder(), shops = [], anchors = [], lamps = []; let n = 0, pending = []; B.parts = [];
    for (const b of c.list) { const wall = b.col ? own(b.col) : b.gf?.look ? BENTIVOGLIO : wallOf(b.pal ? 4 : b.st, b.r); B.center(b.p[0]); const [, ax, az] = B.marks.at(-1); const start = B.idx.length;
      const hang0 = B.hang?.length || 0, shops0 = shops.length;
      if (b.gf) { yield* porticoSteps(B, floor, b, wall, lamps, shops); yield; } trimBuilding(B, b, wall, shops, free);
      if (B.hang) for (let k = hang0; k < B.hang.length; k++) B.hang[k].b ||= b;
      for (let k = shops0; k < shops.length; k++) shops[k].b ||= b;
      pending.push({ b, first: start, count: B.idx.length - start }); while (anchors.length < shops.length) anchors.push([ax, az]); if (++n % 3 === 0) yield; }
    if (c.state < 0) return; const G = new THREE.Group(); yield;
    let maps = new Map();
    // a cell given up half way leaves no wall behind in the damage store
    const giveUp = () => { c.giveUp = null; G.traverse(o => { if (o.isMesh) ctx.breachGeometry?.unregisterMesh?.(o); o.geometry?.dispose(); }); };
    c.giveUp = giveUp;      // the job of an unloaded cell is dropped without running again
    if (B.idx.length) { const m = mesh(B, ctx.facade); G.add(m);
      yield* store.spread((function* () {
      const since = [performance.now()];
      for (const p of pending) { if (due(since[0])) { yield; since[0] = performance.now(); } if (c.state < 0) return; if (!p.count) { maps.set(p.b, new Map()); continue; } const map = new Map();
        // the inner walls of a portico lie in the same triangles: one index serves them all (built anew if a cut changed the mesh meanwhile)
        let indexCache = new WeakMap(), drawn = '';
        const shared = () => { const g = m.geometry, now = `${g.id}:${g.attributes.position.version}:${g.index?.version}`; if (now !== drawn) { drawn = now; indexCache = new WeakMap(); } return indexCache; };
        yield* surfaces([p.b], [m], { first: p.first, count: p.count, indexCache: shared(), role: 'facade', onSurface: (rec, ri, i, S) => map.set(`${ri}:${i}`, S) }, since); maps.set(p.b, map);
        // portico inner walls (gf.i, collider kind 3) are drawn inside this fine mesh, not on the footprint edge:
        // register each one as a facade surface of the real building so a hit cuts the real wall instead of an empty record.
        if (p.b.gf?.i?.length) for (const seg of p.b.gf.i) {
          if (!seg || seg[4] === 3) continue; const [x0, z0, x1, z1] = seg;
          const fake = { ...p.b, p: [[[x0, z0], [x1, z1]]], w: [['0']], y0: -1.6 };
          if (geo) yield* surfaces([fake], [m], { first: p.first, count: p.count, indexCache: shared(), role: 'facade', kind: 3, ownerOf: () => buildingId(p.b), buildingRef: p.b, y0: -1.6, y1: p.b.h }, since);
        }
      }
      })(), boxOf(m));
    }
    if (c.state < 0) return giveUp();
    yield;
    if (floor.idx.length) { const m = mesh(floor, paving, false); m.renderOrder = -6; G.add(m); } const hang = (B.hang || []).map(q => Object.assign(q, { mesh: G.children[0] })); if (shops.length) { const m = new THREE.Mesh(boards(shops, anchors), boardMat); m.receiveShadow = true; G.add(m);
      for (const s of shops) if (s.to > s.from) hang.push({ kind: 'board', mesh: m, from: s.from, to: s.to, x: s.F.x(s.u, -.1), z: s.F.z(s.u, -.1), y: s.y, w: s.w, h: .42, d: .08, color: new THREE.Color(0x3a2a20), yaw: Math.atan2(-s.F.u[1], s.F.u[0]), nx: -s.F.v[0], nz: -s.F.v[1] }); }
    if (geo) yield* store.spread((function* () {
      let since = performance.now();
      for (const q of hang) {
        if (!q.mesh || q.from == null || q.to == null || q.to <= q.from) continue;
        if (due(since)) { yield; if (c.state < 0) return; since = performance.now(); }
        const sup = supportAt(c.list, maps, q.x, q.z, q.y, q.w || 1, q.h || 1, q.b || null); if (!sup) continue;
        geo.registerAttachment({ id: `${sup.surfaceId}:${q.kind}:${Math.round(q.x * 100)},${Math.round(q.y * 100)},${Math.round(q.z * 100)}`, kind: q.kind, surfaceId: sup.surfaceId, owners: sup.owners, supports: sup.supports, mesh: q.mesh, vertexRange: { from: q.from, to: q.to } });
      }
    })(), B.idx.length ? boxOf(G.children[0]) : null);
    if (c.state < 0) return giveUp();
    c.hang = hang;      // a blast while the steps below run strips it already
    yield* level(c.g, G);
    if (c.state < 0) { c.hang = null; return giveUp(); }
    c.giveUp = null; c.fine = G; c.g.add(G); c.state = 2; c.parts = B.parts; c.mesh = B.idx.length ? G.children[0] : null; c.far && c.showFar(false); if (c.d < 160) ctx.shadowsDirty = true;
    c.lamps = ctx.lights?.add ? lamps.map(([x, y, z]) => ctx.lights.add({ x, y, z, color: '#ffb765', intensity: 1.3, radius: 6, night: true, glow: 1 })).filter(Boolean) : null;
    for (const q of hang) if (fallen.has(keyOf(q))) strip(q);
    ctx.onFine?.(c);      // columns broken earlier stay broken (layers/colonne.js)
  }
  // With «Dettagli facciate», the cells within a few steps: sills, shutters and rafters (lib/facade-detail.js), a mesh of their own
  function* detail(c) {
    const geo = geometry;
    const B = new MeshBuilder(), collect = [], ranges = []; let n = 0;
    for (const b of c.list) { const start = B.idx.length; yield* detailSteps(B, b, b.col ? own(b.col) : b.gf?.look ? BENTIVOGLIO : wallOf(b.pal ? 4 : b.st, b.r), free, collect); ranges.push({ b, first: start, count: B.idx.length - start }); if (++n % 2 === 0) yield; }
    if (c.state < 0 || !c.fine || !B.idx.length) { c.detailing = false; return; }
    // held: over walls already holed, registering the trim cuts it, and what is left of it stays hidden with it
    const trim = c.detail = mesh(B, ctx.facade); trim.visible = false; trim.userData.held = true;      // c.detailing stays true until it is in
    yield; yield* level(c.g, trim);
    if (c.detail !== trim) { c.detailing = false; return; }
    c.g.add(trim); c.detailing = false; yield;
    if (c.detail !== trim) return;
    if (geo) yield* store.spread((function* () {
      const maps = new Map();
      const since = [performance.now()];
      for (const r of ranges) { if (due(since[0])) { yield; since[0] = performance.now(); } if (c.detail !== trim) return;
        if (!r.count) { maps.set(r.b, new Map()); continue; } const map = new Map(); yield* surfaces([r.b], [trim], { first: r.first, count: r.count, role: 'facade', onSurface: (rec, ri, i, S) => map.set(`${ri}:${i}`, S) }, since); maps.set(r.b, map); }
      for (const q of collect) {
        if (due(since[0])) { yield; if (c.detail !== trim) return; since[0] = performance.now(); }
        if (!q.faces?.[0]?.count) continue;
        const S = maps.get(q.b)?.get(`${q.ri}:${q.i}`); if (!S) continue;
        const ring = q.b.p[q.ri], a = ring[q.i], c2 = ring[(q.i + 1) % ring.length], dx = c2[0] - a[0], dz = c2[1] - a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
        const fr = surfaceFrame(S);
        const uInS = u => { const wx = a[0] + ux * u, wz = a[1] + uz * u; return (wx - fr.ox) * fr.tx + (wz - fr.oz) * fr.tz; };
        const supports = q.supports.map(s => { const ua = uInS(s.u0), ub = uInS(s.u1); return { surfaceId: S.id, u0: Math.min(ua, ub), u1: Math.max(ua, ub), y0: s.y0, y1: s.y1 }; });
        const f = q.faces[0];
        geo.registerAttachment({ id: `${S.id}:${q.kind}:${f.first}`, kind: q.kind, surfaceId: S.id, owners: S.owners || [], supports, faces: [{ mesh: trim, first: f.first, count: f.count }] });
      }
    })(), boxOf(trim));
    if (c.detail !== trim) return;
    trim.userData.held = false; trim.visible = true; for (const o of c.g.children) if (o.userData.srcMesh === trim) o.visible = true;
    if (c.d < 24) ctx.shadowsDirty = true;
  }
  const dropDetail = c => { if (!c.detail) return; ctx.breachGeometry?.unregisterMesh?.(c.detail); c.g.remove(c.detail); c.detail.geometry.dispose(); c.detail = null; };
  const NEAR = ctx.touch ? 70 : 150, jobs = [], queue = { left: 0, waited: 0 }; let tick = 0;
  ctx.porticoCells = cells;
  // what has come off a wall stays off when its cell is drawn again (it is put back only far out of sight)
  const fallen = new Map(), keyOf = q => `${q.kind},${Math.round(q.x * 10)},${Math.round(q.y * 10)},${Math.round(q.z * 10)}`;
  const strip = q => { q.gone = true; const a = q.mesh?.geometry.attributes.position; if (!a) return false;
    for (let i = q.from + 1; i < q.to; i++) a.array.copyWithin(i * 3, q.from * 3, q.from * 3 + 3); a.needsUpdate = true; return true; };
  (ctx.menders ||= []).push(far => { for (const [k, [x, z]] of fallen) if (far(x, z)) fallen.delete(k); });
  fallings(ctx);
  // balconies, awnings, pipes and boards near a blast come off the wall and fall into the street
  ctx.balconies = { hit(x, y, z, r = 4) {
    store.settle([x - r - 3, z - r - 3, x + r + 3, z + r + 3]);      // a cell being registered hangs its balconies at the end
    let n = 0;
    for (const c of cells) for (const q of c.hang || []) {
      if (q.gone || q.kind === 'balcony' && !destructionOn() || Math.hypot(q.x - x, q.z - z, (q.y - y) * .6) > r) continue; n++; fallen.set(keyOf(q), [q.x, q.z]);
      if (!strip(q)) continue;
      ctx.fittings?.drop(q);
    }
    return n;
  } };
  const drop = c => {
    dropDetail(c);
    if (c.fine) {
      const geo = ctx.breachGeometry;
      if (geo) { const ms = []; c.fine.traverse(o => { if (o.isMesh) ms.push(o); }); for (const m of ms) geo.unregisterMesh?.(m); }
      c.g.remove(c.fine); c.fine.traverse(o => o.geometry?.dispose());
    }
    c.fine = null; c.parts = c.mesh = c.hang = null; c.state = 0; ctx.onFine?.(c);
    c.far && c.showFar(true);      // holes made meanwhile are already in the far copy (lib/breach-geometry.js, gates)
    c.lamps?.forEach(l => l.remove?.()); c.lamps = null;
  };
  // Which cell is built first: the one nearest to where one will be in a moment, so that at the wheel the street ahead
  // comes before the one just left. Standing still it is simply the nearest.
  let px = NaN, pz = NaN, since = 0; const LEAD = 1.5;      // seconds looked ahead
  const update = dt => {
    since += dt;
    if ((tick += dt) > .2) { tick = 0; const p = ctx.camera.position, g = ctx.gfx;
      let ax = 0, az = 0; { const vx = (p.x - px) / since, vz = (p.z - pz) / since; if (Math.hypot(vx, vz) < 60) { ax = vx * LEAD; az = vz * LEAD; } px = p.x; pz = p.z; since = 0; }      // (the first time and after a jump: no lead)
      const R = g ? g.facadeRange() : ctx.quality < 2 ? Math.min(NEAR, 90) : NEAR, detailOn = (g ? g.values.detail : !!ctx.fine) && !ctx.fluidDrive?.active, DR = g ? g.detailRange() : 45;
      for (const c of cells) { c.d = Math.hypot(Math.max(c.x0 - p.x, 0, p.x - c.x1), p.y > 60 ? p.y - 60 : 0, Math.max(c.z0 - p.z, 0, p.z - c.z1));
        c.w = Math.hypot(Math.max(c.x0 - p.x - ax, 0, p.x + ax - c.x1), Math.max(c.z0 - p.z - az, 0, p.z + az - c.z1));
        if (c.state === 0 && c.d < R) { c.state = 1; jobs.push({ c, it: fine(c) }); } else if (c.state === 2 && c.d > R + 60) drop(c);
        if (detailOn && c.state === 2 && c.d < DR && !c.detail && !c.detailing) { c.detailing = true; jobs.push({ c, it: detail(c) }); } else if (c.detail && (!detailOn || c.d > DR + 30)) dropDetail(c); }
      if (jobs.length > 1) { const first = jobs[0]; jobs.sort((a, b) => a.c.w - b.c.w); if (first.on && jobs[0] !== first) { jobs.splice(jobs.indexOf(first), 1); jobs.unshift(first); } } }
    const budget = ctx.streamBudget; if (!jobs.length || (budget && !budget.open(queue, 2.5))) return;
    const t = performance.now(), ms = budget ? queue.left : 2.5; do { const j = jobs[0]; j.on = true; if (j.c.state < 0) j.it.return(); if (j.c.state < 0 || j.it.next().done) jobs.shift(); } while (jobs.length && performance.now() - t < ms);
    budget?.used(performance.now() - t);
  };

  // Far version: plain blocks; windows are drawn from world position, so they cost no extra data
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = ctx.uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.)).xyz; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vW, vN; float wl; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ wl = 0.; if (abs(vN.y) < .3) { vec2 p = vec2(dot(vW.xz, vec2(-vN.z, vN.x))/3.1, vW.y/3.4), f = fract(p), a = fwidth(p)+.001; float far = clamp(1.3-max(a.x,a.y)*1.2, 0., 1.);
  float w = smoothstep(.30-a.x,.30+a.x,f.x)*smoothstep(.70+a.x,.70-a.x,f.x)*smoothstep(.22-a.y,.22+a.y,f.y)*smoothstep(.75+a.y,.75-a.y,f.y);
  w = mix(.19, w, far); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09,.1,.11), w*.85); wl = w*mix(.3, step(.66, h21(floor(p)+floor(vN.xz*7.))), far);
  wl *= (1.+clamp(1.3-24.*max(a.x,a.y), 0., 1.)*.55*(abs(f.x-.5)-.10))*mix(1., .35+1.3*h21(floor(p)*1.7+3.), far); } }      // up close the middle of the pane is a little darker than its sides, on the whole as bright`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.,.6,.28)*wl*uNight*.9*${WINDOW_LIGHT};`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (!gl_FrontFacing) gl_FragColor.rgb = vec3(.16,.12,.09);');
  };
  m.userData.inside = true;      // two-sided while something is open, the back bare plaster (lib/breach-switch.js)
  openable(m);
  // Far buildings: plain boxes and roof triangles. The buffers are computed by lib/far-geo.js (pure over arrays), so
  // the world worker builds them for the whole city and the main thread only wraps them in a BufferGeometry; without
  // Workers the same function runs here, in the tile generator. aAnchor is relative to the tile, like the positions.
  const farGeometry = q => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(q.nor, 4, true)); G.setAttribute('color', new THREE.BufferAttribute(q.col, 4, true)); G.setAttribute('aAnchor', new THREE.BufferAttribute(q.anc, 2)); G.setIndex(new THREE.BufferAttribute(q.idx, 1)); return G; };
  const farMesh = q => { if (!q) return null; const o = new THREE.Mesh(farGeometry(q), m); o.castShadow = o.receiveShadow = true; return o; };
  const farBuild = function* (t, g) {
    const o = farMesh(buildingsFar(t, THREE)); if (!o) return; g.add(o); yield;
  };
  farBuild.worker = 'far-buildings'; farBuild.payload = t => ({ b: t.b }); farBuild.build = q => farMesh(q);
  ctx.far.push(farBuild);
  return update;
}
