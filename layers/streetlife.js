import * as THREE from 'three';
import { propData } from '../lib/props-data.js';
import { SUB } from '../lib/tiles.js';
import { atlas } from '../lib/props-art.js';
import { GEO, propMaterial } from '../lib/props-geo.js';
import { createPhysics } from '../lib/physics.js';
import { Pieces } from '../lib/debris-pieces.js';
import { getTracks } from '../lib/tracks.js';
import { windUniform, flagWind as flags } from '../lib/weather-state.js';
import { collide, tear, contact, motion, boxInertia } from '../lib/impact.js';
import { clear } from '../lib/unstick.js';
import { materialFor } from '../lib/prop-audio.js';
import { deferBoot } from '../lib/prewarm.js';
// Street furniture. Positions come from data/props; only what is near the player exists as instances, one draw call per model.
// type: [mass kg, momentum in kg m/s that breaks it loose, distance it is drawn from, most at once, posts that stop people [x, z, r]...]
// Things without posts are light: people push through them and they fall over.
const INF = 1e9, T = {
  bench: [90, 1500, 150, 200, [-.55, 0, .28], [.55, 0, .28]], bin: [22, 320, 130, 120, [0, 0, .24]], bollard: [220, 9000, 120, 300, [0, 0, .09]], rack: [40, 2600, 95, 260], bike: [14, 60, 110, 260], recycle: [170, 1700, 190, 160, [-.3, 0, .55], [.3, 0, .55]],
  post: [60, 1500, 90, 12, [0, 0, .22]], fountain: [150, 3600, 110, 24, [0, 0, .24]], planter: [95, 1200, 140, 160, [-.25, 0, .28], [.25, 0, .28]], table: [9, 40, 110, 260], chair: [4, 12, 85, 420], parasol: [13, 60, 160, 160], menu: [6, 15, 80, 60], crate: [9, 40, 90, 140], flowers: [7, 40, 90, 160], box: [2, 6, 90, 90], cone: [2, 6, 110, 60], barrier: [12, 45, 120, 40],
  sign: [26, 900, 170, 260, [0, .03, .05]], flagpole: [140, 5200, 200, 24, [0, 0, .1]], poster: [80, 2200, 180, 30, [-1, 0, .1], [1, 0, .1], [0, 0, .1]], kiosk: [2500, INF, 260, 8, [-.9, 0, .95], [0, 0, 1], [.9, 0, .95]], stall: [130, 1500, 230, 110, [-1.1, -.3, .5], [0, -.3, .5], [1.1, -.3, .5]], fence: [25, 1100, 130, 260, [-.7, 0, .12], [0, 0, .12], [.7, 0, .12]],
  robot: [38, 70, 90, 12], mailcart: [24, 60, 90, 16], handtruck: [26, 55, 90, 20], rollcage: [70, 190, 100, 20],
  slide: [300, 4200, 180, 14, [0, .9, .5]], swing: [200, 3600, 180, 14, [-1.45, 0, .1], [1.45, 0, .1]], spring: [60, 900, 110, 20, [0, 0, .25]], carousel: [250, 3600, 160, 10, [0, 0, .8]], statue: [9000, INF, 420, 3], pool: [9000, INF, 220, 4], shrub: [0, INF, 105, 700], hedge: [0, INF, 120, 520] };
// How each type behaves as a rigid body: collider parts (see lib/physics.js; default one box), bounce, friction
const B = (x, y, z, w, h, d, m) => [0, x, y, z, w/2, h/2, d/2, m], C = (x, y, z, r, h, m) => [1, x, y, z, r, h/2, 0, m];
const BODY = {
  chair: { shapes: [B(0, .455, 0, .43, .035, .42, .4), B(0, .74, .2, .4, .22, .03, .2), B(-.19, .22, .01, .03, .44, .44, .2), B(.19, .22, .01, .03, .44, .44, .2)], restitution: .25 },
  table: { shapes: [C(0, .725, 0, .36, .05, .35), C(0, .38, 0, .03, .65, .15), C(0, .03, 0, .23, .06, .5)], restitution: .2 },
  // heavy foot, thin pole, the canopy as a cone at the top
  parasol: { shapes: [B(0, .05, 0, .55, .1, .55, .6), C(0, 1.09, 0, .03, 1.98, .15), [2, 0, 2.32, 0, 1.4, .32, 0, .25]], restitution: .15, friction: .8, calm: 1.1, damping: 1.1 },
  // two wheels in line and the handlebar; the small foot lets an untouched bicycle stay up
  // a bicycle stands inside its rack: the two never collide with each other (Rapier groups: member bits high, filter low)
  rack: { groups: 0x0002fff9, restitution: .2 },
  bike: { groups: 0x0004fffd, shapes: [B(0, .34, 0, .06, .62, 1.68, .7), B(0, .77, 0, .06, .22, .8, .2), B(0, .99, -.22, .54, .05, .08, .08), B(0, .02, .05, .24, .04, .2, .02), B(0, .92, -.52, .32, .2, .22, .03)], restitution: .3, friction: .6 },
  // the flag's cloth hangs off the top of the mast
  flagpole: { shapes: [C(0, .1, 0, .2, .2, .25), C(0, 4.5, 0, .06, 9, .7), B(.62, 8.2, 0, 1.2, .8, .05, .05)], restitution: .2 },
  bin: { shape: 'cylinder', restitution: .3, friction: .55 }, bollard: { shape: 'cylinder', restitution: .2 }, fountain: { shape: 'cylinder', restitution: .15 }, post: { restitution: .2 },
  sign: { shapes: [C(0, 1.2, .03, .04, 2.4, .6), B(0, 2.45, .03, .62, .6, .06, .4)], restitution: .35, calm: .9 },
  robot: { restitution: .2, friction: .5 }, mailcart: { restitution: .15, friction: .4 }, handtruck: { restitution: .2, friction: .5 }, rollcage: { restitution: .15, friction: .3 },
  cone: { shapes: [B(0, .02, 0, .36, .04, .36, .5), C(0, .33, 0, .08, .58, .5)], restitution: .45 },
  box: { restitution: .12, friction: .85 }, crate: { restitution: .2 }, recycle: { restitution: .12, friction: .8 }, planter: { restitution: .1, friction: .9 } };
