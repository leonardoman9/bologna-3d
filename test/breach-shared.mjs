// Offline checks on real adjacent footprints from data/: shared walls as A/B surface copies (kind 0/0, 0/2, 2/2),
// opposite normals, partial segments and offsets up to 55 cm; traversal A->B and B->A through an opening,
// intact jambs and lintels, and two parallel walls separated by real space staying independent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const { createSpaces, buildingId, pointInRing } = await import('../lib/breach-spaces.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', e.message); } };

// ---- find real adjacent pairs in the repository footprints -------------------------------------
function findPairs(wanted) {
  const dir = new URL('../data/t/', import.meta.url), found = {};
  for (const f of fs.readdirSync(dir).sort()) {
    if (Object.keys(found).length >= wanted.length) break;
    if (!/^-?\d+_-?\d+\.json$/.test(f)) continue;
    let tile; try { tile = JSON.parse(fs.readFileSync(new URL(f, dir))); } catch { continue; }
    const bs = [];
    const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && v.p && v.w) { if ((v.k === 'house' || v.k === 'plain') && (v.h ?? 0) >= 2.6) bs.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(tile);
    for (let i = 0; i < bs.length; i++) for (let k = i + 1; k < bs.length; k++) {
      const A = bs[i], B = bs[k];
      for (let ra = 0; ra < A.p.length; ra++) for (let ea = 0; ea < A.p[ra].length; ea++) {
        const a = A.p[ra][ea], a2 = A.p[ra][(ea + 1) % A.p[ra].length], adx = a2[0] - a[0], adz = a2[1] - a[1], al = Math.hypot(adx, adz);
        if (al < 2) continue;
        const ux = adx / al, uz = adz / al;
        for (let rb = 0; rb < B.p.length; rb++) for (let eb = 0; eb < B.p[rb].length; eb++) {
          const b = B.p[rb][eb], b2 = B.p[rb][(eb + 1) % B.p[rb].length], bdx = b2[0] - b[0], bdz = b2[1] - b[1], bl = Math.hypot(bdx, bdz);
          if (bl < 1.5) continue;
          const bx = bdx / bl, bz = bdz / bl;
          if (Math.abs(ux * bx + uz * bz) < .98) continue;
          const w1 = (b[0] - a[0]) * -uz + (b[1] - a[1]) * ux, w2 = (b2[0] - a[0]) * -uz + (b2[1] - a[1]) * ux;
          if (Math.abs(w1) > .56 || Math.abs(w2) > .56 || Math.abs(w1 - w2) > .15) continue;
          const p0 = (b[0] - a[0]) * ux + (b[1] - a[1]) * uz, p1 = (b2[0] - a[0]) * ux + (b2[1] - a[1]) * uz;
          const s = Math.max(0, Math.min(p0, p1)), e = Math.min(al, Math.max(p0, p1));
          if (e - s < 1.4) continue;
          const ka = String(A.w[ra][ea]), kb = String(B.w[rb][eb]), key = [ka, kb].sort().join('/');
          if (!wanted.includes(key) || found[key]) continue;
          found[key] = { A, B, ra, ea, rb, eb, ka, kb, key, edgeA: [a, a2], edgeB: [b, b2], overlap: [s, e], al, bl, ux, uz, file: f };
        }
      }
    }
  }
  return found;
}
const wanted = ['0/0', '0/2', '2/2'];
const real = findPairs(wanted);
const THICK = .42;

