// The station below the street broken by blows, with the city's own tools (lib/shatter.js, lib/holes.js, the loose things
// of lib/indoor.js). Heights here are those of the station (y from the level of its street), as its meshes are built.
// - an upright wall with nothing behind: a ragged niche with broken masonry inside (nothing opens on to the void);
// - a column, a parapet, a stair side: the piece is bitten out, what is left stands (a column keeps a ragged core);
// - a ceiling: a hole, broken concrete above it;
// - floors and stairs stay. Signs, lamps and benches are loose things already and fly off whole.
import * as THREE from 'three';
import { shatter, line, register } from './shatter.js';
import { addHole, removeHole, inHole } from './holes.js';
import { indoorProps } from './indoor.js';
import { bakedRoom } from './rooms.js';
import * as P from './binari-plan.js';
import { destructionOn } from './damage-switch.js';

const R = Math.random, PIECES = 70, REACH = 7, BLOWS = 8;
const STONES = [0x8d8880, 0x75706a, 0xa39d92, 0x5f5a55, 0x8a5a44, 0xb5b0a5].map(c => new THREE.Color(c));
const CHIPS = [0xe4e6e2, 0xd6d2c6, 0xa9a69c, 0x8d8880, 0x8a5a44].map(c => new THREE.Color(c));
const shade = (x, y, z) => y > .5 ? 1.05 : y < -.5 ? .6 : Math.abs(x) > .5 ? .82 : .92;

