// The flags of Europe, Italy and the city over the entrance: each a rod and its cloth in one loose thing, the cloth flying
// downwind by the weather like the flags of the square (lib/props-geo.js).
import * as THREE from 'three';
import { registerProp } from './indoor.js';
import { at, ROT, WIDTH as W, PORCH } from './station-plan.js';
import { flagWind } from './weather-state.js';

function material() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'station-flag';
  m.onBeforeCompile = s => { s.uniforms.uWave = flagWind.phase; s.uniforms.uBlow = flagWind.blow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFly; uniform float uWave, uBlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
if(aFly>0.){ vec3 w=vec3(.72,0.,.69); vec2 d=normalize(vec2(dot(modelMatrix[0].xyz,w),dot(modelMatrix[2].xyz,w))+1e-5);
  float ph=uWave-aFly*5.5+position.y*1.3, droop=mix(1.3,.05,clamp(uBlow*(.85+.15*sin(uWave*.12)),0.,1.)), along=aFly*cos(droop), side=sin(ph)*aFly*(.07+.13*uBlow);
  transformed.x+=d.x*along-d.y*side; transformed.z+=d.y*along+d.x*side; transformed.y+=-aFly*sin(droop)+sin(ph*.8+1.3)*aFly*.06*uBlow;
  vColor.rgb*=1.+.28*cos(ph)*min(1.,aFly*2.)*(.4+.6*uBlow); }`); };
  return m;
}

export function facadeFlags(ctx, group, base) {
  const mat = material(), rod = new THREE.Color('#c9c6bd'), C = h => new THREE.Color(h);
  [[-1.3, () => C('#27407e')], [0, (i, j) => C(['#2f7d4a', '#ece8dc', '#b9382f'][Math.floor(j / 3)])], [1.3, (i, j) => C(i === 3 || i === 4 || j === 4 ? '#b9382f' : '#eae5da')]].forEach(([x, colour]) => {
    const u = W / 2 + x, d = PORCH - .5, [ox, oz] = at(u, -d), pos = [], col = [], fly = [], nor = [];
    const tip = [u + x * .45, 14.2 - Math.abs(x) * .25, d + .9], foot = [u, 9.4, d - .1];
    const point = k => { const q = foot.map((a, n) => a + (tip[n] - a) * k), [px, pz] = at(q[0], -q[2]); return [px - ox, q[1], pz - oz]; };
    const put = (p, c, f, n) => { pos.push(...p); col.push(c.r, c.g, c.b); fly.push(f); nor.push(...n); };
    // the rod: a thin square bar
    const a = point(0), b = point(1), r = .045, ring = [[r, 0], [0, r], [-r, 0], [0, -r]];
    for (let k = 0; k < 4; k++) { const [p, q] = [ring[k], ring[(k + 1) % 4]], n = [(p[0] + q[0]) / (2 * r), 0, (p[1] + q[1]) / (2 * r)], v = (o, s) => [o[0] + s[0], o[1], o[2] + s[1]];
      for (const c of [v(a, p), v(a, q), v(b, q), v(a, p), v(b, q), v(b, p)]) put(c, rod, 0, n); }
    // the cloth: its hoist runs down the upper part of the rod; how far each point is from it is what the wind moves
    const [fx, fz] = at(u, -d), [gx, gz] = at(u, -d - 1), face = [gx - fx, 0, gz - fz], cols = 9;
    for (let i = 0; i < 8; i++) for (let j = 0; j < cols; j++) { const c = colour(i, j), v = (s, t) => [point(.6 + .38 * s / 8), t / cols * 1.15];
      for (const [s, t] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { const [p, f] = v(s, t); put(p, c, Math.max(f, .001), face); } }
    const g = new THREE.BufferGeometry(), attr = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    attr('position', pos, 3); attr('normal', nor, 3); attr('color', col, 3); attr('aFly', fly, 1); attr('aGround', new Array(fly.length).fill(4096 + base), 1); g.computeBoundingSphere(); g.boundingSphere.radius += 1.3;
    const m = new THREE.Mesh(g, mat); m.name = 'station-flag'; m.position.set(ox, 0, oz); group.add(m); m.updateWorldMatrix(true, false);
    registerProp(ctx, m, { mass: 20, yaw: ROT, floor: base });      // counted from the ground, like the rest of the front: else nothing up here is ever alive
  });
}
