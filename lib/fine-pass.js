// Post pass (setting «Occlusione ambientale e glow», on in Alta and Elevata): the city is drawn into a target of its
// own, then onto the screen with contact shadows (ambient occlusion from the depth, at half size), a glow round what
// is very bright and a firmer colour.
// The target is marked like a headset's: materials then tone-map and encode into it exactly as onto the screen,
// so no shader changes and nothing is compiled twice.
import * as THREE from 'three';
import { grade, GRADE } from './grade.js';
import { upscaler } from './upscale.js';

const AO_AMOUNT = 1;
const VERT = 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// Depth is read texel by texel (texelFetch) and turned back into metres with the camera's own numbers: sampling between
// texels of the full image from a half-size one is what drew stripes on floors and walls.
const DEPTH = `uniform highp sampler2D depth; uniform vec4 proj;      // 1/P00, 1/P11, P22, P23
ivec2 lim; 
float dist(ivec2 t){ return proj.w / (texelFetch(depth, clamp(t, ivec2(0), lim), 0).r * 2. - 1. + proj.z); }
vec3 at(ivec2 t){ float z = dist(t); vec2 n = (vec2(t) + .5) / vec2(lim + 1) * 2. - 1.; return vec3(n * proj.xy * z, -z); }`;
// aoFar: how far the contact shadows reach, in metres (140, less when a thick fog hides what lies beyond)
const AO = `varying vec2 q; uniform float focal, aoFar; ${DEPTH}
void main(){
  lim = textureSize(depth, 0) - 1; ivec2 t = ivec2(gl_FragCoord.xy) * 2;
  if (texelFetch(depth, t, 0).r >= 1.) { gl_FragColor = vec4(1.); return; }
  vec3 p = at(t);
  if (p.z < -aoFar) { gl_FragColor = vec4(1.); return; }      // nothing to darken out there: no need of the 14 looks around
  // the side of the surface, from the nearer neighbour of each pair: edges do not get a false slope
  vec3 l = p - at(t - ivec2(1, 0)), r = at(t + ivec2(1, 0)) - p, b = p - at(t - ivec2(0, 1)), u = at(t + ivec2(0, 1)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(u.z) ? b : u));
  float z = -p.z, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, near = 0., wide = 0.;
  vec2 size = vec2(lim + 1);
  for (int i = 0; i < 14; i++) {
    bool far = i >= 7; float k = (float(i - (far ? 7 : 0)) + .7) / 7., a = turn + float(i) * 2.399963, R = far ? 2.4 : .45;      // contacts and corners, then the dark under a portico or a car
    float px = clamp(R * focal / z * size.y, 6., .16 * size.y) * k;
    vec3 v = at(t + ivec2(vec2(cos(a), sin(a)) * px)) - p; float len = length(v) + 1e-4;
    float w = max(dot(n, v) / len - .08 - .002 * z / len, 0.) * (1. - smoothstep(R * .7, R * 1.5, len));
    if (far) wide += w; else near += w;
  }
  float o = clamp(1. - near * .34, 0., 1.) * clamp(1. - wide * .22, 0., 1.);
  gl_FragColor = vec4(vec3(mix(max(o, .22), 1., max(smoothstep(60., 140., z), smoothstep(aoFar - 30., aoFar, z)))), 1.);
}`;
const FINAL = `varying vec2 q; uniform sampler2D color, ao; uniform float night, showAO, glow, lens, aoFar; ${DEPTH}
${GRADE}
#ifdef DOF
// Photo mode only: depth of field, focused on what is in the middle of the picture: the nearest thing across a low central
// band (a person a few metres off counts, the paving at one's feet does not). dof: 0..1, how open the lens is
uniform float dof;
// as a real lens: what counts is the difference of 1 / distance, so with the focus far away the background stays sharp and only
// what is close goes soft
float blurAt(float d, float f){ return clamp(abs(1. / max(f, .5) - 1. / max(d, .5)) * 5., 0., 1.); }
vec3 soften(vec2 p, vec3 sharp, float d, float f){
  float R = blurAt(d, f) * dof * .011 * float(lim.y + 1);      // pixels of the circle of confusion
  if (R < .75) return sharp;
  vec2 size = vec2(lim + 1); float lod = log2(max(1., R * .35)), w = 1.;
  vec3 sum = textureLod(color, p, lod).rgb;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + .5) / 16.) * R; vec2 q = p + vec2(cos(a), sin(a)) * r / size; float near = dist(ivec2(q * size));
    float k = near < d * .85 ? blurAt(near, f) * .5 : 1.;      // what stands in front and is sharp does not bleed onto what is behind
    sum += textureLod(color, q, lod).rgb * k; w += k; }
  return sum / w;
}
#endif
void main(){
  // lens: at speed in a car the picture bows like through a wide lens (barrel); the corners stay where they are
  vec2 m = q - .5, p = .5 + m * (1. + lens * dot(m, m)) / (1. + lens * .5);
  vec4 drawn = texture2D(color, p); vec3 c = drawn.rgb;
  // blur the grain of the occlusion, but not across a step in depth; alpha .5 means no occlusion at all
  // (grass: its blades are not crevices), so those pixels skip the 16 depth and AO taps
  lim = textureSize(depth, 0) - 1; ivec2 t = lens > 0. ? ivec2(p * vec2(lim + 1)) : ivec2(gl_FragCoord.xy), h = t / 2; float o = 1.;
  float d = drawn.a > .5 ? dist(t) : 1e9;
  if (d < aoFar + 5.) { float sum = 0., w = 0.;      // beyond the reach of the shadows the 16 taps of the blur would give 1
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { ivec2 u = h + ivec2(x, y) + (t - h * 2);
      float k = 1. / (.02 + abs(dist(u * 2) - d) / (.02 * d + .05)); sum += texelFetch(ao, clamp(u, ivec2(0), textureSize(ao, 0) - 1), 0).r * k; w += k; }
    o = mix(sum / w, 1., (1. - drawn.a) * 2.); }
#ifdef DOF
  float z = dist(t), f = 200.;
  for (int i = 0; i < 7; i++) for (int j = 0; j < 3; j++) f = min(f, dist(ivec2(vec2(.35 + .05 * float(i), .43 + .035 * float(j)) * vec2(lim + 1))));
  c = soften(p, c, z, f); o = mix(o, 1., min(1., blurAt(z, f) * dof * 4.));
#endif
  float L = dot(c, vec3(.3, .59, .11));
  if (showAO > .5) { gl_FragColor = vec4(vec3(o), 1.); return; }
  c *= mix(vec3(o), vec3(1.), smoothstep(.8, 1.05, L)) * mix(vec3(.94, .97, 1.04), vec3(1.), o);      // what shines is not darkened; shade stays a little blue
  vec3 halo = max(textureLod(color, p, 3.).rgb - .72, 0.) + max(textureLod(color, p, 4.5).rgb - .68, 0.) + max(textureLod(color, p, 6.).rgb - .62, 0.);
  if (cine > .5) {
    // in rain, fog and snow (soft > 0): the halo starts gently, and what is all white (windows, signs) keeps a little shape
    vec3 over = max(c - .85, 0.);
    c = bologna(c - soft * (over - over / (1. + over / .15)) + mix(halo, halo * halo / (halo + .06), soft) * glow, q);
  } else {
    c += halo * mix(.22, .5, night);
    c = mix(c, c * c * (3. - 2. * c), .28);                                    // contrast
    L = dot(c, vec3(.3, .59, .11));
    c = mix(vec3(L), c, 1.08) * mix(vec3(.97, .99, 1.04), vec3(1.035, 1., .96), smoothstep(.15, .75, L));      // cool shade, warm light
    c *= 1. - .16 * smoothstep(.45, .95, length(q - .5));
  }
  gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;

export function finePass(ctx) {
  const { renderer, scene, camera } = ctx, size = new THREE.Vector2();
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const look = grade(ctx);
  const ao = pass(AO, { depth: { value: null }, proj: { value: new THREE.Vector4() }, focal: { value: 1 }, aoFar: { value: 140 } });
  const out = pass(FINAL, { color: { value: null }, ao: { value: null }, depth: { value: null }, proj: ao.uniforms.proj, aoFar: ao.uniforms.aoFar, night: ctx.uniforms.uNight, showAO: { value: 0 }, lens: { value: 0 }, ...look.uniforms });
  ctx.showAO = v => { out.uniforms.showAO.value = v ? 1 : 0; };      // to look at the occlusion alone
  ao.userData.noTerrain = out.userData.noTerrain = true;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.Camera(); quad.frustumCulled = false; flat.add(quad);
  let full = null, half = null, shot = null;      // shot: the same pass with depth of field, made the first time a photo asks for it
  const up = upscaler(renderer), show = m => { quad.material = m; renderer.render(flat, eye); };
  const free = () => { full?.depthTexture.dispose(); full?.dispose(); half?.dispose(); full = half = null; up.free(); };
  let samples = 2;      // two samples are enough on a dense screen and cost a good deal less than four
  const make = (w, h) => {
    free();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); depthTexture.format = THREE.DepthStencilFormat;
    full = new THREE.WebGLRenderTarget(w, h, { samples, stencilBuffer: true, depthTexture, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    full.isXRRenderTarget = true; full.texture.colorSpace = THREE.SRGBColorSpace; full.texture.internalFormat = 'RGBA8';      // or the multisampled buffer and its copy differ
    half = new THREE.WebGLRenderTarget((w + 1) >> 1, (h + 1) >> 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    ao.uniforms.depth.value = out.uniforms.depth.value = depthTexture; out.uniforms.color.value = full.texture; out.uniforms.ao.value = half.texture;
  };
  const draw = () => {
    renderer.getDrawingBufferSize(size); const s = ctx.upscale || 1, w = Math.round(size.x * s), h = Math.round(size.y * s);      // below 1: drawn smaller, then enlarged (lib/upscale.js)
    if (!full || full.width !== w || full.height !== h || samples !== (ctx.msaa ?? 2)) { samples = ctx.msaa ?? 2; make(w, h); }
    renderer.setRenderTarget(full); renderer.render(scene, camera);
    const P = camera.projectionMatrix.elements; ao.uniforms.proj.value.set(1 / P[0], 1 / P[5], P[10], P[14]); ao.uniforms.focal.value = P[5] * .5;
    ao.uniforms.aoFar.value = Math.min(140, (scene.fog?.far ?? 1e4) * 1.1);
    // Every pass below is one full-screen quad drawn without depth test: it overwrites every pixel, so clearing is wasted bandwidth.
    const ac = renderer.autoClear; renderer.autoClear = false;
    try {
      if (AO_AMOUNT && !ctx.noAO) { quad.material = ao; renderer.setRenderTarget(half); renderer.render(flat, eye); }
      look.uniforms.cine.value = ctx.cinematic ? 1 : 0; if (ctx.cinematic) look.update();
      out.uniforms.lens.value = ctx.lens || 0; ctx.lens = 0;      // asked for again every frame by whoever drives (lib/driving.js)
      const dof = ctx.photo?.open ? ctx.photoDof || 0 : 0;
      if (dof > 0 && !shot) { shot = pass('#define DOF\n' + FINAL, { ...out.uniforms, dof: { value: 0 } }); shot.userData.noTerrain = true; }
      if (dof > 0) shot.uniforms.dof.value = dof;
      quad.material = dof > 0 ? shot : out; renderer.setRenderTarget(s < 1 ? up.input(w, h) : null); renderer.render(flat, eye);
      if (s < 1) up.present(show, size.x, size.y);
    } finally { renderer.autoClear = ac; }
  };
  ctx.sceneTarget = () => ctx.fine ? full : null;      // where the city is drawn: a shader made in advance must be made for it
  return { draw, free };
}
