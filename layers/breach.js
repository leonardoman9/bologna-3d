// Breaches in ordinary facades. The first serious blow takes that stretch of wall out of the merged city geometry and puts a
// deformable one in its place (lib/breach-wall.js): dents, fallen plaster and cracks, then bricks come out, adding up blow after
// blow, until there is a real hole with the thickness of the wall, a furnished room behind it (lib/breach-room.js) and, when it
// is wide enough, a way in for walkers and cars. Collision walls are split round the opening. Bricks, glass and awnings that
// come down are rigid bodies (lib/debris-pieces.js); the heap left at the foot of the wall is solid too: walkers and vehicles climb
// over it, loose things rest on it. Monuments, palaces, listed places and rooms of other layers are never marked.
// Nothing runs and nothing is drawn until a wall is hit.
import * as THREE from 'three';
import { prewarm } from '../lib/prewarm.js';
import { Pieces, chipPile } from '../lib/debris-pieces.js';
import { facadeMaterial } from '../lib/facade.js';
import { inPoly } from '../lib/geo.js';
import { Wall, damagedMaterial, brickColour, THICK, h2 } from '../lib/breach-wall.js';
import { insideMaterial, buildRoom, furnish, furniture, depthAt, roomKind, doorSpan } from '../lib/breach-room.js';
import { nearRoom } from '../lib/openings.js';
import { damageVehicle } from '../lib/vehicle-damage.js';
import { WALLS as PAINTED } from './graffiti.js';
import { prewarmShatter } from '../lib/shatter.js';
import { workQueue } from '../lib/tower-recut-queue.js';
import { damageStore, crashEnergy } from '../lib/breach-store.js';
import { createSpaces, buildingId, pointInRings } from '../lib/breach-spaces.js';
import { createSpaceRooms } from '../lib/breach-space-rooms.js';
import { destructionOn } from '../lib/damage-switch.js';

const MAX = 24, SERIOUS = 4000;      // momentum (kg m/s): a car at 11 km/h
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rand = Math.random;

