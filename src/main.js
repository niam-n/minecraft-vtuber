import * as THREE from 'three';
import { Stage, CAMERA_PRESETS, headTurn, anchorView, placeView } from './scene.js';
import { Avatar } from './model.js';
import { FaceTracker, PoseFilter } from './tracking.js';
import { defaultSkin, designedSkin, rememberSiteSkin, skinFromFile, storeSkin, storedSkin, clearStoredSkin } from './skin.js';
import { loadSettings, saveSettings, mergeImported, DEFAULTS } from './settings.js';
import { createCloud } from './cloud.js';
import { CloudLink } from './relay.js';
import { isDefaultRig } from './facerig.js';
import { buildGui } from './ui.js';
import { Mic, MouthGate, FaceMouthGate, jawFlow } from './audio.js';
import { FaceEditor } from './editor.js';
import { FaceStudio } from './studio.js';
import { autoPatches, defaultSkinPatches } from './faces.js';
import { drawOverlay, drawBody } from './overlay.js';
import { ArmFilter } from './arms.js';
import { BodyFilter, measureBody } from './body.js';
import { PosePlayer, POSES } from './poses.js';
import { addMove, isIdle, MovePlayer, MoveFollower, MOVES, wholeBody } from './moves.js';
import { Background, loadBackgroundFile, saveBackgroundFile } from './background.js';
import { fetchState, fetchBackground, uploadBackground, deleteBackground, Link, packPose } from './sync.js';
import { skinFromDataURL } from './skin.js';
import { capeFromFile, capeFromHash, capeFromDataURL, storeCape, storedCape } from './cape.js';
import { CapePicker } from './capepicker.js';
import { onTap, Remote } from './remote.js';
import { Glance, lensFrom, Patience, peeking } from './lens.mjs';
import { pointing, standTo, Turner } from './turning.mjs';
import { THINGS } from './things.mjs';
import { SITE } from './site.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// /overlay = the OBS Browser Source: no UI, no webcam, just the model driven by the control page.
const OVERLAY = location.pathname.startsWith('/overlay') || params.has('overlay');
// ?agent on a website: a language model has the model as its body (agent.mjs) and the page plays its voice. It wears the site's own skin, and blinks.
const AGENT = SITE.web && params.has('agent');
// /overlay?key=… is a signed-in user's overlay on the hosted site (the key is secret, per user).
const OVERLAY_KEY = OVERLAY && /^[0-9a-f]{32}$/.test(params.get('key') || '') ? params.get('key') : null;
// Running from the local server (npm start / start.bat), which also stores shared state.
const LOCAL_SERVER = !SITE.web && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// A browser that had an overlay key before this visit may already have OBS set up (see connectLink).
const HAD_OVERLAY_KEY = (() => { try { return !!localStorage.getItem('mcvt.overlayKey'); } catch { return false; } })();
// Hosted overlays: how long to stay in Realtime with no control page around, then how long to sleep between checks.
const OVERLAY_IDLE = 5 * 60e3, OVERLAY_CHECK = 15e3, OVERLAY_SLEEP = 60e3;
const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp);base64,/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Resolves once the browser has drawn the page (or soon, if the tab is hidden).
const nextPaint = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), sleep(150)]);
// Phones and tablets: touch-first and less GPU to spare.
const IS_PHONE = !!(navigator.userAgentData?.mobile ?? /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent))
  || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820);

/** Sets b's values in a, all the way down. */
function putInto(a, b) {
  for (const k of Object.keys(b)) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) putInto(a[k] ||= {}, b[k]); else a[k] = b[k];
}

/** A website has no settings panel: everyone gets its look, and only their calibration is remembered. The webcam never starts by itself. */
function siteSettings(saved) {
  const s = DEFAULTS();
  putInto(s, SITE.first || {});
  s.tracking.neutral = saved.tracking.neutral;
  s.tracking.autoStart = false;
  s.tracking.autoBlink = AGENT;
  if (AGENT) s.scene.camera = { pos: [28, 24, 76], target: [0, 16, 0] };   // it talks to the visitor: nearly from the front
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) s.animation.idleMove = '';
  return s;
}

function readOverlayCache() {
  try { return JSON.parse(localStorage.getItem(`mcvt.overlay.${OVERLAY_KEY}`)); } catch { return null; }
}

