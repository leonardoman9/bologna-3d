// Light inside rooms, in one place. Every lit material in the city gets its daylight from the sun and the open sky;
// indoors there is neither, so whatever lies inside one of the boxes below (walls, furniture, people, loose things) takes
// the room's own soft light instead: no direct sun, an ambient with a gentle fill from the windows side, street lamps and
// faint glows turned down. It is decided per pixel from where the surface is (a wall is tested just in front of itself,
// so the outside face of the same wall stays in the sun), which means nothing changes when you walk in or out.
// Materials that light themselves (MeshBasicMaterial, the baked nave of San Petronio) are not touched.
import * as THREE from 'three';
import { P0, PHI } from './rooms-plan.js';
import * as ST from './station-plan.js';
import * as AUTO from './autostazione-plan.js';

const MAX = 20;
const head = new Float32Array(4), A = new Float32Array(MAX * 4), B = new Float32Array(MAX * 4), C = new Float32Array(MAX * 4), D = new Float32Array(MAX * 4);
const rooms = [];
// Kinds of light: irradiance by day and by night, how much of a faint glow is kept, how much of the street lamps
export const LIGHT = {
  hall:    { day: [2.08, 2.01, 1.90], night: [1.18, 1.07, .91], glow: .5, lamps: .3 },     // big windows: station, shops
  glazed:  { day: [1.55, 1.52, 1.45], night: [1.20, 1.06, .88], glow: .6, lamps: .3 },     // Salaborsa's glass roof
  under:   { day: [1.68, 1.66, 1.64], night: [1.68, 1.66, 1.64], glow: .7, lamps: .35 },    // lamps only, the same all day
  cosy:    { day: [1.78, 1.60, 1.37], night: [1.48, 1.26, 1.02], glow: .75, lamps: .2 },     // bars and little shops
  shop:    { day: [1.78, 1.60, 1.37], night: [1.48, 1.26, 1.02], glow: .35, lamps: .2 },    // rooms whose own lamps are already painted on every surface
  church:  { day: [1.30, 1.21, 1.08], night: [.52, .46, .42], glow: 1, lamps: 0 },
};
// toWorld(u, v) -> [x, z] is the room's own frame; u0..u1, v0..v1 its plan, y0..y1 its height above the building's base
export function addLightRoom(toWorld, u0, u1, v0, v1, y0, y1, kind = 'hall', { window = null, fill = .28 } = {}) {
  const [x, z] = toWorld((u0 + u1) / 2, (v0 + v1) / 2), [ax, az] = toWorld((u0 + u1) / 2 + 1, (v0 + v1) / 2), l = Math.hypot(ax - x, az - z) || 1;
  let key = [0, 0];
  if (window) { const [wx, wz] = toWorld((u0 + u1) / 2 + window[0], (v0 + v1) / 2 + window[1]), k = Math.hypot(wx - x, wz - z) || 1; key = [(wx - x) / k, (wz - z) / k]; }
  const room = { x, z, ax: (ax - x) / l, az: (az - z) / l, hx: (u1 - u0) / 2, hz: (v1 - v0) / 2, y0, y1, kind: LIGHT[kind], key, fill: window ? fill : 0, d: 0 };
  rooms.push(room); return room;
}
{ // ---- the rooms whose plans are shared; layers with private plans call addLightRoom themselves
  addLightRoom(ST.at, -.1, ST.WIDTH + .1, -.1, ST.DEPTH + .1, -.3, ST.HALL + .2, 'hall', { window: [0, -1] });
  for (const R of [ST.ROOM, ...ST.ROOMS]) addLightRoom(ST.at, R.u0, R.u1, R.d0, R.d1, -.3, R.h + .2, R.kind === 'bar' || R.kind === 'burger' ? 'cosy' : 'hall', { window: [0, -1] });
  addLightRoom(AUTO.at, 0, AUTO.W, AUTO.REC - .1, AUTO.D, -.3, AUTO.CEIL + .15, 'hall', { window: [0, -1] });
  // everything below the street: underpasses and Alta Velocita at the station, the Cinema Modernissimo
  addLightRoom(ST.at, -262, 140, -34, 162, -30, -.7, 'under');
  const cine = (u, w) => [P0[0] + u * Math.cos(PHI) - w * Math.sin(PHI), P0[1] + u * Math.sin(PHI) + w * Math.cos(PHI)];
  addLightRoom(cine, -3.2, 56.5, -9.6, 11.6, -12, -.35, 'under');
  const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, cx = (PR[0] - PL[0]) / W, cz = (PR[1] - PL[1]) / W;
  const church = (u, d) => [PL[0] + u * cx + d * cz, PL[1] + u * cz - d * cx];
  addLightRoom(church, .9, 62.9, 1.3, 121, -.5, 8, 'church');       // people and loose things only; the nave itself lights itself, the roofs outside are higher
}

