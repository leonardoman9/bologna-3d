// What a falling tower does to a house under it: the roof and the storeys give way in one broken notch, as wide as the tower,
// along the way it came down. The notch is a volume of lib/holes.js, so that every layer of the house goes along the same
// edge, and it is lined at once: rubble over what is left of the lower floors, ragged brick and plaster up its sides, joists
// hanging. The ground floor stays as it was, walls and all, so nothing unseen is left in the way and nothing drawn is walked through.
import * as THREE from 'three';
import { addHole, removeHole, jag } from './holes.js';
import { Masonry, BRICKS } from './towers-fx.js';
import { isProtected } from './protected.js';
import { inPoly } from './geo.js';

const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, K = 6;
const PLASTER = ['#cdb391', '#b98a64', '#d8c7a8'].map(c => new THREE.Color(c)), TIMBER = new THREE.Color('#4a3527');

export function towerCrush(ctx, material) {
  const notches = [];
  // how high the city is built at (x, z): what a notch there has to line
  const tall = (x, z) => { let h = 0; for (const q of ctx.geo.solid.near(x, z)) if (q.h > h && q.k !== 'roof' && q.p && inPoly(x, z, q.p)) h = q.h; return h; };
  // the floor of the notch at (x, z), or undefined where there is none
  function floorAt(x, z) {
    for (const n of notches) { const u = (x - n.x) * -n.nz + (z - n.z) * n.nx, w = (x - n.x) * n.nx + (z - n.z) * n.nz; if (Math.abs(u) < n.a && w < n.front && w > -n.back && tall(x, z) > n.low) return n.low; }
  }
  const inNotch = (x, y, z) => { const f = floorAt(x, z); return f !== undefined && y > f + .2; };
  const already = (b, dir) => notches.some(n => n.house === b && n.nx * dir[0] + n.nz * dir[1] > .9);

  // b: the house; from: the foot of the tower; dir: the way it fell; half: half width of the notch; reach: how far the tower reaches
  function crush(b, from, dir, half, min, reach) {
    if (!b.p || b.k === 'tower' || b.k === 'roof' || b.h < 4 || already(b, dir) || b.p[0].some(p => isProtected(p[0], p[1], 2))) return null;
    const [nx, nz] = dir, at = (u, w) => [from[0] - nz * u + nx * w, from[1] + nx * u + nz * w];
    let w0 = 1e9, w1 = -1e9;
    for (let w = min; w <= reach; w += .5) for (let u = -half; u <= half; u += half / 4) { const [x, z] = at(u, w); if (inPoly(x, z, b.p) && !isProtected(x, z, 2)) { w0 = Math.min(w0, w); w1 = Math.max(w1, w); break; } }
    if (w1 < w0) return null;
    // the volume takes whatever is in it, neighbours too: none of it may be a place of remembrance or a tower still standing,
    // and no portico may lose its arches
    let porch = false;
    for (let w = w0 - .7; w <= w1 + .7; w += .8) for (let u = -half; u <= half; u += half / 4) { const [x, z] = at(u, w); if (isProtected(x, z, 2)) return null;
      for (const q of ctx.geo.solid.near(x, z)) if (q.p && inPoly(x, z, q.p)) { if (q.k === 'tower') return null; porch ||= !!q.por; } }
    const low = Math.max(porch ? 5.5 : 3, b.h - clamp(b.h * .45, 2.5, 8)); if (b.h - low < 1.2) return null;      // (the portico and the ground floor stay)
    const mid = (w0 + w1) / 2, [x, z] = at(0, mid), y = b.h + 3, h = { x, z, nx, nz, y, a: half, b: y - low, low, k: K, phase: R() * 6.28, front: (w1 - w0) / 2 + .7, back: (w1 - w0) / 2 + .7, };
    // half width of the broken edge at height v, on the side s
    const edgeSide = (v, s) => { const q = (v - h.y) / h.b; let lo = 0, hi = half * 1.3; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, u = s * m / half; if (Math.abs(u) ** K + Math.abs(q) ** K < jag(Math.atan2(q, u), h.phase)) lo = m; else hi = m; } return lo; };
    const M = new Masonry(), yaw = Math.atan2(-nz, nx), put = (u, v, w, lu, lv, lw, c, tilt = .14) => { const [px, pz] = at(u, mid + w); M.brick(px, v, pz, lw, lv, lu, yaw, c, tilt); };
    const top = 2 * y - low, high = (u, w) => { const [px, pz] = at(u, mid + w); return Math.min(top, tall(px, pz)); }, inside = (u, w) => high(u, w) > low;
    const L0 = -h.back, L1 = h.front, wide = Math.max(edgeSide(low + 1, -1), edgeSide(low + 1, 1)) + .2;
    // what is left of the floor below, and the rubble on it
    for (let w = L0; w <= L1; w += .7) for (let u = -wide; u <= wide; u += .7) if (inside(u, w)) {
      put(u, low - .12, w, .76, .2, .76, BRICKS[R() * 3 | 0], .06);
      if (R() < .55) put(u + R() - .5, low + .1 + R() * R() * .7, w + R() - .5, .25 + R() * .9, .15 + R() * .35, .25 + R() * .7, R() < .2 ? PLASTER[R() * 3 | 0] : BRICKS[R() * BRICKS.length | 0], 1.1);
    }
    // the broken walls up both sides: brick at the edge, plaster of the rooms behind it, up past the eaves in teeth
    for (const s of [-1, 1]) for (let w = L0; w <= L1; w += .4) for (let v = low - .2, row = 0; v < top; v += .24, row++) {
      const u = edgeSide(v, s), ww = w + (row & 1) * .2, hh = Math.max(high(s * (u - .3), ww), high(s * (u + .3), ww)); if (hh <= low || v > hh + .9) continue;
      if (v > hh - .2 && R() < (v - hh + .2) * .9) continue;
      put(s * (u + .12 + R() * .14), v, ww, .28, .23, .42, BRICKS[R() * BRICKS.length | 0]);
      if (v < hh - .4) put(s * (u + .42), v, ww, .1, .26, .44, PLASTER[(Math.floor(v / 3) + Math.floor(ww / 4) & 1023) % 3], .02);
    }
    // where the house goes on past the notch, its cut end
    for (const [w, s] of [[L0, -1], [L1, 1]]) for (let u = -wide; u <= wide; u += .42) for (let v = low, row = 0; v < high(u, w + s * .5) - R() * 1.2; v += .24, row++) put(u + (row & 1) * .2, v, w + s * .15, .44, .23, .3, R() < .3 ? PLASTER[R() * 3 | 0] : BRICKS[R() * BRICKS.length | 0]);
    // joists of the floors, broken off and hanging
    for (let v = low + 3; v < b.h - .5; v += 3.2) for (const s of [-1, 1]) for (let w = L0 + .5; w < L1; w += .9 + R() * .5) { const u = edgeSide(v, s); if (inside(s * (u + .3), w)) { const l = .5 + R() * 1.4; put(s * (u - l / 2 + .15), v - R() * .3, w, l, .16, .14, TIMBER, .3); } }
    const mesh = new THREE.Mesh(M.geometry(), material); mesh.userData.loose = true; mesh.layers.enableAll(); mesh.receiveShadow = true; ctx.scene.add(mesh);
    const n = { ...h, house: b, hole: h };
    notches.push(n);
    addHole(Object.assign(h, { drop: () => { ctx.scene.remove(mesh); mesh.geometry.dispose(); const i = notches.indexOf(n); if (i >= 0) notches.splice(i, 1); } }));
    ctx.shadowsDirty = true;
    return n;
  }
  function mend() { for (const n of [...notches]) { n.hole.drop(); removeHole(n.hole); } }
  return { crush, floorAt, inNotch, tall, notches, mend };
}
