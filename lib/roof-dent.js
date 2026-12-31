// A falling object leaves a local depression on upper bodywork. Coordinates are in the car's local frame.
import * as THREE from 'three';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function roofDisplacement(x, y, z, dent) {
  if (!dent?.depth) return 0;
  const t = clamp((y-.55)/.5, 0, 1), high = t*t*(3-2*t), dx = (x-dent.x)/.8, dz = (z-dent.z)/1.05;
  return dent.depth * .48 * high * Math.exp(-dx*dx-dz*dz);
}
// Give broad, low-polygon roof triangles enough vertices to bend. Only meshes touched by a top impact are refined;
// other attributes are interpolated as well, so texture coordinates and vertex colours stay intact.
// Only the few triangles that need it go through the splitting: all the others are copied as they are, since this runs in the
// middle of a crash. Null when there is nothing to split (the geometry is as good as it is).
export function refineRoof(base, dent) {
  const names = Object.keys(base.attributes), attrs = names.map(n => base.attributes[n]), P = base.attributes.position, I = base.index?.array, total = I ? I.length : P?.count || 0;
  if (!P || attrs.some(a => a.isInterleavedBufferAttribute || a.itemSize > 4)) return null;
  const X = P.array, keep = [], split = [], sq = (a, b) => (X[a]-X[b])**2 + (X[a+1]-X[b+1])**2 + (X[a+2]-X[b+2])**2;
  for (let t = 0; t < total; t += 3) {
    const i = I ? I[t] : t, j = I ? I[t+1] : t+1, k = I ? I[t+2] : t+2, a = i*3, b = j*3, c = k*3; let near = Math.max(X[a+1], X[b+1], X[c+1]) > .55;
    if (near) { const dx = Math.max(0, Math.min(X[a],X[b],X[c])-dent.x, dent.x-Math.max(X[a],X[b],X[c])), dz = Math.max(0, Math.min(X[a+2],X[b+2],X[c+2])-dent.z, dent.z-Math.max(X[a+2],X[b+2],X[c+2])); near = dx*dx/2.25 + dz*dz/4 < 1 && Math.max(sq(a,b), sq(b,c), sq(c,a)) > .3025; }
    (near ? split : keep).push(i, j, k);
  }
  if (!split.length) return null;
  const pos = names.indexOf('position'), out = attrs.map(() => []), vertex = i => attrs.map(a => Array.from({ length: a.itemSize }, (_, k) => a.array[i*a.itemSize + k])), mid = (a, b) => a.map((v, i) => v.map((x, k) => (x + b[i][k])*.5));
  const long = (u, v) => Math.hypot(u[0]-v[0], u[1]-v[1], u[2]-v[2]) > .55, emit = v => { for (let i = 0; i < out.length; i++) out[i].push(...v[i]); };
  const triangle = (a, b, c, level) => {
    const A = a[pos], B = b[pos], C = c[pos];
    if (level && (long(A, B) || long(B, C) || long(C, A))) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); triangle(a, ab, ca, level-1); triangle(ab, b, bc, level-1); triangle(ca, bc, c, level-1); triangle(ab, bc, ca, level-1); }
    else { emit(a); emit(b); emit(c); }
  };
  for (let i = 0; i < split.length; i += 3) triangle(vertex(split[i]), vertex(split[i+1]), vertex(split[i+2]), 2);
  // the vertices there were, then the new ones
  const g = new THREE.BufferGeometry(), n0 = P.count, more = out[pos].length / 3, idx = new Uint32Array(keep.length + more); idx.set(keep); for (let i = 0; i < more; i++) idx[keep.length + i] = n0 + i;
  attrs.forEach((a, i) => { const all = new a.array.constructor(n0*a.itemSize + out[i].length); all.set(a.array.subarray(0, n0*a.itemSize)); all.set(out[i], n0*a.itemSize); g.setAttribute(names[i], new THREE.BufferAttribute(all, a.itemSize, a.normalized)); });
  g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
