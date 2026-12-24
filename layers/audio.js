// Real CC0 recordings in sounds/ (see sounds/CREDITS.txt) drive horns, crowds, engines, impacts and footsteps.
// Car and bus engines loop a real idle recording and change pitch through simulated gearboxes; scooters and motorbikes
// have their own layered synth (lib/engine-two.js). The crowd mixes two long recordings.
import { engineBank, TWO } from '../lib/engine-two.js';
import { createPropAudio } from '../lib/prop-audio.js';
const FILES = {
  hornCar: 'horn-car.mp3', hornCar2: 'horn-car2.mp3', hornBus: 'horn-bus.mp3', hornTram: 'horn-tram.mp3', bell: 'bell-bike.mp3',
  crowd1: 'crowd-1.mp3', crowd2: 'crowd-2.mp3',
  engineCar1: 'engine-car-1.mp3', engineCar2: 'engine-car-2.mp3', engineMoto: 'engine-moto.mp3', scooterIdle: 'scooter-idle.mp3', scooterRide: 'scooter-ride.mp3', motoRide: 'moto-ride.mp3', engineBus: 'engine-bus.mp3', tramRun: 'tram-run.mp3',
  crash1: 'crash-1.mp3', crash2: 'crash-2.mp3', glass: 'glass.mp3', punch: 'punch.mp3', steps: 'steps.mp3', door: 'door.mp3', wood: 'wood.mp3',
};
// Families of takes: one is picked at random each time, never the same twice in a row. A number n means name-1 ... name-n.
const series = (name, n, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => `${name}-${i + from}`);
const GROUPS = {
  punch: ['punch', ...series('punch', 7)], body: series('body', 4),
  screamF: series('scream-f', 6), screamM: series('scream-m', 6), painF: series('pain-f', 6), painM: series('pain-m', 7),
  knock: series('knock', 3), crunch: ['crash1', ...series('crunch', 4)], smash: ['crash2', ...series('smash', 2)], pole: series('pole', 4),
  plastic: series('plastic', 3), wood: ['wood', 'wood-2'], glass: ['glass', ...series('glass', 5, 2)],
  // Loose props and furniture, by material and event (lib/prop-audio.js)
  woodHit: series('wood-hit', 4), woodSlide: series('wood-slide', 1), woodRoll: series('wood-roll', 1), woodBreak: series('wood-break', 2),
  metalHit: series('metal-hit', 4), metalSlide: series('metal-slide', 2), metalRoll: series('metal-roll', 2),
  plasticHit: series('plastic-hit', 2), plasticDrop: series('plastic-drop', 2), plasticSlide: series('plastic-slide', 1), plasticRoll: series('plastic-roll', 1),
  ceramicHit: series('ceramic-hit', 2), ceramicBreak: series('ceramic-break', 2), ceramicRoll: series('ceramic-roll', 1),
  cardHit: series('card-hit', 3), cardSlide: series('card-slide', 2), paper: series('paper-rustle', 1),
  stoneHit: [...series('stone-hit', 3), 'concreteHit'], stoneRubble: series('stone-rubble', 2), stoneSlide: series('stone-slide', 2),
  rubberHit: series('rubber-hit', 2), rubberBounce: series('rubber-bounce', 2),
  clothHit: series('cloth-hit', 1), clothRustle: series('cloth-rustle', 1), clothFlap: series('cloth-flap', 1),
};
const PROP_FILE = { concreteHit: 'concrete-hit-1' };
for (const [k, f] of Object.entries(PROP_FILE)) FILES[k] = `${f}.mp3`;
for (const list of Object.values(GROUPS)) for (const k of list) FILES[k] ||= `${k}.mp3`;
// What a knocked over prop is made of, by its type
const MATERIAL = [[/lamp|pole|post|sign|bollard|signal|umbrella|rack|poster/, 'pole'], [/box|cone|bin/, 'plastic'], [/kiosk|shelter|phone/, 'glass'], [/planter|flower|fountain/, 'knock']];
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
function smooth(param, value, ac, time = .16) { if (Number.isFinite(value)) param.setTargetAtTime(value, ac.currentTime, time); }
function noise(ac, seconds, make, sampleRate = ac.sampleRate) {
  const b = ac.createBuffer(1, Math.floor(sampleRate * seconds), sampleRate), data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = make(i / sampleRate, i);
  return b;
}
function loop(ac, buffer, filter, frequency, output) {
  const source = ac.createBufferSource(), tone = ac.createBiquadFilter(), gain = ac.createGain();
  source.buffer = buffer; source.loop = true; tone.type = filter; tone.frequency.value = frequency; gain.gain.value = 0;
  source.connect(tone).connect(gain).connect(output); source.start(); return { source, tone, gain };
}

