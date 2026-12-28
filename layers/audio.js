// Every sound of the city is a real recording in sounds/ (see sounds/CREDITS.txt): several takes of each kind, one picked
// at random, never the same twice in a row. They are fetched only once the sound has started (lib/sound-bank.js): the
// short ones quietly in the background, the long loops when something first needs them. Car and bus engines loop a real
// idle recording and change pitch through simulated gearboxes; scooters and motorbikes are lib/engine-two.js.
import { createAudioMix } from '../lib/audio-mix.js';
import { engineBank, TWO } from '../lib/engine-two.js';
import { createPropAudio } from '../lib/prop-audio.js';
import { buffers, load, chooser, series } from '../lib/sound-bank.js';
import { volume, onVolumes, getVolumes } from '../lib/audio-settings.js';
// Short takes, warmed up in this order as soon as the sound starts
const GROUPS = {
  step: series('step', 5), swing: series('hit-swing', 6), door: ['door', ...series('door', 5, 2)],
  // horns and bells: cars, vans, buses, trams, bicycles
  hornCar: ['horn-car', 'horn-car2', ...series('horn-car', 7, 3)], hornVan: series('horn-van', 5), hornBus: ['horn-bus', ...series('horn-bus', 5, 2)],
  hornTram: ['horn-tram', ...series('horn-tram', 6, 2)], bell: ['bell-bike', ...series('bell-bike', 6, 2)],
  // the fist (lib/punch-hit.js): the air it cuts, somebody's body, and each surface it can meet
  body: series('body', 4), punch: series('hit-flesh', 7), hitHeavy: series('hit-heavy', 6), hitKick: series('hit-kick', 6),
  // one's own voice and breath while fighting, and a body meeting the ground
  effort: series('effort-m', 8), breath: series('breath-m', 4), bodyFall: series('fall', 4), hitBrick: series('hit-brick', 5), hitStone: series('hit-stone', 4), hitWood: series('hit-wood', 5),
  hitMetal: series('hit-metal', 4), hitCar: series('hit-car', 5), hitGlass: series('hit-glass', 5), hitPlastic: series('hit-plastic', 4), hitTree: series('hit-tree', 4), hitEarth: series('hit-earth', 5),
  screamF: series('scream-f', 6), screamM: series('scream-m', 6), painF: series('pain-f', 6), painM: series('pain-m', 7),
  knock: series('knock', 5), crunch: ['crash-1', ...series('crunch', 4)], smash: ['crash-2', ...series('smash', 4)], pole: series('pole', 4), thud: series('thud', 5),
  plastic: series('plastic', 5), wood: ['wood', ...series('wood', 5, 2)], glass: ['glass', ...series('glass', 5, 2)],
  // Loose props and furniture, by material and event (lib/prop-audio.js)
  woodHit: series('wood-hit', 4), woodSlide: series('wood-slide', 5), woodRoll: series('wood-roll', 5), woodBreak: series('wood-break', 5),
  metalHit: series('metal-hit', 4), metalSlide: series('metal-slide', 5), metalRoll: series('metal-roll', 5),
  plasticHit: series('plastic-hit', 5), plasticDrop: series('plastic-drop', 5), plasticSlide: series('plastic-slide', 5), plasticRoll: series('plastic-roll', 4),
  ceramicHit: series('ceramic-hit', 5), ceramicBreak: series('ceramic-break', 5), ceramicRoll: series('ceramic-roll', 5),
  cardHit: series('card-hit', 5), cardSlide: series('card-slide', 5), paper: series('paper-rustle', 5),
  stoneHit: [...series('stone-hit', 3), 'concrete-hit-1'], stoneRubble: series('stone-rubble', 5), stoneSlide: series('stone-slide', 5),
  rubberHit: series('rubber-hit', 5), rubberBounce: series('rubber-bounce', 5),
  clothHit: series('cloth-hit', 5), clothRustle: series('cloth-rustle', 5), clothFlap: series('cloth-flap', 5),
  // the hands: shopping, smoking, eating and drinking; blasts, collapses, the arcing wire, exhaust pops, ringing ears
  coin: series('coin', 5), lighter: series('lighter', 5), gulp: series('gulp', 5), bite: series('bite', 5),
  magnum: series('magnum', 6), magnumCock: ['magnum-cock-1'], rocket: series('rocket', 2), boom: series('boom', 5), collapse: series('collapse', 5), arc: series('arc', 5), ring: series('ring', 4), pop: series('pop', 5),
};
// Long loops, fetched when first needed
const LOOPS = {
  crowd: series('crowd', 6), engineCar: series('engine-car', 6), engineBus: ['engine-bus', ...series('engine-bus', 6, 2)],
  motoIdle: ['engine-moto', ...series('engine-moto', 6, 2)], motoRide: ['moto-ride', ...series('moto-ride', 5, 2)],
  scooterIdle: ['scooter-idle', ...series('scooter-idle', 5, 2)], scooterRide: ['scooter-ride', ...series('scooter-ride', 5, 2)],
  tramRun: ['tram-run', ...series('tram-run', 5, 2)], ebike: ['ebike-motor', ...series('ebike-motor', 5, 2)],
  bikeRoll: series('bike-roll', 3), road: series('road', 5), squeal: series('squeal', 5), scrape: series('scrape', 5),
  wind: series('wind', 5), fire: series('fire', 5), beat: series('beat', 5),
};
const ALL = { ...GROUPS, ...LOOPS };
// What a knocked over prop is made of, by its type
const MATERIAL = [[/lamp|pole|post|sign|bollard|signal|umbrella|rack|poster/, 'pole'], [/box|cone|bin/, 'plastic'], [/kiosk|shelter|phone/, 'glass'], [/planter|flower|fountain/, 'knock']];
const BUS_LIKE = /bus|artic|trolley|lorry/;
// Shift points in m/s, from first to top gear. Crossing a threshold drops the revs: that is the gear change heard in the sound.
const ENGINE = {
  ferraresi: { gears: [0, 15, 27, 40, 54, 72], gain: 1.3, pitch: 1.16, car: 1 },
  mini: { gears: [0, 8.5, 15.5, 23, 31, 40], gain: 1.15, car: 1 }, hatch: { gears: [0, 9, 16, 24, 33, 42], gain: 1.15, car: 1 },
  saloon: { gears: [0, 10, 17.5, 25.5, 34, 44], gain: 1.2, car: 1 }, estate: { gears: [0, 9.5, 16.5, 24.5, 33, 42], gain: 1.15, car: 1 },
  suv: { gears: [0, 9, 15.5, 22.5, 30.5, 39], gain: 1.2, car: 1 },
  van: { gears: [0, 6.5, 11.5, 17, 23.5, 30], gain: 1.05, pitch: .94 },
  lorry: { gears: [0, 4.5, 8, 12, 16.5, 21.5, 27], gain: 1.05, pitch: .76 }, coach: { gears: [0, 4, 7.5, 11.5, 16, 21, 27], gain: 1.15, pitch: .74 },
  bus: { gears: [0, 4.5, 8.5, 13, 18, 24], gain: 1.1, pitch: .80 }, artic: { gears: [0, 4.2, 7.8, 12, 16.5, 22], gain: 1.1, pitch: .80 },
  trolley: { gears: [0, 4.5, 8.5, 13, 18, 24], gain: 1.05, pitch: .82 },
  scooter: { gain: .95 }, moto: { gain: 1.05 },
  tram: { gears: [0, 100], gain: 1.0 }, bike: { gears: [0, 100], gain: 0 },
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const noop = () => {};
function smooth(param, value, ac, time = .16) { if (Number.isFinite(value)) param.setTargetAtTime(value, ac.currentTime, time); }
export async function add(ctx) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  let ac, master, buses = null, windBed, crowd = null, crowdLevel = 0, voices = [], muted = false, paused = false, init = false, elapsed = 0, engines = null, stepT = 0, lastImpact = -1, lastCrash = -1;
  const pickers = {}, choose = (group, from) => (pickers[group] ||= chooser(ALL[group]))(from);
  try { muted = localStorage.getItem('bologna-muted') === '1'; } catch {}
  const tools = document.getElementById('tools'), button = document.createElement('button'); button.id = 'audio-toggle'; if (tools) tools.append(button); else { button.hidden = true; document.body.append(button); }
  function label() { button.textContent = muted ? 'Sound off' : 'Sound on'; button.setAttribute('aria-pressed', String(!muted)); }
  function setEnabled(on) { muted = !on; try { localStorage.setItem('bologna-muted', muted ? '1' : '0'); } catch {} label(); if (!muted) start(); if (ac) smooth(master.gain, muted ? 0 : .58, ac, .04); }
  label();

  // A take of a loop, fetched at once if it is not here yet
  function chooseLoop(group) { const key = choose(group); load(ac, key, true); return key; }
  // A looping bed: silent and stopped until wanted; every time it starts again it is another take
  function looper(group, output) {
    const gain = ac.createGain(); gain.gain.value = 0; gain.connect(output);
    let src = null, key = null, quiet = 0;
    function stop() { if (src) { const s = src; src = null; s.stop(ac.currentTime + .25); s.onended = () => s.disconnect(); gain.gain.setTargetAtTime(0, ac.currentTime, .06); } key = null; }
    return {
      gain, stop, get key() { return src ? key : null; },
      set(level, rate = 1, time = .12) {
        if (level > .002) {
          quiet = 0; key ||= chooseLoop(group);
          if (!src) {
            const b = buffers[key]; if (!b) return;
            src = ac.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = .1; src.loopEnd = b.duration - .1; src.playbackRate.value = rate; src.connect(gain); src.start(0, .1 + Math.random() * Math.max(0, b.duration - .3));
            stats.played[group] = (stats.played[group] || 0) + 1;
          }
          smooth(gain.gain, level, ac, time); smooth(src.playbackRate, rate, ac, .2);
        } else if (src || key) { smooth(gain.gain, 0, ac, time); quiet ||= ac.currentTime; if (ac.currentTime - quiet > 1.5) { stop(); quiet = 0; } }
      },
    };
  }
  function makeVoice(i) {
    const gain = ac.createGain(); gain.gain.value = 0; const pan = ac.createStereoPanner();
    const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 700; tone.Q.value = .5;
    const srcGain = ac.createGain(); srcGain.gain.value = 1;
    tone.connect(srcGain).connect(gain); gain.connect(pan).connect(buses?.vehicles || master);
    return { src: null, buf: null, tone, srcGain, gain, pan, road: looper('road', pan), roll: looper('bikeRoll', pan), motor: looper('ebike', pan), keys: {}, mover: null, cand: null, prevSpeed: 0, rev: 0, phase: Math.random() * 6 };
  }
  function start() {
    if (!ac) {
      ac = new Audio(); master = ac.createGain(); const limiter = ac.createDynamicsCompressor(); master.gain.value = muted ? 0 : .58; master.connect(limiter).connect(ac.destination);
      buses = {};
      for (const name of ['sfx', 'vehicles', 'music', 'radio']) { const g = ac.createGain(); g.gain.value = volume(name); g.connect(master); buses[name] = g; }
      windBed = looper('wind', buses.sfx);
      engines = engineBank(ac, buffers, () => { const key = pick('pop'); return key ? buffers[key] : null; });
      voices = Array.from({ length: ctx.touch ? 5 : 10 }, (_, i) => makeVoice(i));
      init = true; for (const list of Object.values(GROUPS)) for (const k of list) load(ac, k);
    }
    if (ac.state === 'suspended' && !paused) ac.resume().catch(() => {});
  }
  // Browser autoplay rules permit audio after a real interaction. Keep the toggle persistent.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (!muted) start(); }, { passive: true });
  button.addEventListener('click', () => setEnabled(muted));
  document.addEventListener('visibilitychange', () => { if (ac && document.hidden) { smooth(master.gain, 0, ac, .05); } else if (ac && !muted) smooth(master.gain, .58, ac, .07); });

  const direction = new ctx.THREE.Vector3(), nearby = [], candidates = [];
  const candidatePool = [], pickList = [];
  const byDistance = (a, b) => a.distance - b.distance;
  // Shared scratch result: valid only until the next call to listen(), so copy the numbers out at once.
  const loc = { distance: 0, pan: 0 };
  // Reused option filters for oneShot, never mutated by it.
  const SHOT_FILTERS = {
    curb: { freq: 340 }, boom: { type: 'lowpass', freq: 500 }, hitBody: { type: 'lowpass', freq: 2600, q: .5 },
    teep: { type: 'lowpass', freq: 1100, q: .5 }, step: { type: 'lowpass', freq: 2400, q: .4 },
  };
  // Reused input for the two-wheeler rpm model (lib/engine-two.js reads it synchronously).
  const twoInput = { speed: 0, throttle: 0, gear: undefined, cut: undefined, dt: 0 };
  function listen(x, z) {
    const c = ctx.camera.position; ctx.camera.getWorldDirection(direction); const dx = x - c.x, dz = z - c.z, dy = Math.max(0, c.y - 2);
    const flat2 = dx * dx + dz * dz;
    loc.distance = Math.sqrt(flat2 + dy * dy);
    loc.pan = clamp((dx * -direction.z + dz * direction.x) / Math.max(5, Math.sqrt(flat2)), -1, 1);
    return loc;
  }
  // One real sample, enveloped at both ends so repeated shots never click. Positional arguments (no options object
  // is allocated): key, gain, rate, offset, dur, pan, { type, freq, q } | null, delay, output node.
  function oneShot(key, gain = .3, rate = 1, offset = 0, dur = null, pan = 0, filter = null, delay = 0, out = null) {
    const buf = buffers[key]; if (!buf) return false;
    const now = ac.currentTime + delay, length = Math.max(.05, Math.min(dur ?? buf.duration / rate, (buf.duration - offset - .01) / rate));
    const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    let node = s, f = null;
    if (filter) { f = ac.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq || 1500; f.Q.value = filter.q ?? .7; s.connect(f); node = f; }
    const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan; node.connect(g).connect(p).connect(out || (buses ? buses.sfx : master));
    const peak = Math.max(.0003, gain), release = Math.min(.09, length * .3);
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + Math.min(.02, length * .2));
    g.gain.setValueAtTime(peak, now + Math.max(.02, length - release)); g.gain.exponentialRampToValueAtTime(.0001, now + length);
    s.start(now, Math.max(0, Math.min(offset, buf.duration - .02))); s.stop(now + length + .04);
    return true;
  }
  // explosions have a way out of their own: the limiter on everything else would flatten them to the level of a footstep
  let blasts = null;
  function blastOut() {
    if (!blasts) { blasts = ac.createGain(); blasts.gain.value = 1; const c = ac.createDynamicsCompressor(); c.threshold.value = -5; c.knee.value = 4; c.ratio.value = 8; c.attack.value = .002; c.release.value = .25; blasts.connect(c).connect(buses ? buses.sfx : ac.destination); }
    return blasts;
  }
  function pick(group) {
    const all = GROUPS[group], list = pickList; list.length = 0;
    for (let i = 0; i < all.length; i++) { const k = all[i]; if (buffers[k]) list.push(k); }
    if (list.length < all.length) for (let i = 0; i < all.length; i++) load(ac, all[i], true);
    return list.length ? choose(group, list) : null;
  }
  // Every vehicle has one horn of its own, always the same recording; `by` is the vehicle, its mover, or 'player'
  function hornTake(group, by) {
    const who = by === 'player' ? ctx.traffic?.driving?.v || ctx.transit?.driving : by?.ref || by;
    if (!who) return pick(group);
    const all = GROUPS[group], key = all[Math.floor((who.hornSeed ??= Math.random()) * all.length)];
    if (buffers[key]) return key;
    pick(group); return null;                  // still loading: nothing, rather than another car's horn
  }
  // A take from a family, with a little jitter of pitch and level.
  // Positional arguments: group, gain, rate, jitter, pan, offset, dur, filter, delay, out (no options object allocated).
  function sample(group, gain = .3, rate = 1, jitter = .07, pan = 0, offset = 0, dur = null, filter = null, delay = 0, out = null) {
    const key = pick(group); if (!key) return false;
    stats.played[group] = (stats.played[group] || 0) + 1; stats.last = key;
    return oneShot(key, gain * (.85 + Math.random() * .3), rate * (1 + (Math.random() * 2 - 1) * jitter), offset, dur, pan, filter, delay, out);
  }
  // A prop recording, placed at (x, z) and attenuated by distance. Used by lib/prop-audio.js; silent when muted or not started.
  function propSound(group, x, z, opts) {
    if (!init || muted || document.hidden || !GROUPS[group]) return false;
    const l = listen(x, z); if (l.distance > 60) return false;
    const loud = clamp(opts?.gain ?? .5, 0, 1.5) / (1 + (l.distance / 10) ** 2);
    if (loud < .012) return false;
    return sample(group, loud, opts?.rate ?? 1, opts?.jitter ?? .08, l.pan, opts?.offset ?? 0, opts?.dur ?? null, opts?.filter ?? null);
  }
  // A crash: what is heard depends on how hard, against what, and how heavy
  function crash(speed, loud, pan, info) {
    const rate = (info?.mass || 0) > 4000 ? .82 : 1, post = info?.post || info?.kind === 'post';
    if (post) sample('pole', .55 * loud, rate, .07, pan);
    if (speed < 6) { sample('knock', .7 * loud, rate, .07, pan); if (speed > 4.5 && !post) sample('crunch', .25 * loud, rate * 1.1, .07, pan); return; }
    if (speed < 11) { sample('crunch', .72 * loud, rate, .07, pan); if (!post) sample('knock', .35 * loud, rate * .85, .07, pan); if (Math.random() < .2) sample('glass', .2 * loud, 1, .07, pan); return; }
    sample('smash', .8 * loud, rate, .07, pan); sample('crunch', .4 * loud, rate * .8, .07, pan); if (Math.random() < .65) sample('glass', .35 * loud, 1, .07, pan);
  }
  // Voices: screams of fright and cries of pain, the person's own sex, a few at a time so a crowd never shouts in chorus
  const voiceEnds = []; let nextScream = 0, nextPain = 0, punchAt = -1, thudAt = -1;
  function voice(type, e) {
    if (!init || muted || document.hidden || ac.state !== 'running') return;
    const now = ac.currentTime, fear = type === 'scream';
    for (let i = voiceEnds.length - 1; i >= 0; i--) if (voiceEnds[i] <= now) voiceEnds.splice(i, 1);
    if (now < (fear ? nextScream : nextPain) || voiceEnds.length >= (fear ? 2 : 3)) return;
    const l = listen(e.x, e.z); if (l.distance > 50) return;
    const distance = l.distance, pan = l.pan;
    const woman = e.woman ?? Math.random() < .5, group = fear ? (woman ? 'screamF' : 'screamM') : (woman ? 'painF' : 'painM');
    if (!sample(group, (fear ? .42 : .55) / (1 + (distance / 13) ** 2), e.age === 0 ? 1.22 : 1, .06, pan)) return;
    voiceEnds.push(now + Math.min(1.7, buffers[stats.last].duration));
    if (fear) nextScream = now + .5 + Math.random() * .9; else nextPain = now + .16;
  }
  const stats = { played: {}, takes: {}, last: '' };
  const HORNS = { hornCar: ['hornCar', .46], hornCar2: ['hornVan', .42], hornBus: ['hornBus', .55], hornTram: ['hornTram', .46], bell: ['bell', .42] };
  // The player's own tyres: squeal while they slide, scraping along a wall; and the roar of a fire
  let squeal = null, scrape = null, blaze = null;
  function tyres() {
    const D = ctx.traffic?.driving, v = D?.v, two = v?.t.kind === 'bike'; if (!squeal) { if (!v) return; squeal = looper('squeal', buses?.vehicles || master); scrape = looper('scrape', buses?.vehicles || master); }
    const slip = v && ctx.driver ? D.slip || 0 : 0, sp = v ? Math.sqrt(v.vx * v.vx + v.vz * v.vz) : 0;
    squeal.set(slip > .3 && !two ? Math.min(1, (slip - .2) * 1.5) * Math.min(1, sp / 5 + .3) * .5 : 0, .88 + sp * .008 + slip * .08, .05);
    scrape.set(v && D.grind > 2 ? Math.min(.5, D.grind * .03) : 0, .85 + Math.min(.4, sp * .03), .04);
  }
  // what is on fire nearby roars and crackles, whether one is driving or not
  function fire() {
    let near = 1e9, at = null;
    const burning = ctx.fx?.burning, fires = ctx.fire?.fires;
    if (burning) for (let i = 0; i < burning.length; i++) { const q = burning[i], d = listen(q.x, q.z).distance; if (d < near) { near = d; at = q; } }
    if (fires) for (let i = 0; i < fires.length; i++) { const q = fires[i], d = listen(q.x, q.z).distance; if (d < near) { near = d; at = q; } }
    if (!blaze) { if (!at) return; const p = ac.createStereoPanner(); p.connect(buses?.sfx || master); blaze = looper('fire', p); blaze.pan = p; }
    if (at) smooth(blaze.pan.pan, listen(at.x, at.z).pan, ac, .2);
    blaze.set(near < 60 ? .9 / (1 + (near / 9) ** 2) : 0);
  }
  function pulse(kind, intensity = 1, position, info) {
    if (init && (kind === 'punch' || kind === 'hitHeavy' || kind === 'hitBody' || kind === 'hitKick' || kind === 'lowKick' || kind === 'teep' || kind === 'highKick')) punchAt = ac.currentTime; else if (init && kind === 'thud') thudAt = ac.currentTime;
    if (!init || muted || document.hidden) return;
    if (position) listen(position.x, position.z); else { loc.distance = 0; loc.pan = 0; }
    const distance = loc.distance, pan = loc.pan;
    if (distance > (kind === 'boom' ? 260 : 90)) return;
    const loud = clamp(intensity, .12, 1) / (1 + (distance / 10) ** 2);
    const horn = HORNS[kind];
    if (horn) { const key = hornTake(horn[0], info?.by); if (key) { stats.played[horn[0]] = (stats.played[horn[0]] || 0) + 1; stats.last = key; oneShot(key, horn[1] * loud, 1, 0, null, pan, null, 0, buses?.vehicles); } return; }
    if (kind === 'crash') { crash(info?.speed ?? intensity * 10, loud, pan, info); return; }
    if (kind === 'thud') {                     // a body against bodywork: deep, short, with the sheet metal giving way
      sample('thud', .8 * loud, .8, .07, pan); sample('body', .9 * loud, .85, .07, pan); sample('knock', .5 * loud, .8, .07, pan); return;
    }
    if (kind === 'glass') { sample('glass', .4 * loud, 1, .07, pan); return; }
    if (kind === 'ring') { sample('ring', .14 * clamp(intensity, .15, 1), 1.6, .03); return; }        // ears ringing after a blast close by
    if (kind === 'rubble') {                   // masonry giving way, then bricks knocking down onto the pavement
      sample('collapse', .8 * loud, 1.1 - intensity * .25, .07, pan); sample('stoneRubble', .4 * loud, 1, .07, pan);
      for (let i = 0, n = Math.round(intensity * 5); i < n; i++) sample('stoneHit', (.1 + Math.random() * .16) * loud, .8 + Math.random() * .5, .07, pan, 0, null, null, .13 + Math.random() * .9);
      return;
    }
    if (kind === 'curb') { sample('knock', .2 * loud, .55, .07, pan, 0, .16, SHOT_FILTERS.curb); return; }      // a tyre bumping over the kerb: only the dull part of a knock
    if (kind === 'snap') { sample('arc', .6 * loud, 1, .07, pan); return; }      // trolley pole jumping off the wire: the crack of the arc
    if (kind === 'magnum') { sample('magnum', 1.4 * loud, 1, .03, pan); return; }
    if (kind === 'magnumDry') { sample('magnumCock', .85 * loud, 1, .02, pan); return; }
    if (kind === 'magnumCock') { sample('magnumCock', .65 * loud, 1, .03, pan); return; }
    if (kind === 'rocket') { sample('rocket', 2.4 * loud, 1, .04, pan, 0, null, null, 0, blastOut()); return; }      // the launch of a bazooka
    if (kind === 'boom') {      // carries much further than a knock: half as loud at 35 m
      const far = clamp(intensity, .12, 1) / (1 + (distance / 35) ** 2), out = blastOut();
      sample('boom', 2.6 * far, 1, .05, pan, 0, null, null, 0, out); sample('boom', 2 * far, .6, .07, pan, 0, null, SHOT_FILTERS.boom, .015, out); sample('glass', .6 * far, 1, .07, pan, 0, null, null, 0, out); sample('smash', .8 * far, .7, .07, pan, 0, null, null, 0, out); return;
    }
    if (kind === 'prop') {
      const typ = info?.type || ''; let group = 'wood';
      for (let i = 0; i < MATERIAL.length; i++) if (MATERIAL[i][0].test(typ)) { group = MATERIAL[i][1]; break; }
      sample(group, .5 * loud, 1, .13, pan); if (group === 'glass') sample('knock', .35 * loud, 1, .07, pan); return;
    }
    if (kind === 'punch') { sample('punch', .7 * loud, 1, .07, pan); return; }
    // blows that land: a slap of skin for the light ones, weight under the heavy ones, the thump of the trunk, the boot
    if (kind === 'hitHeavy') { sample('hitHeavy', .75 * loud, 1, .07, pan); sample('punch', .3 * loud, 1, .07, pan); return; }
    if (kind === 'hitBody') { sample('hitHeavy', .5 * loud, .82, .07, pan, 0, null, SHOT_FILTERS.hitBody); sample('clothHit', .55 * loud, 1, .07, pan); return; }
    if (kind === 'hitKick') { sample('hitKick', .85 * loud, 1, .07, pan); sample('body', .4 * loud, .9, .07, pan); return; }
    // the other kicks: the sharp slap on a thigh, the dull shove of a sole, the crack to the head
    if (kind === 'lowKick') { sample('punch', .85 * loud, .72, .07, pan); sample('body', .3 * loud, 1.2, .07, pan); return; }
    if (kind === 'teep') { sample('body', .8 * loud, .76, .07, pan); sample('clothHit', .6 * loud, .8, .07, pan); sample('hitKick', .35 * loud, .7, .07, pan, 0, null, SHOT_FILTERS.teep); return; }
    if (kind === 'highKick') { sample('hitKick', .9 * loud, 1.1, .07, pan); sample('hitHeavy', .6 * loud, 1.05, .07, pan); return; }
    if (kind === 'bodyFall') { sample('bodyFall', .7 * loud, 1, .07, pan); return; }
    if (kind === 'effort') { sample('effort', .2 * clamp(intensity, .3, 1), 1, .05); return; }
    if (kind === 'breath') { sample('breath', .13, 1, .04, 0, 0, null, null, .25); sample('breath', .1, 1, .04, 0, 0, null, null, 1.25); return; }
    if (kind === 'swingHeavy') { sample('swing', .26 * loud, .8, .08, pan); return; }
    if (kind === 'body') { sample('body', .8 * loud, 1, .07, pan); return; }
    if (kind === 'step') { SHOT_FILTERS.step.freq = 2400 + Math.random() * 900; sample('step', (intensity || .5) * .3, 1, .08, 0, 0, null, SHOT_FILTERS.step); return; }
    if (kind === 'door') { sample('door', .3 * loud, 1, .05, pan); return; }
    if (kind === 'coin') { sample('coin', .35 * loud, 1, .07, pan); return; }
    if (kind === 'lighter') { sample('lighter', .35 * loud, 1, .07, pan); return; }
    if (kind === 'swing') { sample('swing', .2 * loud, 1, .12, pan); return; }
  }
  function engineKey(m) {
    const ref = m.ref === 'player' ? ctx.traffic?.driving.v : m.ref;
    if (ref?.r?.type) { const n = ref.r.type.name; return n === 'tram' ? 'tram' : n === 'artic' ? 'artic' : n === 'trolley' ? 'trolley' : n === 'mini' ? 'mini' : 'bus'; }
    if (m.kind === 'tram') return 'tram'; if (m.kind === 'bus') return 'bus'; if (m.kind === 'bike') return 'bike';
    return ref?.t?.n || (m.kind === 'car' ? 'hatch' : m.kind === 'moto' ? 'moto' : m.kind);
  }
  function setEngineBuffer(v, buf, key) {
    if (v.buf === buf) return; v.buf = buf;
    if (v.src) { try { v.src.stop(); } catch {} v.src = null; }
    if (!buf) return;
    stats.takes[key] = (stats.takes[key] || 0) + 1;
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = .1; s.loopEnd = buf.duration - .1; s.playbackRate.value = .8; s.connect(v.tone); s.start(0, .1 + Math.random() * Math.max(0, buf.duration - .3)); v.src = s;
  }
  // A scooter or motorbike: the player's gas and gears, or for the others what their speed says; Doppler and distance
  function twoWheeler(v, q, kind, t) {
    if (v.two && (v.two.kind !== kind || v.two.mover !== q.m)) stopTwo(v);
    if (!v.two) {
      const spec = TWO[kind], keys = v.keys[kind] ||= { idle: chooseLoop(spec.idle), ride: chooseLoop(spec.ride) };
      v.two = engines?.start(kind, v.tone, keys.idle, keys.ride);
      if (!v.two) {
        // a take may have been dropped by the sound bank's LRU: ask for it again
        if (engines && (!buffers[keys.idle] || !buffers[keys.ride])) { load(ac, keys.idle, true); load(ac, keys.ride, true); }
        return;
      }
      for (const k of v.two.takes) stats.takes[k] = (stats.takes[k] || 0) + 1;
      v.two.mover = q.m; v.at = t; v.prevSpeed = q.speed; v.accel = 0; v.range = null; setEngineBuffer(v, null);
    }
    const dt = clamp(t - v.at, .02, .25); v.at = t; if (!Number.isFinite(v.accel)) v.accel = 0; if (!Number.isFinite(v.vr)) v.vr = 0; v.accel += (clamp((q.speed - v.prevSpeed) / dt, -8, 8) - v.accel) * .4; v.prevSpeed = q.speed;
    const D = ctx.traffic?.driving, mine = q.m.ref === 'player' && D?.v ? D : null, riding = mine && ctx.driver === mine.api;
    let throttle = q.speed < .4 && v.accel < .3 || v.accel < -.7 ? 0 : clamp(.3 + v.accel * .28, 0, 1), gear, cut, doppler = 1;
    if (mine) throttle = riding ? mine.gas : 0;
    let speed = q.speed; if (riding && mine.v.u < -.3) { speed = Math.min(speed, 1.5); throttle = .2; }     // backing up: just above idle
    if (riding && mine.v.t.gears) { gear = mine.gear; cut = Math.max(0, mine.cut || 0); }
    if (riding && mine.v.dmg > .7 && Math.random() < .35) throttle = 0;                          // a damaged engine that stumbles
    const c = ctx.camera.position, cdx = q.m.x - c.x, cdz = q.m.z - c.z, cdy = c.y - 1, range = Math.sqrt(cdx * cdx + cdz * cdz + cdy * cdy);
    if (!mine && v.range !== null) { const vr = (range - v.range) / dt; v.vr += ((Math.abs(vr) < 60 ? vr : 0) - v.vr) * .35; doppler = clamp(343 / (343 + v.vr), .85, 1.18); } else v.vr = 0;
    v.range = range;
    twoInput.speed = speed; twoInput.throttle = throttle; twoInput.gear = gear; twoInput.cut = cut; twoInput.dt = dt;
    const st = v.two.update(twoInput, doppler), spec = TWO[kind];
    v.doppler = doppler;
    smooth(v.tone.frequency, (1100 + st.load * 3200 + st.rpm * .28) / (1 + q.distance / 40), ac, .07);
    smooth(v.gain.gain, ENGINE[kind].gain * spec.gain * (.48 + st.load * .34 + st.rpm / spec.red * .25) / (1 + (q.distance / 9) ** 2), ac, .09);
    v.road.set(q.speed > 1 ? Math.min(q.speed / 25, 1) * .2 / (1 + (q.distance / 8) ** 2) : 0, .85 + q.speed * .012, .2);
    smooth(v.pan.pan, listen(q.m.x, q.m.z).pan, ac, .12);
  }
  function stopTwo(v) { v.two?.stop(); v.two = null; }
  // The electric bicycle: a recording of one under way (hub motor, chain, tyres), looped; faster and louder with speed,
  // silent standing still or with a flat battery
  const electric = m => (m.ref === 'player' ? m.veh : m.ref)?.t?.n === 'ebike' && (m.ref === 'player' ? m.veh : m.ref).battery !== 0;
  function motor(v, q) { const sp = q ? q.speed : 0; v.motor.set(q ? .8 * clamp((sp - .4) / 2.5, 0, 1) / (1 + (q.distance / 8) ** 2) : 0, clamp(.7 + sp * .07, .7, 1.45)); }
  // A voice freed or given to another vehicle: silence it, and forget which takes it was using
  function release(v) { v.mover = null; for (const k in v.keys) delete v.keys[k]; stopTwo(v); setEngineBuffer(v, null); v.road.stop(); v.roll.stop(); v.motor.stop(); }
  function refresh() {
    if (!init || !ac) return;
    const c = ctx.camera.position, foot = ctx.mode === 'walk' && !ctx.driver, t = ac.currentTime;
    ctx.movers.near(c.x, c.z, 67, nearby);
    let people = 0, count = 0;
    const camY = Math.max(0, c.y - 2);
    for (let i = 0; i < nearby.length; i++) {
      const m = nearby[i], dx = m.x - c.x, dz = m.z - c.z;
      const distance = Math.sqrt(dx * dx + dz * dz + camY * camY);
      if (m.kind === 'ped') { if (!m.hidden && m.fade !== 0 && distance < 34) people += 1 - distance / 34; continue; }
      const vx = m.vx || 0, vz = m.vz || 0, speed = Math.sqrt(vx * vx + vz * vz), ref = m.ref;
      if (ref?.slot || ref?.burnt || ref?.mode === 3 && !ref.driver || distance > 65) continue;
      if (m.kind === 'bike' && speed < .5) continue;
      if (m.kind === 'moto' && m.ref !== 'player' && ref?.driver === false) continue;                 // left there: engine off
      const q = candidatePool[count] || (candidatePool[count] = { m: null, distance: 0, speed: 0, used: false });
      q.m = m; q.distance = distance; q.speed = speed; q.used = false; candidates[count] = q; count++;
    }
    candidates.length = count;
    candidates.sort(byDistance);
    if (count > voices.length) { count = voices.length; candidates.length = count; }
    for (let vi = 0; vi < voices.length; vi++) {
      const v = voices[vi];
      if (!v.mover) { v.cand = null; continue; }
      let q = null;
      for (let ci = 0; ci < count; ci++) { const cand = candidates[ci]; if (cand.m === v.mover && !cand.used) { q = cand; break; } }
      if (q) { q.used = true; v.cand = q; }
      else { v.cand = null; release(v); smooth(v.gain.gain, 0, ac, .16); }
    }
    for (let ci = 0; ci < count; ci++) {
      const q = candidates[ci]; if (q.used) continue;
      let free = null;
      for (let vi = 0; vi < voices.length; vi++) { const v = voices[vi]; if (!v.mover) { free = v; break; } }
      if (!free) break;
      free.mover = q.m; free.cand = q; q.used = true; free.prevSpeed = q.speed;
    }
    for (let vi = 0; vi < voices.length; vi++) {
      const v = voices[vi]; if (!v.mover) continue;
      const q = v.cand; if (!q) continue;
      const key = engineKey(q.m), spec = ENGINE[key] || ENGINE.hatch, bike = key === 'bike' || key === 'ebike', tram = key === 'tram';
      motor(v, bike && electric(q.m) ? q : null);
      if (key === 'scooter' || key === 'moto') { twoWheeler(v, q, key, t); continue; }
      if (v.two) stopTwo(v);
      if (bike) { smooth(v.pan.pan,listen(q.m.x,q.m.z).pan,ac,.12); setEngineBuffer(v, null); v.road.set(0); v.roll.set(q.speed > .6 ? .7 * clamp(q.speed / 6, 0, 1) / (1 + (q.distance / 7) ** 2) : 0, .8 + q.speed * .05, .2); continue; }
      v.roll.set(0);
      const family = tram ? 'tramRun' : (key === 'bus' || key === 'artic' || key === 'trolley' || key === 'lorry' || key === 'coach' || key === 'van') ? 'engineBus' : 'engineCar';
      const take = v.keys[family] ||= chooseLoop(family); setEngineBuffer(v, buffers[take] || null, take);
      if (!v.src) continue;
      const dt = Math.max(.05, t - (v.at || 0)), accel = clamp((q.speed - v.prevSpeed) / dt, -8, 8); v.prevSpeed = q.speed; v.at = t;
      let rev;
      if (tram) rev = clamp(.16 + q.speed * .045, .16, 1.05);
      else {
        const g = spec.gears; let i = 1; while (i < g.length - 1 && q.speed > g[i]) i++;
        const f = clamp((q.speed - g[i - 1]) / (g[i] - g[i - 1]), 0, 1), throttle = q.speed < .3 ? .04 : clamp(.3 + clamp(accel * .22, 0, .7), .1, 1);
        rev = clamp(.12 + f * .72 + throttle * .26, .1, 1.08);
      }
      const mine = q.m.ref === 'player' && ctx.traffic?.driving; if (mine?.v?.t.gears && ctx.driver === mine.api) { rev = v.rev = mine.rev; if (mine.v.dmg > .7) rev = v.rev *= .82 + Math.random() * .22; }      // the player's own gearbox, and a damaged engine that stumbles
      v.rev += (rev - v.rev) * .32;
      let rate;
      if (tram) rate = .58 + v.rev * 1.15;
      else rate = .72 + v.rev * 2.55;
      rate *= (spec.pitch || 1) * (1 + Math.sin(t * 17 + v.phase) * .012);
      smooth(v.src.playbackRate, rate, ac, .045);
      smooth(v.tone.frequency, 260 + v.rev * 1350 + q.speed * 18, ac, .08);
      const amp = (spec.gain || 1) * (.30 + Math.min(q.speed / 18, 1) * .5 + v.rev * .22) / (1 + (q.distance / 9) ** 2);
      smooth(v.gain.gain, amp, ac, .09);
      v.road.set(!tram && q.speed > 1 ? Math.min(q.speed / 20, 1) * .28 / (1 + (q.distance / 8) ** 2) : 0, .85 + q.speed * .012, .2);
      smooth(v.pan.pan, listen(q.m.x, q.m.z).pan, ac, .12);
    }
    // Crowd: two different recordings breathing against one another, one of them changed now and then
    const target = clamp(people / 42, 0, 1) * (foot ? 1 : .62);
    crowdLevel += (target - crowdLevel) * .22;
    if (!crowd && crowdLevel > .01) crowd = [0, 1].map(() => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.Q.value = .35; f.connect(buses?.sfx || master); return { f, bed: looper('crowd', f) }; });
    if (crowd) {
      const breath = .84 + .16 * Math.sin(t * .31 + 1.3);
      const wa = .5 + .5 * Math.sin(t * .05 + .6), wb = 1 - wa;
      for (let i = 0; i < crowd.length; i++) {
        const cbed = crowd[i];
        cbed.bed.set(crowdLevel * (i ? wb : wa) * breath * 1.45, .97 + .035 * Math.sin(t * .023 + i * 2), .3);
        if ((i ? wb : wa) < .02 || cbed.bed.key && cbed.bed.key === crowd[1 - i].bed.key) cbed.bed.stop();
        smooth(cbed.f.frequency, 1600 + 450 * Math.sin(t * .071 + i * 2), ac, .4);
      }
    }
    windBed.set(ctx.falling ? Math.min(.9, ctx.falling / 40) : clamp((c.y - 8) / 180 + ctx.player.speed / 65 - .05, 0, .3) * .5, 1, ctx.falling ? .1 : .4);
  }
  // The speakers young people bring out at night: each plays a techno loop of its own, the two nearest are heard
  const boxes = [null, null], nearSpeakers = [null, null];
  function speakers() {
    const c = ctx.camera.position, list = ctx.nightlife?.speakers;
    let s0 = null, s1 = null, d0 = 0, d1 = 0;
    if (list) for (let i = 0; i < list.length; i++) {
      const sp = list[i], dx = sp.x - c.x, dz = sp.z - c.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d >= 58) continue;
      if (!s0 || d < d0) { s1 = s0; d1 = d0; s0 = sp; d0 = d; }
      else if (!s1 || d < d1) { s1 = sp; d1 = d; }
    }
    nearSpeakers[0] = s0; nearSpeakers[1] = s1; const nn = s0 ? (s1 ? 2 : 1) : 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]; if (!b?.sp) continue;
      let keep = false; for (let j = 0; j < nn; j++) if (nearSpeakers[j] === b.sp) { keep = true; break; }
      if (!keep) b.sp = null;
    }
    for (let j = 0; j < nn; j++) {
      const sp = nearSpeakers[j]; let b = null;
      for (let i = 0; i < boxes.length; i++) if (boxes[i]?.sp === sp) { b = boxes[i]; break; }
      if (!b) {
        let i = -1; for (let k = 0; k < boxes.length; k++) if (!boxes[k]?.sp) { i = k; break; }
        if (i < 0) continue;
        const pan = boxes[i]?.pan || ac.createStereoPanner(); pan.connect(buses?.music || master);
        b = boxes[i] ||= { pan, bed: looper('beat', pan) };
        b.bed.stop(); b.sp = sp;
      }
    }
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]; if (!b) continue;
      if (!b.sp) { b.bed.set(0); continue; }
      const l = listen(b.sp.x, b.sp.z), loud = Math.max(0, 1 - l.distance / 58), pan = l.pan; smooth(b.pan.pan, pan, ac, .1); b.bed.set(.7 * loud * loud);
    }
  }
  function hornKind(e) {
    let kind = e.by === 'player' ? (ctx.traffic?.driving.v?.t?.kind || (ctx.transit?.driving ? (ctx.transit.driving.r.type.tram ? 'tram' : 'bus') : 'car')) : (e.by?.t?.kind || e.by?.kind || 'bus');
    if (kind === 'bike') return 'bike'; if (kind === 'tram') return 'tram'; if (e.by === 'player' && ctx.traffic?.driving.v?.t?.n === 'coach') return 'bus'; if (BUS_LIKE.test(kind)) return 'bus'; if (kind === 'van') return 'van'; return 'car';
  }
  // The player's horn: a loop for as long as it is held. The player's own 'horn' events are only for those who hear it.
  const HELD = { bike: 'bell', tram: 'hornTram', bus: 'hornBus', van: 'hornCar2', car: 'hornCar' }, playerEvent = { by: 'player' };
  const loops = {}; let held = null;
  // The steady middle of a horn take, its end crossfaded into what precedes its start: no click and no gap at the seam. A bell just rings again.
  function sustain(key) {
    if (key.startsWith('bell')) return buffers[key]; if (loops[key]) return loops[key];
    const b = buffers[key], d = b.getChannelData(0), sr = b.sampleRate, w = Math.round(sr * .01), rms = [];
    for (let i = 0; i + w <= d.length; i += w) { let q = 0; for (let j = i; j < i + w; j++) q += d[j] * d[j]; rms.push(Math.sqrt(q / w)); }
    const top = Math.max(...rms); let from = 0, len = 0;
    for (let i = 0, s = 0; i < rms.length; i++) { if (rms[i] < top * .3) s = i + 1; else if (i - s + 1 > len) { len = i - s + 1; from = s; } }
    const fade = Math.round(Math.min(len * w * .25, sr * .05)), a = from * w + fade; let n = len * w - fade, best = -Infinity;
    for (let m = n, low = Math.max(fade, n - Math.round(sr * .03)); m >= low; m--) { let xy = 0, yy = 1e-9; for (let j = 0; j < fade; j += 2) { const y = d[a + m - fade + j]; xy += d[a - fade + j] * y; yy += y * y; } const c = xy / Math.sqrt(yy); if (c > best) { best = c; n = m; } }      // the two ends in phase
    const out = ac.createBuffer(b.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c), o = out.getChannelData(c); o.set(x.subarray(a, a + n)); for (let j = 0; j < fade; j++) { const t = (j + 1) / fade; o[n - fade + j] = o[n - fade + j] * (1 - t) + x[a - fade + j] * t; } }
    // even out the loudness inside the loop, or its swell would pulse at every turn
    for (let c = 0; c < out.numberOfChannels; c++) { const o = out.getChannelData(c), r = []; for (let i = 0; i < n; i += w) { let q = 0; const m = Math.min(w, n - i); for (let j = i; j < i + m; j++) q += o[j] * o[j]; r.push(Math.sqrt(q / m)); } const mean = r.reduce((x, y) => x + y, 0) / r.length, k = r.map(x => clamp(mean / (x || mean), .5, 2)); for (let j = 0; j < n; j++) { const u = j / w - .5, i = Math.floor(u), f = u - i, at = v => k[(v + k.length) % k.length]; o[j] = clamp(o[j] * (at(i) * (1 - f) + at(i + 1) * f), -1, 1); } }
    return loops[key] = out;
  }
  ctx.bus.on('hornhold', e => {
    if (!e.on) { if (!held) return; const { s, g } = held, t = ac.currentTime; held = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .05); s.stop(t + .06); return; }
    if (!init || muted || document.hidden) return;
    const l = listen(e.x, e.z), [group, level] = HORNS[HELD[hornKind(playerEvent)]], peak = level * .85 / (1 + (l.distance / 10) ** 2), pan = l.pan;
    if (held) { smooth(held.g.gain, peak, ac, .08); smooth(held.p.pan, pan, ac, .08); return; }
    const key = hornTake(group, 'player'); if (!key) return;
    stats.played[group] = (stats.played[group] || 0) + 1;
    const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(), t = ac.currentTime; s.buffer = sustain(key); s.loop = true; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .015); s.connect(g).connect(p).connect(buses?.vehicles || master); s.start(t); held = { s, g, p };
  });
  ctx.bus.on('horn', e => { if (e.by === 'player') return; const k = hornKind(e); pulse(k === 'bike' ? 'bell' : k === 'tram' ? 'hornTram' : k === 'bus' ? 'hornBus' : k === 'van' ? 'hornCar2' : 'hornCar', .85, e, e); });
  let lastProp = -1;
  ctx.bus.on('propbreak', e => { if (!ac || muted || document.hidden) return; if (ctx.propAudio) { ctx.propAudio.knock(e); return; } if (ac.currentTime - lastProp < .07) return; lastProp = ac.currentTime; pulse('prop', Math.min(1, e.speed / 8), e, e); });
  ctx.bus.on('crash', e => { if (!ac || ac.currentTime - lastCrash < .12) return; lastCrash = ac.currentTime; pulse('crash', Math.min(1, (e.speed || e.v || 5) / 10), e, e); });
  // Somebody knocked down: the blow (unless a punch or a bumper has just sounded it) and then the cry. The event is read
  // now, the sound made just after, once whoever caused it has had its say.
  ctx.bus.on('pedhit', e => {
    if (!ac) return; const hit = { x: e.x, z: e.z, woman: e.woman, age: e.age }, vx = e.vx || 0, vz = e.vz || 0, s = Math.sqrt(vx * vx + vz * vz);
    queueMicrotask(() => { if (ac.currentTime - punchAt > .05 && ac.currentTime - thudAt > .05) pulse('body', Math.min(1, s / 7), hit); voice('pain', hit); });
  });
  ctx.bus.on('fear', e => { if (Math.random() < .5) voice('scream', e); });
  ctx.bus.on('impact', e => { const vx = e.vx || 0, vz = e.vz || 0; if (!ac || ac.currentTime - lastImpact < .25 || Math.sqrt(vx * vx + vz * vz) < 3) return; if (e.by === 'ped') { lastImpact = ac.currentTime; pulse('punch', .6, e); } });
  // A gulp or a bite, close to the ear
  function sip(drink) { if (!init || muted || !ac) return; if (drink) { sample('gulp', .3, 1, .07, 0, 0, null, null, .05); sample('gulp', .3, 1, .07, 0, 0, null, null, .55); } else sample('bite', .35, 1, .07, 0, 0, null, null, .05); }
  // Music from loudspeakers at a place: louder and fuller nearby, only the bass from far away. tracks = [{ url, dur, bpm }] play
  // in random order, one at a time, streamed. The set goes on while nobody listens: coming back finds it further along.
  function music(tracks, x, z, reach = 130) {
    const now = () => performance.now() / 1000, shuffle = last => { const o = tracks.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } if (o.length > 1 && o[0] === last) o.push(o.shift()); return o; };
    let order = shuffle(-1), at = 0, since = null, el = null, lp, gain, pan, an, bins, node, blob = null, asked = 0, failed = 0;   // since: when the current track began
    const track = () => tracks[order[at]];
    function next() { const was = order[at]; if (++at >= order.length) { order = shuffle(was); at = 0; } }
    const m = { x, z, on: false, set(on) { if (on === m.on) return; m.on = on; if (on) begin(); else end(); },
      get time() { return el ? el.currentTime : 0; }, get bpm() { return track().bpm; } };
    // Start the current track from `offset` seconds. A jump into the middle needs the whole file as a blob (the local server
    // has no range requests, so a plain stream cannot seek); from the top it just streams.
    async function load(offset) {
      const e = el, id = ++asked, url = track().url; let src = url;
      if (offset > 1) try { const r = await fetch(url); if (r.ok) src = URL.createObjectURL(await r.blob()); } catch {}
      if (e !== el || id !== asked) { if (src !== url) URL.revokeObjectURL(src); return; }
      if (blob) URL.revokeObjectURL(blob); blob = src === url ? null : src;
      e.src = src; if (blob) e.addEventListener('loadedmetadata', () => { if (id === asked) e.currentTime = offset; }, { once: true });
      e.play().catch(noop);
    }
    function skip() { next(); since = now(); load(0); }
    function begin() {
      if (el || !ac) return;
      since ??= now(); while (now() - since >= track().dur - 2) { since += track().dur; next(); }
      el = new window.Audio(); el.preload = 'auto'; node = ac.createMediaElementSource(el); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; gain = ac.createGain(); gain.gain.value = 0; pan = ac.createStereoPanner(); an = ac.createAnalyser(); an.fftSize = 512; bins = new Uint8Array(an.frequencyBinCount); node.connect(an); node.connect(lp).connect(gain).connect(pan).connect(buses?.music || master);
      el.onended = skip; el.onerror = () => { if (++failed < tracks.length) skip(); }; el.onplaying = () => { failed = 0; };
      load(Math.max(0, now() - since));
    }
    function end() { if (!el) return; const e = el, g = gain, n = node, b = blob; el = null; blob = null; e.onended = e.onerror = e.onplaying = null; g.gain.setTargetAtTime(0, ac.currentTime, .3); setTimeout(() => { e.pause(); e.removeAttribute('src'); e.load(); n.disconnect(); if (b) URL.revokeObjectURL(b); }, 1500); }
    m.tick = () => { if (!m.on) return 0; if (!el) begin(); if (!el || !ac) return 0; listen(x, z); const d = loc.distance, panPos = loc.pan, near = Math.max(0, 1 - d/reach), k = ac.currentTime, loud = near*near*.95/(1 + (d/38)**2); ctx.audioMix.venue(tracks[0].url, loud); if (!el.paused && el.currentTime > 0) since = now() - el.currentTime; else if (el.src && el.paused && !el.ended && !el.error && !document.hidden) el.play().catch(noop); gain.gain.setTargetAtTime(loud * ctx.audioMix.now().venue, k, .15); lp.frequency.setTargetAtTime(d < 18 ? 18000 : Math.max(170, 18000*Math.exp(-(d-18)/14)), k, .15); pan.pan.setTargetAtTime(panPos*Math.min(1, d/12), k, .1); an.getByteFrequencyData(bins); return (bins[1]+bins[2])/510; };
    return m;
  }
  const pause = on => { paused = on; if (ac) (on ? ac.suspend() : ac.resume()).catch(() => {}); };
  ctx.audio = { pause, sip, music, start, setEnabled, play: pulse, prop: propSound, bus: name => (buses && buses[name]) || master || null, volumes: getVolumes, get engines() { return voices.filter(v => v.two).map(v => ({ kind: v.two.kind, takes: v.two.takes, player: v.mover?.ref === 'player', ...v.two.state, doppler: v.doppler, pops: v.two.pops, gain: v.gain.gain.value, levels: v.two.levels })); }, get context() { return ac; }, get output() { return master; }, get enabled() { return !muted; }, get level() { return muted || paused || document.hidden ? 0 : .58; }, get state() { return ac?.state || 'waiting'; }, get loaded() { return Object.keys(buffers).length; }, groups: ALL, stats };
  onVolumes(() => { if (!ac || !buses) return; for (const name of ['sfx', 'vehicles', 'music', 'radio']) { const gain = buses[name].gain; if (ac.state === 'running') smooth(gain, volume(name), ac, .05); else { gain.cancelScheduledValues(ac.currentTime); gain.setValueAtTime(volume(name), ac.currentTime); } } });
  ctx.propAudio ||= createPropAudio(ctx);
  ctx.audioMix = createAudioMix(ctx);
  return dt => {
    if (!init || muted || document.hidden || ac.state !== 'running') return;
    if ((elapsed += dt) >= (ctx.traffic?.driving?.v && ctx.driver ? .06 : .12)) { elapsed = 0; refresh(); tyres(); fire(); speakers(); }
    if (ctx.mode === 'walk' && (!ctx.driver || ctx.driver.steps) && ctx.player.lift < .08 && ctx.player.speed > .5 && !(ctx.player.slide && ctx.player.slide.out === null)) {
      stepT += dt * Math.min(3.6, 1.3 + ctx.player.speed * .28); if (stepT >= 1) { stepT -= 1; pulse('step', .48); }
    } else stepT = 0;
  };
}