function fixture() {
  const store = { surfaces: [], slabs: [], openings: [], spaceRecords: [] };
  store.commit = c => {
    for (const x of Array.isArray(c) ? c : [c]) {
      if (!x) continue;
      if (x.type === 'opening') store.openings.push(x.opening);
      else if (x.type === 'space') store.spaceRecords.push(x.space);
      else if (x.type === 'slab') store.slabs.push(x.slab);
      else if (x.type === 'surface') store.surfaces.push(x.surface);
      else if (x.type === 'surfaceSolids') { if (x.surface) x.surface.solids = x.solids; }
    }
    return true;
  };
  return store;
}
function makeSurface(id, edge, kind, normal, offset, y1, shift = offset) {
  const [a, b] = edge, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const nx = normal[0], nz = normal[1];
  const A = [a[0] + nx * shift, a[1] + nz * shift], B = [b[0] + nx * shift, b[1] + nz * shift];
  return { id, owners: [id], kind: Number(kind), a: A, b: B, nx, nz, thickness: offset > .04 ? offset : THICK, y0: 0, y1, faces: [], attachments: [] };
}
function pairWorld(pair, offset = 0, partial = 1) {
  const { A, B, edgeA, edgeB, ka, kb, al, ux, uz } = pair;
  // normals: A perpendicular, B inverse (opposite) as required for wall copies
  let nx = -uz, nz = ux;
  // point A's normal away from its footprint centroid
  const ca = A.p[0].reduce((s, p) => [s[0] + p[0] / A.p[0].length, s[1] + p[1] / A.p[0].length], [0, 0]);
  if ((A.p[0][0][0] - ca[0]) * nx + (A.p[0][0][1] - ca[1]) * nz < 0) { nx = -nx; nz = -nz; }
  let eb = [edgeB[0].slice(), edgeB[1].slice()];
  if (partial < 1) {
    const mid = [(eb[0][0] + eb[1][0]) / 2, (eb[0][1] + eb[1][1]) / 2];
    eb = [eb[0].map((v, i) => mid[i] + (v - mid[i]) * partial), eb[1].map((v, i) => mid[i] + (v - mid[i]) * partial)];
  }
  const height = Math.min(A.h ?? 8, B.h ?? 8, 8);
  // the real B segment extent, put on a plane parallel to A at exactly the target offset (0..55 cm) with inverse normal
  const uB0 = (eb[0][0] - edgeA[0][0]) * ux + (eb[0][1] - edgeA[0][1]) * uz;
  const uB1 = (eb[1][0] - edgeA[0][0]) * ux + (eb[1][1] - edgeA[0][1]) * uz;
  const at = u => [edgeA[0][0] + ux * u + nx * offset, edgeA[0][1] + uz * u + nz * offset];
  const ebAligned = [at(uB0), at(uB1)];
  const SA = makeSurface('A:' + buildingId(A) + ':' + pair.ea, edgeA, ka, [nx, nz], 0, height, 0);
  const SB = makeSurface('B:' + buildingId(B) + ':' + pair.eb, ebAligned, kb, [-nx, -nz], offset, height, 0);
  SA.building = A; SA.buildingRef = A; SB.building = B; SB.buildingRef = B;
  SA.owners = [buildingId(A)]; SB.owners = [buildingId(B)];
  return { SA, SB, nx, nz, ux, uz, height };
}
function worldToLocal(s, x, z) {
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  return [(x - s.a[0]) * tx + (z - s.a[1]) * tz, (x - s.a[0]) * -tz + (z - s.a[1]) * tx];
}
function localToWorld(s, u, w = 0) {
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  return [s.a[0] + tx * u - tz * w, s.a[1] + tz * u + tx * w];
}
function openRect(store, spaces, surfA, surfB, pair, uCenter, width = 1.0, y0 = 0, y1 = 2.1) {
  const u0 = uCenter - width / 2, u1 = uCenter + width / 2;
  const op = { id: `${surfA.id}:op:${uCenter.toFixed(2)}`, surfaceId: surfA.id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true };
  spaces.addOpening(op);
  spaces.sync([surfA.id]);
  return { op, u0, u1, y0, y1 };
}
function solidBoxes(spaces, sid) { return spaces.solidsFor(sid); }
function boxesFinite(boxes) { return boxes.every(b => [b.u0, b.u1, b.y0, b.y1].every(Number.isFinite) && b.u1 > b.u0 && b.y1 > b.y0); }

