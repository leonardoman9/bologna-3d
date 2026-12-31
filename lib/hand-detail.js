// The first-person arms up close (lib/fp-rig.js), a touch more of a hand: deeper creases, rosier knuckles, nails on the
// five fingers. Colours only, from the bones the mesh already has; worked out once. `color0` keeps the colours of before.
import * as THREE from 'three';

export function detailHands(mesh) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, I = g.index, n = P.count;
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones.map(b => b.name);
  g.setAttribute('color0', C.clone());
  // where a bone sits in the mesh's own (bind) space
  const at = i => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const find = re => bones.findIndex(b => re.test(b));
  const nails = [];
  for (const side of ['L', 'R']) {
    const bone = (no, end) => find(new RegExp(`^Bone_${side}${no}${end ? '_end' : ''}_\\d+$`)), hand = find(new RegExp(`^Hand_${side}_`));
    const ids = [bone('007'), bone('011'), bone('005'), bone('013'), bone('022', true)]; if (hand < 0 || ids.some(i => i < 0)) continue;
    const H = at(hand), palm = at(bone('011')).sub(H).cross(at(bone('005')).sub(at(bone('013')))).normalize();
    if (palm.dot(at(bone('022', true)).sub(H)) < 0) palm.negate();      // the thumb lies on the side of the palm
    for (const no of ['007', '011', '015', '019', '022']) {
      const a = bone(no), b = bone(no, true); if (a < 0 || b < 0) continue;
      const base = at(a), along = at(b).sub(base); nails.push({ a, base, along, long: along.lengthSq(), back: palm.clone().negate(), least: no === '022' ? .3 : .55 });
    }
  }
  const warm = new Float32Array(n), sum = new Float32Array(n * 3), count = new Uint16Array(n), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) for (let a = 0; a < 3; a++) { const v0 = I.getX(i + a); for (const o of [1, 2]) { const v1 = I.getX(i + (a + o) % 3); sum[v0 * 3] += P.getX(v1); sum[v0 * 3 + 1] += P.getY(v1); sum[v0 * 3 + 2] += P.getZ(v1); count[v0]++; } }
  let painted = 0;
  for (let k = 0; k < n; k++) {
    let r = C.getX(k), gr = C.getY(k), b = C.getZ(k);
    if (!(r > b * 1.35) || !count[k]) continue;      // skin only: the sleeve stays
    v.fromBufferAttribute(P, k);
    const bend = (sum[k * 3] / count[k] - v.x) * N.getX(k) + (sum[k * 3 + 1] / count[k] - v.y) * N.getY(k) + (sum[k * 3 + 2] / count[k] - v.z) * N.getZ(k);      // > 0 in a crease
    const crease = THREE.MathUtils.clamp(bend / .0022, 0, 1), knuckle = THREE.MathUtils.clamp(-bend / .0022, 0, 1);
    r *= 1 - .2 * crease; gr *= 1 - .36 * crease; b *= 1 - .38 * crease;
    r *= 1 + .06 * knuckle; gr *= 1 - .2 * knuckle; b *= 1 - .16 * knuckle;
    for (const f of nails) {
      let w = 0; for (let j = 0; j < 4; j++) if (si.getComponent(k, j) === f.a) w += sw.getComponent(k, j);
      if (w < .6) continue;
      const t = q.copy(v).sub(f.base).dot(f.along) / f.long;
      if (t > .32 && t < 1.2 && q.fromBufferAttribute(N, k).dot(f.back) > f.least) { r = Math.min(1, r * 1.22); gr *= 1.05; b *= 1.2; painted++; }
    }
    C.setXYZ(k, r, gr, b);
  }
  return painted;      // vertices that are nail
}
