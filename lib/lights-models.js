import * as THREE from 'three';
import { mergeParts } from './lights-parts.js';
// Lamp posts and lanterns as five instanced shapes, plus the wires of the hung lamps: six draw calls for any number.
const CAP = 700;
export function lampModels(scene, uNight) {
  const metal = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  metal.onBeforeCompile = s => { s.uniforms.uNight = uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow, iLampOn; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow * iLampOn;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.,.74,.45)*vGlow*smoothstep(.3,.6,uNight)*2.2;'); };
  const mesh = g => { const m = new THREE.InstancedMesh(g, metal, CAP); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onState = new THREE.InstancedBufferAttribute(new Float32Array(CAP),1); m.onState.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iLampOn',m.onState); m.castShadow = true; scene.add(m); return m; };
  const parts = mergeParts(), list = parts.shapes.map(mesh), wire = mesh(parts.wire); wire.castShadow = false; list[3].castShadow = list[0].castShadow = true;
  const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; const D = parts.height;
  // a post that is down takes its matrix from the physics; sy still stretches it to its height
  const lay = (m, i, e, sy) => { const a = m.instanceMatrix.array, j = i*16; for (let k = 0; k < 16; k++) a[j+k] = k > 3 && k < 7 ? e[k]*sy : e[k]; };
  const set = (m, x, y, z, yaw, tilt, sy, sz, on=1) => { if (m.count >= CAP) return; o.position.set(x, y, z); o.rotation.set(tilt, yaw, 0); o.scale.set(1, sy, sz); o.updateMatrix(); m.onState.array[m.count]=on; m.setMatrixAt(m.count++, o.matrix); };
  return {
    begin() { for (const m of list) m.count = 0; wire.count = 0; },
    fall(t, rec, h) { const m = list[t]; if (m.count >= CAP) return -1; m.onState.array[m.count] = 0; lay(m, m.count, rec.m, h / D[t]); return m.count++; },
    move(t, i, rec, h) { const m = list[t]; lay(m, i, rec.m, h / D[t]); m.instanceMatrix.needsUpdate = true; },
    put(t, x, z, yaw, h, a, b, up0 = 0) {
      if (t === 0 || t > 2) set(list[t], x, up0, z, yaw, 0, h / D[t], 1); else set(list[t], x, h, z, yaw, 0, 1, 1);
      if (t === 2) { const up = .9; set(wire, x, h + .28, z, yaw, Math.atan2(up, a), 1, Math.hypot(a, up)); set(wire, x, h + .28, z, yaw + Math.PI, Math.atan2(up, b), 1, Math.hypot(b, up)); }
    },
    end() { for (const m of [...list, wire]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.onState.needsUpdate = true; } },
  };
}
// Halo of a lamp: one point each, big and soft near the player, a glittering dot from above
// mist: { value: 0..1 } how thick the air is (fog, rain); grow and cap: how much wider the haloes get in it, and how wide at most
// The lamps of the cars far off (lib/car-lamps.js, lib/far-traffic.js) need another look than a street lamp's: their dots
// are a third as wide, so with the lamp's sharp centre they were under one pixel. min: smallest sprite (CSS px), core: how
// sharp the centre, fall: how fast a lamp smaller than that sprite dims, gain: brightness, solid: centre of the lamp's own
// colour (a red one does not go grey and faint).
export const CAR_LOOK = { min: 6, core: 5, fall: .15, gain: .65, solid: 1 };
export function glowPoints(max, uNight, mist = { value: 0 }, grow = { value: 1.6 }, cap = { value: 260 }, look = {}) {
  const L = k => ({ value: look[k] ?? { min: 2.6, core: 9, fall: .55, gain: 1, solid: 0 }[k] });
  const g = new THREE.BufferGeometry(), mk = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
  const pos = mk('position', 3), info = mk('info', 4), size = mk('size', 1), ranges = [pos, info, size].map(() => ({ start: 0, count: 0 })), k = { value: 1000 }, pr = { value: 1 };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uNight, k, pr, uMist: mist, uGrow: grow, uCap: cap, uMin: L('min'), uCore: L('core'), uFall: L('fall'), uGain: L('gain'), uSolid: L('solid') },
    vertexShader: `#include <common>
uniform float uNight, k, pr, uMist, uGrow, uCap, uMin, uFall, uGain; attribute vec4 info; attribute float size; varying vec3 c; varying float big;
void main(){
#include <begin_vertex>
#include <project_vertex>
 vec4 p = mvPosition; float d = max(-p.z,.1);
 float on = info.a > 1.5 ? 1. : smoothstep(.3+info.a*.3,.36+info.a*.3,uNight);        // lamps come on one after another at dusk
 // in mist the haloes spread, mostly the near ones (the far ones would only cost pixels) and their light does not get far
 float raw = size*3.4*k/d*(1.+uGrow*uMist*(1.-.6*smoothstep(40.,90.,d))), px = clamp(raw, uMin*pr, mix(170., uCap, uMist)*pr); big = smoothstep(10.*pr, 60.*pr, px);
 c = info.rgb*on*uGain*min(1., pow(raw/px,uFall))*mix(1.,.62,big)*exp(-d/mix(7000., 75., uMist)); if (d < 3.) c *= smoothstep(.4,3.,d);
 p.xyz *= 1.-min(1.1, d*.3)/d;                                                // a little towards the eye, so the lamp itself does not hide it
 gl_Position = on > 0. ? projectionMatrix*p : vec4(2.,2.,2.,1.); gl_PointSize = px; }`,
    fragmentShader: `uniform float uMist, uCore, uSolid; varying vec3 c; varying float big;
void main(){ float r = length(gl_PointCoord-.5)*2.; if (r > 1.) discard; float w = 1.-r; float halo = mix(w*w*w*.38, w*w*.62, uMist), core = exp(-r*r*mix(uCore,170.,big)*(1.-.5*uMist))*(1.-.35*uMist);
 gl_FragColor = vec4(c*halo + mix(mix(c,vec3(1.,.93,.8),.55)*dot(c,vec3(.45)), c, uSolid)*core, 1.); }` });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20;
  const self = { mesh, n: 0,
    push(x, y, z, s, r, gg, b, phase) { const i = self.n; if (i >= max) return; self.n++; pos.array[3*i] = x; pos.array[3*i+1] = y; pos.array[3*i+2] = z; info.array[4*i] = r; info.array[4*i+1] = gg; info.array[4*i+2] = b; info.array[4*i+3] = phase; size.array[i] = s; },
    upload() { g.drawRange.start = 0; g.drawRange.count = self.n; if (!self.n) return; let j = 0; for (const a of [pos, info, size]) { const q = ranges[j++]; q.start = 0; q.count = self.n * a.itemSize; a.updateRanges.length = 0; a.updateRanges.push(q); a.needsUpdate = true; } },
    scale(px, ratio) { k.value = px; pr.value = ratio; } };
  return self;
}
