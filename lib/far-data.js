// data/traffic-far.bin: the big roads of the whole city in a few tens of kilobytes, for the pretend traffic far off
// (lib/far-traffic.js). Written by tools/build-far-traffic.mjs, read as typed arrays: nothing to parse while playing.
//   header   u32 'FTRF', version, edges, points
//   edges    u32 id[n] (as in data/graph), u32 first[n], i32 nextB[n], i32 nextA[n]   the straightest way on past each end:
//            edge*2 + (1 if driven backwards), -1 where there is none
//            u16 count[n]; u8 kmh[n], w[n], pl[n], pr[n] (decimetres), lf[n], lb[n]    lanes each way: 0 = one-way
//   points   i16 x, z in half metres
// how much higher a far lamp is drawn: its lower half would be cut by the road in front of it (about 1.5 px at any distance)
export const above = d => Math.max(0, d - 250) * .002;
export const MAGIC = 0x46525446, VERSION = 1, UNIT = .5;
const U32 = ['id', 'first'], I32 = ['nextB', 'nextA'], U16 = ['count'], U8 = ['kmh', 'w', 'pl', 'pr', 'lf', 'lb'];

// an empty one of n edges and m points, as views on one buffer (ready to fill or to write out)
export function layout(n, m, buffer) {
  const size = 16 + n * (4 * 4 + 2 + 6) + m * 4; buffer ||= new ArrayBuffer(size);
  if (buffer.byteLength !== size) throw new Error(`traffic-far: ${buffer.byteLength} bytes, ${size} expected`);
  const d = { buffer, n, m }; let at = 16;
  for (const [names, A] of [[U32, Uint32Array], [I32, Int32Array], [U16, Uint16Array], [U8, Uint8Array]]) for (const k of names) { d[k] = new A(buffer, at, n); at += n * A.BYTES_PER_ELEMENT; }
  d.p = new Int16Array(buffer, at, m * 2);
  return d;
}
export function read(buffer) {
  const h = new Uint32Array(buffer, 0, 4); if (h[0] !== MAGIC || h[1] !== VERSION) throw new Error('traffic-far: wrong file');
  return layout(h[2], h[3], buffer);
}
