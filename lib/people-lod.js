// Pure rules for pedestrian level of detail and soft-trim protection (used by layers/people.js, exercised by
// test/people-lod.mjs). No dependencies and no per-frame allocations: candidate arrays are reused across frames.
export const EXIT_FACTOR = 1.15;       // leaving a tier needs 15% more distance than entering it (dead band)
export const NEAR_CAP = 14, MID_CAP = 48;      // detailed slots per frame, unchanged
export const VISIBLE_GRACE = 2;        // seconds a recently drawn person is protected from soft trimming

// Entry radii by graphics quality: phone (0) has no near tier, slow (1) 6/22 m, normal (2) 11/34 m.
export function lodRadii(quality) {
  const q = quality ?? 0;      // like the old ternary: an unknown quality behaves as the phone tier
  return q > 1 ? { n0: 11, n1: 34 } : q ? { n0: 6, n1: 22 } : { n0: 0, n1: 12 };
}

// May the soft trimmer (over budget / hidden clumps) pick p? Layer-owned people (Via delle Moline, station, venues)
// are managed by their own layer and are never recycled by the generic trim; ordinary people drawn in the last
// VISIBLE_GRACE seconds keep a grace period unless there is real pressure (relief).
export function canTrim(p, now, relief = false) {
  if (!p || p.layer) return false;
  if (relief) return true;
  return !(now - (p.visT ?? -1e9) < VISIBLE_GRACE);
}

// Insert (key, bid, idx) into an ascending top-k list ordered by (key, bid). Returns the new count; never allocates.
function insertTop(keys, bids, top, n, key, bid, idx, cap) {
  if (n >= cap && !(key < keys[cap - 1] || (key === keys[cap - 1] && bid < bids[cap - 1]))) return n;
  let pos = n < cap ? n : cap - 1;
  while (pos > 0 && (key < keys[pos - 1] || (key === keys[pos - 1] && bid < bids[pos - 1]))) {
    if (pos < cap) { keys[pos] = keys[pos - 1]; bids[pos] = bids[pos - 1]; top[pos] = top[pos - 1]; }
    pos--;
  }
  keys[pos] = key; bids[pos] = bid; top[pos] = idx;
  return n < cap ? n + 1 : n;
}

export class PeopleLod {
  constructor(max = 1024) {
    this.max = max; this.m = 0; this.n0 = 0; this.n1 = 12; this.nearN = 0; this.midN = 0; this.actors = 0;
    this.bid = new Float64Array(max); this.d = new Float64Array(max); this.cur = new Uint8Array(max); this.act = new Uint8Array(max); this.out = new Uint8Array(max);
    this.nearKeys = new Float64Array(NEAR_CAP); this.nearBids = new Float64Array(NEAR_CAP); this.nearTop = new Int32Array(NEAR_CAP);
    this.midKeys = new Float64Array(MID_CAP); this.midBids = new Float64Array(MID_CAP); this.midTop = new Int32Array(MID_CAP);
  }
  begin(quality) { const r = lodRadii(quality); this.n0 = r.n0; this.n1 = r.n1; this.m = 0; this.nearN = 0; this.midN = 0; this.actors = 0; return this; }
  get count() { return this.m; }
  // bid: persistent per-lifetime identity; d: distance from the camera; tier: tier held last frame (2 if none); actor: always near
  add(bid, d, tier, actor = false) {
    if (this.m >= this.max) return -1;
    const k = this.m++;
    this.bid[k] = bid; this.d[k] = d; this.cur[k] = tier === 0 || tier === 1 ? tier : 2; this.act[k] = actor ? 1 : 0; this.out[k] = actor ? 0 : 2;
    if (actor) this.actors++;
    return k;
  }
  // Deterministic: independent of insertion order (ties on bid). An incumbent competes with its distance divided by
  // EXIT_FACTOR, so it stays in its tier up to 1.15x the entry radius and wins cap competitions unless a newcomer is
  // more than 15% closer; newcomers enter only inside their entry radius. Actors are fixed in tier 0 and outside the caps.
  solve() {
    const m = this.m, n0 = this.n0, n1 = this.n1, EXIT = EXIT_FACTOR;
    let nn = 0, nm = 0;
    if (n0 > 0) for (let k = 0; k < m; k++) {
      if (this.act[k]) continue;
      this.out[k] = 2;
      const key = this.d[k] / (this.cur[k] === 0 ? EXIT : 1);
      if (key < n0) nn = insertTop(this.nearKeys, this.nearBids, this.nearTop, nn, key, this.bid[k], k, NEAR_CAP);
    }
    for (let j = 0; j < nn; j++) this.out[this.nearTop[j]] = 0;
    for (let k = 0; k < m; k++) {
      if (this.act[k] || this.out[k] === 0) continue;
      const key = this.d[k] / (this.cur[k] <= 1 ? EXIT : 1);
      if (key < n1) nm = insertTop(this.midKeys, this.midBids, this.midTop, nm, key, this.bid[k], k, MID_CAP);
    }
    for (let j = 0; j < nm; j++) this.out[this.midTop[j]] = 1;
    this.nearN = nn; this.midN = nm;
    return this;
  }
  tier(k) { return this.out[k]; }
  stats() { return { near: this.nearN + this.actors, mid: this.midN, far: this.m - this.nearN - this.midN - this.actors, actors: this.actors }; }
}
