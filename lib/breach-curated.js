// Everything drawn by hand breaks, by rule: a blow takes a ragged volume out of whatever is drawn where it lands, and
// behind it stands thick dark masonry. No registration and no walls of its own: the drawing itself is what is hit and
// cut, so a place added tomorrow breaks like the others (see CONTRACT.md, "Hand-made places break by rule").
//
// The masonry closes the hole exactly where material was taken, so what is seen stays what stops the walker: the
// collision written for the place is left as it is, and nobody ever looks into the hollow of a model or through to the sky.
// Work happens only when something is hit; a mesh is indexed the first time a blow comes near it.
//
// Coordinates here are real ones (y as drawn on screen, terrain included).
import * as THREE from 'three';
import { subtractOpenings, triangulatePolygon } from './breach-geometry.js';
import { destructionOn } from './damage-switch.js';
import { isMasonry } from './breach-spaces.js';
import { prewarm, deferBoot } from './prewarm.js';
import { heapAt } from './debris-pieces.js';

// Layers whose additions are NOT broken this way, and why. Every other layer of main.js is, present and future.
export const EXEMPT = {
  sky: 'the sky itself', streets: 'the ground (craters)', terrain: 'the ground (craters)', grass: 'vegetation', trees: 'trees fall on their own',
  buildings: 'houses of the map: lib/breach.js', stream: 'houses of the map: lib/breach.js', landmarks: 'towers have lib/towers.js; its places are taken from ctx.placeItems',
  signs: 'street signs break on their own', streetlife: 'street furniture breaks on its own', colonne: 'columns break on their own', felling: 'what falls',
  galleria: 'a real interior: lib/breach-fronts.js opens it', salaborsa: 'a real interior: lib/breach-fronts.js opens it', modernissimo: 'underground hall', binari: 'underground: lib/binari-damage.js',
  controls: 'the player', carry: 'the player', firstperson: 'the player', people: 'people', pigeons: 'animals', traffic: 'vehicles', transit: 'vehicles', treni: 'vehicles', bikeshare: 'vehicles',
  buskers: 'people', studentlife: 'people', rave: 'people and their gear', nightlife: 'people', spawner: 'vehicles', 'quadrilatero-vita': 'people and vans', missions: 'characters and markers', food: 'what is held',
  sit: 'what is held and served', weapons: 'what is held', towers: 'lib/towers.js', asinelli: 'lib/towers.js (inside of a tower)',
  breach: 'the damage itself', destruction: 'the damage itself', fire: 'effects', effects: 'effects', loose: 'loose things', physics: 'loose things', audio: 'sound', mend: 'repairs', graffiti: 'paint on walls, cut with them',
};

// Layers that draw no wall a projectile could stop on (drawn). Every other one counts, the exempt ones too: an interior
// keeps its walls, whether or not they can be cut by this module. The houses of the map are solid on their own.
const NO_WALLS = new Set(['buildings', 'stream', 'sky', 'streets', 'terrain', 'grass', 'weather', 'fire', 'effects', 'audio', 'weapons', 'controls', 'carry', 'firstperson', 'food', 'sit', 'missions', 'people', 'pigeons', 'traffic']);
// rooms hidden while nobody can see into them: still there
const INSIDE = new Set(['galleria', 'salaborsa']);

// layers whose drawings move about: no mark of a blast is laid on them (lib/damage-skin.js)
const MOVING = new Set(['traffic', 'transit', 'treni', 'bikeshare', 'spawner', 'people', 'pigeons', 'buskers', 'studentlife', 'rave', 'nightlife', 'carry', 'firstperson', 'food', 'sit', 'weapons', 'controls', 'missions', 'loose', 'physics']);

// Layers that only dress houses of the map (boards, shop fronts, stalls). Their drawing is cut too, but the house behind
// them breaks as any house: no masonry of their own, and they do not keep it shut. Anything else is taken to be a
// building of its own, which is the safe side: never a hollow to look into.
export const DRESSING = new Set(['vie', 'moline', 'moline-locali', 'quadrilatero', 'quadrilatero-locali', 'natale', 'scuderia', 'giannino', 'caffe']);

const CELL = 4, BACK = .12, DEPTH = .45, MIN_FACE = .3, FAR = 300, NICHES = 40;
const RADIUS = 1.15;

