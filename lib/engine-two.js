// Two-wheeler engines. A small rpm model (CVT for scooters, a gearbox with a clutch for motorbikes) drives layers that
// never repeat audibly: long "beds" built from random overlapping grains of real recordings, a pulse train with
// cycle-to-cycle jitter locked to the revs, intake noise that follows the throttle, and pops on the overrun.
// Nothing here touches the game state; rpm(), bed() and pulses() are pure.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = (dt, tau) => 1 - Math.exp(-dt / tau), smoothstep = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// k = firing frequency per rpm, matched to the f0 of the riding recording at `ref` rpm
export const TWO = {
  scooter: { idle: 1700, red: 8600, ref: 5600, f0: 65.7, idleKey: 'scooterIdle', idleF0: 18.4, rideKey: 'scooterRide', gain: 1, cvt: true },
  moto: { idle: 1250, red: 9200, ref: 5200, f0: 108.8, idleKey: 'engineMoto', idleF0: 30, rideKey: 'motoRide', gain: 1.1, gears: [0, 9, 17, 25, 34, 43] },
};
export const engineState = spec => ({ rpm: spec.idle, load: 0, gear: 1, cut: 0, wander: 0 });

// One step. speed in m/s, throttle 0..1 (0 = closed). gear and cut come from the player's own gearbox when given.
export function rpm(s, spec, { speed, throttle, dt, gear, cut }) {
  const thr = clamp(throttle, 0, 1), open = thr > .06; let target, tau, pulled = false;
  if (spec.cvt) {
    // the variator holds the engine in its power band while speed builds; only near top speed do the revs follow the wheel
    if (open) { target = Math.max(3900 + thr * 2000 + speed * 75, speed * 355); tau = target > s.rpm ? .32 : .45; }
    else { target = speed > 2.5 ? spec.idle + speed * 185 : spec.idle; tau = .5; }
  } else {
    const G = spec.gears, lock = g => speed / G[g] * 8200;
    let g = s.gear;
    if (gear) g = gear;
    else if (g < G.length - 1 && lock(g) > 5400 + thr * 2600) g++;
    else if (g > 1 && lock(g) < 2900) g--;
    if (g !== s.gear) { if (g > s.gear) s.cut = .18; s.gear = g; }
    s.cut = Math.max(cut ?? 0, s.cut - dt); pulled = s.cut > 0;
    target = Math.max(spec.idle, lock(g));
    if (open && speed < 6) target = Math.max(target, spec.idle + thr * 3000 * (1 - speed / 12));      // clutch slipping to move off
    if (!open && speed < 3.5) target = spec.idle;                                                       // lever pulled in
    if (pulled) target = Math.max(spec.idle, lock(g)); tau = pulled ? .07 : target > s.rpm ? .11 : .2;
  }
  s.rpm += (Math.min(target, spec.red) - s.rpm) * ease(dt, tau);
  s.load += ((pulled || !open ? 0 : thr) - s.load) * ease(dt, pulled ? .03 : .09);
  s.wander += (Math.random() * 2 - 1) * Math.sqrt(dt) * .02 - s.wander * ease(dt, 1.5);       // the slight unsteadiness of a real engine
  return s;
}

// A seamless loop of `seconds` made of random grains of x, each aligned on the previous one so the pulses do not cancel
export function bed(x, rate, seconds, random = Math.random) {
  const n = Math.floor(seconds * rate), fade = Math.floor(.14 * rate), search = Math.floor(.035 * rate), out = new Float32Array(n);
  const room = grain => Math.max(1, x.length - grain - fade - 2 * search);
  let prev = -1, pos = 0;
  while (pos < n) {
    let hop = Math.floor((.45 + random() * .6) * rate); if (n - pos - hop < .45 * rate) hop = n - pos;
    let from = search + Math.floor(random() * room(hop));
    if (prev >= 0) {                                   // WSOLA: the offset nearby that best continues the previous grain
      let best = -Infinity, at = from;
      for (let d = -search; d <= search; d += 3) { let p = 0, e = 1e-9; for (let i = 0; i < fade; i += 4) { const b = x[from + d + i] || 0; p += (x[prev + i] || 0) * b; e += b * b; } const c = p / Math.sqrt(e); if (c > best) { best = c; at = from + d; } }
      from = Math.max(0, at);
    }
    for (let i = 0; i < hop + fade; i++) {             // linear fades between aligned grains; the last one wraps onto the first
      const w = i < fade ? i / fade : i >= hop ? 1 - (i - hop) / fade : 1; out[(pos + i) % n] += (x[from + i] || 0) * w;
    }
    prev = from + hop; pos += hop;
  }
  return out;
}

// Exhaust pulses at `base` Hz, every one a little different in height, time and ring: `cycles` of them before repeating
export function pulses(rate, base = 40, cycles = 331, random = Math.random) {
  const period = rate / base, out = new Float32Array(Math.round(period * cycles));
  for (let c = 0; c < cycles; c++) {
    const start = Math.round((c + (random() - .5) * .07) * period), amp = .65 + random() * .35, ring = 130 * (.9 + random() * .2), len = Math.round(period * 1.6);
    for (let i = 0; i < len; i++) { const t = i / rate, at = (start + i + out.length) % out.length; out[at] += amp * Math.min(1, i / 24) * (Math.exp(-t * 190) * Math.sin(2 * Math.PI * ring * t) + (random() - .5) * .5 * Math.exp(-t * 320)); }
  }
  return out;
}

