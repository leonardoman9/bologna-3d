// The moving steps of the escalators of Bologna Centrale (lib/binari-plan.js says which flights and which way): one mesh
// per level, the steps slid along their flight by the shader, nothing rewritten per frame. They carry whoever stands on
// them through P.belt. Points are [u, y, d] in the station frame, as in lib/binari-kit.js.
import * as THREE from 'three';
import { bakedRoom } from './rooms.js';
import { BELT } from './binari-plan.js';

export const escalatorTime = { value: 0 };
let material = null;
const paint = () => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.uEsc = escalatorTime;
    s.vertexShader = 'uniform float uEsc; attribute vec4 aRun, aStep;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
{ float q = fract(aStep.x + uEsc * aStep.y) * (aRun.w + aStep.w), k = clamp(q - aStep.z, 0., aRun.w);
  transformed += vec3(aRun.x * k, aRun.y * min(q, aRun.w) / aRun.w, aRun.z * k); }`); };
  m.customProgramCacheKey = () => 'escalator';
  return bakedRoom(m, 1.2, .38, 1.15);
};

export function movingSteps(flights, base) {
  const pos = [], col = [], run = [], step = [], c = new THREE.Color();
  for (const S of flights) {
    const along = S.axis === 'u', L = Math.abs(S.a1 - S.a0), up = Math.sign(S.a1 - S.a0), rise = S.y1 - S.y0, n = Math.round(L / .4), p = L / n, h = rise / n;
    // the unit way up in the frame of the meshes (x = u, z = -d)
    const dx = along ? up : 0, dz = along ? 0 : -up;
    for (const [b0, b1, dir] of S.esc) {
      const rate = dir * BELT / (L + p), v0 = b0 + .09, v1 = b1 - .09;
      for (let k = 0; k <= n; k++) {
        const vert = (b, y, off) => { pos.push(along ? S.a0 : b, y, along ? -b : -S.a0); col.push(c.r, c.g, c.b); run.push(dx, rise, dz, L); step.push(k / (n + 1), rate, off, p); };
        const quad = (col_, y0, y1, off0, off1) => { c.set(col_); vert(v0, y0, off0); vert(v1, y0, off0); vert(v1, y1, off1); vert(v0, y0, off0); vert(v1, y1, off1); vert(v0, y1, off1); };
        quad('#e8c22a', S.y0, S.y0, p, p - .05);      // the yellow edge
        quad(k % 2 ? '#9aa0a6' : '#90969c', S.y0, S.y0, p - .05, 0);
        quad('#3b3e43', S.y0 - h, S.y0, p, p);      // the riser
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4)); g.setAttribute('aStep', new THREE.Float32BufferAttribute(step, 4));
  g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(pos.length / 3).fill(4096 + base), 1));
  const mesh = new THREE.Mesh(g, material ||= paint()); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 814; mesh.layers.enable(2); mesh.userData.noPunch = true;
  return mesh;
}
