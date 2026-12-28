// The bars of Piazza Maggiore (lib/caffe-data.js): a walk-in room behind a wooden front in the wall of the palace, tables
// outside, people inside and out, a barista, a waiter, and ordering at the counter or at a table (layers/food.js).
// Local frame of a bar: origin on the wall, +z into the building, so the terrace is at negative z.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { BARS } from '../lib/caffe-data.js';
import { material, scaleSurfaceUV } from '../lib/interior.js';
import { addRoom, updateRooms, merge as mergeRoom, lampLit } from '../lib/openings.js';
import { shopFront, signTexture } from '../lib/shopfront.js';
import { registerVisitable } from '../lib/visitabili.js';
import { indoorProps, carveProps } from '../lib/indoor.js';
import { getTracks } from '../lib/tracks.js';
import { closest } from '../lib/geo.js';
import { BUSKERS } from '../lib/busker-spots.js';
import { merge } from '../lib/merge.js';
import { POSE, K } from '../lib/people-pose.js';
import { sitting } from '../lib/sit.js';
import { zoneCull } from '../lib/far-cull.js';

const NONE = 4096, D = 4.6, H = 3.15, FLOOR = .065, NEAR = 75, FAR = 100;
const DRINKS = { vino: '#6d1226', spritz: '#f0641c', birra: '#d98a1c', caffe: '#3a1d10' };

