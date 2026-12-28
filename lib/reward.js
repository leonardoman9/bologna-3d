// What one hears and sees when a mission goes on. Over: a short chime (made here, no sample) and, if it paid, the sum
// rising up the screen. An objective done: another sound.
const CSS = `.reward { position: fixed; left: 50%; top: 42%; z-index: 6; transform: translate(-50%, 0); pointer-events: none; font: 800 46px/1 "Avenir Next", system-ui, sans-serif; color: #7ee08a; text-shadow: 0 2px 0 #14401f, 0 4px 18px #000a; animation: reward-up 2.4s ease-out forwards; }
@keyframes reward-up { 0% { opacity: 0; transform: translate(-50%, 24px) scale(.8); } 12% { opacity: 1; transform: translate(-50%, 0) scale(1.12); } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -110px) scale(1); } }`;

export function reward(ctx) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  function chime() {
    const ac = ctx.audio?.context, out = ctx.audio?.bus?.('sfx') || ctx.audio?.output; if (!ac || !out) return;
    [659.3, 880, 1318.5].forEach((f, i) => {
      const t = ac.currentTime + .02 + i * .11, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .55);
      o.connect(g).connect(out); o.start(t); o.stop(t + .6);
    });
  }
  // an objective done: a recorded sound of its own (sounds/objective-done.wav), fetched when first wanted
  let sample = null;
  function objective() {
    const ac = ctx.audio?.context, out = ctx.audio?.bus?.('sfx') || ctx.audio?.output; if (!ac || !out) return;
    sample ||= fetch('sounds/objective-done.wav').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b));
    sample.then(buffer => { const o = ac.createBufferSource(), g = ac.createGain(); o.buffer = buffer; g.gain.value = .8; o.connect(g).connect(out); o.start(); }).catch(e => console.warn('objective sound', e));
  }
  const paid = earned => {
    chime();
    if (!(earned > 0)) return;
    const el = document.createElement('div'); el.className = 'reward'; el.setAttribute('role', 'status');
    el.textContent = `+€${earned % 1 ? earned.toFixed(2).replace('.', ',') : earned}`;
    document.body.append(el); setTimeout(() => el.remove(), 2600);
  };
  return Object.assign(paid, { objective });
}
