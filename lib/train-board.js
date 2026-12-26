// What the boards say and what is announced: both read the trains actually there (lib/train-run.js). Platform numbers
// follow the real ones of the platforms of lib/binari-plan.js.
import { notify } from './notify.js';
import * as P from './binari-plan.js';
import { local } from './station-plan.js';

// the number of the platform face a track runs along
export function platformNumber(t) {
  if (t.av) return t.d < 124 ? '16' : t.d > 141 ? '19' : '17';
  const p = [P.FIRST, ...P.ISLANDS, ...P.WEST, ...P.EAST].find(p => (p.c - t.d) * t.p > 0 && Math.abs(p.c - t.d) < p.w / 2 + 2.8); if (!p) return '1';
  const n = p.tracks.match(/\d+/g), where = /Ovest|Est/.exec(p.tracks)?.[0];
  return (n[t.d > p.c && n.length > 1 ? 1 : 0]) + (where ? ' ' + where : '');
}
const hm = h => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const kind = t => t.name.replace(/^Tperr · /, '').replace(/ · .*/, '').replace('Frecciarosa 1000', 'Frecciarosa').replace('Frecciarosa 500', 'Frecciarosa');

export function trainBoard(ctx, { runs }) {
  const number = new Map(runs.map(r => [r, platformNumber(r.t)]));
  // departures or arrivals, the next first: { time, to, kind, platform, av }
  function rows(arrivals = false, av = false) {
    const now = ctx.time, ahead = h => ((h - now + 25) % 24) - 1;      // (one hour back: just arrived)
    return runs.filter(r => !r.manual && !(r.resting && r.phase === 'away') && (!av || r.t.av))
      .map(r => ({ h: !arrivals ? r.dep : r.phase === 'stop' || r.phase === 'shut' ? (r.dep + 145 * (ctx.clock?.minutesPerSecond ?? 1) / 60) % 24 : r.arr,      // (one standing here: when it is next due)
         to: r.dest, kind: kind(r.t), platform: number.get(r), av: !!r.t.av }))
      .sort((a, b) => ahead(a.h) - ahead(b.h)).map(q => ({ ...q, time: hm(q.h) }));
  }
  // announcements: only to somebody at the station, about trains on the level one is on, and not one on top of another
  let quiet = 0;
  ctx.bus.on('treno', ({ run, what }) => {
    if (what === 'stopped' || ctx.mode !== 'walk') return;
    const [u, d] = local(ctx.player.x, ctx.player.z), below = !!ctx.binari?.state.inside, aboard = ctx.decks?.inside?.coach?.run === run;
    if (!aboard && (!!run.t.av !== below || Math.abs(u - run.mid) > run.t.len / 2 + 60 || Math.abs(d - run.t.d) > 30)) return;
    const now = performance.now(); if (now < quiet) return; quiet = now + 6000;
    const n = number.get(run), name = `${kind(run.t)} per ${run.dest}`;
    const text = what === 'coming' ? [`In arrivo al binario ${n}`, `Il treno da ${run.dest}. Linea gialla!`]
      : what === 'ready' ? [`In partenza dal binario ${n}`, `${name}, ore ${hm(run.dep)}.`]
      : [aboard ? 'Si parte' : `Partito dal binario ${n}`, `${name}.`];
    notify({ app: 'Stazione di Bologna Centrale', icon: '🚉', color: '#143c8c', title: text[0], text: text[1] });
  });
  return { rows, number };
}
