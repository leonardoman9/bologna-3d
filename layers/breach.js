// Breaches in ordinary facades. A vehicle that hits a wall hard leaves scratches, then a patch where the plaster has fallen off
// the bricks, then a ragged hole. Damage adds up at the same spot. The merged city geometry is never rebuilt: each breach is one
// small quad laid on the collision wall that was hit, and the recess behind it (broken brick reveal, dark room) is ray-marched in
// its fragment shader. Bricks and rubble that come out are rigid bodies (lib/debris-pieces.js). Monuments are never marked.
// Cost: one draw call for all breaches, one for the rubble; geometry is rewritten only when a breach changes.
import * as THREE from 'three';
import { Pieces } from '../lib/debris-pieces.js';
import { local as station } from '../lib/station-plan.js';

const MAX = 24, NX = 6, THICK = .34;
// momentum (kg m/s), added up at one spot: from here on scratches, fallen plaster, an open hole
const SCRATCH = 4000, PLASTER = 11000, HOLE = 24000;
// Places that stay intact although their walls are ordinary map buildings: centre x, z and radius
const KEEP = [[622, -255, 30]];      // La Scuderia
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rand = Math.random;
const patchR = D => D < PLASTER ? 0 : Math.min(2, .28 + .85 * Math.sqrt((D - PLASTER) / 30000));
const holeR = D => D < HOLE ? 0 : Math.min(1.55, .3 + .62 * Math.sqrt((D - HOLE) / 60000));

