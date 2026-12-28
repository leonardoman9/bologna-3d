// World worker: pure CPU tasks taken off the main thread (see lib/worker-pool.js).
//   drape         – cuts one city-wide ground layer onto the terrain (lib/drape-core.js), returns raw buffers
//   far-buildings – far-city building boxes and roofs of a batch of tiles (lib/far-geo.js), returns raw buffers
// No DOM, no canvas, no renderer: the main thread turns the buffers into Three.js objects. Three.js is loaded only
// for the roof triangulation of far-buildings, through a relative path (no import map exists in a worker).
import { drapeCore } from './drape-core.js';
import { makeSampler } from './terrain-sampler.js';
import { buildingsFar } from './far-geo.js';

let three = null;
const loadThree = () => three ||= import('../vendor/three.module.js');

function drain(gen) { let r; do { r = gen.next(); } while (!r.done); return r.value; }

const tasks = {
  // One city-wide ground layer cut onto the terrain (lib/drape-core.js), near or far version: raw block buffers.
  'drape'(d) {
    const T = makeSampler(d.sampler.F, d.sampler.C, d.sampler.L);
    const blocks = drain(drapeCore(T, d.geo, d.size, d.tol, d.small)), transfer = [];
    for (const b of blocks) { for (const a of b.attrs) transfer.push(a.array.buffer); transfer.push(b.index.buffer); }
    return { result: { blocks }, transfer };
  },
  async 'far-buildings'(d) {
    const THREE = await loadThree(), out = [], transfer = [];
    for (const tile of d.tiles) {
      const q = buildingsFar(tile, THREE);
      out.push({ k: tile.k, q });
      if (q) transfer.push(q.pos.buffer, q.nor.buffer, q.col.buffer, q.anc.buffer, q.idx.buffer);
    }
    return { result: out, transfer };
  },
};

self.onmessage = async e => {
  const { id, task, data } = e.data;
  try {
    const f = tasks[task]; if (!f) throw new Error('unknown task ' + task);
    const { result, transfer } = await f(data);
    self.postMessage({ id, ok: true, result }, transfer || []);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
