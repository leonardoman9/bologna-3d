// The private pedestrian court behind the station square, between viale Pietramellara and piazza XX Settembre (OSM way
// 1171562891): paving in waves of coloured brick, the steel walkway of the first floor along its two long sides with its
// columns and stairs, awnings over the shops. After press photographs (2024-2026). The owner wants no name shown for it.
// What holds somebody up stays (columns, decks, stairs); parapets, awnings, planters and stones come off.
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial, METAL, CONCRETE, CLOTH, PLASTER } from '../lib/places-kit.js';
import { at, local, ROT } from '../lib/station-plan.js';
import { carveProps } from '../lib/indoor.js';

const H = 3.4, DECK = 1.9, POST = 1.72, IN = DECK + .02, OUT = 3.12, RUN = 6, LAND = 1.5, STEPS = 17;
const STEEL = '#4a3b33', RAIL = '#8d8a86', TREAD = '#77716a', AWNING = '#b0493a';
// each side: the wall it hangs on, from p to q with the court on the left of the plan's frame (local +z); stairs as
// [v of the foot, direction it climbs]
const SIDES = [
  { p: [80.4, -152], q: [84.2, -104], stairs: [[3.6, 1], [45.4, -1]] },
  { p: [99.7, -112.6], q: [97.15, -148.7], stairs: [[4.4, 1], [30.4, -1]] },
];
const PAINT = [[91.5, -128.7], [72.5, -129.5]];      // the two houses round the court: brick, as they are
const COURT = [[84.2, -103.2], [93, -103.8], [99.8, -112.7], [97.3, -148.8], [89.2, -156.6], [80.1, -156.4], [80.4, -152]];
export const inCourt = (x, z) => { const [u, d] = local(x, z); return u > 80 && u < 100.5 && d > -157 && d < -103; };

function repaint(ctx) {
  const previous = ctx.sift;
  ctx.sift = (name, data) => {
    if (previous) data = previous(name, data);
    if (name.startsWith('t/')) for (const v of Object.values(data)) v.b = v.b.map(b => {
      const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]), [u, d] = local((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2);
      return PAINT.some(([a, c]) => Math.abs(a - u) < 2 && Math.abs(c - d) < 2) ? { ...b, col: '#bd8566' } : b;
    });
    return data;
  };
}

function paving(uniforms) {
  const G = new Ground().turn(...at(0, 0), ROT), P = (u, d) => at(u, d);
  G.poly(COURT.map(q => P(...q)), 8, '#a8644c', 6);
  const west = d => 80.4 + (-152 - d) / -48 * 3.8, east = d => 97.15 + (d + 148.7) / 36.1 * 2.55, TONES = ['#c58a55', '#d8ccb4', '#8a96a3', '#b9674b', '#7d5546', '#d2a06a', '#c9bda8', '#946a58'];
  for (let k = 0; k < 13; k++) {
    const f = (k + .5) / 13, line = [];
    for (let d = -105.5; d >= -154; d -= 1.6) { const a = west(d) + .15, b = east(Math.max(-148.7, d)) - .15; line.push(P(Math.max(a, Math.min(b, a + f * (b - a) + 2.3 * Math.sin(d * .17 + .6) * Math.sin(Math.PI * f))), d)); }
    G.strip(line, k % 3 ? .42 : .7, 8, TONES[k % TONES.length]);
  }
  const m = new THREE.Mesh(G.geometry(), groundMaterial(uniforms)); m.renderOrder = -6.6; m.receiveShadow = true; m.name = 'passaggio'; return m;
}

