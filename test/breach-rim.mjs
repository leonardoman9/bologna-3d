// Offline checks for the deterministic broken-rim geometry (lib/breach-rim.js):
// layered wall reveals, attached ragged plaster lips, multiscale cracks, partial bricks,
// distinct entry/exit looks, broken slabs, no floating/occluding pieces, shared material.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const R = await import('../lib/breach-rim.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 4).join(' | ')); }
};

function blob(cx, cy, rx, ry, n = 18, phase = .4) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const r = 1 + .17 * Math.sin(a * 3 + phase) + .08 * Math.sin(a * 5 + phase * 2);
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
  }
  return pts;
}
function wallSurf(id = 'wall:test:1') {
  return { id, ox: 0, oz: 0, tx: 1, tz: 0, L: 8, nx: 0, nz: 1, y0: 0, y1: 4, thickness: .42 };
}
const WALL_VOL = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
function wallOpening(shift = [.22, .05]) {
  const front = blob(4, 2, 1.05, .85, 20);
  const back = front.map(([u, y]) => [u + shift[0], y + shift[1]]);
  return { id: 'o:test:1', polygon: front, frontPolygon: front, backPolygon: back, through: true };
}
function slabSurf(id = 'slab:test:1') {
  return { id, isSlab: true, x0: 0, x1: 6, z0: 0, z1: 6, y0: 0, y1: .22, thickness: .22 };
}
function slabOpening() {
  const ring = blob(3, 3, .9, .75, 18, 1.1);
  return { id: 'h:test:1', polygon: ring, frontPolygon: ring, backPolygon: ring, through: true };
}

function pointInPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function distToRing(p, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2));
    best = Math.min(best, Math.hypot(p[0] - (a[0] + ex * t), p[1] - (a[1] + ey * t)));
  }
  return best;
}
function colorSet(colors) {
  const s = new Set();
  for (let i = 0; i < colors.length; i += 3) s.add(`${Math.round(colors[i] * 40)},${Math.round(colors[i + 1] * 40)},${Math.round(colors[i + 2] * 40)}`);
  return s;
}
function nearColor(colors, hex) {
  const c = new THREE.Color(hex);
  for (let i = 0; i < colors.length; i += 3) {
    if (Math.abs(colors[i] - c.r) < .06 && Math.abs(colors[i + 1] - c.g) < .06 && Math.abs(colors[i + 2] - c.b) < .06) return true;
  }
  return false;
}
function rayHitsOpening(geom, origin, dir, far = 4) {
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
  const rc = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize(), 0, far);
  return rc.intersectObject(mesh, false).length;
}

await check('M1 shared vertex-coloured material, no lighting/transparency', () => {
  const ctx = { breachMaterials: {} };
  const m1 = R.rimMaterial(ctx), m2 = R.rimMaterial(ctx);
  assert.equal(m1, m2, 'same material for the same context');
  assert.ok(m1.isMeshLambertMaterial, 'lambert material');
  assert.equal(m1.vertexColors, true, 'vertex colours enabled');
  assert.notEqual(m1.transparent, true, 'opaque');
  assert.equal(m1.map ?? null, null, 'no texture');
  assert.equal(ctx.breachMaterials.rim, m1, 'registered on ctx.breachMaterials');
  const other = R.rimMaterial({});
  assert.notEqual(other, m1, 'separate context gets its own shared material');
  assert.equal(R.rimMaterial(), R.rimMaterial(), 'fallback material shared too');
  return m1.name;
});

