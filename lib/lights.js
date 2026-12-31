import * as THREE from 'three';
import { planTex } from './near-lights.js';
import { patchRooms } from './rooms.js';
// The light field: every lamp in the city lights the ground and the walls for the price of two texture reads.
// Lamps are painted from above into a map (rgb = light reaching the ground, a = that light times the lamp height).
// Every lit material looks itself up in the map; a wall also uses the height, so it is bright beside the lamp
// and fades towards the roof. A sharp map follows the player and a coarse one covers the whole city.
// The code is added to three's shared shader chunks, so facades, ground, cars and people all get it without
// knowing about it. That only works if patch() runs before the first material is compiled (sky.js calls it).
const NEAR = 1024;
export const field = {
  a: new Float32Array([0, 0, 1 / 640, 0]),            // near map: centre x, z, 1 / size, strength (0 = day, skip everything)
  b: new Float32Array([-750, 750, 1 / 16500, 0]),     // far map, whole municipality; w = flood light strength
  flood: new Float32Array(32),                        // 8 flood-lit monuments, in two groups of: 4 x, 4 z, 4 1/radius², 4 fall-off per metre of height
  stat: null, near: null, far: null, ready: false,
};
const target = n => { const t = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  // Materials copy their uniforms when they are created. These textures must stay one shared object, so "clone" returns
  // the original; three refuses to copy textures flagged as render targets, and the flag has no other use here.
  t.texture.isRenderTargetTexture = false; t.texture.clone = () => t.texture; return t; };

export function patch() {
  if (field.near) return; field.near = target(NEAR); field.stat = target(NEAR); field.far = target(2048);
  const C = THREE.ShaderChunk;
  // Height above the local ground, taken before the terrain layer lifts the vertex: lamp heights are measured from there
  C.shadowmap_pars_vertex = 'varying float vLampY;\n' + C.shadowmap_pars_vertex;
  C.shadowmap_vertex += `
{ vec4 lampV = vec4(transformed, 1.);
#ifdef USE_BATCHING
  lampV = batchingMatrix*lampV;
#endif
#ifdef USE_INSTANCING
  lampV = instanceMatrix*lampV;
#endif
  vLampY = (modelMatrix*lampV).y; }`;
  C.lights_pars_begin = `varying float vLampY; uniform sampler2D lampNear, lampFar; uniform vec4 lampA, lampB, lampF[8];
vec3 lampLight(vec3 p, vec3 n){
  vec2 q = p.xz + n.xz*1.1, a = (q-lampA.xy)*lampA.z;      // a wall looks at the spot in front of it, not inside the building
  float e = smoothstep(.5,.45,max(abs(a.x),abs(a.y)));
  vec4 L = e > 0. ? textureLod(lampNear, a+.5, 0.) : vec4(0.); if (e < 1.) L = mix(textureLod(lampFar, (q-lampB.xy)*lampB.z+.5, 0.), L, e);
  float w = L.r+L.g+L.b; vec3 c = vec3(0.);
  if (w > .001) { float d = p.y - L.a/w; c = L.rgb*(d > 0. ? exp(-d*d*.3) : 1./(1.+d*d*.012))*(n.y > 0. ? mix(.75,1.,n.y) : .75+.45*n.y); }
  if (lampB.w > 0.) for (int i = 0; i < 2; i++) {            // monuments, four at a time to keep this nearly free
    vec4 x = p.x-lampF[4*i], z = p.z-lampF[4*i+1], m = smoothstep(vec4(1.), vec4(.45), (x*x+z*z)*lampF[4*i+2]);
    if (dot(m, m) > 0.) c += vec3(1.,.70,.43)*lampB.w*dot(m, .22+.78*exp(-max(p.y-2.,0.)*lampF[4*i+3]))*mix(1., smoothstep(1.5,.5,p.y)*.35, smoothstep(.3,.9,n.y)); }      // what looks up gets little: by degrees, or a hand near a monument is cut in two colours
  return c / (1. + .16*(c.r+c.g+c.b)); }                    // overlapping lamps level off instead of burning out
` + C.lights_pars_begin;
  C.lights_fragment_end += `
if (lampA.w > 0.) { vec3 lampP = cameraPosition - vViewPosition*mat3(viewMatrix), lampN = geometryNormal*mat3(viewMatrix); lampP.y = vLampY;
  reflectedLight.directDiffuse += lampLight(lampP, lampN)*lampA.w*roomLampK*RECIPROCAL_PI*diffuseColor.rgb; }`;
  patchRooms();      // indoors the sun and the open sky give way to the room's own light
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[k].uniforms, {
    lampNear: { value: field.near.texture }, lampFar: { value: field.far.texture }, lampA: { value: field.a }, lampB: { value: field.b }, lampF: { value: field.flood } });
}

