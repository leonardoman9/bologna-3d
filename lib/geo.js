// Fast "what is near this point" lookups, used by collisions, trees and signs.
// kinds of wall: 0 open, 1 portico, 2 shared, 3 inside a portico or passage. fronts keeps the whole outer walls, for things that hang on facades.
import { supports, heights } from './portico.js';
const C = 16;
// Levels. Heights are over the local ground (0: the street). STEP: how far over y a floor may be and still be the one stood
// on. BELOW: what stands in the street (walls, posts, buildings) does not reach under this.
export const STEP = .75, BELOW = -1.5;
// Is something standing on floor `fl` on another level than a blow at height y (`deep`: the blow is below the street)?
export const otherLevel = (fl, y, deep) => deep ? Math.abs(fl - y) > 2.6 : fl < -2;
// A building whose arcades a hand-made place draws itself (type 5, tools/build-city.mjs): the map's generic portico
// heights say nothing about it, only its drawing does.
export function handDrawn(b) { const o = b?.gf?.o; if (o) for (let i = 0; i < o.length; i++) if (o[i][4] === 5) return true; return false; }
export const spans = (w, y = 0) => y >= (w.y0 ?? BELOW) && y <= (w.y1 ?? Infinity);      // (no height given: the street)
export const inside = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
export const inPoly = (x, z, rings) => {
  if (!inside(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (inside(x, z, rings[i])) return false;
  return true;
};
export const closest = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1;
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l));
  return [a[0] + u * dx, a[1] + u * dz];
};
// distance to a segment without building the closest point array
const segmentDistance = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1;
  let u = ((x - a[0]) * dx + (z - a[1]) * dz) / l; u = u < 0 ? 0 : u > 1 ? 1 : u;
  return Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
};
let nearTag = 0;
class Grid {
  constructor() { this.m = new Map(); this.buf = []; }
  add(x0, z0, x1, z1, v) {
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
      const k = i * 4096 + j, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]);
    }
  }
  // Remove one wall from every cell it touches (used when a surface group is replaced or removed).
  remove(w) {
    const a = w.a, b = w.b, i0 = Math.floor(Math.min(a[0], b[0]) / C), i1 = Math.floor(Math.max(a[0], b[0]) / C), j0 = Math.floor(Math.min(a[1], b[1]) / C), j1 = Math.floor(Math.max(a[1], b[1]) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.m.get(i * 4096 + j), k = c ? c.indexOf(w) : -1; if (k >= 0) { c[k] = c[c.length - 1]; c.pop(); } }
  }
  // a wall that moves (the sides of a train): put in the cells it now crosses, without making anything while it stays in them
  moveWall(w, ax, az, bx, bz) {
    const a = w.a, b = w.b, i0 = Math.floor(Math.min(a[0], b[0]) / C), i1 = Math.floor(Math.max(a[0], b[0]) / C), j0 = Math.floor(Math.min(a[1], b[1]) / C), j1 = Math.floor(Math.max(a[1], b[1]) / C);
    const I0 = Math.floor(Math.min(ax, bx) / C), I1 = Math.floor(Math.max(ax, bx) / C), J0 = Math.floor(Math.min(az, bz) / C), J1 = Math.floor(Math.max(az, bz) / C);
    const stays = i0 === I0 && i1 === I1 && j0 === J0 && j1 === J1;
    if (!stays) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.m.get(i * 4096 + j), k = c ? c.indexOf(w) : -1; if (k >= 0) { c[k] = c[c.length - 1]; c.pop(); } }
    a[0] = ax; a[1] = az; b[0] = bx; b[1] = bz;
    if (!stays) this.add(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), w);
  }
  // Shared scratch list for the internal hot queries: no Set/array per call. Callers walk it straight away and must not
  // nest another _near on the same grid (the Geo methods below never do).
  _near(x, z, r) {
    const out = this.buf, g = ++nearTag, m = this.m; out.length = 0;
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
      const c = m.get(i * 4096 + j); if (!c) continue;
      for (let k = 0; k < c.length; k++) { const v = c[k]; if (v._ng !== g) { v._ng = g; out.push(v); } }
    }
    return out;
  }
  near(x, z, r = 0) {
    const s = new Set();
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
      const c = this.m.get(i * 4096 + j); if (c) for (let k = 0; k < c.length; k++) s.add(c[k]);
    }
    return s;
  }
}
export class Geo {
  constructor() { this.solid = new Grid(); this.walls = new Grid(); this.roads = new Grid(); this.posts = new Grid(); this.fronts = new Grid(); this.walkIn = []; this.storeys = []; this.surfaceGroups = new Map(); this._res = [0, 0]; }   // walkIn: predicates for shop interiors that may be entered inside a building
  add(buildings, streets = [], trees = []) {
    for (let i = 0; i < trees.length; i += 2) this.addPost(trees[i], trees[i + 1], .22).tree = true;      // tree / col: they can be broken (lib/breakable.js)
    for (const b of buildings) {
      if (b.k === 'roof') continue;
      const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]);
      this.solid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), b);
      b.p.forEach((ring, ri) => ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length], kind = +b.w[ri][i], os = b.gf?.o.filter(o => o[0] === ri && o[1] === i);
        this.fronts.add(Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1]), { a, b: c, kind, building: b });
        if (!os?.length) return this.addWall(a, c, kind, b);
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]), P = u => [a[0] + (c[0] - a[0]) * u / L, a[1] + (c[1] - a[1]) * u / L]; let u = 0;     // only what is closed between the openings
        for (const o of os) { if (o[2] - u > .05) this.addWall(P(u), P(o[2]), kind, b); u = Math.max(u, o[3]); } if (L - u > .05) this.addWall(P(u), c, kind, b);
      }));
      if (b.gf) { for (const [x0, z0, x1, z1, t] of b.gf.i) if (t !== 3) this.addWall([x1, z1], [x0, z0], 3, b); for (const q of supports(b)) this.addPost(...q).col = b; }
    }
    for (const s of streets) for (let i = 1; i < s.p.length; i++) {
      const [a, b] = [s.p[i - 1], s.p[i]];
      this.roads.add(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), { a, b, s });
    }
  }
  // y0, y1: the heights a wall spans; without them it stands in the street, from just under it upwards
  addWall(a, b, kind = 0, building = null, y0, y1) {
    const wall = { a, b, kind, building, y0, y1 }; this.walls.add(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), wall); return wall;
  }
  moveWall(w, ax, az, bx, bz) { this.walls.moveWall(w, ax, az, bx, bz); }
  // Surface collision groups (lib/breach-spaces.js): the spatial model owns the list, only Geo touches its grid.
  // Each group replaces all previous walls of that surface: no stale walls survive an opening or a repair.
  replaceSurfaceWalls(id, items) {
    this.removeSurfaceWalls(id);
    const group = [];
    for (const q of items || []) {
      if (!q || !q.a || !q.b) continue;
      if (![q.a[0], q.a[1], q.b[0], q.b[1]].every(Number.isFinite)) continue;
      const w = this.addWall(q.a, q.b, q.kind ?? 0, q.building ?? null, q.y0, q.y1);
      w.surfaceId = id; w.solid = true; w.mine = true; group.push(w);
    }
    this.surfaceGroups.set(id, group); return group;
  }
  removeSurfaceWalls(id) {
    const group = this.surfaceGroups.get(id); if (!group) return 0;
    for (const w of group) { w.off = true; this.walls.remove(w); }
    this.surfaceGroups.delete(id); return group.length;
  }
  setSurfaceCollision(id, items) { return this.replaceSurfaceWalls(id, items); }
  removeSurfaceCollision(id) { return this.removeSurfaceWalls(id); }
  // What lies below the street, or is cut into it, declares a storey (see CONTRACT.md, "Levels"):
  //   { has(x, z), floor(x, z, y): its highest floor not over y + STEP, or null; cut(x, z): the street is open here;
  //     hit(x, y, z, px, py, pz): what something flying down there runs into, or null; blast(...): break it there;
  //     fall(x, z, floor): the walker stands over an opening: true if the storey takes them down }
  // A storey with an id replaces an earlier one with the same id: re-entering a building never doubles its floors.
  addStorey(s) {
    if (s?.id !== undefined && s.id !== null) {
      const i = this.storeys.findIndex(o => o.id === s.id);
      if (i >= 0) { this.storeys[i] = s; return s; }
    }
    this.storeys.push(s); return s;
  }
  removeStorey(id) {
    const key = typeof id === 'object' ? id?.id : id; if (key === undefined || key === null) return false;
    const i = this.storeys.findIndex(o => o?.id === key); if (i < 0) return false;
    this.storeys.splice(i, 1); return true;
  }
  // the floor under (or a step over) height y; `street` is the floor of the street there (geo.floor gives it)
  level(x, z, y, street) {
    let best = null, open = false;
    for (let i = 0; i < this.storeys.length; i++) { const s = this.storeys[i]; if (!s.has(x, z)) continue;
      const f = s.floor(x, z, y); if (f === null) continue; if (s.cut?.(x, z)) open = true; if (f <= y + STEP && (best === null || f > best)) best = f; }
    if (!open && street <= y + STEP && (best === null || street > best)) return street;
    return best ?? street;
  }
  // the storey under the street that holds this point, or null in the open
  below(x, z, y, street = this.floor?.(x, z) || 0) {
    if (y > street - .15) return null;
    for (let i = 0; i < this.storeys.length; i++) { const s = this.storeys[i]; if (!s.has(x, z)) continue;
      if (s.below === false) continue;      // rooms above the street are not a basement
      const f = s.floor(x, z, y); if (f !== null && f < street - .15) return s;
    }
    return null;
  }
  indoors(x, z) { const w = this.walkIn; for (let i = 0; i < w.length; i++) if (w[i](x, z)) return true; return false; }
  // A free spot by (x, z) for somebody who is at (fx, fz): from inside a walk-in room one stays inside it
  keepFree(x, z, r, fx = x, fz = z) {
    if (!this.indoors(fx, fz)) return this.free(x, z, r) ? [x, z] : this.nearestFree(x, z, r);
    for (let d = 0; d < 12; d += .25) { const n = Math.max(1, Math.ceil(d * 12)); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; if (this.indoors(px, pz) && this.free(px, pz, r, true)) return [px, pz]; } }
    return [fx, fz];
  }
  addPost(x, z, r) { const post = { x, z, r }; this.posts.add(x - r, z - r, x + r, z + r, post); return post; }
  // ---- halls: a hand-made interior taller and other than the map's buildings standing over the same ground (a church
  // with vaults where the map only has a flat block). has(x, z, y): inside the hall, y above the ground; top(x, z): the
  // height of the roof drawn over that spot, or -Infinity outside. What flies or is fired asks here, not the map.
  addHall(hall) { (this.halls ||= []).push(hall); return hall; }
  hallAt(x, z, y) { const l = this.halls; if (l) for (let i = 0; i < l.length; i++) if (l[i].has(x, z, y)) return l[i]; return null; }
  roofTop(x, z) { let t = -Infinity; const l = this.halls; if (l) for (let i = 0; i < l.length; i++) t = Math.max(t, l[i].top(x, z)); return t; }
  // What is solid at street level: porticoes and passages are open air here
  vfloor(v, x, z) { return this.roadFloor?.(x, z) || 0; }      // height a vehicle stands at; layers with levels below the street replace it
  inBuilding(x, z) { if (this.holes) for (const h of this.holes) if (h(x, z)) return null;      // rooms broken open (layers/breach.js)
    const list = this.solid._near(x, z, 0);
    for (let i = 0; i < list.length; i++) { const b = list[i];
      if (b.gf) { const g = b.gf.g; for (let k = 0; k < g.length; k++) if (inPoly(x, z, g[k])) return b; }
      else if (inPoly(x, z, b.p)) return b; }
    return null; }
  // a room one may walk into (shops, churches) takes vehicles too: its walls are what stops them
  solidAt(x, z) { if (!this.inBuilding(x, z)) return false; const w = this.walkIn; for (let i = 0; i < w.length; i++) if (w[i](x, z)) return false; return true; }
  // Free height above this spot: the lowest point of a portico or passage ceiling, Infinity under the sky
  ceiling(x, z) { const list = this.solid._near(x, z, 0);
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (!b.gf || this.masonry && handDrawn(b)) continue;
      const q = b.gf.q; for (let k = 0; k < q.length; k++) if (inPoly(x, z, q[k])) return heights(b).P - .1;
      const f = b.gf.f; for (let k = 0; k < f.length; k++) if (inPoly(x, z, f[k])) return heights(b).crown - .1; }
    return Infinity; }
  // only what a projectile can stand on: not the guessed height over a hand-drawn arcade, whose vaults are drawn.
  // Asked through ceiling(), so the layers that wrap it keep their say.
  masonryCeiling(x, z) { this.masonry = true; try { return this.ceiling(x, z); } finally { this.masonry = false; } }
  streetDistance(x, z, r = 12) {            // distance to nearest street centre line
    let d = Infinity; const list = this.roads._near(x, z, r);
    for (let i = 0; i < list.length; i++) { const q = list[i], s = q.s; if (s.cov && !s.pass) continue; const w = segmentDistance(x, z, q.a, q.b); if (w < d) d = w; }
    return d;
  }
  wallDistance(x, z, r = 6, y) {
    let d = Infinity; const list = this.walls._near(x, z, r);
    for (let i = 0; i < list.length; i++) { const w = list[i]; if (w.off || !spans(w, y)) continue; const q = segmentDistance(x, z, w.a, w.b); if (q < d) d = q; }
    return d;
  }
  free(x, z, r, walk = false, y) {
    const street = y === undefined || y >= BELOW;
    if (street && this.inBuilding(x, z)) {
      if (!walk) return false;
      const w = this.walkIn; let open = false; for (let i = 0; i < w.length; i++) if (w[i](x, z)) { open = true; break; }
      if (!open) return false;
    }
    if (this.wallDistance(x, z, r, y) < r * 0.98) return false;
    const list = this.posts._near(x, z, r);
    for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.off && spans(p, y) && Math.hypot(x - p.x, z - p.z) < (p.r + r) * 0.98) return false; }
    return true;
  }
  // True when the body disc (radius r) at (x, z, height y) overlaps a solid wall or post. Small tolerance so the
  // push-out reaches the exact radius (character-controller style margin) without rejecting its own result.
  penetrates(x, z, r, y) {
    const lim = r - 1e-4;
    const walls = this.walls._near(x, z, r);
    for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (!w || w.off || !spans(w, y)) continue;
      const a = w.a, b = w.b, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      let u = ((x - a[0]) * dx + (z - a[1]) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      if (Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u) < lim) return true;
    }
    const posts = this.posts._near(x, z, r);
    for (let i = 0; i < posts.length; i++) { const p = posts[i]; if (!p || p.off || !spans(p, y)) continue;
      if (Math.hypot(x - p.x, z - p.z) < p.r + lim) return true;
    }
    return false;
  }
  // The full character footprint is valid here: no wall/post overlap and not inside a closed building shell.
  bodyFree(x, z, r, y) { return !this.penetrates(x, z, r, y) && this.free(x, z, r, true, y); }
  // Slide a penetrating body out to its exact radius; returns a shared scratch array [x, z].
  pushOut(x, z, r, y) {
    let nx = x, nz = z;
    for (let k = 0; k < 8; k++) {
      let hit = false;
      const walls = this.walls._near(nx, nz, r);
      for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (!w || w.off || !spans(w, y)) continue;
        const a = w.a, b = w.b, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
        let u = ((nx - a[0]) * dx + (nz - a[1]) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const cx = a[0] + dx * u, cz = a[1] + dz * u, ox = nx - cx, oz = nz - cz, d = Math.hypot(ox, oz);
        if (d < r && d > 1e-7) { nx = cx + ox / d * r; nz = cz + oz / d * r; hit = true; }
        else if (d <= 1e-7 && l2 > 1e-9) { const l = Math.sqrt(l2); nx = cx - dz / l * r; nz = cz + dx / l * r; hit = true; }
      }
      const posts = this.posts._near(nx, nz, r);
      for (let i = 0; i < posts.length; i++) { const p = posts[i]; if (!p || p.off || !spans(p, y)) continue;
        const min = p.r + r, ox = nx - p.x, oz = nz - p.z, d = Math.hypot(ox, oz);
        if (d < min && d > 1e-7) { nx = p.x + ox / d * min; nz = p.z + oz / d * min; hit = true; }
        else if (d <= 1e-7) { nx = p.x + min; hit = true; }
      }
      if (!hit) break;
    }
    this._res[0] = nx; this._res[1] = nz; return this._res;
  }
  // Is `to` reachable from a last-valid `from` without crossing another wall? (used only on penetration recovery)
  reachableBody(fromX, fromZ, toX, toZ, r, y) {
    const dx = toX - fromX, dz = toZ - fromZ, dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / Math.max(.04, r * .4)));
    const lim = steps * .75;                       // the last quarter may be the spot being pushed out of
    for (let i = 1; i <= steps; i++) {
      if (i > lim) break;
      const px = fromX + dx * i / steps, pz = fromZ + dz * i / steps;
      if (this.penetrates(px, pz, r * .85, y) || !this.free(px, pz, r * .85, true, y)) return false;
    }
    return true;
  }
  // Penetration recovery: slide out if the overlap is small; otherwise restore the last valid reachable spot
  // (refX/refZ), or the nearest valid spot around here. Returns [x, z] or null when none is free.
  unstick(x, z, r, y, refX, refZ) {
    if (!this.penetrates(x, z, r, y) && this.free(x, z, r, true, y)) return [x, z];
    const p = this.pushOut(x, z, r, y), px = p[0], pz = p[1];
    if (!this.penetrates(px, pz, r, y) && this.free(px, pz, r, true, y)) return [px, pz];
    let refOk = false;
    if (Number.isFinite(refX) && Number.isFinite(refZ)) {
      refOk = !this.penetrates(refX, refZ, r, y) && this.free(refX, refZ, r, true, y);
      if (refOk && this.reachableBody(refX, refZ, x, z, r, y)) return [refX, refZ];
    }
    const tx = refOk ? refX : x, tz = refOk ? refZ : z;
    for (let d = .15; d <= 1.5; d += .15) {
      const n = Math.max(8, Math.ceil(d * 10));
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
        if (!this.penetrates(cx, cz, r, y) && this.free(cx, cz, r, true, y) && this.reachableBody(cx, cz, tx, tz, r, y)) return [cx, cz];
      }
    }
    return null;
  }
  // Move a person of radius r; slide along walls, never end up inside something. The whole footprint is swept in
  // short sub-steps along the full displacement (no tunnelling through a wall or its thickness) and the last valid
  // position is kept: a blocked move never accepts an overlapping spot.
  move(x, z, dx, dz, r, y, out) {
    let cx = x, cz = z;
    // if a wall/door appeared on the walker, slide out of it first instead of freezing inside
    if (!this.bodyFree(cx, cz, r, y)) {
      const p = this.pushOut(cx, cz, r, y), px = p[0], pz = p[1];
      if (!this.penetrates(px, pz, r, y) && this.free(px, pz, r, true, y)) { cx = px; cz = pz; }
    }
    let lx = cx, lz = cz, haveLast = !this.penetrates(cx, cz, r, y) && this.free(cx, cz, r, true, y);
    if (!haveLast) { lx = x; lz = z; }
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-9) {
      const maxStep = Math.max(.035, r * .35), steps = Math.max(1, Math.ceil(dist / maxStep));
      const sx = dx / steps, sz = dz / steps;
      for (let s = 0; s < steps; s++) {
        let tx = cx + sx, tz = cz + sz;
        let p = this.pushOut(tx, tz, r, y); tx = p[0]; tz = p[1];
        if (!this.penetrates(tx, tz, r, y) && this.free(tx, tz, r, true, y)) { cx = tx; cz = tz; lx = cx; lz = cz; haveLast = true; continue; }
        // slide along one axis from the last valid position
        let slid = false;
        if (Math.abs(sx) > 1e-9) {
          tx = cx + sx; tz = cz; p = this.pushOut(tx, tz, r, y); tx = p[0]; tz = p[1];
          if (!this.penetrates(tx, tz, r, y) && this.free(tx, tz, r, true, y)) { cx = tx; cz = tz; lx = cx; lz = cz; haveLast = true; slid = true; }
        }
        if (!slid && Math.abs(sz) > 1e-9) {
          tx = cx; tz = cz + sz; p = this.pushOut(tx, tz, r, y); tx = p[0]; tz = p[1];
          if (!this.penetrates(tx, tz, r, y) && this.free(tx, tz, r, true, y)) { cx = tx; cz = tz; lx = cx; lz = cz; haveLast = true; slid = true; }
        }
        if (!slid) break;
      }
    }
    if (this.penetrates(cx, cz, r, y) || !this.free(cx, cz, r, true, y)) { if (haveLast) { cx = lx; cz = lz; } }
    if (out) { out[0] = cx; out[1] = cz; return out; }
    return [cx, cz];
  }
  // Where a person should land when someone picks (x, z): that spot, or the nearest street if it is built over.
  spawn(x, z, r) {
    const near = R => [...this.roads.near(x, z, R)].filter(q => !q.s.cov).map(q => { const c = closest(x, z, q.a, q.b); return { c, q, d: Math.hypot(x - c[0], z - c[1]) }; }).sort((a, b) => a.d - b.d);
    let found = []; for (const R of [20, 60, 160]) if ((found = near(R)).length) break;
    const yaw = q => Math.atan2(-(q.b[0] - q.a[0]), -(q.b[1] - q.a[1]));
    if (this.free(x, z, r)) return { x, z, yaw: found[0] ? yaw(found[0].q) : 0 };
    for (const { c, q } of found) if (this.free(c[0], c[1], r)) return { x: c[0], z: c[1], yaw: yaw(q) };
    const [a, b] = this.nearestFree(x, z, r); return { x: a, z: b, yaw: 0 };
  }
  nearestFree(x, z, r) {
    for (let d = 0; d < 120; d += 0.8) { const n = Math.max(1, Math.ceil(d * 4)); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; if (this.free(px, pz, r + 0.3)) return [px, pz]; } }
    return [x, z];
  }
}
