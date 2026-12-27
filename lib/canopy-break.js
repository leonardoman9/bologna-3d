// The canopy over the stair of the Modernissimo comes apart. layers/modernissimo.js merges it by material and tells, for
// every named piece, which vertex ranges are its own: a broken piece is collapsed out of the merged meshes and comes back as
// a rigid body (glass as shards). Posts give way like any street pole (post.snap: vehicles and explosions), glass and the
// red wall when something heavy enough runs into them. The low kerb and rail round the stair stay, so nothing falls in.
import * as THREE from 'three';
import { Chunks } from './breakable.js';

const ZS = [-7, -2.4, 2.4, 7], bayOf = z => z < ZS[1] ? 0 : z <= ZS[2] ? 1 : 2, rand = Math.random;
export const NEED = { post: 5200, glass: 1800, redwall: 14000, lift: 16000, column: 14000 };      // momentum, kg m/s

// flat: the meshes are drawn over the ground already (heights need no correction)
export function canopyBreak(ctx, { canopy, pieces, world, yaw, H0, flat = false }) {
  const chunks = new Chunks(ctx, 72), down = new Set(), walls = new Map(), posts = [], geo = ctx.geo;
  const H = (x, z) => geo.height?.(x, z) ?? 0;
  const drop = (x, z, y) => flat ? y : y + H0 - H(x, z);                  // height over the ground at that spot, as a loose body wants it

  function shards(mats, x0, x1, y, z0, z1, vx, vz) {
    for (let i = 0; i < 7; i++) {
      const u = x0 + rand()*(x1 - x0), w = z0 + rand()*(z1 - z0), [x, z] = world(u, w), s = .12 + rand()*.22;
      chunks.add(new THREE.Mesh(new THREE.BoxGeometry(s, .02, s*.7), mats), { x, y: drop(x, z, y), z, yaw: rand()*6.3 }, [[0, 0, 0, s/2, .012, s*.35, 0, 1]], 1.5,
        { vx: vx*(.3 + rand()) + rand() - .5, vy: rand(), vz: vz*(.3 + rand()) + rand() - .5, wx: rand()*6 - 3, wz: rand()*6 - 3 }, { mat: 'glass' });
    }
  }
  // take a piece out of the merged meshes and let it fall
  function fall(name, vx = 0, vz = 0) {
    const list = pieces.get(name); if (!list || down.has(name)) return; down.add(name);
    for (const w of walls.get(name) || []) w.off = true;
    const pos = [], nor = [], uv = [], col = [], mats = [], groups = [], box = new THREE.Box3(), v = new THREE.Vector3();
    for (const { mesh, start, count } of list) {
      const { position: P, normal: N, uv: U, color: C } = mesh.geometry.attributes;
      groups.push([pos.length/3, count, mats.length]); mats.push(mesh.material);
      for (let i = start; i < start + count; i++) { v.fromBufferAttribute(P, i); box.expandByPoint(v); pos.push(v.x, v.y, v.z); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); if (mesh.material.vertexColors) col.push(C.getX(i), C.getY(i), C.getZ(i)); }
      for (let i = start; i < start + count; i++) P.setXYZ(i, P.getX(start), P.getY(start), P.getZ(start));
      P.needsUpdate = true;
    }
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), [x, z] = world(c.x, c.z);
    ctx.shadowsDirty = true;
    if (name.includes('glass')) return shards(mats[0], box.min.x, box.max.x, c.y, box.min.z, box.max.z, vx, vz);
    for (let i = 0; i < pos.length; i += 3) { pos[i] -= c.x; pos[i+1] -= c.y; pos[i+2] -= c.z; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col.length === pos.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    for (const q of groups) g.addGroup(...q);
    const hx = Math.max(.04, s.x/2), hy = Math.max(.04, s.y/2), hz = Math.max(.04, s.z/2);
    chunks.add(new THREE.Mesh(g, mats), { x, y: drop(x, z, c.y), z, yaw }, [[0, 0, 0, hx, hy, hz, 0, 1]], Math.min(400, 15 + hx*hy*hz*300),
      { vx: vx*.5 + (rand() - .5)*.6, vy: 0, vz: vz*.5 + (rand() - .5)*.6, wx: vz*.5 + rand() - .5, wz: -vx*.5 + rand() - .5 }, { mat: 'metal' });
  }
  // a bay of the roof comes down when two of its four posts are gone
  function bay(k, vx, vz) {
    const n = [-1, 1].flatMap(s => [`post${s}${k}`, `post${s}${k + 1}`]).filter(p => down.has(p)).length; if (n < 2) return;
    for (const name of pieces.keys()) if (name === `roofglass${k}` || name.endsWith(`|${k}`)) fall(name, vx*.3, vz*.3);
    ctx.audio?.play?.('crash', .9, { x: world(0, 0)[0], z: world(0, 0)[1] });
  }
  function broke(name, vx, vz) {
    if (down.has(name)) return; fall(name, vx, vz);
    if (name.startsWith('post')) {
      const s = name.startsWith('post-') ? -1 : 1, i = +name.at(-1);
      for (const k of [i - 1, i]) if (k >= 0 && k < 3) { fall(`glass${s}|${k}`, vx, vz); bay(k, vx, vz); }
    }
    const [x, z] = world(0, 0); ctx.audio?.play?.(name.includes('glass') ? 'glass' : 'crash', .7, { x, z });
  }

  ctx.bus.on('crash', e => {
    const name = e.post?.canopy || e.wall?.canopy; if (!name || down.has(name) || !pieces.has(name)) return;
    const momentum = (e.mass || 0)*(e.speed || 0), need = e.post ? e.post.snap.need : e.wall.need;
    if (momentum < need) return;
    e.taken = true; broke(name, -e.nx*e.speed*.6, -e.nz*e.speed*.6);
  });

  return {
    down, chunks, broke,
    wall(name, a, b, need = NEED.glass) { const w = geo.addWall(world(...a), world(...b)); w.canopy = name; w.need = need; (walls.get(name) || walls.set(name, []).get(name)).push(w); return w; },
    post(name, u, w, r, need) { const p = geo.addPost(...world(u, w), r); p.canopy = name; p.snap = { need }; posts.push(p); return p; },
    update(dt) { chunks.update(dt); },
  };
}
export { bayOf, ZS };