function material(uniforms) {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = `attribute vec2 aLocal; attribute vec4 aShape; attribute vec3 aMore;
varying vec2 vP; varying vec4 vS; varying vec3 vM, vT, vU, vN;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vP = aLocal; vS = aShape; vM = aMore;
vT = mat3(viewMatrix) * vec3(normal.z, 0., -normal.x); vU = mat3(viewMatrix) * vec3(0., 1., 0.); vN = mat3(viewMatrix) * normal;`);
    const head = `uniform float uNight; varying vec2 vP; varying vec4 vS; varying vec3 vM, vT, vU, vN; float gDark = 0.;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.6 + vn(p*2.7)*.28 + vn(p*7.1)*.12; }
const vec2 BR = vec2(.27, .095);
vec2 cellOf(vec2 q){ float row = floor(q.y/BR.y); return vec2(floor(q.x/BR.x + .5*mod(row,2.)), row); }
vec2 centreOf(vec2 c){ return vec2((c.x + .5 - .5*mod(c.y,2.))*BR.x, (c.y+.5)*BR.y); }
float dist(vec2 q){ return length((q - vec2(0., vS.w)) * vec2(.8, 1.)); }
// is there no masonry at q? The edge steps brick by brick, with a few broken halves
bool open_(vec2 q){ float R = vS.x; if (R <= 0.) return false; vec2 c = centreOf(cellOf(q));
  return mix(dist(c), dist(q), .3) + (h21(cellOf(q) + vS.z) - .5)*.2 + (fbm(q*2.3 + vS.z) - .5)*R*.9 < R; }
float patchD(vec2 q){ return dist(q) + (fbm(q*1.9 + vS.z*3.) - .5)*vS.y*1.15 + (vn(q*13.) - .5)*.07 - vS.y; }
vec3 bricks(vec2 q){ vec2 c = cellOf(q), f = vec2(q.x/BR.x + .5*mod(c.y,2.), q.y/BR.y) - c; float k = h21(c + vS.z);
  vec3 col = mix(vec3(.40,.13,.065), vec3(.62,.27,.13), k); if (k > .86) col = vec3(.56,.38,.22);
  vec2 a = fwidth(q) + .006; float mortar = 1. - smoothstep(0., a.x, min(f.x, 1.-f.x)*BR.x - .007) * smoothstep(0., a.y, min(f.y, 1.-f.y)*BR.y - .006);
  return mix(col*(.8 + .35*vn(q*31.)), vec3(.46,.40,.32), mortar*.85); }
// what is seen looking into the hole: first the broken thickness of the wall, then a dark room
vec3 inside_(vec2 p){
  vec3 V = normalize(-vViewPosition); float dz = max(-dot(V, vN), .08); vec2 s = vec2(dot(V, vT), dot(V, vU)) / dz;
  for (int i = 1; i <= 12; i++) { float z = ${THICK.toFixed(2)} * float(i) / 12.; vec2 q = p + s*z;
    if (q.y < 0.) { gDark = .5; return vec3(.24,.16,.11) * (.6 + .7*vn(vec2(q.x, z)*19.)) * (1. - z*1.6); }
    if (!open_(q)) { gDark = .4; float depth = z/${THICK.toFixed(2)}; return bricks(vec2(q.x + z*.9, q.y)) * mix(.82, .3, depth) * (s.y < 0. && q.y < vS.w ? 1.25 : .85); } }
  gDark = 1.;
  // a box behind the wall: floor, ceiling, side walls, back wall
  float D = 2.6, t = D - ${THICK.toFixed(2)}; vec2 o = p + s*${THICK.toFixed(2)}; int face = 0;
  if (s.y < 0. && -o.y/s.y < t) { t = -o.y/s.y; face = 1; }
  if (s.y > 0. && (3.1-o.y)/s.y < t) { t = (3.1-o.y)/s.y; face = 2; }
  if (abs(s.x) > 1e-4) { float side = (sign(s.x)*2.3 - o.x)/s.x; if (side < t) { t = max(side, 0.); face = 3; } }
  float z = ${THICK.toFixed(2)} + t; vec2 q = o + s*t; float lit = exp(-z*.8); vec3 col;
  if (face == 1) col = vec3(.20,.12,.075) * (.75 + .5*step(.5, fract(q.x/.34))) * (.8 + .4*vn(vec2(q.x*8., z*1.5))) + step(.62, fbm(vec2(q.x, z)*5.)) * step(z, 1.1) * vec3(.16,.09,.055);
  else if (face == 2) col = vec3(.08,.07,.06) * (1. - .6*step(.86, fract(q.x/.55)));
  else if (face == 3) col = vec3(.19,.16,.115);
  else { col = vec3(.24,.20,.14) * (.85 + .25*vn(q*2.));
    vec2 f = q - vec2(.55 - h21(vec2(vS.z, 2.))*1.1, 1.45);                                   // a picture and a shelf
    if (abs(f.x) < .34 && abs(f.y) < .26) col = abs(f.x) > .28 || abs(f.y) > .2 ? vec3(.22,.13,.05) : vec3(.07,.11,.12) + vn(f*9.)*.06;
    if (abs(q.y - .86) < .025 && abs(q.x + .2) < .8) col = vec3(.2,.11,.05);
    if (q.y < .84 && abs(abs(q.x + .2) - .72) < .03) col = vec3(.14,.08,.04); }
  return col * (.12 + 1.1*lit);
}\n`;
    // the helpers go just above main(): they read vViewPosition, declared by the lighting chunks
    s.fragmentShader = s.fragmentShader.replace('void main() {', head + 'void main() {').replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vP, c = p - vec2(0., vS.w); float D = dist(p), edge = fwidth(D) + .004; vec3 col = vec3(0.); float a = 0.;
  if (open_(p)) { col = inside_(p); a = 1.; }
  else {
    float pd = vS.y > 0. ? patchD(p) : 9.;
    if (pd < 0.) {                                    // plaster gone: bare brick, sunk a little under the plaster
      col = bricks(p); a = 1.;
      float above = patchD(p + vec2(0., .045)); col *= above > 0. ? .42 : 1.;              // the plaster edge throws its shadow downwards
      col = mix(col, vec3(.55,.47,.37), smoothstep(.55,.8,fbm(p*5.+7.))*.5);                // dust and old mortar left on it
      if (vS.x > 0.) { col *= mix(.55, 1., smoothstep(0., .22, D - vS.x)); if (open_(p + vec2(0., .025))) col = mix(col, vec3(.7,.38,.22), .45); }
    } else {
      // the plaster around: broken rim, cracks, soot-grey scuffing and the scrapes of the bodywork
      if (pd < .05) { float rim = 1. - smoothstep(.015, .05, pd); bool low = patchD(p - vec2(0., .04)) < 0.; col = low ? vec3(.93,.85,.70) : vec3(.20,.14,.09); a = rim*(low ? .9 : .65); }
      float reach = vM.y;
      if (reach > 0.) {
        float r = length(c), ang = atan(c.y, c.x)/6.28318 + .5, N = 9.;
        for (int k = 0; k < 2; k++) {
          float x = ang*N + float(k)*.5, i = mod(floor(x), N), h = h21(vec2(i + float(k)*13., vS.z));
          float centre = .25 + .5*h + (vn(vec2(r*4.5, i*7. + vS.z)) - .5)*.55/(1. + r) + (vn(vec2(r*17., i)) - .5)*.12/(1. + r);
          float d = abs(fract(x) - centre)/N*6.28318*r, len = reach*(.45 + .8*h21(vec2(h, 4.))), w = .013*(1. - r/len);
          if (r < len && h > .2) { float line = 1. - smoothstep(w, w + fwidth(c.x) + .002, d); if (line*.85 > a) { col = vec3(.11,.075,.05); a = line*.85; } }
        }
      }
      float sc = vM.x;
      if (sc > 0.) {
        float fall = (1. - smoothstep(.35, 1., abs(c.x)/(.45 + sc*.75))) * (1. - smoothstep(.2, 1., abs(c.y)/(.18 + sc*.2)));
        float line = smoothstep(.68, .8, vn(vec2(p.x*2.2 + vS.z*9., (p.y + p.x*.07 + vn(p*3.)*.03)*38.))) * smoothstep(.3, .55, vn(p*vec2(3., 8.) + vS.z));
        float rub = smoothstep(.45, .8, fbm(p*vec2(3.5, 6.) + vS.z*5.));
        float k = fall*max(line*.95, rub*.5)*min(1., .4 + sc);
        if (k > a) { col = mix(vec3(.16,.14,.13), vec3(.88,.80,.66), step(.55, vn(p*vec2(5., 29.) + 3.))); a = k; }
      }
      float soot = (1. - smoothstep(vS.y, vS.y*1.7 + .25, D)) * .28 * fbm(p*4.) * step(.001, vS.y);
      if (a < soot) { col = vec3(.28,.2,.14); a = soot; }
    }
  }
  if (p.y < 0. || a < .02) discard;
  diffuseColor = vec4(col, a);
}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.6,.3) * vM.z * uNight * (1. - gDark);')
      // inside the room the sun that falls on the facade does not reach
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * mix(.85, .2, uNight), gDark);\n#include <opaque_fragment>');
  };
  return m;
}