// old brickwork in the dark: courses of 7 cm on a tile one metre square
function bricks() {
  const N = 128, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const row = y >> 3, at = (x + (row & 1) * 16) % N, id = (at >> 5) * 7 + row * 13, mortar = (y & 7) === 0 || (at & 31) === 0;
    const k = mortar ? .5 : .78 + (id * 37 % 11) / 30 + ((x * 7 + y * 13) % 5) / 60;
    px.set(mortar ? [96, 82, 70, 255] : [Math.min(255, 150 * k), Math.min(255, 78 * k), Math.min(255, 54 * k), 255], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function createCurated(ctx) {
  const roots = new Set(), city = new Set(), sealedOf = new WeakMap(), dressing = new WeakSet(), indexes = new WeakMap(), niches = [];
  const v = new THREE.Vector3(), all = new Set(), inside = new WeakSet(), moving = new WeakSet(), watchers = [];
  const tell = (what, n) => { for (const f of watchers) f(what, n.x, n.y, n.z, n); };
  const height = (x, z) => ctx.geo?.height?.(x, z) || 0;
  const backing = new THREE.MeshLambertMaterial({ map: bricks(), vertexColors: true, side: THREE.DoubleSide, emissive: 0x0c0705 });
  backing.userData.noTerrain = true;
  // its shader and texture are made ready while nothing happens: the first hole in a hand-made place must not wait for them
  if (ctx.defer && ctx.renderer) deferBoot(ctx, 4200, () => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(size * 3), size));
    return prewarm(ctx, new THREE.Mesh(g, backing)).finally(() => g.dispose());
  });

  // ---- what may be broken
  function note(name, objects) { if (MOVING.has(name)) for (const o of objects) moving.add(o); if (!NO_WALLS.has(name)) for (const o of objects) { all.add(o); if (INSIDE.has(name)) inside.add(o); solidAt = -1e9; } if (name === 'buildings' || name === 'stream') for (const o of objects) city.add(o); if (!EXEMPT[name]) for (const o of objects) { roots.add(o); if (DRESSING.has(name)) dressing.add(o); } listed = null; }
  function add(...objects) { for (const o of objects) if (o) { roots.add(o); all.add(o); } listed = null; solidAt = -1e9; }
  function remove(...objects) { for (const o of objects) { roots.delete(o); city.delete(o); all.delete(o); } listed = null; solidAt = -1e9; }
  // what a wall or a piece of one is made of is at least two metres across; smaller things (people, chairs) are not cut
  const big = m => { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return m.name === 'curated-remnant' || Math.max(b.max.x - b.min.x, b.max.z - b.min.z) >= 2; };
  const solidMesh = m => !m.material?.isShaderMaterial && m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !(m.renderOrder < 0) && m.geometry?.attributes?.position
    && !m.userData.noBreak && !(Array.isArray(m.material) ? m.material.some(q => q.transparent) : m.material?.transparent);
  let listed = null, listedAt = 0;      // walking every root is not free: once in a while, or after a cut
  function meshes(houses = false) {      // houses: the drawing of the map's own buildings too
    if (houses) { const out = [...meshes()]; const walk = o => { if (!o.visible) return; if (solidMesh(o) && big(o)) out.push(o); for (const c of o.children) walk(c); }; for (const r of city) if (r.parent) walk(r); return out; }      // (a tile that was dropped has no parent: cutting it would be mended at once)
    const now = performance.now(); if (listed && now - listedAt < 250) return listed;
    const out = listed = []; listedAt = now;
    const walk = (o, dress) => { if (!o.visible) return; if (dress) dressing.add(o); if (solidMesh(o) && big(o)) out.push(o); for (const c of o.children) walk(c, dress); };
    for (const r of roots) if (r.parent) walk(r, dressing.has(r));
    for (const it of ctx.placeItems || []) if (it.near) walk(it.near, false);
    return out;
  }

  const same = (a, b) => { for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true; };
  // the triangles of a mesh where they are seen, in a grid of CELL metres
  function index(m) {
    m.updateWorldMatrix(true, false);
    const g = m.geometry, P = g.attributes.position, I = g.index?.array, e = m.matrixWorld.elements;
    let q = indexes.get(m);
    if (q && q.g === g && q.n === (I ? I.length : P.count) && same(q.e, e)) return q;
    const n = I ? I.length : P.count, T = new Float32Array(Math.floor(n / 3) * 9), grid = new Map(), box = new THREE.Box3();
    const ground = g.attributes.aGround, anchor = g.attributes.aAnchor, flat = m.material?.userData?.noTerrain;
    for (let t = 0, k = 0; t + 2 < n; t += 3, k += 9) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let j = 0; j < 3; j++) {
        const i = I ? I[t + j] : t + j;
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        // where the shader puts it (lib/terrain.js): on the ground under it, under its anchor, or at a height of its own
        if (!flat) { const own = ground ? ground.getX(i) : 0; v.y += own > 2048 ? own - 4096 : anchor ? height(anchor.getX(i), anchor.getY(i)) : height(v.x, v.z); }
        T[k + j * 3] = v.x; T[k + j * 3 + 1] = v.y; T[k + j * 3 + 2] = v.z; box.expandByPoint(v);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
      }
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const key = i * 8192 + j; let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(t);
      }
    }
    q = { g, n, e: e.slice(), T, grid, box, gone: q?.g === g ? q.gone : new Set() };
    indexes.set(m, q);
    return q;
  }
  const near = (m, x, z, r) => {      // cheap test before indexing
    const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    m.updateWorldMatrix(true, false);
    v.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld);
    return Math.hypot(v.x - x, v.z - z) <= g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis() + r;
  };
  function around(q, x0, z0, x1, z1, out) {
    out.clear();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const l = q.grid.get(i * 8192 + j); if (l) for (const t of l) if (!q.gone.has(t)) out.add(t);
    }
    return out;
  }

  // the shaft of a tower is left to lib/towers.js, whose falling is its own
  function tower(h) {
    for (const w of ctx.geo.walls?.near(h.x, h.z, 1.2) || []) {
      if (w.building?.k !== 'tower') continue;
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], k = Math.min(1, Math.max(0, ((h.x - w.a[0]) * dx + (h.z - w.a[1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(h.x - w.a[0] - dx * k, h.z - w.a[1] - dz * k) < 1) return true;
    }
    return false;
  }

  // ---- the first drawn face on the way from a to b
  const set = new Set();
  function hit(ax, ay, az, bx, by, bz, own = false, houses = false) {      // own: buildings only, not what dresses a house
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz); if (len < 1e-6) return null;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    let best = null, bt = 1 + 1e-6;
    // from inside a hall one meets only what is seen: the outside skin of the building, turned away, is passed
    const hall = ctx.geo.hallAt?.(ax, az, ay - height(ax, az));
    for (const m of meshes(houses)) {
      if (own && dressing.has(m) || !near(m, mx, mz, len / 2 + .1)) continue;
      const q = index(m), T = q.T;
      for (const t of around(q, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), set)) {
        const k = t / 3 * 9;
        const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2], e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-9) continue;
        const sx = ax - T[k], sy = ay - T[k + 1], sz = az - T[k + 2], U = (sx * px + sy * py + sz * pz) / det; if (U < -1e-5 || U > 1 + 1e-5) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, V = (dx * qx + dy * qy + dz * qz) / det; if (V < -1e-5 || U + V > 1 + 1e-5) continue;
        const s = (e2x * qx + e2y * qy + e2z * qz) / det; if (s < 0 || s >= bt) continue;
        let nx = e1y * e2z - e1z * e2y, nz = e1x * e2y - e1y * e2x; const ny = e1z * e2x - e1x * e2z;
        const side = hall && (Array.isArray(m.material) ? THREE.DoubleSide : m.material?.side);
        if (hall && side !== THREE.DoubleSide && ((nx * dx + ny * dy + nz * dz) * m.matrixWorld.determinant() > 0) === (side === THREE.FrontSide)) continue;
        const L = Math.hypot(nx, ny, nz) || 1; nx /= L; nz /= L;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        bt = s; best = { dressing: dressing.has(m), t: s, x: ax + dx * s, y: ay + dy * s, z: az + dz * s, nx, nz, upright: Math.abs(ny / L) < .5 };
      }
    }
    return best && tower(best) ? null : best;
  }

  // ---- is anything drawn here? For the collision walls that are not sure masonry (lib/breach-hit.js): y above the ground,
  // (nx, ny, nz) the normal of the collision face. Unlike hit() it counts every layer, small pieces and glass, and a
  // place seen from afar by its silhouette: what is only hidden because it is far is still there.
  const solidDrawn = m => m.isMesh && !m.isSkinnedMesh && !m.isBatchedMesh && !(m.renderOrder < 0) && m.geometry?.attributes?.position && !m.material?.isShaderMaterial
    && !(m.material?.transparent && (m.material.opacity < .2 || m.material.blending !== THREE.NormalBlending));
  // where each drawn thing is, in buckets of BUCKET metres: made anew once a second, and only while projectiles ask
  const BUCKET = 24, WIDE = 160, buckets = new Map(), wide = [], placed = new WeakMap();
  let solidAt = -1e9;
  function file(m) {
    const many = m.isInstancedMesh;
    if (many ? !m.boundingSphere : !m.geometry.boundingSphere) (many ? m : m.geometry).computeBoundingSphere();
    m.updateWorldMatrix(true, false);
    let p = placed.get(m); if (!p) placed.set(m, p = { x: 0, z: 0, r: 0, at: null, version: -1 });
    const S = many ? m.boundingSphere : m.geometry.boundingSphere; v.copy(S.center).applyMatrix4(m.matrixWorld);
    p.x = v.x; p.z = v.z; p.r = S.radius * m.matrixWorld.getMaxScaleOnAxis() + REACH;
    if (p.r > WIDE) { wide.push(m); return; }
    for (let i = Math.floor((p.x - p.r) / BUCKET); i <= Math.floor((p.x + p.r) / BUCKET); i++) for (let j = Math.floor((p.z - p.r) / BUCKET); j <= Math.floor((p.z + p.r) / BUCKET); j++) {
      const key = i * 8192 + j; let l = buckets.get(key); if (!l) buckets.set(key, l = []); l.push(m);
    }
  }
  function refile() {
    const now = performance.now(); if (now - solidAt < 1000) return;
    solidAt = now; wide.length = 0; for (const l of buckets.values()) l.length = 0;
    const walk = (o, hidden) => { if (!hidden && !o.visible && o.name !== 'zone-cull') return; if (solidDrawn(o)) file(o); for (const c of o.children) walk(c, hidden); };
    for (const r of all) if (r.parent) walk(r, inside.has(r));      // (a tile or a place that was dropped has no parent)
    for (const it of ctx.placeItems || []) if (it.near) walk(it.near, false);
  }
  // many of one thing drawn at once (stalls, railings): each is taken by the box of its shape
  const one = new THREE.Matrix4(), back = new THREE.Matrix4(), from = new THREE.Vector3(), to = new THREE.Vector3();
  function among(m, p, x, y, z, ax, ay, az, dx, dy, dz) {      // y, ay: above the ground, as the instances are placed
    if (p.version !== m.instanceMatrix.version || !p.at || p.at.length < m.count * 4) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      p.version = m.instanceMatrix.version; if (!p.at || p.at.length < m.count * 4) p.at = new Float32Array(m.instanceMatrix.count * 4);
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, one); one.premultiply(m.matrixWorld);
        v.copy(m.geometry.boundingSphere.center).applyMatrix4(one);
        p.at[i * 4] = v.x; p.at[i * 4 + 1] = v.y; p.at[i * 4 + 2] = v.z; p.at[i * 4 + 3] = one.determinant() === 0 ? -1 : m.geometry.boundingSphere.radius * one.getMaxScaleOnAxis() + REACH;
      }
    }
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const B = g.boundingBox, at = p.at, own = g.attributes.aGround?.getX(0) || 0, up = own > 2048 ? height(x, z) - (own - 4096) : 0;
    for (let i = 0; i < m.count; i++) {
      const r = at[i * 4 + 3];
      if (r < 0 || Math.abs(at[i * 4] - x) > r || Math.abs(at[i * 4 + 2] - z) > r || Math.abs(at[i * 4 + 1] - y - up) > r) continue;
      m.getMatrixAt(i, one); one.premultiply(m.matrixWorld);
      back.copy(one).invert(); from.set(ax, ay + up, az).applyMatrix4(back); to.set(ax + dx, ay + up + dy, az + dz).applyMatrix4(back);
      let t0 = 0, t1 = 1;      // the segment against the box, in the shape's own frame
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        const o = from.getComponent(k), d = to.getComponent(k) - o, lo = B.min.getComponent(k), hi = B.max.getComponent(k);
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; }
        const a = (lo - o) / d, b = (hi - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1) return true;
    }
    return false;
  }
  const REACH = .7;      // as far as a face may stand from its collision wall: parapets, cornices, the thickness of an arch
  function drawnAt(x, y, z, nx, ny, nz) {
    const l = Math.hypot(nx, ny, nz); if (l < .5) return true;
    const Y = y + height(x, z), ax = x + nx / l * REACH, ay = Y + ny / l * REACH, az = z + nz / l * REACH;
    const dx = -nx / l * REACH * 2, dy = -ny / l * REACH * 2, dz = -nz / l * REACH * 2;
    const i0 = Math.floor((x - REACH) / CELL), i1 = Math.floor((x + REACH) / CELL), j0 = Math.floor((z - REACH) / CELL), j1 = Math.floor((z + REACH) / CELL);
    refile();
    const cell = buckets.get(Math.floor(x / BUCKET) * 8192 + Math.floor(z / BUCKET)), own = cell ? cell.length : 0;
    for (let n = 0; n < own + wide.length; n++) {
      const m = n < own ? cell[n] : wide[n - own], p = placed.get(m);
      if (Math.abs(p.x - x) > p.r || Math.abs(p.z - z) > p.r) continue;
      if (m.isInstancedMesh) { if (among(m, p, x, y, z, ax, ay - Y + y, az, dx, dy, dz)) return true; continue; }
      const q = index(m), T = q.T;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const cell = q.grid.get(i * 8192 + j); if (!cell) continue;
        for (let c = 0; c < cell.length; c++) {
          const t = cell[c]; if (q.gone.has(t)) continue;
          const k = t / 3 * 9;
          const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2], e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-9) continue;
          const sx = ax - T[k], sy = ay - T[k + 1], sz = az - T[k + 2], U = (sx * px + sy * py + sz * pz) / det; if (U < -1e-5 || U > 1 + 1e-5) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, V = (dx * qx + dy * qy + dz * qz) / det; if (V < -1e-5 || U + V > 1 + 1e-5) continue;
          const s = (e2x * qx + e2y * qy + e2z * qz) / det; if (s >= 0 && s <= 1) return true;
        }
      }
    }
    return false;
  }

  // Does a drawn face stand at this point of a wall (seen from the side n points to)? Then the house of the map behind it
  // is not to be opened: its hollow would show.
  const stands = (x, y, z, nx, nz) => !!hit(x + nx * 1.1, y, z + nz * 1.1, x - nx * .35, y, z - nz * .35, true);

  // Masonry by kind (gates, city walls, churches...: lib/breach-spaces.js), or:
  // has a hand-made place built something inside this house of the map (a hall, a gallery, a vault)? Then no generated
  // room is ever put in it: its walls are only ever broken as drawn, with masonry behind. Looked at when first struck.
  function sealed(b) {
    if (!b?.p) return false;
    if (isMasonry(b)) return true;
    if (sealedOf.has(b)) return sealedOf.get(b);
    const ring = typeof b.p[0][0] === 'number' ? b.p : b.p[0];
    const inside = (x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; };
    const deep = (x, z) => [[.9, 0], [-.9, 0], [0, .9], [0, -.9]].every(([dx, dz]) => inside(x + dx, z + dz));
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const step = Math.max(1.5, Math.sqrt((x1 - x0) * (z1 - z0) / 80));
    // a house a real interior reaches into (ctx.handMade) has no other rooms either
    let found = ring.some(p => ctx.handMade?.some(inside => inside(p[0], p[1], 1.5)));
    for (let x = x0 + step / 2; x < x1 && !found; x += step) for (let z = z0 + step / 2; z < z1 && !found; z += step) {
      if (!deep(x, z)) continue;
      const g = height(x, z);
      found = !!hit(x, g + .4, z, x + .01, g + 5, z, true);
    }
    sealedOf.set(b, found);
    return found;
  }
  // a blow on a house that keeps shut: the volume comes out of its drawing, masonry behind
  function breakShut(x, up, z, nx, nz, radius = RADIUS) {
    if (!destructionOn()) return false;
    const y = height(x, z) + up, h = hit(x + nx * 1.2, y, z + nz * 1.2, x - nx * .8, y, z - nz * .8, false, true);
    return !!h && h.upright && carve(h, radius, true);
  }

  // The damage store asks this before opening a wall (store.shut, layers/breach.js). False: the house opens into its
  // rooms. Otherwise it keeps shut and a rocket breaks it as drawn; 'broke': there is a hole there now, so whoever
  // struck paints no scorch over the empty space. The position of a blow is in event.hit.
  function shut(S, event) {
    const b = S.buildingRef; if (!b?.p || !S.a || !S.b) return false;
    const at = event.hit || event.point || event, x = at.x, z = at.z; if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], l = Math.hypot(dx, dz) || 1;
    let nx = -dz / l, nz = dx / l;
    if (event.dir && nx * event.dir.x + nz * event.dir.z > 0) { nx = -nx; nz = -nz; }
    const up = Math.max(.5, at.y ?? 1.2);      // where it struck, however high
    // behind it a real interior (ctx.handMade): that wall opens on it
    if (ctx.handMade?.some(inside => inside(x - nx * 1.2, z - nz * 1.2, up)) || !sealed(b)) return false;
    if (!event.blast) return true;
    const y = height(x, z) + up;
    return breakShut(x, up, z, nx, nz) || niches.some(n => Math.hypot(n.x - x, n.y - y, n.z - z) < 1.2) ? 'broke' : true;
  }

  // ---- take a ragged volume out of the drawing around a point of a face
  function carve(h, radius = RADIUS, houses = false) {
    if (!destructionOn() || !h || h.upright === false) return false;
    const l = Math.hypot(h.nx, h.nz); if (l < .3) return false;
    const nx = h.nx / l, nz = h.nz / l, tx = -nz, tz = nx;
    if (niches.some(n => Math.hypot(n.x - h.x, n.y - h.y, n.z - h.z) < radius * .6)) return false;
    const seed = h.x * 7.1 + h.y * 3.3 + h.z * 5.7, ring = [];
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, k = radius * (1 + .16 * Math.sin(a * 5 + seed) + .1 * Math.sin(a * 9 + seed * 2.3)); ring.push([Math.cos(a) * k, Math.sin(a) * k]); }
    const cutter = triangulatePolygon(ring), reach = radius * 1.3;
    const bbox = { x0: -reach, y0: -reach, x1: reach, y1: reach };
    // the masonry: cells of the face that really lose something, each at the depth of its outermost face
    const N = Math.ceil(reach / BACK), side = 2 * N, cells = new Float32Array(side * side).fill(NaN);
    const inRing = (u, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > y) !== (ring[j][1] > y) && u < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; };
    const cuts = [];
    let face = 0;
    for (const m of meshes(houses)) {
      if (!near(m, h.x, h.z, reach + 1)) continue;
      const q = index(m), T = q.T, take = [];
      for (const t of around(q, h.x - reach - 1, h.z - reach - 1, h.x + reach + 1, h.z + reach + 1, set)) {
        const k = t / 3 * 9, p = [];
        let w0 = Infinity, w1 = -Infinity;
        for (let j = 0; j < 9; j += 3) {
          const rx = T[k + j] - h.x, rz = T[k + j + 2] - h.z, w = rx * nx + rz * nz;
          p.push([rx * tx + rz * tz, T[k + j + 1] - h.y]); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
        }
        if (w1 < -DEPTH - .02 || w0 > 1.3 || w0 < -3.5) continue;      // in the thickness of this wall, not across the building
        const [a, b, c] = p, area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
        if (area < 2e-4) {      // seen edge on (jambs, sides, ledges): goes whole with the wall around it
          // a flat one running on past that wall is a floor, a ceiling, a terrace: it stays (floors are dug, lib/craters.js)
          const flat = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]) < .05, beyond = w0 < -DEPTH - .1 || w1 > 1.6;
          if (!(flat && beyond) && inRing((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) take.push({ t, pieces: [] });
          continue;
        }
        const pieces = subtractOpenings(p, cutter, bbox);
        let kept = 0; const tris = [];
        for (const piece of pieces) if (piece?.length >= 3) for (const tri of triangulatePolygon(piece)) {
          const s = Math.abs((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0])) / 2;
          if (s > 1e-6) { tris.push(tri); kept += s; }
        }
        if (area - kept < 1e-4) continue;
        take.push({ t, pieces: tris, p });
        // cells covered by what goes away
        const det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) / BACK) + N), i1 = Math.min(side - 1, Math.floor(Math.max(a[0], b[0], c[0]) / BACK) + N);
        const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) / BACK) + N), j1 = Math.min(side - 1, Math.floor(Math.max(a[1], b[1], c[1]) / BACK) + N);
        const wa = (T[k] - h.x) * nx + (T[k + 2] - h.z) * nz, wb = (T[k + 3] - h.x) * nx + (T[k + 5] - h.z) * nz, wc = (T[k + 6] - h.x) * nx + (T[k + 8] - h.z) * nz;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const u = (i - N + .5) * BACK, y = (j - N + .5) * BACK;
          const r = ((u - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det, s = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (u - a[0])) / det;
          if (r < -.04 || s < -.04 || r + s > 1.04 || !inRing(u, y)) continue;
          const w = wa + (wb - wa) * r + (wc - wa) * s, at = j * side + i;
          if (w < -.15) continue;      // inner faces do not say where the wall stands
          if (Number.isNaN(cells[at])) face++;
          if (!(cells[at] <= w)) cells[at] = w;      // the wall, not the cornice standing out of it
        }
      }
      if (take.length) cuts.push({ m, q, take });
    }
    if (face * BACK * BACK < MIN_FACE) return false;      // a chair, a rail: not a wall; it is left to what breaks such things
    if (niches.length >= NICHES) return makeRoom() && carve(h, radius, houses);      // worked out afresh: what was to be cut may have just been mended away
    const niche = { x: h.x, y: h.y, z: h.z, nx, nz, r: radius, undo: [], added: [], of: cuts.map(c => c.m) };
    for (const c of cuts) cut(c, niche, h, nx, nz);
    // where a real interior stands on either side (ctx.handMade: Sala Borsa, halls) the hole shows that room: no masonry
    const up = Math.max(.5, h.y - height(h.x, h.z));
    const real = !!ctx.handMade?.some(inside => [.6, 1.5, 2.5].some(d => inside(h.x - nx * d, h.z - nz * d, up) || inside(h.x + nx * d, h.z + nz * d, up)));
    if (!real && !cuts.every(c => dressing.has(c.m))) wall(niche, cells, side, N, h, nx, nz);
    niches.push(niche); ctx.shadowsDirty = true; tell('cut', niche);
    // what came out lies at the foot of it, as under any other opening (gone when the hole is mended)
    heapAt(ctx, h.x, h.z, tx, tz, nx, nz, radius * .8, .08, niche, true, h.y - height(h.x, h.z));
    return true;
  }

  // take the triangles out of a mesh and put back, in a mesh of the same kind, what is left of them
  function cut({ m, q, take }, niche, h, nx, nz) {
    let g = m.geometry;
    if (!g.index) { g.setIndex([...Array(g.attributes.position.count).keys()]); q.n = g.index.count; }
    const I = g.index.array, names = Object.keys(g.attributes), patches = new Map();
    const materialAt = t => Array.isArray(m.material) ? g.groups.find(q => t >= q.start && t < q.start + q.count)?.materialIndex ?? 0 : -1;
    const tx = -nz, tz = nx;
    for (const { t, pieces, p } of take) {
      const own = [I[t], I[t + 1], I[t + 2]], mi = materialAt(t);
      let out = patches.get(mi); if (!out) { patches.set(mi, out = {}); for (const name of names) out[name] = []; }
      for (const tri of pieces) {
        const [a, b, c] = p, det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const flip = ((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0])) * det < 0;
        for (const [u, y] of flip ? [tri[0], tri[2], tri[1]] : tri) {
          const r = ((u - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det, s = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (u - a[0])) / det;
          for (const name of names) {
            const A = g.attributes[name];
            for (let k = 0; k < A.itemSize; k++) { const x = A.getComponent(own[0], k); out[name].push(x + (A.getComponent(own[1], k) - x) * r + (A.getComponent(own[2], k) - x) * s); }
          }
        }
      }
      I[t + 1] = I[t + 2] = I[t]; q.gone.add(t);
      niche.undo.push({ g, t, own, q });
    }
    g.index.needsUpdate = true;
    listed = null;
    for (const [mi, out] of patches) {
      if (!out.position.length) continue;
      const patch = new THREE.BufferGeometry();
      for (const name of names) patch.setAttribute(name, new THREE.Float32BufferAttribute(out[name], g.attributes[name].itemSize));
      patch.setIndex([...Array(out.position.length / 3).keys()]);
      patch.computeBoundingSphere();
      const mesh = new THREE.Mesh(patch, mi < 0 ? m.material : m.material[mi]);
      mesh.name = 'curated-remnant'; mesh.matrixAutoUpdate = false; mesh.matrix.copy(m.matrix); mesh.renderOrder = m.renderOrder;
      mesh.castShadow = m.castShadow; mesh.receiveShadow = m.receiveShadow; mesh.frustumCulled = m.frustumCulled;
      m.parent.add(mesh); mesh.updateMatrixWorld(true);
      if (roots.has(m)) roots.add(mesh);
      if (dressing.has(m)) dressing.add(mesh);
      niche.added.push(mesh);
    }
  }

  // thick dark masonry closing the hole: a back DEPTH behind each cell that lost something, and sides where it ends.
  // The corners of the cells are knocked about (the same corner always the same way, so nothing opens between two faces),
  // the front edge stands up to 3 cm in or out, ends of bricks stick out of the sides and a few broken ones lie on the
  // sill, and the back darkens towards the top.
  const hash = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s) * 43758.5453; return q - Math.floor(q); };
  function wall(niche, cells, side, N, h, nx, nz) {
    const P = [], C = [], U = [], tx = -nz, tz = nx, deep = .42, side_ = .8;      // the back stands in the dark, the thickness catches some light
    const seed = h.x * 3.7 + h.y * 9.1 + h.z * 1.3;
    const push = (u, y, w, lit) => { P.push(h.x + tx * u + nx * w, h.y + y, h.z + tz * u + nz * w); C.push(lit, lit, lit); U.push(u + w, h.y + y); };
    const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) push(p[0], p[1], p[2], p[3]); };
    const full = (i, j) => i >= 0 && j >= 0 && i < side && j < side && !Number.isNaN(cells[j * side + i]);
    // where a corner of the grid really is: pushed outwards on the edge of the hole (never inwards, or one would see past it)
    const corner = (i, j) => {
      let du = 0, dy = 0;
      for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) if (!full(i + a, j + b)) { du += a + .5; dy += b + .5; }
      const edge = du || dy, l = Math.hypot(du, dy) || 1, k = hash(i, j, seed) * .03;
      return [(i - N) * BACK + (edge ? du / l * k : (hash(i, j, seed + 2) - .5) * .04), (j - N) * BACK + (edge ? dy / l * k : (hash(i, j, seed + 4) - .5) * .04)];
    };
    const rough = (i, j) => (hash(i, j, seed + 6) - .5) * .05, lip = (i, j) => hash(i, j, seed + 8) * .055 - .045;
    const shade = y => deep * (1.3 - .75 * Math.min(1, Math.max(0, y / (niche.r || 1) * .5 + .5)));      // soot gathers above
    // a brick, or what is left of one: a box from (u0, y0, w0) to (u1, y1, w1), its five faces that can be seen
    const brick = (u0, u1, y0, y1, w0, w1, lit) => {
      const c = (u, y, w, k = lit) => [u, y, w, k];
      quad(c(u0, y0, w1), c(u1, y0, w1), c(u1, y1, w1), c(u0, y1, w1));
      quad(c(u0, y1, w0, lit * 1.15), c(u1, y1, w0, lit * 1.15), c(u1, y1, w1, lit * 1.15), c(u0, y1, w1, lit * 1.15));
      quad(c(u0, y0, w0, lit * .6), c(u1, y0, w0, lit * .6), c(u1, y0, w1, lit * .6), c(u0, y0, w1, lit * .6));
      quad(c(u0, y0, w0, lit * .8), c(u0, y0, w1, lit * .8), c(u0, y1, w1, lit * .8), c(u0, y1, w0, lit * .8));
      quad(c(u1, y0, w0, lit * .8), c(u1, y0, w1, lit * .8), c(u1, y1, w1, lit * .8), c(u1, y1, w0, lit * .8));
    };
    let bricksLeft = 40;      // ten triangles each: 400 at most
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      if (!full(i, j)) continue;
      const at = cells[j * side + i], back = at - DEPTH;
      const c00 = corner(i, j), c10 = corner(i + 1, j), c11 = corner(i + 1, j + 1), c01 = corner(i, j + 1);
      const b = (c, k, l) => [c[0], c[1], back + rough(k, l), shade(c[1])];
      quad(b(c00, i, j), b(c10, i + 1, j), b(c11, i + 1, j + 1), b(c01, i, j + 1));
      for (const [di, dj, a, e, ai, aj, ei, ej] of [[-1, 0, c00, c01, i, j, i, j + 1], [1, 0, c11, c10, i + 1, j + 1, i + 1, j], [0, -1, c10, c00, i + 1, j, i, j], [0, 1, c01, c11, i, j + 1, i + 1, j + 1]]) {
        const other = full(i + di, j + dj) ? cells[(j + dj) * side + i + di] : null;
        if (other === null) {
          quad([a[0], a[1], at + lip(ai, aj), side_], [e[0], e[1], at + lip(ei, ej), side_], [e[0], e[1], back + rough(ei, ej), side_ * .7], [a[0], a[1], back + rough(ai, aj), side_ * .7]);
          const k = hash(i * 4 + di, j * 4 + dj, seed);
          if (bricksLeft > 0 && k < (dj < 0 ? .45 : dj > 0 ? .12 : .3)) {
            bricksLeft--;
            // it starts inside the side it sticks out of
            const mu = (a[0] + e[0]) / 2, my = (a[1] + e[1]) / 2, w = at - .09 - hash(i, j, seed + di + 11) * .22, out = .025 + k * .1, lit = .65 + hash(i, j, seed + 13) * .35;
            if (di) brick(Math.min(mu + di * .02, mu - di * out), Math.max(mu + di * .02, mu - di * out), my - .034, my + .034, w - .1, w, lit);
            else brick(mu - .04 - k * .07, mu + .04 + k * .07, Math.min(my + dj * .02, my - dj * (dj < 0 ? .06 : out * .5)), Math.max(my + dj * .02, my - dj * (dj < 0 ? .06 : out * .5)), w - .09, w, lit);
          }
        } else if (at - other > .02) quad([a[0], a[1], back + rough(ai, aj), side_], [e[0], e[1], back + rough(ei, ej), side_], [e[0], e[1], other - DEPTH + rough(ei, ej), side_], [a[0], a[1], other - DEPTH + rough(ai, aj), side_]);      // a step between two depths
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, backing); mesh.name = 'curated-masonry'; mesh.userData.noBreak = true; mesh.matrixAutoUpdate = false;
    ctx.scene.add(mesh); niche.added.push(mesh);
  }

  // At most NICHES holes stand at once. For a new one the oldest that nobody is looking at is mended, together with those
  // carved afterwards out of what it had left (they would vanish under the restored face anyway): one that takes few with
  // it if there is one. All of them in sight: nothing opens (the soot stays, lib/damage-skin.js).
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere();
  function makeRoom() {
    if (niches.length < NICHES) return true;
    const cam = ctx.camera;
    if (cam) frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const seen = n => !!cam && frustum.intersectsSphere(ball.set(v.set(n.x, n.y, n.z), n.r || 1.5));
    let best = null;
    for (let i = 0; i < niches.length && !(best && best.length <= 3); i++) {
      const group = [niches[i]];
      for (let j = i + 1; j < niches.length; j++) if (group.some(g => niches[j].of.some(m => g.added.includes(m)))) group.push(niches[j]);
      if (!group.some(seen) && (!best || group.length < best.length)) best = group;
    }
    if (!best) return false;
    for (let j = best.length - 1; j >= 0; j--) mendOne(niches.splice(niches.indexOf(best[j]), 1)[0]);
    return true;
  }

  // an explosion with no face of its own (a car, a shell): the nearest faces round it
  function blast(x, y, z, power = 1) {
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, f = hit(x, y, z, x + Math.cos(a) * 1.8, y, z + Math.sin(a) * 1.8);
      if (f?.upright && (!best || f.t < best.t)) best = f;
    }
    // one that was just carved there is not carved twice
    if (!best || niches.some(n => Math.hypot(n.x - x, n.y - y, n.z - z) < 1.6)) return false;
    return carve(best, Math.min(1.5, .6 + power * .35));
  }

  function mendOne(n) {
    for (const { g, t, own, q } of n.undo) { g.index.array.set(own, t); g.index.needsUpdate = true; q.gone.delete(t); }
    for (const m of n.added) { m.parent?.remove(m); roots.delete(m); m.geometry.dispose(); }
    listed = null;
    tell('mend', n);
    if (ctx.chips) { ctx.chips.clearWhere(tag => tag === n); ctx.chips.bound(); }
  }
  // far behind one's back, or when the place itself was put away and will be built anew, it is made whole again
  const drawn = o => { while (o.parent) o = o.parent; return o === ctx.scene; };
  function step() {
    const f = ctx.focus; if (!f) return;
    for (let i = niches.length - 1; i >= 0; i--) { const n = niches[i]; if (Math.hypot(n.x - f.x, n.z - f.z) > FAR || n.of.some(m => !drawn(m))) mendOne(niches.splice(i, 1)[0]); }
  }
  const mend = () => { while (niches.length) mendOne(niches.pop()); };

  // watch(f): f('cut' | 'mend', x, y, z) when a hole is made or closed
  return { moving, watch: f => watchers.push(f), note, add, remove, meshes, hit, drawn: drawnAt, stands, sealed, breakShut, shut, carve, blast, step, mend, niches };
}