const hex = l => l.map(h => new THREE.Color(h)), CLOTH = hex(['#b5432c', '#e8dcc0', '#2f6149', '#26415f', '#e9e4da', '#8c2f39']), BIKE = hex(['#b8231d', '#1f4e79', '#222222', '#e6e2d8', '#2f6b46', '#c9861e', '#6d6f72', '#7a2b4d']), BINS = hex(['#2f66b0', '#e0b21f', '#2f7d3b', '#7a4a26', '#8b9093']), BLOOM = hex(['#d8315b', '#f2c335', '#e9e3f0', '#c7488f', '#e2622b', '#7a4fb0']), AWN = hex(['#b5382a', '#2f6b4a', '#d99a2b', '#2d5a86', '#b5382a', '#6b7f3a']);
const CHARCOAL = new THREE.Color('#1c1c1f');
const TINT = { chair: CLOTH, table: CLOTH, parasol: CLOTH, bike: BIKE, recycle: BINS, planter: BLOOM, flowers: BLOOM, stall: AWN, kiosk: AWN, spring: hex(['#2b62a8', '#c9341f', '#e2b22c', '#2f7d3b', '#d8315b']) };
const CELL = 20, cellKey = (x, z) => Math.floor(x/CELL)*8192 + Math.floor(z/CELL), hash = (x, z) => Math.abs(Math.sin(x*12.9898 + z*78.233)*43758.5453) % 1;
export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx), pd = propData(ctx), cells = new Map(), models = [], byType = {}, known = new Set(), jobs = [], down = [];
  const mat = propMaterial(ctx.uniforms.uNight, atlas(), flags), leafM = bushMaterial();
  // ---- models: the variants of one type share its limits
  const add1 = (type, key, g, m = mat) => { const [mass, hold, far, cap, ...posts] = T[type]; if (posts.length === 0 && type === 'statue') posts.push([0, 0, 1.25]); const q = ctx.quality, n = cap, mesh = new THREE.InstancedMesh(g, m, n), iv = new THREE.InstancedBufferAttribute(new Float32Array(n*4), 4); iv.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iV', iv);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.castShadow = !/hedge/.test(type) || q === 2; mesh.receiveShadow = true; scene.add(mesh); g.computeBoundingBox(); const M = { type, key, mass, hold, far, cap: n, full: false, max: n, reach: far, posts, mesh, iv, box: g.boundingBox, list: [], n: 0, live: 0, r: Math.max(g.boundingBox.max.x, g.boundingBox.max.z, .1) }; models.push(M); (byType[type] ||= {})[key] = M; return M; };
  for (const key in GEO) { const m = /^([a-z]+)(\d?)$/.exec(key); add1(m[1], m[2] || 'x', GEO[key]()); }
  add1('shrub', 'x', bush(false), leafM); add1('hedge', 'x', bush(true), leafM);
  const modelOf = (t, v) => { const b = byType[t]; return b && (b[v] || b.x || (t === 'statue' ? b[7] : b[0])); };
  // ---- parked bicycles: the realistic models one rides (lib/model-cars.js), one picked for each place. They come a little
  // after the start; until a model is here its bicycles keep the plain shape
  const BIKES = ['porteur-front-rack-bike', 'city-bike', 'mountain-bike', 'road-bike', 'cruiser-bike', 'fixie-bike'], bikeModels = new Map();
  async function realBikes() {
    const cars = ctx.carModels; if (!cars) return;
    const stillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const name of BIKES) {
      for (const [i, colour] of BIKE.entries()) if (i % 4 === BIKES.indexOf(name) % 4) {      // two colours of each model: few draw calls
        const g = await cars.still(name, colour).catch(() => null); if (!g) continue;
        const key = name + i; add1('bike', key, g, stillMat);
        const M = byType.bike[key]; M.model = name; M.paint = colour; (bikeModels.get(name) || bikeModels.set(name, []).get(name)).push(M);
      }
      for (const l of cells.values()) for (const o of l) if (o.type === 'bike') dress(o);
      dirty = true;
    }
  }
  // ---- what the couriers leave about: carts beside the cardboard boxes of the shops, a delivery robot by a bin now and then.
  // They come with their models, after the start; the places read before that wait in `errands`
  const CARTS = { mailcart: 'postal-push-cart', handtruck: 'parcel-hand-truck', rollcage: 'roll-cage-parcel-trolley', robot: 'sidewalk-delivery-robot' }, errands = [];
  let carts = false;
  function errand(type, x, z, yaw) {
    const h = hash(z, x); let kind = null;
    if (type === 'box') { if (h < .34) kind = ['mailcart', 'handtruck', 'rollcage'][Math.floor(h / .34 * 3)]; } else if (type === 'bin' && h < .03) kind = 'robot';
    if (!kind) return; if (!carts) { errands.push([kind, x, z, yaw]); return; }
    leave(kind, x, z, yaw);
  }
  function leave(kind, x, z, yaw) {
    for (let i = 0; i < 4; i++) { const a = yaw + i * Math.PI / 2, X = x + Math.cos(a) * 1.05, Z = z - Math.sin(a) * 1.05;
      if (tracks.blocked(X, Z, .5) || !clear(geo, X, Z, yaw, { hw: .5, hl: .5 })) continue; record(kind, X, Z, yaw + (hash(X, Z) - .5) * .8, 0); return; }
  }
  async function realCarts() {
    const cars = ctx.carModels; if (!cars) return; const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const kind in CARTS) { const g = await cars.thing(`models/props-delivery/${CARTS[kind]}.glb`); add1(kind, 'x', g, m); byType[kind].x.model = CARTS[kind]; }
    carts = true; for (const e of errands) leave(...e); errands.length = 0; dirty = true;
  }
  // the model of one place: always the same one for it
  function dress(o) {
    const all = [...bikeModels.values()].flat(); if (!all.length || o.state === 1 || o.state >= 3 || o.state === 2) return;
    o.M = all[Math.floor(hash(o.x, o.z) * all.length) % all.length]; o.tint = null;
  }
  // ---- records: one light object per prop, made in small slices when the player comes within 300 m of a tile
  function* read(k) {
    let P; while ((P = pd.get(k)) === undefined) yield 1; if (!P) return; const [ti, tj] = k.split(',').map(Number), ox = ti*SUB, oz = tj*SUB; let n = 0;
    for (const type in P.p) { const a = P.p[type]; if (!T[type]) continue; for (let i = 0; i < a.length; i += 4) {
      const x = ox+a[i]/100, z = oz+a[i+1]/100; if (tracks.blocked(x, z, .3)) continue;
      record(type, x, z, a[i+2]/57.2958, a[i+3]); if (type === 'box' || type === 'bin') errand(type, x, z, a[i+2]/57.2958); if (++n % 250 === 0) yield; } }
    dirty = true;
  }
  function record(type, x, z, yaw, v) {
    const M = modelOf(type, v), tint = TINT[type], s = type === 'shrub' ? .7+hash(x, z)*.75 : type === 'pool' ? v/10 : 1, c = type === 'statue' && v === 6 ? 1 : 1;
    const o = { x, z, r: M.r*s*c, mass: M.mass, hold: M.hold, type, M, yaw, v, s, cos: Math.cos(yaw)*s, sin: Math.sin(yaw)*s, tint: tint ? v === 99 && (type === 'chair' || type === 'table') ? CHARCOAL : tint[v % tint.length] : null, state: 0, m: null, q: null, t: 0, posts: null };   // state 0 standing, 1 moving, 2 lying, 3 shattered, 4 taken by player
    o.fl = /^(chair|table|parasol)$/.test(type) ? Math.min(.6, Math.max(0, geo.floor?.(x, z) || 0)) : 0;      // café furniture stands on what is paved there (the Crescentone)
    if (type === 'pool') solidPost(o, 0, 0, s*1.04); else for (const [px, pz, r] of M.posts) solidPost(o, px, pz, r); if (type === 'hedge') o.r = .5;
    const key = cellKey(x, z), l = cells.get(key); l ? l.push(o) : cells.set(key, [o]); if (type === 'bike') dress(o); dirty = true; return o;
  }
  function solidPost(o, px, pz, r) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), p = { x: o.x+px*c+pz*s, z: o.z-px*s+pz*c, r, r0: r, owner: o, h: Math.max(.3, o.M.box.max.y*o.s) }; (o.posts ||= []).push(p); geo.posts.add(p.x-r, p.z-r, p.x+r, p.z+r, p); }
  const block = (o, on) => { if (o.posts) for (const p of o.posts) p.r = on ? p.r0 : -99; };    // a post of negative size can never touch anyone
  const SOOT = new THREE.Color(.16, .15, .14), CLEAN = new THREE.Color(1, 1, 1);
  // ---- instances: refilled when the player has moved a few metres
  let dirty = true, fx = 1e9, fz = 1e9;
  // furniture placed by the layers of particular places (before this one): it is the street's own from here on
  deferBoot(ctx, 1500, realBikes); deferBoot(ctx, 1800, realCarts);
  for (const q of ctx.propSeeds || []) { const o = record(q.type, q.x, q.z, q.yaw, q.v || 0); q.placed?.(o); }
  function write(M, i, o) {
    const e = M.mesh.instanceMatrix.array, j = i*16; if (o.m) e.set(o.m, j); else { const sy = o.type === 'pool' ? 1 : o.s; e[j] = o.cos; e[j+1] = 0; e[j+2] = -o.sin; e[j+3] = 0; e[j+4] = 0; e[j+5] = sy; e[j+6] = 0; e[j+7] = 0; e[j+8] = o.sin; e[j+9] = 0; e[j+10] = o.cos; e[j+11] = 0; e[j+12] = o.x; e[j+13] = o.fl; e[j+14] = o.z; e[j+15] = 1; }
    const a = M.iv.array, k = i*4, c = o.tint; if (c) { a[k] = c.r; a[k+1] = c.g; a[k+2] = c.b; } else if (M.mass === 0) { a[k] = .85+hash(o.z, o.x)*.4; a[k+1] = o.v; a[k+2] = hash(o.x, o.z); } else a[k] = a[k+1] = a[k+2] = 1; a[k+3] = o.open < 1 ? -o.open : o.v;
    if (M.model) M.mesh.setColorAt(i, o.burnt ? SOOT : CLEAN);      // these have their colours on them: a burnt one is only darkened
    if (o.burnt) { if (M.mass === 0) { a[k] = .14; for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[j+q] *= .68; } else a[k] = -1; }      // charred: a bush shrinks and blackens, anything else is told by a negative red
  }
  function flush(M) { let n = 0; M.slots ||= []; M.slots.length = 0; for (const o of M.list) if (o.state < 3 && o.state !== 1 && n < M.cap) { M.slots[n] = o; write(M, n++, o); } M.n = n; for (const o of M.list) if (o.state === 1 && n < M.cap) { write(M, n, o); M.slots[n] = o; o.slot = n++; } M.mesh.count = n; M.mesh.visible = n > 0; M.full = true; M.mesh.instanceMatrix.clearUpdateRanges(); M.mesh.instanceMatrix.needsUpdate = M.iv.needsUpdate = true; }
  // a bicycle that the data puts into a wall is left out, rather than shown half inside it
  const fit = o => { o.checked = true; if (!clear(geo, o.x, o.z, o.yaw, { hw: .25, hl: .8 })) { o.state = 4; block(o, false); } };
  function refill(x, z) {
    const lq = ctx.quality, f = lq === 2 ? 1 : lq === 1 ? .6 : .35; for (const M of models) { M.list.length = 0; M.n = 0; M.cap = Math.ceil(M.max*f); M.far = M.reach*(lq === 2 ? 1 : .65); } const R = 230, c0 = Math.floor(x/CELL), d0 = Math.floor(z/CELL), n = Math.ceil(R/CELL);
    for (let ring = 0; ring <= n; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : ring*2 || 1) { const l = cells.get((c0+i)*8192+d0+j); if (!l) continue; for (const o of l) { const M = o.M; if (o.type === 'bike' && !o.checked && o.state === 0 && ctx.tiles.ready(o.x, o.z)) fit(o); if (o.state < 3 && M.list.length < M.cap && Math.max(Math.abs(o.x-x), Math.abs(o.z-z)) < M.far) M.list.push(o); } }   // nearest rings first, so a full model loses only its farthest copies
    for (const M of models) flush(M);
  }
  const rehome = (o, x, z) => { const a = cellKey(o.x, o.z), b = cellKey(x, z); o.x = x; o.z = z; if (a === b) return; const l = cells.get(a); l.splice(l.indexOf(o), 1); const m = cells.get(b); m ? m.push(o) : cells.set(b, [o]); };
  // ---- breaking
  const phys = createPhysics(ctx, (x, z) => !!geo.inBuilding(x, z), 64), chips = debris(ctx), bits = new Pieces(ctx, [24, 44, 72]); let shadowT = 0;
  const FLY = [20, 32, 48], room = () => phys.count < (FLY[ctx.quality] ?? 48);
  phys.onRest = b => { const o = b.o; o.M.live--;
    if (o.armed) { o.armed = false; if (o.was === 0) { o.state = 0; o.open = 1; forget(o); block(o, true); flush(o.M); return; } }      // it was only made solid in case: nothing touched it
    o.m ||= new Float32Array(16); o.q ||= new Float32Array(4); phys.matrix(b, o.m); o.q.set(b.q); rehome(o, b.px, b.pz); o.state = 2; o.t = 0; if (!o.lying) { o.lying = true; down.push(o); } flush(o.M); shadowT ||= .5; };
  const sound = { x: 0, z: 0, type: '', speed: 0 }, forget = o => { ctx.loose?.forget(o); ctx.physics?.forget(o); };
  // something lying is pushed again (lib/lying.js): it is a moving body once more
  phys.onWake = b => { const o = b.o; o.state = 1; o.armed = false; o.M.live++; canopy(o, b); flush(o.M); };
  // an umbrella against a house is born partly closed, so that it is not thrown out of the wall; what is drawn follows the collider
  const canopy = (o, b) => { if (!b.top || !ctx.physics) return; b.cr = Math.min(1.4, Math.max(.3, ctx.physics.wallGap(o.x, o.z, 1.5)-.08, o.open < 1 ? o.open*1.4 : 0)); if (b.cr < 1.4) b.top.setRadius(b.cr); o.open = b.cr/1.4; };
  // ---- what a breakable thing falls apart into: [x, y, z, width, height, depth, share of the mass, colour (null = the instance tint)]
  const col = h => new THREE.Color(h), IRON = col('#2b3330'), WOOD = col('#8a5a34'), PALEW = col('#b98a52'), CARD = col('#b08a5a'), DARK = col('#5d3c22'), ORANGE = col('#e2541a'), WHITE = col('#f3f1ec'), STEEL = col('#9aa0a2'), BLUE = col('#24508c'), SOIL = col('#8a4a30'), LEAF = col('#3c5e26');
  const PARTS = {
    chair: [[0, .47, 0, .42, .035, .4, .3, null], [0, .76, .21, .4, .19, .03, .15, null], [-.19, .22, -.19, .03, .44, .03, .13, IRON], [.19, .22, -.19, .03, .44, .03, .13, IRON], [-.19, .22, .23, .03, .44, .03, .13, IRON], [.19, .22, .23, .03, .44, .03, .13, IRON]],
    crate: [[0, .3, -.27, .76, .5, .025, .22, WOOD], [0, .3, .27, .76, .5, .025, .22, WOOD], [-.39, .3, 0, .025, .5, .46, .14, PALEW], [.39, .3, 0, .025, .5, .46, .14, PALEW], [0, .64, 0, .7, .03, .5, .2, PALEW], [-.2, .74, .05, .1, .1, .1, .03, ORANGE], [.05, .74, -.1, .1, .1, .1, .03, col('#b8271d')], [.22, .74, .08, .1, .1, .1, .02, col('#eec73c')]],
    box: [[0, .02, 0, .5, .025, .38, .25, CARD], [0, .2, -.19, .5, .3, .02, .2, CARD], [0, .2, .19, .5, .3, .02, .2, CARD], [-.25, .2, 0, .02, .3, .32, .17, CARD], [.25, .2, 0, .02, .3, .32, .18, CARD]],
    menu: [[0, .5, -.16, .58, .9, .025, .5, DARK], [0, .5, .16, .58, .9, .025, .5, DARK]],
    cone: [[0, .025, 0, .36, .04, .36, .4, IRON], [0, .18, 0, .2, .22, .2, .3, ORANGE], [0, .34, 0, .15, .08, .15, .1, WHITE], [0, .52, 0, .09, .24, .09, .2, ORANGE]],
    flowers: [[-.14, .08, 0, .2, .13, .2, .25, SOIL], [.14, .08, .05, .2, .13, .2, .25, SOIL], [0, .25, -.12, .16, .14, .16, .15, LEAF], [-.08, .26, .12, .15, .13, .15, .15, LEAF], [.16, .3, -.06, .11, .09, .11, .1, null], [0, .4, .02, .11, .09, .11, .1, null]],
    sign: [[0, .6, .03, .07, 1.2, .07, .35, STEEL], [0, 1.66, .03, .07, .88, .07, .25, STEEL], [0, 2.4, 0, .6, .58, .04, .4, BLUE]] };
  function shatter(o, vx, vz) {
    const parts = PARTS[o.type], cos = Math.cos(o.yaw), sin = Math.sin(o.yaw); if (!parts) return;
    const mat = materialFor(o.type, o.M?.key);
    for (const [x, y, z, w, h, d, m, tint] of parts) { const R = Math.random, X = o.x+x*cos+z*sin, Z = o.z-x*sin+z*cos, k = .85+R()*.3; if (geo.inBuilding(X, Z) || ctx.physics?.crossed(o.x, o.z, X, Z, y)) continue;
      bits.add(X, y+.01, Z, o.yaw, w, h, d, Math.max(.15, m*o.M.mass), tint || o.tint || WOOD, vx*k+(R()-.5)*1.6, 1+R()*2.2, vz*k+(R()-.5)*1.6, mat); }      // on average the velocity of the whole
  }
  // ---- whatever is in flight (ours, or any body of the shared world) meets the things still standing: they become bodies just before the contact
  function wake(o, incoming) {
    const M = o.M; o.home ||= [o.x, o.z]; o.was = o.state; o.armed = true; const b = phys.add(o, M.box, M.mass, 0, 0, 0, 0, 0, 0, { ...BODY[o.type], cap: incoming + 3 }); o.state = 1; M.live++; block(o, false);
    canopy(o, b); flush(M); return b;
  }
  let M1 = null, ms = 0, mex = 0, mey = 0, mez = 0;
  const meet = (o, dx, dz) => {       // dx, dz from the middle of the search to the prop
    const b = M1, M = o.M; if (b.o === o || o.state === 1 || o.state >= 3) return;
    const x = o.x-b.px, z = o.z-b.pz, rad = o.type !== 'parasol' ? Math.min(M.r*o.s, 1.4) : b.py+mey > 1.9 ? 1.42 : .35, /* a standing umbrella is wide only up there */ sx = b.vx*.09, sz = b.vz*.09;
    // the swept footprint of the flying body against the prop, and only if it is low enough to touch it
    if (x > Math.max(0, sx)+mex+rad || x < Math.min(0, sx)-mex-rad || z > Math.max(0, sz)+mez+rad || z < Math.min(0, sz)-mez-rad || b.py-mey+Math.min(0, b.vy*.09) > M.box.max.y*o.s+.05) return;
    const solidAlready = o.state === 2 || !!o.posts;
    if (o.hold < INF && M.mass > 0 && !o.sitters) {
      const push = (b.mass || 1)*ms;
      const firm = o.state === 2 ? push < M.mass*2.5 : o.hold > 100 && push < o.hold*.4;      // too weak to move it (bolted racks, benches)
      if (!firm && room()) { wake(o, ms); return; }
    }
    if (solidAlready || o.type === 'rack' && b.o.type === 'bike') return;
    // cannot be made to move (a hedge, a seat in use, too many things flying already): the body bounces off it
    const d = Math.hypot(x, z) || 1, nx = x/d, nz = z/d, into = b.vx*nx+b.vz*nz; if (into > 0 && d < rad+Math.max(mex, mez)*.7 && b.rb) { b.vx -= 1.3*into*nx; b.vz -= 1.3*into*nz; b.rb.setLinvel({ x: b.vx, y: b.vy, z: b.vz }, true); }
  };
  const scan = b => {
    if (!b.rb) return; const r = b.r; ms = Math.hypot(b.vx, b.vy, b.vz); if (ms < .6) return;
    mex = Math.abs(r[0])*b.hx+Math.abs(r[1])*b.hy+Math.abs(r[2])*b.hz; mey = Math.abs(r[3])*b.hx+Math.abs(r[4])*b.hy+Math.abs(r[5])*b.hz; mez = Math.abs(r[6])*b.hx+Math.abs(r[7])*b.hy+Math.abs(r[8])*b.hz;
    M1 = b; around(b.px, b.pz, Math.max(mex, mez)+.3+ms*.09, meet);
  };
  // ---- vehicles run into what stands: one exchange of momentum (lib/impact.js) when the outline reaches it
  const cars = []; let V = null, veh = null, vfx = 0, vfz = 0, vsp = 0, vdt = 0;
  // a vehicle against a standing prop: nothing happens below the momentum that breaks it loose; anchored things also take
  // energy out of the blow. Returns false if it stays where it is.
  function ram(o, v, m) {
    if (o.state >= 3 || o.hold >= INF || o.state === 1 && !o.armed || !o.M.mass) return false;
    const c = motion(v, m), C = contact(v, o.x, o.z), H = o.M.box.max.y*o.s, r = Math.min(o.M.r*o.s, .5), vn = c.x*C.nx + c.z*C.nz; if (vn <= 0 || v.t.mass*vn < o.hold*(v.rig ? .4 : 1) || v.air > 0 && v.air + .12 > H) return false;
    const mass = o.M.mass, B = o.M.box, hx = (B.max.x-B.min.x)/2, hy = (B.max.y-B.min.y)/2, hz = (B.max.z-B.min.z)/2, I = boxInertia(mass, hx, hy, hz);
    if (o.posts || o.hold > 100) tear(v, m, C.nx, C.nz, C.px, C.pz, o.hold*1.5);
    // the contact is on the face of the prop turned towards the vehicle, at bumper height
    const px = Math.max(o.x-r, Math.min(o.x+r, C.px)), pz = Math.max(o.z-r, Math.min(o.z+r, C.pz)), y = Math.min(.5, H), cy = o.M.box.max.y*o.s/2;
    const j = collide(v, m, { mass, I, x: o.x, y: cy, z: o.z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }, C.nx, C.nz, px, y, pz); if (!j) return false;
    const rx = px-o.x, ry = y-cy, rz = pz-o.z, k = w => Math.max(-25, Math.min(25, w/I));
    return knock(o, j.x/mass, j.z/mass, v.t.mass*vn, j.y/mass, { x: k(ry*j.z - rz*j.y), y: k(rz*j.x - rx*j.z), z: k(rx*j.y - ry*j.x) });
  }
  const runOver = (o) => {
    if (o.state >= 3 || o.state === 1 && !o.armed || o.state === 2) return;      // lying things: lib/lying.js
    const lane = veh && !veh.mode; if (lane && (o.hold > 100 || vsp < 2) || V.air > 0 && V.air + .12 > o.M.box.max.y*o.s) return;
    const x = o.x-V.x, z = o.z-V.z, u = x*vfx+z*vfz, w = x*vfz-z*vfx, pad = Math.min(o.M.r*o.s, .4)*.7; if (Math.abs(w) > (V.hw || .8)+pad || u < -(V.hl || 1.5)-pad || u > (V.hl || 1.5)+pad+vsp*vdt) return;
    if (o.M.mass === 0 || !veh) { I = { vx: V.vx, vz: V.vz, mass: V.kind === 'bus' || V.kind === 'tram' ? 9000 : V.kind === 'moto' ? 220 : 1200 }; strike(o, x, z); return; }
    ram(o, veh, V);
  };
  function traffic(x, z, dt) {
    vdt = Math.min(dt, .05);
    ctx.movers.near(x, z, 60, cars); for (const m of cars) { const mine = m.ref === 'player'; if (m.hidden || m.fade === 0 || m.kind === 'ped' || m.kind === 'bike' && !mine) continue; vsp = Math.hypot(m.vx || 0, m.vz || 0); if (vsp < 1.2) continue;
      // forward = direction of travel; the box is the vehicle's own length along it
      V = m; veh = mine ? m.veh || ctx.traffic?.driving?.v : m.ref?.t ? m.ref : null; vfx = m.vx/vsp; vfz = m.vz/vsp; around(m.x, m.z, (m.hl || 1.5)+.6, runOver); }
  }
  // knock a prop loose with a velocity; returns false when it is too heavy or already flying
  function knock(o, vx, vz, power, up, spin) {
    if (o.state >= 3 || o.hold >= INF || o.state === 1 && !o.armed) return false; const M = o.M, sp = Math.hypot(vx, vz), k = hash(o.x+sp, o.z); if (!o.home) o.home = [o.x, o.z];
    const fragile = /^(box|crate|flowers|chair|menu|cone|sign)$/.test(o.type);
    if (fragile && power > Math.max(240, o.hold * 3.2) && sp > 4) {
      if (o.state === 1) { for (const b of phys.bodies) if (b.on && b.o === o) { const f = phys.onRest; phys.onRest = null; phys.sleep(b); phys.onRest = f; break; } M.live--; o.armed = false; }
      forget(o); o.state = 3; o.t = 0; block(o, false); if (!o.lying) { o.lying = true; down.push(o); } flush(M); shadowT ||= .45;
      shatter(o, vx, vz); chips.burst(o.x, o.z, Math.min(1, M.box.max.y*.5), vx*.7, vz*.7, 8, o.type === 'flowers' ? 2 : o.type === 'crate' || o.type === 'box' ? 1 : 0, o.tint);
      chips.dust(o.x, o.z, vx, vz, 5); sound.x = o.x; sound.z = o.z; sound.type = o.type; sound.speed = sp; sound.mass = o.M.mass; ctx.bus.emit('propbreak', { x: o.x, z: o.z, type: o.type, speed: sp, mass: o.M.mass, material: materialFor(o.type, o.M.key), broken: true }); return true;
    }
    const lift = up ?? Math.min(4.5, .6+sp*.16), tall = M.box.max.y, w = Math.min(9, sp/Math.max(.5, tall)*1.1), sx = vz/(sp || 1)*w+(k-.5)*2, sy = (k-.5)*7*Math.min(1, sp/4), sz = -vx/(sp || 1)*w+(hash(o.z, sp)-.5)*2;
    const ax = spin ? spin.x : sx, ay = spin ? spin.y : sy, az = spin ? spin.z : sz;
    let b = null; if (o.armed) for (const q of phys.bodies) if (q.on && q.o === o) b = q;
    if (b?.rb) { b.rb.setLinvel({ x: vx, y: lift, z: vz }, true); b.rb.setAngvel({ x: ax, y: ay, z: az }, true); b.cap = Math.max(b.cap, Math.hypot(vx, lift, vz)+3); b.vx = vx; b.vy = lift; b.vz = vz; }
    else { b = phys.add(o, M.box, M.mass, vx, lift, vz, ax, ay, az, BODY[o.type]); o.state = 1; M.live++; canopy(o, b); }
    o.armed = false; block(o, false); flush(M); shadowT ||= .15;
    const c = o.tint; chips.burst(o.x, o.z, Math.min(1, tall*.5), vx, vz, Math.min(10, 2+sp*.7*(M.mass > 8 ? 1 : .5)), M.type === 'crate' ? 3 : M.type === 'flowers' || M.type === 'planter' ? 2 : M.type === 'box' ? 1 : 0, c); if (power > 200) chips.dust(o.x, o.z, vx, vz, 4);
    sound.x = o.x; sound.z = o.z; sound.type = M.type; sound.speed = sp; sound.mass = M.mass; sound.broken = false; ctx.bus.emit('propbreak', sound); return true;
  }
  function around(x, z, r, f) { for (let i = Math.floor((x-r)/CELL); i <= Math.floor((x+r)/CELL); i++) for (let j = Math.floor((z-r)/CELL); j <= Math.floor((z+r)/CELL); j++) { const l = cells.get(i*8192+j); if (l) for (const o of l) { const dx = o.x-x, dz = o.z-z, q = r+o.r; if (dx*dx+dz*dz < q*q) f(o, dx, dz); } } }
  let I = null; const strike = (o, dx, dz) => {
    const sp = Math.hypot(I.vx, I.vz); if (o.state >= 3) return; if (o.M.mass === 0) { if ((I.mass || 80)*sp > 1600 && sp > 3) { o.home ||= [o.x, o.z]; o.state = 3; o.t = 0; o.lying = true; down.push(o); flush(o.M); shadowT ||= .5; chips.burst(o.x, o.z, .5, I.vx*.4, I.vz*.4, 16, 2, null); } return; } const p = (I.mass || 80)*sp; if (o.state !== 2 && p < o.hold) return;
    const share = 1.25*(I.mass || 80)/((I.mass || 80)+o.M.mass), d = Math.hypot(dx, dz) || 1, side = .18*sp, a = share*(.75+hash(o.x, sp)*.35); knock(o, I.vx*a+dx/d*side, I.vz*a+dz/d*side, p); };
  ctx.bus.on('impact', e => { if (e.veh || e.deep || e.by === 'explosion') return; I = e; around(e.x, e.z, e.r || 1, strike); });      // vehicles settle their own, in traffic()
  // ---- shared with the other layers
  const out = []; let oo = null; const collect = o => { if (o.state === 0 && (o.posts || o.M.mass >= 60)) oo.push(o); };
  const seats = []; let so = null; const seat = o => { if (o.state === 0 && (o.type === 'chair' || o.type === 'bench')) so.push(o); };
  ctx.props = {
    solidNear(x, z, r, list = out) { list.length = 0; oo = list; around(x, z, r, collect); return list; },     // each: { x, z, r, mass, hold (kg m/s that breaks it), type, yaw }
    seatsNear(x, z, r, list = seats) { list.length = 0; so = list; around(x, z, r, seat); return list; },      // benches and chairs still standing; people sit facing yaw
    knock,
    // picked up by hand (layers/carry.js): a standing thing becomes a body; and it is listed by where it is carried
    grab(o) { if (o.state !== 0 || !o.M.mass) return null; const b = wake(o, 0); b.pool = phys; o.armed = false; shadowT ||= .3; return b; },
    moved(o, x, z) { rehome(o, x, z); },
    near(x, z, r, list = []) { list.length = 0; around(x, z, r, o => list.push(o)); return list; },     // every record, whatever its state
    hit(o, vx, vz, power, v) { if (!o || o.state !== 0 || o.hold >= INF || power < o.hold*(v?.rig ? .4 : 1)) return false; if (v?.t) return ram(o, v, v.m); const k = Math.min(.95, power / (Math.max(1, o.mass) * Math.max(1, Math.hypot(vx, vz)))); return knock(o, vx*k, vz*k, power); },
    // Rack bicycles reserve the existing prop, then hand it to the traffic layer. The reservation survives tile rebakes.
    bikesNear(x, z, r, list = []) { list.length = 0; around(x, z, r, o => { if (o.type === 'bike' && (o.state === 0 || o.state === 2) && !o.burnt) list.push(o); }); return list; },      // fallen ones too
    takeBike(o) { if (!o || o.type !== 'bike' || o.state !== 0 && o.state !== 2) return false; if (o.state === 2) forget(o); o.state = 4; block(o, false); flush(o.M); shadowT ||= .5; return true; },
    char(o) { if (!o || o.burnt) return; o.burnt = true; flush(o.M); shadowT ||= .5; },      // what a fire leaves (layers/fire.js)
    bits, count: () => ({ moving: phys.count, pieces: bits.live, lying: down.length, records: [...cells.values()].reduce((s, l) => s+l.length, 0) }) };
  // ---- the player pushes light things over
  let landed = 0, pace = 0; const push = (o, dx, dz) => {
    const P = ctx.player, near = .32+Math.min(o.M.r, .55), d = Math.hypot(dx, dz); if (o.state === 1 || o.state >= 3 || d > near || (o.state === 2 && pace < 6)) return;
    if (o.M.mass === 0) { if (pace > 2.5 && (o.t -= .016) <= 0) { o.t = .5; chips.burst(o.x, o.z, .7, 0, 0, 2, 2, null); } return; }
    if (P.lift > o.M.box.max.y*.8) return; const f = -Math.sin(P.yaw), g = -Math.cos(P.yaw), v = Math.max(pace, landed ? 3 : 0); if (v < 1 || o.posts && !(landed && o.hold < 400)) return; if (75*v < o.hold) return; if (!landed && dx*vx1+dz*vz1 < 0) return;
    const k = v*(v > 5 ? .7 : .45)*Math.min(1, 14/(6+o.M.mass)); knock(o, (vx1*.8+dx/(d || 1)*.4+f*.01)*k, (vz1*.8+dz/(d || 1)*.4+g*.01)*k, 0, v > 5 ? .9+v*.1 : .35); };
  let px = 0, pz = 0, vx1 = 0, vz1 = 0, lift0 = 0, tick = 0, slow = 0;
  const want = (x, z) => { for (let i = Math.floor((x-300)/SUB); i <= Math.floor((x+300)/SUB); i++) for (let j = Math.floor((z-300)/SUB); j <= Math.floor((z+300)/SUB); j++) { const k = i+','+j; if (!known.has(k)) { known.add(k); if (ctx.tiles.exists.has(pd.fileOf(k))) jobs.push(read(k)); } } };
  return (dt, now) => {
    const P = ctx.player, walk = ctx.mode === 'walk', x = walk ? P.x : ctx.focus.x, z = walk ? P.z : ctx.focus.z, high = !walk && ctx.camera.position.y > 260;
    leafM.userData.time.value = now % 3600;
    { const b = flags.blow.value = .25 + .75 * Math.min(1, Math.max(0, (windUniform.value - .75) / 3.6)); flags.phase.value = (flags.phase.value + dt * (3 + 9 * b)) % 157.0796; }      // 25 turns of the flapping, 3 of the gust
    if ((tick += dt) > .25) { tick = 0; if (!high) want(x, z); }
    if (jobs.length) { const t0 = performance.now(); let n = jobs.length; while (n-- > 0 && performance.now()-t0 < 1.2) { const j = jobs.shift(), r = j.next(); if (!r.done) r.value ? jobs.push(j) : (jobs.unshift(j), n++); } }
    if (high) { if (fx !== 1e9) { fx = 1e9; for (const M of models) M.mesh.visible = false; } } else if (dirty && !jobs.length || Math.hypot(x-fx, z-fz) > 9) { dirty = false; fx = x; fz = z; refill(x, z); }
    if (walk && !ctx.driver && dt > 0) { const dx = P.x-px, dz = P.z-pz, L = Math.hypot(dx, dz); landed = lift0 > .25 && P.lift === 0 ? 1 : 0; lift0 = P.lift; pace = L/dt; if (pace < 16 && (L > 1e-4 || landed)) { vx1 = L ? dx/L : 0; vz1 = L ? dz/L : 0; around(P.x, P.z, .4, push); } px = P.x; pz = P.z; }
    if (!high) traffic(x, z, dt);
    if (phys.count) { phys.step(dt); for (const b of phys.bodies) { if (!b.on || !b.rb) continue; const o = b.o;
        if (o.armed && (Math.hypot(b.vx, b.vy, b.vz) > .35 || Math.abs(b.r[4]) < .985 && !o.m)) { o.armed = false; shadowT ||= .3; sound.x = b.px; sound.z = b.pz; sound.type = o.type; sound.speed = Math.hypot(b.vx, b.vz); sound.mass = o.M.mass; sound.broken = false; if (sound.speed > 1) ctx.bus.emit('propbreak', { ...sound, mass: o.M.mass, material: materialFor(o.type, o.M.key), broken: false }); }
        if (b.top && b.cr < 1.4) { const gap = ctx.physics.wallGap(b.px + b.r[1]*(2.32-b.oy), b.pz + b.r[7]*(2.32-b.oy), 1.6)-.08; if (gap > b.cr+.04) { b.top.setRadius(b.cr = Math.min(1.4, b.cr+dt*3)); o.open = b.cr/1.4; if (o.M.slots?.[o.slot] === o) { o.M.iv.array[o.slot*4+3] = -o.open; o.M.iv.needsUpdate = true; } } } } }
    // our own bodies, then those of every other layer (vehicle parts, posts, masonry), against standing props
    if (ctx.physics?.active) ctx.physics.moving(scan, .6);
    if (phys.count) { for (const b of phys.bodies) if (b.on && b.o.slot >= 0 && b.o.slot < b.o.M.mesh.count && b.o.M.slots?.[b.o.slot] === b.o) { const M = b.o.M; phys.matrix(b, M.mesh.instanceMatrix.array, b.o.slot*16); if (!M.full) M.mesh.instanceMatrix.addUpdateRange(b.o.slot*16, 16); M.mesh.instanceMatrix.needsUpdate = true; // upload the moving body even if the viewer is stationary
      if (b.hit > 2.5 && b.age > .1) chips.dust(b.px, b.pz, b.vx*.3, b.vz*.3, 1); } }
    for (const M of models) M.full = false; chips.update(dt); bits.update(dt);
    if (shadowT && (shadowT -= dt) <= 0) { shadowT = 0; ctx.shadowsDirty = true; }          // the static shadow map is redrawn once, not while things roll
    if ((slow += dt) > 1) { for (let i = down.length-1; i >= 0; i--) { const o = down[i]; if (o.state !== 2 && o.state !== 3) continue; o.t += slow; if (o.t > 20 && Math.hypot(o.home[0]-x, o.home[1]-z) > 140 && Math.hypot(o.x-x, o.z-z) > 140 && (ctx.outOfSight?.(o.x, o.z) ?? true) && (ctx.outOfSight?.(o.home[0], o.home[1]) ?? true)) { forget(o); rehome(o, o.home[0], o.home[1]); o.m = o.q = null; o.open = 1; o.state = 0; o.lying = false; o.t = 0; block(o, true); down.splice(i, 1); dirty = true; } } slow = 0; }
  };
}
// Bushes and clipped hedges: a lumpy mass with a leafy look from the shader, like the trees
function bush(hedge) {
  const p = [], n = [], idx = []; const add = (g, f) => { const a = g.attributes.position, m = new Map(), v = new THREE.Vector3(), ids = []; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = v.toArray().map(q => q.toFixed(3)).join(); let id = m.get(k); if (id === undefined) { id = p.length/3; const w = f(v); p.push(w[0], w[1], w[2]); n.push(w[3], w[4], w[5]); m.set(k, id); } ids.push(id); } for (let i = 0; i < ids.length; i += 3) if (ids[i] !== ids[i+1] && ids[i+1] !== ids[i+2]) idx.push(ids[i], ids[i+1], ids[i+2]); };
  if (hedge) add(new THREE.BoxGeometry(1.62, 1, .72, 3, 2, 1).toNonIndexed(), v => { const L = Math.hypot(v.x*.2, v.y, v.z) || 1; return [v.x, v.y+.5+(v.y > 0 ? hash(v.x*9, v.z)*.07 : 0), v.z*(1+hash(v.x, v.y)*.1), v.x*.2/L, v.y/L+.2, v.z/L]; });
  else for (const [x, y, z, r] of [[0, .42, 0, .52], [.34, .3, .16, .36], [-.28, .32, -.2, .38]]) add(new THREE.IcosahedronGeometry(1, 1), v => { const k = r*(.68+.24*hash(v.x*5+x, v.y*7+v.z*3)); return [x+v.x*k, Math.max(0, y+v.y*k), z+v.z*k, v.x, v.y+.3, v.z]; });
  // real leaves all over the mass, sticking a little out of it: aL.xy runs over the leaf, aL.z says it is one
  const L = new Array(p.length).fill(0), count = hedge ? 420 : 320, r = i => Math.abs(Math.sin(i*12.9898+(hedge ? 4 : 1))*43758.5453) % 1, at = new THREE.Vector3(), out = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    if (hedge) { const face = i % 7, x = (r(i)-.5)*1.62, y = r(i+300); if (face < 2) { at.set(x, 1.02, (r(i+600)-.5)*.72); out.set(0, 1, 0); } else if (face < 6) { const side = face % 2 ? 1 : -1; at.set(x, .06+y*.95, side*.39); out.set(0, .25, side); } else { const side = i % 2 ? 1 : -1; at.set(side*.82, .06+y*.95, (r(i+600)-.5)*.7); out.set(side, .25, 0); } }
    else { const [cx, cy, cz, R] = [[0, .42, 0, .52], [.34, .3, .16, .36], [-.28, .32, -.2, .38]][i % 5 < 3 ? 0 : i % 5 - 2], a = i*2.39996, u = -.45+1.45*r(i+300), s = Math.sqrt(1-u*u); out.set(Math.cos(a)*s, u, Math.sin(a)*s); at.set(cx, cy, cz).addScaledVector(out, R*(.86+.34*r(i+600))); }
    X.set(r(i+700)-.5, r(i+800)-.5, r(i+900)-.5).cross(out).normalize(); Y.copy(out).cross(X).normalize().addScaledVector(out, .5*r(i+950)).normalize();
    const size = (hedge ? .11 : .125)*(.75+.5*r(i+990)), s = p.length/3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(at.x+(X.x*a+Y.x*b)*size, at.y+(X.y*a+Y.y*b)*size, at.z+(X.z*a+Y.z*b)*size); n.push(out.x, out.y+.3, out.z); L.push(a, b, 1); }
    idx.push(s, s+1, s+2, s, s+2, s+3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 3)); g.setIndex(idx); return g;
}
function bushMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), time = m.userData.time = { value: 0 };
  m.onBeforeCompile = s => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iV; attribute vec3 aL; uniform float uTime; varying vec3 vO, vEye, vL; varying vec4 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vI=iV; vL=aL; transformed.xz+=position.y*.03*vec2(sin(uTime*1.6+instanceMatrix[3].x),cos(uTime*1.3+instanceMatrix[3].z));').replace('#include <project_vertex>', '#include <project_vertex>\nvEye=-mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO, vEye, vL; varying vec4 vI; float bh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float bn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