export async function add(ctx) {
  const { scene, geo } = ctx;
  const list = [], color = new THREE.Color(), rubble = new Pieces(ctx, [14, 40, 72]), queue = [], near = [], stats = { hits: 0, breaches: 0, holes: 0, bricks: 0 };
  const landmarks = new Set(ctx.data?.buildings || []);
  const V = (NX + 1) * 2, g = new THREE.BufferGeometry();
  const attr = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * V * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const P = attr('position', 3), N = attr('normal', 3), L = attr('aLocal', 2), S = attr('aShape', 4), M = attr('aMore', 3), G = ctx.terrain ? attr('aGround', 1) : null;
  const index = []; for (let q = 0; q < MAX; q++) for (let i = 0; i < NX; i++) { const k = q * V + i * 2; index.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  g.setIndex(index); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, material(ctx.uniforms)); mesh.name = 'breaches'; mesh.frustumCulled = false; mesh.renderOrder = .5; mesh.visible = false; mesh.receiveShadow = true; scene.add(mesh);

  // Only the walls of plain houses and sheds. Churches, towers, gates, city walls, palaces, hand-made landmarks and listed places are left alone.
  function covers(w) {
    const b = w?.building; if (!b || w.kind === 2 || w.off) return false;
    if ((b.k !== 'house' && b.k !== 'plain') || b.st > 3 || b.pal || b.mer || b.sl || b.lm || b.por || landmarks.has(b) || b.h < 2.6) return false;
    const x = (w.a[0] + w.b[0]) / 2, z = (w.a[1] + w.b[1]) / 2;
    for (const [cx, cz, r] of KEEP) if (Math.hypot(x - cx, z - cz) < r) return false;
    const [u, d] = station(x, z); return !(u > -60 && u < 98 && d > -24 && d < 24);
  }
  // The straight stretch of masonry the wall belongs to: footprints and collision walls are often cut into several pieces
  function stretch(w, ux, uz, q) {
    const all = geo.walls.near(q[0], q[1], 8); let lo = 1e9, hi = -1e9; const spans = [];
    for (const o of all) { if (o.building !== w.building || o.off) continue;
      const off = p => Math.abs((p[0] - q[0]) * -uz + (p[1] - q[1]) * ux); if (off(o.a) > .06 || off(o.b) > .06) continue;
      const s = (o.a[0] - q[0]) * ux + (o.a[1] - q[1]) * uz, e = (o.b[0] - q[0]) * ux + (o.b[1] - q[1]) * uz; spans.push([Math.min(s, e), Math.max(s, e)]); }
    spans.sort((a, b) => a[0] - b[0]);
    for (const [s, e] of spans) { if (s > hi + .03) { if (lo <= 0 && hi >= 0) break; lo = s; hi = e; } else hi = Math.max(hi, e); }
    return [lo, hi];
  }
  // level of the building's floor under (x, z), as the walls are drawn (lib/terrain.js); null if it follows the ground
  function floorOf(b) {
    if (!ctx.terrain) return null; const r = b.p[0], n = r.length;
    const f = ctx.terrain.floors?.get(Math.round(r.reduce((s, p) => s + p[0], 0) / n * 10) + ',' + Math.round(r.reduce((s, p) => s + p[1], 0) / n * 10));
    return f && !f.bend ? f : null;
  }

  function write(i, r) {
    const fl = floorOf(r.building), rh = r.rh, rp = r.rp;
    const reach = r.D < PLASTER ? 0 : rp * 1.6 + .25, scratch = r.D < SCRATCH ? 0 : clamp(r.D / 20000, .25, 1);
    const ext = Math.max(scratch ? .45 + scratch * .75 : 0, reach * 1.1, rp * 2.2, rh * 2);
    const u0 = Math.max(-ext, r.lo), u1 = Math.min(ext, r.hi), tx = r.nz, tz = -r.nx;
    for (let k = 0; k <= NX; k++) {
      const u = u0 + (u1 - u0) * k / NX, x = r.x + tx * u + r.nx * .032, z = r.z + tz * u + r.nz * .032;
      const level = fl ? fl.l + fl.gx * (x - fl.x) + fl.gz * (z - fl.z) : 0, ground = fl ? (geo.height?.(x, z) ?? 0) - level : 0;
      const top = Math.min(r.cy + ext * .9, r.building.h - (ground) - .25);
      for (let j = 0; j < 2; j++) { const v = j ? top : 0, at = i * V + k * 2 + j;
        P.setXYZ(at, x, ground + v, z); N.setXYZ(at, r.nx, 0, r.nz); L.setXY(at, u, v); S.setXYZW(at, rh, rp, r.seed, r.cy); M.setXYZ(at, scratch, reach, r.glow);
        G?.setX(at, fl ? 4096 + level : 0); }
    }
  }
  function upload() { for (let i = 0; i < list.length; i++) write(i, list[i]); for (const a of Object.values(g.attributes)) a.needsUpdate = true; g.setDrawRange(0, list.length * NX * 6); mesh.visible = list.length > 0; stats.breaches = list.length; stats.holes = list.filter(r => r.rh > 0).length; }

  // is this point inside a vehicle? then what falls there starts on top of it
  function clearOfVehicles(x, y, z) {
    if (!ctx.movers) return y; for (const m of ctx.movers.near(x, z, 4, near)) { if (m.kind === 'ped' || m.hidden) continue; const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), top = m.kind === 'bus' || m.kind === 'tram' ? 3.1 : m.kind === 'car' ? 1.5 : 1.1;
      if (y < top && Math.abs(-dx * s - dz * c) < m.hl + .1 && Math.abs(dx * c - dz * s) < m.hw + .1) return null; }
    return y;
  }
  function brick(q) {
    const { r, plaster } = q, R = Math.max(r.rh, r.rp * .6, .25), u = clamp((rand() - .5) * R * 2, r.lo + .05, r.hi - .05), tx = r.nz, tz = -r.nx, off = .17 + rand() * .2;
    const x = r.x + tx * u + r.nx * off, z = r.z + tz * u + r.nz * off; let y = Math.max(.08, r.cy + (rand() - .6) * R * 1.3);
    if (geo.inBuilding(x, z)) return false;
    if (clearOfVehicles(x, y, z) === null) { if (q.tries++ < 4) return true; y = 1.65 + rand() * .3; }     // wait for the car to back off, then give up and drop it on top
    const half = rand() < .45, w = plaster ? .07 + rand() * .11 : half ? .11 + rand() * .05 : .25, h = plaster ? .02 + rand() * .025 : .065, d = plaster ? .05 + rand() * .08 : .12;
    color.setHex(plaster ? (rand() < .5 ? 0xc9b094 : 0xb98f70) : [0xa4492c, 0x8e3d26, 0xb45a36, 0x9a5434, 0xc4a98a][rand() * 5 | 0]);
    const out = .4 + rand() * q.force, side = (rand() - .5) * 1.8;
    const s = rubble.add(x, y, z, Math.atan2(r.nx, r.nz) + (rand() - .5) * 1.4, w, h, d, Math.max(.3, w * h * d * 1800), color, r.nx * out + tx * side, .2 + rand() * 1.6, r.nz * out + tz * side);
    if (s) s.life = plaster ? 30 + rand() * 30 : 120 + rand() * 90; stats.bricks++; return false;
  }
  function dust(r, strength) {
    const fx = ctx.fx; if (!fx?.smoke) return; const tx = r.nz, tz = -r.nx, R = Math.max(r.rh, r.rp * .6, .2), n = Math.ceil(strength * ([.4, .7, 1][ctx.quality] ?? 1));
    for (let i = 0; i < n; i++) { const u = (rand() - .5) * R * 2; fx.smoke(r.x + tx * u + r.nx * .3, Math.max(.2, r.cy + (rand() - .5) * R), r.z + tz * u + r.nz * .3, r.nx * (.4 + rand() * 1.6) + tx * u * .5, .15 + rand() * .5, r.nz * (.4 + rand() * 1.6) + tz * u * .5, .3 + R * .45 + rand() * .3, 1.6 + rand() * 1.8, rand() < .5 ? 0xb89c80 : 0xa58068, .5, 1.8); }
  }

  let clock = 0;
  function hit(e) {
    const w = e.wall; if (!w || e.speed < 3.5 || !covers(w)) return;
    const f = ctx.focus; if (Math.hypot(e.x - f.x, e.z - f.z) > 150) return;
    const p = e.mass * e.speed; if (!(p > 1500)) return;
    let ux = w.b[0] - w.a[0], uz = w.b[1] - w.a[1]; const len = Math.hypot(ux, uz); if (len < .05) return; ux /= len; uz /= len;
    let nx = uz, nz = -ux; if (nx * e.nx + nz * e.nz < 0) { nx = -nx; nz = -nz; }
    if (nx * e.nx + nz * e.nz < .6) return;                                          // a corner or an end of a wall, not its face
    const k = (e.x - w.a[0]) * ux + (e.z - w.a[1]) * uz, q = [w.a[0] + ux * k, w.a[1] + uz * k];
    let r = list.find(o => o.nx * nx + o.nz * nz > .93 && Math.abs((q[0] - o.x) * o.nx + (q[1] - o.z) * o.nz) < .25 && Math.abs((q[0] - o.x) * o.nz - (q[1] - o.z) * o.nx) < Math.max(1.3, o.rh * 1.5, o.rp));
    const bus = e.mass > 5000, hy = bus ? 1.15 : e.mass < 600 ? .6 : .72;
    if (!r) {
      const [lo, hi] = stretch(w, ux, uz, q); if (hi - lo < .9) return;                                                   // a pier or a sliver
      // `lo`/`hi` are along the facade as seen from the street (u grows with (nz, -nx))
      const same = ux * nz - uz * nx > 0, a = same ? lo : -hi, b = same ? hi : -lo;
      r = { x: q[0], z: q[1], nx, nz, lo: a, hi: b, building: w.building, kind: w.kind, seed: rand() * 40, D: 0, rh: 0, rp: 0, cy: hy, at: -1, last: 0, glow: w.kind === 3 ? .2 : 0 };
      if (list.length >= ([10, MAX, MAX][ctx.quality] ?? MAX)) { let far = 0, d = -1; list.forEach((o, i) => { const dd = Math.hypot(o.x - f.x, o.z - f.z); if (dd > d) { d = dd; far = i; } }); list.splice(far, 1); }
      list.push(r);
    }
    // one blow is reported several times (each side of the bumper, several steps): only its peak counts
    let add = p; if (clock - r.at < .45) { add = Math.max(0, p - r.last); r.last = Math.max(r.last, p); } else r.last = p; r.at = clock;
    if (!add) return; const was = { D: r.D, rh: r.rh, rp: r.rp }; r.D = Math.min(400000, r.D + add); stats.hits++;
    const room = Math.max(.2, (r.hi - r.lo) / 2), tall = Math.max(.3, r.building.h - .5);
    r.rh = Math.min(holeR(r.D), room * .72, tall * .55); r.rp = Math.min(patchR(r.D), room * 1.05, tall * .7);
    r.cy = Math.max(r.cy, hy + (r.rh > .6 ? (r.rh - .6) * .5 : 0));
    // keep the whole of it on this stretch of wall, sliding it away from a corner
    const half = Math.max(r.rh * 1.35, r.rp * 1.05, .3);
    if (r.hi - r.lo >= half * 2) { const shift = r.lo > -half ? r.lo + half : r.hi < half ? r.hi - half : 0; if (shift) { r.x += r.nz * shift; r.z -= r.nx * shift; r.lo -= shift; r.hi -= shift; } }
    upload();
    const grown = r.rh * r.rh - was.rh * was.rh, peeled = r.rp * r.rp - was.rp * was.rp, force = Math.min(4, e.speed * .2);
    const many = grown > .005 ? Math.min(30, Math.round(6 + grown * 26)) : 0, chips = peeled > .02 ? Math.min(10, Math.round(3 + peeled * 6)) : r.rp ? 2 : 0;
    for (let i = 0; i < many; i++) queue.push({ r, plaster: false, force, at: clock + (i < many * .6 ? rand() * .12 : .25 + rand() * 1.1), tries: 0 });
    for (let i = 0; i < chips; i++) queue.push({ r, plaster: true, force, at: clock + rand() * .5, tries: 0 });
    if (many) { dust(r, 14); ctx.audio?.play?.('rubble', Math.min(1, .5 + r.rh * .5), { x: r.x, z: r.z }); }
    else if (chips) { dust(r, 5); ctx.audio?.play?.('rubble', .35, { x: r.x, z: r.z }); }
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= clock + .02 && !brick(queue[i])) queue.splice(i, 1);
  }
  ctx.bus.on('crash', hit);
  ctx.breach = { covers, list, stats, rubble, mesh };

  let tidy = 0;
  return dt => {
    clock += dt;
    for (let i = queue.length - 1; i >= 0; i--) { const q = queue[i]; if (q.at > clock) continue; if (brick(q)) q.at = clock + .2; else queue.splice(i, 1); }
    rubble.update(dt);
    if ((tidy += dt) < .7) return; tidy = 0; const f = ctx.focus;
    for (const s of rubble.slots) if (s.on && Math.hypot(s.x - f.x, s.z - f.z) > 140) s.life = Math.min(s.life, s.age + 1.2);       // rubble left far behind is swept up
    mesh.visible = list.length > 0 && ctx.camera.position.y < 250;
  };
}
