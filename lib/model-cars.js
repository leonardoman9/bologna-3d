import { lampSpots } from './lamp-spots.js';
import { roofDisplacement, refineRoof } from './roof-dent.js';
// Cars drawn from downloaded models (models/cars, see models/CREDITS.txt; made light by tools/build-vehicles.mjs) instead
// of the city's own instanced bodies. A vehicle with `model` set keeps the physics of its type; its looks come from here:
// wheels that turn and steer, head, brake and indicator lamps, dents, doors and lids that open and come off. Each file is
// merged into a handful of meshes, so that a car costs few draw calls.
import * as THREE from 'three';
import { hinge, swingHinge } from './loose-parts.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { lambert } from './mat-cache.js';
import { prewarm } from './prewarm.js';
import { loadSample, bindSample, switchMaterials } from './material-sample.js';
import { finishShader, markFin, kindOf, seamStrips, KIND, FINISH_NOISE, dustOn } from './finish-shader.js';

// Beyond FAR metres a whole, shut car is drawn light and in one go with all the others, of whatever model (one BatchedMesh
// for each kind of material): the body simplified (by meshoptimizer) with the wheels fixed in it. Close up, broken, burning or driven, it is the full model of its own.
// Parked ones go light sooner; past DISTANT a coarser body still (vertices gathered on a grid), for hundreds at a time.
const FAR = 24, PARKED = 15, DISTANT = 55, MANY = 900;
// Preparation runs during boot in short slices; detailed states are pooled per model and built one or two frames at a time
// when a light silhouette has to become the full car (the player's own vehicle is never made to wait).
const SLICE_MS = 3, PROMOTE_MS = 1.5, PROMOTE_MAX = 2, POOL_PER_MODEL = 4, POOL_TOTAL = 96;
function coarse(g, cell, tinted) {      // `tinted`: points of two colours stay two, or a stripe laid on a panel would melt into it
  const p = g.attributes.position, tint = tinted && g.attributes.color, key = new Map(), to = new Int32Array(p.count), first = [];
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) / cell) + ',' + Math.round(p.getY(i) / cell) + ',' + Math.round(p.getZ(i) / cell) + (tint ? ',' + Math.round(tint.getX(i) * 99) + ',' + Math.round(tint.getY(i) * 99) + ',' + Math.round(tint.getZ(i) * 99) : ''); let j = key.get(k); if (j === undefined) { key.set(k, j = first.length); first.push(i); } to[i] = j; }
  const seen = new Set(), idx = [], I = g.index.array;
  for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t+1]], c = to[I[t+2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(k)) { seen.add(k); idx.push(a, b, c); } }
  const q = new THREE.BufferGeometry(); q.setIndex(idx);
  for (const [n, a] of Object.entries(g.attributes)) { const k = a.itemSize, out = new Float32Array(first.length * k); first.forEach((i, j) => { for (let c = 0; c < k; c++) out[j * k + c] = a.array[i * k + c]; }); q.setAttribute(n, new THREE.BufferAttribute(out, k)); }
  q.computeVertexNormals(); return q;
}

// How dirty a vehicle is, from its seed: about half nearly clean, a third lightly dusty, a few very dirty.
export function dirtAmount(seed) { const a = seed * 7.31 % 1; return a < .5 ? a * .2 : a < .85 ? .3 + (a - .5) * .57 : .8 + (a - .85) * 1.33; }
// the average of the road dust of the trial (lib/finish-shader.js) laid on a far shape, so that no tone jumps at the change
function dusty(g, tall) {
  const p = g.attributes.position, c = g.attributes.color; if (!c) return;
  for (let i = 0; i < p.count; i++) { const k = .22 * THREE.MathUtils.smoothstep(-p.getY(i), -.66 * tall, -.2 * tall); if (k > 0) c.setXYZ(i, c.getX(i) + (.21 - c.getX(i)) * k, c.getY(i) + (.18 - c.getY(i)) * k, c.getZ(i) + (.135 - c.getZ(i)) * k); }
}
// the far shapes of a finished model: without the gap strips, and in the truer base tones (p.flat: [vertices, r, g, b] runs)
function noSeams(g) { const fin = g.attributes.aFin, I = g.index.array, keep = []; for (let t = 0; t < I.length; t += 3) if (fin.getW(I[t]) !== KIND.seam) keep.push(I[t], I[t + 1], I[t + 2]); return new THREE.Uint32BufferAttribute(keep, 1); }
function tones(runs, n) { const a = new Float32Array(n * 3); let at = 0; for (const [many, ...rgb] of runs) for (let i = 0; i < many; i++) a.set(rgb, at++ * 3); return new THREE.BufferAttribute(a, 3); }
// Which model stands at a parking place: any already loaded that fits it, the rare ones seldom. r = a number of the place
const SHINE = { base: .08, rim: .65, rough: .08, diffuse: false };      // car paint: how much sky it mirrors, face on and at a grazing angle
export function parkedModel(length, r, ready, two) {
  // `two` = a type that takes only its own kind of model (two wheels, vans); otherwise any car that fits
  const all = Object.keys(MODELS).filter(k => (two ? MODELS[k].type === two : !MODELS[k].two && !WORK.test(MODELS[k].type)) && (MODELS[k].two || MODELS[k].length <= length + .45) && !MODELS[k].fixed);
  return pick(ready && all.some(k => ready.has(k)) ? all.filter(k => ready.has(k)) : all, r) || 'retro-city-car';
}
// one of these models, by how often each is met on the street; r in [0, 1)
export function pick(names, r) {
  let sum = 0; for (const k of names) sum += MODELS[k].weight;
  r *= sum; for (const k of names) if ((r -= MODELS[k].weight) < 0) return k;
  return names[0];
}
export const paintOf = (r, name) => { const M = MODELS[name], list = M?.paints || (WORK.test(M?.type) ? VAN_PAINTS : PAINTS); return list[Math.floor(r * list.length)]; };
function lighter(g, ratio, tolerance, prune = !tolerance) {
  MeshoptSimplifier.useExperimentalFeatures = true;      // 'Prune' (crumbs dropped) in this version of the library
  const at = g.attributes.position.array, index = new Uint32Array(g.index.array), target = Math.max(3, Math.floor(index.length * ratio / 3) * 3);
  const [kept] = index.length > 90 ? MeshoptSimplifier.simplify(index, new Float32Array(at), 3, target, tolerance || .05, prune ? ['Prune'] : []) : [index];
  const map = new Map(), from = [], idx = Array.from(kept, i => { let j = map.get(i); if (j === undefined) { map.set(i, j = from.length); from.push(i); } return j; });
  const q = new THREE.BufferGeometry(); q.setIndex(idx);
  for (const [n, a] of Object.entries(g.attributes)) { const k = a.itemSize, out = new Float32Array(from.length * k); from.forEach((i, j) => { for (let c = 0; c < k; c++) out[j * k + c] = a.array[i * k + c]; }); q.setAttribute(n, new THREE.BufferAttribute(out, k)); }
  return q;
}
// The bodywork of a car made light: welded first, or it opens along every crease, where the file has its points twice; then
// shaded afresh, each point by the faces that are left and lean its way (the old shading on fewer faces came out in dark splinters)
function body(g, ratio) {
  g.computeBoundingBox(); const size = g.boundingBox.max.z - g.boundingBox.min.z;      // the error allowed is a share of the length. On a lorry it is less, or its boards go; on a car more, or crumbs of the inside stay and show through the doors
  const w = lighter(coarse(g, .006, true), ratio, (size > 5.6 ? .08 : .2) / size, true), I = w.index.array, P = w.attributes.position.array, T = I.length / 3, face = new Float32Array(T * 3), round = new Map();
  for (let t = 0; t < T; t++) { const a = I[t*3]*3, b = I[t*3+1]*3, c = I[t*3+2]*3, ux = P[b]-P[a], uy = P[b+1]-P[a+1], uz = P[b+2]-P[a+2], vx = P[c]-P[a], vy = P[c+1]-P[a+1], vz = P[c+2]-P[a+2]; face[t*3] = uy*vz-uz*vy; face[t*3+1] = uz*vx-ux*vz; face[t*3+2] = ux*vy-uy*vx;
    for (let k = 0; k < 3; k++) (round.get(I[t*3+k]) || round.set(I[t*3+k], []).get(I[t*3+k])).push(t); }
  const from = [], nor = [], idx = new Uint32Array(T * 3);
  for (const [v, ts] of round) { const made = [];      // one point for each side of a crease (over 40 degrees)
    for (const t of ts) { const x = face[t*3], y = face[t*3+1], z = face[t*3+2], l = Math.hypot(x, y, z) || 1; let m = made.find(q => (q.x*x + q.y*y + q.z*z) / l > .77 * Math.hypot(q.x, q.y, q.z)); if (!m) { made.push(m = { x: 0, y: 0, z: 0, i: from.length }); from.push(v); nor.push(m); } m.x += x; m.y += y; m.z += z; for (let k = 0; k < 3; k++) if (I[t*3+k] === v) idx[t*3+k] = m.i; } }
  const q = new THREE.BufferGeometry(); q.setIndex(Array.from(idx));
  for (const [n, a] of Object.entries(w.attributes)) { const k = a.itemSize, out = new Float32Array(from.length * k); if (n === 'normal') nor.forEach((m, j) => { const l = Math.hypot(m.x, m.y, m.z) || 1; out[j*3] = m.x/l; out[j*3+1] = m.y/l; out[j*3+2] = m.z/l; }); else from.forEach((i, j) => { for (let c = 0; c < k; c++) out[j*k+c] = a.array[i*k+c]; }); q.setAttribute(n, new THREE.BufferAttribute(out, k)); }
  return q;
}
const WHITE = new THREE.Color(0xf4f4ef), GLASS_FAR = new THREE.Color(0x27313a), PLATE_FAR = new THREE.Color(0xd8d8d4);
const MAT = new THREE.Matrix4(), TURN = new THREE.Quaternion(), ANGLES = new THREE.Euler(), AT = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const ZERO_PANELS = [0, 0, 0, 0], EMPTY_OBJ = {};

