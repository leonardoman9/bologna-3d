import * as THREE from 'three';
import { field } from './lights.js';
import { surf } from './weather-surface.js';
import { prewarmLater, sameMaterial } from './prewarm.js';
// Rain, snow, splashes, lightning and the drops on a windscreen. All movement is computed on the graphics card:
// each frame only a few uniforms change.
// Quality 0/1/2: caps trimmed at quality 2 too, since the drops past the fade distance are culled below.
const CAP = { rain: [1500, 3400, 6500], snow: [1000, 2400, 3800], splash: [0, 170, 420] };
const COMMON = `uniform vec3 uC, uOff, uBox; uniform sampler2D wxRoof; uniform vec4 wxA; uniform sampler2D lampNear; uniform vec4 lampA; uniform vec4 uVeh, uVehS;
attribute vec4 seed;
float roofAt(vec2 p){ vec2 uv=(p-wxA.xy)*wxA.z; return max(abs(uv.x-.5),abs(uv.y-.5))<.5 ? textureLod(wxRoof, uv, 0.).r*127.5 : 0.; }
// what the map says of the light over a spot, and only for a drop no higher than where that light comes from (the map's
// alpha is the light times its height): a headlamp does not light the rain above the car. The height is that of the
// vertex being placed, so the calls stay as they are.
vec3 lampAtY(vec2 p, float y){ vec2 a=(p-lampA.xy)*lampA.z; if(lampA.w<=0. || max(abs(a.x),abs(a.y))>=.5) return vec3(0.);
  vec4 L=textureLod(lampNear, a+.5, 0.); float w=L.r+L.g+L.b; return w>.001 ? L.rgb*lampA.w*(1.-smoothstep(.3,1.2,y-L.a/w)) : vec3(0.); }
#define lampAt(q) lampAtY(q, transformed.y)
bool inCar(vec3 p){ if(uVehS.z<=0.) return false; vec2 d=p.xz-uVeh.xy; return abs(d.x*uVeh.z - d.y*uVeh.w) < uVehS.x && abs(d.x*uVeh.w + d.y*uVeh.z) < uVehS.y && p.y < uVehS.z; }
`;
function instanced(corners, index, max) {
  const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(max * 4);
  for (let i = 0; i < s.length; i++) s[i] = Math.random();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)); g.setIndex(index); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = 0; return g;
}
const CORNERS = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], QUAD = [0, 1, 2, 0, 2, 3];