await check('W1 wall rim: deterministic, detailed, layered, volume-clamped, no occluded hole', () => {
  const surf = wallSurf(), opening = wallOpening();
  const t0 = performance.now();
  const rim = R.buildRim(surf, [opening], false, WALL_VOL);
  const ms = performance.now() - t0;
  assert.ok(rim && rim.triangles > 300, 'rich rim geometry: ' + rim?.triangles);
  assert.equal(rim.positions.length, rim.triangles * 9);
  assert.equal(rim.normals.length, rim.positions.length);
  assert.equal(rim.colors.length, rim.positions.length);
  for (const v of rim.positions) assert.ok(Number.isFinite(v), 'finite position');
  for (const v of rim.normals) assert.ok(Number.isFinite(v), 'finite normal');
  for (const v of rim.colors) assert.ok(v >= 0 && v <= 1, 'colour in range');
  assert.ok(rim.stats.revealTris > 100, 'layered reveal triangles: ' + rim.stats.revealTris);
  assert.ok(rim.stats.lipTris > 50, 'ragged face lip triangles: ' + rim.stats.lipTris);
  assert.ok(rim.stats.crackTris > 10, 'multiscale cracks present: ' + rim.stats.crackTris);
  assert.ok(rim.stats.brickTris > 10, 'partial bricks present: ' + rim.stats.brickTris);
  // volume: wall x 0..8, y 0..4, z in [-.42,0] plus at most ~3 cm proud face layers
  let zmin = Infinity, zmax = -Infinity, frontProud = 0, backProud = 0;
  for (let i = 0; i < rim.positions.length; i += 3) {
    const x = rim.positions[i], y = rim.positions[i + 1], z = rim.positions[i + 2];
    assert.ok(x >= -.001 && x <= 8.001, 'x inside wall: ' + x);
    assert.ok(y >= -.001 && y <= 4.001, 'y inside wall: ' + y);
    zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
    if (z > .002) frontProud++; if (z < -.422) backProud++;
  }
  assert.ok(zmin >= -.42 - .034 && zmax <= .034, `inside wall volume (+proud layers): ${zmin.toFixed(3)}..${zmax.toFixed(3)}`);
  assert.ok(frontProud > 50 && backProud > 10, `both faces get proud layers/lips (${frontProud}/${backProud})`);
  // face pieces (lips, cracks, bricks) stay outside the real entry/exit contours; the reveal grid
  // lies on the swept tunnel between them (an oblique tunnel can project inside the entry contour).
  for (let i = 0; i < rim.positions.length; i += 3) {
    const p = [rim.positions[i], rim.positions[i + 1]], z = rim.positions[i + 2];
    const ring = z > -.002 ? opening.frontPolygon : z < -.416 ? opening.backPolygon : null;
    if (ring && pointInPoly(p, ring)) {
      const d = distToRing(p, ring);
      assert.ok(d < .004, `face vertex inside opening: ${p[0].toFixed(3)},${p[1].toFixed(3)} z=${z.toFixed(3)} (edge ${d.toFixed(3)})`);
    }
  }
  for (let t = 0; t < rim.triangles; t++) {
    const o = t * 9;
    const zs = [rim.positions[o + 2], rim.positions[o + 5], rim.positions[o + 8]];
    if (Math.min(...zs) < -.002 && Math.max(...zs) > -.416) continue; // reveal strip through the thickness
    const cx = (rim.positions[o] + rim.positions[o + 3] + rim.positions[o + 6]) / 3;
    const cy = (rim.positions[o + 1] + rim.positions[o + 4] + rim.positions[o + 7]) / 3;
    const ring = Math.max(...zs) > -.416 ? opening.frontPolygon : opening.backPolygon;
    if (pointInPoly([cx, cy], ring)) assert.ok(distToRing([cx, cy], ring) < .004, 'face triangle centroid inside hole');
  }
  // raycast through the interior of the opening does not hit any rim triangle
  const geom = R.rimGeometry(surf, [opening], false, WALL_VOL);
  assert.ok(geom && geom.userData.rim.triangles === rim.triangles, 'geometry built with metadata');
  assert.ok(geom.boundingSphere && Number.isFinite(geom.boundingSphere.radius));
  for (const [du, dy] of [[0, 0], [-.3, 0], [.3, 0], [0, -.25], [0, .25]]) {
    assert.equal(rayHitsOpening(geom, [4 + du, 2 + dy, 2], [0, 0, -1]), 0, 'ray through hole centre blocked');
    assert.equal(rayHitsOpening(geom, [4 + du, 2 + dy, -2], [0, 0, 1]), 0, 'ray from inside through hole blocked');
  }
  // materials: many tones including brick, plaster, mortar, concrete and cracks
  const cs = colorSet(rim.colors);
  assert.ok(cs.size >= 24, 'layered colour variety: ' + cs.size);
  assert.ok(nearColor(rim.colors, 0x9c4830) || nearColor(rim.colors, 0xa85a38) || nearColor(rim.colors, 0x87392a), 'brick tones');
  assert.ok(nearColor(rim.colors, 0x9b8b72) || nearColor(rim.colors, 0x8a7c66), 'mortar tones');
  assert.ok(nearColor(rim.colors, 0xc4b096) || nearColor(rim.colors, 0xd0bea2), 'plaster tones');
  assert.ok(nearColor(rim.colors, 0x8d8a82) || nearColor(rim.colors, 0x7b7972), 'cement/concrete tones');
  assert.ok(nearColor(rim.colors, 0x1a1410), 'crack tones');
  // entry/exit differ: front face has wider/taller plaster lip and more cracks than the back
  assert.ok(frontProud > backProud * 1.15, `entry/exit distinct (${frontProud} front vs ${backProud} back)`);
  // determinism
  const again = R.buildRim(surf, [opening], false, WALL_VOL);
  assert.equal(again.triangles, rim.triangles);
  assert.deepEqual(again.positions, rim.positions);
  assert.deepEqual(again.colors, rim.colors);
  const other = R.buildRim(wallSurf('wall:test:other'), [opening], false, WALL_VOL);
  assert.notDeepEqual(other.positions, rim.positions, 'different surface id gives a different rim');
  return `${rim.triangles} tris (${ms.toFixed(1)} ms), ${cs.size} tones`;
});