// length and width (without the mirrors) in metres, as modelled; `type` = whose physics it borrows; `weight` = how often it
// is met; `fixed` = keeps its own livery and only comes along when asked for (taxi, police)
const car = (label, type, length, width, weight = 1, more) => ({ label, type, length, width, weight, ...more });
export const MODELS = {
  'retro-city-car': car('Citycar rétro', 'mini', 3.59, 1.66, 3, { seams: true }),
  'hot-hatchback': car('Compatta sportiva', 'hatch', 4.22, 1.84, 3, { seams: true }),
  'everyday-hatchback': car('Utilitaria', 'hatch', 3.85, 1.68, 4, { eye: [.06, 0], nav: true, seams: true }),
  'tiny-two-seater': car('Due posti', 'mini', 2.7, 1.56, 3, { nav: true , seams: true }),
  'compact-sedan': car('Berlina compatta', 'saloon', 4.45, 1.7, 4, { nav: true , seams: true }),
  'compact-crossover': car('SUV compatto', 'suv', 4.3, 1.7, 3, { nav: true , seams: true }),
  'nineties-estate': car('Familiare anni ’90', 'estate', 4.54, 1.73, 4),
  'sixties-estate': car('Familiare anni ’60', 'estate', 4.25, 1.55, .6),
  'eighties-estate': car('Familiare americana', 'estate', 4.95, 1.75, .5),
  'woodside-estate': car('Familiare col legno', 'estate', 4.95, 1.75, .3),
  'executive-sedan': car('Berlina di lusso', 'saloon', 5.01, 1.9, 1),
  'sport-sedan': car('Berlina sportiva', 'saloon', 4.81, 1.86, 1.5),
  'electric-fastback': car('Elettrica', 'saloon', 4.6, 1.86, 1.5),
  'luxury-limousine': car('Limousine', 'saloon', 5.48, 1.98, .15),
  'luxury-suv': car('Grande SUV', 'suv', 4.96, 2.0, .6),
  'boxy-off-roader': car('Fuoristrada', 'suv', 4.78, 1.96, 1),
  'muscle-coupe': car('Coupé americana', 'ferraresi', 4.87, 1.9, .5),
  'grand-tourer': car('Gran turismo', 'ferraresi', 4.78, 1.9, .5),
  'rear-engine-sports-coupe': car('Coupé sportiva', 'ferraresi', 4.33, 1.82, .7),
  'mid-engine-supercar': car('Supercar', 'ferraresi', 4.46, 1.94, .15),
  'city-taxi': car('Taxi', 'saloon', 4.81, 1.9, 1, { fixed: true }),
  'police-pursuit-saloon': car('Auto della polizia', 'saloon', 5.05, 1.95, 1, { fixed: true }),
  'luxury-crew-cab-pickup': car('Pick-up', 'suv', 5.72, 2.06, .25),
  'desert-performance-pickup': car('Pick-up fuoristrada', 'suv', 5.72, 2.1, .2),
  'camper-van': car('Camper', 'suv', 5.47, 2.2, .3),
  'modern-luxury-convertible': car('Cabriolet', 'saloon', 5.03, 1.9, .3),
  'modern-sports-roadster': car('Spider', 'ferraresi', 4.34, 1.86, .5, { eye: [0, -.16] }),
  'sixties-gt-convertible': car('Cabrio anni ’60', 'hatch', 4.68, 1.68, .25, { dash: .2 }),
  'fifties-sports-roadster': car('Roadster anni ’50', 'hatch', 4.4, 1.72, .25, { dash: .2 }),
  'grand-fin-convertible': car('Cabrio con le pinne', 'saloon', 5.93, 2.06, .1, { dash: .2 }),
  'seventies-luxury-convertible': car('Cabrio anni ’70', 'saloon', 6.08, 2.1, .1, { dash: .2 }),
  'electric-grand-roadster': car('Spider elettrica', 'ferraresi', 4.7, 1.84, .2),
  'steel-blue-fastback': car('Coupé fastback', 'hatch', 4.56, 2.0, .6),
  'champagne-grand-coupe': car('Grande coupé', 'saloon', 4.94, 2.04, .4),
  'forest-shooting-brake': car('Coupé familiare', 'hatch', 4.57, 2.04, .9, { seams: true }),
  'teal-street-tuner': car('Coupé ribassata', 'hatch', 4.33, 2.04, .6),
  'white-folded-coupe': car('Coupé anni ’80', 'hatch', 4.53, 2.04, .5),
  'silver-electric-coupe': car('Coupé elettrica', 'hatch', 4.55, 2.06, .6),
  'scarlet-long-nose': car('Coupé a muso lungo', 'ferraresi', 4.45, 2.0, .4),
  'green-modern-classic': car('Supercar rétro', 'ferraresi', 3.92, 1.9, .1),
  'orange-track-special': car('Sportiva da pista', 'ferraresi', 4.76, 1.92, .08, { dash: .2 }),
  'pearl-electric-supercar': car('Supercar elettrica', 'ferraresi', 4.42, 2.02, .08, { dash: .2, eye: [-.03, -.15] }),
  'scarlet-v8-spider': car('Supercar spider', 'ferraresi', 4.57, 1.86, .12),
  'azure-v12-grand-spider': car('Gran turismo spider', 'ferraresi', 4.65, 1.84, .15),
  'bronze-grand-cabriolet': car('Gran cabriolet', 'ferraresi', 4.66, 1.84, .15),
  // vans (5 in all), delivery vans (.9) and lorries (2.1) share the weight of their kind: a new one takes from the others, so that
  // the city does not fill with them
  'panel-van': car('Furgone', 'van', 5.67, 2.06, 1.2, { eye: [-.07, -.05] }),
  'city-van': car('Furgoncino', 'van', 4.32, 1.86, 1.2),
  'electric-van': car('Furgone elettrico', 'van', 5.36, 2.06, .6, { eye: [-.07, -.05] }),
  'high-roof-van': car('Furgone a tetto alto', 'van', 6.87, 2.1, .35, { eye: [-.07, -.05] }),
  'kei-truck': car('Camioncino', 'van', 3.35, 1.48, .3, { eye: [-.06, 0] }),
  'crew-van': car('Furgone doppia cabina', 'van', 5.21, 2.0, .3, { eye: [-.07, -.05] }),
  'passenger-van': car('Pulmino', 'van', 5.97, 2.06, .3, { eye: [-.07, -.05] }),
  'luton-van': car('Furgone dei traslochi', 'van', 6.68, 2.2, .25, { eye: [-.07, -.05] }),
  'refrigerated-van': car('Furgone frigo', 'van', 5.97, 2.06, .2, { eye: [-.07, -.05], paints: ['#e8e8e4'] }),
  'tradesman-van': car('Furgone dell’artigiano', 'van', 5.86, 2.06, .2, { eye: [-.07, -.05] }),
  'motorhome': car('Autocaravan', 'van', 7.31, 2.32, .05, { eye: [-.07, -.05], paints: ['#e8e8e4'] }),
  'retro-camper': car('Camper d’epoca', 'van', 4.72, 1.89, .05, { paints: ['#1f7f78', '#1f7f78', '#d8641e', '#7fa07a', '#a83a2a', '#5d86a8'] }),
  'postal-van': car('Furgone postale', 'van', 4.67, 1.86, .3, { paints: ['#e3b514'] }),
  'electric-delivery-microvan': car('Furgoncino delle consegne', 'van', 4.36, 1.86, .25),
  'step-van': car('Furgone delle consegne', 'van', 6.52, 2.3, .2),
  'walk-in-parcel-van': car('Furgone dei pacchi', 'van', 7.12, 2.27, .15),
  'box-delivery-truck': car('Camion delle consegne', 'lorry', 6.65, 2.4, .6, { eye: [-.12, -.2] }),
  'curtainside-truck': car('Camion telonato', 'lorry', 8.53, 2.6, .3, { eye: [-.12, -.2] }),
  'refrigerated-truck': car('Camion frigo', 'lorry', 9.13, 2.6, .25, { eye: [-.12, -.2], paints: ['#e8e8e4'] }),
  'garbage-truck': car('Camion dei rifiuti', 'lorry', 9.15, 2.6, .25, { eye: [-.12, -.2], paints: ['#5b9a2f', '#2f7d46', '#e8e8e4'] }),
  'tipper-dump-truck': car('Camion ribaltabile', 'lorry', 8.08, 2.6, .2, { eye: [-.12, -.2] }),
  'flatbed-truck': car('Camion cassonato', 'lorry', 8.88, 2.6, .2, { eye: [-.12, -.2] }),
  'tanker-truck': car('Autocisterna', 'lorry', 8.76, 2.6, .1, { eye: [-.12, -.2] }),
  'recovery-truck': car('Carro attrezzi', 'lorry', 8.05, 2.6, .08, { eye: [-.12, -.2] }),
  'crane-truck': car('Camion con gru', 'lorry', 8.89, 2.6, .06, { eye: [-.12, -.2] }),
  'tractor-unit': car('Motrice', 'lorry', 5.98, 2.6, .04, { eye: [-.12, -.2] }),
  'logging-truck': car('Camion del legname', 'lorry', 9.0, 2.6, .01),
  'long-nose-truck': car('Motrice a muso lungo', 'lorry', 7.75, 2.6, .01),
};
// two wheels: `lean` = how far the rider bends forward (radians), `foot` = [height, z] of the feet where there are no pedals
const two = (label, type, length, width, lean, weight = 1, more) => ({ label, type, length, width, weight, two: true, lean, ...more });
Object.assign(MODELS, {
  'scooter': two('Scooter classico', 'scooter', 1.9, .7, .1, 3, { foot: [.42, -.14] }),
  'city-scooter': two('Scooter da città', 'scooter', 2.06, .7, .1, 2, { foot: [.42, -.14] }),
  'moped': two('Motorino a pedali', 'scooter', 1.78, .7, .16, 1, { foot: [.36, -.02] }),
  'food-delivery-scooter': two('Scooter delle consegne', 'scooter', 1.93, .72, .1, .3, { foot: [.42, -.14] }),
  'postal-delivery-moped': two('Motorino del postino', 'scooter', 1.82, .72, .16, .3, { foot: [.36, -.02] }),
  'street-motorcycle': two('Moto stradale', 'moto', 2.05, .8, .34, 2, { foot: [.42, .14] }),
  'sport-motorcycle': two('Moto sportiva', 'moto', 2.02, .76, .6, 1, { foot: [.46, .28], seams: true }),
  'cruiser-motorcycle': two('Moto custom', 'moto', 2.42, .86, -.04, .5, { foot: [.36, -.3] }),
  'cafe-racer': two('Café racer', 'moto', 2.08, .8, .5, .7, { foot: [.44, .24] }),
  'vintage-motorcycle': two('Moto d’epoca', 'moto', 2.14, .8, .22, .5, { foot: [.4, -.02] }),
  'adventure-motorcycle': two('Moto enduro da viaggio', 'moto', 2.25, .86, .16, 1, { foot: [.48, .1] }),
  'porteur-front-rack-bike': two('Bici da città', 'bike', 1.82, .6, .24, 3),
  'city-bike': two('Bici olandese', 'bike', 1.87, .6, .1, 2.5),
  'mountain-bike': two('Mountain bike', 'bike', 1.9, .66, .42, 2),
  'road-bike': two('Bici da corsa', 'bike', 1.66, .48, .7, 1.2),
  'cruiser-bike': two('Bici vintage', 'bike', 1.83, .66, .12, 1),
  'fixie-bike': two('Bici a scatto fisso', 'bike', 1.64, .46, .5, 1),
  // the delivery riders share one quota with their scooter and with the cargo bikes
  'courier-e-bike': two('E-bike del corriere', 'bike', 1.88, .64, .1, .3, { electric: true }),
  'food-delivery-e-bike': two('E-bike delle consegne', 'bike', 2.05, .74, .06, .4, { electric: true }),
  'electric-cargo-trike': two('Triciclo delle consegne', 'cargo', 2.3, .89, .1, .3, { foot: [.4, -.28], grips: /^Caster/, upright: true, electric: true }),
  'cargo-bike': two('Cargo bike', 'cargo', 2.5, .64, .14, 1.8),
  'family-box-bike-with-canopy': two('Cargo bike per bambini', 'cargo', 2.53, .64, .14, 1),
  'rental-e-scooter': two('Monopattino', 'kick', 1.25, .56, .06, 2, { foot: [.25, .05] }),
  'off-road-e-scooter': two('Monopattino fuoristrada', 'kick', 1.32, .62, .08, 1, { foot: [.27, .05] }),
});
for (const k in MODELS) if (MODELS[k].paints) MODELS[k].paints = MODELS[k].paints.map(c => new THREE.Color(c));
for (const k in MODELS) MODELS[k].file = `models/${MODELS[k].two ? 'bikes' : 'cars'}/${k}.glb`;
// materials that light up, by the name they have in the files
const LAMPS = { Lamp_LED: 'head', LED: 'head', Projector: 'head', Bulb: 'head', Lamp_Red: 'tail', LED_Red: 'tail', Lamp_Amber: 'amber' };
const GLOW = { head: 0xfff1d6, tail: 0xff2a1a, amber: 0xff9a18 };

// the colours the same model can be found in: the common ones several times over, as on the street
const WORK = /^(van|lorry)$/;
// vans and trucks: mostly white
const VAN_PAINTS = ['#e8e8e4', '#e8e8e4', '#e8e8e4', '#e8e8e4', '#e8e8e4', '#8f9498', '#4a4f55', '#1f3f7a', '#a81e1e', '#2f5d46', '#d8641e'].map(c => new THREE.Color(c));
const PAINTS = ['#e8e8e4', '#e8e8e4', '#e8e8e4', '#8f9498', '#8f9498', '#8f9498', '#4a4f55', '#4a4f55', '#14161a', '#14161a', '#1f3f7a', '#1f3f7a', '#a81e1e', '#a81e1e', '#2f5d46', '#6b2130', '#d9a520', '#d8641e', '#3f7f86', '#a9d6c4', '#cbbd9a'].map(c => new THREE.Color(c));

