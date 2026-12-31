// Sky reflections, the fine post pass and PBR surfaces, each switched by its own setting in ctx.gfx (lib/gfx-settings.js).
// The sky the player sees is kept as a small blurred environment map that paint and glass reflect: only reflections, the
// diffuse light stays sun + hemisphere. The reflection is laid over the finished Lambert colour with a Fresnel term.
// The fine pass (lib/fine-pass.js) is the post pass of «Alta» and «Elevata»; PBR surfaces (lib/surfaces.js) are independent.
import * as THREE from 'three';
import { finePass } from './fine-pass.js';
import { loadSurfaces, uniforms as surf } from './surfaces.js';

// The names below (ENVMAP_TYPE_PMREM, roughnessToMip) are three's own and change with its versions: test/riflessi.mjs checks
// that they still exist, because a wrong one switches the reflections off without a word.
export function envLight(ctx, dome) {
  const { renderer } = ctx, scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType }), eye = new THREE.CubeCamera(10, 10000, cube);
  const sky = new THREE.Mesh(dome.geometry, dome.material); sky.frustumCulled = false; sky.renderOrder = -20; scene.add(sky);
  // the street under the sky, or the underside of every car would mirror the clouds
  const ground = new THREE.Mesh(new THREE.SphereGeometry(4000, 16, 6, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false }));
  ground.material.userData.noTerrain = true; ground.renderOrder = -10; ground.frustumCulled = false; scene.add(ground);
  const list = new Set(), pass = finePass(ctx); let target = null, refl = false, post = false, pbr = false, seen = '', wait = 0;
  const redraw = () => {
    const u = ctx.skyU, day = 1 - u.night.value;
    ground.material.color.set('#6d5f50').multiplyScalar(.12 + .88 * day);
    eye.update(renderer, scene); target = pmrem.fromCubemap(cube.texture, target);      // the same target each time: materials keep their texture
  };
  const signature = () => { const u = ctx.skyU, s = u.sun.value, r = Math.round; return `${r(s.x * 12)},${r(s.y * 30)},${r(s.z * 12)},${r(u.night.value * 10)},${r(u.wxOver.value * 6)},${r(u.wxCover.value * 8)},${r(u.wxFog.value * 6)},${ctx.sky?.day ?? 0}`; };
  const apply = m => { const map = refl ? target.texture : null; if (m.envMap !== map) { m.envMap = map; m.needsUpdate = true; } };
  // mask: GLSL for how mirror-like this pixel is (0 = not at all); base and rim: share of sky seen face on and at a grazing angle
  ctx.reflect = (m, { base = .06, rim = .55, rough = .1, mask = '1.', diffuse = true } = {}) => {
    if (list.has(m)) return m;
    const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, key = before.toString();
    const n = v => v.toFixed(3);
    m.onBeforeCompile = function (s, r) {
      before.call(this, s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
{ float mirror = ${mask};
  if (mirror > 0.) {
    vec3 toEye = normalize(vViewPosition), ray = transformDirectionByInverseViewMatrix(reflect(-toEye, normal), viewMatrix);
    float fresnel = ${n(base)} + ${n(rim - base)} * pow(1. - saturate(dot(normal, toEye)), 4.);
    outgoingLight = mix(outgoingLight, textureLod(envMap, envMapRotation * ray, roughnessToMip(${n(rough)})).rgb, fresnel * mirror);
  } }
#endif
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `${own ? own.call(m) : key}|sky ${base} ${rim} ${rough} ${mask}`;
    if (!diffuse) m.envMapIntensity = 0;      // three also adds the sky map to the diffuse light: not to vehicles, which have the sun and the sky light already
    m.reflectivity = 0;      // three's own mirroring adds nothing, here or on a copy of this material
    list.add(m); m.addEventListener('dispose', () => list.delete(m)); apply(m); return m;
  };
  const plain = renderer.toneMapping, tone = () => { renderer.toneMapping = post && ctx.cinematic ? THREE.ACESFilmicToneMapping : plain; };
  function setPbr(on) {
    pbr = !!on; surf.sfOn.value = 0;
    if (!pbr) return;
    loadSurfaces(renderer).then(() => { if (pbr) surf.sfOn.value = 1; }).catch(e => console.warn('surfaces:', e.message));
  }
  // every setting is independent: the post pass (ao), the reflections, the PBR textures and the film grade (cinematic)
  function sync() {
    const v = ctx.gfx?.values || {};
    const wantRefl = !!v.reflections, wantPost = !!v.ao, wantCin = !!v.cinematic, wantPbr = !!v.pbr;
    ctx.cinematic = wantCin;
    if (wantRefl !== refl) { refl = wantRefl; if (refl) { seen = signature(); redraw(); } list.forEach(apply); }
    if (wantPost !== post) { post = wantPost; ctx.fine = post; if (post) ctx.drawScene = pass.draw; else { ctx.drawScene = null; pass.free(); } }
    if (wantPbr !== pbr) setPbr(wantPbr);
    tone(); ctx.setTime?.(ctx.time);      // the sun and the sky light are balanced differently with the post pass
  }
  ctx.setCinematic = (v, keep = true) => {
    if (ctx.gfx) { ctx.gfx.set('cinematic', !!v, { persist: keep }); return; }
    ctx.cinematic = !!v; tone(); ctx.setTime?.(ctx.time);
    if (keep) try { localStorage.setItem('bologna-cinematic', v ? '1' : '0'); } catch {}
  };
  // Legacy test/tool switch: the old single «Elevata» toggle turns the whole fine bundle on or off without saving it.
  ctx.setFine = v => {
    v = !!v;
    if (ctx.gfx) { ctx.gfx.patch({ ao: v, reflections: v, pbr: v, shadows: v ? 2 : 1 }, { persist: false }); return; }
    if (v === post) return; post = ctx.fine = v; tone(); ctx.setTime?.(ctx.time);
    if (post) { seen = signature(); redraw(); ctx.drawScene = pass.draw; } else { ctx.drawScene = null; pass.free(); }
    refl = v; list.forEach(apply); setPbr(v);
  };
  ctx.fine = false;
  ctx.gfx?.subscribe(sync);
  sync();
  return { update(dt) {      // the sky moves slowly: look once a second, redraw when it has visibly changed
    if (!refl || (wait -= dt) > 0) return; wait = 1; const s = signature(); if (s !== seen) { seen = s; redraw(); }
  } };
}
