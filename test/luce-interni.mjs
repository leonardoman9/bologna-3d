// node test/luce-interni.mjs — the light of the interiors, without a browser.
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (s, c, n) => s === 'three' ? n(new URL('vendor/three.module.js', root).href, c) : n(s, c) });
const THREE = await import('three'), Kit = await import('../lib/sanpetronio-kit.js');
let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${more !== '' ? ` (${more})` : ''}`); };
const { Mesher, finish, M, D0 } = Kit, lum = a => .2126 * a[0] + .7152 * a[1] + .0722 * a[2];
const built = draw => { const K = new Mesher(), g = new THREE.Group(); draw(K); const m = finish(K, { plain: new THREE.MeshBasicMaterial() }, g, { chunk: false })[0].geometry, P = m.attributes.position;
  return { g: m, at: i => [P.getX(i), P.getY(i), -P.getZ(i)], n: P.count, col: (i, n = 'color') => { const a = m.attributes[n]; return [a.getX(i), a.getY(i), a.getZ(i)]; } }; };
const near = (W, u, y, d) => { let best = 0, q = Infinity; for (let i = 0; i < W.n; i++) { const p = W.at(i), r = Math.hypot(p[0] - u, p[1] - y, p[2] - d); if (r < q) { q = r; best = i; } } return lum(W.col(best)); };

// ---- C1: corners and feet of walls keep less light, nothing burns out
{ // the wall of a chapel, from the floor to its springing, with a window above
  const W = built(K => K.rect('plain', [M + 20, 0, D0 + 9.2], [9.5, 0, 0], [0, 12, 0], '#e9e1cd', [0, 0, -1], 1.2));
  check('piede del muro con una riga di vertici a mezzo metro', [...Array(W.n).keys()].some(i => Math.abs(W.at(i)[1] - .5) < .01));
  const corner = near(W, M + 20, 0, D0 + 9.2), centre = near(W, M + 25, 6, D0 + 9.2);
  check('angolo più scuro del centro di almeno il 15%', corner < centre * .85, `${corner.toFixed(3)} / ${centre.toFixed(3)}`);
  let max = 0; for (const u of [M, M + 9.6, M + 29]) { const V = built(K => K.rect('plain', [u, 6, D0 + 4], [0, 0, 8], [0, 28, 0], '#ffffff', [-1, 0, 0], 1)); for (let i = 0; i < V.n; i++) max = Math.max(max, ...V.col(i)); }
  check('nessun valore sopra .95', max <= .95, max.toFixed(3)); }

// ---- C2: the sun comes in only through the openings on its side
{ const { sunlit, toFrame, CHAPEL_WIN } = await import('../lib/interior-light.js'), { NAVE, LINE } = Kit;
  const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, cu = (PR[0] - PL[0]) / W, cv = (PR[1] - PL[1]) / W;
  const LAT = 44.494 * Math.PI / 180, DEC = 18 * Math.PI / 180;      // the sun of layers/sky.js
  const at = t => { const h = (t - 13.2) * Math.PI / 12, v = { x: -Math.cos(DEC) * Math.sin(h), y: Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(h), z: Math.sin(LAT) * Math.cos(DEC) * Math.cos(h) - Math.cos(LAT) * Math.sin(DEC) };
    return toFrame(v, cu, cv); };
  const sweep = s => { const hits = []; for (let u = 3; u < 61; u += .5) for (let d = 3; d < 110; d += .5) { const h = sunlit([u, 0, d], s); if (h) hits.push({ u, d, ...h }); } return hits; };
  const morning = sweep(at(9.5)), evening = sweep(at(17));
  check('alle 9.5 solo finestre a est (u basso), e ce ne sono', morning.length > 100 && morning.every(h => h.side === -1), `${morning.length} punti di pavimento`);
  check('alle 17 solo finestre a ovest, e ce ne sono', evening.length > 100 && evening.every(h => h.side === 1), `${evening.length} punti`);
  check('le macchie arrivano in navata e nelle navatelle', morning.some(h => Math.abs(h.u - M) < NAVE) && morning.some(h => Math.abs(h.u - M) > NAVE && Math.abs(h.u - M) < LINE));
  check('dalle cappelle, anche vetri colorati', morning.some(h => h.kind === 'chapel' && h.coloured));
  check('di notte nessuna', sweep(at(23)).length === 0 && sweep(at(2)).length === 0);
  // behind the wall of a chapel: a point in the chapel next to the one whose window the ray would take
  { const s = at(9.5), h = morning.find(h => h.kind === 'chapel' && h.u < M - LINE - 1); let wrong = 0, n = 0;
    for (const q of morning.filter(q => q.u < M - LINE)) { n++; const t = (M - CHAPEL_WIN.out - q.u) / s[0], dh = q.d + t * s[2]; if (Math.floor((q.d - D0) / 9.2) !== Math.floor((dh - D0) / 9.2)) wrong++; }
    check('in cappella il sole entra solo dalla sua finestra', n === 0 || wrong === 0, `${n} punti in cappella, ${wrong} da un'altra`);
    check('dietro il muro della cappella niente sole', sunlit([M - 33, 0, D0 + 9.2], at(9.5)) === null); } }