export function engineBank(ac, buffers, white) {
  const made = {};
  const buffer = data => { const b = ac.createBuffer(1, data.length, ac.sampleRate); b.copyToChannel(data, 0); return b; };
  // one loop per call when `one` is set, so preparing them does not stall a frame for long
  function loops(spec, one = false) {
    const c = made[spec.rideKey] ||= {};
    for (const [name, key, seconds] of [['idle', spec.idleKey, 13.7], ['ride', spec.rideKey, 19.3]]) if (!c[name] && buffers[key]) { c[name] = buffer(bed(buffers[key].getChannelData(0), ac.sampleRate, seconds)); if (one) return null; }
    c.pulse ||= buffer(pulses(ac.sampleRate));
    return c.idle && c.ride ? c : null;
  }
  function start(kind, output) {
    const spec = TWO[kind], set = loops(spec); if (!set) return null;
    const nodes = [], sources = [], mix = ac.createGain(); mix.connect(output); nodes.push(mix);
    const layer = (buf, filter) => {
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0;
      if (filter) { s.connect(filter).connect(g); nodes.push(filter); } else s.connect(g);
      g.connect(mix); s.start(0, Math.random() * buf.duration); sources.push(s); nodes.push(s, g); return { s, g };
    };
    const filter = (type, f, q) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const e = { kind, spec, state: engineState(spec), popAt: 0, pops: 0, levels: {} };
    const idle = layer(set.idle), ride = layer(set.ride), lowpass = filter('lowpass', 500, .9), thump = layer(set.pulse, lowpass), band = filter('bandpass', 900, .8), air = layer(white, band);
    const whine = spec.cvt ? ac.createOscillator() : null; let belt;
    if (whine) { belt = ac.createGain(); belt.gain.value = 0; whine.type = 'triangle'; whine.connect(belt).connect(mix); whine.start(); sources.push(whine); nodes.push(whine, belt); }
    const set_ = (p, v, t = .05) => { if (Number.isFinite(v)) p.setTargetAtTime(v, ac.currentTime, t); };
    function pop(level) {                              // unburnt fuel going off in the exhaust
      const now = ac.currentTime + Math.random() * .05, s = ac.createBufferSource(), f = filter('bandpass', 180 + Math.random() * 520, 1.1), g = ac.createGain(), len = .025 + Math.random() * .05;
      s.buffer = white; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(level * (.5 + Math.random()), now + .004); g.gain.exponentialRampToValueAtTime(.0001, now + len);
      s.connect(f).connect(g).connect(mix); s.start(now, Math.random() * 2, len + .02); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
    }
    // input: what rpm() takes; doppler: playback factor for a passing machine
    e.update = (input, doppler = 1) => {
      const st = rpm(e.state, spec, input), r = st.rpm * (1 + st.wander), hz = r * spec.f0 / spec.ref, up = smoothstep((r - spec.idle * 1.15) / (spec.idle * 1.3)), rev = clamp((r - spec.idle) / (spec.red - spec.idle), 0, 1), L = st.load;
      set_(idle.s.playbackRate, clamp(hz / spec.idleF0, .85, 1.8) * doppler);
      set_(ride.s.playbackRate, clamp(r / spec.ref, .5, 1.8) * doppler);
      set_(thump.s.playbackRate, hz / 40 * doppler); set_(lowpass.frequency, 240 + L * 900 + rev * 500);
      set_(band.frequency, (500 + r * .22) * doppler);
      const lv = e.levels = {
        idle: Math.cos(up * Math.PI / 2) * .8, ride: Math.sin(up * Math.PI / 2) * (.42 + L * .5 + rev * .12),
        thump: (.12 + L * .38) * (1 - .45 * rev), air: .006 + L * (.02 + rev * .07), belt: whine ? clamp(input.speed / 20, 0, 1) * .012 : 0,
      };
      set_(idle.g.gain, lv.idle); set_(ride.g.gain, lv.ride); set_(thump.g.gain, lv.thump); set_(air.g.gain, lv.air);
      if (whine) { set_(whine.frequency, (180 + input.speed * 62) * doppler); set_(belt.gain, lv.belt); }
      if (L < .08 && r > spec.idle * 2.1 && ac.currentTime > e.popAt) { e.popAt = ac.currentTime + .05 + Math.random() * .3; if (Math.random() < .55) { e.pops++; pop(.12 + rev * .3); } }
      return st;
    };
    e.stop = (after = .5) => { const at = ac.currentTime + after; mix.gain.setTargetAtTime(0, ac.currentTime, after / 4); for (const s of sources) s.stop(at); sources[0].onended = () => { for (const n of nodes) n.disconnect(); }; };
    return e;
  }
    function prepare() { if (Object.values(TWO).some(spec => !loops(spec, true) && (buffers[spec.idleKey] && buffers[spec.rideKey]))) setTimeout(prepare, 60); }
  return { start, prepare };
}
