// Light inside rooms, in one place. Every lit material in the city gets its daylight from the sun and the open sky;
// indoors there is neither, so whatever lies inside one of the boxes below (walls, furniture, people, loose things) is
// lit by the room itself: a low ambient, daylight coming in from the side with the windows and dying towards the back,
// pools under the ceiling lamps, soft shade in the corners and under the furniture. It is decided per pixel from where
// the surface is (a wall is tested just in front of itself, so the outside face of the same wall stays in the sun),
// which means nothing changes when you walk in or out. The walls of Sala Borsa and the passages under the station paint
// their own light (MeshBasicMaterial); bakedRoom() puts the same shade over them. The nave of San Petronio is left alone.
import * as THREE from 'three';
import * as ST from './station-plan.js';
import * as AUTO from './autostazione-plan.js';

const MAX = 20, V4 = () => new Float32Array(MAX * 4);
const head = new Float32Array(4), A = V4(), B = V4(), C = V4(), D = V4(), E = V4(), F = V4(), G = V4(), occA = new Float32Array(4), sunA = new Float32Array(4), lo = new Float32Array(4), hi = new Float32Array(4);
const rooms = [];
// The soft shade under furniture and along partitions, painted from above around the walker (occlude)
const OCC = 512, SPAN = 40;
const canvas = document.createElement('canvas'); canvas.width = canvas.height = OCC;
const occTex = new THREE.CanvasTexture(canvas);
occTex.flipY = false; occTex.generateMipmaps = false; occTex.minFilter = THREE.LinearFilter; occTex.wrapS = occTex.wrapT = THREE.ClampToEdgeWrapping;
occTex.clone = () => occTex;            // materials copy their uniforms: this one must stay a single shared picture
const uniforms = { roomH: { value: head }, roomA: { value: A }, roomB: { value: B }, roomC: { value: C }, roomD: { value: D },
  roomE: { value: E }, roomF: { value: F }, roomG: { value: G }, roomO: { value: occA }, roomS: { value: sunA }, roomOcc: { value: occTex },
  roomLo: { value: lo }, roomHi: { value: hi } };