class App {
  async init() {
    this.overlay = OVERLAY;
    if (OVERLAY) document.body.classList.add('overlay-mode');
    // Supabase Realtime (config.js), only to connect this page to the OBS overlay on the hosted site.
    this.cloud = await createCloud();
    // The local server holds the shared state so the OBS overlay sees the same setup.
    this.serverSync = LOCAL_SERVER && !OVERLAY_KEY;
    // After an import/reset the local copy is newer, so it wins once.
    const preferLocal = sessionStorage.getItem('mcvt.preferLocal') === '1';
    sessionStorage.removeItem('mcvt.preferLocal');
    const server = preferLocal || !this.serverSync ? null : await fetchState();
    // A keyed overlay shows the last avatar it was sent until the control page connects.
    const remote = server || (OVERLAY_KEY ? readOverlayCache() : null);
    const firstVisit = !OVERLAY && !remote && localStorage.getItem('mcvt.settings.v1') === null;
    this.settings = remote?.settings ? mergeImported(remote.settings) : (OVERLAY ? DEFAULTS() : loadSettings());
    if (server?.settings && !OVERLAY) saveSettings(this.settings);
    if (SITE.web) { this.remote = new Remote(this); this.settings = siteSettings(this.settings); }
    if ((firstVisit || SITE.web) && IS_PHONE) {
      // Phones: start light. Everything can be turned back up under Performance and Arm tracking.
      const s = this.settings;
      s.arms.quality = 'lite';
      Object.assign(s.perf, { bodyEvery: 3, renderScale: 0.75, shadowSize: 1024 });
      s.lighting.shadows = false;
      s.tracking.previewSize = 'small';
      saveSettings(s);
      this.phoneDefaults = !SITE.web;
    }

    this.stage = new Stage($('stage'));
    this.avatar = new Avatar();
    this.stage.scene.add(this.avatar.root);
    this.stage.scene.add(this.avatar.nametag.group);
    this.tracker = new FaceTracker($('video'));
    this.tracker.onEnded = () => this.reconnectCamera();
    this.filter = new PoseFilter();
    this.armFilter = new ArmFilter();
    this.bodyFilter = new BodyFilter();
    this.poses = new PosePlayer();
    this.moves = new MovePlayer();
    this.moveFollower = new MoveFollower();
    this.mic = new Mic();
    this.gate = new MouthGate();
    this.faceGate = new FaceMouthGate();
    this.overlays = 0;

    // Background: server copy first; otherwise the browser's own copy (and share it).
    this.bg = new Background($('bg'));
    // Backgrounds stay in this browser (and the local server).
    const serverBg = preferLocal || !this.serverSync ? null : await fetchBackground();
    if (serverBg) await this.bg.setFile(serverBg, !OVERLAY).catch(() => {});
    else if (!OVERLAY) {
      const local = await loadBackgroundFile();
      if (local) {
        await this.bg.setFile(local, false).catch(() => {});
        if (this.serverSync) uploadBackground(local).catch(() => {});
      }
    }
    // Skin: same idea.
    if (remote?.skin && DATA_IMAGE.test(remote.skin)) {
      try { this.skin = await skinFromDataURL(remote.skin); if (!OVERLAY) storeSkin(remote.skin); } catch { this.skin = null; }
    }
    this.skin ||= (OVERLAY ? null : await (this.remote ? this.remote.firstSkin(AGENT) : storedSkin())) || await defaultSkin();
    if (!OVERLAY && !SITE.web) this.designedSkinURL = (await designedSkin())?.dataURL;   // to recognise it when saved
    // Cape: same idea (null = no cape).
    if (remote && 'cape' in remote) {
      this.cape = remote.cape && DATA_IMAGE.test(remote.cape) ? await capeFromDataURL(remote.cape).catch(() => null) : null;
      if (!OVERLAY) storeCape(this.cape?.dataURL ?? null);
    } else this.cape = OVERLAY ? null : await storedCape();
    if (!this.settings.face.patches) this.regenerateFaces(true);
    if (!OVERLAY) this.fitDefaultFace();   // the overlay can't tell which skin it is: it shows what it's sent
    if (firstVisit && !SITE.web) this.newInstallDefaults();
    if (SITE.web) this.settings.face.rig.useEyes = false;   // skins there have eyes of their own
    if (!OVERLAY && !SITE.web) { this.editor = new FaceEditor(this); this.studio = new FaceStudio(this); this.capePicker = new CapePicker(this); }
    this.rebuildModel();
    this.built = true;
    this.applyLighting();
    this.applyScene();
    if (!OVERLAY) delete this.settings.scene.camera?.own;   // whose it is counts until the page is closed
    this.stage.setCamera(this.settings.scene.camera || CAMERA_PRESETS.upper);
    if (AGENT) this.lens = { turner: new Turner(), glance: new Glance(), patience: new Patience(), home: this.stage.getCamera() };

    this.connectLink();
    this.last = this.lastRender = this.lastPoseSent = this.lastAnimFrame = performance.now();
    this.renderCount = 0; this.renderFps = 0; this.fpsT = this.last;
    this.applyPerf();
    this.stage.renderer.setAnimationLoop(() => this.frame());
    if (OVERLAY) {   // the overlay only draws what the control page sends
      // OBS keeps browser sources running, overnight too. With no control page around, leave
      // Realtime (it caps open connections) and look in again every minute.
      setInterval(() => {
        if (!(this.link instanceof CloudLink) || !this.controlAway) return;
        if (performance.now() - this.controlAway < (this.dozing ? OVERLAY_CHECK : OVERLAY_IDLE)) return;
        this.dozing = true;
        this.link.close();
        this.link = null;
        this._linkT = setTimeout(() => this.connectLink(), OVERLAY_SLEEP);
      }, 5000);
      return;
    }

    import(`${SITE.root}config.js`).then((c) => { if (c.default?.version) $('version').textContent = `v${c.default.version}`; }).catch(() => {});
    this.stage.controls.addEventListener('start', () => {   // dragging the camera takes it back from follow mode
      if (this.settings.scene.follow) { this.settings.scene.follow = false; this.followCtrl?.updateDisplay(); }
    });
    this.stage.controls.addEventListener('end', () => { this.settings.scene.camera = this.stage.getCamera(); this.save(); });
    this.stage.controls.addEventListener('change', () => {
      if (this.settings.scene.follow) return;   // overlays follow the head themselves
      const now = performance.now();
      if (this.overlays && now - (this._camSent || 0) > 40) { this._camSent = now; this.link?.send({ type: 'camera', camera: this.stage.getCamera() }); }
    });
    if (!SITE.web) this.gui = buildGui(this);
    this.setupInput();
    this.setupBackgroundTicks();
    this.status('Ready. Press Start webcam at the top.', 'warn');
    if (this.phoneDefaults) this.toast('Phone detected: using lighter settings (Lite arm tracking). Change them under Performance');
    if (preferLocal) this.pushState();
    if (this.remote) onTap(this.stage.renderer.domElement, () => this.remote.ontap?.());
    this.remote?.ready();

    // Load the tracking model in the background so the page appears immediately.
    // Turn the webcam/mic back on if they were on last time.
    if (this.settings.tracking.autoStart || new URLSearchParams(location.search).has('autostart')) this.startCamera();
    if (this.settings.audio.autoStart) this.startMic();
  }

  // ---------------------------------------------------------------- OBS link
  /**
   * The live link to OBS: the user's own Realtime channel + direct WebRTC when signed in
   * (relay.js), the local server's WebSocket when running locally (sync.js), or none.
   */
  connectLink() {
    clearTimeout(this._linkT);
    this.link?.close();
    this.link = null;
    this.overlays = 0;
    // Hosted: the control page only joins Realtime once this browser has used OBS (it caps open connections).
    const key = this.overlay ? OVERLAY_KEY : (this.hostedObs && (this.obsUsed || HAD_OVERLAY_KEY) ? this.overlayKey : null);
    const role = this.overlay ? 'overlay' : 'control';
    if (key && this.cloud) {
      this.link = new CloudLink(this.cloud.client, key, role, (m) => this.onLink(m));
      if (this.overlay) this.controlAway = performance.now();
      // shortcut: browsers from before the obsUsed flag look for an OBS overlay for 90 s (longer than a sleeping overlay's minute); drop this once they've had time to visit.
      else if (!this.obsUsed) this._linkT = setTimeout(() => { if (!this.obsUsed) { this.link?.close(); this.link = null; this.obsStatus?.(); } }, 90e3);
    } else if (this.serverSync) this.link = new Link(role, (m) => this.onLink(m));
    else if (this.overlay) console.warn(OVERLAY_KEY ? 'The OBS link is not set up on this site' : 'This overlay link has no key: copy it again from the control page');
    if (!this.overlay) { this.obsStatus?.(); this.pushState(true); }
  }

  onLink(m) {
    const local = this.link instanceof Link;
    if (!this.overlay) {
      if (m.type === 'open') this.pushState(true);              // (re)connected: make sure the other side is current
      if (m.type === 'overlays') {
        if (m.count > this.overlays) this.pushState(true);
        if (m.count) this.obsUsed = true;
        this.overlays = m.count;
      }
      if (m.type === 'closed' && local) this.overlays = 0;      // (a direct WebRTC link survives a channel hiccup)
      this.obsStatus?.();
      return;
    }
    switch (m.type) {
      case 'open':
        // Catch up on anything that changed while disconnected.
        if (local) this.queue(async () => { const st = await fetchState(); if (st) await this.applyRemoteState(st); await this.refreshRemoteBackground(); });
        break;
      case 'state': this.queue(async () => { await this.applyRemoteState(m.state); this.cacheOverlayState(m.state); }); break;
      case 'background': if (local) this.queue(() => this.refreshRemoteBackground()); break;
      case 'camera': if (m.camera) this.stage.setCamera(m.camera); break;
      case 'pose': this.remotePose = m; this.remotePoseAt = performance.now(); break;
      case 'controls':
        this.controlAway = m.count ? 0 : this.controlAway || performance.now();
        if (m.count) this.dozing = false;
        break;
    }
  }

  /** A keyed overlay remembers the last avatar, so OBS shows it straight away next time. */
  cacheOverlayState(state) {
    if (!OVERLAY_KEY) return;
    clearTimeout(this._cacheT);
    this._cacheT = setTimeout(() => {
      try { localStorage.setItem(`mcvt.overlay.${OVERLAY_KEY}`, JSON.stringify(state)); } catch { /* full: fine */ }
    }, 1000);
  }
  queue(fn) { this._q = (this._q || Promise.resolve()).then(fn).catch((e) => console.warn(e)); }

