// Shadows thrown by the street lamps under people and vehicles. The lamps themselves are only painted onto the city
// (lib/lights.js) and cast nothing, so each shadow is a flat soft shape on the ground, worked out from the lamps that are
// really there: it points away from the lamp, grows as one walks away from it, fades with its share of the light, and is
// not drawn by day, without a lamp, behind a wall or under a portico. One instanced mesh, one draw, no light added.
// Off at «Bassa»; at «Media» the strongest lamp only, within 25 m.
import * as THREE from 'three';
import { groundOf } from './treads.js';

const MAX = 160, CELL = 16, EVERY = .3, LONGEST = 6, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function lampShadows(ctx, lamps) {      // lamps: { n, x, y, z, R (by lamp), alive(i) }
  const { geo, scene, camera, uniforms } = ctx, grid = new Map();
  for (let i = 0; i < lamps.n; i++) { const k = Math.floor(lamps.x[i] / CELL) * 8192 + Math.floor(lamps.z[i] / CELL); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(i); }

  // lamps whose light reaches within `r` of (x, z), into `out`; returns how many
  function near(x, z, r, out) {
    let n = 0;
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) {
      const c = grid.get(a * 8192 + b); if (!c) continue;
      for (let j = 0; j < c.length; j++) { const i = c[j]; if (lamps.alive(i) && (lamps.x[i] - x) ** 2 + (lamps.z[i] - z) ** 2 < r * r && n < out.length) out[n++] = i; }
    }
    return n;
  }
  // how strong lamp i is on the ground at (x, z), `floor` high: the same fall-off the painted light has
  function strength(i, x, z, floor) {
    const r2 = (lamps.x[i] - x) ** 2 + (lamps.z[i] - z) ** 2, R = lamps.R[i], H = lamps.y[i] - floor; if (r2 >= R * R || H < 1) return 0;
    const q = Math.max(H, 1.6) * 1.3, q2 = q * q, e = 1 - r2 / (R * R); return Math.pow(q2 / (r2 + q2), 1.5) * e * e;
  }

  const g = new THREE.PlaneGeometry(2, 2, 1, 6); g.rotateX(-Math.PI / 2);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); alpha.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', alpha);
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: `#include <common>
attribute float iA; varying vec2 vU; varying float vA;
void main(){ vU = position.xz; vA = iA;
#include <begin_vertex>
transformed.x *= 1. + .3 * (position.z * .5 + .5);      // wider towards the tip
#include <project_vertex>
}`,
    // local +z runs from the feet (t = 0) to the tip (t = 1); a negative strength marks a vehicle
    fragmentShader: `varying vec2 vU; varying float vA;
void main(){ float t = vU.y * .5 + .5, x = abs(vU.x), m;
  if (vA > 0.) {      // a body: narrow at the legs, wide at the shoulders, then the head
    float w = mix(.5, .92, smoothstep(.34, .55, t)) * (1. - smoothstep(.74, .8, t));
    m = max(1. - smoothstep(w * .55, w + .08, x), 1. - smoothstep(.55, 1., length(vec2(vU.x / .5, (t - .87) / .11))));
    m *= smoothstep(0., .05, t);
  } else m = (1. - smoothstep(.62, 1., x)) * (1. - smoothstep(.68, 1., abs(vU.y)));
  gl_FragColor = vec4(.004, .005, .01, abs(vA) * m * (1. - .45 * t));
#include <colorspace_fragment>
}` }), MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = -4; mesh.count = 0; mesh.name = 'lamp-shadows'; scene.add(mesh);

  const memory = new WeakMap(), found = new Int32Array(64), movers = [];
  let clock = 0, count = 0, reach = 45, range = 45;
  const slot = () => ({ i: -1, a: 0, seen: 1, len: 1, want: 1, vis: 1, top: false });
  const record = () => ({ t: 0, at: 0, x: 0, z: 0, looked: 0, sum: 0, fresh: true, s: [slot(), slot(), slot()] });

  // the slow part, a few times a second for each: which lamps count, what stands between, where the ground ends
  function look(rec, x, z, floor, high, lampsWanted) {
    const n = near(x, z, 30, found); let first = -1, second = -1, f1 = 0, f2 = 0, sum = 0;
    for (let k = 0; k < n; k++) { const i = found[k], f = strength(i, x, z, floor); sum += f; if (f > f1) { second = first; f2 = f1; first = i; f1 = f; } else if (f > f2) { second = i; f2 = f; } }
    if (lampsWanted < 2) second = -1;
    rec.sum = sum; const under = geo.inBuilding(x, z);      // under a portico, or indoors: the lamps of the street throw nothing here
    for (let k = 0; k < 3; k++) rec.s[k].top = false;
    for (let w = 0; w < 2; w++) {
      const i = w ? second : first; if (i < 0) continue;
      let s = null; for (let k = 0; k < 3; k++) if (rec.s[k].i === i) s = rec.s[k];
      if (!s) { for (let k = 0; k < 3; k++) { const q = rec.s[k]; if (!q.top && (q.i < 0 || q.i !== first && q.i !== second) && (!s || q.a < s.a)) s = q; } if (!s) continue; s.i = i; s.a = 0; }
      s.top = true; if (.65 * (w ? f2 : f1) / (sum + .12) < .035) continue;      // too faint to be drawn: the walls are not asked
      const dx = x - lamps.x[i], dz = z - lamps.z[i], d = Math.hypot(dx, dz) || .001, ux = dx / d, uz = dz / d;
      s.seen = under || ctx.physics?.crossed(lamps.x[i], lamps.z[i], x, z, floor + 1) ? 0 : 1;
      // shortened to what the ground and the walls allow
      const H = lamps.y[i] - floor, len = H > high + .2 ? Math.min(LONGEST, high * d / (H - high)) : LONGEST; s.want = 1;
      const here = geo.floor?.(x, z, floor + .5) ?? 0;
      for (let c = 1; c > 0; c -= .25) {
        const tx = x + ux * len * c, tz = z + uz * len * c;
        if (!geo.inBuilding(tx, tz) && Math.abs((geo.floor?.(tx, tz, floor + .5) ?? 0) - here) <= .15 && !ctx.physics?.crossed(x, z, tx, tz, floor + 1)) break;
        s.want = c - .25;
      }
    }
  }

  function put(x, z, floor, yaw, ux, uz, len, hw, hl, a, vehicle) {
    if (count >= MAX) return;
    let half = hw, back = 0, out = 0;
    if (vehicle) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = -fz, sz = fx; half = Math.abs(hw * (sx * -uz + sz * ux)) + Math.abs(hl * (fx * -uz + fz * ux)); out = Math.abs(hw * (sx * ux + sz * uz)) + Math.abs(hl * (fx * ux + fz * uz)); back = out * .5; }
    const total = back + out + len, mid = (out + len - back) / 2, m = mesh.instanceMatrix.array, o = count * 16, L = total / 2;
    // columns: across (half), up, along the shadow (away from the lamp)
    m[o] = uz * half; m[o+1] = 0; m[o+2] = -ux * half; m[o+3] = 0; m[o+4] = 0; m[o+5] = 1; m[o+6] = 0; m[o+7] = 0;
    m[o+8] = ux * L; m[o+9] = 0; m[o+10] = uz * L; m[o+11] = 0; m[o+12] = x + ux * mid; m[o+13] = floor + .03; m[o+14] = z + uz * mid; m[o+15] = 1;
    alpha.array[count++] = vehicle ? -a : a;
  }

  function one(key, dt, x, z, floor, yaw, high, hw, hl, vehicle, lampsWanted, night) {
    const dist = Math.hypot(x - camera.position.x, z - camera.position.z); if (dist > reach || count >= MAX) return;
    let rec = memory.get(key); if (!rec) { memory.set(key, rec = record()); }
    if (clock >= rec.t || clock - rec.at > 1) {
      const fresh = rec.fresh || clock - rec.at > 1;
      // far away less often; one who has not moved keeps what was found, for two seconds
      rec.t = clock + EVERY * (fresh ? .5 + Math.random() : dist > 22 ? 4 : dist > 12 ? 2 : 1);
      if (fresh || Math.abs(x - rec.x) + Math.abs(z - rec.z) > .25 || clock - rec.looked > 2) { look(rec, x, z, floor, high, lampsWanted); rec.x = x; rec.z = z; rec.looked = clock; }
      if (fresh) for (let k = 0; k < 3; k++) { const s = rec.s[k]; s.len = s.want; s.vis = s.seen; s.a = -1; }
      rec.fresh = false;
    }
    rec.at = clock;
    const far = clamp((reach - dist) / 10, 0, 1), ease = Math.min(1, dt * 7);
    for (let k = 0; k < 3; k++) {
      const s = rec.s[k], i = s.i; if (i < 0) continue;
      if (!lamps.alive(i)) { s.i = -1; s.a = 0; continue; }      // the lamp is down
      const f = strength(i, x, z, floor); s.vis += (s.seen - s.vis) * ease; s.len += (s.want - s.len) * ease;
      const to = s.top ? .65 * night * s.vis * f / (rec.sum + .12) : 0;
      s.a = s.a < 0 ? to : s.a + (to - s.a) * ease;      // passing from lamp to lamp one fades as the other comes
      const a = s.a * far; if (a < .04) continue;
      const dx = x - lamps.x[i], dz = z - lamps.z[i], d = Math.hypot(dx, dz); if (d < .05) continue;
      const H = lamps.y[i] - floor, len = (H > high + .2 ? Math.min(LONGEST, high * d / (H - high)) : LONGEST) * s.len;
      put(x, z, floor, yaw, dx / d, dz / d, Math.max(.05, len), hw, hl, a, vehicle);
    }
  }

  return {
    mesh, near,
    update(dt) {
      clock += dt; count = 0; const night = uniforms.uNight.value, quality = ctx.quality, P = ctx.player;
      // how much the viewer stands among lit lamps (0..1), for whoever softens the moon's shadows (lib/people-view.js)
      let sum = 0; if (night > .05 && quality > 0) { const cx = camera.position.x, cz = camera.position.z, n = near(cx, cz, 30, found); for (let k = 0; k < n; k++) sum += 1 - Math.hypot(lamps.x[found[k]] - cx, lamps.z[found[k]] - cz) / 30; }
      ctx.lampLight = Math.min(1, sum * 1.5);
      if (night > .05 && quality > 0 && camera.position.y < 80) {
        const lampsWanted = quality > 1 ? 2 : 1; range = quality > 1 ? 45 : 25;
        reach = Math.min(reach, range); const fx = camera.position.x, fz = camera.position.z;
        if (ctx.mode === 'walk' && !ctx.driver && !ctx.deep) one(P, dt, P.x, P.z, geo.floor?.(P.x, P.z) ?? 0, 0, 1.72, .26, .26, false, lampsWanted, night);
        ctx.movers?.near(fx, fz, reach, movers);
        for (let k = 0; k < movers.length; k++) {
          const m = movers[k], v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref;
          if (m.hidden || m.deep || v?.deep || m === v?.joint) continue;
          if (m.kind === 'ped') { if (m.state === 'fall' || m.y > .6) continue; const floor = m.fl ?? geo.floor?.(m.x, m.z) ?? 0; if (floor < -1) continue; one(m, dt, m.x, m.z, floor, 0, 1.72 * (m.scale || 1), .26, .26, false, lampsWanted, night); continue; }
          const t = v?.t, road = geo.roadFloor?.(m.x, m.z) || 0, floor = road + (t && !v.sec ? groundOf(geo, v) : 0), high = m.kind === 'bus' || m.kind === 'tram' ? 3.1 : t?.two ? 1.5 : t?.h || 1.5;
          one(m, dt, m.x, m.z, floor, m.yaw, high, m.hw, m.hl, true, lampsWanted, night);
        }
        // too many for the mesh: draw a little less far rather than drop some at random
        reach = count >= MAX ? Math.max(12, reach * .96) : Math.min(range, reach + dt * 6);
      }
      mesh.count = count; mesh.visible = count > 0;
      if (count) { mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, count * 16); mesh.instanceMatrix.needsUpdate = true; alpha.clearUpdateRanges(); alpha.addUpdateRange(0, count); alpha.needsUpdate = true; }
    },
  };
}
