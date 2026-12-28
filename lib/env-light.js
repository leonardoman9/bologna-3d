// «Elevata» only: the sky the player sees, as a small blurred environment map that paint and glass reflect.
// Only reflections: the diffuse light stays sun + hemisphere (nothing is lit twice and the walls keep their programs).
// The reflection is laid over the finished Lambert colour with a Fresnel term, so it grows at grazing angles.
import * as THREE from 'three';
import { finePass } from './fine-pass.js';
import { loadSurfaces, uniforms as surf } from './surfaces.js';

export function envLight(ctx, dome) {
  const { renderer } = ctx, scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType }), eye = new THREE.CubeCamera(10, 10000, cube);
  const sky = new THREE.Mesh(dome.geometry, dome.material); sky.frustumCulled = false; sky.renderOrder = -20; scene.add(sky);
  // the street under the sky, or the underside of every car would mirror the clouds
  const ground = new THREE.Mesh(new THREE.SphereGeometry(4000, 16, 6, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false }));
  ground.material.userData.noTerrain = true; ground.renderOrder = -10; ground.frustumCulled = false; scene.add(ground);
  const list = new Set(), pass = finePass(ctx); let target = null, on = false, seen = '', wait = 0;
  const redraw = () => {
    const u = ctx.skyU, day = 1 - u.night.value;
    ground.material.color.set('#6d5f50').multiplyScalar(.12 + .88 * day);
    eye.update(renderer, scene); target = pmrem.fromCubemap(cube.texture, target);      // the same target each time: materials keep their texture
  };
  const signature = () => { const u = ctx.skyU, s = u.sun.value, r = Math.round; return `${r(s.x * 12)},${r(s.y * 30)},${r(s.z * 12)},${r(u.night.value * 10)},${r(u.wxOver.value * 6)},${r(u.wxCover.value * 8)},${r(u.wxFog.value * 6)}`; };
  const apply = m => { const map = on ? target.texture : null; if (m.envMap !== map) { m.envMap = map; m.needsUpdate = true; } };
  // mask: GLSL for how mirror-like this pixel is (0 = not at all); base and rim: share of sky seen face on and at a grazing angle
  ctx.reflect = (m, { base = .06, rim = .55, rough = .1, mask = '1.' } = {}) => {
    if (list.has(m)) return m;
    const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, key = before.toString();
    const n = v => v.toFixed(3);
    m.onBeforeCompile = function (s, r) {
      before.call(this, s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
{ float mirror = ${mask};
  if (mirror > 0.) {
    vec3 toEye = normalize(vViewPosition), ray = inverseTransformDirection(reflect(-toEye, normal), viewMatrix);
    float fresnel = ${n(base)} + ${n(rim - base)} * pow(1. - saturate(dot(normal, toEye)), 4.);
    outgoingLight = mix(outgoingLight, textureCubeUV(envMap, ray, ${n(rough)}).rgb, fresnel * mirror);
  } }
#endif
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `${own ? own.call(m) : key}|sky ${base} ${rim} ${rough} ${mask}`;
    m.reflectivity = 0;      // three's own mirroring adds nothing, here or on a copy of this material
    list.add(m); if (on) apply(m); return m;
  };
  // «Bologna Cinematic» (lib/grade.js): ACES and its grading, part of «Elevata». The game's own tone mapping otherwise
  const plain = renderer.toneMapping, tone = () => { renderer.toneMapping = ctx.fine && ctx.cinematic ? THREE.ACESFilmicToneMapping : plain; };
  ctx.cinematic = (() => { try { return localStorage.getItem('bologna-cinematic') !== '0'; } catch { return true; } })();
  ctx.setCinematic = (v, keep = true) => { ctx.cinematic = !!v; tone(); ctx.setTime?.(ctx.time); if (keep) { try { localStorage.setItem('bologna-cinematic', v ? '1' : '0'); } catch {} } };
  ctx.setFine = v => {
    v = !!v; if (v === on) return; on = ctx.fine = v; tone(); ctx.setTime?.(ctx.time);      // the sun and the sky light are balanced differently
    if (on) { seen = signature(); redraw(); ctx.drawScene = pass.draw; } else { ctx.drawScene = null; pass.free(); }
    list.forEach(apply);
    surf.sfOn.value = 0;
    if (on) loadSurfaces(renderer).then(() => { if (on) surf.sfOn.value = 1; }).catch(e => console.warn('surfaces:', e.message));
  };
  ctx.fine = false;
  return { update(dt) {      // the sky moves slowly: look once a second, redraw when it has visibly changed
    if (!on || (wait -= dt) > 0) return; wait = 1; const s = signature(); if (s !== seen) { seen = s; redraw(); }
  } };
}
