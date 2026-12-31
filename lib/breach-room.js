// What lies behind a breached wall (layers/breach.js): a room with floor, walls and ceiling, and furniture that is as physical as
// everything else (lib/indoor.js). Built the first time something gets through, from shared geometry templates.
import * as THREE from 'three';
import { visibleSpans } from './breach-rim.js';
import { registerProp } from './indoor.js';
import { THICK } from './breach-wall.js';
import { surfaced, SF } from './surfaces.js';
import { triangulatePolygon, subtractOpenings, polygonArea } from './breach-geometry.js';

const C = h => new THREE.Color(h);
const PLASTER = [0xd9c7a2, 0xc9a98a, 0xb9c2b0, 0xd8b58a, 0xc7c0b2].map(C);

// room surfaces and the broken wall: vertex colours, a little pattern, and their own light, since the sun does not get in
export function insideMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aQ; varying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aQ;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight; varying vec3 vQ;
float bh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float bn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 q = vQ.xy, w = fwidth(q)+1e-4; float k = floor(vQ.z+.5), g = bn(q*3.)*.6 + bn(q*17.)*.4; diffuseColor.rgb *= .82 + .34*g;
  if (k > .5 && k < 1.5) { vec2 f = fract(vec2(q.x/.27, q.y/.095)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.40,.32), (1.-smoothstep(.04, .04+w.y/.095, min(f.y,1.-f.y)))*.7); }
  else if (k > 1.5 && k < 2.5) { vec2 t = q/.34, f = abs(fract(t)-.5); diffuseColor.rgb *= (.95 + .10*bh(floor(t))) * (1. - .28*smoothstep(.47-w.x, .5, max(f.x,f.y))); }
  else if (k > 2.5) { diffuseColor.rgb *= .8 + .4*bn(vec2(q.x*30., q.y*2.5)); }
  if (sfOn > .5) {      // «Elevata»: the grain of the real stuff, plaster, brick in section, tiles, wood
    float l = k < .5 ? ${SF.PLASTER}. : k < 1.5 ? ${SF.BRICK}. : k < 2.5 ? ${SF.STONE}. : ${SF.WOOD}., m = k < .5 ? 2.2 : k < 1.5 ? 1.1 : k < 2.5 ? 1.6 : .9;
    diffuseColor.rgb *= sfPut(l, q/m, dFdx(q)/m, dFdy(q)/m, k < .5 ? .7 : .85, k < .5 ? .5 : 1., 0.); } }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.07,.065,.06), vec3(.36,.25,.15), uNight);');
    surfaced(s);
  };
  m.customProgramCacheKey = () => 'breach-inside'; return m;
}