await check('W2 concrete wall option colors concrete and partial brick; oblique entry/exit both rendered', () => {
  const surf = wallSurf('wall:concrete:1');
  const opening = wallOpening([.3, -.05]);
  const rim = R.buildRim(surf, [opening], false, WALL_VOL, { concrete: true });
  assert.ok(rim && rim.concrete === true, 'concrete mode reported');
  assert.ok(nearColor(rim.colors, 0x8d8a82) || nearColor(rim.colors, 0x7b7972) || nearColor(rim.colors, 0xa09b90), 'concrete tones present');
  // oblique exit exists: geometry in the swept region away from the front contour
  let maxX = -Infinity; for (let i = 0; i < rim.positions.length; i += 3) maxX = Math.max(maxX, rim.positions[i]);
  assert.ok(maxX > 5.3, 'exit contour shifted with the real back polygon');
  // no-through openings produce nothing
  const noThrough = R.buildRim(surf, [{ ...opening, through: false }], false, WALL_VOL);
  assert.equal(noThrough, null, 'non-through opening skipped');
  assert.equal(R.buildRim(surf, [], false, WALL_VOL), null, 'no openings');
  assert.equal(R.buildRim(surf, [{ polygon: [[0, 0], [1, 0]], through: true }], false, WALL_VOL), null, 'degenerate contour skipped');
  return 'concrete tones + shifted exit';
});

