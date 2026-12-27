// A website build has no controls of its own: the page around it drives the app through window.vtuber, which is
// there once 'vtuber:ready' fires on this window.
//   moves             [{ id, name, label, group, loops, idle }], group by group, as in the panel
//   playing           the movement that is on, or null
//   background        the idle one that goes on below it, or null
//   webcam            whether it is on (or starting)
//   calibrated        whether this visitor has set their neutral pose
//   skins             [{ file, name }], the website's own
//   skin              the one of them that is on; null: one the visitor brought
//   play(id)          an idle one goes on in the background; again: it stops
//   turnSkin(by)      puts on the next of `skins` (1) or the one before (-1), round and round. One the visitor brought is forgotten
//   stop(), toggleWebcam(), calibrate(), wearSkin(file)
//   perform(what, talking)  for an agent (agent-read.mjs, AGENT.md): plays a movement by name, or one it just made, or a list of them, one after
//                     another. Returns { names } of those it does, or { error } when there are none. Each is done in full or, while the agent's
//                     voice is on (talking), for the sentences it gave; an idle one goes on in the background, also after the others, until the next idle one
//   said()            the page: the voice has come to the end of a sentence
//   hush()            the page: the voice is over. What was waiting for more sentences goes on to the next one
//   face()            an agent turns to the visitor's camera, wherever that is, and stands that way from then on; while it points at something, only after that
//   lensAt            where that camera is around it, in degrees: 0 straight ahead as it stands at first, 90 to its left then
//   reset()           ends what an agent had it do, the idle one too
//   voice             set by the page while it plays someone's voice: a function that says how loud it is now, in dBFS; moves the mouth
//   onpeek(how)       set by the page, for an agent: the visitor had the camera for 5 seconds where nobody should be looking, 'below' (up at the hips) or
//                     'close' (to the hips or the chest); it is on its way back to where it was at first (lens.mjs)
//   ontap()           set by the page: the picture was tapped or clicked, not dragged
//   onchange()        set by the page: `playing`, `background`, `webcam` or `skin` changed
//   onsay(text, how)  set by the page: something to tell the visitor. how: 'error', 'busy' (until the next one; '' ends it) or ''
import { compose, wholeTime } from './agent.mjs';
import { LEAST, LIMITS, plain, understand } from './agent-read.mjs';
import { addMove, isIdle, madeMoves, MOVES, MOVE_GROUPS } from './moves.js';
import { lastSiteSkin, loadSiteSkin, siteSkins, storedSkin } from './skin.js';

const OVERLAP = 0.3;   // seconds before the end of a movement that the next one begins: a little before it fades out by itself (moves.js)

/** Calls back when an element is tapped or clicked: with one finger or the left button, let go soon and where it went down. */
export function onTap(element, call) {
  let from = null;
  element.addEventListener('pointerdown', (e) => { from = e.isPrimary && e.button === 0 ? e : null; });   // a second finger: a pinch
  element.addEventListener('pointercancel', () => { from = null; });
  element.addEventListener('pointerup', (e) => {
    if (from && e.isPrimary && e.timeStamp - from.timeStamp < 400 && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 8) call();
    from = null;
  });
}

export class Remote {
  constructor(app) {
    this.app = app;
    this.moves = Object.entries(MOVE_GROUPS).flatMap(([id, group]) => MOVES.filter((m) => m.group === id)
      .map((m) => ({ id: m.id, name: m.short, label: m.label, group, loops: !!m.loop, idle: m.group === 'idle' })));
    this.skins = [];
    this.skin = this.worn = null;   // worn: what the model has on; skin is ahead of it while the next one loads
    this.onchange = this.onsay = this.onpeek = this.ontap = this.voice = null;
  }

  get playing() { return this.moves.find((m) => m.id === this.app.moves.active) || null; }
  get background() { return this.moves.find((m) => m.id === this.app.settings.animation.idleMove) || null; }
  get webcam() { return !!(this.app.tracker.running || this.app.camStarting); }

  get calibrated() { return 'blinkL' in this.app.settings.tracking.neutral; }

