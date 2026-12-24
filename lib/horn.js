// The player's horn (and bicycle bell): it sounds for as long as a key or the touch button is held down.
// 'hornhold' drives the looping sound (layers/audio.js); 'horn' is what people, pigeons and traffic react to, repeated now and then.
const AGAIN = 1.2;                               // seconds between two reactions while the horn stays on
export function hornHold(ctx, at) {              // at(): where the horn is, or null once nobody is at the wheel
  const held = new Set(); let timer = 0, next = 0;
  const stop = () => { if (!timer) return; clearInterval(timer); timer = 0; held.clear(); ctx.bus.emit('hornhold', { on: false }); };
  const call = p => { next = performance.now() + AGAIN * 1000; ctx.bus.emit('horn', { x: p.x, z: p.z, by: 'player' }); };
  const tick = () => { const p = at(); if (!p || document.hidden) return stop(); ctx.bus.emit('hornhold', { on: true, x: p.x, z: p.z }); if (performance.now() >= next) call(p); };
  const press = id => { const p = at(); if (!p) return; held.add(id); if (timer) return; timer = setInterval(tick, 100); ctx.bus.emit('hornhold', { on: true, x: p.x, z: p.z }); call(p); };
  const release = id => { if (held.delete(id) && !held.size) stop(); };
  addEventListener('keyup', e => { if (e.code === 'KeyH') release('key'); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => release(e.pointerId));
  addEventListener('blur', stop); document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return { press, release, stop };
}