await check('S1 slab rim: broken slab edge layers, rebar, aggregate, cracked top, no occlusion', () => {
  const surf = slabSurf(), opening = slabOpening();
  const rim = R.buildRim(surf, [opening], true, null);
  assert.ok(rim && rim.slab === true && rim.triangles > 300, 'slab rim triangles: ' + rim?.triangles);
  assert.ok(rim.stats.revealTris > 100 && rim.stats.lipTris > 50 && rim.stats.crackTris > 10, 'slab layers + lips + cracks');
  for (let i = 0; i < rim.positions.length; i += 3) {
    const x = rim.positions[i], y = rim.positions[i + 1], z = rim.positions[i + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), 'finite slab vertex');
    assert.ok(x >= -.001 && x <= 6.001, 'slab x bounds: ' + x);
    assert.ok(z >= -.001 && z <= 6.001, 'slab z bounds: ' + z);
    assert.ok(y >= -.001 - .034 && y <= .22 + .034, `slab y volume: ${y}`);
  }
  assert.ok(nearColor(rim.colors, 0x8d8a82) || nearColor(rim.colors, 0x7b7972) || nearColor(rim.colors, 0x6f6c66), 'concrete body');
  assert.ok(nearColor(rim.colors, 0x4a3f38) || nearColor(rim.colors, 0x5c4435) || nearColor(rim.colors, 0x3e3631), 'rebar tones');
  assert.ok(nearColor(rim.colors, 0x1a1410), 'cracks in slab edge');
  // top finish palette present (terracotta / stone / wood / concrete)
  const topFinish = [0xa45a3c, 0x8a857a, 0x6b4a2e, 0x8d8a82].some(c => nearColor(rim.colors, c));
  assert.ok(topFinish, 'top finish tones');
  // nothing inside the hole footprint except the contour boundary
  for (let i = 0; i < rim.positions.length; i += 3) {
    const p = [rim.positions[i], rim.positions[i + 2]];
    if (pointInPoly(p, opening.polygon)) assert.ok(distToRing(p, opening.polygon) < .004, 'slab vertex inside hole');
  }
  const geom = R.rimGeometry(surf, [opening], true, null);
  for (const [dx, dz] of [[0, 0], [.25, 0], [0, .25], [-.2, -.15]]) {
    assert.equal(rayHitsOpening(geom, [3 + dx, 2, 3 + dz], [0, -1, 0]), 0, 'vertical ray through slab hole blocked');
    assert.equal(rayHitsOpening(geom, [3 + dx, -2, 3 + dz], [0, 1, 0]), 0, 'vertical ray from below through slab hole blocked');
  }
  const again = R.buildRim(surf, [opening], true, null);
  assert.deepEqual(again.positions, rim.positions);
  assert.deepEqual(again.colors, rim.colors);
  return `${rim.triangles} tris, top finish ${topFinish}`;
});

await check('B1 multiple openings keep budgets bounded and restoreable (pure arrays)', () => {
  const surf = wallSurf('wall:multi:1');
  const a = blob(2.2, 2, .8, .7, 16, .2), b = blob(5.6, 2.1, .85, .75, 16, 1.4);
  const ops = [
    { id: 'a', polygon: a, frontPolygon: a, backPolygon: a, through: true },
    { id: 'b', polygon: b, frontPolygon: b, backPolygon: b, through: true },
  ];
  const rim = R.buildRim(surf, ops, false, WALL_VOL);
  assert.ok(rim && rim.openings === 2 && rim.stats.openings === 2);
  assert.ok(rim.triangles < 16000, 'triangle budget bounded: ' + rim.triangles);
  assert.equal(rim.triangles * 3, rim.vertices);
  const small = R.buildRim(surf, ops, false, WALL_VOL, { maxTriangles: 200 });
  assert.ok(small.triangles <= 200, 'triangle cap honoured: ' + small.triangles);
  return `${rim.triangles} tris for two openings`;
});

