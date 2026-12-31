// Its own file, importing nothing: lib/model-cars.js is read before lib/vehicles.js is ready.
// Where the lamps of a downloaded model are, worked out once when it is loaded from the parts made of lamp materials ('head'
// and 'tail' in lib/model-cars.js): { head, tail }, each a list of [x, y, z] in the model's frame (nose to -z), left then
// right for a car, one for two wheels, or null where the file has none. `f` is what ModelCars.prepare returns.
export function lampSpots(f, width) {
  const all = f.lod ? f.lod.flatMap(([parts, o]) => parts.map(p => [p, o])) : f.intact.map(p => [p, null]);
  const spots = (key, dir) => {      // dir -1: the front, +1: the back
    const v = [], inner = f.two ? 0 : width * .12;
    for (const [p, o] of all) { if (p.key !== key) continue; const a = p.g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i) + (o?.x || 0), y = a.getY(i) + (o?.y || 0), z = a.getZ(i) + (o?.z || 0); if (z * dir > 0 && Math.abs(x) >= inner && Math.abs(x) <= width / 2 + .1) v.push([x, y, z]); } }      // (not the third brake light in the middle)
    const box = list => { if (!list.length) return null; const end = Math.max(...list.map(q => q[2] * dir)), near = list.filter(q => q[2] * dir > end - .5), mid = i => (Math.min(...near.map(q => q[i])) + Math.max(...near.map(q => q[i]))) / 2; return [mid(0), mid(1), end * dir]; };
    if (f.two) { const q = box(v); return q && Math.abs(q[0]) < .3 ? [q] : null; }
    const l = box(v.filter(q => q[0] < 0)), r = box(v.filter(q => q[0] > 0));
    return l && r && Math.abs(l[0] + r[0]) < .35 && Math.abs(l[1] - r[1]) < .3 ? [l, r] : null;
  };
  return { head: spots('head', -1), tail: spots('tail', 1) };
}
