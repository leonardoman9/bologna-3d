// Visible damage for buses, trolleybuses and trams (the coaches have their own, in lib/vehicles.js). Every section keeps
// its four worst blows, in its own coordinates: the bodywork is pushed in and scraped there, the panes crack and then
// break out. Panels are cut finer once, so that there is something to bend.
import * as THREE from 'three';

const N = 4, PANEL = .45;

// split long edges, carrying every attribute along; each edge decides by its own length, so neighbours do not crack apart
export function fine(g) {
  const src = g.index ? g.toNonIndexed() : g, names = Object.keys(src.attributes), size = names.map(n => src.attributes[n].itemSize);
  let at = 0; const off = size.map(s => { const o = at; at += s; return o; }), W = at, P = off[names.indexOf('position')];
  const count = src.attributes.position.count; let tris = [];
  for (let i = 0; i < count; i++) { const v = new Array(W); names.forEach((n, k) => { const a = src.attributes[n].array; for (let j = 0; j < size[k]; j++) v[off[k]+j] = a[i*size[k]+j]; }); tris.push(v); }
  const mid = (a, b) => a.map((x, i) => (x + b[i]) / 2), long = (a, b) => (a[P]-b[P])**2 + (a[P+1]-b[P+1])**2 + (a[P+2]-b[P+2])**2 > PANEL * PANEL;
  for (let pass = 0; pass < 5; pass++) { const out = []; let cut = false;
    for (let i = 0; i < tris.length; i += 3) {
      const v = [tris[i], tris[i+1], tris[i+2]], m = [0, 1, 2].map(k => long(v[k], v[(k+1)%3]) ? mid(v[k], v[(k+1)%3]) : null), n = m.filter(Boolean).length, T = (a, b, c) => out.push(a, b, c);
      if (!n) { T(...v); continue; } cut = true;
      if (n === 3) { T(v[0], m[0], m[2]); T(m[0], v[1], m[1]); T(m[2], m[1], v[2]); T(m[0], m[1], m[2]); }
      else { const k = n === 1 ? m.findIndex(Boolean) : (m.findIndex(q => !q) + 1) % 3, a = v[k], b = v[(k+1)%3], c = v[(k+2)%3], ab = m[k], bc = m[(k+1)%3]; if (n === 1) { T(a, ab, c); T(ab, b, c); } else { T(ab, b, bc); T(a, ab, bc); T(a, bc, c); } } }
    tris = out; if (!cut) break; }
  const q = new THREE.BufferGeometry();
  names.forEach((n, k) => { const a = new Float32Array(tris.length * size[k]); tris.forEach((v, i) => { for (let j = 0; j < size[k]; j++) a[i*size[k]+j] = v[off[k]+j]; }); q.setAttribute(n, new THREE.BufferAttribute(a, size[k], src.attributes[n].normalized)); });
  return q;
}

// xyz: where the blow landed on the section; w: how bad, positive on a flank, negative on the nose or tail
const HEAD = `attribute vec4 iH0, iH1, iH2, iH3; varying float vHurt; varying vec3 vSpot;
vec3 bent(vec3 p, vec4 h, inout float hurt){ float s = abs(h.w); if (s < .01) return vec3(0.);
  float f = s * exp(-dot((p - h.xyz) * vec3(1., .75, 1.), (p - h.xyz) * vec3(1., .75, 1.)) / pow(.35 + .75 * s, 2.)); hurt = max(hurt, f);
  float lumps = .8 + .35 * sin(p.x * 9. + p.y * 7. + sin(p.z * 6.)) * sin(p.y * 13. - p.z * 8.);
  return h.w > 0. ? vec3(-sign(h.x) * f * .65 * lumps, 0., 0.) : vec3(0., 0., -sign(h.z) * f * .8 * lumps); }`;