await check('B2 24 openings: structural coverage reserved before details at every budget', () => {
  const surf = { ...wallSurf('wall:multi24:1'), L: 7.5, y1: 7 };
  const ops = [];
  for (let i = 0; i < 24; i++) {
    const poly = blob(1 + (i % 4) * 1.6, 1 + Math.floor(i / 4) * .85, .45, .32, 48);
    ops.push({ id: 'm' + i, polygon: poly, frontPolygon: poly, backPolygon: poly, through: true });
  }
  const topTarget = Math.max(...ops.flatMap(o => o.polygon.map(p => p[1])));
  const countNear = (rim, poly) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    let n = 0;
    for (let t = 0; t < rim.triangles; t++) {
      const o = t * 9;
      let ok = true;
      for (let c = 0; c < 3; c++) {
        const x = rim.positions[o + c * 3], y = rim.positions[o + c * 3 + 1], z = rim.positions[o + c * 3 + 2];
        if (x < x0 - .02 || x > x1 + .02 || y < y0 - .02 || y > y1 + .02 || z < -.426 || z > .004) { ok = false; break; }
      }
      if (ok) n++;
    }
    return n;
  };
  const reports = [];
  for (const budget of [null, 5000, 3000, 1000]) {
    const rim = R.buildRim(surf, ops, false, WALL_VOL, budget == null ? {} : { maxTriangles: budget });
    assert.ok(rim && rim.openings === 24, `all openings kept (budget ${budget})`);
    const per = rim.stats.perOpening;
    assert.equal(per.length, 24, 'one coverage entry per opening');
    for (let i = 0; i < 24; i++) {
      assert.ok(per[i].edges >= 40, `opening ${i} contour edges counted`);
      assert.ok(per[i].revealTris >= 2 * per[i].edges, `opening ${i} reveal truncated at budget ${budget}: ${per[i].revealTris} < ${2 * per[i].edges}`);
      assert.ok(countNear(rim, ops[i].polygon) > 0, `no triangles near opening ${i} at budget ${budget}`);
    }
    let ymax = -Infinity;
    for (let k = 1; k < rim.positions.length; k += 3) ymax = Math.max(ymax, rim.positions[k]);
    assert.ok(ymax >= topTarget - .01, `last row reached at budget ${budget}: ymax ${ymax.toFixed(3)} vs ${topTarget.toFixed(3)}`);
    if (budget == null) {
      assert.equal(rim.stats.revealLevel, 2, 'full layered reveal when it fits');
      assert.ok(rim.triangles <= 32000, 'default budget respected: ' + rim.triangles);
      assert.ok(per.every(p => p.detailTris > 0), 'every opening also gets details');
      assert.ok(per.every(p => p.triangles === p.revealTris + p.detailTris));
    } else if (budget >= 2304) {
      assert.ok(rim.triangles <= budget, `budget ${budget} respected: ${rim.triangles}`);
      assert.ok(per.every(p => p.detailTris > 0), `details distributed to every opening at budget ${budget}`);
    } else {
      // even below the minimum structural cost, complete coverage wins: nothing is left uncovered
      assert.ok(rim.stats.revealTris >= 2 * 24 * 48 && rim.triangles >= rim.stats.revealTris, 'structural coverage completes over budget');
    }
    reports.push(`${budget ?? 'def'}:${rim.triangles}/${rim.stats.revealLevel}`);
  }
  return reports.join(' ');
});

await check('B3 reduced budget on a slab keeps its reveal complete and bounded', () => {
  const surf = slabSurf('slab:tight:1'), opening = slabOpening();
  const rim = R.buildRim(surf, [opening], true, null, { maxTriangles: 120 });
  assert.ok(rim && rim.triangles <= 120, 'slab cap honoured: ' + rim?.triangles);
  const per = rim.stats.perOpening[0];
  assert.ok(per && per.revealTris >= 2 * per.edges, 'slab reveal complete');
  assert.ok(rim.stats.revealLevel <= 1, 'slab simplified for the tight budget');
  return `${rim.triangles} tris, level ${rim.stats.revealLevel}`;
});

