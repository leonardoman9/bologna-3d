// The moving steps of the escalators of Bologna Centrale (lib/binari-plan.js says which flights and which way): one mesh
// per level, the steps slid along their flight by the shader, nothing rewritten per frame. They carry whoever stands on
// them through P.belt. Points are [u, y, d] in the station frame, as in lib/binari-kit.js.
import * as THREE from 'three';
import { bakedRoom } from './rooms.js';
import { BELT, RAILS, stairY } from './binari-plan.js';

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

// The balustrades between the lanes: a glass panel under its black handrail, one instance a piece of 1.5 m sheared along
// its flight, so that a blast can take single pieces away. `pieces` collects what has to be hidden with each of them.
export function balustrades(flights, base, glass) {
  const unit = new THREE.BoxGeometry(1, .82, .03).translate(.5, .49, 0).toNonIndexed(), rod = new THREE.BoxGeometry(1, .1, .1).translate(.5, .95, 0).toNonIndexed();
  const g = new THREE.BufferGeometry(), join = name => [...unit.attributes[name].array, ...rod.attributes[name].array];
  g.setAttribute('position', new THREE.Float32BufferAttribute(join('position'), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(join('uv'), 2));
  const col = [], light = new THREE.Color('#cfe0e2'), dark = new THREE.Color('#1d1f22');
  for (const [part, c] of [[unit, light], [rod, dark]]) for (let i = 0; i < part.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(col.length / 3).fill(4096 + base), 1));
  const list = RAILS.filter(R => flights.includes(R.S)), mesh = new THREE.InstancedMesh(g, glass, list.length), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), pieces = [];
  list.forEach((R, i) => {
    const S = R.S, along = S.axis === 'u', y0 = stairY(S, R.lo), rise = stairY(S, R.hi) - y0, run = R.hi - R.lo;
    if (along) { X.set(run, rise, 0); Z.set(0, 0, 1); M.makeBasis(X, Y, Z); M.setPosition(R.lo, y0, -R.b); }
    else { X.set(0, rise, -run); Z.set(1, 0, 0); M.makeBasis(X, Y, Z); M.setPosition(R.b, y0, -R.lo); }
    mesh.setMatrixAt(i, M); pieces.push({ rail: R, mesh, i, home: M.clone(), shown: true });
  });
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 814; mesh.layers.enable(2); mesh.userData.noPunch = true; mesh.userData.loose = true;
  return { mesh, pieces };
}
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
export function showRails(pieces) {
  for (let i = 0; i < pieces.length; i++) { const p = pieces[i]; if (p.shown !== p.rail.off) continue; p.shown = !p.rail.off; p.mesh.setMatrixAt(p.i, p.shown ? p.home : GONE); p.mesh.instanceMatrix.needsUpdate = true; }
}
