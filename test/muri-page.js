// Runs inside the game (test/muri.mjs, or from tools/vivo.mjs): around every hand-made place it looks for
// walls that stop a walker and are not drawn towards them, and for pillars that do not reach the ground.
export default async function (b, { only = null, radius = 0 } = {}) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), out = [];
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // the drawn triangles of a circle, as heights above the local ground, in 2 m cells
  function triangles(cx, cz, R) {
    const cells = new Map(), v = new b.THREE.Vector3(), M = new b.THREE.Matrix4(), I = new b.THREE.Matrix4();
    b.scene.updateMatrixWorld();
    b.scene.traverse(o => {
      if (!o.isMesh || !shown(o) || o.geometry.isInstancedBufferGeometry || o.material?.userData?.noTerrain) return;
      const g = o.geometry, P = g.attributes.position, G = g.attributes.aGround, X = g.index; if (!P) return;
      const count = o.isInstancedMesh ? o.count : 1, n = X ? X.count : P.count, double = [o.material].flat().some(m => m.side === b.THREE.DoubleSide);
      for (let k = 0; k < count; k++) {
        M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, I); M.multiply(I); }
        for (let t = 0; t + 2 < n; t += 3) {
          const T = [0, 1, 2].map(j => { const i = X ? X.getX(t + j) : t + j; v.fromBufferAttribute(P, i).applyMatrix4(M); if (G && G.getX(i) > 0) v.y += G.getX(i) - 4096 - b.geo.height(v.x, v.z); return [v.x, v.y, v.z]; });
          const x0 = Math.min(T[0][0], T[1][0], T[2][0]), x1 = Math.max(T[0][0], T[1][0], T[2][0]), z0 = Math.min(T[0][2], T[1][2], T[2][2]), z1 = Math.max(T[0][2], T[1][2], T[2][2]);
          if (x1 < cx - R || x0 > cx + R || z1 < cz - R || z0 > cz + R || x1 - x0 > 150 || z1 - z0 > 150 || Math.min(T[0][1], T[1][1], T[2][1]) > 14) continue;
          T.push(double);
          for (let i = Math.floor(x0 / 2); i <= Math.floor(x1 / 2); i++) for (let j = Math.floor(z0 / 2); j <= Math.floor(z1 / 2); j++) { const key = i + ',' + j; let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(T); }
        }
      }
    });
    return cells;
  }
  // 2: a face turned towards the ray within len, 1: only faces turned away, 0: nothing
  function cast(cells, x, y, z, dx, dz, len) {
    let seen = 0; const done = new Set();
    for (let s = 0; s <= len + 1; s += 1) for (const T of cells.get(Math.floor((x + dx * s) / 2) + ',' + Math.floor((z + dz * s) / 2)) || []) {
      if (done.has(T)) continue; done.add(T);
      const [A, B, C, double] = T, e1 = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], e2 = [C[0]-A[0], C[1]-A[1], C[2]-A[2]];
      const p = [-dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1]], det = e1[0]*p[0] + e1[1]*p[1] + e1[2]*p[2]; if (Math.abs(det) < 1e-9) continue;
      const q = [x-A[0], y-A[1], z-A[2]], u = (q[0]*p[0] + q[1]*p[1] + q[2]*p[2]) / det; if (u < -1e-4 || u > 1.0001) continue;
      const r = [q[1]*e1[2] - q[2]*e1[1], q[2]*e1[0] - q[0]*e1[2], q[0]*e1[1] - q[1]*e1[0]], w = (dx*r[0] + dz*r[2]) / det; if (w < -1e-4 || u + w > 1.0001) continue;
      const t = (e2[0]*r[0] + e2[1]*r[1] + e2[2]*r[2]) / det; if (t < 0 || t > len) continue;
      if (det > 0 || double) return 2; seen = 1;
    }
    return seen;
  }
  // inside a bench, a plinth or another closed shape nobody stands: walls on all sides within a step
  const crosses = (x, z, dx, dz, len) => { for (const { a, b: c, off } of b.geo.walls.near(x, z, len)) { if (off) continue; const ex = c[0]-a[0], ez = c[1]-a[1], den = dx*ez - dz*ex; if (Math.abs(den) < 1e-6) continue;
    const t = ((a[0]-x)*ez - (a[1]-z)*ex) / den, s = ((a[0]-x)*dz - (a[1]-z)*dx) / den; if (t > 0 && t < len && s >= 0 && s <= 1) return true; } return false; };
  const boxedIn = (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].every(k => crosses(x, z, Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4), 1.3));
  const items = b.placeItems.filter(it => !only || only.includes(it.p.name));
  for (const it of items) {
    const R = radius || Math.min(it.r + 8, 90);
    b.setTime(11); b.placePlayer(it.x, it.z, 0);
    for (let i = 0; i < 150 && !(it.state === 2 && !b.placesBusy && b.tiles.ready(it.x, it.z)); i++) await sleep(200);
    await sleep(1500);
    const cells = triangles(it.x, it.z, R + 3), here = (x, z) => Math.hypot(x - it.x, z - it.z) < R;
    for (const w of b.geo.walls.near(it.x, it.z, R)) { if (w.off) continue;
      const ex = w.b[0]-w.a[0], ez = w.b[1]-w.a[1], L = Math.hypot(ex, ez); if (L < .6) continue;
      const nx = -ez/L, nz = ex/L, n = Math.max(1, Math.round(L / 1.5));
      for (const side of [1, -1]) { let bad = 0, away = 0, at = null, to = null, why = null;
        for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = w.a[0] + ex*t, z = w.a[1] + ez*t, px = x + nx*side*.8, pz = z + nz*side*.8;
          const base = w.y0 === undefined ? b.geo.floor?.(px, pz) || 0 : Math.max(w.y0, 0);      // terraces and steps: looked at from the floor one stands on
          if (!here(x, z) || (w.y1 !== undefined && w.y1 < base + .3) || !b.geo.free(px, pz, .3, false, w.y0 === undefined ? undefined : base) || boxedIn(px, pz)) continue;
          let best = 0; for (const along of [0, -.11, .11, -.3, .3]) { for (const y of [.12, .25, .5, .7, 1, 1.5]) { best = Math.max(best, cast(cells, px + ex/L*along, base + y, pz + ez/L*along, -nx*side, -nz*side, 1.7)); if (best === 2) break; } if (best === 2) break; }      // railings and bars are thin: several rays
          if (best < 2) { bad++; away += best; if (!at) { at = [+px.toFixed(1), +pz.toFixed(1)]; to = [+x.toFixed(1), +z.toFixed(1)]; why = { drawnAt: [2.5, 4, 8].find(len => cast(cells, px, base + .7, pz, -nx*side, -nz*side, len) === 2) || null, height: [3, 6, -1, -3].find(y => cast(cells, px, base + y, pz, -nx*side, -nz*side, 1.7) === 2) || null, base: +base.toFixed(1), seg: [w.a, w.b].map(q => q.map(v => +v.toFixed(1))), k: w.kind, b: w.building?.id }; } } }
        if (bad) out.push({ place: it.p.name, kind: away ? 'muro disegnato da un lato solo' : 'muro non disegnato', at, to, why, metres: +(bad * L / n).toFixed(1) });
      }
    }
    for (const p of b.geo.posts.near(it.x, it.z, R)) { if (p.off || p.tree || !here(p.x, p.z)) continue;
      const touch = y => [0, 1, 2, 3].some(k => { const a = k * Math.PI / 2 + .3, dx = Math.cos(a), dz = Math.sin(a), d = p.r + .5; return cast(cells, p.x - dx*d, y, p.z - dz*d, dx, dz, d + .1) === 2; });
      const at = p.y0 === undefined ? b.geo.floor?.(p.x + p.r + .3, p.z) || 0 : p.y0;
      if (touch(.05) || touch(.16) || touch(at + .05) || touch(at + .16) || touch(at - .3)) continue;
      if (touch(at + .6) || touch(at + 1.4)) out.push({ place: it.p.name, kind: 'sostegno che non tocca terra', at: [+p.x.toFixed(1), +p.z.toFixed(1)] });
      else out.push({ place: it.p.name, kind: 'ostacolo non disegnato', at: [+p.x.toFixed(1), +p.z.toFixed(1)] });
    }
  }
  return out;
}
