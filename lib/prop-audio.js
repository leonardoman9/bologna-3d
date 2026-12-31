// Sounds for loose props, furniture, broken pieces and debris: every thing has a material (wood, metal, plastic,
// ceramic/glass, cardboard, stone, rubber, cloth) and the physics callbacks report impacts, bounces, rolling and sliding.
// Recordings live in sounds/ (see sounds/CREDITS.txt) and are played through ctx.audio.prop, which handles distance,
// panning, the master volume, the mute button and the autoplay state. Nothing here plays when audio is missing or muted.
const MATERIALS = ['wood', 'metal', 'plastic', 'ceramic', 'cardboard', 'stone', 'rubber', 'cloth'];
const isMaterial = m => typeof m === 'string' && MATERIALS.includes(m);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Street furniture: by type (and the model variant where one type comes in different materials).
const STREET = {
  bench: k => k === '7' ? 'metal' : k === '1' ? 'stone' : 'wood',
  bin: () => 'metal', bollard: () => 'metal', rack: () => 'metal', bike: () => 'metal', recycle: () => 'plastic',
  post: () => 'metal', fountain: () => 'metal', planter: () => 'stone', table: () => 'wood', chair: () => 'wood',
  parasol: () => 'cloth', menu: () => 'wood', crate: () => 'wood', flowers: () => 'ceramic', box: () => 'cardboard',
  robot: () => 'plastic', mailcart: () => 'cloth', handtruck: () => 'metal', rollcage: () => 'metal',
  cone: () => 'plastic', barrier: () => 'plastic', sign: () => 'metal', poster: () => 'cardboard', kiosk: () => 'wood',
  stall: () => 'wood', fence: k => k === '1' ? 'metal' : 'wood', slide: () => 'metal', swing: () => 'metal',
  spring: () => 'plastic', carousel: () => 'metal', flagpole: () => 'metal', statue: () => 'stone', pool: () => 'stone',
  shrub: () => 'cloth', hedge: () => 'cloth', lamp: () => 'metal', pole: () => 'metal', stop: () => 'metal',
  totem: () => 'metal', shelter: () => 'metal', umbrella: () => 'cloth', tire: () => 'rubber', tyre: () => 'rubber',
};
// Approximate masses for events that carry only a type (streetlife propbreak)
const MASS = {
  bench: 90, bin: 22, bollard: 220, flagpole: 140, rack: 40, bike: 14, recycle: 170, post: 60, fountain: 150, planter: 95, table: 9,
  robot: 38, mailcart: 24, handtruck: 26, rollcage: 70,
  chair: 4, parasol: 13, menu: 6, crate: 9, flowers: 7, box: 2, cone: 2, barrier: 12, sign: 26, poster: 80, kiosk: 2500,
  stall: 130, fence: 25, slide: 300, swing: 200, spring: 60, carousel: 250, statue: 9000, pool: 9000, lamp: 160,
  pole: 80, stop: 120, totem: 100, shelter: 320, umbrella: 5, rubble: 8, masonry: 20, debris: 4,
};

// One material for any type, model, piece label or indoor furniture hint. Explicit tags win; known street types come
// next; generic words are matched so new layers get a sensible material without touching this table.
// Results are memoized (type -> variant) so the string work and regexes above run once per kind, not per physics step.
const MATERIAL_CACHE = new Map();
export function materialFor(type, variant = '') {
  if (!type) return 'wood';
  let byVariant = MATERIAL_CACHE.get(type), hit;
  if (byVariant && (hit = byVariant.get(variant)) !== undefined) return hit;
  const raw = String(type).toLowerCase(), t = raw.replace(/[^a-z]/g, '');
  let out;
  if (isMaterial(t)) out = t;
  else {
    const f = STREET[t];
    if (f) out = f(String(variant ?? ''));
    else if (/ceramic|vase|bottle|glass|pot|flower|cup|mug|plate|jar/.test(raw)) out = 'ceramic';
    else if (/brick|stone|concrete|rubble|masonry|plaster|debris|planter|marble|column|slab|cement/.test(raw)) out = 'stone';
    else if (/cardboard|carton|paper|poster/.test(raw)) out = 'cardboard';
    else if (/cloth|fabric|parasol|umbrella|curtain|cushion|sofa|shrub|hedge|leaf|awning|tarp|flag/.test(raw)) out = 'cloth';
    else if (/rubber|tyre|tire|wheel/.test(raw)) out = 'rubber';
    else if (/plastic|pvc|cone|barrier|bucket/.test(raw)) out = 'plastic';
    else if (/metal|iron|steel|alumin|brass|copper|pipe|pole|post|sign|lamp|rack|rail|trash|drum|bike|bicycle|frame|cart|trolley|machine|screen|fridge|counter/.test(raw)) out = 'metal';
    else out = 'wood';
  }
  if (!byVariant) { byVariant = new Map(); MATERIAL_CACHE.set(type, byVariant); }
  byVariant.set(variant, out);
  return out;
}
export function materialForHint(opt) {
  if (!opt) return 'wood';
  if (typeof opt === 'string') return materialFor(opt);
  const hint = opt.mat ?? opt.material ?? opt.kind ?? opt.name ?? opt.type;
  return hint ? materialFor(hint) : 'wood';
}

