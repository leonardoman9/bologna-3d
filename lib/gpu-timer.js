// Time of the graphics card for each frame, for the telemetry (lib/perf-recorder.js): one timer query from the start of
// the frame to its end. The result comes a few frames later and is handed to done(tag, ms). Without the browser's timer,
// or when it says its clock was disturbed, nothing is reported.
// On Apple GPUs frames overlap and the figure can exceed the frame itself: it compares scenes, it is not a load.
export function gpuTimer(renderer, done) {
  const gl = renderer?.getContext?.(), ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if (!ext) return null;
  const pending = [], MAX = 32; let open = null;
  const drop = () => { if (!open) return; gl.endQuery(ext.TIME_ELAPSED_EXT); gl.deleteQuery(open); open = null; };
  return {
    begin() {
      drop();
      if (gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;      // somebody else is timing (tools/perf.mjs)
      open = gl.createQuery(); gl.flush(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open);
    },
    end(tag) {
      if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush(); pending.push({ q: open, tag }); open = null; }
      if (pending.length && gl.getParameter(ext.GPU_DISJOINT_EXT)) for (const p of pending.splice(0)) gl.deleteQuery(p.q);
      while (pending.length && (pending.length > MAX || gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE))) {
        const p = pending.shift();
        if (gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) done(p.tag, gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(p.q);
      }
    },
    stop() { drop(); for (const p of pending.splice(0)) gl.deleteQuery(p.q); },
  };
}
