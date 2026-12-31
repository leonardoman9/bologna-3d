// Porta Europa: the gate-building over via Stalingrado with the raised square of hanging gardens behind it (piazza Vieira de
// Mello), after photographs. The road runs at street level under the square for 96 m; stairs lead up from both ends and from the
// west; on the square one walks among the gardens and into the two CUBBO rooms. Plan and the rule for who is up and who is under
// are in lib/portaeuropa-plan.js; tools/patch-portaeuropa.mjs gives the road back to the map data. Brand names are misspelt.
import * as THREE from 'three';
import * as P from '../lib/portaeuropa-plan.js';
import { Build, materials, canvasTexture } from '../lib/portaeuropa-kit.js';
import { registerProp } from '../lib/indoor.js';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { counterPanel } from '../lib/verdi-kit.js';
import { sitting } from '../lib/sit.js';
import { Flat } from './streets.js';

const { H, SOFFIT, at, local, PYLON, PASSAGE, PAVILION, ARTE, STUDIO, DECK, BLOCKS, STAIRS, GARDENS, inside } = P;
const STONE = '#b9b7b3', STONE2 = '#a5a29d', DARK = '#4a4c50', PANEL = '#8f9194', RED = '#a2503d', FIN = '#9a5f50', ALU = '#c3c6c8', CONC = '#b4b0a8';
const GLASSES = ['#51697c', '#5d768a', '#48606f', '#6a8294', '#41576a'];
let seed = 3; const R = () => (seed = (seed*16807) % 2147483647)/2147483647;

