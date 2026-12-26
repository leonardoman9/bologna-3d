// «Nitida veloce»: the city is drawn at 70% of the screen's size and brought up to it by AMD FidelityFX Super Resolution 1
// (MIT, vendor/fsr1-LICENSE): EASU follows the edges while enlarging, RCAS then gives back the sharpness. A GLSL port of
// FsrEasuF and FsrRcasF of ffx_fsr1.h, with plain texelFetch in place of textureGather.
import * as THREE from 'three';

const VERT = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
const EASU = `uniform sampler2D map; uniform vec2 ratio;      // drawn size / screen size
ivec2 lim;
vec3 load(ivec2 t){ return texelFetch(map, clamp(t, ivec2(0), lim), 0).rgb; }
float luma(vec3 c){ return c.g + .5*(c.r + c.b); }
void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
  float dx = d - b, lx = clamp(abs(dx) / max(max(abs(d - c), abs(c - b)), 1e-5), 0., 1.);
  float dy = e - a, ly = clamp(abs(dy) / max(max(abs(e - c), abs(c - a)), 1e-5), 0., 1.);
  dir += vec2(dx, dy) * w; len += (lx*lx + ly*ly) * w;
}
void tap(inout vec3 sum, inout float total, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c){
  vec2 v = vec2(off.x*dir.x + off.y*dir.y, off.y*dir.x - off.x*dir.y) * len;
  float d2 = min(dot(v, v), clp), base = .4*d2 - 1., win = lob*d2 - 1.;
  float w = (25./16.*base*base - (25./16. - 1.)) * win*win;
  sum += c*w; total += w;
}
void main(){
  lim = textureSize(map, 0) - 1;
  vec2 pp = gl_FragCoord.xy * ratio - .5; ivec2 F = ivec2(floor(pp)); pp -= floor(pp);
  //    b c
  //  e f g h
  //  i j k l
  //    n o
  vec3 b = load(F + ivec2(0,-1)), c = load(F + ivec2(1,-1));
  vec3 e = load(F + ivec2(-1,0)), f = load(F), g = load(F + ivec2(1,0)), h = load(F + ivec2(2,0));
  vec3 i = load(F + ivec2(-1,1)), j = load(F + ivec2(0,1)), k = load(F + ivec2(1,1)), l = load(F + ivec2(2,1));
  vec3 n = load(F + ivec2(0,2)), o = load(F + ivec2(1,2));
  float bL = luma(b), cL = luma(c), eL = luma(e), fL = luma(f), gL = luma(g), hL = luma(h), iL = luma(i), jL = luma(j), kL = luma(k), lL = luma(l), nL = luma(n), oL = luma(o);
  vec2 dir = vec2(0.); float len = 0.;
  edge(dir, len, (1. - pp.x)*(1. - pp.y), bL, eL, fL, gL, jL);
  edge(dir, len, pp.x*(1. - pp.y), cL, fL, gL, hL, kL);
  edge(dir, len, (1. - pp.x)*pp.y, fL, iL, jL, kL, nL);
  edge(dir, len, pp.x*pp.y, gL, jL, kL, lL, oL);
  float r = dot(dir, dir); dir = r < 1./32768. ? vec2(1., 0.) : dir * inversesqrt(r);
  len *= .5; len *= len;
  float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1. + (stretch - 1.)*len, 1. - .5*len);
  float lob = .5 + ((1./4. - .04) - .5)*len, clp = 1. / lob;
  vec3 lo = min(min(f, g), min(j, k)), hi = max(max(f, g), max(j, k));
  vec3 sum = vec3(0.); float total = 0.;
  tap(sum, total, vec2( 0.,-1.) - pp, dir, len2, lob, clp, b); tap(sum, total, vec2( 1.,-1.) - pp, dir, len2, lob, clp, c);
  tap(sum, total, vec2(-1., 1.) - pp, dir, len2, lob, clp, i); tap(sum, total, vec2( 0., 1.) - pp, dir, len2, lob, clp, j);
  tap(sum, total, vec2( 0., 0.) - pp, dir, len2, lob, clp, f); tap(sum, total, vec2(-1., 0.) - pp, dir, len2, lob, clp, e);
  tap(sum, total, vec2( 1., 1.) - pp, dir, len2, lob, clp, k); tap(sum, total, vec2( 2., 1.) - pp, dir, len2, lob, clp, l);
  tap(sum, total, vec2( 2., 0.) - pp, dir, len2, lob, clp, h); tap(sum, total, vec2( 1., 0.) - pp, dir, len2, lob, clp, g);
  tap(sum, total, vec2( 1., 2.) - pp, dir, len2, lob, clp, o); tap(sum, total, vec2( 0., 2.) - pp, dir, len2, lob, clp, n);
  gl_FragColor = vec4(min(hi, max(lo, sum / total)), 1.);
}`;
const RCAS = `uniform sampler2D map;
ivec2 lim;
vec3 load(ivec2 t){ return texelFetch(map, clamp(t, ivec2(0), lim), 0).rgb; }
void main(){
  lim = textureSize(map, 0) - 1; ivec2 t = ivec2(gl_FragCoord.xy);
  vec3 b = load(t + ivec2(0,-1)), d = load(t + ivec2(-1,0)), e = load(t), f = load(t + ivec2(1,0)), h = load(t + ivec2(0,1));
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn, e) / max(4.*mx, vec3(1e-5)), hitMax = (1. - max(mx, e)) / min(4.*mn - 4., vec3(-1e-5));
  vec3 lobes = max(-hitMin, hitMax);
  float lobe = max(-(.25 - 1./16.), min(max(lobes.r, max(lobes.g, lobes.b)), 0.)) * .87;      // .2 stops under the sharpest
  gl_FragColor = vec4((lobe*(b + d + f + h) + e) / (4.*lobe + 1.), 1.);
}`;

export function upscaler(renderer) {
  const pass = (fragmentShader, uniforms) => { const m = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }); m.userData.noTerrain = true; return m; };
  const easu = pass(EASU, { map: { value: null }, ratio: { value: new THREE.Vector2() } }), rcas = pass(RCAS, { map: { value: null } });
  let low = null, mid = null;
  const target = (w, h) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const free = () => { low?.dispose(); mid?.dispose(); low = mid = null; };
  return {
    free,
    // where the small finished picture goes, before it is enlarged
    input(w, h) { if (!low || low.width !== w || low.height !== h) { low?.dispose(); low = target(w, h); easu.uniforms.map.value = low.texture; } return low; },
    // onto the screen, w × h
    present(draw, w, h) {
      if (!mid || mid.width !== w || mid.height !== h) { mid?.dispose(); mid = target(w, h); rcas.uniforms.map.value = mid.texture; }
      easu.uniforms.ratio.value.set(low.width / w, low.height / h);
      renderer.setRenderTarget(mid); draw(easu);
      renderer.setRenderTarget(null); draw(rcas);
    },
  };
}