// ---- V3: surface damage driven by the real store grid (partial marks, car abrasion, explosion soot) ----
const { damageStore } = await import('../lib/breach-store.js');
function realDamaged(kmh, mass = 1400) {
  const ctx = {}, store = damageStore(ctx);
  const S = store.register({ a: [0, 0], b: [8, 0], y0: 0, y1: 4, thickness: .42, owners: ['rimfield'], kind: 0, faces: [] });
  const v = kmh / 3.6;
  store.commit({ id: 'rim-crash', source: 'crash', kinetic: true, speed: v, mass, blast: false, radius: 1.0, time: 0,
    contact: { episode: kmh }, hw: .91, hl: 2.15, dir: { x: 0, y: 0, z: 1 },
    hit: { id: S.id, surfaceId: S.id, kind: 'wall', t: .5, x: 4, y: .52, z: 0, nx: S.nx, ny: 0, nz: S.nz, owner: S.id, hw: .91, hl: 2.15 }, surfaceId: S.id });
  return { store, S, d: store.damage(S.id) };
}
function realBlast(power = 60000, x = 4, y = 1.2) {
  const ctx = {}, store = damageStore(ctx);
  const S = store.register({ a: [0, 0], b: [8, 0], y0: 0, y1: 4, thickness: .42, owners: ['rimfield'], kind: 0, faces: [] });
  store.commit({ id: 'rim-blast', source: 'blast', power, radius: 1.6, blast: true, time: 0,
    dir: { x: 0, y: 0, z: 1 },
    hit: { id: S.id, surfaceId: S.id, kind: 'wall', t: x / 8, x, y, z: 0, nx: S.nx, ny: 0, nz: S.nz, owner: S.id }, surfaceId: S.id });
  return { store, S, d: store.damage(S.id) };
}
function storeSurf(S) { return { id: S.id, ox: 0, oz: 0, tx: 1, tz: 0, L: 8, nx: S.nx, nz: S.nz, y0: 0, y1: 4, thickness: .42 }; }
const STORE_VOL = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
function inPoly(p, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function checkBounds(geom, label, wall = { x: [0, 8], y: [0, 4] }) {
  for (let i = 0; i < geom.triangles * 3; i++) {
    const x = geom.positions[i * 3], y = geom.positions[i * 3 + 1], z = geom.positions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), label + ': finite vertex');
    assert.ok(x >= wall.x[0] - .001 && x <= wall.x[1] + .001, `${label}: x inside wall (${x})`);
    assert.ok(y >= wall.y[0] - .001 && y <= wall.y[1] + .001, `${label}: y inside wall (${y})`);
    assert.ok(z >= -.034 && z <= .42 + .034, `${label}: z inside wall volume+proud (${z})`);
  }
}
function checkOutsideOpenings(geom, openings, label) {
  const collect = o => [o.frontPolygon || o.polygon, o.backPolygon || o.polygon];
  for (let t = 0; t < geom.triangles; t++) {
    const o = t * 9;
    const zs = [geom.positions[o + 2], geom.positions[o + 5], geom.positions[o + 8]];
    const maxZ = Math.max(...zs), minZ = Math.min(...zs);
    const cx = (geom.positions[o] + geom.positions[o + 3] + geom.positions[o + 6]) / 3;
    const cy = (geom.positions[o + 1] + geom.positions[o + 4] + geom.positions[o + 7]) / 3;
    for (const op of openings) {
      const [front, back] = collect(op);
      if (minZ >= -.04 && maxZ <= .002 && inPoly([cx, cy], front)) assert.ok(distToRing([cx, cy], front) < .006, label + ': front detail triangle deep inside opening');
      if (minZ >= .419 && maxZ <= .46 && inPoly([cx, cy], back)) assert.ok(distToRing([cx, cy], back) < .006, label + ': back detail triangle deep inside opening');
    }
  }
}

