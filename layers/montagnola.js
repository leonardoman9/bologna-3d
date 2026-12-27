// The Montagnola and Piazza dell'8 Agosto underfoot: paving, avenues and lawns at their surveyed levels, what one stands on and what stops one.
// The architecture is in lib/places-montagnola.js, plan and levels in lib/montagnola-plan.js, the ground under it in data/terrain-detail.json.
import * as THREE from 'three';
import { Ground, groundMaterial } from '../lib/places-kit.js';
import { LAMPS } from '../lib/places-montagnola.js';
import { closed } from '../lib/places-common.js';
import { ZONES, GARDEN, PARK, CURVE, UPPER, FRONT, CARRAMP, FILLA, FILLA2, CASA, SCHOOL_WALLS, SCHOOL_PORCH, SCHOOL_TOWERS, FILLA_IN, inRing, rampY, portico, LV } from '../lib/montagnola-plan.js';
import { top, covered, levelAt, flights, COURT, TERRACE, TERRACE2, ROOF, PLAZA, ARCADE, YARD, LANDINGS, HEAD } from '../lib/montagnola-ground.js';

const ABS = 4096, D = Math.hypot;
const GRASS = '#7f8a56', LAWN = '#75914c', ASPH = '#a7a198', GRAVEL = '#cdc2ab', SLAB = '#c6bfb1', SETT = '#a39b90';
const arc = (x, z, r, a0, a1, n) => Array.from({ length: n+1 }, (_, i) => { const a = a0+(a1-a0)*i/n; return [x+Math.cos(a)*r, z+Math.sin(a)*r]; });
class Paving extends Ground { constructor(y) { super(); this.y = y; } vert(x, y, z, ...r) { return super.vert(x, this.y ? this.y(x, z) : 0, z, ...r); } }