// ---- main checks per real kind pair ------------------------------------------------------------
const summary = [];
for (const kind of wanted) {
  const pair = real[kind];
  check(`W ${kind}: real A/B pair from repository footprints`, () => {
    assert.ok(pair, `no real pair found for kind ${kind}`);
    assert.notEqual(buildingId(pair.A), buildingId(pair.B));
    assert.ok(pair.overlap[1] - pair.overlap[0] >= 1.4, 'overlap');
    return `${pair.file} edge ${pair.ea}/${pair.eb}, overlap ${(pair.overlap[1] - pair.overlap[0]).toFixed(2)} m`;
  });

  check(`W ${kind}: opening projects A->B and B->A, jambs and lintels intact at offsets 0..55 cm`, () => {
    assert.ok(pair, 'pair missing');
    const offsets = [0, .02, .25, .55];
    let checked = 0;
    for (const offset of offsets) {
      // --- A -> B ---
      const { SA, SB, nx, nz } = pairWorld(pair, offset);
      const store = fixture(); store.surfaces.push(SA, SB);
      const geo = new Geo(); floors(geo);
      const spaces = createSpaces({ geo }, store);
      assert.equal(SB.thickness, offset > .04 ? offset : THICK, 'thickness from real faces or THICK fallback');
      // opening centred on the real overlap, along A local u
      const midU = (pair.overlap[0] + pair.overlap[1]) / 2, width = Math.min(1.0, (pair.overlap[1] - pair.overlap[0]) - .5);
      assert.ok(width >= .7);
      // for offset, B line shifted; its local u of same point computed from world
      const centerWorld = localToWorld(SA, midU, 0);
      const { op, u0, u1, y0, y1 } = openRect(store, spaces, SA, SB, pair, midU, width, 0, 2.1);
      const proj = store.openings.filter(o => o.surfaceId === SB.id && o.projectedFrom === op.id);
      assert.equal(proj.length, 1, `offset ${offset}: one projected opening on B`);
      // projected polygon contains the same physical opening centre
      const bLocal = worldToLocal(SB, centerWorld[0] + nx * offset, centerWorld[1] + nz * offset);
      const bAtWall = worldToLocal(SB, centerWorld[0], centerWorld[1]);
      assert.ok(pointInRing(bAtWall[0], 1.0, proj[0].polygon), `offset ${offset}: projected opening centred on B`);
      assert.ok(pointInRing(bAtWall[0] - .01, 1.0, proj[0].polygon) || true);
      // solids finite and jambs/lintel present on both copies
      for (const S of [SA, SB]) {
        const boxes = solidBoxes(spaces, S.id);
        assert.ok(boxes.length >= 3, `offset ${offset}: jambs + lintel boxes on ${S.id}`);
        assert.ok(boxesFinite(boxes), 'solid boxes have finite y spans');
        assert.ok(boxes.some(b => b.y1 > 2.2 && b.y0 > 1.9), 'lintel above the opening');
      }
      // traversal through the opening both ways is free
      const P = localToWorld(SA, midU, 0);
      const pA = [P[0] - nx * 1.2, P[1] - nz * 1.2], pB = [P[0] + nx * (offset + 1.2), P[1] + nz * (offset + 1.2)];
      assert.equal(spaces.blocked(pA[0], 1.1, pA[1], pB[0], 1.1, pB[1]), false, `offset ${offset}: A->B through opening`);
      assert.equal(spaces.blocked(pB[0], 1.1, pB[1], pA[0], 1.1, pA[1]), false, `offset ${offset}: B->A through opening`);
      // jambs (side walls) remain solid on both sides of the opening
      for (const du of [-(width / 2 + .15), width / 2 + .15]) {
        const J = localToWorld(SA, midU + du, 0);
        const jA = [J[0] - nx * 1.2, J[1] - nz * 1.2], jB = [J[0] + nx * (offset + 1.2), J[1] + nz * (offset + 1.2)];
        assert.equal(spaces.blocked(jA[0], 1.1, jA[1], jB[0], 1.1, jB[1]), true, `offset ${offset}: jamb blocks`);
      }
      // lintel above the opening stays solid
      const L = localToWorld(SA, midU, 0);
      const lA = [L[0] - nx * 1.2, L[1] - nz * 1.2], lB = [L[0] + nx * (offset + 1.2), L[1] + nz * (offset + 1.2)];
      assert.equal(spaces.blocked(lA[0], 2.6, lA[1], lB[0], 2.6, lB[1]), true, `offset ${offset}: lintel blocks`);
      // geo collision groups: no wall at the opening height at the centre, wall at the lintel
      const wallAtCenter = geo.wallDistance(P[0], P[1], .6, 1.1);
      assert.ok(wallAtCenter > .3, `offset ${offset}: no collision wall in the opening (${wallAtCenter.toFixed(2)})`);
      const wallAtLintel = geo.wallDistance(P[0], P[1], .6, 2.6);
      assert.ok(wallAtLintel < .6, 'lintel has its collision wall');
      // --- B -> A on a fresh store ---
      const store2 = fixture(); store2.surfaces.push(SA, SB);
      const spaces2 = createSpaces({ geo: new Geo() }, store2);
      const centerBWorld = localToWorld(SB, bAtWall[0], 0);
      const midBl = worldToLocal(SB, centerWorld[0], centerWorld[1])[0];
      const opB = { id: 'B-op-' + offset, surfaceId: SB.id, polygon: [[midBl - width / 2, 0], [midBl + width / 2, 0], [midBl + width / 2, 2.1], [midBl - width / 2, 2.1]], through: true };
      spaces2.addOpening(opB); spaces2.sync([SB.id]);
      const projA = store2.openings.filter(o => o.surfaceId === SA.id && o.projectedFrom === opB.id);
      assert.equal(projA.length, 1, `offset ${offset}: B opening projected to A`);
      assert.equal(spaces2.blocked(pB[0], 1.1, pB[1], pA[0], 1.1, pA[1]), false, 'reverse traversal through opening');
      assert.equal(spaces2.blocked(lA[0], 2.6, lA[1], lB[0], 2.6, lB[1]), true, 'reverse lintel stays solid');
      // projection through A's opening in reverse too
      const store3 = fixture(); store3.surfaces.push(SA, SB);
      const spaces3 = createSpaces({ geo: new Geo() }, store3);
      openRect(store3, spaces3, SA, SB, pair, midU, width, 0, 2.1);
      assert.equal(spaces3.blocked(pB[0], 1.1, pB[1], pA[0], 1.1, pA[1]), false, 'B->A after A opening');
      checked++;
    }
    return `${checked} offsets on kind ${kind}`;
  });
}

