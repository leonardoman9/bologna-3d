// Galleria Accursio: the galleries round the Cortile d'Onore of Palazzo d'Accursio, walkable from Piazza Maggiore, from the
// portico by the Farmacia Comunale and from the west; the pharmacy and the URP can be entered. lib/galleria-{plan,arch,shops}.js.
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial } from '../lib/places-kit.js';
import * as P from '../lib/galleria-plan.js';
import { drawGalleria, solidGalleria, clearGeneric, SIDES } from '../lib/galleria-arch.js';
import { courtProps, signs, farmacia, urp, shopFrames } from '../lib/galleria-shops.js';
import { counterPanel } from '../lib/verdi-kit.js';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { frontQueue, footprintWalls } from '../lib/breach-fronts.js';

const PALACE = 149040859, FRONT = 149040845;
const DRUGS = [['Tachipirona 1000', 5.9, 'tachi'], ['Momente 200', 7.5, 'momente'], ['Vivin Z', 8.9, 'vivin'], ['Cerotti assortiti', 3.5, 'cerotti'], ['Caramelle alla propoli', 4.2, 'propoli']];
const LEAFLETS = [['Mappa del centro storico', 0, 'mappa'], ['Calendario delle mostre', 0, 'mostre'], ['Modulo per il pass', 0, 'modulo']];

