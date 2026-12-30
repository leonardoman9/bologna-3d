// One ceiling for all the streaming work of a frame (tile builds, facade cells, paving, disposals). Each of them had its own
// slice (5, 2.5, 3, 2 ms) and they could all land in the same frame, which then missed the screen's refresh.
const TOTAL = 4, PATIENCE = 3;      // ms for everybody; frames a queue may be left without a step when the others took it all
export function frameBudget() {
  let spent = 0;
  return {
    frame() { spent = 0; },
    // run(q, own): how long q may work now, at most `own` ms. 0: no time left, but it is never left waiting for long.
    // Below 0 is not possible: call step() at least once when the result is true, then as long as the time allows.
    open(q, own) { q.left = Math.min(own, TOTAL - spent); if (q.left > .2) { q.waited = 0; return true; } q.left = 0; if (++q.waited <= PATIENCE) return false; q.waited = 0; return true; },
    used(ms) { spent += ms; },
  };
}
