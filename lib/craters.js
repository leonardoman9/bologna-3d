// Craters in the street (layers/weapons.js). The ground of the city is a few huge flat meshes laid on the hills, far too
// coarse to be dented, so a crater is made in two halves: the flat ground is not drawn inside its ragged outline (every ground
// material discards there, the depth-only copy included), and a bowl with a broken rim is put in the hole. geo.floor and
// geo.vfloor go down with it, so walkers, the crowd and vehicles really drop into it. Everything stays in flat coordinates:
// lib/terrain.js lifts the bowl like the rest of the city. No crater indoors, on bridges or on
// raised paving.
import * as THREE from 'three';
import { prewarm, deferBoot } from './prewarm.js';

const MAX = 24, RINGS = 16, AROUND = 48, DEPTH = .34, SOOT = 1.75;      // depth as a share of the radius
const FORM = .30;      // seconds a crater takes to sink in (layers/weapons.js updates only forming slots)
const smooth = t => t * t * (3 - 2 * t);
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// the outline is ragged: the same wobble here and in the shader, so that hole and bowl meet exactly
const wobble = (a, s) => 1 + .09 * Math.sin(3 * a + s) + .06 * Math.sin(7 * a + s * 2.7);
// height of the surface at t = distance / outline radius
const profile = (t, D) => t < 1 ? -D * (1 - t * t) + .09 * t ** 6 : t < 1.3 ? .09 * (1 - (t - 1) / .3) + .012 : .012;

export function createCraters(ctx) {
  const { geo, scene } = ctx, list = [];
  const uniforms = { uCr: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uCrN: { value: 0 } };

  // the flat ground is not drawn where a crater is (the test is compiled in only once there is one: lib/breach-switch.js)
  function holes(m) {
    if (!m || m.userData.holes) return; m.userData.holes = true;
    const old = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (s, r) {
      old.call(this, s, r); Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCr;').replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec4 cw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  cw = instanceMatrix * cw;
#endif
  vCr = (modelMatrix * cw).xz; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCr; uniform vec4 uCr[${MAX}]; uniform int uCrN;`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>

#ifndef NO_HOLES
for (int i = 0; i < ${MAX}; i++) { if (i >= uCrN) break; vec2 d = vCr - uCr[i].xy; float l = length(d); if (l > uCr[i].z * 1.16) continue; float a = atan(d.y, d.x);
  if (l < uCr[i].z * (1. + .09 * sin(3. * a + uCr[i].w) + .06 * sin(7. * a + uCr[i].w * 2.7))) discard; }
#endif
`);
    };
    m.customProgramCacheKey = () => 'crater ' + key;
    m.needsUpdate = true;
  }

  // ---- the bowl: rings from the middle out to the broken rim, then a skin of soot that fades away
  const bowlMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  bowlMat.onBeforeCompile = function (s, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, s, r);      // the terrain's own hook (the height map)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoil;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSoil;