// One batch of lamps to paint: at = x, height, z, radius; col = rgb and beam half-width (cosine, 0 = all round); dir = beam direction, then the row of its plan of shadows (lib/near-lights.js; -1 = none)
export class Splats {
  constructor(max) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]), 3)); g.setIndex([0,1,2,0,2,3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.at = mk('at', 4); this.col = mk('col', 4); this.dir = mk('dir', 3); this.max = max; this.n = 0; g.instanceCount = 0;
    this.attrs = [this.at, this.col, this.dir];
    this.r = [this.at, this.col, this.dir].map(() => ({ start: 0, count: 0 }));      // reused every frame, so nothing is allocated
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  push(x, y, z, R, r, g, b, cos = 0, dx = 0, dz = 0, row = -1) { const i = this.n; if (i >= this.max) return; this.n++; const a = this.at.array, c = this.col.array, d = this.dir.array;
    a[4*i] = x; a[4*i+1] = y; a[4*i+2] = z; a[4*i+3] = R; c[4*i] = r; c[4*i+1] = g; c[4*i+2] = b; c[4*i+3] = cos; d[3*i] = dx; d[3*i+1] = dz; d[3*i+2] = row; }
  upload() { this.geo.instanceCount = this.n; if (!this.n) return; const l = this.r, attrs = this.attrs, n = this.n; for (let i = 0; i < 3; i++) { const a = attrs[i], q = l[i]; q.start = 0; q.count = n * a.itemSize; a.updateRanges.length = 0; a.updateRanges.push(q); a.needsUpdate = true; } }
}
const view = { value: new THREE.Vector3() };          // centre x, z, size of the map being painted
const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false };
const material = new THREE.ShaderMaterial({ ...blend, side: THREE.DoubleSide, uniforms: { view, plan: { value: planTex } },
  vertexShader: `uniform vec3 view; attribute vec4 at, col; attribute vec3 dir; varying vec2 p; varying vec4 c; varying vec3 d; varying vec2 hr;
void main(){ p = position.xy*at.w; c = col; d = dir; hr = at.yw; gl_Position = vec4((at.xz+p-view.xy)*2./view.z, 0., 1.); }`,
  fragmentShader: `uniform highp sampler2D plan; varying vec2 p; varying vec4 c; varying vec3 d; varying vec2 hr;
void main(){ float r2 = dot(p,p), h = hr.x, k = 1.-r2/(hr.y*hr.y); if (k <= 0.) discard; float f;
 if (c.a > 0.) { float r = sqrt(r2)+.001, along = dot(p,d.xy), ahead = max(along, 0.), lat = abs(dot(p, vec2(-d.y,d.x)));
  // the edge is soft by metres, not by angle: the map has a texel every 0.6 m, a sharper one shows as squares
  float edge = ahead*sqrt(1.-c.a*c.a)/c.a*.8, soft = .55+.14*ahead;
  // nothing before 1 m ahead of the lamps: not under the car, nor on its own bumper (which looks 1.1 m ahead for its light)
  f = (1.-smoothstep(edge-soft, edge+soft, lat))*smoothstep(1.,5.5,along)*k*k/(1.+r*.05);
  if (d.z > -.5) { float u = clamp((dot(p, vec2(-d.y,d.x))/(max(along,.01)*.9)*.5+.5)*63., 0., 63.), b = min(floor(u), 62.); int y = int(d.z+.5);
   vec2 s = vec2(texelFetch(plan, ivec2(int(b),y), 0).r, texelFetch(plan, ivec2(int(b)+1,y), 0).r); f *= dot(1.-smoothstep(s+.2, s+1., vec2(r)), vec2(1.-u+b, u-b)); } }   // beam: starts just ahead of the car
 else { float q = max(h, 1.6)*1.3, s = q*q/(r2+q*q); f = s*sqrt(s)*k*k; }
 vec3 o = c.rgb*f; gl_FragColor = vec4(o, (o.r+o.g+o.b)*h); }` });
