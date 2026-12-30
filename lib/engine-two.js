// Two-wheeler engines. A small rpm model (CVT for scooters, a gearbox with a clutch for motorbikes) drives two layers that
// never repeat audibly, long "beds" built from random overlapping grains of real recordings (idle and riding, one of
// several takes each), and recorded exhaust pops on the overrun. Nothing here touches the game state; rpm() and bed() are pure.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = (dt, tau) => 1 - Math.exp(-dt / tau), smoothstep = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// idle and ride name the families of recordings; idleF0, f0 and ref set how the pitch follows the revs
export const TWO = {
  scooter: { idle0: 1700, red: 8600, ref: 5600, f0: 65.7, idle: 'scooterIdle', idleF0: 18.4, ride: 'scooterRide', gain: 1, cvt: true },
  moto: { idle0: 1250, red: 9200, ref: 5200, f0: 108.8, idle: 'motoIdle', idleF0: 30, ride: 'motoRide', gain: 1.1, gears: [0, 9, 17, 25, 34, 43] },
};
export const engineState = spec => ({ rpm: spec.idle0, load: 0, gear: 1, cut: 0, wander: 0 });

// One step. speed in m/s, throttle 0..1 (0 = closed). gear and cut come from the player's own gearbox when given.
export function rpm(s, spec, { speed, throttle, dt, gear, cut }) {
  // one bad number must not leave the engine stuck for good
  if (!Number.isFinite(speed)) speed = 0; if (!Number.isFinite(throttle)) throttle = 0; if (!Number.isFinite(dt)) dt = .05; if (!Number.isFinite(s.rpm)) Object.assign(s, engineState(spec));
  const thr = clamp(throttle, 0, 1), open = thr > .06; let target, tau, pulled = false;
  if (spec.cvt) {
    // the variator holds the engine in its power band while speed builds; only near top speed do the revs follow the wheel
    if (open) { target = Math.max(3900 + thr * 2000 + speed * 75, speed * 355); tau = target > s.rpm ? .32 : .45; }
    else { target = speed > 2.5 ? spec.idle0 + speed * 185 : spec.idle0; tau = .5; }
  } else {
    const G = spec.gears;
    let g = s.gear;
    if (gear) g = gear;
    else if (g < G.length - 1 && speed / G[g] * 8200 > 5400 + thr * 2600) g++;
    else if (g > 1 && speed / G[g] * 8200 < 2900) g--;
    if (g !== s.gear) { if (g > s.gear) s.cut = .18; s.gear = g; }
    s.cut = Math.max(cut ?? 0, s.cut - dt); pulled = s.cut > 0;
    target = Math.max(spec.idle0, speed / G[g] * 8200);
    if (open && speed < 6) target = Math.max(target, spec.idle0 + thr * 3000 * (1 - speed / 12));      // clutch slipping to move off
    if (!open && speed < 3.5) target = spec.idle0;                                                       // lever pulled in
    if (pulled) target = Math.max(spec.idle0, speed / G[g] * 8200); tau = pulled ? .07 : target > s.rpm ? .11 : .2;
  }
  s.rpm += (Math.min(target, spec.red) - s.rpm) * ease(dt, tau);
  s.load += ((pulled || !open ? 0 : thr) - s.load) * ease(dt, pulled ? .03 : .09);
  s.wander += (Math.random() * 2 - 1) * Math.sqrt(dt) * .02 - s.wander * ease(dt, 1.5);       // the slight unsteadiness of a real engine
  return s;
}

// A seamless loop of `seconds` made of random grains of x, each aligned on the previous one so the pulses do not cancel.
// As a generator it can be made a slice at a time (every step is well under a millisecond); bed() makes it in one go.
export function* bedSteps(x, rate, seconds, random = Math.random) {
  const n = Math.floor(seconds * rate), fade = Math.floor(.14 * rate), search = Math.floor(.035 * rate), out = new Float32Array(n);
  const room = grain => Math.max(1, x.length - grain - fade - 2 * search), SPAN = 3 * 64;
  let prev = -1, pos = 0;
  while (pos < n) {
    let hop = Math.floor((.45 + random() * .6) * rate); if (n - pos - hop < .45 * rate) hop = n - pos;
    let from = search + Math.floor(random() * room(hop));
    if (prev >= 0) {                                   // WSOLA: the offset nearby that best continues the previous grain
      const best = { c: -Infinity, at: from };
      for (let d = -search; d <= search; d += SPAN) { align(x, prev, from, d, Math.min(search, d + SPAN - 3), fade, best); yield; }
      from = Math.max(0, best.at);
    }
    for (let i = 0; i < hop + fade; i++) {             // linear fades between aligned grains; the last one wraps onto the first
      const w = i < fade ? i / fade : i >= hop ? 1 - (i - hop) / fade : 1; out[(pos + i) % n] += (x[from + i] || 0) * w;
    }
    prev = from + hop; pos += hop; yield;
  }
  return out;
}
function align(x, prev, from, first, last, fade, best) {
  for (let d = first; d <= last; d += 3) { let p = 0, e = 1e-9; for (let i = 0; i < fade; i += 4) { const b = x[from + d + i] || 0; p += (x[prev + i] || 0) * b; e += b * b; } const c = p / Math.sqrt(e); if (c > best.c) { best.c = c; best.at = from + d; } }
}
export function bed(x, rate, seconds, random) {
  const steps = bedSteps(x, rate, seconds, random); let step; do step = steps.next(); while (!step.done);
  return step.value;
}