export async function add(ctx) {
  const { scene, geo, camera } = ctx;
  await Promise.all([[0, -30], [30, 20]].map(([x, z]) => ctx.tiles.ensure(x, z, 120).catch(() => {})));
  const H0 = (x, z) => geo.height?.(x, z) ?? 0;
  const zones = [];                                   // where the terraces and rooms are: other layers keep their furniture away

  // ---- the furniture: one geometry and one instanced mesh for each kind of piece, outside; the rooms have their own
  const cyl = (r0, r1, h, x, y, z, seg = 16) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const flat = list => merge(list.map(g => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); return n; }));
  const SHAPES = {
    // a chair looks towards -z, its back is behind the sitter (+z)
    seat: () => flat([box(.42, .05, .42, 0, .455, 0), box(.4, .09, .035, 0, .86, .2), box(.4, .06, .03, 0, .66, .2)]),
    legs: () => flat([...[-.18, .18].flatMap(x => [box(.035, .44, .035, x, .22, -.18), box(.035, .9, .035, x, .45, .2)])]),
    top: () => cyl(.34, .34, .035, 0, .74, 0, 24),
    foot: () => flat([cyl(.035, .035, .72, 0, .36, 0, 8), cyl(.22, .24, .035, 0, .018, 0)]),
    cup: () => flat([cyl(.036, .027, .075, 0, .038, 0, 10), cyl(.062, .045, .01, 0, .005, 0, 14)]),
    glass: () => flat([cyl(.04, .032, .09, 0, .085, 0, 10), cyl(.006, .006, .04, 0, .022, 0, 6), cyl(.03, .034, .006, 0, .003, 0, 10)]),
    stool: () => flat([cyl(.17, .17, .055, 0, .74, 0), cyl(.03, .03, .72, 0, .36, 0, 8), cyl(.2, .21, .025, 0, .013, 0), new THREE.TorusGeometry(.13, .014, 6, 18).rotateX(Math.PI/2).translate(0, .28, 0)]),
    base: () => cyl(.3, .32, .09, 0, .045, 0),
    pole: () => cyl(.028, .028, 2.4, 0, 1.29, 0, 8),
    canopy: () => flat([new THREE.ConeGeometry(1.25, .42, 8, 1, true).translate(0, 2.55, 0), new THREE.CylinderGeometry(1.25, 1.25, .14, 8, 1, true).translate(0, 2.27, 0), cyl(.03, .05, .12, 0, 2.8, 0, 6)]),
  };
  // Instanced pieces under one group. `base`: floor level of a room (null: on the ground outside)
  function kit(group, base) {
    const kinds = new Map(), specs = [];
    const piece = (kind, color, x, y, z, ry) => {
      let k = kinds.get(kind); if (!k) kinds.set(kind, k = []);
      k.push({ x, y, z, ry, color }); return { kind, i: k.length - 1 };
    };
    return {
      piece, specs, prop(parts, mass, extra) {
        const kinds = parts.map(p => p.kind), mat = kinds.some(k => k === 'cup' || k === 'glass') ? 'ceramic' : kinds.some(k => k === 'canopy') ? 'cloth' : kinds.some(k => k === 'top' || k === 'foot' || k === 'base' || k === 'pole') && !kinds.includes('seat') && !kinds.includes('stool') ? 'metal' : 'wood';
        specs.push({ parts, mass, mat, ...extra }); return specs.length - 1;
      },
      build() {
        const meshes = new Map(), o = new THREE.Object3D(), col = new THREE.Color();
        for (const [kind, list] of kinds) {
          const g = SHAPES[kind](); if (base !== null) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(NONE + base), 1));
          const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: kind === 'canopy' ? THREE.DoubleSide : THREE.FrontSide, emissive: base !== null ? '#2a1a0c' : '#000000' }), list.length);
          list.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.set(q.color)); });
          m.castShadow = base === null; m.receiveShadow = true; m.frustumCulled = false; group.add(m); meshes.set(kind, m);
        }
        const all = specs.map(s => ({ ...s, instances: s.parts.map(p => [meshes.get(p.kind), p.i]) }));
        return carveProps(ctx, group, all);
      },
    };
  }

  // where a table may stand: free ground, not on a road or the rails, clear of the other tables and of the musicians
  const tracks = await getTracks(ctx), taken = [];
  const carRoad = (x, z) => { for (const { a, b, s } of geo.roads.near(x, z, 6)) { if (/pedestrian|footway|path|steps|cycleway/.test(s.k)) continue; const [u, v] = closest(x, z, a, b); if (Math.hypot(x - u, z - v) < 3.2) return true; } return false; };
  const roomFor = (x, z, r = .7) => geo.free(x, z, r) && !carRoad(x, z) && !tracks.blocked(x, z, 1) && !(r > .5 && taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 2.1)) && !BUSKERS.some(t => Math.hypot(t.x - x, t.z - z) < 6);

  // ---- a bar
  const outside = new THREE.Group(); scene.add(outside);
  const out = kit(outside, null);
  const bars = BARS.map((def, bi) => {
    const [nx, nz] = def.inward, ax = def.b[0] - def.a[0], az = def.b[1] - def.a[1], L = Math.hypot(ax, az);
    const wallX = def.a[0] + ax/L*def.t - nx*.08, wallZ = def.a[1] + az/L*def.t - nz*.08, yaw = Math.atan2(nx, nz), c = Math.cos(yaw), s = Math.sin(yaw), W = def.W;
    const wp = (lx, lz) => [wallX + lx*c + lz*s, wallZ - lx*s + lz*c], local = (x, z) => [(x - wallX)*c - (z - wallZ)*s, (x - wallX)*s + (z - wallZ)*c];
    let base = H0(wallX, wallZ); for (let lx = -W/2; lx <= W/2; lx += W/4) for (let lz = 0; lz <= D; lz += D/3) base = Math.max(base, H0(...wp(lx, lz)));
    const b = { ...def, i: bi, wallX, wallZ, yaw, c, s, wp, local, base, name: def.name };
    const g = new THREE.Group(); g.position.set(wallX, 0, wallZ); g.rotation.y = yaw; scene.add(g); b.g = g;
    const ground = m => { const a = new Float32Array(m.geometry.attributes.position.count).fill(NONE + base); m.geometry.setAttribute('aGround', new THREE.BufferAttribute(a, 1)); m.receiveShadow = true; return m; };
    const mats = new Map(), M = (kind, color) => { const k = kind + color + (target === g ? '' : 'r'); let m = mats.get(k); if (!m) mats.set(k, m = material(kind, color)); m.userData.surface = kind; return m; };
    let target = g;
    const B = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w, h, d), m.userData.surface), m); q.position.set(x, y, z); target.add(ground(q)); return q; };
    const P = (w, h, x, y, z, m, ry = 0, rx = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); target.add(ground(q)); return q; };

    // shop front on the wall: the wall behind its openings is really cut away (lib/openings.js)
    const door = [-.75, .75], HD = 2.25, top = 2.62, wins = [[-W/2 + .2, -1.15, .7, 2.3], [1.15, W/2 - .2, .7, 2.3]];
    shopFront(g, { u0: -W/2 - .2, u1: W/2 + .2, top, door: [...door, HD], wins, paint: def.paint, dark: def.dark, out: -1, base, signH: .56, hinge: 1, sign: signTexture(def.name.toUpperCase(), 'Caffè · ' + def.address, { bg: def.sign }) });
    // from far away the openings show a painted picture of the room
    const shut = new THREE.Group(); shut.userData.own = true; g.add(shut); target = shut;
    { const view = new THREE.MeshBasicMaterial({ map: picture(def) }); for (const [l, r, y0, y1] of [...wins, [...door, 0, top]]) P(r - l, y1 - y0, (l + r)/2, (y0 + y1)/2, -.012, view, Math.PI); }

    // ---- the room: floor, walls, ceiling, counter, shelves
    const room = new THREE.Group(); room.userData.own = true; g.add(room); target = room;
    const Z1 = D, wall = M('plaster', def.wall), wood = M('wood', def.wood), dado = M('wood', def.dark), stone = M('marble', def.top), brass = new THREE.MeshStandardMaterial({ color: '#c4a05a', roughness: .4, metalness: .5 });
    { const q = P(W, D, 0, FLOOR, D/2, M('terrazzo', def.floor), 0, -Math.PI/2), uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*W, uv.getY(i)*D); }
    for (const x of [-W/2 - .07, W/2 + .07]) B(.14, H, D, x, H/2, D/2, wall);
    B(W + .28, H, .14, 0, H/2, Z1 + .07, wall);
    // inner face of the front, around the openings
    for (const [l, r] of [[-W/2 - .14, wins[0][0]], [wins[0][1], door[0]], [door[1], wins[1][0]], [wins[1][1], W/2 + .14]]) B(r - l, H, .12, (l + r)/2, H/2, .06, wall);
    for (const [l, r, y0, y1] of wins) { B(r - l, y0, .12, (l + r)/2, y0/2, .06, wall); B(r - l, H - y1, .12, (l + r)/2, (y1 + H)/2, .06, wall); }
    B(door[1] - door[0], H - top, .12, 0, (top + H)/2, .06, wall);
    B(W + .28, .08, D + .16, 0, H + .04, D/2, M('plaster', '#efe7d8'));
    // wainscot and cornice
    for (const x of [-W/2 + .02, W/2 - .02]) { B(.04, 1.05, D - .14, x, .6, D/2 + .06, dado); B(.07, .05, D - .14, x, 1.15, D/2 + .06, wood); B(.1, .1, D - .14, x, H - .05, D/2 + .06, wood); }
    B(W, .1, .1, 0, H - .05, Z1 - .06, wood);
    // counter: a panelled front with a brass foot rail, a marble top, the coffee machine and the pastry case
    const C0 = -W/2 + .35, C1 = W/2 - 1.75, CX = (C0 + C1)/2, CW = C1 - C0, CZ = 3.3;
    B(CW, 1.0, .5, CX, .5, CZ, wood); B(CW + .1, .06, .66, CX, 1.06, CZ - .03, stone); B(CW, .08, .03, CX, .1, CZ - .265, dado);
    for (let k = 0, n = Math.round(CW/.8); k < n; k++) { const x = C0 + (k + .5)*CW/n; B(CW/n - .1, .7, .025, x, .55, CZ - .262, dado); B(CW/n - .22, .56, .03, x, .55, CZ - .268, wood); }
    B(CW, .025, .025, CX, .2, CZ - .34, brass);
    const steel = new THREE.MeshStandardMaterial({ color: '#b9bec2', roughness: .28, metalness: .65 }), black = new THREE.MeshStandardMaterial({ color: '#1d1e20', roughness: .5 });
    { const mx = C0 + .55; B(.62, .34, .34, mx, 1.28, CZ + .06, steel); B(.66, .06, .38, mx, 1.48, CZ + .06, black); for (const dx of [-.17, .17]) { B(.07, .07, .07, mx + dx, 1.24, CZ - .14, black); B(.03, .03, .14, mx + dx, 1.22, CZ - .2, black); } for (let k = 0; k < 5; k++) B(.06, .06, .06, mx - .24 + k*.12, 1.54, CZ + .1, M('plaster', '#f4f1ea')); }
    { const vx = C1 - .6, glass = new THREE.MeshStandardMaterial({ color: '#e4f0f0', transparent: true, opacity: .18, roughness: .08, depthWrite: false, side: THREE.DoubleSide }); B(.84, .03, .4, vx, 1.105, CZ - .04, black);
      for (const [y, n] of [[1.15, 6], [1.3, 5]]) { B(.8, .012, .34, vx, y - .03, CZ - .04, steel); for (let k = 0; k < n; k++) { const q = new THREE.Mesh(new THREE.TorusGeometry(.045, .022, 7, 12, Math.PI*1.25), M('plaster', k % 3 === 2 ? '#a9622a' : '#d89a46')); q.position.set(vx - .32 + k*.64/(n - 1), y, CZ - .04); q.rotation.set(-Math.PI/2, 0, -.4); target.add(ground(q)); } }
      P(.84, .34, vx, 1.28, CZ - .245, glass, Math.PI); P(.84, .4, vx, 1.45, CZ - .045, glass, 0, -Math.PI/2); }
    B(.26, .08, .22, CX + .2, 1.13, CZ, black); B(.18, .15, .03, CX + .2, 1.23, CZ + .05, black);
    // bottles on the back shelves
    B(CW, .92, .34, CX, .46, Z1 - .17, wood); B(CW + .04, .04, .38, CX, .94, Z1 - .19, stone);
    const bottles = ['#2f5d3a', '#7a3d12', '#d9d6c8', '#c8581c', '#2d4a70', '#8a1f2a', '#caa23a'].map(col => M('plaster', col));
    for (const y of [1.35, 1.75, 2.15]) { B(CW - .1, .035, .22, CX, y, Z1 - .11, wood); for (let k = 0, n = Math.floor((CW - .2)/.13); k < n; k++) { if ((k*7 + bi + Math.round(y*5)) % 11 === 0) continue; const x = C0 + .14 + k*.13, m = bottles[(k*3 + bi + Math.round(y*10)) % bottles.length];
        const body = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .2, 8), m), neck = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .09, 6), m); body.position.set(x, y + .12, Z1 - .11); neck.position.set(x, y + .265, Z1 - .11); target.add(ground(body), ground(neck)); } }
    B(CW, .5, .03, CX, 2.62, Z1 - .02, dado);
    { const menu = new THREE.MeshBasicMaterial({ map: menuTexture(def, ctx) }); P(Math.min(2.6, CW - .4), .44, CX, 2.63, Z1 - .045, menu, Math.PI); }
    // a mirror-like panel, framed prints and lamps
    for (const [x, ry] of [[-W/2 + .05, Math.PI/2], [W/2 - .05, -Math.PI/2]]) { B(.03, .66, .9, x, 1.85, 1.5, brass); P(.8, .56, x + (x < 0 ? .02 : -.02), 1.85, 1.5, new THREE.MeshBasicMaterial({ map: print(bi + (x < 0 ? 0 : 3)) }), ry); }
    const bulb = new THREE.MeshBasicMaterial({ color: '#fff0cc' });
    for (const [x, z] of [[-W/2 + 1.2, 1.5], [W/2 - 1.2, 1.5], [-1.2, 3.0], [.8, 3.0]]) { B(.015, .5, .015, x, H - .25, z, black); const shade = new THREE.Mesh(new THREE.ConeGeometry(.19, .17, 16, 1, true), brass); shade.position.set(x, H - .55, z); target.add(ground(shade)); B(.07, .06, .07, x, H - .62, z, bulb); }
    B(1.3, .012, .7, 0, FLOOR + .008, .55, M('plaster', def.paint));
    target = g;

    // ---- collisions: the room with a doorway, the counter; the wall of the palace is opened at the door
    addLightRoom(wp, -W/2 - .1, W/2 + .1, .03, D + .1, -.3, H + .3, 'shop', { window: [0, -1] });
    geo.walkIn.push((x, z) => { const [lx, lz] = local(x, z); return lx > -W/2 - .1 && lx < W/2 + .1 && lz > -.05 && lz < D + .15; });
    const solid = (a0, b0, a1, b1) => geo.addWall(wp(a0, b0), wp(a1, b1));
    solid(-W/2, .06, -W/2, D); solid(W/2, .06, W/2, D); solid(-W/2, D, W/2, D);
    solid(-W/2, .06, door[0], .06); solid(door[1], .06, W/2, .06); solid(door[0], -.14, door[0], .1); solid(door[1], -.14, door[1], .1);
    for (const [a, b0, e, f] of [[C0, CZ - .34, C1, CZ - .34], [C0, CZ + .25, C1, CZ + .25], [C0, CZ - .34, C0, CZ + .25], [C1, CZ - .34, C1, CZ + .25]]) solid(a, b0, e, f);
    solid(C0, D - .36, C1, D - .36);
    for (const w of [...geo.walls.near(wallX, wallZ, 4)]) {
      if (!w.building || w.off) continue; const la = local(...w.a), lb = local(...w.b); if (Math.abs(la[1]) > .75 || Math.abs(lb[1]) > .75) continue;
      const lo = Math.min(la[0], lb[0]), hi = Math.max(la[0], lb[0]); if (hi <= door[0] || lo >= door[1]) continue; const zw = (la[1] + lb[1])/2; w.off = true;
      if (lo < door[0] - .02) geo.addWall(wp(lo, zw), wp(door[0], zw), w.kind, w.building); if (hi > door[1] + .02) geo.addWall(wp(door[1], zw), wp(hi, zw), w.kind, w.building);
    }
    // what loose things rest on or stop at
    { const [x, z] = wp(CX, CZ - .03); indoorProps(ctx).solid(x, base + .545, z, CW/2 + .05, .545, .33, yaw); }

    // ---- loose furniture of the room
    const inner = new THREE.Group(); inner.userData.own = true; room.add(inner);
    const k = kit(inner, base); b.seats = [];
    const chair = (x, z, ry) => k.prop([k.piece('seat', def.chair, x, FLOOR, z, ry), k.piece('legs', '#2e2a26', x, FLOOR, z, ry)], 4, { floor: FLOOR });
    const table = (x, z) => k.prop([k.piece('top', def.top, x, FLOOR, z, 0), k.piece('foot', '#33302c', x, FLOOR, z, 0)], 11, { floor: FLOOR });
    const cup = (x, z, kind, i) => k.prop([k.piece(kind, kind === 'cup' ? '#f4f1ea' : DRINKS[['spritz', 'vino', 'birra'][i % 3]], x, FLOOR + .758, z, 0)], .3, { floor: FLOOR });
    // tables by the windows and one at the side of the counter; the way from the door to the counter stays clear
    const inTables = [[-W/2 + 1.05, 1.35], [W/2 - 1.05, 1.35], [W/2 - .9, 3.55]];
    inTables.forEach(([x, z], t) => {
      table(x, z); cup(x + .12, z - .05, t % 2 ? 'glass' : 'cup', bi + t); if (t < 2) cup(x - .13, z + .06, t % 2 ? 'cup' : 'glass', bi + t + 1);
      const seats = t < 2 ? [[x - .55, z, -Math.PI/2], [x + .55, z, Math.PI/2]] : [[x, z - .58, Math.PI], [x, z + .55, 0]];
      for (const [sx, sz, ry] of seats) b.seats.push({ set: k, spec: chair(sx, sz, ry), at: wp(sx, sz), look: wp(x, z), inside: true });
    });
    b.stools = [];
    for (let i = 0; i < 3; i++) { const x = CX - 1.5 + i*.7; b.stools.push({ spec: k.prop([k.piece('stool', '#8a6a44', x, FLOOR, 2.62, 0)], 5, { floor: FLOOR }), at: wp(x, 2.62), look: wp(x, CZ) }); }
    for (let i = 0; i < 3; i++) k.prop([k.piece('cup', '#f4f1ea', CX - .55 + i*.75, 1.09, CZ - .2, 0)], .3, { floor: FLOOR });

    // lamps lit, one mesh for each material
    lampLit(room, .4); mergeRoom(room); mergeRoom(g); mergeRoom(shut); g.updateMatrixWorld(true);
    b.props = k.build(); b.inner = inner;
    // the room's own loose furniture (furniture instances with no per-mesh frustum test): drawn only while the room is
    // in view and still reasonably close, unless one of its pieces has been moved or is being carried (then it stays on)
    { const [cx, cz] = wp(0, D / 2), pieces = b.props;
      zoneCull(ctx, inner, { x: cx, y: base + 1.4, z: cz, r: Math.hypot(W / 2, D / 2, 1.8) + .5, near: 28, far: 38, frustum: true, margin: 2,
        keep: () => { for (let i = 0; i < pieces.length; i++) if (pieces[i].moved || pieces[i].carried) return true; return false; } }); }
    for (const seat of b.seats) seat.set = b.props;
    room.visible = false;
    b.room = addRoom({ x: wallX, z: wallZ, yaw, base, out: -1, W, D: D + .1, w0: -.55, w1: D - .1, holes: [[door[0], door[1], -.4, top], ...wins.map(q => [...q])], far: 45, set(o) { room.visible = o; shut.visible = !o; } });

    // ---- the terrace
    b.tables = []; const seatsOut = [];
    def.rows.flatMap(d => def.cols.map(u => [u, d])).forEach(([u, d], t) => {
      const lx = u, lz = -d, [x, z] = wp(lx, lz); if (!roomFor(x, z) || !roomFor(...wp(lx - .65, lz), .25) || !roomFor(...wp(lx + .65, lz), .25)) return;
      b.tables.push([x, z]); taken.push([x, z]); zones.push([x, z]); (geo.navPosts ||= []).push({ x, z, r: .95 });
      const tspec = out.prop([out.piece('top', def.top, x, 0, z, 0), out.piece('foot', '#3a3834', x, 0, z, 0)], 12);
      const [cx, cz] = wp(lx + .12, lz), [gx, gz] = wp(lx - .14, lz + .08);
      out.prop([out.piece('cup', '#f4f1ea', cx, .758, cz, 0)], .3, { floor: 0 });
      out.prop([out.piece('glass', DRINKS[['spritz', 'vino', 'birra', 'spritz'][(t + bi) % 4]], gx, .758, gz, 0)], .3, { floor: 0 });
      for (const side of [-1, 1]) { const [sx, sz] = wp(lx + side*.58, lz), ry = yaw + side*Math.PI/2;
        seatsOut.push({ spec: out.prop([out.piece('seat', def.chair, sx, 0, sz, ry), out.piece('legs', '#2e2a26', sx, 0, sz, ry)], 4), at: [sx, sz], look: [x, z], inside: false, table: tspec }); }
    });
    for (const [u, d] of def.umbrellas) { const [x, z] = wp(u, -d); if (!geo.free(x, z, .4)) continue; out.prop([out.piece('base', '#4a4844', x, 0, z, 0)], 25); out.prop([out.piece('pole', '#8f8a80', x, 0, z, 0), out.piece('canopy', def.umbrella, x, 0, z, yaw + .39)], 14, { core: [.06, 2.4] }); }
    b.seatsOut = seatsOut;
    b.center = wp(0, -def.rows.at(-1)/2 - 1); zones.push(wp(0, -2), b.center);

    // where one orders, and the outline shown on the maps
    b.counter = wp(CX + .6, CZ - .8); b.clerk = wp(CX - .1, 3.92); b.door = wp(0, -.7);
    b.rect = [wp(-W/2 - .2, -.3), wp(W/2 + .2, -.3), wp(W/2 + .2, D + .2), wp(-W/2 - .2, D + .2)];
    b.x = b.door[0]; b.z = b.door[1]; b.sub = def.address;
    registerVisitable(ctx, { name: def.name, x: b.x, z: b.z, yaw: yaw + Math.PI, sub: def.address, poly: b.rect, h: def.h });
    return b;
  });
  const outProps = out.build();
  for (const b of bars) for (const seat of b.seatsOut) seat.prop = outProps[seat.spec];
  for (const b of bars) for (const seat of b.seats) seat.prop = seat.set[seat.spec];

  // ---- seats for the walker (lib/sit.js): the room, the stools at the counter, the terrace
  const S = sitting(ctx);
  for (const b of bars) {
    const table = S.venue({ name: b.name, paper: true, menu: b.menu.map(([id, p]) => [null, p, id]) }), counter = { ...table, service: 'banco' };
    const seat = (q, inside, extra) => ({ x: q.at[0], z: q.at[1], h: .48, yaw: Math.atan2(-(q.look[0] - q.at[0]), -(q.look[1] - q.at[1])), venue: table, floor: inside ? b.base + FLOOR : undefined, table: { x: q.look[0], z: q.look[1], top: .76 }, ...extra(q) });
    b.sit = [...b.seats.map(q => seat(q, true, () => ({ gone: () => !!q.prop?.moved }))), ...b.seatsOut.map(q => seat(q, false, () => ({ gone: () => !!q.prop?.moved }))),
      ...b.stools.map(q => { const prop = b.props[q.spec]; return seat(q, true, () => ({ h: .77, venue: counter, table: { x: q.look[0], z: q.look[1], top: 1.1 }, gone: () => !!prop?.moved })); })];
  }
  S.add((x, z, feet, push) => { for (const b of bars) if (Math.abs(x - b.wallX) + Math.abs(z - b.wallZ) < 40) for (const s of b.sit) push(s); });

  ctx.caffe = { bars, zones, spots: () => bars.map(b => ({ name: b.name, x: b.x, z: b.z, sub: b.address })) };
  ctx.shadowsDirty = true;

  // ---- people: they are there only while the walker is near, and fade in and out with distance
  let lamps = null;
  const spawn = (x, z, yaw, seed) => ctx.people?.spawn?.({ x, z, yaw, seed, age: 1 }) || null;
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  const sipPose = new Float32Array(POSE.sit); for (const j of ['aRp', 'aRo', 'aRt', 'aRe', 'nod']) sipPose[K[j]] = POSE.sip[K[j]];
  const holdPose = new Float32Array(POSE.sit); for (const j of ['aRp', 'aRo', 'aRt', 'aRe']) holdPose[K[j]] = POSE.drink[K[j]];
  function fill(b) {
    const q = ctx.quality > 1 ? 1 : ctx.quality ? .65 : .4, h = ((ctx.time % 24) + 24) % 24, open = h > 7 || h < 1;
    b.folk = []; b.sitters = [];
    const staff = spawn(...b.clerk, b.yaw, .41 + b.i*.13); if (staff) { staff.setPose('stand'); b.folk.push(b.barista = staff); }
    if (!open) return;
    const sit = (seat, seed, talk) => {
      if (seat.prop?.moved) return;                         // a chair somebody has knocked away stays empty
      const [x, z] = seat.at; if (ctx.sit?.mine(x, z)) return;
      const a = spawn(x, z, yawTo(x, z, ...seat.look), seed); if (!a) return;
      a.setPose('sit'); if (a.person) a.person.gest = talk; b.folk.push(a); b.sitters.push({ a, t: Math.random()*4, talk });
    };
    b.seats.forEach((s, i) => { if (i % 3 !== 2 && (i*7 + b.i*3) % 10 < 10*q) sit(s, b.i*1.7 + i*.31 + .2, i % 2 ? 2 : 1); });
    let out = Math.round(18*q); b.seatsOut.forEach((s, i) => { if ((i*5 + b.i*7) % 9 < 4 && out > 0 && out--) sit(s, b.i*2.3 + i*.47 + .6, i % 2 ? 2 : 1); });
    // one at the counter with a coffee, and the waiter between the door and the tables
    if (q > .5) { const [x, z] = b.wp(b.W/2 - 2.6, 2.3), a = spawn(x, z, b.yaw + Math.PI, 5.3 + b.i); if (a) { a.setPose('drink'); b.folk.push(a); } }
    if (q > .5 && b.tables.length) { const a = spawn(...b.wp(0, 1.4), b.yaw, 7.7 + b.i*.9); if (a) { b.folk.push(a); b.waiter = { a, wait: 1 + b.i, table: b.i, step: 0 }; } }
  }
  function empty(b) { for (const a of b.folk || []) a.remove(); b.folk = b.sitters = null; b.barista = b.waiter = null; }
  // the waiter: out of the door, through the arch, to a table, back in
  function serve(b, dt) {
    const w = b.waiter, p = w.a.person; if (!p?.on || p.home) return;
    if (w.walking) { if (p.path && p.pi < p.path.length) return; w.walking = false; w.wait = w.step ? 1.2 : 3 + Math.random()*5; if (w.step === 1) p.wantYaw = yawTo(p.x, p.z, ...b.tables[w.table % b.tables.length]); return; }
    if ((w.wait -= dt) > 0) return;
    if (w.legs?.length) { const [x, z] = w.legs.shift(); w.walking = true; w.wait = 0; w.a.walkTo(x, z); return; }
    const way = () => [b.wp(0, .6), b.wp(0, -.9), b.wp(0, -b.path)];
    if (w.step === 0) { const [tx, tz] = b.tables[++w.table % b.tables.length], [lx, lz] = b.local(tx, tz); w.row = lz; w.legs = [...way(), b.wp(0, lz), b.wp(lx - Math.sign(lx || 1)*.95, lz)]; w.step = 1; }
    else { w.legs = [b.wp(0, w.row), ...way().reverse(), b.wp(0, 2.3), b.wp(.3, 1.6)]; w.step = 0; }
  }
  function liven(b, dt) {
    for (const s of b.sitters) {
      const p = s.a.person; if (!p?.on || p.home || !p.lockPose || (s.t -= dt) > 0) continue;
      const r = Math.random(), sip = r < .25; s.t = sip ? 1.6 : 2.5 + r*5;
      p.base = sip ? sipPose : r < .5 ? holdPose : POSE.sit; p.gest = sip ? 0 : r < .75 ? s.talk : 3 - s.talk;
    }
    const p = b.barista?.person;
    if (p?.on && !p.home && (b.tick = (b.tick || 0) - dt) <= 0) {
      b.tick = 3 + Math.random()*4; const [lx] = b.local(p.x, p.z), W = b.W;
      if (Math.random() < .6) { const to = -W/2 + .9 + Math.random()*(W - 3.2); if (Math.abs(to - lx) > .5) b.barista.walkTo(...b.wp(to, 3.92)); } else { p.wantYaw = b.yaw; p.base = Math.random() < .5 ? POSE.push : POSE.stand; }
    }
  }

  // ---- ordering: at the counter or at one of the tables outside
  const css = document.createElement('style'); css.textContent = `
#caffe-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(360px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#caffe-panel[hidden] { display: none; } #caffe-panel h2 { margin: 0; font-size: 20px; color: #a8432a; } #caffe-panel p { margin: 3px 0 10px; font-size: 13px; color: #6b5748; }
#caffe-panel .cf { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; }
#caffe-panel button { border: 0; border-radius: 6px; padding: 7px 12px; background: #a8432a; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'caffe-panel'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  const close = () => { panel.hidden = true; };
  function open(b, where) {
    const F = ctx.food?.FOOD || {};
    panel.innerHTML = `<h2>${b.name}</h2><p>${b.address} · ${where}</p>${b.menu.map(([id, p]) => `<div class="cf"><span>${F[id]?.name || id} · €${p.toFixed(2).replace('.', ',')}</span><button data-buy="${id}">Ordina</button></div>`).join('')}<p></p><button data-close>Chiudi</button>`;
    for (const e of panel.querySelectorAll('[data-buy]')) e.onclick = () => {
      const id = e.dataset.buy, price = b.menu.find(q => q[0] === id)[1]; if (!ctx.food) return;
      if (!ctx.food.can(price)) { close(); ctx.tobacco?.say?.('Non hai abbastanza soldi.'); return; }
      ctx.food.buy(id, price); close(); ctx.audio?.play?.('door', .15); ctx.food.hold(id); ctx.tobacco?.say?.(`${ctx.food.FOOD[id].name}: ecco a lei. Premi B per consumare.`);
      const p = b.barista?.person; if (p?.on && !p.home) { p.wantYaw = b.yaw; p.base = POSE.push; b.tick = 3; }
    };
    panel.querySelector('[data-close]').onclick = close; panel.hidden = false; document.exitPointerLock?.();
  }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) close(); });
  const act = { label: '', dist: 0, run: () => {} };
  ctx.actions.push(() => {
    if (!panel.hidden || ctx.mode !== 'walk' || ctx.driver) return null;
    const P = ctx.player; let best = null, bd = 1.9, where = '';
    for (const b of bars) {
      if (Math.abs(P.x - b.wallX) + Math.abs(P.z - b.wallZ) > 30) continue;
      const dc = Math.hypot(P.x - b.counter[0], P.z - b.counter[1]), [lx, lz] = b.local(P.x, P.z);
      if (lz > .1 && lz < 3 && Math.abs(lx) < b.W/2 && dc < bd) { best = b; bd = dc; where = 'al banco'; }
      for (const t of b.tables) { const d = Math.hypot(P.x - t[0], P.z - t[1]); if (d < Math.min(bd, 1.5)) { best = b; bd = d; where = 'al tavolo'; } }
    }
    if (!best) return null; act.label = `Ordina ${where} · ${best.name}`; act.dist = bd*.6; act.run = () => open(best, where); return act;
  });

  // ---- per frame
  let slow = 0, px = 0, pz = 0, hit = 0;
  return dt => {
    const cam = camera.position, P = ctx.player;
    if (!ctx.tobacco) updateRooms(cam, dt);
    if ((slow -= dt) <= 0) {
      slow = .4;
      for (const b of bars) {
        const d = Math.hypot(b.wallX - cam.x, b.wallZ - cam.z); b.g.visible = d < 180;
        if (!b.folk && d < NEAR) fill(b); else if (b.folk && d > FAR) empty(b);
      }
      outside.visible = Math.hypot(cam.x - 10, cam.z) < 230;
      if (!lamps && ctx.lights?.add) lamps = bars.map(b => { const [x, z] = b.wp(0, -1.2); return ctx.lights.add({ x, y: 2.9, z, color: '#ffcf8a', intensity: 1, radius: 8, night: true }); });
    }
    for (const b of bars) if (b.folk) { liven(b, dt); if (b.waiter) serve(b, dt); }
    // a vehicle driven through a terrace throws the tables about (and scares whoever sits there)
    const vx = dt ? (P.x - px)/dt : 0, vz = dt ? (P.z - pz)/dt : 0, v = Math.hypot(vx, vz); px = P.x; pz = P.z; hit -= dt;
    if (ctx.driver && ctx.driver.kind !== 'walk' && ctx.driver.kind !== 'seat' && v > 2 && v < 60 && hit <= 0) {
      for (const b of bars) if (Math.hypot(P.x - b.center[0], P.z - b.center[1]) < 14 && b.tables.some(t => Math.hypot(P.x - t[0], P.z - t[1]) < 2.2)) { hit = .3; ctx.bus.emit('impact', { x: P.x, z: P.z, r: 1.6, vx, vz, mass: 600, by: 'player' }); break; }
    }
  };
}

// ---- painted pictures (all our own, no logos)
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// what one sees through the windows from far away: warm light, shelves, a counter
function picture(def) {
  return canvas(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f0cd92'); gr.addColorStop(1, '#8a5f3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) { g.fillStyle = '#5a3c26'; g.fillRect(0, 62 + r*34, w, 5); for (let k = 0; k < 24; k++) { g.fillStyle = ['#2f5d3a', '#7a3d12', '#d9d6c8', '#c8581c', '#8a1f2a'][(k + r*2) % 5]; g.fillRect(5 + k*11, 38 + r*34, 6, 24); } }
    g.fillStyle = def.wood; g.fillRect(0, 165, w, 91); g.fillStyle = def.top; g.fillRect(0, 160, w, 9);
    g.fillStyle = '#2b1d1690'; for (const x of [44, 130, 206]) { g.beginPath(); g.arc(x, 130, 13, 0, 7); g.fill(); g.fillRect(x - 17, 142, 34, 60); }
  });
}
function menuTexture(def, ctx) {
  return canvas(768, 128, (g, w, h) => {
    g.fillStyle = '#20251f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c4a05a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.font = '500 24px Georgia,serif'; g.fillStyle = '#f0e6d0';
    const names = { caffe: 'Caffè', cappuccino: 'Cappuccino', cornetto: 'Cornetto', spritz: 'Spritz', vino: 'Vino', tagliere: 'Tagliere', acqua: 'Acqua', cioccolata: 'Cioccolata', panino: 'Panino', gintonic: 'Gin tonic', birra: 'Birra', birramedia: 'Birra media', piadina: 'Piadina' };
    def.menu.slice(0, 8).forEach(([id, p], i) => { const x = 24 + (i % 3)*250, y = 36 + Math.floor(i/3)*34; g.fillText(`${names[id] || id}  ${p.toFixed(2).replace('.', ',')}`, x, y, 230); });
  });
}
// small framed pictures: simple views of roofs, towers and porticoes
function print(k) {
  return canvas(160, 112, (g, w, h) => {
    g.fillStyle = ['#d9c7a0', '#b9c8cc', '#e0b890'][k % 3]; g.fillRect(0, 0, w, h); g.fillStyle = '#9a5a3c';
    if (k % 2) { g.fillRect(62, 14, 14, 98); g.fillRect(88, 40, 17, 72); g.fillRect(0, 78, w, 34); }
    else { g.fillRect(0, 40, w, 72); g.fillStyle = '#4a2c1e'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(20 + i*40, 82, 15, Math.PI, 0); g.lineTo(35 + i*40, 112); g.lineTo(5 + i*40, 112); g.fill(); } }
  });
}