// Copies the still lamps under the moving lights
const copy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3)), new THREE.ShaderMaterial({ ...blend, blending: THREE.NoBlending, uniforms: { t: { value: null } },
  vertexShader: 'varying vec2 v; void main(){ v = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = texture2D(t, v); }' }));
copy.frustumCulled = false; material.userData.noTerrain = copy.material.userData.noTerrain = true; const copyScene = new THREE.Scene(); copyScene.add(copy);
// Only the ground under last frame's moving lights differs from the still lamps, so only those squares are copied back
let dirty = null, stale = true;
function restorer(max) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]), 3)); g.setIndex([0,1,2,0,2,3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ ...blend, blending: THREE.NoBlending, side: THREE.DoubleSide, uniforms: { view, t: copy.material.uniforms.t },
    vertexShader: 'uniform vec3 view; attribute vec4 at; void main(){ vec2 p = position.xy*at.w; gl_Position = vec4((at.xz+p-view.xy)*2./view.z, 0., 1.); }',
    fragmentShader: 'uniform sampler2D t; void main(){ gl_FragColor = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }' });
  m.userData.noTerrain = true; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); scene.matrixWorldAutoUpdate = false;
  return { scene, geo: g, at, n: 0, range: { start: 0, count: 0 } };
}
function remember(moving) {
  const n = dirty.n = dirty.geo.instanceCount = moving.n; if (!n) return;
  const a = moving.at.array, b = dirty.at.array; for (let i = 0; i < n * 4; i++) b[i] = a[i];
  const q = dirty.range; q.count = n * 4; dirty.at.updateRanges.length = 0; dirty.at.updateRanges.push(q); dirty.at.needsUpdate = true;
}
const cam = new THREE.Camera(), old = new THREE.Color();
function paint(renderer, rt, list, clear, x, z, size) {
  view.value.set(x, z, size); const t = renderer.getRenderTarget(), auto = renderer.autoClear, al = renderer.getClearAlpha(); renderer.getClearColor(old);
  renderer.autoClear = false; renderer.setRenderTarget(rt); if (clear) { renderer.setClearColor(0, 0); renderer.clear(true, false, false); }
  for (const s of list) if (s.isScene || s.n) renderer.render(s.isScene ? s : s.scene, cam);
  renderer.setRenderTarget(t); renderer.autoClear = auto; renderer.setClearColor(old, al);
}
export const paintFar = (renderer, list) => paint(renderer, field.far, list, true, field.b[0], field.b[1], 1 / field.b[2]);
export const paintStill = (renderer, list, x, z, size) => { paint(renderer, field.stat, list, true, x, z, size); stale = true; field.a[0] = x; field.a[1] = z; field.a[2] = 1 / size; };
const list = [null, null];
export const paintNear = (renderer, moving) => {
  copy.material.uniforms.t.value = field.stat.texture; dirty ||= restorer(moving.max);
  list[0] = stale ? copyScene : dirty; list[1] = moving; stale = false;
  paint(renderer, field.near, list, false, field.a[0], field.a[1], 1 / field.a[2]); remember(moving);
};

// The lights of the layers (layers/effects.js draws them): made before any layer, so none registers in vain
export function lightList(ctx) {
  if (ctx.lights) return ctx.lights; const list = [], tint = new THREE.Color();
  return ctx.lights = { left: false, add(o) {
    tint.set(o.color ?? '#ffc48a'); const h = { x: o.x, y: o.y ?? 1, z: o.z, intensity: o.intensity ?? 1, radius: o.radius ?? 10, night: o.night ?? true, yaw: o.yaw ?? 0, spread: o.spread ?? 0, glow: o.glow ?? 0, on: o.on ?? true, r: tint.r, g: tint.g, b: tint.b, i: list.length, sum: NaN, quiet: 0, painted: false,
      setColor(c) { tint.set(c); h.r = tint.r; h.g = tint.g; h.b = tint.b; },
      remove() { if (h.i < 0) return; if (h.painted) ctx.lights.left = true; const last = list.pop(); if (last !== h) { list[h.i] = last; last.i = h.i; } h.i = -1; } };
    list.push(h); return h; }, list };
}
