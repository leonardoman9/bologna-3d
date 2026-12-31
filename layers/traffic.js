import { MODELS, parkedModel, paintOf } from '../lib/model-cars.js';
import { pose as treads, groundOf } from '../lib/treads.js';
import * as THREE from 'three';
import { Graph, HIDDEN, CAR, OLD } from '../lib/roadgraph.js';
import { Density } from '../lib/crowd-density.js';
import { trafficMult, trafficLevel } from '../lib/density.js';
import { carRadio } from '../lib/car-radio.js';
import { reverseBeep } from '../lib/reverse-beep.js';
import { Signals } from '../lib/signals.js';
import { Fleet, TYPES, T, ON, paintFor } from '../lib/vehicles.js';
import { Traffic } from '../lib/vehicles-ai.js';
import { TrafficLod } from '../lib/traffic-lod.js';
import { Driving, boxes } from '../lib/driving.js';
import { Riders } from '../lib/riders.js';
import { heldConsumable } from '../lib/held-consumable.js';
import { RoadPaint } from '../lib/roadgraph-paint.js';
import { frontLights, rearLights } from '../lib/vehicle-damage.js';
import { carLamps } from '../lib/car-lamps.js';
import { FarTraffic } from '../lib/far-traffic.js';
import { read as farData } from '../lib/far-data.js';
import { getTracks } from '../lib/tracks.js';
import { unstick, occupied } from '../lib/unstick.js';
// Puts the pieces together: road graph, lights, moving traffic, parked vehicles, driving, and one draw list for all.
const NAMES = { scooter: 'Prendi lo scooter', moto: 'Prendi la moto', bike: 'Prendi la bici', ebike: 'Prendi la bici RideBolo', cargo: 'Prendi la cargo bike', kick: 'Prendi il monopattino', van: 'Guida il furgone', lorry: 'Guida il camion', coach: 'Guida il pullman', suv: 'Guida il SUV', mini: 'Guida l’auto', hatch: 'Guida l’auto', saloon: 'Guida l’auto', estate: 'Guida l’auto', ferraresi: 'Guida l’auto' };
const hash = (x, z, k) => { const v = Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.7) * 43758.5453); return v - Math.floor(v); };

