// The player's money: finite, one number, kept apart from the bag it is shown with (layers/tobacco.js) and written the
// moment it changes, so that no seller has to remember to. A game that has never had it starts with START, also for who
// was already playing when money was endless. It goes into the exported save (layers/missions.js).
import { saveKey } from './game-mode.js';
export const START = 300, KEY = saveKey('bologna-portafoglio');
const clean = v => Math.max(0, Math.round(v * 100) / 100);
export function createWallet(storage = (() => { try { return globalThis.localStorage; } catch { return null; } })()) {
  let money = START;
  const write = () => { try { storage?.setItem(KEY, JSON.stringify({ v: 1, money })); } catch {} };
  try { const s = JSON.parse(storage?.getItem(KEY)); if (s?.v === 1 && Number.isFinite(s.money)) money = clean(s.money); } catch {}
  write();
  return {
    get money() { return money; },
    set money(v) { if (!Number.isFinite(v)) return; money = clean(v); write(); },
  };
}