// boxes [x0, x1, y0, y1, z0, z1, colour, pattern] joined into one geometry
function solid(boxes) {
  const P = [], N = [], K = [], Q = [];
  for (const [x0, x1, y0, y1, z0, z1, colour, pat = 0] of boxes) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = C(colour);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (x0 + x1) / 2, y = p.getY(i) + (y0 + y1) / 2, z = p.getZ(i) + (z0 + z1) / 2; P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(c.r, c.g, c.b); const side = Math.abs(n.getX(i)) > .5; Q.push(side ? z : x, Math.abs(n.getY(i)) > .5 ? z : y, pat); }
    g.dispose();
  }
  const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', P], ['normal', N], ['color', K], ['aQ', Q]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3)); g.computeBoundingSphere(); return g;
}
const legs = (hx, hz, h, c, t = .025) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * (hx - t) - t, a * (hx - t) + t, 0, h, b * (hz - t) - t, b * (hz - t) + t, c, 3]);
let templates = null;
export function furniture() {
  return templates ||= {
    table: { mass: 16, hx: .62, hz: .42, g: solid([...legs(.6, .4, .72, 0x6a452c, .03), [-.62, .62, .72, .77, -.42, .42, 0x8a5c38, 3], [-.54, .54, .64, .72, -.35, .35, 0x6a452c, 3], [-.2, -.05, .77, .93, -.1, .05, 0x46695a], [.18, .34, .77, .8, .02, .18, 0xe4ddca]]) },
    chair: { mass: 5, hx: .23, hz: .24, g: solid([...legs(.21, .21, .45, 0x553722), [-.23, .23, .45, .5, -.22, .22, 0x9a6a40, 3], [-.21, -.16, .5, .95, -.23, -.18, 0x553722, 3], [.16, .21, .5, .95, -.23, -.18, 0x553722, 3], [-.21, .21, .74, .92, -.23, -.19, 0x7a5030, 3]]) },
    dresser: { mass: 55, hx: .62, hz: .25, g: solid([[-.6, .6, .1, .86, -.23, .23, 0x7b4f30, 3], [-.62, .62, .86, .9, -.25, .25, 0x5a3822, 3], ...legs(.58, .2, .1, 0x3f2a1a), [-.56, -.02, .16, .8, .23, .245, 0x8d5f3b, 3], [.02, .56, .16, .8, .23, .245, 0x8d5f3b, 3], [-.1, -.06, .46, .52, .245, .26, 0xc4a05a], [.06, .1, .46, .52, .245, .26, 0xc4a05a], [-.45, -.25, .9, 1.22, -.08, .08, 0x9fb4c0], [.15, .42, .9, .98, -.14, .12, 0xd8cfb8], [.22, .34, .98, 1.14, -.07, .05, 0xa4492c]]) },
    lamp: { mass: 4, hx: .2, hz: .2, g: solid([[-.16, .16, 0, .03, -.16, .16, 0x2c2a28], [-.018, .018, .03, 1.4, -.018, .018, 0x3a3733], [-.2, .2, 1.36, 1.62, -.2, .2, 0xf1d9a4], [-.14, .14, 1.62, 1.66, -.14, .14, 0xd8bc82]]) },
    sofa: { mass: 40, hx: .82, hz: .4, g: solid([[-.8, .8, .1, .4, -.38, .38, 0x56706a], [-.8, .8, .4, .82, -.4, -.18, 0x4c645f], [-.82, -.64, .1, .6, -.4, .4, 0x4c645f], [.64, .82, .1, .6, -.4, .4, 0x4c645f], [-.62, -.02, .4, .5, -.17, .37, 0x67837c], [.02, .62, .4, .5, -.17, .37, 0x67837c], ...legs(.76, .34, .1, 0x2e221a)]) },
    bed: { mass: 60, hx: .75, hz: 1.0, g: solid([...legs(.72, .97, .22, 0x553722, .04), [-.75, .75, .22, .4, -1, 1, 0x7b5a3a, 3], [-.71, .71, .4, .56, -.96, .96, 0xe8e2d4], [-.72, .72, .56, .6, -.3, .98, 0x6d7f9a], [-.55, -.08, .56, .68, -.9, -.55, 0xf4f0e6], [.08, .55, .56, .68, -.9, -.55, 0xf4f0e6], [-.77, .77, .22, 1.05, -1.04, -.97, 0x5a3822, 3]]) },
    wardrobe: { mass: 90, hx: .6, hz: .3, g: solid([[-.6, .6, .06, 2.05, -.3, .28, 0x6f4a2c, 3], [-.58, -.01, .14, 1.98, .28, .305, 0x86603c, 3], [.01, .58, .14, 1.98, .28, .305, 0x86603c, 3], [-.09, -.05, .95, 1.15, .3, .33, 0xc4a05a], [.05, .09, .95, 1.15, .3, .33, 0xc4a05a], ...legs(.58, .28, .06, 0x3f2a1a)]) },
    fridge: { mass: 70, hx: .34, hz: .33, g: solid([[-.34, .34, 0, 1.75, -.33, .31, 0xe9ebe8], [-.33, .33, 1.16, 1.18, .31, .315, 0x8d9290], [.22, .26, 1.25, 1.55, .31, .36, 0xb8bcbc], [.22, .26, .65, 1.05, .31, .36, 0xb8bcbc]]) },
    stove: { mass: 55, hx: .33, hz: .32, g: solid([[-.33, .33, 0, .88, -.32, .3, 0xd8d8d2], [-.34, .34, .88, .92, -.33, .32, 0x2b2b2e], [-.22, -.06, .92, .935, -.2, -.04, 0x55555a], [.06, .22, .92, .935, -.2, -.04, 0x55555a], [-.22, -.06, .92, .935, .06, .22, 0x55555a], [.06, .22, .92, .935, .06, .22, 0x55555a], [-.24, .24, .2, .62, .3, .315, 0x222226], [-.33, .33, .92, 1.3, -.33, -.29, 0xc9c9c4]]) },
    sink: { mass: 35, hx: .45, hz: .3, g: solid([[-.45, .45, 0, .82, -.3, .26, 0xc9b693, 3], [-.47, .47, .82, .9, -.31, .3, 0xbfc4c6], [-.24, .24, .9, .91, -.16, .18, 0x6f777a], [-.02, .02, .9, 1.14, -.25, -.21, 0xd5d9da], [-.02, .02, 1.11, 1.14, -.25, -.06, 0xd5d9da]]) },
    toilet: { mass: 30, hx: .22, hz: .34, g: solid([[-.13, .13, 0, .24, -.1, .16, 0xf2f2ee], [-.2, .2, .24, .42, -.12, .32, 0xf6f6f2], [-.19, .19, .42, .45, -.11, .31, 0xdcdcd6], [-.22, .22, .4, .86, -.34, -.14, 0xf2f2ee]]) },
    tub: { mass: 80, hx: .8, hz: .36, g: solid([[-.8, .8, 0, .12, -.36, .36, 0xeef0ec], [-.8, .8, .12, .56, .28, .36, 0xf6f6f2], [-.8, .8, .12, .56, -.36, -.28, 0xf6f6f2], [-.8, -.72, .12, .56, -.28, .28, 0xf6f6f2], [.72, .8, .12, .56, -.28, .28, 0xf6f6f2], [-.72, .72, .12, .3, -.28, .28, 0x8fc4d2], [.62, .66, .56, .74, -.05, -.01, 0xd5d9da]]) },
    washer: { mass: 65, hx: .3, hz: .3, g: solid([[-.3, .3, 0, .85, -.3, .28, 0xeceee9], [-.17, .17, .22, .56, .28, .3, 0x5d6a72], [-.12, .12, .27, .51, .3, .31, 0x9fc4c8], [-.26, .26, .7, .8, .28, .29, 0x9aa0a0]]) },
    desk: { mass: 30, hx: .65, hz: .33, g: solid([...legs(.63, .31, .72, 0x3b3b40, .025), [-.65, .65, .72, .76, -.33, .33, 0x9a6a40, 3], [-.22, .22, .86, 1.16, -.2, -.17, 0x1d1f24], [-.03, .03, .76, .86, -.2, -.17, 0x55585c], [-.2, .2, .76, .775, .02, .18, 0x2a2b30], [.34, .52, .76, .84, -.1, .12, 0xd8cfb8], [.36, .5, .84, .9, -.08, .1, 0x8c3b2e]]) },
    tv: { mass: 22, hx: .62, hz: .22, g: solid([[-.62, .62, 0, .45, -.22, .22, 0x4a3524, 3], [-.52, .52, .52, 1.12, -.04, 0, 0x14151a], [-.48, .48, .56, 1.08, 0, .008, 0x33414f], [-.08, .08, .45, .52, -.06, .02, 0x2a2b30]]) },
    boxes: { mass: 9, hx: .3, hz: .28, g: solid([[-.3, .3, 0, .36, -.28, .28, 0xb59367], [-.31, .31, .3, .33, -.04, .04, 0xd8c49a], [-.22, .24, .36, .66, -.2, .2, 0xa8875c], [-.16, .1, .66, .88, -.12, .16, 0xc2a274]]) },
    crate: { mass: 12, hx: .26, hz: .22, g: solid([[-.26, .26, 0, .34, -.22, .22, 0xb08a58, 3], [-.27, .27, .12, .16, -.23, .23, 0x8a6a40, 3], [-.18, -.06, .34, .52, -.1, .02, 0x3f6b4a], [.04, .16, .34, .5, -.02, .1, 0x6b3a2a]]) },
    shelf: { mass: 45, hx: .62, hz: .2, g: solid([[-.62, -.58, 0, 1.85, -.2, .2, 0x4f3320, 3], [.58, .62, 0, 1.85, -.2, .2, 0x4f3320, 3], [-.58, .58, 0, 1.85, -.2, -.17, 0x3a2617, 3],
      ...[.08, .55, 1.02, 1.49].flatMap((y, row) => [[-.58, .58, y, y + .035, -.17, .2, 0x6b4a2e, 3], ...Array.from({ length: 7 }, (_, i) => { const h = .16 + ((i * 7 + row * 3) % 5) * .045, x = -.5 + i * .155; return [x, x + .11, y + .035, y + .035 + h, -.09, .09, [0x8c3b2e, 0x3f5b46, 0xc9a05a, 0x5a6470, 0xd8c6a0, 0x46695a, 0xa8552f][(i + row * 2) % 7]]; })]), [-.62, .62, 1.85, 1.9, -.2, .2, 0x4f3320, 3]]) },
    counter: { mass: 85, hx: .9, hz: .32, g: solid([[-.88, .88, 0, .96, -.28, .26, 0x2f4a3c, 3], [-.92, .92, .96, 1.02, -.32, .32, 0x8a5c38, 3], [-.8, -.06, .12, .84, .26, .275, 0x3c5c4b, 3], [.06, .8, .12, .84, .26, .275, 0x3c5c4b, 3], [.3, .66, 1.02, 1.3, -.16, .1, 0x35332f], [-.6, -.36, 1.02, 1.18, -.08, .12, 0xd8c6a0], [-.2, -.02, 1.02, 1.12, -.02, .14, 0xa4492c]]) },
  };
}

export const ROOMS = {
  salotto: { floor: [0x9a6440, 3], paint: 0xd9c7a2, things: [['sofa', .72, .45], ['tv', .25, .24], ['table', .5, 1.5], ['lamp', .95, .25], ['chair', .12, 1.4, Math.PI / 2], ['shelf', 1, 1.6, -Math.PI / 2]] },
  cucina: { floor: [0xb9a58c, 2], paint: 0xd8d2a8, things: [['fridge', .06, .34], ['stove', .34, .33], ['sink', .62, .32], ['dresser', .93, .27], ['table', .5, 1.5], ['chair', .2, 1.5, Math.PI / 2], ['chair', .8, 1.5, -Math.PI / 2]] },
  camera: { floor: [0x8a5a38, 3], paint: 0xc3b4cc, things: [['bed', .5, 1.05], ['wardrobe', .08, .31], ['dresser', .93, .27], ['lamp', .76, .22], ['chair', .15, 1.6, .6]] },
  bagno: { floor: [0xc3ccd0, 2], paint: 0xaecbd0, things: [['tub', .28, .38], ['toilet', .66, .36], ['sink', .9, .32], ['washer', .94, 1.3, -Math.PI / 2]] },
  sgabuzzino: { floor: [0x8d8a84, 2], paint: 0xb7b2a6, things: [['shelf', .1, .22], ['shelf', .5, .22], ['boxes', .82, .35, .3], ['boxes', .12, 1.2, -.4], ['washer', .93, 1.3, -Math.PI / 2], ['crate', .7, 1.3, .7], ['boxes', .4, 1.6, 1.1]] },
  studio: { floor: [0x7a5034, 3], paint: 0xc9a98a, things: [['desk', .3, .36], ['chair', .3, .95, Math.PI], ['shelf', .72, .22], ['shelf', .96, 1.4, -Math.PI / 2], ['lamp', .06, .25], ['boxes', .9, .35]] },
};
// Stable per building/floor/room seed when one is given; legacy callers without a seed keep the old random pick.
export function roomKind(not, seed) {
  const k = Object.keys(ROOMS).filter(n => n !== not);
  if (seed === undefined || seed === null) return k[Math.random() * k.length | 0];
  const s = Math.abs(Math.sin(seed * 917.3 + 17 * 12.9898) * 43758.5453) % 1;
  return k[Math.min(k.length - 1, s * k.length | 0)];
}

