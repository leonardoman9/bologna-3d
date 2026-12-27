// Who plays, who steps back and who goes silent when the phone, the cars, the venues and the videos meet: all in one
// place. The table is in piani/audio-conflitti.md (change both together). The rules are plain functions, tried without a
// browser by test/audio.mjs; createAudioMix reads the game and hands each source its share (ctx.audioMix).

// radios of other vehicles heard at once (each is a live stream): two, one where the machine is slow
export const streetVoices = quality => quality < 1 ? 1 : 2;
export const SHARE_ON = .7;      // the share of passing cars that have their radio on
export const VENUE_HEARD = .08;      // a venue or musician louder than this covers the passing radios

// s: stopped (menu, hidden tab, sound off), phone (null | 'radio' | 'music', playing), video (with sound, playing),
// cab (null on foot or in the open | 'off' | 'on': the radio of the closed vehicle one is in), venue (0..1, how loud the
// nearest one is here), deep (below the street). Each answer multiplies the source's own volume.
export function levels(s, out = {}) {
  const quiet = !!s.stopped;
  let phone = 1, cab = 1, street = 1, venue = 1;
  if (s.cab === 'off') venue = .6;
  if (s.cab === 'on') { venue = .35; street = 0; }
  if (s.venue > VENUE_HEARD && !s.cab) street = .4;
  if (s.phone) { street *= .6; venue *= .6; }      // in the earphones: the city stays there, a step back
  if (s.video) { phone = 0; cab = .25; street *= .4; venue *= .4; }
  // a car the player left with its radio on goes on whatever one does elsewhere: fainter from inside another with its own on
  let kept = s.cab === 'on' ? .5 : s.venue > VENUE_HEARD && !s.cab ? .4 : 1;
  if (s.phone) kept *= .6;
  if (s.video) kept *= .4;
  if (s.deep) street = kept = 0;
  out.phone = quiet ? 0 : phone; out.cab = quiet ? 0 : cab; out.street = quiet ? 0 : street; out.venue = quiet ? 0 : venue; out.kept = quiet ? 0 : kept;
  return out;
}

// getting into a closed vehicle: what happens to the phone ('keep' | 'stop': a live radio | 'pause': one's own songs)
export const onBoard = (phone, carOn) => !carOn || !phone ? 'keep' : phone === 'radio' ? 'stop' : 'pause';

export function createAudioMix(ctx) {
  const state = { stopped: false, phone: null, video: false, cab: null, venue: 0, deep: false }, out = {};
  const venues = new Map(), contexts = new Set(), videos = document.getElementsByTagName('video'), held = [];
  let video = false;
  const venue = () => { const t = performance.now(); let top = 0; for (const v of venues.values()) if (t - v.at < 800 && v.level > top) top = v.level; return top; };
  const still = () => ctx.paused || document.hidden;
  const hold = ac => (still() ? ac.suspend() : ac.resume()).catch(() => {});
  // the phone's videos (lib/phone-scroll.js): silent with the game's sound, and heard of only when they really sound
  setInterval(() => {
    const on = ctx.audio?.enabled !== false; let sounding = false;
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i], volume = on && !document.hidden ? 1 : 0; if (v.volume !== volume) v.volume = volume;
      if (!v.paused && !v.muted && volume && v.webkitAudioDecodedByteCount !== 0 && v.mozHasAudio !== false) sounding = true;
    }
    video = sounding;
  }, 100);
  document.addEventListener('visibilitychange', () => { for (const ac of contexts) hold(ac); });
  return {
    // a venue or musician says how loud it is here, before the mix (buskers, the rave, the choir, the music box)
    venue(id, level) { let v = venues.get(id); if (!v) venues.set(id, v = { level: 0, at: 0 }); v.level = level; v.at = performance.now(); },
    // sounds with an audio context of their own: they stop with the menu and the hidden tab like the rest
    own(ac) { contexts.add(ac); if (still()) hold(ac); },
    now() {
      const P = ctx.phoneMusic, C = ctx.carRadio;
      state.stopped = still() || ctx.audio?.enabled === false;
      state.phone = P?.audio && !P.audio.paused ? (P.radio ? 'radio' : 'music') : null;
      state.video = video; state.cab = C?.cab ? (C.own != null ? 'on' : 'off') : null;
      state.venue = venue(); state.deep = (ctx.camera?.position.y ?? 0) < -2;
      return levels(state, out);
    },
    get state() { return state; },
    // the menu: what one was listening to and watching stands still, and goes on when it closes
    pause(on) {
      for (const ac of contexts) hold(ac);
      const music = ctx.phoneMusic?.audio;
      if (on) {
        held.length = 0; if (music && !music.paused) held.push(music);
        for (let i = 0; i < videos.length; i++) if (!videos[i].paused) held.push(videos[i]);
        for (const m of held) m.pause();
      } else { for (const m of held) if (m.isConnected || m === music) m.play().catch(() => {}); held.length = 0; }
    },
  };
}
