// Portico supports that break under a vehicle. They are masonry, the hardest thing on the street: a slow bump costs only the car,
// a harder one chips the plaster and cracks the pier, adding up; a violent one brings the column down, and with it the arch and the
// vault of ONE bay (never the floors above). The broken pieces are cut out of the portico's merged mesh (lib/portico.js records
// which vertices are what), drums, capital and voussoirs become rigid bodies, the stump stays. Nothing changes while intact.
// Kept for the session: a portico that is drawn again is broken again (layers/buildings.js calls ctx.onFine).
import * as THREE from 'three';
import { prewarm } from '../lib/prewarm.js';
import { MeshBuilder } from '../lib/meshbuilder.js';
import { SETBACK } from '../lib/portico.js';
import { Pieces } from '../lib/debris-pieces.js';
import { breakables, shorten, launch, Chunks } from '../lib/breakable.js';
import { theatreArcade } from '../lib/places-verdi.js';
import { giacomoArcades } from '../lib/places-chiese.js';
import { scaravilliArcades } from '../lib/places-scaravilli.js';
import { invalidateDamageArea } from '../lib/breach-hit.js';
import { handArcades, carveBoxes } from '../lib/portico-hand.js';
import { destructionOn } from '../lib/damage-switch.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rand = Math.random;
const CHIP = 2800, CRACK = 7000, BREAK = 11000;       // momentum (kg m/s) for a turned column 26 cm in radius; the stoutest pier asks 1.3 times that (a car at 45 km/h)
const FISTS = 10;                                     // punches that bring a column down; the plaster gives at the 2nd, cracks at the 5th
const col = h => new THREE.Color(h), BRICK = col('#a8593e'), STONE = col('#cdb896'), DARK = col('#3a2a22'), WOOD = col('#6b4a2e'), MORTAR = col('#a8998a');
const shade = (c, k) => ({ r: Math.min(1, c.r*k), g: Math.min(1, c.g*k), b: Math.min(1, c.b*k) });

