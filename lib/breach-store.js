// Unified damage store for walls and slabs: persistent surface/slab data, damage grids, openings/holes,
// journal of original triangles, deferred rebuilds and atomic restore/mend. One instance per context (WeakMap).
// Only store.commit mutates damage. IDs are stable (canonical footprint quantised to cm, floor and role for
// walls; stable slab id or canonical polygon for slabs). The journal restores a triangle only when its last
// owner gives it back, byte-identical to how it was first cut.
import { workQueue } from './tower-recut-queue.js';
import { porticoVoid } from './breach-hit.js';
import { crumble } from './breach-crumble.js';

const FALLBACK_THICK = .42;      // mirrors THICK in lib/breach-wall.js (kept local so the store has no Three.js import)
const BLAST_BOOST = 1.8;
const DU = .135, DY = .095, GY0 = -16 * DY;
const CELL = 16;
const PEAK_WINDOW = .45;         // seconds: only continuous contacts of the same vehicle use the peak rule
const MAX_DEDUP = 2048, MAX_EMITTED = 2048, MAX_CONTACT = 2048, MAX_EVENTS = 256;
// Local damage field: direction stretches the footprint along the in-plane incidence projection,
// capped at 2.5x so grazing blows never open an unbounded hole. Contours are traced by Marching
// Squares on the cumulative dmg field (linear interpolation on cell edges + deterministic jitter).
const MAX_STRETCH = 2.5;
const MIN_COS = .35;             // grazing limit for front/back lateral displacement (thickness * tan)
const MAX_SHIFT = 2.5;           // lateral displacement cap, in wall thicknesses
const NOISE_LO = 1.04, NOISE_HI = 1.50;   // asymmetric footprint: expands at most like the old circle, never beyond it
// Vehicle crash energy: the store converts the normal closing speed (m/s, never km/h) and the effective vehicle
// mass (kg) into the same structural units as blast events. 0.5 m v^2 is kinetic energy; the divisor is calibrated
// on a 1400 kg car: ~15 km/h leaves a light mark, ~35 km/h cracks and plaster, ~55 km/h deep damage that widens
// on the next blow, ~75 km/h a passable breach. Direct events that already carry power keep their old momentum path.
const CRASH_ENERGY_REF = 7.1;    // J per structural unit
const CRASH_REF_MASS = 1400, CRASH_REF_SPEED = 75 / 3.6;
const CRASH_REF_ENERGY = .5 * CRASH_REF_MASS * CRASH_REF_SPEED * CRASH_REF_SPEED;
export function crashEnergy(mass, speed) {
  const m = Number.isFinite(mass) && mass > 0 ? mass : 1000;
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;   // normal closing speed in m/s
  return .5 * m * v * v / CRASH_ENERGY_REF;
}
const kineticCrash = event => event?.kinetic === true && !event.blast && Number.isFinite(event.speed);

const stores = new WeakMap();
let meshSeq = 0;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const q = v => Math.round(v * 100) / 100;
const qcm = v => Math.round(v * 100);
const nowSec = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000);
const arr = v => Array.isArray(v) ? v : v && typeof v[Symbol.iterator] === 'function' ? [...v] : [];
const isObj = v => v && (typeof v === 'object' || typeof v === 'function');

// ---- deterministic local noise (same hash as lib/breach-wall.js): wall-local coordinates + impact seed
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}
// Multiscale field multiplier: large asymmetry (lobes), medium cracks / brick groups, small chipping.
function damageMultiplier(u, y, seed, i, j) {
  const large = noise2(u * .72 + seed * 3.17, y * .66 + seed * 5.31) - .5;
  const med = noise2(u * 2.7 + seed * 7.73, y * 2.4 + seed * 1.91) - .5;
  const small = noise2(u * 8.3 + seed * 2.33, y * 7.9 + seed * 9.17) - .5;
  const bi = (i + (j & 1)) >> 1;
  const group = h2(Math.floor(bi / 2) + seed * 13.13, Math.floor(j / 2) + seed * 4.71) - .5;
  return clamp(1.14 + large * .48 + med * .30 + small * .12 + group * .14, NOISE_LO, NOISE_HI);
}
function unitDir(d) {
  if (!d) return null;
  let x, y, z;
  if (Array.isArray(d)) { x = +d[0]; y = +(d[1] ?? 0); z = +(d[2] ?? 0); }
  else if (typeof d === 'object') { x = +d.x; y = +d.y; z = +d.z; }
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const l = Math.hypot(x, y, z); if (l < 1e-8) return null;
  return { x: x / l, y: y / l, z: z / l };
}
function defaultDir(S) { return S._isSlab ? { x: 0, y: 1, z: 0 } : { x: -S.nx, y: 0, z: -S.nz }; }
function eventDir(S, event, hit) {
  return unitDir(event?.dir) || unitDir(hit?.dir) || unitDir(hit && { x: hit.nx, y: hit.ny, z: hit.nz }) || defaultDir(S);
}
function num(...vals) { for (const v of vals) if (Number.isFinite(v)) return v; return null; }
// Shape of one blow on the local grid: directional elongation (<= 2.5x) and car contact ellipse.
// Weight keeps the total deposited damage roughly constant when the footprint stretches or spreads.
function damageShape(S, event, hit, radius, dir) {
  const r = Math.max(.12, radius);
  const src = String(event?.source ?? '').toLowerCase();
  const isCrash = src === 'crash' || src === 'vehicle' || src === 'car' || event?.vehicle != null || event?.hw != null || hit?.hw != null;
  if (isCrash) {
    const hw = num(hit?.hw, event?.hw, event?.vehicle?.hw, event?.contact?.hw);
    const hl = num(hit?.hl, event?.hl, event?.vehicle?.hl, event?.contact?.hl);
    if (hw != null || hl != null) {
      // Real driving blows: footprint and scar grow with normal kinetic energy (single normal component, m/s, kg).
      if (kineticCrash(event)) {
        const mass = Number.isFinite(event.mass) && event.mass > 0 ? event.mass : 1400;
        const speed = Math.max(0, event.speed);
        const energy = .5 * mass * speed * speed;
        const grow = clamp(Math.sqrt(energy / CRASH_REF_ENERGY), .05, 1.25);
        const tanMove = Math.abs(dir.x * S._tx + dir.z * S._tz);
        const hwV = clamp(hw ?? r, .2, 3.2), hlV = clamp(hl ?? hwV * 2, .3, 4.5);
        if (S._isSlab) {
          const rx0 = clamp(hw ?? r, .2, 2.6), rz0 = clamp(hl ?? hw ?? r, .2, 3.4);
          const rx = clamp(rx0 * (.60 + .40 * grow), .14, 2.8), rz = clamp(rz0 * (.60 + .40 * grow), .14, 3.6);
          return { rx, ry: rz, stretch: 1, eu: 0, ev: 1, weight: clamp(rx0 * rz0 / (rx * rz), .15, 5) };
        }
        const baseX = clamp(tanMove > .55 ? hlV : hwV, .18, 3.4);
        const baseY = clamp(hwV * 1.08, .3, 1.15);
        const rx = clamp(baseX * (.58 + .65 * grow), .16, 3.4);
        const ry = clamp(baseY * (.30 + .70 * grow), .14, 1.35);
        return { rx, ry, stretch: 1, eu: 0, ev: 1, weight: clamp(baseX * baseY / (rx * ry), .15, 5) };
      }
      if (S._isSlab) {
        const rx = clamp(hw ?? r, .2, 2.6), rz = clamp(hl ?? hw ?? r, .2, 3.4);
        return { rx, ry: rz, stretch: 1, eu: 0, ev: 1, weight: clamp(r * r / (rx * rz), .15, 5) };
      }
      const tanMove = Math.abs(dir.x * S._tx + dir.z * S._tz);
      const hwV = clamp(hw ?? r, .2, 3.2), hlV = clamp(hl ?? hwV * 2, .3, 4.5);
      // head-on: bumper width across the wall tangent; scraping: length along the wall
      const rx = clamp(tanMove > .55 ? hlV : hwV, .18, 3.4);
      const ry = clamp(Math.max(.18, Math.min(1.2, r * .55)), .14, 1.2);
      return { rx, ry, stretch: 1, eu: 0, ev: 1, weight: clamp(r * r / (rx * ry), .15, 5) };
    }
  }
  let eu = 0, ev = 0, planeLen = 0;
  if (S._isSlab) {
    planeLen = Math.hypot(dir.x, dir.z);
    if (planeLen > 1e-4) { eu = dir.x / planeLen; ev = dir.z / planeLen; }
  } else {
    const dt = dir.x * S._tx + dir.z * S._tz;
    planeLen = Math.hypot(dt, dir.y);
    if (planeLen > 1e-4) { eu = dt / planeLen; ev = dir.y / planeLen; }
  }
  const stretch = planeLen > 1e-4 && Math.abs(S._isSlab ? dir.y : (dir.x * S.nx + dir.z * S.nz)) > 1e-4
    ? clamp(1 + (MAX_STRETCH - 1) * clamp(planeLen, 0, 1), 1, MAX_STRETCH) : 1;
  // Stretch without starving the impact: pure 1/stretch shrank oblique holes below the threshold, making
  // a 60-degree hit smaller than a frontal one. The perpendicular spread stays comparable while the hole
  // elongates along the projected incidence (source energy is still bounded by the stretch factor).
  return { rx: r, ry: r, stretch, eu, ev, weight: 1 / Math.sqrt(stretch) };
}
// frontPolygon/backPolygon for a wall opening: entry outline and exit outline displaced on the far face
// by the projection of dir through the real thickness (capped for grazing angles). Slabs use polygon.
function frontBack(S, poly, dir) {
  const copy = p => p.map(v => [v[0], v[1]]);
  if (S._isSlab) return { frontPolygon: copy(poly), backPolygon: copy(poly) };
  const frontPolygon = copy(poly), backPolygon = copy(poly);
  const d = dir || defaultDir(S);
  const dn = d.x * S.nx + d.z * S.nz, dt = d.x * S._tx + d.z * S._tz, dvy = d.y;
  if (Math.hypot(dt, dvy) > 1e-4 && Math.abs(dn) > 1e-4) {
    const T = Number.isFinite(S.thickness) && S.thickness > 0 ? S.thickness : FALLBACK_THICK;
    const cosN = Math.max(Math.abs(dn), MIN_COS);
    let su = dt * T / cosN, sv = dvy * T / cosN;
    const mag = Math.hypot(su, sv), cap = MAX_SHIFT * T;
    if (mag > cap) { const k = cap / mag; su *= k; sv *= k; }
    for (const p of backPolygon) { p[0] = clamp(p[0] + su, 0, S._len); p[1] = clamp(p[1] + sv, S.y0, S.y1); }
  }
  return { frontPolygon, backPolygon };
}

export function damageStore(ctx) {
  let store = stores.get(ctx);
  if (!store) { store = createStore(ctx); stores.set(ctx, store); }
  return store;
}

// Stable id derived from the canonical footprint (endpoints quantised to cm, sorted), floor and role.
export function surfaceId(a, b, y0 = 0, role = 'wall') {
  const line = canonicalLine(a, b);
  const pts = [line.A, line.B].map(p => [qcm(p[0]), qcm(p[1])]).sort((p, r) => p[0] - r[0] || p[1] - r[1]);
  return `w:${qcm(y0)}:${role}:${pts[0][0]},${pts[0][1]}:${pts[1][0]},${pts[1][1]}`;
}
function slabStableId(pts, y0, y1, role) {
  const c = pts.map(p => [qcm(p[0]), qcm(p[1])]).sort((p, r) => p[0] - r[0] || p[1] - r[1]);
  return `s:${role}:${qcm(y0)}:${qcm(y1)}:${c.map(p => p[0] + ',' + p[1]).join(';')}`;
}

function ownerPoint(o) {
  if (!o) return null;
  if (Array.isArray(o) && typeof o[0] === 'number' && typeof o[1] === 'number') return [o[0], o[1]];
  if (Number.isFinite(o.x) && Number.isFinite(o.z)) return [o.x, o.z];
  if (Number.isFinite(o.cx) && Number.isFinite(o.cz)) return [o.cx, o.cz];
  if (Array.isArray(o.center) && o.center.length >= 2) return [o.center[0], o.center[1]];
  if (Array.isArray(o.p) && o.p.length) {
    const ring = o.p[0];
    if (Array.isArray(ring) && ring.length) {
      let sx = 0, sz = 0;
      for (const p of ring) { sx += p[0]; sz += p[1]; }
      return [sx / ring.length, sz / ring.length];
    }
  }
  return null;
}

function polygonPoints(p) {
  if (!Array.isArray(p) || !p.length) return [];
  if (typeof p[0] === 'number') {
    const out = [];
    for (let i = 0; i + 1 < p.length; i += 2) out.push([p[i], p[i + 1]]);
    return out;
  }
  if (Array.isArray(p[0]) && typeof p[0][0] === 'number') return p.map(r => [r[0], r[1]]);
  if (Array.isArray(p[0]) && Array.isArray(p[0][0])) return p[0].map(r => [r[0], r[1]]);   // rings: outer ring
  return [];
}
function polyBBox(pts) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
  return [x0, z0, x1, z1];
}
function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function inPolygonAny(x, z, poly) {
  const k = Array.isArray(poly?.[0]) ? (Array.isArray(poly[0][0]) ? 3 : 2) : Array.isArray(poly) && typeof poly[0] === 'number' ? 1 : 0;
  if (!k) return false;
  if (k === 1) return pointInPoly(x, z, polygonPoints(poly));
  if (k === 2) return pointInPoly(x, z, poly);
  // rings
  if (!pointInPoly(x, z, poly[0])) return false;
  for (let i = 1; i < poly.length; i++) if (pointInPoly(x, z, poly[i])) return false;
  return true;
}

function canonicalLine(a, b) {
  let A = [q(a[0]), q(a[1])], B = [q(b[0]), q(b[1])];
  if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
  const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  return { A, B, tx, tz, nx: tz, nz: -tx, len };
}

function normFace(f, meshFallback = null) {
  return {
    mesh: f?.mesh ?? meshFallback ?? null,
    first: f?.first ?? 0,
    count: f?.count ?? 0,
    offset: q(f?.offset ?? f?.w ?? 0),
    material: f?.material ?? null,
    role: f?.role ?? 'wall',
  };
}

function measureThickness(faces) {
  let lo = Infinity, hi = -Infinity;
  for (const f of faces || []) if (Number.isFinite(f.offset)) { lo = Math.min(lo, f.offset); hi = Math.max(hi, f.offset); }
  const span = hi - lo;
  return span >= .05 ? q(span) : FALLBACK_THICK;
}

function normSurface(input) {
  const a = input.a, b = input.b;
  if (!Array.isArray(a) || !Array.isArray(b)) throw new Error('surface needs a and b endpoints');
  const line = canonicalLine(a, b);
  const y0 = input.y0 ?? GY0;
  const y1 = input.y1 ?? (input.owners?.[0]?.h ?? input.building?.h ?? 8);
  const role = input.role || 'wall';
  const id = surfaceId(line.A, line.B, y0, role);
  let faces = input.faces && input.faces.length ? input.faces.map(f => normFace(f)) : input.mesh ? [normFace({}, input.mesh)] : [];
  const owners = [];
  for (const o of input.owners || []) if (o != null && !owners.includes(o)) owners.push(o);
  if (input.building != null && typeof input.building !== 'object' && !owners.includes(input.building)) owners.push(input.building);
  const attachments = [];
  for (const at of input.attachments || []) if (!attachments.includes(at)) attachments.push(at);
  const thickness = faces.length ? measureThickness(faces) : (Number.isFinite(input.thickness) && input.thickness > 0 ? q(input.thickness) : FALLBACK_THICK);
  const buildingRef = input.buildingRef && Array.isArray(input.buildingRef.p) ? input.buildingRef
    : (input.building && Array.isArray(input.building.p) ? input.building : null);
  const building = input.building != null && typeof input.building === 'object' ? (buildingRef ? owners[0] ?? null : owners[0] ?? null) : (input.building ?? owners[0] ?? null);
  return {
    id, owners, kind: input.kind ?? 0, a: line.A, b: line.B, nx: line.nx, nz: line.nz,
    thickness, y0: q(y0), y1: q(y1), faces, attachments, role, minPower: input.minPower ?? 0,
    grid: input.grid ?? null, applyDamage: input.applyDamage ?? null,
    building, buildingRef, legacyBreach: !!input.legacyBreach,
    _tx: line.tx, _tz: line.tz, _len: line.len, _ox: line.A[0], _oz: line.A[1],
  };
}