export async function add(ctx) {
  const graph = new Graph(ctx); await graph.init(); await graph.ensure(ctx.focus.x, ctx.focus.z); const tracks = await getTracks(ctx);
  const signals = new Signals(ctx, graph), traffic = new Traffic(ctx, graph, signals), fleet = new Fleet(ctx), paint = new RoadPaint(ctx, graph), driving = new Driving(ctx, traffic, graph), cam = ctx.camera; await traffic.loadRing(); const riders = ctx.riders = new Riders(ctx); riders.thing = heldConsumable(ctx);
  // Existing crowd data (same data the people layer reads) ranks how lively a spot is at mid-day; parked vehicles in the
  // liveliest places are kept first when density is low, and the cars of the centre look different from those of the outskirts.
  const crowd = await ctx.json('crowd').catch(() => null), crowdDensity = crowd ? new Density(crowd) : null;
  if (crowdDensity) crowdDensity.setHour(11);

  // Nearest real carriageway (CAR edges only, no tunnels): distance to the centreline, position along the edge and
  // distance from its ends. Used both for parked choice and for the placement audit.
  const roadNearScratch = [];
  const roadNear = (x, z, maxR) => {
    const list = graph.near(x, z, maxR, roadNearScratch); let best = null, bd = 1e9;
    for (let li = 0; li < list.length; li++) {
      const e = list[li]; if (!(e.flags & CAR) || e.flags & HIDDEN) continue;
      const p = e.p; let acc = 0, d2min = 1e9, sMin = 0;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i-2], az = p[i-1], dx = p[i] - ax, dz = p[i+1] - az, l2 = dx*dx + dz*dz, l = Math.sqrt(l2);
        const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
        const ex = x - ax - dx * u, ez = z - az - dz * u, d2 = ex*ex + ez*ez;
        if (d2 < d2min) { d2min = d2; sMin = acc + l * u; } acc += l;
      }
      if (d2min < bd * bd) { bd = Math.sqrt(d2min); best = { e, d: bd, s: sMin, end: Math.min(sMin, e.L - sMin), k: e.k, w: e.w, flags: e.flags }; }
    }
    return best;
  };
  const slotMeta = p => {
    if (p._m) return p._m; const r = roadNear(p.x, p.z, 12);
    const live = crowdDensity ? crowdDensity.at(p.x, p.z, false) : 0, kerb = !!r && r.d <= r.w / 2 + 2.4 && r.end >= 2, old = !!r && !!(r.flags & OLD);
    return p._m = { live, kerb, old, good: kerb, ord: hash(p.x, p.z, 9), prio: live * 2.5 + (kerb ? 2.2 : 0) + (p.cat === 1 ? .05 : 0) };
  };

  // ---- parked vehicles: a list of the ones around the viewer, refreshed when the viewer has moved on
  let parked = [], solid = [], solidNext = [], pxz = [1e9, 0], pver = -1, pR = 0, pDens = -1, parkedId = 0;
  const slotCand = [];
  const setup = p => {                       // looks of a parked vehicle depend only on its place
    p.id ??= -(++parkedId); p.nearLod = false;      // stable negative id (traffic ids are positive): deterministic LOD tie-break
    const h = hash(p.x, p.z, 1), g = hash(p.x, p.z, 2), old = !!p._m?.old;
    p.type = p.cat === 1 ? (g < .72 ? T.scooter : g < .9 ? T.moto : T.bike)
      : old ? (h < .22 ? T.mini : h < .60 ? T.hatch : h < .73 ? T.saloon : h < .84 ? T.estate : h < .965 ? T.suv : T.hatch)
      : (h < .19 ? T.mini : h < .55 ? T.hatch : h < .66 ? T.saloon : h < .79 ? T.estate : h < .93 ? T.suv : h < .985 || p.cat === 2 ? T.van : T.hatch);
    if (p.type === T.van && p.cat === 2) p.type = T.suv; p.t = TYPES[p.type]; p.col = paintFor(p.type, g); p.look = Math.floor(h * 90); p.slot = true; p.steer = g > .8 ? (h - .5) * .7 : 0; const s = hash(p.x, p.z, 3) - .5; if (p.cat !== 1) { p.x += -Math.sin(p.yaw) * s * .5; p.z += -Math.cos(p.yaw) * s * .5; p.yaw += s * .06; } p.roll = p.cat === 1 ? .12 : 0;
    p.m = { x: p.x, z: p.z, yaw: p.yaw, hw: p.t.hw, hl: p.t.hl, vx: 0, vz: 0, kind: p.t.kind, ref: p }; p.driver = false;
    // a parked vehicle is one of the new models
    if ((ctx.quality ?? 2) > 0) { p.model = parkedModel(p.t.hl * 2, hash(p.x, p.z, 4), ctx.carModels?.ready.size > 6 ? ctx.carModels.ready : null, (p.t.two || p.type === T.van) && p.t.n); p.paint = paintOf(hash(p.x, p.z, 6), p.model); p.hw = p.m.hw = MODELS[p.model].width / 2; p.hl = p.m.hl = MODELS[p.model].length / 2; } };
  // a parked vehicle must fit where the data put it, or close by; where it does not, the place stays empty
  const stand = p => {
    p.checked = true; const x = p.x, z = p.z, yaw = p.yaw;
    if (!unstick(ctx, p, 1.5) || (p.x !== x || p.z !== z || p.yaw !== yaw) && occupied(ctx, p)(p.x, p.z, p.yaw)) { p.gone = true; return false; }
    if (p.x !== x || p.z !== z || p.yaw !== yaw) { Object.assign(p.m, { x: p.x, z: p.z, yaw: p.yaw }); if (p.on) ctx.movers.update(p.m); }
    return true;
  };
  // whatever has been left somewhere or has come to rest after a knock is moved out of the walls, once per resting place
  const settle = v => {
    if (v.mode === 1 ? !(v.rest > .6) || (v.roll2 && !v.down) : v.mode !== 3) return;
    const c = v.stood; if (c && Math.abs(c[0] - v.x) + Math.abs(c[1] - v.z) + Math.abs(c[2] - v.yaw) + Math.abs(c[3] - v.roll) < .03) return;
    if (!ctx.tiles.ready(v.x, v.z)) return;
    const x = v.x, z = v.z, yaw = v.yaw; unstick(ctx, v, 8, occupied(ctx, v)) || unstick(ctx, v, 8); const s = v.stood || (v.stood = [0, 0, 0, 0]); s[0] = v.x; s[1] = v.z; s[2] = v.yaw; s[3] = v.roll;
    if (v.x !== x || v.z !== z || v.yaw !== yaw) traffic.sync(v);
  };
  const parkedRadius = () => ctx.quality < 1 ? 110 : ctx.mode === 'fly' ? (cam.position.y > 700 ? 0 : 420) : ctx.quality < 2 ? 170 : 240;
  const listParked = (R) => {
    const f = ctx.focus; pR = R; pxz[0] = f.x; pxz[1] = f.z; pver = graph.version; pDens = trafficLevel(ctx);
    for (let k = 0; k < parked.length; k++) parked[k].active = false;
    parked.length = 0; if (!R) return;
    slotCand.length = 0;
    for (let i = Math.floor((f.x-R)/100); i <= Math.floor((f.x+R)/100); i++) for (let j = Math.floor((f.z-R)/100); j <= Math.floor((f.z+R)/100); j++) { const l = graph.parked.get(i*8192+j); if (l) for (let k = 0; k < l.length; k++) { const p = l[k]; if (p.gone || (p.x-f.x)**2 + (p.z-f.z)**2 > R*R) continue; if (tracks.blocked(p.x, p.z, .5)) { p.gone = true; continue; }
      const m = slotMeta(p); if (!m.good && p.cat !== 2) continue; slotCand.push(p); } }
    // First the kerbside and bays near lively places, then the others; how many depends on the density choice, with
    // lively spots keeping some parked vehicles even at the lowest level.
    slotCand.sort((a, b) => b._m.prio - a._m.prio || a._m.ord - b._m.ord);
    const cap = Math.max(6, Math.round((ctx.quality < 1 ? 60 : ctx.quality < 2 ? 100 : 140) * (.25 + .78 * trafficMult(ctx))));
    const n = Math.min(cap, slotCand.length);
    for (let k = 0; k < n; k++) { const p = slotCand[k]; if (!p.t) setup(p); if (!p.checked && ctx.tiles.ready(p.x, p.z) && !stand(p)) continue; p.active = true; parked.push(p); }
  };
  // the closest ones take part in collisions: walkers, traffic and the player go round them
  const listSolid = () => { const f = ctx.focus, was = solid; solid = solidNext; solidNext = was; solid.length = 0; const r = ctx.mode === 'walk' ? 75 : 0; for (let i = 0; i < parked.length; i++) { const p = parked[i], on = p.active && !p.gone && Math.abs(p.x-f.x) < r && Math.abs(p.z-f.z) < r; if (on) { solid.push(p); if (!p.on) { p.on = true; ctx.movers.add(p.m); } } } for (let i = 0; i < was.length; i++) { const p = was[i]; if (p.on && (p.gone || !p.active || Math.abs(p.x-f.x) >= r || Math.abs(p.z-f.z) >= r)) { p.on = false; ctx.movers.remove(p.m); } } };
  // a parked vehicle that is touched or taken becomes a real one
  traffic.dropped = [];
  traffic.wake = p => { p.gone = true; if (p.on) { p.on = false; ctx.movers.remove(p.m); } const v = traffic.make(p.type, p.x, p.z, p.yaw, 0); v.col = p.col; v.look = p.look; v.mode = 3; v.driver = false; v.flags = 0; v.steer = p.steer; v.roll = p.roll; if (p.model) { v.model = p.model; v.paint = p.paint; v.hw = v.m.hw = p.hw; v.hl = v.m.hl = p.hl; } traffic.reg(v, true); traffic.drop(v, true); if (p.punch) ctx.vehiclePunch?.rekey(p, v); p.woken?.(v); return v; };
  traffic.drop = (v, on) => { const l = traffic.dropped, i = l.indexOf(v); if (on && i < 0) { l.push(v); if (l.length > 40) { let k = -1, d = 90; l.forEach((q, n) => { const e = Math.hypot(q.x - ctx.focus.x, q.z - ctx.focus.z); if (!q.keepParkedBike && !q.keptRadio && e > d && !traffic.seen(q.x, q.z)) { d = e; k = n; } }); if (k >= 0) { traffic.reg(l[k], false); l.splice(k, 1); } } } else if (!on && i >= 0) l.splice(i, 1); };
  traffic.clear = v => { for (const o of [...traffic.cars]) if (Math.hypot(o.x - v.x, o.z - v.z) < o.hl + v.hl + 1) traffic.kill(o); for (const o of [...traffic.dropped]) if (o !== v && Math.hypot(o.x - v.x, o.z - v.z) < o.hl + v.hl + 1) { traffic.reg(o, false); traffic.drop(o, false); } for (const p of parked) if (!p.gone && Math.hypot(p.x - v.x, p.z - v.z) < p.t.hl + v.hl) { p.gone = true; if (p.on) { p.on = false; ctx.movers.remove(p.m); } } };

  // ---- E next to a vehicle
  const propBikes = [];
  // a walker was knocked down: their bicycle lands beside them
  ctx.bus.on('bikedrop', d => {
    const hw = TYPES[T.bike].hw, side = Math.random() < .5 ? -1 : 1, sx = Math.cos(d.yaw) * side, sz = -Math.sin(d.yaw) * side; let x = d.x + sx * .55, z = d.z + sz * .55;
    [x, z] = ctx.geo.keepFree(x, z, hw, d.x, d.z);
    const v = traffic.make(T.bike, x, z, d.yaw, 0); v.mode = 3; v.driver = false; v.flags = 0; traffic.reg(v, true); traffic.drop(v, true);
    traffic.knock(v, (d.vx || 0) * .4 + sx * 1.2, (d.vz || 0) * .4 + sz * 1.2, side * 1.5); v.roll2 = side; v.free = true;
  });
  const pick = { label: '', dist: 0, run: null, v: null }; pick.run = () => { const v = pick.v; if (!v) return; pick.v = null; if (ctx.driver?.kind === 'walk') ctx.driver.leave(); if (v.prop === 'bike') {      // out of a walker's hands
      const hw = TYPES[T.bike].hw; const [x, z] = ctx.geo.keepFree(v.x, v.z, hw);
      if (Math.hypot(x-v.x, z-v.z) > 4) return; v.prop = null; ctx.people.panic?.(v.x, v.z, 2, 5);
      const bike = traffic.make(T.bike, x, z, v.yaw, 0); bike.mode = 3; bike.driver = false; bike.flags = 0; driving.enter(bike); return;
    } if (v.M) { // static rack bicycle becomes a normal vehicle exactly once
      const t = TYPES[T.bike], geo = ctx.geo; let x = v.x, z = v.z;
      if (!geo.free(x, z, t.hw)) [x, z] = geo.nearestFree(x, z, t.hw);
      if (Math.hypot(x-v.x, z-v.z) > 4 || !geo.free(x,z,t.hw)) { x = ctx.player.x; z = ctx.player.z; }      // no room where it stands: where one is
      if (!ctx.props?.takeBike(v)) return;
      const bike = traffic.make(T.bike, x, z, v.yaw, 0); bike.col = v.tint || bike.col; if (v.M.model) { bike.model = v.M.model; bike.paint = v.M.paint.clone(); } bike.mode = 3;      // the very bicycle one saw
      bike.driver = false; bike.flags = 0; driving.enter(bike); return;
    } driving.enter(v.slot ? traffic.wake(v) : v); };
  // Scratch for the nearest-vehicle lookup (avoid a closure and temporary arrays every time the action is asked for)
  const act = { best: null, bd: 2.4, px: 0, pz: 0 };
  const considerAction = (o, q) => {
    const dx = act.px - q.x, dz = act.pz - q.z; if (dx*dx + dz*dz > Math.max(60, (q.hl + 3) ** 2)) return;
    const f = Math.abs(dx*Math.sin(q.yaw) + dz*Math.cos(q.yaw)) - q.hl, r = Math.abs(dx*Math.cos(q.yaw) - dz*Math.sin(q.yaw)) - q.hw, d = Math.hypot(Math.max(f, 0), Math.max(r, 0));
    if (d < act.bd) { act.bd = d; act.best = o; }
  };
  const vehicleAction = () => {
    if (ctx.driver && ctx.driver.kind !== 'walk') return null; const P = ctx.player, down = !!ctx.driver; if (down && !(ctx.binari?.state.y > -9)) return null;      // on foot below the street, only what is down there (the Alta Velocità is far below the lane)
    let best = null, bd = 2.4; act.best = null; act.bd = 2.4; act.px = P.x; act.pz = P.z;
    // a rider can be pulled off on the move
    const cars = traffic.cars; for (let i = 0; i < cars.length; i++) { const v = cars[i]; if (!v.hid && !v.burnt && Math.hypot(v.vx, v.vz) < (v.t.two ? 9 : 4.5)) considerAction(v, v.m); }
    const dropped = traffic.dropped; for (let i = 0; i < dropped.length; i++) { const v = dropped[i]; if (!v.burnt && !!v.deep === down && Math.hypot(v.vx, v.vz) < 4.5) considerAction(v, v.m); } for (let i = 0; i < solid.length; i++) { const p = solid[i]; if (!p.gone && !down) considerAction(p, p.m); }
    const beside = !down && ctx.props?.bikesNear?.(P.x, P.z, 3, propBikes); if (beside) for (let i = 0; i < beside.length; i++) { const p = beside[i], d = Math.max(0, Math.hypot(p.x-P.x,p.z-P.z)-.45); if (d < act.bd) { act.bd = d; act.best = p; } }
    // somebody pushing a bicycle: it can be taken from their hands, or from beside them once they are down
    const people = !down && ctx.people?.list; if (people) for (let i = 0; i < people.length; i++) { const p = people[i]; if (p.prop !== 'bike' || !p.on || p.hidden) continue; const d = Math.max(0, Math.hypot(p.x-P.x,p.z-P.z)-.6); if (d < act.bd) { act.bd = d; act.best = p; } }
    best = act.best; bd = act.bd;
    if (!best) return null; pick.v = best; pick.dist = bd; if (best.prop === 'bike') { pick.label = 'Prendi la bici'; return pick; } if (best.M) { pick.label = 'Prendi la bici'; return pick; } const t = best.t; pick.label = best.taxi ? 'Guida il taxi' : best.fire !== undefined ? 'Sali: attento, brucia!' : t.n === 'ebike' && best.battery != null ? `${NAMES[t.n]} · ⚡ ${Math.round(best.battery)}%` : NAMES[t.n] || 'Guida'; return pick;
  };
  vehicleAction.vehicle = true; ctx.actions.push(vehicleAction);

  traffic.pickDown = () => { for (const f of [...ctx.actions]) { if (f.vehicle) { const a = f(); if (a) a.run(); } } };

  // ---- somebody thrown out of the car, only if no people layer shows them
  let fallen = null; const figure = () => { const g = new THREE.Group(), m = c => new THREE.MeshLambertMaterial({ color: c }), a = (geo, c, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m(c)); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); }; a(new THREE.CapsuleGeometry(.17, .38, 3, 8), '#3f5f86', 0, 1.12, 0); a(new THREE.SphereGeometry(.115, 10, 8), '#c9946f', 0, 1.62, 0); a(new THREE.SphereGeometry(.122, 10, 6), '#2d2119', 0, 1.66, .02); for (const q of [1, -1]) { a(new THREE.CapsuleGeometry(.075, .62, 3, 6), '#2e3442', q*.09, .44, 0); a(new THREE.CapsuleGeometry(.05, .46, 3, 6), '#3f5f86', q*.23, 1.08, 0); } const h = new THREE.Group(); h.add(g); h.rotation.order = 'YXZ'; ctx.scene.add(h); return h; };
  ctx.bus.on('eject', d => { if (ctx.people?.spawn || (ctx.bus.h.get('eject') || []).length > 1) return; fallen ||= figure(); fallen.visible = true; fallen.position.set(d.x, 0, d.z); fallen.rotation.y = d.yaw || 0; fallen.d = { t: 0, vx: d.vx, vz: d.vz }; });
  const moveOut = [0, 0];
  const showFallen = dt => { const d = fallen?.d; if (!d) return; d.t += dt; const p = fallen.position, k = d.t < .35 ? d.t / .35 : d.t < 2.4 ? 1 : Math.max(0, 1 - (d.t - 2.4) / 1.1), s = Math.exp(-d.t * 2.5) * dt; ctx.geo.move(p.x, p.z, d.vx * s, d.vz * s, .3, undefined, moveOut); p.x = moveOut[0]; p.z = moveOut[1]; fallen.rotation.x = -k * 1.5; p.y = k * .16; if (d.t > 3.6) { const w = 1.5 * dt, y = fallen.rotation.y; ctx.geo.move(p.x, p.z, -Math.sin(y) * w, -Math.cos(y) * w, .3, undefined, moveOut); p.x = moveOut[0]; p.z = moveOut[1]; p.y = Math.abs(Math.sin(d.t * 7)) * .03; } if (d.t > 9 && !traffic.seen(p.x, p.z) || d.t > 40) { fallen.visible = false; fallen.d = null; } };

  // ---- the pretend traffic far off (lib/far-traffic.js): not with ?zona=, which has no far city
  let farCars = null; const farState = { x: 0, z: 0, cx: 0, cz: 0, cy: 0, night: 0, quality: 2, hour: 12, density: 1, radius: 290, open: false, mode: 'walk', beyond: 0, fog: 0, reach: 1e9 };
  ctx.bus.on('bang', e => farCars?.bang(e.x, e.z));
  // the two change hands: a far car that comes near is made real, a real one let go for its distance goes on as a far one
  const look = { model: null, paint: null, col: null, taxi: false };
  const adopt = c => {
    const F = farCars, x = F.x[c], z = F.z[c], e = F.edge[c]; if (!traffic.seen(x, z)) return false;
    look.model = F.model[c]; look.paint = F.paint[c]; look.col = F.col[c]; look.taxi = !!F.taxi[c];
    return !!traffic.adopt(F.D.id[e], x, z, F.dir[c], F.lane[c], F.D.kmh[e] / 3.6, F.type[c], F.seed[c], look);
  };
  if (!ctx.zone) fetch(new URL('../data/traffic-far.bin', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))).then(b => { ctx.farTraffic = farCars = traffic.far = new FarTraffic(farData(b), (x, z) => ctx.geo.roadFloor?.(x, z)); farCars.adopt = adopt; }).catch(e => console.warn('far traffic', e.message));
  let beyondT = 0;
  const stepFar = (dt, points) => {
    if (!farCars || !points || !ctx.farReady || ctx.indoor || ctx.deep) return;      // (before the far city stands, the lamps would be seen through it)
    const s = farState; s.x = ctx.focus.x; s.z = ctx.focus.z; s.cx = cam.position.x; s.cz = cam.position.z; s.cy = cam.position.y; s.night = night; s.quality = ctx.quality ?? 2; s.hour = ctx.time; s.density = trafficMult(ctx);
    s.radius = traffic.radius; s.mode = ctx.mode; s.open = !!ctx.gfx?.isOpen?.();
    const W = ctx.weather?.now; s.fog = W?.fog || 0; s.reach = W?.far || 1e9;
    if ((beyondT -= dt) < 0) { beyondT = 1; const H = s.radius + 130, cars = traffic.cars; let n = 0; for (let i = 0; i < cars.length; i++) { const v = cars[i]; if (!v.t.two && (v.x - s.x) ** 2 + (v.z - s.z) ** 2 > H * H) n++; } s.beyond = n; }      // the real ones out there count
    farCars.update(ctx.paused || traffic.paused ? 0 : Math.min(dt, .05), s, points);
  };

  // ---- drawing
  const fwd = new THREE.Vector3(), lamps = [], lodSel = new TrafficLod(1024), lodV = new Array(1024); let solidT = 0, graphT = 0;
  // First pass of each frame: same frustum test as draw(); the detailed quota is chosen before anything is drawn
  const collect = (v, x, z) => {
    const p = cam.position, dx = x - p.x, dz = z - p.z, d = Math.sqrt(dx*dx + dz*dz + p.y*p.y); if (d > 14 && dx*fwd.x + dz*fwd.z < -(p.y + 9)) return; if (d > 30 && (dx*fwd.x + dz*fwd.z) < d * tight - p.y - 8) return;
    const k = lodSel.add(v.id, d, !!v.t.two, !!v.nearLod); if (k >= 0) lodV[k] = v;
  };
  const draw = (v, x, z, yaw, two) => {
    const p = cam.position, dx = x - p.x, dz = z - p.z, d = Math.sqrt(dx*dx + dz*dz + p.y*p.y); if (d > 14 && dx*fwd.x + dz*fwd.z < -(p.y + 9)) return; if (d > 30 && (dx*fwd.x + dz*fwd.z) < d * tight - p.y - 8) return;
    if (v !== driving.v && !(v.flags & ON.DRIVER) && v.flags) v.flags &= ~(ON.LIGHTS | ON.BRAKE);      // nobody at the wheel: lamps off
    const lod = v.nearLod ? 0 : 1;
    // on steps (lib/treads.js) the body is lifted and tipped on top of what the road and the springs give it
    treads(ctx.geo, v, frame, d);
    // the ground under a vehicle: asked once, and by the parked ones only now and then
    if (!v.slot || v.fl === undefined || ((frames + ++asked) & 15) === 0) v.fl = ctx.geo.vfloor(v,x,z);
    const fl = v.fl, y0 = v.y, p0 = v.pitch, r0 = v.rollS, lifted = v.stepY || v.stepP || v.stepR; if (lifted) { v.y = (y0 || 0) + v.stepY; v.pitch = (p0 || 0) + v.stepP; v.rollS = (r0 || 0) + v.stepR; }
    if (v.model && MODELS[v.model]?.upright) v.roll = 0;      // on three wheels one does not lean
    fleet.put(v, lod, x, (v.y || 0) + fl, z, yaw); if (v.act) v.act(d); else if ((v.flags & ON.DRIVER || !v.t.two && v.shotHealth?.driver <= 0) && !v.slot) { riders.put(v, d, clock); if (!v.t.two && d < 34 && v.look % 4 === 1 && v !== driving.v) riders.passenger(v, d, clock); }
    if (d < 40 && !v.t.two && v.shotHealth && clock - (v.lastShotBleed || 0) > .8) {
      v.lastShotBleed = clock;
      for (let h = 0; h < 2; h++) {
        const health = h ? v.shotHealth.passenger : v.shotHealth.driver, key = h ? v.m : v.dr || v;
        if (health == null || health >= 60) continue; const q = riders.look(key); if (!q) continue;
        ctx.people?.blood?.drop?.(q.x, q.row[1] + 1.15 * q.scale - (ctx.geo.height?.(q.x,q.z) || 0), q.z, 0, -.2, 0, ctx.geo.floor?.(q.x,q.z,q.row[1] - (ctx.geo.height?.(q.x,q.z) || 0)) || 0, .012);
      }
    }
    if (lifted) { v.y = y0; v.pitch = p0; v.rollS = r0; }
    const gr = groundOf(ctx.geo, v);
    fleet.quad(fleet.sh, x, .025 + fl + gr, z, yaw, v.t.hw + .32, v.t.hl + .28, shade * (v.air ? Math.max(.35, 1 - v.air) : 1)); if (night > .05 && v.flags) glow(v, x, z, yaw, d, (v.y || 0) + fl + gr);
  };
  const at = [0, 0, 0];
  // Real light from the lamps (lib/near-lights.js): two headlamps for the player's vehicle, one in the middle for the others, and what brakes ahead reddens the car behind
  const shine = (v, x, y, z, yaw, d) => {
    const N = ctx.near, t = v.t, f = v.flags, s = Math.sin(yaw), c = Math.cos(yaw), mine = v === driving.v, tilt = Math.abs(v.tip?.a || 0); if (!N?.on || d > 110) return 0; let k = 0;
    if (f & ON.LIGHTS && tilt < 1.2) { const L = v.near ||= {}, two = t.two || t.head.length < 2, xenon = (v.seed0 ?? (v.seed0 = Math.random())) > .7, model = !!v.model, h0 = model ? Math.min(.95, .42 * (v.t.h || 1.5)) : t.head[0][1], nose = model ? v.hl : -t.head[0][2];
      for (let i = mine && !two ? -1 : 0; i <= (mine && !two ? 1 : 0); i += 2) {
        const l = two || i ? frontLights(v, i) : frontLights(v, -1) || frontLights(v, 1); if (!l) { if (!i) break; continue; } const half = !i && !two && frontLights(v, -1) !== frontLights(v, 1);
        // other cars have dipped beams, half as strong as the player's: one stopped behind the eye must not turn the street into day
        const h = L[i] ||= N.light({ kind: 'beam', color: t.kind === 'bike' ? '#fff0d8' : xenon ? '#eef2ff' : '#ffe0b4', reach: t.kind === 'bike' ? 14 : two ? 26 : 38, power: t.kind === 'bike' ? 2.5 : mine ? (two ? 8 : 9) : two ? 3.5 : 4, wide: two ? .55 : .66, first: mine ? 3 : 0, owner: v });
        const side = i * v.hw * .72; h.x = x - s * (nose + .05) + c * side; h.z = z - c * (nose + .05) - s * side; h.y = y + h0 + (v.pitch || 0) * nose; h.yaw = yaw;
        N.show(h, night * (half ? .5 : 1)); k = Math.max(k, h.k); if (!i) break; } }
    if (f & (ON.LIGHTS | ON.BRAKE) && d < 45 && t.kind !== 'bike' && tilt < 1.2 && (rearLights(v, -1) || rearLights(v, 1)) && f & ON.BRAKE) {
      const h = v.nearBrake ||= N.light({ kind: 'beam', color: '#ff1c0c', reach: 8, power: 3, wide: 1.3 }); h.x = x + s * (v.hl + .08); h.z = z + c * (v.hl + .08); h.y = y + .8; h.yaw = yaw + Math.PI; N.show(h, night); }
    return k;
  };
  const glow = (v, x, z, yaw, d, y) => {        // lamps at night: halos on the lenses, a pool of light on the road ahead of the closer ones
    if (!(v.flags & (ON.LIGHTS | ON.BRAKE))) return; const real = shine(v, x, y, z, yaw, d); if (v.driver === false && v !== driving.v) return; const s = Math.sin(yaw), c = Math.cos(yaw), t = v.t, f = v.flags, one = t.head.length < 2;
    // the pool starts at the lamps and follows the road (the terrain shader drapes it); a broken lamp takes its half with it
    if (fleet.last && f & ON.LIGHTS && d < 130 && t.kind !== 'bike' && Math.abs(v.rollS || 0) < .6) {
      const l = !one && frontLights(v, -1), r = !one && frontLights(v, 1), half = one ? frontLights(v) : l !== r;
      if (l || r || half) { const nose = -t.head[0][2], len = 6.5, side = one || !half ? 0 : (r ? 1 : -1) * t.head[1][0], ahead = nose + len - .2;
        fleet.quad(fleet.beam, x - s * ahead + c * side, .04 + ctx.geo.vfloor(v,x,z) + groundOf(ctx.geo, v), z - c * ahead - s * side, yaw, t.two ? 1.5 : half ? 2 : 3, len, (1 - real) * night * (t.two ? .26 : .3)); }
    }
    // lenses at every distance, for the light shapes and for the downloaded models (lib/car-lamps.js)
    const inside = v === driving.v && driving.first && !fleet.last;      // from the wheel of a model its own halos would show through the dashboard
    if (!inside && (fleet.last || v.model && fleet.models.ready?.has(v.model))) carLamps(fleet, ctx.carPoints, v, x, y, z, yaw, d, cam.position.x, cam.position.z, night, ctx.carPoints?.mist.value, ctx.halos, frame);
  };
  let clock = 0, shown = 0, frames = 0, asked = 0, shade = .5, night = 0, tight = 0;
  // The player's own headlamps also light walls and people: a beam (no halo, the lenses have theirs) from the nose
  let own = null; const ownLight = () => {
    const v = driving.v, t = v?.t, on = v && !ctx.near?.on && v.flags & ON.LIGHTS && ctx.lights && frontLights(v) && Math.abs(v.rollS || 0) < .6;
    if (!on) { if (own) { own.remove(); own = null; } return; }
    own ||= ctx.lights.add({ x: v.x, y: .7, z: v.z, color: '#ffe2b0', radius: t.kind === 'bike' ? 9 : 20, spread: .45, night: true });
    const q = t.head[0], s = Math.sin(v.yaw), c = Math.cos(v.yaw), ahead = -q[2] - .2;
    own.x = v.x - s * ahead; own.z = v.z - c * ahead; own.y = q[1] + ctx.geo.vfloor(v,v.x,v.z) + groundOf(ctx.geo, v); own.yaw = v.yaw;
    own.intensity = t.kind === 'bike' ? .7 : t.two || frontLights(v, -1) && frontLights(v, 1) ? 1.6 : .8;
  };

  // a walker cannot pass through cars: step aside, along walls if need be
  const body = { x: 0, z: 0, yaw: 0, hw: .3, hl: .3 }, near = [], hitO = { d: 0, nx: 0, nz: 0, x: 0, z: 0 };
  const pushWalker = () => { if (ctx.mode !== 'walk' || ctx.driver || !ctx.walker) return; const P = ctx.player; if (P.lift > 1.3 || P.perched) return; body.x = P.x; body.z = P.z; let moved = false; const list = ctx.movers.near(P.x, P.z, 7, near); for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.kind === 'ped' || m.kind === 'bus' || m.kind === 'tram' || m.ref?.deep || ctx.geo.apart?.(null, m)) continue; body.yaw = m.yaw; if (!boxes(body, m, hitO)) continue; ctx.geo.move(body.x, body.z, hitO.nx * Math.min(hitO.d, .4), hitO.nz * Math.min(hitO.d, .4), .4, undefined, moveOut); body.x = moveOut[0]; body.z = moveOut[1]; moved = true; } if (moved) { const w = ctx.walker.get(); ctx.walker.set(body.x, body.z, w.yaw, w.pitch); P.x = body.x; P.z = body.z; } };

  // On-demand placement audit for tests and telemetry (no work per frame: it only runs when called). Returns:
  //   count, motor, bikes, riders, dropped  active traffic vehicles (traffic.cars, plus woken vehicles in dropped)
  //   moving        active traffic vehicles actually rolling
  //   parked        parked slot vehicles currently around the player (cars and two-wheelers, not gone/taken)
  //   onRoad        active vehicles within a carriageway corridor (CAR edge half-width + 2.5 m)
  //   inBuilding    active vehicles whose centre is inside a building footprint
  //   offRoad       active vehicles outside every carriageway (count - onRoad)
  //   minSpacing    minimum centre-to-centre distance between two active vehicles (999 if fewer than two)
  //   closePairs    active pairs closer than 2.2 m centre-to-centre
  //   overlaps      active pairs whose oriented boxes intersect by more than 0.15 m
  //   parkedOnEdge  parked vehicles at a kerb/bay of a carriageway (clear of building footprints)
  //   parkedBad     parked vehicles in buildings/walls, with no kerb/bay (unless a bay cat 2), or overlapping (< 0.45 m)
  //   mainCount, mainRoadShare  active vehicles on main roads (class >= tertiary, k >= 7) and their share of count
  //   inView, parkedInView  vehicles inside the camera frustum right now
  //   spawnedInView, despawnedInView  cumulative counters of spawns/despawns that were in sight (0 or near 0)
  const auditHit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, auditP = new THREE.Vector3();
  const auditInFrustum = (x, z) => {
    auditP.set(x, .8, z).project(cam);
    return auditP.z > -1 && auditP.z < 1 && auditP.x >= -1 && auditP.x <= 1 && auditP.y >= -1 && auditP.y <= 1;
  };
  traffic.audit = () => {
    cam.updateMatrixWorld();
    const cars = traffic.cars, n = cars.length, out = { density: ctx.density ?? null, trafficDensity: trafficLevel(ctx), quality: ctx.quality ?? null, target: traffic.target, radius: traffic.radius };
    out.count = n; out.dropped = traffic.dropped ? traffic.dropped.length : 0;
    let motor = 0, bikes = 0, riders = 0, moving = 0, onRoad = 0, inBuilding = 0, main = 0, inView = 0;
    let motorOnRoad = 0, motorMain = 0, motorInBuilding = 0;
    for (let i = 0; i < n; i++) {
      const v = cars[i];
      const isMotor = !v.t.two; if (v.onRing) riders++; if (v.t.kind === 'bike') bikes++; if (isMotor) motor++;
      if (v.mode === 0 && (v.v > .5 || Math.hypot(v.vx, v.vz) > .25)) moving++;
      const r = roadNear(v.x, v.z, 16), on = !!r && r.d <= r.w / 2 + 2.5;
      if (on) { onRoad++; if (r.k >= 7) main++; if (isMotor) { motorOnRoad++; if (r.k >= 7) motorMain++; } }
      if (!v.hid && ctx.geo.inBuilding(v.x, v.z)) { inBuilding++; (out.inside ||= []).push([v.t.kind, v.key, +v.x.toFixed(1), +v.z.toFixed(1), +(v.v || 0).toFixed(1), v.mode, v.onRing ? 'ring' : '', v.over ? 'over' : '', +(v.age || 0).toFixed(1)].join(' ')); if (isMotor) motorInBuilding++; }
      if (auditInFrustum(v.x, v.z)) inView++;
    }
    out.motor = motor; out.bikes = bikes; out.riders = riders;
    out.moving = moving; out.onRoad = onRoad; out.inBuilding = inBuilding; out.offRoad = n - onRoad;
    out.motorOnRoad = motorOnRoad; out.motorOffRoad = motor - motorOnRoad; out.motorInBuilding = motorInBuilding; out.motorMainShare = motor ? motorMain / motor : 0;
    out.mainCount = main; out.mainRoadShare = n ? main / n : 0; out.inView = inView;
    out.minSpacing = 999; out.closePairs = 0; out.overlaps = 0; out.motorMinSpacing = 999; out.motorClosePairs = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = cars[i], b = cars[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (d < out.minSpacing) out.minSpacing = d;
      if (d < 2.2) out.closePairs++;
      if (!a.t.two && !b.t.two) { if (d < out.motorMinSpacing) out.motorMinSpacing = d; if (d < 2.2) out.motorClosePairs++; }
      if (d < a.hl + b.hl + a.hw + b.hw && boxes(a, b, auditHit) && auditHit.d > .15) out.overlaps++;
    }
    const plist = parked; let pc = 0, onEdge = 0, bad = 0, pInView = 0; const live = [];
    for (let i = 0; i < plist.length; i++) {
      const p = plist[i]; if (p.gone) continue; pc++; live.push(p);
      const r = roadNear(p.x, p.z, 14), edge = !!r && r.d <= r.w / 2 + 2.4 && r.end >= 2;
      const inB = !!ctx.geo.inBuilding(p.x, p.z), wall = ctx.geo.wallDistance(p.x, p.z, 1) < .25;
      if (edge && !inB) onEdge++;
      if (inB || wall || (!edge && p.cat !== 2)) bad++;
      if (auditInFrustum(p.x, p.z)) pInView++;
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j]; if ((a.x - b.x)**2 + (a.z - b.z)**2 < .45 * .45) bad++; }
    out.parked = pc; out.parkedOnEdge = onEdge; out.parkedBad = bad; out.parkedInView = pInView;
    out.spawnedInView = traffic.stats.spawnedInView || 0; out.despawnedInView = traffic.stats.despawnedInView || 0;
    return out;
  };
  ctx.traffic = Object.assign(traffic, { graph, signals, fleet, driving, get parkedNear() { return parked; } });
  traffic.simulate = (dt, on = true) => { signals.update(dt); if (on) traffic.step(dt); const dropped = traffic.dropped, cars = traffic.cars; for (let i = 0; i < dropped.length; i++) { const v = dropped[i]; if (v.mode === 1) { traffic.slide(v, dt); if (v.rest > .5 && (!v.roll2 || v.down)) v.mode = 3; } } for (let i = 0; i < dropped.length; i++) settle(dropped[i]); for (let i = 0; i < cars.length; i++) if (cars[i].mode) settle(cars[i]); };
  traffic.paused = false;
  let frame = .016;
  const radios = carRadio(ctx); ctx.carRadio = radios; const beeper = ctx.reverseBeep = reverseBeep(ctx);
  return (dt, now) => {
    radios.update(dt); beeper.update(dt, driving.v);
    frame = dt;
    if ((graphT -= dt) < 0) { graphT = .4; const v = driving.v; if (v) { graph.ensure(ctx.focus.x + v.vx * 5, ctx.focus.z + v.vz * 5, 520); ctx.tiles.ensure(v.x + v.vx * 7, v.z + v.vz * 7); } else graph.ensure(ctx.focus.x, ctx.focus.z); }
    const parkedReach = parkedRadius();
    if (Math.hypot(ctx.focus.x - pxz[0], ctx.focus.z - pxz[1]) > 22 || pver !== graph.version || pR !== parkedReach || pDens !== trafficLevel(ctx)) listParked(parkedReach);
    if ((solidT -= dt) < 0) { solidT = .3; listSolid(); }
    if (!traffic.paused) traffic.simulate(dt); pushWalker(); showFallen(dt); ownLight(); paint.update();
    cam.getWorldDirection(fwd); const l = Math.hypot(fwd.x, fwd.z) || 1; fwd.x /= l; fwd.z /= l; const hf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); tight = Math.cos(Math.min(1.5, hf + .12)); if (fwd.y < -.7) tight = -2; night = ctx.uniforms.uNight.value; shade = .52 - night * .15;
    shown = 0; asked = 0; frames++; clock = now; riders.begin(); driving.board.update(dt); fleet.begin(); const far = ctx.carPoints; if (far) far.n = 0;
    stepFar(dt, far);
    // Level of detail as a deterministic quota over the vehicles inside the frustum (lib/traffic-lod.js): at most the
    // quality cap detailed, two-wheelers at 0.7x, 1.15x exit band, incumbents keep a 15% edge. No self-driven near0 any more.
    const cars = traffic.cars, dropped = traffic.dropped, parkedDrawn = cam.position.y < 750;
    lodSel.begin(ctx.quality);
    for (let i = 0; i < cars.length; i++) { const v = cars[i]; if (!v.hid) collect(v, v.x, v.z); }
    for (let i = 0; i < dropped.length; i++) { const v = dropped[i]; collect(v, v.x, v.z); }
    if (driving.v) collect(driving.v, driving.v.x, driving.v.z);
    if (parkedDrawn) for (let i = 0; i < parked.length; i++) { const p = parked[i]; if (!p.gone) collect(p, p.x, p.z); }
    shown = lodSel.solve();
    for (let k = 0; k < lodSel.count; k++) lodV[k].nearLod = lodSel.near(k) === 1;
    for (let i = 0; i < cars.length; i++) { const v = cars[i]; if (!v.hid) draw(v, v.x, v.z, v.yaw); }
    for (let i = 0; i < dropped.length; i++) { const v = dropped[i]; draw(v, v.x, v.z, v.yaw); }
    if (driving.v) draw(driving.v, driving.v.x, driving.v.z, driving.v.yaw);
    if (parkedDrawn) for (let i = 0; i < parked.length; i++) { const p = parked[i]; if (!p.gone) draw(p, p.x, p.z, p.yaw); }
    fleet.end(); riders.end(); if (far) { far.upload(); far.mesh.visible = far.n > 0; }
    ctx.vehiclePunch?.update();      // alarms and the marks of fists, on the vehicles just moved
  };
}
