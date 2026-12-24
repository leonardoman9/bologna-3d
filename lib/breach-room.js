// What lies behind a breached wall (layers/breach.js): a room with floor, walls and ceiling, and furniture that is as physical as
// everything else (lib/indoor.js). Built the first time something gets through, from shared geometry templates.
import * as THREE from 'three';
import { registerProp } from './indoor.js';
import { THICK } from './breach-wall.js';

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
  else if (k > 1.5 && k < 2.5) { vec2 t = q/.34, f = abs(fract(t)-.5); diffuseColor.rgb *= (.86 + .28*bh(floor(t))) * (1. - .35*smoothstep(.47-w.x, .5, max(f.x,f.y))); }
  else if (k > 2.5) { diffuseColor.rgb *= .8 + .4*bn(vec2(q.x*30., q.y*2.5)); } }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.07,.065,.06), vec3(.36,.25,.15), uNight);');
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
    crate: { mass: 12, hx: .26, hz: .22, g: solid([[-.26, .26, 0, .34, -.22, .22, 0xb08a58, 3], [-.27, .27, .12, .16, -.23, .23, 0x8a6a40, 3], [-.18, -.06, .34, .52, -.1, .02, 0x3f6b4a], [.04, .16, .34, .5, -.02, .1, 0x6b3a2a]]) },
    shelf: { mass: 45, hx: .62, hz: .2, g: solid([[-.62, -.58, 0, 1.85, -.2, .2, 0x4f3320, 3], [.58, .62, 0, 1.85, -.2, .2, 0x4f3320, 3], [-.58, .58, 0, 1.85, -.2, -.17, 0x3a2617, 3],
      ...[.08, .55, 1.02, 1.49].flatMap((y, row) => [[-.58, .58, y, y + .035, -.17, .2, 0x6b4a2e, 3], ...Array.from({ length: 7 }, (_, i) => { const h = .16 + ((i * 7 + row * 3) % 5) * .045, x = -.5 + i * .155; return [x, x + .11, y + .035, y + .035 + h, -.09, .09, [0x8c3b2e, 0x3f5b46, 0xc9a05a, 0x5a6470, 0xd8c6a0, 0x46695a, 0xa8552f][(i + row * 2) % 7]]; })]), [-.62, .62, 1.85, 1.9, -.2, .2, 0x4f3320, 3]]) },
    counter: { mass: 85, hx: .9, hz: .32, g: solid([[-.88, .88, 0, .96, -.28, .26, 0x2f4a3c, 3], [-.92, .92, .96, 1.02, -.32, .32, 0x8a5c38, 3], [-.8, -.06, .12, .84, .26, .275, 0x3c5c4b, 3], [.06, .8, .12, .84, .26, .275, 0x3c5c4b, 3], [.3, .66, 1.02, 1.3, -.16, .1, 0x35332f], [-.6, -.36, 1.02, 1.18, -.08, .12, 0xd8c6a0], [-.2, -.02, 1.02, 1.12, -.02, .14, 0xa4492c]]) },
  };
}

// How far into the building there is room, at u: the plan of the building (its solid part, under porticoes)
export function depthAt(wall, u, inPoly, others) {
  const b = wall.building, inside = (x, z) => (b.gf ? b.gf.g.some(p => inPoly(x, z, p)) : inPoly(x, z, b.p)) && !others.some(o => o !== wall && o.room && o.room.has(x, z));
  let d = 0; for (let w = .25; w <= 3.6; w += .2) { if (!inside(wall.px(u, w), wall.pz(u, w))) break; d = w; }
  return d;
}