await check('R1 partial crash marks come from the real damage grid (15 light, 35 richer), deterministic and bounded', () => {
  const a = realDamaged(15), b = realDamaged(35);
  assert.equal(a.d.openings.length, 0); assert.equal(b.d.openings.length, 0, 'low/medium hits leave collisions intact');
  assert.equal(a.d.grid.dmg.length > 0, true, 'real store grid present');
  const sa = storeSurf(a.S), sb = storeSurf(b.S);
  const ra = R.buildSurfaceDamage(sa, a.d, false, STORE_VOL), rb = R.buildSurfaceDamage(sb, b.d, false, STORE_VOL);
  assert.ok(ra && ra.stats.partial && ra.stats.surfaceDamage, '15 km/h partial surface damage exists');
  assert.ok(ra.stats.patchTris > 0 && ra.stats.crackTris > 0 && ra.stats.abrasionTris > 0, 'plaster, tapered cracks and car abrasion');
  assert.equal(ra.stats.scorchTris, 0, 'no explosion soot for a car');
  assert.ok(rb && rb.triangles > ra.triangles * 1.5, `35 km/h carries more damage (${ra.triangles} -> ${rb.triangles})`);
  assert.ok(rb.stats.brickTris > 0, 'partially exposed bricks/mortar at 35 km/h');
  checkBounds(ra, '15 partial'); checkBounds(rb, '35 partial');
  // localized band, never a full-wall rectangle
  const bbox = g => { let x0 = 1e9, x1 = -1e9; for (let i = 0; i < g.positions.length; i += 3) { x0 = Math.min(x0, g.positions[i]); x1 = Math.max(x1, g.positions[i]); } return [x0, x1]; };
  const [x0, x1] = bbox(rb);
  assert.ok(x1 - x0 < 3.2 && x0 > 1.5 && x1 < 6.5, `damage stays in the local band (${x0.toFixed(2)}..${x1.toFixed(2)})`);
  const ra2 = R.buildSurfaceDamage(sa, a.d, false, STORE_VOL);
  assert.deepEqual(ra2.positions, ra.positions, 'deterministic partial geometry');
  const ga = R.surfaceDamageGeometry(sa, a.d, false, STORE_VOL);
  assert.ok(ga && ga.userData.rim.partial === true && ga.userData.surfaceDamage.partial === true, 'geometry carries partial metadata');
  assert.equal(R.buildSurfaceDamage(sa, { grid: { nc: 4, nr: 4, du: 1, dy: 1, lo: 0, Y0: 0, dmg: new Float32Array(16), gone: new Uint8Array(16), glass: new Uint8Array(16) }, events: [] }, false, STORE_VOL), null, 'zero damage produces nothing');
  return `15:${ra.triangles} tris, 35:${rb.triangles} tris (bricks ${rb.stats.brickTris}), band ${(x1 - x0).toFixed(2)} m`;
});