// Which family of recordings plays for a material and an event. Missing families fall back to the nearest one.
const GROUPS = {
  hit:    { wood: 'woodHit', metal: 'metalHit', plastic: 'plasticHit', ceramic: 'ceramicHit', cardboard: 'cardHit', stone: 'stoneHit', rubber: 'rubberHit', cloth: 'clothHit' },
  bounce: { wood: 'woodHit', metal: 'metalHit', plastic: 'plasticDrop', ceramic: 'ceramicHit', cardboard: 'cardHit', stone: 'stoneHit', rubber: 'rubberBounce', cloth: 'clothHit' },
  roll:   { wood: 'woodRoll', metal: 'metalRoll', plastic: 'plasticRoll', ceramic: 'ceramicRoll', cardboard: 'cardSlide', stone: 'stoneSlide', rubber: 'rubberBounce', cloth: 'clothRustle' },
  slide:  { wood: 'woodSlide', metal: 'metalSlide', plastic: 'plasticSlide', ceramic: 'ceramicRoll', cardboard: 'cardSlide', stone: 'stoneSlide', rubber: 'rubberBounce', cloth: 'clothRustle' },
};
const BREAK = {
  wood: [['woodBreak', 1, 1], ['woodHit', .45, 1.15]], metal: [['metalHit', 1, .9], ['metalHit', .55, 1.35]],
  plastic: [['plasticHit', 1, 1], ['plasticDrop', .6, 1.1]], ceramic: [['ceramicBreak', 1, 1], ['glass', .5, 1.05]],
  cardboard: [['cardHit', 1, .95], ['paper', .55, 1]], stone: [['stoneRubble', 1, 1], ['stoneHit', .6, .9]],
  rubber: [['rubberHit', .9, 1]], cloth: [['clothFlap', .9, 1], ['clothHit', .5, 1]],
};
const MAT = {
  wood: { gain: .92, pitch: 1.0 }, metal: { gain: 1.0, pitch: 1.0 }, plastic: { gain: .86, pitch: 1.06 },
  ceramic: { gain: .95, pitch: 1.1 }, cardboard: { gain: .7, pitch: 1.0 }, stone: { gain: .95, pitch: .86 },
  rubber: { gain: .72, pitch: .9 }, cloth: { gain: .62, pitch: 1.0 },
};
const KIND_GAIN = { hit: 1, bounce: .85, roll: .46, slide: .42, break: 1, grab: .4, put: .32, throw: .42 };
const KIND_DUR = { hit: .45, bounce: .42, roll: .7, slide: .65, break: 1.25, grab: .35, put: .32, throw: .4 };

function groupFor(mat, kind, mass) {
  const k = kind === 'bounce' ? 'bounce' : kind === 'roll' ? 'roll' : kind === 'slide' ? 'slide' : 'hit';
  if (mat === 'plastic' && (k === 'bounce' || k === 'hit' && mass < 1.8)) return 'plasticDrop';
  if (mat === 'cardboard' && k === 'hit' && mass < 1.2) return 'cardHit';
  return GROUPS[k][mat] || GROUPS.hit[mat] || 'woodHit';
}

export function bodyMaterial(o) {
  if (!o) return 'wood';
  if (o.mat && isMaterial(o.mat)) return o.mat;
  if (o.M?.type) return materialFor(o.M.type, o.M.key);
  if (o.type) return materialFor(o.type, o.M?.key);
  if (o.rec) return isMaterial(o.rec.mat) ? o.rec.mat : 'metal';       // snapped posts, signals, signs, pieces
  if (o.mesh && o.body) return isMaterial(o.mat) ? o.mat : 'stone';   // Chunks
  if (o.sx !== undefined) return isMaterial(o.mat) ? o.mat : 'stone'; // Pieces slots
  if (o.kind && o.kind.slots) return 'metal';                         // vehicle bumpers, doors, hubcaps
  return materialFor(o.name || o.kind || '');
}

