// The soft tick of a line being typed (lib/mission-ui.js): one short recording (sounds/type-tick.wav, CC0, see
// sounds/CREDITS.txt), pitched by who is talking. It goes through the game's own output, so it follows its volume and mute.
const URL_ = new URL('../sounds/type-tick.wav', import.meta.url).href;
const LEVEL = .16;                                        // under the radio
const VOICE = { marco: .76, silvia: 1.24 };               // playback rate of who has a voice of their own
const OTHER = { man: .92, woman: 1.12, spread: .16 };     // everybody else: by sex, and a little by name

export function typeSound(ctx) {
  let buffer = null, asked = false, gain = null, now = null, rate = 1;
  function load() {
    const ac = ctx.audio?.context; if (asked || !ac) return; asked = true;
    fetch(URL_).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { buffer = b; gain = ac.createGain(); gain.gain.value = LEVEL; gain.connect(ctx.audio.bus?.('sfx') || ctx.audio.output); }).catch(e => { asked = false; console.warn('type tick:', e?.message || e); });
  }
  return {
    // a new line: whose it is
    voice(who, woman) {
      load();
      if (VOICE[who]) { rate = VOICE[who]; return; }
      let h = 0; for (let i = 0; i < who.length; i++) h = (h * 31 + who.charCodeAt(i)) % 997;
      rate = (woman ? OTHER.woman : OTHER.man) + (h / 997 - .5) * OTHER.spread;
    },
    tick() {
      const ac = ctx.audio?.context; if (!buffer || !ac || ac.state !== 'running' || !ctx.audio.enabled) return;
      now = ac.createBufferSource(); now.buffer = buffer; now.playbackRate.value = rate; now.connect(gain); now.start();      // (a source plays once: Web Audio wants a new one each time)
    },
    stop() { if (now) { now.stop(); now = null; } },
  };
}
