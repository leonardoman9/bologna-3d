// The music of the street players of Piazza Maggiore: three short original tunes written for this map and synthesised in
// the browser (no recordings). Each one is rendered once into a buffer that loops without a seam: tails wrap around.
const RATE = 22050, hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 1234; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;

function tape(seconds) {
  const data = new Float32Array(Math.round(seconds * RATE)), n = data.length;
  return { data, add(at, dur, f) { const a = Math.round(at * RATE), m = Math.round(dur * RATE); for (let i = 0; i < m; i++) data[(a + i) % n] += f(i / RATE, i); } };
}
const env = (t, dur, a, r) => Math.min(1, t / a) * Math.min(1, Math.max(0, (dur - t) / r));
// two reeds slightly apart, as on an accordion
const reed = (T, at, m, dur, v) => { const f = hz(m); T.add(at, dur, t => { let s = 0; for (const d of [.997, 1.004]) { const w = 2 * Math.PI * f * d * t; s += Math.sin(w) + .5 * Math.sin(2 * w) + .34 * Math.sin(3 * w) + .2 * Math.sin(4 * w) + .12 * Math.sin(5 * w); } return s * v * .45 * env(t, dur, .035, .07) * (1 + .08 * Math.sin(2 * Math.PI * 5 * t)); }); };
// a plucked string (Karplus-Strong)
const pluck = (T, at, m, v, dur = 1.6) => { const N = Math.round(RATE / hz(m)), line = new Float32Array(N); let q = 0; for (let i = 0; i < N; i++) { q = .5 * q + .5 * rnd(); line[i] = q; } T.add(at, dur, (t, i) => { const k = i % N, s = line[k]; line[k] = (s + line[(k + 1) % N]) * .4975; return s * v * env(t, dur, .002, .25); }); };
const thump = (T, at, v) => T.add(at, .25, t => Math.sin(2 * Math.PI * (60 * t + 2.2 * (1 - Math.exp(-t * 30)))) * v * Math.exp(-t * 17));
const slap = (T, at, v) => { let l = 0; T.add(at, .12, t => { const w = rnd(); l += (w - l) * .35; return (w - l) * v * Math.exp(-t * 38); }); };
const bowed = (T, at, m, dur, v) => { const f = hz(m); let ph = 0; T.add(at, dur, t => { ph += 2 * Math.PI * f * (1 + .006 * Math.min(1, t * 2) * Math.sin(2 * Math.PI * 5.6 * t)) / RATE; return (Math.sin(ph) + .55 * Math.sin(2 * ph) + .38 * Math.sin(3 * ph) + .22 * Math.sin(4 * ph) + .14 * Math.sin(5 * ph) + rnd() * .03) * v * env(t, dur, .11, .18); }); };

const pause = () => new Promise(r => setTimeout(r, 0));
// melody: one list per bar of [note or 0, beats]
function* phrase(bars, beat, per, play) { for (let b = 0; b < bars.length; b++) { let at = b * per * beat; for (const [m, len] of bars[b]) { if (m) play(at, m, len * beat); at += len * beat; } yield; } }