// How far into the building there is room, at u: the plan of the building (its solid part, under porticoes)
export function depthAt(wall, u, inPoly, others) {
  const b = wall.building, inside = (x, z) => (b.gf ? b.gf.g.some(p => inPoly(x, z, p)) : inPoly(x, z, b.p)) && !others.some(o => o !== wall && o.room && o.room.has(x, z));
  let d = 0; for (let w = .25; w <= 3.6; w += .2) { if (!inside(wall.px(u, w), wall.pz(u, w))) break; d = w; }
  return d;
}

// where the door in a room's far wall is
export const doorSpan = ({ u0, u1, seed }) => { const rnd = Math.abs(Math.sin(seed * 917.3 + 3 * 12.9898) * 43758.5453) % 1, a = u0 + .1 + rnd * Math.max(0, u1 - u0 - 1.4); return [a, a + 1.2]; };      // the player is .8 across

// ---- geometric holes in floors/ceilings (shared Slab polygons or legacy circles) ----------------
// Wall local (u,w) <-> world (x,z) for projecting world slab holes onto the room.
function wallLocal(wall) {
  const x0 = wall.px(0, 0), z0 = wall.pz(0, 0), x1 = wall.px(1, 0), z1 = wall.pz(1, 0), x2 = wall.px(0, 1), z2 = wall.pz(0, 1);
  const ux = x1 - x0, uz = z1 - z0, wx = x2 - x0, wz = z2 - z0, det = ux * wz - uz * wx || 1;
  return (x, z) => { const dx = x - x0, dz = z - z0; return [(dx * wz - dz * wx) / det, (ux * dz - uz * dx) / det]; };
}
function circleHole(h) {
  const r = [], n = 14, s = h.s || 0;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = h.r * (1 + .12 * Math.sin(a * 5 + s) + .08 * Math.sin(a * 9 + s * 2.3)); r.push([h.u + Math.cos(a) * rr, h.w + Math.sin(a) * rr]); }
  return r;
}
function slabHolesLocal(slab, toLocal) {
  const out = [];
  for (const h of slab?.holes || []) {
    if (!h || !h.length) continue;
    const ring = Array.isArray(h[0]) && typeof h[0][0] === 'number' ? h : Array.isArray(h[0]) && Array.isArray(h[0][0]) ? h[0] : null;
    if (!ring) continue;
    const r = ring.map(q => { const [u, w] = toLocal(q[0], q[1]); return [u, w]; });
    if (r.length >= 3) out.push(r);
  }
  return out;
}
// Polygons are rings of [u,w] points in the room's local frame. Same polygon = geometry, hit-test and support.
function clipRingHalf2(ring, axis, val, keepLess) {
  const out = []; if (!ring.length) return out;
  const inside = p => keepLess ? p[axis] <= val + 1e-9 : p[axis] >= val - 1e-9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], ia = inside(a), ib = inside(b);
    if (ia !== ib) { const d = b[axis] - a[axis], t = d ? (val - a[axis]) / d : 0, k = 1 - t; out.push([a[0] * k + b[0] * t, a[1] * k + b[1] * t]); }
    if (ib) out.push([b[0], b[1]]);
  }
  return out;
}
function clipToRect(ring, x0, x1, y0, y1) {
  let r = clipRingHalf2(ring, 0, x0, false); if (r.length < 3) return [];
  r = clipRingHalf2(r, 0, x1, true); if (r.length < 3) return [];
  r = clipRingHalf2(r, 1, y0, false); if (r.length < 3) return [];
  r = clipRingHalf2(r, 1, y1, true); return r.length >= 3 ? r : [];
}
function overlapArea(x0, x1, y0, y1, holes) {
  let a = 0;
  for (const h of holes) { const q = clipToRect(h, x0, x1, y0, y1); if (q.length >= 3) a += Math.abs(ringArea2(q)); }
  return a;
}
function pointInPoly2(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
// Emit rectangles covering the cell minus the holes, cutting along the hole outline (tiny conservative margin).
function emitOutside(x0, x1, y0, y1, holes, emit, depth = 0) {
  if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5) return;
  if (!holes.length) { emit(x0, x1, y0, y1); return; }
  const area = (x1 - x0) * (y1 - y0), ov = overlapArea(x0, x1, y0, y1, holes);
  if (ov > area - 1e-7) return;
  const cornersInside = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => holes.some(h => pointInPoly2(p[0], p[1], h)));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, centerInside = holes.some(h => pointInPoly2(cx, cy, h));
  if (ov < 1e-7 && !centerInside && !cornersInside.some(Boolean)) { emit(x0, x1, y0, y1); return; }
  if (depth >= 6 || Math.min(x1 - x0, y1 - y0) < .012) {
    // never leave a piece crossing a hole: only emit if none of its corners/centre is inside
    if (!cornersInside.some(Boolean) && !centerInside) emit(x0, x1, y0, y1);
    return;
  }
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  emitOutside(x0, xm, y0, ym, holes, emit, depth + 1);
  emitOutside(xm, x1, y0, ym, holes, emit, depth + 1);
  emitOutside(x0, xm, ym, y1, holes, emit, depth + 1);
  emitOutside(xm, x1, ym, y1, holes, emit, depth + 1);
}
// Intervals along the w axis at a given u covered by any hole polygon.
function holeIntervalsAtU(holes, u) {
  const list = [];
  for (const r of holes) {
    const ws = [];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[j], b = r[i];
      if ((a[0] > u) !== (b[0] > u)) ws.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]));
    }
    ws.sort((a, b) => a - b);
    for (let i = 0; i + 1 < ws.length; i += 2) list.push([ws[i], ws[i + 1]]);
  }
  return list;
}
function subtractIntervals(list, lo, hi) {
  const out = []; let at = lo;
  list.sort((a, b) => a[0] - b[0]);
  for (const [s, e] of list) { if (e <= at || s >= hi) continue; if (s > at + 1e-4) out.push([at, Math.min(hi, s)]); at = Math.max(at, e); }
  if (hi > at + 1e-4) out.push([at, hi]);
  return out;
}