export function engineBank(ac, buffers, popTake) {
  const made = {}, jobs = new Map();
  const buffer = data => { const b = ac.createBuffer(1, data.length, ac.sampleRate); b.copyToChannel(data, 0); return b; };
  // The bed of one take, made the first time it is wanted, a couple of milliseconds at a time between the frames.
  const make = (key, seconds) => {
    if (made[key] || jobs.has(key)) return;
    jobs.set(key, bedSteps(buffers[key].getChannelData(0), ac.sampleRate, seconds));      // the samples are held by the job: the sound bank may drop the take
    if (jobs.size === 1) setTimeout(work, 0);
  };
  function work() {
    const [key, steps] = jobs.entries().next().value, began = performance.now(); let step;
    try { do step = steps.next(); while (!step.done && performance.now() - began < 2); if (step.done) made[key] = buffer(step.value); }
    catch (e) { console.warn('engine sound', key, e); step = { done: true }; }
    if (step.done) jobs.delete(key);
    if (jobs.size) setTimeout(work, 12);
  }
  function start(kind, output, idleKey, rideKey) {
    const spec = TWO[kind];
    // a bed already built no longer needs its source recording (which the sound bank may have dropped from its cache)
    if ((!made[idleKey] && !buffers[idleKey]) || (!made[rideKey] && !buffers[rideKey])) return null;
    if (!made[idleKey] || !made[rideKey]) { make(idleKey, 13.7); make(rideKey, 19.3); return null; }      // silent until both are ready
    const nodes = [], sources = [], mix = ac.createGain(); mix.connect(output); nodes.push(mix);
    const layer = buf => {
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0;
      s.connect(g).connect(mix); s.start(0, Math.random() * buf.duration); sources.push(s); nodes.push(s, g); return { s, g };
    };
    const e = { kind, spec, takes: [idleKey, rideKey], state: engineState(spec), popAt: 0, pops: 0, levels: {} };
    const idle = layer(made[idleKey]), ride = layer(made[rideKey]);
    const set_ = (p, v, t = .05) => { if (Number.isFinite(v)) p.setTargetAtTime(v, ac.currentTime, t); };
    function pop(level) {                              // unburnt fuel going off in the exhaust
      const b = popTake(); if (!b) return;
      const now = ac.currentTime + Math.random() * .05, s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = b; s.playbackRate.value = .85 + Math.random() * .35; g.gain.value = level * (.5 + Math.random());
      s.connect(g).connect(mix); s.start(now); s.onended = () => { s.disconnect(); g.disconnect(); };
    }
    // input: what rpm() takes; doppler: playback factor for a passing machine
    e.update = (input, doppler = 1) => {
      const st = rpm(e.state, spec, input), L = st.load, r = st.rpm * (1 + st.wander), hz = r * spec.f0 / spec.ref, up = Math.max(smoothstep((r - spec.idle0 * 1.15) / (spec.idle0 * 1.3)), smoothstep(L * 1.8)), rev = clamp((r - spec.idle0) / (spec.red - spec.idle0), 0, 1);
      set_(idle.s.playbackRate, clamp(hz / spec.idleF0, .85, 1.8) * doppler);
      set_(ride.s.playbackRate, clamp(r / spec.ref, .5, 1.8) * doppler);
      // gas open: the engine pulling; shut: coasting, or idling. The levels object is reused, never reallocated per frame.
      const lv = e.levels, idleLevel = Math.cos(up * Math.PI / 2) * .95, rideLevel = Math.sin(up * Math.PI / 2) * (.3 + L * .95 + rev * .14);
      lv.idle = idleLevel; lv.ride = rideLevel;
      set_(idle.g.gain, idleLevel); set_(ride.g.gain, rideLevel);
      if (L < .08 && r > spec.idle0 * 2.1 && ac.currentTime > e.popAt) { e.popAt = ac.currentTime + .15 + Math.random() * .5; if (Math.random() < .4) { e.pops++; pop(.1 + rev * .25); } }
      return st;
    };
    e.stop = (after = .5) => { const at = ac.currentTime + after; mix.gain.setTargetAtTime(0, ac.currentTime, after / 4); for (const s of sources) s.stop(at); sources[0].onended = () => { for (const n of nodes) n.disconnect(); }; };
    return e;
  }
  return { start };
}
