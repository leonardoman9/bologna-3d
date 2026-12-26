// The sound of the train at the player's hands, all synthesised: the wheels' rumble and their beat over the rail joints,
// the whine of the motors under power, the squeal of the brakes at a crawl and the two-note horn.
export function trainSound(ctx) {
  let N = null;
  function make() {
    const ac = ctx.audio?.context, out = ctx.audio?.output; if (!ac || !out) return null;
    const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = noise.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * .96 + (Math.random() * 2 - 1) * .2; d[i] = last; }
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const osc = (type, f, to) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const rumbleGain = gain(0, out), rumbleTone = filter('lowpass', 180, .7, rumbleGain), rumble = ac.createBufferSource(); rumble.buffer = noise; rumble.loop = true; rumble.connect(rumbleTone); rumble.start();
    const whineGain = gain(0, out), whine = osc('sawtooth', 90, filter('lowpass', 900, 2, whineGain));
    const squealGain = gain(0, out), squeal = osc('sine', 2350, squealGain);
    const hornGain = gain(0, out), hornTone = filter('lowpass', 1500, .8, hornGain), horns = [osc('sawtooth', 311, hornTone), osc('sawtooth', 370, hornTone), osc('square', 155.5, hornTone)];
    return { ac, out, noise, rumbleGain, rumbleTone, whine, whineGain, squeal, squealGain, hornGain, horns, roll: 0 };
  }
  const to = (p, v, t = .08) => p.setTargetAtTime(v, N.ac.currentTime, t);
  // one wheel set over a rail joint
  function clack(level, delay) {
    const s = N.ac.createBufferSource(), g = N.ac.createGain(), f = N.ac.createBiquadFilter(), t = N.ac.currentTime + delay;
    s.buffer = N.noise; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.4; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); s.connect(f).connect(g).connect(N.out); s.start(t, Math.random()); s.stop(t + .08);
  }
  return {
    // v m/s, power and brake 0..1, inside: heard from the cab
    update(dt, v, power, brake, inside) {
      if (!(N ||= make())) return; const s = Math.abs(v), on = ctx.audio.enabled ? 1 : 0, k = (inside ? .75 : 1) * on;
      to(N.rumbleGain.gain, Math.min(.5, s * .028) * k); to(N.rumbleTone.frequency, 120 + s * 9);
      to(N.whine.frequency, 70 + s * 16); to(N.whineGain.gain, power > .03 && s > .02 ? Math.min(.05, .015 + power * .035) * k : 0, .15);
      to(N.squealGain.gain, brake > .4 && s > .4 && s < 5 ? .012 * k * (1 - s / 5) : 0, .12);
      if ((N.roll += s * dt) > 13 && on) { N.roll = 0; const l = Math.min(.45, .1 + s * .02) * (inside ? .8 : 1), gap = Math.min(.3, 2.4 / Math.max(s, 1)); clack(l, 0); clack(l * .7, gap); }
    },
    horn(on) { if (!(N ||= make())) return; to(N.hornGain.gain, on && ctx.audio.enabled ? .13 : 0, .03); },
    stop() { if (!N) return; for (const g of [N.rumbleGain, N.whineGain, N.squealGain, N.hornGain]) to(g.gain, 0, .1); },
  };
}
