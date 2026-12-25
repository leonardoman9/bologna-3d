// The shape of a thing held in the hands, so that it can lie on the arms instead of near them: its triangles around the
// point it is held by, turned the way it is carried (x right, y up, z towards oneself). Read once, when it is taken.
import * as THREE from 'three';

const v = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4();
function add(out, geo, matrix, keep) {
  const P = geo.attributes.position, X = geo.index?.array, n = X ? X.length : P.count;
  for (let i = 0; i + 2 < n; i += 3) {
    const a = X ? X[i] : i, b = X ? X[i+1] : i + 1, c = X ? X[i+2] : i + 2;
    if (keep && !(keep.has(a) && keep.has(b) && keep.has(c))) continue;
    for (const k of [a, b, c]) { v.fromBufferAttribute(P, k).applyMatrix4(matrix); out.push(v.x, v.y, v.z); }
  }
}
const boxOf = (out, hx, hy, hz) => add(out, new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), I);

// a body of lib/physics.js: street furniture is drawn from its model, anything else is as good as its box
export function bodyShape(b) {
  const out = [], geo = b.o?.M?.mesh?.geometry;
  if (geo) add(out, geo, M.makeTranslation(-b.ox, -b.oy, -b.oz)); else boxOf(out, b.hx, b.hy, b.hz);
  return out;
}
// something somebody let go of (lib/dropped.js)
export function dropShape(it) {
  const out = []; it.g.updateMatrixWorld(true); const back = it.g.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  it.g.traverse(o => { if (o.isMesh) add(out, o.geometry, m.multiplyMatrices(back, o.matrixWorld)); });
  return out;
}
// a prop of lib/indoor.js: whatever its parts are, taken where they are now and put back in the prop's own frame
export function indoorShape(p) {
  const out = [], back = new THREE.Matrix4().compose(p.at, p.q, new THREE.Vector3(1, 1, 1)).invert(), world = new THREE.Matrix4(), m = new THREE.Matrix4();
  const at = (matrix, level) => { world.copy(matrix); world.elements[13] += level; return m.multiplyMatrices(back, world); };
  for (const s of p.parts) {
    if (!s.mesh) continue; s.mesh.updateWorldMatrix(true, true);
    if (s.kind === 'instance') { s.mesh.getMatrixAt(s.index, M); add(out, s.mesh.geometry, at(M.premultiply(s.mesh.matrixWorld), s.level)); }
    else if (s.kind === 'object') s.mesh.traverse(o => { if (o.isMesh && o.visible) add(out, o.geometry, at(o.matrixWorld, s.level)); });
    else add(out, s.mesh.geometry, at(s.mesh.matrixWorld, s.level), new Set(s.verts));
  }
  if (!out.length) boxOf(out, p.rx, p.height / 2, p.rz);
  return out;
}

export class Shape {
  constructor(list, q) {
    const t = this.t = new Float32Array(list.length); this.min = new THREE.Vector3(1e9, 1e9, 1e9); this.max = new THREE.Vector3(-1e9, -1e9, -1e9);
    for (let i = 0; i < list.length; i += 3) { v.set(list[i], list[i+1], list[i+2]).applyQuaternion(q); t[i] = v.x; t[i+1] = v.y; t[i+2] = v.z; this.min.min(v); this.max.max(v); }
  }
  // the lowest the thing comes over a strip as wide as a forearm, running from z0 to z1 at x: what rests on the arm
  under(x, z0, z1, r = .034) {
    const t = this.t; let low = Infinity; const n = Math.max(2, Math.ceil((z1 - z0) / .025));
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i], ay = t[i+1], az = t[i+2], bx = t[i+3], by = t[i+4], bz = t[i+5], cx = t[i+6], cy = t[i+7], cz = t[i+8];
      if (Math.min(ax, bx, cx) > x + r || Math.max(ax, bx, cx) < x - r || Math.min(az, bz, cz) > z1 || Math.max(az, bz, cz) < z0 || Math.min(ay, by, cy) >= low) continue;
      for (let k = 0; k < 9; k += 3) if (Math.abs(t[i+k] - x) <= r && t[i+k+2] >= z0 && t[i+k+2] <= z1 && t[i+k+1] < low) low = t[i+k+1];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;      // seen edge on
      for (let s = -1; s <= 1; s++) for (let j = 0; j <= n; j++) {
        const px = x + s * r, pz = z0 + (z1 - z0) * j / n, a = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d, b = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
        if (a < -1e-4 || b < -1e-4 || a + b > 1.0001) continue; const y = a * ay + b * by + (1 - a - b) * cy; if (y < low) low = y;
      }
    }
    return low;
  }
}