export async function add(ctx) {
  const { geo, scene } = ctx; if (!geo.height || !geo.addSurface) return;
  // ---- surveyed trees: species come from the tile, height and level of the terrace from here
  const planted = await ctx.json('montagnola-trees').then(d => d.trees).catch(() => []), tall = new Map(), HEIGHT = [0, 5, 9.5, 14, 18.5, 22.5];
  for (let i = 0; i < planted.length; i += 4) { const [x, z, , h] = planted.slice(i, i+4); tall.set(Math.round(x*10)+','+Math.round(z*10), { h: HEIGHT[h], y: ZONES.some(q => inRing(x, z, q.apron)) ? top(x, z) : 0 }); }
  ctx.treeTune = (x, z) => tall.get(Math.round(x*10)+','+Math.round(z*10)) || null;

  // ---- paving
  const solidM = groundMaterial(ctx.uniforms), paintM = groundMaterial(ctx.uniforms); solidM.depthWrite = true; paintM.polygonOffset = true; paintM.polygonOffsetFactor = -2; paintM.polygonOffsetUnits = -40;
  // Cut a sheet along the edge of the terraces and round the stairs: upper level inside, plain terrain outside, nothing over the steps
  const box = r => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; }, turn = r => { let a = 0; r.forEach((p, i) => { const q = r[(i+1)%r.length]; a += p[0]*q[1]-q[0]*p[1]; }); return a < 0 ? r.slice().reverse() : r; };
  const V2 = p => new THREE.Vector2(p[0], p[1]), tiles = (outer, hole) => THREE.ShapeUtils.triangulateShape(outer.map(V2), hole ? [hole.map(V2)] : []).map(t => t.map(i => [...outer, ...(hole || [])][i])), piece = r => { const q = turn(r); return { q, b: box(q) }; };
  const STEPS = flights(geo).flatMap(f => f.L[0].length === 2 && !f.path ? [piece([f.L[0][0], f.L[0][1], f.L.at(-1)[1], f.L.at(-1)[0]])] : f.cells.map(c => piece(c.q))), UP = ZONES.flatMap(q => tiles(q.apron, q.hole).map(piece));
  const big = r => { let a = 0; for (let i = 1; i < r.length-1; i++) a += (r[i][0]-r[0][0])*(r[i+1][1]-r[0][1]) - (r[i+1][0]-r[0][0])*(r[i][1]-r[0][1]); return Math.abs(a) > 1e-5; };
  const cutter = n => { const lerp = (a, b, t) => a.map((v, i) => v+(b[i]-v)*t); return (poly, { q, b }) => { const c = box(poly); if (c[0] >= b[2] || c[2] <= b[0] || c[1] >= b[3] || c[3] <= b[1]) return null; const out = []; let rest = poly;
    for (let i = 0; i < q.length && rest.length; i++) { const p = q[i], r = q[(i+1)%q.length], side = v => (r[0]-p[0])*(v[1]-p[1]) - (r[1]-p[1])*(v[0]-p[0]), I = [], O = []; for (let k = 0; k < rest.length; k++) { const a = rest[k], d = rest[(k+1)%rest.length], sa = side(a), sd = side(d); if (sa >= -1e-6) I.push(a); if (sa <= 1e-6) O.push(a); if (sa > 1e-6 && sd < -1e-6 || sa < -1e-6 && sd > 1e-6) { const m = lerp(a, d, sa/(sa-sd)); I.push(m); O.push(m); } } if (big(O)) out.push(O); rest = I; }
    return big(rest) ? { inside: rest, out } : null; }; };
  const fit = (g, lift) => { const names = Object.keys(g.attributes).filter(k => k !== 'position' && k !== 'aGround'), P = g.attributes.position, idx = g.index, n = idx ? idx.count : P.count, cut = cutter(), done = [], A = names.map(k => g.attributes[k]);
    const read = i => { const v = [P.getX(i), P.getZ(i), P.getY(i)]; for (const a of A) for (let c = 0; c < a.itemSize; c++) v.push(a.array[i*a.itemSize+c]); return v; };
    for (let k = 0; k < n; k += 3) { let L = [[0,1,2].map(e => read(idx ? idx.getX(k+e) : k+e))];
      const [x0, z0, x1, z1] = box(L[0]), here = ({ b }) => x0 < b[2] && x1 > b[0] && z0 < b[3] && z1 > b[1];      // only the steps and terraces this triangle can touch: the lawn is large
      for (const s of STEPS) if (here(s)) L = L.flatMap(t => cut(t, s)?.out ?? [t]); for (const u of UP) if (here(u)) L = L.flatMap(t => { const r = cut(t, u); if (!r) return [t]; done.push([r.inside, 1]); return r.out; }); for (const t of L) done.push([t, 0]); }
    const pos = [], lv = [], rest = A.map(() => []); for (const [t, up] of done) for (let i = 1; i < t.length-1; i++) for (const v of [t[0], t[i], t[i+1]]) { pos.push(v[0], up ? top(v[0], v[1])+lift : v[2], v[1]); lv.push(up ? ABS : 0); let c = 3; A.forEach((a, j) => { for (let e = 0; e < a.itemSize; e++) rest[j].push(v[c++]); }); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('aGround', new THREE.Float32BufferAttribute(lv, 1)); names.forEach((k, j) => r.setAttribute(k, new THREE.BufferAttribute(new A[j].array.constructor(rest[j]), A[j].itemSize, A[j].normalized))); r.computeBoundingSphere(); g.dispose(); return r; };
  const put = (G, m, order, name, lift) => { const g = G.geometry(); let o = new THREE.Mesh(g, m); o.renderOrder = order;
    if (lift !== undefined) { ctx.terrain?.adopt(o); o.geometry = fit(o.geometry, lift); }
    else g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ABS), 1));
    o.name = 'Montagnola ' + name; o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); return o; };
  { // upper sides of the walls: solid, because the ground below them lies at the foot of the wall
    const G = new Ground(); for (const q of ZONES) { if (q.name === 'carramp') { G.turn(190, -720, -.324); G.poly([q.apron, q.hole], 9, SETT); G.turn(0, 0); } else G.poly(q.apron, 6, GRASS); } put(G, solidM, -6.6, 'upper ground', 0); }
  { const G = new Ground(), { x, z, r0, r1, basin: [bx, bz, br] } = GARDEN, P = (r, k, c, s = 5) => G.poly(r, k, c, s);
    P(PARK, 6, GRASS);
    P([arc(x, z, r1, 0, 6.2832, 120).slice(0, -1), arc(x, z, r0, 0, 6.2832, 110).slice(0, -1)], 10, ASPH);
    { const s = [[200.6,-904.9],[205.9,-904.7],[209.4,-901.3],[213.6,-897.7],[222.7,-891.3],[232.4,-886.5],[243.4,-883.4],[264,-881.5],[275.4,-881.4],[279.4,-879.4],[284,-879],[292,-882.8],[298.3,-884.6],[303,-886]], a = Math.atan2(-888-z, 300-x), b = Math.atan2(-908-z, 198-x); P([...s, ...arc(x, z, r0, a, b, 30)], 10, ASPH); }      // the avenue widens towards the two ramps
    P([[171,-832],[168,-843],[186,-899],[196,-912],[204,-906],[198.4,-902.1],[177.5,-841.7],[173.7,-830.4]], 10, ASPH); P([[258,-812.5],[280.4,-875.5],[281,-882],[291,-883],[289.4,-878.2],[268.1,-808.1],[263,-800],[256,-802.4]], 10, ASPH);
    for (const [l, w] of [[[[180.2,-837.4],[203.4,-902.3]], 2], [[[164.6,-843],[193,-900]], 2], [[[255.6,-816.5],[277,-878]], 2.2], [[[274.6,-809.8],[292,-880]], 2.2], [[[200,-838],[199.7,-844.5],[202.7,-856],[207.2,-865.3],[213.3,-870.7],[219.6,-873.5],[226.5,-874.2],[233.8,-872.7],[241.3,-867.8],[246.8,-861],[249.2,-851.3],[248.9,-842.5],[246.3,-834],[242,-827.5]], 3.8], [[[210,-1067.5],[214,-1062.5],[219.5,-1056]], 4.4], [[[172.6,-1016.8],[176,-1014.2],[183.5,-1010.9]], 3], [[[180,-915.8],[190,-916.2],[199,-913.4]], 3.2], [[[299,-994],[309.5,-999.5]], 4], [[[241.5,-967.8],[228.5,-960.8]], 4], [[[285.5,-951],[291,-941]], 4]]) G.strip(l, w, 10, ASPH);
    for (const [a, b] of GARDEN.rays) { const t = Math.atan2(b-z, a-x), c = Math.cos(t), s = Math.sin(t); G.strip([[x+c*30, z+s*30], [x+c*91.5, z+s*91.5]], 4.2, 7, GRAVEL); }
    { const t = GARDEN.rays.map(q => Math.atan2(q[1]-z, q[0]-x)).sort((a, b) => a-b), beds = t.map((a, i) => { let b = t[(i+1)%4]; if (b < a) b += 6.2832; return [...arc(x, z, 27.6, a+.077, b-.077, 16), ...arc(x, z, 17, b-.125, a+.125, 12)]; }); P([arc(x, z, 31.7, 0, 6.2832, 60).slice(0, -1), ...beds], 7, GRAVEL); for (const r of beds) P(r, 6, LAWN, 4); }
    for (const [a, b, r, k, c] of [[220.3,-955.7,9.2,3,SLAB],[294,-930,11.4,7,GRAVEL],[320,-1004,11.4,7,'#c9a988']]) G.disc(a, b, r, k, c, 32);
    const lawn = [[193.4,-819.2],[196,-827],[201,-833.5],[208.5,-837.4],[216,-838],[224,-836],[230.5,-831],[234.5,-824],[235.5,-816.6],[232.7,-805.6]];
    P([[[182.5,-827.4],[181,-823.3],[180.3,-823.5],[180,-821.1],[180.4,-818.7],[181.3,-816.8],[183,-814.7],[185.5,-813.2],[201,-808.4],[202.1,-812.2],[221.5,-805.4],[220,-801.1],[235.2,-796.2],[235.1,-795.6],[238.2,-795.1],[241.5,-796],[244,-798],[245.5,-800.8],[247.9,-809.3],[239.1,-812.2],[239.8,-823],[237,-829],[229,-838],[214,-841.5],[200,-838.8],[194,-831.4],[192.8,-828.2],[183.6,-831.5]], lawn], 3, SLAB, 4); P(lawn, 6, LAWN, 4);
    G.strip([[164.9,-1003.4],[164.2,-995.5],[163.6,-985],[163.8,-973],[164.6,-965],[165.8,-958.7],[167.6,-951],[169.5,-944.4],[172,-937.9],[175,-930.1],[179.2,-921]], 3, 3, SLAB);                                     // stone walk along the curved balustrade
    // Piazza dell'8 Agosto: grey setts with bands of pale slabs, as surveyed
    G.turn(190, -720, -.324); P([[[163.2,-794.9],[164.6,-797.2],[168.3,-796.6],[246.6,-770],[248.9,-767.5],[248.7,-765.4],[214.8,-666.5],[211.8,-664],[202.1,-666.4],[179.9,-674.2],[130.2,-691.4],[128.5,-694]]], 9, SETT, 6); G.turn(0, 0);
    for (const r of [[[169.5,-779.2],[227.3,-759.2],[201.1,-682.2],[143.4,-701.9]], [[218.9,-755.1],[199.1,-761.9],[189.3,-733.4],[209.1,-726.6]], [[193.8,-763.4],[173.6,-770.5],[163.6,-741.9],[183.7,-734.8]], [[181.2,-727.5],[171.5,-699.4],[151.8,-706.2],[161.5,-734.3]], [[187,-725.7],[206.7,-718.9],[197.1,-690.8],[177.3,-697.6]]]) for (let i = 0; i < 4; i++) G.strip([r[i], r[(i+1)%4]], .9, 1, '#cbc5ba');
    G.strip([[141.5,-697.4],[204.6,-675.9]], .5, 8, '#4c4a48'); P([[204,-656],[216,-650],[216,-647],[200,-642.6],[167.5,-649.6],[159.6,-660],[176.6,-665.3],[200.4,-658.4]], 10, '#8d8a86', 5);
    put(G, paintM, -6.5, 'garden and square', .025); }
  { const at = v => () => v, G = new Paving(at(0)), S = (r, y, k, c, turn = .575) => { G.y = typeof y === 'number' ? at(y) : (x, z) => y(x, z); G.turn(r[0][0], r[0][1], turn); G.poly(r, k, c, typeof y === 'number' ? 60 : 4); };
    S(COURT, LV.court, 1, '#cfc7b8'); S(TERRACE, LV.terrace, 3, '#c3bcaf'); S(TERRACE2, LV.terrace, 3, '#c3bcaf', 1.4); S(ROOF, LV.roof, 3, '#c3bcaf', 1.4); S(PLAZA, LV.upper, 3, '#c3bcaf'); S(HEAD, LV.stairhead, 3, '#c3bcaf'); S(YARD, -15.18, 9, '#a59c8f'); for (const [r, y] of LANDINGS) S(r, y, 1, '#cfc7b8');
    S(ARCADE, (x, z) => portico(z), 3, '#b3a48d', 1.35); S(CARRAMP, rampY, 10, '#8b8884'); put(G, solidM, -6.6, 'terraces'); }
  { // two lawns before the fountain, with a stone path between and along the wall
    const G = new Paving(() => LV.court + .02), a = [186.9,-1068.8], b = [217.6,-1088.4], L = D(b[0]-a[0], b[1]-a[1]), c = (b[0]-a[0])/L, s = (b[1]-a[1])/L, P = (u, w) => [a[0]+c*u+s*w, a[1]+s*u-c*w]; for (const [u0, u1] of [[4.2, L/2-1.6], [L/2+1.6, L-4.2]]) G.poly([P(u0,1.5), P(u1,1.5), P(u1,7.4), P(u0+.6,7.4)], 6, '#6f9147'); put(G, paintM, -6.5, 'lawns'); }

  // ---- what one stands on. Inside the portico and on its roof share one spot of the map: the walker keeps the level they came from
  const P = ctx.player; let up = false; const mine = (x, z) => up && ctx.mode === 'walk' && D(x-P.x, z-P.z) < 5;
  geo.addSurface((x, z) => { const y = levelAt(geo, x, z, mine(x, z)); return y === null ? 0 : y - geo.height(x, z); });
  ctx.montagnola = { flights: flights(geo).length, levelAt: (x, z, u) => levelAt(geo, x, z, u), get upper() { return up; }, set upper(v) { up = v; swap(); } };

  // ---- walls and balustrades
  const inside = [], above = [], W = (l, set, close) => { for (let i = close ? 0 : 1; i < l.length; i++) { const a = l[(i+l.length-1)%l.length], b = l[i], w = { a, b, kind: 0, building: null, off: set === above }; geo.walls.add(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), w); set?.push(w); } };
  const swap = () => { for (const w of inside) w.off = up; for (const w of above) w.off = !up; };
  W([[186.9,-1068.8],[217.6,-1088.4]]); W([[185.3,-1091.7],[186.9,-1089.7],[182.9,-1087],[180.3,-1085.2],[177.1,-1071.6],[178.8,-1068.7],[181.6,-1064.9],[175.7,-1061.2],[174,-1061.5]]); W([[190.8,-1084.3],[186.6,-1081.6],[185.7,-1081],[184.3,-1072.9],[186.9,-1068.8]]);
  W([[197.1,-1099.5],[198.5,-1097.4],[204.9,-1101.6],[218.8,-1098.7],[220.8,-1096.1],[223,-1091.9],[228.9,-1095.8],[230.2,-1102],[237.2,-1100.4]]); W([[237.2,-1100.4],[235.1,-1091.6],[235.8,-1084.8]]); W([[201.9,-1091.6],[206.2,-1094.5],[206.9,-1094.6],[215.1,-1092.6],[217.6,-1088.4]]);
  W([[190,-1063.5],[198.5,-1069],[213.2,-1078.6],[221.1,-1083.7]]); const g0 = [207.1,-1066], g1 = [212.1,-1069.3]; W([...UPPER.slice(0, 7), g0]); W([g1, ...UPPER.slice(7)]); W([[235.8,-1084.8],[240.8,-1088.4],[244.9,-1100.6],[245.3,-1102.4],[251.5,-1103.4]]);
  W([[174.4,-1030.7],[171.6,-1024.5],[171.7,-1019]]); W([[170.5,-1015],[170,-1012],[164.4,-1007.6],[163.3,-1001.2]]); W(CURVE.slice(1)); W([[175.1,-917.2],[179.2,-915],[181.5,-913.4],[182.1,-911.6],[181.3,-909],[179.7,-904.3],[168.5,-869.6]]); W([[175.1,-917.2],[174.6,-912],[181.2,-908.8]]);
  W([[156.1,-973.4],[157.7,-973],[158.2,-967.7],[159,-961.9],[159.7,-957.3],[160.9,-951.7]]); W([[162.9,-944.5],[165.7,-936.1],[167.4,-932.2],[171.6,-923],[170.3,-918.2],[175.1,-917.2]]);
  // under the arcade: the back wall with its gate; on the roof: the parapets
  W([[174,-1061.5],[167.8,-1030.8],[161.8,-1001.6],[156.1,-973.4]], inside); { const a = [156.1,-973.4], b = [146.9,-928.2], q = t => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t]; W([a, q(.455)], inside); W([q(.535), b], inside); W([a, b], above); }
  W([[146.9,-928.2],[171.6,-923]]); W([[146.9,-928.2],[146,-923],[145.6,-922.4]]);
  W([[141.9,-929.2],[157.1,-1002.7],[163.1,-1031.7],[169.4,-1062.4],[174,-1061.5]], above); W([[141.9,-929.2],[146.9,-928.2]], above); W([[158.7,-1006.6],[157.6,-1001.2]], above); W([[167.8,-1031.5],[166.9,-1025.4]], above); W([[163.1,-1031.7],[167.8,-1031.5]], above); W([[158.4,-1007],[157.1,-1002.7]], above);
  for (const [n, a, b] of [[7,[169.4,-1062.4],[163.1,-1031.7]],[17,[157.1,-1002.7],[141.9,-929.2]]]) for (let i = 0; i <= n; i++) inside.push(geo.addPost(a[0]+(b[0]-a[0])*i/n+.33, a[1]+(b[1]-a[1])*i/n, .42));
  { const a = [163.1,-1031.7], b = [157.1,-1002.7], q = u => [a[0]+(b[0]-a[0])*u/29.6+.4, a[1]+(b[1]-a[1])*u/29.6]; for (const u of [.9,2,6.1,7.2,8.2,12.3,12.9,16.9,17.5,21.6,22.6,23.6,27.7,28.8]) inside.push(geo.addPost(...q(u), .45)); }
  // the terrace of the Popolano
  W([[185.5,-813.2],[201,-808.4],[200.8,-807.8],[202.1,-812.2]]); W([[221.5,-805.4],[220,-801.1],[235.2,-796.2],[236.3,-799.9]]); W([[180.3,-823.5],[181,-823.3],[184.2,-822.5]]); W([[181,-823.3],[182.5,-827.4],[184.6,-835],[187.2,-842.5]]); W([[185.5,-813.2],[186.9,-817]]); W([[242.2,-802.4],[245.5,-800.8],[246.4,-805],[249.9,-812.2]]); W([[182.5,-827.4],[178.6,-828.8]]); W([[173.4,-830.5],[171.2,-831.3]]); W([[249.4,-803.9],[254.7,-802.1]]); W([[264,-798.8],[266.7,-797.9],[271.6,-796.1]]);
  closed(geo, [[211.5,-818.5],[218.3,-816.1],[220.3,-821.8],[213.6,-824.2]]);
  // square, garden, ruins
  W([[199.6,-658.9],[176.8,-665.8],[179.9,-674.2],[202.1,-666.4]]); closed(geo, [[173.2,-784.6],[172,-781.3],[168.1,-782.6],[169,-786.2]]); closed(geo, [[231.4,-760.9],[227.3,-762.1],[228.5,-765.8],[232.5,-764.4]]); closed(geo, [[184.6,-729.3],[187.8,-728.2],[188.9,-731.2],[185.7,-732.3]]);
  closed(geo, arc(...GARDEN.basin, 0, 6.2832, 24).slice(0, -1)); for (const [x, z] of [[259.7,-1000],[290.2,-989.9],[249.4,-971],[281.4,-959.3]]) closed(geo, arc(x, z, 1.7, 0, 6.2832, 8).slice(0, -1));
  for (const r of [SCHOOL_WALLS, CASA]) closed(geo, r); for (const [x, z] of SCHOOL_PORCH) geo.addPost(x, z, .1); for (const t of SCHOOL_TOWERS) closed(geo, arc(...t, 0, 6.2832, 16).slice(0, -1));
  for (const r of [FILLA, FILLA2]) { const c = r.reduce((s, p) => [s[0]+p[0]/r.length, s[1]+p[1]/r.length], [0, 0]); closed(geo, r.map(p => [c[0]+(p[0]-c[0])*FILLA_IN, c[1]+(p[1]-c[1])*FILLA_IN])); }
  W([[186.2,-1115.8],[186.6,-1113],[188.8,-1109.8],[191.7,-1107.4],[201.2,-1105.4],[208.5,-1103.6],[213,-1116.5],[211.3,-1120.5],[205.8,-1123.2],[208.2,-1132.1],[196.1,-1136.6],[192,-1135.6],[190.7,-1133.4],[188.5,-1127.5],[186.4,-1118.5]], null, true); W([[249.6,-1108.2],[279.2,-1100],[320.7,-1091.2],[407.5,-1072.4],[434,-1066],[444.3,-1065.6]]); closed(geo, [[195,-1119.7],[197.4,-1121.1],[204.6,-1121.3],[207.9,-1112.4],[201.6,-1111],[197.8,-1113.3]]);
  ctx.player && (ctx.player.floor ??= 0); let lx = P.x, lz = P.z;
  let lit = false; const light = () => { lit = true; for (const [x, z, y] of LAMPS) ctx.lights.add({ x, y, z, color: '#ffd9a0', intensity: 1.25, radius: 9, night: true, glow: 0 }); /* absolute height, like the walls and paving it shines on */ };
  return () => { if (!lit && ctx.lights) light(); if (ctx.mode !== 'walk') return; const j = D(P.x-lx, P.z-lz); lx = P.x; lz = P.z; let v = up; if (!inRing(P.x, P.z, ARCADE)) v = P.x > 135 && P.x < 312 && P.z < -640 && P.z > -1108 && geo.height(P.x, P.z) + geo.floor(P.x, P.z) > -11.5; else if (j > 6) v = false; if (v !== up) { up = v; swap(); } };
}
