// Ponte di via Stalingrado: the humpback bridge over the railway with its two solid ramps, piers, painted parapets, stairs
// and the paving on it. Plan, heights and the rule for who is on the deck and who is under it are in lib/stalingrado-plan.js.
// The parapets follow photographs: a low painted wall with a coping, and tall panels between rounded uprights over the tracks.
// The paintings are our own shapes, not copies of the works painted there.
import * as THREE from 'three';
import { Kit, placeMaterial, STONE, METAL, CONCRETE, PLASTER } from '../lib/places-kit.js';
import { Flat } from './streets.js';
import { BRIDGE, STAIRS, at, local, rise, lift, stair, level, lowAt } from '../lib/stalingrado-plan.js';
const { HALF, from, to, open: [O0, O1], piers } = BRIDGE, THICK = 1.05, EDGE = 7.9, TALL = [62, 122], PANEL = 3.2;      // EDGE: where the parapet stops people
const GAPS = [[-1, 0, 0], [1, 53.3, 55.7], [1, 102.6, 104.7]];                                                          // openings in the parapet: side, from, to (the stair heads)

export async function add(ctx) {
  const { geo, scene } = ctx; if (!geo.height) return;
  const H = u => geo.height(...at(u)), D = (u, y = 0) => H(u) + rise(u) + y;

  // ---- levels: the walker and every vehicle remember whether they are on the deck or under it
  const walker = { walker: true }; let last = walker;      // put somewhere from the map, a walker is on the deck
  const me = () => ctx.traffic?.driving?.v || walker;
  const near = (x, z) => { const [u, w] = local(x, z); return u > from - 10 && u < to + 10 && Math.abs(w) < 30; };
  const floor0 = geo.roadFloor, vfloor0 = geo.vfloor, apart0 = geo.apart;
  geo.roadFloor = (x, z) => {
    const f = lift(x, z); if (!f) return floor0?.(x, z) || stair(x, z);
    const P = ctx.player; return Math.abs(x - P.x) < 3 && Math.abs(z - P.z) < 3 && lowAt(me(), x, z) ? 0 : f;
  };
  geo.vfloor = function (v, x, z) {
    if (!v || v.deep || !near(v.x, v.z)) return vfloor0.call(this, v, x, z);
    const low = level(v, v.x, v.z, v.yaw), f = lift(x, z); return f ? low ? 0 : f : vfloor0.call(this, v, x, z);
  };
  const lowOf = o => !!o?.lv?.low;
  geo.apart = (v, m) => !!apart0?.(v, m) || lift(m.x, m.z) > 1.7 && lowOf(v || walker) !== lowOf(m.ref === 'player' ? me() : m.ref);
  // people walking the city keep their level too
  geo.floorFor = (p, x, z) => lift(x, z) && near(p.x, p.z) ? level(p, p.x, p.z, p.yaw) ? 0 : lift(x, z) : geo.floor?.(x, z) || 0;
  // is the player under the bridge or beside its open span? Only then do the parapets up there let pass and the piers stop
  const below = () => { const o = me(), P = ctx.player, [u, w] = local(P.x, P.z); if (u < 40 || u > 155 || Math.abs(w) > 25) return false; const s = o.lv; return !s || (s.inside ? s.low : s.h < 1.6); };
  const switching = (thing, off) => Object.defineProperty(thing, 'off', { get: off, set: () => {} });

  // ---- the structure, in the frame of the bridge: x = u, z = w, y the real height
  const K = new Kit(false); K.at(...at(95)); K.edge(at(0), at(100));
  const con = '#aca69b', dark = '#7d776e', cope = '#a59f94', white = '#e6e3da', maroon = '#7c5b57', q = (a, b, c, d, k, cl, o) => K.quad(a, b, c, d, k, cl, o);
  const side = (u, v, a, b, c, d, w, s, k, cl) => s > 0 ? q([u, a, w], [v, b, w], [v, d, w], [u, c, w], k, cl) : q([v, b, w], [u, a, w], [u, c, w], [v, d, w], k, cl);      // wall facing side s, heights a..c at u and b..d at v
  const cuts = []; for (let u = from; u < to; u += 4) cuts.push(u); cuts.push(to, O0, O1); cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const u = cuts[i-1], v = cuts[i]; if (v - u < .01) continue;
    const a = D(u), b = D(v), span = u >= O0 && v <= O1, f = -.04;
    q([u, a+f, HALF], [v, b+f, HALF], [v, b+f, -HALF], [u, a+f, -HALF], CONCRETE, dark);
    for (const s of [1, -1]) {
      const w = s*HALF; side(u, v, a-.3, b-.3, a+.02, b+.02, w + s*.12, s, STONE, '#cfc7b6');                             // cornice
      q([u, a+.02, w + s*.12], [v, b+.02, w + s*.12], [v, b+.02, w - s*.1], [u, a+.02, w - s*.1], STONE, '#cfc7b6');
      if (span) side(u, v, a-THICK-.35, b-THICK-.35, a-.3, b-.3, w, s, CONCRETE, con);                                    // edge girder
      else side(u, v, H(u)-.4, H(v)-.4, a-.3, b-.3, w, s, STONE, '#b3a692');                                              // retaining wall of the ramp
    }
    if (span) { q([v, b-THICK, HALF], [u, a-THICK, HALF], [u, a-THICK, -HALF], [v, b-THICK, -HALF], CONCRETE, dark);
      for (let w = -HALF + .9; w < HALF - .5; w += 2.3) for (const s of [1, -1]) side(u, v, a-THICK-.3, b-THICK-.3, a-THICK, b-THICK, w + s*.22, s, CONCRETE, '#8d877d'); }
  }
  // abutments and piers
  for (const u of [O0, O1]) { const t = D(u, -.1); K.box(u - (u === O0 ? 1.2 : 0), u + (u === O0 ? 0 : 1.2), H(u)-.4, t, -HALF - .05, HALF + .05, STONE, '#b3a692', { back: true });
    switching(geo.addWall(at(u, -EDGE), at(u, EDGE)), () => !below()); }
  for (const u of piers) { const t = D(u, -THICK-.3), g = H(u);
    K.box(u-.6, u+.6, t-.6, t, -HALF+.15, HALF-.15, CONCRETE, con, { bottom: true, back: true });
    for (let i = 0; i < 4; i++) { const w = -HALF + 1.4 + i*(2*HALF - 2.8)/3; K.box(u-.45, u+.45, g-.4, t-.6, w-.55, w+.55, CONCRETE, con, { back: true }); K.box(u-.55, u+.55, g-.2, g+.35, w-.66, w+.66, STONE, dark, { back: true }); switching(geo.addPost(...at(u, w), .62), () => !below()); } }

  // ---- parapets
  const gap = (s, u) => GAPS.some(([q, a, b]) => q === s && u > a && u < b);
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, TONES = ['#c8503a', '#e2a13b', '#3f7fa8', '#4e8f5c', '#8a5a9a', '#d86f8a', '#f0d26a', '#2f4f6f', '#bb4a5a'];
  const pick = () => TONES[Math.floor(R() * TONES.length)];
  // one painted panel on the face towards the road: a(u, y) places a point on it
  function paint(u0, u1, s, h) {
    const w = s*(EDGE - .06), P = (u, y) => [u, D(u, y), w], poly = (pts, c) => K.poly((s > 0 ? pts : pts.slice().reverse()).map(p => P(...p)), PLASTER, c);
    const R4 = (a, b, y0, y1, c) => poly([[b, y0], [a, y0], [a, y1], [b, y1]], c), tri = (a, y0, b, y1, c, y2, k) => poly([[b, y1], [a, y0], [c, y2]], k);
    const disc = (u, y, r, c, n = 10) => poly(Array.from({ length: n }, (_, i) => [u + Math.cos(-i/n*6.283)*r, y + Math.sin(-i/n*6.283)*r]), c);
    const L = u1 - u0, kind = Math.floor(R()*5), bg = ['#9fc4d8', '#f1ddb0', '#2f4f6f', '#e9c7c0', '#cfe0c0'][kind];
    R4(u0, u1, .08, h, bg);
    if (kind === 0) { disc(u0 + L*.75, h*.72, h*.17, '#f0c04a'); for (let i = 0; i < 3; i++) { const a = u0 + L*i*.27; tri(a, .08, a + L*.45, .08, a + L*.22, h*(.5 + R()*.3), ['#4e8f5c', '#6f7f4a', '#38704f'][i]); } }
    else if (kind === 1) { for (let x = u0 + .15; x < u1 - .5; x += .48) { const t = h*(.3 + R()*.4); R4(x, x + .42, .08, t, ['#a8552f', '#8c3f2a', '#c2703f'][Math.floor(R()*3)]); R4(x + .12, x + .2, t - .3, t - .14, '#f1ddb0'); } R4(u0 + L*.42, u0 + L*.5, .08, h*.93, '#8c3f2a'); R4(u0 + L*.53, u0 + L*.6, .08, h*.72, '#a8552f'); }
    else if (kind === 2) { for (let j = 0; j < 3; j++) for (let x = u0; x < u1 - .5; x += .6) tri(x, .08 + j*.22, x + .6, .08 + j*.22, x + .3, .38 + j*.22, ['#3f7fa8', '#5fa0c0', '#8cc3d6'][j]); for (let i = 0; i < 3; i++) { const x = u0 + L*(.18 + i*.3), y = h*(.62 + R()*.18), c = pick(); disc(x, y, .16, c); tri(x - .38, y + .15, x - .38, y - .15, x - .08, y, c); disc(x + .07, y + .04, .03, '#20252b', 6); } }
    else if (kind === 3) { for (let i = 0; i < 4; i++) { const x = u0 + L*(.14 + i*.24), y = h*(.45 + R()*.3), c = pick(); R4(x - .025, x + .025, .08, y, '#4e8f5c'); for (let k = 0; k < 6; k++) disc(x + Math.cos(k*1.047)*.17, y + Math.sin(k*1.047)*.17, .11, c, 8); disc(x, y, .09, '#f0d26a', 8); } }
    else { for (let x = u0 + .1; x < u1 - .6; x += .55) for (let y = .12; y < h - .4; y += .45) R() > .5 ? tri(x, y, x + .5, y, x + .25, y + .42, pick()) : disc(x + .27, y + .22, .2, pick(), 8); }
  }
  for (const s of [-1, 1]) {
    const w0 = s > 0 ? EDGE - .05 : -HALF, w1 = s > 0 ? HALF : -EDGE + .05;
    let u = -37;
    while (u < 229) {
      const tall = u >= TALL[0] && u < TALL[1]; let v = Math.min(229, u + PANEL); for (const k of TALL) if (u < k && v > k) v = k;
      for (const [q, a, b] of GAPS) if (q === s) { if (u < a && v > a) v = a; if (u >= a && u < b) { u = b; v = Math.min(229, u + PANEL); } }
      if (v - u < .15) { u = v; continue; }
      const h = tall ? 2.1 : Math.min(1.12, rise((u + v)/2) * 1.6), a = D(u), b = D(v), cl = tall ? white : '#d8d2c4';
      side(u, v, a-.05, b-.05, a+h, b+h, s > 0 ? w1 : w0, s, PLASTER, cl); side(u, v, a-.05, b-.05, a+h, b+h, s > 0 ? w0 : w1, -s, PLASTER, cl);
      q([u, a+h, w1], [v, b+h, w1], [v, b+h, w0], [u, a+h, w0], PLASTER, cl);
      if (tall) { const m = (w0 + w1)/2, p = (u + v)/2; K.box(u-.17, u+.17, a-.1, a+2.2, m-.25, m+.25, PLASTER, maroon, { back: true }); K.lathe(u, m, [[.17, a+2.2], [.15, a+2.3], [.08, a+2.36], [0, a+2.38]], PLASTER, maroon, { n: 8 });
        if (v - u > 2) { const y = D(p), f = s*(EDGE - .065); side(u+.65, v-.65, y+.3, y+.3, y+1.75, y+1.75, f, -s, CONCRETE, '#8f8b82'); } }
      else {                                                                                       // coping of washed aggregate and the painting below it
        q([u, a+h+.16, w1+.06], [v, b+h+.16, w1+.06], [v, b+h+.16, w0-.06], [u, a+h+.16, w0-.06], CONCRETE, cope);
        side(u, v, a+h, b+h, a+h+.16, b+h+.16, w1+.06, 1, CONCRETE, cope); side(u, v, a+h, b+h, a+h+.16, b+h+.16, w0-.06, -1, CONCRETE, cope);
        if (h > .75 && v - u > 2) paint(u + .04, v - .04, s, h - .03);
      }
      u = v;
    }
    // collision: solid along the ramps (from outside it is their retaining wall), on the deck only over the open span
    for (let a = -37; a < 229; a += 4) {
      let parts = [[a, Math.min(229, a + 4)]];
      for (const [q, g0, g1] of [...GAPS, [s, O0, O0], [s, O1, O1]]) if (q === s) parts = parts.flatMap(([p, r]) => r <= g0 || p >= g1 ? (g0 === g1 && p < g0 && r > g0 ? [[p, g0], [g0, r]] : [[p, r]]) : [[p, g0], [g1, r]].filter(([m, n]) => n - m > .05));
      for (const [p, r] of parts) { const wall = geo.addWall(at(p, s*EDGE), at(r, s*EDGE)); if (p >= O0 - .01 && r <= O1 + .01 && !(s > 0 && p >= 104.6 && r <= 122)) switching(wall, below); }
    }
  }

  // ---- the two stairs on the east side, solid flights with handrails
  for (const [u0, w0, u1, w1, hw] of STAIRS) {
    const l = Math.hypot(u1 - u0, w1 - w0), a = (u1 - u0)/l, b = (w1 - w0)/l, top = D(u1), g = H(u0), run = l - .8, n = Math.ceil((top - g)/.17);
    const P = (s, t) => [u0 + a*s - b*t, w0 + b*s + a*t], box = (s0, s1, t0, t1, y0, y1, k, c) => { const [p, r] = [P(s0, t0), P(s1, t1)]; K.box(Math.min(p[0], r[0]), Math.max(p[0], r[0]), y0, y1, Math.min(p[1], r[1]), Math.max(p[1], r[1]), k, c, { back: true }); };
    for (let i = 0; i < n; i++) box(run*i/n, i === n-1 ? l : run*(i+1)/n, -hw + .08, hw - .08, g - .4, g + (top - g)*(i+1)/n, CONCRETE, i % 2 ? '#a7a197' : '#b4aea3');
    for (const t of [-hw + .08, hw - .08]) { const y = s => g + (top - g)*Math.min(1, s/run);
      for (let s = 0; s <= run; s += run/Math.ceil(run/1.4)) { const [u, w] = P(s, t); K.rod([u, y(s) - .1, w], [u, y(s) + 1.05, w], .03, .03, METAL, '#3d4a45'); }
      const [p, r, e] = [P(0, t), P(run, t), P(l, t)]; K.rod([p[0], g+1.05, p[1]], [r[0], top+1.05, r[1]], .045, .045, METAL, '#3d4a45'); K.rod([r[0], top+1.05, r[1]], [e[0], top+1.05, e[1]], .045, .045, METAL, '#3d4a45');
      // the flight stands against the deck on one side: there the parapet line already stops people
      if (!(Math.abs(w0 - w1) < .1 && P(0, t)[1] < HALF + .3)) { const q0 = P(0, t < 0 ? -hw : hw), q1 = P(l - (u0 === u1 ? 1 : 0), t < 0 ? -hw : hw); geo.addWall(at(...q0), at(...q1)); } }
  }
  // the far end of the side stair, past its head
  geo.addWall(at(102.6, HALF + .05), at(102.6, 10.45));

  const g = K.geometry(); g.deleteAttribute('aAnchor'); g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096), 1));      // heights are real ones
  const M = placeMaterial(ctx.uniforms, { side: THREE.DoubleSide }); const body = new THREE.Mesh(g, M); body.name = 'Ponte di Stalingrado'; body.renderOrder = -13.5; body.castShadow = body.receiveShadow = true; body.frustumCulled = false; scene.add(body);

  // ---- paving: carriageway with its cycle lanes, kerbs and pavements
  if (ctx.deckMaterial) {
    const line = (w, a, b) => { const p = []; for (let u = a; u < b; u += 3) p.push(at(u, w)); p.push(at(b, w)); return p; }, band = (F, a, b, k, u0 = from, u1 = to) => F.ribbon(line((a + b)/2, u0, u1), (b - a)/2, (b - a)/2, k, 0, 1, 3);
    const F = new Flat(), E = new Flat(), M2 = new Flat(); band(F, -HALF + .1, HALF - .1, 14); band(E, -5.8, 5.8, 1);
    for (const s of [-1, 1]) { band(E, Math.min(s*5.75, s*5.95), Math.max(s*5.75, s*5.95), 16); band(M2, Math.min(s*4.2, s*5.65), Math.max(s*4.2, s*5.65), 13); band(M2, s*4.14 - .06, s*4.14 + .06, 22); }
    for (let u = from; u < to - 3; u += 7.5) M2.ribbon([at(u, -1.45), at(u + 3, -1.45)], .07, .07, 22, 0, 0, 3);
    band(M2, 1.4 - .07, 1.4 + .07, 22);
    for (const [f, o] of [[F, -11], [E, -6.9], [M2, -5]]) { const m = f.mesh(ctx.deckMaterial, o); m.frustumCulled = false; scene.add(m); }
  }

  ctx.stalingrado = { walker, below };
  return () => {
    const v = ctx.traffic?.driving?.v, now = v || walker, P = ctx.player;
    if (now !== last) { if (last.lv) now.lv = { ...last.lv }; last = now; }      // getting in or out keeps one's level
    if (!v) level(walker, P.x, P.z, P.yaw, near(P.x, P.z) ? stair(P.x, P.z) || (lowAt(walker, P.x, P.z) ? 0 : lift(P.x, P.z)) : 0);
  };
}
