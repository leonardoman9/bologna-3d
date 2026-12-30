import * as THREE from 'three';
import { getActiveGeometry } from './breach-geometry.js';
// Real holes in the walls of the map: inside a few boxes near the camera the shared facade material draws nothing, so shops
// and halls behind a wall are visible from the street, with their people, at any angle. A room registers its frame and holes.
// Local frame like rotation.y = yaw: lx = dx*c - dz*s, lz = dx*s + dz*c. Heights are real ones (base = level of the floor).
const N = 16, FAR = 55, mk = () => Array.from({ length: N }, () => new THREE.Vector4());
const U = { uCutA: { value: mk() }, uCutB: { value: mk() }, uCutC: { value: mk() }, uCutN: { value: 0 } }, rooms = [];
let ids = 0;
export function openable(m) {
  const old = m.onBeforeCompile, id = 'open' + ids++;
  m.onBeforeCompile = function (s, r) {
    old.call(this, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut;').replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 cw = modelMatrix * vec4(transformed, 1.); vCut = cw.xyz;
#ifdef TERRAIN
  vCut.y += terrainLift(modelMatrix, cw.xyz);
#endif
}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCut; uniform vec4 uCutA[${N}], uCutB[${N}], uCutC[${N}]; uniform int uCutN;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
for (int i = 0; i < ${N}; i++) { if (i >= uCutN) break; vec2 d = vCut.xz - uCutA[i].xy, l = vec2(d.x*uCutA[i].z - d.y*uCutA[i].w, d.x*uCutA[i].w + d.y*uCutA[i].z);
  if (l.x > uCutB[i].x && l.x < uCutB[i].y && vCut.y > uCutB[i].z && vCut.y < uCutB[i].w && l.y > uCutC[i].x && l.y < uCutC[i].y) discard; }`);
  };
  m.customProgramCacheKey = () => id; m.userData.openable = true; return m;
}
// is the wall not drawn at this spot (real heights)? For whoever tests the walls on the CPU (lib/punch-hit.js).
export function isCut(m, x, y, z) {
  // damaged/registered openings cut out of the real geometry are holes too
  if (getActiveGeometry()?.openingAt?.(m, x, y, z)) return true;
  if (!m.userData.openable) return false;
  for (let i = 0; i < U.uCutN.value; i++) {
    const a = U.uCutA.value[i], b = U.uCutB.value[i], c = U.uCutC.value[i], dx = x - a.x, dz = z - a.y, lx = dx*a.z - dz*a.w, lz = dx*a.w + dz*a.z;
    if (lx > b.x && lx < b.y && y > b.z && y < b.w && lz > c.x && lz < c.y) return true;
  }
  return false;
}
// Registered breach openings on a mesh at a world point (damaged windows/doors).
export function registeredOpeningAt(mesh, x, y, z) { return getActiveGeometry()?.openingAt?.(mesh, x, y, z) || null; }
// r: { x, z, yaw, base, holes: [[u0, u1, y0, y1]], w0, w1 depth cut through the wall, out: +1 or -1 side of the street, W, D size of the room, set(open) }
export function addRoom(r) { r.c = Math.cos(r.yaw); r.s = Math.sin(r.yaw); r.open = null; rooms.push(r); return r; }
// is there a room of some layer within r metres of this spot?
export const nearRoom = (x, z, r) => rooms.some(o => Math.hypot(x - o.x, z - o.z) < (o.W || 0) / 2 + r);
// A room whose wall has been broken open is seen through the hole from any distance and any side, like through its door:
// it may not come and go with the distance. reach: how far from the frame its walls run.
function broken(r) {
  const store = getActiveGeometry()?.store; if (!store?.near) return false;
  // peek: walls still being registered are not forced to finish for this; it looks again in half a second
  for (const S of (store.peek || store.near)(r.x, r.z, r.reach ?? (r.W || 0) / 2 + 2)) if (S.a && store.openings(S.id).some(o => o.through)) return true;
  return false;
}
let tick = 1, looked = 0;
export function updateRooms(cam, dt) {
  if ((tick += dt) < .12) return; tick = 0; let n = 0; const list = [];
  if (!(looked++ % 5)) for (const r of rooms) r.broken = Math.hypot(cam.x - r.x, cam.z - r.z) < 220 && broken(r);
  for (const r of rooms) { const dx = cam.x - r.x, dz = cam.z - r.z, d = Math.hypot(dx, dz), lx = dx*r.c - dz*r.s, lz = (dx*r.s + dz*r.c) * r.out; r.d = d; r.inside = Math.abs(lx) < r.W/2 + .2 && lz <= .1 && lz > -r.D - .3; if (r.broken ? d < 200 : d < (r.far || FAR) && (r.inside || lz > -.1)) list.push(r); }
  list.sort((a, b) => a.d - b.d); const on = new Set();
  for (const r of list) { if (n + r.holes.length > N) break; on.add(r); for (const h of r.holes) { U.uCutA.value[n].set(r.x, r.z, r.c, r.s); U.uCutB.value[n].set(h[0], h[1], r.base + h[2], r.base + h[3]); U.uCutC.value[n].set(r.w0, r.w1, 0, 0); n++; } }
  U.uCutN.value = n; for (const r of rooms) { const o = on.has(r); if (o !== r.open) { r.open = o; r.set(o); } }
}
// Many small still meshes of a group become one per material
export function merge(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map(), gone = [];
  const skip = new Set(); group.traverse(m => { if (m !== group && m.userData.own) m.traverse(q => skip.add(q)); });
  group.traverse(m => { if (m.isMesh && !m.isInstancedMesh && !m.userData.live && !skip.has(m)) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); });
  for (const [mat, l] of by) { if (l.length < 2) continue; const P = [], Nn = [], T = [], G = [];
    for (const m of l) { const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inv.clone().multiply(m.matrixWorld)), k = g.attributes.position.count, a = g.attributes; for (const v of a.position.array) P.push(v); for (const v of a.normal.array) Nn.push(v); if (a.uv) for (const v of a.uv.array) T.push(v); else for (let i = 0; i < k*2; i++) T.push(0); for (let i = 0; i < k; i++) G.push(a.aGround ? a.aGround.getX(i) : 0); gone.push(m); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1)); const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.renderOrder = l[0].renderOrder; group.add(o); }
  for (const m of gone) { m.parent.remove(m); m.geometry.dispose(); }
}
// Rooms have no sky light: their own lamps are painted as a soft glow of every surface
export function lampLit(group, k = .42) { const seen = new Set(); group.traverse(m => { const a = m.material; if (!a?.isMeshStandardMaterial || seen.has(a)) return; seen.add(a); a.emissive.copy(a.color).multiply(new THREE.Color('#ffe9cc')); a.emissiveMap = a.map; a.emissiveIntensity = k; }); }