export async function add(ctx) {
  const { geo, scene } = ctx; if (!geo.height) return;
  const M = materials(ctx.uniforms), root = new THREE.Group(), loose = new THREE.Group(); root.name = loose.name = 'Porta Europa'; scene.add(root, loose);
  const B = new Build(M), wait = () => new Promise(r => setTimeout(r, 0));

  // ================= who is up and who is under
  const walker = { pe: null }, up = () => !!walker.pe?.up, close = () => P.near(ctx.player.x, ctx.player.z, 30);
  const driving = () => ctx.traffic?.driving?.v || (ctx.driver && !['walk', 'seat'].includes(ctx.driver.kind) ? ctx.driver : null);
  const floor0 = geo.floor, floorFor0 = geo.floorFor, ceiling = geo.ceiling.bind(geo), apart0 = geo.apart;
  // asked for spots the walker has not reached yet: answers without remembering
  const peek = (x, z) => {
    const [u, w] = local(x, z), st = P.stairAt(u, w); if (st !== null) return st; if (!P.onDeck(u, w)) return 0;
    const s = walker.pe, isUp = !s || (x - s.x)**2 + (z - s.z)**2 > 64 ? !driving() : s.up || s.h > H - 1.6; return isUp ? H + P.gardenRise(u, w) : 0;
  };
  geo.floor = (x, z, y) => P.near(x, z) ? Math.max(peek(x, z), floor0?.(x, z, y) || 0) : floor0?.(x, z, y) || 0;
  geo.floorFor = (p, x, z) => P.near(x, z) ? P.height(p, x, z) : floorFor0 ? floorFor0(p, x, z) : floor0?.(x, z) || 0;
  const underRoad = (u, w) => u < 96 && Math.abs(w) < 17.5 && u > P.southEdge(w);
  geo.ceiling = (x, z) => {
    if (!P.near(x, z)) return ceiling(x, z); const [u, w] = local(x, z);
    if (up()) return u > PYLON.u0 && u < PYLON.u1 && Math.abs(w) > PYLON.pass[0] && Math.abs(w) < PYLON.pass[1] || u > -1 && u < 21 && w > PASSAGE.w0 && w < PASSAGE.w1 ? H + 3.2 : ceiling(x, z);
    return underRoad(u, w) ? SOFFIT - .1 : ceiling(x, z);
  };
  const upOf = o => o === walker ? up() : !!o?.pe?.up;
  geo.apart = (v, m) => !!apart0?.(v, m) || !!m && P.near(m.x, m.z) && upOf(v || walker) !== upOf(m.ref === 'player' ? walker : m);
  // walls of each level are only there for who is on it (the player's level)
  const only = (thing, when) => (Object.defineProperty(thing, 'off', { get: () => !when(), set: () => {} }), thing);
  const under = () => !up(), line = (pts, when, closed = false) => { for (let i = 1; i < pts.length + (closed ? 1 : 0); i++) { const w = geo.addWall(at(...pts[i-1]), at(...pts[i % pts.length])); if (when) only(w, when); } };
  const post = (u, w, r, when) => { const p = geo.addPost(...at(u, w), r); if (when) only(p, when); return p; };

  // ================= ground: the plinth under the square, the underpass
  const lobby = (A, C, n, y1 = SOFFIT) => {      // glazed ground floor behind a stone frame
    const F = B.frame(A, C, n), holes = []; for (let s = 1.2; s + 2.6 < F.L; s += 3.4) holes.push([s, s + 2.6, .5, 3.7]);
    B.pierced('stone', F, 0, F.L, 0, y1, holes, STONE2);
    for (const [s0, s1, y0, y3] of holes) { for (let k = 0; k < 2; k++) B.rect('glass', F, s0 + k*1.3 + .04, s0 + k*1.3 + 1.26, y0, y3, GLASSES[R()*5 | 0], -.12, { lit: R() < .45 ? .35 + R()*.3 : 0 }); B.rect('metal', F, s0 + 1.26, s0 + 1.34, y0, y3, DARK, -.12); }
  };
  lobby([96, -17.5], [0, -17.5], -1); lobby([0, 17.5], [96, 17.5], -1);
  lobby([0, -29], [0, -17.5], 1); lobby([0, 17.5], [0, 25], 1);
  for (const [A, C] of [[[0,-29], [16,-29]], [[16,-29], [16,-42]], [[16,-42], [37,-42]]]) lobby(A, C, -1, H);
  lobby([0, 25], [21, 25], 1, H); lobby([21, 25], [21, 41], 1, H);
  for (const block of BLOCKS) line(block, under, true);
  for (const s of [-1, 1]) line([[PYLON.u0, s*17.5], [PYLON.u0, s*PYLON.w0], [PYLON.u1, s*PYLON.w0], [PYLON.u1, s*17.5]], under);
  // under the square the ground is paved from wall to wall: the city's own ground paint, over the grass and under the carriageways
  { const g = new Flat(); g.poly([[[-3, -17.4], [PYLON.u1, -17.4], [PYLON.u1, 17.4], [-3, 17.4]].map(q => at(...q))], 4);
    const m = g.mesh(ctx.groundMaterial, -7.8); m.frustumCulled = false; ctx.scene.add(m); }
  // the ceiling over the road, its beams and lamps
  for (let w = -17.5; w < 17.4; w += 1.75) { const a = P.southEdge(w), b = P.southEdge(w + 1.75); B.quad('stone', [a, SOFFIT, w], [b, SOFFIT, w + 1.75], [PYLON.u1, SOFFIT, w + 1.75], [PYLON.u1, SOFFIT, w], '#8c8a86'); }
  for (let u = 9; u < 92; u += 9) {
    B.box('plain', u - .25, u + .25, SOFFIT - .28, SOFFIT, -17.5, 17.5, '#77746f');
    for (const w of [-7, 6.8]) B.box('glow', u + 3.6, u + 5.4, SOFFIT - .06, SOFFIT - .01, w - .22, w + .22, '#ffe9bd');
  }
  (ctx.roofs ||= []).push({ h: SOFFIT, p: [[[P.southEdge(-17.5), -17.5], [PYLON.u1, -17.5], [PYLON.u1, 17.5], [P.southEdge(17.4), 17.5], [P.southEdge(0), 0]].map(q => at(...q))] });      // rain and snow stop at the deck
  // columns on the central reservation and against the sidewalks, with a low kerb
  for (let u = 8; u <= 92; u += 12) { for (const w of [-.1, -16.9, 16.9]) {
    const r = w === -.1 ? .42 : .34, ring = Array.from({ length: 12 }, (_, i) => [u + Math.cos(i*Math.PI/6)*r, w + Math.sin(i*Math.PI/6)*r]);
    for (let i = 0; i < 12; i++) { const a = ring[i], b = ring[(i+1)%12]; B.quad('plain', [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], SOFFIT, b[1]], [a[0], SOFFIT, a[1]], CONC); }
    post(u, w, r, under); } }
  for (const [u0, u1] of [[6, 94]]) B.box('plain', u0, u1, 0, .12, -.9, .7, '#98938a');
  for (let u = 12; u < 92; u += 24) for (const w of [-12.5, 12.5]) { const [x, z] = at(u, w); ctx.lights?.add({ x, y: SOFFIT - .5, z, color: '#ffe3bc', intensity: .9, radius: 13, night: true }); }
  addLightRoom(at, 1, 95, -17.4, 17.4, -.3, SOFFIT + .05, 'under', { grid: P.DECK_LAMPS, lampH: SOFFIT - .2, lamp: [2.6, 2.6] });
  await wait();

  // ================= the square: paving, parapets, the hanging gardens
  B.lid('pave', DECK, H, '#d9d2c6');
  B.lid('pave', [[-1.2, PASSAGE.w0], [23, PASSAGE.w0], [23, PASSAGE.w1], [-1.2, PASSAGE.w1]], H + .004, '#d9d2c6');
  for (const s of [-1, 1]) B.lid('pave', [[81, s*PYLON.pass[0]], [PYLON.u1, s*PYLON.pass[0]], [PYLON.u1, s*PYLON.pass[1]], [81, s*PYLON.pass[1]]], H + .004, '#cfc8bc');
  const rail = (A, C) => { const F = B.frame(A, C); for (let s = 0; s <= F.L + .01; s += F.L/Math.ceil(F.L/1.6)) B.stick('metal', F, s - .03, s + .03, H, H + 1.05, -.03, .03, DARK);
    B.stick('metal', F, 0, F.L, H + 1.05, H + 1.11, -.05, .05, ALU); B.stick('metal', F, 0, F.L, H + .5, H + .53, -.015, .015, DARK); B.rect('clear', F, .05, F.L - .05, H + .12, H + .98, '#fff'); line([A, C], up); };
  for (const [A, C] of [[[16,-29.3], [16,-42]], [[16,-42], [16.9,-42]], [[20.1,-42], [37,-42]], [[21.3,25], [33,25]]]) rail(A, C);
  for (const g of GARDENS) {
    B.lid('plain', g, H + .3, '#5f7a3f');
    for (let i = 0; i < g.length; i++) { const F = B.frame(g[i], g[(i+1)%g.length]); B.rect('stone', F, 0, F.L, H, H + .3, '#cfc9bd'); B.stick('plain', F, 0, F.L, H + .3, H + .34, -.09, .09, '#d8d2c6'); }
  }
  // flowering clumps, low shrubs and the young trees of the gardens
  const blob = (k, u, y, w, r, h, color, n = 6) => { const ring = (rr, yy) => Array.from({ length: n }, (_, i) => [u + Math.cos(i*6.283/n)*rr, yy, w + Math.sin(i*6.283/n)*rr]);
    const lv = [ring(r*.7, y), ring(r, y + h*.4), ring(r*.65, y + h*.82), ring(.02, y + h)]; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) B.quad(k, lv[j][i], lv[j][(i+1)%n], lv[j+1][(i+1)%n], lv[j+1][i], color); };
  const greens = ['#4f6b36', '#5c7a3c', '#43602f', '#6b8745'];
  for (const g of GARDENS) {
    const us = g.map(p => p[0]), ws = g.map(p => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), w0 = Math.min(...ws), w1 = Math.max(...ws), spot = () => { for (let i = 0; i < 30; i++) { const u = u0 + R()*(u1-u0), w = w0 + R()*(w1-w0); if (inside(u, w, g)) return [u, w]; } return null; };
    const n = Math.min(26, (u1-u0)*(w1-w0)/9 | 0);
    for (let i = 0; i < n; i++) { const p = spot(); if (!p) continue; blob('plain', p[0], H + .3, p[1], .25 + R()*.45, .2 + R()*.4, greens[R()*4 | 0]); if (R() < .35) for (let k = 0; k < 5; k++) blob('plain', p[0] + R() - .5, H + .55 + R()*.25, p[1] + R() - .5, .09, .13, R() < .6 ? '#c9c4ee' : '#f2f0ea', 5); }
    for (let i = 0; i < Math.max(1, (u1-u0)*(w1-w0)/110 | 0); i++) { const p = spot(); if (!p) continue; const [u, w] = p, h = 2.1 + R()*.8;
      B.box('plain', u - .08, u + .08, H + .3, H + .3 + h, w - .08, w + .08, '#6d5a48');
      for (let k = 0; k < 7; k++) blob('plain', u + (R() - .5)*1.5, H + h - .2 + R()*1.8, w + (R() - .5)*1.5, .55 + R()*.45, .8 + R()*.6, greens[R()*4 | 0], 7);
      post(u, w, .16, up); }
  }
  await wait();

  // ================= stairs
  for (const { a, b, hw } of STAIRS) {
    const L = Math.hypot(b[0]-a[0], b[1]-a[1]), du = (b[0]-a[0])/L, dw = (b[1]-a[1])/L, at2 = (s, t) => [a[0] + du*s - dw*t, a[1] + dw*s + du*t], run = L - .6, n = Math.ceil(H/.17), q = (s, t, y) => { const [u, w] = at2(s, t); return [u, y, w]; };
    for (let i = 0; i < n; i++) { const s0 = run*i/n, s1 = i === n-1 ? L : run*(i+1)/n, y = H*(i+1)/n;
      B.quad('stone', q(s0, -hw, y), q(s1, -hw, y), q(s1, hw, y), q(s0, hw, y), i % 2 ? '#bdb7ac' : '#c8c2b7'); B.quad('plain', q(s0, -hw, y - H/n), q(s0, hw, y - H/n), q(s0, hw, y), q(s0, -hw, y), '#8e887f');
      for (const t of [-hw, hw]) B.quad('stone', q(s0, t, 0), q(s1, t, 0), q(s1, t, y), q(s0, t, y), STONE2); }
    for (const t of [-hw + .1, hw - .1]) { for (let s = 0; s <= run; s += run/Math.ceil(run/1.5)) { const y = H*s/run; B.quad('metal', q(s - .03, t, y), q(s + .03, t, y), q(s + .03, t, y + 1), q(s - .03, t, y + 1), DARK); }
      B.quad('metal', q(0, t, .98), q(run, t, H + .98), q(run, t, H + 1.06), q(0, t, 1.06), ALU); B.quad('metal', q(run, t, H + .98), q(L, t, H + .98), q(L, t, H + 1.06), q(run, t, H + 1.06), ALU); }
    for (const t of [-hw, hw]) line([at2(0, t), at2(L, t)]);
  }

  // ================= the portal: two stone towers, the bridge of offices between them, the glazed tube
  const TOP = H + 29, LOW = H + 18, { u0: PU0, u1: PU1, w0: IN, w1: OUT, pass: [D0, D1] } = PYLON;
  const faces = (u, dir) => {      // a face of the portal, seen from outside: s runs from west to east for the south face
    const F = B.frame([u, -OUT], [u, OUT], -dir), S = w => w + OUT, holes = [];
    for (const s of [-1, 1]) for (const w of [19.2, 22.8]) for (const y of [H + 10.5, H + 14.8, H + 23.6]) holes.push([S(s*w - .55), S(s*w + .55), y, y + 1.3]);
    const band = [S(-17.2), S(17.2), H + 21.4, H + 26.6], doors = [-1, 1].map(s => [S(s*(D0+D1)/2 - (D1-D0)/2), S(s*(D0+D1)/2 + (D1-D0)/2), H, H + 3.4]), gap = [S(-IN), S(IN), -1, LOW];
    B.pierced('stone', F, 0, F.L, 0, TOP, [...holes, band, ...doors, gap], STONE);
    for (const [s0, s1, y0, y1] of holes) { B.rect('glass', F, s0, s1, y0, y1, '#27333d', .16, { lit: R() < .2 ? .5 : 0 }); for (const [a, b, c, d] of [[s0, s1, y0, y0 + .08], [s0, s1, y1 - .08, y1], [s0, s0 + .08, y0, y1], [s1 - .08, s1, y0, y1]]) B.rect('metal', F, a, b, c, d, DARK, .14); }
    const [s0, s1, y0, y1] = band, cols = 20, cw = (s1 - s0)/cols, rh = (y1 - y0)/3;
    B.rect('metal', F, s0, s1, y0, y1, '#2c3238', .04);
    for (let i = 0; i < cols; i++) for (let j = 0; j < 3; j++) B.rect('glass', F, s0 + i*cw + .05, s0 + (i+1)*cw - .05, y0 + j*rh + .05, y0 + (j+1)*rh - .05, GLASSES[R()*5 | 0], .09, { lit: R() < .22 ? .45 + R()*.4 : 0 });
  };
  faces(PU0, -1); faces(PU1, 1);
  for (const s of [-1, 1]) {
    for (const [w, n] of [[s*IN, -s], [s*OUT, s]]) { const F = B.frame([PU0, w], [PU1, w], n), holes = w === s*IN ? [] : [3, 8, 12].flatMap(a => [H + 9, H + 13, H + 17, H + 21, H + 25].map(y => [a, a + 1.1, y, y + 1.3]));
      B.pierced('stone', F, 0, F.L, 0, w === s*IN ? LOW : TOP, holes, STONE); for (const [a, b, c, d] of holes) B.rect('glass', F, a, b, c, d, '#27333d', -.16); }
    // the walk through the foot of the tower, up from the stair
    for (const w of [s*D0, s*D1]) { const F = B.frame([PU0, w], [PU1, w]); B.rect('stone', F, 0, F.L, H, H + 3.4, STONE2); line([[PU0, w], [PU1, w]]); }
    B.quad('plain', [PU0, H + 3.4, s*D0], [PU1, H + 3.4, s*D0], [PU1, H + 3.4, s*D1], [PU0, H + 3.4, s*D1], '#6f6c68');
    B.box('glow', 87.5, 89.5, H + 3.3, H + 3.38, s*20.75 - .3, s*20.75 + .3, '#fff0cc');
    line([[PU0, s*D1], [PU0, s*OUT]], up); line([[PU0, s*IN], [PU0, s*D0]], up); line([[PU0, s*IN], [92, s*IN]], up);
    B.lid('plain', [[PU0, s*IN], [PU1, s*IN], [PU1, s*OUT], [PU0, s*OUT]], TOP, DARK);
  }
  // soffit of the bridge and its roof
  B.quad('stone', [PU0, LOW, -IN], [PU1, LOW, -IN], [PU1, LOW, IN], [PU0, LOW, IN], '#9a9b9e');
  B.lid('plain', [[PU0, -IN], [PU1, -IN], [PU1, IN], [PU0, IN]], TOP, DARK);
  for (const u of [PU0, PU1]) B.box('metal', u - .2, u + .2, TOP, TOP + .25, -OUT, OUT, DARK);
  for (let w = -14; w <= 14; w += 7) B.box('glow', 88 - .25, 88 + .25, LOW - .05, LOW - .01, w - 1.6, w + 1.6, '#cfe2ff');
  { // the tube
    const U = 88.6, Y = H + 9.4, r = 1.95, N = 20, pt = (i, w, k = 1) => [U + Math.cos(i*6.283/N)*r*k, Y + Math.sin(i*6.283/N)*r*k, w];
    for (let w = -IN; w < IN - .01; w += 1.5) { const w1 = Math.min(IN, w + 1.5);
      for (let i = 0; i < N; i++) { const side = Math.sin((i + .5)*6.283/N), win = side > -.25 && side < .75; if (win) B.quad('glass', pt(i, w + .06), pt(i+1, w + .06), pt(i+1, w1 - .06), pt(i, w1 - .06), '#7e99a6', { lit: .6 }); else B.quad('metal', pt(i, w), pt(i+1, w), pt(i+1, w1), pt(i, w1), ALU);
        if (win) for (const [a, b] of [[w, w + .06], [w1 - .06, w1]]) B.quad('metal', pt(i, a), pt(i+1, a), pt(i+1, b), pt(i, b), ALU);
        B.quad('metal', pt(i, w - .07, 1.035), pt(i+1, w - .07, 1.035), pt(i+1, w + .07, 1.035), pt(i, w + .07, 1.035), '#9da1a4'); } }
  }
  { // the glazed gallery along the north edge of the square, over the road
    const G0 = 92, G1 = PU1, S = B.frame([G0, -IN], [G0, IN], -1), N = B.frame([G1, -IN], [G1, IN], 1), top = H + 3.3;
    B.pierced('stone', N, 0, N.L, SOFFIT, H + .7, [], '#9b9c9e');
    for (const [F, y0] of [[S, H], [N, H + .7]]) { for (let s = 0; s < F.L - .1; s += 1.5) B.rect('glass', F, s + .04, Math.min(F.L, s + 1.5) - .04, y0 + .05, top - .45, GLASSES[R()*5 | 0], 0, { lit: .3 + R()*.3 });
      for (let s = 0; s <= F.L + .01; s += 1.5) B.rect('metal', F, s - .04, s + .04, y0, top - .45, DARK, 0); B.rect('stone', F, 0, F.L, top - .45, top, PANEL); B.rect('metal', F, 0, F.L, y0, y0 + .05, DARK); }
    B.lid('plain', [[G0, -IN], [G1, -IN], [G1, IN], [G0, IN]], top, DARK);
    line([[G0, -IN], [G0, IN]], up);
  }
  { // the sign on the roof, on a lattice, read from both ends of the road
    const t = canvasTexture(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.font = 'bold 150px Helvetica, Arial'; g.fillStyle = '#1d3f9c'; g.fillText('Unibol', 175, 185); const x = 175 + g.measureText('Unibol').width + 10; g.font = 'bold 80px Helvetica, Arial'; g.fillStyle = '#3c4048'; g.fillText('GRUBBO', x, 185);
      ['#2e8f4c', '#f4f4f4', '#c93a30'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 13; g.beginPath(); g.moveTo(14, 150 + i*24); g.quadraticCurveTo(90, 232 + i*9, 420, 205 + i*15); g.stroke(); }); });
    const sm = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0, alphaTest: .35, roughness: .6 });
    ctx.portaEuropaSign = sm;
    for (const [u, dir] of [[PU0 + .5, -1], [PU0 + .8, 1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.25), sm), [x, z] = at(u, 0), [x1, z1] = at(u + dir, 0); m.position.set(x, TOP + 2.7, z); m.rotation.y = Math.atan2(x1 - x, z1 - z); m.frustumCulled = false; root.add(m); }
    const F = B.frame([PU0 + .65, -8.8], [PU0 + .65, 8.8]);
    for (let s = 0; s <= F.L; s += 1.6) B.stick('metal', F, s - .04, s + .04, TOP, TOP + 4.8, -.04, .04, '#8d9296');
    for (const y of [.6, 2.7, 4.8]) B.stick('metal', F, 0, F.L, TOP + y - .04, TOP + y + .04, -.04, .04, '#8d9296');
  }
  await wait();

  // ================= the curved building at the south end of the square
  {
    const roof = (u, w) => H + 7.4 + Math.sin((w + 29)/54*Math.PI*2.3)*.9;
    const wall = (A, C, n, base, doors = []) => {      // curtain wall with a stone foot and a wavy top
      const F = B.frame(A, C, n), k = Math.max(1, Math.ceil(F.L/1.5));
      for (let i = 0; i < k; i++) { const s0 = F.L*i/k, s1 = F.L*(i+1)/k, a = F.f(s0, 0), b = F.f(s1, 0), ya = roof(a[0], a[2]), yb = roof(b[0], b[2]), q = (k2, p, r, y0, y1, y2, y3, c, o) => B.quad(k2, F.f(p, y0), F.f(r, y1), F.f(r, y2), F.f(p, y3), c, o);
        const door = doors.some(([d0, d1]) => s1 > d0 && s0 < d1);
        if (!door) { if (base < H) q('stone', s0, s1, base, base, H + .5, H + .5, STONE); const y0 = base < H ? H + .5 : H; for (const [c, d] of [[y0, H + 3.3], [H + 3.7, H + 6]]) q('glass', s0 + .05, s1 - .05, c, c, d, d, GLASSES[R()*5 | 0], { lit: R() < .4 ? .35 + R()*.45 : 0 }); }
        q('stone', s0, s1, H + 3.3, H + 3.3, H + 3.7, H + 3.7, STONE); q('stone', s0, s1, H + 6, H + 6, yb, ya, '#c9c7c2');
        for (const s of [s0, s1]) q('metal', s - .05, s + .05, door ? H + 3.3 : base < H ? H + .5 : H, door ? H + 3.3 : base < H ? H + .5 : H, roof(...[F.f(s, 0)[0], F.f(s, 0)[2]]), roof(...[F.f(s, 0)[0], F.f(s, 0)[2]]), ALU);
      }
    };
    const south = PAVILION.slice(0, 15), [we, ea] = [PAVILION[19], PAVILION[15]];
    for (let i = 1; i < south.length; i++) { const [a, b] = [south[i-1], south[i]];      // the passage opens in the east part
      if (b[1] <= PASSAGE.w0 || a[1] >= PASSAGE.w1) wall(a, b, -1, SOFFIT);
      else { const F = B.frame(a, b, -1), w = s => a[1] + (b[1]-a[1])*s/F.L, sAt = v => Math.max(0, Math.min(F.L, F.L*(v - a[1])/(b[1] - a[1]))), s0 = sAt(PASSAGE.w0), s1 = sAt(PASSAGE.w1);
        if (s0 > .05) wall(a, F.f(s0, 0).filter((_, j) => j !== 1), -1, SOFFIT); if (s1 < F.L - .05) wall(F.f(s1, 0).filter((_, j) => j !== 1), b, -1, SOFFIT); } }
    wall(we, south[0], -1, SOFFIT); wall(south[14], ea, -1, H);
    // north face, towards the square: west part and the two sides of the passage
    const north = [we, [19.4, -1.4], [19.5, .2], [21.7, 14.9], [21.6, 17]];
    for (let i = 1; i < north.length; i++) wall(north[i-1], north[i], 1, H);
    wall([21.5, 20.5], ea, 1, H);
    wall([21.6, 17], [21.5, 20.5], 1, H, [[0, 4]]);
    for (const w of [PASSAGE.w0, PASSAGE.w1]) { const F = B.frame([-1.2, w], [21.6, w]); B.rect('stone', F, 0, F.L, H, H + 3.2, STONE2); line([[-1.2, w], [21.6, w]], up); }
    B.lid('plain', [[-1.2, PASSAGE.w0], [21.6, PASSAGE.w0], [21.6, PASSAGE.w1], [-1.2, PASSAGE.w1]].reverse(), H + 3.2, '#8d8a85');
    for (const u of [4, 12, 19]) B.box('glow', u - .6, u + .6, H + 3.12, H + 3.18, 18.5, 19, '#fff0cc');
    // the roof follows the wave
    for (let w = -29.2; w < 24.6; w += 1.8) { const w1 = Math.min(24.6, w + 1.8), a = P.southEdge(Math.max(-26.8, w)), b = P.southEdge(Math.min(23.8, w1)), n = v => v < -1.4 ? 15.1 + (v + 29.2)/27.8*4.3 : v < 15 ? 19.4 + Math.max(0, v - .2)/14.7*2.2 : 21.6;
      B.quad('metal', [a, roof(0, w), w], [b, roof(0, w1), w1], [n(w1), roof(0, w1), w1], [n(w), roof(0, w), w], '#aeb3b5'); }
    line([[16,-29.3], [15.1,-29.2], [19.5,.2], [21.7,14.9], [21.6,17]], up); line([[21.5,20.5], [21.3,25]], up);
  }
  await wait();

  // ================= the office wings and their towers
  const HW = H + 19, FL = 3.8;
  const grid = (A, C, n, y0 = H, doors = [], rooms = []) => {      // mirror glass behind a grid of red steel tubes
    const F = B.frame(A, C, n), k = Math.round(F.L/1.5) || 1, step = F.L/k;
    for (let i = 0; i < k; i++) for (let y = y0; y < HW - .1; y += FL/2) { const s0 = i*step, s1 = s0 + step, y1 = Math.min(HW, y + FL/2);
      if (y < H + 3.6 && (doors.some(([a, b]) => s1 > a + .01 && s0 < b - .01) || rooms.some(([a, b]) => s1 > a + .01 && s0 < b - .01))) continue;
      B.rect('glass', F, s0, s1, y + .03, y1 - .03, GLASSES[R()*5 | 0], 0, { lit: R() < .18 ? .4 + R()*.4 : 0 }); B.rect('metal', F, s0, s1, y - .03, y + .03, DARK); }
    for (let s = 0; s <= F.L + .01; s += F.L/Math.max(1, Math.round(F.L/3))) { const gap = [...doors].some(([a, b]) => s > a - .3 && s < b + .3); B.stick('metal', F, s - .11, s + .11, gap ? H + 3.6 : y0, HW + .5, .55, .77, RED); for (let y = y0 + FL; y <= HW; y += FL) B.stick('metal', F, s - .05, s + .05, y - .05, y + .05, 0, .6, RED); }
    for (let y = y0 + FL; y <= HW + .5; y += FL) B.stick('metal', F, 0, F.L, Math.min(y, HW + .3) - .09, Math.min(y, HW + .3) + .09, .57, .75, RED);
  };
  const fins = (A, C, n) => {      // the outer fronts: ribs of red stone with a saw-tooth skyline
    const F = B.frame(A, C, n); for (let s = 0; s < F.L - .1; s += 1.6) { for (let y = 0; y < HW - .1; y += FL) B.rect('glass', F, s, Math.min(F.L, s + 1.6), y + .06, Math.min(HW, y + FL) - .06, GLASSES[R()*5 | 0], 0, { lit: R() < .12 ? .5 : 0 });
      B.stick('stone', F, s, s + .5, 0, HW + .5, .02, .6, FIN); B.quad('stone', F.f(s, HW + .5, .02), F.f(s, HW + .5, .6), F.f(s + .5, HW + 1.1, .6), F.f(s + .5, HW + 1.1, .02), FIN); }
    for (let y = FL; y < HW; y += FL) B.stick('metal', F, 0, F.L, y - .06, y + .06, 0, .05, DARK);
  };
  const plinth = (A, C, n) => lobby(A, C, n, H);
  // west wing: face to the square (with the door of the study room), its south end, outer fronts, roof
  { const sd = STUDIO.door, rs = (w) => [w[0] - 37, w[1] - 37];
    grid([37, -42], [82, -42], 1, H, [rs(sd)], [rs([STUDIO.u0, STUDIO.u1])]); grid([82, -42], [82, -25.5], 1);
    plinth([37, -57.5], [37, -42], 1); { const F = B.frame([37, -57.5], [37, -42], -1); B.pierced('stone', F, 0, F.L, H, HW, [3, 7, 11].flatMap(s => [H + 5, H + 9, H + 13].map(y => [s, s + 1.2, y, y + 1.4])), STONE); for (const s of [3, 7, 11]) for (const y of [H + 5, H + 9, H + 13]) B.rect('glass', F, s, s + 1.2, y, y + 1.4, '#27333d', -.15); }
    fins([96.2, -55], [37.3, -57.5], 1); grid([96, -25.5], [96, -55], 1, H); plinth([96, -25.5], [96, -55], 1);
    B.lid('plain', [[37,-57.5], [96.2,-55], [96,-25.5], [82,-25.5], [82,-42], [37,-42]], HW, '#6d6a66'); }
  { const ad = ARTE.door;
    grid([33, 25], [81.5, 25], -1, H, [[ad[0] - 33, ad[1] - 33]], [[ARTE.u0 - 33, ARTE.u1 - 33]]);
    { const F = B.frame([33, 25], [33, 41], -1); B.pierced('stone', F, 0, F.L, H, HW, [], STONE); } plinth([33, 25], [33, 41], 1);
    fins([33, 41], [92.5, 41], 1); { const F = B.frame([92.5, 25.3], [92.5, 41], 1); B.pierced('stone', F, 0, F.L, H, HW, [], STONE); } plinth([92.5, 25.3], [92.5, 41], -1);
    B.lid('plain', [[33,25], [96,25], [96,25.5], [92.5,41], [33,41]], HW, '#6d6a66'); }
  // the fronts on the square are solid (the two rooms bring their own walls)
  line([[37, -42], [STUDIO.u0, -42]], up); line([[STUDIO.u1, -42], [82, -42], [82, -25.5]], up); line([[33, 25], [ARTE.u0, 25]], up); line([[ARTE.u1, 25], [81.5, 25]], up);
  // the stone towers with their slotted crowns
  const tower = (u0, u1, w0, w1, top) => {
    const ring = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];
    ring.forEach((a, i) => { const b = ring[(i+1)%4], F = B.frame(a, b, -1), holes = []; for (let s = 1.6; s + 1.1 < F.L - 1; s += 3.2) for (let y = H + 6; y < top - 8; y += 4.2) holes.push([s, s + 1.1, y, y + 1.3]); holes.push([F.L/2 - 2, F.L/2 + 2, H + 1.2, H + 3.4]);
      B.pierced('stone', F, 0, F.L, 0, top - 3, holes, STONE); for (const [s0, s1, y0, y1] of holes) B.rect('glass', F, s0, s1, y0, y1, '#2b343c', -.18);
      for (let s = 0; s < F.L - .5; s += 1.5) B.stick('stone', F, s, s + .95, top - 3, top, -.45, 0, STONE); });
    B.lid('plain', ring, top - 3, '#55534f'); line(ring, null, true);
  };
  tower(25, 36.6, -58, -45, H + 25); tower(21.5, 33, 25, 41, H + 24);
  await wait();

  // ================= the two CUBBO rooms
  const sign = (text, sub, w = 1024, h = 192) => canvasTexture(w, h, g => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4231c'; g.fillRect(26, 34, h - 68, h - 68); g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(26 + (h-68)/2, 52); g.lineTo(h - 62, h/2 - 12); g.lineTo(h - 62, h - 58); g.closePath(); g.fill();
    g.fillStyle = '#22242a'; g.font = 'bold 100px Helvetica, Arial'; g.textBaseline = 'middle'; g.fillText(text, h - 12, h/2 - 8); g.font = '42px Helvetica, Arial'; g.fillStyle = '#6a625a'; g.fillText(sub, h - 8, h - 30); });
  const plane = (tex, wd, ht, u, y, w, fu, fw, opt = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: opt.glow ?? .12 })), [x, z] = at(u, w), [x1, z1] = at(u + fu, w + fw); m.position.set(x, y, z); m.rotation.y = Math.atan2(x1 - x, z1 - z); m.frustumCulled = false; root.add(m); return m; };
  const room = (Q, ceil = H + 3.6) => {
    const { u0, u1, face, in: s } = Q, back = s > 0 ? Q.w1 : Q.w0, [d0, d1] = Q.door;
    B.lid('pave', [[u0, face], [u1, face], [u1, back], [u0, back]], H + .006, '#c9b495');
    B.lid('plain', [[u0, face], [u0, back], [u1, back], [u1, face]], ceil, '#e6e0d4');
    for (let u = u0 + .6; u < u1; u += .8) B.box('plain', u - .09, u + .09, ceil - .14, ceil, Math.min(face, back) + .2, Math.max(face, back) - .2, '#b58a58');
    for (const [A, C] of [[[u0, face], [u0, back]], [[u0, back], [u1, back]], [[u1, back], [u1, face]]]) { const F = B.frame(A, C, s > 0 ? 1 : -1); B.rect('plain', F, 0, F.L, H, ceil, '#efece4'); line([A, C], up); }
    // glass front with red columns and the open door
    const F = B.frame([u0, face], [u1, face]); const a = d0 - u0, b = d1 - u0;
    B.rect('clear', F, 0, a, H + .1, H + 3.3, '#fff'); B.rect('clear', F, b, F.L, H + .1, H + 3.3, '#fff');
    B.stick('metal', F, 0, F.L, H + 3.3, H + 3.7, -.08, .08, DARK);
    for (let x = 0; x <= F.L + .01; x += 2) if (x < a - .1 || x > b + .1) B.stick('metal', F, x - .04, x + .04, H, H + 3.3, -.04, .04, DARK);
    for (const x of [a, b]) B.stick('metal', F, x - .07, x + .07, H, H + 3.3, -.07, .07, DARK);
    for (let x = 4; x < F.L; x += 6) if (x < a - 1 || x > b + 1) { B.stick('metal', F, x - .13, x + .13, H, H + 3.6, -s*.75 - .13, -s*.75 + .13, '#8e2f27'); post(u0 + x, face - s*.75, .14, up); }
    line([[u0, face], [d0, face]], up); line([[d1, face], [u1, face]], up);
    for (let u = u0 + 4; u < u1; u += 6) { const w = (face + back)/2; B.box('glow', u - .7, u + .7, ceil - .17, ceil - .14, w - .12, w + .12, '#fff2d8'); const [x, z] = at(u, w); ctx.lights?.add({ x, y: ceil - .4, z, color: '#ffe8c4', intensity: .55, radius: 7, night: true }); }
    addLightRoom(at, u0, u1, Math.min(face, back), Math.max(face, back), H - .3, ceil + .1, 'shop', { window: [0, -s] });
  };
  room(ARTE); room(STUDIO);
  plane(sign('CUBBO', 'Spazio Arte'), 4.8, .9, (ARTE.door[0] + ARTE.door[1])/2, H + 4.15, ARTE.face - .85, 0, -1);
  plane(sign('CUBBO', 'Mediateca'), 4.8, .9, (STUDIO.door[0] + STUDIO.door[1])/2, H + 4.15, STUDIO.face + .85, 0, 1);

  // the exhibition: our own abstract canvases on white panels
  const painting = k => canvasTexture(256, 200, (g, w, h) => { const cols = ['#c8503a', '#e2a13b', '#3f7fa8', '#2f4f6f', '#4e8f5c', '#20252b', '#d86f8a']; g.fillStyle = ['#efe6d2', '#1f2833', '#dfe8e4'][k % 3]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { g.fillStyle = g.strokeStyle = cols[(i*3 + k*5) % 7]; const x = (i*67 + k*41) % w, y = (i*43 + k*29) % h; if (k % 3 === 0) { g.beginPath(); g.arc(x, y, 12 + (i*11) % 34, 0, 7); g.fill(); } else if (k % 3 === 1) { g.lineWidth = 5 + i % 4*3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(w - x, y, x, h - y, w - y, h); g.stroke(); } else g.fillRect(x - 20, y - 10, 20 + (i*13) % 60, 14 + (i*7) % 50); } });
  [45, 48.5, 56, 59.5, 63].forEach((u, i) => { B.box('metal', u - 1.15, u + 1.15, H + .9, H + 2.7, ARTE.w1 - .1, ARTE.w1 - .04, DARK); plane(painting(i), 2.1, 1.6, u, H + 1.8, ARTE.w1 - .12, 0, -1); });
  [28.5, 33.5].forEach((w, i) => plane(painting(5 + i), 2.2, 1.7, ARTE.u1 - .03, H + 1.8, w, -1, 0));
  plane(sign('Mediateca', 'archivio storico', 1024, 192), 3.6, .68, STUDIO.u0 + .03, H + 2.6, -47.5, 1, 0);
  // library shelves along the back wall of the study room
  for (let u = STUDIO.u0 + 1; u < STUDIO.u1 - 1; u += 2) { const w = STUDIO.w0 + .25; B.box('plain', u - .95, u + .95, H, H + 2.6, w - .22, w - .16, '#6b4d33'); for (const y of [0, .62, 1.24, 1.86, 2.48]) B.box('plain', u - .95, u + .95, H + y, H + y + .05, w - .2, w + .18, '#8a6440');
    for (let y = .05; y < 2.4; y += .62) for (let x = u - .9; x < u + .88; ) { const t = .04 + R()*.06, h = .34 + R()*.18; B.box('plain', x, x + t - .008, H + y, H + y + h, w - .14, w + .1, ['#7b2f2a', '#2f4a62', '#c7b58c', '#41603f', '#b96e35', '#dedad0', '#33333a'][R()*7 | 0], { bottom: false }); x += t; } }
  line([[STUDIO.u0, STUDIO.w0 + .45], [STUDIO.u1, STUDIO.w0 + .45]], up);
  B.mesh(root);
  await wait();

  // ================= loose furniture: benches, rusty posts, bins, desks, chairs, plinths with sculptures
  const chairs = [], seats = [], S = sitting(ctx), venue = S.venue({ name: 'Porta Europa · piazza Vieira de Mello' });
  S.add((x, z, feet, push) => { if (P.near(x, z)) for (const q of seats) push(q); });
  // a place to sit on the piece of furniture standing at (u, w): b metres to its right, facing yawU
  const seat = (u, w, b, yawU, h) => { const c = Math.cos(yawU), s = Math.sin(yawU), [x, z] = at(u - b*s, w + b*c), [x1, z1] = at(u - b*s + c, w + b*c + s);
    seats.push({ x, z, h, yaw: Math.atan2(-(x1 - x), -(z1 - z)), venue, floor: () => geo.height(x, z) + H }); };
  const prop = (u, w, mass, yawU, draw) => {      // yawU: heading in the plan, radians from +u towards +w
    const K = new Build(M, [u, w]), c = Math.cos(yawU), s = Math.sin(yawU), T = (a, b) => [u + a*c - b*s, w + a*s + b*c];      // a forward, b to the right
    const box = (k, a0, a1, y0, y1, b0, b1, color) => { const q = [T(a0, b0), T(a1, b0), T(a1, b1), T(a0, b1)], P3 = (i, y) => [q[i][0], y, q[i][1]]; for (let i = 0; i < 4; i++) { const j = (i+1)%4; K.quad(k, P3(i, y0), P3(j, y0), P3(j, y1), P3(i, y1), color); } K.quad(k, P3(0, y1), P3(1, y1), P3(2, y1), P3(3, y1), color); K.quad(k, P3(3, y0), P3(2, y0), P3(1, y0), P3(0, y0), color); };
    draw(box); const g = new THREE.Group(); K.mesh(g); loose.add(g); const [x, z] = at(u, w), [x1, z1] = at(u + c, w + s);
    return registerProp(ctx, g, { mass, walls: false, yaw: Math.atan2(x1 - x, z1 - z) });
  };
  const bench = (u, w, yaw) => (seat(u, w, -.5, yaw, .47), seat(u, w, .5, yaw, .47), prop(u, w, 45, yaw, box => { for (const b of [-.85, .85]) box('metal', -.22, .22, H, H + .42, b - .04, b + .04, DARK); for (let a = -.2; a < .2; a += .14) box('plain', a, a + .11, H + .42, H + .47, -1, 1, '#9a6f45'); box('plain', -.28, -.22, H + .55, H + .92, -1, 1, '#9a6f45'); for (const b of [-.85, .85]) box('metal', -.27, -.22, H + .42, H + .9, b - .03, b + .03, DARK); }));
  const rusty = (u, w) => prop(u, w, 28, 0, box => { box('plain', -.09, .09, H, H + 1.15, -.09, .09, '#7a4a32'); box('glow', -.095, .095, H + .95, H + 1.02, -.095, .095, '#ffe2a8'); });
  const bin = (u, w) => prop(u, w, 14, 0, box => { box('metal', -.22, .22, H, H + .85, -.22, .22, '#4a5058'); box('metal', -.26, .26, H + .85, H + .92, -.26, .26, ALU); });
  for (const [u, w, y] of [[44.6, -8, 0], [44.6, 12, 0], [63.6, -9, Math.PI], [63.6, 13, Math.PI], [79.6, 2, Math.PI], [31, 9, 0], [54, -40.6, Math.PI/2], [72, 23.6, -Math.PI/2], [74, -40.6, Math.PI/2], [40, 23.6, -Math.PI/2]]) bench(u, w, y);
  for (let w = -13; w <= 13; w += 2.6) if (Math.abs(w) > 1.5) rusty(89.5, w);
  for (let u = 40; u <= 76; u += 6) rusty(u, 23.9);
  for (const [u, w] of [[30, 14], [46, 23.6], [80, -14], [50, -40.8]]) bin(u, w);
  const desk = (u, w) => prop(u, w, 22, 0, box => { box('plain', -.38, .38, H + .72, H + .76, -.8, .8, '#e9e6de'); for (const a of [-.32, .32]) for (const b of [-.74, .74]) box('metal', a - .025, a + .025, H, H + .72, b - .025, b + .025, ALU); });
  const chair = (u, w, yaw, color = '#e8e5dd') => { const p = prop(u, w, 6, yaw, box => { box('plain', -.22, .22, H + .44, H + .49, -.22, .22, color); box('plain', -.24, -.19, H + .49, H + .92, -.21, .21, color); for (const a of [-.18, .18]) for (const b of [-.18, .18]) box('metal', a - .018, a + .018, H, H + .44, b - .018, b + .018, DARK); }); chairs.push({ u, w, yaw, p }); seat(u, w, 0, yaw, .49); return p; };
  for (let u = 48; u <= 68; u += 5) for (const w of [-45.4, -49.6]) if (!(w > -46 && u > 52 && u < 62)) { desk(u, w); chair(u - .85, w - .4, 0); chair(u - .85, w + .4, 0); }
  // reception desk of the exhibition, plinths with our own small sculptures, benches, a totem
  prop(45, 28, 90, Math.PI/2, box => { box('plain', -.35, .35, H, H + 1.05, -1.3, 1.3, '#8e2f27'); box('plain', -.45, .45, H + 1.05, H + 1.1, -1.4, 1.4, '#e9e6de'); box('metal', -.05, .25, H + 1.1, H + 1.38, -.3, .2, '#2a2d31'); });
  for (const [u, w, k] of [[52, 31, 0], [57.5, 29.5, 1], [62, 31.5, 2]]) prop(u, w, 60, 0, box => { box('plain', -.3, .3, H, H + 1, -.3, .3, '#f3f1ec'); if (k === 0) { box('metal', -.08, .08, H + 1, H + 1.7, -.08, .08, '#c4231c'); box('metal', -.3, .3, H + 1.55, H + 1.67, -.05, .05, '#c4231c'); } else if (k === 1) { box('metal', -.22, .22, H + 1, H + 1.18, -.2, .2, '#27231f'); box('metal', -.13, .13, H + 1.18, H + 1.42, -.12, .12, '#27231f'); box('metal', -.07, .07, H + 1.42, H + 1.66, -.07, .07, '#27231f'); } else { box('metal', -.2, -.1, H + 1, H + 1.6, -.2, .2, '#b08a45'); box('metal', .1, .2, H + 1, H + 1.45, -.2, .2, '#b08a45'); box('metal', -.2, .2, H + 1.6, H + 1.7, -.2, .2, '#b08a45'); } });
  for (const u of [50, 60]) bench(u, 34, -Math.PI/2);
  prop(49, 26.6, 12, 0, box => { box('metal', -.04, .04, H, H + 1.2, -.3, .3, DARK); box('plain', -.06, .06, H + 1.2, H + 2, -.4, .4, '#c4231c'); });

  registerVisitable(ctx, { name: 'Porta Europa · CUBBO', x: at(112, 20.75)[0], z: at(112, 20.75)[1], sub: 'Via Stalingrado, piazza Vieira de Mello', poly: P.UW([-2,-29], [16,-29], [16,-42], [25,-58], [96,-55], [96,41], [21,41], [21,25], [-1,25]), h: 1 });
  const panel = counterPanel(ctx);
  const catalogue = { label: 'Chiedi alla reception di CUBBO', dist: .5, run: () => panel.open({ title: 'CUBBO', sub: 'Porta Europa · Spazio Arte', items: [['Catalogo della mostra', 0, 'catalogo'], ['Programma dei giardini', 0, 'programma']], verb: 'Prendi', note: 'Ingresso libero.', buy: ([n]) => `${n}: eccolo.` }) };
  ctx.actions.push(() => { if (!up() || ctx.driver) return null; const [u, w] = local(ctx.player.x, ctx.player.z); return u > 43 && u < 47.5 && w > 25.5 && w < 30.5 ? catalogue : null; });

  // ================= people on the square, while somebody is near
  let folk = null;
  const yawTo = (u, w, u1, w1) => { const [x, z] = at(u, w), [a, b] = at(u1, w1); return Math.atan2(-(a - x), -(b - z)); };
  const put = (u, w, yaw, seed) => { const [x, z] = at(u, w), h = ctx.people.spawn({ x, z, yaw, seed }); if (h) { h.person.pe = { up: true, h: H, x, z, fresh: false }; folk.push(h); } return h; };
  const ROUTES = [[[30, 3.5], [79, 3.9]], [[45.3, -12], [45.3, 14]], [[63.8, 16], [63.8, -20]], [[80.5, -14], [80.5, 14]], [[28, 22], [78, 23.5]]];
  function crowd() {
    folk = []; if (!ctx.people) return;
    for (const [u, w, u1, w1] of [[30, 10, 30, 11.2], [30, 11.2, 30, 10], [86, -6, 86, -4.8], [86, -4.8, 86, -6], [57, -40, 58, -40], [46.6, 24, 46.6, 22]]) put(u, w, yawTo(u, w, u1, w1), folk.length*1.7 + .3)?.setPose('stand');
    put(43.9, 27.6, yawTo(43.9, 27.6, 46, 28), 2.4)?.setPose('stand');      // behind the reception desk
    put(56, 35.4, yawTo(56, 35.4, 56, 37), 4.1)?.setPose('stand');
    for (const c of [chairs[0], chairs[5], chairs[9]]) if (c) put(c.u, c.w, yawTo(c.u, c.w, c.u + 1, c.w), 6 + c.u*.1)?.setPose('sit');
    ROUTES.forEach(([a, b], i) => { const h = put(...a, yawTo(...a, ...b), 8 + i*1.3); if (h) h.route = { to: b, from: a, wait: i }; });
  }

  // ================= every frame
  let was = null, tick = 0;
  return dt => {
    const v = ctx.traffic?.driving?.v, p = ctx.player;
    if (driving()) { walker.pe = { up: false, h: 0, x: p.x, z: p.z, fresh: false }; if (v) v.pe = null; }
    else P.height(walker, p.x, p.z, true);
    if (walker.pe?.up !== was) { was = walker.pe?.up; ctx.shadowsDirty = true; }
    // the camera of whoever drives below stays under the ceiling
    if (driving() && !up()) { const c = ctx.camera.position, [u, w] = local(c.x, c.z); if (underRoad(u, w) && c.y > SOFFIT - .35) c.y = SOFFIT - .35; }
    ctx.portaEuropaSign.emissiveIntensity = ctx.uniforms.uNight.value*.85;
    if ((tick += dt) < .4) return; tick = 0;
    const [x, z] = at(50, 0), d = Math.hypot(p.x - x, p.z - z);
    if (!folk && d < 220 && ctx.people) crowd(); else if (folk && d > 330) { folk.forEach(h => h.remove()); folk = null; }
    for (const h of folk || []) { const r = h.route; if (!r || !h.alive || h.person.home || (r.wait -= .4) > 0) continue; const end = at(...r.to); if (Math.hypot(h.x - end[0], h.z - end[1]) < 1.2) { [r.from, r.to] = [r.to, r.from]; r.wait = 3 + Math.random()*6; continue; } h.walkTo(...end); r.wait = 20; }
  };
}
