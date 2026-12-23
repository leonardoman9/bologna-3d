// Real CC0 recordings in sounds/ (see sounds/CREDITS.txt) drive horns, crowds, engines, impacts and footsteps.
// Engines loop a real idle recording and change pitch through simulated gearboxes; the crowd mixes two long recordings.
const FILES = {
  hornCar: 'horn-car.mp3', hornCar2: 'horn-car2.mp3', hornBus: 'horn-bus.mp3', hornTram: 'horn-tram.mp3', bell: 'bell-bike.mp3',
  crowd1: 'crowd-1.mp3', crowd2: 'crowd-2.mp3',
  engineCar1: 'engine-car-1.mp3', engineCar2: 'engine-car-2.mp3', engineMoto: 'engine-moto.mp3', engineScooter: 'engine-scooter.mp3', engineBus: 'engine-bus.mp3', tramRun: 'tram-run.mp3',
  crash1: 'crash-1.mp3', crash2: 'crash-2.mp3', glass: 'glass.mp3', punch: 'punch.mp3', steps: 'steps.mp3', door: 'door.mp3', wood: 'wood.mp3',
};
// Shift points in m/s, from first to top gear. Crossing a threshold drops the revs: that is the gear change heard in the sound.
const ENGINE = {
  ferraresi: { gears: [0, 15, 27, 40, 54, 72], gain: 1.3, pitch: 1.16, car: 1 },
  mini: { gears: [0, 8.5, 15.5, 23, 31, 40], gain: 1.15, car: 1 }, hatch: { gears: [0, 9, 16, 24, 33, 42], gain: 1.15, car: 1 },
  saloon: { gears: [0, 10, 17.5, 25.5, 34, 44], gain: 1.2, car: 1 }, estate: { gears: [0, 9.5, 16.5, 24.5, 33, 42], gain: 1.15, car: 1 },
  suv: { gears: [0, 9, 15.5, 22.5, 30.5, 39], gain: 1.2, car: 1 },
  van: { gears: [0, 6.5, 11.5, 17, 23.5, 30], gain: 1.05, pitch: .94 },
  lorry: { gears: [0, 4.5, 8, 12, 16.5, 21.5, 27], gain: 1.05, pitch: .76 },
  bus: { gears: [0, 4.5, 8.5, 13, 18, 24], gain: 1.1, pitch: .80 }, artic: { gears: [0, 4.2, 7.8, 12, 16.5, 22], gain: 1.1, pitch: .80 },
  trolley: { gears: [0, 4.5, 8.5, 13, 18, 24], gain: 1.05, pitch: .82 },
  scooter: { gears: [0, 6, 12, 19], gain: .95, cvt: 1 }, moto: { gears: [0, 5, 10, 15, 21, 28], gain: 1.05 },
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
  let ac, master, white, wind, crowdA, crowdB, crowdLevel = 0, voices = [], muted = false, init = false, loading = false, elapsed = 0, stepT = 0, lastImpact = -1, lastCrash = -1;
  try { muted = localStorage.getItem('bologna-muted') === '1'; } catch {}
  const tools = document.getElementById('tools'), button = document.createElement('button'); button.id = 'audio-toggle'; if (tools) tools.append(button); else { button.hidden = true; document.body.append(button); }
  function label() { button.textContent = muted ? 'Sound off' : 'Sound on'; button.setAttribute('aria-pressed', String(!muted)); }
  label();

  async function loadSamples() {
    if (loading || Object.keys(buffers).length) return; loading = true;
    await Promise.all(Object.keys(FILES).map(async k => {
      try { const ab = raw[k] || await fetch(`sounds/${FILES[k]}`).then(r => r.ok ? r.arrayBuffer() : null); if (ab) buffers[k] = await ac.decodeAudioData(ab); } catch {}
    }));
    startCrowd(); loading = false;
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
  // Shaped noise for what has no recording. buzz = ripple of the mains in Hz
  function burst({ type, freq, to, q, gain, attack, decay, pan, buzz }) {
    const now = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = white; f.type = type; f.frequency.setValueAtTime(freq, now); if (to) f.frequency.exponentialRampToValueAtTime(to, now + decay); f.Q.value = q; p.pan.value = pan; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(.0003, gain), now + attack); g.gain.exponentialRampToValueAtTime(.0001, now + attack + decay);
    let node = f; if (buzz) { const m = ac.createGain(), o = ac.createOscillator(), d = ac.createGain(); m.gain.value = .5; d.gain.value = .5; o.type = 'square'; o.frequency.value = buzz; o.connect(d).connect(m.gain); o.start(now); o.stop(now + attack + decay); f.connect(m); node = m; }
    s.connect(f); node.connect(g).connect(p).connect(master); s.start(now, Math.random() * 1.2); s.stop(now + attack + decay + .05);
  }
  // The player's own tyres: squeal while they slide, scraping along a wall, the roar of a fire
  let squeal = null, scrape = null, blaze = null;
  function tyres() {
    const D = ctx.traffic?.driving, v = D?.v, two = v?.t.kind === 'bike'; if (!squeal) { if (!v) return; squeal = loop(ac, white, 'bandpass', 950, master); squeal.tone.Q.value = 9; const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 11; squeal.b = b; squeal.source.connect(b).connect(squeal.gain); scrape = loop(ac, white, 'bandpass', 2300, master); scrape.tone.Q.value = 1.4; blaze = loop(ac, white, 'lowpass', 420, master); }
    const s = v && ctx.driver ? D.slip || 0 : 0, sp = v ? Math.hypot(v.vx, v.vz) : 0, t = ac.currentTime; smooth(squeal.gain.gain, s > .3 && !two ? Math.min(1, (s - .2) * 1.5) * Math.min(1, sp / 5 + .3) * .5 : 0, ac, .05); const f = 720 + sp * 14 + s * 160 + Math.sin(t * 31) * 30; smooth(squeal.tone.frequency, f, ac, .04); smooth(squeal.b.frequency, f * 1.52, ac, .04);
    smooth(scrape.gain.gain, v && D.grind > 2 ? Math.min(.2, D.grind * .012) : 0, ac, .04); let near = 1e9; for (const q of ctx.fx?.burning || []) near = Math.min(near, listen(q.x, q.z).distance); smooth(blaze.gain.gain, near < 60 ? .22 / (1 + (near / 9) ** 2) * (.8 + .2 * Math.sin(t * 9)) : 0, ac, .12);
  }
  function pulse(kind, intensity = 1, position) {
    if (!init || muted || document.hidden) return;
    const now = ac.currentTime, loc = position ? listen(position.x, position.z) : { distance: 0, pan: 0 };
    if (loc.distance > 90) return;
    const loud = clamp(intensity, .12, 1) / (1 + (loc.distance / 10) ** 2), pan = loc.pan, lr = .96 + Math.random() * .08;
    const horn = { hornCar: ['hornCar', .46], hornCar2: ['hornCar2', .42], hornBus: ['hornBus', .55], hornTram: ['hornTram', .46], bell: ['bell', .42] }[kind];
    if (horn) { oneShot(horn[0], { gain: horn[1] * loud, rate: lr, pan }); return; }
    if (kind === 'crash') {
      const glassy = Math.random() < .45;
      if (!oneShot(glassy ? 'crash2' : 'crash1', { gain: (glassy ? .55 : .75) * loud, rate: .9 + Math.random() * .2, pan, dur: glassy ? 1.5 : .65 }) || Math.random() < .3) oneShot('glass', { gain: .32 * loud, rate: lr, pan, dur: .7 });
      return;
    }
    if (kind === 'thud') {                     // a body against bodywork: deep, short, with the sheet metal giving way
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(95, now); o.frequency.exponentialRampToValueAtTime(34, now + .16); g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.9 * loud, now + .008); g.gain.exponentialRampToValueAtTime(.0001, now + .3); o.connect(g).connect(master); o.start(now); o.stop(now + .32);
      oneShot('punch', { gain: .95 * loud, rate: .55 + Math.random() * .1, pan, dur: .4 }); oneShot('crash1', { gain: .45 * loud, rate: .7, pan, dur: .28, filter: { freq: 900 } }); return;
    }
    if (kind === 'glass') { oneShot('glass', { gain: .4 * loud, rate: lr, pan, dur: .9 }); return; }
    if (kind === 'curb') { oneShot('crash1', { gain: .2 * loud, rate: .55 + Math.random() * .1, pan, dur: .16, filter: { freq: 340 } }); return; }      // a tyre bumping over the kerb: only the dull part of a knock
    if (kind === 'snap') {                     // trolley pole jumping off the wire: a crack, then the buzz of the arc
      oneShot('crash1', { gain: .5 * loud, rate: 1.9, pan, dur: .2, filter: { type: 'highpass', freq: 900 } }); burst({ type: 'bandpass', freq: 3400, q: .8, gain: .3 * loud, attack: .004, decay: .4, pan, buzz: 100 }); return;
    }
    if (kind === 'boom') { burst({ type: 'lowpass', freq: 900, to: 60, q: .5, gain: 1.5 * loud, attack: .006, decay: 1.9, pan }); burst({ type: 'bandpass', freq: 1500, to: 300, q: .4, gain: .55 * loud, attack: .002, decay: .35, pan }); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, now); o.frequency.exponentialRampToValueAtTime(26, now + .7); g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.95 * loud, now + .015); g.gain.exponentialRampToValueAtTime(.0001, now + 1); o.connect(g).connect(master); o.start(now); o.stop(now + 1.05); oneShot('glass', { gain: .4 * loud, pan, dur: 1.1 }); oneShot('crash2', { gain: .5 * loud, rate: .7, pan, dur: 1.4 }); return; }
    if (kind === 'prop') { if (!oneShot('wood', { gain: .5 * loud, rate: .85 + Math.random() * .3, pan, dur: .5 })) oneShot('crash1', { gain: .3 * loud, pan, dur: .35 }); return; }
    if (kind === 'punch') { if (!oneShot('punch', { gain: .62 * loud, rate: .95 + Math.random() * .1, pan, dur: .3 })) return; return; }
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
      candidates.push({ m, distance, speed });
    }
    candidates.sort((a, b) => a.distance - b.distance); candidates.length = Math.min(candidates.length, voices.length);
    for (const v of voices) {
      let q = candidates.find(q => q.m === v.mover && !q.used);
      if (q) q.used = true; else { v.mover = null; smooth(v.gain.gain, 0, ac, .16); smooth(v.roadGain.gain, 0, ac, .2); }
    }
    for (const q of candidates) if (!q.used) { const v = voices.find(v => !v.mover); if (!v) break; v.mover = q.m; q.used = true; v.prevSpeed = q.speed; }
    for (const v of voices) {
      if (!v.mover) continue;
      const q = candidates.find(q => q.m === v.mover); if (!q) continue;
      const key = engineKey(q.m), spec = ENGINE[key] || ENGINE.hatch, bike = key === 'bike' || key === 'ebike', tram = key === 'tram';
      if (bike) { smooth(v.pan.pan,listen(q.m.x,q.m.z).pan,ac,.12); setEngineBuffer(v, null); smooth(v.gain.gain, 0, ac, .12); smooth(v.roadGain.gain, .55 * clamp(q.speed / 6, 0, 1) / (1 + (q.distance / 7) ** 2), ac, .2); smooth(v.roadFilter.frequency, 950 + q.speed * 55, ac, .2); continue; }
      const bufKey = tram ? 'tramRun' : key === 'scooter' ? 'engineScooter' : key === 'moto' ? 'engineMoto' : (key === 'bus' || key === 'artic' || key === 'trolley' || key === 'lorry' || key === 'van') ? 'engineBus' : (v.variant ? 'engineCar2' : 'engineCar1');
      setEngineBuffer(v, buffers[bufKey] || null);
      if (!v.src) continue;
      const dt = Math.max(.05, t - (v.at || 0)), accel = clamp((q.speed - v.prevSpeed) / dt, -8, 8); v.prevSpeed = q.speed; v.at = t;
      let rev;
      if (tram) rev = clamp(.16 + q.speed * .045, .16, 1.05);
      else if (spec.cvt) rev = clamp(.12 + q.speed / 14, .12, 1.1);
      else {
        const g = spec.gears; let i = 1; while (i < g.length - 1 && q.speed > g[i]) i++;
        const f = clamp((q.speed - g[i - 1]) / (g[i] - g[i - 1]), 0, 1), throttle = q.speed < .3 ? .04 : clamp(.3 + clamp(accel * .22, 0, .7), .1, 1);
        rev = clamp(.12 + f * .72 + throttle * .26, .1, 1.08);
      }
      const mine = q.m.ref === 'player' && ctx.traffic?.driving; if (mine?.v?.t.gears && ctx.driver === mine.api) { rev = v.rev = mine.rev; if (mine.v.dmg > .7) rev = v.rev *= .82 + Math.random() * .22; }      // the player's own gearbox, and a damaged engine that stumbles
      v.rev += (rev - v.rev) * .32;
      let rate;
      if (tram) rate = .58 + v.rev * 1.15;
      else if (spec.cvt) rate = .92 + v.rev * 2.05;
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
    smooth(wind.gain.gain, clamp((c.y - 8) / 180 + ctx.player.speed / 65, 0, .3) * .12, ac, .4);
  }
  function speakerBeat(sp) { if (!init || muted || document.hidden) return; const loc = listen(sp.x, sp.z); if (loc.distance > 58) return; const loud = Math.max(0, 1 - loc.distance / 58), now = ac.currentTime, pan = ac.createStereoPanner(); pan.pan.value = loc.pan; pan.connect(master);
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(105, now); o.frequency.exponentialRampToValueAtTime(44, now + .16); og.gain.setValueAtTime(.0001, now); og.gain.exponentialRampToValueAtTime(.32 * loud * loud, now + .012); og.gain.exponentialRampToValueAtTime(.0001, now + .24); o.connect(og).connect(pan); o.start(now); o.stop(now + .26);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain(); s.buffer = white; f.type = 'highpass'; f.frequency.value = 1400; ng.gain.setValueAtTime(.11 * loud * loud, now); ng.gain.exponentialRampToValueAtTime(.0001, now + .08); s.connect(f).connect(ng).connect(pan); s.start(now, Math.random() * 2, .1); s.stop(now + .11);
    const b = ac.createOscillator(), bg = ac.createGain(); b.type = 'triangle'; b.frequency.setValueAtTime(sp.freq || 220, now + .1); bg.gain.setValueAtTime(.0001, now + .1); bg.gain.exponentialRampToValueAtTime(.1 * loud * loud, now + .13); bg.gain.exponentialRampToValueAtTime(.0001, now + .34); b.connect(bg).connect(pan); b.start(now + .1); b.stop(now + .36); }
  function hornKind(e) {
    let kind = e.by === 'player' ? (ctx.traffic?.driving.v?.t?.kind || (ctx.transit?.driving ? (ctx.transit.driving.r.type.tram ? 'tram' : 'bus') : 'car')) : (e.by?.t?.kind || e.by?.kind || 'bus');
    if (kind === 'bike') return 'bike'; if (kind === 'tram') return 'tram'; if (/bus|artic|trolley|lorry/.test(kind)) return 'bus'; if (kind === 'van') return 'van'; return 'car';
  }
  ctx.bus.on('horn', e => { const k = hornKind(e); pulse(k === 'bike' ? 'bell' : k === 'tram' ? 'hornTram' : k === 'bus' ? 'hornBus' : k === 'van' ? 'hornCar2' : 'hornCar', .85, e); });
  ctx.bus.on('propbreak', e => pulse('prop', Math.min(1, e.speed / 8), e));
  ctx.bus.on('crash', e => { if (!ac || ac.currentTime - lastCrash < .12) return; lastCrash = ac.currentTime; pulse('crash', Math.min(1, (e.speed || e.v || 5) / 10), e); });
  ctx.bus.on('impact', e => { if (!ac || ac.currentTime - lastImpact < .25 || Math.hypot(e.vx || 0, e.vz || 0) < 3) return; if (e.by === 'ped') { lastImpact = ac.currentTime; pulse('punch', .6, e); } });
  // A gulp or a bite, close to the ear
  function sip(drink) { if (!init || muted || !ac) return; const now = ac.currentTime; if (drink) for (const d of [.05, .42]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(190, now+d); o.frequency.exponentialRampToValueAtTime(420, now+d+.05); o.frequency.exponentialRampToValueAtTime(130, now+d+.14); g.gain.setValueAtTime(.0001, now+d); g.gain.exponentialRampToValueAtTime(.11, now+d+.03); g.gain.exponentialRampToValueAtTime(.0001, now+d+.17); o.connect(g).connect(master); o.start(now+d); o.stop(now+d+.2); }
    else for (let i = 0; i < 9; i++) { const d = (i < 4 ? 0 : i < 7 ? .32 : .62) + Math.random()*.09, s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = white; q.type = 'bandpass'; q.frequency.value = 900 + Math.random()*2200; q.Q.value = 1.2; g.gain.setValueAtTime(.13*(i < 4 ? 1 : .5), now+d); g.gain.exponentialRampToValueAtTime(.0001, now+d+.05); s.connect(q).connect(g).connect(master); s.start(now+d, Math.random()*2, .06); } }
  // Music from loudspeakers at a place: louder and fuller nearby, only the bass from far away. update({ gain }) is called by its owner.
  function music(url, x, z, reach = 130) {
    const m = { x, z, on: false, level: null, set(on) { if (on === m.on) return; m.on = on; if (on) begin(); else end(); }, get time() { return el ? el.currentTime : 0; } }; let el = null, node, lp, gain, pan, an, bins;
    function begin() { if (el || !ac) return; el = new window.Audio(url); el.loop = true; el.preload = 'auto'; node = ac.createMediaElementSource(el); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; gain = ac.createGain(); gain.gain.value = 0; pan = ac.createStereoPanner(); an = ac.createAnalyser(); an.fftSize = 512; bins = new Uint8Array(an.frequencyBinCount); node.connect(an); node.connect(lp).connect(gain).connect(pan).connect(master); el.play().catch(() => {}); }
    function end() { if (!el) return; const e = el, g = gain, n = node; el = null; g.gain.setTargetAtTime(0, ac.currentTime, .3); setTimeout(() => { e.pause(); e.src = ''; n.disconnect(); }, 1500); }
    m.tick = () => { if (!m.on) return 0; if (!el) begin(); if (!el || !ac) return 0; const L = listen(x, z), d = L.distance, near = Math.max(0, 1 - d/reach), k = ac.currentTime; if (el.paused && !document.hidden) el.play().catch(() => {}); gain.gain.setTargetAtTime(near*near*.95/(1 + (d/38)**2), k, .15); lp.frequency.setTargetAtTime(d < 18 ? 18000 : Math.max(170, 18000*Math.exp(-(d-18)/14)), k, .15); pan.pan.setTargetAtTime(L.pan*Math.min(1, d/12), k, .1); an.getByteFrequencyData(bins); return (bins[1]+bins[2])/510; };
    return m;
  }
  ctx.audio = { sip, music, play: pulse, get enabled() { return !muted; }, get state() { return ac?.state || 'waiting'; }, get loaded() { return Object.keys(buffers).length; } };
  let beatT = 0, noteI = 0; const NOTES = [196, 220, 247, 294, 262, 220, 175, 196];
  return dt => {
    if (!init || muted || document.hidden || ac.state !== 'running') return;
    if ((elapsed += dt) >= (ctx.traffic?.driving?.v && ctx.driver ? .06 : .12)) { elapsed = 0; refresh(); tyres(); }
    beatT += dt; if (beatT > .37) { beatT = 0; const list = ctx.nightlife?.speakers; if (list?.length) { const near = list.map(sp => [Math.hypot(sp.x - ctx.camera.position.x, sp.z - ctx.camera.position.z), sp]).filter(q => q[0] < 58).sort((a, b) => a[0] - b[0]).slice(0, 2); for (const [, sp] of near) { sp.freq = NOTES[(noteI + Math.round(sp.x)) % NOTES.length]; speakerBeat(sp); } noteI++; } }
    if (ctx.mode === 'walk' && !ctx.driver && ctx.player.lift < .08 && ctx.player.speed > .5) {
      stepT += dt * Math.min(3.6, 1.3 + ctx.player.speed * .28); if (stepT >= 1) { stepT -= 1; pulse('step', .48); }
    } else stepT = 0;
  };
}
