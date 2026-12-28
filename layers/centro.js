// The car-free centre deserves more life: market stalls, cafe tables and parasols, planters and extra people
// standing around them. Built in the background after loading, all small parts merged into three instanced meshes.
import * as THREE from 'three';
import { getTracks } from '../lib/tracks.js';
import { lambert } from '../lib/mat-cache.js';
import { deferBoot } from '../lib/prewarm.js';
const STALL_ANCHORS = [[-26, 8], [26, 6], [-6, 40], [32, 28], [575, -265], [420, 180], [130, -1100], [0, -470], [560, -380], [280, -400], [690, 110], [-600, 320]];
const CAFE_ANCHORS = [[572, -280], [610, -250], [410, 190], [445, 168], [-10, -420], [10, -560], [548, -420], [-160, -10], [-140, 30], [-420, -80], [-380, 60], [520, 390], [450, 420], [-240, 120], [-700, 335], [120, -1080], [590, -300]];
const AWN = [['#b5382a', '#efe5d2'], ['#2f6b4a', '#f2ead9'], ['#d99a2b', '#fff4dd'], ['#2d5a86', '#e9f0f6'], ['#8a3d63', '#f5e9ee'], ['#b58a2b', '#f7eedb']];
const UMB = ['#b5382a', '#efe5d2', '#2f6b4a', '#e6d6b8', '#d99a2b', '#2d5a86', '#f3ede2', '#8a3d63'];
const PROD = ['#c33b2f', '#e0a12e', '#3d7a4a', '#6a3b7a', '#d86a2a', '#a53a58', '#d9c15a', '#4a7a3a', '#e9dfc8'];
const CHAIR = ['#3f5f86', '#7a3f33', '#4f5d44', '#2b2d33', '#8a6b45', '#5a4562'];

