// The square in front of Bologna Centrale: porphyry paving between the lanes, the raised round bed with the bronze
// wheel of the memorial "La vita che continua", and the things that stand there. Flagpoles and bollards join the street
// furniture (layers/streetlife.js), so they are knocked over like any other; shelters are those of the stops
// (lib/transit-fixed.js).
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial } from '../lib/places-kit.js';
import { SUB } from '../lib/tiles.js';
import { BED, WHEEL, FLAGS, BOLLARDS, LAMPS, SIGNS, BIKES, inSquare, at, local } from '../lib/piazzale-plan.js';
import { things } from '../lib/piazzale-things.js';

const RINGS = [[1, .17], [.9, BED.top]];          // the two white marble steps: [size, height]
const inBed = (u, d, k = 1) => ((u - BED.u) / (BED.ru * k)) ** 2 + ((d - BED.d) / (BED.rd * k)) ** 2 < 1;
const oval = (k, n = 48) => Array.from({ length: n }, (_, i) => at(BED.u + Math.cos(i / n * 6.2832) * BED.ru * k, BED.d + Math.sin(i / n * 6.2832) * BED.rd * k));

// the tall disc lamps join the city's street lamps (they light up and fall like the others). The list is read by cells of
// 250 m, each one a run of neighbours: every new lamp goes right after one of its own cell
function withLamps(list) {
  const out = list.slice(), cell = (x, z) => `${Math.floor(x / 2500)},${Math.floor(z / 2500)}`;
  for (const [u, d] of LAMPS) {
    const [x, z] = at(u, d).map(v => Math.round(v * 10)), key = cell(x, z);
    let j = out.length - 7; while (j >= 0 && cell(out[j + 1], out[j + 2]) !== key) j -= 7;
    out.splice(j < 0 ? out.length : j + 7, 0, 5, x, z, 0, 120, 0, 0);
  }
  return out;
}
// the furniture of the square goes into the tiles before the street layer reads them; the old stand-in bust goes
function furnish(ctx) {
  const add = [...FLAGS.map(([u, d, v]) => ['flagpole', u, d, v]), ...BOLLARDS.map(([u, d]) => ['bollard', u, d, 0])].map(([type, u, d, v]) => { const [x, z] = at(u, d); return { type, x, z, v, i: Math.floor(x / SUB), j: Math.floor(z / SUB) }; });
  const previous = ctx.sift;
  ctx.sift = (name, data) => {
    if (previous) data = previous(name, data);
    if (name === 'lamps' && data) data = { ...data, lamps: withLamps(data.lamps) };
    if (name.startsWith('props/') && data) for (const [key, tile] of Object.entries(data)) {
      if (!key.includes(',') || tile.piazzale) continue; const [i, j] = key.split(',').map(Number), p = tile.p; if (!p) continue; tile.piazzale = true;
      if (p.statue) p.statue = p.statue.filter((_, q) => { const s = q - q % 4; return !inSquare(i * SUB + p.statue[s] / 100, j * SUB + p.statue[s + 1] / 100); });
      for (const a of add) if (a.i === i && a.j === j) (p[a.type] ||= []).push(Math.round((a.x - i * SUB) * 100), Math.round((a.z - j * SUB) * 100), 0, a.v);
    }
    return data;
  };
}

function bed(material) {
  const K = new Kit(false);
  let h0 = 0;
  for (let r = 0; r < RINGS.length; r++) {
    const [k, h] = RINGS[r], out = oval(k), next = oval(RINGS[r + 1]?.[0] ?? .78);
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length], c = next[(i + 1) % out.length], d = next[i];
      K.quad([a[0], h0, a[1]], [b[0], h0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], 22, '#e6e2d8');
      K.quad([a[0], h, a[1]], [b[0], h, b[1]], [c[0], h, c[1]], [d[0], h, d[1]], 22, '#f0ece2');
    }
    h0 = h;
  }
  K.poly(oval(.78).map(([x, z]) => [x, h0, z]), 23, '#56702f');
  const g = K.geometry(); g.deleteAttribute('aAnchor');
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}
// the broken bronze wheel on its block of stone (A. Piazzesi, 1986), in one mesh
function wheel() {
  const parts = [], put = (g, colour, x, y, z, rz = 0) => { g.rotateZ(rz); g.translate(x, y, z); const n = g.toNonIndexed(), c = new THREE.Color(colour), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); parts.push(n); };
  const bronze = '#5a4a32', R = 1.35, Y = .34 + .55 + R;
  put(new THREE.BoxGeometry(2.4, .55, 1), '#b9b0a0', 0, .34 + .275, 0);
  put(new THREE.TorusGeometry(R, .13, 8, 48, 5.25), bronze, 0, Y, 0, 2.05);
  put(new THREE.TorusGeometry(R * .8, .06, 6, 40, 4.7), bronze, 0, Y, 0, 2.3);
  for (let i = 0; i < 10; i++) { const a = 2.05 + i * .56, L = i % 4 === 3 ? R * .6 : R; put(new THREE.CylinderGeometry(.05, .07, L, 6), bronze, -Math.sin(a - Math.PI / 2) * 0 + Math.cos(a) * L / 2, Y + Math.sin(a) * L / 2, 0, a - Math.PI / 2); }
  put(new THREE.CylinderGeometry(.24, .24, .42, 14).rotateX(Math.PI / 2), bronze, 0, Y, 0);
  // the piece that has come away, on the step beside it
  put(new THREE.TorusGeometry(R, .13, 8, 12, .8), bronze, 1.75, .34 - .9, .35, 1.15);
  const g = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'color']) { const a = new Float32Array(parts.reduce((n, p) => n + p.attributes[key].array.length, 0)); let o = 0; for (const p of parts) { a.set(p.attributes[key].array, o); o += p.attributes[key].array.length; } g.setAttribute(key, new THREE.BufferAttribute(a, 3)); }
  const [x, z] = at(WHEEL.u, WHEEL.d), angle = -Math.atan2(.1832, .983); g.rotateY(angle); g.translate(x, 0, z); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .45 })); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}

