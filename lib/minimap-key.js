// Exact-frame gate for the minimap: the caller records every number and reference that the next canvas drawing
// depends on (in a fixed order) and is told whether anything changed since the last recorded frame. No hashing,
// no rounding, no tolerance: identical state means the same picture, a changed input always redraws. Arrays grow
// only when a larger frame is first seen; steady-state calls allocate nothing.
export function createMinimapGate(initial = 64) {
  let curNums = new Float64Array(initial), curRefs = new Array(initial);
  let lastNums = new Float64Array(initial), lastRefs = new Array(initial);
  let n = 0, r = 0, lastN = 0, lastR = 0, valid = false;
  const growNums = (arr, size) => { const out = new Float64Array(size); out.set(arr); return out; };
  const growRefs = (arr, size) => { const out = new Array(size); for (let i = 0; i < arr.length; i++) out[i] = arr[i]; return out; };
  return {
    begin() { n = 0; r = 0; },
    num(v) { if (n === curNums.length) curNums = growNums(curNums, curNums.length * 2); curNums[n++] = v; },
    ref(v) { if (r === curRefs.length) curRefs = growRefs(curRefs, curRefs.length * 2); curRefs[r++] = v; },
    get valid() { return valid; },
    changed() {
      let diff = !valid || n !== lastN || r !== lastR;
      if (!diff) for (let i = 0; i < n; i++) if (!Object.is(curNums[i], lastNums[i])) { diff = true; break; }
      if (!diff) for (let i = 0; i < r; i++) if (curRefs[i] !== lastRefs[i]) { diff = true; break; }
      if (diff) {
        if (lastNums.length < curNums.length) lastNums = growNums(lastNums, curNums.length);
        if (lastRefs.length < curRefs.length) lastRefs = growRefs(lastRefs, curRefs.length);
        lastNums.set(curNums.subarray(0, n)); for (let i = 0; i < r; i++) lastRefs[i] = curRefs[i];
        lastN = n; lastR = r; valid = true;
      }
      return diff;
    },
  };
}