const nearest = [];
export function updateRooms(camera, night, dull) {
  const c = camera.position;
  nearest.length = 0;
  for (const r of rooms) {
    const dx = c.x - r.x, dz = c.z - r.z; r.d = Math.hypot(dx, dz) - Math.max(r.hx, r.hz);
    r.slot = -1;
    if (r.d > 110 || (r.when && !r.when(camera))) continue;
    let i = nearest.length; while (i > 0 && nearest[i - 1].d > r.d) i--;
    nearest.splice(i, 0, r); if (nearest.length > MAX) nearest.pop();
  }
  head[0] = nearest.length;
  for (let i = 0; i < nearest.length; i++) {
    const r = nearest[i], k = r.kind, j = i * 4, grey = 1 - .14 * dull * (1 - night); r.slot = i;
    A[j] = r.x; A[j+1] = r.z; A[j+2] = r.ax; A[j+3] = r.az;
    B[j] = r.hx; B[j+1] = r.hz; B[j+2] = r.y0; B[j+3] = r.y1;
    for (let n = 0; n < 3; n++) C[j+n] = (k.day[n] + (k.night[n] - k.day[n]) * night) * grey;
    C[j+3] = k.glow;
    D[j] = r.key[0]; D[j+1] = r.key[1]; D[j+2] = r.fill * (1 - .8 * night); D[j+3] = k.lamps;
  }
}
// For a frame drawn in two passes (the Sala Borsa: the street first, then the hall): a room can be left out of one of them
export const roomInPass = (r, on) => { if (r.slot >= 0) B[r.slot * 4 + 3] = on ? r.y1 : -1e9; };
export const stats = () => ({ all: rooms.length, near: head[0] });

// Called once by lib/lights.js, after its own additions and before the first material is compiled
export function patchRooms() {
  const S = THREE.ShaderChunk;
  S.lights_pars_begin = `uniform vec4 roomH, roomA[${MAX}], roomB[${MAX}], roomC[${MAX}], roomD[${MAX}]; float roomLampK = 1.;\n` + S.lights_pars_begin;
  const begin = S.lights_fragment_begin
    .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= 1. - roomK;')
    .replace(/irradiance \+= getHemisphereLightIrradiance\( hemisphereLights\[ i \], geometryNormal \);/, 'irradiance += mix(getHemisphereLightIrradiance(hemisphereLights[ i ], geometryNormal), roomE, roomK);');
  if (!begin.includes('1. - roomK') || !begin.includes('roomE, roomK')) console.warn('rooms: light chunk changed, interiors keep the outdoor light');
  S.lights_fragment_begin = `float roomK = 0.; vec3 roomE = vec3(0.);
if (roomH.x > 0.) {
  vec3 rn = normalize(normal*mat3(viewMatrix)), rp = cameraPosition - vViewPosition*mat3(viewMatrix); rp.y = vLampY; rp += rn*.22;
  vec4 rc = vec4(0.), rd = vec4(0.);
  for (int i = 0; i < ${MAX}; i++) { if (float(i) >= roomH.x) break;
    vec4 a = roomA[i], b = roomB[i]; vec2 o = rp.xz - a.xy;
    float e = min(min(b.x - abs(o.x*a.z + o.y*a.w), b.y - abs(o.y*a.z - o.x*a.w)), min(rp.y - b.z, b.w - rp.y));
    if (e <= -.05) continue; float k = smoothstep(-.05, .2, e); if (k > roomK) { roomK = k; rc = roomC[i]; rd = roomD[i]; } }
  if (roomK > 0.) {
    roomE = rc.rgb*(.87 + .16*rn.y + rd.z*max(0., dot(rn.xz, rd.xy)));
    roomLampK = mix(1., rd.w, roomK);
    totalEmissiveRadiance *= mix(1., rc.a, roomK*(1. - smoothstep(.3, .7, dot(totalEmissiveRadiance, vec3(.333)))));
  }
}
` + begin;
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[k].uniforms, {
    roomH: { value: head }, roomA: { value: A }, roomB: { value: B }, roomC: { value: C }, roomD: { value: D } });
}
