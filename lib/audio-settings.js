// Volume settings shared by the Esc menu and every sound source: effects/ambience, vehicles, music and radio.
// Values are percentages (0..100) saved in localStorage; sources ask volume(id) for their gain multiplier.
// The audio layer creates one gain node per bus (ctx.audio.bus(id)) and follows onVolumes() live.
const STORE = (() => { try { return typeof localStorage === 'object' ? localStorage : null; } catch { return null; } })();
export const VOLUMES = [
  { id: 'sfx', label: 'Effetti e ambiente', key: 'bologna-vol-sfx', def: 100 },
  { id: 'vehicles', label: 'Veicoli', key: 'bologna-vol-vehicles', def: 100 },
  { id: 'music', label: 'Musica', key: 'bologna-vol-music', def: 100 },
  { id: 'radio', label: 'Radio', key: 'bologna-vol-radio', def: 100 },
];
const clamp = v => Math.max(0, Math.min(100, Math.round(Number.isFinite(+v) ? +v : 100)));
const values = {};
for (const k of VOLUMES) {
  let v = k.def;
  try { const raw = STORE?.getItem(k.key); if (raw !== null && raw !== undefined && raw !== '') { const n = Number(raw); if (Number.isFinite(n)) v = clamp(n); } } catch {}
  values[k.id] = v;
}
const listeners = new Set();
export const getVolumes = () => ({ ...values });
export const volume = id => (values[id] ?? 100) / 100;
export function setVolume(id, v) {
  if (!Object.hasOwn(values, id)) return;
  values[id] = clamp(v);
  try { STORE?.setItem(VOLUMES.find(k => k.id === id).key, String(values[id])); } catch {}
  for (const f of listeners) f(id, values[id]);
}
export function resetVolumes() {
  for (const k of VOLUMES) {
    values[k.id] = k.def;
    try { STORE?.removeItem(k.key); } catch {}
  }
  for (const f of listeners) f('all', 100);
}
export const onVolumes = f => { listeners.add(f); return () => listeners.delete(f); };