function isSlabInput(input) { return !!(input && input.polygon && !(input.a && input.b)); }
function normSlab(input) {
  const pts = polygonPoints(input.polygon);
  if (pts.length < 3 && input.id == null) throw new Error('slab needs a polygon');
  const y0 = input.y0 ?? 0, y1 = input.y1 ?? .3, role = input.role || 'slab';
  const id = input.id != null && input.id !== '' ? String(input.id) : slabStableId(pts, y0, y1, role);
  const owners = [];
  for (const o of input.owners || []) if (o != null && !owners.includes(o)) owners.push(o);
  if (input.building != null && typeof input.building !== 'object' && !owners.includes(input.building)) owners.push(input.building);
  const holes = Array.isArray(input.holes) ? input.holes : [];
  const bbox = pts.length ? polyBBox(pts) : [0, 0, 0, 0];
  const faces = input.faces && input.faces.length ? input.faces.map(f => normFace(f)) : input.mesh ? [normFace({}, input.mesh)] : [];
  const attachments = [];
  for (const at of input.attachments || []) if (!attachments.includes(at)) attachments.push(at);
  const buildingRef = input.buildingRef && Array.isArray(input.buildingRef.p) ? input.buildingRef
    : (input.building && Array.isArray(input.building.p) ? input.building : null);
  const building = input.building != null && typeof input.building === 'object' ? (owners[0] ?? null) : (input.building ?? owners[0] ?? null);
  return {
    id, owners, kind: input.kind ?? 'slab', polygon: input.polygon, y0: q(y0), y1: q(y1), holes, role,
    attachments, thickness: q(Math.max(.02, y1 - y0)), minPower: input.minPower ?? 0, faces,
    grid: input.grid ?? null, applyDamage: input.applyDamage ?? null,
    building, buildingRef, legacyBreach: !!input.legacyBreach,
    _isSlab: true, _pts: pts, _bbox: bbox, _ox: bbox[0], _oz: bbox[1], _wx: bbox[2] - bbox[0], _wz: bbox[3] - bbox[1],
    _len: Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]),
  };
}

function uOf(S, x, z) { return (x - S._ox) * S._tx + (z - S._oz) * S._tz; }
function wOf(S, x, z) { return (x - S._ox) * S.nx + (z - S._oz) * S.nz; }
function px(S, u) { return S._ox + S._tx * u; }
function pz(S, u) { return S._oz + S._tz * u; }
function midOf(S) {
  if (S._isSlab) return [(S._bbox[0] + S._bbox[2]) / 2, (S._bbox[1] + S._bbox[3]) / 2];
  return [px(S, S._len / 2), pz(S, S._len / 2)];
}
function segDistance(x, z, S) {
  if (S._isSlab) {
    const [x0, z0, x1, z1] = S._bbox;
    const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
    return Math.hypot(dx, dz);
  }
  const u = clamp(uOf(S, x, z), 0, S._len);
  return Math.hypot(x - px(S, u), z - pz(S, u));
}