export function stationDamage(ctx, base, groups) {
  const ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), H = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3(), inv = new THREE.Matrix4(), meshes = [];
  const solid = () => { meshes.length = 0; for (const g of groups) if (g.visible) for (const m of g.children) if (m.isMesh && !m.isInstancedMesh && m.material.colorWrite !== false) meshes.push(m); return meshes; };
  // Triangles by 4 m squares of each mesh's own frame (the station's): a rocket asks at every step of its flight, and three's
  // raycaster would go through every triangle of the station each time. Made at first need, again for a mesh that was bitten.
  const CELL = 4, grids = new WeakMap(), key = (i, j) => (i + 2048) * 4096 + j + 2048;
  function gridOf(geometry) {
    let G = grids.get(geometry); if (G) return G;
    grids.set(geometry, G = new Map());
    const P = geometry.attributes.position, I = geometry.index?.array, n = I ? I.length : P.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
      const x0 = Math.min(P.getX(a), P.getX(b), P.getX(c)), x1 = Math.max(P.getX(a), P.getX(b), P.getX(c)), z0 = Math.min(P.getZ(a), P.getZ(b), P.getZ(c)), z1 = Math.max(P.getZ(a), P.getZ(b), P.getZ(c));
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { let l = G.get(key(i, j)); if (!l) G.set(key(i, j), l = []); l.push(a, b, c); }
    }
    return G;
  }
  // the first thing drawn between two points (from, a short way), or null: what has been blown away is not there any more
  function ray_(x0, y0, z0, x1, y1, z1) {
    let best = Math.hypot(x1 - x0, y1 - y0, z1 - z0), found = null; if (!best) return null;
    for (const mesh of solid()) {
      inv.copy(mesh.matrixWorld).invert(); ray.origin.set(x0, y0, z0).applyMatrix4(inv); Q.set(x1, y1, z1).applyMatrix4(inv); ray.direction.copy(Q).sub(ray.origin).normalize();
      const P = mesh.geometry.attributes.position, G = gridOf(mesh.geometry), o = ray.origin;
      for (let i = Math.floor(Math.min(o.x, Q.x) / CELL); i <= Math.floor(Math.max(o.x, Q.x) / CELL); i++) for (let j = Math.floor(Math.min(o.z, Q.z) / CELL); j <= Math.floor(Math.max(o.z, Q.z) / CELL); j++) {
        const l = G.get(key(i, j)); if (!l) continue;
        for (let k = 0; k < l.length; k += 3) {
          if (!ray.intersectTriangle(A.fromBufferAttribute(P, l[k]), B.fromBufferAttribute(P, l[k + 1]), C.fromBufferAttribute(P, l[k + 2]), false, H)) continue;
          const d = H.distanceTo(o); if (d >= best) continue;
          H.applyMatrix4(mesh.matrixWorld); if (inHole(H.x, H.y, H.z)) continue;
          best = d; found = H.clone(); THREE.Triangle.getNormal(A, B, C, N).transformDirection(mesh.matrixWorld);
          Q.set(x1 - x0, y1 - y0, z1 - z0); if (N.dot(Q) > 0) N.negate(); found.n = { x: N.x, y: N.y, z: N.z }; Q.set(x1, y1, z1).applyMatrix4(inv);
        }
      }
    }
    return found && { kind: 'room', x: found.x, z: found.z, yl: found.y, n: found.n };
  }

  // ---- broken pieces: loose things like any other down there, the oldest used again
  const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), at = unit.attributes.position, col = [];
  for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), z = at.getZ(i), h = k => .68 + .32 * (Math.abs(Math.sin(x * 12.3 + y * 45.1 + z * 78.9 + k) * 4375.85) % 1); at.setXYZ(i, x * h(1), y * h(2), z * h(3)); }
  unit.computeVertexNormals();
  for (let i = 0; i < at.count; i++) { const n = unit.attributes.normal, v = shade(n.getX(i), n.getY(i), n.getZ(i)); col.push(v, v, v); }
  unit.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  unit.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(at.count).fill(4096 + base), 1));
  const paint = () => { const m = bakedRoom(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 1.2, .38, 1.15); m.defines = { ...m.defines, NO_BREACH: '' }; return m; };
  const lumps = new THREE.InstancedMesh(unit, paint(), PIECES), brick = paint(), solidCore = paint(), m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), where = new THREE.Vector3(), size = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  lumps.instanceMatrix.array.fill(0); for (let i = 0; i < PIECES; i++) lumps.setColorAt(i, CHIPS[0]);
  lumps.frustumCulled = false; lumps.layers.enableAll(); lumps.renderOrder = 815; lumps.visible = false; lumps.userData.loose = true; lumps.matrixAutoUpdate = false; ctx.scene.add(lumps);
  const pieces = []; let next = 0;
  function hide(i) { lumps.setMatrixAt(i, m4.makeScale(0, 0, 0)); lumps.instanceMatrix.needsUpdate = true; }
  function piece(x, y, z, floor, vx, vy, vz) {
    const I = indoorProps(ctx), i = next++ % PIECES; if (pieces[i]) I.drop(pieces[i]); pieces[i] = null;
    const w = .08 + R() * .22, h = .05 + R() * .11, d = .08 + R() * .16, yaw = R() * 6.28;
    const home = new THREE.Matrix4().compose(where.set(x, y, z), turn.setFromAxisAngle(UP, yaw), size.set(w, h, d));
    lumps.setMatrixAt(i, home); lumps.setColorAt(i, CHIPS[R() * CHIPS.length | 0]); lumps.instanceMatrix.needsUpdate = lumps.instanceColor.needsUpdate = true; lumps.visible = true;
    const room = (X, Z, f) => { const [u, v] = P.local(X, Z); return P.floorBelow(u, v, f - base + .3) !== null; };
    const p = I.add(x, base + y, z, yaw, [{ kind: 'instance', mesh: lumps, index: i, home, level: base }], [[0, 0, 0, w / 2, h / 2, d / 2]], { mass: 4, walls: false, floor: base + floor, room,
      onReset: () => { hide(i); if (pieces[i] === p) pieces[i] = null; queueMicrotask(() => I.drop(p)); } });      // (swept away out of sight, not put back in the air)
    pieces[i] = p; if (!I.world && !I.start()) return;
    I.body(p); I.wake(p); I.displaced(p); p.rb.setLinvel({ x: vx, y: vy, z: vz }, true); p.rb.setAngvel({ x: (R() - .5) * 12, y: (R() - .5) * 8, z: (R() - .5) * 12 }, true);
  }
  function rubble(x, y, z, floor, nx, nz, n) {
    // the pieces rest on one level: the lowest round about, or beside a flight they would hang in the air over its foot
    for (const out of [.4, 1.5, 2.8]) for (const side of [-2, 0, 2]) { const [u, d] = P.local(x + nx * out - nz * side, z + nz * out + nx * side), low = P.floorBelow(u, d, floor + .2); if (low !== null && low < floor && floor - low < 3) floor = low; }
    for (let k = 0; k < n; k++) piece(x + nx * (.3 + R() * .4) + (R() - .5) * .9, Math.max(floor + .15, y + (R() - .5) * .9), z + nz * (.3 + R() * .4) + (R() - .5) * .9, floor, nx * (1 + R() * 3) + (R() - .5) * 2.5, R() * 2.5, nz * (1 + R() * 3) + (R() - .5) * 2.5);
    ctx.audio?.play?.('rubble', .8, { x, z });
  }

  // ---- what a blast takes away
  // behind (x, z, nx, nz, deepest): nothing further in than that goes, the wall a pier stands against stays
  function bite(x, y, z, radius, behind = null) {
    const loose = new Map();
    for (const p of ctx.indoorProps?.props ?? []) for (const s of p.parts) if (s.kind === 'verts') { let l = loose.get(s.mesh); if (!l) loose.set(s.mesh, l = new Set()); for (const k of s.verts) l.add(k); }
    const bites = shatter(ctx, x, y, z, radius, { meshes: solid(), keep: (mesh, k, q) => { if (loose.get(mesh)?.has(k) || behind && (q.x - behind[0]) * behind[2] + (q.z - behind[1]) * behind[3] < -behind[4]) return true; const [u, d] = P.local(q.x, q.z); return P.floorNear(u, d, q.y); } });
    if (bites) core(x, y, z, radius);
    return bites;
  }
  // A column is only its four faces: bitten, it would show an empty tube. A ragged core of concrete and bars fills it from
  // floor to ceiling, thinnest where the blow was.
  const cored = new Set(), CONCRETE = [0x8d8a84, 0x77736d, 0x9d9990, 0x6a6660].map(c => new THREE.Color(c)), RUST = new THREE.Color(0x6b3f2a);
  function core(x, y, z, radius) {
    const [u, d] = P.local(x, z);
    for (const b of P.BLOCKS) {
      const w = b[1] - b[0], t = b[3] - b[2]; if (w < .55 || w > 1.2 || Math.abs(w - t) > .05) continue;
      const cu = (b[0] + b[1]) / 2, cd = (b[2] + b[3]) / 2, floor = b[4], top = floor + (floor < -20 ? P.AV.h : floor < -12 ? P.HALL.h : P.KISS.h);
      if (cored.has(b) || Math.hypot(cu - u, cd - d) > radius + w / 2 || y < floor - radius || y > top + radius) continue;
      cored.add(b);
      const [cx, cz] = P.at(cu, cd), [ax, az] = P.at(cu + 1, cd), ex = ax - cx, ez = az - cz, at = [], tint = [], SIDES = 12, levels = Math.ceil((top - floor) / .16), rings = [];
      for (let i = 0; i <= levels; i++) { const h = floor + (top - floor) * i / levels, waist = 1 - .42 * Math.max(0, 1 - Math.abs(h - y) / .8);
        rings.push(Array.from({ length: SIDES }, (_, k) => { const a = (k + .5) / SIDES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = 1 / Math.max(Math.abs(c), Math.abs(s)), r = w * .47 * waist * sq * (waist > .97 ? .95 : .72 + R() * .34), p = c * r, q = s * r;
          return [cx + ex * p - ez * q, h + (R() - .5) * .1, cz + ez * p + ex * q]; })); }
      const tri = (a, b, c, col, lit) => { for (const p of [a, b, c]) { at.push(p[0] - cx, p[1], p[2] - cz); tint.push(col.r * lit, col.g * lit, col.b * lit); } };
      for (let i = 0; i < levels; i++) for (let k = 0; k < SIDES; k++) { const a = rings[i][k], b = rings[i][(k + 1) % SIDES], c = rings[i + 1][(k + 1) % SIDES], e = rings[i + 1][k], col = CONCRETE[R() * CONCRETE.length | 0], lit = .55 + R() * .5; tri(a, b, c, col, lit); tri(a, c, e, col, lit * (.85 + R() * .3)); }
      for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const px = cx + (ex * p - ez * q) * w * .36, pz = cz + (ez * p + ex * q) * w * .36, bow = (R() - .5) * .14, lo = y - .9, hi = y + .9, mid = [px + p * bow, y, pz + q * bow];
        for (const [from, to] of [[[px, lo, pz], mid], [mid, [px, hi, pz]]]) for (const [sx, sz] of [[.016, 0], [0, .016]]) { const a = [from[0] - sx, from[1], from[2] - sz], b = [from[0] + sx, from[1], from[2] + sz], c = [to[0] + sx, to[1], to[2] + sz], e = [to[0] - sx, to[1], to[2] - sz]; tri(a, b, c, RUST, 1); tri(a, c, e, RUST, 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.computeVertexNormals();
      g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(at.length / 3).fill(4096 + base), 1));
      const mesh = new THREE.Mesh(g, solidCore); mesh.position.set(cx, 0, cz); mesh.renderOrder = 815; mesh.userData.loose = true; mesh.layers.enableAll(); ctx.scene.add(mesh); (ctx.cavities ||= []).push(mesh);
      cavity(cx, cz, mesh, () => cored.delete(b));
    }
  }
  const niches = [];      // where a wall has its niche already
  function niche(x, y, z, nx, nz, floor, top, width) {
    const hole = { x, z, nx, nz, phase: x * 1.7 + z, back: .9, front: .35, y, a: width, b: Math.min(1.05, Math.max(.35, (top - y) / 1.2)), low: floor + .04, k: 2.4 };
    addHole(hole);
    const lined = line(ctx, hole, .75, true, false, { stones: STONES, material: brick, shade });
    lined.geometry.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(lined.geometry.attributes.position.count).fill(4096 + base), 1)); lined.renderOrder = 815;
    lined.position.x -= nx * .035; lined.position.z -= nz * .035;      // the rim stays behind the face of the wall
    const spot = [x, y, z]; niches.push(spot);
    cavity(x, z, lined, () => { removeHole(hole); const k = niches.indexOf(spot); if (k >= 0) niches.splice(k, 1); });
  }
  function cavity(x, z, lined, also) {
    register(ctx); ctx.broken.push({ x, z, undo() { also?.(); ctx.scene.remove(lined); lined.geometry.dispose(); const k = ctx.cavities.indexOf(lined); if (k >= 0) ctx.cavities.splice(k, 1); } });
  }
  function ceiling(x, y, z, floor) {
    if (!destructionOn()) return false;
    if (!bite(x, y, z, 1.45)) return false;
    const lined = line(ctx, { x, z, nx: 0, nz: 1, phase: x + z * 1.3, y: 0, a: 1.35, b: 1.35, low: -1e9, k: 2 }, .5, true, false, { basis: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], y0: y - .06, stones: STONES, material: brick, shade });
    lined.geometry.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(lined.geometry.attributes.position.count).fill(4096 + base), 1)); lined.renderOrder = 815;
    cavity(x, z, lined); rubble(x, y - .5, z, floor, 0, 0, 14); return true;
  }
  // the flight that fills (x, z) at about this height, seen from the side of a wall
  const flightAt = (x, z, y) => { const [u, d] = P.local(x, z); return P.STAIRS.find(S => { const f = P.footprint(S); return u > f[0] && u < f[1] && d > f[2] && d < f[3] && y > Math.min(S.y0, S.y1) - .5 && y < Math.max(S.y0, S.y1) + 3; }); };
  const stepAt = (S, x, z) => { const [u, d] = P.local(x, z); return P.stairY(S, S.axis === 'u' ? u : d); };
  function wall(x, y, z, nx, nz) {
    if (!destructionOn()) return false;
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const [u, d] = P.local(x + nx * .35, z + nz * .35); let floor = P.floorBelow(u, d, y) ?? y - 1.3;
    const back = P.local(x - nx * 1.25, z - nz * 1.25);
    // a wall along a flight: the niche stays above the steps in front of it
    const along = flightAt(x + nx * .3, z + nz * .3, y);
    if (along) for (const k of [-1.3, 0, 1.3]) { const px = x - nz * k + nx * .3, pz = z + nx * k + nz * .3; if (flightAt(px, pz, y) === along) floor = Math.max(floor, stepAt(along, px, pz)); }
    const h = Math.max(y, floor + .75);
    // the flank of a flight: solid under the steps, so a niche, if it fits below them
    const flank = flightAt(x - nx * .7, z - nz * .7, h);
    if (flank && flank !== along) {
      let steps = 1e9; for (const k of [-1.4, 0, 1.4]) steps = Math.min(steps, stepAt(flank, x - nz * k - nx * .7, z + nx * k - nz * .7));
      if (steps - floor > .9) { const at = Math.min(h, (floor + steps) / 2); niche(x, at, z, nx, nz, floor, steps - .1, 1.1); rubble(x, at, z, floor, nx, nz, 16); return true; }
    }
    // a pier standing out from a wall: there is air beside it just behind its face
    const narrow = [-1.3, 1.3].some(k => { const [a, b] = P.local(x - nz * k - nx * .35, z + nx * k - nz * .35); return P.airAt(a, b, h) !== null; });
    // free air behind, or the thin end of a flight: it is bitten out
    if (flank && flank !== along || narrow || P.airAt(back[0], back[1], h) !== null) {
      const t = Math.max(y, floor + 1.25);
      // close under the ceiling (a beam, the head of a column): the ceiling is what gives, with what hangs there
      const up = ray_(x + nx * .3, t, z + nz * .3, x + nx * .3, t + 1.3, z + nz * .3); if (up && up.n.y < -.6) return ceiling(x - nx * .3, up.yl, z - nz * .3, floor);
      if (!bite(x - nx * .45, t, z - nz * .45, 1.2, P.airAt(back[0], back[1], h) === null ? [x, z, nx, nz, .75] : null)) return false;
      rubble(x, t, z, floor, nx, nz, 16); return true;
    }
    if (niches.some(o => Math.hypot(o[0] - x, o[1] - h, o[2] - z) < .7)) return false;
    // under the edge of a platform the niche stays below the paving one walks on
    const above = P.floorBelow(back[0], back[1], h + 1.4), top = above !== null && above > h ? above - .05 : h + 2;
    // nor over the top of a stairwell
    niche(x, h, z, nx, nz, floor, along?.surf ? Math.min(top, along.y1) : top, 1.2);
    bite(x, h, z, .5);      // rails and the like just in front
    rubble(x, h, z, floor, nx, nz, 16); return true;
  }
  // a blow at (x, y, z): n the face struck (if known), aim the way it was going; loose: no face known, look round for one
  function blast(x, y, z, n = null, aim = null) {
    let [u, d] = P.local(x, z);
    if (n && n.y < -.6) { [u, d] = P.local(x, z); if (ceiling(x, y, z, P.floorBelow(u, d, y - .3) ?? y - 2.8)) return true; n = null; }
    if (n && Math.abs(n.y) <= .6) return wall(x, y, z, n.x, n.z);
    // the floor, a bench, the air: the nearest wall or column round about takes it
    const l = aim ? Math.hypot(aim.x, aim.z) || 1 : 1, ox = n ? x : x - (aim ? aim.x / l * .35 : 0), oz = n ? z : z - (aim ? aim.z / l * .35 : 0);
    [u, d] = P.local(ox, oz); const floor = P.floorBelow(u, d, y + .3) ?? y, h = Math.max(y, floor + .9);
    let best = null, gap = 1.9;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, q = ray_(ox, h, oz, ox + Math.cos(a) * 1.9, h, oz + Math.sin(a) * 1.9); if (!q) continue; const g = Math.hypot(q.x - ox, q.z - oz); if (g < gap && Math.abs(q.n.y) <= .6) { gap = g; best = q; } }
    if (best) return wall(best.x, best.yl, best.z, best.n.x, best.n.z);
    rubble(ox, floor + .2, oz, floor, 0, 0, 8); return false;
  }
  // a car going up: whatever wall or column stands within a few metres gives, the nearest three places
  function wreck(x, y, z) {
    const found = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = ray_(x, y, z, x + Math.cos(a) * REACH, y, z + Math.sin(a) * REACH); if (q && Math.abs(q.n.y) <= .6) found.push(q); }
    found.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    const done = [];
    for (const q of found) { if (done.length >= 3 || done.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 2.5)) continue; done.push(q); wall(q.x, q.yl, q.z, q.n.x, q.n.z); }
    return done.length;
  }
  // fists and feet: masonry gives way to enough blows in the same place, chips flying meanwhile
  const bruise = { x: 0, y: 0, z: 0, n: 0 };
  function punch(x, y, z, nx, nz, n) {
    if (Math.hypot(x - bruise.x, y - bruise.y, z - bruise.z) > .7) bruise.n = 0;
    bruise.x = x; bruise.y = y; bruise.z = z; bruise.n += n;
    if (bruise.n >= BLOWS) { bruise.n = 0; return wall(x, y, z, nx, nz); }
    const [u, d] = P.local(x + nx * .3, z + nz * .3), floor = P.floorBelow(u, d, y) ?? y - 1.2;
    for (let k = 0; k < 2; k++) piece(x + nx * .12, y + (R() - .5) * .2, z + nz * .12, floor, nx * (.6 + R()) + (R() - .5), R(), nz * (.6 + R()) + (R() - .5));
    return false;
  }
  return { ray: ray_, blast, rubble, wreck, punch, get niches() { return niches.length; } };
}
