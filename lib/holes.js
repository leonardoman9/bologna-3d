// Ways blown through walls. Whatever is drawn inside one of these volumes is not drawn: every shader of the city tests them
// (lib/terrain.js), so all the layers of a wall go at once, along the same edge, however they are built. Coordinates are flat
// (y above the local ground). Materials with defines.NO_BREACH (people, the broken brick lining) are left whole.
// While there is no hole at all the test is left out of the shaders (NO_HOLES, lib/breach-switch.js).
import * as THREE from 'three';

export const MAX = 64;
const data = new Float32Array(3 * (MAX + 1) * 4);
export const texture = new THREE.DataTexture(data, 3, MAX + 1, THREE.RGBAFormat, THREE.FloatType);
texture.needsUpdate = true;
texture.clone = () => texture;      // Three.js copies default uniforms for each material: share one texture
export const holes = [];

// { x, z, nx, nz: out of the wall; y: middle of the outline; a, b: half width and height; low: nothing under it goes;
//   k: how square; phase: of the jagged edge; front, back: how far out and in it reaches }
export function addHole(h) {
  holes.push(h); if (holes.length > MAX) holes.shift().drop?.();
  data[0] = holes.length;
  holes.forEach((q, i) => data.set([q.x, q.y, q.z, q.a, q.nx, q.nz, q.back, q.b, q.low, q.k, q.phase, q.front], (i + 1) * 12));
  texture.needsUpdate = true;
}
// the wall is whole again there
export function removeHole(h) {
  const k = holes.indexOf(h); if (k < 0) return; holes.splice(k, 1); data.fill(0, 12); data[0] = holes.length;
  holes.forEach((q, i) => data.set([q.x, q.y, q.z, q.a, q.nx, q.nz, q.back, q.b, q.low, q.k, q.phase, q.front], (i + 1) * 12));
  texture.needsUpdate = true;
}
export const jag = (t, phase) => 1 + .14 * Math.sin(t * 5 + phase) + .1 * Math.sin(t * 11 + phase * 2.3);
export const inHole = (x, y, z) => holes.some(q => within(q, x, y, z));
// inside the volume of one hole, listed or not
export function within(q, x, y, z) {
    const w = (x - q.x) * q.nx + (z - q.z) * q.nz; if (w > q.front || w < -q.back || y < q.low) return false;
    const u = ((x - q.x) * -q.nz + (z - q.z) * q.nx) / q.a, v = (y - q.y) / q.b;
    return Math.abs(u) ** q.k + Math.abs(v) ** q.k < jag(Math.atan2(v, u), q.phase);
}

export const pars = `
uniform highp sampler2D tHoles;
varying vec3 vBreach;
`;
export const test = `
#if !defined(NO_BREACH) && !defined(NO_HOLES)
{ int count = int(texelFetch(tHoles, ivec2(0, 0), 0).x);
  for (int i = 1; i <= count; i++) {
    vec4 A = texelFetch(tHoles, ivec2(0, i), 0), B = texelFetch(tHoles, ivec2(1, i), 0), C = texelFetch(tHoles, ivec2(2, i), 0);
    float w = (vBreach.x - A.x)*B.x + (vBreach.z - A.z)*B.y;
    if (w > C.w || w < -B.z || vBreach.y < C.x) continue;
    vec2 q = vec2(((vBreach.x - A.x)*-B.y + (vBreach.z - A.z)*B.x) / A.w, (vBreach.y - A.y) / B.w);
    float t = atan(q.y, q.x);
    if (pow(abs(q.x), C.y) + pow(abs(q.y), C.y) < 1. + .14*sin(t*5. + C.z) + .1*sin(t*11. + C.z*2.3)) discard;
  } }
#endif
`;
