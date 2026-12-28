// Dynamic resolution (an explicit player choice in the menu): the drawing scale drops in steps when the game cannot
// hold the target frame time and climbs back slowly when there is headroom. Pure logic, tried by test/dynres.mjs.
// A frame at 60 Hz is ~16.7 ms; the dead band between `fast` and `slow` avoids hunting on normal jitter, two slow
// windows in a row are needed to go down, four fast ones (and a cooldown) to come back up.
export function createDynRes({ target = 16.7, slow = 18.5, fast = 17.2, min = .55, max = 1, down = .88, up = .03, cooldown = 3, window: span = 1000 } = {}) {
  let scale = max, acc = 0, frames = 0, slowFrames = 0, slowWins = 0, fastWins = 0, hold = 0;
  return {
    target, min, max,
    get scale() { return scale; },
    set(s) { scale = Math.max(min, Math.min(max, Number.isFinite(s) ? s : max)); acc = frames = slowFrames = slowWins = fastWins = 0; },
    reset() { acc = frames = slowFrames = slowWins = fastWins = hold = 0; },
    // dt in milliseconds since the previous frame; true when the scale has changed
    frame(dt) {
      if (!(dt > 0) || dt > 90) return false;              // paused, hidden tab or a hitch outside the game's own cost
      acc += dt; frames++; if (dt > slow) slowFrames++;
      if (acc < span) return false;
      const avg = acc / frames, n = frames, sf = slowFrames;
      acc = frames = slowFrames = 0;
      if (avg > slow && sf >= Math.max(2, n * .15)) { slowWins++; fastWins = 0; }
      else if (avg < fast && sf === 0) { fastWins++; slowWins = 0; }
      else { slowWins = 0; fastWins = 0; }
      if (hold > 0) hold--;
      if (slowWins >= 2 && scale > min) {
        scale = Math.max(min, scale * down); slowWins = 0; fastWins = 0; hold = cooldown; return true;
      }
      if (scale === min && slowWins >= 2) { slowWins = 0; fastWins = 0; hold = cooldown; }
      if (fastWins >= 4 && hold === 0 && scale < max) { scale = Math.min(max, scale + up); fastWins = 0; return true; }
      return false;
    },
  };
}
