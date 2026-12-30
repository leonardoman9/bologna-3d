// Pure rules for vehicle level of detail (used by layers/traffic.js, exercised by test/traffic-lod.mjs).
// No dependencies, no per-frame allocations: replaces the old global adaptive near0 (which could oscillate around the
// cap) with a deterministic quota: at most CAPS[quality] vehicles are detailed, chosen by effective distance (two-wheelers
// count 1/0.7 farther), with a 1.15x dead band and a 15% advantage for vehicles that were already detailed.
export const CAPS = [14, 30, 62];      // detailed vehicles per frame at quality 0 (phone), 1 (slow), 2 (normal)
export const TWO_FACTOR = 0.7;         // two-wheelers stay detailed up to 0.7x the distance of cars (unchanged)
export const MAX_NEAR = 46;            // entry radius for a detailed vehicle (same ceiling as the old near0)
export const EXIT_FACTOR = 1.15;       // a detailed vehicle is kept up to 1.15x the entry radius (15% dead band)
export function capFor(quality) { const q = Math.max(0, Math.min(2, Math.round(quality ?? 0))); return CAPS[q]; }      // unknown quality behaves as the phone tier, as before

function insertTop(keys, ids, top, n, key, id, k, cap) {
  if (n >= cap && !(key < keys[cap - 1] || (key === keys[cap - 1] && id < ids[cap - 1]))) return n;
  let pos = n < cap ? n : cap - 1;
  while (pos > 0 && (key < keys[pos - 1] || (key === keys[pos - 1] && id < ids[pos - 1]))) {
    if (pos < cap) { keys[pos] = keys[pos - 1]; ids[pos] = ids[pos - 1]; top[pos] = top[pos - 1]; }
    pos--;
  }
  keys[pos] = key; ids[pos] = id; top[pos] = k;
  return n < cap ? n + 1 : n;
}

export class TrafficLod {
  constructor(max = 1024) {
    this.max = max; this.m = 0; this.cap = CAPS[2]; this.nearN = 0;
    this.id = new Float64Array(max); this.key = new Float64Array(max); this.out = new Uint8Array(max);
    const C = CAPS[2]; this.topKeys = new Float64Array(C); this.topIds = new Float64Array(C); this.topK = new Int32Array(C);
  }
  begin(quality) { this.cap = capFor(quality); this.m = 0; this.nearN = 0; return this; }
  get count() { return this.m; }
  // id: stable vehicle identity (unique per vehicle); d: distance from the camera; two: two-wheeler;
  // wasNear: detailed on the previous frame. A previous tier gives the incumbent exit radius (and the cap advantage).
  add(id, d, two = false, wasNear = false) {
    if (this.m >= this.max) return -1;
    const k = this.m++, eff = d / (two ? TWO_FACTOR : 1);
    this.id[k] = id; this.key[k] = eff / (wasNear ? EXIT_FACTOR : 1); this.out[k] = 1;
    return k;
  }
  solve() {
    const cap = this.cap, m = this.m, keys = this.topKeys, ids = this.topIds, top = this.topK, MAX = MAX_NEAR;
    let n = 0;
    for (let k = 0; k < m; k++) {
      const key = this.key[k]; if (!(key < MAX)) continue;      // entry < 46, incumbent kept < 46*1.15
      n = insertTop(keys, ids, top, n, key, this.id[k], k, cap);
    }
    for (let j = 0; j < n; j++) this.out[top[j]] = 0;
    this.nearN = n;
    return n;
  }
  near(k) { return this.out[k] === 0 ? 1 : 0; }
  idAt(k) { return this.id[k]; }
}