  async applyRemoteState(state) {
    if (!state?.settings) return;
    const next = mergeImported(state.settings);
    let skinChanged = false, capeChanged = false;
    if (state.skin && DATA_IMAGE.test(state.skin) && state.skin !== this.skin?.dataURL) {
      this.skin = await skinFromDataURL(state.skin);
      skinChanged = true;
    }
    if ('cape' in state && (state.cape || null) !== (this.cape?.dataURL ?? null)) {
      this.cape = state.cape && DATA_IMAGE.test(state.cape) ? await capeFromDataURL(state.cape).catch(() => null) : null;
      capeChanged = true;
    }
    const key = (s) => JSON.stringify([s.model, s.face, s.skin.arms]);
    const rebuild = skinChanged || key(next) !== key(this.settings);
    const camChanged = JSON.stringify(next.scene.camera) !== JSON.stringify(this.settings.scene.camera);
    this.settings = next;
    if (rebuild) this.rebuildModel(); else { this.avatar.settings = next; if (capeChanged) this.avatar.setCape(this.cape); }
    this.applyLighting(); this.applyScene(); this.applyPerf();
    if (camChanged && next.scene.camera) this.stage.setCamera(next.scene.camera);
  }

  async refreshRemoteBackground() {
    const blob = await fetchBackground();
    if (blob) await this.bg.setFile(blob, false); else await this.bg.clearFile();
    this.applyScene();
  }

  /** Send settings + skin to OBS overlays (and the local server, which saves them). */
  pushState(now = false) {
    if (this.overlay || !this.link) return;
    clearTimeout(this._pushT);
    const go = () => this.link?.send({ type: 'state', state: { settings: this.settings, skin: this.skin.dataURL, cape: this.cape?.dataURL ?? null } });
    if (now) go(); else this._pushT = setTimeout(go, 250);
  }

  /** Hosted site: OBS connects through Supabase Realtime, using this browser's own secret key. */
  get hostedObs() { return !!this.cloud && !this.serverSync; }
  /** This browser has copied an overlay URL or had an overlay connect: keep the hosted link open. */
  get obsUsed() { try { return localStorage.getItem('mcvt.obsUsed') === '1'; } catch { return false; } }
  set obsUsed(v) { try { localStorage.setItem('mcvt.obsUsed', v ? '1' : '0'); } catch { /* storage blocked */ } }
  /** This browser's secret OBS overlay key: made once and kept in this browser. */
  get overlayKey() {
    let k = null;
    try { k = localStorage.getItem('mcvt.overlayKey'); } catch { /* storage blocked */ }
    if (!/^[0-9a-f]{32}$/.test(k || '')) {
      k = crypto.randomUUID().replaceAll('-', '');
      try { localStorage.setItem('mcvt.overlayKey', k); } catch { /* storage blocked */ }
    }
    return k;
  }
  /** The OBS overlay URL, and copying it. Hosted site: a secret link for this browser. */
  get overlayUrl() {
    // Hosted: no key until the URL is first copied, so later visits don't look for an overlay that can't exist.
    if (this.hostedObs) return this.obsUsed || HAD_OVERLAY_KEY ? `${location.origin}/overlay?key=${this.overlayKey}` : '';
    return this.serverSync ? `${location.origin}/overlay` : '';
  }
  /** A new secret link (if the old one leaked). The old link stops working. */
  newOverlayLink() {
    if (!confirm('Make a new OBS overlay link? The old link stops working, so you\'ll need to paste the new one into OBS.')) return;
    try { localStorage.removeItem('mcvt.overlayKey'); } catch { /* storage blocked */ }
    this.connectLink();
    this.obsStatus?.();
    this.copyOverlayUrl();
  }
  async copyOverlayUrl() {
    if (this.hostedObs && !this.obsUsed) {
      this.obsUsed = true;
      if (!this.link) this.connectLink();
    }
    const url = this.overlayUrl;
    if (!url) return this.toast('The OBS overlay isn\'t available on this site. Run the app with the local server (npm start)', true);
    try { await navigator.clipboard.writeText(url); this.toast('Copied. In OBS add a Browser source and paste it. Keep this link private'); }
    catch { prompt('Copy this URL into an OBS Browser source:', url); }
  }

  /**
   * Browsers stop or slow animation frames when the window is minimised or covered (e.g. by OBS).
   * A worker timer keeps tracking and sending poses to OBS whenever animation frames stall.
   * (Not document.hidden: Electron keeps that false when the window is minimised, since backgroundThrottling is off.)
   */
  setupBackgroundTicks() {
    const src = 'setInterval(()=>postMessage(0),1000/30);';
    this.ticker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    this.ticker.onmessage = () => { if (performance.now() - this.lastAnimFrame > 100) this.frame(true); };
  }

  frame(background = false) {
    const now = performance.now();
    if (this.overlay) return this.overlayFrame(now);
    if (!background) this.lastAnimFrame = now;
    const hidden = document.hidden || background;
    // Tracking runs every display frame, so no webcam frames are missed even when rendering is capped.
    if (this.tracker.running && this.tracker.poll(hidden)) this.freshTrack = true;
    // First start: keep "please wait" up until a webcam frame has actually been tracked.
    if (this.busyWait && (this.tracker.seq > this.busyWait.seq || now > this.busyWait.until || !this.tracker.running)) {
      this.camWarm = this.tracker.seq > this.busyWait.seq;
      this.busyWait = null;
      this.hideBusy();
    }
    if (!hidden && this.overCap(now)) return;   // the cap limits drawing; hidden frames only track and send to OBS
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const fresh = this.freshTrack;
    this.freshTrack = false;
    const body = this.tracker.running ? measureBody(this.tracker.poseImage, this.tracker.poseWorld) : null;
    let pose = this.filter.update(this.tracker.running ? this.tracker.raw : null, this.settings, dt, now, this.tracker.seq, body?.head);
    this.bodyFilter.update(pose, body, this.settings, dt);
    pose.arms = this.armFilter.update(this.tracker.running ? this.tracker.poseImage : null, this.tracker.poseWorld, this.settings, dt, pose.torsoYaw);
    if (this.tracker.running) {
      const seen = !!this.tracker.raw;
      const armsTxt = this.settings.arms.enabled
        ? ` · arms: ${[pose.arms.left.seen && 'L', pose.arms.right.seen && 'R'].filter(Boolean).join(' ') || 'out of view'}` : '';
      const msg = seen ? `Tracking · ${this.tracker.fps.toFixed(0)} fps${armsTxt}`
        : pose.byBody ? `Face out of view: following your head with the body tracker${armsTxt}`
        : pose.lost ? 'Face lost: holding the last pose until it comes back' : 'No face found. Check lighting and look at the camera.';
      this.status(msg, seen || pose.byBody ? 'ok' : 'warn', true);
      if (fresh && !hidden) this.drawPreview(pose);
    }
    this.updateMouth(pose, now, dt);
    pose = this.autoBlink(pose, now);
    pose = this.poses.apply(pose, this.settings, dt, now / 1000);
    const moving = this.moves.active;
    pose.moves = this.moves.update(dt, this.settings.animation.idleMove);
    if (moving !== this.moves.active) this.showActive();   // it ended by itself
    pose = this.moves.eyes(pose);
    if (this.lens) pose = this.mindLens(pose, dt);
    if (this.settings.audio.mouthOff) pose = { ...pose, mouthLevel: 0, talk: 0, mouthOpen: 0 };   // poses can open it too
    const forced = this.editor?.previewState();
    if (forced) pose = { ...pose, blinkR: forced.eyeR, blinkL: forced.eyeL, mouthLevel: forced.mouth, talk: 0, mouthOpen: forced.mouth ? 0.4 : 0 };
    if (this.studio) pose = this.studio.apply(pose);   // the Face designer's test sliders, while it's open
    // The sticker mouth moves smoothly, also when a pose or a loud sound opens it at once.
    const open = Math.max(pose.mouthOpen || 0, pose.mouthLevel === 2 ? 0.75 : 0), was = this.mouthOpen || 0;
    pose.mouthOpen = this.mouthOpen = was + (open - was) * (1 - Math.exp(-dt / (open > was ? 0.025 : 0.05)));
    // Stream the pose to OBS overlays (at most ~60 times a second).
    // The clock steps by exactly 1/60 s: on a 144 Hz screen frames come 14 and 21 ms apart, and none may be left out.
    const due = now - this.lastPoseSent;
    if (this.overlays && due > 12) { this.lastPoseSent = due > 34 ? now : this.lastPoseSent + 1000 / 60; this.link?.send(packPose(pose)); }
    if (hidden) return;   // nobody can see this window: skip drawing, keep tracking
    this.pose = pose;
    this.avatar.update(pose, this.settings);
    this.followCamera(pose);
    this.frameMove(pose, dt);
    this.avatar.updateNametag(this.stage.camera, this.settings);
    this.stage.render();
    this.studio?.draw();
    this.countFps(now);
  }

