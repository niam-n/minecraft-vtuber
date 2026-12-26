// A website build has no controls of its own: the page around it drives the app through window.vtuber, which is
// there once 'vtuber:ready' fires on this window.
//   moves             [{ id, name, label, group, loops, idle }], group by group, as in the panel
//   playing           the movement that is on, or null
//   background        the idle one that goes on below it, or null
//   webcam            whether it is on (or starting)
//   calibrated        whether this visitor has set their neutral pose
//   skins             [{ file, name }], the website's own; and last, once there is one, the visitor's (file: '')
//   skin              the one of them that is on, or null
//   play(id)          an idle one goes on in the background; again: it stops
//   turnSkin(by)      puts on the next skin (1) or the one before (-1), round and round
//   stop(), toggleWebcam(), calibrate(), wearSkin(file)
//   onchange()        set by the page: `playing`, `background`, `webcam`, `skins` or `skin` changed
//   onsay(text, how)  set by the page: something to tell the visitor. how: 'error', 'busy' (until the next one; '' ends it) or ''
import { MOVES, MOVE_GROUPS } from './moves.js';
import { lastSiteSkin, loadSiteSkin, siteSkins, storedSkin } from './skin.js';

export class Remote {
  constructor(app) {
    this.app = app;
    this.moves = Object.entries(MOVE_GROUPS).flatMap(([id, group]) => MOVES.filter((m) => m.group === id)
      .map((m) => ({ id: m.id, name: m.short, label: m.label, group, loops: !!m.loop, idle: m.group === 'idle' })));
    this.skins = [];
    this.skin = this.worn = null;   // worn: what the model has on; skin is ahead of it while the next one loads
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

  /** The skin to start with: the one that was on last, or null for the website's default. */
  async firstSkin() {
    this.skins = (await siteSkins()).map(({ file, name }) => ({ file, name }));
    const own = await storedSkin(), last = this.skins.find((s) => s.file === lastSiteSkin());
    if (own) this.addOwn(own);
    try { if (last) { const skin = await loadSiteSkin(last); this.skin = this.worn = last; return skin; } } catch { /* the default, then */ }
    if (own) { this.skin = this.worn = this.own; return own; }
    const first = (await siteSkins()).find((s) => s.default);
    this.skin = this.worn = this.skins.find((s) => s.file === first?.file) || null;
    return null;
  }
  addOwn(skin) {
    if (!this.own) this.skins = [...this.skins, this.own = { file: '', name: 'Your skin' }];
    this.ownSkin = skin;
  }
  async turnSkin(by) {
    const { skins } = this, i = skins.indexOf(this.skin);
    if (!skins.length) return;
    const next = this.skin = skins[((i < 0 && by < 0 ? 0 : i) + by + skins.length) % skins.length];
    this.changed();
    try {
      const skin = next.file ? await loadSiteSkin(next) : this.ownSkin;
      if (this.skin === next) this.app.setSkin(skin, next.name, next);   // not when another one was asked for meanwhile
    } catch {
      if (this.skin !== next) return;
      this.skin = this.worn;
      this.changed();
      this.say(`${next.name} could not be loaded`, 'error');
    }
  }
  /** The model has a new skin on: one of `skins`, or without `entry` one the visitor brought. */
  wears(skin, entry) {
    if (!entry) this.addOwn(skin);
    this.skin = this.worn = entry || this.own;
    this.changed();
  }

  changed() { this.onchange?.(); }
  say(text, how = '') { this.how = how; this.onsay?.(text, how); }
  /** What it was busy with is over. (An error said meanwhile stays.) */
  done() { if (this.how === 'busy') this.say(''); }

  ready() {
    window.vtuber = this;
    window.dispatchEvent(new Event('vtuber:ready'));
  }
}