// Kinds of light. amb: ambient irradiance by day and night; win: daylight from the windows and how far it reaches;
// lamp: strength of the ceiling pools by day and night, gap between lamps; glow: how much painted self-light is kept
export const LIGHT = {
  hall:   { day: [.64, .60, .55], night: [.66, .58, .48], win: 3.3, depth: 4.6, bays: 3.95, lamp: [.8, 1.1], gap: 5.2, glow: .3, street: .25 },
  cosy:   { day: [.68, .53, .40], night: [.60, .47, .35], win: 2.8, depth: 3.0, bays: 2.6, lamp: [2.3, 2.4], gap: 2.8, glow: .3, street: .2 },
  shop:   { day: [.72, .59, .47], night: [.64, .52, .41], win: 2.6, depth: 3.0, bays: 2.8, lamp: [1.9, 2.0], gap: 2.8, glow: .12, street: .2 },
  glazed: { day: [1.35, 1.30, 1.20], night: [1.10, .96, .78], win: 0, depth: 9, bays: 4, lamp: [0, 0], gap: 8, glow: .5, street: .3, noWalls: true },
  under:  { day: [.66, .67, .70], night: [.66, .67, .70], win: 0, depth: 5, bays: 4, lamp: [1.8, 1.8], gap: 5, glow: .6, street: .3, noWalls: true },
  church: { day: [1.30, 1.21, 1.08], night: [.52, .46, .42], win: 0, depth: 1, bays: 1, lamp: [0, 0], gap: 1, glow: 1, street: 0 },
};
// toWorld(u, v) -> [x, z] is the room's own frame; u0..u1, v0..v1 its plan, y0..y1 its height above the building's base.
// window: the side [du, dv] daylight comes from; back: how much comes from the opposite side; floor: height of its floor
// grid: [stepU, stepV, u, v], the lamps as they are drawn (one of them at u, v); without it a pool every `gap` metres
export function addLightRoom(toWorld, u0, u1, v0, v1, y0, y1, kind = 'hall', { window = null, back = 0, floor = 0, well = null, grid = null, ...more } = {}) {
  const [x, z] = toWorld((u0 + u1) / 2, (v0 + v1) / 2), [ax, az] = toWorld((u0 + u1) / 2 + 1, (v0 + v1) / 2), l = Math.hypot(ax - x, az - z) || 1;
  let key = [0, 0];
  if (window) { const [wx, wz] = toWorld((u0 + u1) / 2 + window[0], (v0 + v1) / 2 + window[1]), k = Math.hypot(wx - x, wz - z) || 1; key = [(wx - x) / k, (wz - z) / k]; }
  if (grid) {      // in the frame the shader works in: from the middle of the room, v measured across the u axis
    const [vx, vz] = toWorld((u0 + u1) / 2, (v0 + v1) / 2 + 1), sv = Math.sign((vz - z) * (ax - x) - (vx - x) * (az - z)) || 1;
    grid = [grid[0], grid[1], grid[2] - (u0 + u1) / 2, (grid[3] - (v0 + v1) / 2) * sv];
  }
  const room = { grid, x, z, ax: (ax - x) / l, az: (az - z) / l, hx: (u1 - u0) / 2, hz: (v1 - v0) / 2, y0, y1, floor,
    kind: { ...LIGHT[kind], ...more }, church: kind === 'church', well, key, window: !!window, back, d: 0, slot: -1 };
  rooms.push(room); return room;
}
{ // ---- the rooms whose plans are shared; layers with private plans call addLightRoom themselves
  addLightRoom(ST.at, -.1, ST.WIDTH + .1, -.1, ST.DEPTH + .1, -.3, ST.HALL + .2, 'hall', { window: [0, -1], back: .7 });
  for (const R of [ST.ROOM, ...ST.ROOMS]) addLightRoom(ST.at, R.u0, R.u1, R.d0, R.d1, -.3, R.h + .2, R.kind === 'bar' || R.kind === 'burger' ? 'cosy' : 'hall', { window: [0, -1], back: R === ST.ROOM ? 1 : .35, ...(R === ST.ROOM ? { depth: 6, gap: 4.4, lampH: 3.4, lamp: [1.7, 1.7] } : null) });
  addLightRoom(ST.at, ST.OVEST.u0, ST.OVEST.u1, ST.OVEST.d0, ST.OVEST.d1, -.3, ST.OVEST.h + .2, 'hall', { window: [1, 0], back: .7, lampH: 4.2, lamp: [1.3, 1.5] });
  addLightRoom(AUTO.at, 0, AUTO.W, AUTO.REC - .1, AUTO.D, -.3, AUTO.CEIL + .15, 'hall', { window: [0, -1], back: .6, depth: 6, gap: 4.6, lampH: 3, lamp: [1.7, 1.9], grid: AUTO.HALL_LAMPS });
  // below the street, one box for each floor of the station so that ceilings and lamps fall where they are
  for (const [floor, h] of [[-4.2, 2.9], [-7.5, 3.6], [-15, 5.2], [-23, 6]]) addLightRoom(ST.at, -262, 140, -34, 162, floor - 1.2, floor + h + .3, 'under', { floor });
  const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, cx = (PR[0] - PL[0]) / W, cz = (PR[1] - PL[1]) / W;
  const church = (u, d) => [PL[0] + u * cx + d * cz, PL[1] + u * cz - d * cx];
  addLightRoom(church, .9, 62.9, 1.3, 121, -.5, 8, 'church');       // people and loose things only; the nave itself lights itself, the roofs outside are higher
}