export function makeFall(ctx) {
  const { scene } = ctx;
  const shared = { uC: { value: new THREE.Vector3() }, uVeh: { value: new THREE.Vector4() }, uVehS: { value: new THREE.Vector4() }, uLight: { value: new THREE.Color() },
    wxRoof: { value: surf.tex }, wxA: { value: surf.a }, lampNear: { value: field.near.texture }, lampA: { value: field.a } };
  const make = (geo, box, vertex, fragment, extra = {}) => {
    const u = { ...shared, uOff: { value: new THREE.Vector3() }, uBox: { value: box }, uA: { value: 0 }, uWind: { value: new THREE.Vector3() }, uT: { value: 0 }, ...extra };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `#include <common>\n${COMMON}uniform float uA, uT; uniform vec3 uWind; uniform vec3 uLight; varying vec2 vU; varying vec4 vC;\n${vertex}`,
      fragmentShader: `#include <common>\nvarying vec2 vU; varying vec4 vC;\n${fragment}\n#include <colorspace_fragment>\n}` }));
    m.frustumCulled = false; m.renderOrder = 20; m.visible = false; scene.add(m); return m;
  };
  const rain = make(instanced(CORNERS, QUAD, CAP.rain[2]), new THREE.Vector3(36, 22, 36), `
void main(){
  vec3 p = uC + mod(seed.xyz*uBox + uOff - uC, uBox) - uBox*.5;
  vec3 dir = normalize(vec3(uWind.x, -(8.5+seed.w*2.), uWind.z));
  vec3 cam = vec3(cameraPosition.x, uC.y, cameraPosition.z); float dist = length(p.xz-cam.xz), nearD = dist + abs(p.y - uC.y) * .3;
  // drops outside the visible band have alpha 0: take them out before the roof lookup and the rasteriser
  bool hide = p.y < 0. || nearD < 1.3 || dist > 18. || p.y < roofAt(p.xz) || inCar(p);
  float len = (.42 + seed.w*.28)*(.85 + length(uWind.xz)*.06); vec3 transformed = p - dir*position.y*len;
  vec3 side = normalize(cross(dir, vec3(p.x-cam.x, 0., p.z-cam.z) + vec3(1e-4)));
  transformed += side*position.x*max(.007, dist*.0009)*mix(.55, 1., smoothstep(1.5, 4., dist));      // fine and faint right in front of the eye
  if (hide) transformed = vec3(0., -500., 0.);
  vU = vec2(position.x, position.y);
  // a drop shines when the light is behind it: the lamps looked up a little further along the line of sight
  vC = vec4(uLight + lampAt(p.xz + normalize(p.xz - cameraPosition.xz + 1e-4)*4.)*.6, uA*smoothstep(1.3, 3.8, nearD)*mix(.65, 1., smoothstep(2., 4., dist))*(1.-smoothstep(14., 18., dist)));
  #include <project_vertex>
}`, `void main(){ gl_FragColor = vec4(vC.rgb, vC.a*(1.-abs(vU.x))*(1.-vU.y*.8));`);
  // three kinds of flake: many small far ones, some medium, a few big soft ones close to the eye
  const snow = make(instanced([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], QUAD, CAP.snow[2]), new THREE.Vector3(34, 18, 34), `
varying float vS;
void main(){
  float big = step(.95, seed.w), mid = step(.7, seed.w), rnd = fract(seed.w*37.);
  vec3 box = mix(uBox, vec3(10., 6., 10.), big), mid_ = mix(uC, cameraPosition, big);
  vec3 p = mid_ + mod(seed.xyz*box + uOff*mix(mix(.75, 1.05, mid), 1.35, big) - mid_, box) - box*.5;      // the nearer and bigger, the faster it falls
  float sway = mix(.35, .15, big);
  p.x += sin(uT*(.6+rnd) + seed.x*40.)*sway; p.z += cos(uT*(.5+seed.y) + seed.z*40.)*sway;
  float dist = length(p.xz-cameraPosition.xz), nearD = dist + abs(p.y - uC.y) * .3, eye = distance(p, cameraPosition);
  bool hide = p.y < 0. || dist > 17. || (big > .5 ? eye < .9 : nearD < 1.) || p.y < roofAt(p.xz) || inCar(p);
  vec3 toCam = normalize(cameraPosition - p), sx = normalize(cross(vec3(0,1,0), toCam)), sy = cross(toCam, sx);
  float r = big > .5 ? .026 + rnd*.009 : max(mix(.011, .019, mid) + rnd*.007, dist*.0012);
  vec3 transformed = p + (sx*position.x + sy*position.y)*r;
  if (hide) transformed = vec3(0., -500., 0.);
  vU = position.xy; vS = big;
  float a = big > .5 ? .35*smoothstep(.9, 2., eye)*(1.-smoothstep(3.5, 5., dist)) : uA*smoothstep(1., 3.2, nearD)*(1.-smoothstep(13., 17., dist));
  vC = vec4(uLight + lampAt(p.xz)*1.4, a);      // under a lamp the flakes fall lit
  #include <project_vertex>
}`, `varying float vS; void main(){ float d = length(vU); gl_FragColor = vec4(vC.rgb, vC.a*(1. - smoothstep(mix(.45, .05, vS), 1., d)));`);
  const splash = make(instanced([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], QUAD, CAP.splash[2]), new THREE.Vector3(26, 1, 26), `
void main(){
  float t = uT*(2.6+seed.w) + seed.z*10., cyc = floor(t), age = fract(t);
  vec2 q = fract(seed.xy + cyc*vec2(.754877,.569840))*uBox.xz;
  vec2 xz = uC.xz + mod(q - uC.xz, uBox.xz) - uBox.xz*.5;
  float r = .015 + age*.05, dist = length(xz - uC.xz);
  vec3 transformed = vec3(xz.x + position.x*r, .035, xz.y + position.z*r);
  if (dist > 9. || roofAt(xz) > .5 || inCar(transformed)) transformed = vec3(0., -500., 0.);
  vU = position.xz; vC = vec4(uLight*1.15 + lampAt(xz)*.5, uA*(1.-age)*(1.-smoothstep(5.5, 9., dist)));
  #include <project_vertex>
}`, `void main(){ float r = length(vU); float a = smoothstep(.55,.75,r)*(1.-smoothstep(.85,1.,r)) + (1.-smoothstep(0.,.3,r))*.6; gl_FragColor = vec4(vC.rgb, vC.a*a*step(.02, a));`);

  // ---- a bolt of lightning: a jagged ribbon rebuilt in place at each strike
  const N = 28, pos = new Float32Array(N * 2 * 3), idx = []; for (let i = 0; i < N - 1; i++) idx.push(i*2, i*2+1, i*2+3, i*2, i*2+3, i*2+2);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setIndex(idx);
  const bolt = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 4), fog: false, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
  function strike(x, z, cx, cz) {
    let px = x, pz = z; const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, w = Math.max(1, l * .0022);
    for (let i = 0; i < N; i++) { const y = 650 * (1 - i / (N - 1)); if (i) { const j = (Math.random() - .5) * 46; px += sx * j; pz += sz * j; }
      const k = w * (1 - .6 * i / N); pos.set([px - sx * k, y, pz - sz * k, px + sx * k, y, pz + sz * k], i * 6); }
    bg.attributes.position.needsUpdate = true;
  }

  // ---- drops on the windscreen, seen from the driver's seat, and the wiper that clears them
  const glassU = { uT: { value: 0 }, uA: { value: 0 }, uAsp: { value: 1 }, uWipe: { value: 1 }, uLight: shared.uLight };
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const glass = new THREE.Mesh(gg, new THREE.ShaderMaterial({ uniforms: glassU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform float uT,uA,uAsp,uWipe; uniform vec3 uLight; varying vec2 v;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ if (v.y < -.34) { gl_FragColor = vec4(0.); return; } vec2 p = vec2(v.x*uAsp, v.y);      // below the dashboard: nothing reaches the glass
  // the wiper sweeps back and forth from the bottom; what it passed a moment ago is nearly dry
  vec2 w = p - vec2(-.25*uAsp, -1.15); float ang = atan(w.y, w.x), r = length(w), span = 1.9;
  float ph = fract(uT*.55), pos = .55 + span*(1.-abs(ph*2.-1.));
  float a01 = clamp((ang-.55)/span, 0., 1.), since = min(fract(ph - .5*a01), fract(ph - 1. + .5*a01));   // time since the blade last passed here
  float reach = step(r, 1.75)*step(.35, r)*step(.55, ang)*step(ang, .55+span)*uWipe;
  float dry = mix(1., clamp(since*2.4, 0., 1.), reach);
  float alpha = 0.; vec3 col = vec3(0.);
  for (int i = 0; i < 2; i++) { float s = i==0 ? 11. : 23.; vec2 q = p*s + float(i)*7.3, id = floor(q); float n = h(id);
    vec2 d = fract(q) - .5 - (vec2(h(id+3.), h(id+9.))-.5)*.55; d.y *= .85; float life = fract(uT*(.12+n*.2) + n*9.), rad = .1 + .2*h(id+5.);
    float m = (1.-smoothstep(rad*.7, rad, length(d)))*step(h(id+1.), uA*.45)*smoothstep(0., .08, life)*(1.-smoothstep(.8, 1., life));
    float lit = smoothstep(rad*.1, rad, -d.y + d.x*.3);
    col += mix(vec3(.05,.07,.09), uLight*1.5 + .12, lit)*m; alpha += m*(.3 + .45*lit); }
  alpha *= dry;
  float arm = (1.-smoothstep(.006, .012, abs(ang-pos)*r))*step(r, 1.75)*uWipe;
  if (arm > 0.) { col = vec3(.02); alpha = .85*arm; } else col /= max(alpha, .001);
  alpha *= smoothstep(-.34, -.18, v.y);                     // the glass ends at the dashboard
  gl_FragColor = vec4(min(col, vec3(1.)), clamp(alpha, 0., .85));
  #include <colorspace_fragment>
}` }));
  glass.material.userData.noTerrain = true; glass.frustumCulled = false; glass.renderOrder = 900; glass.visible = false; scene.add(glass);
  // Rain, snow, splashes, lightning and the windscreen are only drawn when the weather turns: make their programs and
  // pipelines ready in the background. A copy with no strength (uA = 0, and no wiper: the glass draws that even with
  // no drops) is what gets drawn under ground, so the real picture never changes for those two frames.
  const silent = (mesh, zeros = ['uA']) => () => {
    const u = mesh.material.uniforms; if (!u || !mesh.material.isShaderMaterial) return mesh;
    const m = sameMaterial(mesh.material); m.uniforms = { ...u };
    for (const k of zeros) m.uniforms[k] = { ...(u[k] || {}), value: 0 };
    return new THREE.Mesh(mesh.geometry, m);
  };
  prewarmLater(ctx, silent(rain), 4300);
  prewarmLater(ctx, silent(snow), 4600);
  prewarmLater(ctx, silent(splash), 4900);
  prewarmLater(ctx, silent(glass, ['uA', 'uWipe']), 5200);
  prewarmLater(ctx, () => bolt, 5500);
  return { rain, snow, splash, bolt, strike, glass, glassU, shared, CAP };
}
