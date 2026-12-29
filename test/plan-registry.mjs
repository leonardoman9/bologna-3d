// Offline checks for the unified breach store registry: repeated registration, opposite faces of one wall,
// independent adjacent sections, event dedup/peak within 0.45 s and the blast boost applied exactly once.
import assert from 'node:assert/strict';
import { damageStore } from '../lib/breach-store.js';

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 2).join(' | ')); } };

let meshSeq = 0;
function makeMesh(x0, x1, y0, y1, cols = 8, rows = 8, z = 0) {
  const pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    pos.push(x0 + (x1 - x0) * i / cols, y0 + (y1 - y0) * j / rows, z);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const P = Float32Array.from(pos), I = Uint32Array.from(idx);
  const geometry = {
    attributes: {
      position: {
        array: P, count: P.length / 3,
        getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2],
        setXYZ(i, x, y, z) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; },
        needsUpdate: false,
      },
    },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  const mesh = { uuid: 'mesh' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} };
  const snap = () => ({ pos: Array.from(P), idx: Array.from(I) });
  return { mesh, geometry, snap };
}
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSnap = (a, b) => sameArr(a.pos, b.pos) && sameArr(a.idx, b.idx);

const ownerA = { id: 'A', x: 2, z: -3 };
const ownerB = { id: 'B', x: 2, z: 3 };
function surf(over = {}) {
  const a = over.a || [0, 0], b = over.b || [4, 0];
  return {
    owners: over.owners || [ownerA], kind: over.kind ?? 0, a, b,
    y0: over.y0 ?? 0, y1: over.y1 ?? 4, role: over.role || 'wall',
    attachments: over.attachments || [], faces: over.faces || [],
  };
}
function ev(id, S, hit, power, extra = {}) {
  return {
    id, source: 'test', power, radius: extra.radius ?? 1.2, blast: !!extra.blast, time: extra.time ?? 1,
    hit: { id: 'h:' + id, kind: 'wall', t: .5, x: hit[0], y: hit[1], z: hit[2], nx: 0, ny: 0, nz: 1, owner: S.id },
  };
}
function quadMeshFor(S, cols = 8, rows = 8, z = 0, role = 'outer', offset = 0) {
  const m = makeMesh(S.a[0], S.b[0], S.y0, S.y1, cols, rows, z);
  return { m, face: { mesh: m.mesh, offset, material: null, role } };
}

check('R1 repeated registration of the same surface coalesces without duplicating faces/owners/damage', () => {
  const store = damageStore({}), S0 = surf();
  const { m, face } = quadMeshFor(S0);
  S0.faces.push(face);
  const a = store.register(S0), b = store.register(S0);
  assert.equal(a.id, b.id, 'same stable id');
  assert.equal(store.all().length, 1, 'one surface');
  assert.equal(a.owners.length, 1, 'owner not duplicated');
  assert.equal(a.faces.length, 1, 'face not duplicated');
  assert.equal(a.thickness, .42, 'fallback THICK when only one plane is given');
  const orig = m.snap();
  const r = store.commit(ev('e1', a, [2, 2, 0], 40000));
  assert.equal(r.applied, true);
  assert.ok(store.damage(a.id).openings.length > 0, 'damage derives openings from gone cells');
  assert.ok(!sameSnap(orig, m.snap()), 'journal cut triangles in the loaded mesh');
  const before = JSON.stringify({ total: store.damage(a.id).total, rev: r.revision, open: store.damage(a.id).openings.length });
  store.register(S0);
  assert.equal(JSON.stringify({ total: store.damage(a.id).total, rev: r.revision, open: store.damage(a.id).openings.length }), before, 're-registration keeps damage');
  assert.equal(store.all()[0].faces.length, 1, 'still one face');
  return `openings=${store.damage(a.id).openings.length}`;
});

check('R2 two opposite faces of the same wall become one surface; thickness measured from faces', () => {
  const store = damageStore({}), S0 = surf(), T0 = surf();
  const f = quadMeshFor(S0, 8, 8, 0, 'outer', 0);
  const b = quadMeshFor(S0, 8, 8, .42, 'inner', -.42);   // canonical normal is -z: w = -z = -.42
  S0.faces.push(f.face); T0.faces.push(b.face);
  const a = store.register(S0), t = store.register(T0);
  assert.equal(a.id, t.id, 'opposite faces share the wall id');
  assert.equal(store.all().length, 1, 'one shared wall surface');
  assert.equal(a.faces.length, 2, 'both faces attached');
  assert.equal(a.owners.length, 1, 'same owner once');
  assert.equal(a.thickness, .42, 'thickness measured between the two faces');
  const o1 = f.m.snap(), o2 = b.m.snap();
  store.commit(ev('e1', a, [2, 2, 0], 40000));
  assert.ok(!sameSnap(o1, f.m.snap()), 'outer face cut');
  assert.ok(!sameSnap(o2, b.m.snap()), 'inner face cut');
  store.restore([a.id]);
  assert.ok(sameSnap(o1, f.m.snap()), 'outer face restored byte-identical');
  assert.ok(sameSnap(o2, b.m.snap()), 'inner face restored byte-identical');
  return 'faces=2 thickness=' + a.thickness;
});

