// Dynamic resolution (an explicit player choice in the menu): the drawing scale drops in steps when the game cannot
// hold the target frame rate and climbs back slowly when there is headroom. Pure logic, tried by test/dynres.mjs.
// `target` is the frame rate to hold (default 60 fps); `slow` and `fast` are frame times in milliseconds derived from
// it unless given. The dead band between `fast` and `slow` avoids hunting on normal jitter, two slow windows in a row
// are needed to go down, four fast ones (and a cooldown) to come back up.
//
// A drop changes the number of pixels, which only helps when the GPU is the limit. After every drop the next `probe`
// windows check whether the frame time really improved by at least `minGain` (4% by default). If it did not, the
// frame cost is elsewhere (CPU, draw calls, scripts): the scale goes back to where it was and adaptation pauses for
// `suspend` windows instead of sitting at the minimum without any gain.
//
// Recovery probes (trying sharper pixels while the frame time is still above target) can fail when the GPU is still
// the bottleneck: the scale goes back down and the cooldown doubles after each failure, up to `maxSuspend` windows, so
// a GPU-bound scene does not keep climbing for a couple of seconds and falling back. Two windows at least `minGain`
// faster than the last failed attempt are evidence that the bottleneck changed: the cooldown resets and recovery is
// tried again.
export function createDynRes({ target = 60, slow, fast, min = .55, max = 1, down = .88, up = .03, cooldown = 3, window: span = 1000, probe: probeWins = 2, minGain = .04, suspend: suspendWins = 12, maxSuspend: maxSuspendWins } = {}) {
  const targetMs = 1000 / target;
  const slowMs = slow ?? targetMs * 1.10;
  const fastMs = fast ?? targetMs * 1.03;
  const maxSuspend = Math.max(suspendWins, maxSuspendWins ?? suspendWins * 8);
  let scale = max, acc = 0, frames = 0, slowFrames = 0, slowWins = 0, fastWins = 0, hold = 0, slowSum = 0;
  let probe = null, suspendedWins = 0, recoveryWins = 0, recoveryBase = 0;      // probe: { from, base, sum, n } after a drop; suspendedWins: CPU-bound cooldown
  let failedRecovery = 0, lastFailBase = 0, improveWins = 0;
  const clearWindow = () => { acc = frames = slowFrames = 0; };
  const clearWins = () => { slowWins = fastWins = slowSum = 0; };
  const clearRecovery = () => { recoveryWins = recoveryBase = 0; };
  const clearBackoff = () => { failedRecovery = 0; lastFailBase = 0; improveWins = 0; };
  const stopProbe = () => { probe = null; };
  const failCooldown = () => Math.min(maxSuspend, suspendWins * (2 ** Math.min(failedRecovery, 3)));
  const clamp = s => Math.max(min, Math.min(max, Number.isFinite(s) ? s : max));
  const startRecovery = (from, base) => {
    scale = Math.min(max, from / down);
    probe = { from, base, sum: 0, n: 0, recovery: true };
  };
  return {
    target, targetMs, slow: slowMs, fast: fastMs, min, max, probe: probeWins, minGain, suspend: suspendWins,
    get scale() { return scale; },
    get probing() { return !!probe; },
    get suspended() { return suspendedWins > 0; },
    get remainingSuspend() { return suspendedWins; },
    get failedRecovery() { return failedRecovery; },
    set(s) { scale = clamp(s); clearWindow(); clearWins(); hold = 0; stopProbe(); suspendedWins = 0; clearRecovery(); clearBackoff(); },
    reset() { clearWindow(); clearWins(); hold = 0; stopProbe(); suspendedWins = 0; clearRecovery(); clearBackoff(); },
    // dt in milliseconds since the previous frame; true when the scale has changed
    frame(dt) {
      if (!(dt > 0) || dt > 90) return false;              // paused, hidden tab or a hitch outside the game's own cost
      acc += dt; frames++; if (dt > slowMs) slowFrames++;
      if (acc < span) return false;
      const avg = acc / frames, n = frames, sf = slowFrames, prevSlowSum = slowSum;
      clearWindow();
      if (suspendedWins > 0) {
        // Sustained faster frames at the reduced scale mean the bottleneck may have moved away from the GPU.
        if (failedRecovery > 0 && lastFailBase > 0) {
          if (avg <= lastFailBase * (1 - minGain)) improveWins++;
          else improveWins = 0;
          if (improveWins >= 2) {
            clearBackoff();
            clearWins();
            suspendedWins = 0;
            if (scale < max) {
              const from = scale;
              startRecovery(from, avg);
              return true;
            }
            return false;
          }
        }
        suspendedWins--; if (hold > 0) hold--; clearWins();
        // A failed down-probe at an already reduced scale may mean the bottleneck changed.
        // Try recovering detail once the cooldown has elapsed, even if FPS is still low.
        if (!suspendedWins && scale < max) {
          const from = scale;
          startRecovery(from, avg);
          return true;
        }
        return false;
      }
      if (probe) {
        probe.sum += avg; probe.n++;
        if (probe.n < probeWins) return false;
        const gained = 1 - (probe.sum / probe.n) / probe.base;
        clearWins();
        if (probe.recovery) {
          const from = probe.from, base = probe.base;
          stopProbe();
          if (gained < -minGain) {
            scale = from;
            failedRecovery++; lastFailBase = base; improveWins = 0;
            suspendedWins = failCooldown();
            return true;
          }
          clearBackoff();
          suspendedWins = suspendWins;
          return false;
        }
        if (gained < minGain) {                            // no measurable gain from fewer pixels: CPU-bound
          scale = probe.from; stopProbe(); hold = 0; suspendedWins = suspendWins;
          return true;
        }
        clearBackoff();
        stopProbe();                                       // the drop paid off: normal rules can continue from here
        if (hold > 0) hold--;
        return false;
      }
      if (avg > slowMs && sf >= Math.max(2, n * .15)) { slowWins++; slowSum = prevSlowSum + avg; fastWins = 0; }
      else if (avg < fastMs && sf === 0) { slowWins = 0; slowSum = 0; fastWins++; }
      else { clearWins(); }
      if (hold > 0) hold--;
      if (slowWins >= 2 && scale > min) {
        const prev = scale, base = slowSum / slowWins;
        scale = Math.max(min, scale * down);
        probe = { from: prev, base, sum: 0, n: 0 };
        clearWins(); hold = cooldown;
        return true;
      }
      if (scale === min && slowWins >= 2) {
        recoveryBase += slowSum / slowWins; recoveryWins++;
        clearWins(); hold = cooldown;
        if (recoveryWins >= 6) {
          const from = scale, base = recoveryBase / recoveryWins;
          clearRecovery();
          startRecovery(from, base);
          return true;
        }
      } else if (avg <= slowMs || scale !== min) clearRecovery();
      if (fastWins >= 4 && hold === 0 && scale < max) { scale = Math.min(max, scale + up); fastWins = 0; return true; }
      if (fastWins > 4) fastWins = 4;
      return false;
    },
  };
}
