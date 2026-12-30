// «Elevata», close by: what a painted wall cannot give. Stone sills and lintels, the open shutters and the string course
// stand out from the wall exactly where lib/facade.js paints them, and old roofs show their wooden rafters under the eaves,
// as in Bologna's «sporti di gronda». Nothing is added that the painted front does not already show.
import * as THREE from 'three';
import { boxAt, heights } from './portico.js';
import { Edge } from './portico-trim.js';
import { FRONTS } from './luoghi-fronts.js';

const WOOD = new THREE.Color('#5e402c'), SHUT = [new THREE.Color().setRGB(.075, .16, .105), new THREE.Color().setRGB(.17, .085, .05), new THREE.Color().setRGB(.25, .24, .21)], OLD_SHUT = new THREE.Color().setRGB(.23, .26, .21);
const near = (a, p) => Math.hypot(a[0] - p[0], a[1] - p[1]) < .2, drawn = (a, c) => FRONTS.some(([p, q]) => near(a, p) && near(c, q) || near(a, q) && near(c, p));

// collect (optional): called with { kind, surfaceId, supports, first, count, owners } for every
// attached sill/lintel/shutter/rafter so lib/breach-geometry.js can drop it when its wall is gone.
export function detailBuilding(B, b, wall, free, collect = null) { const it = detailSteps(B, b, wall, free, collect); while (!it.next().done); }
// The same, one wall a step (layers/buildings.js): a large house takes many milliseconds.
export function* detailSteps(B, b, wall, free, collect = null) {
  if (b.k !== 'house' || b.h < 4 || b.st === 3 || b.st === 4) return;
  const H = b.h, st = b.st, seed = Math.round(b.r * 1000) / 1000, grand = !!b.pal, look = !b.pal && !!b.gf?.look, porch = !!b.gf && heights(b).porch;
  const k = 1.25, trim = new THREE.Color(wall.r * k * .45 + .74 * .55, wall.g * k * .45 + .68 * .55, wall.b * k * .45 + .58 * .55);
  const shut = look ? OLD_SHUT : SHUT[seed < .45 ? 0 : seed < .75 ? 1 : 2];
  B.center(b.p[0]);
  for (let ri = 0; ri < b.p.length; ri++) for (let i = 0, ring = b.p[ri]; i < ring.length; i++) {
    const a = ring[i], w = b.w?.[ri]?.[i] ?? '0', m = ring.length, c = ring[(i + 1) % m]; if (w === '2' || !ri && b.bare?.has(i)) continue;
    const F = new Edge(a, c), L = F.L; if (L < 2.2 || !free(F.x(L / 2, -.7), F.z(L / 2, -.7), b) || drawn(a, c)) continue;
    yield;
    const note = (kind, u0, u1, y0, y1, fn) => {
      const first = B.idx.length; fn(); const count = B.idx.length - first;
      // edge-local (u, y) support; buildings.js converts it to the real store surface record id/frame
      if (collect && count && !(u1 - u0 < .01 || y1 - y0 < .01)) collect.push({ kind, b, ri, i, supports: [{ u0, u1, y0, y1 }], faces: [{ first, count }] });
    };
    // rafters under the eaves of the old town (the eave board itself is in lib/portico-trim.js)
    if (st === 0 && !b.mer) { const j = Math.abs(Math.sin(b.r * 917.3 + (i + 61) * 12.9898) * 43758.5453) % 1 * .03, o = .42 + j, n = Math.floor(L / .62);
      for (let q = 0; q < n; q++) { const u = (q + .5) * L / n; note('rafter', u - .1, u + .1, H - .45, H, () => boxAt(B, F, u - .055, u + .055, -o + .05, .02, H - .33 - j, H - .2 - j, WOOD, 7, 0, true)); } }
    // the windows: the same bays and floors as the wall shader (lib/meshbuilder.js wall, lib/facade.js)
    const front = w === '1', ground = front || porch ? 5 : 3.9, G = H < 7 ? Math.min(ground, H - .5) : ground, floors = Math.max(1, Math.floor((H - G - .5) / 3.5 + .002)), fh = (H - G - .5) / floors;
    const bays = Math.max(1, Math.round(L / (front ? 3.7 : 3.1))), bw = L / bays; if (fh <= 2.3 || bw < 1.5) continue;
    note('course', 0, L, G - .12, G + .12, () => boxAt(B, F, 0, L, -.06, 0, G - .07, G + .07, trim, 11, 0, true));      // string course over the ground floor
    for (let fl = 0; fl < floors; fl++) {
      const attic = fl > floors - 1.5 && floors > 2.5, wh = attic ? .55 : Math.min(.95, fh * .29), y = G + fl * fh + (attic ? fh * .55 : .75 + wh);
      for (let bay = 0; bay < bays; bay++) {
        const u = (bay + .5) * bw, hw = Math.min(.74, bw / 2 - .04), closed = !grand && windowHash(bay, fl, seed) < .28;
        note('sill', u - hw, u + hw, y - wh - .2, y - wh, () => boxAt(B, F, u - hw, u + hw, -.13, 0, y - wh - .15, y - wh - .03, trim, 11, 0, true));                 // sill
        note('lintel', u - hw + .05, u + hw - .05, y + wh, y + wh + .2, () => boxAt(B, F, u - hw + .05, u + hw - .05, -.085, 0, y + wh + .03, y + wh + .15, trim, 11, 0, true));      // lintel
        if (!grand && !attic && !closed) { for (const s of [-1, 1]) { const x0 = .52, x1 = Math.min(1.02, bw / 2 - .02); if (x1 - x0 > .2) { const a0 = u + (s > 0 ? x0 : -x1), a1 = u + (s > 0 ? x1 : -x0); note('shutter', a0, a1, y - wh, y + wh, () => boxAt(B, F, a0, a1, -.075, -.035, y - wh, y + wh, shut, 16, 0, true)); } } }
        else for (const s of [-1, 1]) { const a0 = u + s * .56 - .06, a1 = u + s * .56 + .06; note('jamb', a0, a1, y - wh - .03, y + wh + .03, () => boxAt(B, F, a0, a1, -.05, 0, y - wh - .03, y + wh + .03, trim, 11)); }      // stone jambs
      }
    }
  }
}
// which windows are shut: the same whole numbers as in the shader
export const windowHash = (bay, fl, seed) => ((bay * 37 + Math.round(seed * 1000) * 17 + fl * 101 + (bay * bay % 29) * 11) % 97) / 97;