// The room itself. opt: { u0, u1, D, H, shop, seed }. Floor follows the ground; level of the walls likewise.
export function buildRoom(ctx, wall, material, opt) {
  const { u0, u1, D, H, shop, seed } = opt, rnd = k => Math.abs(Math.sin(seed * 917.3 + k * 12.9898) * 43758.5453) % 1;
  const P = [], N = [], K = [], Q = [], paint = PLASTER[(rnd(1) * PLASTER.length) | 0];
  // a face, cut in strips deep-wards and darkened towards the back
  const quad = (a, b, c, d, n, colour, pat, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { const v = [a, b, c, d][k], [u, y, w] = v, x = wall.px(u, w), z = wall.pz(u, w), shade = 1 - .42 * Math.min(1, Math.max(0, w - THICK) / 3) - (y > H - .35 || y < .02 ? .08 : 0);
    P.push(x, y, z); N.push(wall.tx * n[0] - wall.nx * n[2], n[1], wall.tz * n[0] - wall.nz * n[2]); K.push(colour.r * shade, colour.g * shade, colour.b * shade); Q.push(...uv(u, y, w), pat); } };
  const nd = 4, nu = Math.max(1, Math.round((u1 - u0) / 1.1)), floor = C(shop ? 0xa79a86 : 0x9a6440), ceil = C(0xa9a092), skirt = C(0x5a4232);
  for (let i = 0; i < nd; i++) { const w0 = THICK * (i ? 1 : 0) + (i ? (D - THICK) * (i - 1) / (nd - 1) : 0), w1 = i ? THICK + (D - THICK) * i / (nd - 1) : THICK;
    for (let j = 0; j < nu; j++) { const a = u0 + (u1 - u0) * j / nu, b = u0 + (u1 - u0) * (j + 1) / nu;
      quad([a, .03, w0], [b, .03, w0], [b, .03, w1], [a, .03, w1], [0, 1, 0], floor, shop ? 2 : 3, (u, y, w) => [u, w]);
      if (i) quad([a, H, w0], [b, H, w0], [b, H, w1], [a, H, w1], [0, -1, 0], ceil, 0, (u, y, w) => [u, w]); }
    if (!i) continue;
    for (const [u, n] of [[u0, 1], [u1, -1]]) { quad([u, -.35, w0], [u, -.35, w1], [u, H, w1], [u, H, w0], [n, 0, 0], paint, 0, (a, y, w) => [w, y]);
      quad([u + n * .012, 0, w0], [u + n * .012, 0, w1], [u + n * .012, .11, w1], [u + n * .012, .11, w0], [n, 0, 0], skirt, 3, (a, y, w) => [w, y]); } }
  quad([u0, -.35, D], [u1, -.35, D], [u1, H, D], [u0, H, D], [0, 0, -1], paint, 0, (u, y) => [u, y]);
  quad([u0, 0, D - .012], [u1, 0, D - .012], [u1, .11, D - .012], [u0, .11, D - .012], [0, 0, -1], skirt, 3, (u, y) => [u, y]);
  // on the back wall: a door, pictures or shop posters, a beam across the ceiling
  const panel = (a, b, y0, y1, colour, pat = 0, out = .02) => quad([a, y0, D - out], [b, y0, D - out], [b, y1, D - out], [a, y1, D - out], [0, 0, -1], colour, pat, (u, y) => [u, y]);
  const dx = u0 + .35 + rnd(3) * Math.max(0, u1 - u0 - 1.6); panel(dx - .07, dx + .97, 0, 2.17, skirt, 3, .018); panel(dx, dx + .9, 0, 2.1, C(0x7a5638), 3, .03); panel(dx + .72, dx + .8, 1.0, 1.06, C(0xc4a05a), 0, .045);
  for (let k = 0, u = u0 + .3; u < u1 - .9; u += 1.05 + rnd(k) * .5, k++) { if (u + .7 > dx - .15 && u < dx + 1.05) continue; const y = 1.35 + rnd(k + 9) * .25, w = .4 + rnd(k + 4) * .3, h = .3 + rnd(k + 6) * .35;
    panel(u - .04, u + w + .04, y - .04, y + h + .04, C(shop ? 0x8c3b2e : 0x4a3018), 3, .025); panel(u, u + w, y, y + h, C([0x6d8a86, 0xc9a05a, 0x46695a, 0xd8cfb8][k % 4]), 0, .035); }
  // the joists of the floor above, running in from the street wall
  for (let u = u0 + .35; u < u1 - .2; u += .55) { quad([u - .06, H - .15, THICK + .75], [u + .06, H - .15, THICK + .75], [u + .06, H - .15, D], [u - .06, H - .15, D], [0, -1, 0], skirt, 3, (a, y, d) => [d, a]); for (const [e, n] of [[u - .06, -1], [u + .06, 1]]) quad([e, H - .15, THICK + .75], [e, H - .15, D], [e, H, D], [e, H, THICK + .75], [n, 0, 0], skirt, 3, (a, y, d) => [d, y]); }
  const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', P], ['normal', N], ['color', K], ['aQ', Q]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1)); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; mesh.frustumCulled = true; return mesh;
}