// ---- C3: walls facing opposite ways lean to opposite sides
{ const wall = (u, nx) => { const W = built(K => K.rect('plain', [u, 2, D0 + 30], [0, 0, 6], [0, 6, 0], '#e9e1cd', [nx, 0, 0], 2)), a = W.g.attributes.aSide; let q = 0; for (let i = 0; i < W.n; i++) q += a.getX(i) / W.n; return q; };
  const west = wall(M + 9, -1), east = wall(M - 9, 1);      // the west wall of the nave looks east, at the windows on the u-low side
  check('parete ovest e parete est hanno aSide di segno opposto', west > .45 && east < -.45, `${west.toFixed(2)} / ${east.toFixed(2)}`); }

// ---- C4: at night the light comes from what is drawn alight, and each glow follows its flame
{ const A = await import('../lib/sanpetronio-arch.js'), C = await import('../lib/sanpetronio-chapels.js'), Q = await import('../lib/sanpetronio-choir.js'), { halos } = await import('../lib/sanpetronio-lamps.js');
  const cell = [0, 0, 1, 1], glass = { saint: Array(8).fill(cell), pale: cell, rose: Array(4).fill(cell), clear: cell }, paint = { wall: Array(4).fill(cell), alt: Array(16).fill(cell), apse: cell };
  const K = new Mesher(); C.chapels(K, glass, paint, () => {}); Q.choir(K, { wall() {}, post() {}, zodiacUV: () => [0, 1] });
  const lit = Kit.lights(K.flames).night.filter(l => l[3] >= 2 && !(Math.abs(l[0] - M + 9.3) < .1 && l[1] === 1.4));      // (the votive stands are loose furniture)
  const far = lit.filter(l => !K.flames.some(f => Math.hypot(f[0] - l[0], f[1] - l[1], f[2] - l[2]) < 1.5));
  check('ogni luce notturna forte ha una fiamma disegnata entro 1,5 m', lit.length >= 45 && !far.length, `${lit.length} luci, ${far.length} senza fiamma, ${K.flames.length} fiamme`);
  const g = new THREE.Group(), meshes = finish(K, { plain: new THREE.MeshBasicMaterial() }, g), h = halos(K.flames, meshes, 0), m = new THREE.Matrix4(), size = i => { h.mesh.getMatrixAt(i, m); return Math.hypot(m.elements[0], m.elements[1], m.elements[2]); };
  check('ogni alone ha i triangoli della sua fiamma', h.own.every(l => l.length >= 4), `al minimo ${Math.min(...h.own.map(l => l.length))}`);
  const holes = []; h.update(1, true, holes);
  // as a blow does it (lib/breach-curated.js, cut): the triangles are left with no area
  const gone = h.own[0].map(([g, t]) => { const I = g.index.array, was = [I[t + 1], I[t + 2]]; I[t + 1] = I[t + 2] = I[t]; return [I, t, was]; });
  holes.push({}); h.update(1, true, holes);
  check('sparita la fiamma sparisce il suo alone, gli altri restano', size(0) === 0 && size(1) > 0);
  for (const [I, t, was] of gone) [I[t + 1], I[t + 2]] = was; holes.pop(); h.update(1, true, holes);
  check('riparato il muro l’alone torna', size(0) > 0);
  h.update(1, false, holes); check('in «Bassa» niente aloni', h.mesh.visible === false); }