float leafId=-1.; if(vL.z>.5){ for(int i=0;i<7;i++){ float a=float(i)*2.39996+vI.z, rr=i==0?0.:.6; vec2 d=vL.xy-vec2(cos(a),sin(a))*rr; float c=cos(a+.4), s=sin(a+.4); d=vec2(c*d.x+s*d.y,-s*d.x+c*d.y); if(abs(d.y)<.21*(1.-d.x*d.x/.16)&&abs(d.x)<.4){ leafId=float(i); break; } } if(leafId<0.) discard; }      // a spray of seven pointed leaves on each card
{ vec3 w=fwidth(vO), q=vO+vI.z*9.; float k=clamp(1.3-(w.x+w.y+w.z)*5.,0.,1.), t=(bn(q.xy*15.)+bn(q.yz*17.+3.)+bn(q.zx*16.+7.)-1.5)*.7+.5; float rim=abs(dot(normalize(vNormal),normalize(vEye))); if(vL.z<.5&&rim<.55*(t-.05)*k) discard;
 vec3 c=mix(vec3(.085,.16,.035),vec3(.14,.20,.055),fract(vI.y*.37+vI.z*.3)); c*=vI.x*(.42+.75*clamp(vO.y,0.,1.))*mix(1.,.4+1.15*t,k); float f=step(.93,bh(floor(q.xz*11.)+floor(q.y*11.)*3.))*step(4.5,vI.y)*k; diffuseColor.rgb=mix(c,vec3(.75,.35,.5),f);
 if(vL.z>.5) diffuseColor.rgb=mix(vec3(.07,.14,.03),vec3(.18,.27,.065),fract(bh(floor(vO.xz*7.)+vI.z)+leafId*.381))*vI.x*(.55+.7*clamp(vO.y,0.,1.)); else diffuseColor.rgb*=.95; }
