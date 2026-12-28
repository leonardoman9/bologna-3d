// Ponte di via Matteotti: the road deck over the station tracks with its piers, abutments and parapets, and the paving on it.
// Plan and heights are in lib/bridge-plan.js; the ramps on both sides are ordinary streets on the ground.
import * as THREE from 'three';
import { Kit, placeMaterial, STONE, METAL, CONCRETE, FENCE, GLASS } from '../lib/places-kit.js';
import { Flat } from './streets.js';
import { BRIDGE, at, deck, lift } from '../lib/bridge-plan.js';
const { W0, W1, S, N, from, to } = BRIDGE, BED = -21.2, THICK = .5, GIRDER = .65, PIERS = [66, 78, 97, 115.2, 135.6, 155];      // piers stand between the tracks
export async function add(ctx) {
  const { geo, scene } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0; if (!geo.height) return;
  geo.roadFloor = (x, z) => lift(x, z, H(x, z));
  const K = new Kit(false); K.at(...at(110)); K.edge(at(0), at(100)); const con = '#a9a196', dark = '#8d867c', sand = '#c9bca6', q = (a, b, c, d, k, cl, o) => K.quad(a, b, c, d, k, cl, o), D = (u, y = 0) => deck(u) + y;
  // ---- the slab: road surface a little below its paving, cornice, edge girders, ribs and underside
  for (let u = from; u < to; u += 4) { const v = Math.min(to, u+4), a = D(u), b = D(v), f = -.035;
    q([u,a+f,W1], [v,b+f,W1], [v,b+f,W0], [u,a+f,W0], CONCRETE, dark);
    for (const [w, s] of [[W1, 1], [W0, -1]]) { const o = w + .22*s, F = (y0, y1, x, c, k = CONCRETE) => s > 0 ? q([u,a+y0,x], [v,b+y0,x], [v,b+y1,x], [u,a+y1,x], k, c) : q([v,b+y0,x], [u,a+y0,x], [u,a+y1,x], [v,b+y1,x], k, c);
      F(-GIRDER, -.28, w, con); F(-.28, .1, o, sand, STONE); if (s > 0) q([u,a-.28,w], [v,b-.28,w], [v,b-.28,o], [u,a-.28,o].slice(), CONCRETE, dark); q(...(s > 0 ? [[u,a+.1,o], [v,b+.1,o], [v,b+.1,w-.3], [u,a+.1,w-.3]] : [[v,b+.1,o], [u,a+.1,o], [u,a+.1,w+.3], [v,b+.1,w+.3]]), STONE, sand); }
    q([v,b-THICK,W1], [u,a-THICK,W1], [u,a-THICK,W0], [v,b-THICK,W0], CONCRETE, '#7d776e');
    for (let w = W0+.2; w < W1; w += 2.94) for (const [x, s] of [[w, -1], [w+.45, 1]]) { const y0 = -GIRDER, y1 = -THICK; s > 0 ? q([u,a+y0,x], [v,b+y0,x], [v,b+y1,x], [u,a+y1,x], CONCRETE, '#918a80') : q([v,b+y0,x], [u,a+y0,x], [u,a+y1,x], [v,b+y1,x], CONCRETE, '#918a80'); if (s > 0) q([v,b+y0,x], [u,a+y0,x], [u,a+y0,w], [v,b+y0,w], CONCRETE, '#857f75'); } }
  // ---- piers: a cross beam on five columns with a low wall against the trains; abutments
  for (const u of PIERS) { const t = D(u, -GIRDER); K.box(u-.75, u+.75, t-.75, t, W0+.1, W1-.1, CONCRETE, con, { bottom: true, back: true }); for (let i = 0; i < 5; i++) { const w = W0+1.6+i*(W1-W0-3.2)/4; K.box(u-.5, u+.5, BED, t-.75, w-.55, w+.55, CONCRETE, con, { back: true }); K.box(u-.62, u+.62, BED, -18.7, w-.67, w+.67, STONE, dark, { back: true }); } K.box(u-.4, u+.4, BED, -19.2, W0+1, W1-1, CONCRETE, dark, { back: true }); }
  K.box(S-3, S, BED-1, D(S, -.3), W0-.6, W1+.6, STONE, '#b0a595', { back: true }); K.box(N, N+3, BED-1, D(N, -.3), W0-.6, W1+.6, STONE, '#b0a595', { back: true });
  // ---- parapets: solid with a coping, lamp pillars, and the high screens where trains run below
  const rail = (w, s, a, b, high = [1e9, 0]) => { const x0 = Math.min(w, w-.32*s), x1 = Math.max(w, w-.32*s); for (let u = a; u < b; u += 4) { const v = Math.min(b, u+4), y0 = Math.max(D(u), -99), y1 = D(v), F = (h0, h1, x, k, c) => { q([u,y0+h0,x], [v,y1+h0,x], [v,y1+h1,x], [u,y0+h1,x], k, c); }, B = (h0, h1, x, k, c) => q([v,y1+h0,x], [u,y0+h0,x], [u,y0+h1,x], [v,y1+h1,x], k, c);
      F(-.35, .92, x1, STONE, sand); B(-.35, .92, x0, STONE, sand); F(.92, 1.04, x1+.05, STONE, '#ded3bf'); B(.92, 1.04, x0-.05, STONE, '#ded3bf'); q([u,y0+1.04,x1+.05], [v,y1+1.04,x1+.05], [v,y1+1.04,x0-.05], [u,y0+1.04,x0-.05], STONE, '#ded3bf');
      if (u >= high[0] && v <= high[1]) { const m = (x0+x1)/2, h = 1.35; q([u,y0+1.04,m], [v,y1+1.04,m], [v,y1+1.04+h,m], [u,y0+1.04+h,m], FENCE, '#4c5a55', { uv: [[0,0],[4,0],[4,h],[0,h]], H: h }); q([v,y1+1.04,m], [u,y0+1.04,m], [u,y0+1.04+h,m], [v,y1+1.04+h,m], FENCE, '#4c5a55', { uv: [[0,0],[4,0],[4,h],[0,h]], H: h }); K.box(u-.04, u+.04, y0+1, y0+1.1+h, m-.04, m+.04, METAL, '#3d4a45', { back: true }); }
      if (Math.round((u-a)/4) % 4 === 0) { K.box(u-.3, u+.3, y0-.35, y0+1.12, x0-.1, x1+.1, STONE, '#d3c7b2', { back: true }); K.box(u-.36, u+.36, y0+1.12, y0+1.24, x0-.16, x1+.16, STONE, '#e2d8c5', { back: true }); } }
    for (let u = a; u < b; u += 6) geo.addWall(at(u, w-.32*s), at(Math.min(b, u+6), w-.32*s)); };
  rail(W0, -1, 6, 208, [72, 160]); rail(W1, 1, 56, 160, [72, 160]);
  // retaining wall of the southern ramp on the station side
  for (let u = 4; u < S; u += 4) { const v = Math.min(S, u+4); q([v,BED,W0-.02], [u,BED,W0-.02], [u,D(u,-.3),W0-.02], [v,D(v,-.3),W0-.02], STONE, '#b0a595'); }
  const g = K.geometry(); g.deleteAttribute('aAnchor'); g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096), 1));      // heights are already real ones
  const M = placeMaterial(ctx.uniforms, { side: THREE.DoubleSide }); const body = new THREE.Mesh(g, M); body.name = 'Ponte Matteotti'; body.renderOrder = -13.5; body.castShadow = body.receiveShadow = true; body.frustumCulled = false; scene.add(body);
  // no collision posts for the piers: they stand under the deck, and everything that moves at these x,z is on top of it
  // ---- paving, as on the ramps: porphyry roadway with the tram in the middle, cycle path on the station side, pavements
  ctx.after ||= []; const lay = () => { const line = (w, a = from, b = to) => { const p = []; for (let u = a; u <= b; u += 3) p.push(at(u, w)); return p; }, band = (F, w0, w1, k, o = 0) => F.ribbon(line((w0+w1)/2), (w1-w0)/2, (w1-w0)/2, k, 0, 1, 3);
    const F = new Flat(), E = new Flat(); band(F, W0+.3, W1-.3, 14); band(E, -13, -10.9, 13); band(E, -10.7, -10.45, 16); band(E, 7.0, 7.25, 16); band(E, -10.45, 7.0, 2); 
    for (const w of [-10.85, -13.02]) band(E, w-.05, w+.05, 16);
    for (let u = from; u < to; u += 6) for (const w of [-7.3]) E.ribbon([at(u, w), at(u+3, w)], .07, .07, 22, 0, 0, 3); for (const w of [-4.6, 2.5]) band(E, w-.06, w+.06, 22);
    for (const [f, o] of [[F, -11], [E, -6.9]]) { const m = f.mesh(ctx.deckMaterial, o); m.frustumCulled = false; scene.add(m); } };
  ctx.layBridge = lay; if (ctx.deckMaterial) lay();
}