// Broken safety glass: pale lines between irregular cells, drawn from where each point is on the car. No pixel is thrown away
export function crackedGlass() {
  const m = new THREE.MeshLambertMaterial({ color: 0x8fa6ad, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nfloat hn(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace('#include <opaque_fragment>', `{ vec2 q = vec2(vSpot.x + vSpot.z * .4, vSpot.y + vSpot.z * .3) * 14.; vec2 c = floor(q), f = fract(q); float d1 = 9., d2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), p = o + vec2(hn(c + o), hn(c + o + 7.3)) - f; float d = dot(p, p); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  float edge = 1. - smoothstep(.02, .09, sqrt(d2) - sqrt(d1)); outgoingLight = mix(outgoingLight, vec3(.82, .88, .9), edge); diffuseColor.a = max(diffuseColor.a, edge * .8); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'car-crack'; return m;
}

// The files have the body in one piece: the two front doors are cut out of it here, along straight lines, so that they can
// swing. Returns [what stays, left door, right door], with null for a part this piece has nothing of.
// `regions` = [{ pick(x, y, z): the triangles it may take, planes: [[axis, limit, sign]], keys: which pieces }]
function cutParts(g, regions, glass) {
  const names = Object.keys(g.attributes), data = names.map(n => Array.from(g.attributes[n].array)), size = names.map(n => g.attributes[n].itemSize);
  const P = data[names.indexOf('position')], index = g.index.array, out = [[], ...regions.map(() => [])];
  const at = (i, k) => P[i * 3 + k];
  const mix = (a, b, t) => { const i = P.length / 3; data.forEach((d, n) => { for (let k = 0; k < size[n]; k++) d.push(d[a * size[n] + k] + (d[b * size[n] + k] - d[a * size[n] + k]) * t); }); return i; };
  const fan = (to, poly) => { for (let i = 2; i < poly.length; i++) to.push(poly[0], poly[i - 1], poly[i]); };
  for (let t = 0; t < index.length; t += 3) {
    let poly = [index[t], index[t + 1], index[t + 2]];
    const c = [0, 1, 2].map(k => (at(poly[0], k) + at(poly[1], k) + at(poly[2], k)) / 3), r = regions.findIndex(q => (glass || !q.glass) && q.pick(...c));
    if (r < 0) { fan(out[0], poly); continue; }
    for (const [axis, limit, sign] of regions[r].planes) {
      const inside = [], outside = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = (at(a, axis) - limit) * sign, db = (at(b, axis) - limit) * sign;
        (da >= 0 ? inside : outside).push(a);
        if (da >= 0 !== db >= 0) { const m = mix(a, b, da / (da - db)); inside.push(m); outside.push(m); }
      }
      fan(out[0], outside); poly = inside; if (poly.length < 3) break;
    }
    if (poly.length > 2) fan(out[r + 1], poly);
  }
  return out.map(tris => {
    if (!tris.length) return null;
    const map = new Map(), keep = [], idx = tris.map(i => { let j = map.get(i); if (j === undefined) { map.set(i, j = keep.length); keep.push(i); } return j; });
    const part = new THREE.BufferGeometry(); part.setIndex(idx);
    names.forEach((n, m) => { const a = new Float32Array(keep.length * size[m]); keep.forEach((i, j) => { for (let k = 0; k < size[m]; k++) a[j * size[m] + k] = data[m][i * size[m] + k]; }); part.setAttribute(n, new THREE.BufferAttribute(a, size[m])); });
    return part;
  });
}

const PART = { Door_FL: 'doorL', Door_L: 'doorL', Door_FR: 'doorR', Door_R: 'doorR', Door_RL: 'doorRL', Door_RR: 'doorRR', Bonnet: 'hood', Boot: 'boot',
  Rear_Door_L: 'rearL', Rear_Door_R: 'rearR', Door_Left: 'rearL', Door_Right: 'rearR', Sliding_Door: 'slide', Roller_Door: 'roller', Tail_Lift: 'lift', Tailgate: 'tailgate' };
// a model is made ready a piece per frame, so that the game does not stutter while they come in
const breathe = () => new Promise(r => setTimeout(r, 0));
// quantised attributes of the compressed files, back to plain numbers
const plain = a => { const out = new Float32Array(a.count * a.itemSize); for (let i = 0, j = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[j++] = a.getComponent(i, k); return new THREE.BufferAttribute(out, a.itemSize); };

// the separate screens of one mesh (instruments, middle of the dashboard, back seats), each as a box
function pieces(o, move) {
  const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, m = new THREE.Matrix4().multiplyMatrices(move, o.matrixWorld), v = new THREE.Vector3(); let out = [];
  for (let t = 0; t < n; t += 3) {
    let b = new THREE.Box3(); for (let k = 0; k < 3; k++) b.expandByPoint(v.fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(m));
    b.expandByScalar(.002); out = out.filter(q => !q.intersectsBox(b) || (b.union(q), false)); out.push(b);
  }
  return out;
}

// Where the live dials and the navigator go. The driver sees the cabin as it was built (nothing is bent out of the way), so the
// dials stand on the crest of the dashboard, just over the rim of the steering wheel as seen from the seat, never behind its
// spokes; the navigator is the car's own screen, or stands on the dashboard in the middle. Each panel is { x, y, z, w, h, deep }:
// its middle, its size and how thick its housing is.
function dashPanels(intact, cab, hub, rim) {
  const [ex, ey, ez] = cab.eye, tris = [];
  for (const p of intact) if (!p.key.startsWith('glass') && p.key !== 'paint') {
    const P = p.g.attributes.position, I = p.g.index.array;
    for (let t = 0; t < I.length; t += 3) { const q = []; let z = 0; for (let k = 0; k < 3; k++) { const i = I[t + k]; q.push(P.getX(i), P.getY(i), P.getZ(i)); z += P.getZ(i) / 3; } if (z < hub.z + .3 && z > hub.z - .95) tris.push(q); }
  }
  // highest surface under the eyes at (x, z)
  const top = (x, z) => {
    let best = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
      const y = u * ay + v * by + (1 - u - v) * cy; if (y > best && y < ey - .1) best = y;
    }
    return best;
  };
  const rimTop = rim.max.y, rimZ = hub.z, over = z => ey - (ey - rimTop) / (ez - rimZ) * (ez - z);      // the line of sight that grazes the rim
  // is anything of the cabin between the eyes and this point
  const hidden = (x, y, z) => {
    const dx = x - ex, dy = y - ey, dz = z - ez;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) {
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue;
      const tx = ex - ax, ty = ey - ay, tz = ez - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
      const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, w = (dx * qx + dy * qy + dz * qz) / det; if (w < 0 || u + w > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > .2 && t < .995) return true;
    }
    return false;
  };
  // where the dashboard stands highest in the driver's picture, for something w wide at x: no further than a dashboard is
  // deep, or it would be the frame of the windscreen, or the bonnet
  const crest = (x, w) => {
    let best = { y: -Infinity, z: hub.z - .25 }, a = -Infinity;
    for (let z = hub.z - .1; z > hub.z - .37; z -= .03) { const y = Math.max(top(x - w * .4, z), top(x, z), top(x + w * .4, z)); if (y === -Infinity) continue; const k = (y - ey) / (ez - z); if (k > a + .004) { a = k; best = { y, z }; } }
    return best;
  };
  const stand = (x, w, h, behind) => {
    const c = behind && cab.dash ? { y: -Infinity, z: hub.z - cab.dash } : crest(x, w), most = z => ey - .17 * (ez - z) - h, k = most(c.z), low = Math.min(k, Math.max(c.y - .006, behind ? over(c.z) + .008 : -Infinity)); let y = (low === -Infinity ? over(c.z) : low) + h / 2, z = c.z + .012;
    // hidden behind a hood or a brow: nearer to the driver along the same line of sight, until all of it shows
    for (let i = 0; i < 9 && [[-.45, -.35], [.45, -.35], [0, 0], [-.45, .4], [.45, .4]].some(([a, b]) => hidden(x + a * w, y + b * h, z)); i++) { const f = (ez - z - .03) / (ez - z); y = ey + (y - ey) * f; z += .03; }
    return { x, y, z, w, h, deep: .035 };
  };
  const mid = b => b.getCenter(new THREE.Vector3()), size = b => b.getSize(new THREE.Vector3()), front = cab.screens.filter(b => { const z = mid(b).z; return z < hub.z + .15 && z > hub.z - .8; });
  const centre = front.find(b => { const s = size(b); return Math.abs(mid(b).x - hub.x) > .17 && Math.abs(mid(b).x) < .2 && s.x > .1 && s.y > .05; });
  // the car's own instrument panel when the wheel leaves it in view (most cars); otherwise (vans, lorries) one that stands above
  const own = front.find(b => { const c = mid(b), s = size(b), l = over(c.z); return Math.abs(c.x - hub.x) < .12 && s.x > .15 && b.max.y - Math.max(b.min.y, l) > s.y * .55; });
  const dials = own ? { x: mid(own).x, y: mid(own).y, z: own.max.z + .008, w: size(own).x, h: size(own).y, deep: .02 } : stand(hub.x, .22, .088, true);
  const nav = centre ? { x: mid(centre).x, y: mid(centre).y, z: centre.max.z + .009, w: size(centre).x, h: size(centre).y, deep: Math.min(.07, size(centre).z + .03) } : cab.nav ? stand(0, .17, .1, false) : null;
  return { dials, nav };
}

// what is left after a fire: everything sooty black, the panes gone
const CHAR = new THREE.MeshLambertMaterial({ color: 0x17120f, side: THREE.DoubleSide });

// Models whose mirrors have no glass of their own: it is the flat face turned backwards, on what sticks out beside the
// windscreen, and on the one that hangs in the middle of it.
function findMirrors(lists, hub, H) {
  let W = 0; for (const l of lists) for (const [key, g] of l) if (!key.startsWith('glass')) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) < H * .36) W = Math.max(W, Math.abs(a.getX(i))); }
  // the glass the model may already have, outside and in the middle
  let outside = false, middle = false; for (const l of lists) for (const [key, g] of l) if (key === 'mirror') { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { if (Math.abs(q.getX(i)) > W * .8) outside = true; else if (Math.abs(q.getX(i)) < .16) middle = true; } }
  if (outside && middle) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (const l of lists) for (const item of [...l]) {
    const [key, g, m] = item; if (key.startsWith('glass') || key === 'mirror' || key === 'plate' || key === 'head' || key === 'tail') continue; const P = g.attributes.position, I = g.index.array, keep = [], out = [];
    for (let t = 0; t < I.length; t += 3) {
      a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]); const x = Math.abs(a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3; n.subVectors(b, a).cross(c.sub(a)); const back = n.z / (n.length() || 1);
      const outer = !outside && x > W + .02 && y > H * .45 && z > hub.z - .95 && z < hub.z + .1, inner = !middle && x < .16 && y > H * .72 && y < H * .93 && z > hub.z - .5 && z < hub.z + .25;
      (back > (outer ? .78 : .85) && (outer || inner) ? out : keep).push(I[t], I[t + 1], I[t + 2]);
    }
    if (!out.length) continue; const q = g.clone(); g.setIndex(keep); q.setIndex(out);
    if (!q.attributes.color || key === 'paint') { q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(.5), 3)); if (q.attributes.color0) q.setAttribute('color0', q.attributes.color.clone()); } q.deleteAttribute('uv');
    l.push(['mirror', q, m]);
  }
}
// What a mirror shows is made up: sky, a row of houses and the street behind, that shift as one moves. No second picture.
function looking(m) {
  m.userData.mirror = true; m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNightM;').replace('#include <opaque_fragment>', `
{ vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
  float up = ray.y * 2.2 + .5, side = atan(ray.x, ray.z) * 6., lot = floor(side), h = .16 + .16 * fract(sin(lot * 12.9898) * 43758.5453), day = 1. - uNightM * .93, f = fract(side * 3.), storey = fract(up * 17.);
  vec3 house = mix(vec3(.30, .10, .05), vec3(.40, .24, .10), fract(sin(lot * 78.233) * 1375.3)); house *= (f > .3 && f < .62 && storey > .35 && storey < .8 && up > .05) ? .45 : 1.;
  vec3 seen = up > h ? mix(vec3(.50, .62, .74), vec3(.20, .38, .64), clamp((up - h) * 1.6, 0., 1.)) : up > 0. ? house : mix(vec3(.17, .155, .14), vec3(.09, .085, .08), clamp(-up * 2., 0., 1.));
  outgoingLight = seen * day * .8 + vec3(.012, .014, .02); }
#include <opaque_fragment>`);
    sh.uniforms.uNightM = NIGHT;
  }; m.customProgramCacheKey = () => 'car mirror'; return m;
}
// The triangles close to a line along the car at x, from z0 to z1, and the heights at which a vertical at (x, z) meets them
function around(parts, x, z0, z1) {
  const out = [];
  for (const p of parts) { if (p.key.startsWith('glass')) continue; const P = p.g.attributes.position, I = p.g.index.array;
    for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], x1 = P.getX(a), x2 = P.getX(b), x3 = P.getX(c), z1_ = P.getZ(a), z2 = P.getZ(b), z3 = P.getZ(c);
      if (Math.min(x1, x2, x3) > x || Math.max(x1, x2, x3) < x || Math.min(z1_, z2, z3) > z1 || Math.max(z1_, z2, z3) < z0) continue; out.push([x1, P.getY(a), z1_, x2, P.getY(b), z2, x3, P.getY(c), z3]); } }
  return out;
}
function heights(tris, x, z) {
  const out = [];
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) { const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u >= 0 && w >= 0 && u + w <= 1) out.push(u * ay + w * by + (1 - u - w) * cy); }
  return out;
}
// Vans and lorries come with the cushion half a metre under the driver's eyes, where nobody fits: their legs would be inside
// it. The front row is let down to 72 cm: above the cushion it moves as a whole, below it gets shorter, down to the floor.
function lowerSeats(seats, rim, hub, glass, [up, back]) {
  const z = hub.z + .6 + back; let eye = rim.max.y + .36 + up; if (glass.max.y > rim.max.y + .3) eye = Math.min(eye, glass.max.y - .11);
  const tris = around(seats.map(g => ({ key: '', g })), hub.x, z - .4, z), at = [.1, .18, .26].map(d => Math.max(-9, ...heights(tris, hub.x, z - d).filter(y => y < eye - .15))).sort((a, b) => a - b)[1], drop = at - (eye - .72);
  if (!(at > 0) || drop < .03) return;
  let foot = 9; const row = p => p.z < z + .55 && p.z > hub.z - .3, p = new THREE.Vector3();
  for (const g of seats) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (row(p.fromBufferAttribute(P, i))) foot = Math.min(foot, p.y); }
  const low = Math.min(foot, at - drop - .1), k = (at - drop - low) / Math.max(.02, at - foot);
  for (const g of seats) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (row(p.fromBufferAttribute(P, i))) P.setY(i, p.y >= at ? p.y - drop : low + (p.y - foot) * k); }
}

// From the driver's seat the model's own interior is what one sees. It gets little light under the roof (Lambert, no
// bounces), so for the driven car the trim also gives back part of its own colour, less at night, and the glass is clearer.
// Nothing is moved: the eyes are where a driver's are, and what they see is the car as it is outside.
const NIGHT = { value: 0 };
const CABIN = { value: new THREE.Vector2(1.2, .034) };
function seenFromInside(m) {
  if (m.userData.mirror) return m;
  const c = m.clone(), lit = c.vertexColors && !c.transparent; c.envMap = null;      // no sky mirrored inside the cabin
  if (c.transparent) c.opacity = Math.min(c.opacity, .1);
  c.onBeforeCompile = sh => {
    sh.uniforms.uCabin = CABIN;
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uCabin;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uCabin.x + uCabin.y;');
  };
  c.customProgramCacheKey = () => lit ? 'cabin-lit' : 'cabin';
  return c;
}