  /** True when drawing now would exceed Max render FPS (the overlay gets it from the control page's settings). */
  overCap(now) {
    const cap = this.settings.perf.fpsCap;
    if (!cap) return false;
    const interval = 1000 / cap, elapsed = now - this.lastRender;
    if (elapsed < interval - 0.5) return true;
    // Step by exactly one interval so the average hits the cap on any refresh rate
    // (now - elapsed % interval overshot: a frame just under one interval didn't advance the clock).
    this.lastRender = elapsed > interval * 2 ? now : this.lastRender + interval;
    return false;
  }

  /** OBS overlay: animate the model from the latest pose the control page sent. */
  overlayFrame(now) {
    if (this.overCap(now)) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const r = this.remotePose;
    const p = (this._rp ||= {
      headYaw: 0, headPitch: 0, headRoll: 0, lean: 0, blinkL: false, blinkR: false, mouthLevel: 0, talk: 0, t: 0, expr: {},
      arms: { left: { q: new THREE.Quaternion(), qe: new THREE.Quaternion(), w: 0, seen: false }, right: { q: new THREE.Quaternion(), qe: new THREE.Quaternion(), w: 0, seen: false } },
    });
    p.t += dt;
    if (r) {
      // Relayed poses arrive a few times a second: ease towards them instead of jumping.
      const k = r.relayed ? 1 - Math.exp(-dt / 0.09) : 1;
      for (const key of ['headYaw', 'headPitch', 'headRoll', 'lean', 'talk']) p[key] += ((r[key] || 0) - p[key]) * k;
      // A control page still open from before an update doesn't send these: the shoulders then follow the head, the mouth the talking.
      for (const key of ['torsoYaw', 'torsoRoll', 'mouthOpen']) p[key] = r[key] == null ? undefined : (p[key] ?? r[key]) + (r[key] - (p[key] ?? r[key])) * k;
      for (const key of ['blinkL', 'blinkR', 'mouthLevel']) p[key] = r[key];
      for (const key in r.expr) p.expr[key] = (p.expr[key] || 0) + (r.expr[key] - (p.expr[key] || 0)) * k;
      for (const side of ['left', 'right']) {
        const src = r.arms?.[side], dst = p.arms[side];
        if (!src) { dst.w = 0; continue; }
        const q = (this._tq ||= new THREE.Quaternion());
        dst.q.slerp(q.fromArray(src.q), k); dst.qe.slerp(q.fromArray(src.qe), k);
        dst.w += (src.w - dst.w) * k; dst.seen = src.seen;
      }
      p.moves = this.moveFollower.update(r.moves, Math.min(1, (performance.now() - this.remotePoseAt) / 1000), dt, k);
    }
    this.avatar.update(p, this.settings);
    this.followCamera(p);
    this.frameMove(p, dt);
    this.avatar.updateNametag(this.stage.camera, this.settings);
    this.stage.render();
  }

  countFps(now) {
    this.renderCount++;
    if (now - this.fpsT < 500) return;
    this.renderFps = (this.renderCount * 1000) / (now - this.fpsT);
    this.renderCount = 0; this.fpsT = now;
    const el = $('fps');
    if (!this.settings.perf.showFps) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    const t = this.tracker, cam = t.cameraInfo;
    const parts = [`Render <b>${this.renderFps.toFixed(0)}</b> fps`];
    if (t.running) {
      parts.push(`Tracking <b>${t.fps.toFixed(0)}</b> fps`);
      if (cam) parts.push(`Webcam ${cam.width}×${cam.height} @ ${Math.round(cam.fps)}`);
      parts.push(`Face ${t.faceMs.toFixed(1)} ms` + (t.poseQuality ? ` · Body ${t.poseMs.toFixed(1)} ms` : ''));
    }
    el.innerHTML = parts.join('<span class="sep">|</span>');
  }

  /** Apply the Performance settings that don't need a restart. */
  applyPerf() {
    const p = this.settings.perf;
    this.stage.setRenderScale(p.renderScale);
    this.tracker.bodyEvery = Math.max(1, p.bodyEvery | 0);
    if (!p.showFps) $('fps').style.display = 'none';
  }

  /** One click: the cheap options for slower PCs. */
  fastPreset() {
    const s = this.settings;
    Object.assign(s.perf, { bodyEvery: 3, renderScale: 0.75, shadowSize: 1024, showFps: true });
    s.arms.quality = 'lite';
    s.lighting.shadows = false;
    s.tracking.overlay = s.tracking.overlay === 'mesh' ? 'contours' : s.tracking.overlay;
    this.applyPerf(); this.applyLighting(); this.applyArms(); this.save();
    for (const c of this.gui.controllersRecursive()) c.updateDisplay();
    this.toast('Fast preset applied: Lite body tracker, body every 3rd frame, 75% resolution, no shadows');
  }

