import * as THREE from 'three';
import { prewarmLater } from './prewarm.js';
// The wide glow of a light in a foggy night: the light scattered by the air around it, metres wide, with no edge. One flat
// octagon turned to the eye for each of the few lights nearest by, all in one draw call, added on top. No new light: it
// reads the street lamps (layers/effects.js), the moving lights (lib/near-lights.js) and the lit signs (ctx.lights). The
// other lamps keep their small halo (glowPoints). By day or without mist the mesh is off and nothing is worked out.
const SLOTS = 36, COUNT = [8, 14, 20], FILL = [1, 1.6, 2], POOL = 512, REACH = 120;      // the lights pierce further than the fog closes

export function mistHalos(ctx) {
  const { scene, camera, geo } = ctx;
  const g = new THREE.InstancedBufferGeometry(), pos = [0, 0, 0], idx = [];
  for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; pos.push(Math.cos(a) * 1.083, Math.sin(a) * 1.083, 0); idx.push(0, i + 1, (i + 1) % 8 + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const at = mk(3), col = mk(3), shape = mk(4); g.setAttribute('at', at); g.setAttribute('col', col); g.setAttribute('shape', shape);      // half width, half height, how far towards the eye, height over the road g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    // laid on as light on light, not summed: a row of lamps under a portico stays a glow and never burns to white
    blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
    vertexShader: `#include <common>
attribute vec3 at, col; attribute vec4 shape; varying vec2 vP; varying vec3 vC; varying float vUp;
void main(){
  vec3 transformed = at;
  #include <project_vertex>
  // brought towards the eye (a lamp), and shrunk as much, so that the wall behind it does not cut it; put behind (a
  // headlamp), so that it lights the air round the car and not the car. What stands in front is a dark shape against it
  float d = max(-mvPosition.z, .1), f = 1. - min(shape.z, .65*d)/d;
  vP = position.xy; vC = col*smoothstep(.6, 4., d); vUp = (shape.w + position.y*shape.y)/max(shape.y, .01);      // over the road, in half heights
  mvPosition.xyz *= f; mvPosition.xy += position.xy*shape.xy*f;
  gl_Position = projectionMatrix*mvPosition;
}`,
    fragmentShader: `varying vec2 vP; varying vec3 vC; varying float vUp;
void main(){
  float r2 = dot(vP, vP), e = max(1. - r2, 0.), r = sqrt(r2), a = e*e/(1. + 2.2*r)*smoothstep(-.02, .22, vUp);      // nothing under the road: the ground would cut it with a line
  vec3 c = mix(vC, vec3(dot(vC, vec3(.45))), .5*e*e*e*e)*a;
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/255.*step(.001, a);      // or so slow a fade shows bands
  gl_FragColor = vec4(c, 1.);
}` });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 19; mesh.visible = false; scene.add(mesh);
  prewarmLater(ctx, mesh, 2800);

  // the street lamps around, filled by layers/effects.js as it looks round
  const MAXL = 448, lampId = new Int32Array(MAXL), lamp = new Float32Array(MAXL * 8); let lamps = 0;
  // this frame's candidates (x, y, z, r, g, b, width, height, pull) and the best of them, in order
  const key = new Array(POOL).fill(null), data = new Float32Array(POOL * 9), score = new Float32Array(POOL), best = new Int16Array(20);
  let n = 0, chosen = 0, max = 20;
  const sx = new Float32Array(SLOTS), sy = new Float32Array(SLOTS), sr = new Float32Array(SLOTS), sv = new Float32Array(SLOTS), sj = new Int16Array(SLOTS);      // on screen, to share the light
  const slots = Array.from({ length: SLOTS }, () => ({ key: null, k: 0, keep: false, seen: false, x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, w: 0, h: 0, pull: 0, base: 0, core: false }));
  let fwdX = 0, fwdZ = -1, turn = 0;
  // pull: metres towards the eye (negative: behind the light); core: the small bright middle of a headlamp
  function offer(id, x, y, z, str, r, gr, b, R, squash, base, pull, core = false) {
    if (n >= POOL || !(str > .02)) return;
    const c = camera.position, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > REACH) return;
    let s = str * (core ? 6 : R) / (8 + d) * (d < R + 4 || (dx * fwdX + dz * fwdZ) / (d || 1) > .45 ? 1 : .08);
    for (let i = 0; i < SLOTS; i++) if (slots[i].key === id) { s *= 1.25; break; }
    const fade = str * Math.exp(-d / 100) * (1 - Math.max(0, d - REACH + 20) / 20), o = n * 11;
    if (!core) R = Math.max(R, Math.min(R * 2, d * .13));      // the longer the way through the air, the wider it looks
    key[n] = id; score[n] = s; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = r * fade; data[o + 4] = gr * fade; data[o + 5] = b * fade;
    data[o + 6] = R; data[o + 7] = R * squash; data[o + 8] = pull; data[o + 9] = y - base; data[o + 10] = core ? 1 : 0;
    let i = Math.min(chosen, max - 1); if (chosen >= max && score[best[i]] >= s) { n++; return; }
    for (; i > 0 && score[best[i - 1]] < s; i--) best[i] = best[i - 1];
    best[i] = n++; if (chosen < max) chosen++;
  }
  function gather() {
    n = chosen = 0; const c = camera.position, e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; fwdX = -e[8] / l; fwdZ = -e[10] / l;
    for (let i = 0; i < lamps; i++) { const o = i * 8, wall = lamp[o + 7];      // a lantern on a wall: little, or the plaster behind it washes out
      offer(lampId[i], lamp[o], lamp[o + 1], lamp[o + 2], wall ? .4 : .85, lamp[o + 3], lamp[o + 4], lamp[o + 5], wall ? 3.8 : 6, 1, lamp[o + 6], wall ? .8 : 2.5); }
    const lit = ctx.near?.lit;
    if (lit) for (let i = 0; i < lit.length; i++) { const h = lit[i], base = geo.roadFloor?.(h.x, h.z) || 0, str = h.want * h.k;
      if (!h.kind) { offer(h, h.x, h.y, h.z, Math.min(.8, h.power * .1) * str, h.r, h.g, h.b, Math.min(5, h.reach * .35), 1, base, 1); continue; }
      if (h.first > 0) continue;      // one's own headlamps are seen from behind
      const dx = c.x - h.x, dz = c.z - h.z, facing = THREE.MathUtils.smoothstep((-Math.sin(h.yaw) * dx - Math.cos(h.yaw) * dz) / (Math.hypot(dx, dz) || 1), .15, .75);
      const d = Math.hypot(dx, dz), far = THREE.MathUtils.smoothstep(d, 4, 22);      // a car a few metres off: little of it
      if (h.r > 3 * h.g) { offer(h, h.x, h.y, h.z, .4 * str * facing, h.r, h.g, h.b, Math.min(1.3, .4 + d * .05), .8, base, -.6); continue; }      // brake lamps: small and faint
      offer(h, h.x, h.y, h.z, (.35 + .6 * far) * str * facing, h.r, h.g * .9, h.b * .72, Math.min(5, .5 + d * .17), .65, base, -1.8);      // the air lit round the car
      if (facing * str < .05) continue;
      const cores = h.mist || (h.mist = [{}, {}]), ox = Math.cos(h.yaw) * .62, oz = -Math.sin(h.yaw) * .62;      // and the two lamps themselves, the brightest points
      for (let k = 0; k < 2; k++) offer(cores[k], h.x + (k ? ox : -ox), h.y, h.z + (k ? oz : -oz), 2.2 * str * facing, 1, .94, .82, .3 + d * .008, 1, base, .5, true);
    }
    const list = ctx.lights?.list;
    if (list) for (let i = 0; i < list.length; i++) { const h = list[i]; if (h.on && h.glow > 0) offer(h, h.x, h.y, h.z, .5 * Math.min(1.2, h.intensity), h.r, h.g, h.b, Math.min(3.5, h.glow * 2.5), .85, geo.roadFloor?.(h.x, h.z) || 0, 1.2); }
  }
  function begin() { lamps = 0; }
  function add(id, x, y, z, r, gr, b, base, d2, wall) {
    if (d2 > REACH * REACH || lamps >= MAXL) return;
    const o = lamps * 8; lampId[lamps++] = id; lamp[o] = x; lamp[o + 1] = y; lamp[o + 2] = z; lamp[o + 3] = r; lamp[o + 4] = gr; lamp[o + 5] = b; lamp[o + 6] = base; lamp[o + 7] = wall ? 1 : 0;
  }
  return {
    mesh, begin, add,
    get count() { return g.instanceCount; },
    // strength: how thick the mist times how dark the night, 0..1
    update(dt, strength) {
      mesh.visible = strength > .05 && !ctx.indoor && !ctx.deep;
      if (!mesh.visible) { g.instanceCount = 0; for (let i = 0; i < SLOTS; i++) { slots[i].key = null; slots[i].k = 0; } return; }
      const q = ctx.quality ?? 2; max = COUNT[q] ?? 20; gather();
      for (let i = 0; i < SLOTS; i++) slots[i].keep = false;
      for (let b = 0; b < chosen; b++) { const c = best[b], id = key[c], o = c * 11; let s = null, free = null;
        for (let i = 0; i < SLOTS; i++) { const v = slots[i]; if (v.key === id) { s = v; break; } if (!free && v.key === null) free = v; }
        if (!s) { if (!free) continue; s = free; s.key = id; s.k = 0; s.seen = ctx.streaks ? ctx.streaks.sees(data[o], data[o + 1], data[o + 2]) : true; }
        s.keep = true; s.x = data[o]; s.y = data[o + 1]; s.z = data[o + 2]; s.r = data[o + 3]; s.g = data[o + 4]; s.b = data[o + 5]; s.w = data[o + 6]; s.h = data[o + 7]; s.pull = data[o + 8]; s.base = data[o + 9]; s.core = data[o + 10] > 0;
      }
      // a house between: two looks a frame, in turn
      for (let i = 0, looks = 2; i < SLOTS && looks; i++) { const s = slots[(turn + i) % SLOTS]; if (s.key === null || !ctx.streaks) continue; s.seen = ctx.streaks.sees(s.x, s.y, s.z); looks--; if (!looks) turn = (turn + i + 1) % SLOTS; }
      // in and out by degrees; the area covered on screen has a ceiling, past which the later ones draw smaller
      const P = camera.projectionMatrix.elements, V = camera.matrixWorldInverse.elements; let j = 0, area = 0; const budget = FILL[q] ?? 2, step = Math.min(1, dt / .4);
      for (let i = 0; i < SLOTS; i++) { const s = slots[i]; if (s.key === null) continue;
        s.k += Math.max(-step, Math.min(step, (s.keep && s.seen ? 1 : 0) - s.k));
        if (s.k <= 0) { if (!s.keep) s.key = null; continue; }
        // where it falls on the screen: a row of lamps under a portico is one behind the other there, however far apart
        const vx = V[0] * s.x + V[4] * s.y + V[8] * s.z + V[12], vy = V[1] * s.x + V[5] * s.y + V[9] * s.z + V[13], d = Math.max(1, -(V[2] * s.x + V[6] * s.y + V[10] * s.z + V[14]));
        sj[j] = i; sx[j] = vx * P[0] / d; sy[j] = vy * P[5] / d; sr[j] = s.core ? 0 : s.h * P[5] / d; sv[j] = s.k * Math.max(s.r, s.g, s.b); j++;
      }
      const aspect = P[5] / P[0];
      for (let n = 0; n < j; n++) { const s = slots[sj[n]];
        let by = 0; if (!s.core) for (let m = 0; m < j; m++) if (m !== n && sr[m] > 0) by += Math.max(0, 1 - Math.hypot((sx[m] - sx[n]) * aspect, sy[m] - sy[n]) / (.6 * (sr[m] + sr[n]) + 1e-4)) * Math.min(1, sv[m] / (sv[n] + 1e-4));
        const d = Math.max(1, Math.hypot(s.x - camera.position.x, s.z - camera.position.z)), part = Math.min(1, s.w * P[0] / d) * Math.min(1, s.h * P[5] / d), fit = area + part > budget ? Math.sqrt(Math.max(0, budget - area) / part) : 1; area += part * fit * fit;
        const v = s.k * strength / (1 + by), o = n * 3; at.array[o] = s.x; at.array[o + 1] = s.y; at.array[o + 2] = s.z;
        col.array[o] = s.r * v; col.array[o + 1] = s.g * v; col.array[o + 2] = s.b * v;
        shape.array[n * 4] = s.w * fit; shape.array[n * 4 + 1] = s.h * fit; shape.array[n * 4 + 2] = s.pull; shape.array[n * 4 + 3] = s.core ? s.h : s.base;
      }
      g.instanceCount = j; at.needsUpdate = col.needsUpdate = shape.needsUpdate = true;
    },
  };
}