export async function add(ctx) {
  const { scene, geo } = ctx;
  const store = damageStore(ctx);
  // Behind a hole there is the true inside of a hand-made place, or thick dark masonry: never a generated room in a house
  // a place has built in (lib/breach-curated.js: sealed). `true` keeps the wall shut.
  const realBehind = (x, z, nx, nz, up) => !!ctx.handMade?.some(inside => inside(x - nx * 1.2, z - nz * 1.2, up));
  store.shut = (S, event) => {
    const b = S.buildingRef, c = ctx.curated; if (!c || !b?.p || !S.a || !S.b) return false;
    const x = event.x ?? event.point?.x, z = event.z ?? event.point?.z; if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], l = Math.hypot(dx, dz) || 1;
    let nx = -dz / l, nz = dx / l;
    if (event.dir && nx * event.dir.x + nz * event.dir.z > 0) { nx = -nx; nz = -nz; }
    const up = Math.max(.5, Math.min(4, event.y ?? 1.2));
    if (realBehind(x, z, nx, nz, up) || !c.sealed(b)) return false;
    if (event.blast) c.breakShut(x, up, z, nx, nz);
    return true;
  };       // unique owner of damage state, journal and restore (lib/breach-store.js)
  const spaces = store.spaces || createSpaces(ctx, store);
  store.spaces = spaces; ctx.spaces ||= spaces;   // single spatial model for floors, ledges and solid intervals
  const list = [], stats = { hits: 0, breaches: 0, holes: 0, bricks: 0, ms: 0 };
  function reportError(phase, err, info) {
    try {
      if (typeof ctx.reportLayerError === 'function') ctx.reportLayerError('breach', phase, err, info);
      else if (typeof console !== 'undefined' && console.error) console.error('layer breach', phase, err);
    } catch {}
  }
  const materials = { facade: ctx.facade, damaged: damagedMaterial(facadeMaterial(ctx.uniforms)), inside: insideMaterial(ctx.uniforms) };
  // Drawn from both sides: seen from inside a breach room the damaged face is the back of the wall, and cracks/edges
  // must stay attached to a visible surface instead of floating in the opening.
  materials.damaged.side = THREE.DoubleSide;
  const rubble = new Pieces(ctx, [40, 90, 170]), queue = [], near = [], color = new THREE.Color(), DUSTY = new THREE.Color(0xb3a58e);
  chipPile(ctx);      // the one shared set of loose chips, made with the layer: empty it is not drawn
  const geometry = ctx.breachGeometry || store.geometry || null;
  const colliderSurfaces = new WeakMap();   // collider wall -> stable store surface id (never proximity from the impact point)
  const syntheticBuildings = new WeakSet(); // local fallback owners for hand-made walls, never inserted in geo.solid
  const surfaceFromCollider = (w, x, z, y, nx, nz) => resolveColliderSurface(w, x, z, y, nx, nz);
  // C's plan/spaces/slabs -> visible rooms and physical furniture (store-native breaches); legacy Wall rooms keep their path.
  const spaceRooms = createSpaceRooms(ctx, store, spaces, geometry, materials, { onOpening: (surface, openings) => scatterOpening(surface, openings),
    onSlabBroken: (x, y, z, r, tag) => {      // pieces of a floor or ceiling the blast holed
      for (let i = 0; i < 10; i++) { const a = rand() * 6.28, d = Math.sqrt(rand()) * r; const s = rubble.add(x + Math.cos(a) * d, y - .1, z + Math.sin(a) * d, rand() * 6.28, .18 + rand() * .35, .06 + rand() * .06, .12 + rand() * .2, 2, color.set(i & 1 ? 0xb3a58e : 0x8a5c48), (rand() - .5) * 1.5, -rand(), (rand() - .5) * 1.5, 'stone', tag); if (s) s.life = 90 + rand() * 60; }
    },
    onWreck: (x, y, z, nx, nz, tag) => {      // a piece of furniture the blast took apart
      for (let i = 0; i < 4; i++) { const s = rubble.add(x + (rand() - .5) * .5, y + (rand() - .5) * .5, z + (rand() - .5) * .5, rand() * 6.28, .5 + rand() * .4, .05, .09 + rand() * .1, 2, color.set(i & 1 ? 0x6b4a2e : 0x8a5c38), nx * (1 + rand() * 2), 1 + rand() * 2, nz * (1 + rand() * 2), 'stone', tag); if (s) s.life = 90 + rand() * 60; }
    } });
  spaces.onSurfaceChange(s => { spaceRooms.syncSurface(s); ensureSharedOwnerRooms(s); });
  // wake resting debris over slab holes so it falls with the floor instead of staying suspended (lib/debris-pieces.js)
  function wakeSlabDebris(slab, polygon) {
    if (!slab) return;
    const hs = polygon ? [polygon] : (slab.holes || []);
    for (const raw of hs) {
      let h = raw; while (Array.isArray(h?.[0]) && Array.isArray(h[0][0])) h = h[0];
      if (!Array.isArray(h) || !h.length) continue;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      if (typeof h[0] === 'number') {
        for (let k = 0; k + 1 < h.length; k += 2) { x0 = Math.min(x0, h[k]); x1 = Math.max(x1, h[k]); z0 = Math.min(z0, h[k + 1]); z1 = Math.max(z1, h[k + 1]); }
      } else for (const q of h) {
        if (!Array.isArray(q) || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) continue;
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
      }
      if (!Number.isFinite(x0)) continue;
      rubble.wakeWhere((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1.2, slab.y1);
    }
  }
  spaces.onSlabChange(ev => { if (ev?.slab) { spaceRooms.syncSlab(ev.slab); wakeSlabDebris(ev.slab, ev.polygon || null); } });
  // C's doors (E/touch) and D's support graph are wired through the shared hooks when their owners expose them.
  const doorHooks = typeof spaces.onDoorChange === 'function' ? spaces.onDoorChange(() => { ctx.shadowsDirty = true; }) : null;
  if (typeof store.onChange === 'function') {
    try { store.onChange(ev => { if (ev?.type === 'restore') tryRebindSupports(); }); } catch { /* optional hook */ }
  }
  function tryRebindSupports() { try { ctx.indoorProps?.support?.rebind?.(); } catch { /* optional */ } }
  tryRebindSupports();
  // B's attachment fragments (sills, shutters, balconies) become real A debris pieces, never twice.
  const tagOfBuilding = b => !b ? null : typeof b === 'string' ? b : (Array.isArray(b.p) ? buildingId(b) : null);
  const tagOfSurface = s => tagOfBuilding(s?.buildingRef) || tagOfBuilding(s?.building) || (Array.isArray(s?.owners) ? tagOfBuilding(s.owners[0]) : null);
  const spawnedFragments = new WeakSet();
  function spawnFragment(f) {
    if (!f || spawnedFragments.has(f)) return;
    spawnedFragments.add(f);
    const bd = f.bounds, c = f.centre;
    if (!bd || !c) return;
    const w = Math.max(.06, bd.x1 - bd.x0), h = Math.max(.03, bd.y1 - bd.y0), d = Math.max(.05, bd.z1 - bd.z0);
    if (w * h * d > 6) return;
    let col = f.material?.color;
    const colAttr = f.geometry?.attributes?.color;
    if ((!col || !col.isColor) && colAttr) col = new THREE.Color(colAttr.getX(0), colAttr.getY(0), colAttr.getZ(0));
    if (!col || !col.isColor) col = new THREE.Color(0xb3a58e); else col = col.clone();
    const mass = Math.max(.25, Math.min(80, w * h * d * 1700));
    const x = c[0], y = c[1], z = c[2];
    const tag = Array.isArray(f.owners) && f.owners.length ? tagOfBuilding(f.owners[0]) : null;
    const s = rubble.add(x, y, z, rand() * 6.28, w, h, d, mass, col, (rand() - .5) * 2, 1.2 + rand() * 1.5, (rand() - .5) * 2, f.kind === 'glass' || f.kind === 'window' ? 'ceramic' : 'stone', tag);
    if (s) { s.life = 180 + rand() * 120; stats.bricks++; stats.fragments = (stats.fragments || 0) + 1; }
  }
  store.onFragments = list => { for (const f of list || []) spawnFragment(f); };
  const scattered = new Map();      // surface id -> opening ids already turned into debris/dust (no duplicates on sync)
  function contourOf(o) {
    const pick = p => {
      if (!Array.isArray(p) || !p.length) return null;
      if (Array.isArray(p[0]) && typeof p[0][0] === 'number') return p;
      if (Array.isArray(p[0]) && Array.isArray(p[0][0]) && typeof p[0][0][0] === 'number') return p[0];
      return null;
    };
    const front = pick(o?.frontPolygon) || pick(o?.polygon);
    const back = pick(o?.backPolygon) || front;
    return { front, back };
  }
  // Bricks, plaster chips and dust follow A's generated opening contour (never the old bounding box): the same visual
  // quality as Wall.blow() but driven by frontPolygon/backPolygon/polygon from the damage store.
  function scatterOpening(surface, openings) {
    if (!surface?.a || !surface?.b || !openings?.length) return;
    const open = openings.filter(o => o && !o.projectedFrom && !o.door && o.polygon && Array.isArray(o.polygon[0]));
    if (!open.length) return;
    const surfTag = tagOfSurface(surface);
    const A = surface.a, B = surface.b, dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    const nx = surface.nx ?? -tz, nz = surface.nz ?? tx;
    const evs = store.damage?.(surface.id)?.events || [], last = evs[evs.length - 1];
    const col = new THREE.Color(), DUST = new THREE.Color(0xb3a58e), PLASTER = new THREE.Color(0xd9c7a8);
    let done = scattered.get(surface.id); if (!done) scattered.set(surface.id, done = new Set());
    for (const o of open) {
      const oid = o.id || `${o.polygon.length}:${o.polygon[0]?.[0]?.toFixed(3)},${o.polygon[0]?.[1]?.toFixed(3)}`;
      if (done.has(oid)) continue; done.add(oid);
      const { front, back } = contourOf(o);
      const rings = [front, back].filter((r, i, arr) => r && arr.indexOf(r) === i);
      let cu = 0, cy = 0, n = 0;
      for (const ring of rings) for (const p of ring) { cu += p[0]; cy += p[1]; n++; }
      cu /= n || 1; cy /= n || 1;
      const wx = A[0] + tx * cu, wz = A[1] + tz * cu;
      const yAt = Number.isFinite(last?.y) ? last.y : cy;
      // perimeter-weighted samples along the real contour edges
      const edges = []; let perim = 0;
      for (const ring of rings) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > .02) { edges.push({ a, b, len, acc: perim + len }); perim += len; }
      }
      const sample = () => {
        if (!edges.length) return [cu, cy];
        const k = rand() * perim; let e = edges[edges.length - 1];
        for (let i = 0; i < edges.length; i++) if (k <= edges[i].acc) { e = edges[i]; break; }
        const t = rand(), a = e.a, b = e.b;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      const count = Math.min(28, Math.max(8, Math.round(6 + perim * 2.4)));
      for (let i = 0; i < count; i++) {
        const [u, yy] = sample();
        const k = rand();
        const w = k < .14 ? .42 : k < .55 ? .25 : .1 + rand() * .07, h = k < .14 ? .16 : .065, d = .12;
        const th = Number.isFinite(surface.thickness) && surface.thickness > 0 ? surface.thickness : .42;
        // unilateral clearance also covers the piece's own worst-case rotated footprint: never spawn inside the wall collider
        const dv = (rand() < .5 ? -1 : 1) * (th * .5 + .09 + .5 * Math.hypot(w, d) + rand() * .35), along = (rand() - .5) * .8;
        const qx = A[0] + tx * (u + along) + nx * dv, qz = A[1] + tz * (u + along) + nz * dv;
        col.copy(brickColour(rand())); if (rand() < .25) col.setHex(0xc4a98a); col.lerp(DUST, rand() * rand() * .6);
        // push away from the door/opening outward side, with a little plausible inward tumble
        const outS = rand() < .72 ? 1 : -1, push = nx * outS * (0.5 + rand() * 2.4) + tx * along * .8, pzPush = nz * outS * (0.5 + rand() * 2.4) + tz * along * .8;
        const s = rubble.add(qx, Math.max(.12, yy + (rand() - .5) * .22), qz, rand() * 6.28, w, h, d, Math.max(.15, w * h * d * 1800), col,
          push + (rand() - .5), .6 + rand() * 1.6, pzPush + (rand() - .5), 'stone', surfTag);
        if (s) s.life = 600 + rand() * 240;
        // small plaster flakes near the contour edge
        if (i % 3 === 0) {
          const pw = .06 + rand() * .12, ph = .02 + rand() * .025, pd = .04 + rand() * .08;
          col.copy(PLASTER).multiplyScalar(.82 + rand() * .3).lerp(DUST, rand() * .35);
          const s2 = rubble.add(qx + nx * (rand() - .5) * .15, Math.max(.1, yy), qz + nz * (rand() - .5) * .15, rand() * 6.28, pw, ph, pd, Math.max(.05, pw * ph * pd * 1300), col,
            nx * outS * (.4 + rand() * 1.2) + (rand() - .5), .4 + rand() * 1.1, nz * outS * (.4 + rand() * 1.2) + (rand() - .5), 'stone', surfTag);
          if (s2) s2.life = 240 + rand() * 120;
        }
      }
      // the chips that gather at the foot of the wall, on the side of the street
      { let u0 = Infinity, u1 = -Infinity; for (const q of front || []) { if (q[0] < u0) u0 = q[0]; if (q[0] > u1) u1 = q[0]; }
        if (u1 > u0) { const um = (u0 + u1) / 2, th = Number.isFinite(surface.thickness) && surface.thickness > 0 ? surface.thickness : .42;
          heap(A[0] + tx * um, A[1] + tz * um, tx, tz, nx, nz, (u1 - u0) / 2, th / 2 + .08, surfTag); } }
      // dust along the contour (same puff recipe as the legacy blow), cheap and bounded
      const fx = ctx.fx;
      if (fx?.smoke) for (let i = 0; i < Math.min(14, 4 + Math.round(perim * 1.2)); i++) {
        const [u, yy] = sample(); const outS = i % 3 ? 1 : -1;
        fx.smoke(A[0] + tx * u + nx * .15 * outS, Math.max(.2, yy), A[1] + tz * u + nz * .15 * outS,
          nx * outS * (.4 + rand() * 1.4), .15 + rand() * .5, nz * outS * (.4 + rand() * 1.4), .3 + rand() * .5, 1.4 + rand() * 1.8,
          rand() < .5 ? 0x84827f : 0x6b6a68, .24, 1.8);
      }
      ctx.audio?.play?.('rubble', .75, { x: wx, z: wz });
    }
  }
  function buildQueueError(r, gen, err) {
    if (!r) { reportError('wall-build', err, null); return; }
    r.queued = false;
    if (gen === r.gen) { r.dirty = false; r.patchDirty = false; r.pendingCore = null; }
    reportError('wall-build', err, () => ({ surfaceId: r.storeId || null, revision: r.storeId ? (store.damage(r.storeId)?.revision ?? null) : null, pending: store.pending() }));
  }
  const builds = workQueue(2, undefined, buildQueueError);      // non-critical wall rebuilds: coalesced per breach, at most 2 ms per frame eventual completion
  const landmarks = new Set(ctx.data?.buildings || []), height = (x, z) => geo.height?.(x, z) ?? 0;

  // Real masonry walls of ordinary buildings, palaces, sheds and ground-floor porticoes/inner walls for vehicles;
  // churches, towers, gates, city walls, hand-made places and painted walls are left to their own systems. Portico
  // columns and arches are collision posts owned by breakables (layers/colonne.js), never wall colliders: a wall of a
  // gf/por/lm building or a kind 3 inner wall is still a real facade and can be breached, while truly load-bearing
  // shared/party walls (kind 2) stay solid unless a blast or a through tunnel opens them. A warhead (blast) opens taller
  // houses and the fronts above porticoes too, which no vehicle can reach.
  function covers(w, blast = false, through = false) {
    const b = w?.building; if (!b || w.off) return false;
    if (b.k === 'tower') return false;      // native towers own probe/hit/cut/collapse, never a breach room
    if (w.kind === 2 && !through && !blast) return false;
    if (b.h < 2.6) return false;
    if (!blast) {
      if (!(b.k === 'house' || b.k === 'plain' || b.k === 'palace' || b.pal)) return false;
      if (b.st > 3 || b.sl || b.gf?.look || landmarks.has(b)) return false;
      if (!b.pal && b.mer) return false;
    }
    return true;
  }
  // shop rooms of other layers, and the writings of the university quarter (only non-blast hits respect them)
  function taken(x, z, nx, nz, blast) {
    if (!blast && (nearRoom(x, z, 1.5) || geo.walkIn.some(f => f(x - nx * 1.2, z - nz * 1.2)))) return true;
    if (!blast) for (const { a, b, depth = 0 } of Object.values(PAINTED))      // a rocket takes the writings with the wall { const dx = b[0] - a[0], dz = b[1] - a[1], k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - a[0] - k * dx, z - a[1] - k * dz) < depth + .8) return true; }
    return false;
  }
  // The straight stretch of masonry the wall belongs to: footprints and collision walls are often cut into several pieces
  function stretch(w, ux, uz, q) {
    let lo = 1e9, hi = -1e9; const spans = [];
    for (const o of geo.walls.near(q[0], q[1], 9)) { if (o.building !== w.building || o.off) continue;
      const off = p => Math.abs((p[0] - q[0]) * -uz + (p[1] - q[1]) * ux); if (off(o.a) > .06 || off(o.b) > .06) continue;
      const s = (o.a[0] - q[0]) * ux + (o.a[1] - q[1]) * uz, e = (o.b[0] - q[0]) * ux + (o.b[1] - q[1]) * uz; spans.push([Math.min(s, e), Math.max(s, e)]); }
    spans.sort((a, b) => a[0] - b[0]);
    for (const [s, e] of spans) { if (s > hi + .03) { if (lo <= 0 && hi >= 0) break; lo = s; hi = e; } else hi = Math.max(hi, e); }
    return [lo, hi];
  }

  // ---- taking the city geometry out, now and whenever a tile or a cell of porticoes is drawn again
  function cut(r) {
    let n = 0; const mid = (r.lo + r.hi) / 2, x = r.px(mid, 0), z = r.pz(mid, 0); let shown = false;
    // the flat painting of a porticoed front, meant for far away and hidden up close: never to be taken for the wall itself
    const painted = new Set(); for (const c of ctx.porticoCells || []) if (c.far) painted.add(c.far);
    for (const [k, e] of ctx.nearTiles || []) { if (!e.ready) continue; const [i, j] = k.split(',').map(Number); if (x < i * 500 - 120 || x > i * 500 + 620 || z < j * 500 - 120 || z > j * 500 + 620) continue;
      shown = true;
      e.g.traverse(m => { if (!m.isMesh || painted.has(m) || r.seen.has(m)) return; const board = m.material === ctx.boardMaterial; if (m.material !== ctx.facade && !board) return; r.seen.add(m); n += r.cut(m, board); }); }
    // Hand-made fronts are no longer found with a full scene traversal: those layers register their own
    // surfaces/meshes in the store (targeted registration) or are broken by lib/shatter.js/breakthrough.
    for (const o of list) if (o !== r && o.building === r.building && o.nx * r.nx + o.nz * r.nz > .97 && Math.abs(r.w(o.x, o.z)) < .1) r.take(o);
    r.shown = shown; return n;
  }

  // ---- the opening in the collision walls
  const originals = new Map(), solids = geo.holes ||= [];
  function segment(a, b, kind, building, y0, y1) { const w = geo.addWall(a, b, kind, building, y0, y1); w.mine = true; return w; }
  // Collision walls are derived from the damage store; never touch geo.walls' own index directly. Off walls are ignored
  // by every query, so marking them off is enough until the collision sync of the unified store replaces them.
  function remove(w) { w.off = true; }

  // ---- registration of a legacy Wall in the unified damage store (fallback path until B/C are merged)
  function surfaceFor(r) {
    const a = [r.px(r.lo, 0), r.pz(r.lo, 0)], b = [r.px(r.hi, 0), r.pz(r.hi, 0)];
    // The store shares the Wall's own damage grid: one grid, never a second independent copy. The legacy blow is
    // invoked through applyDamage by store.commit (dedup, peak rule and x1.8 boost stay owned by the store).
    const owners = [r.building, ...(r.also || [])].filter(Boolean).map(o => typeof o === 'object' ? buildingId(o) : o);
    return {
      owners, buildingRef: r.building, legacyBreach: true, kind: r.kind ?? 0, a, b,
      nx: r.nx, nz: r.nz, y0: -1.52, y1: r.top, role: 'wall', attachments: [], faces: [], minPower: 300,
      grid: { nc: r.nc, nr: r.nr, du: r.du, dy: r.dy, lo: r.lo, Y0: -1.52, top: r.top, dmg: r.dmg, gone: r.gone, glass: r.glass },
      applyDamage: (S, info) => applyWallDamage(r, S, info),
    };
  }
  function registerWall(r) {
    const S = store.register(surfaceFor(r));
    if (S) r.storeId = S.id;
    return S;
  }
  // The legacy Wall computation, called once by store.commit with the structural momentum the store published.
  function applyWallDamage(r, S, info) {
    const legacyE = info.event?._strikeEvent;
    const e = legacyE || {
      x: info.hit.x, z: info.hit.z, speed: 26, mass: 6000, vehicle: null, blast: info.blast, kind: info.event?.source,
      up: clamp(info.hit.y - r.ground(clamp(r.u(info.hit.x, info.hit.z), r.lo, r.hi), height), .2, Math.max(.2, r.top - .2)),
    };
    const prepared = prepareBlow(r, e, info.structural, info);
    if (!legacyE) {
      // direct store event (D): finish the visual/collision consequences that strike() normally handles
      if (JSON.stringify(r.gaps) !== prepared.gapsBefore || (r.holes && !prepared.had)) collide(r);
      const force = Math.min(4, (e.speed || 26) * .22);
      if (prepared.out.bricks.length) fall(r, 'brick', prepared.out.bricks, prepared.big ? 70 : 48, force);
      if (prepared.out.glass.length) fall(r, 'glass', prepared.out.glass, 18, force + 1);
      dust(r, prepared.u, prepared.y, prepared.rx, 14);
      ctx.audio?.play?.('rubble', .6, { x: e.x, z: e.z });
      stats.breaches = list.length; stats.holes = list.filter(o => o.holes).length;
    }
    return prepared;
  }
  // One blow on the legacy Wall grid: rooms/widen, the Wall.blow grid update, gaps and opening.
  function prepareBlow(r, e, hitP, info = {}) {
    const direct = !info.event?._strikeEvent;
    const veh = e.vehicle, two = e.mass < 600, big = e.mass > 5000, hw = veh?.hw ?? (big ? 1.25 : two ? .35 : .85);
    const size = .75 + Math.min(.85, Math.sqrt(hitP / 60000)) + Math.min(.4, r.total / 250000) + Math.random() * .35;
    const rx = direct ? Math.max(.4, info.radius ?? 1.2)
      : clamp(hw * size * (e.blast ? 1.25 : 1) * (.85 + Math.random() * .35), .4, e.blast ? 3.6 : 2.8);
    const ry = direct ? Math.max(.4, info.radius ?? 1.2)
      : (two ? .7 : big ? 1.35 : 1) * clamp(.55 + size * .45, .7, e.blast ? 1.85 : 1.45);
    const u = clamp(r.u(e.x, e.z), r.lo + .25, r.hi - .25);
    const y = r.ground(u, height) + (e.up !== undefined ? clamp(e.up, .7, Math.max(.7, r.top - .6)) : big ? 1.25 : two ? .7 : .85) + (Math.random() - .5) * .25;
    if (r.room && !r.virtual) widen(r, u);
    if (!r.room && !r.virtual) { r.room = plan(r, u) || false; if (r.room) r.ceil = r.ground(u, height) + r.room.H; }
    const m = r.room, had = r.holes, gapsBefore = JSON.stringify(r.gaps);
    const range = m ? [m.u0 + .2, m.u1 - .2] : [0, -1], ceiling = m ? r.ground(u, height) + m.H : 0;
    const lossBefore = r.loss.reduce((a, b) => a + Math.min(1, b), 0);
    const out = r.blow(u, y, rx, ry, hitP, range, ceiling, e.blast);
    if (e.blast && y - r.ground(u, height) > 3.2) upperRoom(r, u, y);
    r.gaps = r.holes ? r.gapsOf(height) : [];
    if (r.holes && m && !m.mesh) open(r);
    return { e, add: info.deltaRaw ?? hitP, hitP, veh, two, big, hw, size, rx, ry, u, y, m, had, gapsBefore, range, ceiling, lossBefore, out };
  }
  function wallSpan(s) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1]; return Math.hypot(dx, dz) || 1; }
  function liveIds(r) {
    const ids = new Set(), mid = (r.lo + r.hi) / 2;
    for (let u = r.lo; u <= r.hi + 1e-6; u = Math.min(r.hi, u + 1.5)) {
      const x = r.px(u, 0), z = r.pz(u, 0);
      for (const S of store.near(x, z, 1)) {
        if (Math.abs(S.nx * r.nx + S.nz * r.nz) < .9) continue;
        if (Math.abs((S.y1 ?? 0) - r.top) > 1.5) continue;
        const ax = r.px(r.lo, 0), az = r.pz(r.lo, 0);
        const ua = (S.a[0] - ax) * r.tx + (S.a[1] - az) * r.tz, ub = (S.b[0] - ax) * r.tx + (S.b[1] - az) * r.tz;
        if (Math.max(ua, ub) < 0 || Math.min(ua, ub) > r.hi - r.lo) continue;
        ids.add(S.id);
      }
      if (u >= r.hi) break;
    }
    return [...ids];
  }
  function surfaceAt(r, x, z) {
    let best = null, bd = 1;
    for (const id of liveIds(r)) {
      const S = store.get(id); if (!S) continue;
      const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - S.a[0]) * dx + (z - S.a[1]) * dz) / L2, 0, 1);
      const d = Math.hypot(x - S.a[0] - dx * t, z - S.a[1] - dz * t);
      if (d < bd) { bd = d; best = S; }
    }
    if (!best && r.storeId) best = store.get(r.storeId);
    if (!best && !r.storeId) best = registerWall(r);
    return best;
  }
  function syncOwners(r) {
    // a tunnel that crosses into the next house adds that owner to the shared wall in the store
    for (const id of liveIds(r)) {
      const S = store.get(id); if (!S) continue;
      store.register({
        owners: [r.building, ...(r.also || [])].filter(Boolean).map(o => typeof o === 'object' ? buildingId(o) : o),
        buildingRef: r.building, legacyBreach: true, kind: S.kind, a: S.a, b: S.b,
        nx: S.nx, nz: S.nz, y0: S.y0, y1: S.y1, role: S.role, attachments: S.attachments, faces: [],
      });
    }
  }
  function collect(r) {
    r.covered = [];
    for (const w of geo.walls.near(r.px((r.lo + r.hi) / 2, 0), r.pz((r.lo + r.hi) / 2, 0), (r.hi - r.lo) / 2 + 1)) {
      if (w.mine || w.off || w.spacesResidue || !w.building) continue;
      const da = r.w(...w.a), db = r.w(...w.b);
      if (Math.abs(da - db) > .12 || Math.abs((da + db) / 2) > .55) continue;
      const s = r.u(...w.a), e = r.u(...w.b); if (Math.max(s, e) < r.lo || Math.min(s, e) > r.hi) continue;
      if (!originals.has(w)) originals.set(w, { gaps: new Map(), added: [] }); r.covered.push(w);
    }
  }
  function split(w) {
    const o = originals.get(w); o.added.forEach(remove); o.added = [];
    const gaps = [], tops = []; for (const [r, list] of o.gaps) for (const [a, b] of list) { gaps.push([[r.px(a, 0), r.pz(a, 0)], [r.px(b, 0), r.pz(b, 0)]]); const g = r.ground ? r.ground((a + b) / 2, height) : 0; tops.push(Math.max(2.2, g + (r.room?.H ?? 3.15))); }
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz), t = p => ((p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dz) / L, P = s => [w.a[0] + dx * s / L, w.a[1] + dz * s / L];
    const cuts = gaps.map(([a, b], k) => { const s = t(a), e = t(b); return [Math.min(s, e), Math.max(s, e), tops[k]]; }).filter(([s, e]) => e > .01 && s < L - .01).sort((a, b) => a[0] - b[0]);
    w.off = !!cuts.length; if (!cuts.length) return;
    let at = 0; for (const [s, e, top] of cuts) {
      if (s - at > .02) o.added.push(segment(P(at), P(s), w.kind, w.building));
      // the wall above the ground-floor opening still exists upstairs: keep a collision/hit lintel from the ceiling up
      if (e - s > .02) o.added.push(segment(P(s), P(e), w.kind, w.building, top, undefined));
      at = Math.max(at, e);
    } if (L - at > .02) o.added.push(segment(P(at), P(L), w.kind, w.building));
  }
  // walls of the room, the inner face of the broken wall and the two sides of the opening
  function collide(r) {
    const gaps = r.gaps, m = r.room; r.walls.forEach(remove); r.walls = [];
    for (const w of r.covered) { originals.get(w).gaps.set(r, gaps); split(w); }
    if (!m) return; const gy1 = r.ground((m.u0 + m.u1) / 2, height) + m.H + .25; const add = (u0, w0, u1, w1) => r.walls.push(segment([r.px(u0, w0), r.pz(u0, w0)], [r.px(u1, w1), r.pz(u1, w1)], 0, null, -2, gy1));
    add(m.u0, THICK, m.u0, m.D); add(m.u1, THICK, m.u1, m.D);
    // the rooms beyond (deeper): each far wall is whole until a rocket opens it
    const back = (D, door, u0 = m.u0, u1 = m.u1, doors = null) => { const spans = (doors && doors.length ? doors : door ? [door] : []).slice().sort((a, b) => a[0] - b[0]); if (!spans.length) return add(u0, D, u1, D); let at = u0; for (const [a, b] of spans) { if (a - at > .02) add(at, D, Math.min(a, u1), D); at = Math.max(at, b); } if (u1 - at > .02) add(at, D, u1, D); };
    if (!m.thin) back(m.D, m.door, m.u0, m.u1, m.doors);      // a thin tunnel (through a far wall or party wall) is open at its far end
    let near_ = m.D; for (const s of r.segs || []) { const su0 = s.u0 ?? m.u0, su1 = s.u1 ?? m.u1; add(su0, near_, su0, s.D); add(su1, near_, su1, s.D); back(s.D, s.door, su0, su1, s.doors); near_ = s.D; }
    let at = m.u0; for (const [a, b] of gaps) { if (a - at > .05) add(at, THICK, a, THICK); at = b; add(a, 0, a, THICK); add(b, 0, b, THICK); } if (m.u1 - at > .05) add(at, THICK, m.u1, THICK);
  }

  // ---- the room behind
  function plan(r, u) {
    const samples = []; for (let a = r.lo + .08; a < r.hi - .05; a += .35) samples.push([a, depthAt(r, a, inPoly, list)]);
    // the widest run round the blow that is deep enough for a room, or at least for a recess
    for (const need of [1.6, .8]) { let best = null, from = -1;
      for (let i = 0; i <= samples.length; i++) { const ok = i < samples.length && samples[i][1] >= need; if (ok && from < 0) from = i; if (!ok && from >= 0) { const u0 = samples[from][0] - .05, u1 = samples[i - 1][0] + .05; if (u1 - u0 > .8 && u > u0 - .6 && u < u1 + .6 && (!best || u1 - u0 > best.u1 - best.u0)) best = { u0, u1, D: Math.min(...samples.slice(from, i).map(s => s[1])) }; from = -1; } }
      if (best) { best.D = Math.min(3.4, best.D); best.u0 = Math.max(best.u0, r.lo + .05); best.u1 = Math.min(best.u1, r.hi - .05);
        // openings vary by blow: jitter the room edges and depth a little so repeated breaches never look identical
        best.u0 = Math.min(best.u1 - .9, Math.max(r.lo + .05, best.u0 + (Math.random() - .5) * .6)); best.u1 = Math.max(best.u0 + .9, Math.min(r.hi - .05, best.u1 + (Math.random() - .5) * .6)); best.D = Math.max(.8, Math.min(best.D, best.D * (.86 + Math.random() * .2)));
        const g = r.ground((best.u0 + best.u1) / 2, height); best.H = Math.min(3.15, r.top - g - .02);
        best.has = (x, z) => { const a = r.u(x, z), w = r.w(x, z); return a > best.u0 - .05 && a < best.u1 + .05 && w > -.05 && w < (best.deep ?? best.D) + .05; }; return best; } }
    return null;
  }
  // the way out of a tunnel needs no room behind it: only the opening
  function thin(r, u) {
    const u0 = Math.max(r.lo + .05, u - 1.1), u1 = Math.min(r.hi - .05, u + 1.1), D = THICK + .1;
    return { u0, u1, D, H: Math.min(3.15, r.top - r.ground(u, height) - .02), thin: true, mesh: true, has: (x, z) => { const a = r.u(x, z), w = r.w(x, z); return a > u0 && a < u1 && w > -.05 && w < D; } };
  }
  // About one opened room in ten has a frightened tenant inside who runs out through the fresh opening.
  function maybeHidden(r, opt) {
    if (!ctx.people?.spawn || Math.random() >= .10) return null;
    const from = opt.w0 ?? THICK, u = opt.u0 + .5 + Math.random() * Math.max(.1, opt.u1 - opt.u0 - 1.0);
    const w = Math.min(opt.D - .4, from + .7 + Math.random() * Math.max(.1, opt.D - from - 1.2));
    const x = r.px(u, w), z = r.pz(u, w), yaw = Math.atan2(-r.nx, -r.nz) + (Math.random() - .5) * .9;
    const h = ctx.people.spawn({ x, z, yaw, crowd: true });
    if (h) { try { ctx.people.panic(x, z, 3, 9); } catch {} }
    return h;
  }
  function open(r) {
    const m = r.room, shop = r.glass.some((g, k) => g && r.cy(Math.floor(k / r.nc)) < 3), opt = m.opt = { u0: m.u0, u1: m.u1, D: m.D, H: m.H, shop, seed: r.seed * 7 + .31, type: shop ? null : m.type = roomKind() };
    r.group.add(m.mesh = buildRoom(ctx, r, materials.inside, opt));
    r.stuff = new THREE.Group(); r.group.add(r.stuff); r.things = furnish(ctx, r, materials.inside, r.stuff, opt);
    solids.push(r.solid = (x, z) => r.gaps.length > 0 && m.has(x, z));
    maybeHidden(r, opt);
  }

  // ---- upper storeys: same breach logic, with each room placed at its own floor height
  function collideUpper(r, m) {
    m.walls?.forEach(remove); m.walls = [];
    const add = (u0, w0, u1, w1) => m.walls.push(segment([r.px(u0, w0), r.pz(u0, w0)], [r.px(u1, w1), r.pz(u1, w1)], 0, null, m.y0, m.y0 + m.H));
    add(m.u0, THICK, m.u0, m.D); add(m.u1, THICK, m.u1, m.D);
    const back = (D, door, u0 = m.u0, u1 = m.u1, doors = null) => { const spans = (doors && doors.length ? doors : door ? [door] : []).slice().sort((a, b) => a[0] - b[0]); if (!spans.length) return add(u0, D, u1, D); let at = u0; for (const [a, b] of spans) { if (a - at > .02) add(at, D, Math.min(a, u1), D); at = Math.max(at, b); } if (u1 - at > .02) add(at, D, u1, D); };
    back(m.D, m.door, m.u0, m.u1, m.doors);
    let near_ = m.D; for (const s of m.segs || []) { const su0 = s.u0 ?? m.u0, su1 = s.u1 ?? m.u1; add(su0, near_, su0, s.D); add(su1, near_, su1, s.D); back(s.D, s.door, su0, su1, s.doors); near_ = s.D; }
  }
  function upperRoom(r, u, y) {
    const ups = r.ups ||= [], g = r.ground(u, height);
    let box = null; for (const b of (r.upper || []).slice().reverse()) if (u >= b[0] - .2 && u <= b[1] + .2 && y >= b[2] - .5 && y <= b[3] + .5) { box = b; break; }
    const fy = Math.max(g + 2.7, box ? box[2] : y - 1.3);
    let m = ups.find(q => Math.abs(q.y0 - fy) < 1.4);
    if (m) {
      if (u < m.u0 - .25 || u > m.u1 + .25) {
        const nu0 = Math.max(r.lo + .05, Math.min(m.u0, u - 1.3)), nu1 = Math.min(r.hi - .05, Math.max(m.u1, u + 1.3)), d = depthAt(r, clamp(u, r.lo + .08, r.hi - .05), inPoly, list);
        if (nu1 - nu0 > .6 && d >= .8) { m.u0 = nu0; m.u1 = nu1; m.D = Math.min(m.D, Math.max(.8, d)); m.opt.u0 = nu0; m.opt.u1 = nu1; m.opt.D = m.D; redraw(r, m); collideUpper(r, m); }
      }
      return m;
    }
    const p = plan(r, u); if (!p) return null;
    const H = Math.min(3.05, Math.max(1.6, r.top - fy - .08)); if (H < 1.6) return null;
    const type = roomKind(), opt = { u0: p.u0, u1: p.u1, D: p.D, H, shop: false, seed: Math.random() * 100, type, y0: fy };
    const mesh = buildRoom(ctx, r, materials.inside, opt); r.group.add(mesh);
    const stuff = new THREE.Group(); r.group.add(stuff);
    const things = furnish(ctx, r, materials.inside, stuff, opt);
    m = { y0: fy, u0: p.u0, u1: p.u1, D: p.D, H, opt, mesh, stuff, things, walls: [], segs: [] };
    ups.push(m); r.noNiches = true; r.dirty = true;
    collideUpper(r, m); return m;
  }

  function makeUpper(r, u, fy, wHit) {
    const ups = r.ups ||= [], p = plan(r, u); if (!p) return null;
    const H = Math.min(3.05, Math.max(1.6, r.top - fy - .08)); if (H < 1.6) return null;
    const D = Math.min(9, Math.max(p.D, (wHit ?? 0) + 2.6));
    const type = roomKind(), opt = { u0: p.u0, u1: p.u1, D, H, shop: false, seed: Math.random() * 100, type, y0: fy, floorHoles: [], ceilHoles: [] };
    const mesh = buildRoom(ctx, r, materials.inside, opt); r.group.add(mesh);
    const stuff = new THREE.Group(); r.group.add(stuff);
    const things = furnish(ctx, r, materials.inside, stuff, opt);
    const m = { y0: fy, u0: p.u0, u1: p.u1, D, H, opt, mesh, stuff, things, walls: [], segs: [] };
    ups.push(m); collideUpper(r, m); return m;
  }
  const holeAt = (hs, u, w) => (hs || []).some(h => { const du = u - h.u, dw = w - h.w, d = Math.hypot(du, dw), t = Math.atan2(dw, du); return d < h.r * (1 + .12 * Math.sin(t * 5 + (h.s || 0)) + .08 * Math.sin(t * 9 + (h.s || 0) * 2.3)); });
  // vertical rockets: ceiling from below, floor from above
  function verticalHit(x, y, z, py) {
    for (const r of list) {
      const u = r.u(x, z), w = r.w(x, z), m = r.room;
      if (m && !m.thin && m.mesh) {
        const segG = (r.segs || []).find(s => u >= s.u0 && u <= s.u1 && w >= (s.opt?.w0 ?? m.D) && w <= s.D);
        const inG = (m.has && m.has(x, z)) || !!segG;
        if (inG) { const roomG = segG || m, ceil = r.ground(u, height) + m.H; if (py < ceil - .06 && y >= ceil - .06 && !holeAt(roomG.opt?.ceilHoles || m.opt?.ceilHoles, u, w)) return { kind: 'ceiling', r, room: roomG, x, z, y: ceil, u, w }; }
      }
      for (const up of r.ups || []) {
        const segU = (up.segs || []).find(s => u >= s.u0 && u <= s.u1 && w >= up.D && w <= s.D);
        const inU = (u >= up.u0 - .05 && u <= up.u1 + .05 && w >= THICK - .05 && w <= up.D + .05) || !!segU;
        if (!inU) continue;
        const roomU = segU || up;
        if (py > up.y0 + .06 && y <= up.y0 + .06 && !holeAt(roomU.opt?.floorHoles || up.opt?.floorHoles, u, w)) return { kind: 'floor', r, upRoom: up, room: roomU, x, z, y: up.y0, u, w };
        const c = up.y0 + up.H; if (py < c - .06 && y >= c - .06 && !holeAt(roomU.opt?.ceilHoles || up.opt?.ceilHoles, u, w)) return { kind: 'ceiling', r, upRoom: up, room: roomU, x, z, y: c, u, w };
      }
    }
    return null;
  }
  function breakVertical(hit) {
    const { r, u, w, kind } = hit;
    if (kind === 'ceiling') {
      const lower = hit.room || hit.upRoom || r.room, fy = (lower.y0 !== undefined ? lower.y0 : r.ground(u, height)) + lower.H + .02;
      const hole = { u, w, r: 1.0 + Math.random() * .55, s: Math.random() * 6.28 };
      (lower.opt ||= {}); (lower.opt.ceilHoles ||= []).push(hole);
      redraw(r, lower); if (hit.upRoom) collideUpper(r, lower); else collide(r);
      // if a room already exists at this storey, cut its floor instead of stacking a duplicate room on top of it
      let up = null;
      for (const b of r.ups || []) {
        if (b === lower) continue;
        if (Math.abs(b.y0 - fy) < .8 && u >= (b.u0 - .15) && u <= (b.u1 + .15) && w >= THICK - .15 && w <= b.D + .15) {
          (b.opt ||= {}); (b.opt.floorHoles ||= []).push({ ...hole }); redraw(r, b); collideUpper(r, b); up = b; break;
        }
      }
      if (!up) { up = makeUpper(r, u, fy, w); if (up) { up.opt.floorHoles.push({ ...hole }); redraw(r, up); collideUpper(r, up); } }
      return up;
    }
    if (kind === 'floor') {
      const upper = hit.upRoom, roomU = hit.room || upper; (roomU.opt ||= {}); (roomU.opt.floorHoles ||= []).push({ u, w, r: 1.0 + Math.random() * .55, s: Math.random() * 6.28 });
      redraw(r, roomU); collideUpper(r, upper);
      let done = false;
      for (const b of r.ups || []) { if (b === upper) continue; if (Math.abs(b.y0 + b.H - upper.y0) < .55 && u >= (b.u0 - .3) && u <= (b.u1 + .3) && w <= b.D + .3) { (b.opt ||= {}); (b.opt.ceilHoles ||= []).push({ u, w, r: 1.0 + Math.random() * .55, s: Math.random() * 6.28 }); redraw(r, b); collideUpper(r, b); done = true; break; } }
      const gm = r.room;
      if (!done && gm && !gm.thin && Math.abs((r.ground(u, height) + gm.H) - upper.y0) < .55) {
        const seg = (r.segs || []).find(s => w >= (s.opt?.w0 ?? gm.D) && w <= s.D), target = seg || gm;
        (target.opt ||= {}); (target.opt.ceilHoles ||= []).push({ u, w, r: 1.0 + Math.random() * .55, s: Math.random() * 6.28 }); redraw(r, target); collide(r);
      }
      return upper;
    }
  }

  // ---- going on: a rocket on the far wall knocks it through into another room, and at the other side of the house out
  // into the open. Ground floor only.
  function redraw(r, s) {      // the room `s` again, now with its opening
    const m = r.room, holder = s === m ? m : s; r.group.remove(holder.mesh); holder.mesh.geometry.dispose();
    r.group.add(holder.mesh = buildRoom(ctx, r, materials.inside, { ...holder.opt, door: holder.door, doors: holder.doors || (holder.door ? [holder.door] : null), clean: holder.clean }));
  }
  // how far the next room could go behind the far wall at `from`
  const within = (b, x, z) => b.gf ? b.gf.g.some(p => inPoly(x, z, p)) : inPoly(x, z, b.p);
  const houses = r => [r.building, ...(r.also || [])];
  function room(r, c, from, u0, u1) {
    const inside = (a, d) => { const X = r.px(a, d), Z = r.pz(a, d); return houses(r).some(b => within(b, X, Z)); };
    let far = from; while (far < from + 3.6 && [u0 + .1, c, u1 - .1].every(a => inside(a, far + .2))) far += .2; return far;
  }
  // the house built against this one, if a tunnel may go on into it
  function nextDoor(r, c, from) {
    for (let d = .2; d <= 2; d += .2) {
      const x = r.px(c, from + d), z = r.pz(c, from + d);
      for (const b of geo.solid.near(x, z)) {
        if (houses(r).includes(b) || !b.p || b.h < 2.6 || !within(b, x, z)) continue;
        (r.also ||= []).push(b); syncOwners(r); return true;
      }
    }
    return false;
  }
  // the walls two houses share, where a room lies across them: the far one is broken through, the near one stops counting
  function party(r, c, from, to) {
    const struck = new Set();
    for (let d = from - .2; d <= to; d += .1) {
      const x = r.px(c, d), z = r.pz(c, d);
      for (const w of [...geo.walls.near(x, z, .15)]) {
        if (!w.building || w.off || struck.has(w) || !houses(r).includes(w.building)) continue;
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L = Math.hypot(ex, ez); if (L < .3 || Math.abs((ex * r.nx + ez * r.nz) / L) > .6) continue;
        const k = clamp(((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (L * L), 0, 1), X = w.a[0] + ex * k, Z = w.a[1] + ez * k; if (Math.hypot(X - x, Z - z) > .15) continue;
        struck.add(w);
        if (within(w.building, X + r.nx * .3, Z + r.nz * .3)) { w.off = true; (r.shut ||= []).push(w); continue; }      // the house one is coming from
        for (let n = 0; n < 3; n++) defer(() => hit({ wall: w, x: X, z: Z, nx: -r.nx, nz: -r.nz, speed: 40, mass: 6000, vehicle: null, up: 1.1, blast: true, through: true }), null, r);
      }
    }
  }
  // the closed door within reach of somebody at (x, z), if there is a room to be had behind it
  function doorAt(x, z) {
    for (const r of list) {
      const m = r.room; if (!m?.mesh || m.thin || !r.holes) continue; const last = r.segs?.length ? r.segs[r.segs.length - 1] : m; if (last.door) continue;
      const span = doorSpan(last.opt), c = (span[0] + span[1]) / 2, u = r.u(x, z), w = r.w(x, z);
      if (Math.abs(u - c) < .8 && w < last.D && w > last.D - 1.4 && room(r, c, last.D, c - .7, c + .7) - last.D >= 1.4) return { r, span, x: r.px(c, last.D), z: r.pz(c, last.D) };
    }
    return null;
  }
  // C's planned doors (closed until opened or destroyed) share the same E / touch action as the legacy room doors.
  function planDoorAt() {
    if (typeof spaces.doorAt !== 'function') return null;
    const P = ctx.player; if (!P) return null;
    const py = (Number.isFinite(P.floor) ? P.floor : 0) + (Number.isFinite(P.lift) ? P.lift : 0);
    let portal = null;
    try { portal = spaces.doorAt(P.x, P.z, py, 2.4); } catch { return null; }
    // only a planned door of a room that is really built (visible leaf/frame) offers the prompt
    if (!portal) return null;
    if (spaceRooms?.doorMeshes && !spaceRooms.doorMeshes.has(portal.id)) return null;
    return portal;
  }
  function openPlanDoor(portal) {
    if (!portal || typeof spaces.openDoor !== 'function') return false;
    try {
      const d = portal.door || portal;
      try { spaceRooms?.ensureDoorRooms?.(d); } catch { /* optional */ }
      return !!spaces.openDoor(portal.id || portal.door?.id || portal);
    } catch { return false; }
  }
  function openDoor() {
    const portal = planDoorAt();
    if (portal) return openPlanDoor(portal);
    const P = ctx.player, at = doorAt(P.x, P.z); return !!at && deeper(at.x, at.z, at);
  }
  ctx.actions?.push(() => {
    if (ctx.mode !== 'walk' || ctx.driver || ctx.carry?.holding) return null;
    const portal = planDoorAt();
    if (portal) return { key: 'e', label: portal.label || 'Apri la porta', dist: -1, run: () => openPlanDoor(portal) };
    return doorAt(ctx.player.x, ctx.player.z) ? { key: 'e', label: 'Apri la porta', dist: -1, run: openDoor } : null;
  });
  // a rocket (or, with `door`, a hand on the handle) at the far wall of any room or room segment
  function openSide(r, x, z, lu0, lu1, lastD, up) {
    const u = r.u(x, z), w = r.w(x, z);
    if (!(Math.min(Math.abs(u - lu0), Math.abs(u - lu1)) < .55 && w > THICK - .4 && w < lastD + .4)) return null;
    const su = Math.abs(u - lu0) <= Math.abs(u - lu1) ? lu0 : lu1, sgn = su === lu0 ? -1 : 1;
    for (const sw of geo.walls.near(x, z, .8)) {
      if (!sw.building || sw.off || !covers(sw, true, true)) continue;
      const ex = sw.b[0] - sw.a[0], ez = sw.b[1] - sw.a[1], L = Math.hypot(ex, ez); if (L < .3) continue;
      if (Math.abs((ex * r.nx + ez * r.nz) / L) < .6) continue;
      const k = clamp(((x - sw.a[0]) * ex + (z - sw.a[1]) * ez) / (L * L), 0, 1), PX = sw.a[0] + ex * k, PZ = sw.a[1] + ez * k; if (Math.hypot(PX - x, PZ - z) > .8) continue;
      defer(() => hit({ wall: sw, x: PX, z: PZ, nx: r.tx * sgn, nz: r.tz * sgn, speed: 26, mass: 6000, vehicle: null, up, blast: true, through: true }), null, r);
      return true;
    }
    return false;
  }
  // scan forward along the tunnel line for the first real wall (shared wall or the back wall of the house)
  function partyWall(r, c, from) {
    let fallback = null;
    for (let d = from; d < from + 6; d += .18) {
      const x = r.px(c, d), z = r.pz(c, d);
      for (const q of geo.walls.near(x, z, .42)) {
        if (q.off || !covers(q, true, true)) continue;
        const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], L = Math.hypot(ex, ez); if (L < .6 || Math.abs((ex * r.nx + ez * r.nz) / L) > .86) continue;
        const k = clamp(((x - q.a[0]) * ex + (z - q.a[1]) * ez) / (L * L), 0, 1), PX = q.a[0] + ex * k, PZ = q.a[1] + ez * k;
        if (Math.hypot(PX - x, PZ - z) > .42) continue;
        if (q.building && q.building !== r.building) return { wall: q, x: PX, z: PZ };
        if (!fallback) fallback = { wall: q, x: PX, z: PZ };
      }
      if (fallback) return fallback;
    }
    return null;
  }
  function partyHit(r, sw, x, z, up) {
    defer(() => hit({ wall: sw, x, z, nx: -r.nx, nz: -r.nz, speed: 26, mass: 6000, vehicle: null, up, blast: true, through: true }), null, r);
  }
  function deeper(x, z, door, y) {
    // upper storeys: same logic for rooms placed at their own floor height
    if (!door && y !== undefined && y > 2.4) {
      for (const r of list) for (const m of r.ups || []) {
        const segs = m.segs ||= [], u = r.u(x, z), w = r.w(x, z), ly = y + r.ground(u, height);
        if (ly < m.y0 - 1 || ly > m.y0 + m.H + .6) continue;
        for (let si = 0; si < 1 + segs.length; si++) {
          const last = si === 0 ? m : segs[si - 1], lu0 = last.u0 ?? m.u0, lu1 = last.u1 ?? m.u1;
          const side = openSide(r, x, z, lu0, lu1, last.D, m.y0 - r.ground(u, height) + 1.2);
          if (side !== null) { if (side) return true; continue; }
          if (u < lu0 - .5 || u > lu1 + .5 || Math.abs(w - last.D) > 1.1) continue;
          const c = clamp(u, lu0 + .6, Math.max(lu0 + .6, lu1 - .6)), from = last.D;
          const oldDoors = last.doors || (last.door ? [last.door] : []);
          if (oldDoors.some(([a, b]) => c > a - .25 && c < b + .25)) continue;
          const hasNext = si < segs.length;
          const widest = () => { for (const [a, b] of [[lu0, lu1], [c - 1.1, c + 1.1], [c - .7, c + .7]]) { const u0 = Math.max(lu0, a), u1 = Math.min(lu1, b), far = room(r, c, from, u0, u1); if (far - from >= 1.4) return { u0, u1, far }; } return null; };
          let fit = null, opened = false;
          if (hasNext) { const nx = segs[si], n0 = nx.u0 ?? lu0, n1 = nx.u1 ?? lu1; if (c < n0 - .2 || c > n1 + .2) continue; }
          else { fit = widest(); if (!fit) { if (out(r, c, from, m.y0 - r.ground(c, height) + 1.2)) { const span = lu1 - lu0, half = Math.max(.5, Math.min(.75 + Math.random() * .85, span / 2 - .08, c - lu0 + .15, lu1 - c + .15)); last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; opened = true; } else if (nextDoor(r, c, from)) fit = widest(); } if (!fit && !opened) { const pw = partyWall(r, c, from); if (pw) { partyHit(r, pw.wall, pw.x, pw.z, ly - r.ground(c, height) + 1.2); const span = lu1 - lu0, half = Math.max(.5, Math.min(.75 + Math.random() * .85, span / 2 - .08, c - lu0 + .15, lu1 - c + .15)); last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; redraw(r, last); collideUpper(r, m); return true; } continue; } }
          const span = fit ? fit.u1 - fit.u0 : lu1 - lu0, half = Math.max(.5, Math.min(.75 + Math.random() * .85, span / 2 - .08, c - lu0 + .15, lu1 - c + .15));
          if (fit) {
            last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1];
            const type = roomKind(last.opt?.type), opt = { u0: fit.u0, u1: fit.u1, D: fit.far, H: m.H, shop: false, seed: Math.random() * 100, type, w0: from, y0: m.y0 }, s = { u0: fit.u0, u1: fit.u1, D: fit.far, H: m.H, y0: m.y0, type, opt };
            r.group.add(s.mesh = buildRoom(ctx, r, materials.inside, s.opt)); segs.push(s);
            for (const t of furnish(ctx, r, materials.inside, m.stuff, s.opt)) m.things.push(t);
          } else { last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; }
          redraw(r, last); collideUpper(r, m);
          dust(r, c, m.y0 + 1.2, .9, 22); ctx.audio?.play?.('rubble', 1, { x, z });
          fall(r, 'brick', Array.from({ length: 38 }, () => [c + (rand() - .5) * half * 2, m.y0 + rand() * 1.6]), 24, 2.5, { w: from - .1 });
          return true;
        }
      }
    }
    for (const r of door ? [door.r] : list) {
      const m = r.room; if (!m?.mesh || m.thin || !r.holes) continue;
      const segs = r.segs ||= [], u = r.u(x, z), w = r.w(x, z);
      for (let si = 0; si < 1 + segs.length; si++) {
        const last = si === 0 ? m : segs[si - 1], lu0 = last.u0 ?? m.u0, lu1 = last.u1 ?? m.u1;
        if (door && si !== segs.length) continue;
        const side = door ? null : openSide(r, x, z, lu0, lu1, last.D, 1.2);
        if (side !== null) { if (side) return true; continue; }
        if (u < lu0 - .5 || u > lu1 + .5 || Math.abs(w - last.D) > 1.1) continue;
        const c = door ? (door.span[0] + door.span[1]) / 2 : clamp(u, lu0 + .6, Math.max(lu0 + .6, lu1 - .6)), from = last.D;
        const oldDoors = last.doors || (last.door ? [last.door] : []);
        if (!door && oldDoors.some(([a, b]) => c > a - .25 && c < b + .25)) continue;
        const hasNext = si < segs.length;
        const widest = () => { for (const [a, b] of [[lu0, lu1], [c - 1.1, c + 1.1], [c - .7, c + .7]]) { const u0 = Math.max(lu0, a), u1 = Math.min(lu1, b), far = room(r, c, from, u0, u1); if (far - from >= 1.4) return { u0, u1, far }; } return null; };
        let fit = null, opened = false;
        if (hasNext) { const nx = segs[si], n0 = nx.u0 ?? lu0, n1 = nx.u1 ?? lu1; if (c < n0 - .2 || c > n1 + .2) continue; }
        else { fit = widest(); if (!fit) { if (out(r, c, from)) { const span = lu1 - lu0, half = door ? .6 : Math.max(.5, Math.min(.75 + Math.random() * .85, span / 2 - .08, c - lu0 + .15, lu1 - c + .15)); last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; opened = true; } else if (nextDoor(r, c, from)) fit = widest(); } if (!fit && !opened && !door) { const pw = partyWall(r, c, from); if (pw) { partyHit(r, pw.wall, pw.x, pw.z, 1.2); const span = lu1 - lu0, half = Math.max(.5, Math.min(.75 + Math.random() * .85, span / 2 - .08, c - lu0 + .15, lu1 - c + .15)); last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; redraw(r, last); collide(r); return true; } continue; } }
        const spanF = fit ? fit.u1 - fit.u0 : lu1 - lu0, half = door ? .6 : Math.max(.5, Math.min(.75 + Math.random() * .85, spanF / 2 - .08, c - lu0 + .15, lu1 - c + .15));
        if (fit) {
          last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; last.clean = !!door;
          const type = roomKind(last.type), s = { u0: fit.u0, u1: fit.u1, D: fit.far, H: m.H, type }; const opt = s.opt = { u0: fit.u0, u1: fit.u1, D: fit.far, H: m.H, shop: false, seed: Math.random() * 100, type, w0: from };
          r.group.add(s.mesh = buildRoom(ctx, r, materials.inside, opt)); segs.push(s); m.deep = fit.far;
          if (r.also) party(r, c, from, fit.far);
          for (const t of furnish(ctx, r, materials.inside, r.stuff, opt)) r.things.push(t);
          maybeHidden(r, opt);
        } else { last.doors = [...oldDoors, [c - half, c + half]]; last.door = last.doors[last.doors.length - 1]; }
        redraw(r, last); collide(r);
        if (door) { ctx.audio?.play?.('door', .8, { x, z }); return true; }
        dust(r, c, 1.2, .9, 22); ctx.audio?.play?.('rubble', 1, { x, z });
        fall(r, 'brick', Array.from({ length: 38 }, () => [c + (rand() - .5) * half * 2, r.ground(c, height) + .2 + rand() * 1.8]), 24, 2.5, { w: from - .1 });
        return true;
      }
    }
    return false;
  }
  // the far side of the house: the facade there is struck from outside, straight across from the tunnel
  function out(r, c, from, up = 1.1) {
    // the last wall can be slanted or farther along the centre line than the widest room strip: scan further and accept angles
    for (let d = from; d < Math.min(from + 6, r.building ? (r.building.h ? 16 : 16) : 16); d += .12) {
      const x = r.px(c, d), z = r.pz(c, d);
      for (const w of geo.walls.near(x, z, .35)) {
        if (!houses(r).includes(w.building) || w.off || !covers(w, true, true) || [...geo.solid.near(x, z)].some(b => b !== w.building && b.p && within(b, r.px(c, d + .35), r.pz(c, d + .35)))) continue;
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L = Math.hypot(ex, ez); if (L < .8 || Math.abs((ex * r.nx + ez * r.nz) / L) > .86) continue;      // not parallel to the facade
        const k = clamp(((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (L * L), 0, 1), X = w.a[0] + ex * k, Z = w.a[1] + ez * k; if (Math.hypot(X - x, Z - z) > .2) continue;
        for (let n = 0; n < 3; n++) defer(() => hit({ wall: w, x: X, z: Z, nx: -r.nx, nz: -r.nz, speed: 40, mass: 6000, vehicle: null, up, blast: true, through: true }), null, r);
        if (r.room) r.room.deep = d + .3; return true;      // up to the inside of the facade, with no sliver of house left between
      }
    }
    return false;
  }

  // the floor inside a hole upstairs, as a height above the ground: somewhere to climb onto and stand. The highest one
  // within reach of `from`, or else the lowest
  function ledge(x, z, from, reach = 3) {
    let best;
    for (const r of list) for (const [u0, u1, y0] of r.upper || []) {
      const u = r.u(x, z), w = r.w(x, z); if (u < u0 || u > u1 || w < -.15 || w > 1.4) continue;
      const h = y0 - r.ground(u, height), ok = h <= from + reach, was = best !== undefined && best <= from + reach;
      if (best === undefined || (ok ? !was || h > best : !was && h < best)) best = h;
    }
    for (const r of list) for (const m of r.ups || []) {
      const u = r.u(x, z), w = r.w(x, z); if (u < m.u0 || u > m.u1 || w < -.15 || w > m.D + .15) continue;
      if (holeAt(m.opt?.floorHoles, u, w)) continue;
      const h = m.y0 - r.ground(u, height), ok = h <= from + reach, was = best !== undefined && best <= from + reach;
      if (best === undefined || (ok ? !was || h > best : !was && h < best)) best = h;
    }
    return best;
  }

  // the hole one is standing in, if any
  function standing(x, z, from) {
    for (const r of list) for (const [u0, u1, y0] of r.upper || []) {
      const u = r.u(x, z), w = r.w(x, z), floor = y0 - r.ground(u, height); if (u >= u0 && u <= u1 && w >= -.15 && w <= 1.4 && Math.abs(floor - from) < .55) return { r, u, floor };
    }
    for (const r of list) for (const m of r.ups || []) {
      const u = r.u(x, z), w = r.w(x, z), floor = m.y0 - r.ground(u, height); if (u >= m.u0 && u <= m.u1 && w >= -.15 && w <= m.D + .15 && !holeAt(m.opt?.floorHoles, u, w) && Math.abs(floor - from) < .55) return { r, u, floor };
    }
    return null;
  }
  // a rocket up from inside a hole: it opens the storey above. False when there is no storey left to open
  function above(x, z, from) {
    const at = standing(x, z, from); if (!at) return false; const { r, u, floor } = at;
    if (r.building.h - floor <= 3.3 || floor + 2.2 > r.top) return false;
    const up = Math.min(floor + 4, r.top - .3), X = r.px(u, 0), Z = r.pz(u, 0);
    r.at = -1; strike(r, { x: X, z: Z, up, speed: 26, mass: 6000, vehicle: null, blast: true }, 156000); return { x: X, z: Z, up };
  }
  // from the highest hole, the way onto the roof: a point of it, behind the wall
  function roofSpot(x, z, from) {
    const at = standing(x, z, from); return at && at.r.building.h - from <= 3.3 ? { x: at.r.px(at.u, 2.2), z: at.r.pz(at.u, 2.2), b: at.r.building } : null;
  }

  // ---- what falls
  function clearOfVehicles(x, y, z) {      // is this point inside a vehicle? then what falls there waits
    if (!ctx.movers) return true; for (const m of ctx.movers.near(x, z, 4, near)) { if (m.kind === 'ped' || m.hidden) continue; const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), top = m.kind === 'bus' || m.kind === 'tram' ? 3.1 : m.kind === 'car' ? 1.5 : 1.1;
      if (y < top && Math.abs(-dx * s - dz * c) < m.hl + .15 && Math.abs(dx * c - dz * s) < m.hw + .15) return false; }
    return true;
  }
  function piece(q) {
    const { r, kind } = q, x = r.px(q.u, q.w), z = r.pz(q.u, q.w);
    if (q.w < 0 && geo.inBuilding(x, z)) return false;
    if (!clearOfVehicles(x, q.y, z)) { if (q.tries++ < 5) return true; q.y = 1.75 + rand() * .3; }
    let w, h, d, mass;
    if (kind === 'brick') { const k = rand(); w = k < .14 ? .42 : k < .55 ? .25 : .1 + rand() * .07; h = k < .14 ? .16 : .065; d = .12; color.copy(brickColour(rand())); if (rand() < .2) color.setHex(0xc4a98a); }
    else if (kind === 'plaster') { w = .06 + rand() * .15; h = .02 + rand() * .025; d = .05 + rand() * .1; color.copy(q.colour).multiplyScalar(.85 + rand() * .3); }
    else if (kind === 'glass') { w = .05 + rand() * .14; h = .012; d = .04 + rand() * .1; color.setHex(rand() < .5 ? 0x9fc4c8 : 0xcfe4e6); }
    else { w = q.size; h = .035; d = .24 + rand() * .2; color.copy(q.colour); }      // a torn awning or shop board
    if (kind === 'brick' || kind === 'plaster') color.lerp(DUSTY, rand() * rand() * .75);      // most are coated in the powder of the fall
    mass = Math.max(.15, w * h * d * (kind === 'glass' ? 2500 : kind === 'cloth' ? 120 : 1800));
    const into = q.w < 0 ? -1 : 1, push = into * (.3 + rand() * q.force * (into > 0 ? 1.1 : .6)), side = (rand() - .5) * 1.6;
    const s = rubble.add(x, q.y, z, Math.atan2(r.nx, r.nz) + (rand() - .5) * 1.5, w, h, d, mass, color, -r.nx * push + r.tx * side, rand() * 1.4, -r.nz * push + r.tz * side, kind === 'glass' ? 'ceramic' : kind === 'cloth' ? 'cloth' : 'stone', tagOfBuilding(r.building));
    if (s) s.life = kind === 'brick' || kind === 'cloth' ? 900 + rand() * 300 : 240 + rand() * 120; stats.bricks++; return false;
  }
  // a heap of loose chips at the foot of a hole: they only lie there (no physics), more of them on a quicker computer.
  // (x, z) is on the wall, (tx, tz) runs along it, (ox, oz) points out of it; from: how far from that line the face is
  function heap(x, z, tx, tz, ox, oz, half, from, tag, inside = false) {
    const chips = chipPile(ctx);
    for (let i = 0, n = [8, 18, 32][ctx.quality] ?? 32; i < n; i++) {
      const along = (rand() + rand() - 1) * (half + .25), out = from + rand() * rand() * .9, px = x + tx * along + ox * out, pz = z + tz * along + oz * out;
      if (!inside && geo.inBuilding?.(px, pz)) continue;
      const size = .35 + rand() * rand() * 1.2;
      color.copy(brickColour(rand())); if (i % 3 === 0) color.setHex(0xc4a98a); color.lerp(DUSTY, rand() * .7);
      chips.rest(px, (geo.floor(px, pz, .3) || 0) + size * .03, pz, size, color, tag);
    }
    chips.bound();
  }
  // a few of the list, spread over the next frames
  function fall(r, kind, points, max, force, extra = {}) {
    const y0 = (u) => r.ground(u, height), n = Math.min(max, points.length);
    for (let i = 0; i < n; i++) { const [u, y] = points[(rand() * points.length) | 0], inward = !!r.room.mesh && y - y0(u) < 2.9 && rand() < .62;
      queue.push({ r, kind, u: u + (rand() - .5) * .1, y: Math.max(.08, y - y0(u)), w: inward ? THICK + .15 + rand() * .45 : -.16 - rand() * .25, force, at: clock + i * .012 + (i > n * .7 ? .3 + rand() * .7 : 0), tries: 0, ...extra }); }
  }
  function dust(r, u, y, R, strength) {
    const fx = ctx.fx; if (!fx?.smoke) return; const n = Math.ceil(strength * ([.4, .7, 1][ctx.quality] ?? 1));
    for (let i = 0; i < n; i++) { const a = u + (rand() - .5) * R * 2, out = i % 3 ? .3 : -THICK - .2, s = i % 3 ? 1 : -1; fx.smoke(r.px(a, -out), Math.max(.2, y + (rand() - .5) * R), r.pz(a, -out), r.nx * s * (.4 + rand() * 1.6) + r.tx * (a - u) * .5, .15 + rand() * .5, r.nz * s * (.4 + rand() * 1.6) + r.tz * (a - u) * .5, .3 + R * .45 + rand() * .3, 1.6 + rand() * 2.2, rand() < .5 ? 0x84827f : 0x6b6a68, .24, 1.8); }
  }

  // ---- a blow
  let clock = 0, strikeSeq = 0; const pending = [], puffs = [];
  function defer(fn, cleanup, owner, info) { fn.cleanup = cleanup || null; if (owner) fn.r = owner; if (info) fn.info = info; pending.push(fn); return fn; }
  const isRealBuilding = b => !!(b && Array.isArray(b.p) && !syntheticBuildings.has(b));
  function dirOf(e) {
    let dx = e?.dir?.x, dy = e?.dir?.y ?? 0, dz = e?.dir?.z;
    if (!(Number.isFinite(dx) && Number.isFinite(dz)) || Math.hypot(dx, dz) < 1e-4) {
      const v = e?.vehicle;
      if (v && (Number.isFinite(v.vx) || Number.isFinite(v.vz)) && Math.hypot(v.vx || 0, v.vz || 0) > .05) { dx = v.vx; dy = 0; dz = v.vz; }
    }
    if (!(Number.isFinite(dx) && Number.isFinite(dz)) || Math.hypot(dx, dy, dz) < 1e-4) { dx = -(e?.nx || 0); dy = 0; dz = -(e?.nz || 0); }
    const l = Math.hypot(dx, dy, dz) || 1;
    return { x: dx / l, y: (Number.isFinite(dy) ? dy : 0) / l, z: dz / l };
  }
  // Immediate response for any vehicle impact: dust, plaster/brick chips and a short rubble sound proportional to the
  // momentum. Store hits that open a real contour get their full debris from scatterOpening; this covers partial damage
  // (cracks/HALF cells below GONE) and walls protected from breach, so no crash is silent or repeated every physics step.
  const impactEchoes = new WeakMap();
  function echoAllowed(e, w, p) {
    const key = e.vehicle && typeof e.vehicle === 'object' ? e.vehicle : w; if (!key) return true;
    const prev = impactEchoes.get(key);
    if (prev && prev.w === w && clock - prev.at < .32 && p <= prev.p * 1.08) return false;
    impactEchoes.set(key, { w, at: clock, p });
    return true;
  }
  function impactFeedback(w, S, e, power, opening = false) {
    if (!echoAllowed(e, w, power)) return;
    const A = S?.a || w?.a, B = S?.b || w?.b; if (!A || !B) return;
    const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz); if (L < .05) return;
    const tx = dx / L, tz = dz / L, u = clamp((e.x - A[0]) * tx + (e.z - A[1]) * tz, 0, L);
    const x = A[0] + tx * u, z = A[1] + tz * u, mass = e.mass || 1000;
    const baseY = e.up !== undefined ? e.up : (mass > 5000 ? 1.25 : mass < 600 ? .7 : .85);
    const top = Number.isFinite(S?.y1) ? S.y1 : Number.isFinite(w?.y1) ? w.y1 : 3;
    const y = clamp(baseY, .25, Math.max(.35, top - .1));
    let ox = e.nx, oz = e.nz;
    if (!(Number.isFinite(ox) && Number.isFinite(oz)) || Math.hypot(ox, oz) < .1) { ox = S?.nx ?? -tz; oz = S?.nz ?? tx; }
    const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
    const ratio = clamp(power / 26000, .06, 1), q = [.5, .75, 1][ctx.quality] ?? 1;
    const th = Number.isFinite(S?.thickness) && S.thickness > 0 ? S.thickness : .42, out = th * .5 + .08;
    const fx = ctx.fx;      // (smoke is a method of VehicleFX: keep its object)
    if (fx?.smoke) {
      const n = Math.max(1, Math.min(10, Math.round((opening ? 2 : 3 + ratio * 5) * q)));
      for (let i = 0; i < n; i++) {
        const along = (rand() - .5) * Math.min(2.4, .7 + ratio * 1.4);
        fx.smoke(x + tx * along + ox * out, Math.max(.1, y + (rand() - .5) * .5), z + tz * along + oz * out,
          ox * (.25 + rand() * .9) + tx * along * .3, .05 + rand() * .35, oz * (.25 + rand() * .9) + tz * along * .3,
          .25 + ratio * .85 + rand() * .3, .9 + rand() * 1.2, rand() < .5 ? 0x9a9082 : 0x7d786f, .22, 1.6);
      }
    }
    if (opening) return;
    const n = Math.max(1, Math.min(12, Math.round((2 + ratio * 9) * q)));
    const col = new THREE.Color(), tag = tagOfSurface(S) || tagOfBuilding(w?.building);
    for (let i = 0; i < n; i++) {
      const along = (rand() - .5) * Math.min(2, .45 + ratio * 1.1), yy = Math.max(.08, y + (rand() - .5) * .55);
      const small = rand() < .55, pw = small ? .045 + rand() * .07 : .09 + rand() * .16, ph = small ? .018 + rand() * .022 : .035 + rand() * .06, pd = .03 + rand() * .05;
      if (rand() < .32) col.copy(brickColour(rand())); else col.setHex(0xb9ad98);
      col.lerp(DUSTY, rand() * .35);
      const piece = rubble.add(x + tx * along + ox * (out + rand() * .12), yy, z + tz * along + oz * (out + rand() * .12), rand() * 6.28,
        pw, ph, pd, Math.max(.03, pw * ph * pd * 1400), col,
        ox * (.5 + rand() * ratio * 1.8) + tx * along * .5, .25 + rand() * ratio * 1.1, oz * (.5 + rand() * ratio * 1.8) + tz * along * .5, 'stone', tag);
      if (piece) piece.life = 90 + rand() * 80;      // chips fade quickly, before the solid pool reuses them
    }
    ctx.audio?.play?.('rubble', clamp(.22 + ratio * .45, .22, .62), { x, z });
  }
  // The real building a hand-made/unregistered collider belongs to: same line/last owner, or footprint containing the
  // wall stretch. Never creates a fake rectangular footprint in geo.solid.
  function realBuildingForWall(w, x, z) {
    if (isRealBuilding(w.building)) return w.building;
    if (typeof w.building === 'string') { for (const b of geo.solid.near(x, z, 8)) if (isRealBuilding(b) && buildingId(b) === w.building) return b; }
    if (!w.a || !w.b) return null;
    const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    const wx = w.b[0] - w.a[0], wz = w.b[1] - w.a[1], WL = Math.hypot(wx, wz) || 1, wtx = wx / WL, wtz = wz / WL;
    let best = null, bestScore = Infinity;
    const consider = (b) => {
      if (!isRealBuilding(b) || (b.h ?? 8) < 2.6) return;
      let minOff = Infinity, overlap = false;
      for (let ri = 0; ri < b.p.length; ri++) for (let i = 0; i < b.p[ri].length; i++) {
        const a = b.p[ri][i], c = b.p[ri][(i + 1) % b.p[ri].length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1;
        if (Math.abs((dx / L) * wtx + (dz / L) * wtz) < .9) continue;
        const o1 = Math.abs((w.a[0] - a[0]) * -wtz + (w.a[1] - a[1]) * wtx), o2 = Math.abs((w.b[0] - a[0]) * -wtz + (w.b[1] - a[1]) * wtx);
        const off = (o1 + o2) / 2; if (off > .8) continue;
        const p0 = (w.a[0] - a[0]) * (dx / L) + (w.a[1] - a[1]) * (dz / L), p1 = (w.b[0] - a[0]) * (dx / L) + (w.b[1] - a[1]) * (dz / L);
        if (Math.min(L, Math.max(p0, p1)) - Math.max(0, Math.min(p0, p1)) < .2) continue;
        overlap = true; minOff = Math.min(minOff, off);
      }
      if (!overlap) return;
      const inside = inPoly(mx, mz, b.p) ? 0 : .15;
      const score = minOff + inside;
      if (score < bestScore) { bestScore = score; best = b; }
    };
    for (const b of geo.solid.near(mx, mz, WL / 2 + 2)) consider(b);
    if (!best) for (const o of geo.walls.near(mx, mz, WL / 2 + 1)) if (o !== w && isRealBuilding(o.building)) consider(o.building);
    if (!best) for (const b of geo.solid.near(x, z, 2)) if (isRealBuilding(b) && inPoly(x, z, b.p)) { best = b; break; }
    return best;
  }
  // Stable surface id for a vehicle collider wall: explicit collider.surfaceId first, then a deterministic association
  // by the wall's own line/owner (never by the impact point), cached per collider object.
  function resolveColliderSurface(w, x, z, y, nx, nz) {
    if (!w) return null;
    const usable = S => S && !S._isSlab && S.a && S.b && !S.legacyBreach && !S.invalidated && !S.off && !S.removed;
    if (w.surfaceId) { const S = store.get(w.surfaceId); if (usable(S)) return S; }
    const cached = colliderSurfaces.get(w);
    if (cached) { const S = store.get(cached); if (usable(S)) return S; colliderSurfaces.delete(w); }
    if (!w.a || !w.b) return null;
    const wx = w.b[0] - w.a[0], wz = w.b[1] - w.a[1], WL = Math.hypot(wx, wz) || 1, wtx = wx / WL, wtz = wz / WL;
    const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    const bkey = isRealBuilding(w.building) ? buildingId(w.building) : typeof w.building === 'string' ? w.building : null;
    let best = null, bestScore = Infinity;
    for (const S of store.near(mx, mz, WL / 2 + 1.1)) {
      if (!usable(S)) continue;
      const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
      if (Math.abs(tx * wtx + tz * wtz) < .95) continue;
      const th = Number.isFinite(S.thickness) && S.thickness > 0 ? S.thickness : .42;
      const offA = Math.abs((w.a[0] - S.a[0]) * -tz + (w.a[1] - S.a[1]) * tx), offB = Math.abs((w.b[0] - S.a[0]) * -tz + (w.b[1] - S.a[1]) * tx);
      const off = Math.max(offA, offB);
      if (off > Math.max(.55, th * .5 + .35)) continue;
      const p0 = (w.a[0] - S.a[0]) * tx + (w.a[1] - S.a[1]) * tz, p1 = (w.b[0] - S.a[0]) * tx + (w.b[1] - S.a[1]) * tz;
      const s = Math.max(0, Math.min(p0, p1)), e = Math.min(L, Math.max(p0, p1));
      if (e - s < Math.min(.2, WL * .5)) continue;
      if (bkey) {
        const owners = Array.isArray(S.owners) ? S.owners : [];
        const refKey = S.buildingRef && Array.isArray(S.buildingRef.p) ? buildingId(S.buildingRef) : null;
        if (!owners.includes(bkey) && refKey !== bkey) continue;
      }
      const sy0 = Number.isFinite(S.y0) ? S.y0 : -Infinity, sy1 = Number.isFinite(S.y1) ? S.y1 : Infinity;
      if (Number.isFinite(y) && (y < sy0 - .35 || y > sy1 + .35)) continue;
      if (nx != null && nz != null && Math.hypot(nx, nz) > .1) {
        const nl = Math.hypot(nx, nz), snx = Number.isFinite(S.nx) ? S.nx : -tz, snz = Number.isFinite(S.nz) ? S.nz : tx;
        if (Math.abs((nx / nl) * snx + (nz / nl) * snz) < .5) continue;
      }
      const exact = (Math.abs(Math.min(p0, p1)) < .02 && Math.abs(Math.max(p0, p1) - WL) < .02) ||
        (Math.abs(Math.min(p0, p1)) < .02 && Math.abs(Math.max(p0, p1) - L) < .02);
      const score = off + (S.role === 'far' ? 1.2 : 0) + (exact ? 0 : .04);
      if (score < bestScore) { bestScore = score; best = S; }
    }
    if (best) { colliderSurfaces.set(w, best.id); return best; }
    return null;
  }
  // A destructible wall of a real building that has no store surface yet is registered from its true owner before the
  // blow; it never falls back to an independent legacy Wall/room.
  function ensureWallSurface(w, x, z, y, nx, nz, blast = false, through = false) {
    const existing = resolveColliderSurface(w, x, z, y, nx, nz);
    if (existing) return existing;
    if (!w?.a || !w?.b) return null;
    const b = realBuildingForWall(w, x, z);
    if (!b) return null;
    if (!w.building || !isRealBuilding(w.building)) w.building = b;
    if (!covers(w, blast, through)) return null;
    const y0 = Number.isFinite(w.y0) ? w.y0 : -1.6, y1 = Number.isFinite(w.y1) ? w.y1 : (b.h ?? 8);
    const spec = {
      a: [w.a[0], w.a[1]], b: [w.b[0], w.b[1]], y0, y1, owners: [buildingId(b)], buildingRef: b, building: buildingId(b),
      kind: typeof w.kind === 'number' ? w.kind : (b.k ?? 0), role: 'facade', faces: [], attachments: [],
    };
    let rec = null;
    try {
      if (geometry?.registerSurface) rec = geometry.registerSurface(spec);
      else if (typeof store.register === 'function') rec = store.register(spec);
    } catch { rec = null; }
    if (!rec) return null;
    rec = store.get(rec.id) || rec;
    if (rec && !rec.legacyBreach && !rec.invalidated) { colliderSurfaces.set(w, rec.id); return rec; }
    return null;
  }
  // Shared/offset surfaces: an opening on a wall between A and B must also generate the neighbouring owner's plan,
  // rooms and geo.holes predicate, otherwise geo.inBuilding keeps the far side sealed (wall "intact" from inside).
  function ensureSharedOwnerRooms(surface) {
    if (!surface || surface._isSlab || !surface.a || !surface.b || surface.legacyBreach) return;
    const d = store.damage?.(surface.id);
    const ops = (d?.openings || []).filter(o => o && o.through !== false && !o.door && o.polygon);
    if (!ops.length) return;
    const owners = new Set(Array.isArray(surface.owners) ? surface.owners : []);
    const primary = spaces.buildingFor?.(surface) || surface.buildingRef || null;
    const primaryKey = primary ? buildingId(primary) : null;
    const dx = surface.b[0] - surface.a[0], dz = surface.b[1] - surface.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    let nx = Number.isFinite(surface.nx) ? surface.nx : -tz, nz = Number.isFinite(surface.nz) ? surface.nz : tx;
    for (const o of ops) {
      const rings = Array.isArray(o.polygon?.[0]?.[0]) ? o.polygon : [o.polygon];
      for (const ring of rings) {
        if (!Array.isArray(ring) || !ring.length) continue;
        let cu = 0, yMin = Infinity, yMax = -Infinity;
        for (const p of ring) { cu += p[0]; yMin = Math.min(yMin, p[1]); yMax = Math.max(yMax, p[1]); }
        cu /= ring.length;
        const qx = surface.a[0] + tx * cu, qz = surface.a[1] + tz * cu;
        const found = new Map();
        for (const side of [1, -1]) for (const dist of [.35, .9]) {
          const sx = qx + nx * side * dist, sz = qz + nz * side * dist;
          for (const b of geo.solid.near(sx, sz, .8)) {
            if (!isRealBuilding(b) || (b.h ?? 8) < 2.6) continue;
            const bid = buildingId(b); if (!owners.has(bid) || bid === primaryKey || found.has(bid)) continue;
            if (!inPoly(sx, sz, b.p)) continue;
            found.set(bid, b);
          }
        }
        for (const b of found.values()) {
          const levels = spaces.levelsOf?.(b); if (!levels?.floors) continue;
          let floors = levels.floors.filter(f => yMax >= f.y0 - .06 && yMin <= f.y1 + .06);
          if (!floors.length) { const fi = spaces.floorForY?.(b, (yMin + yMax) / 2); const f = levels.floors.find(q => q.index === fi); if (f) floors = [f]; }
          for (const fl of floors) {
            const plan = spaces.ensureFloor ? spaces.ensureFloor(b, fl.index) : spaces.planFor(b, fl.index);
            if (!plan?.spaces) continue;
            for (const space of plan.spaces) {
              if (!space || space.recess || space.floor !== fl.index) continue;
              let touch = false;
              for (const side of [1, -1]) for (const dist of [.35, .9]) {
                if (pointInRings(qx + nx * side * dist, qz + nz * side * dist, space.polygon)) { touch = true; break; }
              }
              if (touch) { try { spaceRooms.ensureRoom(space); } catch { /* keep shared room building safe */ } }
            }
          }
        }
      }
    }
  }
  // Registered store surface struck by a vehicle (legacy name kept for the runtime): stable id from the collider.
  function registeredWallAt(x, z, y, nx, nz, w = null) {
    if (w) return resolveColliderSurface(w, x, z, y, nx, nz);
    const cands = store.near(x, z, 1.6);
    let best = null, bestScore = Infinity;
    for (const S of cands) {
      if (!S || S._isSlab || !S.a || !S.b || S.off || S.removed || S.legacyBreach || S.invalidated) continue;
      const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
      const u = (x - S.a[0]) * tx + (z - S.a[1]) * tz;
      if (u < -.25 || u > L + .25) continue;
      const w_ = (x - S.a[0]) * -tz + (z - S.a[1]) * tx;
      const th = Number.isFinite(S.thickness) && S.thickness > 0 ? S.thickness : .42;
      if (Math.abs(w_) > Math.max(.55, th * .5 + .35)) continue;
      const sy0 = Number.isFinite(S.y0) ? S.y0 : -Infinity, sy1 = Number.isFinite(S.y1) ? S.y1 : Infinity;
      if (y < sy0 - .3 || y > sy1 + .3) continue;
      const snx = Number.isFinite(S.nx) ? S.nx : -tz, snz = Number.isFinite(S.nz) ? S.nz : tx;
      if (nx != null && nz != null && Math.hypot(nx, nz) > .1) {
        const nl = Math.hypot(nx, nz);
        if (Math.abs((nx / nl) * snx + (nz / nl) * snz) < .5) continue;
      }
      const score = Math.abs(w_) + (S.role === 'far' ? 1.5 : 0);
      if (score < bestScore) { bestScore = score; best = S; }
    }
    return best;
  }
  function hit(e) {
    const w = e.wall; if (!destructionOn() || !w || e.speed < 3.2) return;
    if (!isRealBuilding(w.building)) {
      // A hand-made/unregistered wall adopts the real building it stands in (or along); a fake rectangular footprint is
      // never inserted in geo.solid, and only used as local legacy owner when no building exists at all.
      const real = realBuildingForWall(w, e.x, e.z);
      if (real) w.building = real;
      else if (!w.building) {
        const R = 7, b = { k: 'house', h: Math.max(6, w.y1 ?? 9), st: 0, p: [[[e.x - R, e.z - R], [e.x + R, e.z - R], [e.x + R, e.z + R], [e.x - R, e.z + R]]] };
        syntheticBuildings.add(b); w.building = b;
      }
    }
    const f = ctx.focus; if (Math.hypot(e.x - f.x, e.z - f.z) > (e.blast ? 320 : 140)) return;
    const mass = Number.isFinite(e.mass) && e.mass > 0 ? e.mass : 1000;
    const source = e.source ?? e.kind ?? (e.blast ? 'blast' : 'crash');
    const kinetic = e.kinetic === true && !e.blast && Number.isFinite(e.speed);
    const p = Number.isFinite(e.power) ? e.power : kinetic ? crashEnergy(mass, e.speed) : mass * e.speed;
    if (!(p > 300)) return;
    // Every wall of a real building goes through the same covers rule and the same store before any legacy fallback:
    // vehicles never open a second Wall/room beside the unified model. The original collider is disabled by spaces after
    // the first opening while its surface stays active, so callers still holding that wall resolve through the store.
    const cw = w.off ? { ...w, off: false } : w;
    // behind the drawn face of a hand-made place the house of the map stays shut: only the drawing is cut
    // (lib/breach-curated.js), so nobody ever looks into a hollow
    const gy = ctx.geo.height?.(e.x, e.z) || 0;
    const up = e.up !== undefined ? clamp(e.up, .5, 4) : 1.2;
    let shielded = !!ctx.curated?.stands(e.x, gy + up, e.z, e.nx, e.nz);
    if (!shielded && !realBehind(e.x, e.z, e.nx, e.nz, up) && ctx.curated?.sealed(cw.building)) { shielded = true; if (e.blast) ctx.curated.breakShut(e.x, up, e.z, e.nx, e.nz); }
    const allowed = !shielded && covers(cw, !!e.blast, !!e.through);
    if (isRealBuilding(w.building) && store && (geometry || store.register)) {
      const mass = e.mass || 1000;
      const up = e.up !== undefined ? clamp(e.up, .2, 4) : (mass > 5000 ? 1.25 : mass < 600 ? .7 : .85);
      // Surface records and the damage grid live in flat local metres above the ground: never add the terrain height here.
      const hy = up;
      // Resolve the registered collider before any guard that only talks about the generic wall: a registered real
      // wall (portico facade or gf.i kind 3 inner wall included) is masonry, never a column or arch of breakables.
      let S = surfaceFromCollider(w, e.x, e.z, hy, e.nx, e.nz);
      if (!S && allowed) S = ensureWallSurface(w, e.x, e.z, hy, e.nx, e.nz, !!e.blast, !!e.through);
      if (!allowed) { impactFeedback(w, S, e, p, false); return; }
      if (S && !S.legacyBreach) {
        if (S.invalidated) { impactFeedback(w, S, e, p, false); return; }
        const evId = e.id ?? e._damageId ?? (e._damageId = 'crash-' + (++strikeSeq));
        const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1;
        const t = clamp(((e.x - S.a[0]) * dx + (e.z - S.a[1]) * dz) / (L * L), 0, 1);
        const hw = Number.isFinite(e.hw) ? e.hw : e.vehicle?.hw, hl = Number.isFinite(e.hl) ? e.hl : e.vehicle?.hl;
        const before = store.openings?.(S.id) || [], beforeIds = before.length ? new Set(before.map(o => o.id)) : null;
        const res = store.commit({
          id: evId, source, power: p, radius: e.blast ? 1.6 : 1.0, blast: !!e.blast, time: clock,
          kinetic, speed: e.speed, mass, contact: e.contact ?? e.vehicle ?? null, dir: dirOf(e), hw, hl,
          hit: { id: S.id, surfaceId: S.id, kind: 'wall', t, x: e.x, y: hy, z: e.z, nx: e.nx, ny: 0, nz: e.nz, owner: S.id, hw, hl },
          surfaceId: S.id,
        });
        if (res?.applied) {
          const delta = Number.isFinite(res.deltaRaw) ? res.deltaRaw : p;
          const ops = res.openings || [];
          const liveOps = ops.filter(o => o && o.through !== false && !o.door);
          const hadLive = before.filter(o => o && o.through !== false && !o.door).length;
          const newOpening = res.structural > 0 && (beforeIds ? liveOps.some(o => o.id && !beforeIds.has(o.id)) : liveOps.length > hadLive);
          if (delta > 0 || res.structural > 0) impactFeedback(w, S, e, delta, newOpening);
          stats.hits++;
        } else if (res?.below || res?.error) impactFeedback(w, S, e, p, false);
        return;
      }
      // No usable store surface (empty record or registration failure): still visible, never a silent return.
      impactFeedback(w, null, e, p, false);
      return;
    }
    if (!allowed) { impactFeedback(w, null, e, p, false); return; }
    if (!e.blast && p <= 1500) return;
    let ux = w.b[0] - w.a[0], uz = w.b[1] - w.a[1]; const len = Math.hypot(ux, uz); if (len < .02) return; ux /= len; uz /= len;
    let nx = uz, nz = -ux; if (nx * e.nx + nz * e.nz < 0) { nx = -nx; nz = -nz; }
    if (nx * e.nx + nz * e.nz < .5) return;                                          // a corner or an end of a wall, not its face
    let r = list.find(o => Math.abs(o.nx * nx + o.nz * nz) > .97 && Math.abs(o.w(e.x, e.z)) < .6 && o.u(e.x, e.z) > o.lo - .25 && o.u(e.x, e.z) < o.hi + .25);
    if (!r) {
      const cap = e.through ? MAX * 3 : e.blast ? MAX * 2 : MAX;
      if (p >= SERIOUS && list.length >= cap) {
        // Reclaim the farthest breach (first letting the normal far/out-of-sight repair run) so the bazooka never stops
        // working after a long session; the far ones go first, the ones at hand stay.
        ctx.mendFar?.();
        for (let guard = 0; list.length >= cap && guard < 64; guard++) {
          let far = null, farD = -1;
          for (const o of list) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d > farD) { farD = d; far = o; } }
          if (!far || far.fresh) break;
          removeBreach(far);
        }
      }
      if (p < SERIOUS || list.length >= cap || !covers(w, e.blast, e.through)) return;
      const k = (e.x - w.a[0]) * ux + (e.z - w.a[1]) * uz, q = [w.a[0] + ux * k, w.a[1] + uz * k];
      let [lo, hi] = w.virtual ? [(w.a[0] - q[0]) * ux + (w.a[1] - q[1]) * uz, (w.b[0] - q[0]) * ux + (w.b[1] - q[1]) * uz].sort((a, b) => a - b) : stretch(w, ux, uz, q); if (hi - lo < .55 || taken(q[0], q[1], nx, nz, e.blast)) return;                 // only a tiny pier or a sliver stays whole
      // along the facade as seen from the street: u grows with (nz, -nx)
      if (ux * nz - uz * nx < 0) [lo, hi] = [-hi, -lo];
      lo = Math.max(lo, -3.6); hi = Math.min(hi, 3.6);
      for (const o of list) { if (Math.abs(o.nx * nx + o.nz * nz) < .97 || Math.abs(o.w(q[0], q[1])) > .1) continue;      // beside an earlier breach, never over it
        const a = (o.px(o.lo, 0) - q[0]) * nz - (o.pz(o.lo, 0) - q[1]) * nx, b = (o.px(o.hi, 0) - q[0]) * nz - (o.pz(o.hi, 0) - q[1]) * nx; if (Math.min(a, b) >= 0) hi = Math.min(hi, Math.min(a, b)); else if (Math.max(a, b) <= 0) lo = Math.max(lo, Math.max(a, b)); }
      const top = Math.min(e.blast ? 24 : 7, w.building.h - .3);      // a rocket opens any floor if (hi - lo < .55 || top < 2) return;
      r = new Wall({ x: q[0], z: q[1], nx, nz, lo, hi, top, building: w.building, kind: w.kind }, materials);
      cut(r); if (!r.src.length) return;                                                                        // nothing drawn there to take out
      r.room = null; r.virtual = !!w.virtual; r.gaps = []; r.walls = []; r.at = -1; r.last = 0; r.groundAt = u => r.ground(u, height); r.height = height;
      collect(r); scene.add(r.group); list.push(r); registerWall(r); r.build(true);
      ctx.perf?.mark?.('breach', { x: q[0], z: q[1], w: r.hi - r.lo, h: r.top });
      const u0 = clamp(r.u(e.x, e.z), r.lo + .25, r.hi - .25);
      // the first blow is split in two frames: now the stretch is swapped (it looks just the same), next frame it is struck
      const b = r.fresh = { x: e.x, z: e.z, up: e.up, speed: e.speed, mass: e.mass, vehicle: e.vehicle, blast: e.blast, p };
      const clearFresh = () => { if (r.fresh === b) r.fresh = null; };
      const freshInfo = () => ({ surfaceId: r.storeId || null, revision: r.storeId ? (store.damage(r.storeId)?.revision ?? null) : null, pending: store.pending() });
      defer(() => { r.room = r.virtual ? false : e.through ? thin(r, u0) : plan(r, u0) || (e.blast ? thin(r, u0) : false); if (r.room) { r.ceil = r.ground(u0, height) + r.room.H; if (!r.room.thin) open(r); else solids.push(r.solid = (x, z) => r.gaps.length > 0 && r.room.has(x, z)); } }, clearFresh, r, freshInfo);
      defer(() => { r.fresh = null; strike(r, b, b.p); }, clearFresh, r, freshInfo); return;
    }
    if (r.fresh) { r.fresh.p = Math.max(r.fresh.p, p); return; }
    strike(r, e, p);
  }
  // a later hit on an intact stretch of an already breached wall widens the room so that stretch can open too
  function widen(r, u) {
    const m = r.room; if (!m || m.thin) return false;
    if (u >= m.u0 - .25 && u <= m.u1 + .25) return true;
    const nu0 = Math.max(r.lo + .05, Math.min(m.u0, u - 1.9)), nu1 = Math.min(r.hi - .05, Math.max(m.u1, u + 1.9));
    if (nu1 - nu0 < .6) return false;
    const d = depthAt(r, clamp(u, r.lo + .08, r.hi - .05), inPoly, list); if (d < .8) return false;
    m.u0 = nu0; m.u1 = nu1; m.D = Math.min(m.D, Math.max(.8, d)); m.opt.u0 = nu0; m.opt.u1 = nu1; m.opt.D = m.D;
    redraw(r, m); collide(r); return true;
  }
  function strike(r, e, p) {
    const t0 = performance.now();
    // One blow is reported several times (each side of the bumper, several steps). The damage store owns the dedup by
    // event id, the contact peak rule and the x1.8 structural boost; the legacy Wall computation runs once inside
    // store.commit through applyDamage on the shared grid, so there is only one damage grid.
    const S = surfaceAt(r, e.x, e.z);
    let info = null;
    if (S) {
      if (S.invalidated) return;
      const evId = e.id ?? e._damageId ?? (e._damageId = 'crash-' + (++strikeSeq));
      const u = clamp(r.u(e.x, e.z), r.lo + .25, r.hi - .25), hy = r.ground(u, height) + (e.up !== undefined ? e.up : 1.2);
      const res = store.commit({
        id: evId, source: e.source ?? e.kind ?? 'crash', power: p, radius: e.blast ? 1.6 : 1.0, blast: !!e.blast, time: clock,
        kinetic: e.kinetic === true && !e.blast && Number.isFinite(e.speed), speed: e.speed, mass: e.mass,
        contact: e.contact ?? e.vehicle ?? null,
        hit: { id: S.id, kind: 'wall', t: clamp((r.u(e.x, e.z) - r.lo) / Math.max(.01, r.hi - r.lo), 0, 1), x: e.x, y: hy, z: e.z, nx: e.nx, nz: e.nz, owner: S.id },
        surfaceId: S.id, _strikeEvent: e,
      });
      if (res.duplicate || res.below || res.invalidated || res.applied === false) return;
      info = res.legacy;
    }
    if (!info) {
      const add = p; if (add < 300) return;
      info = prepareBlow(r, e, e.blast ? add * 1.8 : add, { deltaRaw: add });
    }
    const { add, big, rx, ry, u, y, m, had, gapsBefore, lossBefore, out } = info;
    stats.hits++;
    const fallenWins = [...(out.torn || []), ...(out.felled || [])];
    for (const w of out.torn) if (w.severity > 1) {      // shards and stone come down from upstairs
      fall(r, 'glass', [[w.uc, w.y0 + .2], [w.uc - .3, w.y0], [w.uc + .3, w.y0]], 8, 1, { w: -.2 }); fall(r, 'plaster', [[w.uc - .4, w.y0 - .1], [w.uc + .4, w.y1 + .1]], 6, 1, { colour: w.trim });
      ctx.audio?.play?.('glass', .5, { x: e.x, z: e.z }); }
    for (const w of fallenWins) {      // every shutter leaf drawn and the torn frame fall as physical pieces
      if (w.hasShutters) { const bad = w.severity > 1; fall(r, 'cloth', [[w.uc + w.side * .95, w.y0 + .25]], 1, 1.6, { colour: w.shutter, size: .46, w: -.3 }); if (!(bad && h2(w.uc, 5) < .6)) fall(r, 'cloth', [[w.uc - w.side * .95, w.y0 + .25]], 1, 1.6, { colour: w.shutter, size: .46, w: -.3 }); }
      fall(r, 'cloth', [[w.uc - .3, w.y1 - .25]], 1, 1.8, { colour: w.trim, size: .32, w: -.25 }); fall(r, 'cloth', [[w.uc + .3, w.y0 + .3]], 1, 1.8, { colour: w.trim, size: .3, w: -.25 });
    }
    if (JSON.stringify(r.gaps) !== gapsBefore || (r.holes && !had)) collide(r);
    // nothing painted or hung stays in the air where the masonry has gone
    if (r.holes) ctx.graffiti?.strip((x, y, z) => { const a = r.u(x, z), w = r.w(x, z); return w > -.6 && w < .4 && a > r.lo && a < r.hi && r.broken(a, y + r.ground(a, height)); });
    const force = Math.min(4, e.speed * .22), peeled = r.loss.reduce((a, b) => a + Math.min(1, b), 0) - lossBefore;
    const colour = sampleColour(r);
    if (out.bricks.length) { fall(r, 'brick', out.bricks, big ? 70 : 48, force);
      const hx = r.px(u, 0), hz = r.pz(u, 0); heap(hx, hz, r.tx, r.tz, r.nx, r.nz, rx, .08, tagOfBuilding(r.building));
      if (r.room.mesh) heap(hx, hz, r.tx, r.tz, -r.nx, -r.nz, rx, THICK + .1, tagOfBuilding(r.building), true); }
    if (out.glass.length) { fall(r, 'glass', out.glass, 18, force + 1); ctx.audio?.play?.('glass', .7, { x: e.x, z: e.z }); }
    if (peeled > 4) fall(r, 'plaster', [[u - rx * .5, y], [u, y + ry * .5], [u + rx * .5, y], [u, y - ry * .3]], Math.min(14, Math.round(3 + peeled / 40)), force, { colour });
    for (const h of r.hang) { if (h.done || !h.mesh.parent) continue; const a = Math.max(h.u0, r.lo), b = Math.min(h.u1, r.hi); let n = 0, gone = 0;
      for (let i = Math.max(0, Math.floor((a - r.lo) / r.du)); i < Math.min(r.nc, (b - r.lo) / r.du); i++) for (let yy = h.y0 - .9; yy < h.y0; yy += r.dy) { const j = Math.floor((yy + 16 * .095) / r.dy); if (j >= 0 && j < r.nr) { n++; gone += r.gone[r.cell(i, j)]; } }
      if ((n && gone > n * .25) || (add > 30000 && Math.abs((a + b) / 2 - u) < rx && h.y0 - y < 2)) { r.drop(h); fall(r, 'cloth', [[(a + b) / 2, h.y0]], 1, force, { colour: h.colour, size: clamp(b - a, .5, 2.2), w: -h.o / 2 - .15 }); } }
    stats.ms = performance.now() - t0;
    if (out.bricks.length) { dust(r, u, y, rx, 18); for (let i = 1; i <= 7; i++) puffs.push({ at: clock + i * .22, r, u, y: y - i * .08, R: rx * (1 + i * .12), n: 8 - (i >> 1) }); ctx.audio?.play?.('rubble', Math.min(1, .5 + out.bricks.length / 80), { x: e.x, z: e.z }); }
    else { dust(r, u, y, rx * .6, 6); ctx.audio?.play?.('rubble', .35, { x: e.x, z: e.z }); }
    stats.breaches = list.length; stats.holes = list.filter(o => o.holes).length;
  }
  // the colour of the plaster that was hit, for the lumps that fall off it
  function sampleColour(r) { const T = r.src[0]; return T ? new THREE.Color(T.a[0][3], T.a[0][4], T.a[0][5]).lerp(new THREE.Color(0xc9b094), .3) : new THREE.Color(0xc9b094); }
  ctx.bus.on('crash', hit);
  // Public interface kept for existing callers: adapters route through the unified store when B/C are loaded (spaces),
  // and fall back to the legacy implementation until then.
  const hitAdapter = e => hit(e);
  const deeperAdapter = (x, z, door, y) => !door && !destructionOn() ? false      // (a door of a room already there still opens)
    : store.spaces?.deeper ? store.spaces.deeper(x, z, door, y) : deeper(x, z, door, y);
  const ledgeAdapter = (x, z, from, reach = 3) => {
    if (store.spaces?.ledge) { try { const v = store.spaces.ledge(x, z, from, reach); if (v !== undefined) return v; } catch {} }
    return ledge(x, z, from, reach);
  };
  const verticalHitAdapter = (x, y, z, py) => store.spaces?.verticalHit ? store.spaces.verticalHit(x, y, z, py) : verticalHit(x, y, z, py);
  const breakVerticalAdapter = h => !destructionOn() ? false : store.spaces?.breakVertical ? store.spaces.breakVertical(h) : breakVertical(h);
  const aboveAdapter = (x, z, from) => store.spaces?.above ? store.spaces.above(x, z, from) : above(x, z, from);
  const roofSpotAdapter = (x, z, from) => store.spaces?.roofSpot ? store.spaces.roofSpot(x, z, from) : roofSpot(x, z, from);
  ctx.breach = {
    covers, list, stats, rubble, hit: hitAdapter, deeper: deeperAdapter, doorAt, openDoor,
    ledge: ledgeAdapter, above: aboveAdapter, roofSpot: roofSpotAdapter,
    verticalHit: verticalHitAdapter, breakVertical: breakVerticalAdapter, materials, store, spaces, spaceRooms,
    queues: () => ({ rebuilds: store.pending(), builds: builds.pending, pending: pending.length, queue: queue.length, puffs: puffs.length }),
  };
  ctx.damageStore ||= store;      // D's hit-test/store discovery also finds it directly

  // Shaders are made ready while nothing happens yet, so that the first blow does not stall a frame
  function warm() {
    const g = new THREE.Group(), tri = attrs => { const geometry = new THREE.BufferGeometry(); for (const [n, s] of attrs) geometry.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(s * 3), s)); return geometry; };
    const facade = [['position', 3], ['normal', 3], ['color', 3], ['aUv', 2], ['aInfo', 4], ['aGround', 1]];
    for (const [material, attrs] of [[materials.facade, facade], [materials.damaged, [...facade, ['aDm', 4], ['aQ', 2]]], [materials.inside, [['position', 3], ['normal', 3], ['color', 3], ['aQ', 3], ['aGround', 1]]]]) { const m = new THREE.Mesh(tri(attrs), material); m.receiveShadow = true; g.add(m); }
    furniture(); prewarm(ctx, rubble.mesh); prewarm(ctx, g).finally(() => g.traverse(o => o.geometry?.dispose()));
    prewarmShatter(ctx);
  }

  // … and so is the code that reshapes a wall, run once on a wall that nobody sees
  function rehearse() {
    const r = new Wall({ x: 0, z: 0, nx: 0, nz: 1, lo: -3.5, hi: 3.5, top: 7, building: null }, materials);
    const corner = (u, y) => [0, 0, 1, 1, 1, 1, u / 3, y, 12, 1, .5, 3, 0];
    for (const t of [[-3.5, 0, 3.5, 0, 3.5, 7], [-3.5, 0, 3.5, 7, -3.5, 7]]) { const T = { p: [[t[0], t[1]], [t[2], t[3]], [t[4], t[5]]], tri: t }; T.a = T.p.map(q => corner(...q)); r.src.push(T); r.marks(T); }
    r.level = null; r.groundAt = () => 0; r.height = () => 0; r.room = { u0: -3, u1: 3, D: 3, H: 3 }; r.blow(0, 1.4, 1.8, 2, 60000, [-3, 3], 3.8); r.blow(0, 2, 1.8, 2, 60000, [-3, 3], 3.8); r.gapsOf(height); r.build(true); r.dispose();
  }

  // ---- the heaps are solid: a mound that walkers and wheels ride over
  function heapHeight(x, z) {
    let best = 0;
    for (const r of list) { const m = r.mound; if (!m) continue; const u = r.u(x, z), w = r.w(x, z), a = (u - m.mid) / (m.spread * 1.3); if (a <= -1 || a >= 1) continue;
      const d = w < 0 ? -w / 1.25 : w > THICK ? (m.inside ? (w - THICK) / 1.1 : 2) : 0; if (d >= 1) continue;
      best = Math.max(best, m.high * (1 - a * a) * (1 - d * d)); }
    return best;
  }
  const floor0 = geo.floor, vfloor0 = geo.vfloor;
  geo.floor = (x, z, y) => { const f = floor0?.(x, z, y) || 0; return list.length && !(f < -1.5) ? f + heapHeight(x, z) : f; };
  geo.vfloor = function (v, x, z) { return vfloor0.call(this, v, x, z) + (list.length && !v?.deep ? heapHeight(x, z) : 0); };
  if (geo.floorFor) { const floorFor0 = geo.floorFor; geo.floorFor = (p, x, z) => floorFor0(p, x, z) + (list.length ? heapHeight(x, z) : 0); }      // people on foot climb them too
  // loose things rest on the same shape (a hull for the side on the street, one for the side in the room)
  function solidify(r) {
    const W = ctx.physics, m = r.mound; if (!W || !m || r.hull === Math.round(m.high * 20) + ':' + m.inside) return;
    r.hull = Math.round(m.high * 20) + ':' + m.inside; for (const c of r.hulls || []) W.world.removeCollider(c, false); r.hulls = [];
    for (const [dir, from, reach] of [[-1, 0, 1.1], [1, THICK, m.inside ? .9 : 0]]) { if (!reach) continue; const pts = [];
      for (let i = 0; i <= 8; i++) { const a = i / 4 - 1, u = m.mid + a * m.spread * 1.25, h = m.high * Math.max(.02, 1 - a * a) * .8, edge = from + dir * reach * Math.max(.1, 1 - a * a); pts.push(r.px(u, from), h, r.pz(u, from), r.px(u, from), 0, r.pz(u, from), r.px(u, edge), 0, r.pz(u, edge)); }
      const desc = W.hull?.(new Float32Array(pts)); if (desc) r.hulls.push(desc); }
  }
  // wheels on rubble: it drags, it shakes, and at speed it knocks the underside
  const on = new WeakMap(), around = [];
  function rumble(dt) {
    for (const r of list) { const m = r.mound; if (!m || m.high < .1) continue;
      for (const o of ctx.movers?.near(r.px(m.mid, -.4), r.pz(m.mid, -.4), m.spread * 1.3 + 3, around) || []) { if (o.kind === 'ped' || o.hidden) continue; const v = o.ref === 'player' ? o.veh : o.ref?.t ? o.ref : null; if (!v?.t) continue;
        let h = 0; const s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (const f of [-.75, 0, .75]) for (const q of [-.8, .8]) h = Math.max(h, heapHeight(o.x - s * o.hl * f + c * o.hw * q, o.z - c * o.hl * f - s * o.hw * q));
        if (h < .04) continue; const speed = Math.hypot(v.vx || 0, v.vz || 0), s0 = on.get(v); on.set(v, clock); if (!v.mode) continue;
        const k = Math.max(0, 1 - dt * (.2 + h * 2) * Math.min(1, 1300 / v.t.mass)); v.vx *= k; v.vz *= k;
        const D = ctx.traffic?.driving; if (D && D.v === v && speed > 1.5) { D.shake = Math.max(D.shake || 0, Math.min(.14, h * speed * .05)); D.heaveV = (D.heaveV || 0) + (rand() - .4) * h * speed * .25; D.rollV = (D.rollV || 0) + (rand() - .5) * h * speed * .3; }
        if ((s0 === undefined || clock - s0 > 1) && speed > 7) { damageVehicle(v, 2 + speed * h * .9, o.x - s * o.hl * .8, o.z - c * o.hl * .8); ctx.audio?.play?.('curb', .7, { x: o.x, z: o.z }); }
      } }
  }

  // remove one breach completely (used by far repair and by reuse when the cap is reached)
  function removeBreach(r, fromStore = false) {
    if (!list.includes(r)) return false;
    if (!fromStore) {
      // the store is the single owner of damage: restoring its surfaces clears the journal and notifies this layer
      const ids = liveIds(r).filter(id => (store.damage(id)?.total || 0) > 0);
      if (ids.length) {
        store.restore(ids);
        if (!list.includes(r)) { stats.breaches = list.length; stats.holes = list.filter(o => o.holes).length; return true; }
      }
    }
    builds.cancel(r); r.queued = false;
    r.restore(); r.walls.forEach(remove); r.walls = [];
    for (const w of r.covered) { originals.get(w).gaps.delete(r); split(w); }
    for (const w of r.shut || []) w.off = false;
    for (const c of r.hulls || []) ctx.physics?.world.removeCollider(c, false);
    for (const t of r.things || []) if (t.prop) ctx.indoorProps?.drop(t.prop);
    for (const m of r.ups || []) { m.walls?.forEach(remove); for (const t of m.things || []) if (t.prop) ctx.indoorProps?.drop(t.prop); }
    const k = solids.indexOf(r.solid); if (k >= 0) solids.splice(k, 1);
    scene.remove(r.group); r.dispose(); list.splice(list.indexOf(r), 1);
    for (const q of [queue, puffs]) for (let i = q.length - 1; i >= 0; i--) if (q[i].r === r) q.splice(i, 1);
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i]?.r === r) pending.splice(i, 1);
    if (r.fresh) r.fresh = null;
    return true;
  }
  // A store restore (mend or cap reuse) removes the legacy breach whose spans are all back to whole.
  store.onRestore(ids => {
    try {
    const set = new Set(ids);
    for (const r of [...list]) {
      const live = liveIds(r);
      if (!live.length || !live.some(id => set.has(id))) continue;
      if (live.every(id => set.has(id) || !((store.damage(id)?.total || 0) > 0))) removeBreach(r, true);
    }
    for (const id of ids) scattered.delete(id);
    try { spaceRooms.restore(ids); } catch (err) { /* keep restore safe */ }
    tryRebindSupports();
    const keys = new Set();
    for (const id of ids) {
      const S = store.get(id); if (!S) continue;
      const k = S.buildingRef && Array.isArray(S.buildingRef.p) ? buildingId(S.buildingRef) : tagOfBuilding(S.building);
      if (k) keys.add(k);
      else if (Array.isArray(S.owners)) for (const o of S.owners) { const t = tagOfBuilding(o); if (t) keys.add(t); }
    }
    if (keys.size) { const gone = tag => typeof tag === 'string' && keys.has(tag); rubble.clearWhere(gone); ctx.chips?.clearWhere(gone); ctx.chips?.bound(); }
    stats.breaches = list.length; stats.holes = list.filter(o => o.holes).length; ctx.shadowsDirty = true;
    } catch (err) { reportError('restore-listener', err, null); }
  });
  // far behind one's back a house is made whole again (layers/mend.js): all its owners are restored together, atomically,
  // only when every one of them is far and out of sight (the store checks each owner and groups shared walls).
  function mend(far, alreadyRestored = null) {
    const restored = Array.isArray(alreadyRestored) ? alreadyRestored : store.mend(far);
    for (const r of list) {
      const live = liveIds(r);
      if (live.some(id => restored.includes(id)) && live.every(id => restored.includes(id) || !((store.damage(id)?.total || 0) > 0))) removeBreach(r, true);
    }
    // legacy breaches without a store surface (hand-made/unmanaged fallback) keep the old per-building rule
    const orphan = new Set(list.filter(r => !liveIds(r).length && list.every(o => o.building !== r.building || far(o.x, o.z))));
    for (const r of orphan) removeBreach(r, true);
    tryRebindSupports();
    stats.breaches = list.length; stats.holes = list.filter(o => o.holes).length; ctx.shadowsDirty = true;
    return restored;
  }
  (ctx.menders ||= []).push(mend);

  let tidy = 0, frames = 0;
  return dt => {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    clock += dt;
    // every independent step below is isolated: a single failed rebuild, callback, piece or dust puff is
    // reported and dropped without stopping the others, and never escapes to the layer guard
    try { store.update(); } catch (err) { reportError('store', err, null); }
    try { spaces.updateDoors?.(dt); } catch (err) { reportError('doors', err, null); }
    if (geometry?.takeFragments) {
      let got = null;
      try { got = geometry.takeFragments(); } catch (err) { reportError('fragments-take', err, null); }
      if (got) for (let i = 0; i < got.length; i++) {
        const f = got[i];
        try { spawnFragment(f); } catch (err) { reportError('fragment', err, null); }
      }
    }
    if (list.length) { try { rumble(dt); } catch (err) { reportError('rumble', err, null); } }
    frames++;
    if (frames === 90) { try { warm(); } catch (err) { reportError('warm', err, null); } }
    else if (frames === 120) { try { rehearse(); } catch (err) { reportError('rehearse', err, null); } }
    if (pending.length) {
      const task = pending.shift();
      try { task(); }
      catch (err) {
        try { task.cleanup?.(err); } catch (e2) { reportError('pending-cleanup', e2, null); }
        reportError('pending', err, task.info || null);
      }
    }
    let budget = 7;
    for (let i = queue.length - 1; i >= 0 && budget > 0; i--) {
      const q = queue[i];
      if (!q || q.at > clock) continue;
      budget--;
      try {
        if (piece(q)) q.at = clock + .2; else queue.splice(i, 1);
      } catch (err) {
        queue.splice(i, 1);
        reportError('piece', err, null);
      }
    }
    try { rubble.update(dt); } catch (err) { reportError('rubble', err, null); }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i];
      if (!q || q.at > clock) continue;
      try { dust(q.r, q.u, Math.max(.3, q.y), q.R, q.n); puffs.splice(i, 1); }
      catch (err) { puffs.splice(i, 1); reportError('puff', err, null); }
    }
    if (!list.length) return;
    try { builds.update(); } catch (err) { reportError('builds', err, null); }
    for (const r of list) if ((r.dirty || r.patchDirty || r.pendingCore) && !r.queued) {
      r.queued = true;
      try {
        builds.schedule(r, ++r.gen, () => (function* () {
          try {
            // Coalesce everything pending on this wall into one budgeted pass (panel, patch, core).
            for (let pass = 0; pass < 6; pass++) {
              yield* r.buildSteps(false);
              if (!r.dirty && !r.patchDirty && !r.pendingCore) break;
            }
          } finally { r.queued = false; }
        })());
      } catch (err) {
        r.queued = false;
        reportError('wall-schedule', err, () => ({ surfaceId: r.storeId || null, revision: r.storeId ? (store.damage(r.storeId)?.revision ?? null) : null, pending: store.pending() }));
      }
    }
    if ((tidy += dt) < .25) return; tidy = 0; const p = ctx.camera.position;
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i]; if (!r || !list.includes(r)) continue;
      try {
        solidify(r);
        const d = Math.hypot(r.x - p.x, r.z - p.z);
        if (d < 260) cut(r); else r.shown = false;
        r.group.visible = r.shown && p.y < 250 && d < 230; if (r.stuff) r.stuff.visible = d < 60 || (r.things || []).some(t => t.prop?.moved);
        r.hang = r.hang.filter(h => h.mesh.parent);
      } catch (err) {
        reportError('tidy', err, () => ({ surfaceId: r.storeId || null, revision: r.storeId ? (store.damage(r.storeId)?.revision ?? null) : null, pending: store.pending() }));
      }
    }
  };
}
