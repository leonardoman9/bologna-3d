// One shockwave model for every blast (layers/fire.js, lib/weapon-bazooka.js): falloff by distance,
// coupling by material/target, occlusion through the real store/spatial model (closed doors solid,
// opened doors passable, slabs and levels respected) before any mutation, and one claim per target
// and per surface so a direct hit and its radial wave never apply the same damage twice.
import { otherLevel } from './geo.js';
import { traceDamage, getDamageStore, getDamageSpaces, spaceBlocked, commitDamage, makeDamageEvent } from './breach-hit.js';

export const RADIUS = 9;
// relative coupling of each kind of target to the same shockwave (report section 3.2)
export const COUPLING = Object.freeze({
  wall: .5, slab: .3, glass: 1.5, wood: .9, column: .8, arch: .8,
  vehicle: .5, ped: .6, person: .6, prop: .7, post: .8, tree: .8, sign: .8, loose: .7,
});
const CLASSES = Object.keys(COUPLING);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Material class of a store record or a known target kind. Explicit `material`/`role` win; generic
// record kinds ('wall', 'floor', 'slab') keep the fallback class.
export function materialClass(value, fallback = 'wall') {
  if (typeof value === 'string') {
    const s = value.toLowerCase();
    if (CLASSES.includes(s)) return s;
    if (/glass|window|pane/.test(s)) return 'glass';
    if (/wood|timber|door/.test(s)) return 'wood';
    if (/column|pillar/.test(s)) return 'column';
    if (/arch|vault/.test(s)) return 'arch';
    if (/slab|ceiling|floor/.test(s)) return 'slab';
    if (/vehicle|car|moto|bike|bus|tram/.test(s)) return 'vehicle';
    if (/ped|person|people/.test(s)) return 'person';
    if (/prop|furniture|bench|chair|table|kiosk|stall/.test(s)) return 'prop';
    if (/tree|bush/.test(s)) return 'tree';
    if (/post|pole|lamp|sign|stop|signal/.test(s)) return 'post';
    if (/wall|facade|plaster|brick|stone|concrete|masonry/.test(s)) return 'wall';
  } else if (value && typeof value === 'object') {
    if (value.material != null) return materialClass(value.material, fallback);
    if (value.role != null && value.role !== 'facade' && value.role !== 'wall') return materialClass(value.role, fallback);
  }
  return fallback;
}
export function couplingFor(value, fallback = 'wall') {
  const cls = typeof value === 'string' && CLASSES.includes(value) ? value : materialClass(value, fallback);
  return COUPLING[cls] ?? COUPLING[fallback] ?? 1;
}
// Radial structural power: blast power is applied once (the legacy radial base 70000 is calibrated
// at the warhead power 1.7, so power 1.7 keeps 70000 * kk^2 as before); an explicit material scales
// it relative to the wall coupling .5.
export const STRUCTURAL_REF_POWER = 1.7;
export function structuralPower(kk, rec, fallback = 'wall', power = STRUCTURAL_REF_POWER) {
  const base = 70000 * (Math.max(0, power) / STRUCTURAL_REF_POWER) * kk * kk;
  const m = rec?.material;
  if (m == null) return base;
  const cls = materialClass(m, fallback);
  return base * couplingFor(cls) / couplingFor(fallback);
}