export async function add(ctx) {
  const { geo } = ctx, byId = new Map(ctx.data.buildings.map(b => [b.id, b]));
  // ---- the city gives way: tile buildings as they load, the two landmark blocks now
  const previous = ctx.sift;
  ctx.sift = (name, d) => { if (previous) d = previous(name, d); if (name.startsWith('t/')) for (const v of Object.values(d)) v.b = v.b.map(P.siftTile); return d; };
  const palace = byId.get(PALACE);
  if (palace?.gf) {
    const ring = palace.p[0], open = new Set([0, 1, 2, 3, 4, 5, 6, 14, 15, 16, 17]), len = i => Math.hypot(ring[(i+1)%ring.length][0] - ring[i][0], ring[(i+1)%ring.length][1] - ring[i][1]);
    const o = [...palace.gf.o.filter(q => !open.has(q[1])), ...[...open].map(i => [0, i, 0, Math.ceil(len(i)*100)/100, i === 15 ? 5 : 4])].sort((p, q) => p[1] - q[1] || p[2] - q[2]);
    palace.gf = { d: palace.gf.d, g: palace.gf.g, f: [], q: [], i: [], o };
  }
  clearGeneric(geo, new Set([PALACE, FRONT, 149041070]));
  (ctx.handMade ||= []).push((x, z, y) => y < P.CEIL && P.inArea(x, z));
  solidGalleria(geo);
  // inside the galleries and rooms nobody is "in a building"; under their roofs there is a ceiling (rain is not heard there)
  const inBuilding = geo.inBuilding.bind(geo), ceiling = geo.ceiling.bind(geo);
  const court = (x, z) => { const [u, v] = P.local(x, z); return Math.abs(u) < P.HU + .3 && Math.abs(v) < P.HV + .3; };
  geo.inBuilding = (x, z) => P.inArea(x, z) ? null : inBuilding(x, z);
  geo.ceiling = (x, z) => P.inArea(x, z) ? (court(x, z) ? Infinity : P.CEIL) : ceiling(x, z);

  // ---- the building work
  const K = new Kit(false), G = new Ground(), root = new THREE.Group(); ctx.scene.add(root);
  for (const _ of drawGalleria(K, G)) await new Promise(r => setTimeout(r, 0));
  const stone = new THREE.Mesh(K.geometry(), placeMaterial(ctx.uniforms, {})); stone.castShadow = stone.receiveShadow = true; root.add(stone);
  const floor = new THREE.Mesh(G.geometry(), groundMaterial(ctx.uniforms)); floor.renderOrder = -5.8; floor.receiveShadow = true; root.add(floor);
  const loose = new THREE.Group(); ctx.scene.add(loose);      // never hidden: its pieces are moved by lib/indoor.js
  const atlas = courtProps(ctx, loose); signs(ctx, root, atlas);
  const rooms = new THREE.Group(); root.add(rooms);
  const farm = farmacia(ctx, loose, atlas), info = urp(ctx, loose, atlas);
  ctx.shadowsDirty = true;

  // the hands of the clock on the south front follow the time of the map
  const clock = new THREE.Group(), black = new THREE.MeshLambertMaterial({ color: '#221d18' });
  { const [x, z] = P.at(0, P.HV - .17), [x1, z1] = P.at(0, P.HV - 1.17); clock.position.set(x, 18.75, z); clock.rotation.y = Math.atan2(x1 - x, z1 - z); }
  const hand = (w, l) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, l, .02).translate(0, l/2 - .1, 0), black); clock.add(m); return m; };
  const hour = hand(.07, .48), minute = hand(.045, .68); root.add(clock);

  // ---- light: the galleries take the soft light that comes in from the court, the rooms their own lamps
  const plan = (u, v) => P.at(u, v);
  const room = (u0, u1, v0, v1, kind, window, y1 = P.CEIL + .05) => addLightRoom(plan, u0, u1, v0, v1, -.3, y1, kind, window ? { window, fill: .34 } : {});
  room(P.UW, -P.HU - .62, P.VN, P.VS, 'glazed', [1, 0]); room(P.HU + .62, P.UE, P.VN, P.VS, 'glazed', [-1, 0]);
  room(-P.HU - .62, P.HU + .62, P.VN, -P.HV - .62, 'glazed', [0, 1]); room(-P.HU - .62, P.HU + .62, P.HV + .72, P.VS, 'glazed', [0, -1]);
  room(P.UE, P.front(9.3) - .5, P.PORTAL.v0, P.PORTAL.v1, 'hall', [1, 0]);
  { const F = shopFrames(); for (const [f, S] of [[F.farm, P.FARM], [F.urp, P.URP]]) addLightRoom(f.at, -S.w, S.w, -.36 - S.d, -.36, -.3, S.h + .1, 'shop', { window: [0, 1] }); }
  // lamps in the vaults, lit at night
  for (const S of Object.values(SIDES)) { const ux = (S.q[0] - S.p[0])/S.L, uz = (S.q[1] - S.p[1])/S.L, W = S.L/S.bays;
    for (let i = 0; i < S.bays; i += 2) { const u = W*(i + .5), w = -S.d/2 - .25; ctx.lights?.add({ x: S.p[0] + ux*u - uz*w, y: 3.7, z: S.p[1] + uz*u + ux*w, color: '#ffc57a', intensity: 1.1, radius: 9, night: true }); } }
  { const [x, z] = P.at(0, 0); ctx.lights?.add({ x, y: 6, z, color: '#ffc888', intensity: .6, radius: 16, night: true }); }

  // ---- people: clerks and customers, a few sitting on the stone sofas and the benches, others walking through
  const spot = (u, v, tu, tv, o = {}) => { const [x, z] = P.at(u, v), [a, b] = P.at(tu, tv); return { x, z, yaw: Math.atan2(x - a, z - b), ...o }; };
  const shop = (F, lx, lz, tx, tz, o = {}) => { const [x, z] = F.at(lx, lz), [a, b] = F.at(tx, tz); return { x, z, yaw: Math.atan2(x - a, z - b), ...o }; };
  const [fc, uc] = [farm.counter[1], info.counter[1]];
  const clerks = [shop(farm.F, -1.2, fc - .7, -1.2, 0), shop(farm.F, 1.2, fc - .7, 1.2, 0), shop(info.F, -2, uc - .72, -2, 0), shop(info.F, 2, uc - .72, 2, 0)];
  const still = [shop(farm.F, -1.15, fc + .8, -1.15, fc), shop(farm.F, .9, -2.6, 1.6, -2.1), shop(info.F, -2, uc + .8, -2, uc), shop(info.F, S_W(P.URP), -1.92, 0, -1.92, { sit: true }),
    spot(-5, 7.62, -5, 9, { sit: true }), spot(-4.2, 10.18, -4.2, 9, { sit: true }), spot(P.UW + .47, -3, 0, -3, { sit: true }), spot(4.8, P.VN + .47, 4.8, 0, { sit: true }),
    spot(7.6, 8.1, 8.2, 7.4), spot(3.4, -3, 2.4, -2.4), spot(2.4, -2.4, 3.4, -3), spot(-6.6, -15, -6.6, -14)];
  const E = P.HU + 2.3, N = P.HV + 2.3;
  const routes = [ [[P.front(9.3) + 2, 9.3], [E, 9.3], [E, -N], [-E, -N], [-E, N], [-E, -N], [E, -N], [E, 9.3]],
    [[E, -N + .4], [E, N - .3], [0, N - .2], [-E - .6, N - .4], [-E - .6, -N + .5], [0, -N + .3]],
    [[-1.35, N - .4], [-1.35, 3], [6, .6], [7.5, -8], [6, .6], [-1.35, 3], [-1.35, N - .4], [8, N - .3]],
    [[-E + .5, -N], [-6, -8], [1.3, -1.6], [1.6, 11], [1.35, 14], [-E + .5, 13]] ];
  const walkers = routes.map((r, i) => ({ r: r.map(q => P.at(...q)), i: 1, seed: .13 + i*.211 }));
  const people = new Map();
  const make = (key, q, seed, sit) => { const h = ctx.people?.spawn?.({ x: q.x, z: q.z, yaw: q.yaw, seed, age: seed % 1 > .8 ? 2 : 1 }); if (!h) return null; h.set(q.x, q.z, q.yaw, sit ? .02 : 0); h.setPose(sit ? 'sit' : 'stand'); people.set(key, h); return h; };
  function fill(near) {
    const some = (ctx.quality ?? 2) < 2 || (ctx.density ?? 2) < 2;
    const wanted = near ? [...clerks, ...(some ? still.filter((_, i) => i % 2 === 0) : still)] : [], going = near ? walkers.slice(0, some ? 2 : 4) : [];
    for (const [k, h] of people) if (!h.alive || !wanted.includes(k) && !going.includes(k)) { if (h.alive) h.remove(); people.delete(k); }
    let made = 0;
    for (const q of wanted) if (!people.has(q) && made < 4) { make(q, q, .31 + Math.abs(q.x*1.7 + q.z*2.3) % 1, q.sit); made++; }
    for (const w of going) if (!people.has(w)) { const [x, z] = w.r[0]; w.i = 1; w.busy = false; make(w, { x, z, yaw: 0 }, w.seed, false); }
  }
  function walk() {
    for (const w of walkers) { const h = people.get(w); if (!h?.alive || w.busy || h.person.home) continue; const [x, z] = w.r[w.i % w.r.length]; w.busy = true; h.walkTo(x, z).then(() => { w.busy = false; if (Math.hypot(h.x - x, h.z - z) < 2.5) w.i++; }); }
  }

  // ---- the counters
  const panel = counterPanel(ctx), inside = (F, S) => { const [x, z] = F.to(ctx.player.x, ctx.player.z); return Math.abs(x) < S.w && z < -.3 && z > -.4 - S.d ? [x, z] : null; };
  const counters = [
    { F: farm.F, S: P.FARM, c: farm.counter, label: 'Compra al banco della Farmacia Comunale', open: () => panel.open({ title: 'Farmacia Comunale', sub: 'Piazza Maggiore', items: DRUGS, verb: 'Compra', note: 'Leggere il foglietto illustrativo.', buy: ([n, price]) => {
      const T = ctx.tobacco, st = T?.state; if (!st) return `Preso: ${n}`; if (Number.isFinite(st.money)) { if (st.money + 1e-6 < price) return 'Non hai abbastanza soldi.'; st.money = Math.round((st.money - price)*100)/100; } T.save?.(); T.refreshHud?.(); return `${n}: fatto.`; } }) },
    { F: info.F, S: P.URP, c: info.counter, label: 'Chiedi allo sportello URP', open: () => panel.open({ title: 'URP', sub: 'Comune di Bologna', items: LEAFLETS, verb: 'Prendi', note: 'Sportello informazioni.', buy: ([n]) => `${n}: ecco a lei.` }) },
  ].map(c => ({ ...c, act: { label: c.label, dist: .5, run: c.open } }));
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') return null;
    for (const c of counters) { const q = inside(c.F, c.S); if (!q) continue; const d = Math.hypot(Math.max(0, Math.abs(q[0] - c.c[0]) - 2), q[1] - c.c[1] - .36); if (d > 1.4) continue; c.act.dist = d*.4; return c.act; }
    return null;
  });

  // ---- the map: the block with its galleries, and the two rooms
  const [fx, fz] = farm.F.at(0, 1), [ux, uz] = info.F.at(0, 1), [gx, gz] = P.at(P.front(9.3) + 1, 9.3), box = (F, S) => [F.at(-S.w, -.3), F.at(S.w, -.3), F.at(S.w, -.4 - S.d), F.at(-S.w, -.4 - S.d)];
  registerVisitable(ctx, { name: 'Galleria Accursio', x: gx, z: gz, sub: 'Cortile d’Onore di Palazzo d’Accursio', poly: P.OUTLINE, h: 20.2 });
  registerVisitable(ctx, { name: 'Farmacia Comunale', x: fx, z: fz, sub: 'Piazza Maggiore', poly: box(farm.F, P.FARM), h: 0 });
  registerVisitable(ctx, { name: 'URP · Comune di Bologna', x: ux, z: uz, sub: 'Galleria Accursio', poly: box(info.F, P.URP), h: 0 });
  ctx.galleria = { at: P.at, local: P.local, npcs: people, counters };

  // the stone breaks with the walls it stands on: the three blocks of the map and the four sides of the court
  const stonework = frontQueue(ctx), owned = [PALACE, FRONT, 149041070].map(id => byId.get(id)).filter(Boolean);
  let fronted = false;
  const [cx, cz] = P.CENTRE; let tick = 1;
  return dt => {
    const c = ctx.camera.position, d = Math.hypot(c.x - cx, c.z - cz);
    if (!fronted && d < 200 && palace) { fronted = true;
      const court = Object.values(SIDES).map(S => ({ a: S.p, b: S.q, y0: -.3, y1: S.h, kind: 'wall', owner: 'galleria', building: palace }));
      stonework.add([stone], [...footprintWalls(owned, cx, cz, 120), ...court]); }
    stonework.step();
    // the shell stays drawn as far as the city's own walls round it are left out (lib/places.js builds them within 210 m)
    root.visible = d < 330; loose.visible = d < 120;
    if (!root.visible && !people.size) return;
    const t = ctx.time || 0; hour.rotation.z = -t/12*Math.PI*2; minute.rotation.z = -(t % 1)*Math.PI*2;
    walk();
    if ((tick += dt) < .5) return; tick = 0; fill(d < 85);
  };
}
const S_W = S => S.w - .45;
