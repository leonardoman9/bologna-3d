import * as THREE from 'three';
import { surf, POND } from './weather-surface.js';
import { prewarmLater } from './prewarm.js';
// The long reflections of lamps and headlights on the wet road. The image of a lamp on wet stone sits where the mirror
// would put it and is drawn out towards the eye: it is painted as a strip lying on the ground, one for each lamp, all
// in one draw call. No mirror and no new light: it reads the street lamps (layers/effects.js), the moving lights
// (lib/near-lights.js) and the lit signs (ctx.lights) that are already there. A lamp behind a house casts none.
const MAX = 96, CAPS = [12, 32, 96], REACH = 70, SEG = 8;

export function wetStreaks(ctx) {
  const { scene, camera, geo } = ctx;
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) pos.push(-1, i / SEG, 0, 1, i / SEG, 0);
  for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  at.setUsage(THREE.DynamicDrawUsage); col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.setAttribute('col', col); g.instanceCount = 0;
  const u = { uEye: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector2(1e4, 2e4) }, wxRoof: { value: surf.tex }, wxNoise: { value: surf.noise }, wxA: { value: surf.a }, wxB: { value: surf.b }, wxC: { value: surf.c } };
  const material = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, defines: { ON_DECK: 1 },      // it lies on the road of a bridge too
    vertexShader: `#include <common>
uniform vec3 uEye; attribute vec4 at, col; varying vec2 vP; varying vec3 vC; varying vec4 vS; varying float vPosX;
void main(){
  vec2 d = at.xz - uEye.xz; float D = length(d); vec2 dir = d/max(D, .01);
  float hc = max(uEye.y, .3), hl = max(at.y - col.w, .3), dm = D*hc/(hc + hl);      // where the mirror would show the lamp
  float a = .5*dm, b = max(a + .05, min(D - .3, 4.*dm)), s = mix(a, b, position.y);
  float w = (.07 + .009*D)*(.55 + .45*s/max(dm, .1));
  vec2 p = uEye.xz + dir*s + vec2(-dir.y, dir.x)*position.x*w;
  vec3 transformed = vec3(p.x, .03, p.y);      // heights are over the road: the bridge lifts it by itself
  if (at.w <= 0. || D < .8) transformed = vec3(0., -900., 0.);
  vP = p; vC = col.rgb*at.w; vS = vec4(s, dm, a, b); vPosX = position.x;
  #include <project_vertex>
}`,
    fragmentShader: `#include <common>
uniform vec3 uEye; uniform vec2 uFog; uniform sampler2D wxRoof, wxNoise; uniform vec4 wxA, wxB, wxC; varying vec2 vP; varying vec3 vC; varying vec4 vS; varying float vPosX;
${POND}
void main(){
  float s = vS.x, dm = vS.y, x = vPosX*vPosX;
  float along = s < dm ? smoothstep(vS.z, dm, s) : pow(clamp(1. - (s - dm)/max(vS.w - dm, .05), 0., 1.), 1.35);
  float a = (1. - x)*(1. - x)*along; if (a <= .002) discard;
  vec2 uv = (vP - wxA.xy)*wxA.z, rf = max(abs(uv.x-.5), abs(uv.y-.5)) < .5 ? textureLod(wxRoof, uv, 0.).rg : vec2(0.);
  float open = 1. - rf.g*clamp((rf.r*127.5/max(rf.g, .004) - .8)*2., 0., 1.);
  float dist = distance(vP, uEye.xz), sinT = uEye.y/sqrt(uEye.y*uEye.y + dist*dist), F = .1 + .9*pow(1. - clamp(sinT, 0., 1.), 3.5);
  // the joints and the grain of the stone break the streak along its length; in a puddle it is steadier but still trembling and soft, never a
  // white shape with the puddle's ragged outline
  wxPix = dist*.6;
  float pud = smoothstep(.585, .72, wxMark(wxLow(vP), vP, wxB.y))*smoothstep(0., .2, wxB.y)*step(.5, wxC.w);
  float ripple = wxT(vP*vec2(1.9, 1.9), .19).g*.6 + wxT(vP + vec2(3.1, 8.7), .53).g*.4;
  float broken = wxC.w < .5 ? .9 : mix(smoothstep(.2, .8, ripple)*1.5 + .12, .45 + .6*ripple, pud);      // on the lowest setting the streak is plain
  float fade = 1. - smoothstep(uFog.x, uFog.y, dist);
  gl_FragColor = vec4(min(vC, vec3(1.)), clamp(a*F*broken*open*wxB.x*(1. - smoothstep(0., .3, wxB.z))*fade, 0., 1. - .5*pud));
  #include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; scene.add(mesh);
  prewarmLater(ctx, mesh, 2600);

  // ---- the street lamps around: the nearest first, filled by layers/effects.js as it looks round
  const id = new Int32Array(MAX), lamp = new Float32Array(MAX * 8), far = new Float32Array(MAX);      // x, y, z, strength, r, g, b, base
  let count = 0, n = 0, cursor = 0;
  const seen = new Map(), moving = new Array(48).fill(null), md = new Float32Array(48 * 8), mf = new Float32Array(48); let movers = 0;
  function begin() { count = 0; }
  function add(key, x, y, z, k, r, gr, b, base, d2) {
    if (d2 > REACH * REACH || count === MAX && d2 >= far[MAX - 1]) return;
    let i = Math.min(count, MAX - 1); for (; i > 0 && far[i - 1] > d2; i--) { far[i] = far[i - 1]; id[i] = id[i - 1]; lamp.copyWithin(i * 8, i * 8 - 8, i * 8); }
    far[i] = d2; id[i] = key; const o = i * 8; lamp[o] = x; lamp[o + 1] = y; lamp[o + 2] = z; lamp[o + 3] = k; lamp[o + 4] = r; lamp[o + 5] = gr; lamp[o + 6] = b; lamp[o + 7] = base;
    if (count < MAX) count++;
  }
  // is the lamp in sight? the straight line from the eye to it against the walls of the houses
  function sees(x, y, z) {
    const ex = camera.position.x, ez = camera.position.z, ey = camera.position.y, dx = x - ex, dz = z - ez, D = Math.hypot(dx, dz); if (D < 1) return true;
    const end = 1 - Math.min(.5, .9 / D), walls = geo.walls._near(ex + dx / 2, ez + dz / 2, D / 2);
    for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (w.off || w.kind === 1) continue;
      const ax = w.a[0] - ex, az = w.a[1] - ez, bx = w.b[0] - w.a[0], bz = w.b[1] - w.a[1], den = dx * bz - dz * bx; if (Math.abs(den) < 1e-6) continue;
      const t = (ax * bz - az * bx) / den, s = (ax * dz - az * dx) / den; if (t <= 0 || t >= end || s < 0 || s > 1) continue;
      const h = ey + (y - ey) * t; if (h >= (w.y0 ?? -1.5) && h <= (w.y1 ?? 1e9)) return false; }
    return true;
  }
  function move(o, x, y, z, k, r, gr, b) {      // a light that moves with something: a headlamp, a brake, a fire, a sign
    const c = camera.position, d = Math.hypot(x - c.x, z - c.z); if (d > REACH || movers >= moving.length || !(k > .02)) return;
    const i = movers++, j = i * 8; moving[i] = o; md[j] = x; md[j + 1] = y; md[j + 2] = z; md[j + 3] = k * (1 - Math.max(0, d - 55) / 15); md[j + 4] = r; md[j + 5] = gr; md[j + 6] = b; md[j + 7] = geo.roadFloor?.(x, z) || 0; mf[i] = d;
  }
  function gather(on) {
    movers = 0; const c = camera.position, lit = ctx.near?.lit;
    if (lit) for (let i = 0; i < lit.length; i++) { const h = lit[i]; let k = Math.min(1.3, Math.sqrt(h.power * h.want * h.k) * .28);
      if (h.kind) { const dx = c.x - h.x, dz = c.z - h.z, facing = (-Math.sin(h.yaw) * dx - Math.cos(h.yaw) * dz) / (Math.hypot(dx, dz) || 1); k *= THREE.MathUtils.smoothstep(facing, .15, .6); }      // a beam is seen in the road only from in front
      move(h, h.x, h.y, h.z, k, h.r, h.g, h.b); }
    const list = ctx.lights?.list;
    if (list) for (let i = 0; i < list.length; i++) { const h = list[i]; if (h.on && h.glow > 0) move(h, h.x, h.y, h.z, Math.min(.8, .25 + .2 * h.glow) * Math.min(1.2, h.intensity) * (h.night ? on : 1), h.r, h.g, h.b); }
  }
  let shown = 0;
  function write(j, x, y, z, k, r, gr, b, base) { const o = j * 4, a = at.array, c = col.array; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = k; c[o] = r; c[o + 1] = gr; c[o + 2] = b; c[o + 3] = base; }
  return {
    mesh, begin, add, sees,
    get count() { return shown; },
    // on: how lit the night is (0..1), dt: seconds
    update(dt, on) {
      mesh.visible = surf.b[0] > .05 && on > .02 && !ctx.indoor && !ctx.deep && ctx.mode === 'walk';
      if (!mesh.visible) { shown = 0; return; }
      const cap = CAPS[ctx.gfx?.values.wet ?? ctx.quality ?? 2] ?? MAX, step = Math.min(1, dt / .3);
      u.uEye.value.copy(camera.position); u.uEye.value.y -= geo.roadFloor?.(camera.position.x, camera.position.z) || 0; const fog = scene.fog; if (fog) u.uFog.value.set(fog.near, fog.far);
      gather(on);
      const total = count + movers; let checks = 2;
      // two lines of sight a frame, in turn; one never looked at is looked at before its turn
      for (let pass = 0; pass < 2 && checks > 0; pass++) for (let q = 0; q < total && checks > 0; q++) {
        const i = pass ? (cursor + q) % total : q, isLamp = i < count, data = isLamp ? lamp : md, o = (isLamp ? i : i - count) * 8, key = isLamp ? id[i] : moving[i - count];
        let v = seen.get(key); if (!v) seen.set(key, v = { to: -1, now: 0 });
        if (!pass && v.to >= 0) continue;
        v.to = sees(data[o], data[o + 1], data[o + 2]) ? 1 : 0; checks--; if (pass) cursor = i + 1;
      }
      let j = 0;
      for (let i = 0; i < movers && j < cap; i++) { const o = i * 8, v = seen.get(moving[i]); if (!v || v.to < 0) continue; v.now += Math.max(-step, Math.min(step, v.to - v.now)); if (v.now > 0) write(j++, md[o], md[o + 1], md[o + 2], md[o + 3] * v.now, md[o + 4], md[o + 5], md[o + 6], md[o + 7]); }
      for (let i = 0; i < count && j < cap; i++) { const o = i * 8, v = seen.get(id[i]); if (!v || v.to < 0) continue; v.now += Math.max(-step, Math.min(step, v.to - v.now));
        if (v.now > 0) write(j++, lamp[o], lamp[o + 1], lamp[o + 2], lamp[o + 3] * v.now * on * (1 - Math.max(0, Math.sqrt(far[i]) - 55) / 15), lamp[o + 4], lamp[o + 5], lamp[o + 6], lamp[o + 7]); }
      if (seen.size > 600) seen.clear();
      shown = g.instanceCount = j; at.needsUpdate = col.needsUpdate = true;
    },
  };
}
