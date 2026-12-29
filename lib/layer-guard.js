// Frame guard for one layer update: keeps the same protection as the old inline guard (after six consecutive
// failures the layer is not called any more), but exposes why it happened and never allocates on successful frames.
// `begin`/`end` are optional profiling hooks (called every attempt without creating per-frame objects here).
export function createLayerGuard(name, f, opts = {}) {
  const maxConsecutive = opts.maxConsecutive ?? 6;
  const frame = opts.frame || null;
  const begin = opts.begin || null;
  const end = opts.end || null;
  const onError = opts.onError || null;
  const state = {
    name, attempts: 0, completions: 0, lastOkFrame: -1,
    consecutiveErrors: 0, totalErrors: 0, disabled: false,
  };
  const update = (dt, t) => {
    if (state.disabled) return;
    state.attempts++;
    if (begin) begin();
    try {
      f(dt, t);
      state.completions++;
      state.consecutiveErrors = 0;
      if (frame) state.lastOkFrame = frame();
    } catch (e) {
      state.consecutiveErrors++;
      state.totalErrors++;
      if (state.consecutiveErrors >= maxConsecutive) state.disabled = true;
      if (onError) onError(e, state);
    } finally {
      if (end) end();
    }
  };
  update.state = state;
  return update;
}