// The room itself. opt: { u0, u1, D, H, shop, seed }. Floor follows the ground; level of the walls likewise.
// opt.floorSlab / opt.ceilSlab (or opt.slabs.floor/ceiling, opt.slab): shared Slab records whose holes are cut geometrically;
// legacy opt.floorHoles/opt.ceilHoles circles still work.
export function buildRoom(ctx, wall, material, opt) {
  const { u0, u1, D, H, shop, seed, w0: from = THICK, door = null, y0 = 0 } = opt, kind = ROOMS[opt.type], rnd = k => Math.abs(Math.sin(seed * 917.3 + k * 12.9898) * 43758.5453) % 1;
  const P = [], N = [], K = [], Q = [], paint = kind ? C(kind.paint) : PLASTER[(rnd(1) * PLASTER.length) | 0];
  // a face, cut in strips deep-wards and darkened towards the back
  const quad = (a, b, c, d, n, colour, pat, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { const v = [a, b, c, d][k], [u, y, w] = v, x = wall.px(u, w), z = wall.pz(u, w), shade = 1 - .42 * Math.min(1, Math.max(0, w - THICK) / 3) - (y > H - .35 || y < .02 ? .08 : 0);
    P.push(x, y + y0, z); N.push(wall.tx * n[0] - wall.nx * n[2], n[1], wall.tz * n[0] - wall.nz * n[2]); K.push(colour.r * shade, colour.g * shade, colour.b * shade); Q.push(...uv(u, y, w), pat); } };
  const nd = 4, nu = Math.max(1, Math.round((u1 - u0) / 1.1)), floor = C(shop ? 0xa79a86 : kind ? kind.floor[0] : 0x9a6440), deep = from > THICK, ceil = C(0xa9a092), skirt = C(0x5a4232);
  // floor and ceiling are cut geometrically against the shared slab hole polygons (or legacy circles)
  const toLocal = wallLocal(wall);
  const floorSlab = opt.floorSlab || opt.slabs?.floor || opt.slab || null, ceilSlab = opt.ceilSlab || opt.slabs?.ceiling || opt.slab || null;
  const floorHoles = [...slabHolesLocal(floorSlab, toLocal), ...(opt.floorHoles || []).map(circleHole)];
  const ceilHoles = [...slabHolesLocal(ceilSlab, toLocal), ...(opt.ceilHoles || []).map(circleHole)];
  { const wA = deep ? from : 0, nw = Math.max(2, Math.ceil((D - wA) / .55)), nU = Math.max(2, Math.ceil((u1 - u0) / .55));
    for (let i = 0; i < nw; i++) { const w0 = wA + (D - wA) * i / nw, w1 = wA + (D - wA) * (i + 1) / nw;
      for (let j = 0; j < nU; j++) { const a = u0 + (u1 - u0) * j / nU, b = u0 + (u1 - u0) * (j + 1) / nU;
        emitOutside(a, b, w0, w1, floorHoles, (x0, x1, y0, y1) => quad([x0, .03, y0], [x1, .03, y0], [x1, .03, y1], [x0, .03, y1], [0, 1, 0], floor, shop ? 2 : kind ? kind.floor[1] : 3, (u, y, w) => [u, w]));
        if (w1 > THICK) emitOutside(a, b, Math.max(THICK, w0), w1, ceilHoles, (x0, x1, y0, y1) => quad([x0, H, y0], [x1, H, y0], [x1, H, y1], [x0, H, y1], [0, -1, 0], ceil, 0, (u, y, w) => [u, w])); } } }
  for (let i = deep ? 1 : 0; i < nd; i++) { const w0 = i ? from + (D - from) * (i - 1) / (nd - 1) : 0, w1 = i ? from + (D - from) * i / (nd - 1) : THICK;
    if (!i) continue;
    for (const [u, n] of [[u0, 1], [u1, -1]]) {
      quad([u, -.35, w0], [u, -.35, w1], [u, H, w1], [u, H, w0], [n, 0, 0], paint, 0, (a, y, w) => [w, y]);
      quad([u + n * .012, 0, w0], [u + n * .012, 0, w1], [u + n * .012, .11, w1], [u + n * .012, .11, w0], [n, 0, 0], skirt, 3, (a, y, w) => [w, y]);
      const uo = u - n * .14;      // outer face: walls are thick masonry, not paper sheets
      quad([uo, -.35, w0], [uo, -.35, w1], [uo, H, w1], [uo, H, w0], [-n, 0, 0], paint, 0, (a, y, w) => [w, y]);
      quad([u, H, w0], [uo, H, w0], [uo, H, w1], [u, H, w1], [0, -1, 0], paint, 0, (a, y, w) => [w, y]);
    } }
  // the far wall, whole or with a ragged opening knocked through it: door = [a, b], walkable up to head height
  const wallPiece = (a, b, y0, y1, colour = paint) => quad([a, y0, D], [b, y0, D], [b, y1, D], [a, y1, D], [0, 0, -1], colour, 0, (u, y) => [u, y]);
  const openings = (opt.doors && opt.doors.length ? opt.doors : door ? [door] : []).filter(Boolean).sort((a, b) => a[0] - b[0]);
  if (!openings.length) wallPiece(u0, u1, -.35, H);
  else if (opt.clean && openings.length === 1) {      // opened by its handle: a square doorway with its frame, the leaf swung through
    const [a, b] = openings[0]; wallPiece(u0, a, -.35, H); wallPiece(b, u1, -.35, H); wallPiece(a, b, 2.12, H);
    const frame = (p, q, y0, y1) => quad([p, y0, D - .03], [q, y0, D - .03], [q, y1, D - .03], [p, y1, D - .03], [0, 0, -1], skirt, 3, (u, y) => [u, y]);
    frame(a - .08, a, 0, 2.2); frame(b, b + .08, 0, 2.2); frame(a, b, 2.12, 2.2);
    quad([a + .02, .04, D], [a + .02, .04, D + .86], [a + .02, 2.1, D + .86], [a + .02, 2.1, D], [1, 0, 0], C(0x7a5638), 3, (u, y, w) => [w, y]);
  }
  else {      // any number of ragged blast openings along the far wall, each a different torn oval, not a door
    let prev = u0, k = 0;
    for (const [oa, ob] of openings) {
      const a = Math.max(u0, Math.min(u1, oa)), b = Math.max(a, Math.min(u1, ob));
      if (a - prev > .02) wallPiece(prev, a, -.35, H);
      if (b - a > .05) {
        const span = b - a, mid = (a + b) / 2, kk = seed * 13.7 + k * 91.3;
        const cy = 1.05 + rnd(kk + 1) * .45, ry = Math.min((H - .25 - cy), .55 + span * .25 + rnd(kk + 2) * .25), rx = Math.max(.12, span * .5);
        const jag = (t, j) => (rnd(t * 11.3 + kk + j * 7.1) - .5) * .18;
        for (let u = a; u < b - .005;) {
          const wd = Math.min(b - u, .11 + rnd(u * 53 + kk) * .14), uc = u + wd / 2, x = (uc - mid) / rx;
          if (Math.abs(x) < .995) {
            const dy = ry * Math.sqrt(Math.max(0, 1 - x * x)), top = Math.min(H - .04, cy + dy + jag(uc, 1)), bot = Math.max(0, cy - dy * (1.05 + .15 * rnd(kk + 5)) + jag(uc, 2));
            const low = bot < .14 ? 0 : bot;
            if (low > .02) wallPiece(u, u + wd, -.35, low);
            if (top < H - .02) wallPiece(u, u + wd, top, H);
            // burnt, broken rim and the thickness of the masonry seen through the hole
            const soot = C(0x241c17), rim = C(0x7d4b36), sw = .11 + rnd(uc * 9 + kk) * .08;
            if (top + sw < H - .02) quad([u, top, D + .002], [u + wd, top, D + .002], [u + wd, top + sw, D + .002], [u, top + sw, D + .002], [0, 0, -1], soot, 0, (a, y) => [a, y]);
            if (low > .02 && low - sw > 0) quad([u, low - sw, D + .002], [u + wd, low - sw, D + .002], [u + wd, low, D + .002], [u, low, D + .002], [0, 0, -1], soot, 0, (a, y) => [a, y]);
            // exposed brick thickness along the opening rim
            quad([u, top, D], [u + wd, top, D], [u + wd, top, D + .14], [u, top, D + .14], [0, 1, 0], rim, 1, (a, y, w) => [a, w]);
            if (low > .02) quad([u, low, D], [u + wd, low, D], [u + wd, low, D + .14], [u, low, D + .14], [0, -1, 0], rim, 1, (a, y, w) => [a, w]);
          } else wallPiece(u, u + wd, -.35, H);
          u += wd;
        }
      }
      prev = Math.max(prev, b); k++;
    }
    if (u1 - prev > .02) wallPiece(prev, u1, -.35, H);
  }
  const panel = (a, b, y0, y1, colour, pat = 0, out = .02) => quad([a, y0, D - out], [b, y0, D - out], [b, y1, D - out], [a, y1, D - out], [0, 0, -1], colour, pat, (u, y) => [u, y]);
  if (!openings.length) {      // on the back wall: a door, pictures or shop posters
    quad([u0, 0, D - .012], [u1, 0, D - .012], [u1, .11, D - .012], [u0, .11, D - .012], [0, 0, -1], skirt, 3, (u, y) => [u, y]);
    const dx = doorSpan(opt)[0]; panel(dx - .07, dx + .97, 0, 2.17, skirt, 3, .018); panel(dx, dx + .9, 0, 2.1, C(0x7a5638), 3, .03); panel(dx + .72, dx + .8, 1.0, 1.06, C(0xc4a05a), 0, .045);
    for (let k = 0, u = u0 + .3; u < u1 - .9; u += 1.05 + rnd(k) * .5, k++) { if (u + .7 > dx - .15 && u < dx + 1.05) continue; const y = 1.35 + rnd(k + 9) * .25, w = .4 + rnd(k + 4) * .3, h = .3 + rnd(k + 6) * .35;
      panel(u - .04, u + w + .04, y - .04, y + h + .04, C(shop ? 0x8c3b2e : 0x4a3018), 3, .025); panel(u, u + w, y, y + h, C([0x6d8a86, 0xc9a05a, 0x46695a, 0xd8cfb8][k % 4]), 0, .035); }
  }
  if (D - from > 2) for (const [u, n, at] of [[u0, 1, .3], [u1, -1, .65]]) {
    const w0 = from + (D - from - 1) * at, leaf = (p, q, y1, colour, out) => quad([u + n * out, 0, p], [u + n * out, 0, q], [u + n * out, y1, q], [u + n * out, y1, p], [n, 0, 0], colour, 3, (a, y, w) => [w, y]);
    leaf(w0 - .07, w0 + .97, 2.17, skirt, .018); leaf(w0, w0 + .9, 2.1, C(0x7a5638), .03);
    quad([u + n * .045, 1, w0 + .72], [u + n * .045, 1, w0 + .8], [u + n * .045, 1.06, w0 + .8], [u + n * .045, 1.06, w0 + .72], [n, 0, 0], C(0xc4a05a), 0, (a, y, w) => [w, y]);
  }
  // the joists of the floor above, running in from the street wall, cut where a ceiling hole has been blown
  { const jStart = from + .75, jEnd = D - .05;
    for (let u = u0 + .35; u < u1 - .2; u += .55) {
      // subtract the hole intervals across the beam width (u ± .06), conservatively
      const cut = [];
      for (const uu of [u - .07, u, u + .07]) cut.push(...holeIntervalsAtU(ceilHoles, uu).map(([a, b]) => [a - .025, b + .025]));
      for (const [w, we] of subtractIntervals(cut, jStart, jEnd)) {
        if (we - w < .015) continue;
        quad([u - .06, H - .15, w], [u + .06, H - .15, w], [u + .06, H - .15, we], [u - .06, H - .15, we], [0, -1, 0], skirt, 3, (a, y, d) => [d, a]);
        for (const [e, n] of [[u - .06, -1], [u + .06, 1]]) quad([e, H - .15, w], [e, H - .15, we], [e, H, we], [e, H, w], [n, 0, 0], skirt, 3, (a, y, d) => [d, y]);
        // close the sawn ends next to a hole so a beam cut in two is not hollow
        if (w > jStart + .005) quad([u - .06, H - .15, w], [u + .06, H - .15, w], [u + .06, H, w], [u - .06, H, w], [0, 0, 1], skirt, 3, (a, y, d) => [a, y]);
        if (we < jEnd - .005) quad([u - .06, H - .15, we], [u + .06, H - .15, we], [u + .06, H, we], [u - .06, H, we], [0, 0, -1], skirt, 3, (a, y, d) => [a, y]);
      }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', P], ['normal', N], ['color', K], ['aQ', Q]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1)); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; mesh.frustumCulled = true; mesh.userData.breachRoom = true; return mesh;
}

// Furniture that has been through a blast: the same shapes with their colours blackened or greyed with plaster dust. Two
// copies of the colour attribute for each kind of piece, made the first time and shared: the piece changes attribute, not
// material, so no new draw and no new shader.
const scorched = new WeakMap(), greyed = new WeakMap();
export function soil(mesh, burnt) {
  const g = mesh.geometry, now = g.attributes.color; if (!now || g.userData.burnt) return false;
  const clean = g.userData.clean ||= now, cache = burnt ? scorched : greyed;
  let dirty = cache.get(clean);
  if (!dirty) {
    const a = clean.array.slice();
    for (let i = 0; i < a.length; i += 3) {
      const h = Math.sin(i * 12.9898 + 4.1) * 43758.5453, n = h - Math.floor(h);      // blotchy, not a flat coat
      if (burnt) { const k = .07 + n * n * .28; a[i] = a[i] * k + .012; a[i + 1] = a[i + 1] * k * .9 + .009; a[i + 2] = a[i + 2] * k * .85 + .008; }
      else { const k = .3 + n * .3; a[i] += (.36 - a[i]) * k; a[i + 1] += (.33 - a[i + 1]) * k; a[i + 2] += (.28 - a[i + 2]) * k; }
    }
    cache.set(clean, dirty = new THREE.BufferAttribute(a, 3));
  }
  g.setAttribute('color', dirty); g.userData.burnt = burnt;
  return true;
}

// Furniture, standing clear of the broken wall. Each piece is its own object and a physical prop.
export function furnish(ctx, wall, material, group, opt) {
  const { u0, u1, D, shop, seed, w0: from = THICK, y0 = 0 } = opt, F = furniture(), out = [], taken = Array.isArray(opt.taken) ? opt.taken.map(t => t.slice()) : [], rnd = k => Math.abs(Math.sin(seed * 517.7 + k * 78.233) * 24634.6345) % 1;
  if (D - from < 1.15) return out;
  // on a steep street the floor follows the hill, and nothing would stand straight on it
  const hs = [[u0, from], [u1, from], [u0, D], [u1, D]].map(([u, w]) => ctx.geo.height?.(wall.px(u, w), wall.pz(u, w)) ?? 0); if (Math.max(...hs) - Math.min(...hs) > .45) return out;
  const yawIn = Math.atan2(wall.nx, wall.nz);      // local +z looks back at the street
  { const [a, b] = doorSpan(opt); taken.push([(a + b) / 2, D - .45, .5, .5]); }
  const place = (name, u, w, turn = 0) => [0, .7, -.7, 1.4, -1.4].some(d => put(name, u + d, w, turn));
  const put = (name, u, w, turn) => {
    const f = F[name], across = Math.abs(Math.sin(turn)) > .5, hu = across ? f.hz : f.hx, hw = across ? f.hx : f.hz;
    u = Math.max(u0 + hu + .06, Math.min(u1 - hu - .06, u)); w = Math.max(from + .3 + hw, Math.min(D - hw - .05, w));
    if (u - hu < u0 || u + hu > u1 || w - hw < from + .25 || taken.some(t => Math.abs(t[0] - u) < t[2] + hu + .04 && Math.abs(t[1] - w) < t[3] + hw + .04)) return false;
    if (opt.contains && (!opt.contains(u - hu, w - hw) || !opt.contains(u + hu, w - hw) || !opt.contains(u - hu, w + hw) || !opt.contains(u + hu, w + hw))) return false;
    taken.push([u, w, hu, hw]);
    const x = wall.px(u, w), z = wall.pz(u, w), ground = ctx.geo.height?.(x, z) ?? 0, g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(f.g.attributes)) g.setAttribute(n, a);
    g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(f.g.attributes.position.count).fill(ground + 4096), 1)); g.boundingSphere = f.g.boundingSphere;
    // opt.base is the drawn floor surface (C rooms already draw the floor at floorY); legacy rooms draw it at .03 + y0
    const m = new THREE.Mesh(g, material); m.position.set(x, opt.base !== undefined ? opt.base : .035 + y0, z); m.rotation.y = yawIn + turn; m.userData.breachRoom = true; group.add(m);
    const prop = registerProp(ctx, m, { mass: f.mass, yaw: yawIn + turn }); out.push({ mesh: m, prop }); return true;
  };
  const mid = (u0 + u1) / 2, k = rnd(2) < .5 ? -1 : 1;
  const kind = !shop && ROOMS[opt.type];
  if (kind) {      // mirrored or not, and a little different per room (same seed = same room)
    let idx = 0;
    for (const [name, u, back, turn = 0] of kind.things) { const t = k < 0 ? 1 - u : u, a = idx++, r1 = rnd(200 + a * 3), r2 = rnd(201 + a * 3), r3 = rnd(202 + a * 3);
      place(name, u0 + (u1 - u0) * t + (r1 - .5) * .25, D - back - r2 * .08, turn * k + (turn ? 0 : (r3 - .5) * .06)); }
    return out;
  }
  if (shop) { place('shelf', u0 + .8, D - .26); place('shelf', u1 - .8, D - .26); place('shelf', mid, D - .26); place('counter', mid + k * .6, D - 1.05); place('crate', u0 + .5, 1.2, .4); place('crate', u1 - .5, D - 1, -.3); place('chair', mid + k * 1.6, D - .8, .2); place('shelf', k > 0 ? u1 : u0, 1.5, -k * Math.PI / 2); }
  else { place('dresser', mid - k * 1.3, D - .3); place('sofa', mid + k * 1.3, D - .45); place('lamp', mid + k * 2.5, D - .3); place('table', mid - k * .3, Math.min(D - 1.2, 1.55)); place('chair', mid - k * 1.25, Math.min(D - 1.2, 1.55), Math.PI / 2); place('chair', mid + k * .65, Math.min(D - 1.2, 1.55), -Math.PI / 2); place('crate', k > 0 ? u0 + .4 : u1 - .4, 1.3, .5); place('shelf', k > 0 ? u1 : u0, D - 1.6, -k * Math.PI / 2); }
  return out;
}

