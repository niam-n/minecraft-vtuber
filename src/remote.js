// A website build has no controls of its own: the page around it drives the app through window.vtuber, which is
// there once 'vtuber:ready' fires on this window.
//   moves             [{ id, name, label, group, loops, idle }], group by group, as in the panel
//   playing           the movement that is on, or null
//   background        the idle one that goes on below it, or null
//   webcam            whether it is on (or starting)
//   calibrated        whether this visitor has set their neutral pose
//   play(id)          an idle one goes on in the background; again: it stops
//   stop(), toggleWebcam(), calibrate(), wearSkin(file)
//   onchange()        set by the page: `playing`, `background` or `webcam` changed
//   onsay(text, how)  set by the page: something to tell the visitor. how: 'error', 'busy' (until the next one; '' ends it) or ''
import { MOVES, MOVE_GROUPS } from './moves.js';

export class Remote {
  constructor(app) {
    this.app = app;
    this.moves = Object.entries(MOVE_GROUPS).flatMap(([id, group]) => MOVES.filter((m) => m.group === id)
      .map((m) => ({ id: m.id, name: m.short, label: m.label, group, loops: !!m.loop, idle: m.group === 'idle' })));
    this.onchange = this.onsay = null;
  }

  get playing() { return this.moves.find((m) => m.id === this.app.moves.active) || null; }
  get background() { return this.moves.find((m) => m.id === this.app.settings.animation.idleMove) || null; }
  get webcam() { return !!(this.app.tracker.running || this.app.camStarting); }

  get calibrated() { return 'blinkL' in this.app.settings.tracking.neutral; }

  play(id) { if (this.app.moves.active !== id) this.app.toggleMove(id); }
  stop() { if (this.app.moves.active) this.app.toggleMove(this.app.moves.active); }
  toggleWebcam() { return this.app.toggleCamera(); }
  calibrate() { this.app.calibrate(); }
  wearSkin(file) { return this.app.loadSkinFile(file); }

  changed() { this.onchange?.(); }
  say(text, how = '') { this.how = how; this.onsay?.(text, how); }
  /** What it was busy with is over. (An error said meanwhile stays.) */
  done() { if (this.how === 'busy') this.say(''); }

  ready() {
    window.vtuber = this;
    window.dispatchEvent(new Event('vtuber:ready'));
  }
}