export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx);
  const boxes = [], cyls = [], cones = [];
  const box = (x, y, z, sx, sy, sz, color, ry = 0) => boxes.push({ x, y, z, sx, sy, sz, color, ry });
  const cyl = (x, y, z, r, h, color, cone = false) => (cone ? cones : cyls).push({ x, y, z, sx: r, sy: h, sz: r, color });
  const placed = [];
  async function init() {
    await Promise.all([...STALL_ANCHORS, ...CAFE_ANCHORS].map(([x, z]) => ctx.tiles.ensure(x, z, 400).catch(() => {})));
    let extraPeople = 0;
    // the named bars (layers/caffe.js) and the street musicians keep their ground to themselves
    placed.push(...ctx.caffe?.zones || [], ...ctx.buskers?.zones || []);
    const findSpot = (ax, az, rad, sep = 8.5) => { for (let r = 0; r <= 90; r += 4) { const steps = r ? 14 : 1; for (let a = 0; a < steps; a++) { const ang = a / steps * Math.PI * 2 + ax * .013 + az * .017, x = ax + Math.cos(ang) * r, z = az + Math.sin(ang) * r; if (!geo.free(x, z, rad) || tracks.blocked(x, z, 1.2)) continue; if (geo.streetDistance(x, z, 60) < 1.8) continue; if (placed.some(q => Math.hypot(q[0] - x, q[1] - z) < sep)) continue; if (ctx.tobacco?.shops?.some(s => Math.hypot(s.x - x, s.z - z) < 8)) continue; return [x, z]; } } return null; };
    const faceRoad = (x, z, ax, az) => { const rds = geo.roads.near(x, z, 25); if (!rds.length) return Math.atan2(ax - x, az - z); let mind = 1e9, tx = ax, tz = az; for (const r of rds) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], L2 = dx * dx + dz * dz || 1; let u = ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / L2; u = Math.max(0, Math.min(1, u)); const qx = r.a[0] + dx * u, qz = r.a[1] + dz * u, d = Math.hypot(x - qx, z - qz); if (d < mind) { mind = d; tx = qx; tz = qz; } } return Math.atan2(tx - x, tz - z); };
    const spawnAround = (x, z, n, avoid, seed) => { if (!ctx.people?.spawn) return; let made = 0; for (let k = 0; k < n * 3 && made < n; k++) { const a = (seed + k * 2.4) % 6.283, r = 1.4 + (k % 4) * .55, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!geo.free(px, pz, .32) || tracks.blocked(px, pz, .5)) continue; if (avoid.some(q => Math.hypot(q[0] - px, q[1] - pz) < .8)) continue; const h = ctx.people.spawn({ x: px, z: pz, yaw: Math.atan2(x - px, z - pz), seed: seed * .13 + k }); if (h) { avoid.push([px, pz]); made++; extraPeople++; } } };

    // market stalls
    for (let i = 0; i < STALL_ANCHORS.length; i++) { const [ax, az] = STALL_ANCHORS[i], sp = findSpot(ax, az, 2.1, 9); if (!sp) continue; const [x, z] = sp, yaw = faceRoad(x, z, ax, az), c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; placed.push([x, z]);
      const [pair, dark] = AWN[i % AWN.length], wood = i % 2 ? '#7a5a3d' : '#9a744b';
      // table and legs
      box(x, .82, z, 2.5, .1, 1.05, wood, yaw); for (const [lx, lz] of [[-1.1, -.42], [1.1, -.42], [-1.1, .42], [1.1, .42]]) { const [px, pz] = W(lx, lz); box(px, .4, pz, .08, .8, .08, '#5e4631', yaw); }
      // canopy poles and striped awning
      for (const [lx, lz] of [[-1.25, -.55], [1.25, -.55], [-1.25, .55], [1.25, .55]]) { const [px, pz] = W(lx, lz); cyl(px, 1.42, pz, .045, 2.84, '#4d4a45'); }
      for (let k = 0; k < 4; k++) { const [px, pz] = W(-1.2 + k * .6, 0); box(px, 2.78, pz, .6, .06, 1.55, k % 2 ? dark : pair, yaw); }
      // crates and produce on the table
      for (let k = 0; k < 3; k++) { const [px, pz] = W(-.72 + k * .72, k % 2 ? .12 : -.12); box(px, .98, pz, .55, .26, .65, '#b08a5c', yaw + (k - 1) * .15); for (let j = 0; j < 4; j++) { const [fx, fz] = W(-.72 + k * .72 + (j % 2 ? .13 : -.13), (k % 2 ? .12 : -.12) + (j < 2 ? -.14 : .14)); cyl(fx, 1.14, fz, .085, .12, PROD[(i + k * 3 + j) % PROD.length]); } }
      geo.addPost(x, z, .95); spawnAround(x, z, 3, placed, i * 1.7 + 1);
    }
    // cafes: tables, chairs, parasols
    for (let i = 0; i < CAFE_ANCHORS.length; i++) { const [ax, az] = CAFE_ANCHORS[i], sp = findSpot(ax, az, 1.7, 6.5); if (!sp) continue; const [x, z] = sp, yaw = faceRoad(x, z, ax, az), c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; placed.push([x, z]);
      const top = i % 3 === 0 ? '#3f4449' : i % 3 === 1 ? '#e6ddcc' : '#8b6b4c', frame = i % 2 ? '#4a4a48' : '#6c6a63';
      cyl(x, .76, z, .46, .05, top); cyl(x, .38, z, .04, .76, frame); cyl(x, .03, z, .26, .06, frame);
      const chairC = CHAIR[i % CHAIR.length]; const seats = [[0, .72, 0], [.72, 0, 1.57], [-.72, 0, -1.57]];
      for (let k = 0; k < 3; k++) { const [lx, lz, ca] = seats[k], [px, pz] = W(lx, lz), ang = yaw + ca; box(px, .46, pz, .4, .06, .4, chairC, ang); const [bx, bz] = [px + Math.sin(ang) * .19, pz + Math.cos(ang) * .19]; box(bx, .72, bz, .4, .46, .06, chairC, ang); cyl(px, .23, pz, .025, .46, frame); }
      const [ux, uz] = W(.15, -.1); cyl(ux, 1.25, uz, .04, 2.5, '#6c6a63'); cones.push({ x: ux, y: 2.52, z: uz, sx: 1.45, sy: .42, sz: 1.45, color: UMB[i % UMB.length] });
      geo.addPost(x, z, .85); if (i % 2 === 0) spawnAround(x, z, 2, placed, i * 1.3 + 5);
    }
    // planters around the squares
    for (let i = 0; i < 14; i++) { const [ax, az] = CAFE_ANCHORS[(i * 3 + 1) % CAFE_ANCHORS.length], sp = findSpot(ax + 4 * ((i % 3) - 1), az + 4 * ((i % 2) - .5), 1.1, 4.2); if (!sp) continue; const [x, z] = sp; placed.push([x, z]); box(x, .32, z, .95, .64, .95, i % 2 ? '#7b6653' : '#5f6a62'); cyl(x, 1.05, z, .42, .9, '#3f6b3a'); geo.addPost(x, z, .55); }
    // instanced meshes
    const shared = lambert('#ffffff');
    const make = (items, geo) => { if (!items.length) return; const mat = shared, mesh = new THREE.InstancedMesh(geo, mat, items.length), o = new THREE.Object3D(), col = new THREE.Color(); items.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.ry || 0, 0); o.scale.set(q.sx, q.sy, q.sz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); col.set(q.color); mesh.setColorAt(i, col); }); mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); };
    make(boxes, new THREE.BoxGeometry(1, 1, 1)); make(cyls, new THREE.CylinderGeometry(1, 1, 1, 10)); make(cones, new THREE.ConeGeometry(1, 1, 12));
    ctx.shadowsDirty = true; ctx.centro = { stalls: STALL_ANCHORS.length, cafes: CAFE_ANCHORS.length, extraPeople, placed: placed.length };
  }
  deferBoot(ctx, 900, () => init().catch(e => console.warn('centro:', e.message)));
}