// ---- C spaces: rooms built from the deterministic plan polygons (lib/breach-spaces.js) ----
function spaceRings(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0][0] === 'number') return [poly];
  if (Array.isArray(poly[0][0])) return poly.filter(r => r && r.length >= 3);
  return [];
}
function ringArea2(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; }
function pointInRing2(x, z, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function pointInRings2(x, z, rings) {
  if (!rings?.length || !pointInRing2(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing2(x, z, rings[i])) return false;
  return true;
}
function flatTriangles(rings, holes) {
  const outer = rings[0]; if (!outer || outer.length < 3) return [];
  const tris = triangulatePolygon(outer.map(p => [p[0], p[1]]));
  const holePolys = [...rings.slice(1), ...(holes || [])].map(h => spaceRings(h)[0]).filter(r => r && r.length >= 3);
  if (!holePolys.length) return tris;
  const holeTris = [];
  let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
  for (const h of holePolys) for (const t of triangulatePolygon(h)) { holeTris.push(t); for (const p of t) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); bz0 = Math.min(bz0, p[1]); bz1 = Math.max(bz1, p[1]); } }
  const obb = { x0: bx0, y0: bz0, x1: bx1, y1: bz1 };
  const out = [];
  for (const tri of tris) {
    const pieces = subtractOpenings(tri, holeTris, obb);
    for (const piece of pieces) {
      if (!piece || piece.length < 3) continue;
      const sub = triangulatePolygon(piece);
      for (const t of sub) if (Math.abs(polygonArea(t)) > 1e-8) out.push(t);
    }
  }
  return out;
}
function flatMesh(tris, y, colour, up, pat, material) {
  const P = [], N = [], K = [], Q = [], G = [], C = new THREE.Color(colour);
  for (const tri of tris) for (const p of tri) {
    P.push(p[0], y, p[1]); N.push(0, up, 0); K.push(C.r, C.g, C.b); Q.push(p[0], p[1], pat); G.push(0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material); m.matrixAutoUpdate = false; m.userData.breachRoom = true; return m;
}
function doorGaps(a, b, doors) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L, nx = -tz, nz = tx;
  const out = [];
  for (const d of doors || []) {
    if (!d || !d.a || !d.b) continue;
    const da = Math.abs((d.a[0] - a[0]) * nx + (d.a[1] - a[1]) * nz), db = Math.abs((d.b[0] - a[0]) * nx + (d.b[1] - a[1]) * nz);
    if (da > .12 || db > .12) continue;
    let u0 = (d.a[0] - a[0]) * tx + (d.a[1] - a[1]) * tz, u1 = (d.b[0] - a[0]) * tx + (d.b[1] - a[1]) * tz;
    if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
    u0 = Math.max(0, u0); u1 = Math.min(L, u1);
    if (u1 - u0 < .15) continue;
    out.push({ u0, u1, y0: d.y0 ?? 0, y1: d.y1 ?? 0 });
  }
  out.sort((x, y) => x.u0 - y.u0);
  return out;
}
function holeIntervalsAtY(holes, y) {
  const list = [];
  for (const ring of holes || []) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    const xs = [];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1e-4) list.push([xs[i], xs[i + 1]]);
  }
  return list;
}
function solidIntervalsAtY(holes, L, y) {
  const cut = holeIntervalsAtY(holes, y).map(([a, b]) => [Math.max(0, a), Math.min(L, b)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [a, b] of cut) { if (a > at + .01) out.push([at, a]); at = Math.max(at, b); }
  if (L > at + .01) out.push([at, L]);
  return out;
}
// Vertical wall face of one polygon edge: rectangle [0,L] x [floorY,ceilY] minus the store openings (u,y)
// so rendered walls never block a through opening.
function wallTriangles(L, y0, y1, holes) {
  const rect = [[0, y0], [L, y0], [L, y1], [0, y1]];
  const base = triangulatePolygon(rect);
  if (!holes || !holes.length) return base;
  const holeTris = [];
  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  for (const h of holes) {
    if (!Array.isArray(h) || h.length < 3) continue;
    for (const t of triangulatePolygon(h)) {
      holeTris.push(t);
      for (const p of t) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); }
    }
  }
  if (!holeTris.length) return base;
  const obb = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
  const out = [];
  for (const tri of base) {
    for (const piece of subtractOpenings(tri, holeTris, obb)) {
      if (!piece || piece.length < 3) continue;
      for (const t of triangulatePolygon(piece)) if (Math.abs(polygonArea(t)) > 1e-8) out.push(t);
    }
  }
  return out;
}
function pointInTris(x, y, tris) {
  for (const [a, b, c] of tris) {
    const p = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), q = (c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0]), r = (a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (x - c[0]);
    if (p >= 0 && q >= 0 && r >= 0 || p <= 0 && q <= 0 && r <= 0) return true;
  }
  return false;
}
function paintHexFor(space, type) {
  const kind = ROOMS[type || roomKind(null, space.seed)];
  return kind?.paint ?? 0xd9c7a2;
}
// How far one can go from (x, z) towards (dx, dz), unit, before meeting the outline again.
function reach(rings, x, z, dx, dz) {
  let best = Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], ex = b[0] - a[0], ez = b[1] - a[1], det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-9) continue;
    const t = ((a[0] - x) * ez - (a[1] - z) * ex) / det, k = ((a[0] - x) * dz - (a[1] - z) * dx) / det;
    if (t > .02 && k >= 0 && k <= 1 && t < best) best = t;
  }
  return best;
}
// Walls of a C Space: same polygon rings, cut by opt.edgeHoles(a,b,ringIndex) when the spatial model supplies openings.
// A wall is never drawn on the line of its edge (that is the plane of the facade, or the face of the room next door):
// opt.edgeInset(a,b,ringIndex) says how far inside the room its face stands. An outside wall stands behind the facade's
// thickness; a partition is half of a real wall, and draws the other half too where the next room is not built
// (opt.edgeBacks(a,b) gives the stretches [u0,u1]). Broken partitions show their brick section.
export const PARTITION = .075, OUTER = .3;      // half a partition, and the depth of the outside wall's inner face
export function buildSpaceWalls(space, material, opt = {}) {
  const rings = spaceRings(space.polygon);
  const floorY = opt.floorY ?? space.y0 + .012;
  const ceilY = opt.ceilY ?? Math.max(floorY + 1.2, space.y1 - .012);
  const type = opt.type || roomKind(null, space.seed);
  const paintHex = paintHexFor(space, type);
  const P = [], N = [], K = [], Q = [], G = [], C = new THREE.Color(paintHex), skirtC = new THREE.Color(0x5a4232), brickC = new THREE.Color(0x9c4830), woodC = new THREE.Color(0x6b4a30);
  const sh = .9;
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    let area2 = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area2 += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    const inSign = (area2 >= 0 ? 1 : -1) * (ri ? -1 : 1);
    const edges = ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), tx = dx / (L || 1), tz = dz / (L || 1);
      const inset = L < .05 ? 0 : (opt.edgeInset ? opt.edgeInset(a, b, ri) : { d: PARTITION, partition: true });
      const inx = -tz * inSign, inz = tx * inSign;
      // never thicker than the room is wide there, or the face would come out of the other side of the house
      let d = inset?.d || 0;
      for (const k of [.05, .35, .65, .95]) d = Math.min(d, .45 * reach(rings, a[0] + dx * k, a[1] + dz * k, inx, inz));
      return { a, b, L, tx, tz, inx, inz, d, partition: !!inset?.partition };
    });
    // where the two inset lines meet at each corner
    const corner = i => {
      const e = edges[(i + edges.length - 1) % edges.length], f = edges[i], v = ring[i];
      const p = [v[0] + f.inx * f.d, v[1] + f.inz * f.d], o = [v[0] + e.inx * e.d, v[1] + e.inz * e.d], det = e.tx * f.tz - e.tz * f.tx;
      if (Math.abs(det) < .05) return p;
      const t = ((p[0] - o[0]) * f.tz - (p[1] - o[1]) * f.tx) / det, x = o[0] + e.tx * t, z = o[1] + e.tz * t;
      // a mitre that would leave the room (a sharp or slanting corner) is not drawn out to its point
      return Math.hypot(x - v[0], z - v[1]) > 1 || !pointInRings2(x, z, rings) ? [v[0], v[1]] : [x, z];
    };
    for (let i = 0; i < ring.length; i++) {
      const e = edges[i]; if (e.L < .05) continue;
      const { a, b, L, tx, tz, inx, inz, d, partition } = e;
      let holes;
      if (opt.edgeHoles) holes = opt.edgeHoles(a, b, ri) || [];
      else {
        const gaps = ri === 0 ? doorGaps(a, b, space.doors) : [];
        holes = gaps.filter(g => g && g.y1 - g.y0 > .02).map(g => Object.assign([[g.u0, g.y0], [g.u1, g.y0], [g.u1, g.y1], [g.u0, g.y1]], { door: true }));
      }
      if (opt.edgeSkip && opt.edgeSkip(a, b, ri)) continue;
      // the inset face, in the u coordinate of the edge
      const c0 = corner(i), c1 = corner((i + 1) % ring.length);
      const ua = (c0[0] - a[0]) * tx + (c0[1] - a[1]) * tz, ub = (c1[0] - a[0]) * tx + (c1[1] - a[1]) * tz;
      if (ub - ua < .03) continue;
      const nx = inx, nz = inz;
      // what is left of the wall between two ends: the faces are drawn from it, and the broken edges are kept only by it
      const left = (u0, u1) => wallTriangles(u1 - u0, floorY, ceilY, holes.map(h => h.map(q => [q[0] - u0, q[1]]))).map(t => t.map(([u, y]) => [u + u0, y]));
      const standing = left(ua, ub);
      const face = (u0, u1, depth, facing) => {
        if (u1 - u0 < .02) return;
        for (const tri of u0 === ua && u1 === ub ? standing : left(u0, u1)) for (const [u, y] of tri) {
          const px = a[0] + tx * u + inx * depth, pz = a[1] + tz * u + inz * depth;
          P.push(px, y, pz); N.push(nx * facing, 0, nz * facing); K.push(C.r * sh, C.g * sh, C.b * sh); Q.push(px + pz, y, 0); G.push(0);
        }
      };
      face(ua, ub, d, 1);
      const backs = partition ? (opt.edgeBacks ? opt.edgeBacks(a, b, ri) : [[0, L]]) : [];
      for (const [u0, u1] of backs) face(u0, u1, -d, -1);
      if (partition) for (const hole of holes) {      // the section of the wall along the outline of what was knocked out
        const col = hole.door ? woodC : brickC, pat = hole.door ? 3 : 1;
        let turn = 0; for (let k = 0, j = hole.length - 1; k < hole.length; j = k++) turn += hole[j][0] * hole[k][1] - hole[k][0] * hole[j][1];
        turn = turn > 0 ? 1 : -1;      // which side of each edge is outside the hole
        for (let k = 0; k < hole.length; k++) {
          const p = hole[k], q = hole[(k + 1) % hole.length];
          const du = q[0] - p[0], dy = q[1] - p[1];
          let t0 = 0, t1 = 1;      // only the part of this side that lies inside the wall
          for (const [v, dv, lo, hi] of [[p[0], du, ua, ub], [p[1], dy, floorY, ceilY]]) {
            if (Math.abs(dv) < 1e-9) { if (v <= lo + .004 || v >= hi - .004) t1 = -1; continue; }
            const s0 = (lo - v) / dv, s1 = (hi - v) / dv; t0 = Math.max(t0, Math.min(s0, s1)); t1 = Math.min(t1, Math.max(s0, s1));
          }
          if (t1 - t0 <= 1e-4) continue;
          const cu = p[0] + du * t0, cy = p[1] + dy * t0, eu = du * (t1 - t0), ey = dy * (t1 - t0), span = Math.hypot(eu, ey);
          // a section exists only where drawn wall is left to carry it, a step outside this hole: holes that touch or
          // overlap would otherwise leave upright and ragged strips of bricks hanging in the gap
          const ou = turn * dy / (Math.hypot(du, dy) || 1), oy = -turn * du / (Math.hypot(du, dy) || 1);
          const held = s => pointInTris(cu + eu * s + ou * .03, cy + ey * s + oy * .03, standing);
          for (const [s0, s1] of visibleSpans(span, held)) {
            const u0 = cu + eu * s0, y0 = cy + ey * s0, u1 = cu + eu * s1, y1 = cy + ey * s1, mid = (u0 + u1) / 2;
            const deep = backs.some(([m, n]) => mid >= m && mid <= n) ? -d : 0;      // to the other face, or to the half of the next room
            if (Math.hypot(u1 - u0, y1 - y0) < .04) continue;      // a chip of section too small to have anything behind it
            const len = Math.hypot(u1 - u0, y1 - y0) || 1, ex = (y1 - y0) / len, ny = -(u1 - u0) / len;
            for (const [u, y, w] of [[u0, y0, d], [u1, y1, d], [u1, y1, deep], [u0, y0, d], [u1, y1, deep], [u0, y0, deep]]) {
              P.push(a[0] + tx * u + inx * w, y, a[1] + tz * u + inz * w); N.push(tx * ex, ny, tz * ex); K.push(col.r, col.g, col.b); Q.push(u + w, y, pat); G.push(0);
            }
          }
        }
      }
      // skirting board along the solid stretches of the wall at floor level (cut at doorways and blast openings)
      const off = d + .014, skH = .11;
      for (let [s0, s1] of solidIntervalsAtY(holes, L, floorY + skH * .5)) {
        s0 = Math.max(s0, ua); s1 = Math.min(s1, ub);
        if (s1 - s0 < .06) continue;
        const p0x = a[0] + tx * s0 + inx * off, p0z = a[1] + tz * s0 + inz * off;
        const p1x = a[0] + tx * s1 + inx * off, p1z = a[1] + tz * s1 + inz * off;
        const yb = floorY, yt = floorY + skH;
        const quad = [[p0x, yb, p0z], [p1x, yb, p1z], [p1x, yt, p1z], [p0x, yt, p0z]];
        for (const idx of [0, 1, 2, 0, 2, 3]) {
          const [px, py, pz] = quad[idx];
          P.push(px, py, pz); N.push(inx, 0, inz); K.push(skirtC.r, skirtC.g, skirtC.b); Q.push(px + pz, py, 3); G.push(0);
        }
        // top bevel of the skirting so its edge reads as a real board
        const top = [[p0x, yt, p0z], [p1x, yt, p1z], [p1x, yt + .012, p1z], [p0x, yt + .012, p0z]];
        for (const idx of [0, 1, 2, 0, 2, 3]) {
          const [px, py, pz] = top[idx];
          P.push(px, py, pz); N.push(0, 1, 0); K.push(skirtC.r * 1.12, skirtC.g * 1.12, skirtC.b * 1.12); Q.push(px + pz, py, 3); G.push(0);
        }
      }
    }
  }
  if (!P.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1)); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; mesh.userData.breachRoom = true; mesh.name = 'breach-space-walls';
  return mesh;
}
// Room mesh of a C Space: floor and ceiling are separate meshes (they are registered as faces of the shared
// Slab records so B cuts them with the same holes), walls follow the polygon and leave doors/openings open.
export function buildSpaceRoom(ctx, space, material, opt = {}) {
  const rings = spaceRings(space.polygon);
  const floorY = opt.floorSlab ? opt.floorSlab.y1 + .012 : space.y0 + .012;
  const ceilY = opt.ceilSlab ? opt.ceilSlab.y0 - .012 : Math.max(floorY + 1.2, space.y1 - .012);
  const type = opt.type || roomKind(null, space.seed);
  const kind = ROOMS[type];
  const floorHex = kind ? kind.floor[0] : 0x9a6440, floorPat = kind ? kind.floor[1] : 3;
  const floorHoles = opt.applyHoles ? (opt.floorSlab?.holes || []) : [];
  const ceilHoles = opt.applyHoles ? (opt.ceilSlab?.holes || []) : [];
  const group = new THREE.Group(); group.name = 'breach-space'; group.userData.breachSpace = space.id;
  const floorMesh = flatMesh(flatTriangles(rings, floorHoles), floorY, floorHex, 1, floorPat, material);
  const ceilTris = flatTriangles(rings, ceilHoles);
  const ceilMesh = ceilTris.length ? flatMesh(ceilTris, ceilY, 0xa9a092, -1, 0, material) : null;
  group.add(floorMesh); if (ceilMesh) group.add(ceilMesh);
  const wallsMesh = buildSpaceWalls(space, material, { floorY, ceilY, type, edgeHoles: opt.edgeHoles, edgeSkip: opt.edgeSkip, edgeInset: opt.edgeInset, edgeBacks: opt.edgeBacks });
  if (wallsMesh) group.add(wallsMesh);
  group.updateMatrixWorld(true);
  return { group, floorMesh, ceilMesh, wallsMesh, floorY, ceilY, type, height: ceilY - floorY };
}
// Visible plan door: frame (jambs + lintel), leaf with recessed panels and a brass handle. Built in local coordinates
// with the hinge at x = 0, y = 0 so the leaf pivot can swing around the hinge from lib/breach-space-rooms.js.
export function buildSpaceDoor(material, width, height) {
  const W = Math.max(.5, width - .02), H = Math.max(1.4, height - .02);
  const withGround = g => { if (!g.attributes.aGround) g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; };
  const frameGeo = withGround(solid([
    [-.075, 0, 0, H + .075, -.09, .09, 0x4f3320, 3], [W, W + .075, 0, H + .075, -.09, .09, 0x4f3320, 3],
    [-.075, W + .075, H, H + .075, -.09, .09, 0x4f3320, 3], [0, W, 0, .035, -.05, .05, 0x3f2a1c, 3],
  ]));
  const leafGeo = withGround(solid([
    [.012, W - .012, .03, H - .01, -.022, .022, 0x7a5638, 3],
    [.12, W - .12, .18, H * .46, .022, .034, 0x6b4a30, 3], [.12, W - .12, H * .54, H - .12, .022, .034, 0x6b4a30, 3],
    [.12, W - .12, .18, H * .46, -.034, -.022, 0x6b4a30, 3], [.12, W - .12, H * .54, H - .12, -.034, -.022, 0x6b4a30, 3],
  ]));
  const handleGeo = withGround(solid([
    [W - .16, W - .115, 1.01, 1.05, .022, .036, 0xc4a05a, 0],
    [W - .3, W - .115, 1.015, 1.045, .07, .09, 0xc4a05a, 0],
    [W - .14, W - .115, 1.015, 1.045, .036, .075, 0xc4a05a, 0],
  ]));
  const frame = new THREE.Mesh(frameGeo, material); frame.name = 'breach-door-frame'; frame.userData.breachDoorPart = 'frame'; frame.matrixAutoUpdate = false; frame.frustumCulled = true;
  const leaf = new THREE.Mesh(leafGeo, material); leaf.name = 'breach-door-leaf'; leaf.userData.breachDoorPart = 'leaf'; leaf.matrixAutoUpdate = false; leaf.frustumCulled = true;
  const handle = new THREE.Mesh(handleGeo, material); handle.name = 'breach-door-handle'; handle.userData.breachDoorPart = 'handle'; handle.matrixAutoUpdate = false; handle.frustumCulled = true;
  const pivot = new THREE.Group(); pivot.name = 'breach-door-pivot'; pivot.add(leaf, handle);
  return { frame, pivot, leaf, handle, width: W, height: H };
}

