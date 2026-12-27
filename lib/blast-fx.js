// What an explosion looks like (the damage is done by layers/fire.js): a flash, a fireball of lit billows that cools into smoke,
// dust blown along the ground, a shock ring, sparks and falling embers, charred splinters that stay a while, a warm light on the
// paving. Everything comes from fixed pools: the particles of lib/vehicle-fx.js, one solid-debris set, three rings and glows.
import * as THREE from 'three';
import { PUFF, DUST, SMOKE, SPARK, EMBER, particleRoom } from './vehicle-fx.js';
import { Pieces } from './debris-pieces.js';

const R = Math.random;
function ringMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: '#include <common>\nvarying vec2 vU; void main(){ vU = position.xz; vec3 transformed = position;\n#include <project_vertex>\n}',
    fragmentShader: `uniform float uA, uSeed; varying vec2 vU;
void main(){ float r = length(vU), a = atan(vU.y, vU.x) + uSeed; float n = .6 + .25 * sin(a * 9. + sin(a * 4.) * 2.) + .15 * sin(a * 23. + r * 11.);
gl_FragColor = vec4(vec3(.93, .86, .72), smoothstep(.45, .9, r) * smoothstep(1., .9, r) * n * uA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
function glowMaterial() {      // adds warm light to whatever the paving is
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: '#include <common>\nvarying vec2 vU; void main(){ vU = position.xz * 2.; vec3 transformed = position;\n#include <project_vertex>\n}',
    fragmentShader: 'uniform float uA; varying vec2 vU; void main(){ float k = max(0., 1. - dot(vU, vU)); gl_FragColor = vec4(vec3(1., .45, .12) * k * k * uA, 1.); }' });
}

export function blastFX(ctx, P) {
  const sets = Array.from({ length: 3 }, () => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.4, 1, 64, 2).rotateX(-Math.PI / 2), ringMaterial()), glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 12, 12).rotateX(-Math.PI / 2), glowMaterial());
    for (const m of [ring, glow]) { m.visible = false; m.frustumCulled = false; m.layers.enableAll(); ctx.scene.add(m); }
    return { ring, glow, t: 9, size: 1, light: null };
  });
  const bits = new Pieces(ctx, [24, 48, 90]), dark = [0x1b1917, 0x2a2622, 0x3b352e, 0x4a3a2c, 0x55504a].map(c => new THREE.Color(c));
  let next = 0;

  function burst(x, z, { height = 0, power = 1, deep = false } = {}) {
    const q = THREE.MathUtils.clamp(ctx.quality ?? 2, 0, 2), many = [.5, .75, 1][q], k = .8 + .2 * power;
    const room = deep ? particleRoom(ctx, x, height, z, true) : null;
    // A lower-level blast uses the same particles in the actual room, and no street-level glow or debris.
    if (deep && !room) return;
    const y = room ? Math.max(room.floor + .15, Math.min(height, room.ceiling - .08)) : Math.max(.5, height);
    const emit = (kind, px, py, pz, vx, vy, vz, size, life, col, a, grow) =>
      P.add(kind, px, py, pz, vx, vy, vz, size, life, col, a, grow, room);
    const n = v => Math.max(1, Math.round(v * many));
    // dust first and the hot heart last: later particles are drawn over earlier ones
    if (height < 3) for (let i = 0, m = n(30); i < m; i++) { const a = i / m * 6.283 + R() * .4, s = (7 + R() * 11) * k; emit(DUST, x + Math.cos(a) * .8, (room?.floor ?? 0) + .25 + R() * .3, z + Math.sin(a) * .8, Math.cos(a) * s, R() * .5, Math.sin(a) * s, (.5 + R() * .5) * k, 1.8 + R() * 2.2, 0x9d917d, .42, 1.9); }
    for (let i = 0, m = n(16); i < m; i++) { const a = R() * 6.283, s = R() * 1.6; emit(PUFF, x + Math.cos(a) * s * .5, y + .6 + R() * 1.2, z + Math.sin(a) * s * .5, Math.cos(a) * s, 2.6 + i / m * 6.5 * k, Math.sin(a) * s, (.75 + R() * .55) * k, 3.2 + R() * 2.4, 0x58524c, .93, 1.5); }   // the column
    for (let i = 0, m = n(14); i < m; i++) { const a = i / m * 6.283 + R() * .5, s = (3.5 + R() * 4.5) * k; emit(PUFF, x + Math.cos(a) * .7, (room ? y : y * .9) + R() * .6, z + Math.sin(a) * .7, Math.cos(a) * s, .8 + R() * 2.8, Math.sin(a) * s, (.65 + R() * .6) * k, 1.5 + R() * 1.6, 0x45403b, .92, 1.1); }   // the roll outwards
    for (let i = 0, m = n(7); i < m; i++) emit(PUFF, x + (R() - .5) * 1.4, y + R() * 1.3, z + (R() - .5) * 1.4, (R() - .5) * 2.4, 1.5 + R() * 3, (R() - .5) * 2.4, (1.15 + R() * .6) * k, .9 + R() * .8, 0x3a332e, .96, .8);   // the heart
    for (let i = 0, m = n(46); i < m; i++) { const a = R() * 6.283, s = 4 + R() * 13; emit(SPARK, x, y + R() * .5, z, Math.cos(a) * s * k, 2 + R() * 11, Math.sin(a) * s * k, .012 + R() * .016, .3 + R() * .9); }
    for (let i = 0, m = n(26); i < m; i++) emit(EMBER, x + (R() - .5) * 2, y + 1 + R() * 2.5, z + (R() - .5) * 2, (R() - .5) * 4, 1.5 + R() * 3.5, (R() - .5) * 4, .02 + R() * .025, 1.8 + R() * 3);      // embers that drift
    if (room) return;      // structural rubble comes from the actual walls, lib/binari-damage.js
    for (let i = 0, m = n(30); i < m; i++) { const a = R() * 6.283, s = 2 + R() * 9, d = .05 + R() * R() * .2; bits.add(x + Math.cos(a) * .7, y * .6 + R(), z + Math.sin(a) * .7, R() * 6.28, d * (1 + R() * 1.6), d * (.35 + R() * .5), d, d * 14, dark[i % dark.length], Math.cos(a) * s * k, 2 + R() * 7, Math.sin(a) * s * k); }
    const S = sets[next++ % sets.length]; S.t = 0; S.size = k;
    const floor = ctx.geo.roadFloor?.(x, z) || 0;
    S.ring.position.set(x, floor + Math.max(.3, height), z); S.glow.position.set(x, floor + .05, z); S.ring.visible = true; S.glow.visible = height < 4;
    S.ring.material.uniforms.uSeed.value = R() * 6.28;
    if (ctx.lights) { S.light ||= ctx.lights.add({ x, y: 2.5, z, color: '#ffa046', intensity: 0, radius: 26, night: false }); Object.assign(S.light, { x, y: 2.5 + height, z, on: true }); }
  }
  // smoke that goes on rising from where it happened
  const after = [];
  function smoulder(x, z, seconds) { after.push({ x, z, t: seconds, all: seconds, due: 1 }); if (after.length > 6) after.shift(); }

  // the light a fire throws on the paving, day and night: the handful nearest the camera
  const warm = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8).rotateX(-Math.PI / 2), glowMaterial()); m.visible = false; m.frustumCulled = false; m.layers.enableAll(); ctx.scene.add(m); return m; });
  let time = 0;
  function fires(list) {      // list: nearest first, {x, z, r, I, phase}
    for (let i = 0; i < warm.length; i++) { const m = warm[i], f = list[i]; m.visible = !!f && f.I > .05; if (!m.visible) continue;
      const g = 3.5 + f.r * 4; m.scale.set(g, 1, g); m.position.set(f.x, (ctx.geo.roadFloor?.(f.x, f.z) || 0) + .06, f.z);
      m.material.uniforms.uA.value = f.I * (.34 + .07 * Math.sin(time * 11 + f.phase) + .05 * Math.sin(time * 27 + f.phase * 3)) * (1 + .5 * ctx.uniforms.uNight.value); }
  }
  function update(dt) {
    time += dt;
    bits.update(dt);
    for (const S of sets) {
      if (S.t > 3) continue; S.t += dt; const u = S.ring.material.uniforms;
      const w = S.t / .5, r = 1 + 11 * S.size * (1 - (1 - Math.min(1, w)) ** 2.4); S.ring.scale.set(r, 1, r); u.uA.value = .75 * Math.max(0, 1 - w) ** 1.5; S.ring.visible = w < 1;
      const lit = Math.max(0, 1 - S.t / .9) ** 2, g = 16 * S.size; S.glow.scale.set(g, 1, g); S.glow.material.uniforms.uA.value = .8 * lit * (.85 + .15 * Math.sin(S.t * 70)); if (lit <= 0) S.glow.visible = false;
      if (S.light) { S.light.intensity = 5 * lit; S.light.on = lit > 0; }
    }
    for (let i = after.length - 1; i >= 0; i--) { const a = after[i]; if ((a.t -= dt) <= 0) { after.splice(i, 1); continue; } if ((a.due -= dt) > 0) continue; a.due = .28; const f = a.t / a.all;
      if (f > .4 && R() < f * .5) P.add(EMBER, a.x + (R() - .5) * 1.6, .15, a.z + (R() - .5) * 1.6, 0, .4 + R(), 0, .018, 1.2 + R() * 1.6);
      P.add(SMOKE, a.x + (R() - .5) * 2.4, .2, a.z + (R() - .5) * 2.4, (R() - .5) * .4, .5 + R() * .7, (R() - .5) * .4, .3 + .25 * f, 3 + R() * 2, 0x7d776f, .28 + .26 * f, 3.4); }
  }
  return { burst, smoulder, fires, update, meshes: () => [sets[0].ring, sets[0].glow, warm[0], bits.mesh], bits };
}