`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
  return m;
}
// Splinters, leaves, fruit and dust: two small pools
function debris(ctx) {
  const N = 180, D = 28, o = new THREE.Object3D(), c = new THREE.Color(), KIND = [hex(['#8a8d8c', '#6b6257', '#3a3f3d']), hex(['#b08a5a', '#8f6d42']), hex(['#3c5e26', '#55803a', '#2f4a1c']), hex(['#e8861b', '#b8271d', '#7fae33', '#eec73c'])];
  const M = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.06), new THREE.MeshLambertMaterial(), N), S = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .5 }), D);
  { const q = document.createElement('canvas'); q.width = q.height = 64; const g = q.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); S.material.map = new THREE.CanvasTexture(q); }
  const P = Array.from({ length: N }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, w: 0, s: 1 })), Q = Array.from({ length: D }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 1 })); let i = 0, j = 0, live = 0, liveD = 0;
  for (const m of [M, S]) { m.frustumCulled = false; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.scale.setScalar(0); o.updateMatrix(); for (let k = 0; k < m.count; k++) { m.setMatrixAt(k, o.matrix); if (m === M) m.setColorAt(k, c.set('#888')); } ctx.scene.add(m); } S.renderOrder = 5;
  return {
    burst(x, z, y, vx, vz, n, kind, tint) { for (let k = 0; k < n; k++) { const p = P[i], r = Math.random; p.t = 1.2+r()*.9; p.x = x+(r()-.5)*.4; p.y = y+r()*.3; p.z = z+(r()-.5)*.4; p.vx = vx*(.3+r()*.6)+(r()-.5)*2.4; p.vy = 1.2+r()*2.6; p.vz = vz*(.3+r()*.6)+(r()-.5)*2.4; p.a = r()*6; p.w = (r()-.5)*22; p.s = .5+r()*(kind === 3 ? 1.3 : .8); const l = KIND[kind]; M.setColorAt(i, tint && k % 3 === 0 ? tint : l[Math.floor(r()*l.length)]); i = (i+1) % N; } M.instanceColor.needsUpdate = true; live = 1; },
    dust(x, z, vx, vz, n) { for (let k = 0; k < n; k++) { const p = Q[j]; p.t = .9; p.x = x+(Math.random()-.5)*.6; p.y = .15; p.z = z+(Math.random()-.5)*.6; p.vx = vx*.15+(Math.random()-.5); p.vz = vz*.15+(Math.random()-.5); p.s = .4+Math.random()*.4; j = (j+1) % D; } liveD = 1; },
    update(dt) {
      if (live) { let n = 0; for (let k = 0; k < N; k++) { const p = P[k]; if (p.t <= 0 && p.s === 0) continue; p.t -= dt; if (p.t <= 0) p.s = 0; else { n++; p.vy -= 9.8*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; p.a += p.w*dt; if (p.y < .03) { p.y = .03; p.vy = Math.abs(p.vy)*.3; p.vx *= .5; p.vz *= .5; p.w *= .4; } } o.position.set(p.x, p.y, p.z); o.rotation.set(p.a, p.a*.7, 0); o.scale.setScalar(p.s*Math.min(1, p.t*3)); o.updateMatrix(); M.setMatrixAt(k, o.matrix); } M.instanceMatrix.needsUpdate = true; M.visible = n > 0; live = n; }
      if (liveD) { let n = 0; for (let k = 0; k < D; k++) { const p = Q[k]; if (p.t <= 0 && p.s === 0) continue; p.t -= dt; if (p.t <= 0) p.s = 0; else n++; p.x += p.vx*dt; p.z += p.vz*dt; p.y += .5*dt; p.s *= 1+dt*1.6; o.position.set(p.x, p.y, p.z); o.quaternion.copy(ctx.camera.quaternion); o.scale.setScalar(p.s*Math.min(1, p.t*2)); o.updateMatrix(); S.setMatrixAt(k, o.matrix); } S.instanceMatrix.needsUpdate = true; S.visible = n > 0; liveD = n; const h = 1-ctx.uniforms.uNight.value*.8; S.material.color.setRGB(.55*h, .5*h, .44*h); }
    } };
}
