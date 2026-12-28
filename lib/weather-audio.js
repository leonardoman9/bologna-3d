// Rain, wind and thunder, all real recordings (sounds/CREDITS.txt), several takes of each: a new one every time the rain or
// the wind comes back. Its own audio context, started by the first click or key like the rest of the city's sound, silent
// when the sound is switched off; nothing is fetched until the weather calls for it.
import { buffers, load, chooser, series } from './sound-bank.js';
import { volume as busVolume } from './audio-settings.js';
export const WEATHER_SOUNDS = { rain: series('rain', 3), roof: series('rain-roof', 5), wind: series('wind', 5), thunder: series('thunder', 5) };
export function makeWeatherAudio(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, master, L = null;
  const stats = { played: {} };
  const choose = Object.fromEntries(Object.entries(WEATHER_SOUNDS).map(([k, l]) => [k, chooser(l)]));
  const muted = () => { if (ctx.audio) return !ctx.audio.enabled; try { return localStorage.getItem('bologna-muted') === '1'; } catch { return false; } };
  const to = (p, v, t = .4) => p.setTargetAtTime(v, ac.currentTime, t);
  // a looping take behind a filter: fetched when first wanted, let go after a while of silence
  function bed(group, type, freq) {
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = .4; const g = ac.createGain(); g.gain.value = 0; f.connect(g).connect(master);
    let src = null, key = null, quiet = 0;
    return {
      f,
      set(level, t = .4) {
        if (level > .004) {
          quiet = 0; if (!key) { key = choose[group](); load(ac, key, true); }
          const b = buffers[key];
          if (!src && b) { src = ac.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = .1; src.loopEnd = b.duration - .1; src.connect(f); src.start(0, .1 + Math.random() * Math.max(0, b.duration - .3)); stats.played[group] = (stats.played[group] || 0) + 1; }
          to(g.gain, level, t);
        } else if (key) {
          to(g.gain, 0, t); quiet ||= ac.currentTime;
          if (ac.currentTime - quiet > 6) { src?.stop(); src = null; key = null; quiet = 0; }
        }
      },
    };
  }
  function start() {
    if (ac || !AC || muted()) return;
    ac = new AC(); ctx.audioMix?.own(ac); master = ac.createGain(); master.gain.value = .6; master.connect(ac.destination);
    L = { rain: bed('rain', 'lowpass', 6000), roof: bed('roof', 'lowpass', 7000), wind: bed('wind', 'lowpass', 2000) };
  }
  for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, start, { once: false, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden || ctx.paused ? ac.suspend() : ac.resume(); });
  return {
    // rain, wind: 0..1; cover: the listener is under a roof; car: inside a vehicle; high: metres above the streets
    set(rain, wind, snow, cover, car, high, time) {
      if (!ac) return; if (ac.state === 'suspended' && !document.hidden) ac.resume();
      to(master.gain, muted() ? 0 : .6 * busVolume('sfx'), .1);
      const far = 1 / (1 + high / 90), r = rain * far, gust = .65 + .35 * Math.sin(time * .53) * Math.sin(time * .31 + 2);
      L.rain.set(r * (car ? .3 : cover ? .55 : .9)); to(L.rain.f.frequency, car ? 900 : cover ? 1800 : 6000);
      L.roof.set(car ? r * .9 : 0);
      const w = Math.max(0, wind - .15) * (cover || car ? .4 : 1) * (snow ? .7 : 1);
      L.wind.set(w * 1.1 * gust, .6); to(L.wind.f.frequency, cover || car ? 700 : 1200 + 3000 * gust * wind, .6);
    },
    // a clap dist metres away, heard after the time sound needs to get here
    thunder(dist, cover) {
      if (!ac || muted() || busVolume('sfx') <= 0) return;
      const key = choose.thunder(), near = Math.max(0, 1 - dist / 3200), t0 = ac.currentTime + dist / 343;
      load(ac, key, true).then(b => {
        if (!b) return;
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = .85 + Math.random() * .2;
        f.type = 'lowpass'; f.frequency.value = (250 + 6000 * near * near) * (cover ? .5 : 1); g.gain.value = (.35 + 1.3 * near * near) * (cover ? .55 : 1) * busVolume('sfx');
        s.connect(f).connect(g).connect(master); s.start(Math.max(t0, ac.currentTime)); s.onended = () => g.disconnect(); stats.played.thunder = (stats.played.thunder || 0) + 1;
      });
    },
    get state() { return ac?.state || 'waiting'; }, stats,
  };
}
