// Street furniture, road paint and pavement data (tools/build-props.mjs), in the same 1 km files as the city.
// It is optional: when a file is missing the streets still build, only plainer.
import { SUB, FILE } from './tiles.js';
export class PropData {
  constructor(ctx) { this.ctx = ctx; this.files = new Map(); this.done = new Set(); this.subs = new Map(); }
  fileOf(k) { const [i, j] = k.split(',').map(Number); return `${Math.floor(i * SUB / FILE)}_${Math.floor(j * SUB / FILE)}`; }
  load(f) {
    if (!this.ctx.tiles.exists.has(f)) { this.done.add(f); return Promise.resolve(); }
    if (!this.files.has(f)) this.files.set(f, this.ctx.json('props/' + f).then(d => { for (const k in d) this.subs.set(k, d[k]); }).catch(() => {}).then(() => { this.done.add(f); }));
    return this.files.get(f);
  }
  // the tile's data, null when there is none, undefined while it is still loading
  get(k) { const f = this.fileOf(k); if (!this.done.has(f)) { this.load(f); return undefined; } return this.subs.get(k) || null; }
  ahead(x, z, r) { for (const i of [-r, r]) for (const j of [-r, r]) this.load(`${Math.floor((x + i) / FILE)}_${Math.floor((z + j) / FILE)}`); }
}
export const propData = ctx => ctx.propData ||= new PropData(ctx);