check('R3 two adjacent sections damaged independently', () => {
  const store = damageStore({});
  const S1 = surf({ a: [0, 0], b: [2, 0] }), S2 = surf({ a: [2, 0], b: [4, 0] });
  const m1 = quadMeshFor(S1, 4, 8), m2 = quadMeshFor(S2, 4, 8);
  S1.faces.push(m1.face); S2.faces.push(m2.face);
  const a = store.register(S1), b = store.register(S2);
  assert.notEqual(a.id, b.id, 'sections have distinct stable ids');
  assert.equal(store.all().length, 2, 'sections kept separate');
  const o1 = m1.m.snap(), o2 = m2.m.snap();
  store.commit(ev('e1', a, [1, 2, 0], 40000));
  assert.ok(store.damage(a.id).total > 0 && store.damage(b.id).total === 0, 'only the struck section is damaged');
  assert.ok(!sameSnap(o1, m1.m.snap()) && sameSnap(o2, m2.m.snap()), 'only its mesh is cut');
  store.restore([a.id]);
  assert.ok(sameSnap(o1, m1.m.snap()) && sameSnap(o2, m2.m.snap()), 'restore touches only that section');
  store.commit(ev('e2', b, [3, 2, 0], 40000));
  assert.ok(store.damage(b.id).total > 0, 'neighbour section can be damaged after the first is restored');
  return 'two independent sections';
});

check('R4 same event repeated is ignored; two distinct events within 0.45 s count only the peak increase', () => {
  const store = damageStore({}), S0 = surf();
  const { m, face } = quadMeshFor(S0); S0.faces.push(face);
  const a = store.register(S0);
  const e1 = ev('e1', a, [2, 2, 0], 30000, { time: 10.0 });
  const r1 = store.commit(e1);
  assert.equal(r1.applied, true);
  assert.equal(r1.structural, 30000, 'plain hit keeps full power');
  const r1b = store.commit(e1);
  assert.equal(r1b.applied, false); assert.equal(r1b.duplicate, true);
  assert.equal(store.damage(a.id).total, 30000, 'same event not applied twice');
  assert.equal(store.damage(a.id).hits, 1, 'one counted hit');
  // distinct event 0.2 s later with a higher peak: only the 20000 increase is structural damage
  const r2 = store.commit(ev('e2', a, [2, 2, 0], 50000, { time: 10.2 }));
  assert.equal(r2.applied, true);
  assert.equal(r2.deltaRaw, 20000, 'peak delta within 0.45 s');
  assert.equal(r2.structural, 20000);
  assert.equal(store.damage(a.id).total, 50000, 'total follows the peak, not the sum');
  assert.equal(store.damage(a.id).hits, 2);
  // distinct event 0.1 s later with a lower peak: no extra damage
  const r3 = store.commit(ev('e3', a, [2, 2, 0], 20000, { time: 10.3 }));
  assert.equal(r3.structural, 0);
  assert.equal(store.damage(a.id).total, 50000, 'lower peak within the window adds nothing');
  // after the window a fresh blow counts in full
  const r4 = store.commit(ev('e4', a, [2, 2, 0], 10000, { time: 11.0 }));
  assert.equal(r4.structural, 10000);
  assert.equal(store.damage(a.id).total, 60000);
  return 'dedup + peak window ok';
});

check('R5 blast boost x1.8 is applied exactly once in structural damage', () => {
  const store = damageStore({}), S0 = surf();
  const { m, face } = quadMeshFor(S0); S0.faces.push(face);
  const a = store.register(S0);
  const e = ev('blast-1', a, [2, 2, 0], 25000, { blast: true, time: 20 });
  const r = store.commit(e);
  assert.equal(r.applied, true);
  assert.equal(r.deltaRaw, 25000);
  assert.equal(r.structural, 45000, 'x1.8 once');
  assert.equal(store.damage(a.id).total, 45000);
  assert.equal(store.damage(a.id).raw, 25000, 'raw momentum kept separately');
  // the same event again must not boost or add anything
  const dup = store.commit(e);
  assert.equal(dup.duplicate, true);
  assert.equal(store.damage(a.id).total, 45000, 'no second boost');
  // another blast event within the window with the same power: delta 0, no boost of an empty delta
  const same = store.commit(ev('blast-2', a, [2, 2, 0], 25000, { blast: true, time: 20.2 }));
  assert.equal(same.structural, 0);
  assert.equal(store.damage(a.id).total, 45000);
  // an open-face shared wall (both buildings) still boosts once per event
  const W1 = surf({ a: [10, 0], b: [20, 0], owners: [ownerA] });
  const W2 = surf({ a: [14, 0], b: [24, 0], owners: [ownerB] });
  const n1 = quadMeshFor(W1, 10, 8), n2 = quadMeshFor(W2, 10, 8);
  W1.faces.push(n1.face); W2.faces.push(n2.face);
  const s1 = store.register(W1), s2 = store.register(W2);
  // partial coincidence splits into A-only, shared and B-only spans
  const spans = store.near(15, 0, 3).filter(S => S.y0 === 0);
  const shared = spans.find(S => S.owners.length === 2);
  assert.ok(shared, 'shared span found: owners ' + store.all().map(S => S.owners.length).join(','));
  assert.ok(store.all().some(S => S.id !== shared.id && S.owners.length === 1), 'partial coincidence logically split');
  const rb = store.commit(ev('blast-shared', shared, [15, 2, 0], 20000, { blast: true, time: 30 }));
  assert.equal(rb.structural, 36000, 'boost once on shared span');
  assert.equal(store.damage(shared.id).total, 36000);
  return 'structural=' + rb.structural + ', spans=' + store.all().length;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
