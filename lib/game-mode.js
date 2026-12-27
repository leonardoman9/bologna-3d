// Which game is being played (CONTRACT.md, "Game modes"). One object, decided by the address when the page opens:
// /play/ the story, /play/?modo=libero free play, /play/debug/ the story's test bench. Whatever differs between them
// is read from here, never from the address. (Safe to import under node, where the tests of the save files run.)
const doc = typeof document === 'object' ? document : null, at = typeof location === 'object' ? location : null;
const asked = new URLSearchParams(at?.search || '').get('modo'), local = /^(localhost|127\.|192\.168\.)/.test(at?.hostname || '');
const name = doc?.documentElement.dataset.mode === 'debug' ? 'debug' : asked === 'libero' ? 'libero' : asked === 'prova' && local || !doc ? 'prova' : 'storia';
//            missions: the story is there   tools: teleport, new vehicles, repair, time and weather
//            arsenal: every weapon          endless: ammunition that never runs out      invincible: health never drops
const MODES = {
  storia: { missions: true },
  libero: { tools: true, arsenal: true, endless: true, invincible: true },
  debug: { missions: true, tools: true, arsenal: true, endless: true, invincible: true, panel: true },
  prova: { missions: true, tools: true, arsenal: true },      // for test/ and tools/, on this computer only: nothing held back
};
export const MODE = Object.freeze({ name, missions: false, tools: false, arsenal: false, endless: false, invincible: false, panel: false, ...MODES[name] });
// The key of localStorage under which something the player has earned or done is kept: each mode has its own, and the
// story keeps the names it has always had. Settings (graphics, sound) are shared and do not come through here.
export const saveKey = key => name === 'libero' || name === 'debug' ? `${key}-${name}` : key;
