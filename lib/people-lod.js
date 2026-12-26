import * as THREE from 'three';

// A fourth tier from the avatar's own low-poly mesh. At 45 m the person is
// only a few tens of pixels high. Cluster nearby vertices within the same
// texture region, skinning bones and accessory so joints and silhouettes survive.
export function distantAvatar(src) {
  const P = src.attributes.position, N = src.attributes.normal;
  const U = src.attributes.aUv, B = src.attributes.aB;
  const clusters = new Map(), mapping = new Uint16Array(P.count), sums = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const u = U.getX(i), v = U.getY(i);
    const primary = B.getX(i), secondary = B.getY(i), region = B.getW(i);
    const grid = u < 0 ? .075 : .10;
    const key = [Math.round(x / grid), Math.round(y / grid), Math.round(z / grid),
      Math.round(u / .08), Math.round(v / .08), primary, secondary, region].join(',');
    let j = clusters.get(key);
    if (j === undefined) {
      j = sums.length;
      clusters.set(key, j);
      sums.push({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, primary, secondary, weight: 0, region, count: 0 });
    }
    mapping[i] = j;
    const a = sums[j];
    a.x += x; a.y += y; a.z += z;
    a.nx += N.getX(i); a.ny += N.getY(i); a.nz += N.getZ(i);
    a.u += u; a.v += v; a.weight += B.getZ(i); a.count++;
  }
  const pos = [], nor = [], uv = [], ab = [], idx = [];
  for (const a of sums) {
    const n = a.count, length = Math.hypot(a.nx, a.ny, a.nz) || 1;
    pos.push(a.x / n, a.y / n, a.z / n);
    nor.push(a.nx / length, a.ny / length, a.nz / length);
    uv.push(a.u / n, a.v / n); ab.push(a.primary, a.secondary, a.weight / n, a.region);
  }
  const I = src.index.array;
  for (let i = 0; i < I.length; i += 3) {
    const a = mapping[I[i]], b = mapping[I[i + 1]], c = mapping[I[i + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(ab, 4));
  g.setIndex(idx);
  return g;
}
