// «Elevata» only: the city is drawn into a target of its own, then onto the screen with contact shadows (ambient
// occlusion from the depth, at half size), a glow round what is very bright and a firmer colour.
// The target is marked like a headset's: materials then tone-map and encode into it exactly as onto the screen,
// so no shader changes and nothing is compiled twice.
import * as THREE from 'three';

const AO_AMOUNT = 0;      // off: it draws stripes on floors and walls, not solved yet (see piani/prompt-grafica.md)
const VERT = 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const AO = `varying vec2 q; uniform sampler2D depth; uniform mat4 inv; uniform vec2 px; uniform float focal;
vec3 at(vec2 u){ u = (floor(u / px) + .5) * px; vec4 p = inv * vec4(u * 2. - 1., texture2D(depth, u).r * 2. - 1., 1.); return p.xyz / p.w; }
void main(){
  float d = texture2D(depth, q).r; if (d >= 1.) { gl_FragColor = vec4(1.); return; }
  vec3 p = at(q);
  // the side of the surface, from the nearer neighbour of each pair: edges do not get a false slope
  vec3 l = p - at(q - vec2(px.x, 0.)), r = at(q + vec2(px.x, 0.)) - p, b = p - at(q - vec2(0., px.y)), t = at(q + vec2(0., px.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float dist = -p.z, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, sum = 0.;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + .5) / 10., a = turn + float(i) * 2.399963, R = i < 5 ? .45 : 1.6;      // corners and contacts, then the wider dark of a portico
    vec2 o = vec2(cos(a), sin(a)) * k * clamp(R * focal / dist, 4. * px.y, .18); o.x *= px.x / px.y;
    vec3 v = at(q + o) - p; float len = length(v) + 1e-4;
    sum += max(dot(n, v) / len - .12, 0.) * (1. - smoothstep(R * .6, R * 1.6, len));
  }
  gl_FragColor = vec4(vec3(mix(clamp(1. - sum * .27, .25, 1.), 1., smoothstep(45., 110., dist))), 1.);
}`;
const FINAL = `varying vec2 q; uniform sampler2D color, ao, depth; uniform vec2 px; uniform float night;
#define AO_AMOUNT 0.
void main(){
  vec3 c = texture2D(color, q).rgb;
  // blur the grain of the occlusion, but not across a step in depth
  float d = texture2D(depth, q).r, sum = 0., w = 0.;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 u = q + (vec2(float(x), float(y)) + .5) * px * 2.;
    float k = 1. / (1e-5 + abs(texture2D(depth, u).r - d) * 2000.); sum += texture2D(ao, u).r * k; w += k; }
  float o = mix(1., sum / w, AO_AMOUNT), L = dot(c, vec3(.3, .59, .11));
  c *= mix(o, 1., smoothstep(.75, 1., L));                                   // what shines is not darkened
  vec3 glow = max(textureLod(color, q, 3.).rgb - .72, 0.) + max(textureLod(color, q, 4.5).rgb - .68, 0.) + max(textureLod(color, q, 6.).rgb - .62, 0.);
  c += glow * mix(.22, .5, night);
  c = mix(c, c * c * (3. - 2. * c), .28);                                    // contrast
  L = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(L), c, 1.08) * mix(vec3(.97, .99, 1.04), vec3(1.035, 1., .96), smoothstep(.15, .75, L));      // cool shade, warm light
  c *= 1. - .16 * smoothstep(.45, .95, length(q - .5));
  gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;

export function finePass(ctx) {
  const { renderer, scene, camera } = ctx, size = new THREE.Vector2();
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const ao = pass(AO, { depth: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, focal: { value: 1 } });
  const out = pass(FINAL, { color: { value: null }, ao: { value: null }, depth: { value: null }, px: ao.uniforms.px, night: ctx.uniforms.uNight });
  ao.userData.noTerrain = out.userData.noTerrain = true;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.Camera(); quad.frustumCulled = false; flat.add(quad);
  let full = null, half = null;
  const free = () => { full?.depthTexture.dispose(); full?.dispose(); half?.dispose(); full = half = null; };
  const make = (w, h) => {
    free();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); depthTexture.format = THREE.DepthStencilFormat;
    full = new THREE.WebGLRenderTarget(w, h, { samples: 4, stencilBuffer: true, depthTexture, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    full.isXRRenderTarget = true; full.texture.colorSpace = THREE.SRGBColorSpace; full.texture.internalFormat = 'RGBA8';      // or the multisampled buffer and its copy differ
    half = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false });
    ao.uniforms.depth.value = out.uniforms.depth.value = depthTexture; out.uniforms.color.value = full.texture; out.uniforms.ao.value = half.texture;
  };
  const draw = () => {
    renderer.getDrawingBufferSize(size); if (!full || full.width !== size.x || full.height !== size.y) make(size.x, size.y);
    renderer.setRenderTarget(full); renderer.render(scene, camera);
    ao.uniforms.inv.value.copy(camera.projectionMatrixInverse); ao.uniforms.px.value.set(1 / size.x, 1 / size.y); ao.uniforms.focal.value = camera.projectionMatrix.elements[5] * .5;
    if (AO_AMOUNT) { quad.material = ao; renderer.setRenderTarget(half); renderer.render(flat, eye); }
    quad.material = out; renderer.setRenderTarget(null); renderer.render(flat, eye);
  };
  return { draw, free };
}