export async function add(ctx) {
  const { scene, geo, uniforms } = ctx;
  furnish(ctx);
  // road signs and the bicycles left along the island's kerb are the street's own furniture; a sign faces (fu, fd)
  { const facing = (fu, fd) => { const [x, z] = at(fu, fd), [ox, oz] = at(0, 0); return Math.atan2(ox - x, oz - z); }, seeds = ctx.propSeeds ||= [];
    for (const [u, d, v, fu, fd] of SIGNS) { const [x, z] = at(u, d); seeds.push({ type: 'sign', x, z, v, yaw: facing(fu, fd) }); }
    for (const [u, d, k] of BIKES) { const [x, z] = at(u, d); seeds.push({ type: 'bike', x, z, v: k, yaw: facing(.25, 1) }); } }
  things(ctx);
  // ---- paving, under the roads (-8) and over the bare ground of the city (-12); the four corner beds stay grass
  const land = await ctx.json('land').catch(() => []), beds = land.filter(l => !l.w && l.k === 3 && l.p[0].every(([x, z]) => inSquare(x, z))).filter(l => !l.p[0].every(([x, z]) => inBed(...local(x, z), 1.05)));
  const G = new Ground().turn(...at(0, 0), -Math.atan2(.1832, .983)), box = (u0, d0, u1, d1) => [at(u0, d0), at(u1, d0), at(u1, d1), at(u0, d1)];
  G.poly([box(-32, -66, 70, -5.2), ...beds.map(l => l.p[0])], 2, '#8d7470', 7);
  for (const d of [-7.6, -30.2]) for (const u of [-29, 62]) G.strip([at(u, d), at(u + 6, d)], .3, 1, '#b7ab9c');
  // pale bands across the setts before the middle door
  for (let d = -29.6; d < -13.4; d += 1.35) G.strip([at(16.6, d), at(21.8, d)], .55, 1, '#cfc7b8');
  const paveMat = groundMaterial(uniforms);
  const paving = new THREE.Mesh(G.geometry(), paveMat); paving.renderOrder = -9; paving.receiveShadow = true; scene.add(paving); ctx.terrain?.adopt(paving);
  // the middle island again above the city's own slabs (no lane crosses it)
  const I = new Ground(); I.poly([box(2, -59.3, 36.5, -32), ...beds.map(l => l.p[0])], 2, '#8d7470', 4);
  for (const d of [-33.2, -58]) I.strip([at(2.4, d), at(36.1, d)], .35, 1, '#cfc7b8');
  // the yellow word painted on the taxi rank, read by who drives up it
  { const y = '#e3b321', letters = [[[0, 1, 1, 1], [.5, 0, .5, 1]], [[0, 0, .5, 1], [.5, 1, 1, 0], [.2, .4, .8, .4]], [[0, 0, 1, 1], [0, 1, 1, 0]], [[.5, 0, .5, 1]]];
    letters.forEach((l, i) => { for (const [a, b, c, d] of l) I.strip([at(-25.2 + (i + a * .8) * .85, -43 + b * 2.6), at(-25.2 + (i + c * .8) * .85, -43 + d * 2.6)], .16, 1, y); }); }
  const island = new THREE.Mesh(I.geometry(), paveMat); island.renderOrder = -6.6; island.receiveShadow = true; scene.add(island); ctx.terrain?.adopt(island);
  // ---- the raised bed and the memorial
  const group = new THREE.Group(); group.name = 'piazzale'; scene.add(group);
  group.add(bed(placeMaterial(uniforms, {})), wheel());
  { const [x, z] = at(WHEEL.u, WHEEL.d); for (const s of [-1, 0, 1]) geo.addPost?.(x + s * .78, z + s * .146, .55); }
  geo.addSurface?.((x, z) => { const [u, d] = local(x, z); if (!inBed(u, d)) return 0; return inBed(u, d, .9) ? BED.top : .17; });
  ctx.shadowsDirty = true;
}