export const TUNES = {
  // a waltz in A minor for accordion
  waltz: { bpm: 150, per: 3, bars: 32, *write(T, beat) {
    const Am = [45, 57, 60, 64], Dm = [50, 57, 62, 65], E7 = [40, 56, 59, 62], F = [41, 57, 60, 65], C = [48, 55, 60, 64], G7 = [43, 55, 59, 65];
    const a = [Am, Am, Dm, E7, Am, F, E7, Am, C, G7, C, E7, Am, Dm, E7, Am], b = [F, C, G7, C, F, Dm, E7, E7, Am, Am, Dm, Dm, E7, E7, Am, Am];
    const chords = [...a, ...b];
    for (let i = 0; i < chords.length; i++) { const [bass, ...hi] = chords[i], at = i * 3 * beat; reed(T, at, bass, beat * .9, .17); for (const k of [1, 2]) for (const m of hi) reed(T, at + k * beat, m, beat * .45, .045); yield; }
    yield* phrase([[[76, 2], [72, 1]], [[69, 2], [72, 1]], [[77, 1], [76, 1], [74, 1]], [[76, 2], [71, 1]], [[72, 1], [76, 1], [81, 1]], [[81, 2], [77, 1]], [[76, 1], [74, 1], [71, 1]], [[69, 3]],
      [[72, 1], [76, 1], [79, 1]], [[79, 2], [77, 1]], [[76, 2], [72, 1]], [[71, 2], [68, 1]], [[69, 1], [72, 1], [76, 1]], [[77, 2], [74, 1]], [[71, 1], [74, 1], [68, 1]], [[69, 3]],
      [[81, 1.5], [79, .5], [77, 1]], [[76, 2], [79, 1]], [[77, 1], [74, 1], [71, 1]], [[72, 3]], [[77, 1.5], [76, .5], [77, 1]], [[81, 2], [77, 1]], [[76, 1], [80, 1], [83, 1]], [[80, 2], [76, 1]],
      [[81, 2], [76, 1]], [[72, 1], [74, 1], [76, 1]], [[77, 2], [81, 1]], [[74, 2], [77, 1]], [[76, 1], [74, 1], [72, 1]], [[71, 2], [68, 1]], [[69, 1], [72, 1], [71, 1]], [[69, 3]]], beat, 3, (at, m, d) => reed(T, at, m, d * .97, .13));
  } },
  // guitar and cajon, a slow rumba in E minor
  rumba: { bpm: 104, per: 4, bars: 16, *write(T, beat) {
    const Em = [40, 55, 59, 64], C = [36, 55, 60, 64], G = [43, 55, 59, 62], D = [38, 57, 62, 66], B7 = [35, 54, 57, 63];
    const chords = [Em, C, G, D, Em, C, G, B7, C, D, Em, Em, C, D, B7, B7];
    for (let i = 0; i < chords.length; i++) { const [bass, ...hi] = chords[i], at = i * 4 * beat;
      pluck(T, at, bass, .5); pluck(T, at + 2.5 * beat, bass + 7, .34);
      for (const [k, v] of [[.5, .2], [1, .26], [1.75, .2], [2, .22], [3, .26], [3.5, .18]]) hi.forEach((m, j) => pluck(T, at + k * beat + j * .012, m, v * .8, .8));
      thump(T, at, .55); thump(T, at + 1.5 * beat, .3); thump(T, at + 2 * beat, .4); for (const k of [1, 3]) slap(T, at + k * beat, .5); for (const k of [.5, 2.5, 3.5, 3.75]) slap(T, at + k * beat, .16); yield; }
    yield* phrase([[[0, 4]], [[0, 4]], [[0, 4]], [[0, 4]], [[71, 1.5], [74, .5], [76, 2]], [[76, 1], [79, 1], [76, 2]], [[74, 1.5], [71, .5], [67, 2]], [[75, 1], [71, 1], [66, 2]],
      [[72, .5], [74, .5], [76, 1], [79, 2]], [[78, 1.5], [76, .5], [74, 2]], [[76, 1], [71, 1], [67, 1], [71, 1]], [[76, 4]], [[79, 1], [76, 1], [72, 2]], [[78, 1], [74, 1], [69, 2]], [[71, 1], [75, 1], [78, 1], [75, 1]], [[71, 4]]], beat, 4, (at, m, d) => pluck(T, at, m, .42, Math.min(2.2, d + .5)));
  } },
  // a slow air in D for violin
  air: { bpm: 72, per: 4, bars: 12, echo: .28, *write(T, beat) {
    yield* phrase([[[74, 2], [78, 1], [81, 1]], [[76, 3], [73, 1]], [[74, 1], [71, 1], [66, 2]], [[67, 1], [71, 1], [74, 2]], [[78, 1.5], [76, .5], [74, 1], [78, 1]], [[81, 3], [76, 1]],
      [[79, 1], [78, 1], [76, 1], [73, 1]], [[74, 4]], [[83, 2], [81, 1], [78, 1]], [[79, 2], [74, 2]], [[76, 1], [78, 1], [79, 1], [73, 1]], [[74, 3], [0, 1]]], beat, 4, (at, m, d) => bowed(T, at, m, d * 1.02, .2));
    [50, 45, 47, 43, 50, 45, 45, 50, 47, 43, 45, 50].forEach((m, i) => bowed(T, i * 4 * beat, m, 4 * beat * 1.02, .045)); yield;
  } },
};
export async function render(ac, name) {
  const tune = TUNES[name], beat = 60 / tune.bpm, T = tape(tune.bars * tune.per * beat), steps = tune.write(T, beat);
  let t = performance.now(); for (const _ of steps) if (performance.now() - t > 6) { await pause(); t = performance.now(); }
  const data = T.data, n = data.length;
  if (tune.echo) { const d = Math.round(RATE * .31), dry = data.slice(); for (let i = 0; i < n; i++) data[i] += tune.echo * dry[(i - d + n) % n] + tune.echo * .45 * dry[(i - 2 * d + n) % n]; await pause(); }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(data[i])); const k = .8 / (peak || 1); for (let i = 0; i < n; i++) data[i] *= k;
  const buffer = ac.createBuffer(1, n, RATE); buffer.copyToChannel(data, 0); return buffer;
}
