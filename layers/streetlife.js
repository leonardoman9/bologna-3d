import * as THREE from 'three';
import { propData } from '../lib/props-data.js';
import { SUB } from '../lib/tiles.js';
import { atlas } from '../lib/props-art.js';
import { GEO, propMaterial } from '../lib/props-geo.js';
import { createPhysics } from '../lib/physics.js';
import { getTracks } from '../lib/tracks.js';
// Street furniture. Positions come from data/props; only what is near the player exists as instances, one draw call per model.
// type: [mass kg, momentum in kg m/s that breaks it loose, distance it is drawn from, most at once, posts that stop people [x, z, r]...]
// Things without posts are light: people push through them and they fall over.
const INF = 1e9, T = {
  bench: [90, 1500, 150, 200, [-.55, 0, .28], [.55, 0, .28]], bin: [22, 320, 130, 120, [0, 0, .24]], bollard: [220, 9000, 120, 300, [0, 0, .09]], rack: [40, 2600, 95, 260], bike: [14, 60, 110, 260], recycle: [170, 1700, 190, 160, [-.3, 0, .55], [.3, 0, .55]],
  post: [60, 1500, 90, 12, [0, 0, .22]], fountain: [150, 3600, 110, 24, [0, 0, .24]], planter: [95, 1200, 140, 160, [-.25, 0, .28], [.25, 0, .28]], table: [9, 40, 110, 260], chair: [4, 12, 85, 420], parasol: [13, 60, 160, 160], menu: [6, 15, 80, 60], crate: [9, 40, 90, 140], flowers: [7, 40, 90, 160], box: [2, 6, 90, 90], cone: [2, 6, 110, 60], barrier: [12, 45, 120, 40],
  sign: [26, 900, 170, 260, [0, .03, .05]], poster: [80, 2200, 180, 30, [-1, 0, .1], [1, 0, .1], [0, 0, .1]], kiosk: [2500, INF, 260, 8, [-.9, 0, .95], [0, 0, 1], [.9, 0, .95]], stall: [130, 1500, 230, 110, [-1.1, -.3, .5], [0, -.3, .5], [1.1, -.3, .5]], fence: [25, 1100, 130, 260, [-.7, 0, .12], [0, 0, .12], [.7, 0, .12]],
  slide: [300, INF, 180, 14, [0, .9, .5]], swing: [200, INF, 180, 14, [-1.45, 0, .1], [1.45, 0, .1]], spring: [60, INF, 110, 20, [0, 0, .25]], carousel: [250, INF, 160, 10, [0, 0, .8]], statue: [9000, INF, 420, 3], pool: [9000, INF, 220, 4], shrub: [0, INF, 105, 700], hedge: [0, INF, 120, 520] };