float crh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float crn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(crh(i), crh(i+vec2(1,0)), f.x), mix(crh(i+vec2(0,1)), crh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vSoil.xz + vec2(vSoil.y * .43, -vSoil.y * .31); float grain = crn(p * 31.), clod = crn(p * 9.), big = crn(p * 2.3 + 7.), stone = smoothstep(.84, .9, crn(p * 26. + 19.));
  diffuseColor.rgb *= .5 + .45 * clod + .4 * grain * grain + .35 * big;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .062, .05) * (.6 + grain), stone * step(vSoil.y, -.03)); }`);
  };
  bowlMat.customProgramCacheKey = () => 'craterBowl';
  const C = c => new THREE.Color(c), SOIL = C(0x2c2016), DEEP = C(0x0f0b08), EARTH = C(0x4d3725), BASE = C(0x6e6355), TAR = C(0x2a2826), BLACK = C(0x0c0b0a), col = new THREE.Color();
  // The soot around it is see-through: it writes no depth and is not drawn over a neighbouring hole, or one would see the sky there
  const sootMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  holes(sootMat);
  function bowl(c) {
    const pos = [], rgba = [], idx = [], D = c.D, radii = [];
    for (let i = 0; i <= RINGS; i++) radii.push(i / RINGS);
    radii.push(1.06, 1.16, 1.3); const solid = radii.length - 1; radii.push(1.3, 1.5, SOOT);
    for (const [i, t] of radii.entries()) for (let j = 0; j <= AROUND; j++) {
      const a = j / AROUND * Math.PI * 2, n = t > .02 && t < .97 ? Math.sin((j % AROUND) * 127.1 + i * 311.7 + c.s) * 43758.5453 : .5, jag = n - Math.floor(n) - .5;
      const k = c.r * wobble(a, c.s) * (t + jag * (t < .9 ? .05 : 0));
      const y = profile(t, D) + jag * .17 * Math.min(1, D);
      pos.push(c.x + Math.cos(a) * k, y, c.z + Math.sin(a) * k);
      let alpha = 1;
      if (t < .45) col.lerpColors(DEEP, SOIL, t / .45);
      else if (t < .82) col.lerpColors(SOIL, EARTH, (t - .45) / .37);
      else if (t < .93) col.copy(BASE);                                  // the gravel bed under the paving
      else if (t < 1.02) col.copy(TAR);
      else col.lerpColors(TAR, BASE, i > solid ? 0 : .35 + .3 * Math.sin((j % AROUND) * 2.3 + i * 4.1 + c.s));      // the paving heaved up round the hole
      if (i > solid) alpha = clamp((SOOT - t) / (SOOT - 1.3), 0, 1) ** 1.6 * (.5 + .2 * Math.sin(j % AROUND * 5.3 + c.s));
      rgba.push(col.r, col.g, col.b, alpha);
    }
    const W = AROUND + 1;
    for (let i = 0; i < radii.length - 1; i++) { if (i === solid) continue; for (let j = 0; j < AROUND; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const split = solid * AROUND * 6;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); g.addGroup(0, split, 0); g.addGroup(split, idx.length - split, 1);
    // final vertices are prepared once: the formation only rescales their height
    const P = g.attributes.position, finalY = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) { finalY[i] = pos[i * 3 + 1]; P.setY(i, 0); }
    P.needsUpdate = true; c.finalY = finalY; c.pos = P;
    const m = new THREE.Mesh(g, [bowlMat, sootMat]); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m); return m;
  }

  // ---- lumps of paving and earth left round the rim and in the bottom: one draw call for all craters
  const lumpGeo = new THREE.DodecahedronGeometry(1, 0), LUMPS = 34, lumpMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const lumps = new THREE.InstancedMesh(lumpGeo, lumpMat, MAX * LUMPS), o = new THREE.Object3D(); lumps.count = 0; lumps.frustumCulled = false; lumps.receiveShadow = true; lumps.visible = false; lumps.setColorAt(0, BASE); lumps.matrixAutoUpdate = false; lumps.updateMatrix(); scene.add(lumps);
  function writeLumps(c, k) {
    const slot = c.slot, fp = c.fp, fr = c.fr, fs = c.fs;
    for (let i = 0; i < LUMPS; i++) {
      const q = i * 3;
      o.position.set(fp[q], fp[q + 1] * k, fp[q + 2]);
      o.rotation.set(fr[q], fr[q + 1], fr[q + 2]);
      o.scale.set(fs[q] * k, fs[q + 1] * k, fs[q + 2] * k);
      o.updateMatrix(); lumps.setMatrixAt(slot * LUMPS + i, o.matrix);
    }
    lumps.instanceMatrix.needsUpdate = true;
  }
  function scatter(slot, c) {
    c.slot = slot; c.fp = new Float32Array(LUMPS * 3); c.fr = new Float32Array(LUMPS * 3); c.fs = new Float32Array(LUMPS * 3);
    for (let i = 0; i < LUMPS; i++) {
      const slab = i < 9, a = R() * 6.283, t = slab ? .98 + R() * .2 : i < 24 ? 1 + R() * .65 : R() * .75, k = c.r * wobble(a, c.s) * t, size = slab ? .14 + R() * .16 : .03 + R() * R() * .13;
      const q = i * 3, fx = c.x + Math.cos(a) * k, fy = profile(t, c.D) + size * (slab ? .12 : .3), fz = c.z + Math.sin(a) * k;
      c.fp[q] = fx; c.fp[q + 1] = fy; c.fp[q + 2] = fz;
      if (slab) { c.fr[q] = (R() - .5) * .8; c.fr[q + 1] = R() * 6.28; c.fr[q + 2] = (R() - .5) * .8; c.fs[q] = size; c.fs[q + 1] = size * .24; c.fs[q + 2] = size * (.6 + R() * .5); }
      else { c.fr[q] = R() * 6.28; c.fr[q + 1] = R() * 6.28; c.fr[q + 2] = R() * 6.28; c.fs[q] = size; c.fs[q + 1] = size * (.5 + R() * .4); c.fs[q + 2] = size * (.7 + R() * .5); }
      lumps.setColorAt(slot * LUMPS + i, col.copy(slab ? (R() < .6 ? TAR : BASE) : [EARTH, SOIL, BASE][R() * 3 | 0]).multiplyScalar(.8 + R() * .5));
    }
    writeLumps(c, 0);
    lumps.instanceColor.needsUpdate = true; lumps.count = Math.max(lumps.count, (slot + 1) * LUMPS); lumps.visible = true;
  }

  // ---- how much the ground is lowered (or, on the rim, raised) here
  function depth(x, z) {
    let low = 0, high = 0;
    for (const c of list) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) > c.r * 1.55 || Math.abs(dz) > c.r * 1.55) continue;
      const t = Math.hypot(dx, dz) / (c.r * wobble(Math.atan2(dz, dx), c.s)); if (t >= 1.3) continue;
      const y = profile(t, c.D) * c.k; if (y < low) low = y; else if (y > high) high = y; }
    return low || high;
  }
  const floor0 = geo.floor, vfloor0 = geo.vfloor, floorFor0 = geo.floorFor;
  geo.floor = (x, z, y) => { const f = floor0?.(x, z, y) || 0; return list.length && !(f < -1.5) ? f + depth(x, z) : f; };
  geo.vfloor = function (v, x, z) { return vfloor0.call(this, v, x, z) + (list.length && !v?.deep ? depth(x, z) : 0); };
  if (floorFor0) geo.floorFor = (p, x, z) => floorFor0(p, x, z) + (list.length ? depth(x, z) : 0);

  let next = 0;
  const slots = [], forming = [];
  function publish() {
    uniforms.uCrN.value = slots.length;
    slots.forEach((c, i) => uniforms.uCr.value[i].set(c.x, c.z, c.r, c.s));
  }
  // Only the craters still forming are updated; once complete they leave this list for good.
  function update(dt) {
    if (!forming.length) return false;
    for (let i = forming.length - 1; i >= 0; i--) {
      const c = forming[i];
      c.t = Math.min(FORM, c.t + dt);
      const p = c.t / FORM, k = p >= 1 ? 1 : smooth(p);
      if (k !== c.k) {
        c.k = k;
        const P = c.pos, fy = c.finalY;
        for (let v = 0; v < fy.length; v++) P.setY(v, fy[v] * k);
        P.needsUpdate = true;
        writeLumps(c, k);
      }
      if (p >= 1) forming.splice(i, 1);
    }
    return forming.length > 0;
  }
  // Returns the crater made (or already there), or null where the ground cannot be broken
  function make(x, z, radius = 2.4) {
    const r = clamp(Math.min(radius, (geo.wallDistance?.(x, z, 4) ?? 4) * .95), 1.1, radius);
    if (geo.inBuilding(x, z) || geo.indoors(x, z) || Math.abs(geo.roadFloor?.(x, z) || 0) > .02 || Math.abs(floor0?.(x, z) || 0) > .04) return null;
    // hole over hole is one hole: the older one stays
    for (const c of list) if (Math.hypot(c.x - x, c.z - z) < (c.r + r) * .95) return c;
    const slot = next++ % MAX, old = slots[slot];
    if (old) {
      scene.remove(old.mesh); old.mesh.geometry.dispose(); const li = list.indexOf(old); if (li >= 0) list.splice(li, 1);
      const fi = forming.indexOf(old); if (fi >= 0) forming.splice(fi, 1);
    }
    const c = { x, z, r, D: r * DEPTH, s: R() * 6.28, t: 0, k: 0, p: 0 };
    c.mesh = bowl(c); scatter(slot, c); slots[slot] = c; list.push(c); forming.push(c); publish();
    // dust from the existing particle pool, if there is one
    const fx = ctx.fx;
    if (fx?.smoke) for (let i = 0; i < 5; i++) { const a = R() * 6.28, dd = R() * r * .6; fx.smoke(x + Math.cos(a) * dd, .2 + R() * .3, z + Math.sin(a) * dd, Math.cos(a) * (.6 + R()), .3 + R() * .5, Math.sin(a) * (.6 + R()), .35 + R() * .35, 1.2 + R() * .8, 0x8a8078, .4, 1.8); }
    return c;
  }

  holes(ctx.groundMaterial); holes(ctx.paintMaterial); holes(ctx.terrainDepth);
  // shaders made ready while nothing happens
  { const g = new THREE.Group(), geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 4));
    g.add(new THREE.Mesh(geometry, bowlMat), new THREE.Mesh(geometry, sootMat));
    deferBoot(ctx, 4000, () => Promise.allSettled([prewarm(ctx, g).finally(() => geometry.dispose()), prewarm(ctx, lumps)])); }

  return { make, update, depth, holes, list, forming, at: (x, z, m = 0) => list.find(c => Math.hypot(c.x - x, c.z - z) < c.r + m) };
}
