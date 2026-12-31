// The glow round the flames that San Petronio draws (altar candles and the lamp of each chapel): small additive squares
// turned to the camera, one instanced mesh, no light added. A glow follows its flame: when a blow has taken the
// triangles of the flame away (lib/breach-curated.js leaves them without area), or it is mended, so does the glow.
import * as THREE from 'three';

const SIZE = { candle: [.24, .055], lamp: [.85, .24], altar: [.34, .06] };      // radius, strength

export function halos(flames, meshes, base) {
  const geo = new THREE.PlaneGeometry(2, 2), uK = { value: 0 };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uK },
    vertexShader: `uniform float uK; varying vec2 vP; varying float vK;
void main() {
  vec4 mv = modelViewMatrix*(instanceMatrix*vec4(0., 0., 0., 1.));
  float r = length(instanceMatrix[0].xyz), far = length(mv.xyz);
  mv.xyz *= max(0., 1. - .3/max(far, .001));      // drawn a little in front, or the altarpiece behind would cut it in half
  mv.xy += position.xy*r; vP = position.xy; vK = uK*length(instanceMatrix[1].xyz);
  gl_Position = projectionMatrix*mv;
}`,
    fragmentShader: `varying vec2 vP; varying float vK;
void main() {
  float q = max(0., 1. - dot(vP, vP));
  gl_FragColor = vec4(vec3(1., .60, .24)*q*q*q*vK, 1.);
  #include <colorspace_fragment>
}` });
  mat.userData.noTerrain = true;
  const im = new THREE.InstancedMesh(geo, mat, flames.length), m = new THREE.Matrix4(); im.name = 'sp-halo'; im.matrixAutoUpdate = false;
  const set = (i, on) => { const [u, y, d, kind] = flames[i], [r, k] = SIZE[kind]; m.makeScale(on ? r : 0, on ? k : 0, on ? r : 0); m.setPosition(u, y + base, -d); im.setMatrixAt(i, m); };
  flames.forEach((f, i) => set(i, true));
  // the triangles of each flame: [index array, offset] of every one whose middle is at it
  const own = flames.map(() => []);
  for (const mesh of meshes) {
    if (mesh.name !== 'sp-flame') continue;
    const P = mesh.geometry.attributes.position, I = mesh.geometry.index;
    for (let t = 0; t < I.count; t += 3) {
      let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = I.getX(t + j); x += P.getX(v) / 3; y += P.getY(v) / 3; z += P.getZ(v) / 3; }
      for (let i = 0; i < flames.length; i++) { const f = flames[i]; if (Math.abs(f[0] - x) < .2 && Math.abs(f[1] - y) < .2 && Math.abs(f[2] + z) < .2) { own[i].push([mesh.geometry, t]); break; } }
    }
  }
  const alive = i => { for (const [g, t] of own[i]) { const I = g.index.array; if (I[t] !== I[t + 1]) return true; } return false; };
  let count = 0, last = null;
  return { mesh: im, own,
    // niches: the holes now open (ctx.curated.niches); looked at again only when they change
    update(night, shown, niches) {
      im.visible = shown; if (!shown) return;
      uK.value = .32 + .68 * night;
      const n = niches?.length || 0, top = n ? niches[n - 1] : null;
      if (n === count && top === last) return;
      count = n; last = top;
      for (let i = 0; i < flames.length; i++) set(i, alive(i));
      im.instanceMatrix.needsUpdate = true;
    } };
}