const hex = l => l.map(h => new THREE.Color(h)), CLOTH = hex(['#b5432c', '#e8dcc0', '#2f6149', '#26415f', '#e9e4da', '#8c2f39']), BIKE = hex(['#b8231d', '#1f4e79', '#222222', '#e6e2d8', '#2f6b46', '#c9861e', '#6d6f72', '#7a2b4d']), BINS = hex(['#2f66b0', '#e0b21f', '#2f7d3b', '#7a4a26', '#8b9093']), BLOOM = hex(['#d8315b', '#f2c335', '#e9e3f0', '#c7488f', '#e2622b', '#7a4fb0']), AWN = hex(['#b5382a', '#2f6b4a', '#d99a2b', '#2d5a86', '#b5382a', '#6b7f3a']);
const TINT = { chair: CLOTH, table: CLOTH, parasol: CLOTH, bike: BIKE, recycle: BINS, planter: BLOOM, flowers: BLOOM, stall: AWN, kiosk: AWN, spring: hex(['#2b62a8', '#c9341f', '#e2b22c', '#2f7d3b', '#d8315b']) };
const CELL = 20, cellKey = (x, z) => Math.floor(x/CELL)*8192 + Math.floor(z/CELL), hash = (x, z) => Math.abs(Math.sin(x*12.9898 + z*78.233)*43758.5453) % 1;
export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx), pd = propData(ctx), cells = new Map(), models = [], byType = {}, known = new Set(), jobs = [], down = [];
  const mat = propMaterial(ctx.uniforms.uNight, atlas()), leafM = bushMaterial();
  // ---- models: the variants of one type share its limits
  const add1 = (type, key, g, m = mat) => { const [mass, hold, far, cap, ...posts] = T[type]; if (posts.length === 0 && type === 'statue') posts.push([0, 0, 1.25]); const q = ctx.quality, n = cap, mesh = new THREE.InstancedMesh(g, m, n), iv = new THREE.InstancedBufferAttribute(new Float32Array(n*4), 4); iv.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iV', iv);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.castShadow = !/hedge/.test(type) || q === 2; mesh.receiveShadow = true; scene.add(mesh); g.computeBoundingBox(); const M = { type, key, mass, hold, far, cap: n, full: false, max: n, reach: far, posts, mesh, iv, box: g.boundingBox, list: [], n: 0, live: 0, r: Math.max(g.boundingBox.max.x, g.boundingBox.max.z, .1) }; models.push(M); (byType[type] ||= {})[key] = M; return M; };
  for (const key in GEO) { const m = /^([a-z]+)(\d?)$/.exec(key); add1(m[1], m[2] || 'x', GEO[key]()); }
  add1('shrub', 'x', bush(false), leafM); add1('hedge', 'x', bush(true), leafM);
  const modelOf = (t, v) => { const b = byType[t]; return b && (b[v] || b.x || (t === 'statue' ? b[7] : b[0])); };
  // ---- records: one light object per prop, made in small slices when the player comes within 300 m of a tile
  function* read(k) {
    let P; while ((P = pd.get(k)) === undefined) yield 1; if (!P) return; const [ti, tj] = k.split(',').map(Number), ox = ti*SUB, oz = tj*SUB; let n = 0;
    for (const type in P.p) { const a = P.p[type], tint = TINT[type]; if (!T[type]) continue; for (let i = 0; i < a.length; i += 4) {
      const x = ox+a[i]/100, z = oz+a[i+1]/100, yaw = a[i+2]/57.2958, v = a[i+3], M = modelOf(type, v), s = type === 'shrub' ? .7+hash(x, z)*.75 : type === 'pool' ? v/10 : 1, c = type === 'statue' && v === 6 ? 1 : 1;
      if (tracks.blocked(x, z, .3)) continue;
      const o = { x, z, r: M.r*s*c, mass: M.mass, hold: M.hold, type, M, yaw, v, s, cos: Math.cos(yaw)*s, sin: Math.sin(yaw)*s, tint: tint ? tint[v % tint.length] : null, state: 0, m: null, q: null, t: 0, posts: null };   // state 0 standing, 1 moving, 2 lying, 3 shattered, 4 taken by player
      if (type === 'pool') solidPost(o, 0, 0, s*1.04); else for (const [px, pz, r] of M.posts) solidPost(o, px, pz, r); if (type === 'hedge') o.r = .5;
      const key = cellKey(x, z), l = cells.get(key); l ? l.push(o) : cells.set(key, [o]); if (++n % 250 === 0) yield; } }
    dirty = true;
  }
  function solidPost(o, px, pz, r) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), p = { x: o.x+px*c+pz*s, z: o.z-px*s+pz*c, r, r0: r, owner: o }; (o.posts ||= []).push(p); geo.posts.add(p.x-r, p.z-r, p.x+r, p.z+r, p); }
  const block = (o, on) => { if (o.posts) for (const p of o.posts) p.r = on ? p.r0 : -99; };    // a post of negative size can never touch anyone
  // ---- instances: refilled when the player has moved a few metres
  let dirty = true, fx = 1e9, fz = 1e9;
  function write(M, i, o) {
    const e = M.mesh.instanceMatrix.array, j = i*16; if (o.m) e.set(o.m, j); else { const sy = o.type === 'pool' ? 1 : o.s; e[j] = o.cos; e[j+1] = 0; e[j+2] = -o.sin; e[j+3] = 0; e[j+4] = 0; e[j+5] = sy; e[j+6] = 0; e[j+7] = 0; e[j+8] = o.sin; e[j+9] = 0; e[j+10] = o.cos; e[j+11] = 0; e[j+12] = o.x; e[j+13] = 0; e[j+14] = o.z; e[j+15] = 1; }
    const a = M.iv.array, k = i*4, c = o.tint; if (c) { a[k] = c.r; a[k+1] = c.g; a[k+2] = c.b; } else if (M.mass === 0) { a[k] = .85+hash(o.z, o.x)*.4; a[k+1] = o.v; a[k+2] = hash(o.x, o.z); } else a[k] = a[k+1] = a[k+2] = 1; a[k+3] = o.v;
  }
  function flush(M) { let n = 0; M.slots ||= []; M.slots.length = 0; for (const o of M.list) if (o.state < 3 && o.state !== 1 && n < M.cap) { M.slots[n] = o; write(M, n++, o); } M.n = n; for (const o of M.list) if (o.state === 1 && n < M.cap) { write(M, n, o); M.slots[n] = o; o.slot = n++; } M.mesh.count = n; M.mesh.visible = n > 0; M.full = true; M.mesh.instanceMatrix.clearUpdateRanges(); M.mesh.instanceMatrix.needsUpdate = M.iv.needsUpdate = true; }
  function refill(x, z) {
    const lq = ctx.quality, f = lq === 2 ? 1 : lq === 1 ? .6 : .35; for (const M of models) { M.list.length = 0; M.n = 0; M.cap = Math.ceil(M.max*f); M.far = M.reach*(lq === 2 ? 1 : .65); } const R = 230, c0 = Math.floor(x/CELL), d0 = Math.floor(z/CELL), n = Math.ceil(R/CELL);
    for (let ring = 0; ring <= n; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : ring*2 || 1) { const l = cells.get((c0+i)*8192+d0+j); if (!l) continue; for (const o of l) { const M = o.M; if (o.state < 3 && M.list.length < M.cap && Math.max(Math.abs(o.x-x), Math.abs(o.z-z)) < M.far) M.list.push(o); } }   // nearest rings first, so a full model loses only its farthest copies
    for (const M of models) flush(M);
  }
  const rehome = (o, x, z) => { const a = cellKey(o.x, o.z), b = cellKey(x, z); o.x = x; o.z = z; if (a === b) return; const l = cells.get(a); l.splice(l.indexOf(o), 1); const m = cells.get(b); m ? m.push(o) : cells.set(b, [o]); };
  // ---- breaking
  const phys = createPhysics(ctx, (x, z) => !!geo.inBuilding(x, z), 48), chips = debris(ctx); let shadowT = 0;
  phys.onRest = b => { const o = b.o; o.m ||= new Float32Array(16); o.q ||= new Float32Array(4); phys.matrix(b, o.m); o.q.set(b.q); rehome(o, b.px, b.pz); o.state = 2; o.t = 0; o.M.live--; if (!o.lying) { o.lying = true; down.push(o); } flush(o.M); shadowT ||= .5; };
  const sound = { x: 0, z: 0, type: '', speed: 0 };
  // knock a prop loose with a velocity; returns false when it is too heavy or already flying
  function knock(o, vx, vz, power, up) {
    if (o.state === 1 || o.state >= 3 || o.hold >= INF) return false; const M = o.M, sp = Math.hypot(vx, vz), k = hash(o.x+sp, o.z); if (!o.home) o.home = [o.x, o.z];
    const fragile = /^(box|crate|flowers|chair|menu|cone|sign)$/.test(o.type);
    if (fragile && power > Math.max(240, o.hold * 3.2) && sp > 4) {
      o.state = 3; o.t = 0; block(o, false); if (!o.lying) { o.lying = true; down.push(o); } flush(M); shadowT ||= .45;
      chips.burst(o.x, o.z, Math.min(1, M.box.max.y*.5), vx*.7, vz*.7, 18, o.type === 'flowers' ? 2 : o.type === 'crate' || o.type === 'box' ? 1 : 0, o.tint);
      chips.dust(o.x, o.z, vx, vz, 5); ctx.bus.emit('propbreak', { x: o.x, z: o.z, type: o.type, speed: sp }); return true;
    }
    const lift = up ?? Math.min(4.5, .6+sp*.16), tall = M.box.max.y, w = Math.min(9, sp/Math.max(.5, tall)*1.1), b = phys.add(o, M.box, M.mass, vx, lift, vz, vz/(sp || 1)*w+(k-.5)*2, (k-.5)*7*Math.min(1, sp/4), -vx/(sp || 1)*w+(hash(o.z, sp)-.5)*2); o.state = 1; M.live++; void b; block(o, false); flush(M); shadowT ||= .15;
    const c = o.tint; chips.burst(o.x, o.z, Math.min(1, tall*.5), vx, vz, Math.min(10, 2+sp*.7*(M.mass > 8 ? 1 : .5)), M.type === 'crate' ? 3 : M.type === 'flowers' || M.type === 'planter' ? 2 : M.type === 'box' ? 1 : 0, c); if (power > 200) chips.dust(o.x, o.z, vx, vz, 4);
    sound.x = o.x; sound.z = o.z; sound.type = M.type; sound.speed = sp; ctx.bus.emit('propbreak', sound); return true;
  }
  function around(x, z, r, f) { for (let i = Math.floor((x-r)/CELL); i <= Math.floor((x+r)/CELL); i++) for (let j = Math.floor((z-r)/CELL); j <= Math.floor((z+r)/CELL); j++) { const l = cells.get(i*8192+j); if (l) for (const o of l) { const dx = o.x-x, dz = o.z-z, q = r+o.r; if (dx*dx+dz*dz < q*q) f(o, dx, dz); } } }
  let I = null; const strike = (o, dx, dz) => {
    const sp = Math.hypot(I.vx, I.vz); if (o.state >= 3) return; if (o.M.mass === 0) { if ((I.mass || 80)*sp > 1600 && sp > 3) { o.home ||= [o.x, o.z]; o.state = 3; o.t = 0; o.lying = true; down.push(o); flush(o.M); shadowT ||= .5; chips.burst(o.x, o.z, .5, I.vx*.4, I.vz*.4, 16, 2, null); } return; } const p = (I.mass || 80)*sp; if (o.state !== 2 && p < o.hold) return;
    const share = Math.min(1.05, 1.5*(I.mass || 80)/((I.mass || 80)+o.M.mass)), d = Math.hypot(dx, dz) || 1, side = .18*sp, a = share*(.75+hash(o.x, sp)*.35); knock(o, Math.max(-24, Math.min(24, I.vx*a+dx/d*side)), Math.max(-24, Math.min(24, I.vz*a+dz/d*side)), p); };
  ctx.bus.on('impact', e => { I = e; around(e.x, e.z, e.r || 1, strike); });
  // ---- shared with the other layers
  const out = []; let oo = null; const collect = o => { if (o.state === 0 && (o.posts || o.M.mass >= 60)) oo.push(o); };
  const seats = []; let so = null; const seat = o => { if (o.state === 0 && (o.type === 'chair' || o.type === 'bench')) so.push(o); };
  ctx.props = {
    solidNear(x, z, r, list = out) { list.length = 0; oo = list; around(x, z, r, collect); return list; },     // each: { x, z, r, mass, hold (kg m/s that breaks it), type, yaw }
    seatsNear(x, z, r, list = seats) { list.length = 0; so = list; around(x, z, r, seat); return list; },      // benches and chairs still standing; people sit facing yaw
    knock,
    hit(o, vx, vz, power) { if (!o || o.state !== 0 || o.hold >= INF || power < o.hold) return false; const k = Math.min(.95, power / (Math.max(1, o.mass) * Math.max(1, Math.hypot(vx, vz)))); return knock(o, vx*k, vz*k, power); },
    // Rack bicycles reserve the existing prop, then hand it to the traffic layer. The reservation survives tile rebakes.
    bikesNear(x, z, r, list = []) { list.length = 0; around(x, z, r, o => { if (o.type === 'bike' && o.state === 0) list.push(o); }); return list; },
    takeBike(o) { if (!o || o.type !== 'bike' || o.state !== 0) return false; o.state = 4; block(o, false); flush(o.M); shadowT ||= .5; return true; },
    count: () => ({ moving: phys.count, lying: down.length, records: [...cells.values()].reduce((s, l) => s+l.length, 0) }) };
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
    if ((tick += dt) > .25) { tick = 0; if (!high) want(x, z); }
    if (jobs.length) { const t0 = performance.now(); let n = jobs.length; while (n-- > 0 && performance.now()-t0 < 1.2) { const j = jobs.shift(), r = j.next(); if (!r.done) r.value ? jobs.push(j) : (jobs.unshift(j), n++); } }
    if (high) { if (fx !== 1e9) { fx = 1e9; for (const M of models) M.mesh.visible = false; } } else if (dirty && !jobs.length || Math.hypot(x-fx, z-fz) > 9) { dirty = false; fx = x; fz = z; refill(x, z); }
    if (walk && !ctx.driver && dt > 0) { const dx = P.x-px, dz = P.z-pz, L = Math.hypot(dx, dz); landed = lift0 > .25 && P.lift === 0 ? 1 : 0; lift0 = P.lift; pace = L/dt; if (pace < 16 && (L > 1e-4 || landed)) { vx1 = L ? dx/L : 0; vz1 = L ? dz/L : 0; around(P.x, P.z, .4, push); } px = P.x; pz = P.z; }
    if (phys.count) { phys.step(dt); for (const b of phys.bodies) if (b.on && b.o.slot >= 0 && b.o.slot < b.o.M.mesh.count && b.o.M.slots?.[b.o.slot] === b.o) { const M = b.o.M; phys.matrix(b, M.mesh.instanceMatrix.array, b.o.slot*16); if (!M.full) M.mesh.instanceMatrix.addUpdateRange(b.o.slot*16, 16); M.mesh.instanceMatrix.needsUpdate = true; // upload the moving body even if the viewer is stationary
      if (b.hit > 2.5 && b.age > .1) chips.dust(b.px, b.pz, b.vx*.3, b.vz*.3, 1); } }
    for (const M of models) M.full = false; chips.update(dt);
    if (shadowT && (shadowT -= dt) <= 0) { shadowT = 0; ctx.shadowsDirty = true; }          // the static shadow map is redrawn once, not while things roll
    if ((slow += dt) > 1) { for (let i = down.length-1; i >= 0; i--) { const o = down[i]; if (o.state !== 2 && o.state !== 3) continue; o.t += slow; if (o.t > 20 && Math.hypot(o.home[0]-x, o.home[1]-z) > 140 && Math.hypot(o.x-x, o.z-z) > 140) { ctx.physics?.forget(o); rehome(o, o.home[0], o.home[1]); o.m = o.q = null; o.state = 0; o.lying = false; o.t = 0; block(o, true); down.splice(i, 1); dirty = true; } } slow = 0; }
  };
}
// Bushes and clipped hedges: a lumpy mass with a leafy look from the shader, like the trees
function bush(hedge) {
  const p = [], n = [], idx = []; const add = (g, f) => { const a = g.attributes.position, m = new Map(), v = new THREE.Vector3(), ids = []; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = v.toArray().map(q => q.toFixed(3)).join(); let id = m.get(k); if (id === undefined) { id = p.length/3; const w = f(v); p.push(w[0], w[1], w[2]); n.push(w[3], w[4], w[5]); m.set(k, id); } ids.push(id); } for (let i = 0; i < ids.length; i += 3) if (ids[i] !== ids[i+1] && ids[i+1] !== ids[i+2]) idx.push(ids[i], ids[i+1], ids[i+2]); };
  if (hedge) add(new THREE.BoxGeometry(1.62, 1, .72, 3, 2, 1).toNonIndexed(), v => { const L = Math.hypot(v.x*.2, v.y, v.z) || 1; return [v.x, v.y+.5+(v.y > 0 ? hash(v.x*9, v.z)*.07 : 0), v.z*(1+hash(v.x, v.y)*.1), v.x*.2/L, v.y/L+.2, v.z/L]; });
  else for (const [x, y, z, r] of [[0, .42, 0, .52], [.34, .3, .16, .36], [-.28, .32, -.2, .38]]) add(new THREE.IcosahedronGeometry(1, 1), v => { const k = r*(.85+.3*hash(v.x*5+x, v.y*7+v.z*3)); return [x+v.x*k, Math.max(0, y+v.y*k), z+v.z*k, v.x, v.y+.3, v.z]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g;
}
function bushMaterial() {
  const m = new THREE.MeshLambertMaterial(), time = m.userData.time = { value: 0 };
  m.onBeforeCompile = s => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iV; uniform float uTime; varying vec3 vO, vEye; varying vec4 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vI=iV; transformed.xz+=position.y*.03*vec2(sin(uTime*1.6+instanceMatrix[3].x),cos(uTime*1.3+instanceMatrix[3].z));').replace('#include <project_vertex>', '#include <project_vertex>\nvEye=-mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO, vEye; varying vec4 vI; float bh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float bn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 w=fwidth(vO), q=vO+vI.z*9.; float k=clamp(1.3-(w.x+w.y+w.z)*5.,0.,1.), t=(bn(q.xy*15.)+bn(q.yz*17.+3.)+bn(q.zx*16.+7.)-1.5)*.7+.5; float rim=abs(dot(normalize(vNormal),normalize(vEye))); if(rim<.55*(t-.05)*k) discard;
 vec3 c=mix(vec3(.085,.16,.035),vec3(.14,.20,.055),fract(vI.y*.37+vI.z*.3)); c*=vI.x*(.42+.75*clamp(vO.y,0.,1.))*mix(1.,.4+1.15*t,k); float f=step(.93,bh(floor(q.xz*11.)+floor(q.y*11.)*3.))*step(4.5,vI.y)*k; diffuseColor.rgb=mix(c,vec3(.75,.35,.5),f); }`); };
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
