// Offline proof of the tile cell-paint batch: merged attributes/indices, per-cell range hide/show, bounds,
// individual removal, repeated tile returns and cleanup of the temporary geometries.
import assert from "node:assert/strict";
import { batchIndexed, showRange } from "../lib/cell-batch.js";

function geom(tag, offset, pos, idx) {
  const n = pos.length / 3;
  const mk = (Ctor, size, norm, fn) => { const a = new Ctor(n * size); for (let i = 0; i < n * size; i++) a[i] = fn(i); return { array: a, itemSize: size, normalized: norm, count: n }; };
  return {
    tag,
    attributes: {
      position: { array: new Float32Array(pos), itemSize: 3, normalized: false, count: n },
      normal: mk(Int8Array, 4, true, i => (i + offset) % 120),
      color: mk(Uint8Array, 4, true, i => (i * 3 + offset) % 250),
      aUv: mk(Float32Array, 2, false, i => i * .5 + offset),
      aInfo: mk(Float32Array, 4, false, i => i * .25 + offset),
      aAnchor: mk(Float32Array, 2, false, i => i * .1 + offset),
    },
    index: { array: new Uint16Array(idx), count: idx.length },
    disposed: 0,
    dispose() { this.disposed++; },
  };
}
const gs = [
  geom("a", 0, [0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]),
  geom("b", 7, [10, 0, 0, 11, 0, 0, 10, 1, 0, 11, 1, 0], [0, 1, 2, 0, 2, 3]),
  geom("c", 13, [-5, 0, 3, -4, 0, 3, -5, 1, 3], [0, 2, 1]),
];
const snap = gs.map(g => JSON.stringify(Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, Array.from(a.array)]))));
const batch = batchIndexed(gs);
assert.equal(batch.vertexCount, 10);
assert.equal(batch.indexCount, 12);
assert.equal(batch.index.constructor, Uint32Array);
assert.equal(batch.ranges.length, 3);
assert.deepEqual(Array.from(batch.index), [0, 1, 2, 3, 4, 5, 3, 5, 6, 7, 9, 8]);
assert.deepEqual(batch.ranges.map(r => [r.at, r.count]), [[0, 3], [3, 6], [9, 3]]);
assert.deepEqual(Array.from(batch.ranges[1].own), [3, 4, 5, 3, 5, 6]);
for (const name of Object.keys(gs[0].attributes)) {
  const out = batch.attributes[name], first = gs[0].attributes[name];
  assert.equal(out.itemSize, first.itemSize);
  assert.equal(out.normalized, first.normalized);
  assert.equal(out.array.constructor, first.array.constructor);
  const all = gs.flatMap(g => Array.from(g.attributes[name].array));
  assert.deepEqual(Array.from(out.array), all, name);
}
gs.forEach((g, i) => assert.equal(JSON.stringify(Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, Array.from(a.array)]))), snap[i]));
const P = batch.attributes.position.array;
const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
assert.deepEqual(min, [-5, 0, 0]); assert.deepEqual(max, [11, 1, 3]);
let updates = 0, needs = 0;
const indexAttr = { array: new Uint32Array(batch.index), updateRanges: [], addUpdateRange(start, count) { this.updateRanges.push([start, count]); }, get needsUpdate() { return needs; }, set needsUpdate(v) { needs = v; } };
const before = Array.from(indexAttr.array);
showRange(indexAttr, batch.ranges[1], false);
assert.deepEqual(Array.from(indexAttr.array.slice(0, 3)), before.slice(0, 3));
assert.deepEqual(Array.from(indexAttr.array.slice(3, 9)), [0, 0, 0, 0, 0, 0]);
assert.deepEqual(Array.from(indexAttr.array.slice(9, 12)), before.slice(9, 12));
assert.deepEqual(indexAttr.updateRanges.at(-1), [3, 6]); assert.equal(needs, true);
showRange(indexAttr, batch.ranges[1], false);
assert.deepEqual(indexAttr.updateRanges.at(-1), [3, 6]);
showRange(indexAttr, batch.ranges[1], true);
assert.deepEqual(Array.from(indexAttr.array), before);
showRange(indexAttr, batch.ranges[0], false);
showRange(indexAttr, batch.ranges[2], false);
assert.deepEqual(Array.from(indexAttr.array.slice(3, 9)), before.slice(3, 9));
assert.equal(indexAttr.array.slice(0, 3).every(v => v === 0), true);
assert.equal(indexAttr.array.slice(9, 12).every(v => v === 0), true);
showRange(indexAttr, batch.ranges[2], true);
showRange(indexAttr, batch.ranges[0], true);
assert.deepEqual(Array.from(indexAttr.array), before);
showRange(indexAttr, batch.ranges[0], false);
assert.deepEqual(Array.from(indexAttr.array.slice(3, 12)), before.slice(3, 12));
showRange(indexAttr, batch.ranges[0], true);
const again = batchIndexed(gs);
assert.deepEqual(Array.from(again.index), Array.from(batch.index));
function flatAttrs(b) { return Object.fromEntries(Object.entries(b.attributes).map(([k, a]) => [k, Array.from(a.array)])); }
assert.deepEqual(flatAttrs(again), flatAttrs(batch));
const idx2 = { array: new Uint32Array(again.index), addUpdateRange() {}, needsUpdate: false };
showRange(idx2, again.ranges[2], false);
assert.deepEqual(Array.from(batch.ranges[2].own), [7, 9, 8]);
assert.equal(batch.ranges[2].own instanceof Uint32Array, true);
for (const g of gs) g.dispose();
assert.deepEqual(gs.map(g => g.disposed), [1, 1, 1]);
const sparse = { attributes: { position: { array: new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]), itemSize: 3, count: 3 }, color: { array: new Uint8Array(12).fill(200), itemSize: 4, normalized: true, count: 3 } }, index: { array: [0, 1, 2], count: 3 } };
const mix = batchIndexed([gs[0], sparse]);
assert.deepEqual(Array.from(mix.attributes.color.array.slice(12)), Array(12).fill(200));
assert.equal(mix.attributes.aInfo.array.slice(12).every(v => v === 0), true);
assert.equal(batchIndexed([]), null);
const big = { attributes: { position: { array: new Float32Array(3 * 70000), itemSize: 3, count: 70000 } }, index: { array: new Uint32Array([0, 69999, 65535]), count: 3 } };
const bigB = batchIndexed([gs[0], big]);
assert.equal(bigB.index[3 + 1], 69999 + 3);
assert.equal(bigB.index.constructor, Uint32Array);
showRange(null, batch.ranges[0], false);
console.log("ok: cell batch attributes, indices, bounds, single hide/restore, repeat return, dispose, Uint32 offsets");
