// Small things far away still cost a draw call each (posters and trains two kilometres off, seen from Via delle Moline:
// a third of all the calls). What is too small or too far to be made out is not drawn: it is moved to a render layer the
// camera does not look at, so whoever owns it keeps its own say on `visible`.
import * as THREE from 'three';

const NEAR = 300, SMALL = 250;      // metres always drawn; beyond, nothing whose radius is under 1/250 of the distance
const DETAIL = ['treni', 'stazione', 'Porta Europa'], REACH = 700, BIG = 25;      // in these, pieces under BIG metres are only drawn from close by (walls and roofs stay)
const PER_FRAME = 400, OFF = 31;      // a render layer nobody's camera looks at

export function farCull(ctx) {
  const list = [], p = new THREE.Vector3(), scale = new THREE.Vector3(); let at = 0;
  const gather = () => {
    list.length = 0; at = 0;
    for (const top of ctx.scene.children) {
      const detail = DETAIL.includes(top.name);
      top.traverse(o => { if (o.isMesh && (o.frustumCulled || detail) && (o.userData.farOff || o.layers.mask === 1) && !o.isSkinnedMesh && !o.isBatchedMesh && !o.geometry.isInstancedBufferGeometry && !(o.isInstancedMesh && o.instanceMatrix.usage !== THREE.StaticDrawUsage)) { if (!o.isInstancedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); list.push(o, detail); } });
    }
  };
  return () => {
    if (at >= list.length) gather();
    const eye = ctx.camera.position;
    for (let n = 0; n < PER_FRAME && at < list.length; n++, at += 2) {
      const o = list[at], detail = list[at + 1];
      const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere;
      if (!s) continue;      // instances never yet tested against the view
      p.copy(s.center).applyMatrix4(o.matrixWorld); scale.setFromMatrixScale(o.matrixWorld);
      const r = s.radius * Math.max(scale.x, scale.y, scale.z), d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - r;
      const off = ctx.mode !== 'fly' && d > NEAR && (d > r * SMALL || (detail && d > REACH && r < BIG));
      if (off !== !!o.userData.farOff) { o.userData.farOff = off; o.layers.set(off ? OFF : 0); }
    }
  };
}
