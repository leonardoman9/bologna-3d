// Concatenate indexed geometries that share the same attribute layout into one index buffer inside a tile.
// Pure over arrays (no Three.js import), so the caller wraps the result in a BufferGeometry. Each input keeps its
// own index range: showRange collapses it to index 0 (degenerate triangles) and restores the exact original slice,
// like the far wall blocks in layers/stream.js.
function copyAttr(out, dst, g, name, layout, vertCount, offset) {
  const src = g.attributes && g.attributes[name];
  if (!src || !src.array) return;            // missing attribute: zeros, the destination stays valid
  const size = layout.itemSize;
  if (src.array.constructor === layout.ctor && src.itemSize === size) {
    dst.set(src.array, offset * size);
    return;
  }
  for (let i = 0; i < vertCount; i++) for (let k = 0; k < size; k++) {
    const v = typeof src.getComponent === "function" ? src.getComponent(i, k) : (src.array[i * src.itemSize + k] ?? 0);
    dst[(offset + i) * size + k] = v;
  }
}

export function batchIndexed(geos) {
  if (!geos || !geos.length) return null;
  const names = Object.keys(geos[0].attributes || {});
  const layout = names.map(name => {
    const a = geos[0].attributes[name];
    return { name, itemSize: a.itemSize, ctor: a.array.constructor, normalized: !!a.normalized };
  });
  const counts = [], indexCounts = [];
  let V = 0, I = 0;
  for (const g of geos) {
    const n = g.attributes.position ? g.attributes.position.count : (g.attributes[names[0]]?.count ?? 0);
    counts.push(n); V += n;
    const idx = g.index && (g.index.array || g.index);
    const m = idx ? idx.length : n;
    indexCounts.push(m); I += m;
  }
  const attributes = {};
  for (const l of layout) attributes[l.name] = { array: new l.ctor(V * l.itemSize), itemSize: l.itemSize, normalized: l.normalized };
  const index = new Uint32Array(I), ranges = [];
  let v = 0, at = 0;
  for (let q = 0; q < geos.length; q++) {
    const g = geos[q], n = counts[q];
    for (const l of layout) copyAttr(null, attributes[l.name].array, g, l.name, l, n, v);
    const src = g.index && (g.index.array || g.index), own = new Uint32Array(indexCounts[q]);
    if (src) for (let j = 0; j < own.length; j++) own[j] = src[j] + v;
    else for (let j = 0; j < own.length; j++) own[j] = v + j;
    index.set(own, at);
    ranges.push({ at, count: own.length, own });
    at += own.length; v += n;
  }
  return { attributes, index, ranges, vertexCount: V, indexCount: I };
}

// Show or hide one range of a batched index attribute. Idempotent; allocates nothing.
export function showRange(indexAttr, range, on) {
  if (!indexAttr || !range || !indexAttr.array) return;
  const a = indexAttr.array, at = range.at, n = range.own.length;
  if (on) a.set(range.own, at); else a.fill(0, at, at + n);
  if (typeof indexAttr.addUpdateRange === "function") indexAttr.addUpdateRange(at, n);
  indexAttr.needsUpdate = true;
}