function createStore(ctx) {
  const surfaces = new Map();            // wall surfaces only
  const slabs = new Map();               // polygonal slabs (shared hole list)
  const damages = new Map();
  const damagedIds = new Set();          // index of records with public/staged damage (no global scan in mend/restore)
  const revisions = new Map();
  const meshEpochs = new Map();
  const meshEpoch = id => meshEpochs.get(id) || 0;
  const bumpEpoch = id => meshEpochs.set(id, (meshEpochs.get(id) || 0) + 1);
  const spatial = new Map();
  const meshRefs = new Map();            // mesh -> Map(recordId -> Face[])
  const journal = new Map();             // `${meshKey}:${t}` -> entry
  const meshJournal = new Map();         // mesh -> Set(entry)
  const meshIds = new WeakMap();
  const dedup = new Map();               // `${eventId}|${recordId}` -> true (bounded)
  const emitted = new Map();             // event ids whose debris/audio/stats went out (bounded)
  const contactState = new Map();        // `${recordId}|${contactKey}` -> { at, peak } (bounded)
  const contactIds = new WeakMap();
  const restoreListeners = [];
  const changeListeners = [];
  const rebuilds = workQueue(2, undefined, (owner, gen, err) => handleRebuildError(owner, gen, err));
  const rebuildState = new Map();
  const staged = new Map();              // recordId -> staged damage (not public until mesh + collisions are ready)
  const stagedMeta = new Map();          // recordId -> { seq, keys:[], eventIds:[], commits, contact, legacy? }
  const genSeq = new Map();              // recordId -> monotonic staging generation
  let eventSeq = 0, contactSeq = 0;

  const store = {
    geometry: null,
    spaces: null,
    profile: null,
    surfaces,
    slabs,
    stats: { commits: 0, duplicate: 0, restored: 0, stale: 0, failed: 0, invalidated: 0, reactivated: 0 },
  };

  store.meshEpoch = meshEpoch;
  function reportError(phase, err, info) {
    try {
      if (typeof ctx?.reportLayerError === 'function') ctx.reportLayerError('breach', phase, err, info);
      else if (typeof console !== 'undefined' && console.error) console.error('layer breach', phase, err);
    } catch {}
  }
  function profAdd(key, ms) {
    const p = store.profile; if (!p) return;
    p[key + 'Ms'] = (p[key + 'Ms'] || 0) + ms;
    const mk = key + 'MaxMs';
    if (ms > (p[mk] || 0)) p[mk] = ms;
  }
  const lookup = id => surfaces.get(id) || slabs.get(id) || null;
  const allRecords = () => [...surfaces.values(), ...slabs.values()];

  function boundedSet(map, key, value, limit) {
    map.set(key, value);
    if (map.size > limit) { const it = map.keys(); while (map.size > limit) map.delete(it.next().value); }
  }
  function contactKey(contact) {
    if (contact == null) return null;
    if (isObj(contact)) {
      let id = contactIds.get(contact);
      if (!id) { id = ++contactSeq; contactIds.set(contact, id); }
      return 'o' + id;
    }
    return 'p:' + typeof contact + ':' + String(contact);
  }

  // ---- spatial index (16 m cells); slabs use their bbox
  function cellKey(i, j) { return i * 4096 + j; }
  function boundsOf(S) {
    if (S._isSlab) { const b = S._bbox; return [b[0], b[1], b[2], b[3]]; }
    return [Math.min(S.a[0], S.b[0]) - S.thickness, Math.min(S.a[1], S.b[1]) - S.thickness,
      Math.max(S.a[0], S.b[0]) + S.thickness, Math.max(S.a[1], S.b[1]) + S.thickness];
  }
  function addToIndex(S) {
    const [x0, z0, x1, z1] = boundsOf(S);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = cellKey(i, j), set = spatial.get(k);
        if (set) set.add(S.id); else spatial.set(k, new Set([S.id]));
      }
  }
  function removeFromIndex(S) {
    const [x0, z0, x1, z1] = boundsOf(S);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (set) { set.delete(S.id); if (!set.size) spatial.delete(cellKey(i, j)); }
      }
  }

  // ---- mesh references (temporary) and persistent face descriptors
  function meshKey(mesh) {
    if (mesh.uuid) return mesh.uuid;
    let id = meshIds.get(mesh);
    if (!id) { id = 'm' + (++meshSeq); meshIds.set(mesh, id); }
    return id;
  }
  function attachFace(S, face) {
    if (!face.mesh) return;
    let map = meshRefs.get(face.mesh);
    if (!map) { map = new Map(); meshRefs.set(face.mesh, map); }
    let list = map.get(S.id);
    if (!list) map.set(S.id, list = []);
    if (!list.includes(face)) list.push(face);
  }
  function detachMeshFaces(mesh) {
    const map = meshRefs.get(mesh);
    if (!map) return;
    let changed = false;
    for (const [sid, faces] of map) {
      const S = lookup(sid);
      if (S) for (const f of faces) if (f.mesh === mesh) { f.mesh = null; changed = true; }
      bumpEpoch(sid);
    }
    meshRefs.delete(mesh);
    return changed;
  }
  function faceKey(f) {
    return `${f.role}|${f.offset}|${f.material ? (f.material.uuid || 'mat') : ''}`;
  }

  // ---- damage records
  function emptyDamage(S, rev = revisions.get(S.id) || 0) {
    return {
      id: S.id, revision: rev, total: 0, raw: 0, hits: 0, events: [],
      grid: null, openings: [], lost: [], generatedHoles: [],
    };
  }
  function ensureDamage(S) {
    let d = damages.get(S.id);
    if (!d) damages.set(S.id, d = emptyDamage(S));
    return d;
  }
  function noteDamage(id) {
    const d = damages.get(id);
    const stagedHere = staged.has(id) || stagedMeta.has(id);
    if ((d && ((d.hits || 0) > 0 || (d.openings && d.openings.length) > 0)) || stagedHere) damagedIds.add(id);
    else if (!stagedHere) damagedIds.delete(id);
  }
  function surfaceGrid(S) {
    if (S._isSlab) {
      const w = Math.max(.1, S._wx), d = Math.max(.1, S._wz);
      const nc = Math.max(4, Math.round(w / .2)), du = w / nc;
      const nr = Math.max(4, Math.round(d / .2)), dv = d / nr;
      return {
        nc, nr, du, dy: dv, lo: 0, Y0: 0, top: S.y1, ox: S._bbox[0], oz: S._bbox[1],
        dmg: new Float32Array(nc * nr), gone: new Uint8Array(nc * nr), glass: new Uint8Array(nc * nr),
      };
    }
    const len = S._len, top = S.y1;
    const nc = Math.max(4, Math.round(len / DU)), du = len / nc;
    const nr = Math.max(4, Math.round((top - GY0) / DY)), dy = (top - GY0) / nr;
    return {
      nc, nr, du, dy, lo: 0, Y0: GY0, top,
      dmg: new Float32Array(nc * nr), gone: new Uint8Array(nc * nr), glass: new Uint8Array(nc * nr),
    };
  }
  function cloneGrid(g) {
    if (!g) return null;
    return {
      nc: g.nc, nr: g.nr, du: g.du, dy: g.dy, lo: g.lo, Y0: g.Y0, top: g.top, ox: g.ox, oz: g.oz,
      dmg: new Float32Array(g.dmg), gone: new Uint8Array(g.gone), glass: new Uint8Array(g.glass),
    };
  }

  function componentsOf(g) {
    const { nc, nr, gone } = g, seen = new Uint8Array(nc * nr), out = [], list = [];
    // Only fully destroyed cells (GONE=2) make a through opening/hole. HALF=1 keeps collision and residual
    // material; OPENING=3 is a window torn out upstairs, not masonry gone.
    const destroyed = k => gone[k] === 2;
    for (let k = 0; k < gone.length; k++) {
      if (seen[k] || !destroyed(k)) continue;
      const cells = []; list.length = 0; list.push(k); seen[k] = 1;
      while (list.length) {
        const c = list.pop(), i = c % nc, j = (c - i) / nc; cells.push(c);
        if (i > 0) { const n = c - 1; if (!seen[n] && destroyed(n)) { seen[n] = 1; list.push(n); } }
        if (i < nc - 1) { const n = c + 1; if (!seen[n] && destroyed(n)) { seen[n] = 1; list.push(n); } }
        if (j > 0) { const n = c - nc; if (!seen[n] && destroyed(n)) { seen[n] = 1; list.push(n); } }
        if (j < nr - 1) { const n = c + nc; if (!seen[n] && destroyed(n)) { seen[n] = 1; list.push(n); } }
      }
      out.push(cells);
    }
    return out;
  }
  // Closed-ring Douglas-Peucker: keeps the organic contour but bounds vertex count for geometry clipping.
  function simplifyRing(pts, tol) {
    if (pts.length <= 4) return pts;
    let a = 0, b = 0, far = -1;
    for (let i = 0; i < pts.length; i++) {
      const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
      if (d > far) { far = d; b = i; }
    }
    const rdp = (arr) => {
      if (arr.length <= 2) return arr;
      const p0 = arr[0], p1 = arr[arr.length - 1];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy) || 1e-9;
      let idx = -1, maxD = 0;
      for (let i = 1; i < arr.length - 1; i++) {
        const d = Math.abs((arr[i][0] - p0[0]) * dy - (arr[i][1] - p0[1]) * dx) / len;
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (idx < 0 || maxD <= tol) return [p0, p1];
      const left = rdp(arr.slice(0, idx + 1)), right = rdp(arr.slice(idx));
      return left.slice(0, -1).concat(right);
    };
    const chain1 = pts.slice(a, b + 1), chain2 = pts.slice(b).concat(pts.slice(0, a + 1));
    const s1 = rdp(chain1), s2 = rdp(chain2);
    const out = s1.slice(0, -1).concat(s2.slice(0, -1));
    return out.length >= 3 ? out : pts;
  }
  // Marching Squares on the cumulative dmg field of one destroyed component: crossings are linearly
  // interpolated along the edges between cell centres, stitched into loops and chipped with a
  // deterministic wall-local jitter. No bounding box and no perfect circle.
  function componentLoops(S, g, cells) {
    const { nc, nr, gone, dmg, glass } = g, comp = new Set(cells);
    let minI = nc, maxI = -1, minJ = nr, maxJ = -1;
    for (const k of cells) { const i = k % nc, j = (k - i) / nc; if (i < minI) minI = i; if (i > maxI) maxI = i; if (j < minJ) minJ = j; if (j > maxJ) maxJ = j; }
    if (maxI < minI) return [];
    const cache = new Map();
    const val = (i, j) => {
      if (i < 0 || j < 0 || i >= nc || j >= nr) return 0;
      const k = j * nc + i;
      let v = cache.get(k); if (v !== undefined) return v;
      const thr = glass?.[k] ? .16 : 1;
      if (comp.has(k)) {
        const dm = dmg ? dmg[k] / thr : 1.5;
        v = 1.05 + clamp((dm - 1) * .4, .02, .45);
      } else if (gone[k] === 2) v = 0;                 // keep neighbouring components apart
      else v = clamp(dmg ? dmg[k] / thr : 0, 0, .95);
      cache.set(k, v); return v;
    };
    const points = new Map(), segments = [];
    // crossing keys live on grid edges (canonical orientation: left->right / bottom->top)
    const hk = (i, j) => ((i + 32768) * 65536 + (j + 32768)) * 2;
    const vk = (i, j) => ((i + 32768) * 65536 + (j + 32768)) * 2 + 1;
    const put = (key, x, y) => { if (!points.has(key)) points.set(key, [x, y]); };
    for (let j = minJ - 1; j <= maxJ; j++) {
      for (let i = minI - 1; i <= maxI; i++) {
        const vA = val(i, j), vB = val(i + 1, j), vC = val(i + 1, j + 1), vD = val(i, j + 1);
        const inA = vA > 1, inB = vB > 1, inC = vC > 1, inD = vD > 1;
        const c0 = inA !== inB, c1 = inB !== inC, c2 = inC !== inD, c3 = inD !== inA;
        const cnt = (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0);
        if (!cnt) continue;
        let k0, k1, k2, k3;
        if (c0) { k0 = hk(i, j); put(k0, i + (vA - 1) / (vA - vB), j); }
        if (c1) { k1 = vk(i + 1, j); put(k1, i + 1, j + (vB - 1) / (vB - vC)); }
        if (c2) { k2 = hk(i, j + 1); put(k2, i + (vD - 1) / (vD - vC), j + 1); }
        if (c3) { k3 = vk(i, j); put(k3, i, j + (vA - 1) / (vA - vD)); }
        const pair = (a, b) => { if (a != null && b != null) segments.push([a, b]); };
        if (cnt === 2) {
          const ks = []; if (c0) ks.push(k0); if (c1) ks.push(k1); if (c2) ks.push(k2); if (c3) ks.push(k3);
          pair(ks[0], ks[1]);
        } else if (cnt === 4) {
          const centerIn = (vA + vB + vC + vD) * .25 > 1;
          const mask = (inA ? 1 : 0) | (inB ? 2 : 0) | (inC ? 4 : 0) | (inD ? 8 : 0);
          if (mask === 5) { if (centerIn) { pair(k0, k1); pair(k2, k3); } else { pair(k3, k0); pair(k1, k2); } }
          else { if (centerIn) { pair(k3, k0); pair(k1, k2); } else { pair(k0, k1); pair(k2, k3); } }
        }
      }
    }
    if (!segments.length) return [];
    const adj = new Map();
    for (const [a, b] of segments) {
      let la = adj.get(a); if (!la) adj.set(a, la = []); la.push(b);
      let lb = adj.get(b); if (!lb) adj.set(b, lb = []); lb.push(a);
    }
    const used = new Set(), ekey = (a, b) => a < b ? a + '|' + b : b + '|' + a, loops = [];
    for (const [sa, sb] of segments) {
      if (used.has(ekey(sa, sb))) continue;
      used.add(ekey(sa, sb));
      const ring = [sa]; let prev = sa, cur = sb, guard = 0;
      while (cur !== sa && guard++ < 200000) {
        ring.push(cur);
        const nb = adj.get(cur) || []; let next = null;
        for (const cand of nb) {
          const k = ekey(cur, cand);
          if (used.has(k)) continue;
          if (cand === prev && nb.length > 1) continue;
          next = cand; used.add(k); break;
        }
        if (next == null) break;
        prev = cur; cur = next;
      }
      if (ring.length < 3) continue;
      const pts = [];
      for (const key of ring) {
        const p = points.get(key); if (!p) continue;
        if (S._isSlab) pts.push([g.ox + (p[0] + .5) * g.du, g.oz + (p[1] + .5) * g.dy]);
        else pts.push([(g.lo || 0) + (p[0] + .5) * g.du, g.Y0 + (p[1] + .5) * g.dy]);
      }
      if (pts.length >= 3) loops.push(pts);
    }
    let best = null, bestArea = 0;
    for (const pts of loops) {
      let a = 0; for (let n = 0; n < pts.length; n++) { const p = pts[n], r = pts[(n + 1) % pts.length]; a += p[0] * r[1] - r[0] * p[1]; }
      a = Math.abs(a * .5); if (a > bestArea) { bestArea = a; best = pts; }
    }
    if (!best || bestArea < 1e-5) return [];
    // deterministic jitter anchored to the surface frame (chipped, organic rim)
    const seed = hashString(S.id) * 137.71;
    const loU = g.lo || 0, hiU = loU + nc * g.du;
    const loY = S._isSlab ? g.oz : Math.max(S.y0, g.Y0);
    const hiY = S._isSlab ? g.oz + nr * g.dy : Math.min(S.y1, g.Y0 + nr * g.dy);
    for (const p of best) {
      const ru = Math.round(p[0] * 40), rv = Math.round(p[1] * 40);
      p[0] += (h2(ru * .731 + seed, rv * .517 + seed * 1.3) - .5) * g.du * .7;
      p[1] += (h2(rv * .613 + seed * 2.1, ru * .839 + seed) - .5) * g.dy * .7;
      p[0] = clamp(p[0], S._isSlab ? g.ox : loU, S._isSlab ? g.ox + nc * g.du : hiU);
      p[1] = clamp(p[1], loY, hiY);
    }
    const out = [];
    for (const p of best) { const last = out[out.length - 1]; if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) out.push(p); }
    if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) out.pop(); }
    if (out.length < 3) return [];
    const clean = simplifyRing(out, Math.min(g.du, g.dy) * .13);
    if (clean.length < 3) return [];
    let area = 0; for (let i = 0, n = clean.length; i < n; i++) { const p = clean[i], r = clean[(i + 1) % n]; area += p[0] * r[1] - r[0] * p[1]; }
    if (area < 0) clean.reverse();
    return [clean];
  }
  function polyCentroid(poly) {
    let sx = 0, sy = 0; for (const p of poly) { sx += p[0]; sy += p[1]; }
    return [sx / Math.max(1, poly.length), sy / Math.max(1, poly.length)];
  }
  // Direction of the event that shaped an opening (newest event near it, else the latest direction).
  function openingDir(S, events, poly) {
    const list = events || [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], d = unitDir(e?.dir); if (!d) continue;
      let px, py;
      if (S._isSlab) { px = e.x; py = e.z; }
      else { px = Number.isFinite(e.u) ? e.u : (Number.isFinite(e.x) && Number.isFinite(e.z) ? (e.x - S._ox) * S._tx + (e.z - S._oz) * S._tz : NaN); py = e.y; }
      if (!Number.isFinite(px) || !Number.isFinite(py)) return d;
      const m = Math.max(.3, Number.isFinite(e.radius) ? e.radius : 1);
      if (px >= x0 - m && px <= x1 + m && py >= y0 - m && py <= y1 + m) return d;
    }
    for (let i = list.length - 1; i >= 0; i--) { const d = unitDir(list[i]?.dir); if (d) return d; }
    return defaultDir(S);
  }
  // Openings of a wall: polygons in the surface's local (u, y) frame (u metres along canonical
  // a -> b, y vertical). frontPolygon is the entry outline; backPolygon the exit outline shifted
  // along the incident direction projection through the real thickness. Slab holes use world flat
  // (x, z) coordinates and frontPolygon = backPolygon = polygon.
  function openingsFromGrid(S, g, prev = [], events = []) {
    if (!g) return [];
    const out = [], comps = componentsOf(g);
    const prevGen = (prev || []).filter(o => o && o.polygon &&
      (String(o.id || '').startsWith('o:' + S.id + ':') || String(o.id || '').startsWith('h:' + S.id + ':')))
      .map(o => { const pts = polygonPoints(o.polygon); return { id: o.id, pts, c: polyCentroid(pts) }; });
    for (const cells of comps) {
      let anyGone = false, minI = g.nc, maxI = -1, minJ = g.nr, maxJ = -1;
      for (const c of cells) {
        const i = c % g.nc, j = (c - i) / g.nc;
        if (g.gone[c] >= 2) anyGone = true;
        minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j);
      }
      const spanU = (maxI - minI + 1) * g.du, spanY = (maxJ - minJ + 1) * g.dy;
      for (const poly of componentLoops(S, g, cells)) {
        const c = polyCentroid(poly);
        let id = null;
        for (const p of prevGen) {
          if ((p.pts.length >= 3 && pointInPoly(c[0], c[1], p.pts)) || pointInPoly(p.c[0], p.c[1], poly)) { id = p.id; break; }
        }
        const dir = openingDir(S, events, poly);
        const fb = frontBack(S, poly, dir);
        if (S._isSlab) {
          id ||= `h:${S.id}:${qcm(poly[0][0])},${qcm(poly[0][1])},${poly.length}`;
          out.push({ id, surfaceId: S.id, slabId: S.id, polygon: poly, frontPolygon: fb.frontPolygon, backPolygon: fb.backPolygon, dir, through: true });
        } else {
          id ||= `o:${S.id}:${qcm(poly[0][0])},${qcm(poly[0][1])},${poly.length}`;
          out.push({ id, surfaceId: S.id, polygon: poly, frontPolygon: fb.frontPolygon, backPolygon: fb.backPolygon, dir, through: anyGone && spanU > .25 && spanY > .25 });
        }
      }
    }
    return out;
  }

  // ---- journal
  function hideTriangle(recordId, mesh, t) {
    const g = mesh.geometry;
    if (!g) return false;
    const key = meshKey(mesh) + ':' + t;
    let entry = journal.get(key);
    if (entry && entry.geometry !== g) {
      journal.delete(key);
      const set = meshJournal.get(mesh); if (set) set.delete(entry);
      entry = null;
    }
    if (entry) {
      entry.owners.add(recordId);
      updateFaceRange(recordId, mesh, t);
      return false;
    }
    const indexed = !!g.index;
    let original;
    if (indexed) {
      const I = g.index.array, a = I[t], b = I[t + 1], c = I[t + 2];
      original = [a, b, c];
      I[t] = I[t + 1] = I[t + 2] = a;
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3);
      g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position;
      if (!P) return false;
      const xa = P.getX(t), ya = P.getY(t), za = P.getZ(t);
      original = [t, P.getX(t + 1), P.getY(t + 1), P.getZ(t + 1), P.getX(t + 2), P.getY(t + 2), P.getZ(t + 2)];
      P.setXYZ(t + 1, xa, ya, za); P.setXYZ(t + 2, xa, ya, za); P.needsUpdate = true;
    }
    entry = { key, mesh, geometry: g, t, indexed, original, owners: new Set([recordId]) };
    journal.set(key, entry);
    let set = meshJournal.get(mesh);
    if (!set) meshJournal.set(mesh, set = new Set());
    set.add(entry);
    updateFaceRange(recordId, mesh, t);
    return true;
  }
  function updateFaceRange(recordId, mesh, t) {
    const S = lookup(recordId); if (!S) return;
    const faces = S.faces.filter(f => f.mesh === mesh);
    if (!faces.length) return;
    const start = t, end = t + 3;
    // Update only the face whose triangle interval owns this triangle (shared walls keep separate intervals).
    let target = faces.find(f => f.count > 0 && start >= f.first && end <= f.first + f.count + 2);
    if (!target) target = faces.find(f => !f.count) || faces.reduce((a, b) => {
      const da = a.count ? Math.min(Math.abs(start - a.first), Math.abs(end - (a.first + a.count))) : 0;
      const db = b.count ? Math.min(Math.abs(start - b.first), Math.abs(end - (b.first + b.count))) : 0;
      return db < da ? b : a;
    });
    if (!target.count) { target.first = start; target.count = 3; }
    else { const oldEnd = target.first + target.count; target.first = Math.min(target.first, start); target.count = Math.max(oldEnd, end) - target.first; }
  }
  function restoreTriangle(entry) {
    const g = entry.geometry;
    if (entry.indexed) {
      const I = g.index?.array; if (!I) return;
      I[entry.t] = entry.original[0]; I[entry.t + 1] = entry.original[1]; I[entry.t + 2] = entry.original[2];
      if (g.index.addUpdateRange) g.index.addUpdateRange(entry.t, 3);
      g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position; if (!P) return;
      const o = entry.original;
      P.setXYZ(entry.t + 1, o[1], o[2], o[3]); P.setXYZ(entry.t + 2, o[4], o[5], o[6]); P.needsUpdate = true;
    }
  }
  function releaseOwner(recordId) {
    let changed = 0;
    for (const [key, entry] of [...journal]) {
      if (!entry.owners.has(recordId)) continue;
      entry.owners.delete(recordId);
      if (entry.owners.size === 0) {
        restoreTriangle(entry);
        journal.delete(key);
        const set = meshJournal.get(entry.mesh); if (set) { set.delete(entry); if (!set.size) meshJournal.delete(entry.mesh); }
        changed++;
      }
    }
    return changed;
  }
  function releaseMeshJournal(mesh) {
    const set = meshJournal.get(mesh); if (!set) return;
    for (const entry of [...set]) { restoreTriangle(entry); journal.delete(entry.key); }
    meshJournal.delete(mesh);
  }

  // ---- fallback cutting of registered faces when no geometry module (B) is loaded
  function worldPoint(mesh, P, mw, i) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (mw) {
      const e = mw, X = e[0] * x + e[4] * y + e[8] * z + e[12];
      const Y = e[1] * x + e[5] * y + e[9] * z + e[13];
      const Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      return [X, Y, Z];
    }
    return [x + (mesh.position?.x || 0), y + (mesh.position?.y || 0), z + (mesh.position?.z || 0)];
  }
  function cutSlabFaces(S, d) {
    const openings = d.openings || [];
    if (!openings.length) return;
    for (const f of S.faces) {
      const mesh = f.mesh; if (!mesh?.geometry) continue;
      const g = mesh.geometry, P = g.attributes.position; if (!P) continue;
      const I = g.index?.array, count = g.index ? g.index.count : P.count;
      mesh.updateWorldMatrix?.(true, false); const mw = mesh.matrixWorld?.elements;
      for (let t = 0; t + 2 < count; t += 3) {
        const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
        const p0 = worldPoint(mesh, P, mw, a), p1 = worldPoint(mesh, P, mw, b), p2 = worldPoint(mesh, P, mw, c);
        const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3, cz = (p0[2] + p1[2] + p2[2]) / 3;
        if (cy < S.y0 - .3 || cy > S.y1 + .3) continue;
        if (!inPolygonAny(cx, cz, S.polygon)) continue;
        let inside = false;
        for (const o of openings) if (pointInPoly(cx, cz, o.polygon)) { inside = true; break; }
        if (inside) hideTriangle(S.id, mesh, t);
      }
      addSharedTriangles(S, mesh, f, mw, openings, true);
    }
  }
  function addSharedTriangles(S, mesh, f, mw, openings, slab) {
    const set = meshJournal.get(mesh); if (!set) return;
    const g2 = mesh.geometry, P2 = g2.attributes?.position, I2 = g2.index?.array;
    if (!P2) return;
    const faceW = f.offset || 0, tolW = Math.max(.3, S.thickness * .8);
    for (const entry of [...set]) {
      if (entry.owners.has(S.id)) continue;
      const ta = entry.indexed ? I2[entry.t] : entry.t;
      const tb = entry.indexed ? I2[entry.t + 1] : entry.t + 1;
      const tc = entry.indexed ? I2[entry.t + 2] : entry.t + 2;
      const va = worldPoint(mesh, P2, mw, ta);
      const vb = entry.indexed ? worldPoint(mesh, P2, mw, tb) : [entry.original[1] + (mesh.position?.x || 0), entry.original[2] + (mesh.position?.y || 0), entry.original[3] + (mesh.position?.z || 0)];
      const vc = entry.indexed ? worldPoint(mesh, P2, mw, tc) : [entry.original[4] + (mesh.position?.x || 0), entry.original[5] + (mesh.position?.y || 0), entry.original[6] + (mesh.position?.z || 0)];
      const mx = (va[0] + vb[0] + vc[0]) / 3, my = (va[1] + vb[1] + vc[1]) / 3, mz = (va[2] + vb[2] + vc[2]) / 3;
      if (slab) {
        if (my < S.y0 - .3 || my > S.y1 + .3 || !inPolygonAny(mx, mz, S.polygon)) continue;
        if (openings.some(o => pointInPoly(mx, mz, o.polygon))) hideTriangle(S.id, mesh, entry.t);
      } else {
        const uu = uOf(S, mx, mz), ww = wOf(S, mx, mz);
        if (uu < -.25 || uu > S._len + .25 || my < S.y0 - .25 || my > S.y1 + .25 || Math.abs(ww - faceW) > tolW) continue;
        if (openings.some(o => pointInPoly(uu, my, o.polygon))) hideTriangle(S.id, mesh, entry.t);
      }
    }
  }
  function cutFaces(S, d) {
    if (store.geometry) return;
    if (S._isSlab) { cutSlabFaces(S, d); return; }
    const openings = d.openings || [];
    if (!openings.length) return;
    for (const f of S.faces) {
      const mesh = f.mesh; if (!mesh?.geometry) continue;
      const g = mesh.geometry, P = g.attributes.position; if (!P) continue;
      const I = g.index?.array, count = g.index ? g.index.count : P.count;
      mesh.updateWorldMatrix?.(true, false); const mw = mesh.matrixWorld?.elements;
      const faceW = f.offset || 0, tolW = Math.max(.3, S.thickness * .8);
      for (let t = 0; t + 2 < count; t += 3) {
        const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
        const p0 = worldPoint(mesh, P, mw, a), p1 = worldPoint(mesh, P, mw, b), p2 = worldPoint(mesh, P, mw, c);
        const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3, cz = (p0[2] + p1[2] + p2[2]) / 3;
        const u = uOf(S, cx, cz), w = wOf(S, cx, cz);
        if (u < -.25 || u > S._len + .25 || cy < S.y0 - .25 || cy > S.y1 + .25) continue;
        if (Math.abs(w - faceW) > tolW) continue;
        let inside = false;
        for (const o of openings) if (pointInPoly(u, cy, o.polygon)) { inside = true; break; }
        if (inside) hideTriangle(S.id, mesh, t);
      }
      addSharedTriangles(S, mesh, f, mw, openings, false);
    }
  }

  // ---- shared walls and logical splitting
  function ownerPoints(S) {
    const out = [];
    for (const o of S.owners || []) { const p = ownerPoint(o); if (p) out.push({ owner: o, point: p }); }
    return out;
  }
  function ownerCentroid(owners) {
    let sx = 0, sz = 0, n = 0;
    for (const o of owners) { const p = ownerPoint(o); if (p) { sx += p[0]; sz += p[1]; n++; } }
    return n ? [sx / n, sz / n] : null;
  }
  // building ids are hashes ("b..."), so recover the owner centroid from the record's own footprint reference
  function sideCentroid(U, owners) {
    const direct = ownerCentroid(owners);
    if (direct) return direct;
    const ring = U?.buildingRef?.p?.[0];
    if (Array.isArray(ring) && ring.length) {
      let sx = 0, sz = 0;
      for (const p of ring) { sx += p[0]; sz += p[1]; }
      return [sx / ring.length, sz / ring.length];
    }
    return null;
  }
  function relation(S, T) {
    if (S._isSlab || T._isSlab) return null;
    if (Math.abs(S.y0 - T.y0) > .45) return null;
    if (Math.abs(S.nx * T.nx + S.nz * T.nz) < .985) return null;
    const off = (T._ox - S._ox) * S.nx + (T._oz - S._oz) * S.nz;
    if (Math.abs(off) > .65) return null;
    const u1 = uOf(S, T._ox, T._oz), u2 = uOf(S, px(T, T._len), pz(T, T._len));
    const lo = Math.min(u1, u2), hi = Math.max(u1, u2);
    if (Math.min(S._len, hi) - Math.max(0, lo) < .02) return null;
    if (!oppositeSides(S, T, off)) return null;
    return { off, overlap: Math.min(S._len, hi) - Math.max(0, lo) };
  }
  function oppositeSides(S, T, off = 0) {
    const dot = S.nx * T.nx + S.nz * T.nz;
    if (S.owners.some(o => T.owners.includes(o))) return dot < -.5;
    // Parallel party-wall copies at a real offset (25/55 cm) are separate surfaces with projected
    // openings, not one line to split; only collinear overlaps share the same logical record.
    const near = Math.abs(off) <= .03;
    const pa = near ? sideCentroid(S, S.owners.filter(o => !T.owners.includes(o))) : ownerCentroid(S.owners.filter(o => !T.owners.includes(o)));
    const pb = near ? sideCentroid(T, T.owners.filter(o => !S.owners.includes(o))) : ownerCentroid(T.owners.filter(o => !S.owners.includes(o)));
    if (pa && pb) {
      const sa = (pa[0] - S._ox) * S.nx + (pa[1] - S._oz) * S.nz;
      const sb = (pb[0] - S._ox) * S.nx + (pb[1] - S._oz) * S.nz;
      if (Math.abs(sa) > .02 && Math.abs(sb) > .02 && sa * sb < 0) return true;
      const ta = (pa[0] - T._ox) * T.nx + (pa[1] - T._oz) * T.nz;
      const tb = (pb[0] - T._ox) * T.nx + (pb[1] - T._oz) * T.nz;
      if (Math.abs(ta) > .02 && Math.abs(tb) > .02 && ta * tb < 0) return true;
      return false;
    }
    return dot < -.5;
  }
  function mergeList(into, items) { for (const o of items) if (o != null && !into.includes(o)) into.push(o); }
  function addFacePersistent(S, f) {
    // Same surface line on the same mesh can carry more than one real face interval (e.g. A east and B west
    // sides of a party wall batched in one quadrant mesh). Only collapse exact duplicates or mesh-less refs.
    const existing = S.faces.find(e => {
      // faceKey(e) === faceKey(f), field by field: a string for every face compared was garbage to collect
      if (e.role !== f.role || (e.offset !== f.offset && !(Number.isNaN(e.offset) && Number.isNaN(f.offset)))) return false;
      if (!e.material !== !f.material || (e.material && (e.material.uuid || 'mat') !== (f.material.uuid || 'mat'))) return false;
      if (!e.mesh || !f.mesh) return e.mesh === null || f.mesh === null;
      if (e.mesh !== f.mesh) return false;
      // An unresolved re-registration (no triangle range yet) coalesces with its recorded face; two real
      // non-overlapping intervals on the same mesh (party wall both sides) stay separate faces.
      if (!e.count || !f.count) return true;
      return e.first === f.first && e.count === f.count;
    });
    if (existing) {
      if (existing.mesh === null && f.mesh) { existing.mesh = f.mesh; existing.first = f.first; existing.count = f.count; }
      else if (!existing.count && f.count) { existing.first = f.first; existing.count = f.count; }
      return existing;
    }
    S.faces.push(f); return f;
  }
  function mergeInto(S, input) {
    mergeList(S.owners, input.owners || []);
    if (input.kind !== undefined && input.kind !== null && S.kind == null) S.kind = input.kind;
    S.y0 = q(Math.min(S.y0, input.y0)); S.y1 = q(Math.max(S.y1, input.y1));
    if (S._isSlab) S.thickness = q(Math.max(.02, S.y1 - S.y0));
    for (const at of input.attachments || []) if (!S.attachments.includes(at)) S.attachments.push(at);
    let newMesh = false;
    for (const f of input.faces || []) { const before = f.mesh; const nf = addFacePersistent(S, normFace(f)); if (before && nf.mesh === before) { attachFace(S, nf); newMesh = true; } }
    if (!S._isSlab) S.thickness = measureThickness(S.faces);
    if (input.grid && !S.grid) S.grid = input.grid;
    if (input.applyDamage && !S.applyDamage) S.applyDamage = input.applyDamage;
    if (!S.buildingRef && input.buildingRef) S.buildingRef = input.buildingRef;
    if (!S.building && input.building) S.building = input.building;
    if (input.legacyBreach) S.legacyBreach = true;
    if (newMesh) {
      bumpEpoch(S.id);
      if ((revisions.get(S.id) || 0) > 0) {
        if (stagedMeta.has(S.id)) scheduleStagedPublish(S.id, stagedMeta.get(S.id).seq);
        else scheduleManualRebuild(S.id);
      }
    }
    return S;
  }
  function createRecord(S) {
    const map = S._isSlab ? slabs : surfaces;
    map.set(S.id, S); addToIndex(S);
    revisions.set(S.id, revisions.get(S.id) || 0);
    for (const f of S.faces) attachFace(S, f);
    return S;
  }

  function splitCluster(newS, related) {
    const frame = related[0] || newS;
    const spans = [newS, ...related].map(U => {
      const a = [U._ox, U._oz], b = [px(U, U._len), pz(U, U._len)];
      const u1 = uOf(frame, a[0], a[1]), u2 = uOf(frame, b[0], b[1]);
      return { U, lo: Math.min(u1, u2), hi: Math.max(u1, u2) };
    });
    const points = [];
    for (const s of spans) { points.push(qcm(s.lo), qcm(s.hi)); }
    points.sort((a, b) => a - b);
    const breaks = [];
    for (const p of points) if (!breaks.length || p - breaks[breaks.length - 1] > .5) breaks.push(p);
    const groups = [];
    for (let i = 0; i + 1 < breaks.length; i++) {
      const lo = breaks[i] / 100, hi = breaks[i + 1] / 100, mid = (lo + hi) / 2;
      if (hi - lo < .005) continue;
      const active = spans.filter(s => s.lo <= mid + 1e-6 && s.hi >= mid - 1e-6).map(s => s.U);
      if (!active.length) continue;
      const sig = active.map(U => U.id).sort().join('|');
      const last = groups[groups.length - 1];
      if (last && last.sig === sig && Math.abs(last.hi - lo) < .011) { last.hi = hi; last.active = active; }
      else groups.push({ lo, hi, active, sig });
    }
    const olds = [...new Set(groups.flatMap(g => g.active))].filter(U => U !== newS || surfaces.has(U.id));
    const oldData = olds.map(U => ({ U, damage: damages.get(U.id), rev: revisions.get(U.id) || 0 }));
    for (const U of olds) {
      if (surfaces.get(U.id) === U) { removeFromIndex(U); surfaces.delete(U.id); damages.delete(U.id); revisions.delete(U.id); damagedIds.delete(U.id); meshEpochs.delete(U.id); }
      for (const f of U.faces) {
        if (!f.mesh) continue; const map = meshRefs.get(f.mesh); if (!map) continue;
        map.delete(U.id); if (!map.size) meshRefs.delete(f.mesh);
      }
    }
    const created = [];
    for (const g of groups) {
      const active = g.active, owners = [];
      let y0 = Infinity, y1 = -Infinity, kind = active[0].kind, role = active.length > 1 ? 'shared' : active[0].role || 'wall';
      let applyDamage = null, grid = null, minPower = Infinity;
      for (const U of active) {
        mergeList(owners, U.owners); y0 = Math.min(y0, U.y0); y1 = Math.max(y1, U.y1);
        if (U.kind != null) kind = U.kind;
        if (!applyDamage && U.applyDamage) applyDamage = U.applyDamage;
        if (!grid && U.grid) grid = U.grid;
        minPower = Math.min(minPower, U.minPower ?? 0);
      }
      const A = [px(frame, g.lo), pz(frame, g.lo)], B = [px(frame, g.hi), pz(frame, g.hi)];
      const id = surfaceId(A, B, y0, role);
      const line = canonicalLine(A, B);
      const bRef = (active.find(U => U.buildingRef) || newS).buildingRef || null;
      const S = {
        id, owners, kind, a: line.A, b: line.B, nx: line.nx, nz: line.nz,
        thickness: FALLBACK_THICK, y0: q(y0), y1: q(y1), faces: [], attachments: [], role,
        minPower: minPower === Infinity ? 0 : minPower, grid, applyDamage,
        building: active.find(U => typeof U.building === 'string')?.building ?? newS.building ?? owners[0] ?? null,
        buildingRef: bRef, legacyBreach: active.some(U => U.legacyBreach) || !!newS.legacyBreach,
        _tx: line.tx, _tz: line.tz, _len: line.len, _ox: line.A[0], _oz: line.A[1],
      };
      const attachments = [];
      for (const U of active) {
        for (const at of U.attachments) if (!attachments.includes(at)) attachments.push(at);
        for (const f of U.faces) addFacePersistent(S, normFace(f));
      }
      S.attachments = attachments;
      // A segment can take the name of a surface that was not part of this cluster: it is absorbed, never written over,
      // or the walls drawn on it would belong to nothing and no hole would ever be cut in them.
      const prev = surfaces.get(id);
      if (prev) {
        removeFromIndex(prev);
        for (const f of prev.faces) {
          if (f.mesh) meshRefs.get(f.mesh)?.delete(id);
          addFacePersistent(S, f);
        }
        mergeList(S.owners, prev.owners); mergeList(S.attachments, prev.attachments);
        S.y0 = q(Math.min(S.y0, prev.y0)); S.y1 = q(Math.max(S.y1, prev.y1));
      }
      S.thickness = measureThickness(S.faces);
      surfaces.set(id, S); addToIndex(S); meshEpochs.delete(id);
      if (!prev) revisions.set(id, 0); else bumpEpoch(id);
      for (const f of S.faces) attachFace(S, f);
      created.push(S);
    }
    // Damage of an old record that is split over several new segments must be copied (transformed and
    // clipped) to every overlapping segment, never dumped on just the nearest one.
    const clipU = (poly, lo, hi) => {
      let out = poly;
      for (const [lim, sgn] of [[lo, 1], [hi, -1]]) {
        const inp = out; out = [];
        if (!inp.length) break;
        for (let i = 0; i < inp.length; i++) {
          const a = inp[i], b = inp[(i + 1) % inp.length];
          const da = (a[0] - lim) * sgn, db = (b[0] - lim) * sgn;
          if (da >= 0) out.push(a);
          if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        }
      }
      return out;
    };
    for (const od of oldData) {
      const d = od.damage, oldU = od.U;
      if (!d || ((!(d.total > 0 || d.hits > 0)) && !(d.openings?.length) && !(d.events?.length) && !d.grid)) continue;
      const fa = uOf(frame, oldU._ox, oldU._oz), fb = uOf(frame, oldU._ox + oldU._tx * oldU._len, oldU._oz + oldU._tz * oldU._len);
      const ulo = Math.min(fa, fb), uhi = Math.max(fa, fb);
      const targets = [];
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i], ov = Math.min(g.hi, uhi) - Math.max(g.lo, ulo);
        if (ov > .004) targets.push({ S: created[i], g, ov });
      }
      if (!targets.length) {
        const mid = (ulo + uhi) / 2; let bi = 0, bd = Infinity;
        for (let i = 0; i < groups.length; i++) { const c = (groups[i].lo + groups[i].hi) / 2, dd = Math.abs(mid - c); if (dd < bd) { bd = dd; bi = i; } }
        if (created[bi]) targets.push({ S: created[bi], g: groups[bi], ov: 0 });
      }
      const transformU = (S, u) => {
        const wx = oldU._ox + oldU._tx * u, wz = oldU._oz + oldU._tz * u;
        return (wx - S._ox) * S._tx + (wz - S._oz) * S._tz;
      };
      for (const { S, g } of targets) {
        const td = ensureDamage(S);
        td.total += d.total || 0; td.raw += d.raw || 0; td.hits += d.hits || 0;
        for (const ev of d.events || []) {
          const c = { ...ev };
          if (!S._isSlab) {
            if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) c.u = (ev.x - S._ox) * S._tx + (ev.z - S._oz) * S._tz;
            else if (Number.isFinite(ev.u)) c.u = transformU(S, ev.u);
          }
          td.events.push(c);
        }
        if (d.grid) {
          if (!td.grid) td.grid = surfaceGrid(S);
          const og = d.grid, ng = td.grid;
          for (let j = 0; j < og.nr; j++) for (let i = 0; i < og.nc; i++) {
            const k = j * og.nc + i;
            if (!(og.gone[k] || og.glass?.[k] || og.dmg?.[k] > 0)) continue;
            const u = (i + .5) * og.du, y = og.Y0 + (j + .5) * og.dy;
            const wx = oldU._ox + oldU._tx * u, wz = oldU._oz + oldU._tz * u;
            const nu = (wx - S._ox) * S._tx + (wz - S._oz) * S._tz, ny = y;
            if (nu < 0 || nu > S._len || ny < S.y0 || ny > S.y1) continue;
            const ni = clamp(Math.floor(nu / ng.du), 0, ng.nc - 1), nj = clamp(Math.floor((ny - ng.Y0) / ng.dy), 0, ng.nr - 1);
            const nk = nj * ng.nc + ni;
            ng.dmg[nk] = Math.max(ng.dmg[nk], og.dmg[k]); ng.gone[nk] = Math.max(ng.gone[nk], og.gone[k]);
            if (ng.glass && og.glass) ng.glass[nk] = Math.max(ng.glass[nk], og.glass[k]);
          }
        }
        const shifted = [];
        for (const o of d.openings || []) {
          if (!o || !o.polygon) continue;
          const id = String(o.id || '');
          if (id.startsWith('o:' + oldU.id + ':') || id.startsWith('h:' + oldU.id + ':')) continue; // regenerated from grid
          const mapPoly = poly => {
            const pts = polygonPoints(poly).map(([u, y]) => [transformU(S, u), y]);
            const out = clipU(pts, 0, S._len);
            return out.length >= 3 && Math.abs(out.reduce((a, p, i) => { const q = out[(i + 1) % out.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) > 1e-5 ? out : null;
          };
          const poly = mapPoly(o.polygon); if (!poly) continue;
          const copy = { ...o, id: o.id, surfaceId: S.id, polygon: poly };
          if (o.frontPolygon) copy.frontPolygon = mapPoly(o.frontPolygon) || poly;
          if (o.backPolygon) copy.backPolygon = mapPoly(o.backPolygon) || poly;
          if (o.slabId) copy.slabId = S.id;
          if (o.dir) copy.dir = { ...o.dir };
          shifted.push(copy);
        }
        let ops = td.grid ? openingsFromGrid(S, td.grid, [...(d.openings || []), ...shifted], td.events) : [];
        for (const c of shifted) if (!ops.some(o => o && o.id === c.id)) ops.push(c);
        td.openings = ops;
        td.lost = [...new Set([...(td.lost || []), ...(d.lost || [])])];
        td.revision = revisions.get(S.id) || 0;
        if (td.total > 0 || td.openings.length) revisions.set(S.id, (revisions.get(S.id) || 0) + 1);
        if (od.rev > (revisions.get(S.id) || 0)) revisions.set(S.id, od.rev);
        // the old record id disappears: remap the attachments that were marked lost on it
        if (td.lost.length) for (const at of S.attachments || []) if (td.lost.includes(at)) at.lost = true;
      }
    }
    // one transactional hand-over from the old logical records to the new segments for geometry + journal
    const geom = store.geometry;
    let migrated = 0;
    if (olds.length && created.length) {
      try {
        if (typeof geom?.migrateSurfaces === 'function') migrated = geom.migrateSurfaces(olds, created);
        else migrated = -1;
      } catch (err) { migrated = -1; try { console.warn('breach-store split geometry:', err?.message || err); } catch {} }
    }
    for (const S of created) {
      const d = ensureDamage(S);
      if (d.total > 0 || d.openings.length) {
        cutFaces(S, d);
        if (geom && migrated <= 0 && typeof geom.rebuild === 'function') scheduleManualRebuild(S.id);
      }
    }
    const mu = uOf(frame, newS._ox + newS._tx * newS._len / 2, newS._oz + newS._tz * newS._len / 2);
    let result = null, bestD = Infinity;
    for (let i = 0; i < groups.length; i++) {
      const c = (groups[i].lo + groups[i].hi) / 2, dd = Math.abs(mu - c);
      if (mu >= groups[i].lo - .02 && mu <= groups[i].hi + .02 && (!result || dd < bestD)) { result = created[i]; bestD = dd; }
    }
    return result || created[0] || null;
  }

  // ---- register / unregister
  let visit = 0;
  store.register = function (input) {
    if (!input) return null;
    const slab = isSlabInput(input);
    const S = slab ? normSlab(input) : normSurface(input);
    const map = slab ? slabs : surfaces;
    const existing = map.get(S.id);
    if (existing) return mergeInto(existing, S);
    if (slab) return createRecord(S);
    // the neighbours in the cells around, each taken once (a mark on the record: no set of ids built for every wall)
    const related = [], mark = ++visit;
    const mx = S._ox + S._tx * S._len / 2, mz = S._oz + S._tz * S._len / 2, r = S._len / 2 + 1;
    for (let i = Math.floor((mx - r) / CELL); i <= Math.floor((mx + r) / CELL); i++)
      for (let j = Math.floor((mz - r) / CELL); j <= Math.floor((mz + r) / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (set) for (const id of set) { const T = surfaces.get(id); if (!T || T._visit === mark || id === S.id) continue; T._visit = mark; if (relation(S, T)) related.push(T); }
      }
    if (!related.length) return createRecord(S);
    return splitCluster(S, related);
  };

  store.unregister = function (meshOrId) {
    if (!meshOrId) return false;
    if (typeof meshOrId === 'string') {
      const S = lookup(meshOrId); if (!S) return false;
      let changed = false;
      for (const f of S.faces) if (f.mesh) {
        const map = meshRefs.get(f.mesh); if (map) { map.delete(S.id); if (!map.size) meshRefs.delete(f.mesh); }
        f.mesh = null; changed = true;
      }
      if (changed) bumpEpoch(S.id);
      return true;
    }
    releaseMeshJournal(meshOrId);
    detachMeshFaces(meshOrId);
    return true;
  };

  // ---- queries
  store.get = id => lookup(typeof id === 'object' ? id?.id : id);
  store.damage = id => {
    const sid = typeof id === 'object' ? id?.id : id;
    const d = damages.get(sid);
    if (d) return d;
    const S = lookup(sid);
    return S ? ensureDamage(S) : null;
  };
  store.all = () => allRecords();
  // ---- what is open air on a wall's line (porticoes; lib/breach-fronts.js adds those of the hand-made fronts)
  const voids = new Map();
  store.addVoid = (key, fn) => { voids.set(key, fn); };
  store.airAt = (S, u, y) => {
    if (!S || S._isSlab || S.kind === 3) return false;
    const x = S._ox + S._tx * u, z = S._oz + S._tz * u;
    if (porticoVoid(S.buildingRef, x, z, y)) return true;
    for (const fn of voids.values()) if (fn(x, z, y)) return true;
    return false;
  };
  function clearAir(S, g) {
    if (!g?.dmg || S._isSlab) return;
    const lo = g.lo || 0;
    for (let j = 0; j < g.nr; j++) for (let i = 0; i < g.nc; i++) {
      const k = j * g.nc + i;
      if ((g.dmg[k] > 0 || g.gone[k]) && store.airAt(S, lo + (i + .5) * g.du, g.Y0 + (j + .5) * g.dy)) { g.dmg[k] = 0; g.gone[k] = 0; if (g.glass) g.glass[k] = 0; }
    }
  }
  store.openings = id => damages.get(typeof id === 'object' ? id?.id : id)?.openings || [];
  // Auxiliary openings (projected copies on shared walls, doors of spatial plans) and direct slab holes from C.
  // They live in the same per-record openings list the hit-test and geometry rebuild read, so nothing has two truths.
  function ensureFrontBack(S, opening, dir) {
    const pts = polygonPoints(opening.polygon);
    if (pts.length < 3) return opening;
    if (!Array.isArray(opening.frontPolygon) || !Array.isArray(opening.backPolygon)) {
      const fb = frontBack(S, pts, unitDir(opening.dir) || unitDir(dir) || defaultDir(S));
      if (!opening.frontPolygon) opening.frontPolygon = fb.frontPolygon;
      if (!opening.backPolygon) opening.backPolygon = fb.backPolygon;
    }
    return opening;
  }
  store.addOpening = function (opening) {
    if (!opening || !opening.surfaceId) return false;
    const S = finishAt(opening.surfaceId); if (!S) return false;
    const d = ensureDamage(S);
    if (opening.id && d.openings.some(o => o && o.id === opening.id)) return false;
    ensureFrontBack(S, opening, null);
    d.openings.push(opening);
    d.openings = withCrumbs(S, d.openings);
    noteDamage(S.id);
    if (S.faces?.some(f => f.mesh) && store.geometry?.rebuild) scheduleManualRebuild(S.id);
    return true;
  };
  store.addSlabHole = function (slabId, polygon, opening) {
    const S = finishAt(typeof slabId === 'object' ? slabId?.id : slabId);
    if (!S || !S._isSlab || !polygon?.length) return false;
    const d = ensureDamage(S);
    if (!Array.isArray(S.holes)) S.holes = [];
    if (!S.holes.includes(polygon)) S.holes.push(polygon);
    d.generatedHoles ||= [];
    if (!d.generatedHoles.includes(polygon)) d.generatedHoles.push(polygon);
    const op = opening || { id: `manual:${S.id}:${qcm(polygon[0][0])},${qcm(polygon[0][1])}`, surfaceId: S.id, slabId: S.id, polygon, through: true };
    if (op.id && d.openings.some(o => o && o.id === op.id)) return false;
    ensureFrontBack(S, op, null);
    d.openings.push(op);
    noteDamage(S.id);
    if (store.geometry?.rebuild) scheduleManualRebuild(S.id);
    return true;
  };
  store.journalSize = () => journal.size;
  store.journalOwners = (mesh, t) => { const e = journal.get(meshKey(mesh) + ':' + t); return e ? [...e.owners] : []; };
  store.onRestore = fn => { if (typeof fn === 'function') restoreListeners.push(fn); return () => { const i = restoreListeners.indexOf(fn); if (i >= 0) restoreListeners.splice(i, 1); }; };
  // Change hook for connected systems (doors, supports, geometry): invoked after a revision is
  // actually published (synchronous commit or staged publish after mesh/collision sync) and after
  // restore, with { type: 'commit'|'restore', ids, results }. Returns an unsubscribe function.
  store.onChange = fn => {
    if (typeof fn !== 'function') return () => {};
    changeListeners.push(fn);
    return () => { const i = changeListeners.indexOf(fn); if (i >= 0) changeListeners.splice(i, 1); };
  };
  function notifyChange(type, ids, results) {
    if (!ids || !ids.length) return;
    const ev = { type, ids: [...ids], results: [...(results || [])] };
    for (const fn of [...changeListeners]) { try { fn(ev); } catch (err) { /* isolate listeners */ } }
  }
  store.dedupSize = () => dedup.size;
  store.emittedSize = () => emitted.size;
  store.contactSize = () => contactState.size;

  function gatherCells(x, z, radius) {
    const out = new Set();
    for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++)
      for (let j = Math.floor((z - radius) / CELL); j <= Math.floor((z + radius) / CELL); j++) {
        const set = spatial.get(cellKey(i, j));
        if (set) for (const id of set) out.add(id);
      }
    return out;
  }
  // Registrations spread over several frames (layers/buildings.js). Whoever looks at the walls around a point, or damages
  // them, finishes them first: it then finds the same records as if they had been registered all at once.
  // A job says what ground it covers ([minX, minZ, maxX, maxZ]); only those a question or a blow can touch are finished at
  // once, the others go on a slice at a time. A job that does not say is finished by anybody.
  const pending = new Map(); let stepping = false;
  const AROUND = 3;      // metres of slack for the thickness of walls and what hangs on them
  const touches = (a, b) => !a || !b || (a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]);
  const around = (x, z, r = 0) => Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(r) ? [x - r - AROUND, z - r - AROUND, x + r + AROUND, z + r + AROUND] : null;
  // A wall already damaged is cut again when its meshes are registered anew, once for every piece hung on it: up to 192
  // times for one wall of a redrawn cell, seconds in all. A job only notes which walls, and cuts each once at its end.
  const wanted = new Map(); let noting = null;
  store.later = (id, cut) => { if (!noting) return false; noting.set(id, cut); return true; };
  const step = it => { const was = noting; let m = wanted.get(it); if (!m) wanted.set(it, m = new Map()); noting = m; stepping = true;
    try { return it.next().done; } finally { stepping = false; noting = was; } };
  const cutOne = m => { const [id, cut] = m.entries().next().value; m.delete(id); try { cut(); } catch (err) { store.stats.failed++; console.warn('breach-store cut:', err?.message || err); } };
  const cutAll = it => { const m = wanted.get(it); wanted.delete(it); while (m?.size) cutOne(m); };
  store.spread = function* (it, box = null) {
    pending.set(it, box);
    try {
      while (pending.has(it) && !step(it)) yield;
      for (let m = wanted.get(it); pending.has(it) && m?.size;) { yield; if (m.size) cutOne(m); }      // one wall a frame
    } finally { pending.delete(it); cutAll(it); }
  };
  store.settle = function (area = null) {
    if (stepping || !pending.size) return;      // a registration looks around too: it sees what is there so far
    for (const [it, box] of pending) {
      if (!touches(box, area)) continue;
      pending.delete(it);
      try { while (!step(it)); } catch (err) { store.stats.failed++; console.warn('breach-store settle:', err?.message || err); }
      cutAll(it);
    }
  };
  // the surface a change is about, with the registrations around it finished; one not there yet may be in any of them
  function finishAt(id) {
    let S = lookup(id);
    if (!S) { store.settle(); return lookup(id); }
    const b = boundsOf(S); store.settle([b[0] - AROUND, b[1] - AROUND, b[2] + AROUND, b[3] + AROUND]); return S;
  }
  store.near = function (x, z, radius = 0) { store.settle(around(x, z, radius)); return store.peek(x, z, radius); };
  // near() without finishing anything: for lib/breach-geometry.js, in the middle of a registration or of a rebuild
  store.peek = function (x, z, radius = 0) {
    const out = [], seen = new Set();
    for (const id of gatherCells(x, z, radius)) {
      if (seen.has(id)) continue; seen.add(id);
      const S = lookup(id); if (!S || S.invalidated) continue;
      if (S._isSlab) { if (segDistance(x, z, S) <= radius + .001) out.push(S); }
      else if (segDistance(x, z, S) <= radius + S.thickness + .001) out.push(S);
    }
    return out;
  };
  store.nearSurfaces = (x, z, r) => store.near(x, z, r).filter(S => !S._isSlab);
  store.nearSlabs = (x, z, r) => store.near(x, z, r).filter(S => S._isSlab);
  store.nearBBox = function (minX, minZ, maxX, maxZ) {
    store.settle([minX - AROUND, minZ - AROUND, maxX + AROUND, maxZ + AROUND]);
    const out = [], seen = new Set();
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const set = spatial.get(cellKey(i, j)); if (!set) continue;
        for (const id of set) {
          if (seen.has(id)) continue; seen.add(id);
          const S = lookup(id); if (!S || S.invalidated) continue;
          const b = boundsOf(S);
          if (b[2] < minX || b[0] > maxX || b[3] < minZ || b[1] > maxZ) continue;
          if (S._isSlab) out.push(S);
          else if (segDistance((minX + maxX) / 2, (minZ + maxZ) / 2, S) < 1e9) {
            // bbox test for wall segment: accept if segment bbox overlaps query box
            const sx0 = Math.min(S.a[0], S.b[0]) - S.thickness, sx1 = Math.max(S.a[0], S.b[0]) + S.thickness;
            const sz0 = Math.min(S.a[1], S.b[1]) - S.thickness, sz1 = Math.max(S.a[1], S.b[1]) + S.thickness;
            if (!(sx1 < minX || sx0 > maxX || sz1 < minZ || sz0 > maxZ)) out.push(S);
          }
        }
      }
    return out;
  };

  // ---- invalidation (tower/column collapse): area no longer takes damage or rebuilds.
  // Only records belonging to the structure indicated (owner/building/id in extra) are touched; all queries hide
  // invalidated records. A restore/reactivate reason (e.g. D's 'tower-restore') reactivates the same structure.
  function hitsArea(S, x, z, r) { return segDistance(x, z, S) <= r + (S._isSlab ? 0 : S.thickness) + .001; }
  function ownerHasId(o, want) {
    return o === want || (o && typeof o === 'object' && (o.id === want || o.def?.id === want || o.building?.id === want)) || o === String(want);
  }
  function matchesStructure(S, area) {
    const wantId = area.id ?? area.structureId ?? area.towerId ?? area.buildingId ?? null;
    if (wantId != null) {
      const ok = (S.owners || []).some(o => ownerHasId(o, wantId)) || S.structureId === wantId;
      if (!ok) return false;
    }
    const explicitOwner = area.owner ?? area.building ?? null;
    let wantOwner = explicitOwner;
    if (!wantOwner && wantId == null && ctx?.geo?.inBuilding && Number.isFinite(area.x) && Number.isFinite(area.z)) {
      const b = ctx.geo.inBuilding(area.x, area.z);
      if (b) wantOwner = b;
    }
    if (wantOwner != null) {
      const ok = (S.owners || []).some(o => o === wantOwner || (wantOwner.id != null && ownerHasId(o, wantOwner.id)));
      if (!ok && (explicitOwner != null || (S.owners || []).length)) return false;
    }
    if (Array.isArray(area.box) && area.box.length >= 4) {
      const b = boundsOf(S), bx = area.box;
      if (b[2] < bx[0] || b[0] > bx[2] || b[3] < bx[1] || b[1] > bx[3]) return false;
    }
    return true;
  }
  function inInvalidationArea(S, area) {
    if (Number.isFinite(area.x) && Number.isFinite(area.z)) {
      const rad = Math.max(0, area.r ?? area.radius ?? 1);
      return hitsArea(S, area.x, area.z, rad);
    }
    return true;
  }
  // The records an area can touch, from the cells around it; all of them for an area with no point. A wall is in the cells
  // of its line widened by its thickness when it was added, and may have grown thicker since: 4 m cover that.
  function areaRecords(area) {
    const x = area.x, z = area.z, r = Math.max(0, area.r ?? area.radius ?? 1) + 4;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !(r < 400)) return allRecords();
    const out = [];
    for (const id of gatherCells(x, z, r)) { const S = lookup(id); if (S) out.push(S); }
    return out;
  }
  store.reactivate = function (arg, z, r, reason) {
    const ids = [];
    const clear = S => {
      if (!S || !S.invalidated) return;
      S.invalidated = false; delete S.invalidReason; delete S.invalidatedAt;
      ids.push(S.id);
    };
    if (typeof arg === 'string' || typeof arg === 'number') clear(lookup(arg));
    else if (Array.isArray(arg) && (typeof arg[0] === 'string' || typeof arg[0] === 'number')) {
      for (const id of arg) clear(lookup(id));
    } else {
      const area = isObj(arg) ? arg : { x: arg, z, r: r ?? 1, reason: reason ?? 'restore' };
      for (const S of areaRecords(area)) {
        if (!matchesStructure(S, area) || !inInvalidationArea(S, area)) continue;
        clear(S);
      }
    }
    store.stats.reactivated = (store.stats.reactivated || 0) + ids.length;
    return ids;
  };
  store.revalidate = store.reactivate;
  store.reactivateArea = store.reactivate;
  store.invalidate = function (arg, z, r, reason) {
    let area;
    if (isObj(arg)) area = arg;
    else area = { x: arg, z, r: r ?? 1, reason: reason ?? 'collapse' };
    const x = area.x ?? 0, az = area.z ?? 0, rad = Math.max(0, area.r ?? area.radius ?? 1);
    const why = area.reason || area.action || 'collapse';
    store.settle(Number.isFinite(area.x) && Number.isFinite(area.z) && area.id == null && !area.box ? around(x, az, rad) : null);
    // D's towers call invalidateDamageArea(..., 'tower-restore', { id, box }) on restore: reactivate, don't re-invalidate
    const isRestore = area.restore === true || area.reactivate === true || area.revalidate === true || area.active === true ||
      (area.action === 'restore' || area.action === 'reactivate' || area.action === 'revalidate') ||
      /restore|reactiv|revalid|mend/i.test(String(why));
    if (isRestore) return store.reactivate({ ...area, reason: why });
    const ids = [];
    for (const S of areaRecords(area)) {
      if (!matchesStructure(S, area) || !inInvalidationArea(S, area)) continue;
      discardStageRecord(S.id);
      const st = rebuildState.get(S.id);
      if (st) { closeRebuildState(st, true); rebuildState.delete(S.id); }
      rebuilds.cancel(S.id);
      S.invalidated = true; S.invalidReason = why; S.invalidatedAt = area.at ?? nowSec();
      ids.push(S.id);
    }
    store.stats.invalidated += ids.length;
    return ids;
  };
  store.invalidateArea = store.invalidate;
  store.invalidateSurfaces = store.invalidate;

  // ---- hits and damage computation
  function normalizeHit(S, event) {
    const raw = event.hit || {};
    let x = raw.x, y = raw.y, z = raw.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) { x = undefined; z = undefined; }
    if (!Number.isFinite(y)) y = Number.isFinite(event.up) ? S.y0 + event.up : (S.y0 + S.y1) / 2;
    let t;
    if (S._isSlab) {
      if (x === undefined) { const [mx, mz] = midOf(S); x = mx; z = mz; }
      const dx = x - S._bbox[0], dz = z - S._bbox[1];
      t = clamp(Math.hypot(dx, dz) / Math.max(.01, Math.hypot(S._wx, S._wz)), 0, 1);
    } else if (x !== undefined) {
      t = clamp(uOf(S, x, z) / S._len, 0, 1);
    } else if (Number.isFinite(raw.t)) {
      t = clamp(raw.t, 0, 1); x = px(S, t * S._len); z = pz(S, t * S._len);
    } else {
      t = .5; x = px(S, t * S._len); z = pz(S, t * S._len);
    }
    let nx = raw.nx, ny = raw.ny, nz = raw.nz;
    if (S._isSlab) { if (!Number.isFinite(ny)) ny = 1; if (!Number.isFinite(nx)) nx = 0; if (!Number.isFinite(nz)) nz = 0; }
    else { if (!Number.isFinite(nx) || !Number.isFinite(nz)) { nx = S.nx; nz = S.nz; } if (!Number.isFinite(ny)) ny = 0; }
    const owner = raw.owner ?? event.surfaceId ?? event.slabId ?? event.surface?.id ?? event.slab?.id ?? S.id;
    const id = raw.id ?? `${event.id ?? 'e'}:${S.id}`;
    return { id, kind: raw.kind ?? (S._isSlab ? 'slab' : 'wall'), t, x, y, z, nx, ny, nz, owner };
  }
  function resolveTargets(event) {
    // The hit-test target id is authoritative. If an explicit target id was given but the record has been
    // removed or is unknown, cancel the impact instead of picking another surface near the same point.
    const recordId = v => typeof v === 'object' && v !== null ? v.id : v;
    if (event.surfaceId != null) { const S = lookup(recordId(event.surfaceId)); return S ? [S] : []; }
    if (event.slabId != null) { const S = lookup(recordId(event.slabId)); return S ? [S] : []; }
    if (event.surface) { const S = lookup(recordId(event.surface)); return S ? [S] : []; }
    if (event.slab) { const S = lookup(recordId(event.slab)); return S ? [S] : []; }
    const hit = event.hit || {};
    if (hit.surfaceId != null) { const S = lookup(recordId(hit.surfaceId)); return S ? [S] : []; }
    if (hit.slabId != null) { const S = lookup(recordId(hit.slabId)); return S ? [S] : []; }
    if (hit.id != null) { const id = recordId(hit.id); const S = lookup(id); return S ? [S] : []; }
    if (typeof hit.owner === 'string' && lookup(hit.owner)) return [lookup(hit.owner)];
    if (hit.owner && hit.owner.id && lookup(hit.owner.id)) return [lookup(hit.owner.id)];
    if (Number.isFinite(hit.x) && Number.isFinite(hit.z)) {
      const list = store.near(hit.x, hit.z, Math.max(.65, event.radius ?? .8));
      if (!list.length) return [];
      if (list.length === 1) return list;
      let best = null, bd = Infinity;
      for (const S of list) {
        const d = segDistance(hit.x, hit.z, S);
        if (!S._isSlab && Number.isFinite(hit.y) && (hit.y < S.y0 - .3 || hit.y > S.y1 + .3)) continue;
        if (S._isSlab && Number.isFinite(hit.y) && (hit.y < S.y0 - .25 || hit.y > S.y1 + .25)) continue;
        if (d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && (!best || S.id < best.id))) { bd = d; best = S; }
      }
      return best ? [best] : [];
    }
    return [];
  }
  // Local cumulative multiscale damage field. Large lobes, medium cracks/brick groups and small
  // chips are deterministic in wall-local coordinates, seeded by surface id + impact position;
  // dir stretches the footprint along its in-plane projection (max 2.5x) and cars spread energy
  // over their contact patch. Thresholds (glass .16, HALF .72, GONE 1) and structural / 26000 stay.
  function applyGridDamage(S, d, hit, structural, radius, blast, event, dir) {
    if (!d.grid) d.grid = surfaceGrid(S);
    const g = d.grid, { nc, nr, du, dy, Y0, gone, dmg } = g;
    const u = hit.t * S._len, y = hit.y;
    const D = dir || eventDir(S, event, hit);
    const shape = damageShape(S, event, hit, radius, D);
    const { rx, ry, stretch, eu, ev, weight } = shape;
    const lo = g.lo || 0;
    const reachU = rx * Math.max(1, stretch) * 1.55 + du, reachY = ry * 1.55 + dy;
    const seed = hashString(S.id) * 91.73 + u * 3.17 + y * 1.73;
    const i0 = Math.max(0, Math.floor((u - reachU - lo) / du)), i1 = Math.min(nc - 1, Math.floor((u + reachU - lo) / du));
    const j0 = Math.max(0, Math.floor((y - reachY - Y0) / dy)), j1 = Math.min(nr - 1, Math.floor((y + reachY - Y0) / dy));
    for (let j = j0; j <= j1; j++) {
      const cy = Y0 + (j + .5) * dy;
      if (cy < S.y0 || cy > S.y1) continue;
      for (let i = i0; i <= i1; i++) {
        const cu = lo + (i + .5) * du;
        const a = cu - u, b = cy - y;
        let d0;
        if (stretch > 1.0001) { const p = a * eu + b * ev, q = -a * ev + b * eu; d0 = Math.hypot(p / (rx * stretch), q / ry); }
        else d0 = Math.hypot(a / rx, b / ry);
        if (d0 >= 1.6) continue;
        const dd = d0 * damageMultiplier(cu, cy, seed, i, j);
        if (dd >= 1) continue;
        const f = 1 - dd * dd * dd * dd;
        if (f <= 0) continue;
        const k = j * nc + i;
        dmg[k] += structural / 26000 * f * weight;
        if (dmg[k] > (g.glass[k] ? .16 : 1)) gone[k] = 2;
        else if (dmg[k] > .72 && !g.glass[k]) gone[k] = 1;
      }
    }
  }
  function applySlabDamage(S, d, hit, structural, radius, blast, event, dir) {
    if (!d.grid) d.grid = surfaceGrid(S);
    const g = d.grid, { nc, nr, du, dy, gone, dmg } = g;
    const cx = hit.x, cz = hit.z;
    const D = dir || eventDir(S, event, hit);
    const shape = damageShape(S, event, hit, radius, D);
    const { rx, ry, stretch, eu, ev, weight } = shape;
    const reachX = rx * Math.max(1, stretch) * 1.55 + du, reachZ = ry * 1.55 + dy;
    const seed = hashString(S.id) * 73.19 + cx * 2.71 + cz * 4.13;
    const i0 = Math.max(0, Math.floor((cx - reachX - g.ox) / du)), i1 = Math.min(nc - 1, Math.floor((cx + reachX - g.ox) / du));
    const j0 = Math.max(0, Math.floor((cz - reachZ - g.oz) / dy)), j1 = Math.min(nr - 1, Math.floor((cz + reachZ - g.oz) / dy));
    for (let j = j0; j <= j1; j++) {
      const wz = g.oz + (j + .5) * dy;
      for (let i = i0; i <= i1; i++) {
        const wx = g.ox + (i + .5) * du;
        const a = wx - cx, b = wz - cz;
        let d0;
        if (stretch > 1.0001) { const p = a * eu + b * ev, q = -a * ev + b * eu; d0 = Math.hypot(p / (rx * stretch), q / ry); }
        else d0 = Math.hypot(a / rx, b / ry);
        if (d0 >= 1.6) continue;
        const dd = d0 * damageMultiplier(wx, wz, seed, i, j);
        if (dd >= 1) continue;
        const f = 1 - dd * dd * dd * dd;
        if (f <= 0) continue;
        const k = j * nc + i;
        dmg[k] += structural / 26000 * f * weight;
        if (dmg[k] > 1) gone[k] = 2; else if (dmg[k] > .72) gone[k] = 1;
      }
    }
  }
  // Holes not born from the damage grid (a blast that reached this far, a hole asked by hand) stay at the next hit.
  const addedOpenings = list => (list || []).filter(o => o && /^(shock|manual):/.test(String(o.id)));
  // what the holes leave hanging or too thin to stand falls too (lib/breach-crumble.js): one rule for what is drawn and what stops
  function withCrumbs(S, list) {
    if (S._isSlab || !S.a || !S.b ) return list;
    const kept = list.filter(o => o.kind !== 'crumb');
    let doors = [];
    try { doors = (store.spaces?.openingsFor?.(S.id) || []).filter(o => o?.door); } catch { /* no plan yet */ }
    const len = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
    // the floors somebody walks at along this wall: its own base and every storey of the house it closes
    const floors = [Math.max(0, S.y0)];
    try { for (const f of store.spaces?.levelsOf?.(S.buildingRef ?? S.owners?.[0])?.floors || []) if (f.y0 > floors[0] + .5) floors.push(f.y0); } catch { /* no plan yet */ }
    for (const o of crumble(kept.concat(doors), len, S.y0, S.y1, S.kind !== 'interior' && !S.spaces, floors)) {
      const [p, , q] = o.polygon;
      o.id = `crumb:${S.id}:${qcm(p[0])},${qcm(p[1])},${qcm(q[0])},${qcm(q[1])}`; o.surfaceId = S.id;
      kept.push(ensureFrontBack(S, o, null));
    }
    return kept;
  }
  function computeSlabHoles(S, d, prev, events) {
    const generated = openingsFromGrid(S, d.grid, prev, events).concat(addedOpenings(prev));
    d.generatedHoles = generated.map(o => o.polygon);
    d.openings = generated;
  }
  function publishSlabHoles(S, d, prevDamage) {
    if (prevDamage?.generatedHoles) for (const h of prevDamage.generatedHoles) { const k = S.holes.indexOf(h); if (k >= 0) S.holes.splice(k, 1); }
    // the same holes array is shared by the two floors of a slab (contract)
    for (const poly of d.generatedHoles || []) if (!S.holes.includes(poly)) S.holes.push(poly);
  }
  function revertSlabHoles(S, d, prevDamage) {
    if (d?.generatedHoles) for (const h of d.generatedHoles) { const k = S.holes.indexOf(h); if (k >= 0) S.holes.splice(k, 1); }
    if (prevDamage?.generatedHoles) for (const h of prevDamage.generatedHoles) if (!S.holes.includes(h)) S.holes.push(h);
  }
  // Compute which attachments would be lost by these openings without mutating them: the loss is applied only
  // when the new revision is actually published (a failed transaction leaves every support intact).
  function lostAttachments(S, d, openings) {
    const lost = [];
    const already = d?.lost || [];
    for (const at of S.attachments || []) {
      if (!at || at.lost || already.includes(at)) continue;
      let hit = false;
      if (S._isSlab) {
        if (Number.isFinite(at.x) && Number.isFinite(at.z)) hit = openings.some(o => pointInPoly(at.x, at.z, o.polygon));
      } else {
        let u, y;
        if (Number.isFinite(at.u) && Number.isFinite(at.y)) { u = at.u; y = at.y; }
        else if (Number.isFinite(at.x) && Number.isFinite(at.z)) { u = uOf(S, at.x, at.z); y = at.y ?? 0; }
        if (u >= -0.05 && u <= S._len + .05) hit = openings.some(o => pointInPoly(u, y, o.polygon));
      }
      if (hit) lost.push(at);
    }
    return lost;
  }
  function applyLostState(S, d) {
    const lost = d?.lost || [];
    for (const at of S.attachments || []) if (at) at.lost = lost.includes(at);
  }

  // ---- transactions
  function restoreContact(change) {
    if (!change) return;
    if (change.prev == null) contactState.delete(change.ckey);
    else contactState.set(change.ckey, { ...change.prev });
  }
  function restoreExternal(meta) {
    if (!meta?.externalGrid || !meta?.externalSnapshot) return;
    const g = meta.externalGrid, s = meta.externalSnapshot;
    g.dmg.set(s.dmg); g.gone.set(s.gone); g.glass.set(s.glass);
  }
  // discard a staged revision entirely (never published; queue work closed)
  function discardStageRecord(id, onlySeq) {
    const meta = stagedMeta.get(id);
    if (!meta) return;
    if (onlySeq !== undefined && meta.seq !== onlySeq) return;
    for (const k of meta.keys || []) dedup.delete(k);
    restoreContact(meta.contact);
    restoreExternal(meta);
    staged.delete(id); stagedMeta.delete(id);
    noteDamage(id);
  }

  store.commit = function (event) {
    if (!event) { store.settle(); return { applied: false }; }
    { const h = event.hit || event, r = Math.max(8, (event.radius || 0) * 3); store.settle(around(h.x, h.z, r)); }
    const targets = resolveTargets(event);
    if (!targets.length) return { applied: false, reason: 'no-surface' };
    const powerRaw = Number.isFinite(event.power) ? event.power
      : kineticCrash(event) ? crashEnergy(event.mass, event.speed)
      : (event.mass || 1000) * (event.speed || 0);
    const blast = !!event.blast;
    const boost = blast ? BLAST_BOOST : 1;
    const radius = Number.isFinite(event.radius) ? event.radius : 1.0;
    const time = Number.isFinite(event.time) ? event.time : nowSec();
    const eventId = event.id ?? `auto-${++eventSeq}`;
    const ck = contactKey(event.contact ?? event.vehicle);
    const results = [];
    const published = [];
    for (const S of targets) {
      // a house that keeps shut (masonry, or built into by a hand-made place:
      // store.shut in layers/breach.js) is broken as drawn, not opened into rooms
      const shut = !S._isSlab && store.shut?.(S, event);
      if (shut) { results.push({ applied: shut === 'broke', shut: true, id: S.id, revision: revisions.get(S.id) || 0 }); continue; }
      if (S.invalidated) { results.push({ applied: false, invalidated: true, id: S.id, revision: revisions.get(S.id) || 0 }); continue; }
      const key = `${eventId}|${S.id}`;
      if (dedup.has(key)) { store.stats.duplicate++; results.push({ applied: false, duplicate: true, id: S.id, revision: revisions.get(S.id) || 0 }); continue; }
      const oldRev = revisions.get(S.id) || 0;
      const oldDamage = ensureDamage(S);
      const prevStage = staged.get(S.id), prevMeta = stagedMeta.get(S.id);
      const base = prevStage || oldDamage;
      const externalGrid = !S._isSlab && S.grid ? S.grid : null;
      const tempGrid = externalGrid ? (prevStage?.grid || externalGrid) : cloneGrid(base.grid);
      const temp = {
        ...base, grid: tempGrid, openings: [...base.openings], lost: [...base.lost],
        events: [...base.events], generatedHoles: [...(base.generatedHoles || [])], revision: oldRev + 1,
      };
      // Peak rule only for continuous contacts of the same vehicle. Distinct events with distinct ids always
      // apply their full structural power; duplicate event ids are already rejected above.
      let deltaRaw = powerRaw, contactChange = null;
      if (ck != null) {
        const ckey = S.id + '|' + ck, st = contactState.get(ckey);
        const prev = st ? { at: st.at, peak: st.peak } : null;
        if (st && time - st.at < PEAK_WINDOW) {
          deltaRaw = Math.max(0, powerRaw - st.peak);
          st.peak = Math.max(st.peak, powerRaw); st.at = time;
        } else boundedSet(contactState, ckey, { at: time, peak: powerRaw }, MAX_CONTACT);
        contactChange = { ckey, prev };
      }
      const structural = deltaRaw * boost;
      const minPower = S.minPower ?? 0;
      if (!(deltaRaw > 0)) {
        // Continuous-contact noise (same episode, not a stronger blow) must never publish a revision or add hits.
        if (contactChange) restoreContact(contactChange);
        boundedSet(dedup, key, 1, MAX_DEDUP);
        results.push({ applied: false, noise: true, id: S.id, revision: oldRev, deltaRaw, structural: 0 });
        continue;
      }
      if (deltaRaw < minPower) {
        boundedSet(dedup, key, 1, MAX_DEDUP);
        results.push({ applied: false, below: true, id: S.id, revision: oldRev, deltaRaw, structural: 0 });
        continue;
      }
      const hit = normalizeHit(S, event);
      const dir = eventDir(S, event, hit);
      hit.dir = dir;
      let legacy = null;
      let externalSnapshot = null;
      if (structural > 0) {
        temp.openings = [];
        // 1. damage: external Wall grid / hook (single grid) or the store's own grid
        if (externalGrid) {
          externalSnapshot = prevMeta?.externalSnapshot || { dmg: new Float32Array(externalGrid.dmg), gone: new Uint8Array(externalGrid.gone), glass: new Uint8Array(externalGrid.glass) };
        }
        try {
          // damage first, on the existing grid (or through the shared Wall grid hook)
          if (S._isSlab) applySlabDamage(S, temp, hit, structural, radius, blast, event, dir);
          else if (typeof S.applyDamage === 'function') {
            const applyEvent = event.dir ? event : { ...event, dir };
            legacy = S.applyDamage(S, { event: applyEvent, hit, deltaRaw, structural, radius, blast, dir, damage: temp });
            temp.grid = S.grid || temp.grid;
          } else applyGridDamage(S, temp, hit, structural, radius, blast, event, dir);
          clearAir(S, temp.grid);
          // spaces: deterministic plan generated on first damage of the floor
          store.spaces?.ensure?.(S, hit);
        } catch (err) {
          store.stats.failed++;
          reportError('commit', err, () => ({ surfaceId: S.id, revision: oldRev, pending: rebuilds.pending }));
          if (prevMeta) discardStageRecord(S.id);
          else {
            if (externalSnapshot && externalGrid) { externalGrid.dmg.set(externalSnapshot.dmg); externalGrid.gone.set(externalSnapshot.gone); externalGrid.glass.set(externalSnapshot.glass); }
            restoreContact(contactChange);
          }
          results.push({ applied: false, error: err, id: S.id, revision: oldRev });
          continue;
        }
        // Record the event (with its normalised incidence direction) before extracting contours so
        // front/back polygons can use the direction that shaped each opening.
        temp.total = (base.total || 0) + structural;
        temp.raw = (base.raw || 0) + deltaRaw;
        temp.hits = (base.hits || 0) + 1;
        temp.events.push({ id: eventId, power: deltaRaw, raw: powerRaw, structural, blast, t: hit.t, x: hit.x, y: hit.y, z: hit.z, u: S._isSlab ? undefined : hit.t * S._len, at: time, dir: { x: dir.x, y: dir.y, z: dir.z }, radius });
        if (temp.events.length > MAX_EVENTS) temp.events.splice(0, temp.events.length - MAX_EVENTS);
        // openings/holes from the cumulative field (wall local u,y; slab world x,z)
        if (S._isSlab) computeSlabHoles(S, temp, base.openings, temp.events);
        else temp.openings = withCrumbs(S, openingsFromGrid(S, temp.grid, base.openings, temp.events).concat(addedOpenings(base.openings)));
        temp.lost = [...base.lost, ...lostAttachments(S, temp, temp.openings)];
      } else if (prevMeta) {
        restoreContact(contactChange);
        results.push({ applied: false, id: S.id, revision: oldRev, structural: 0, deltaRaw });
        continue;
      }
      const nextRev = oldRev + 1;
      temp.revision = nextRev;
      if (store.geometry?.rebuild) {
        // Geometry rebuild is deferred: keep the previous revision public until mesh AND collision sync are
        // ready on the new revision. A failure discards the whole staged revision.
        const seq = (genSeq.get(S.id) || 0) + 1; genSeq.set(S.id, seq);
        if (prevStage) store.stats.stale++;
        const meta = {
          seq, keys: [...(prevMeta?.keys || []), key], eventIds: [...(prevMeta?.eventIds || []), eventId],
          commits: (prevMeta?.commits || 0) + 1,
          contact: prevMeta?.contact || contactChange,
          externalGrid: prevMeta?.externalGrid || (externalGrid || null),
          externalSnapshot: prevMeta?.externalSnapshot || externalSnapshot,
        };
        staged.set(S.id, temp); stagedMeta.set(S.id, meta);
        noteDamage(S.id);
        boundedSet(dedup, key, 1, MAX_DEDUP);
        scheduleStagedPublish(S.id, seq);
        const emitOnce = !emitted.has(eventId);
        results.push({
          applied: true, staged: true, pending: true, id: S.id, revision: oldRev, nextRevision: nextRev,
          total: temp.total, deltaRaw, structural, openings: temp.openings, lost: temp.lost,
          emit: emitOnce, legacy, slab: !!S._isSlab, dir,
        });
        continue;
      }
      // Synchronous path when no geometry module (B) is attached.
      try {
        damages.set(S.id, temp);
        noteDamage(S.id);
        revisions.set(S.id, nextRev);
        if (S._isSlab) publishSlabHoles(S, temp, oldDamage);
        applyLostState(S, temp);
        if (structural > 0 || oldDamage.openings.length) {
          cutFaces(S, temp);
          store.spaces?.sync?.([S.id]);
        }
      } catch (err) {
        store.stats.failed++;
        reportError('commit-sync', err, () => ({ surfaceId: S.id, revision: oldRev, pending: rebuilds.pending }));
        damages.set(S.id, oldDamage);
        noteDamage(S.id);
        revisions.set(S.id, oldRev);
        if (S._isSlab) revertSlabHoles(S, temp, oldDamage);
        applyLostState(S, oldDamage);
        if (externalSnapshot && externalGrid) { externalGrid.dmg.set(externalSnapshot.dmg); externalGrid.gone.set(externalSnapshot.gone); externalGrid.glass.set(externalSnapshot.glass); }
        restoreContact(contactChange);
        try { store.spaces?.sync?.([S.id]); } catch {}
        results.push({ applied: false, error: err, id: S.id, revision: oldRev });
        continue;
      }
      boundedSet(dedup, key, 1, MAX_DEDUP);
      store.stats.commits++;
      const emitOnce = !emitted.has(eventId);
      if (emitOnce) boundedSet(emitted, eventId, 1, MAX_EMITTED);
      const publishedResult = {
        applied: true, id: S.id, revision: nextRev, total: temp.total, deltaRaw, structural,
        openings: temp.openings, lost: temp.lost, emit: emitOnce, legacy,
        slab: !!S._isSlab, dir,
      };
      results.push(publishedResult);
      published.push(publishedResult);
    }
    if (published.length) notifyChange('commit', published.map(r => r.id), published);
    return results.length === 1 ? results[0] : { applied: results.some(r => r.applied), results };
  };

  // ---- deferred rebuilds (workQueue): stale revisions/errors discard temporary results; publish + sync atomic
  function handleRebuildError(id, gen, err) {
    store.stats.failed++;
    let rev = 0; try { rev = revisions.get(id) || 0; } catch {}
    reportError('rebuild', err, () => ({ surfaceId: id, revision: rev, pending: rebuilds.pending }));
    const st = rebuildState.get(id);
    if (st && (gen == null || st.gen === gen || st.gen == null)) {
      closeRebuildState(st, true);
      if (rebuildState.get(id) === st) rebuildState.delete(id);
    }
    const meta = stagedMeta.get(id);
    if (meta && (gen == null || meta.seq === gen)) discardStageRecord(id, gen);
  }
  function discardResult(result) {
    if (!result) return;
    try {
      if (typeof result.discard === 'function') result.discard();
      else if (typeof result.dispose === 'function') result.dispose();
      else if (typeof result.abort === 'function') result.abort();
      else if (typeof result.cancel === 'function') result.cancel();
    } catch {}
  }
  function commitPreparedResult(result) {
    if (!result) return false;
    if (typeof result.commit === 'function') { result.commit(); return true; }
    if (typeof result.apply === 'function') { result.apply(); return true; }
    if (typeof result.publish === 'function') { result.publish(); return true; }
    return false;
  }
  function closeRebuildState(state, discard) {
    if (!state) return;
    const it = state.iterator; state.iterator = null;
    if (it && typeof it.return === 'function') { try { it.return(); } catch {} }
    if (discard && state.result) { discardResult(state.result); state.result = null; }
  }
  function structuredCloneDamage(d) {
    const copyPoly = p => Array.isArray(p) ? p.map(v => Array.isArray(v) ? [...v] : v) : p;
    return {
      ...d, openings: (d.openings || []).map(o => ({
        ...o, polygon: copyPoly(o.polygon),
        ...(o.frontPolygon ? { frontPolygon: copyPoly(o.frontPolygon) } : {}),
        ...(o.backPolygon ? { backPolygon: copyPoly(o.backPolygon) } : {}),
        ...(o.dir ? { dir: { ...o.dir } } : {}),
      })),
      events: (d.events || []).map(e => ({ ...e, ...(e.dir ? { dir: { x: e.dir.x, y: e.dir.y, z: e.dir.z } } : {}) })),
      lost: [...(d.lost || [])], generatedHoles: [...(d.generatedHoles || [])],
      grid: d.grid ? cloneGrid(d.grid) : null,
    };
  }
  function isPreparedResult(r) {
    return !!(r && (typeof r.commit === 'function' || typeof r.apply === 'function' || typeof r.publish === 'function' ||
      typeof r.discard === 'function' || typeof r.dispose === 'function' || typeof r.abort === 'function' ||
      typeof r.cancel === 'function' || typeof r.rollback === 'function' || typeof r.revert === 'function'));
  }
  function applyResultSync(r) {
    if (!r) return null;
    if (typeof r.next === 'function') {
      let step, guard = 0;
      while (!(step = r.next()).done && guard++ < 20000) { /* drain synchronous rollback preparation */ }
      r = step?.value;
    }
    commitPreparedResult(r);
    return r;
  }
  // Put back the last published geometry revision after a failed transaction. Two-phase geometry (B) that has
  // not been committed is just discarded; single-phase geometry (current B) or an already-committed prepared
  // result is rebuilt from the previous damage revision, never reset to the untouched original.
  function rollbackGeometry(S, prevDamage, result, committed) {
    const geom = store.geometry; if (!geom) return;
    try {
      if (result && typeof result.rollback === 'function') { result.rollback(); return; }
      if (result && typeof result.revert === 'function') { result.revert(); return; }
      const prepared = isPreparedResult(result);
      if (prepared && !committed) { discardResult(result); return; }
      if (prepared && committed && typeof result.discard === 'function' && !geom.rebuild) { discardResult(result); return; }
      if (typeof geom.restore === 'function') geom.restore(S);
      if (typeof geom.rebuild === 'function') {
        const r2 = geom.rebuild(S, structuredCloneDamage(prevDamage || emptyDamage(S)));
        applyResultSync(r2);
      }
    } catch (err) {
      try { geom.restore?.(S); } catch {}
    }
  }
  function scheduleStagedPublish(id, seq) {
    const S = lookup(id); if (!S || S.invalidated) return false;
    const prev = rebuildState.get(id);
    if (prev) closeRebuildState(prev, true);
    rebuilds.cancel(id);
    rebuilds.schedule(id, seq, () => (function* () {
      const state = { gen: seq, iterator: null, result: null };
      rebuildState.set(id, state);
      try {
        for (;;) {
          const RS = lookup(id);
          if (!RS || RS.invalidated || !staged.has(id) || stagedMeta.get(id)?.seq !== seq) {
            if (rebuildState.get(id) === state) rebuildState.delete(id);
            return;
          }
          const epoch = meshEpoch(id);
          let result = null, stale = false, restart = false, phase = 'rebuild';
          try {
            const stage = staged.get(id), meta = stagedMeta.get(id);
            let r = null;
            const profOn = !!store.profile;
            if (store.geometry?.rebuildSteps || store.geometry?.rebuild) {
              const tReb = profOn ? performance.now() : 0;
              const fn = store.geometry.rebuildSteps || store.geometry.rebuild;
              const copy = structuredCloneDamage(stage);
              if (profOn) { profAdd('rebuild', performance.now() - tReb); }
              r = fn.call(store.geometry, RS, copy);
            }
            if (r && typeof r.next === 'function') {
              state.iterator = r;
              for (;;) {
                if (!lookup(id) || lookup(id).invalidated || !staged.has(id) || stagedMeta.get(id)?.seq !== seq) { stale = true; break; }
                if (meshEpoch(id) !== epoch) { restart = true; break; }
                const tStep = profOn ? performance.now() : 0;
                const step = r.next();
                if (profOn) profAdd('rebuild', performance.now() - tStep);
                if (step.done) { result = step.value; state.iterator = null; break; }
                yield;
              }
            } else {
              result = r;
              if (meshEpoch(id) !== epoch) restart = true;
              else yield;
            }
            state.result = result;
            if (stale) { store.stats.stale++; closeRebuildState(state, true); return; }
            if (restart) { closeRebuildState(state, true); state.result = null; result = null; yield; continue; }
            const cur = lookup(id);
            if (!cur || cur.invalidated || !staged.has(id) || stagedMeta.get(id)?.seq !== seq) { store.stats.stale++; closeRebuildState(state, true); return; }
            if (meshEpoch(id) !== epoch) { closeRebuildState(state, true); state.result = null; result = null; yield; continue; }
            const stageCur = staged.get(id), metaCur = stagedMeta.get(id);
            const prevDamage = damages.get(id) || ensureDamage(cur), prevRev = revisions.get(id) || 0;
            let commitDone = false;
            let tMark = profOn ? performance.now() : 0;
            phase = 'publish';
            try {
              // publish damage and mesh on the new revision, then sync collisions/spaces; any failure rolls back
              damages.set(id, stageCur);
              noteDamage(id);
              revisions.set(id, stageCur.revision);
              if (cur._isSlab) publishSlabHoles(cur, stageCur, prevDamage);
              applyLostState(cur, stageCur);
              if (isPreparedResult(result)) { commitPreparedResult(result); commitDone = true; state.result = null; }
              else commitDone = true;      // single-phase geometry already mutated the mesh during rebuild
              if (profOn) { profAdd('publish', performance.now() - tMark); tMark = performance.now(); }
              phase = 'sync';
              store.spaces?.sync?.([id]);
              if (profOn) profAdd('sync', performance.now() - tMark);
            } catch (err) {
              store.stats.failed++;
              const rev = revisions.get(id) || 0;
              reportError(phase === 'sync' ? 'sync' : 'publish', err, () => ({ surfaceId: id, revision: rev, pending: rebuilds.pending }));
              damages.set(id, prevDamage);
              noteDamage(id);
              revisions.set(id, prevRev);
              if (cur._isSlab) revertSlabHoles(cur, stageCur, prevDamage);
              applyLostState(cur, prevDamage);
              state.result = null;
              rollbackGeometry(cur, prevDamage, result, commitDone && isPreparedResult(result));
              try { store.spaces?.sync?.([id]); } catch (e2) { reportError('rollback-sync', e2, () => ({ surfaceId: id, revision: prevRev, pending: rebuilds.pending })); }
              discardStageRecord(id, seq);
              return;
            }
            staged.delete(id); stagedMeta.delete(id);
            noteDamage(id);
            store.stats.commits += metaCur.commits || 1;
            for (const eid of metaCur.eventIds || []) if (!emitted.has(eid)) boundedSet(emitted, eid, 1, MAX_EMITTED);
            for (const k of metaCur.keys || []) if (!dedup.has(k)) boundedSet(dedup, k, 1, MAX_DEDUP);
            const lastEv = stageCur.events?.[stageCur.events.length - 1] || null;
            const resultInfo = {
              applied: true, id, revision: stageCur.revision, total: stageCur.total,
              deltaRaw: lastEv?.power, structural: lastEv?.structural,
              openings: stageCur.openings, lost: stageCur.lost, slab: !!cur._isSlab,
              dir: lastEv?.dir || null,
            };
            state.result = null;
            notifyChange('commit', [id], [resultInfo]);
            return;
          } catch (err) {
            store.stats.failed++;
            let rev = 0; try { rev = revisions.get(id) || 0; } catch {}
            reportError(phase, err, () => ({ surfaceId: id, revision: rev, pending: rebuilds.pending }));
            closeRebuildState(state, true);
            discardStageRecord(id, seq);
            return;
          }
        }
      } finally {
        if (rebuildState.get(id) === state) rebuildState.delete(id);
      }
    })());
    return true;
  }
  function scheduleManualRebuild(id) {
    const S = lookup(id); if (!S || S.invalidated) return false;
    const gen = (genSeq.get(id) || 0) + 1; genSeq.set(id, gen);
    const prev = rebuildState.get(id);
    if (prev) closeRebuildState(prev, true);
    rebuilds.cancel(id);
    rebuilds.schedule(id, gen, () => (function* () {
      const state = { gen, iterator: null, result: null };
      rebuildState.set(id, state);
      try {
        for (;;) {
          const RS = lookup(id);
          if (!RS || RS.invalidated) { if (rebuildState.get(id) === state) rebuildState.delete(id); return; }
          const epoch = meshEpoch(id);
          const pubRev = revisions.get(id) || 0;
          const d = damages.get(id) || ensureDamage(RS);
          let result = null, stale = false, restart = false, phase = 'rebuild';
          const profOn = !!store.profile;
          try {
            if (store.geometry?.rebuildSteps || store.geometry?.rebuild) {
              let r = null;
              const tReb = profOn ? performance.now() : 0;
              const fn = store.geometry.rebuildSteps || store.geometry.rebuild;
              const copy = structuredCloneDamage(d);
              if (profOn) profAdd('rebuild', performance.now() - tReb);
              r = fn.call(store.geometry, RS, copy);
              if (r && typeof r.next === 'function') {
                state.iterator = r;
                for (;;) {
                  if (!lookup(id) || lookup(id).invalidated || (revisions.get(id) || 0) !== pubRev || staged.has(id)) { stale = true; break; }
                  if (meshEpoch(id) !== epoch) { restart = true; break; }
                  const tStep = profOn ? performance.now() : 0;
                  const step = r.next();
                  if (profOn) profAdd('rebuild', performance.now() - tStep);
                  if (step.done) { result = step.value; state.iterator = null; break; }
                  yield;
                }
              } else {
                result = r;
                if (meshEpoch(id) !== epoch) restart = true;
                else yield;
              }
              state.result = result;
              if (stale) { store.stats.stale++; closeRebuildState(state, true); return; }
              if (restart) { closeRebuildState(state, true); state.result = null; result = null; yield; continue; }
              const cur = lookup(id);
              if (!cur || cur.invalidated || (revisions.get(id) || 0) !== pubRev || staged.has(id)) { store.stats.stale++; closeRebuildState(state, true); return; }
              if (meshEpoch(id) !== epoch) { closeRebuildState(state, true); state.result = null; result = null; yield; continue; }
              let commitDone = false;
              let tMark = profOn ? performance.now() : 0;
              phase = 'publish';
              try {
                commitPreparedResult(result);
                commitDone = true;
                if (isPreparedResult(result)) state.result = null;
                if (profOn) { profAdd('publish', performance.now() - tMark); tMark = performance.now(); }
                phase = 'sync';
                store.spaces?.sync?.([id]);
                if (profOn) profAdd('sync', performance.now() - tMark);
              } catch (err) {
                store.stats.failed++;
                const rev = revisions.get(id) || 0;
                reportError(phase === 'sync' ? 'sync' : 'publish', err, () => ({ surfaceId: id, revision: rev, pending: rebuilds.pending }));
                state.result = null;
                rollbackGeometry(cur, d, result, commitDone && isPreparedResult(result));
                try { store.spaces?.sync?.([id]); } catch (e2) { reportError('rollback-sync', e2, () => ({ surfaceId: id, revision: pubRev, pending: rebuilds.pending })); }
                closeRebuildState(state, true);
                return;
              }
              state.result = null;
              return;
            } else {
              yield;
              const ok = lookup(id) && !lookup(id).invalidated && (revisions.get(id) || 0) === pubRev && !staged.has(id);
              if (meshEpoch(id) !== epoch) { yield; continue; }
              if (!ok) { store.stats.stale++; return; }
              const cur = damages.get(id);
              if (cur) cutFaces(RS, cur);
              try { store.spaces?.sync?.([id]); } catch (err) { store.stats.failed++; reportError('sync', err, () => ({ surfaceId: id, revision: pubRev, pending: rebuilds.pending })); }
              return;
            }
          } catch (err) {
            store.stats.failed++;
            let rev = 0; try { rev = revisions.get(id) || 0; } catch {}
            reportError(phase, err, () => ({ surfaceId: id, revision: rev, pending: rebuilds.pending }));
            closeRebuildState(state, true);
            return;
          }
        }
      } finally {
        if (rebuildState.get(id) === state) rebuildState.delete(id);
      }
    })());
    return true;
  }
  store.rebuild = function (id) {
    const sid = typeof id === 'object' ? id?.id : id;
    const S = lookup(sid);
    if (!S || S.invalidated) return false;
    if (stagedMeta.has(sid)) return scheduleStagedPublish(sid, stagedMeta.get(sid).seq);
    return scheduleManualRebuild(sid);
  };
  store.update = function () { return rebuilds.update(); };
  store.flush = function (max = 10000) {
    let n = 0; while (rebuilds.pending && n++ < max) rebuilds.update(); return n;
  };
  store.pending = () => rebuilds.pending;

  // ---- restore (mend): atomic over all requested ids, triangles only when their last owner goes
  store.restore = function (ids) {
    let list;
    if (ids == null) list = [...damagedIds];
    else if (typeof ids === 'string' || typeof ids === 'number') list = [ids];
    else if (typeof ids[Symbol.iterator] === 'function') list = [...ids];
    else list = [ids?.id].filter(Boolean);
    const restored = [];
    for (const rawId of list) {
      const sid = typeof rawId === 'object' ? rawId.id : rawId;
      const S = lookup(sid); if (!S) continue;
      const oldRev = revisions.get(sid) || 0, nextRev = oldRev + 1;
      discardStageRecord(sid);
      const st = rebuildState.get(sid);
      if (st) { closeRebuildState(st, true); rebuildState.delete(sid); }
      rebuilds.cancel(sid);
      releaseOwner(sid);
      if (S._isSlab) {
        const d = damages.get(sid);
        if (d && d.generatedHoles && d.generatedHoles.length) {
          for (const h of d.generatedHoles) { const k = S.holes.indexOf(h); if (k >= 0) S.holes.splice(k, 1); }
        }
      }
      if (S.grid) { S.grid.dmg.fill(0); S.grid.gone.fill(0); S.grid.glass?.fill(0); }
      for (const at of S.attachments || []) if (at && at.lost) at.lost = false;
      S.invalidated = false;
      damages.set(sid, emptyDamage(S, nextRev));
      damagedIds.delete(sid);
      revisions.set(sid, nextRev);
      try { store.geometry?.restore?.(S); } catch (err) { store.stats.failed++; }
      restored.push(sid);
    }
    if (restored.length) {
      try { store.spaces?.sync?.(restored); } catch {}
      store.stats.restored += restored.length;
      for (const fn of [...restoreListeners]) { try { fn(restored); } catch {} }
      notifyChange('restore', restored, restored.map(id => ({ id, revision: revisions.get(id) || 0, applied: true, restored: true })));
    }
    return restored;
  };

  store.anyDamage = () => damagedIds.size > 0;

  // ---- mend: atomic groups of owners only when every one is far and out of sight
  // With a budget (ms) only as many groups as fit are restored, each whole (walls and collision together); store.mendMore
  // says whether some are left for the next call.
  store.mend = function (far, budget) {
    store.mendMore = false;
    if (typeof far !== 'function') return [];
    const damaged = [];
    for (const id of [...damagedIds]) {
      const d = damages.get(id);
      if (!(d && ((d.hits || 0) > 0 || (d.openings && d.openings.length) > 0)) && !staged.has(id)) { damagedIds.delete(id); continue; }
      const S = lookup(id); if (!S) { damagedIds.delete(id); continue; }
      damaged.push(S);
    }
    if (!damaged.length) return [];
    const window = new Map(), ok = new Map();
    for (const S of damaged) {
      const pts = ownerPoints(S);
      const [mx, mz] = midOf(S);
      let good = far(mx, mz);
      if (good && pts.length) for (const { point } of pts) if (!far(point[0], point[1])) { good = false; break; }
      ok.set(S.id, good);
      if (S.owners.length) for (const o of S.owners) {
        if (!window.has(o)) window.set(o, []);
        window.get(o).push(S.id);
      }
    }
    for (const [, ids] of window) {
      let all = true;
      for (const id of ids) if (!ok.get(id)) { all = false; break; }
      if (!all) for (const id of ids) ok.set(id, false);
    }
    const ready = damaged.filter(S => ok.get(S.id));
    if (!ready.length) return [];
    if (budget === undefined) return store.restore(ready.map(S => S.id));
    const left = new Set(ready), restored = [], began = performance.now();
    for (const first of ready) {
      if (!left.delete(first)) continue;
      const group = [first];      // every wall that shares an owner with one of the group comes with it
      for (let i = 0; i < group.length; i++) for (const o of group[i].owners || []) for (const id of window.get(o) || []) {
        const S = lookup(id); if (S && left.delete(S)) group.push(S);
      }
      restored.push(...store.restore(group.map(S => S.id)));
      if (performance.now() - began >= budget) break;
    }
    store.mendMore = left.size > 0;
    return restored;
  };

  return store;
}
