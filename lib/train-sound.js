// The sounds of the trains and of the station, all real recordings (sounds/train-*.mp3, see sounds/CREDITS.txt), fetched
// only once one is at the station. Loops skip their faded ends.
import { load, buffers } from './sound-bank.js';
import { local } from './station-plan.js';
export function trainSound(ctx) {
  let N = null, tick = 0;
  function make() {
    const ac = ctx.audio?.context, out = ctx.audio?.bus?.('sfx') || ctx.audio?.output; if (!ac || !out) return null;
    const loop = name => { const g = ac.createGain(); g.gain.value = 0; g.connect(out); return { name, g, s: null }; };
    for (const k of ['horn', 'doors', 'brake', 'roll', 'motor', 'chime', 'bump']) load(ac, 'train-' + k);
    return { ac, out, roll: loop('roll'), motor: loop('motor'), brake: loop('brake'), horn: loop('horn'), hall: loop('hall'), under: loop('under'), escalator: loop('escalator') };
  }
  function set(l, level, rate = 1, t = .12) {
    const at = N.ac.currentTime;
    if (!l.s) {
      if (level < .002) return; const b = buffers['train-' + l.name]; if (!b) { load(N.ac, 'train-' + l.name, true); return; }
      const s = N.ac.createBufferSource(), edge = .15; s.buffer = b; s.loop = true; s.loopStart = l.name === 'horn' ? 2 : edge; s.loopEnd = b.duration - (l.name === 'horn' ? 1 : edge); s.connect(l.g); s.start(0, l.name === 'horn' ? 0 : edge); l.s = s;
    }
    l.g.gain.setTargetAtTime(level, at, t); l.s.playbackRate.setTargetAtTime(rate, at, .2);
    if (level >= .002) l.quiet = 0; else if (!l.quiet) l.quiet = at; else if (at - l.quiet > 1.5) { l.s.stop(); l.s.disconnect(); l.s = null; l.quiet = 0; }
  }
  return {
    // v m/s, power and brake 0..1, inside: heard from the cab
    update(dt, v, power, brake, inside) {
      if (!(N ||= make())) return; const s = Math.abs(v), k = ctx.audio.enabled ? inside ? .75 : 1 : 0;
      set(N.roll, Math.min(.6, s * .03) * k, .6 + Math.min(.8, s / 45));
      set(N.motor, power > .03 && s > .02 ? (.15 + power * .3) * k : 0, .75 + Math.min(.7, s / 40));
      set(N.brake, brake > .4 && s > .4 && s < 6 ? .25 * k * (1 - s / 6) : 0);
    },
    // one long blast for as long as the key is held: let go, and the next one starts again from its attack
    horn(on) {
      if (!(N ||= make())) return; const l = N.horn; if (on && ctx.audio.enabled) return set(l, .5, 1, .03);
      if (!l.s) return; const at = N.ac.currentTime; l.g.gain.setTargetAtTime(0, at, .08); l.s.stop(at + .5); l.s = null;
    },
    stop() { if (!N) return; for (const l of [N.roll, N.motor, N.brake, N.horn]) set(l, 0); },
    // the station around whoever listens: the hall, the levels below the street, the moving stairs
    around(dt) {
      if ((tick += dt) < .25) return; tick = 0;
      const c = ctx.camera.position, [u, d] = local(c.x, c.z), st = ctx.binari?.state, below = !!st?.inside, near = below || Math.abs(u - 20) < 250 && Math.abs(d) < 200;
      if (!N && (!near || !ctx.audio?.enabled || !(N = make()))) return;
      const k = near && ctx.audio.enabled ? 1 : 0, hall = !below && u > -100 && u < 90 && d > -18 && d < 19;
      set(N.hall, hall ? .3 * k : 0, 1, .5); set(N.under, below ? .35 * k : 0, 1, .5);
      set(N.escalator, below && st.y < -6 ? .12 * k : 0, 1, .5);
    },
  };
}
// One recording of the trains at a place in the world
export function trainShot(ctx, name, x, z, gain = .6, reach = 25, length = 0) {
  const ac = ctx.audio?.context, out = ctx.audio?.bus?.('sfx') || ctx.audio?.output; if (!ac || !out || !ctx.audio.enabled) return;
  const c = ctx.camera.position, d = Math.hypot(x - c.x, z - c.z); if (d > 220) return;
  const b = buffers['train-' + name]; if (!b) { load(ac, 'train-' + name, true); return; }
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = gain / (1 + (d / reach) ** 2); s.connect(g).connect(out); s.start();
  if (length) { g.gain.setTargetAtTime(0, ac.currentTime + length, .1); s.stop(ac.currentTime + length + .6); }
}