// ---- geometry with the facade's attributes (the facade shader paints brick, plaster, stone and wood by "kind")
// a face with outward side away from `inside`; info kind: 7 plaster, 8 brick, 10 wood, 11 stone
function face(B, p, inside, c, kind, glow = .25) {
  const [a, b, d] = p, u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [d[0]-a[0], d[1]-a[1], d[2]-a[2]];
  let n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q/l);
  const out = (a[0]+d[0])/2 - inside[0], up = (a[1]+d[1])/2 - inside[1], fw = (a[2]+d[2])/2 - inside[2], flip = n[0]*out + n[1]*up + n[2]*fw < 0; if (flip) n = n.map(q => -q);
  const flat = Math.abs(n[1]) > .7, ids = p.map(q => B.vert(q[0], q[1], q[2], n, c, flat ? q[0] : q[0]*-n[2] + q[2]*n[0], flat ? q[2] : q[1], [0, kind, glow, 1]));
  for (let i = 1; i < ids.length - 1; i++) flip ? B.idx.push(ids[0], ids[i+1], ids[i]) : B.idx.push(ids[0], ids[i], ids[i+1]);
}
// six faces from eight corners: bottom 0-3 and top 4-7, both in order round. sides: [colour, kind]
function block(B, P, skin, core = [BRICK, 8], front = 0) {
  const m = P.reduce((s, q) => [s[0]+q[0]/8, s[1]+q[1]/8, s[2]+q[2]/8], [0, 0, 0]);
  [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach((f, i) => { const s = i === 2 + front ? skin : core; face(B, f.map(k => P[k]), m, s[0], s[1]); });
}
const cube = (B, x0, x1, y0, y1, z0, z1, skin, core, front) => block(B, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], skin, core, front);
// a lump of broken masonry: the same, with every corner knocked about
const rough = (B, hx, hy, hz, skin, core) => block(B, [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map(([x, y, z]) => [x*hx*(.72 + Math.random()*.36), y*hy*(.72 + Math.random()*.36), z*hz*(.8 + Math.random()*.24)]), skin, core);
// a broken length of shaft about its middle: n sides, radius r, ragged at both ends
function drum(B, r, h, n, turn, skin, seed) {
  const ring = (e, i) => { const a = turn + i/n*Math.PI*2, j = Math.abs(Math.sin(seed*31 + i*12.9 + e*5)*43758) % 1; return [Math.cos(a)*r, e*(h/2) - e*j*Math.min(.22, h*.2), Math.sin(a)*r]; };
  for (let i = 0; i < n; i++) { const a = ring(-1, i), b = ring(-1, i+1), c = ring(1, i+1), d = ring(1, i); face(B, [a, b, c, d], [0, 0, 0], skin[0], skin[1]);
    for (const [e, p, q] of [[1, d, c], [-1, a, b]]) face(B, [p, q, [0, e*h/2 - e*.04, 0]], [0, 0, 0], i % 3 ? BRICK : MORTAR, 8); }
}

export async function add(ctx) {
  if (!ctx.porticoCells) return;
  const B = breakables(ctx), chunks = new Chunks(ctx, 48), state = new Map(), stats = { hits: 0, chipped: 0, broken: 0, ms: 0 };
  const landmarks = new Set(ctx.data?.buildings || []), H = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  ctx.colonne = { stats, state, chunks };
  let clock = 0, bits = null;
  const near = (p, q) => Math.abs(p[0]-q[0]) < .08 && Math.abs(p[1]-q[1]) < .08, TOUCH = .75, among = (p, st) => st.ats.some(q => near(p, q));
  const where = post => post.hand || post;      // a post of a hand-made place stands for the support it was drawn with
  const stateAt = (x, z) => { for (const st of state.values()) if (st.ats.some(q => Math.hypot(q[0] - x, q[1] - z) < .1)) return st; return null; };

  // ---- arcades of the hand-made places (lib/places-*.js): described like a portico cell; what falls is carved out of the
  // place's own meshes by volume, again whenever the place is rebuilt
  const extra = [], cells = () => extra.length ? [...ctx.porticoCells, ...extra] : ctx.porticoCells;
  function arcadeCell(name, A) {
    const du = [(A.r[0] - A.l[0])/A.L, (A.r[1] - A.l[1])/A.L], dv = [du[1], -du[0]], F = { u: du, v: dv, x: (u, v) => A.l[0] + du[0]*u + dv[0]*v, z: (u, v) => A.l[1] + du[1]*u + dv[1]*v };
    const W = A.L/A.n, U = i => A.us?.[i] ?? i*W, at = i => A.single ? A.L/2 : Math.min(A.L - A.rad*1.2, Math.max(A.rad*1.2, U(i))), v = A.thick/2, hw = A.hw ?? .28, rise = A.rise ?? (W - 2*hw)/2, base = A.base || 0, half = A.auto ? Math.max(.4, A.rad + .2) : .55, b = { k: 'arcade', st: 0 }, parts = [], regions = [], mark = 'cut' + extra.length;
    for (let i = 0; i <= (A.single ? 0 : A.n); i++) { const u = at(i), x = F.x(u, v), z = F.z(u, v); parts.push({ single: A.single, type: 'col', x, z, u, v, F, rad: A.rad, hu: A.rad, hv: A.rad, square: !!A.square, round: !A.square, spring: A.spring, column: A.stone && !A.square ? 0 : 1, look: 0, out: col(A.colour), b });
      if (!A.auto) for (const s of ctx.geo.posts.near(x, z, .6)) if (Math.hypot(s.x - x, s.z - z) < .25) s.col = true; }
    for (const [s, i] of A.at || []) { s.col = true; s.hand = parts[i]; }
    for (let i = 0; i < (A.single ? 0 : A.n); i++) { const a = at(i), c = at(i + 1), ends = [a, c].map(u => [F.x(u, v), F.z(u, v)]);
      parts.push({ type: 'bay', ends, F, a, c, h0: U(i) + hw, h1: U(i + 1) - hw, T: A.top - .01, spring: A.spring, rise, crown: A.spring + rise, arch: true, D: 0, C: A.top - .01, vault: [], ribs: [[], []], arches: [], lamp: -1, out: col(A.colour), inn: col(A.colour), trim: col('#e1cdb7'), b, i }); }
    // a place without a level of its own stands at the height of its centre (lib/places.js), or follows the ground (warp)
    const cell = { parts, mesh: { geometry: { attributes: {} } }, get level() { const it = !A.warp && ctx.placeItems?.find(q => q.p.name === name); return it ? 4096 + (A.auto && (it.p.abs || it.p.level !== undefined) ? it.p.level ?? 0 : H(it.x, it.z)) + base : 0; }, carve(st) {
      let found = false;
      for (const p of parts) {
        if (p.type === 'col') { if (among([p.x, p.z], st)) { found = true; regions[p.u] ||= { u0: p.u - half, u1: p.u + half, v0: -.3, v1: A.auto ? Math.max(A.thick + .15, v + half) : .9, y0: A.auto ? .02 : -.5, y1: A.spring + .02 }; } }
        else if (st.bay && near(p.ends[0], st.bay[0]) && near(p.ends[1], st.bay[1])) { found = true; regions[1000 + p.i] ||= { u0: U(p.i) - .03, u1: U(p.i + 1) + .03, v0: -.25, v1: A.depth || A.thick + .05, y0: A.y0 ?? A.spring - .02, y1: A.top + .005 }; }
      }
      cut(); return found;
    } };
    const cut = () => {
      const it = ctx.placeItems?.find(q => q.p.name === name), R = Object.values(regions); if (!it || !R.length) return;
      for (const root of [it.far, it.near]) root?.traverse(m => {
        if (!m.isMesh || m.userData[mark] === R.length + ':' + m.geometry.uuid) return;
        if (A.auto) { carveFine(m, R); m.userData[mark] = R.length + ':' + m.geometry.uuid; return; }
        m.userData[mark] = R.length + ':' + m.geometry.uuid; const g = m.geometry, P = g.attributes.position, I = g.index;
        const inside = k => { const x = P.getX(k) - A.l[0], z = P.getZ(k) - A.l[1], u = x*du[0] + z*du[1], w = x*dv[0] + z*dv[1], y = P.getY(k) - (A.warp?.(P.getX(k), P.getZ(k)) || 0); return r => u >= r.u0 && u <= r.u1 && w >= r.v0 && w <= r.v1 && y >= r.y0 && y <= r.y1; };
        const n = I ? I.count : P.count; let changed = false;
        for (let t = 0; t + 2 < n; t += 3) { const a = I ? I.getX(t) : t, b = I ? I.getX(t+1) : t+1, c = I ? I.getX(t+2) : t+2, A0 = inside(a), B0 = inside(b), C0 = inside(c); if (!R.some(r => A0(r) && B0(r) && C0(r))) continue;
          if (I) { I.setX(t+1, a); I.setX(t+2, a); } else { P.setXYZ(b, P.getX(a), P.getY(a), P.getZ(a)); P.setXYZ(c, P.getX(a), P.getY(a), P.getZ(a)); } changed = true; }
        if (changed) { (I || P).needsUpdate = true; ctx.shadowsDirty = true; }
      });
    };
    // piers are part of the wall's own polygons: those are split small along the edge of what goes (lib/portico-hand.js)
    const carveFine = (m, R) => {
      const g = carveBoxes(m.geometry, A.l, du, dv, R.map(r => ({ ...r, y0: r.y0 + base, y1: r.y1 + base })));
      if (g) { m.geometry.dispose(); m.geometry = g; ctx.shadowsDirty = true; }
    };
    cell.cut = cut; extra.push(cell);
  }
  ctx.colonne.cells = cells;
  { const B0 = new Map(); for (const q of ctx.data?.buildings || []) B0.set(q.id, q); const A = theatreArcade(B0); if (A) arcadeCell('Teatro Comunale', A); for (const G of giacomoArcades(B0)) arcadeCell('San Giacomo Maggiore', G); for (const S of scaravilliArcades(B0)) arcadeCell('Piazza Scaravilli', S); }
  { // every other arcade and column of the hand-made places that stops one (lib/portico-hand.js)
    const items = (ctx.placeItems || []).filter(it => !['Teatro Comunale', 'San Giacomo Maggiore', 'Piazza Scaravilli'].includes(it.p.name)).map(it => ({ name: it.p.name, rec: it.rec, x: it.x, z: it.z, abs: !!it.p.abs }));
    for (const A of handArcades(items, ctx.geo, H)) arcadeCell(A.item.name, { ...A, auto: true }); }

  function find(post) {
    const at = where(post);
    for (const c of cells()) { if (!c.parts) continue; for (const p of c.parts) if (p.type === 'col' && Math.abs(p.x - at.x) < .08 && Math.abs(p.z - at.z) < .08) return { c, p }; }
    return null;
  }
  // the level of the building the run of vertices belongs to (attribute aGround, lib/terrain.js)
  const levelOf = (c, run) => c.carve ? c.level : c.mesh.geometry.attributes.aGround?.array[run[0]] || 0;
  const world = (F, u, v, y) => [F.x(u, v), y, F.z(u, v)];
  const mesh = (M, level) => { const g = M.geometry(); if (level) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(M.pos.length/3).fill(level), 1)); const m = new THREE.Mesh(g, ctx.facade); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m; };

  // ---- taking vertex runs out of a cell's mesh: every corner of the run lands on one point, so its triangles vanish
  function collapse(c, runs, done) {
    const P = c.mesh?.geometry.attributes.position; if (!P) return;
    for (const [s, e] of runs) { if (done.has(s)) continue; done.add(s); for (let i = s; i < e; i++) P.setXYZ(i, P.getX(s), P.getY(s), P.getZ(s)); P.needsUpdate = true; ctx.shadowsDirty = true; }
  }
  function apply(st, c) {
    if (!st.broken || !c.parts || !c.mesh) return false; if (c.carve) return c.carve(st); const done = (c.gone ||= new WeakMap()).get(c.mesh) || new Set(); c.gone.set(c.mesh, done); let found = false;
    for (const p of c.parts) {
      if (p.type === 'jamb') { if (st.ats.some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < TOUCH)) collapse(c, [p.run], done); continue; }
      if (p.type === 'col') { if (among([p.x, p.z], st)) { collapse(c, [p.run], done); found = true; } continue; }
      p.ends.forEach((end, side) => { if (among(end, st)) collapse(c, p.ribs[side], done); });
      if (near(p.ends[0], st.bay[0]) && near(p.ends[1], st.bay[1])) { collapse(c, p.arches, done); collapse(c, p.vault, done); if (p.lamp >= 0 && c.lamps?.[p.lamp]) c.lamps[p.lamp].on = false; found = true; }
    }
    return found;
  }
  ctx.onFine = c => { for (const st of state.values()) { if (apply(st, c)) st.cell = c; if (st.cell === c && st.group) st.group.visible = !!c.parts; } };

  // ---- bricks, mortar and dust
  const tint = new THREE.Color();
  function spray(x, y, z, n, vx, vz, c = BRICK, big = 1) {
    for (let i = 0; i < n; i++) { tint.copy(rand() < .25 ? MORTAR : c).multiplyScalar(.75 + rand()*.5); const s = bits?.add(x + (rand()-.5)*.3, y + (rand()-.5)*.3, z + (rand()-.5)*.3, rand()*6.3, (.06 + rand()*.18)*big, (.035 + rand()*.05)*big, (.05 + rand()*.08)*big, .5 + rand()*2.5*big, tint, vx*(.3 + rand()) + (rand()-.5)*2.5, rand()*2, vz*(.3 + rand()) + (rand()-.5)*2.5, 'stone'); if (s) s.life = 500 + rand()*300; }
  }
  function dust(x, y, z, n, R) {
    const fx = ctx.fx; if (!fx?.smoke) return; n = Math.ceil(n*([.4, .7, 1][ctx.quality] ?? 1));
    for (let i = 0; i < n; i++) fx.smoke(x + (rand()-.5)*R, Math.max(.2, y + (rand()-.5)*R), z + (rand()-.5)*R, (rand()-.5)*1.6, .1 + rand()*.6, (rand()-.5)*1.6, .35 + rand()*.5, 1.6 + rand()*2, rand() < .5 ? 0x8a8078 : 0x9c8a7a, .26, 1.8);
  }

  // ---- damage that leaves the column standing: an irregular patch of bare brick on the struck side, then cracks
  function chip(st, p, nx, nz, deep) {
    const F = p.F, level = st.level0, M = new MeshBuilder(), round = !p.square, R = p.rad + .007;
    const c = [p.x, p.z], base = Math.atan2(nz, nx) + (rand()-.5)*.3;
    let at;
    if (round) at = (s, y, out = 0) => { const a = base + s/R; return [c[0] + Math.cos(a)*(R*(1 - clamp((y - .4)*.035, 0, .11)) + .008 + out), y, c[1] + Math.sin(a)*(R*(1 - clamp((y - .4)*.035, 0, .11)) + .008 + out)]; };
    else { const axes = [F.u, [-F.u[0], -F.u[1]], F.v, [-F.v[0], -F.v[1]]]; let A = axes[0]; for (const q of axes) if (q[0]*nx + q[1]*nz > A[0]*nx + A[1]*nz) A = q; const T = [-A[1], A[0]], ctr = [F.x(p.u, p.v), F.z(p.u, p.v)], along = Math.abs(A[0]*F.u[0] + A[1]*F.u[1]) > .5, deepness = along ? p.hu : p.hv, wide = along ? p.hv : p.hu;
      at = (s, y, out = 0) => { const k = clamp(s, -wide*.95, wide*.95); return [ctr[0] + A[0]*(deepness + .008 + out) + T[0]*k, y, ctr[1] + A[1]*(deepness + .008 + out) + T[1]*k]; }; }
    const y0 = .62 + rand()*.16, w = deep ? .26 : .15, h = deep ? .34 : .18, N = 12, rim = [];
    for (let i = 0; i < N; i++) { const a = i/N*Math.PI*2, k = .55 + rand()*.55; rim.push([Math.cos(a)*w*k, y0 + Math.sin(a)*h*k]); }
    const inside = [p.x, y0, p.z];
    for (let i = 0; i < N; i++) { const [s0, a0] = rim[i], [s1, a1] = rim[(i+1) % N]; face(M, [at(0, y0, .002), at(s0, a0, .002), at(s1, a1, .002)], inside, BRICK, 8); face(M, [at(s0, a0, .002), at(s0*1.14, y0 + (a0-y0)*1.14), at(s1*1.14, y0 + (a1-y0)*1.14), at(s1, a1, .002)], inside, shade(STONE, 1.05), 11); }
    if (deep) for (let k = 0; k < 4; k++) { let s = (rand()-.5)*w, y = y0 + (k < 2 ? h*.7 : -h*.7); const dir = k < 2 ? 1 : -1;
      for (let i = 0; i < 5 && y > .1 && y < p.spring - .25; i++) { const s2 = s + (rand()-.5)*.14, y2 = y + dir*(.12 + rand()*.16), t = .014*(1 - i/6); face(M, [at(s - t, y, .006), at(s + t, y, .006), at(s2 + t*.7, y2, .006), at(s2 - t*.7, y2, .006)], inside, DARK, 7, 0); s = s2; y = y2; } }
    const m = mesh(M, level); m.castShadow = false; st.group.add(m); if (st.group.children.length > 5) { const o = st.group.children[0]; st.group.remove(o); o.geometry.dispose(); }
  }

  // ---- the collapse
  function chooseBay(c, at, dx, dz) {
    let best = null, score = -1e9;
    for (const p of c.parts) if (p.type === 'bay' && p.ends.some(e => among(e, at))) { const m = (p.a + p.c)/2, s = (p.F.x(m, SETBACK) - at.at[0])*dx + (p.F.z(m, SETBACK) - at.at[1])*dz + rand()*.05; if (s > score) { score = s; best = p; } }
    return best;
  }
  // what is left of the bay once the arch is down: a torn edge of wall under the floor above, stubs, bare joists
  function wreck(st, p, bay) {
    const M = new MeshBuilder(), F = bay.F, { a, c, T, C, spring } = bay, left = among(bay.ends[0], st), end = bay.ends[left ? 1 : 0], held = ![...state.values()].some(s => s !== st && s.broken && among(end, s));
    // t runs from the broken column to the other support, which (if it still stands) keeps the springing of the arch
    const N = 14, profile = []; for (let i = 0; i <= N; i++) { const t = i/N; let y = T - .12 - rand()*.2; if (held && bay.arch && t > .62) y = Math.min(y, T - (T - spring)*Math.pow((t - .62)/.38, 1.6) - rand()*.12 + .02); if (i && rand() < .2) y -= rand()*.22; profile.push([left ? a + (c - a)*t : c - (c - a)*t, Math.max(spring, y)]); }
    for (let i = 0; i < N; i++) { const [u0, y0] = profile[i], [u1, y1] = profile[i+1], mid = world(F, (u0+u1)/2, .27, (y0 + T)/2 + .05);
      face(M, [world(F, u0, 0, y0), world(F, u1, 0, y1), world(F, u1, 0, T + .002), world(F, u0, 0, T + .002)], mid, bay.out, 7);
      face(M, [world(F, u0, .54, y0), world(F, u1, .54, y1), world(F, u1, .54, T), world(F, u0, .54, T)], mid, bay.inn, 7);
      face(M, [world(F, u0, 0, y0), world(F, u1, 0, y1), world(F, u1, .54, y1), world(F, u0, .54, y0)], mid, shade(BRICK, .8 + rand()*.35), 8);
      // single bricks left sticking out of the break
      if (rand() < .6) { const v = rand()*.4, w = .1 + rand()*.14; cubeAt(M, F, u0, u0 + w, v, v + .12, y0 - .07, y0 + .01, shade(BRICK, .8 + rand()*.4), 8); } }
    // ragged bricks hanging at the capital of the neighbouring arch, which now ends in the air
    const u0 = left ? a : c, sign = left ? 1 : -1; for (let i = 0; i < 9; i++) { const u = u0 - sign*rand()*.25, y = spring + rand()*.7, v = .03 + rand()*.38; cubeAt(M, F, u - .1, u + .1, v, v + .13, y - .05, y + .025, shade(BRICK, .8 + rand()*.4), 8); }
    const D = bay.D || 0;
    if (D && bay.vault.length) {      // the vault is down: torn edges against the walls, and the joists it hid
      for (let i = 0; i < 10; i++) { const x0 = a + (c - a)*i/10, x1 = a + (c - a)*(i+1)/10, d0 = rand()*.45, d1 = rand()*.45; face(M, [world(F, x0, D - .03, C - .08 - d0), world(F, x1, D - .03, C - .08 - d1), world(F, x1, D - .03, C), world(F, x0, D - .03, C)], world(F, (x0+x1)/2, D + .2, C - .2), shade(BRICK, .85 + rand()*.3), 8); }
      for (let q = 0; q < 4; q++) { const u = a + (c - a)*(q + .5)/4; if (q === 2) { block(M, [world(F, u - .07, .9, C - .9), world(F, u + .07, .9, C - .9), world(F, u + .07, D, C - .16), world(F, u - .07, D, C - .16), world(F, u - .07, .9, C - .76), world(F, u + .07, .9, C - .76), world(F, u + .07, D, C - .02), world(F, u - .07, D, C - .02)], [WOOD, 10], [WOOD, 10]); }
        else cubeAt(M, F, u - .08, u + .08, .5, D, C - .15, C - .005, WOOD, 10); }
    }
    st.group.add(mesh(M, st.level0));
  }
  // a box in the frame of a wall
  function cubeAt(M, F, u0, u1, v0, v1, y0, y1, c, kind) { block(M, [world(F, u0, v0, y0), world(F, u1, v0, y0), world(F, u1, v1, y0), world(F, u0, v1, y0), world(F, u0, v0, y1), world(F, u1, v0, y1), world(F, u1, v1, y1), world(F, u0, v1, y1)], [c, kind], [c, kind]); }

  // a loose block of half sizes (hx, hy, hz), its axes given in the world
  const basis = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  function loose(geo, x, y, z, ax, ay, hx, hy, hz, mass, v) {
    X.set(ax[0], ax[1], ax[2]); Y.set(ay[0], ay[1], ay[2]); Z.crossVectors(X, Y); basis.makeBasis(X, Y, Z).setPosition(x, y, z); q.setFromRotationMatrix(basis);
    const m = new THREE.Mesh(geo, ctx.facade);
    return chunks.add(m, { m: Float64Array.from(basis.elements), q: Float64Array.of(q.x, q.y, q.z, q.w), x, y, z }, [[0, 0, 0, hx, hy, hz, 0, 1]], mass, v);
  }

  function collapseColumn(st, p, bay, car, dx, dz, mass, speed, flush) {
    const t0 = performance.now(), F = bay?.F || p.F, spring = bay?.spring ?? p.spring, level = st.level0;
    st.broken = true; st.bay = bay?.ends || [[1e9, 1e9], [1e9, 1e9]]; st.group.clear();
    invalidateDamageArea(ctx, p.x, p.z, 2.6, 'column-collapse', { id: p.b?.id, owner: p.b ?? null, point: [p.x, p.z], bay: bay?.ends });
    for (const cell of cells()) if (apply(st, cell)) st.cell = cell;
    if (bay) wreck(st, p, bay);
    // heights of the loose pieces above the local ground
    const lift = level ? level - 4096 - H(p.x, p.z) : 0, square = p.square, n = square ? 4 : 12, turn = square ? Math.atan2(F.u[1], F.u[0]) + Math.PI/4 : 0, R = square ? (p.hu + p.hv)*.707 : p.rad*.95;
    const skin = [p.column === 0 && !p.look ? STONE : p.look ? col('#c2735c') : p.out, p.column === 0 && !p.look ? 11 : 7];
    // the stump
    const h0 = flush ? .1 : .3 + rand()*.15, M = new MeshBuilder(); drum(M, R, h0*2, n, turn, skin, p.x);
    const stump = mesh(M, level); stump.geometry.translate(p.x, 0, p.z); st.group.add(stump);
    for (const s of ctx.geo.posts.near(p.x, p.z, 1.6)) if (s.col && Math.hypot(where(s).x - p.x, where(s).z - p.z) < TOUCH) shorten(ctx, s, flush ? 0 : h0);
    // the shaft in two or three drums and the capital: the car gives them its momentum, the lower one first
    const L = spring - .16 - h0, parts = L > 2 ? 3 : 2, seg = L/parts, area = square ? 4*p.hu*p.hv : Math.PI*p.rad*p.rad, shaft = area*L*2200;
    const v = launch(car, dx, dz, p.x, p.z, { mass: shaft, hc: L/2, size: L, energy: Math.min(60000, .2*mass*speed*speed), speed, vmax: speed*.55 }); if (!car) { v.vx = dx*speed*.35; v.vz = dz*speed*.35; }
    for (let i = 0; i < parts; i++) { const G = new MeshBuilder(); drum(G, R, seg*.94, n, turn, skin, p.x + i); const k = car ? 1 - i*.38 : .4 + i*.7, spin = car ? 1 : 2.5;      // by fist it topples: the higher drums go furthest
      loose(mesh(G, 0).geometry, p.x + dx*.04*i, lift + h0 + seg*(i + .5) + .02, p.z + dz*.04*i, [1, 0, 0], [0, 1, 0], p.rad*.9, seg*.47, p.rad*.9, shaft/parts, { vx: v.vx*k + (rand()-.5), vy: 0, vz: v.vz*k + (rand()-.5), wx: dz*(.3 + i*.3)*spin + (rand()-.5), wy: (rand()-.5), wz: -dx*(.3 + i*.3)*spin + (rand()-.5) }); }
    { const G = new MeshBuilder(), r = p.rad + .1; cube(G, -r, r, -.08, .08, -r, r, [STONE, 11], [STONE, 11]); loose(mesh(G, 0).geometry, p.x, lift + spring - .08, p.z, [F.u[0], 0, F.u[1]], [0, 1, 0], r, .08, r, r*r*4*.16*2400, { vx: dx*speed*.15, vz: dz*speed*.15, wx: (rand()-.5)*2, wz: (rand()-.5)*2 }); }
    const done = () => {
      const e = { x: p.x, z: p.z }; ctx.audio?.play?.('rubble', 1, e); ctx.audio?.play?.('crash', .9, e); setTimeout(() => ctx.audio?.play?.('rubble', .8, e), 450);
      ctx.bus.emit('impact', { x: p.x, z: p.z, r: 2.6, vx: dx*2, vz: dz*2, mass: 800, by: 'masonry' });
      stats.broken++; stats.ms = performance.now() - t0; ctx.shadowsDirty = true;
    };
    // a column on its own carries no arch of ours: it comes down by itself
    if (!bay) { spray(p.x, lift + 1.2, p.z, 24, dx*speed*.3, dz*speed*.3, skin[0]); dust(p.x, lift + 1, p.z, 24, 1.4); done(); return; }
    // the arch of the one bay, in voussoirs, and the masonry over the haunches
    const { a, c, T, rise } = bay, cu = (bay.h0 + bay.h1)/2, hw = (bay.h1 - bay.h0)/2, NV = bay.arch ? 7 : 3, out = [-F.v[0], -F.v[1]];
    for (let j = 0; j < NV; j++) { let u, y, tu, ty, len;
      if (bay.arch) { const t = Math.PI*(1 - (j + .5)/NV); u = cu + Math.cos(t)*(hw + .12); y = spring + Math.sin(t)*(rise + .14); tu = Math.sin(t)*hw; ty = -Math.cos(t)*rise; len = Math.PI*(hw + rise)/2/NV*.84; const l = Math.hypot(tu, ty) || 1; tu /= l; ty /= l; }
      else { u = a + (c - a)*(j + .5)/NV; y = bay.crown + .24; tu = 1; ty = 0; len = (c - a)/NV*.92; }
      const G = new MeshBuilder(); rough(G, len/2, .15, .26, [bay.arch ? bay.trim : bay.out, 7], [shade(BRICK, .85 + rand()*.3), 8]);
      const [wx, , wz] = world(F, u, .27, 0), push = .2 + rand()*.7;
      loose(mesh(G, 0).geometry, wx, lift + y, wz, [F.u[0]*tu, ty, F.u[1]*tu], [-F.u[0]*ty, tu, -F.u[1]*ty], len/2, .14, .25, len*.28*.5*1900, { vx: out[0]*push + dx*speed*.08, vy: -.4, vz: out[1]*push + dz*speed*.08, wx: (rand()-.5)*2, wz: (rand()-.5)*2 }); }
    for (let j = 0; j < 4; j++) { const u = a + (c - a)*(j < 2 ? .1 + j*.16 : .74 + (j-2)*.16), G = new MeshBuilder(), w = .2 + rand()*.1, h = .14 + rand()*.1; rough(G, w, h, .24, [bay.out, 7], [shade(BRICK, .85 + rand()*.3), 8]);
      const [wx, , wz] = world(F, u, .27, 0); loose(mesh(G, 0).geometry, wx, lift + T - .34 - h*.3, wz, [F.u[0], 0, F.u[1]], [0, 1, 0], w, h, .24, w*h*.48*8*1800, { vx: out[0]*(.2 + rand()*.6), vy: -.5, vz: out[1]*(.2 + rand()*.6), wx: (rand()-.5)*2.5, wz: (rand()-.5)*2.5 }); }
    // bricks from the arch and the vault, dust
    const [mx, , mz] = world(F, (a + c)/2, .27, 0);
    spray(p.x, lift + 1.2, p.z, 14, dx*speed*.3, dz*speed*.3, skin[0]); spray(mx, lift + bay.crown, mz, 26, out[0]*.5, out[1]*.5, BRICK, 1.2);
    if (bay.D) { const [vx, , vz] = world(F, (a + c)/2, Math.min(bay.D*.6, 2.2), 0); spray(vx, lift + bay.C - .5, vz, 18, 0, 0, col('#b98c62'), 1.3); dust(vx, lift + 1.6, vz, 16, 2.4); }
    dust(p.x, lift + 1, p.z, 18, 1.4); dust(mx, lift + 2.6, mz, 20, 2.6);
    done();
  }

  // gates, towers, walls and monuments only lose plaster
  const solidSupport = b => b.k !== 'gate' && b.k !== 'tower' && b.k !== 'wall' && !landmarks.has(b);
  function stateOf(post, c, p) {
    let st = stateAt(where(post).x, where(post).z);
    if (!st) state.set(post, st = { post, at: [p.x, p.z], ats: [...cells()].flatMap(k => k.parts || []).filter(q => q.type === 'col' && Math.hypot(q.x - p.x, q.z - p.z) < TOUCH).map(q => [q.x, q.z]), dmg: 0, broken: false, bay: null, t: 0, last: 0, cell: c, group: new THREE.Group(), level0: levelOf(c, p.run), deep: false });
    if (!st.group.parent) ctx.scene.add(st.group);
    return st;
  }

  B.col = (post, car, speed, nx, nz, x, z, mass) => {
    if (!destructionOn()) return false;
    let st = stateAt(where(post).x, where(post).z);
    if (st?.broken) return false;
    const momentum = mass*speed; if (momentum < CHIP) return false;
    if (st && clock - st.t < .45 && momentum <= st.last*1.15) return false;
    const hit = find(post); if (!hit) return false;                    // nothing drawn here that could break
    const { c, p } = hit, b = p.b;
    st = stateOf(post, c, p);
    st.t = clock; st.last = momentum; st.post = post; stats.hits++;
    const square = p.column === 1 && !p.look, hard = clamp((p.rad/.26)**2, .85, 1.2)*(square && !p.round ? 1.1 : 1), need = BREAK*hard, eff = momentum*(1 + st.dmg*.9);
    st.dmg = Math.min(1, st.dmg + (momentum - CHIP)/(need*1.5));
    const bay = solidSupport(b) && eff >= need ? chooseBay(c, st, -nx, -nz) : null;
    if (bay || p.single && eff >= need) { collapseColumn(st, p, bay, car, -nx, -nz, mass, speed, momentum > need*2); const D = ctx.traffic?.driving; if (D && car === D.v) D.shake = Math.max(D.shake || 0, .3); return true; }
    const deep = eff >= CRACK*hard; chip(st, p, nx, nz, deep); st.deep ||= deep; stats.chipped++;
    spray(x, (st.level0 ? st.level0 - 4096 - H(x, z) : 0) + .75, z, deep ? 10 : 4, nx*speed*.25, nz*speed*.25, BRICK, deep ? .9 : .6); dust(x, .8, z, deep ? 7 : 3, .5);
    ctx.audio?.play?.('rubble', deep ? .6 : .3, { x, z });
    return false;
  };

  // ---- fists: much slower than a car, but they add up; the same stump and masonry in the end
  ctx.colonne.punch = hit => {
    if (!destructionOn() || hit.what !== 'mesh' && hit.what !== 'wall') return false;
    let post = null, near = .3; for (const q of ctx.geo.posts.near(hit.x, hit.z, 1)) { if (!q.col || q.off) continue; const d = Math.hypot(q.x - hit.x, q.z - hit.z) - q.r; if (d < near) { near = d; post = q; } }
    if (!post || stateAt(where(post).x, where(post).z)?.broken) return false;
    const found = find(post); if (!found) return false;
    const { c, p } = found, st = stateOf(post, c, p); st.t = clock; st.fists = (st.fists || 0) + 1; stats.hits++;
    let nx = ctx.player.x - p.x, nz = ctx.player.z - p.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    st.dmg = Math.min(1, st.dmg + 1/FISTS);
    const bay = solidSupport(p.b) && st.fists >= FISTS ? chooseBay(c, st, -nx, -nz) : null;
    if (bay || p.single && st.fists >= FISTS) { collapseColumn(st, p, bay, null, -nx, -nz, 300, 4.5, false); return true; }
    const y = hit.y - H(hit.x, hit.z), deep = st.fists >= FISTS/2;
    if (st.fists % 3 === 2) { chip(st, p, nx, nz, deep); st.deep ||= deep; stats.chipped++; }
    spray(hit.x, (st.level0 ? st.level0 - 4096 - H(hit.x, hit.z) : 0) + y, hit.z, deep ? 4 : 2, nx*.8, nz*.8, BRICK, .5); dust(hit.x, y, hit.z, deep ? 3 : 1, .25);
    return false;
  };

  // ---- what was stuck on a support or hung under its arch comes down with it (layers/graffiti.js)
  function strip() {
    const broken = [...state.values()].filter(s => s.broken); if (!broken.length) return;
    for (const m of ['graffiti', 'banners'].map(n => ctx.scene.getObjectByName(n))) {
      if (!m || m.userData.stripped === broken.length) continue; m.userData.stripped = broken.length;
      const P = m.geometry.attributes.position, I = m.geometry.index; let changed = false;
      const gone = k => { const x = P.getX(k), z = P.getZ(k), y = P.getY(k); return y < 4.5 && broken.some(st => {
        if (st.ats.some(q => Math.hypot(q[0] - x, q[1] - z) < .42)) return true; if (!st.bay) return false;
        const [a, b] = st.bay, ex = b[0] - a[0], ez = b[1] - a[1], t = ((x - a[0])*ex + (z - a[1])*ez)/(ex*ex + ez*ez);
        return y > .9 && t > .08 && t < .92 && Math.abs((x - a[0])*ez - (z - a[1])*ex)/Math.hypot(ex, ez) < .4; }); };
      for (let t = 0; t + 2 < I.count; t += 3) { const a = I.getX(t); if (gone(a) && gone(I.getX(t+1)) && gone(I.getX(t+2))) { I.setX(t+1, a); I.setX(t+2, a); changed = true; } }
      if (changed) I.needsUpdate = true;
    }
  }

  // shaders and code are made ready while nothing happens
  function warm() {
    bits = new Pieces(ctx, [30, 60, 90]); prewarm(ctx, bits.mesh);
    const M = new MeshBuilder(); drum(M, .26, 1, 12, 0, [STONE, 11], 1); cube(M, 0, 1, 0, 1, 0, 1, [STONE, 11]); const m = mesh(M, 0); prewarm(ctx, m).finally(() => m.geometry.dispose());
  }
  let frames = 0, tidy = 0;
  return dt => {
    clock += dt; if (++frames === 110) { warm(); chunks.prepare(); } chunks.update(dt); bits?.update(dt);
    if (!state.size || (tidy += dt) < .5) return; tidy = 0; for (const c of extra) c.cut(); strip(); const p = ctx.camera.position;
    for (const st of state.values()) st.group.visible = !!st.cell?.parts && Math.hypot(st.at[0] - p.x, st.at[1] - p.z) < 320;
  };
}
