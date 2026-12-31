// Runs the hand-made places: a light silhouette of each is always there, the full version is built in small time slices when the camera comes near.
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial } from './places-kit.js';
const LIMIT = 36000;                          // vertices per mesh: bigger ones take too long to hand over in one frame

// Steps and platforms people can climb: height above the ground at a spot, along the front from p to q (left to right) and w metres before it.
// Every surface function has to answer a finite number, always (0 outside its zone): one bad value would make the street floor NaN.
export function floors(geo) {
  const list = [], surfaces = [];
  // (no closure per call: the floor is asked for thousands of times a frame, and each one was garbage to collect)
  geo.addSurface = f => { const g = (x, z) => { let y = 0; try { y = +f(x, z); } catch { y = 0; } return Number.isFinite(y) ? y : 0; }; surfaces.push(g); geo.floorRev = (geo.floorRev || 0) + 1; return g; };      // (floorRev: what has been looked up of the ground is looked up again, lib/treads.js)
  geo.addFloor = (p, q, u0, u1, w0, w1, h) => { const L = Math.hypot(q[0]-p[0], q[1]-p[1]) || 1; list.push({ x: p[0], z: p[1], c: (q[0]-p[0])/L, s: (q[1]-p[1])/L, u0, u1, w0, w1, h }); geo.floorRev = (geo.floorRev || 0) + 1; };
  const street = (x, z) => { let y = geo.roadFloor?.(x, z) || 0; if (!Number.isFinite(y)) y = 0;
    for (const f of surfaces) { const v = f(x, z); if (Number.isFinite(v) && v > y) y = v; }
    for (let i = 0; i < list.length; i++) { const f = list[i], dx = x-f.x, dz = z-f.z, u = dx*f.c + dz*f.s, w = -dx*f.s + dz*f.c; if (u > f.u0 && u < f.u1 && w > f.w0 && w < f.w1) { let v = 0; try { v = +f.h(w, u); } catch { v = 0; } if (v > y && v < Infinity) y = v; } }
    return y; };
  geo.streetFloor = street;      // the street's own floor, without any storey above or below
  geo.floor = (x, z, at) => { const s = street(x, z); if (at === undefined || !geo.storeys?.length) return s; const f = geo.level(x, z, at, s); return Number.isFinite(f) ? f : s; };
  return street;
}

export function runPlaces(ctx, list, byId) {
  floors(ctx.geo); const extras = [];
  const mat = placeMaterial(ctx.uniforms, {}), ground = groundMaterial(ctx.uniforms), NEAR = ctx.touch ? 110 : 210, jobs = [], items = [];
  const mesh = (B, m, order, shadow = true, anchor = null) => { const g = B.geometry(); if (anchor?.p.abs || anchor?.p.level !== undefined) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + (anchor.p.level ?? 0)), 1));      // built at real heights (p.abs) or above a floor the place states itself (p.level), not on the ground of its centre
    else if (anchor) { const n = g.attributes.position.count, a = new Float32Array(n*2); for (let i=0;i<n;i++) { a[i*2]=anchor.x; a[i*2+1]=anchor.z; } g.setAttribute('aAnchor',new THREE.BufferAttribute(a,2)); } const o = new THREE.Mesh(g, m); if (order) o.renderOrder = order; o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); return o; };
  const fresh = K => { const last = K.marks.at(-1); K.pos = []; K.nor = []; K.col = []; K.uv = []; K.info = []; K.idx = []; K.marks = last ? [[0, last[1], last[2]]] : []; };
  function* build(it) {                       // full version
    const K = new Kit(false), G = new Ground(), g = new THREE.Group(); g.matrixAutoUpdate = false; g.updateMatrix(); K.at(it.x, it.z);
    const flush = () => { if (K.idx.length) g.add(mesh(K, mat, 0, true, it)); fresh(K); };
    for (const _ of it.p.build(K, G, byId, ctx)) { if (K.pos.length / 3 > LIMIT) { yield; flush(); } yield; if (it.state < 0) return g.traverse(o => o.geometry?.dispose()); }
    yield; flush(); yield; if (G.idx.length) { const m = mesh(G, ground, -6.5, false); g.add(m); } yield;
    it.near = g; ctx.scene.add(g); it.far.visible = false; it.state = 2; if (it.d < 200) ctx.shadowsDirty = true;
  }
  for (const p of list) {
    const K = new Kit(true), it = { p, x: p.x, z: p.z, r: p.r || 40, state: 0, d: 0 }; K.at(p.x, p.z); it.rec = K.rec = [];
    try { for (const _ of p.build(K, null, byId, ctx)); } catch (e) { console.error('place', p.name, e); continue; }
    it.far = mesh(K, mat, 0, true, it); ctx.scene.add(it.far); items.push(it); p.solid?.(ctx.geo, byId); if (p.extra) extras.push(p.extra(ctx, byId));
  }
  const drop = it => { ctx.scene.remove(it.near); ctx.curated?.remove(it.near); it.near.traverse(o => o.geometry?.dispose()); it.near = null; it.far.visible = true; it.state = 0; };
  ctx.placeItems = items; let tick = 1;
  return dt => {
    if ((tick += dt) > .25) { tick = 0; const c = ctx.camera.position, R = ctx.quality < 2 ? Math.min(NEAR, 130) : ctx.viewHigh ? 420 : NEAR;
      for (const it of items) { it.d = Math.hypot(Math.max(0, Math.hypot(c.x - it.x, c.z - it.z) - it.r), Math.max(0, c.y - 60)); const near = R * (it.p.reach || 1);
        if (it.state === 0 && it.d < near) { it.state = 1; jobs.push({ it, run: build(it) }); } else if (it.state === 2 && it.d > near + 70) drop(it); }
      jobs.sort((a, b) => a.it.d - b.it.d); }
    for (const f of extras) f(dt); ctx.placesBusy = jobs.length > 0; const t = performance.now(); while (jobs.length && performance.now() - t < 2.5) { const j = jobs[0]; let done = true; try { done = j.run.next().done; } catch (e) { console.error('place', j.it.p.name, e); } if (done) jobs.splice(jobs.indexOf(j), 1); }
  };
}
