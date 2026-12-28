// The warning of a van or a lorry backing up: a square beep a second while it rolls backwards, heard from the cab too.
// Only what somebody is driving: nothing else in the city reverses.
const EVERY = .9, LONG = .42, BACK = -.25;      // seconds between beeps, seconds of each; m/s
export function reverseBeep(ctx) {
  let t = 0, osc = null, gain = null;
  const stats = { beeps: 0 };
  const start = () => {
    const ac = ctx.audio?.context; if (!ac || !ctx.audio.output) return false;
    osc = ac.createOscillator(); osc.type = 'square'; osc.frequency.value = 1150; gain = ac.createGain(); gain.gain.value = 0;
    const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 2600;
    osc.connect(soft).connect(gain).connect(ctx.audio.bus?.('vehicles') || ctx.audio.output); osc.start(); return true;
  };
  return { stats, update(dt, v) {
    if (!v || !(v.u < BACK) || v.burnt || v.t.n !== 'van' && v.t.n !== 'lorry') { t = 0; return; }
    if ((t -= dt) > 0 || !osc && !start()) return; t = EVERY; stats.beeps++;
    const now = ctx.audio.context.currentTime, g = gain.gain; g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(.07, now + .01); g.setValueAtTime(.07, now + LONG); g.linearRampToValueAtTime(0, now + LONG + .02);
  } };
}