function side(ctx, K, S, specs) {
  const { geo } = ctx, p = at(...S.p), q = at(...S.q), L = Math.hypot(q[0] - p[0], q[1] - p[1]), cx = (q[0] - p[0]) / L, cz = (q[1] - p[1]) / L, yaw = Math.atan2(-cz, cx);
  const W = (v, w) => [p[0] + cx * v - cz * w, p[1] + cz * v + cx * w];
  K.frame(p[0], p[1], yaw);
  const box = (v0, v1, y0, y1, w0, w1, c, kind = METAL) => K.box(v0, v1, y0, y1, w0, w1, kind, c, { bottom: true, back: true });
  const prop = (v0, v1, y0, y1, w0, w1, mass, o = {}) => specs.push({ at: W((v0 + v1) / 2, (w0 + w1) / 2), yaw, y: [y0, y1], half: [(v1 - v0) / 2, (w1 - w0) / 2], mass, floor: 0, ...o });
  const landings = S.stairs.map(([v, dir]) => [v + dir * RUN, v + dir * (RUN + LAND)].sort((a, b) => a - b));
  // the walkway: slab and edge beam bay by bay (so that they follow the ground), paired columns, a parapet of slats
  const n = Math.round((L - .6) / 5.6), bay = (L - .6) / n;
  for (let i = 0; i < n; i++) {
    const a = .3 + i * bay, b = a + bay;
    box(a, b, H - .14, H - .02, .02, DECK - .12, '#6a6560', CONCRETE); box(a, b, H - .34, H, DECK - .12, DECK, STEEL);
    for (const v of [a + bay / 3, a + 2 * bay / 3]) box(v - .06, v + .06, H - .3, H - .14, .02, DECK - .12, STEEL);
    // the parapet, in panels of about 2 m; at the head of a stair it is what holds, elsewhere it comes off
    for (let j = 0; j < 3; j++) {
      const c = a + j * bay / 3, e = c + bay / 3;
      for (const y of [.18, .44, .7, .96]) box(c + .05, e - .05, H + y, H + y + .13, DECK - .07, DECK - .03, RAIL);
      box(c + .05, c + .09, H + .05, H + 1.09, DECK - .08, DECK - .02, STEEL);
      if (!landings.some(([u0, u1]) => e > u0 - .2 && c < u1 + .2)) prop(c + .04, e - .04, H + .04, H + 1.1, DECK - .09, DECK - .01, 45);
    }
  }
  for (let i = 0; i <= n; i++) {
    const v = .3 + i * bay;
    for (const k of [-.14, .14]) box(v + k - .06, v + k + .06, -.3, H - .14, POST - .09, POST + .09, STEEL);
    box(v - .05, v + .05, H, H + 1.12, DECK - .08, DECK, STEEL);
    geo.addPost(...W(v, POST), .2);
  }
  // awnings over the shops, every other bay
  for (let i = 0; i < n; i += 2) {
    const a = .3 + i * bay + .5, b = a + bay - 1, y0 = 2.45, y1 = 2.9, far = .95;
    for (let v = a, k = 0; v < b - .01; v += (b - a) / 8, k++) { const e = v + (b - a) / 8, c = k % 2 ? AWNING : '#c2604c';
      K.quad([v, y0, far], [e, y0, far], [e, y1, .04], [v, y1, .04], CLOTH, c); K.quad([v, y1, .04], [e, y1, .04], [e, y0, far], [v, y0, far], CLOTH, c);
      K.quad([v, y0 - .18, far], [e, y0 - .18, far], [e, y0, far], [v, y0, far], CLOTH, c); K.quad([e, y0 - .18, far], [v, y0 - .18, far], [v, y0, far], [e, y0, far], CLOTH, c); }
    prop(a, b, y0 - .19, y1 + .01, .03, far + .01, 25);
  }
  // the stairs: open flights up to a landing at the walkway's level, closed below, with a gate to the flats' walkway
  for (const [v0, dir] of S.stairs) {
    const V = s => v0 + dir * s, span = (a, b) => [V(a), V(b)].sort((x, y) => x - y), run = RUN / STEPS;
    for (let i = 0; i < STEPS; i++) { const y = (i + 1) * H / STEPS, [a, b] = span(i * run, (i + 1) * run);
      box(a, b + .02, y - .05, y, IN, OUT, TREAD);
      for (const w of [IN, OUT - .08]) box(a, b, 0, y - .05, w, w + .08, i % 2 ? '#3d312b' : STEEL, PLASTER); }
    const [la, lb] = span(RUN, RUN + LAND), end = V(RUN + LAND);
    box(la, lb, H - .2, H, IN, OUT, TREAD); for (const w of [IN, OUT - .08]) box(la, lb, 0, H - .2, w, w + .08, STEEL, PLASTER);
    box(end - .04, end + .04, 0, H - .2, IN, OUT, STEEL, PLASTER);
    // handrails: flat slats following the slope and round the landing
    for (const w of [IN + .04, OUT - .04]) {
      for (const y of [.35, .65, .98]) { K.rod([V(0), y, w], [V(RUN), H + y, w], .035, .035, METAL, RAIL, 4); if (w > 2.5) K.rod([V(RUN), H + y, w], [end, H + y, w], .035, .035, METAL, RAIL, 4); }
      for (let s = 0; s <= RUN + LAND + .01; s += 1.5) { const y = Math.min(H, s * H / RUN); box(V(s) - .03, V(s) + .03, y, y + 1, w - .03, w + .03, STEEL); }
    }
    for (const y of [.35, .65, .98]) box(end - .03, end + .03, H + y - .03, H + y + .03, IN, OUT, RAIL);
    for (let v = la + .1; v < lb; v += .16) box(v - .015, v + .015, H, H + 1.9, IN - .05, IN - .02, '#2e2a27');      // the gate
    box(la, lb, H + 1.9, H + 1.98, IN - .06, IN - .01, STEEL);
    geo.addWall(W(V(.1), IN), W(end, IN)); geo.addWall(W(V(.1), OUT), W(end, OUT)); geo.addWall(W(end, IN), W(end, OUT));
    geo.addSurface?.((x, z) => { const dx = x - p[0], dz = z - p[1], v = dx * cx + dz * cz, w = -dx * cz + dz * cx; if (w <= IN || w >= OUT) return 0;
      const s = (v - v0) * dir; return s < 0 || s > RUN + LAND ? 0 : Math.min(H, Math.ceil(s / RUN * STEPS) * H / STEPS); });
  }
  // round stones and planters by the stairs
  for (const [v0, dir] of S.stairs) {
    const v = v0 - dir * 1.1, [x, z] = W(v, IN + .6);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, b = (i + 1) / 10 * 6.2832, P = (t, r, y) => [v + Math.cos(t) * r, y, IN + .6 + Math.sin(t) * r];
      K.quad(P(b, .3, 0), P(a, .3, 0), P(a, .28, .34), P(b, .28, .34), CONCRETE, '#bdb6a8'); K.poly([P(b, .28, .34), P(a, .28, .34), [v, .36, IN + .6]], CONCRETE, '#cac3b4'); }
    specs.push({ at: [x, z], yaw, y: [-.01, .37], half: [.31, .31], mass: 70, floor: 0 });
    const [px, pz] = W(v0 + dir * (RUN + LAND + .9), IN + .5); (ctx.propSeeds ||= []).push({ type: 'planter', x: px, z: pz, yaw: yaw, v: 1 });
  }
  K.world();
}

export async function add(ctx) {
  const { scene, geo, uniforms } = ctx;
  repaint(ctx);
  // no name belongs to this court: the street panel keeps what it showed
  ctx.keepStreetName = inCourt;
  const ground = paving(uniforms); scene.add(ground); ctx.terrain?.adopt(ground);
  const K = new Kit(false), specs = []; K.at(...at(90, -130));
  for (const S of SIDES) side(ctx, K, S, specs);
  const g = K.geometry(); g.deleteAttribute('aAnchor');
  const group = new THREE.Group(); group.name = 'passaggio'; scene.add(group);
  const mesh = new THREE.Mesh(g, placeMaterial(uniforms, {})); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh);
  carveProps(ctx, group, specs);
  ctx.shadowsDirty = true;
}
