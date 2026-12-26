// Water in the Fontana del Nettuno: the basin (ripples spreading from where the jets land, the sky and the sun reflected on
// them, the marble floor seen through with caustics) and the jets from the Nereids' breasts, the dolphins and the masks.
// The stone and the bronze are drawn by lib/places-maggiore.js; the numbers here follow its basin (water at 1.42 m).
import * as THREE from 'three';
import { surf } from '../lib/weather-surface.js';

const CX = -26.9, CZ = -51.7, ROT = .2075, TOP = 1.45, G = 9.81, HITS = 16;
const C = Math.cos(ROT), S = Math.sin(ROT), world = (u, v) => [CX + u * C - v * S, CZ + u * S + v * C];
const R = k => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export async function add(ctx) {
  const { scene, camera, geo } = ctx, level = 4096 + (geo.height?.(CX, CZ) ?? 0);
  // jets: [from r, from y, to r] along the eight directions, sideways offset
  const jets = [], hits = [];
  for (let i = 0; i < 4; i++) {
    const nereid = i * Math.PI / 2 + Math.PI / 4;
    for (const [side, spread] of [[-.13, -.16], [.13, .16]]) jets.push({ a: nereid, side, out: spread, r0: 2.18, y0: 2.86, r1: 3.02, lift: .35, w: .022 });   // Nereids
    jets.push({ a: nereid, side: .55, out: .12, r0: 2.42, y0: 1.66, r1: 2.95, lift: .5, w: .03 });      // dolphins
    jets.push({ a: nereid, side: 0, out: 0, r0: 1.62, y0: 4.28, r1: 2.75, lift: .45, w: .024 });       // the putti's dolphins
    jets.push({ a: i * Math.PI / 2, side: 0, out: 0, r0: 1.75, y0: 1.62, r1: 2.6, lift: .25, w: .028 });   // masks on the pedestal
  }
  // every drop flies the same arc as its jet, one after the other
  const P0 = [], V = [], D = [];
  let k = 0;
  const drop = (x, y, z, vx, vy, vz, phase, T, size, kind) => { P0.push(x, y, z); V.push(vx, vy, vz); D.push(phase, T, size, kind); };
  for (const j of jets) {
    const dx = Math.cos(j.a), dz = Math.sin(j.a), px = dx * j.r0 - dz * j.side, pz = dz * j.r0 + dx * j.side, qx = dx * j.r1 - dz * (j.side + j.out), qz = dz * j.r1 + dx * (j.side + j.out);
    const vy = Math.sqrt(2 * G * j.lift), T = (vy + Math.sqrt(vy * vy + 2 * G * (j.y0 - TOP))) / G, [x0, z0] = world(px, pz), [x1, z1] = world(qx, qz), vx = (x1 - x0) / T, vz = (z1 - z0) / T;
    for (let n = 0; n < 100; n++) drop(x0, j.y0, z0, vx * (1 + (R(k++) - .5) * .035), vy * (1 + (R(k++) - .5) * .05), vz * (1 + (R(k++) - .5) * .035), n / 100 + R(k++) * .006, T, j.w * (.8 + .5 * R(k++)), 0);
    for (let n = 0; n < 16; n++) { const a = R(k++) * 6.283, s = .25 + R(k++) * .65, up = .7 + R(k++) * 1.1; drop(x1, TOP, z1, Math.cos(a) * s, up, Math.sin(a) * s, R(k++), 2 * up / G, .008 + .009 * R(k++), 1); }
    if (hits.length < HITS) hits.push(new THREE.Vector2(x1, z1));
  }
  while (hits.length < HITS) hits.push(hits[hits.length % jets.length].clone());

  const shared = { uTime: { value: 0 }, uRain: { value: 0 }, uNight: ctx.uniforms.uNight, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uHits: { value: hits } };
  const drops = new THREE.InstancedBufferGeometry(); drops.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); drops.setIndex([0, 1, 2, 0, 2, 3]);
  drops.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P0), 3)); drops.setAttribute('iV', new THREE.InstancedBufferAttribute(new Float32Array(V), 3)); drops.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(D), 4));
  drops.setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(D.length / 4).fill(level), 1)); drops.instanceCount = D.length / 4;
  const spray = new THREE.Mesh(drops, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared, vertexShader: `#include <common>
attribute vec3 iP, iV; attribute vec4 iD; uniform float uTime; varying vec2 vU; varying float vA, vK;
void main(){
  float t = fract(iD.x + uTime / iD.y) * iD.y; vec3 v = iV - vec3(0., ${G} * t, 0.), transformed = iP + iV * t - vec3(0., ${(G / 2).toFixed(3)} * t * t, 0.);
#include <project_vertex>
  vec3 m = mat3(viewMatrix) * v; vec2 d = length(m.xy) > .01 ? normalize(m.xy) : vec2(0., 1.); float len = iD.w > .5 ? iD.z : iD.z + min(.07, length(m.xy) * .022);
  mvPosition.xy += d * position.y * len + vec2(d.y, -d.x) * position.x * iD.z; gl_Position = projectionMatrix * mvPosition;
  vU = position.xy; vK = iD.w; vA = iD.w > .5 ? 1. - t / iD.y : .9 - .35 * t / iD.y;
}`, fragmentShader: `uniform float uNight; uniform vec3 uSky; varying vec2 vU; varying float vA, vK;
void main(){ float a = smoothstep(1., .2, abs(vU.x)) * smoothstep(1., .35, abs(vU.y)) * vA * .8;
  vec3 c = mix(vec3(.78, .86, .9), uSky, .35) * mix(1.15, .34, uNight) + vec3(.25) * smoothstep(.5, 0., length(vU - vec2(.3, .3))) * (1. - uNight * .7);
  gl_FragColor = vec4(c, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));

  // the surface: the same eight-cornered basin as the marble
  const oct = (r, q = .62) => [[r, -r*q], [r, r*q], [r*q + .02*r, r], [-r*q, r], [-r, r*q], [-r, -r*q], [-r*q, -r], [r*q, -r]];
  const P = [], I = [], ring = oct(3.6);
  const [ox, oz] = world(0, 0); P.push(ox, TOP, oz);
  for (const f of [.45, .75, 1]) for (const [u, v] of ring) { const [x, z] = world(u * f, v * f); P.push(x, TOP, z); }
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; I.push(0, 1 + j, 1 + i); for (let l = 0; l < 2; l++) { const a = 1 + l * 8, b = a + 8; I.push(a + i, a + j, b + j, a + i, b + j, b + i); } }
  const bowl = new THREE.BufferGeometry(); bowl.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bowl.setIndex(I); bowl.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(level), 1));
  const surface = new THREE.Mesh(bowl, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: `#include <common>
varying vec3 vW, vEye;
void main(){ vec3 transformed = position; vW = position;
#include <project_vertex>
  vEye = -mvPosition.xyz; }`, fragmentShader: `uniform float uTime, uNight, uRain; uniform vec3 uSun, uSky; uniform vec2 uHits[${HITS}]; varying vec3 vW, vEye;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 p = vW.xz; vec2 g = vec2(0.); float foam = 0.;
  for (int i = 0; i < ${HITS}; i++) { vec2 d = p - uHits[i]; float r = length(d) + 1e-4, k = exp(-r * 2.6); g += d / r * cos(r * 34. - uTime * 11. + float(i)) * k * .34; foam += smoothstep(.2, .02, r) * (.5 + .5 * wn(p * 28. + uTime * 5.)); }
  vec2 q = p * 5.5; float e = .12, t = uTime * .6;
  float h0 = wn(q + t) + wn(q * 2.3 - t * 1.4) * .5;
  g += vec2(wn(q + vec2(e, 0.) + t) + wn((q + vec2(e, 0.)) * 2.3 - t * 1.4) * .5 - h0, wn(q + vec2(0., e) + t) + wn((q + vec2(0., e)) * 2.3 - t * 1.4) * .5 - h0) * .55;
  if (uRain > .02) for (int i = 0; i < 3; i++) { vec2 c = p * (3. + float(i)) + float(i) * 17.3, id = floor(c); float k = wh(id), age = fract(uTime * (1.2 + k * .6) + k * 9.);
    vec2 d = fract(c) - .5; float r = length(d); g += d / (r + .02) * (1. - smoothstep(0., .08, abs(r - age * .45))) * (1. - age) * step(1. - uRain, fract(k * 7.3)) * .6; }
  // the direction to the eye is taken from view space: the water is written in flat coordinates, the camera is raised
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), V = normalize((vec4(vEye, 0.) * viewMatrix).xyz);
  vec3 Rf = reflect(-V, n); float F = .02 + .98 * pow(1. - saturate(dot(n, V)), 5.);
  vec3 sky = mix(uSky * 1.05, uSky * vec3(.45, .62, .95), smoothstep(0., .7, Rf.y));
  // what is under: the marble floor 25 cm down, shifted by the ripples, lit in moving nets
  vec2 b = p - V.xz / max(V.y, .25) * .25 + g * .12; float net = 1. - abs(wn(b * 4.2 + t * .8) + wn(b * 4.2 * 1.7 - t) - 1.);
  vec3 floorC = mix(vec3(.16, .25, .22), vec3(.23, .31, .26), wn(b * 1.7)) * (.8 + .9 * pow(net, 6.) * (1. - uNight));
  floorC *= mix(1., .22, uNight);
  vec3 c = mix(floorC, sky, clamp(F * 1.3 + .06, 0., 1.));
  c += vec3(1.4, 1.25, 1.) * pow(saturate(dot(Rf, uSun)), 140.) * (1. - uNight);
  c = mix(c, vec3(.85, .9, .92) * mix(1., .3, uNight), clamp(foam, 0., .75));
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  for (const m of [surface, spray]) { m.frustumCulled = false; m.layers.enableAll(); m.visible = false; scene.add(m); }
  spray.renderOrder = 8;
  return (dt, now) => {
    const near = Math.hypot(camera.position.x - CX, camera.position.z - CZ) < 190 && camera.position.y < 160; surface.visible = spray.visible = near; if (!near) return;
    shared.uTime.value = now % 3600; shared.uRain.value = surf.b[3]; if (ctx.sunDir) shared.uSun.value.copy(ctx.sunDir);
    if (scene.fog) shared.uSky.value.copy(scene.fog.color);
  };
}