export class ModelCars {
  constructor(ctx) {
    ctx.carModels = this; ctx.materiali = on => switchMaterials(ctx.scene, on); ctx.materialiRumore = m => FINISH_NOISE.value = m || 1e4;      // for photographs and measures
    this.ctx = ctx; this.scene = ctx.scene; this.files = {}; this.data = {}; this.far = {}; this.distant = {}; this.rides = {}; this.batches = {}; this.ready = new Set(); this.shown = new Map(); this.list = []; this.frame = 0; this.now = 0; this.dt = .016;
    this.pool = {}; this.poolCount = 0; this.queue = []; this.queued = new Set(); this.preloaded = false;
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // Every model is fetched and prepared one after the other, the commonest first, with short yields between the heavy
    // steps: the whole boot waits for them through ctx.defer/trackBoot, so no model is ever loaded during play.
    const run = this.runPreload();
    if (typeof ctx.trackBoot === 'function') { try { ctx.trackBoot(run); } catch {} }
    run.catch(e => console.warn('car preload', e?.message || e));
  }
  // One slice of preparation: ctx.defer (when the boot offers it) keeps it counted in the boot's pending work; otherwise
  // fall back to a plain task so the game never blocks on a single model.
  tick(fn) {
    const ctx = this.ctx;
    if (typeof ctx.defer === 'function') { try { return Promise.resolve(ctx.defer(SLICE_MS, fn)); } catch (e) { return Promise.reject(e); } }
    return new Promise((resolve, reject) => setTimeout(() => Promise.resolve().then(fn).then(resolve, reject), 0));
  }
  slice() { return performance.now() + SLICE_MS; }
  async yieldOver(deadline) {
    if (performance.now() < deadline) return deadline;
    await breathe();
    return this.slice();
  }
  async runPreload() {
    const names = Object.keys(MODELS).sort((a, b) => MODELS[b].weight - MODELS[a].weight);
    for (const n of names) {
      await this.tick(async () => {
        try { await this.load(n); } catch (e) { console.warn('car model', n, e?.message || e); delete this.files[n]; delete this.data[n]; this.ready.delete(n); }
      });
    }
    await this.tick(() => this.fillPool());
    await this.tick(() => this.warm());
    this.preloaded = true;
  }
  load(name) {
    return this.files[name] ||= this.loader.loadAsync(MODELS[name].file).then(async g => {
      await MeshoptSimplifier.ready; bindSample(g, name, await loadSample(name)); await breathe();
      const f = this.prepare(g.scene, MODELS[name]); f.lamps = lampSpots(f, MODELS[name].width);
      await breathe();
      await this.crowd(name, f);
      if (f.ride) this.rides[name] = f.ride;
      this.data[name] = f;
      this.ready.add(name);
      return f;
    });
  }
  // Shader programs (BatchedMesh and detailed cars, including the driver's cabin) are compiled, and their pipelines
  // warmed with invisible stand-ins, before the boot finishes.
  async warm() {
    const ctx = this.ctx, renderer = ctx.renderer;
    if (renderer?.compileAsync && ctx.camera && ctx.scene) {
      for (const k in this.batches) { try { await renderer.compileAsync(this.batches[k].mesh, ctx.camera, ctx.scene); } catch {} }
    }
    const kit = new THREE.Group(), cabins = [], seen = new Set(), seenCabin = new Set();
    const sig = m => { let key = ''; try { key = m.customProgramCacheKey?.() || ''; } catch {} return `${m.type}|${m.vertexColors ? 1 : 0}|${m.map ? 1 : 0}|${m.transparent ? 1 : 0}|${m.side}|${m.depthWrite ? 1 : 0}|${m.envMap ? 1 : 0}|${key}`; };
    const cabinSig = m => `${m.type}|${m.vertexColors ? 1 : 0}|${m.map ? 1 : 0}|${m.transparent ? 1 : 0}|${m.side}|${m.depthWrite ? 1 : 0}|${m.vertexColors && !m.transparent ? 'cabin-lit' : 'cabin'}`;
    const add = (g, m, cast) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = !!cast; kit.add(mesh); return mesh; };
    let sample = null;
    // The kit is copied from the pooled states themselves, so it has exactly the materials and clones a car will draw with.
    for (const name in this.pool) for (const s of this.pool[name]) {
      const f = s.f, meshes = [];
      s.group.traverse(o => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) {
        const m = o.material;
        if (!sample) sample = o.geometry;
        const k = sig(m);
        if (!seen.has(k)) { seen.add(k); add(o.geometry, m, o.castShadow); }
        if (f && !f.two && f.cab) {
          const ck = cabinSig(m);
          if (!seenCabin.has(ck)) { seenCabin.add(ck); const c = seenFromInside(m); cabins.push(c); add(o.geometry, c, o.castShadow); }
        }
      }
    }
    if (sample) add(sample, CHAR, false);
    if (renderer && kit.children.length && typeof requestAnimationFrame === 'function') {
      try { await prewarm(ctx, kit, { tiny: true }); } catch {}
    }
    // Keep the cabin material clones alive: disposing them releases their compiled programs, which the first
    // insideNode() call would then rebuild in the middle of a frame.
    if (cabins.length) { this._warmCabins ||= []; for (const c of cabins) this._warmCabins.push(c); }
  }
  // One pooled detailed state for every model: the first cars that come close find their meshes, groups and materials
  // already built instead of paying for them as the radius is crossed.
  async fillPool() {
    let deadline = this.slice();
    const names = Object.keys(this.data).sort((a, b) => MODELS[b].weight - MODELS[a].weight);
    const one = async (name, want) => {
      while ((this.pool[name]?.length || 0) < want && this.poolCount < POOL_TOTAL) {
        deadline = await this.yieldOver(deadline);
        const s = this.makeState(name);
        if (!s) return;
        if (!this.poolPut(name, s)) { this.disposeState(s); return; }
      }
    };
    for (const name of names) await one(name, 1);      // first one state for every model
    for (const name of names) if (MODELS[name].weight >= 1) await one(name, 2);      // then a second for the commonest
  }
  // One BatchedMesh for each kind of material holds the light bodies of every model: a draw call each, however many cars
  batch(key, sample) {
    let b = this.batches[key]; if (b) return b;
    const m = new THREE.MeshLambertMaterial(key === 'paint' ? { color: 0xffffff } : { vertexColors: true });
    if (GLOW[key]) { m.emissive.setHex(GLOW[key]); m.emissiveIntensity = 0; }
    if (key === 'paint') this.ctx.reflect?.(m, { base: .07, rim: .6, rough: .12, diffuse: false });
    const mesh = new THREE.BatchedMesh(MANY, 40000, 120000, m); mesh.frustumCulled = false; mesh.perObjectFrustumCulled = false; mesh.sortObjects = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); this.scene.add(mesh);
    return this.batches[key] = { key, mesh, ids: [], n: 0, used: 0, verts: 0, index: 0, maxV: 40000, maxI: 120000, sample };
  }
  // Make room in a BatchedMesh for more geometry, once for everything a model needs (never while the game runs).
  ensure(b, V, I) {
    if (b.verts + V <= b.maxV && b.index + I <= b.maxI) return;
    while (b.verts + V > b.maxV || b.index + I > b.maxI) { b.maxV *= 2; b.maxI *= 2; }
    b.mesh.setGeometrySize(b.maxV, b.maxI);
  }
  shape(key, g) {
    const b = this.batch(key, g), V = g.attributes.position.count, I = g.index.count;
    this.ensure(b, V, I);
    b.verts += V; b.index += I;
    return { b, id: b.mesh.addGeometry(g) };
  }
  // the light versions of a model, near and far: paint, lamps and all the rest, the wheels fixed in place
  async crowd(name, f) {
    const groups = new Map(), add = (p, at) => {
      const key = p.key === 'paint' || p.key === 'head' || p.key === 'tail' ? p.key : 'body', g = new THREE.BufferGeometry(), src = p.g, n = src.attributes.position.count;
      g.setIndex(p.g.attributes.aFin ? noSeams(src) : src.index.clone()); g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); if (at) g.translate(at.x, at.y, at.z);
      if (key !== 'paint') { const flat = p.key.startsWith('glass') ? GLASS_FAR : p.key === 'plate' ? PLATE_FAR : null; let c = p.flat ? tones(p.flat, n) : src.attributes.color; if (flat || !c) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) (flat || PLATE_FAR).toArray(a, i * 3); c = new THREE.BufferAttribute(a, 3); } g.setAttribute('color', c.clone()); }
      (groups.get(key) || groups.set(key, []).get(key)).push(g);
    };
    if (f.lod) for (const [parts, at] of f.lod) for (const p of parts) add(p, at); else { for (const p of f.intact) add(p); for (const w of [...f.wheels, f.cab.wheel]) for (const p of w.parts) add(p, w.at); }
    // about 5000 triangles for a car, more for a lorry, and never less than a tenth
    let faces = 0; for (const gs of groups.values()) for (const g of gs) faces += g.index.count / 3; const ratio = Math.max(.1, Math.min(1, (5000 + 1000 * Math.max(0, MODELS[name].length - 4.6)) / faces));
    let deadline = this.slice();
    const made = [];
    for (const [key, gs] of groups) { // two wheels are all thin tubes with split corners: first welded on a fine grid, then simplified within an error bound
      deadline = await this.yieldOver(deadline);
      const all = mergeGeometries(gs);
      deadline = await this.yieldOver(deadline);
      const g = f.lod ? lighter(coarse(all, .014), .3, .02) : body(all, ratio);
      deadline = await this.yieldOver(deadline);
      let d = null;
      if (f.lod) d = lighter(coarse(g, .034), .4, .05);
      else if (key === 'paint' || key === 'body') d = coarse(g, .16);
      deadline = await this.yieldOver(deadline);
      if (key === 'body' && f.finW) { dusty(g, f.finH); if (d) dusty(d, f.finH); }
      made.push({ key, g, d });
    }
    // grow every batch this model touches to its final size before adding anything to it
    const need = new Map();
    for (const m of made) for (const g of m.d ? [m.g, m.d] : [m.g]) {
      const V = g.attributes.position.count, I = g.index.count, n = need.get(m.key) || { V: 0, I: 0, sample: g };
      n.V += V; n.I += I; need.set(m.key, n);
    }
    for (const [key, n] of need) this.ensure(this.batch(key, n.sample), n.V, n.I);
    const near = [], distant = [];
    for (const m of made) {
      deadline = await this.yieldOver(deadline);
      near.push(this.shape(m.key, m.g));
      if (m.d) distant.push(this.shape(m.key, m.d));
    }
    this.far[name] = near; this.distant[name] = distant;
  }
  // a whole two-wheeler as one light geometry with its colours on it, for those that only stand parked (layers/streetlife.js)
  async still(name, colour) {
    const f = await this.load(name), list = [];
    for (const [parts, at] of f.lod) for (const part of parts) {
      const g = new THREE.BufferGeometry(), src = part.g, n = src.attributes.position.count;
      g.setIndex(src.index.clone()); g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); if (at) g.translate(at.x, at.y, at.z);
      let c = part.key === 'paint' ? null : src.attributes.color; if (part.key === 'paint' && src.attributes.color) { const a = new Float32Array(n * 3), q = src.attributes.color.array; for (let i = 0; i < n * 3; i++) a[i] = q[i] * [colour.r, colour.g, colour.b][i % 3]; c = new THREE.BufferAttribute(a, 3); } if (!c) { const one = part.key === 'paint' ? colour : part.m.color, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) one.toArray(a, i * 3); c = new THREE.BufferAttribute(a, 3); }
      g.setAttribute('color', c.clone()); list.push(g);
    }
    await breathe(); return lighter(coarse(mergeGeometries(list), .014), .3, .02);
  }
  // A thing that is not driven (a cart, a delivery robot) as one geometry with its colours on it, standing on the ground, for
  // the street furniture (layers/streetlife.js)
  async thing(file) {
    const { scene } = await this.loader.loadAsync(new URL('../' + file, import.meta.url).href); scene.updateMatrixWorld(true); const list = [];
    scene.traverse(o => { if (!o.isMesh) return; const g = new THREE.BufferGeometry(), src = o.geometry; g.setIndex(src.index); g.setAttribute('position', plain(src.attributes.position)); g.setAttribute('normal', plain(src.attributes.normal)); g.applyMatrix4(o.matrixWorld);
      const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) o.material.color.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(g); });
    const g = mergeGeometries(list); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); return g;
  }
  // turn to the game's axes (nose to -z, the files have it at +z), put the wheels on the ground, merge what looks alike
  prepare(root, spec) {
    root.rotation.y = Math.PI; root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh) o.material.name = o.material.name.replace(/^(Eb|Mo)_/, ''); });      // some collections put their initials before every name
    const box = new THREE.Box3().setFromObject(root), move = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const roof = box.max.y - box.min.y;
    root.traverse(o => { if (!o.isMesh || !/^(Alu|Chrome)/.test(o.material.name)) return; for (let q = o; q; q = q.parent) if (/^Steering_Wheel/.test(q.name)) { o.material = o.material.clone(); o.material.color.multiplyScalar(.22); break; } });      // the metal of a steering wheel, with no sky to mirror in the cabin, would be a white lump before the driver's eyes
    root.traverse(o => { if (o.isMesh && o.material.name === 'Mesh_Chrome') o.material.color.multiplyScalar(.13); });      // a chrome grille is mostly holes: its picture of them is not in the light models, so it takes the shade it has from a few metres
    root.traverse(o => { if (o.isMesh && o.material.name === 'Paint_Taxi_Yellow') o.material.color.setRGB(.82, .84, .84); });      // Bologna's taxis are white
    // the body colour is the paint that covers most of it; a second colour (a roof, a stripe) stays as it is
    const area = {}; root.traverse(o => { if (o.isMesh && /^Paint_/.test(o.material.name)) area[o.material.name] = (area[o.material.name] || 0) + o.geometry.index.count; });
    const inner = n => n.replace(/_In$/, ''), most = Object.keys(area).sort((a, b) => area[b] - area[a])[0];
    // the panels' inner faces (Paint_X_In) follow the outside, and may well be the larger of the two; with no such outside (a paint that shades from one tone to another) the car keeps its own colours
    const main = spec.fixed || !most ? null : area[inner(most)] ? inner(most) : null, painted = n => !!main && inner(n) === main;
    let sampled = false; root.traverse(o => { if (o.userData.finish) sampled = true; });      // trial colours bound (lib/material-sample.js)
    const dirt = { z: [-1.2, 1.2], r: .3 };      // where the wheels are, for what they throw up
    const paint = o => {      // one mesh of the file as [what it is merged into, geometry, material]
      const m = o.material, lamp = LAMPS[m.name], clear = m.transparent, map = m.map;
      const g = new THREE.BufferGeometry(), src = o.geometry; g.setIndex(src.index); g.setAttribute('position', plain(src.attributes.position)); g.setAttribute('normal', plain(src.attributes.normal));
      g.applyMatrix4(o.matrixWorld).applyMatrix4(move);
      const key = lamp || (m.name === 'Mirror' ? 'mirror' : painted(m.name) ? 'paint' : map ? 'plate' : clear ? 'glass' + m.opacity : 'body');
      if (map) g.setAttribute('uv', plain(src.attributes.uv));
      else if (!painted(m.name)) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.color.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      if (sampled && !map) {      // the finish (lib/finish-shader.js): four bytes a vertex, the colours of before stay as they are
        let wheel = null; for (let q = o; q && !wheel; q = q.parent) if (/^Wheel_/.test(q.name)) wheel = q;
        const hub = wheel && wheel.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), round = !!hub && (spec.two || Math.abs(hub.x) > .35);
        const done = key === 'body' || key === 'paint', f = done ? o.userData.finish : null, base = key === 'paint' ? null : f?.base || [m.color.r, m.color.g, m.color.b];
        markFin(g, done ? kindOf(m.name, round, spec.two) : 0, f?.factor, base, THREE.BufferAttribute);
        if (base) g.userData.base = base;
        if (round) { dirt.z[hub.z < 0 ? 0 : 1] = hub.z; dirt.r = hub.y; }
      }
      return [key, g, m];
    };
    const merged = list => {
      const groups = new Map(); for (const [key, g, m] of list) (groups.get(key) || groups.set(key, { m, gs: [] }).get(key)).gs.push(g);
      return [...groups].map(([key, { m, gs }]) => {
        // Body and lamp templates are the same for every model: share them. Paint and glass never are, because
        // reflection is applied to them and each car clones them.
        let mat = key === 'mirror' ? looking(new THREE.MeshLambertMaterial()) : m.map ? new THREE.MeshLambertMaterial({ map: m.map }) : key === 'paint' ? new THREE.MeshLambertMaterial({ color: m.color }) : key.startsWith('glass') ? new THREE.MeshLambertMaterial({ vertexColors: true }) : lambert('#ffffff', { vertexColors: true });
        if (key.startsWith('glass')) Object.assign(mat, { transparent: true, opacity: m.opacity, depthWrite: false });
        if (key === 'body' && sampled) mat = new THREE.MeshLambertMaterial({ vertexColors: true });      // its own: the shared one must stay as it is
        if ((key === 'body' || key === 'paint') && sampled) mat.userData.finish = true;
        if (key === 'paint') this.ctx.reflect?.(mat, SHINE); else if (key.startsWith('glass')) this.ctx.reflect?.(mat, { base: .12, rim: .85, rough: .04, diffuse: false });
        const flat = sampled && key !== 'paint' && gs.every(g => g.userData.base) ? gs.map(g => [g.attributes.position.count, ...g.userData.base]) : undefined;
        const g = mergeGeometries(gs); let c0; if (sampled) { g.computeBoundingBox(); c0 = g.boundingBox.getCenter(new THREE.Vector3()); }      // where it was made, before a part is moved to its pivot
        return { key, g, m: mat, flat, c0 };
      });
    };
    if (spec.two) return this.cycle(root, spec, move, paint, merged);
    // a part made of several materials is loaded as a group of meshes with names of their own (Wheel_FL_1, also inside Wheel_RR
    // when the four share one mesh): the part is the outermost of its kind
    const kind = n => /^Wheel_/.test(n.name) ? 'wheel' : n.name.replace(/_\d+$/, ''), whole = n => { for (let p = n?.parent; p; p = p.parent) if (p.name && kind(p) === kind(n)) n = p; return n; };
    const body = [], loose = {}, wheels = [], byWheel = new Map(), of = n => { while (n && !/^(Wheel_\w+|Steering_Wheel|Door_\w+|Rear_Door_\w+|Sliding_Door|Roller_Door|Tail_Lift|Tailgate|Bonnet|Boot)$/.test(n.name)) n = n.parent; return whole(n); };
    // where things are inside: the windscreen's height and the instrument screens, for the driver's eyes and dials
    const glass = new THREE.Box3(), screens = [], own = {}, seats = [];
    root.traverse(o => {
      if (!o.isMesh) return; const w = of(o), part = w && PART[w.name.replace(/_\d+$/, '')];      // the loader adds _1 to a name already taken by a mesh
      if (part) { own[part] = w; (loose[part] ||= []).push(paint(o)); } else if (w && /^(Wheel_|Steering_Wheel)/.test(w.name)) (byWheel.get(w) || byWheel.set(w, []).get(w)).push(paint(o)); else body.push(paint(o));
      if (/^Seat/.test(o.material.name)) seats.push((body.at(-1) || [])[1]);
      if (o.material.name === 'Glass') glass.union(new THREE.Box3().setFromObject(o).applyMatrix4(move)); else if (o.material.name === 'Screens') screens.push(...pieces(o, move));
    });
    const column = [...byWheel.keys()].find(n => n.name.startsWith('Steering_Wheel')), steering = byWheel.get(column); byWheel.delete(column);
    for (const [node, list] of byWheel) {
      const at = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(move);
      if (Math.abs(at.x) < .35) { body.push(...list); continue; }      // in the middle of the car it is the spare: part of the body, it does not turn
      const parts = merged(list);
      for (const p of parts) p.g.translate(-at.x, -at.y, -at.z);
      wheels.push({ at, parts, r: Math.max(.2, at.y), front: at.z < 0 });
    }
    if (steering && !spec.two) lowerSeats(seats.filter(Boolean), new THREE.Box3().setFromObject(column).applyMatrix4(move), column.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), glass, spec.eye || [0, 0]);
    if (!spec.two) { const lists = [body, ...Object.values(loose)]; findMirrors(lists, column.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), roof); }
    if (sampled && spec.seams) {      // dark strips along the edges of the painted panels
      const strips = seamStrips([...body, ...Object.values(loose).flat()].filter(([, , m]) => /^Paint_/.test(m.name)).map(([, g]) => g));
      if (strips) {
        const g = new THREE.BufferGeometry(), n = strips.position.length / 3;
        g.setIndex([...Array(n).keys()]); g.setAttribute('position', new THREE.Float32BufferAttribute(strips.position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(strips.normal, 3));
        if (main) { markFin(g, KIND.seam, null, null, THREE.BufferAttribute); body.push(['paint', g, { name: 'Seam' }]); }      // in the paint's own list: it takes each car's colour
        else {      // a car with its own livery (the taxi): the strips wear the colour of its largest paint
          const tone = body.find(([, , m]) => m.name === most)?.[2].color || new THREE.Color(.5, .5, .5), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) tone.toArray(c, i * 3);
          g.setAttribute('color', new THREE.BufferAttribute(c, 3)); markFin(g, KIND.seam, null, [tone.r, tone.g, tone.b], THREE.BufferAttribute); g.userData.base = [tone.r, tone.g, tone.b]; body.push(['body', g, { name: 'Seam' }]);
        }
      }
    }
    const intact = merged([...body, ...Object.values(loose).flat()]);
    let cut = null;      // cut only when a car of this model first opens or breaks
    let high = 0; for (const [, g, m] of body) if (/^Paint_/.test(m.name)) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) high = Math.max(high, q.getY(i)); }
    const finH = THREE.MathUtils.clamp((high || box.max.y - box.min.y) / 1.45, .8, 1.2);      // the finish's heights, in proportion to the bodywork
    const finW = sampled ? { value: new THREE.Vector4(dirt.z[0], dirt.z[1], dirt.r, spec.length / 2) } : null;
    const f = { finW, finH, roof, intact, wheels, get body() { return (cut ||= parts()).body; }, get movable() { return (cut ||= parts()).movable; } };
    const hub = column.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), H = box.max.y - box.min.y, L = spec.length / 2;
    // half the width of the body itself, without the mirrors that stick out of it
    let W = 0; for (const p of intact) { const a = p.g.attributes.position, fin = p.g.attributes.aFin;
      for (let i = 0; i < a.count; i++) if (a.getY(i) < H * .36 && fin?.getW(i) !== KIND.seam)      W = Math.max(W, Math.abs(a.getX(i))); }      // (not the gap strips, which stand a hair proud)
    // The parts that open or come off: the files with their own doors and lids give them as they are; what else is wanted
    // is cut out of the body around the driver's seat (found from the steering wheel)
    const parts = () => {
    const z0 = hub.z - .42, z1 = hub.z + .78, y0 = H * .22, y1 = H * .9, side = (box.max.x - box.min.x) * .34;
    const door = s => ({ pick: x => x * s > side, planes: [[2, z0, 1], [2, z1, -1], [1, y0, 1], [1, y1, -1]] });
    const mirror = s => ({ pick: (x, y, z) => x * s > W + .015 && y > H * .45 && z > z0 - .45 && z < z0 + .5, planes: [] });
    const names = ['mirrorL', 'mirrorR', 'doorL', 'doorR', 'screen', 'backlight', 'paneL', 'paneR', 'bumperF', 'bumperR', 'hood', 'boot', 'roof', 'doorRL', 'doorRR', 'rearL', 'rearR', 'slide', 'roller', 'lift', 'tailgate'];
    const none = { pick: () => false, planes: [] };
    const pane = pick => ({ glass: true, pick, planes: [] });
    const regions = [mirror(-1), mirror(1), door(-1), door(1),
      pane((x, y, z) => Math.abs(x) < W * .72 && z < hub.z - .05), pane((x, y, z) => Math.abs(x) < W * .72 && z > L - 1.3), pane(x => x < -W * .5), pane(x => x > W * .5),
      { pick: (x, y, z) => y < H * .42 && z < -L + .42, planes: [[2, -L + .3, -1], [1, H * .42, -1]] },
      { pick: (x, y, z) => y < H * .45 && z > L - .42, planes: [[2, L - .3, 1], [1, H * .45, -1]] },
      { pick: (x, y, z) => Math.abs(x) < W * .8 && y > H * .42 && y < H * .75 && z < hub.z - .7, planes: [[2, -L + .22, 1], [2, hub.z - .7, -1]] },
      { pick: (x, y, z) => Math.abs(x) < W * .8 && y > H * .45 && z > Math.max(L - .75, z1 + .25), planes: [[2, Math.max(L - .75, z1 + .25), 1]] },
      { pick: (x, y, z) => y > H * .86 && z > z0 && z < hub.z + 1.6, planes: [[1, H * .88, 1]] }, none, none, none, none, none, none, none, none];
    // where the back opens on its own there is no lid or rear window to cut out of it
    if (own.rearL || own.roller || own.tailgate || own.lift) regions[names.indexOf('boot')] = regions[names.indexOf('backlight')] = none;
    for (const [i, n] of names.entries()) if (own[n]) regions[i] = none;
    const rest = [], cut = names.map(() => []);
    const piece = (p, g, i) => cut[i].push({ key: p.key, g, m: Object.assign(p.m.clone(), { side: THREE.DoubleSide }) });
    for (const p of merged(body)) cutParts(p.g, regions, p.key.startsWith('glass')).forEach((g, i) => { if (!g) return; if (!i) rest.push({ ...p, g }); else piece(p, g, i - 1); });
    // the mirrors come off the doors they are on
    for (const [n, list] of Object.entries(loose)) for (const p of merged(list)) cutParts(p.g, regions.slice(0, 2), false).forEach((g, i) => { if (g) piece(p, g, i ? i - 1 : names.indexOf(n)); });
    const hinge = { doorL: [-side - .12, 0, z0], doorR: [side + .12, 0, z0], hood: [0, H * .6, hub.z - .7], boot: [0, H * .8, Math.max(L - .75, z1 + .25)] };
    for (const n in own) { const at = own[n].getWorldPosition(new THREE.Vector3()).applyMatrix4(move); hinge[n] = [at.x, at.y, at.z]; }
    const movable = Object.fromEntries(names.map((n, i) => { const b = new THREE.Box3(); for (const p of cut[i]) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); } const centre = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3()); return [n, { parts: cut[i], centre, hinge: hinge[n] ? new THREE.Vector3(...hinge[n]) : centre }]; }));
      return { body: rest, movable };
    };
    // The steering wheel turns about its column (`axis`, towards the driver); its hands and dials are placed from it.
    const rim = new THREE.Box3().setFromObject(column).applyMatrix4(move), axis = new THREE.Vector3(0, 0, -1).applyQuaternion(column.getWorldQuaternion(new THREE.Quaternion()));
    const wheelParts = merged(steering); for (const p of wheelParts) p.g.translate(-hub.x, -hub.y, -hub.z);
    // The driver's eyes: a good hand above the rim of the wheel, an arm's length behind it
    const covered = () => {      // is there anything over the driver's head
      const x = hub.x, z = hub.z + .6, y = rim.max.y + .15;
      for (const p of intact) { const P = p.g.attributes.position, I = p.g.index.array; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2];
        if (P.getY(a) > y && P.getY(b) > y && Math.min(P.getX(a), P.getX(b), P.getX(c)) <= x && Math.max(P.getX(a), P.getX(b), P.getX(c)) >= x && Math.min(P.getZ(a), P.getZ(b), P.getZ(c)) <= z && Math.max(P.getZ(a), P.getZ(b), P.getZ(c)) >= z) return true; } }
      return false;
    };
    const open = glass.isEmpty() || !covered(), [up, back] = spec.eye || [0, 0], view = [hub.x, rim.max.y + .36 + up, hub.z + .6 + back];
    // under a roof the eyes stay below the top of the windscreen
    if (!open) view[1] = Math.min(view[1], glass.max.y - .11);
    const cab = { eye: view, nav: spec.nav, dash: spec.dash,      // `dash`: a dashboard in the colour of the body cannot be told from it, so its depth is given
       open, screens, wheel: { at: hub, parts: wheelParts, axis, r: (rim.max.x - rim.min.x) / 2 - .018 } };
    // the floor pan under the driver, from the hips to the feet: the highest of the lowest bodywork there
    let under = 0; const near = around(intact, view[0], hub.z - .5, view[2] + .1); for (let k = 0; k < 4; k++) { const y = Math.min(9, ...heights(near, view[0], view[2] + .05 - k * .22)); if (y < H * .4) under = Math.max(under, y); }
    // what they sit on, and the floor their feet rest on
    const below = (z, y) => Math.max(-9, ...heights(near, view[0], z).filter(h => h < y)), soft = [.12, .2, .28].map(d => below(view[2] - d, view[1] - .3)).sort((a, b) => a - b)[1];
    const sole = Math.min(...[.05, .13, .21, .29].map(d => below(hub.z - d, hub.y - .3)).filter(h => h > under - .02));
    const seat = soft > under ? Math.max(soft, view[1] - .86) : view[1] - .74; cab.seat = seat; cab.nose = -new THREE.Box3().setFromBufferAttribute(intact[0].g.attributes.position).max.z; cab.floor = Number.isFinite(sole) ? Math.min(sole, seat - .12) : under + .06;
    let panels = null; Object.defineProperty(cab, 'panels', { get: () => panels ||= dashPanels(intact, cab, hub, rim) });      // found when the car is first driven
    return Object.assign(f, { view, cab, under, seat, sole: cab.floor, mid: hub.z + .65, top: H });
  }
  // Two wheels: the fork (or stem, or handlebar) turns about its raked axis, the front wheel with it; cranks turn and the
  // pedals stay level; seat, baskets, mirrors, lamps and plate can come off. The rider's fit is measured on the model.
  cycle(root, spec, move, paint, merged) {
    const at = n => n.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), up = n => n && /^(Fork|Fork_Lower|Fork_Boots|Stem|Handlebar)$/.test(n.name) ? n : n && up(n.parent);
    const above = (o, re) => { let n = o; while (n && !re.test(n.name)) n = n.parent; return n; };
    const extra = m => /^Mirror/.test(m) ? 'mirrors' : /^(Saddle|Seat)/.test(m) ? 'seat' : /Wicker|^Wood|Box|Basket|Bag|Crate|Case_|Canopy|^Ply/.test(m) ? 'load' : /^Plate/.test(m) ? 'plate' : /^(Lens|Bulb|Reflector)/.test(m) ? 'lamps' : null;
    const rest = [], extras = new Map(), steer = new Map(), wheelList = new Map(), pedals = new Map(), crankList = [], seat = [], bars = [], v = new THREE.Vector3();
    let crankNode = null; const put = (map, key, item) => (map.get(key) || map.set(key, []).get(key)).push(item);
    root.traverse(o => {
      if (!o.isMesh) return; const p = paint(o), name = o.material.name, w = above(o, /Wheel/), pedal = above(o, /^Pedal_/), crank = above(o, /^Crank$/), fork = up(o);
      if (w) return put(wheelList, w, p);
      if (pedal) return put(pedals, pedal, p);
      if (crank) { crankNode = crank; return crankList.push(p); }
      // what the rider's hands and seat rest on, measured in the game's axes
      const list = fork ? (spec.grips || /Grip|Tape|Seat|Rubber|^Bar/).test(name) && bars : /^(Saddle|Seat)/.test(name) && seat;
      if (list) { const a = p[1].attributes.position; for (let i = 0; i < a.count; i++) list.push(v.fromBufferAttribute(a, i).toArray()); }
      const e = extra(name);
      if (e) put(extras, e + '|' + (fork?.uuid || ''), { p, e, fork }); else if (fork) put(steer, fork, p); else rest.push(p);
    });
    const shift = (list, c) => { const parts = merged(list); for (const p of parts) p.g.translate(-c.x, -c.y, -c.z); return parts; };
    const forks = [...steer].map(([n, list]) => { const c = at(n); return { key: n.uuid, at: c, axis: new THREE.Vector3(0, 1, 0).applyQuaternion(n.getWorldQuaternion(new THREE.Quaternion())), parts: shift(list, c), whole: merged(list.map(([k, g, m]) => [k, g.clone(), m])) }; });
    const wheels = [...wheelList].map(([n, list]) => { const c = at(n); return { at: c, parts: shift(list, c), r: Math.max(.1, c.y), front: c.z < 0, under: up(n)?.uuid }; });
    const crank = crankNode && (() => { const c = at(crankNode); return { at: c, parts: shift(crankList, c), pedals: [...pedals].map(([n, list]) => { const q = at(n); return { at: q.clone().sub(c), parts: shift(list, q) }; }) }; })();
    const loose = [...extras.values()].map(list => {
      const { e, fork } = list[0], parts = merged(list.map(x => x.p)), b = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); }
      return { name: e, under: fork?.uuid, parts, centre: b.getCenter(new THREE.Vector3()) };
    });
    // --- the rider's fit: [hip height, hip z, hands: half width, height, z; feet: half width, height, z; lean; steering axis z, pedal arm]
    const pedalAt = crank?.pedals[0]?.at, arm = pedalAt ? Math.abs(pedalAt.z) : .17;
    // the saddle: what of the seat lies behind the middle (not the child's cushion in the box of a cargo bike)
    const sat = seat.filter(q => q[2] > .02); let top = .86, sz = .24;
    if (sat.length) { top = Math.min(.92, Math.max(...sat.map(q => q[1]))); const near = sat.filter(q => q[1] > top - .09); sz = near.reduce((a, q) => a + q[2], 0) / near.length; }
    let hx = .26, hy = 1.04, hz = -.32;
    if (bars.length) {
      const wide = Math.max(...bars.map(q => Math.abs(q[0]))), ends = bars.filter(q => Math.abs(q[0]) > wide - .1), high = Math.max(...ends.map(q => q[1])), on = ends.filter(q => q[1] > high - .05);
      hx = wide - .05; hy = high - .035; hz = on.reduce((a, q) => a + q[2], 0) / on.length;
    }
    const kick = spec.type === 'kick', foot = spec.foot || [crank.at.y + .1, crank.at.z], fx = crank ? Math.abs(pedalAt.x || .08) + .045 : kick ? .05 : .14;
    const hipY = kick ? 1.05 : top + .08, hipZ = kick ? .1 : sz + .02, axis = forks[0]?.at.z ?? -.45;
    const ride = [hipY, hipZ, hx, hy, hz, fx, foot[0], foot[1], spec.lean, axis, arm];
    // the eyes: over the body, but never so far forward that the handlebar drops below the picture (about 40° down)
    const eyeY = kick ? 1.66 : hipY + .58 - Math.max(0, spec.lean) * .2, view = [0, eyeY, Math.max(hipZ - .06 - Math.max(0, spec.lean) * .42, hz + (eyeY - hy) / .9)];
    const intact = merged(rest), lod = [[intact], ...loose.map(x => [x.parts]), ...forks.map(f => [f.whole]), ...wheels.map(w => [w.parts, w.at]), ...(crank ? [[crank.parts, crank.at], ...crank.pedals.map(p => [p.parts, p.at.clone().add(crank.at)])] : [])];
    const front = wheels.find(w => w.front), rear = wheels.find(w => !w.front), finW = intact.some(p => p.m.userData.finish) ? { value: new THREE.Vector4(front?.at.z ?? -.65, rear?.at.z ?? .65, front?.r ?? .3, spec.length / 2) } : null;
    return { finW, finH: .68, two: true, intact, body: intact, forks, wheels, crank, loose, lod, ride, view, top: 1.2, cab: null };
  }
  begin() {
    this.frame++; for (const k in this.batches) this.batches[k].n = 0;
    const t = performance.now() / 1000; this.dt = Math.min(.1, Math.max(.001, t - this.now)); this.now = t;
    // promote at most a couple of queued vehicles per frame, within a small budget
    const q = this.queue;
    if (!q.length) return;
    const until = performance.now() + PROMOTE_MS; let built = 0;
    while (q.length && built < PROMOTE_MAX) {
      const v = q.shift(); this.queued.delete(v);
      if (this.shown.has(v) || !v.model || !this.data[v.model]) continue;
      if (this.acquire(v)) built++;
      if (performance.now() >= until) break;
    }
  }
  // Turn a vehicle's light silhouette into a full state without doing the work in the middle of a frame: when no pooled
  // state is at hand, keep the silhouette on screen and let begin() build the detailed one a frame or two later.
  enqueue(v) { if (this.queued.has(v)) return; this.queued.add(v); this.queue.push(v); }
  poolTake(model) {
    const list = this.pool[model], s = list?.pop();
    if (s) this.poolCount--;
    return s || null;
  }
  poolPut(model, s) {
    const list = this.pool[model] ||= [];
    if (list.length >= POOL_PER_MODEL || this.poolCount >= POOL_TOTAL) return false;
    list.push(s); this.poolCount++; return true;
  }
  // A detailed state is made once and kept: meshes, groups and the per-car paint and lamp materials are reset and reused.
  makeState(name) {
    const f = this.data[name]; if (!f) return null;
    const s = { v: { model: name, paint: MODELS[name].fixed ? WHITE : paintOf(0, name) }, model: name, group: new THREE.Group(), body: [], wheels: [], parts: {}, loose: [], lamps: {}, owned: [], hurt: '', frame: 0, x: null, z: 0, speed: 0, brake: 0, split: false };
    s.f = f; s.mesh = p => this.makeMesh(s, p);
    for (const p of f.intact) { const m = s.mesh(p); m.matrixAutoUpdate = false; m.updateMatrix(); s.body.push(m); s.group.add(m); }
    if (f.two) this.assemble(s, f, s.mesh);
    else {
      s.steering = new THREE.Group(); s.steering.position.copy(f.cab.wheel.at); for (const p of f.cab.wheel.parts) s.steering.add(s.mesh(p)); s.group.add(s.steering);
      for (const w of f.wheels) { const squash = new THREE.Group(), g = new THREE.Group(); squash.position.copy(w.at); g.rotation.order = 'YXZ'; for (const p of w.parts) g.add(s.mesh(p)); squash.add(g); s.wheels.push({ g, squash, baseY: w.at.y, r: w.r, front: w.front, at: w.at }); s.group.add(squash); }
    }
    s.group.visible = false;
    this.scene.add(s.group);
    return s;
  }
  // lamps light up car by car, so each has its own material; paint too (each car has its own colour)
  makeMesh(s, p) {
    const v = s.v, finish = p.m.userData.finish && s.f.finW, own = GLOW[p.key] || p.key === 'paint' || finish, m = own ? p.m.clone() : p.m;
    if (own) { m.userData.key = p.key; s.owned.push(m); }
    if (finish) {
      if (!p.finAt) { p.finAt = new THREE.Vector3(); if (p.c0) { p.g.computeBoundingBox(); p.finAt.subVectors(p.c0, p.g.boundingBox.getCenter(new THREE.Vector3())); } }
      s.fin ||= { uFin: { value: new THREE.Vector4(0, 0, .7, s.f.finH) }, uFinW: s.f.finW, uFinDust: { value: 1 } };
      finishShader(m, { ...s.fin, uFinAt: { value: p.finAt } });
    }      // (before the reflections, which wrap it)
    if (p.key === 'paint') { v.paint ??= MODELS[v.model].fixed ? WHITE : paintOf(Math.random(), v.model); m.color.copy(v.paint); s.lamps.paint = m; this.ctx.reflect?.(m, SHINE); }      // (a copy of a material loses its shader hooks)
    if (GLOW[p.key]) { m.emissive.setHex(GLOW[p.key]); m.emissiveIntensity = 0; s.lamps[p.key] = m; }
    const mesh = new THREE.Mesh(p.g, m); mesh.castShadow = p.key === 'body' || p.key === 'paint'; mesh.userData.base = p.g; mesh.userData.outer = p.key === 'paint'; return mesh;
  }
  acquire(v) {
    if (!v.model || !this.data[v.model]) return null;
    let s = this.poolTake(v.model);
    if (!s) s = this.makeState(v.model);
    if (!s) return null;
    this.resetState(s, v);
    this.shown.set(v, s); this.list.push(v);
    return s;
  }
  resetState(s, v) {
    s.v = v;
    if (s.fin) { v.dirt ??= Math.random(); s.fin.uFin.value.set(v.dirt * 37.1, v.dirt * 91.7 % 13, dirtAmount(v.dirt), s.f.finH); }      // every car dirty in its own way
    v.paint ??= MODELS[v.model].fixed ? WHITE : paintOf(Math.random(), v.model);
    if (s.fin) s.fin.uFinDust.value = dustOn(v.paint ?? WHITE);
    if (s.burnt) this.char(s, { burnt: false });
    if (s.inside) this.inside(s, false);
    if (s.loose.length || s.smashed) this.mend(s); else if (s.ajar) this.shutAll(s);
    for (let i = 0; i < s.owned.length; i++) { const m = s.owned[i], k = m.userData.key; if (k === 'paint') m.color.copy(v.paint); else if (GLOW[k]) { m.emissive.setHex(GLOW[k]); m.emissiveIntensity = 0; } }
    for (let i = 0; i < s.wheels.length; i++) { const w = s.wheels[i]; w.g.rotation.set(0, 0, 0); w.squash.scale.y = 1; w.squash.position.y = w.baseY; }
    if (s.steering) s.steering.quaternion.identity();
    if (s.forkList) for (let i = 0; i < s.forkList.length; i++) s.forkList[i].g.quaternion.identity();
    s.frame = 0; s.x = null; s.z = 0; s.speed = 0; s.brake = 0; s.hurt = ''; s.burnt = false; s.inside = false; s.smashed = 0; s.cracked = 0; s.loose.length = 0;
    s.dp0 = s.dp1 = s.dp2 = s.dp3 = undefined; s.dr = undefined; s.dd = s.dx = s.dz = undefined;
    s.group.visible = false; s.group.position.set(0, 0, 0); s.group.rotation.set(0, 0, 0, 'YXZ');
  }
  // What a released state hands back to the pool (whole, un-split ones only); damaged or burnt bodies are let go.
  poolState(s) {
    if (s.split) return false;
    if (s.burnt) this.char(s, { burnt: false });
    if (s.inside) this.inside(s, false);
    if (s.loose.length || s.smashed) this.mend(s); else if (s.ajar) this.shutAll(s);
    if (s.loose.length) return false;
    for (let i = 0; i < s.body.length; i++) { const m = s.body[i]; if (m.geometry !== m.userData.base) { m.geometry.dispose(); m.geometry = m.userData.base; } }
    if (!this.poolPut(s.model, s)) return false;
    s.v = null; s.group.visible = false; s.x = null; s.speed = 0; s.brake = 0; s.frame = 0; s.hurt = '';
    s.dp0 = s.dp1 = s.dp2 = s.dp3 = undefined; s.dr = undefined; s.dd = s.dx = s.dz = undefined;
    return true;
  }
  disposeState(s) {
    const loose = s.loose; for (let j = 0; j < loose.length; j++) this.scene.remove(loose[j].g);
    const body = s.body; for (let j = 0; j < body.length; j++) { const m = body[j]; if (m.geometry !== m.userData.base) m.geometry.dispose(); }
    for (let i = 0; i < s.owned.length; i++) s.owned[i].dispose();
    this.disposeCabins(s.group); this.scene.remove(s.group);
  }
  assemble(s, f, mesh) {
    const group = (parts, at, parent) => { const g = new THREE.Group(); g.position.copy(at); for (const p of parts) g.add(mesh(p)); parent.add(g); return g; };
    s.forks = new Map(); s.forkList = []; for (const d of f.forks) { const g = group(d.parts, d.at, s.group), k = { g, d }; s.forks.set(d.key, k); s.forkList.push(k); }
    const under = (key, at) => { const k = s.forks.get(key); return k ? [k.g, at.clone().sub(k.d.at)] : [s.group, at]; };
    for (const w of f.wheels) { const [parent, pos] = under(w.under, w.at), squash = new THREE.Group(); squash.position.copy(pos); parent.add(squash); const g = group(w.parts, new THREE.Vector3(), squash); g.rotation.order = 'YXZ'; s.wheels.push({ g, squash, baseY: pos.y, r: w.r, front: w.front, at: w.at }); }
    if (f.crank) { s.crank = group(f.crank.parts, f.crank.at, s.group); s.pedals = f.crank.pedals.map(p => group(p.parts, p.at, s.crank)); }
    for (const d of f.loose) { const [parent, pos] = under(d.under, d.centre), g = group(d.parts, pos, parent); for (const m of g.children) m.position.copy(d.centre).negate(); s.parts[d.name + (s.parts[d.name] ? d.under : '')] = { g, d, name: d.name }; }
  }
  // the first time anything has to open or break, the one-piece body is swapped for the cut one
  split(s) {
    if (s.split || !s.f) return; s.split = true; s.hurt = ''; s.burnt = false;
    for (const m of s.body) { if (m.geometry !== m.userData.base) m.geometry.dispose(); s.group.remove(m); } s.body.length = 0;
    for (const p of s.f.body) { const m = s.mesh(p); m.matrixAutoUpdate = false; m.updateMatrix(); s.body.push(m); s.group.add(m); }
    // a part turns about its hinge; its meshes keep the car's own coordinates, so that dents reach them like the rest
    for (const [name, d] of Object.entries(s.f.movable)) { if (!d.parts.length) continue; const g = new THREE.Group(); g.position.copy(d.hinge); for (const p of d.parts) { const m = s.mesh(p); m.userData.glass = p.key.startsWith('glass'); m.position.copy(d.hinge).negate(); s.body.push(m); g.add(m); } s.parts[name] = { g, d, name }; s.group.add(g); }
  }
  put(v, x, y, z, yaw) {
    if (this.rides[v.model]) v.ride = this.rides[v.model];
    const f = this.data[v.model]; if (f) { v.view = f.view; v.cab = f.cab; v.roof = f.roof; v.under = f.under; v.seat = f.seat; v.sole = f.sole; }
    if (this.together(v, x, y, z, yaw)) return;
    let s = this.shown.get(v);
    if (!s) {
      const mine = this.ctx.traffic?.driving?.v === v;
      if (!mine) {
        const cam = this.ctx.camera.position, d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2 + cam.y ** 2, light = this.lightList(v, d2);
        if (light) {
          s = this.poolTake(v.model);      // a pooled state needs only its colours and transforms reset: ready at once
          if (s) { this.resetState(s, v); this.shown.set(v, s); this.list.push(v); }
          else { this.placeLight(v, light, x, y, z, yaw); this.enqueue(v); return; }      // keep the light shape until the full one is built
        }
      }
      if (!s) { s = this.acquire(v); if (!s) return; }
    }
    s.frame = this.frame; s.group.visible = true; s.group.position.set(x, y, z); s.group.rotation.set((v.pitch || 0) + (v.tip?.p || 0), yaw, (v.rollS || 0) + (v.roll || 0) + (v.tip?.a || 0), 'YXZ');
    const gone = v.noWheel;      // sagging onto the corner that has no wheel
    if (gone && !s.f?.two && (v.tip?.up ?? 1) > .6) { const front = !!(gone & 3) - !!(gone & 12), left = !!(gone & 5) - !!(gone & 10); s.group.rotation.x -= front * .055; s.group.rotation.z += left * .075; s.group.position.y -= .07; }
    // how far it rolled forwards since last drawn: turns the wheels, and tells whether it is braking
    const d = s.x === null || Math.hypot(x - s.x, z - s.z) > 5 ? 0 : (x - s.x) * -Math.sin(yaw) + (z - s.z) * -Math.cos(yaw), speed = d / this.dt;
    s.x = x; s.z = z;
    if ((Math.abs(s.speed) - Math.abs(speed)) / this.dt > 3 && Math.abs(s.speed) > 1) s.brake = this.now + .25;
    s.speed += (speed - s.speed) * Math.min(1, this.dt * 12);
    this.breakage(s, v);
    for (let i = 0; i < s.wheels.length; i++) { const w = s.wheels[i]; if (w.gone) continue; const bit = (w.front ? 1 : 4) << (s.f?.two || w.at.x < 0 ? 0 : 1), flat = !!(v.punctured & bit); w.squash.scale.y = flat ? .70 : 1; w.squash.position.y = w.baseY - (flat ? w.r * .3 : 0); w.g.rotation.x -= d / w.r; w.g.rotation.y = w.front && !s.forks?.size ? v.steer || 0 : 0; }
    if (s.forkList) for (let i = 0; i < s.forkList.length; i++) { const k = s.forkList[i]; k.g.quaternion.setFromAxisAngle(k.d.axis, v.steer || 0); }
    if (s.crank) { const a = Math.PI / 2 - (v.crank || 0); s.crank.rotation.x = a; for (let i = 0; i < s.pedals.length; i++) s.pedals[i].rotation.x = -a; }
    const night = this.ctx.uniforms.uNight.value, mine = this.ctx.traffic?.driving?.v === v, on = !v.burnt && (mine || v.driver !== false), L = s.lamps;
    if (L.head) L.head.emissiveIntensity = on ? night * 1.6 : 0;
    if (L.tail) L.tail.emissiveIntensity = v.burnt ? 0 : this.now < s.brake ? 1.5 : on ? night * .5 : 0;
    if (L.amber) L.amber.emissiveIntensity = on && v.blink && this.now % .8 < .4 ? 1.4 : 0;
    this.char(s, v);
    if (v.panels || v.topDent || s.hurt) this.dent(s, v);
    if (s.steering) s.steering.quaternion.setFromAxisAngle(s.f.cab.wheel.axis, THREE.MathUtils.clamp((v.steer || 0) * 3.4, -2, 2));
    if (!s.f?.two) this.inside(s, mine && this.ctx.traffic.driving.first && !this.ctx.traffic.driving.board?.active && !v.burnt);
    if (s.inside) for (let i = 0; i < s.body.length; i++) { const m = s.body[i]; if (m.userData.own?.emissive) m.material.emissiveIntensity = m.userData.own.emissiveIntensity; }
    this.fly(s);
  }
  // the materials of the driven car as its driver sees them, and back again (the steering wheel keeps its height)
  inside(s, on) {
    if (on) CABIN.value.set(1.2 - this.ctx.uniforms.uNight.value * .8, .034 - this.ctx.uniforms.uNight.value * .02);
    if (!on && !s.inside) return; s.inside = on;
    this.insideNode(s, s.group, on);
  }
  // Recursive walk with no closure: this runs every frame for the player's own car.
  insideNode(s, m, on) {
    if (m.isMesh && m.material !== CHAR && m.parent !== s.steering) {
      let wheel = false; for (let i = 0; i < s.wheels.length; i++) if (s.wheels[i].g === m.parent) { wheel = true; break; }
      if (!wheel) {
        if (!on) { if (m.userData.own) { m.material = m.userData.own; m.userData.own = null; } }
        else if (!m.userData.own) { const own = m.material; m.userData.own = own; m.material = (m.userData.cabin?.from === own && m.userData.cabin.to) || (m.userData.cabin = { from: own, to: seenFromInside(own) }).to; }
      }
    }
    const ch = m.children; for (let i = 0; i < ch.length; i++) this.insideNode(s, ch[i], on);
  }
  lightList(v, d2) { return (d2 > DISTANT * DISTANT ? this.distant : this.far)[v.model]; }
  placeLight(v, list, x, y, z, yaw) {
    MAT.compose(AT.set(x, y, z), TURN.setFromEuler(ANGLES.set(v.pitch || 0, yaw, (v.rollS || 0) + (v.roll || 0), 'YXZ')), ONE);
    v.paint ??= MODELS[v.model].fixed ? WHITE : paintOf(Math.random(), v.model);
    for (let j = 0; j < list.length; j++) {
      const b = list[j].b, id = list[j].id, i = b.n; if (i >= MANY) continue; b.n++;
      if (i >= b.ids.length) b.ids.push(b.mesh.addInstance(id)); else { if (b.mesh.getGeometryIdAt(b.ids[i]) !== id) b.mesh.setGeometryIdAt(b.ids[i], id); if (i >= b.used) b.mesh.setVisibleAt(b.ids[i], true); }
      b.mesh.setMatrixAt(b.ids[i], MAT); if (b.key === 'paint') b.mesh.setColorAt(b.ids[i], v.paint);
    }
  }
  together(v, x, y, z, yaw) {
    const cam = this.ctx.camera.position, p = v.panels, d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2 + cam.y ** 2, far = (v.slot ? PARKED : FAR) + (v.farAway ? -3 : 3);
    const list = this.lightList(v, d2);
    v.farAway = !!list && !v.burnt && !v.tip && !v.door && !v.missing && !v.punctured && (!p || p[0] + p[1] + p[2] + p[3] < .01) && this.ctx.traffic?.driving?.v !== v && d2 > far * far;
    if (!v.farAway) return false;
    this.placeLight(v, list, x, y, z, yaw);
    return true;
  }
  char(s, v) {
    const burnt = !!v.burnt; if (burnt === !!s.burnt || !s.body.length) return; s.burnt = burnt;
    const paint = root => root.traverse(m => { if (!m.isMesh) return; m.userData.paint ||= m.material; m.material = burnt ? CHAR : m.userData.paint; m.visible = !(burnt && m.userData.paint.transparent); });
    paint(s.group); for (const q of s.loose) paint(q.g);
  }
  // Doors swing and hit their stops, lids spring open, and whatever is hit hard enough comes off. Repairing puts it back.
  breakage(s, v) {
    if (s.f?.two) return this.broken(s, v);
    const p = v.panels || ZERO_PANELS, open = v.door || 0, over = !!v.tip?.roofed, total = p[0] + p[1] + p[2] + p[3], whole = total < .01 && !over && !v.burnt;
    if (whole && s.loose.length + (s.smashed || 0) + (s.cracked || 0)) this.mend(s);
    if (whole && !open) { if (s.ajar) this.shutAll(s); return; } s.ajar = true; this.split(s); const P = s.parts;      // just closed or repaired: nothing stays at its last angle
    const M = this.motion(s);      // what the loose parts feel (lib/loose-parts.js)
    this.offPart(s, v, 'mirrorL', p[2] > .12 || over || v.burnt); this.offPart(s, v, 'mirrorR', p[3] > .12 || over || v.burnt);
    this.offPart(s, v, 'doorL', p[2] > .65); this.offPart(s, v, 'doorR', p[3] > .65); this.offPart(s, v, 'doorRL', p[2] > .8); this.offPart(s, v, 'doorRR', p[3] > .8);
    this.offPart(s, v, 'bumperF', p[0] > .45); this.offPart(s, v, 'bumperR', p[1] > .45);
    this.offPart(s, v, 'hood', p[0] > .7 || v.burnt); this.offPart(s, v, 'boot', p[1] > .7);
    this.offPart(s, v, 'roof', over || total > 2.4);
    // the panes burst: the windscreen and the rear window, and the side ones with the windows of that door
    // (the windscreen is laminated: it cracks and hangs on; the other panes are tempered and go to dice)
    this.crackPart(s, 'screen', p[0] > .12); this.burstPart(s, v, 'screen', p[0] > .75, over); this.burstPart(s, v, 'backlight', p[1] > .3, over);
    this.burstPart(s, v, 'paneL', p[2] > .3, over); this.burstPart(s, v, 'paneR', p[3] > .3, over);
    this.burstPart(s, v, 'doorL', p[2] > .3, over); this.burstPart(s, v, 'doorR', p[3] > .3, over);
    this.burstPart(s, v, 'doorRL', p[2] > .4, over); this.burstPart(s, v, 'doorRR', p[3] > .4, over);
    // the backs of vans and trucks: barn doors swing out, the side door slides, shutter, tail lift and tailgate give way
    this.offPart(s, v, 'rearL', p[1] > .8); this.offPart(s, v, 'rearR', p[1] > .85); this.offPart(s, v, 'slide', p[3] > .85); this.offPart(s, v, 'lift', p[1] > .85); this.offPart(s, v, 'tailgate', p[1] > .8);
    const back = p[1] > .35;
    let a = this.swung(s, v, 'rearL', back, M), g = this.partGroup(s, 'rearL'); if (g) g.rotation.y = -a;
    a = this.swung(s, v, 'rearR', back, M); g = this.partGroup(s, 'rearR'); if (g) g.rotation.y = a;
    a = this.swung(s, v, 'slide', p[3] > .35, M); g = this.partGroup(s, 'slide'); if (g) g.position.set(P.slide.d.hinge.x + a * .12, P.slide.d.hinge.y, P.slide.d.hinge.z + a * .8);
    g = this.partGroup(s, 'roller'); if (g) g.scale.y = p[1] > .35 ? .35 : 1;
    g = this.partGroup(s, 'lift'); if (g) g.rotation.x = p[1] > .5 ? 1.45 : 0;
    a = this.swung(s, v, 'tailgate', back, M); g = this.partGroup(s, 'tailgate'); if (g) g.rotation.x = -a;
    // a wheel goes when its corner is crushed
    for (let i = 0; i < s.wheels.length; i++) { const w = s.wheels[i], side = p[w.at.x < 0 ? 2 : 3], end = p[w.front ? 0 : 1]; if (!w.gone && (side > .8 || side > .45 && end > .6)) { w.gone = true; v.lostWheel = true; this.drop(s, v, { g: w.g, d: { centre: new THREE.Vector3() }, name: 'door', at: w.at, wheel: w }); } }
    a = this.swung(s, v, 'doorL', p[2] > .3, M); if (P.doorL && !P.doorL.gone) P.doorL.g.rotation.y = -Math.max(0, open, a, v.burnt ? .5 : 0);
    a = this.swung(s, v, 'doorR', p[3] > .3, M); if (P.doorR && !P.doorR.gone) P.doorR.g.rotation.y = Math.max(0, -open, a);
    a = this.swung(s, v, 'doorRL', p[2] > .45, M); if (P.doorRL && !P.doorRL.gone) P.doorRL.g.rotation.y = -a;
    a = this.swung(s, v, 'doorRR', p[3] > .45, M); if (P.doorRR && !P.doorRR.gone) P.doorRR.g.rotation.y = a;
    a = this.swung(s, v, 'hood', p[0] > .35, M); if (P.hood && !P.hood.gone) P.hood.g.rotation.x = a;
    a = this.swung(s, v, 'boot', p[1] > .35, M); if (P.boot && !P.boot.gone) P.boot.g.rotation.x = -a;
  }
  // the movement of a drawn car, from where it was the frame before: speeds and accelerations in its own axes
  motion(s) {
    const g = s.group, x = g.position.x, z = g.position.z, yaw = g.rotation.y, dt = Math.max(this.dt, 1e-3), m = s.motion ||= { u: 0, lat: 0, ax: 0, ay: 0, az: 0, x, z, yaw, frame: -9, banged: 0 };
    if (m.frame !== this.frame - 1 || Math.hypot(x - m.x, z - m.z) > 5) { m.u = m.frame < 0 ? s.speed : 0; m.lat = m.ax = m.ay = m.az = 0; }
    else {
      const vx = (x - m.x) / dt, vz = (z - m.z) / dt, cs = Math.cos(yaw), sn = Math.sin(yaw), k = Math.min(1, dt * 15), was = m.u;
      m.u += (-vx * sn - vz * cs - m.u) * k; m.lat += (vx * cs - vz * sn - m.lat) * k;
      m.ax += (THREE.MathUtils.clamp((m.u - was) / dt, -40, 40) - m.ax) * k;
      const turn = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)) / dt; m.ay += (THREE.MathUtils.clamp(-m.u * turn, -30, 30) - m.ay) * k;
      m.az = (Math.random() - .5) * Math.min(30, Math.abs(m.u)) * .4;      // the road is not flat
    }
    m.x = x; m.z = z; m.yaw = yaw; m.frame = this.frame; return m;
  }
  // the angle of a part hanging loose (0 while it is not)
  swung(s, v, name, loose, m) {
    const q = loose && s.parts[name]; if (!q || q.gone) return 0;
    const H = q.hinge ||= hinge(name, 1 + (Math.random() * 1e9 | 0)), r = swingHinge(H, m, this.dt);
    if (r < 0) { this.drop(s, v, q); return 0; }
    if (r > 1.5 && this.now > m.banged) { m.banged = this.now + .15; this.ctx.audio?.play?.('thud', Math.min(1, r / 8), v); }
    return H.a;
  }
  offPart(s, v, name, when) { if (!when) return; const q = s.parts[name]; if (q && !q.gone) this.drop(s, v, q); }
  partGroup(s, name) { const q = s.parts[name]; return q && !q.gone ? q.g : null; }
  // a spider web over a pane that holds: one material for every car. The car being driven keeps each mesh's own under userData
  crackPart(s, name, hit) {
    const q = hit && s.parts[name]; if (!q) return; const ch = q.g.children;
    for (let i = 0; i < ch.length; i++) {
      const m = ch[i]; if (!m.userData.glass || m.userData.whole) continue;
      const web = this.web ||= crackedGlass(); m.userData.whole = m.userData.own || m.material; m.material = web; if (m.userData.own) m.userData.own = web;
      s.cracked = (s.cracked || 0) + 1; if (s.v) this.ctx.audio?.prop?.('hitGlass', s.v.x, s.v.z, { gain: .7 });
    }
  }
  burstPart(s, v, name, hit, over) {
    const q = s.parts[name]; if (!q) return; const when = hit || over || v.burnt, ch = q.g.children;
    for (let i = 0; i < ch.length; i++) {
      const m = ch[i]; if (!m.userData.glass || !when || !m.visible || m.userData.smashed) continue;
      m.userData.smashed = true; m.visible = false; s.smashed = (s.smashed || 0) + 1;
      this.ctx.fx?.shards?.(v.x, 1.1, v.z, v.vx || 0, v.vz || 0, 12); this.ctx.audio?.play?.('glass', .6, v);
    }
  }
  broken(s, v) {
    const p = v.panels || ZERO_PANELS, total = p[0] + p[1] + p[2] + p[3];
    if (total < .01 && !v.burnt) { if (s.loose.length) this.mend(s); return; }
    const keep = v.keepParts || EMPTY_OBJ, when = { mirrors: p[2] > .15 || p[3] > .15 || p[0] > .45, load: !keep.load && (p[1] > .3 || p[0] > .45 || total > .9), plate: p[1] > .2, lamps: p[0] > .3, seat: p[1] > .75 || total > 1.7 };
    for (const n in s.parts) { const q = s.parts[n]; if (!q.gone && when[q.name]) this.drop(s, v, q); }
    for (let i = 0; i < s.wheels.length; i++) { const w = s.wheels[i]; if (!w.gone && p[w.front ? 0 : 1] > (w.front ? .65 : .75)) { w.gone = true; v.lostWheel = true; this.drop(s, v, { g: w.g, d: { centre: new THREE.Vector3() }, name: 'door', at: w.at, wheel: w }); } }
  }
  // a part leaves the car: it flies on with the car's speed, falls, bounces and lies there a while
  drop(s, v, part) {
    if (part.name && v.keepParts?.[part.name]) return;      // parts a vehicle must never lose (a mission's delivery box)
    part.gone = true; const g = part.g, c = part.d.centre, wheel = part.wheel;
    if (wheel) { v.noWheel = (v.noWheel || 0) | (wheel.front ? 1 : 4) << (s.f.two || wheel.at.x < 0 ? 0 : 1);      // 1, 2 front left and right; 4, 8 rear
      const T = this.ctx.traffic; if (v !== T?.driving?.v && v.driver !== false && !v.mode) T?.knock?.(v, v.vx || 0, v.vz || 0, 0); }      // whoever was driving it cannot go on
    s.group.updateMatrixWorld(true);
    const from = wheel ? wheel.at : c, at = from.clone().applyMatrix4(s.group.matrixWorld), out = new THREE.Vector3(from.x, 0, from.z).normalize().applyQuaternion(s.group.quaternion);
    g.userData.home = { parent: g.parent, at: g.position.clone() };
    if (!wheel) for (const m of g.children) { m.userData.home = m.position.clone(); m.position.copy(c).negate(); const i = s.body.indexOf(m); if (i >= 0) s.body.splice(i, 1); }
    g.removeFromParent(); g.position.copy(at); g.quaternion.copy(s.group.quaternion); this.scene.add(g);
    const r = () => Math.random() - .5;
    s.loose.push({ part, g, born: this.now, v: new THREE.Vector3((v.vx || 0) * .8 + out.x * 2.5 + r(), 2 + Math.random() * 2.5, (v.vz || 0) * .8 + out.z * 2.5 + r()), spin: new THREE.Vector3(r() * 8, r() * 5, r() * 8), still: false, lie: part.name.startsWith('door') ? Math.PI / 2 : 0 });
    this.ctx.audio?.play?.('snap', .8, v);
  }
  fly(s) {
    const loose = s.loose;
    for (let i = 0; i < loose.length; i++) {
      const q = loose[i]; if (q.still) continue; const g = q.g, floor = (this.ctx.geo.floor?.(g.position.x, g.position.z) || 0) + .08;
      q.v.y -= 9.8 * this.dt; g.position.addScaledVector(q.v, this.dt);
      g.rotation.x += q.spin.x * this.dt; g.rotation.y += q.spin.y * this.dt; g.rotation.z += q.spin.z * this.dt;
      if (g.position.y <= floor) { g.position.y = floor; q.v.y = Math.abs(q.v.y) * .3; q.v.x *= .6; q.v.z *= .6; q.spin.multiplyScalar(.5);
        if (q.v.y < .5) { q.still = true; g.rotation.set(0, g.rotation.y, q.lie); } }
    }
  }
  shutAll(s) { s.ajar = false; s.motion = null; for (const n in s.parts) { const { g, d } = s.parts[n]; s.parts[n].hinge = null; g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1); if (n === 'slide') g.position.copy(d.hinge); } }
  mend(s) {
    for (const q of s.loose) {
      const { g, wheel } = q.part, home = g.userData.home; this.scene.remove(g); g.rotation.set(0, 0, 0); home.parent.add(g); g.position.copy(home.at);
      if (wheel) wheel.gone = false; else { for (const m of g.children) { m.position.copy(m.userData.home); if (!s.f.two) s.body.push(m); } q.part.gone = false; }
    }
    for (const m of s.body) { if (m.userData.smashed) { m.userData.smashed = false; m.visible = true; } if (m.userData.whole) { m.material = m.userData.whole; if (m.userData.own) m.userData.own = m.userData.whole; m.userData.whole = null; } }
    this.shutAll(s);
    s.loose.length = 0; s.smashed = 0; s.cracked = 0; s.hurt = '';
  }
  // the same four panels the city's own cars have (front, rear, left, right): push the body in where they were hit
  dent(s, v) {
    if (!s.body.length) return;
    const panels = v.panels || ZERO_PANELS, burnt = !!v.burnt, roof = v.topDent;
    const p0 = burnt ? Math.max(panels[0], .55) : panels[0], p1 = burnt ? Math.max(panels[1], .55) : panels[1], p2 = burnt ? Math.max(panels[2], .55) : panels[2], p3 = burnt ? Math.max(panels[3], .55) : panels[3];
    const hasR = !!roof, rd = hasR ? roof.depth : 0, rx = hasR ? roof.x : 0, rz = hasR ? roof.z : 0;
    // Same panels and roof as the last time: the key would be identical, so skip building the strings every frame.
    if (s.hurt && s.dp0 === p0 && s.dp1 === p1 && s.dp2 === p2 && s.dp3 === p3 && s.dr === hasR && (!hasR || (s.dd === rd && s.dx === rx && s.dz === rz))) return;
    if (s.hurt && this.now - (s.dentAt || 0) < .12) return; s.dentAt = this.now;      // sliding on its roof, a blow a frame: eight times a second is plenty
    s.dp0 = p0; s.dp1 = p1; s.dp2 = p2; s.dp3 = p3; s.dr = hasR; s.dd = rd; s.dx = rx; s.dz = rz;
    const p = burnt ? [p0, p1, p2, p3] : panels, q = v.dents, key = Array.from(p, n => n.toFixed(2)).join() + ':' + (roof ? [roof.depth, roof.x, roof.z].map(n => Math.round(n * 20)).join() : '');
    if (key === s.hurt) return; s.hurt = key;
    if (s.f.two && !s.body.length) return; const hw = MODELS[v.model].width / 2, hl = MODELS[v.model].length / 2, sq = n => n * n, whole = p[0] + p[1] + p[2] + p[3] < .01 && !roof?.depth;
    // A mesh that already has its own dented copy (same vertices as the base) is written over, not cloned again: nothing new
    // for the graphics card, and nothing at all to do when the new blow does not reach it.
    for (const mesh of s.body) {
      const base = mesh.userData.base, old = mesh.geometry;
      if (whole) { if (old !== base) old.dispose(); mesh.geometry = base; continue; }
      // a dented roof needs more vertices than the model has: split once, and used again for every further blow about there
      let src = base; if (roof?.depth) { let fine = mesh.userData.fine; if (!fine || fine.base !== base || Math.abs(fine.x - roof.x) > .35 || Math.abs(fine.z - roof.z) > .45) fine = mesh.userData.fine = { base, x: roof.x, z: roof.z, g: refineRoof(base, roof) }; src = fine.g || base; }
      const again = old !== base && old === mesh.userData.dented && mesh.userData.from === src;
      if (!again && old !== base) { old.dispose(); mesh.geometry = base; }
      const g = again ? old : src.clone(), a = g.attributes.position, from = src.attributes.position, give = mesh.userData.outer ? .9 : 1;
      let moved = !again;
      for (let i = 0; i < a.count; i++) {
        let x = from.getX(i), y = from.getY(i), z = from.getZ(i);
        const end = z < 0 ? 0 : 1, along = Math.max(0, (Math.abs(z) - (hl - .8)) / .8), D = p[end];
        if (D) z -= Math.sign(z) * D * give * .45 * along * (.25 + .75 * Math.exp(-sq((x - (q?.[end] || 0)) / (.45 + .55 * D)))) * (1 + .25 * Math.sin(x * 9 + y * 7));
        const side = x < 0 ? 2 : 3, across = Math.max(0, (Math.abs(x) - hw * .4) / (hw * .6)), S = p[side];
        if (S) x -= Math.sign(x) * S * give * .3 * Math.min(1.2, across) * Math.exp(-sq((z - (q?.[side] || 0)) / (.45 + .85 * S))) * (1 + .25 * Math.sin(z * 9 + y * 7));
        if (roof?.depth) y -= roofDisplacement(x, y, z, roof);
        if (!again) { a.setXYZ(i, x, y, z); continue; }
        const X = a.getX(i), Y = a.getY(i), Z = a.getZ(i); a.setXYZ(i, x, y, z);
        if (a.getX(i) !== X || a.getY(i) !== Y || a.getZ(i) !== Z) moved = true;
      }
      if (!moved) continue;
      mesh.userData.dented = g; mesh.userData.from = src;
      g.computeVertexNormals(); mesh.geometry = g;
      if (again) {      // as a fresh clone would have them: the base's bounds, or none yet
        a.needsUpdate = true; g.attributes.normal.needsUpdate = true;
        g.boundingSphere = base.boundingSphere ? base.boundingSphere.clone() : null; g.boundingBox = base.boundingBox ? base.boundingBox.clone() : null;
      }
    }
  }
  // cars that were not drawn this frame are hidden; those gone for good are let go
  end() {
    const night = NIGHT.value = this.ctx.uniforms.uNight.value;
    for (const k in this.batches) {
      const b = this.batches[k]; for (let i = b.n; i < b.used; i++) b.mesh.setVisibleAt(b.ids[i], false); b.used = b.n; b.mesh.visible = b.n > 0;
      if (k === 'head') b.mesh.material.emissiveIntensity = night * 1.6; if (k === 'tail') b.mesh.material.emissiveIntensity = night * .5;
    }
    const list = this.list, shown = this.shown;
    for (let i = list.length - 1; i >= 0; i--) {
      const v = list[i], s = shown.get(v); if (!s) { list[i] = list[list.length - 1]; list.length--; continue; }
      if (s.frame === this.frame) continue;
      s.group.visible = false; s.x = null;
      if (this.frame - s.frame > 600) {
        if (!this.poolState(s)) this.disposeState(s);
        shown.delete(v);
        list[i] = list[list.length - 1]; list.length--;
      }
    }
  }
  disposeCabins(node) {
    if (node.userData.cabin?.to) node.userData.cabin.to.dispose();
    const ch = node.children; for (let i = 0; i < ch.length; i++) this.disposeCabins(ch[i]);
  }
}