export async function add(ctx) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const raw = {};                                // fetch the small sound files while the map is still loading
  for (const [k, f] of Object.entries(FILES)) fetch(`sounds/${f}`).then(r => r.ok ? r.arrayBuffer() : null).then(ab => { if (ab) raw[k] = ab; }).catch(() => {});
  const buffers = {};
  let ac, master, white, wind, crowdA, crowdB, crowdLevel = 0, voices = [], muted = false, init = false, loading = false, elapsed = 0, engines = null, stepT = 0, lastImpact = -1, lastCrash = -1;
  try { muted = localStorage.getItem('bologna-muted') === '1'; } catch {}
  const tools = document.getElementById('tools'), button = document.createElement('button'); button.id = 'audio-toggle'; if (tools) tools.append(button); else { button.hidden = true; document.body.append(button); }
  function label() { button.textContent = muted ? 'Sound off' : 'Sound on'; button.setAttribute('aria-pressed', String(!muted)); }
  label();

  async function loadSamples() {
    if (loading || Object.keys(buffers).length) return; loading = true;
    await Promise.all(Object.keys(FILES).map(async k => {
      try { const ab = raw[k] || await fetch(`sounds/${FILES[k]}`).then(r => r.ok ? r.arrayBuffer() : null); if (ab) buffers[k] = await ac.decodeAudioData(ab); } catch {}
    }));
    startCrowd(); engines = engineBank(ac, buffers, white); setTimeout(() => engines.prepare(), 0); loading = false;
  }
  function startCrowd() {                        // two long different crowd recordings, slowly mixed against each other
    if (!buffers.crowd1 || !buffers.crowd2 || crowdA) return;
    const mk = (buf, rate) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * Math.max(.1, buf.duration - .2));
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.Q.value = .35; const g = ac.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); return { s, f, g }; };
    crowdA = mk(buffers.crowd1, .93 + Math.random() * .13); crowdB = mk(buffers.crowd2, .94 + Math.random() * .12);
  }
  function makeVoice(i) {
    const gain = ac.createGain(); gain.gain.value = 0; const pan = ac.createStereoPanner();
    const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 700; tone.Q.value = .5;
    const srcGain = ac.createGain(); srcGain.gain.value = 1;
    tone.connect(srcGain).connect(gain); gain.connect(pan).connect(master);
    const road = ac.createBufferSource(); road.buffer = white; road.loop = true; road.start(0, Math.random() * 3);
    const roadFilter = ac.createBiquadFilter(); roadFilter.type = 'bandpass'; roadFilter.frequency.value = 800; roadFilter.Q.value = .6;
    const roadGain = ac.createGain(); roadGain.gain.value = 0; road.connect(roadFilter).connect(roadGain).connect(gain);
    return { src: null, buf: null, tone, srcGain, gain, pan, road, roadFilter, roadGain, mover: null, prevSpeed: 0, rev: 0, variant: i % 2, phase: Math.random() * 6 };
  }
  function start() {
    if (!ac) {
      ac = new Audio(); master = ac.createGain(); const limiter = ac.createDynamicsCompressor(); master.gain.value = muted ? 0 : .58; master.connect(limiter).connect(ac.destination);
      white = noise(ac, 3, () => Math.random() * 2 - 1);
      wind = loop(ac, white, 'lowpass', 340, master);
      voices = Array.from({ length: ctx.touch ? 5 : 10 }, (_, i) => makeVoice(i));
      init = true; loadSamples();
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  // Browser autoplay rules permit audio after a real interaction. Keep the toggle persistent.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (!muted) start(); }, { passive: true });
  button.addEventListener('click', () => { muted = !muted; try { localStorage.setItem('bologna-muted', muted ? '1' : '0'); } catch {} label(); if (!muted) start(); if (ac) smooth(master.gain, muted ? 0 : .58, ac, .04); });
  document.addEventListener('visibilitychange', () => { if (ac && document.hidden) { smooth(master.gain, 0, ac, .05); } else if (ac && !muted) smooth(master.gain, .58, ac, .07); });

  const direction = new ctx.THREE.Vector3(), nearby = [], candidates = [];
  function listen(x, z) {
    const c = ctx.camera.position; ctx.camera.getWorldDirection(direction); const dx = x - c.x, dz = z - c.z, distance = Math.hypot(dx, dz, Math.max(0, c.y - 2));
    const pan = clamp((dx * -direction.z + dz * direction.x) / Math.max(5, Math.hypot(dx, dz)), -1, 1);
    return { distance, pan };
  }
  // One real sample, enveloped at both ends so repeated shots never click.
  function oneShot(key, { gain = .3, rate = 1, offset = 0, dur = null, pan = 0, filter = null } = {}) {
    const buf = buffers[key]; if (!buf) return false;
    const now = ac.currentTime, length = Math.max(.05, Math.min(dur ?? buf.duration, buf.duration - offset - .01));
    const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    let node = s, f = null;
    if (filter) { f = ac.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq || 1500; f.Q.value = filter.q ?? .7; s.connect(f); node = f; }
    const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan; node.connect(g).connect(p).connect(master);
    const peak = Math.max(.0003, gain), release = Math.min(.09, length * .3);
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + Math.min(.02, length * .2));
    g.gain.setValueAtTime(peak, now + Math.max(.02, length - release)); g.gain.exponentialRampToValueAtTime(.0001, now + length);
    s.start(now, Math.max(0, Math.min(offset, buf.duration - .02))); s.stop(now + length + .04);
    return true;
  }
  const last = {};
  function pick(group) {
    const list = GROUPS[group].filter(k => buffers[k]); if (!list.length) return null;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && list[i] === last[group]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    return last[group] = list[i];
  }
  // A take from a family, with a little jitter of pitch and level
  function sample(group, { gain = .3, rate = 1, jitter = .07, ...o } = {}) {
    const key = pick(group); if (!key) return false;
    stats.played[group] = (stats.played[group] || 0) + 1; stats.last = key;
    return oneShot(key, { ...o, gain: gain * (.85 + Math.random() * .3), rate: rate * (1 + (Math.random() * 2 - 1) * jitter) });
  }
  // A prop recording, placed at (x, z) and attenuated by distance. Used by lib/prop-audio.js; silent when muted or not started.
  function propSound(group, x, z, { gain = .5, rate = 1, jitter = .08, filter = null, offset = 0, dur = null } = {}) {
    if (!init || muted || document.hidden || !GROUPS[group]) return false;
    const loc = listen(x, z); if (loc.distance > 60) return false;
    const loud = clamp(gain, 0, 1.5) / (1 + (loc.distance / 10) ** 2);
    if (loud < .012) return false;
    return sample(group, { gain: loud, rate, jitter, pan: loc.pan, filter, offset, dur });
  }
  // A crash: what is heard depends on how hard, against what, and how heavy
  function crash(speed, loud, pan, info) {
    const rate = (info?.mass || 0) > 4000 ? .82 : 1, post = info?.post || info?.kind === 'post';
    if (post) sample('pole', { gain: .55 * loud, rate, pan });
    if (speed < 6) { sample('knock', { gain: .7 * loud, rate, pan }); if (speed > 4.5 && !post) sample('crunch', { gain: .25 * loud, rate: rate * 1.1, pan }); return; }
    if (speed < 11) { sample('crunch', { gain: .72 * loud, rate, pan }); if (!post) sample('knock', { gain: .35 * loud, rate: rate * .85, pan }); if (Math.random() < .2) sample('glass', { gain: .2 * loud, pan }); return; }
    sample('smash', { gain: .8 * loud, rate, pan }); sample('crunch', { gain: .4 * loud, rate: rate * .8, pan }); if (Math.random() < .65) sample('glass', { gain: .35 * loud, pan });
  }
  // Voices: screams of fright and cries of pain, the person's own sex, a few at a time so a crowd never shouts in chorus
  const voiceEnds = []; let nextScream = 0, nextPain = 0, punchAt = -1, thudAt = -1;
  function voice(type, e) {
    if (!init || muted || document.hidden || ac.state !== 'running') return;
    const now = ac.currentTime, fear = type === 'scream';
    for (let i = voiceEnds.length - 1; i >= 0; i--) if (voiceEnds[i] <= now) voiceEnds.splice(i, 1);
    if (now < (fear ? nextScream : nextPain) || voiceEnds.length >= (fear ? 2 : 3)) return;
    const loc = listen(e.x, e.z); if (loc.distance > 50) return;
    const woman = e.woman ?? Math.random() < .5, group = type + (woman ? 'F' : 'M');
    if (!sample(group, { gain: (fear ? .42 : .55) / (1 + (loc.distance / 13) ** 2), rate: e.age === 0 ? 1.22 : 1, jitter: .06, pan: loc.pan })) return;
    voiceEnds.push(now + Math.min(1.7, buffers[stats.last].duration));
    if (fear) nextScream = now + .5 + Math.random() * .9; else nextPain = now + .16;
  }
  const stats = { played: {}, last: '' };
  // Shaped noise for what has no recording. buzz = ripple of the mains in Hz
  function burst({ type, freq, to, q, gain, attack, decay, pan, buzz }) {
    const now = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = white; f.type = type; f.frequency.setValueAtTime(freq, now); if (to) f.frequency.exponentialRampToValueAtTime(to, now + decay); f.Q.value = q; p.pan.value = pan; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(.0003, gain), now + attack); g.gain.exponentialRampToValueAtTime(.0001, now + attack + decay);
    let node = f; if (buzz) { const m = ac.createGain(), o = ac.createOscillator(), d = ac.createGain(); m.gain.value = .5; d.gain.value = .5; o.type = 'square'; o.frequency.value = buzz; o.connect(d).connect(m.gain); o.start(now); o.stop(now + attack + decay); f.connect(m); node = m; }
    s.connect(f); node.connect(g).connect(p).connect(master); s.start(now, Math.random() * 1.2); s.stop(now + attack + decay + .05);
  }
  // The player's own tyres: squeal while they slide, scraping along a wall, the roar of a fire
  let squeal = null, scrape = null, blaze = null;
  function tyres() {
    const D = ctx.traffic?.driving, v = D?.v, two = v?.t.kind === 'bike'; if (!squeal) { if (!v) return; squeal = loop(ac, white, 'bandpass', 950, master); squeal.tone.Q.value = 9; const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 11; squeal.b = b; squeal.source.connect(b).connect(squeal.gain); scrape = loop(ac, white, 'bandpass', 2300, master); scrape.tone.Q.value = 1.4; }
    const s = v && ctx.driver ? D.slip || 0 : 0, sp = v ? Math.hypot(v.vx, v.vz) : 0, t = ac.currentTime; smooth(squeal.gain.gain, s > .3 && !two ? Math.min(1, (s - .2) * 1.5) * Math.min(1, sp / 5 + .3) * .5 : 0, ac, .05); const f = 720 + sp * 14 + s * 160 + Math.sin(t * 31) * 30; smooth(squeal.tone.frequency, f, ac, .04); smooth(squeal.b.frequency, f * 1.52, ac, .04);
    smooth(scrape.gain.gain, v && D.grind > 2 ? Math.min(.2, D.grind * .012) : 0, ac, .04);
  }
  // what is on fire nearby roars and crackles, whether one is driving or not
  function fire() {
    let near = 1e9, at = null; const t = ac.currentTime;
    for (const list of [ctx.fx?.burning, ctx.fire?.fires]) for (const q of list || []) { const d = listen(q.x, q.z).distance; if (d < near) { near = d; at = q; } }
    if (!blaze) { if (!at) return; blaze = loop(ac, white, 'lowpass', 420, master); }
    smooth(blaze.gain.gain, near < 60 ? .24 / (1 + (near / 9) ** 2) * (.8 + .2 * Math.sin(t * 9)) : 0, ac, .12);
    if (near < 40) for (let i = 0; i < 2; i++) if (Math.random() < .45) burst({ type: 'bandpass', freq: 1400 + Math.random() * 2600, q: 2.5, gain: .2 / (1 + (near / 8) ** 2) * (.3 + Math.random()), attack: .002, decay: .015 + Math.random() * .05, pan: listen(at.x, at.z).pan });
  }
  function pulse(kind, intensity = 1, position, info) {
    if (init && kind === 'punch') punchAt = ac.currentTime; else if (init && kind === 'thud') thudAt = ac.currentTime;
    if (!init || muted || document.hidden) return;
    const now = ac.currentTime, loc = position ? listen(position.x, position.z) : { distance: 0, pan: 0 };
    if (loc.distance > 90) return;
    const loud = clamp(intensity, .12, 1) / (1 + (loc.distance / 10) ** 2), pan = loc.pan, lr = .96 + Math.random() * .08;
    const horn = { hornCar: ['hornCar', .46], hornCar2: ['hornCar2', .42], hornBus: ['hornBus', .55], hornTram: ['hornTram', .46], bell: ['bell', .42] }[kind];
    if (horn) { oneShot(horn[0], { gain: horn[1] * loud, rate: lr, pan }); return; }
    if (kind === 'crash') { crash(info?.speed ?? intensity * 10, loud, pan, info); return; }
    if (kind === 'thud') {                     // a body against bodywork: deep, short, with the sheet metal giving way
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(95, now); o.frequency.exponentialRampToValueAtTime(34, now + .16); g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.9 * loud, now + .008); g.gain.exponentialRampToValueAtTime(.0001, now + .3); o.connect(g).connect(master); o.start(now); o.stop(now + .32);
      sample('body', { gain: .9 * loud, rate: .85, pan }); sample('knock', { gain: .5 * loud, rate: .8, pan }); return;
    }
    if (kind === 'glass') { sample('glass', { gain: .4 * loud, pan }); return; }
    if (kind === 'ring') {                     // ears ringing after a blast close by
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 3900; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.06 * clamp(intensity, .15, 1), now + .08); g.gain.exponentialRampToValueAtTime(.0001, now + 1.2 + 2 * intensity); o.connect(g).connect(master); o.start(now); o.stop(now + 3.4); return;
    }
    if (kind === 'rubble') {                   // masonry giving way, then bricks knocking down onto the pavement
      burst({ type: 'lowpass', freq: 900, to: 120, q: .5, gain: .8 * loud, attack: .01, decay: .5 + intensity * .8, pan }); sample('crunch', { gain: .4 * loud, rate: .55, pan });
      for (let i = 0, n = Math.round(intensity * 7); i < n; i++) setTimeout(() => sample('knock', { gain: (.1 + Math.random() * .16) * loud, rate: 1.1 + Math.random() * .7, pan, dur: .1, filter: { type: 'bandpass', freq: 700 + Math.random() * 900, q: 1 } }), 130 + Math.random() * 900);
      return;
    }
    if (kind === 'curb') { sample('knock', { gain: .2 * loud, rate: .55, pan, dur: .16, filter: { freq: 340 } }); return; }      // a tyre bumping over the kerb: only the dull part of a knock
    if (kind === 'snap') {                     // trolley pole jumping off the wire: a crack, then the buzz of the arc
      oneShot('crash1', { gain: .5 * loud, rate: 1.9, pan, dur: .2, filter: { type: 'highpass', freq: 900 } }); burst({ type: 'bandpass', freq: 3400, q: .8, gain: .3 * loud, attack: .004, decay: .4, pan, buzz: 100 }); return;
    }
    if (kind === 'boom') { burst({ type: 'lowpass', freq: 900, to: 60, q: .5, gain: 1.5 * loud, attack: .006, decay: 1.9, pan }); burst({ type: 'bandpass', freq: 1500, to: 300, q: .4, gain: .55 * loud, attack: .002, decay: .35, pan }); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, now); o.frequency.exponentialRampToValueAtTime(26, now + .7); g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.95 * loud, now + .015); g.gain.exponentialRampToValueAtTime(.0001, now + 1); o.connect(g).connect(master); o.start(now); o.stop(now + 1.05); sample('glass', { gain: .4 * loud, pan }); sample('smash', { gain: .5 * loud, rate: .7, pan }); return; }
    if (kind === 'prop') {
      const group = MATERIAL.find(m => m[0].test(info?.type || ''))?.[1] || 'wood';
      sample(group, { gain: .5 * loud, jitter: .13, pan }); if (group === 'glass') sample('knock', { gain: .35 * loud, pan }); return;
    }
    if (kind === 'punch') { sample('punch', { gain: .65 * loud, pan }); sample('body', { gain: .25 * loud, pan }); return; }
    if (kind === 'body') { sample('body', { gain: .8 * loud, pan }); return; }
    if (kind === 'step') {
      const buf = buffers.steps; if (buf) { const off = .1 + Math.random() * Math.max(.05, buf.duration - .45); oneShot('steps', { gain: (intensity || .5) * .5, rate: .88 + Math.random() * .22, offset: off, dur: .24 + Math.random() * .07, pan: 0, filter: { type: 'lowpass', freq: 1700 + Math.random() * 500, q: .4 } }); return; }
    }
    if (kind === 'door') { if (oneShot('door', { gain: .3 * loud, rate: .95 + Math.random() * .1, pan, dur: .72 })) return; }
    if (kind === 'swing') {
      // The punch whoosh is too soft and short to need a sample: filtered noise is enough.
      const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain(), p = ac.createStereoPanner();
      source.buffer = white; filter.type = 'bandpass'; filter.frequency.value = 1100; filter.Q.value = 1.2; p.pan.value = pan; gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.09 * loud, now + .02); gain.gain.exponentialRampToValueAtTime(.0001, now + .17);
      source.connect(filter).connect(gain).connect(p).connect(master); source.start(now, Math.random() * 2, .2); source.stop(now + .2); return;
    }
  }
  function engineKey(m) {
    const ref = m.ref === 'player' ? ctx.traffic?.driving.v : m.ref;
    if (ref?.r?.type) { const n = ref.r.type.name; return n === 'tram' ? 'tram' : n === 'artic' ? 'artic' : n === 'trolley' ? 'trolley' : n === 'mini' ? 'mini' : 'bus'; }
    if (m.kind === 'tram') return 'tram'; if (m.kind === 'bus') return 'bus'; if (m.kind === 'bike') return 'bike';
    return ref?.t?.n || (m.kind === 'car' ? 'hatch' : m.kind === 'moto' ? 'moto' : m.kind);
  }
  function setEngineBuffer(v, buf) {
    if (v.buf === buf) return; v.buf = buf;
    if (v.src) { try { v.src.stop(); } catch {} v.src = null; }
    if (!buf) return;
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = .8; s.connect(v.tone); s.start(0, Math.random() * Math.max(.05, buf.duration - .05)); v.src = s;
  }
  // A scooter or motorbike: the player's gas and gears, or for the others what their speed says; Doppler and distance
  function twoWheeler(v, q, kind, t) {
    if (v.two && (v.two.kind !== kind || v.two.mover !== q.m)) stopTwo(v);
    if (!v.two) { v.two = engines?.start(kind, v.tone); if (!v.two) return; v.two.mover = q.m; v.at = t; v.prevSpeed = q.speed; v.accel = 0; v.range = null; setEngineBuffer(v, null); }
    const dt = clamp(t - v.at, .02, .25); v.at = t; v.accel += (clamp((q.speed - v.prevSpeed) / dt, -8, 8) - v.accel) * .4; v.prevSpeed = q.speed;
    const D = ctx.traffic?.driving, mine = q.m.ref === 'player' && D?.v ? D : null, riding = mine && ctx.driver === mine.api;
    let throttle = q.speed < .4 && v.accel < .3 || v.accel < -.7 ? 0 : clamp(.3 + v.accel * .28, 0, 1), gear, cut, doppler = 1;
    if (mine) throttle = riding ? mine.gas : 0;
    let speed = q.speed; if (riding && mine.v.u < -.3) { speed = Math.min(speed, 1.5); throttle = .2; }     // backing up: just above idle
    if (riding && mine.v.t.gears) { gear = mine.gear; cut = Math.max(0, mine.cut || 0); }
    if (riding && mine.v.dmg > .7 && Math.random() < .35) throttle = 0;                          // a damaged engine that stumbles
    const c = ctx.camera.position, range = Math.hypot(q.m.x - c.x, q.m.z - c.z, c.y - 1);
    if (!mine && v.range !== null) { const vr = (range - v.range) / dt; v.vr += ((Math.abs(vr) < 60 ? vr : 0) - v.vr) * .35; doppler = clamp(343 / (343 + v.vr), .85, 1.18); } else v.vr = 0;
    v.range = range;
    const st = v.two.update({ speed, throttle, gear, cut, dt }, doppler), spec = TWO[kind];
    v.doppler = doppler;
    smooth(v.tone.frequency, (1100 + st.load * 3200 + st.rpm * .28) / (1 + q.distance / 40), ac, .07);
    smooth(v.gain.gain, ENGINE[kind].gain * spec.gain * (.48 + st.load * .34 + st.rpm / spec.red * .25) / (1 + (q.distance / 9) ** 2), ac, .09);
    smooth(v.roadGain.gain, .015 + Math.min(q.speed / 25, 1) * .1 / (1 + (q.distance / 8) ** 2), ac, .2);
    smooth(v.roadFilter.frequency, 300 + q.speed * 35, ac, .2);
    smooth(v.pan.pan, listen(q.m.x, q.m.z).pan, ac, .12);
  }
  function stopTwo(v) { v.two?.stop(); v.two = null; }
  // The electric bicycle: the thin whine of its hub motor, rising with speed; silent standing still or with a flat battery
  const electric = m => (m.ref === 'player' ? m.veh : m.ref)?.t?.n === 'ebike' && (m.ref === 'player' ? m.veh : m.ref).battery !== 0;
  function motor(v, q) {
    if (!v.motor) {
      if (!q) return;
      const gain = ac.createGain(), tone = ac.createBiquadFilter(), oscs = [['triangle', 1, 1], ['sine', 2.01, .45], ['sawtooth', .5, .12]].map(([type, k, level]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; g.gain.value = level; o.connect(g).connect(tone); o.start(); return [o, k]; });
      gain.gain.value = 0; tone.type = 'lowpass'; tone.frequency.value = 2600; tone.connect(gain).connect(v.pan); v.motor = { gain, oscs };
    }
    const sp = q ? q.speed : 0;
    for (const [o, k] of v.motor.oscs) smooth(o.frequency, (190 + sp * 62) * k, ac, .09);
    smooth(v.motor.gain.gain, q ? .16 * clamp((sp - .4) / 2.5, 0, 1) / (1 + (q.distance / 8) ** 2) : 0, ac, .12);
  }
  function refresh() {
    if (!init || !ac) return;
    const c = ctx.camera.position, foot = ctx.mode === 'walk' && !ctx.driver, t = ac.currentTime;
    ctx.movers.near(c.x, c.z, 67, nearby); candidates.length = 0; let people = 0;
    for (const m of nearby) {
      const distance = Math.hypot(m.x - c.x, m.z - c.z, Math.max(0, c.y - 2));
      if (m.kind === 'ped') { if (!m.hidden && m.fade !== 0 && distance < 34) people += 1 - distance / 34; continue; }
      const speed = Math.hypot(m.vx || 0, m.vz || 0), ref = m.ref;
      if (ref?.slot || ref?.burnt || ref?.mode === 3 && !ref.driver || distance > 65) continue;
      if (m.kind === 'bike' && speed < .5) continue;
      if (m.kind === 'moto' && m.ref !== 'player' && ref?.driver === false) continue;                 // left there: engine off
      candidates.push({ m, distance, speed });
    }
    candidates.sort((a, b) => a.distance - b.distance); candidates.length = Math.min(candidates.length, voices.length);
    for (const v of voices) {
      let q = candidates.find(q => q.m === v.mover && !q.used);
      if (q) q.used = true; else { v.mover = null; stopTwo(v); motor(v, null); smooth(v.gain.gain, 0, ac, .16); smooth(v.roadGain.gain, 0, ac, .2); }
    }
    for (const q of candidates) if (!q.used) { const v = voices.find(v => !v.mover); if (!v) break; v.mover = q.m; q.used = true; v.prevSpeed = q.speed; }
    for (const v of voices) {
      if (!v.mover) continue;
      const q = candidates.find(q => q.m === v.mover); if (!q) continue;
      const key = engineKey(q.m), spec = ENGINE[key] || ENGINE.hatch, bike = key === 'bike' || key === 'ebike', tram = key === 'tram';
      motor(v, bike && electric(q.m) ? q : null);
      if (key === 'scooter' || key === 'moto') { twoWheeler(v, q, key, t); continue; }
      if (v.two) stopTwo(v);
      if (bike) { smooth(v.pan.pan,listen(q.m.x,q.m.z).pan,ac,.12); setEngineBuffer(v, null); smooth(v.gain.gain, 0, ac, .12); smooth(v.roadGain.gain, .55 * clamp(q.speed / 6, 0, 1) / (1 + (q.distance / 7) ** 2), ac, .2); smooth(v.roadFilter.frequency, 950 + q.speed * 55, ac, .2); continue; }
      const bufKey = tram ? 'tramRun' : (key === 'bus' || key === 'artic' || key === 'trolley' || key === 'lorry' || key === 'coach' || key === 'van') ? 'engineBus' : (v.variant ? 'engineCar2' : 'engineCar1');
      setEngineBuffer(v, buffers[bufKey] || null);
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
      smooth(v.roadGain.gain, (tram ? .03 : .035) + Math.min(q.speed / 25, 1) * .11 / (1 + (q.distance / 8) ** 2), ac, .2);
      smooth(v.roadFilter.frequency, 300 + q.speed * 35, ac, .2);
      smooth(v.pan.pan, listen(q.m.x, q.m.z).pan, ac, .12);
    }
    // Crowd: two recordings breathing against one another; still audible with people around a square or street.
    const target = clamp(people / 42, 0, 1) * (foot ? 1 : .62);
    crowdLevel += (target - crowdLevel) * .22;
    if (crowdA && crowdB) {
      const breath = .84 + .16 * Math.sin(t * .31 + 1.3);
      const wa = .5 + .32 * Math.sin(t * .043 + .6) * Math.sin(t * .017 + 2.1), wb = 1 - wa;
      smooth(crowdA.g.gain, crowdLevel * wa * breath * 1.45, ac, .3); smooth(crowdB.g.gain, crowdLevel * wb * breath * 1.45, ac, .3);
      smooth(crowdA.f.frequency, 1550 + 450 * Math.sin(t * .071), ac, .4); smooth(crowdB.f.frequency, 1700 + 420 * Math.sin(t * .057 + 2), ac, .4);
      smooth(crowdA.s.playbackRate, .96 + .035 * Math.sin(t * .023 + 1), ac, .5); smooth(crowdB.s.playbackRate, .97 + .035 * Math.sin(t * .019 + 3), ac, .5);
    }
    smooth(wind.gain.gain, ctx.falling ? Math.min(.22, ctx.falling / 160) : clamp((c.y - 8) / 180 + ctx.player.speed / 65, 0, .3) * .12, ac, ctx.falling ? .1 : .4);
  }
  function speakerBeat(sp) { if (!init || muted || document.hidden) return; const loc = listen(sp.x, sp.z); if (loc.distance > 58) return; const loud = Math.max(0, 1 - loc.distance / 58), now = ac.currentTime, pan = ac.createStereoPanner(); pan.pan.value = loc.pan; pan.connect(master);
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(105, now); o.frequency.exponentialRampToValueAtTime(44, now + .16); og.gain.setValueAtTime(.0001, now); og.gain.exponentialRampToValueAtTime(.32 * loud * loud, now + .012); og.gain.exponentialRampToValueAtTime(.0001, now + .24); o.connect(og).connect(pan); o.start(now); o.stop(now + .26);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain(); s.buffer = white; f.type = 'highpass'; f.frequency.value = 1400; ng.gain.setValueAtTime(.11 * loud * loud, now); ng.gain.exponentialRampToValueAtTime(.0001, now + .08); s.connect(f).connect(ng).connect(pan); s.start(now, Math.random() * 2, .1); s.stop(now + .11);
    const b = ac.createOscillator(), bg = ac.createGain(); b.type = 'triangle'; b.frequency.setValueAtTime(sp.freq || 220, now + .1); bg.gain.setValueAtTime(.0001, now + .1); bg.gain.exponentialRampToValueAtTime(.1 * loud * loud, now + .13); bg.gain.exponentialRampToValueAtTime(.0001, now + .34); b.connect(bg).connect(pan); b.start(now + .1); b.stop(now + .36); }
  function hornKind(e) {
    let kind = e.by === 'player' ? (ctx.traffic?.driving.v?.t?.kind || (ctx.transit?.driving ? (ctx.transit.driving.r.type.tram ? 'tram' : 'bus') : 'car')) : (e.by?.t?.kind || e.by?.kind || 'bus');
    if (kind === 'bike') return 'bike'; if (kind === 'tram') return 'tram'; if (e.by === 'player' && ctx.traffic?.driving.v?.t?.n === 'coach') return 'bus'; if (/bus|artic|trolley|lorry/.test(kind)) return 'bus'; if (kind === 'van') return 'van'; return 'car';
  }
  // The player's horn: a loop for as long as it is held. The player's own 'horn' events are only for those who hear it.
  const HORNS = { bike: ['bell', .42], tram: ['hornTram', .46], bus: ['hornBus', .55], van: ['hornCar2', .42], car: ['hornCar', .46] };
  const loops = {}; let held = null;
  // The steady middle of a horn take, its end crossfaded into what precedes its start: no click and no gap at the seam. A bell just rings again.
  function sustain(key) {
    if (key === 'bell') return buffers.bell; if (loops[key]) return loops[key];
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
    const loc = listen(e.x, e.z), [key, level] = HORNS[hornKind({ by: 'player' })], peak = level * .85 / (1 + (loc.distance / 10) ** 2);
    if (held) { smooth(held.g.gain, peak, ac, .08); smooth(held.p.pan, loc.pan, ac, .08); return; }
    if (!buffers[key]) return;
    const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(), t = ac.currentTime; s.buffer = sustain(key); s.loop = true; p.pan.value = loc.pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .015); s.connect(g).connect(p).connect(master); s.start(t); held = { s, g, p };
  });
  ctx.bus.on('horn', e => { if (e.by === 'player') return; const k = hornKind(e); pulse(k === 'bike' ? 'bell' : k === 'tram' ? 'hornTram' : k === 'bus' ? 'hornBus' : k === 'van' ? 'hornCar2' : 'hornCar', .85, e); });
  let lastProp = -1;
  ctx.bus.on('propbreak', e => { if (!ac || muted || document.hidden) return; if (ctx.propAudio) { ctx.propAudio.knock(e); return; } if (ac.currentTime - lastProp < .07) return; lastProp = ac.currentTime; pulse('prop', Math.min(1, e.speed / 8), e, e); });
  ctx.bus.on('crash', e => { if (!ac || ac.currentTime - lastCrash < .12) return; lastCrash = ac.currentTime; pulse('crash', Math.min(1, (e.speed || e.v || 5) / 10), e, e); });
  // Somebody knocked down: the blow (unless a punch or a bumper has just sounded it) and then the cry. The event is read
  // now, the sound made just after, once whoever caused it has had its say.
  ctx.bus.on('pedhit', e => {
    if (!ac) return; const hit = { x: e.x, z: e.z, woman: e.woman, age: e.age }, s = Math.hypot(e.vx || 0, e.vz || 0);
    queueMicrotask(() => { if (ac.currentTime - punchAt > .05 && ac.currentTime - thudAt > .05) pulse('body', Math.min(1, s / 7), hit); voice('pain', hit); });
  });
  ctx.bus.on('fear', e => { if (Math.random() < .5) voice('scream', e); });
  ctx.bus.on('impact', e => { if (!ac || ac.currentTime - lastImpact < .25 || Math.hypot(e.vx || 0, e.vz || 0) < 3) return; if (e.by === 'ped') { lastImpact = ac.currentTime; pulse('punch', .6, e); } });
  // A gulp or a bite, close to the ear
  function sip(drink) { if (!init || muted || !ac) return; const now = ac.currentTime; if (drink) for (const d of [.05, .42]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(190, now+d); o.frequency.exponentialRampToValueAtTime(420, now+d+.05); o.frequency.exponentialRampToValueAtTime(130, now+d+.14); g.gain.setValueAtTime(.0001, now+d); g.gain.exponentialRampToValueAtTime(.11, now+d+.03); g.gain.exponentialRampToValueAtTime(.0001, now+d+.17); o.connect(g).connect(master); o.start(now+d); o.stop(now+d+.2); }
    else for (let i = 0; i < 9; i++) { const d = (i < 4 ? 0 : i < 7 ? .32 : .62) + Math.random()*.09, s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = white; q.type = 'bandpass'; q.frequency.value = 900 + Math.random()*2200; q.Q.value = 1.2; g.gain.setValueAtTime(.13*(i < 4 ? 1 : .5), now+d); g.gain.exponentialRampToValueAtTime(.0001, now+d+.05); s.connect(q).connect(g).connect(master); s.start(now+d, Math.random()*2, .06); } }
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
      e.play().catch(() => {});
    }
    function skip() { next(); since = now(); load(0); }
    function begin() {
      if (el || !ac) return;
      since ??= now(); while (now() - since >= track().dur - 2) { since += track().dur; next(); }
      el = new window.Audio(); el.preload = 'auto'; node = ac.createMediaElementSource(el); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; gain = ac.createGain(); gain.gain.value = 0; pan = ac.createStereoPanner(); an = ac.createAnalyser(); an.fftSize = 512; bins = new Uint8Array(an.frequencyBinCount); node.connect(an); node.connect(lp).connect(gain).connect(pan).connect(master);
      el.onended = skip; el.onerror = () => { if (++failed < tracks.length) skip(); }; el.onplaying = () => { failed = 0; };
      load(Math.max(0, now() - since));
    }
    function end() { if (!el) return; const e = el, g = gain, n = node, b = blob; el = null; blob = null; e.onended = e.onerror = e.onplaying = null; g.gain.setTargetAtTime(0, ac.currentTime, .3); setTimeout(() => { e.pause(); e.removeAttribute('src'); e.load(); n.disconnect(); if (b) URL.revokeObjectURL(b); }, 1500); }
    m.tick = () => { if (!m.on) return 0; if (!el) begin(); if (!el || !ac) return 0; const L = listen(x, z), d = L.distance, near = Math.max(0, 1 - d/reach), k = ac.currentTime; if (!el.paused && el.currentTime > 0) since = now() - el.currentTime; else if (el.src && el.paused && !el.ended && !el.error && !document.hidden) el.play().catch(() => {}); gain.gain.setTargetAtTime(near*near*.95/(1 + (d/38)**2), k, .15); lp.frequency.setTargetAtTime(d < 18 ? 18000 : Math.max(170, 18000*Math.exp(-(d-18)/14)), k, .15); pan.pan.setTargetAtTime(L.pan*Math.min(1, d/12), k, .1); an.getByteFrequencyData(bins); return (bins[1]+bins[2])/510; };
    return m;
  }
  ctx.audio = { sip, music, play: pulse, prop: propSound, get engines() { return voices.filter(v => v.two).map(v => ({ kind: v.two.kind, player: v.mover?.ref === 'player', ...v.two.state, doppler: v.doppler, pops: v.two.pops, gain: v.gain.gain.value, levels: v.two.levels })); }, get context() { return ac; }, get output() { return master; }, get enabled() { return !muted; }, get state() { return ac?.state || 'waiting'; }, get loaded() { return Object.keys(buffers).length; }, files: FILES, stats };
  ctx.propAudio ||= createPropAudio(ctx);
  let beatT = 0, noteI = 0; const NOTES = [196, 220, 247, 294, 262, 220, 175, 196];
  return dt => {
    if (!init || muted || document.hidden || ac.state !== 'running') return;
    if ((elapsed += dt) >= (ctx.traffic?.driving?.v && ctx.driver ? .06 : .12)) { elapsed = 0; refresh(); tyres(); fire(); }
    beatT += dt; if (beatT > .37) { beatT = 0; const list = ctx.nightlife?.speakers; if (list?.length) { const near = list.map(sp => [Math.hypot(sp.x - ctx.camera.position.x, sp.z - ctx.camera.position.z), sp]).filter(q => q[0] < 58).sort((a, b) => a[0] - b[0]).slice(0, 2); for (const [, sp] of near) { sp.freq = NOTES[(noteI + Math.round(sp.x)) % NOTES.length]; speakerBeat(sp); } noteI++; } }
    if (ctx.mode === 'walk' && (!ctx.driver || ctx.driver.steps) && ctx.player.lift < .08 && ctx.player.speed > .5) {
      stepT += dt * Math.min(3.6, 1.3 + ctx.player.speed * .28); if (stepT >= 1) { stepT -= 1; pulse('step', .48); }
    } else stepT = 0;
  };
}