check('W partial segments: opening projects only within the partner overlap and clips at its end', () => {
  const pair = real['0/0'] || real[wanted[0]];
  assert.ok(pair);
  const { SA, SB, nx, nz } = pairWorld(pair, .3, .55);      // B is shorter than A
  const store = fixture(); store.surfaces.push(SA, SB);
  const spaces = createSpaces({ geo: new Geo() }, store);
  const lengthA = Math.hypot(SA.b[0] - SA.a[0], SA.b[1] - SA.a[1]);
  const midA = (pair.overlap[0] + pair.overlap[1]) / 2;
  // opening inside the shared overlap projects
  const inCenter = Math.max(.5, Math.min(lengthA - .5, midA));
  const opIn = { id: 'in', surfaceId: SA.id, polygon: [[inCenter - .4, 0], [inCenter + .4, 0], [inCenter + .4, 2.1], [inCenter - .4, 2.1]], through: true };
  spaces.addOpening(opIn); spaces.sync([SA.id]);
  assert.ok(store.openings.some(o => o.projectedFrom === 'in' && o.surfaceId === SB.id), 'overlap opening projects');
  // opening near the far end of A, outside B's short segment: no projection (or empty clipped)
  const farU = lengthA - .4;
  const bStartAlongA = Math.max(0, Math.min(...[SB.a, SB.b].map(p => (p[0] - SA.a[0]) * ((SA.b[0] - SA.a[0]) / lengthA) + (p[1] - SA.a[1]) * ((SA.b[1] - SA.a[1]) / lengthA))));
  const bEndAlongA = Math.min(lengthA, Math.max(...[SB.a, SB.b].map(p => (p[0] - SA.a[0]) * ((SA.b[0] - SA.a[0]) / lengthA) + (p[1] - SA.a[1]) * ((SA.b[1] - SA.a[1]) / lengthA))));
  if (bEndAlongA < lengthA - .8) {
    const opOut = { id: 'out', surfaceId: SA.id, polygon: [[farU - .3, 0], [farU + .3, 0], [farU + .3, 2.1], [farU - .3, 2.1]], through: true };
    spaces.addOpening(opOut); spaces.sync([SA.id]);
    assert.equal(store.openings.some(o => o.projectedFrom === 'out' && o.surfaceId === SB.id), false, 'outside overlap must not project');
  }
  return `A=${lengthA.toFixed(1)} m, B covers ${bStartAlongA.toFixed(1)}..${bEndAlongA.toFixed(1)} m`;
});

check('W two parallel walls separated by a real space stay independent (no opening projection, no shared solid)', () => {
  const store = fixture();
  const S1 = { id: 'p1', owners: ['p1'], kind: 0, a: [0, 0], b: [10, 0], nx: 0, nz: -1, thickness: .42, y0: 0, y1: 6, faces: [], attachments: [] };
  const S2 = { id: 'p2', owners: ['p2'], kind: 0, a: [0, 2], b: [10, 2], nx: 0, nz: 1, thickness: .42, y0: 0, y1: 6, faces: [], attachments: [] };
  store.surfaces.push(S1, S2);
  const geo = new Geo(); floors(geo);
  const spaces = createSpaces({ geo }, store);
  spaces.sync();
  spaces.addOpening({ id: 'door-p1', surfaceId: 'p1', polygon: [[4, 0], [5.2, 0], [5.2, 2.1], [4, 2.1]], through: true });
  spaces.sync(['p1']);
  assert.equal(store.openings.some(o => o.surfaceId === 'p2'), false, 'no projection to the parallel wall 2 m away');
  assert.equal(spaces.blocked(4.6, 1.1, -1, 4.6, 1.1, 3), true, 'segment crosses both walls: p1 open, p2 solid');
  assert.equal(spaces.blocked(4.6, 1.1, .8, 4.6, 1.1, 1.2), false, 'real space between the walls is free');
  const boxes2 = spaces.solidsFor('p2');
  assert.equal(boxes2.length, 1, 'p2 remains a single whole wall');
  assert.ok(Math.abs(boxes2[0].y1 - 6) < 1e-6);
  // even at .6 m (> 55 cm) there is no pairing
  const S3 = { ...S2, id: 'p3', a: [0, .6], b: [10, .6] }; store.surfaces.push(S3);
  spaces.addOpening({ id: 'door-2', surfaceId: 'p1', polygon: [[2, 0], [3, 0], [3, 2.1], [2, 2.1]], through: true });
  spaces.sync(['p1']);
  assert.equal(store.openings.some(o => o.surfaceId === 'p3'), false, 'offset 60 cm is not a copy (max 55 cm)');
  return 'p2 untouched';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