// Deterministic furniture of a C Space (same templates/props as the legacy room, placed inside the real polygon).
export function furnishSpace(ctx, space, material, group, opt = {}) {
  const rings = spaceRings(space.polygon), outer = rings[0] || [];
  if (!outer.length) return [];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of outer) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const W = x1 - x0, D = z1 - z0;
  if (W < 1.3 || D < 1.3) return [];
  const wall = { px: (u, w) => x0 + u, pz: (u, w) => z0 + w, tx: 1, tz: 0, nx: 0, nz: -1 };
  const type = opt.type || roomKind(null, space.seed);
  const floorY = opt.floorY ?? space.y0;
  // Keep a clear approach zone in front of every planned door so the room stays walkable and entries are not blocked.
  const taken = [];
  for (const d of space.doors || []) {
    if (!d || !d.a || !d.b) continue;
    const mx = (d.a[0] + d.b[0]) / 2, mz = (d.a[1] + d.b[1]) / 2;
    const du = mx - x0, dw = mz - z0;
    const hu = Math.abs(d.b[0] - d.a[0]) / 2 + .12, hw = Math.abs(d.b[1] - d.a[1]) / 2 + .12;
    taken.push([du, dw, hu, hw]);
  }
  const fopt = { u0: 0, u1: W, D, H: opt.height ?? (space.y1 - space.y0), seed: space.seed, type, w0: .05, y0: floorY, base: floorY, taken,
    contains: (u, w) => pointInRings2(x0 + u, z0 + w, space.polygon) };
  const placed = furnish(ctx, wall, material, group, fopt);
  if (placed.length || !taken.length) return placed;
  // tiny room with doors on every side: rather than leaving it empty, retry without the extra door approach boxes
  fopt.taken = [];
  return furnish(ctx, wall, material, group, fopt);
}