export function createShockwave(ctx, opts = {}) {
  const radius = opts.radius ?? RADIUS;
  const sepOut = {};

  // ---- occlusion primitives (legacy wall segments + unified store/spaces), never mutating anything
  function blocked(ax, az, bx, bz, skip) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1) return false; const stop = 1 - .6 / L;
    const geo = ctx.geo;
    if (!geo?.walls?.near) return false;
    for (const w of geo.walls.near((ax + bx) / 2, (az + bz) / 2, L / 2 + .5)) {
      if (w.off || w === skip) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
      const t = ((w.a[0] - ax) * ez - (w.a[1] - az) * ex) / den, u = ((w.a[0] - ax) * dz - (w.a[1] - az) * dx) / den; if (t > .02 && t < stop && u >= 0 && u <= 1) return true;
    }
    return false;
  }
  const isIgnored = (ignore, out) => {
    if (!ignore || !ignore.size) return false;
    const id = out?.id, sid = out?.surfaceId, sl = out?.slabId;
    return (id != null && ignore.has(id)) || (sid != null && ignore.has(sid)) || (sl != null && ignore.has(sl));
  };
  function traceIgnoring(ax, ay, az, bx, by, bz, ignore) {
    let ox = ax, oy = ay, oz = az;
    for (let hop = 0; hop < 4; hop++) {
      if (!traceDamage(ctx, ox, oy, oz, bx, by, bz, sepOut)) return false;
      if (!isIgnored(ignore, sepOut)) return true;
      const dx = bx - ox, dy = by - oy, dz = bz - oz, L = Math.hypot(dx, dy, dz);
      if (L < 1e-4) return false;
      const adv = Math.min(L * .92, Math.max(.08, (sepOut.thickness || .15) + .06));
      const ux = dx / L, uy = dy / L, uz = dz / L;
      const hx = Number.isFinite(sepOut.x) ? sepOut.x : ox, hy = Number.isFinite(sepOut.y) ? sepOut.y : oy, hz = Number.isFinite(sepOut.z) ? sepOut.z : oz;
      const nx = hx + ux * adv, ny = hy + uy * adv, nz = hz + uz * adv;
      if (Math.hypot(nx - ox, ny - oy, nz - oz) < .04) { ox += ux * adv; oy += uy * adv; oz += uz * adv; }
      else { ox = nx; oy = ny; oz = nz; }
      if (Math.hypot(bx - ox, by - oy, bz - oz) < .06) return false;
    }
    return true;
  }
  function separated(ax, ay, az, bx, by, bz, ignore = null) {
    const store = getDamageStore(ctx); if (!store) return false;
    const spaces = getDamageSpaces(ctx, store);
    if (spaceBlocked(spaces, ax, ay, az, bx, by, bz)) {
      if (!ignore || !ignore.size) return true;
      if (traceIgnoring(ax, ay, az, bx, by, bz, ignore)) return true;
      if (!traceDamage(ctx, ax, ay, az, bx, by, bz, sepOut)) return true;
      return !isIgnored(ignore, sepOut);
    }
    return traceIgnoring(ax, ay, az, bx, by, bz, ignore);
  }
  function blockedBefore(spaces, ax, ay, az, bx, by, bz, margin = .28) {
    if (!spaces || typeof spaces.blocked !== 'function') return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L <= margin + .02) return false;
    const k = 1 - margin / L;
    try { return !!spaces.blocked(ax, ay, az, ax + dx * k, ay + dy * k, az + dz * k); }
    catch { return true; }
  }
  function sightBlocked(targetId, ax, ay, az, bx, by, bz, ignore = null) {
    const ig = new Set();
    if (ignore) for (const id of ignore) if (id != null) ig.add(id);
    if (targetId !== undefined && targetId !== null) ig.add(targetId);
    return traceIgnoring(ax, ay, az, bx, by, bz, ig);
  }

  // A single explosion's wave: distance falloff, material coupling, level check, direct/radial
  // dedupe and claim sets. No candidate list is kept here: callers iterate existing spatial indices.
  function begin(o = {}) {
    const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, power = o.power ?? 1;
    const R = o.radius ?? radius, height = o.height ?? o.y ?? 0;
    const high = Math.max(0, height - 2), deep = !!o.deep, low = o.low ?? 0;
    const ignore = new Set(), directIds = new Set(), directObjs = new Set();
    if (o.targetId !== undefined && o.targetId !== null) ignore.add(o.targetId);
    if (o.dir && o.dir.id !== undefined && o.dir.id !== null) ignore.add(o.dir.id);
    const directList = o.direct === undefined || o.direct === null ? [] : Array.isArray(o.direct) ? o.direct : [o.direct];
    const addDirect = d => {
      if (d === undefined || d === null) return;
      if (typeof d === 'object') {
        if (directObjs.has(d)) return;
        directObjs.add(d);
        if (d.id != null) { directIds.add(d.id); ignore.add(d.id); }
        // a mover stands for its vehicle/person record (people movers are the person itself; vehicle movers point to v)
        if (d.ref && typeof d.ref === 'object' && d.ref !== d) addDirect(d.ref);
        else if (d.ref === 'player' && ctx?.traffic?.driving?.v) addDirect(ctx.traffic.driving.v);
      } else { directIds.add(d); ignore.add(d); }
    };
    for (const d of directList) addDirect(d);
    const claimed = new Set(), claimedObjs = new Map(), commits = new Set();
    const wave = {
      x, y, z, power, radius: R, height, high, deep, low, id: o.id ?? null, dir: o.dir ?? null,
      ignore,
      falloff(d) { return clamp(1 - ((high ? Math.hypot(d, high) : d) - 1.6) / (R - 1.6), 0, 1); },
      linear(d, cls) { return wave.falloff(d) * couplingFor(cls, cls); },
      force(d, cls) { const k = wave.falloff(d); return power * k * k * couplingFor(cls, cls); },
      // same level? floors above/below the blast and deep storeys are never reached
      levelOk(fl) { return !otherLevel(fl || 0, low, deep); },
      isDirect(v) {
        if (v === undefined || v === null) return false;
        if (typeof v === 'object') return directObjs.has(v) || (v.id != null && directIds.has(v.id));
        return directIds.has(v);
      },
      ignoresId(id) { return id != null && ignore.has(id); },
      ignoresHit(out) { return isIgnored(ignore, out); },
      // dedupe of one delivery per target category (returns true the first time only)
      claim(tag, key) {
        if (key && typeof key === 'object' && key.id == null) {
          let set = claimedObjs.get(tag); if (!set) claimedObjs.set(tag, set = new Set());
          if (set.has(key)) return false; set.add(key); return true;
        }
        const id = key && typeof key === 'object' ? key.id : key;
        const k = tag + ':' + (id === undefined || id === null ? 'obj' : id);
        if (claimed.has(k)) return false;
        claimed.add(k); return true;
      },
      // one structural commit per surface even if a direct hit and the radial wave both see it
      claimCommit(surfaceId) {
        if (surfaceId == null) return true;
        const key = String(surfaceId);
        if (commits.has(key)) return false;
        commits.add(key); return true;
      },
      // occluded target segment from the blast centre to a point; direct target ids are walked through
      occluded(tx, ty, tz, useLegacyWalls = true) {
        if (!useLegacyWalls && !getDamageStore(ctx)) return false;
        if (useLegacyWalls && !deep && blocked(x, z, tx, tz)) return true;
        return separated(x, y, z, tx, ty, tz, ignore);
      },
    };
    return wave;
  }

  return {
    radius, blocked, separated, blockedBefore, sightBlocked, begin,
    ignored: isIgnored, traceIgnoring,
    /** Plan (without mutating) the single structural damage event for a candidate surface, or null if
     * the surface is the direct target already struck by this blow, was already claimed, or is occluded. */
    structure(wave, rec, contact, baseId, fallback = 'wall') {
      if (!rec || rec.off || rec.invalidated) return null;
      if (wave.ignoresId(rec.id) || wave.isDirect(rec)) return null;
      if (!wave.claimCommit(rec.id)) return null;
      const kk = clamp(contact.kk, 0, 1);
      const power = structuralPower(kk, rec, fallback, wave.power);
      const kind = typeof contact.kind === 'string' ? contact.kind : (rec.polygon && !(rec.a && rec.b) ? 'slab' : 'wall');
      const hit = { id: rec.id, kind, t: 0, x: contact.x, y: contact.y, z: contact.z, nx: contact.nx || 0, ny: contact.ny || 0, nz: contact.nz || 0,
        owner: Array.isArray(rec.owners) ? (rec.owners[0] ?? null) : (rec.owner ?? null) };
      const event = makeDamageEvent(`${baseId}:${rec.id}`, 'blast', hit, power, 2.4, false);
      return { event, hit, power, kk };
    },
    deliverStructure(event) { return commitDamage(ctx, event); },
  };
}