export function createPropAudio(ctx) {
  const stats = {
    events: 0, played: 0, skipped: 0, throttled: 0, noAudio: 0,
    byMaterial: {}, byKind: {}, last: null, maxVoices: ctx.touch ? 5 : 9,
  };
  const MAXV = stats.maxVoices, voiceEnd = new Float64Array(MAXV), lastMat = {};
  let voiceHead = 0, voiceCount = 0, lastAny = -9;
  const propOpts = { gain: 0, rate: 1 };      // reused: ctx.audio.prop reads it synchronously and keeps nothing
  const api = {
    stats, materialFor, materialForBody: bodyMaterial,
    // one physical event: material, place, speed (m/s), mass (kg), kind = hit | bounce | roll | slide | break
    impact,
    knock,
    break: (e) => impact(materialFor(e?.type), e?.x || 0, e?.z || 0, e?.speed || 5, e?.mass || MASS[e?.type] || 6, 'break'),
    carry,
    // called once per awake body each physics step by lib/physics.js / lib/props-physics.js
    body,
    // called by lib/indoor.js after stepping its world
    indoor: indoorBody,
    resetStats() { stats.events = stats.played = stats.skipped = stats.throttled = stats.noAudio = 0; stats.byMaterial = {}; stats.byKind = {}; stats.last = null; },
  };
  return api;

  function voiceOk(now) {
    while (voiceCount > 0) { let old = -1, oldest = Infinity; for (let i = 0; i < MAXV; i++) if (voiceEnd[i] > 0 && voiceEnd[i] < oldest) { oldest = voiceEnd[i]; old = i; } if (oldest <= now) { voiceEnd[old] = 0; voiceCount--; } else break; }
    return voiceCount < MAXV;
  }
  function takeVoice(now, dur) { voiceEnd[voiceHead] = now + dur; voiceHead = (voiceHead + 1) % MAXV; voiceCount = Math.min(MAXV, voiceCount + 1); }

  // Plays one recording family through the audio layer, deriving level and pitch from mass, speed and material.
  function play(group, mat, kind, x, z, speed, mass, gainMul = 1, rateMul = 1, force = false) {
    const now = performance.now() * .001;
    if (!force) {
      if (now - lastAny < .028) { stats.throttled++; return false; }
      if (now - (lastMat[mat] ?? -9) < .045) { stats.throttled++; return false; }
    }
    if (!voiceOk(now)) { stats.skipped++; return false; }
    const audio = ctx.audio; if (!audio?.prop) { stats.noAudio++; return false; }
    const m = Math.max(.05, mass || 1), energy = clamp((speed || 1) / 7, 0, 1.6);
    const size = clamp(Math.pow(m / 10, .22), .6, 1.5);
    const weight = .55 + .5 * clamp(Math.sqrt(m / 10), .3, 1.5);
    const amp = clamp(gainMul * KIND_GAIN[kind] * MAT[mat].gain * (.28 + .55 * energy) * weight, .035, .95);
    const rate = clamp(rateMul / size * MAT[mat].pitch, .58, 1.6);
    propOpts.gain = amp; propOpts.rate = rate;
    const ok = audio.prop(group, x, z, propOpts);
    if (!ok) { stats.noAudio++; return false; }
    takeVoice(now, (KIND_DUR[kind] || .5) * (kind === 'roll' || kind === 'slide' ? 1 : 1));
    lastAny = lastMat[mat] = now;
    stats.played++; stats.byMaterial[mat] = (stats.byMaterial[mat] || 0) + 1; stats.byKind[kind] = (stats.byKind[kind] || 0) + 1;
    stats.last = { group, material: mat, kind, x: +x.toFixed(2), z: +z.toFixed(2), speed: +(+speed).toFixed(2), mass: +m.toFixed(2), gain: +amp.toFixed(3), rate: +rate.toFixed(3) };
    return true;
  }

  function impact(mat, x, z, speed, mass, kind = 'hit') {
    mat = isMaterial(mat) ? mat : materialFor(mat);
    speed = Math.max(0, +speed || 0); mass = Math.max(.02, +mass || 1);
    stats.events++;
    if (speed < .35 && kind !== 'break' && kind !== 'grab' && kind !== 'put') return false;
    if (kind === 'break') {
      const list = BREAK[mat] || BREAK.wood;
      let any = false;
      for (let i = 0; i < list.length; i++) {
        const [g, gm, rm] = list[i];
        if (play(g, mat, 'break', x, z, Math.max(speed, 3), mass, gm, rm * (i ? .94 + Math.random() * .12 : 1), true)) any = true;
      }
      return any;
    }
    if (kind === 'grab' || kind === 'put' || kind === 'throw') {
      // handled by the carry layer: a soft touch of the material, never drowning the hands' own sound
      return play(groupFor(mat, 'hit', mass), mat, kind, x, z, Math.max(speed, 1.4), mass, 1, 1);
    }
    const g = groupFor(mat, kind, mass);
    return play(g, mat, kind, x, z, speed, mass, 1, 1);
  }

  function knock(e) {
    if (!e) return false;
    const mat = isMaterial(e.material) ? e.material : materialFor(e.type, e.variant), mass = e.mass || MASS[e.type] || 6;
    const speed = Math.max(e.speed || 1.5, .9);
    if (e.broken) return impact(mat, e.x || 0, e.z || 0, speed, mass, 'break');
    return impact(mat, e.x || 0, e.z || 0, speed, mass, 'hit');
  }

  function carry(kind, h, x, z) {
    if (!h || !h.mat || h.kind === 'person') return false;
    const speed = kind === 'throw' ? 7 : kind === 'put' ? 1.6 : 1.3;
    return impact(h.mat, x, z, speed, h.mass || 5, kind);
  }

  // Rapier (or simple) pool body: b.hit is the landing / collision speed computed by the physics step.
  function body(b, dt) {
    if (!b || !b.o) return;
    const now = performance.now() * .001;
    const mat = bodyMaterial(b.o);
    if (b.hit > 1.35) {
      if (now - (b._paHit || -9) > .085) {
        b._paHit = now;
        const bounce = b.pv ? b.pv.y < -1.1 : (b.py ?? 1) < Math.min(b.hx || .1, b.hy || .1, b.hz || .1) + .6;
        impact(mat, b.px, b.pz, b.hit, b.mass || 1, bounce ? 'bounce' : 'hit');
        b._paRoll = 0;
      }
    }
    const hsp = Math.hypot(b.vx || 0, b.vz || 0);
    const w = b.w || b, ang = Math.hypot(w.x ?? b.wx ?? 0, w.y ?? b.wy ?? 0, w.z ?? b.wz ?? 0);
    const nearGround = (b.py - Math.min(b.hx || 1, b.hy || 1, b.hz || 1)) < .55;
    move(b, mat, b.px, b.pz, hsp, b.vy || 0, ang, b.mass || 1, nearGround, now);
  }

  // lib/indoor.js props: p carries its material and its last velocity in p.pvx/p.pvy/p.pvz.
  function indoorBody(p, x, y, z, vx, vy, vz, ax, ay, az, dv, dvy, nearGround) {
    if (!p) return;
    const now = performance.now() * .001, mat = isMaterial(p.mat) ? p.mat : materialForHint(p.opt);
    if (dv > (p.mass < 2 ? .75 : 1.1)) {
      if (now - (p._paHit || -9) > .09) {
        p._paHit = now;
        impact(mat, x, z, dv, p.mass || 1, dvy > .35 ? 'bounce' : 'hit');
        p._paRoll = 0;
      }
    }
    const hsp = Math.hypot(vx, vz), ang = Math.hypot(ax, ay, az);
    move(p, mat, x, z, hsp, vy, ang, p.mass || 1, nearGround, now);
  }

  // Rolling / sliding: short repeated takes while a body is on the ground and moving sideways.
  function move(key, mat, x, z, hsp, vy, ang, mass, nearGround, now) {
    if (mass < .35 || !(nearGround && hsp > 1.15 && Math.abs(vy) < 2.4)) { key._paRoll = 0; return; }
    if (now < (key._paRoll || 0)) return;
    const rolling = ang > 2.2 || mat === 'rubber';
    const kind = rolling ? 'roll' : 'slide';
    const interval = clamp((kind === 'roll' ? .42 : .34) - hsp * .02, .16, .42) * (.85 + Math.random() * .3);
    key._paRoll = now + interval;
    impact(mat, x, z, Math.max(1.2, hsp * .42), mass, kind);
  }
}