const BEND = `#include <begin_vertex>
{ vHurt = 0.; vSpot = position; transformed += bent(position, iH0, vHurt) + bent(position, iH1, vHurt) + bent(position, iH2, vHurt) + bent(position, iH3, vHurt); }`;
const NOISE = `varying float vHurt; varying vec3 vSpot;
float hn(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

function damaged(base, key, colour) {
  const m = base.clone(), before = base.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { before.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', BEND);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <opaque_fragment>', colour + '\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => key; return m;
}
// the folds catch the light, the hollows are darker and the paint is scored down to the metal in thin streaks
export const dentMaterial = base => damaged(base, 'transit-dent', `if (vHurt > .03) { float k = min(1., vHurt * 2.2);
  vec3 facet = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); outgoingLight *= mix(1., .4 + .75 * abs(dot(facet, normalize(vNormal))), k) * (1. - .22 * k);
  vec2 q = vec2((vSpot.x + vSpot.z) * 2.5, vSpot.y * 34. + (vSpot.x + vSpot.z) * 3.); vec2 c = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  float n = mix(mix(hn(c), hn(c + vec2(1., 0.)), f.x), mix(hn(c + vec2(0., 1.)), hn(c + 1.), f.x), f.y);
  outgoingLight = mix(outgoingLight, vec3(.28, .28, .29), smoothstep(.72, .82, n) * smoothstep(.12, .45, vHurt)); }`);
// panes: a web of cracks first, then a hole
export const crackMaterial = base => damaged(base, 'transit-crack', `if (vHurt > .2) { vec2 q = vec2(vSpot.x + vSpot.z, vSpot.y) * 6.; vec2 c = floor(q), f = fract(q); float d1 = 9., d2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), p = o + vec2(hn(c + o), hn(c + o + 7.3)) - f; float d = dot(p, p); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  if (vHurt > .48 && hn(c) < (vHurt - .48) * 4.) discard; float edge = (1. - smoothstep(.0, .07, sqrt(d2) - sqrt(d1))) * smoothstep(.2, .34, vHurt);
  outgoingLight = mix(outgoingLight, vec3(.82, .88, .9), edge); diffuseColor.a = max(diffuseColor.a, edge * .85); }`);

// Give a section's two instanced meshes (body and panes) the four per-instance slots they read
export function slots(body, glass, max) {
  const list = []; for (let k = 0; k < N; k++) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); body.setAttribute('iH' + k, a); glass.setAttribute('iH' + k, a); list.push(a); }
  return list;
}
// copy the blows of one section into the slot its instance got this frame
export function fill(list, i, e) {
  if (i < 0) return; const h = e.blows;
  for (let k = 0; k < N; k++) { const a = list[k].array; for (let j = 0; j < 4; j++) a[i*4+j] = h ? h[k*4+j] : 0; list[k].needsUpdate = true; }
}

// A blow on a bus or tram at world (x, z), `speed` m/s hard, `y` metres up. Says whether it left a mark.
export function dentTransit(v, x, z, speed, y = 1) {
  if (!v?.sec || !(speed > 2.5)) return false;
  let best = null, bd = 1e9, bx = 0, bz = 0;
  for (let i = 0; i < v.sec.length; i++) {
    const e = v.sec[i], yaw = v.r.type.sec[i].flip ? e.yaw + Math.PI : e.yaw, c = Math.cos(yaw), s = Math.sin(yaw), dx = x - e.x, dz = z - e.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    const d = Math.hypot(Math.max(0, Math.abs(lx) - e.m.hw), Math.max(0, Math.abs(lz) - e.m.hl)); if (d < bd) { bd = d; best = e; bx = lx; bz = lz; }
  }
  const e = best; if (!e || bd > 2) return false;
  const flank = Math.abs(bx) / e.m.hw >= Math.abs(bz) / e.m.hl;
  const px = flank ? Math.sign(bx || 1) * e.m.hw : Math.max(-e.m.hw, Math.min(e.m.hw, bx)), pz = flank ? Math.max(-e.m.hl, Math.min(e.m.hl, bz)) : Math.sign(bz || 1) * e.m.hl;
  const amount = Math.max(.12, Math.min(.75, (speed - 2) * .075)), h = e.blows ||= new Float32Array(N * 4);
  let slot = -1, weakest = 0;
  for (let k = 0; k < N; k++) { const o = k * 4; if (h[o+3] && (h[o+3] > 0) === flank && Math.hypot(h[o] - px, h[o+2] - pz) < 1) { slot = k; break; } if (Math.abs(h[o+3]) < Math.abs(h[weakest*4+3])) weakest = k; }
  if (slot >= 0) { const o = slot * 4; h[o+3] = (flank ? 1 : -1) * Math.min(1, Math.abs(h[o+3]) + amount * .7); h[o+1] = (h[o+1] + y) / 2; }
  else { const o = weakest * 4; if (Math.abs(h[o+3]) > amount) return false; h[o] = px; h[o+1] = y; h[o+2] = pz; h[o+3] = (flank ? 1 : -1) * amount; }
  return true;
}
