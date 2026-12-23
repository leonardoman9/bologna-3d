// Rain, wind and thunder, all synthesised from noise (no recordings). Its own audio context, started by the first
// click or key like the rest of the city's sound, and silent when the sound is switched off.
export function makeWeatherAudio(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, master, noise, L = null;
  const muted = () => { if (ctx.audio) return !ctx.audio.enabled; try { return localStorage.getItem('bologna-muted') === '1'; } catch { return false; } };
  function loop(type, freq, q, rate = 1) {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ac.createGain(); g.gain.value = 0;
    s.connect(f).connect(g).connect(master); s.start(0, Math.random() * 3); return { f, g };
  }
  function start() {
    if (ac || !AC || muted()) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = .6; master.connect(ac.destination);
    const n = ac.sampleRate * 4; noise = ac.createBuffer(1, n, ac.sampleRate); const d = noise.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // a second take with single loud grains: the patter of separate drops
    const tick = ac.createBuffer(1, n, ac.sampleRate), t = tick.getChannelData(0);
    for (let i = 0; i < n; i++) { if (Math.random() < .0022) last = (Math.random() * .8 + .2) * (Math.random() < .5 ? -1 : 1); t[i] = last * (Math.random() * 2 - 1); last *= .985; }
    L = { hiss: loop('lowpass', 5200, .2), body: loop('bandpass', 900, .35, .7), wind: loop('lowpass', 380, 1.2, .5), whistle: loop('bandpass', 620, 7, .6) };
    const s = ac.createBufferSource(); s.buffer = tick; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200; const g = ac.createGain(); g.gain.value = 0;
    s.connect(f).connect(g).connect(master); s.start(); L.drops = { f, g };
  }
  for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, start, { once: false, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend() : ac.resume(); });
  const to = (p, v, t = .4) => p.setTargetAtTime(v, ac.currentTime, t);
  return {
    // rain, wind: 0..1; cover: the listener is under a roof; car: inside a vehicle; high: metres above the streets
    set(rain, wind, snow, cover, car, high, time) {
      if (!ac) return; if (ac.state === 'suspended' && !document.hidden) ac.resume();
      const on = muted() ? 0 : .6; to(master.gain, on, .1);
      const far = 1 / (1 + high / 90), r = rain * far, gust = .65 + .35 * Math.sin(time * .53) * Math.sin(time * .31 + 2);
      to(L.hiss.g.gain, r * (cover ? .09 : .2) * (car ? .6 : 1)); to(L.hiss.f.frequency, cover || car ? 1500 : 5200);
      to(L.body.g.gain, r * (car ? .42 : .2)); to(L.body.f.frequency, car ? 420 : 900);
      to(L.drops.g.gain, r * (cover ? .12 : car ? .7 : .32)); to(L.drops.f.frequency, car ? 500 : 1200);
      const w = Math.max(0, wind - .15) * (cover || car ? .4 : 1) * (snow ? .7 : 1);
      to(L.wind.g.gain, w * .5 * gust, .6); to(L.wind.f.frequency, 240 + 320 * gust * wind, .6); to(L.whistle.g.gain, Math.max(0, wind - .6) * .09 * gust * (cover || car ? .4 : 1), .8);
    },
    // a clap dist metres away, heard after the time sound needs to get here
    thunder(dist, cover) {
      if (!ac || muted()) return;
      const near = Math.max(0, 1 - dist / 3200), t0 = ac.currentTime + dist / 343, s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = .5 + Math.random() * .2;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; const g = ac.createGain(), peak = (.35 + 1.5 * near * near) * (cover ? .55 : 1), len = 3 + Math.random() * 3;
      f.frequency.setValueAtTime(120 + 1600 * near * near, t0); f.frequency.exponentialRampToValueAtTime(70, t0 + len);
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + .02 + (1 - near) * .25);
      for (let t = .35; t < len - .6; t += .25 + Math.random() * .5) g.gain.linearRampToValueAtTime(peak * (.2 + Math.random() * .7) * (1 - t / len), t0 + t);   // the rolling
      g.gain.exponentialRampToValueAtTime(.0001, t0 + len);
      s.connect(f).connect(g).connect(master); s.start(t0, Math.random() * 3); s.stop(t0 + len + .1); s.onended = () => g.disconnect();
    },
    get state() { return ac?.state || 'waiting'; },
  };
}
