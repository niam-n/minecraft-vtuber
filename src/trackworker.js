// Runs the trackers away from the page. Messages in: { type: 'init', lib, on, face }, { type: 'pose', quality },
// { type: 'frame', frame: ImageBitmap, ts, body }. Each gets one answer { type, ... }, or { type, error }.
import { TrackEngine } from './trackengine.js';

let engine, queue = Promise.resolve();
const answer = {
  async init({ lib, on, face }) { engine = new TrackEngine(await import(lib), { worker: true, on }); await engine.init(face); return {}; },
  async pose({ quality }) { await engine.setPose(quality); return { quality }; },
  // The frame goes back too: the preview shows exactly the picture that was tracked.
  async frame({ frame, ts, body }) { return { frame, ...engine.detect(frame, ts, body) }; },
};
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const out = await answer[data.type](data);
      self.postMessage({ type: data.type, ...out }, out.frame ? [out.frame] : []);
    } catch (e) { data.frame?.close(); self.postMessage({ type: data.type, error: e?.message || String(e) }); }
  });
};