  // ---------------------------------------------------------------- model / scene
  rebuildModel() {
    this.avatar.cape = this.cape;
    this.avatar.build(this.skin, this.settings);
    this.editor?.refresh();
  }
  /** Re-guess the expression faces from the skin (unless the user has painted their own). */
  /** Is this the skin the default face design is made for? */
  isDesignedSkin(skin) { return !!this.designedSkinURL && skin?.dataURL === this.designedSkinURL; }
  /** New installs (and Reset everything) start with these on; settings saved by older versions keep them off. */
  newInstallDefaults() {
    const rig = this.settings.face.rig;
    rig.useMouth = true;
    rig.useEyes = this.isDesignedSkin(this.skin);
    if (!rig.useEyes) rig.mouth.style = 'sticker';   // the design doesn't fit other skins, the sticker mouth does
    this.settings.model.hair = true;
  }
  /** The Default face of the design's own skin (eyes and mouth painted out) belongs to that skin, unless it was edited. */
  fitDefaultFace() {
    const P = this.settings.face.patches, def = defaultSkinPatches().designed;
    if (this.isDesignedSkin(this.skin)) P.designed ||= def;
    else if (JSON.stringify(P.designed) === JSON.stringify(def)) delete P.designed;
  }
  regenerateFaces(force = false) {
    const f = this.settings.face;
    if (!force && !f.autoGenerated) return false;
    // The design's own skin has hand-painted faces; any other skin gets faces guessed from it.
    f.patches = this.isDesignedSkin(this.skin) ? defaultSkinPatches() : autoPatches(this.skin, this.settings.model.showOuter);
    f.autoGenerated = true;
    this.avatar.invalidateFaces();   // head is rebuilt on the next frame
    this.save();
    return true;
  }
  applyLighting() { this.stage.applyLighting(this.settings); }
  applyScene() {
    // In OBS the background is usually transparent so the model sits on top of your scene.
    const s = this.settings;
    // ?green: the output window, captured as a window, where green + Chroma Key is reliable and transparency isn't.
    const eff = this.overlay && s.obs.transparent ? { ...s, scene: { ...s.scene, background: params.has('green') ? 'green' : 'transparent', place: '' } } : s;
    this.stage.applyScene(eff);
    this.bg?.apply(eff.scene);
    if (this.overlay) { this.stage.controls.enabled = false; return; }
    const tr = this.settings.tracking, pv = $('preview');
    pv.style.display = this.tracker?.running && tr.showPreview ? 'block' : 'none';
    pv.classList.toggle('mirror', tr.mirror);
    pv.classList.toggle('keep', tr.previewOnStream);
    pv.style.width = { small: '220px', medium: '320px', large: '440px' }[tr.previewSize] || '320px';
    if (this.tracker && !tr.showPreview) $('overlay').getContext('2d').clearRect(0, 0, 1e4, 1e4);
  }
  setView(name) {
    this.stage.setCamera(CAMERA_PRESETS[name]);
    if (this.settings.scene.follow) this.anchorFollow({});   // presets are framed for a head facing forward
    this.settings.scene.camera = this.stage.getCamera();
    this.save();
  }
  /** The head pivot in the world, and the turn of the face (yaw and pitch, no roll or talking nod). */
  headFrame(pose) {
    const head = this.avatar.groups.head;
    head.updateWorldMatrix(true, false);
    return { pivot: head.getWorldPosition(new THREE.Vector3()), q: headTurn(pose) };
  }
  /** Camera follow: remember where the camera is relative to the head now, as if facing forward. */
  anchorFollow(pose = this.pose || {}) {
    const { pivot, q } = this.headFrame(pose);
    this.settings.scene.followView = anchorView(this.stage.camera.position, this.stage.controls.target, pivot, q);
  }
  /** Camera follow: keep the camera's place relative to the head, so it turns as you turn. */
  followCamera(pose) {
    const sc = this.settings.scene, v = sc.followView;
    if (!sc.follow || !v) return;
    const { pivot, q } = this.headFrame(pose);
    placeView(v, pivot, q, this.stage.camera.position, this.stage.controls.target);
  }
  /** Movements that use the whole body: show all of it while they're on, until the user takes the camera (a preset gives it back). */
  frameMove(pose, dt) {
    const on = this.settings.poses.wholeBody && !this.stage.own && pose.moves?.findLast((m) => m.w > 0.5 && wholeBody(m.id))?.id;
    if (on !== this.moveOn) { this.moveOn = on; this.moveBox = on ? new THREE.Box3() : null; }
    if (on) this.avatar.bounds(this.moveBox);   // it grows with the movement, so the view doesn't bob along
    this.stage.frame(this.moveBox, dt);
  }
  save() {
    if (this.overlay) return;
    saveSettings(this.settings);
    this.pushState();
    $('preview').classList.toggle('mirror', this.settings.tracking.mirror);
  }

  // ---------------------------------------------------------------- skins
  /** site: on a website, which of its own skins this is ({ file, name }, remote.js); not for one the visitor brought. */
  setSkin(skin, label, site = null) {
    this.skin = skin;
    // The default design only fits its own skin: loading another one turns it off, unless the design was edited.
    const rig = this.settings.face.rig;
    if (!this.isDesignedSkin(skin) && isDefaultRig(rig)) { rig.useEyes = rig.useMouth = false; this.rigCtrls?.forEach((c) => c.updateDisplay()); }
    if (site) clearStoredSkin(); else storeSkin(skin.dataURL);
    if (this.remote) rememberSiteSkin(site?.file);
    const regenerated = this.regenerateFaces();
    this.fitDefaultFace();
    this.rebuildModel();
    this.save();
    this.remote?.wears(site);
    if (site) return;   // the page shows its name
    this.toast(`${label} loaded${skin.slim ? ' (slim arms detected)' : ''}${regenerated ? '' : '. Your painted faces were kept'}`);
    this.blinkTip();
  }
  /** After a skin change, a corner tip: the blink face is guessed from the skin and may not fit it. */
  blinkTip() {
    if (SITE.web) return;   // there is no Expression Editor to open
    $('blink-tip').classList.add('show');
    clearTimeout(this._tipT);
    this._tipT = setTimeout(() => $('blink-tip').classList.remove('show'), 10000);
  }
  pickSkinFile() { $('file-skin').click(); }

  // ---------------------------------------------------------------- capes
  /** cape: prepareCape() result or null. id: 'none' | 'custom' | official texture hash. */
  setCape(cape, id, name) {
    this.cape = cape;
    Object.assign(this.settings.cape, { id: cape ? id : 'none', name: cape ? name : '', show: cape ? true : this.settings.cape.show });
    storeCape(cape?.dataURL ?? null);
    this.avatar.setCape(cape);
    this.save(); this.refreshGui();
    this.capePicker?.refresh();
    this.toast(cape ? `Cape: ${name}` : 'Cape removed');
  }
  removeCape() { this.setCape(null); }
  pickCapeFile() { $('file-cape').click(); }
  async loadCapeFile(file) {
    try { this.setCape(await capeFromFile(file), 'custom', file.name.replace(/\.png$/i, '')); } catch (e) { this.toast(e.message, true); }
  }
  async useOfficialCape(entry) {
    try { this.setCape(await capeFromHash(entry.hash), entry.hash, entry.name); }
    catch { this.toast(`Couldn't download the ${entry.name} cape. Is this PC online?`, true); }
  }

  // ---------------------------------------------------------------- background image
  pickBackgroundFile() { $('file-bg').click(); }
  async setBackgroundFile(file) {
    try {
      await this.bg.setFile(file);
      if (this.serverSync) uploadBackground(file).catch((e) => this.toast(`OBS won't get this background: ${e.message}`, true));
      this.settings.scene.background = 'image';
      this.applyScene(); this.save(); this.refreshGui();
      this.toast(this.hostedObs
        ? `Background set to ${file.name || 'image'}. It's kept in this browser only, not in OBS: add your background in OBS behind the overlay`
        : `Background set to ${file.name || 'image'}`);
    } catch (e) { this.toast(`Could not use that background: ${e.message}`, true); }
  }
  async removeBackground() {
    await this.bg.clearFile();
    if (this.serverSync) await deleteBackground();
    this.settings.scene.bgUrl = '';
    this.settings.scene.background = 'color';
    this.applyScene(); this.save(); this.refreshGui();
    this.toast('Background image removed');
  }
  refreshGui() { for (const c of this.gui?.controllersRecursive() ?? []) c.updateDisplay(); }