// ---- soft shade on the floor: footprints of furniture, partitions and columns, blurred, seen from above
const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
{ const g = sprite.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 16; g.shadowOffsetX = 200; g.fillStyle = '#000'; g.fillRect(-200 + 14, 14, 36, 36); }
let painted = '', since = 1;
function occlude(ctx, dt) {
  if ((since += dt) < .4) return; since = 0;
  const c = ctx.camera.position;
  // San Petronio's floor takes the shade of chairs, benches and piers, only while one is in the church and not in «Bassa»
  const church = !!nearest[0]?.church;
  if (!nearest.length || nearest[0].d > 6 || church && (ctx.gfx?.values.lights === 0 || !within(nearest[0], c.x, c.z))) { occA[3] = 0; return; }
  const cx = Math.round(c.x / 4) * 4, cz = Math.round(c.z / 4) * 4, s = OCC / SPAN, R = SPAN / 2, marks = [];
  const mark = (x, z, hx, hz, yaw, a) => marks.push([(x - cx + R) * s, (z - cz + R) * s, hx * s, hz * s, yaw, a]);
  const level = ctx.geo.height?.(c.x, c.z) ?? 0, eye = c.y - 1.7;
  for (const p of ctx.indoorProps?.props ?? []) {
    if (Math.abs(p.at.x - cx) > R || Math.abs(p.at.z - cz) > R || Math.abs(p.floor - eye) > 1.6) continue;
    const q = p.rb ? 2 * Math.atan2(p.q.y, p.q.w) : p.yaw;
    mark(p.at.x, p.at.z, p.rx + .12, p.rz + .12, q, .8);
  }
  if ((church || Math.abs(eye - level) < 2) && !nearest[0].kind.noWalls) {
    for (const { a, b, off } of church ? [] : ctx.geo.walls.near(cx, cz, R)) if (!off) { const dx = b[0] - a[0], dz = b[1] - a[1]; mark((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(dx, dz) / 2 + .1, .3, Math.atan2(-dz, dx), .5); }
    for (const p of ctx.geo.posts.near(cx, cz, R)) if (!p.off && p.r > .15) mark(p.x, p.z, p.r + .4, p.r + .4, 0, .8);
  }
  occA[0] = cx; occA[1] = cz; occA[2] = 1 / SPAN; occA[3] = .62;
  let sum = marks.length; for (const m of marks) sum = (sum * 31 + (m[0] * 7 | 0) + (m[1] * 13 | 0)) | 0;
  const key = cx + ',' + cz + ',' + sum; if (key === painted) return; painted = key;
  const g = canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(0, 0, OCC, OCC);
  for (const [x, z, hx, hz, yaw, a] of marks) {       // the sprite's dark core is a little over half of it
    const co = Math.cos(yaw), si = Math.sin(yaw); g.setTransform(co, -si, si, co, x, z); g.globalAlpha = a; g.drawImage(sprite, -hx / .56, -hz / .56, 2 * hx / .56, 2 * hz / .56);
  }
  occTex.needsUpdate = true;
}

const nearest = [];
const within = (r, x, z) => Math.abs((x - r.x) * r.ax + (z - r.z) * r.az) < r.hx && Math.abs((z - r.z) * r.ax - (x - r.x) * r.az) < r.hz;
// the painted shade, for a material that lights itself and lays it on its own floor
export const contact = { roomO: uniforms.roomO, roomOcc: uniforms.roomOcc };
export function updateRooms(ctx, dt, night, dull) {
  const camera = ctx.camera, c = camera.position;
  nearest.length = 0;
  for (const r of rooms) {
    const dx = c.x - r.x, dz = c.z - r.z; r.d = Math.hypot(dx, dz) - Math.max(r.hx, r.hz);
    r.slot = -1;
    if (r.d > 110 || (r.when && !r.when(camera))) continue;
    let i = nearest.length; while (i > 0 && nearest[i - 1].d > r.d) i--;
    nearest.splice(i, 0, r); if (nearest.length > MAX) nearest.pop();
  }
  head[0] = dev.off ? 0 : nearest.length;            // (dev.off: the tests compare the cost with and without)
  const sky = (1 - night) * (1 - .35 * dull), sun = ctx.sunDir;
  if (sun) { sunA[0] = sun.x; sunA[1] = sun.y; sunA[2] = sun.z; sunA[3] = Math.max(0, Math.min(1, sun.y * 5)) * (1 - dull); }
  lo[0] = lo[1] = lo[2] = 1e9; hi[0] = hi[1] = hi[2] = -1e9;      // one box round all of them: outside it a pixel asks no room
  for (let i = 0; i < nearest.length; i++) {
    const r = nearest[i], ex = Math.abs(r.ax) * r.hx + Math.abs(r.az) * r.hz + .1, ez = Math.abs(r.az) * r.hx + Math.abs(r.ax) * r.hz + .1;
    if (r.x - ex < lo[0]) lo[0] = r.x - ex; if (r.x + ex > hi[0]) hi[0] = r.x + ex; if (r.z - ez < lo[2]) lo[2] = r.z - ez; if (r.z + ez > hi[2]) hi[2] = r.z + ez;
    if (r.y0 - .1 < lo[1]) lo[1] = r.y0 - .1; if (r.y1 + .1 > hi[1]) hi[1] = r.y1 + .1;
  }
  for (let i = 0; i < nearest.length; i++) {
    const r = nearest[i], k = r.kind, j = i * 4, grey = 1 - .1 * dull * (1 - night); r.slot = i;
    A[j] = r.x; A[j+1] = r.z; A[j+2] = r.ax; A[j+3] = r.az;
    B[j] = r.hx; B[j+1] = r.hz; B[j+2] = r.y0; B[j+3] = r.y1;
    for (let n = 0; n < 3; n++) C[j+n] = (k.day[n] + (k.night[n] - k.day[n]) * night) * grey;
    C[j+3] = k.glow;
    D[j] = r.key[0]; D[j+1] = r.key[1]; D[j+2] = r.church ? 1 : r.well ? 2 : 0; D[j+3] = k.street;
    E[j] = r.window ? k.win * sky : 0; E[j+1] = k.depth; E[j+2] = k.bays; E[j+3] = r.back;
    F[j] = k.lamp[0] + (k.lamp[1] - k.lamp[0]) * night; F[j+1] = k.gap; F[j+2] = r.floor; F[j+3] = Math.min(r.y1 - .55, r.floor + (k.lampH ?? 3.6));
    if (r.grid) G.set(r.grid, j); else { G[j] = G[j+1] = k.gap; G[j+2] = G[j+3] = 0; }
    if (r.well) { E[j+1] = r.well[0]; E[j+2] = r.well[1]; E[j+3] = r.well[2]; }
  }
  occlude(ctx, dt);
}
export const dev = { off: false };
export const stats = () => ({ all: rooms.length, near: head[0] });
// For a frame drawn in two passes (the Sala Borsa: the street first, then the hall): a room can be left out of one of them
export const roomInPass = (r, on) => { if (r.slot >= 0) B[r.slot * 4 + 3] = on ? r.y1 : -1e9; };

// The light of the room at a point (x, z in the world, y above the base) facing n: irradiance, with rK how far inside
const GLSL = `uniform vec4 roomH, roomO, roomS, roomLo, roomHi, roomA[${MAX}], roomB[${MAX}], roomC[${MAX}], roomD[${MAX}], roomE[${MAX}], roomF[${MAX}], roomG[${MAX}]; uniform sampler2D roomOcc;
float rK = 0., rStreet = 1., rGlow = 1.;
vec3 roomLight(vec3 wp, vec3 n) {
  rK = 0.; rStreet = 1.; rGlow = 1.; int at = 0;
  if (roomH.x <= 0.) return vec3(0.);
  vec3 p = wp + n*.22;
  if (any(lessThan(p, roomLo.xyz)) || any(greaterThan(p, roomHi.xyz))) return vec3(0.);
  for (int i = 0; i < ${MAX}; i++) { if (float(i) >= roomH.x) break;
    vec4 a = roomA[i], b = roomB[i]; vec2 o = p.xz - a.xy;
    float e = min(min(b.x - abs(o.x*a.z + o.y*a.w), b.y - abs(o.y*a.z - o.x*a.w)), min(p.y - b.z, b.w - p.y));
    if (e <= -.05) continue; float k = smoothstep(-.05, .2, e); if (k > rK) { rK = k; at = i; } }
  if (rK <= 0.) return vec3(0.);
  vec4 a = roomA[at], b = roomB[at], c = roomC[at], d = roomD[at], w = roomE[at], f = roomF[at];
  rStreet = d.w; rGlow = c.w;
  if (d.z > .5 && d.z < 1.5) return c.rgb*(.87 + .16*n.y);
  vec2 o = p.xz - a.xy, l = vec2(dot(o, a.zw), o.y*a.z - o.x*a.w), nl = vec2(dot(n.xz, a.zw), n.z*a.z - n.x*a.w);
  vec3 ln = vec3(nl.x, n.y, nl.y);
  float y = p.y, up = y - f.z, flatY = 1. - n.y*n.y;
  // soft shade where two surfaces meet: walls, floor, ceiling
  float ao = (1. - .5*(1. - nl.x*nl.x)*exp(-max(b.x - abs(l.x), 0.)/.9)) * (1. - .5*(1. - nl.y*nl.y)*exp(-max(b.y - abs(l.y), 0.)/.9))
           * (1. - .36*flatY*exp(-max(up, 0.)/.7)) * (1. - .45*flatY*exp(-max(b.w - y, 0.)/1.1));
  vec3 amb = c.rgb*(.84 + .22*n.y)*(n.y < -.5 && up < 1.4 ? .45 : 1.);
  // a glass-roofed square (Sala Borsa): light from above, dim under the galleries, the sun's patch moving across it
  float beam = 0.;
  if (d.z > 1.5) {
    float open_ = smoothstep(-.6, 1.6, min(w.y - abs(l.x), w.z - abs(l.y))), upper = smoothstep(2., w.w, y);
    amb *= mix(mix(.58, .8, upper), 1.08, open_);
    if (roomS.w > 0. && roomS.y > .1) { float t = max(w.w + 3. - y, 0.)/roomS.y; vec2 h = l + vec2(dot(roomS.xz, a.zw), roomS.z*a.z - roomS.x*a.w)*t;
      float in_ = smoothstep(0., .5, min(w.y - abs(h.x), w.z - abs(h.y))), bars = smoothstep(.04, .12, abs(fract(h.x/2.6) - .5))*smoothstep(.04, .12, abs(fract(h.y/2.6) - .5));
      beam = 1.5*roomS.w*in_*mix(.45, 1., bars)*max(dot(n, roomS.xyz), 0.); }
  }
  // daylight from the windows: brightest in front of each, gone towards the back, on what is turned towards it
  float day = 0.;
  if (w.x > 0.) {
    vec2 k = vec2(dot(d.xy, a.zw), d.y*a.z - d.x*a.w);
    float H = abs(k.x)*b.x + abs(k.y)*b.y, along = dot(l, k), s = l.x*k.y - l.y*k.x, bay = smoothstep(.2, .8, .5 + .5*cos(6.2832*s/w.z));
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? 1. : -1., q = max(H - side*along, 0.), str = i == 0 ? 1. : w.w;
      if (str <= 0.) continue;
      float face = .16 + .84*max(dot(ln, normalize(vec3(side*k.x, 1.15, side*k.y))), 0.);
      day += str * exp(-q/w.y) * mix(.15 + 1.7*bay, 1., smoothstep(1., 6., q)) * face;
      // and where the sun is on that side, the shape of each window thrown across the floor and walls
      float toward = dot(roomS.xz, side*vec2(d.xy));
      if (roomS.w > 0. && toward > .12) {
        float t = q/toward, h = up + t*roomS.y, x = s + t*dot(roomS.xz, a.zw*k.y - vec2(-a.w, a.z)*k.x);
        float pane = smoothstep(.40, .33, abs(fract(x/w.z + .5) - .5))*smoothstep(.25, .45, h)*smoothstep(3.7, 3.3, h);
        beam += 1.9*roomS.w*pane*max(dot(n, roomS.xyz), 0.)*(i == 0 ? 1. : min(w.w*1.4, 1.));
      }
    }
    day *= w.x*(1. - .4*smoothstep(3., 6.5, up));
  }
  // pools of light under the lamps, a halo on the ceiling above each
  float lamp = 0.;
  if (f.x > 0.) {
    vec4 gr = roomG[at]; vec2 g = l - (gr.zw + gr.xy*floor((l - gr.zw)/gr.xy + .5)); float hy = f.w - y, s2 = .2*hy*hy + .3;
    lamp = f.x * exp(-dot(g, g)/s2) * (.25 + .75*max(dot(ln, normalize(vec3(-g.x, hy, -g.y))), 0.)) * smoothstep(-.6, 0., hy);
  }
  ao = mix(ao, 1., clamp(day*.5, 0., .85));       // corners stay open where daylight pours in
  vec3 sum = (amb + day*vec3(.94, .99, 1.08))*ao + beam*vec3(1.18, 1., .72) + lamp*vec3(1.16, .96, .70)*mix(1., ao, .5);
  if (n.y > .6 && roomO.w > 0. && abs(wp.y - f.z) < .35) { vec2 t = (wp.xz - roomO.xy)*roomO.z + .5;
    if (t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1.) sum *= 1. - roomO.w*(1. - textureLod(roomOcc, t, 0.).r); }
  return sum/(1. + .22*max(sum - 2.4, 0.));
}
`;

// Called once by lib/lights.js, after its own additions and before the first material is compiled
export function patchRooms() {
  const S = THREE.ShaderChunk;
  S.lights_pars_begin = GLSL + S.lights_pars_begin;
  const begin = S.lights_fragment_begin
    .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= 1. - rK;')
    .replace(/irradiance \+= getHemisphereLightIrradiance\( hemisphereLights\[ i \], geometryNormal \);/, 'irradiance += mix(getHemisphereLightIrradiance(hemisphereLights[ i ], geometryNormal), roomE_, rK);');
  if (!begin.includes('1. - rK') || !begin.includes('roomE_, rK')) console.warn('rooms: light chunk changed, interiors keep the outdoor light');
  S.lights_fragment_begin = `vec3 roomE_ = vec3(0.);
{ vec3 rp = cameraPosition - vViewPosition*mat3(viewMatrix); rp.y = vLampY; roomE_ = roomLight(rp, normalize(normal*mat3(viewMatrix))); }
if (rK > 0.) totalEmissiveRadiance *= mix(1., rGlow, rK*(1. - smoothstep(.45, .75, dot(totalEmissiveRadiance, vec3(.333)))));
float roomLampK = mix(1., rStreet, rK);
` + begin;
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[k].uniforms, uniforms);
}

// For a material that paints its own light: the room's shade over it. ref: the irradiance that leaves it as painted
export function bakedRoom(material, ref = 1.35, lo = .3, hi = 1.15) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (s, renderer) {
    before.call(this, s, renderer); Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vRoom;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 rv = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  rv = instanceMatrix*rv;
#endif
  vRoom = (modelMatrix*rv).xyz; }`);
    s.fragmentShader = 'varying vec3 vRoom;\n' + GLSL + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 rn = normalize(cross(dFdx(vRoom), dFdy(vRoom))), re = roomLight(vRoom, rn);
  if (rK > 0.) outgoingLight = mix(outgoingLight, min(outgoingLight, vec3(.9))*clamp(re/${ref.toFixed(2)}, ${lo.toFixed(2)}, ${hi.toFixed(2)}), rK); }   // (painted brighter than white would stay burnt)
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = function () { return key.call(this) + '|room' + ref + lo + hi; };
  return material;
}