// Furniture, standing clear of the broken wall. Each piece is its own object and a physical prop.
export function furnish(ctx, wall, material, group, opt) {
  const { u0, u1, D, shop, seed } = opt, F = furniture(), out = [], taken = [], rnd = k => Math.abs(Math.sin(seed * 517.7 + k * 78.233) * 24634.6345) % 1;
  if (D < 1.45) return out;
  // on a steep street the floor follows the hill, and nothing would stand straight on it
  const hs = [[u0, THICK], [u1, THICK], [u0, D], [u1, D]].map(([u, w]) => ctx.geo.height?.(wall.px(u, w), wall.pz(u, w)) ?? 0); if (Math.max(...hs) - Math.min(...hs) > .45) return out;
  const yawIn = Math.atan2(wall.nx, wall.nz);      // local +z looks back at the street
  const place = (name, u, w, turn = 0) => {
    const f = F[name], across = Math.abs(Math.sin(turn)) > .5, hu = across ? f.hz : f.hx, hw = across ? f.hx : f.hz;
    u = Math.max(u0 + hu + .06, Math.min(u1 - hu - .06, u)); w = Math.max(THICK + .3 + hw, Math.min(D - hw - .05, w));
    if (u - hu < u0 || u + hu > u1 || w - hw < THICK + .25 || taken.some(t => Math.abs(t[0] - u) < t[2] + hu + .04 && Math.abs(t[1] - w) < t[3] + hw + .04)) return false;
    taken.push([u, w, hu, hw]);
    const x = wall.px(u, w), z = wall.pz(u, w), ground = ctx.geo.height?.(x, z) ?? 0, g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(f.g.attributes)) g.setAttribute(n, a);
    g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(f.g.attributes.position.count).fill(ground + 4096), 1)); g.boundingSphere = f.g.boundingSphere;
    const m = new THREE.Mesh(g, material); m.position.set(x, .035, z); m.rotation.y = yawIn + turn; group.add(m);
    const prop = registerProp(ctx, m, { mass: f.mass, yaw: yawIn + turn }); out.push({ mesh: m, prop }); return true;
  };
  const mid = (u0 + u1) / 2, k = rnd(2) < .5 ? -1 : 1;
  if (shop) { place('shelf', u0 + .8, D - .26); place('shelf', u1 - .8, D - .26); place('shelf', mid, D - .26); place('counter', mid + k * .6, D - 1.05); place('crate', u0 + .5, 1.2, .4); place('crate', u1 - .5, D - 1, -.3); place('chair', mid + k * 1.6, D - .8, .2); place('shelf', k > 0 ? u1 : u0, 1.5, -k * Math.PI / 2); }
  else { place('dresser', mid - k * 1.3, D - .3); place('sofa', mid + k * 1.3, D - .45); place('lamp', mid + k * 2.5, D - .3); place('table', mid - k * .3, Math.min(D - 1.2, 1.55)); place('chair', mid - k * 1.25, Math.min(D - 1.2, 1.55), Math.PI / 2); place('chair', mid + k * .65, Math.min(D - 1.2, 1.55), -Math.PI / 2); place('crate', k > 0 ? u0 + .4 : u1 - .4, 1.3, .5); place('shelf', k > 0 ? u1 : u0, D - 1.6, -k * Math.PI / 2); }
  return out;
}