// ---- C5: the shade under the furniture is painted in San Petronio too, on its floor only and not in «Bassa»
let drawn = 0;
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: (t, k) => k === 'drawImage' ? () => { drawn++; } : t[k] ?? (() => {}), set: (t, k, v) => (t[k] = v, true) }) }) };
const Rooms = await import('../lib/rooms.js');
{ const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, cu = (PR[0] - PL[0]) / W, cv = (PR[1] - PL[1]) / W, at = (u, d) => [PL[0] + u * cu + d * cv, PL[1] + u * cv - d * cu];
  const world = (u, d, lights, props = true) => { const [x, z] = at(u, d), [px, pz] = at(u + 1, d + 1), [qx, qz] = at(u - 2, d);
    drawn = 0; const ctx = { camera: { position: { x, y: 2.9, z } }, sunDir: { x: 0, y: 1, z: 0 }, gfx: { values: { lights } },
      geo: { height: () => 0, walls: { near: () => [{ a: [x, z], b: [x + 3, z] }] }, posts: { near: () => [{ x: qx, z: qz, r: 1.85 }] } },
      indoorProps: { props: props ? [{ at: { x: px, y: 1.6, z: pz }, floor: 1.2, rx: .22, rz: .22, yaw: 0 }] : [] } };
    Rooms.updateRooms(ctx, 1, 0, 0); return { on: Rooms.contact.roomO.value[3], drawn }; };
  const inside = world(M, 75, 2);
  check('in chiesa: ombra sotto arredi e pilastri, non lungo i muri', inside.on > 0 && inside.drawn === 2, `${inside.drawn} impronte`);
  check('in «Bassa» niente', world(M, 75, 0).on === 0);
  check('in piazza, davanti alla facciata, niente', world(M, -20, 2).on === 0); }

// ---- R1: the pools of light under the lamps as they are drawn
{ const rigid = (u, v) => [100 + u * .6 + v * .8, 50 + u * .8 - v * .6], U = Rooms.contact;
  // the node of the grid nearest a lamp, as the shader finds it, in a room of any frame (both handednesses)
  const off = (room, at, u, v) => { const [x, z] = at(u, v), ox = x - room.x, oz = z - room.z, l = [ox * room.ax + oz * room.az, oz * room.ax - ox * room.az], g = room.grid;
    return Math.hypot(...[0, 1].map(i => l[i] - (g[i + 2] + g[i] * Math.floor((l[i] - g[i + 2]) / g[i] + .5)))); };
  for (const [name, at] of [['destra', rigid], ['sinistra', (u, v) => rigid(u, -v)]]) { const R = Rooms.addLightRoom(at, 0, 20, -3, 9, 0, 3, 'hall', { grid: [4, 3, 2.5, 1] });
    check(`griglia allineata, stanza ${name}`, [[2.5, 1], [6.5, 4], [18.5, 7]].every(([u, v]) => off(R, at, u, v) < 1e-6) && off(R, at, 4.5, 1) > 1.9); }
  const worst = (grid, lamps) => { const R = Rooms.addLightRoom(rigid, -5, 70, -20, 40, -12, 6, 'hall', { grid }); return Math.max(...lamps.map(([u, v]) => off(R, rigid, u, v))); };
  const { HALL_LAMPS, HALL_GRID } = await import('../lib/modernissimo-kit.js');
  check('Modernissimo: ogni lampada ottagonale entro 0,3 m da un nodo', worst(HALL_GRID, HALL_LAMPS) < .3);
  const { interior } = await import('../lib/autostazione-model.js'), AP = await import('../lib/autostazione-plan.js'), tubes = [];
  const kit = sink => ({ edge() {}, quad() {}, tri() {}, box: (...a) => sink?.push(a) }), K = new Proxy(kit(), { get: (t, k) => t[k] ?? (() => {}) });
  interior(K, new Proxy(kit(tubes), { get: (t, k) => t[k] ?? (() => {}) }));
  const middle = tubes.map(([u0, u1, , , d0, d1]) => [(u0 + u1) / 2, (d0 + d1) / 2]).filter(([u, d]) => u > 13 && u < 48 && d > 25 && d < 36);
  check('Autostazione: i tubi del centro dell’atrio entro 0,3 m da un nodo', middle.length >= 21 && worst(AP.HALL_LAMPS, middle) < .3, `${middle.length} tubi`);
  const { DECK_LAMPS } = await import('../lib/portaeuropa-plan.js'), strips = []; for (let u = 9; u < 92; u += 9) for (const w of [-7, 6.8]) strips.push([u + 4.5, w]);
  check('Portaeuropa: le strisce sotto il ponte entro 0,3 m da un nodo', worst(DECK_LAMPS, strips) < .3); }

process.exit(failed ? 1 : 0);