await check('R2 through-hole rim: real crash field adds irregular damage around the hole, thickness first, no occlusion', () => {
  const m = realDamaged(75), surf = storeSurf(m.S), opening = m.d.openings[0];
  assert.ok(opening, 'real 75 km/h crash opens an opening');
  const rim = R.buildRim(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  assert.ok(rim.stats.revealTris > 0 && rim.stats.damageTris > 20, 'structural reveal plus field details');
  assert.ok(rim.stats.patchTris > 0 && rim.stats.crackTris > 0 && rim.stats.abrasionTris > 0, 'plaster, cracks and car abrasion around the hole');
  assert.equal(rim.stats.scorchTris, 0, 'no blast soot for a crash');
  checkBounds(rim, '75 rim'); checkOutsideOpenings(rim, m.d.openings, '75 rim');
  const geom = R.rimGeometry(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  const cx = opening.polygon.reduce((s, p) => s + p[0], 0) / opening.polygon.length;
  const cy = opening.polygon.reduce((s, p) => s + p[1], 0) / opening.polygon.length;
  for (const [dx, dy] of [[0, 0], [-.25, 0], [.25, 0], [0, -.2], [0, .2]]) {
    assert.equal(rayHitsOpening(geom, [cx + dx, cy + dy, 2], [0, 0, -1]), 0, 'front ray through hole blocked');
    assert.equal(rayHitsOpening(geom, [cx + dx, cy + dy, -2], [0, 0, 1]), 0, 'back ray through hole blocked');
  }
  const again = R.buildRim(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  assert.deepEqual(again.positions, rim.positions, 'deterministic rim');
  assert.deepEqual(again.colors, rim.colors, 'deterministic colors');
  // tight budget: all contour thickness is still reserved before damage details
  const tight = R.buildRim(surf, m.d.openings, false, STORE_VOL, { damage: m.d, maxTriangles: 900 });
  const per = tight.stats.perOpening[0];
  assert.ok(per && per.revealTris >= 2 * per.edges, 'complete reveal thickness even with damage field and tight budget');
  assert.ok(tight.triangles <= 900 || tight.stats.revealLevel === 0 && tight.stats.detailTris === 0, 'details never steal structural budget');
  return `rim ${rim.triangles} tris (damage ${rim.stats.damageTris}, abrasion ${rim.stats.abrasionTris}), tight ${tight.triangles}/${tight.stats.revealLevel}`;
});

await check('R3 explosion blast: localized soot ring around the hole, dark colors, no coverage inside the hole', () => {
  const m = realBlast(60000, 4, 1.2), surf = storeSurf(m.S), opening = m.d.openings[0];
  assert.ok(opening, 'blast opens a hole');
  assert.ok(m.d.events.some(e => e.blast), 'blast event recorded');
  const rim = R.buildRim(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  assert.ok(rim.stats.scorchTris > 100, 'local soot ribbon/patch triangles: ' + rim.stats.scorchTris);
  assert.equal(rim.stats.abrasionTris, 0, 'no car abrasion on a pure explosion');
  assert.ok(rim.stats.revealTris > 500 && rim.stats.damageTris > 100, 'thick reveal plus surface damage');
  assert.ok(nearColor(rim.colors, 0x281f19) || nearColor(rim.colors, 0x1e1814) || nearColor(rim.colors, 0x34281f), 'soot dark tones present');
  checkBounds(rim, 'blast rim'); checkOutsideOpenings(rim, m.d.openings, 'blast rim');
  const geom = R.rimGeometry(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  const cx = opening.polygon.reduce((s, p) => s + p[0], 0) / opening.polygon.length;
  const cy = opening.polygon.reduce((s, p) => s + p[1], 0) / opening.polygon.length;
  for (const [dx, dy] of [[0, 0], [-.3, 0], [.3, 0], [0, -.25], [0, .25]]) {
    assert.equal(rayHitsOpening(geom, [cx + dx, cy + dy, 2], [0, 0, -1]), 0, 'soot never occludes the blast hole');
  }
  const again = R.buildRim(surf, m.d.openings, false, STORE_VOL, { damage: m.d });
  assert.deepEqual(again.positions, rim.positions, 'deterministic blast rim');
  // partial blast mark without a hole (weak blast): dark patches only, no car abrasion
  const p = realBlast(4000, 4, 1.2);
  assert.equal(p.d.openings.length, 0, 'weak blast leaves collision intact');
  const part = R.buildSurfaceDamage(storeSurf(p.S), p.d, false, STORE_VOL);
  assert.ok(part && part.stats.scorchTris > 0, 'partial explosion darkening');
  assert.equal(part.stats.abrasionTris, 0, 'no abrasion for pure blast');
  checkBounds(part, 'partial blast');
  return `blast rim ${rim.triangles} tris, scorch ${rim.stats.scorchTris}; partial blast ${part.triangles} tris (scorch ${part.stats.scorchTris})`;
});

await check('Z1 wall marks sit on separate layers, at least half a millimetre apart, with polygon offset', () => {
  const L = R.LIFT, spans = [['soot', 3], ['ribbon', 1], ['scrape', 3], ['patch', 3], ['crack', 1], ['fieldCrack', 1]];
  let top = 0;
  for (const [name, n] of spans) { assert.ok(L[name] - top >= R.STEP - 1e-9, name + ' too close to the layer below'); top = L[name] + (n - 1) * R.STEP; }
  assert.ok(R.STEP >= .0005);
  const m = R.rimMaterial({});
  assert.ok(m.polygonOffset && m.polygonOffsetFactor < 0 && m.polygonOffsetUnits < 0);
});
const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
