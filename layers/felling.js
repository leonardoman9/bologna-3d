// Street trees that break under a vehicle, by degrees set by the blow (momentum against the thickness of the trunk) and adding up:
//   a scar on the bark and a shower of leaves; boughs torn off; the trunk snapped (a stump stays, the rest falls); the whole tree
//   uprooted. What falls is a heavy rigid body (lib/breakable.js): it blocks, can be shoved, and damages what it lands on.
// The broken tree is taken out of the instanced versions (layers/trees.js) and drawn from its own parts. Kept for the session.
import * as THREE from 'three';
import { breakables, shorten, launch, Chunks } from '../lib/breakable.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rand = Math.random, DENSITY = 850, LEAVES = 140;

export async function add(ctx) {
  const T = ctx.trees; if (!T) return;
  const B = breakables(ctx), chunks = new Chunks(ctx, 40), state = new Map(), stats = { hits: 0, boughs: 0, snapped: 0, uprooted: 0 };
  ctx.felling = { stats, state, chunks };
  let clock = 0;

  // one indexed geometry out of several: parts of the tree in its own colour, at its size
  function assemble(info, list, dy = 0) {
    let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
    const out = new THREE.BufferGeometry(), I = new Uint32Array(ni), A = {};
    for (const [n, size] of [['position', 3], ['normal', 3], ['color', 3], ['aPart', 1], ['uv', 2]]) A[n] = new THREE.BufferAttribute(new Float32Array(nv * size), size);
    let v = 0, i = 0;
    for (const g of list) { for (const n in A) A[n].array.set(g.attributes[n].array, v * A[n].itemSize); const x = g.index.array; for (let k = 0; k < x.length; k++) I[i + k] = x[k] + v; i += x.length; v += g.attributes.position.count; g.dispose(); }
    const c = A.color.array, part = A.aPart.array; for (let k = 0; k < nv; k++) if (part[k] !== 1) { c[k*3] *= info.color.r; c[k*3+1] *= info.color.g; c[k*3+2] *= info.color.b; }
    for (const n in A) out.setAttribute(n, A[n]);
    let used = I;
    if (info.burnt) {          // after a fire the foliage is gone and the wood is black
      for (let k = 0; k < nv; k++) { c[k*3] *= .16; c[k*3+1] *= .14; c[k*3+2] *= .13; }
      used = []; for (let k = 0; k < ni; k += 3) if (part[I[k]] === 1) used.push(I[k], I[k+1], I[k+2]); used = Uint32Array.from(used);
    }
    out.setIndex(new THREE.BufferAttribute(used, 1)); out.scale(info.k, info.ky, info.k); if (dy) out.translate(0, dy, 0); out.computeBoundingSphere(); return out;
  }
  const meshOf = geometry => { const m = new THREE.Mesh(geometry, T.material); m.castShadow = m.receiveShadow = true; return m; };
  const fixed = (info, geometry, y = 0) => { const m = meshOf(geometry); m.position.set(info.x, y, info.z); m.rotation.y = info.yaw; m.updateMatrix(); m.matrixAutoUpdate = false; ctx.scene.add(m); ctx.shadowsDirty = true; return m; };
  // a point of the tree (model units) in the world, flat coordinates
  const world = (info, x, y, z) => { const c = Math.cos(info.yaw), s = Math.sin(info.yaw); return [info.x + (c*x + s*z) * info.k, y * info.ky, info.z + (c*z - s*x) * info.k]; };
  const forkOf = info => info.name === 'column' || info.name === 'cone' ? info.cy + info.ry*.3 : info.cy - info.ry + info.ry*.35;

  // ---- loose leaves: they drift down and vanish; too light to be anything solid
  const leafMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .08), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), LEAVES);
  leafMesh.frustumCulled = false; leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); leafMesh.visible = false; ctx.scene.add(leafMesh);
  const leaves = Array.from({ length: LEAVES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, t: 0 })), dummy = new THREE.Object3D(), col = new THREE.Color(); let next = 0, flying = 0;
  leafMesh.setColorAt(0, col);
  function shower(info, n) {
    const r = info.r * info.k; for (let k = 0; k < n; k++) { const l = leaves[next]; leafMesh.setColorAt(next, col.copy(info.color).multiplyScalar(.8 + rand()*.6)); next = (next + 1) % LEAVES;
      const a = rand()*6.28, d = Math.sqrt(rand()) * r; l.x = info.x + Math.cos(a)*d; l.z = info.z + Math.sin(a)*d; l.y = info.cy*info.ky + (rand() - .7)*info.ry*info.ky; l.vx = (rand() - .5)*1.4; l.vy = (rand() - .5); l.vz = (rand() - .5)*1.4; l.a = rand()*6; l.t = 6 + rand()*4; }
    leafMesh.instanceColor.needsUpdate = true; leafMesh.visible = true; flying = 10;
  }
  function drift(dt) {
    if (flying <= 0) return; flying -= dt;
    for (let i = 0; i < LEAVES; i++) { const l = leaves[i]; if (l.t > 0) { l.t -= dt; if (l.y > .03) { l.vy = Math.max(-1.1, l.vy - 4*dt); l.a += dt*3; l.x += (l.vx + Math.sin(l.a)*.6)*dt; l.y += l.vy*dt; l.z += (l.vz + Math.cos(l.a*.8)*.6)*dt; } }
      dummy.position.set(l.x, Math.max(.03, l.y), l.z); if (l.y > .03) dummy.rotation.set(l.a, l.a*.7, l.a*1.3); else dummy.rotation.set(-1.571, 0, l.a); dummy.scale.setScalar(l.t > 0 ? Math.min(1, l.t) : 0); dummy.updateMatrix(); leafMesh.setMatrixAt(i, dummy.matrix); }
    leafMesh.instanceMatrix.needsUpdate = true; if (flying <= 0) leafMesh.visible = false;
  }

  // ---- the standing tree, redrawn from its parts once something is missing
  function standing(st) {
    const info = st.info, parts = T.boughs(info.name), list = [T.stem(info.name, 0, forkOf(info))];
    parts.forEach((p, i) => st.lost.has(i) ? p.g.dispose() : list.push(p.g));
    if (st.mesh) { ctx.scene.remove(st.mesh); st.mesh.geometry.dispose(); }
    T.hide(info.x, info.z); st.mesh = fixed(info, assemble(info, list));
  }
  // a torn bough as its own body
  function drop(info, p, dx, dz, speed) {
    const rx = p.rx*info.k, ry = p.ry*info.ky, [x, y, z] = world(info, p.x, p.y, p.z), g = assemble(info, [p.g]); g.translate(-p.x*info.k, -p.y*info.ky, -p.z*info.k); g.computeBoundingSphere();
    const lx = (p.from[0] - p.x)*info.k*.6, ly = (p.from[1] - p.y)*info.ky*.6, lz = (p.from[2] - p.z)*info.k*.6;
    const parts = [[0, 0, 0, rx*.55, ry*.4, rx*.55, 0, 1], [lx/2, ly/2, lz/2, Math.abs(lx)/2 + .07, Math.abs(ly)/2 + .07, Math.abs(lz)/2 + .07, 0, .6]];
    const side = Math.hypot(x - info.x, z - info.z) || 1, out = .6 + rand();
    chunks.add(meshOf(g), { x, y: y - ry*.4, z, yaw: info.yaw }, parts, clamp(rx*rx*ry*45, 14, 160), { vx: (x - info.x)/side*out - dx*speed*.04, vy: -.5, vz: (z - info.z)/side*out - dz*speed*.04, wx: (rand() - .5)*1.5, wz: (rand() - .5)*1.5 }, { mat: 'wood' });
  }
  function tear(st, n, dx, dz, speed) {
    const info = st.info, parts = T.boughs(info.name), torn = T.boughs(info.name, true);
    // lowest and on the side of the blow first
    const order = parts.map((p, i) => { const [x, , z] = world(info, p.x, p.y, p.z); return { i, w: p.y/info.ry + ((x - info.x)*dx + (z - info.z)*dz)*.4 + rand()*.5 }; }).filter(q => !st.lost.has(q.i)).sort((a, b) => a.w - b.w);
    const taken = order.slice(0, Math.min(n, Math.max(0, parts.length - 2 - st.lost.size)));
    if (!taken.length) { parts.forEach(p => p.g.dispose()); torn.forEach(p => p.g.dispose()); return; }
    for (const { i } of taken) st.lost.add(i);
    parts.forEach((p, i) => { p.g.dispose(); if (taken.some(q => q.i === i)) drop(info, torn[i], dx, dz, speed); else torn[i].g.dispose(); });
    stats.boughs += taken.length; standing(st);
  }
  // bark knocked off where the bumper struck
  function scar(st, x, z, big) {
    const info = st.info, a = Math.atan2(z - info.z, x - info.x), R = info.tr*info.k*1.12 + .012, y = .55, N = 8, h = big ? .42 : .2, w = big ? 1.1 : .6, pos = [], nor = [], c = [], uv = [], part = [], idx = [];
    const at = (u, v) => { const t = a + u*w, q = R*(1 - (v - .35)*.05); pos.push(Math.cos(t)*q, v, Math.sin(t)*q); nor.push(Math.cos(t), 0, Math.sin(t)); const k = .8 + rand()*.35; c.push(.62*k, .44*k, .24*k); uv.push(u, v); part.push(1); };
    for (let i = 0; i <= N; i++) { const u = i/N*2 - 1, edge = Math.sqrt(Math.max(0, 1 - u*u*.8)); at(u, y - h*edge*(.6 + rand()*.6)); at(u, y + h*edge*(.6 + rand()*.6)); }
    for (let i = 0; i < N; i++) { const k = i*2; idx.push(k, k+1, k+2, k+2, k+1, k+3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = meshOf(g); m.position.set(info.x, 0, info.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = false; ctx.scene.add(m); (st.scars ||= []).push(m); if (st.scars.length > 3) { const o = st.scars.shift(); ctx.scene.remove(o); o.geometry.dispose(); }
  }
  // earth and roots that come up with an uprooted tree (model metres), and the hole they leave
  function rootPlate(R) {
    const g = new THREE.CylinderGeometry(R*3.2, R*1.6, .34, 9, 1).toNonIndexed(), p = g.attributes.position, n = p.count, c = new Float32Array(n*3);
    for (let i = 0; i < n; i++) { const k = .75 + .5*Math.abs(Math.sin(p.getX(i)*37 + p.getZ(i)*91 + p.getY(i)*13) % 1); c.set([.20*k, .13*k, .08*k], i*3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1)); g.setIndex([...Array(n).keys()]); return g;
  }
  // the torn ground: a ragged ring of turned earth, dark in the middle, with a few clods
  const earth = new THREE.MeshLambertMaterial({ vertexColors: true });
  function hole(info, R) {
    const pos = [], c = [], idx = [], N = 13, ring = [[0, .012, .07], [R*1.9, .03, .11], [R*3, .09, .2], [R*4.2, .008, .17]];
    for (let j = 0; j < ring.length; j++) for (let i = 0; i < N; i++) { const [r, y, l] = ring[j], a = i/N*6.283 + j*.21, q = r*(.75 + rand()*.5), k = l*(.75 + rand()*.6); pos.push(Math.cos(a)*q, y*(.6 + rand()*.8), Math.sin(a)*q); c.push(k*1.15, k*.8, k*.5); }
    for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < N; i++) { const a = j*N + i, b = j*N + (i+1)%N; idx.push(a, b, a+N, b, b+N, a+N); }
    for (let n = 0; n < 9; n++) { const a = rand()*6.283, d = R*(2 + rand()*3), s = R*(.25 + rand()*.35), o = pos.length/3, k = .1 + rand()*.1; for (const [x, y, z] of [[-1, 0, -.6], [1, 0, -.4], [0, 0, 1], [0, 1.1, 0]]) { pos.push(Math.cos(a)*d + x*s, y*s, Math.sin(a)*d + z*s); c.push(k*1.15, k*.8, k*.5); } idx.push(o, o+3, o+1, o+1, o+3, o+2, o+2, o+3, o); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, earth); m.receiveShadow = true; m.position.set(info.x, 0, info.z); m.updateMatrix(); m.matrixAutoUpdate = false; ctx.scene.add(m); return m;
  }
  function roots(R) {
    const list = [];
    for (let i = 0; i < 7; i++) { const a = i/7*6.28 + rand()*.4, L = R*(4 + rand()*2.5), g = new THREE.CylinderGeometry(R*.08, R*.34, L, 5).toNonIndexed(), n = g.attributes.position.count;
      g.translate(0, L/2, 0); g.rotateZ(-1.65 - rand()*.35); g.rotateY(a); g.translate(0, -.05, 0);
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [.24, .16, .09]).flat(), 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1)); g.setIndex([...Array(n).keys()]); list.push(g); }
    return list;
  }
  // `unit` geometries are in metres already: assemble() scales by the tree, so they are divided by it first
  const inModel = (info, g) => g.scale(1/info.k, 1/info.ky, 1/info.k);

  // ---- the trunk gives way at height h0 (metres; 0 = roots and all)
  function fell(st, car, dx, dz, x, z, mass, speed, h0, energy) {
    const info = st.info, R = info.tr*info.k, fork = forkOf(info), up = h0 <= 0, m0 = h0/info.ky, parts = T.boughs(info.name, true), list = [T.stem(info.name, m0, fork, up ? 0 : -1)];
    parts.forEach((p, i) => st.lost.has(i) ? p.g.dispose() : list.push(p.g));
    if (up) list.push(inModel(info, rootPlate(R)), ...roots(R).map(g => inModel(info, g)));
    T.hide(info.x, info.z); if (st.mesh) { ctx.scene.remove(st.mesh); st.mesh.geometry.dispose(); st.mesh = null; }
    for (const s of st.scars || []) { ctx.scene.remove(s); s.geometry.dispose(); } st.scars = null;
    const L = Math.max(.8, fork*info.ky - h0), rc = info.r*info.k*.42, ryc = info.ry*info.ky*.5, yc = Math.max(L*.8, info.cy*info.ky - h0), Vt = R*R*L, Vc = rc*rc*ryc;
    const col = [[0, L/2, 0, R, L/2, R, 0, 1], [0, yc, 0, rc, ryc, rc, 0, Vt/Vc*.4]];
    if (up) col.push([0, 0, 0, R*2.4, .17, R*2.4, 0, Vt/(R*R*5.76*.17)*.25]);
    const M = clamp(Math.PI*R*R*L*DENSITY*1.4*(up ? 1.25 : 1), 45, 2600), hc = (L/2 + yc*.4)/1.4, H = info.cy*info.ky + info.ry*info.ky - h0;
    const v = launch(car, dx, dz, x, z, { mass: M, hc, size: H, energy, speed, vmax: Math.min(speed*.35, up ? 3.5 : 5) });      // wood and roots hold on: a tree topples, it does not fly
    // a tree that has been broken at the foot goes over even if the car had nothing left to give it
    // enough to go over its own footing (a root plate is wide): uprooted it leans away from the blow, snapped it swings back over it
    const foot = up ? R*2.4 : R, R2 = hc*hc + foot*foot, need = 1.7*2*Math.sqrt(1.5*9.81*(Math.sqrt(R2) - hc)/R2), spin = Math.hypot(v.wx, v.wz), want = clamp(spin, Math.max(.6, need), Math.max(1.6, need));
    if (up || spin < 1e-3) { const way = up ? 1 : -1; v.wx = way*dz*want; v.wz = -way*dx*want; if (up) { v.vx = dx*want*hc*.8; v.vz = dz*want*hc*.8; } } else { v.wx *= want/spin; v.wz *= want/spin; }
    if (!car) { v.vx = dx*Math.min(speed*.3, 4); v.vz = dz*Math.min(speed*.3, 4); }
    st.top = chunks.add(meshOf(assemble(info, list, -h0)), { x: info.x, y: h0 + (up ? .22 : .04), z: info.z, yaw: info.yaw }, col, M, v, { damping: .2, mat: 'wood' });
    if (!up) { const low = h0 < .3; st.stump = fixed(info, assemble(info, [T.stem(info.name, 0, m0, 1)])); shorten(ctx, st.post, low ? 0 : h0); stats.snapped++; }
    else { st.stump = hole(info, R); shorten(ctx, st.post, 0); stats.uprooted++; }
    st.level = 3;
    // twigs and chips of wood
    for (let i = 0; i < 14; i++) splinter(info.x + (rand() - .5)*R*2, h0 + rand()*.4 + .1, info.z + (rand() - .5)*R*2, dx*speed*.2 + (rand() - .5)*4, rand()*2.5, dz*speed*.2 + (rand() - .5)*4);
    shower(info, 80); ctx.shadowsDirty = true;
  }
  const woodColor = new THREE.Color(); let bits = null;
  function splinter(x, y, z, vx, vy, vz) { const s = bits?.add(x, y, z, rand()*6.28, .02 + rand()*.04, .02 + rand()*.03, .1 + rand()*.3, .15, woodColor.setRGB(.5, .34, .17).multiplyScalar(.7 + rand()*.6), vx, vy, vz, 'wood'); if (s) s.life = 60 + rand()*60; }

  // what a fire leaves of a tree that was still standing: the same tree, black and bare
  ctx.felling.char = post => {
    let st = state.get(post); if (st?.level === 3) return false;
    const info = st?.info || T.at(post.x, post.z); if (!info || info.lift) return false;
    if (!st) state.set(post, st = { post, info, dmg: 0, level: 0, lost: new Set(), t: 0, last: 0 });
    st.info = { ...st.info, color: new THREE.Color(.1, .08, .06), burnt: true }; st.level = Math.max(st.level, 1); standing(st);
    for (const s of st.scars || []) { ctx.scene.remove(s); s.geometry.dispose(); } st.scars = null; return true;
  };

  B.tree = (post, car, speed, nx, nz, x, z, mass) => {
    let st = state.get(post);
    if (st?.level === 3) return false;                       // a stump is only an obstacle
    const p = mass*speed, dx = -nx, dz = -nz;
    if (st && clock - st.t < .4 && p <= st.last*1.2) return false;
    if (p < 2000) return false;
    const info = st?.info || T.at(post.x, post.z); if (!info || info.lift) return false;      // trees on terraces stand as they are
    if (!st) state.set(post, st = { post, info, dmg: 0, level: 0, lost: new Set(), t: 0, last: 0 });
    st.t = clock; st.last = p; stats.hits++;
    const R = info.tr*info.k, S = clamp((R/.2)**2, .22, 3), snap = 15000*S, uproot = 32000*S, branch = 6500*Math.sqrt(S), eff = p*(1 + st.dmg);
    st.dmg = Math.min(1, st.dmg + p/(snap*3));
    const e = { x, z }, at = car || { heaveV: 0 };
    if (eff >= snap) {
      const up = eff >= uproot, low = R < .16, h0 = up ? 0 : low ? .18 : .55 + rand()*.25;
      fell(st, car, dx, dz, x, z, mass, speed, h0, .45*Math.min(snap, p)*Math.min(speed, 8));
      const D = ctx.traffic?.driving; if (D && car === D.v) { D.shake = Math.max(D.shake || 0, .22); if (low || up) D.heaveV += .7; }
      ctx.audio?.play?.('crash', clamp(p/25000, .5, 1), e); ctx.audio?.play?.('thud', 1, e);
      ctx.bus.emit('impact', { x: info.x + dx*1.5, z: info.z + dz*1.5, r: 2.5, vx: dx*3, vz: dz*3, mass: 300, by: 'tree' });
      return true;
    }
    if (eff >= branch) { tear(st, eff >= branch*1.7 ? 2 : 1, dx, dz, speed); st.level = 2; shower(info, 55); ctx.audio?.play?.('crash', .35, e); }
    else { shower(info, 24); st.level = Math.max(st.level, 1); }
    scar(st, x, z, eff >= branch); ctx.audio?.play?.('thud', clamp(p/12000, .3, .9), e);
    return false;
  };

  // shaders and code are made ready while nothing happens, so that the first blow does not stall a frame
  async function warm() {
    const { Pieces } = await import('../lib/debris-pieces.js'); bits = new Pieces(ctx, [20, 40, 60]);
    const info = { name: 'broad', k: 1, ky: 1, color: new THREE.Color(1, 1, 1), x: 0, z: 0 }, parts = T.boughs('broad'), g = new THREE.Group();
    g.add(meshOf(assemble(info, [T.stem('broad', 0, 4, 1), ...parts.map(p => p.g), rootPlate(.2), ...roots(.2)])));
    const compile = o => ctx.renderer.compileAsync?.(o, ctx.camera, ctx.scene) ?? Promise.resolve();
    leafMesh.visible = true; compile(leafMesh).finally(() => { if (flying <= 0) leafMesh.visible = false; }); compile(bits.mesh); ctx.scene.add(g); compile(g).finally(() => { ctx.scene.remove(g); g.traverse(o => o.geometry?.dispose()); });
  }
  // the boughs of every shape, one a frame, then each fed once through the code that joins them
  const todo = T.species.flatMap(n => [[n, false], [n, true]]);
  function rehearse() { const [n, fallen] = todo.pop(), info = { name: n, k: 1, ky: 1, color: new THREE.Color(1, 1, 1) }; assemble(info, [T.stem(n, 0, 3, -1), ...T.boughs(n, fallen).map(p => p.g)]).dispose(); }
  let frames = 0;
  return dt => { clock += dt; if (++frames === 100) { warm(); chunks.prepare(); } else if (frames > 130 && todo.length) rehearse(); chunks.update(dt); bits?.update(dt); drift(dt); };
}