  play(id) { if (this.app.moves.active !== id) this.app.toggleMove(id); }
  perform(what, talking = false) {
    const steps = [];
    let error = 'nothing to do';
    for (const one of [what].flat()) {
      try {
        const { stop, play, make, sentences, thing } = understand(one), name = plain(play || ''), all = [...madeMoves()].reverse().concat(MOVES);
        const move = make ? addMove(compose(make)) : all.find((m) => plain(m.id) === name) || all.find((m) => plain(m.short) === name || plain(m.label) === name);
        if (!move && thing) { steps.push({ thing, sentences, name: `pointAt ${thing}` }); continue; }   // made when it is its turn: it depends on where the camera is then
        if (!stop && !move) throw new Error(`no movement "${play}"`);
        steps.push({ move, sentences, name: stop ? 'stop' : move.source === 'agent' ? move.short : move.id });
      } catch (e) { error = e.message; }
    }
    if (!steps.length) return { error };
    this.talking = talking;
    this.takeSteps(steps);
    return { names: steps.map((s) => s.name) };
  }
  /** Does the first of these until its sentences are said, or all of it, and then the others. After the last one the model goes on with the idle movement it had last. */
  takeSteps([step, ...rest]) {
    clearTimeout(this.ending);
    this.waiting = null;
    if (this.away && !step?.thing) this.app.faceLens();   // it had turned to something
    this.away = !!step?.thing;
    const count = this.talking ? step?.sentences || 0 : 0, move = step?.thing ? this.app.pointAt(step.thing, count ? LIMITS.secs[1] : 0) : step?.move;   // counted: the arm stays out until then
    let long = 0;   // seconds until the next one, or the end
    if (!move) this.stop();
    else if (isIdle(move.id)) {
      this.app.settings.animation.idleMove = move.id;
      this.stop();
      long = rest.length ? LEAST : Infinity;
    } else {
      if (!move.loop) this.app.moves.stop();   // the same one twice: from the start again
      this.play(move.id);
      long = (move.loop ? move.from / move.fps : 0) + wholeTime(move) - OVERLAP;   // from: it gets to its first pose
    }
    if (count && long > 0 && long < Infinity) this.waiting = { count, next: () => this.takeSteps(rest) };   // one that is done once and is over before that: it stands until then
    else if (rest.length || (move && long < Infinity)) this.ending = setTimeout(() => this.takeSteps(rest), long * 1000);
  }
  said() { if (this.waiting && --this.waiting.count <= 0) this.waiting.next(); }
  hush() {
    this.talking = false;
    this.waiting?.next();
  }
  face() { if (!this.away) this.app.faceLens(); }
  get lensAt() { const { x, z } = this.app.stage.bound(); return Math.round((Math.atan2(x, z) * 180) / Math.PI); }
  /** Ends everything: the model stands as it did at first (but still turned the way it was). */
  reset() {
    this.takeSteps([]);
    this.app.settings.animation.idleMove = this.first;
  }
  stop() { if (this.app.moves.active) this.app.toggleMove(this.app.moves.active); }
  toggleWebcam() { return this.app.toggleCamera(); }
  calibrate() { this.app.calibrate(); }
  wearSkin(file) { return this.app.loadSkinFile(file); }

  /** The skin to start with: the one that was on last, or null for the website's default. always: the default, whatever was on. */
  async firstSkin(always = false) {
    this.skins = (await siteSkins()).map(({ file, name }) => ({ file, name }));
    const last = !always && this.skins.find((s) => s.file === lastSiteSkin());
    try { if (last) { const skin = await loadSiteSkin(last); this.skin = this.worn = last; return skin; } } catch { /* the default, then */ }
    const own = !always && await storedSkin();
    if (own) return own;
    const first = (await siteSkins()).find((s) => s.default);
    this.skin = this.worn = this.skins.find((s) => s.file === first?.file) || null;
    return null;
  }
  async turnSkin(by) {
    const { skins } = this, i = skins.indexOf(this.skin);
    if (!skins.length) return;
    const next = this.skin = skins[((i < 0 && by < 0 ? 0 : i) + by + skins.length) % skins.length];
    this.changed();
    try {
      const skin = await loadSiteSkin(next);
      if (this.skin === next) this.app.setSkin(skin, next.name, next);   // not when another one was asked for meanwhile
    } catch {
      if (this.skin !== next) return;
      this.skin = this.worn;
      this.changed();
      this.say(`${next.name} could not be loaded`, 'error');
    }
  }
  /** The model has a new skin on: one of `skins`, or null for one the visitor brought. */
  wears(entry) {
    this.skin = this.worn = entry;
    this.changed();
  }

  changed() { this.onchange?.(); }
  say(text, how = '') { this.how = how; this.onsay?.(text, how); }
  /** What it was busy with is over. (An error said meanwhile stays.) */
  done() { if (this.how === 'busy') this.say(''); }

  ready() {
    this.first = this.app.settings.animation.idleMove;
    window.vtuber = this;
    window.dispatchEvent(new Event('vtuber:ready'));
  }
}