  /** Dropped/picked image: a skin if it has skin dimensions, otherwise a background. */
  async loadImageFile(file) {
    if (file.name.endsWith('.json')) return this.applyImported(file);
    if (file.type.startsWith('video/')) return this.setBackgroundFile(file);
    try { this.setSkin(await skinFromFile(file), file.name); }
    catch (e) {
      if (/Not a Minecraft skin/.test(e.message)) {
        // Cape-only formats (46×22, 22×17) aren't skins; 64×32 capes need the cape button.
        if (file.type === 'image/png') try { return this.setCape(await capeFromFile(file), 'custom', file.name.replace(/\.png$/i, '')); } catch {}
        return this.setBackgroundFile(file);
      }
      this.toast(e.message, true);
    }
  }
  async loadSkinFile(file) {
    try { this.setSkin(await skinFromFile(file), file.name); } catch (e) { this.toast(e.message, true); }
  }
  async resetSkin() { clearStoredSkin(); this.skin = await defaultSkin(); this.regenerateFaces(); this.fitDefaultFace(); this.rebuildModel(); this.save(); this.toast('Using the default skin'); this.blinkTip(); }

  // ---------------------------------------------------------------- webcam
  async toggleCamera() { if (this.tracker.running) this.stopCamera(); else this.startCamera(); }
  async startCamera() {
    if (this.camStarting) return false;
    this.camStarting = true;
    const first = !this.camWarm;
    this.setCamButton();
    try {
      this.status('Starting webcam…', 'warn');
      if (first) {
        // The first start loads and warms up face tracking, which can freeze a phone for a few
        // seconds. Say so before it happens, and let the browser draw the message first.
        this.showBusy('Starting your webcam…', 'Setting up face tracking. This takes a few seconds the first time, and the page may pause for a moment. Your camera stays on your device.');
        await nextPaint();
      }
      await this.loadTracker();
      const p = this.settings.perf;
      await this.tracker.start(this.settings.tracking.deviceId, { fps: p.cameraFps, res: p.cameraRes });
      const cam = this.tracker.cameraInfo;
      if (cam && p.cameraFps > 30 && cam.fps && cam.fps < p.cameraFps - 1) {
        this.toast(`Your webcam is running at ${Math.round(cam.fps)} fps. It doesn't offer ${p.cameraFps} fps at this resolution`);
      }
      if (first) this.busyWait = { seq: this.tracker.seq, until: performance.now() + 20000 };
      this.settings.tracking.autoStart = true; this.save();
      this.applyScene();
      const cams = await FaceTracker.cameras();
      const opts = { 'Default camera': '' };
      cams.forEach((c, i) => { opts[c.label || `Camera ${i + 1}`] = c.deviceId; });
      this.camOptions = opts;
      this.deviceCtrl?.options(opts);
      return true;
    } catch (e) {
      console.error(e);
      const msg = e.name === 'NotAllowedError' ? 'Webcam permission was denied. Allow camera access in the address bar.' : `Webcam error: ${e.message}`;
      this.status(msg, 'err');
      this.busyWait = null;
      this.hideBusy();
      return false;
    } finally {
      this.camStarting = false;
      this.setCamButton();
    }
  }
  setCamButton() {
    this.remote?.changed();
    const b = $('btn-cam');
    if (!b) return;
    b.disabled = !!this.camStarting;
    b.textContent = this.camStarting ? 'Starting…' : this.tracker.running ? 'Stop webcam' : 'Start webcam';
    b.classList.toggle('on', this.tracker.running && !this.camStarting);
    document.body.classList.toggle('cam-on', this.tracker.running && !this.camStarting);   // shows the Calibrate button
  }
  showBusy(title, text) {
    this.remote?.say(`${title} The video stays on your device.`, 'busy');
    $('busy-title').textContent = title;
    $('busy-text').textContent = text;
    $('busy').classList.add('show');
  }
  hideBusy() { this.remote?.done(); $('busy').classList.remove('show'); }
  /** The camera was switched off from outside (Windows, another app): keep trying to get it back. */
  async reconnectCamera() {
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.tracker.stop();
    this.setCamButton();
    this.toast('The webcam was switched off by Windows or another app. Reconnecting…', true);
    while (this.settings.tracking.autoStart && !this.tracker.running) {
      await new Promise((r) => setTimeout(r, 2000));
      if (!this.settings.tracking.autoStart || this.tracker.running) break;   // stopped or restarted by hand
      if (await this.startCamera()) { this.toast('Webcam reconnected'); break; }
    }
    this.reconnecting = false;
  }
  stopCamera() {
    this.tracker.stop();
    this.filter.reset();
    this.armFilter.reset();
    this.bodyFilter.reset();
    this.settings.tracking.autoStart = false; this.save();
    this.setCamButton();
    this.applyScene();
    this.status('Webcam stopped', 'warn');
  }
  // ---------------------------------------------------------------- microphone
  toggleMic() { if (this.mic.running) this.stopMic(); else this.startMic(); }
  async startMic() {
    try {
      const a = this.settings.audio;
      await this.mic.start(a.deviceId, a.noiseSuppression);
      a.autoStart = true; this.save();
      this.micButton.name('Stop microphone');
      this.applyScene();
      const mics = await Mic.devices();
      const opts = { 'Default microphone': '' };
      mics.forEach((m, i) => { opts[m.label || `Microphone ${i + 1}`] = m.deviceId; });
      this.micOptions = opts;
      this.micDeviceCtrl.options(opts);
      if (this.mic.suspended) this.toast('Click anywhere on the page to switch the mic on');
    } catch (e) {
      console.error(e);
      this.toast(e.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in the address bar.' : `Microphone error: ${e.message}`, true);
    }
  }
  stopMic() {
    this.mic.stop();
    this.settings.audio.autoStart = false; this.save();
    this.micButton.name('Start microphone');
    this.applyScene();
  }
  /** Mouth level from the mic, the face tracker, or a combination of the two. */
  /** Auto-blink: a quick blink every 2–6 s, on top of tracked blinks. Returns a copy (pose is the filter's state). */
  autoBlink(pose, now) {
    if (!this.settings.tracking.autoBlink) return pose;
    const next = () => now + 2000 + Math.random() * 4000;
    this._blinkAt ||= next();
    if (now < this._blinkAt) return pose;
    if (now > this._blinkAt + 150) { this._blinkAt = next(); return pose; }
    return { ...pose, blinkL: true, blinkR: true };
  }

  /** An agent turns to a camera (the visitor's) and stands that way from then on: its movements start from there. */
  faceLens() {
    const { x, z } = this.stage.bound();
    if (Math.hypot(x, z) > 3) this.lens?.turner.aim(Math.atan2(x, z));   // not to one right above or below it
  }
  /** An agent points at something in the office (things.mjs) and turns as far as it takes; secs: how long, or 0. Returns the movement. */
  pointAt(name, secs) {
    const { turner } = this.lens, eye = this.stage.bound(), thing = new THREE.Vector3(...THINGS[name]), way = (v) => Math.atan2(v.x, v.z);
    const yaw = turner.aim(standTo(way(eye), way(thing)), true), own = (v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw).divideScalar(this.avatar.root.scale.x);
    const move = pointing(own(thing), lensFrom(own(eye), new THREE.Vector3(0, 28, 0)), secs, turner.left);
    move.short = move.label = `pointAt ${name}`;
    return addMove(move, true);
  }
  /** An agent and the visitor's camera (lens.mjs): it looks into it now and then while it only stands there, and doesn't put up with being peeked at. */
  mindLens(pose, dt) {
    const { turner, glance, patience, home } = this.lens, { stage } = this, eye = stage.eye(), body = this.avatar.places(eye);
    const how = !stage.glide && peeking(stage.camera, eye, body);
    if (patience.update(dt, how)) { stage.glideTo(home); this.remote?.face(); this.remote?.onpeek?.(how); }
    stage.glideOn(dt);
    const turn = turner.update(dt);
    this.avatar.root.rotation.y = turn.yaw;
    const look = glance.update(dt, lensFrom(body.eye, body.head), !!pose.moves?.every((m) => isIdle(m.id)));
    return { ...pose, turn, look };
  }

  updateMouth(pose, now, dt) {
    const a = this.settings.audio;
    if (a.mouthOff) { pose.mouthLevel = pose.talk = pose.mouthOpen = 0; $('mic').style.display = 'none'; return; }
    const voice = this.remote?.voice, micOn = !!voice || (this.mic.running && !this.mic.suspended);   // voice: what the page plays, instead of a microphone
    const faceOn = this.tracker.running && !!this.tracker.raw;   // a face is actually visible
    const mic = micOn ? this.gate.update(voice ? this.voiceDb(voice()) : this.mic.levelDb(), a, now, dt) : 0;
    const face = faceOn ? this.faceGate.update(this.tracker.raw.jaw, a, now, dt) : 0;
    const micT = micOn ? this.gate.talk : 0, faceT = faceOn ? this.faceGate.talk : 0;
    const faceO = faceOn ? jawFlow(this.faceGate.jaw, a, this.settings.tracking.neutral.jaw) : 0;
    const pick = (m, f) => a.source === 'mic' ? m : a.source === 'face' ? f : a.source === 'either' ? Math.max(m, f)
      : micOn && faceOn ? Math.min(m, f)   // both must agree
        : micOn ? m : f;                   // only one available: use it
    const level = pick(mic, face);
    pose.mouthLevel = level;
    pose.talk = pick(micT, faceT);
    pose.mouthOpen = pick(micT, faceO);
    this.drawMouthMeter(level, this.mic.running, this.tracker.running);
  }
  /** How loud a voice is next to its own loudest moments, so a quiet recording opens the mouth as far as a loud one. */
  voiceDb(db) {
    this.voicePeak = Math.max(db, (this.voicePeak ?? -30) - 0.01, -50);
    return db - this.voicePeak + this.settings.audio.loudDb + 1;
  }
  drawMouthMeter(level, micRunning, faceRunning) {
    const a = this.settings.audio, el = $('mic');
    const showMic = micRunning && a.source !== 'face', showFace = faceRunning && a.source !== 'mic';
    el.style.display = showMic || showFace ? 'block' : 'none';
    if (!showMic && !showFace) return;
    const clamp = (v) => `${Math.max(0, Math.min(100, v))}%`;
    const set = (name, show, value, quiet, loud) => {
      const row = el.querySelector(`[data-m="${name}"]`);
      row.style.display = show ? 'flex' : 'none';
      if (!show) return;
      row.querySelector('.fill').style.width = clamp(value);
      row.querySelector('.tick.quiet').style.left = clamp(quiet);
      row.querySelector('.tick.loud').style.left = clamp(loud);
    };
    const db = (v) => ((v + 80) / 80) * 100;
    set('mic', showMic, db(this.gate.db), db(a.quietDb), db(a.loudDb));
    set('face', showFace, this.faceGate.jaw * 100, a.faceQuiet * 100, a.faceLoud * 100);
    const label = this.mic.suspended && showMic ? 'click page to enable mic' : ['closed', 'talking', 'loud'][level];
    if (label !== this._micLabel) { $('mic-state').textContent = label; this._micLabel = label; }
  }

  /** Load / unload the body tracker to match the arm settings. */
  /**
   * The tracking engine (~4 MB) and models load on the first webcam start, not with the page,
   * so visitors who never start the webcam don't download them.
   */
  loadTracker() {
    this.trackerReady ||= this.tracker.init(this.trackOn()).then(() => this.applyArms()).catch((e) => {
      this.trackerReady = null;   // let the next Start webcam try again
      console.error(e);
      this.status(`Face tracking failed to load: ${e.message}`, 'err');
      throw e;
    });
    return this.trackerReady;
  }

  /** Which part of the computer tracks: see FaceTracker.init. */
  trackOn() {
    const on = this.settings.perf.trackOn;
    return on === 'cpu' || on === 'gpu' ? on : (navigator.hardwareConcurrency || 4) >= 8 && !matchMedia('(hover: none) and (pointer: coarse)').matches ? 'cpu' : 'gpu';
  }

  async applyArms() {
    const a = this.settings.arms;
    if (!this.tracker.loaded) return;   // not loaded yet: applied when the webcam first starts
    try {
      if (a.enabled) this.status(`Loading arm tracking (${a.quality})…`, 'warn');
      await this.tracker.setPose(a.enabled ? a.quality : null);
      if (!a.enabled) this.armFilter.reset();
      if (a.enabled && !this.tracker.running) this.status('Ready. Press Start webcam at the top.', 'warn');
    } catch (e) {
      console.error(e);
      this.toast(`Arm tracking failed to load: ${e.message}`, true);
    }
  }

  drawPreview(pose) {
    const tr = this.settings.tracking;
    if (!tr.showPreview) return;
    const t = this.tracker;
    const lost = !t.landmarks;
    drawOverlay($('overlay'), t.frame, lost ? t.lastLandmarks : t.landmarks, { style: tr.overlay, lost });
    if (this.settings.arms.enabled && tr.overlay !== 'off') {
      drawBody($('overlay'), t.poseImage, { minVisibility: this.settings.arms.minVisibility, arms: pose.arms, mirror: tr.mirror });
    }
    const deg = (r) => `${Math.round((r * 180) / Math.PI)}°`;
    const tag = $('preview-tag');
    const text = !lost
      ? `tracking  ·  turn ${deg(pose.headYaw)}  nod ${deg(pose.headPitch)}  tilt ${deg(pose.headRoll)}${pose.blinkL || pose.blinkR ? '  ·  blink' : ''}`
      : pose.byBody ? `face out of view: body tracker  ·  turn ${deg(pose.headYaw)}` : pose.lost ? 'face lost: holding pose' : 'no face';
    if (tag.textContent !== text) tag.textContent = text;
    tag.classList.toggle('lost', lost);
  }

  calibrate() {
    const r = this.tracker.raw;
    if (!r) return this.toast('Start the webcam and face the camera first', true);
    const body = measureBody(this.tracker.poseImage, this.tracker.poseWorld);
    this.settings.tracking.neutral = { ...(body && { body: { yaw: body.yaw, tilt: body.tilt, quality: this.tracker.poseQuality } }),
      yaw: r.yaw, pitch: r.pitch, roll: r.roll, x: r.x, y: r.y,
      gazeX: r.gazeX, gazeY: r.gazeY,
      gazeLX: r.gazeLX, gazeLY: r.gazeLY, gazeRX: r.gazeRX, gazeRY: r.gazeRY, browL: r.browL, browR: r.browR, smile: r.smile, round: r.round, smirk: r.smirk, jaw: r.jaw, blinkL: r.blinkL, blinkR: r.blinkR };   // your resting face, for the designed face
    this.save();
    this.toast('Calibrated: this is now your neutral pose');
  }

  // ---------------------------------------------------------------- settings files
  async exportSettings() {
    const name = 'mc-skin-vtuber-studio';
    // 'minecraft-vtuber' is the file format's id, shared with the website: keep it so files move both ways.
    const out = { app: 'minecraft-vtuber', version: 2, name, settings: this.settings, skin: this.skin.dataURL, cape: this.cape?.dataURL ?? null };
    // Include an uploaded background if it's a reasonable size.
    if (this.bg.blob && this.bg.blob.size <= 20e6) {
      out.background = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(this.bg.blob); });
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-') || 'avatar'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  importSettings() { $('file-settings').click(); }
  async applyImported(file) {
    try {
      if (file.size > 30e6) throw new Error('that file is too big');
      const json = JSON.parse(await file.text());
      if (!json || typeof json !== 'object') throw new Error('not a settings file');
      const imported = mergeImported(json.settings ?? json);
      // Only embedded images: a file shouldn't make the page fetch things from elsewhere.
      if (json.skin && !DATA_IMAGE.test(json.skin)) throw new Error('the skin in this file is not an embedded PNG');
      if (json.background && !/^data:(image|video)\//.test(json.background)) throw new Error('the background in this file is not embedded');
      const skin = json.skin ? await skinFromDataURL(json.skin) : null;
      const bg = json.background ? await (await fetch(json.background)).blob() : null;
      Object.assign(this.settings, imported);
      if (skin) { this.skin = skin; storeSkin(skin.dataURL); }
      if ('cape' in json) storeCape(json.cape && DATA_IMAGE.test(json.cape) ? json.cape : null);
      if (bg) {
        await saveBackgroundFile(bg);
        if (this.serverSync) await uploadBackground(bg).catch(() => {});
      }
      this.saveAndReload();
    } catch (e) { this.toast(`Could not import: ${e.message}`, true); }
  }
  resetAll() {
    if (!confirm('Reset all settings to defaults? (Your skin is kept.)')) return;
    this.settings = DEFAULTS();
    this.newInstallDefaults();
    this.saveAndReload();
  }

  saveAndReload() {
    localStorage.setItem('mcvt.settings.v1', JSON.stringify(this.settings));
    sessionStorage.setItem('mcvt.preferLocal', '1');   // this copy is newer than the server's
    location.reload();
  }

  // ---------------------------------------------------------------- input & HUD
  setupInput() {
    if (SITE.web) return this.acceptDrops((f) => this.loadSkinFile(f));
    $('ui-toggle').addEventListener('click', () => this.toggleUi());
    const tip = $('blink-tip');
    tip.querySelector('.x').addEventListener('click', () => tip.classList.remove('show'));
    tip.querySelector('.open').addEventListener('click', () => { tip.classList.remove('show'); this.studio.toggle(true); });
    // Touch screens (no keys): the Poses button opens a row of pose buttons, which stay usable with the GUI hidden.
    const list = $('pose-list');
    list.innerHTML = POSES.map((p) => `<button type="button" data-pose="${p.id}" aria-pressed="false" title="${p.label}">${p.short}</button>`).join('');
    list.innerHTML += MOVES.map((m) => `<button type="button" data-move="${m.id}" aria-pressed="false" title="${m.label}">${m.short}</button>`).join('');
    list.addEventListener('click', (e) => {
      const { pose, move } = e.target.closest('button')?.dataset || {};
      if (pose) this.togglePose(pose); else if (move) this.toggleMove(move);
    });
    $('poses-btn').addEventListener('click', () => {
      list.hidden = !list.hidden;
      $('poses-btn').setAttribute('aria-expanded', String(!list.hidden));
      $('poses-btn').classList.toggle('on', !list.hidden);
    });
    $('btn-cam').addEventListener('click', () => this.toggleCamera());
    $('btn-cal').addEventListener('click', () => this.calibrate());
    $('file-skin').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) this.loadSkinFile(f); e.target.value = ''; });
    $('file-cape').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) this.loadCapeFile(f); e.target.value = ''; });
    $('file-settings').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) this.applyImported(f); e.target.value = ''; });
    $('file-bg').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) this.setBackgroundFile(f); e.target.value = ''; });
    this.acceptDrops((f) => this.loadImageFile(f));
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'h' || e.key === 'H') this.toggleUi();
      if (e.key === 'c' || e.key === 'C') this.calibrate();
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const has = (p) => this.settings.poses.keys[p.id] && this.settings.poses.keys[p.id] === e.key.toLowerCase();
      const pose = POSES.find(has), move = !pose && MOVES.find(has);
      if (pose) this.togglePose(pose.id); else if (move) this.toggleMove(move.id);
    });
  }

  /** Files dropped on the page go to take(file). */
  acceptDrops(take) {
    let depth = 0;
    window.addEventListener('dragenter', (e) => { e.preventDefault(); depth++; $('drop').classList.add('show'); });
    window.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('drop').classList.remove('show'); } });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault(); depth = 0; $('drop').classList.remove('show');
      const f = e.dataTransfer.files[0];
      if (f) take(f);
    });
  }
  /** Preset poses: a key or the panel button turns one on; again (or another pose) turns it off. */
  togglePose(id) {
    this.poses.toggle(id);
    this.moves.stop();
    this.showActive();
  }
  /** Movements (moves.js), the same way. Those that don't repeat also stop by themselves. An idle one goes on below the rest, and after a restart. */
  toggleMove(id) {
    if (isIdle(id)) {
      const a = this.settings.animation;
      a.idleMove = a.idleMove === id && !this.moves.active ? '' : id;
      this.moves.stop();   // so it shows
      this.save();
    } else {
      this.moves.toggle(id);
      if (this.poses.active) this.poses.toggle(this.poses.active);
    }
    this.showActive();
  }
  moveIsOn(id) { return id === this.moves.active || id === this.settings.animation.idleMove; }
  /** Marks the pose or movement that's on in the panel and on the touch buttons. */
  showActive() {
    this.remote?.changed();
    this.updatePoseButtons?.();
    this.updateMoveButtons?.();
    for (const b of $('pose-list').children) {
      const on = b.dataset.pose ? b.dataset.pose === this.poses.active : this.moveIsOn(b.dataset.move);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  /** Hide / show all controls (H, or the Hide GUI button on touch screens). */
  toggleUi() {
    const hidden = document.body.classList.toggle('hide-ui');
    $('ui-toggle').setAttribute('aria-pressed', String(hidden));
    $('ui-toggle').textContent = hidden ? 'Show GUI' : 'Hide GUI';
  }
  status(text, level = 'ok', quiet = false) {
    if (quiet && this._statusText === text) return;
    this._statusText = text;
    if (level === 'err') this.remote?.say(text, 'error');
    $('status-text').textContent = text;
    $('status').className = `hud ${level}`;
  }
  toast(text, error = false) {
    this.remote?.say(text, error ? 'error' : '');
    const t = $('toast');
    t.textContent = text;
    t.style.color = error ? '#ff8c96' : '';
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }
}

const app = new App();
window.app = app;
app.init().catch((e) => {
  console.error(e);
  // No WebGL (graphics driver broken or blocked) is the usual reason the page stops here: say what to do.
  const gl = /WebGL/i.test(e.message);
  app.status(gl ? 'Could not start 3D graphics (WebGL). Update your graphics drivers and restart your computer, then try again.' : `Error: ${e.message}`, 'err');
});
