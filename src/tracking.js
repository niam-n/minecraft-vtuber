// Webcam + MediaPipe Face Landmarker -> raw head pose & expression values.
import * as THREE from 'three';

/**
 * How round (+, "oh") or wide (-, "ee") the lips are. b: blendshape name -> score. The pucker score often
 * reads high on a relaxed, shut mouth (up to 0.95 in test videos), so it only counts with the jaw open; the
 * funnel score stays near 0 at rest.
 */
export function lipRound(b) {
  return Math.max(b('mouthFunnel') * 2, (b('mouthPucker') - 0.3) * 1.4 * ramp(b('jawOpen'), 0.12, 0.3)) - (b('mouthStretchLeft') + b('mouthStretchRight'));
}

export class FaceTracker {
  constructor(video) {
    this.video = video;
    this.workers = null;      // { face, body }: run the trackers (trackworker.js)...
    this.engine = null;       // ...or the page does (trackengine.js)
    this.loaded = false;
    this.fresh = false;       // a worker found something that poll() hasn't reported yet
    this.stream = null;
    this.saw = null;          // the last webcam frame that was tracked
    this.raw = null;          // latest measurement
    this.landmarks = null;    // latest face landmarks (normalised image coords)
    this.lastLandmarks = null;
    this.frameNo = 0;         // webcam frames so far (while the window is visible)
    this.seq = 0;             // increments for every processed video frame
    this.bodyEvery = 1;       // run the body tracker every Nth frame
    this.faceMs = 0; this.poseMs = 0;   // smoothed cost of each tracker, milliseconds
    this.poseQuality = null;  // body tracker (arms) that's on: 'lite' | 'full' | null
    this.poseImage = null;    // latest pose landmarks, normalised image coords (+ visibility)
    this.poseWorld = null;    // latest pose landmarks, metres, hip-centred
    this.lastSeen = 0;
    this.fps = 0;
    this._frames = 0; this._fpsT = performance.now();
    this._m = new THREE.Matrix4();
    this._e = new THREE.Euler();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }

  /**
   * where: 'cpu': the face and the body each in a worker on the processor. Drawing never waits for them, and the
   * graphics card is free for it (and for games). 'gpu': on the graphics card, from the page, which draws nothing
   * meanwhile (15-40 ms per webcam frame); for computers with few processor cores.
   */
  async init(where = 'cpu') {
    if (where === 'cpu') {
      try { this.workers = await this.startWorkers(); } catch (e) { console.warn('Tracking runs on the page: no workers', e); }
    }
    if (!this.workers) await this.startEngine();
    this.loaded = true;
  }

  async startWorkers() {
    const lib = import.meta.resolve('@mediapipe/tasks-vision');   // workers don't know the page's import map
    const start = (part) => {
      const worker = new Worker(new URL('./trackworker.js', import.meta.url), { type: 'module' });
      const w = { part, worker, waiting: [], busy: false, saw: null, tick: 0 };   // saw: the last webcam frame it got
      worker.onmessage = ({ data }) => {
        if (data.type === 'frame') return this.onResult(w, data);
        const p = w.waiting.shift();
        if (data.error) p?.reject(new Error(data.error)); else p?.resolve(data);
      };
      w.ask = (msg) => new Promise((resolve, reject) => { w.waiting.push({ resolve, reject }); worker.postMessage(msg); });
      worker.onerror = (e) => {
        for (const p of w.waiting.splice(0)) p.reject(new Error(e.message || 'the worker did not start'));
        if (this.workers?.[part] === w) this.leaveWorkers(e);
      };
      return w;
    };
    const workers = { face: start('face'), body: start('body') };
    try { await Promise.all(Object.values(workers).map((w) => w.ask({ type: 'init', lib, on: 'CPU', face: w.part === 'face' }))); } catch (e) {
      for (const w of Object.values(workers)) w.worker.terminate();
      throw e;
    }
    return workers;
  }

  async startEngine() {
    const [{ TrackEngine }, lib] = await Promise.all([import('./trackengine.js'), import('@mediapipe/tasks-vision')]);
    const engine = new TrackEngine(lib);
    await engine.init();
    if (this.poseQuality) await engine.setPose(this.poseQuality);
    this.engine = engine;
  }

  /** A worker broke down while tracking: go on without them. */
  leaveWorkers(why) {
    console.error('A tracking worker failed; going on without', why);
    for (const w of Object.values(this.workers)) { w.worker.terminate(); for (const p of w.waiting.splice(0)) p.reject(new Error('the tracking worker stopped')); }
    this.workers = null;
    this.startEngine().catch((e) => console.error('Tracking could not go on', e));
  }

  /** Turn body/arm tracking on (quality: 'lite' | 'full') or off (null). */
  async setPose(quality) {
    if (quality === this.poseQuality) return;
    this.poseQuality = quality;
    this.poseImage = this.poseWorld = null;
    if (this.workers) await this.workers.body.ask({ type: 'pose', quality }); else await this.engine?.setPose(quality);
  }

  /** opts: { fps: 30 | 60, res: '480p' | '720p' } */
  async start(deviceId, opts = {}) {
    this.stop();
    const [w, h] = opts.res === '720p' ? [1280, 720] : [640, 480];
    this.stream = await navigator.mediaDevices.getUserMedia({
      // No camera chosen: ask for the front one (some phones default to the back). A preference, so webcams without one still work.
      video: { deviceId: deviceId ? { exact: deviceId } : undefined, facingMode: deviceId ? undefined : 'user', width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: opts.fps || 30 } },
      audio: false,
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    // Windows (or another app) can switch the camera off under us, e.g. when a fullscreen
    // game takes over. Report it so the app can reconnect. (Our own stop() doesn't fire this.)
    const stream = this.stream;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (this.stream === stream) this.onEnded?.(); });
    // Browsers may pause a video nobody can see; the tracker still needs its frames.
    this.video.onpause = () => { if (this.stream === stream) this.video.play().catch(() => {}); };
    // A live video's currentTime keeps advancing between frames, so it can't tell us
    // when a *new* webcam frame arrived. requestVideoFrameCallback can.
    if ('requestVideoFrameCallback' in this.video) {
      const onFrame = () => {
        if (this.stream !== stream) return;           // camera restarted/stopped
        this.frameNo++;
        this.video.requestVideoFrameCallback(onFrame);
      };
      this.video.requestVideoFrameCallback(onFrame);
    }
    this._frames = 0; this._fpsT = performance.now();
  }

  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    this.video.srcObject = null;
    this.raw = null;
    this.landmarks = this.lastLandmarks = null;
    this.poseImage = this.poseWorld = null;
    this.fresh = false;
  }

  get running() { return !!this.stream; }

  /** What the webcam actually delivers (it may ignore what we asked for). */
  get cameraInfo() {
    const s = this.stream?.getVideoTracks()[0]?.getSettings();
    return s ? { fps: s.frameRate, width: s.width, height: s.height } : null;
  }

  static async cameras() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput');
  }

  /** Draws a picture (the webcam, or a frame that comes back from the worker) at its real size into a canvas. */
  draw(canvas, picture, w, h) {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.getContext('2d', { alpha: false }).drawImage(picture, 0, 0, w, h);
    return canvas;
  }

  /** Call every frame. Returns true when a new measurement arrived. hidden: video frame callbacks are paused (window hidden or minimised). */
  poll(hidden = document.hidden) {
    const v = this.video;
    const arrived = this.fresh;                        // from a worker, since the last call
    this.fresh = false;
    if (!(this.workers || this.engine) || !this.stream || v.readyState < 2) return arrived;
    const id = 'requestVideoFrameCallback' in v && !hidden ? this.frameNo : -Math.floor(v.currentTime * (this.cameraInfo?.fps || 30));   // (its clock runs on between frames)
    // Track a copy of the frame on a canvas, and show that same picture as the preview, so the
    // outline always lines up with what was tracked (phones can lay out or rotate the <video>
    // element differently from the frames it delivers).
    const w = v.videoWidth, h = v.videoHeight, ts = performance.now();
    this.frame ||= document.createElement('canvas');
    if (this.engine) {
      if (id === this.saw) return false;               // no new webcam frame since last time
      this.saw = id;
      this._poseTick = (this._poseTick || 0) + 1;
      const body = !!this.poseQuality && this._poseTick >= this.bodyEvery;
      if (body) this._poseTick = 0;
      this.take(this.engine.detect(this.draw(this.frame, v, w, h), ts, body));
      return true;
    }
    // Each worker gets the newest frame as soon as it's done with the last one.
    let copy = null;
    for (const t of Object.values(this.workers)) {
      if (t.busy || t.saw === id || (t.part === 'body' && !this.poseQuality)) continue;
      t.saw = id;
      if (t.part === 'body' && ++t.tick < this.bodyEvery) continue;
      t.tick = 0;
      t.busy = true;
      copy ||= this.draw((this.copy ||= document.createElement('canvas')), v, w, h);
      createImageBitmap(copy).then((frame) => t.worker.postMessage({ type: 'frame', frame, ts, body: t.part === 'body' }, [frame]))
        .catch((e) => { t.busy = false; console.warn('Could not read the webcam frame', e); });
    }
    return arrived;
  }

  /** A worker is done with a frame. */
  onResult(w, data) {
    w.busy = false;
    if (data.error) return console.warn('Tracking failed on a frame:', data.error);
    if (this.stream && this.workers?.[w.part] === w) {
      if (w.part === 'face') this.draw(this.frame, data.frame, data.frame.width, data.frame.height);
      this.take(data);
      this.fresh = true;
      if (!document.hidden) this.fresh = this.poll(false) || this.fresh;   // the next frame may be waiting already
    }
    data.frame.close();
  }

  /** Takes over what the trackers found in a frame (TrackEngine.detect). */
  take(res) {
    if (res.body && this.poseQuality) {
      this.poseImage = res.body.image; this.poseWorld = res.body.world;
      this.poseMs += (res.body.ms - this.poseMs) * 0.1;
    }
    if (!res.face) return;
    const face = res.face;
    this.faceMs += (face.ms - this.faceMs) * 0.1;
    this._frames++;
    const now = performance.now();
    if (now - this._fpsT > 1000) { this.fps = (this._frames * 1000) / (now - this._fpsT); this._frames = 0; this._fpsT = now; }

    this.seq++;
    this.landmarks = face.landmarks;
    if (this.landmarks) this.lastLandmarks = this.landmarks;
    if (!face.matrix) { this.raw = null; return; }
    this._m.fromArray(face.matrix);
    this._m.decompose(this._p, this._q, this._s);
    this._e.setFromQuaternion(this._q, 'YXZ');
    const bs = face.shapes;
    const b = (name) => bs[name] ?? 0;
    this.raw = {
      yaw: this._e.y, pitch: this._e.x, roll: this._e.z,
      x: this._p.x, y: this._p.y, z: this._p.z,            // centimetres-ish, camera space
      blinkL: bs.eyeBlinkLeft ?? 0, blinkR: bs.eyeBlinkRight ?? 0,  // subject's own left/right
      jaw: bs.jawOpen ?? 0,
      // For the designed face (facerig.js). + = towards the subject's own left / up / raised / smiling.
      gazeX: (b('eyeLookOutLeft') + b('eyeLookInRight') - b('eyeLookInLeft') - b('eyeLookOutRight')) / 2,
      gazeY: (b('eyeLookUpLeft') + b('eyeLookUpRight') - b('eyeLookDownLeft') - b('eyeLookDownRight')) / 2,
      // The same for each eye alone (accessibility: one-eye tracking).
      gazeLX: b('eyeLookOutLeft') - b('eyeLookInLeft'), gazeLY: b('eyeLookUpLeft') - b('eyeLookDownLeft'),
      gazeRX: b('eyeLookInRight') - b('eyeLookOutRight'), gazeRY: b('eyeLookUpRight') - b('eyeLookDownRight'),
      browL: (b('browInnerUp') + b('browOuterUpLeft')) / 2 - b('browDownLeft'),
      browR: (b('browInnerUp') + b('browOuterUpRight')) / 2 - b('browDownRight'),
      smile: (b('mouthSmileLeft') + b('mouthSmileRight') - b('mouthFrownLeft') - b('mouthFrownRight')) / 2,
      round: lipRound(b),
      smirk: b('mouthSmileLeft') + b('mouthLeft') - b('mouthSmileRight') - b('mouthRight'),   // + = towards their own left
    };
    this.lastSeen = now;
  }
}

// Designed-face values (pose.expr), in avatar space: gx + = towards the viewer's right, gy + = up,
// brows + = raised, smile + = smiling (- = frowning), round + = round lips (- = wide), smirk + = the corner on the
// viewer's right higher, lids 0 = open .. 1 = shut. L / R = the avatar's own eyes.
const NO_EXPR = { gx: 0, gy: 0, browL: 0, browR: 0, smile: 0, round: 0, smirk: 0, lidL: 0, lidR: 0 };

/**
 * For someone with one eye: v (a measurement or the calibrated neutral) with both eyes read from
 * that one. eye: 'left' | 'right' (your own) | '' for both. The other eye is ignored.
 */
function eyeValues(v, eye) {
  if (eye !== 'left' && eye !== 'right') return v;
  const e = eye === 'left' ? 'L' : 'R';
  // ?? : a calibration saved before one-eye tracking only has the two-eye gaze.
  return { ...v, blinkL: v[`blink${e}`], blinkR: v[`blink${e}`], gazeX: v[`gaze${e}X`] ?? v.gazeX, gazeY: v[`gaze${e}Y`] ?? v.gazeY };
}

// Turned to the side or looking far down, the face tracker reads too little and then loses the face,
// well before the head stops moving. The body tracker still sees the nose and ears, so it takes over
// there. It understates head movements (Lite more than Full), so they're scaled up: measured on test
// videos of people turning to a full profile and looking down.
const BODY_GAIN = { lite: { yaw: 2.4, pitch: 1.5 }, full: { yaw: 1.5, pitch: 2 } };
const NOD_SLACK = 0.05;                                    // radians of body tracker wobble to ignore
const MAX_YAW = 1.5, MAX_PITCH = 1.1, MAX_ROLL = 1;        // how far the head turns, nods and tilts
const ramp = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Turns raw tracker output into a smoothed avatar pose. */
export class PoseFilter {
  constructor() {
    this.pose = { headYaw: 0, headPitch: 0, headRoll: 0, lean: 0, blinkL: false, blinkR: false, mouthLevel: 0, talk: 0, t: 0, lost: false, byBody: false, expr: { ...NO_EXPR } };
    this.reset();
  }

  /** Forget the held pose (e.g. when the webcam is switched off). */
  reset() {
    this.held = null;       // last good target pose, kept while the face is lost
    this.anchor = null;     // { pose, yaw, far, pitch }: that pose, and both trackers' readings then (see followBody)
    this.front = null;      // the body tracker's reading of a head facing the camera (its bias)
    this.lostSince = 0;
    this.shutL = this.shutR = false;
    this.lastRaw = null; this.lastRawT = 0; this.suspect = 0; this.rejected = false; this.lastSeq = -1;
  }

  /** The body tracker's head turn on the face tracker's scale (calibrated, not mirrored). faceYaw: the face tracker's, or null. */
  bodyYaw(head, settings, faceYaw) {
    const gain = (BODY_GAIN[settings.arms?.quality] || BODY_GAIN.full).yaw;
    if (faceYaw !== null && Math.abs(faceYaw) < 0.3) {   // near the front the face tracker is right: learn the bias
      const bias = head.yaw - faceYaw / gain;
      this.front = this.front === null ? bias : this.front + (bias - this.front) * 0.02;
    }
    return (head.yaw - (this.front ?? 0)) * gain;
  }

  /** The held pose, carried on by the body tracker while the face is lost. head: { yaw, pitch } from body.js. */
  followBody(head, settings) {
    const from = this.anchor, tr = settings.tracking, k = tr.headSensitivity;
    const clamp = (v, a) => Math.max(-a, Math.min(a, v));
    const far = this.bodyYaw(head, settings, null);
    // If the face tracker had it turned further, don't fall back: keep that difference, shrinking to nothing at the front.
    const extra = from.yaw * from.far > 0 && Math.abs(from.yaw) > Math.abs(from.far)
      ? (from.yaw - from.far) * Math.min(1, Math.max(0, far / from.far)) : 0;
    const headYaw = clamp((far + extra) * k * (tr.mirror ? -1 : 1), MAX_YAW);
    // Seen from the side, the nose and ears say little about nodding: keep the nod from before.
    const d = head.pitch - from.pitch, gain = (BODY_GAIN[settings.arms?.quality] || BODY_GAIN.full).pitch;
    const nod = Math.sign(d) * Math.max(0, Math.abs(d) - NOD_SLACK) * gain * (1 - ramp(Math.abs(headYaw), 0.35, 0.7));
    return { ...from.pose, headYaw, headPitch: clamp(from.pose.headPitch + nod * k * (tr.pitchInvert ? -1 : 1), MAX_PITCH) };
  }

  /** bodyHead: the head direction from the body tracker (body.js), or null. Used at wide angles and while the face is lost. */
  update(raw, settings, dt, now, seq = 0, bodyHead = null) {
    const tr = settings.tracking;
    const p = this.pose;
    p.t += dt;

    // At extreme angles MediaPipe sometimes returns one or two wildly wrong poses
    // just before losing the face. Ignore sudden jumps unless they persist.
    if (raw && seq !== this.lastSeq) {
      this.lastSeq = seq;
      const prev = this.lastRaw;
      const jump = prev && now - this.lastRawT < 400 &&
        Math.max(Math.abs(raw.yaw - prev.yaw), Math.abs(raw.pitch - prev.pitch), Math.abs(raw.roll - prev.roll)) > 0.6;
      if (jump && this.suspect < 3) { this.suspect++; this.rejected = true; }
      else { this.suspect = 0; this.rejected = false; this.lastRaw = raw; this.lastRawT = now; }
    }
    const eye = settings.accessibility?.oneEye;
    const good = raw && !this.rejected ? eyeValues(raw, eye) : null;

    let target, returning = false, exprTarget = NO_EXPR;
    if (good) {
      const n = eyeValues(tr.neutral, eye), k = tr.headSensitivity, m = tr.mirror ? -1 : 1;
      const clamp = (v, a) => Math.max(-a, Math.min(a, v));
      let yaw = good.yaw - n.yaw, far = null;
      if (bodyHead) {
        far = this.bodyYaw(bodyHead, settings, yaw);
        if (far * yaw > 0 && Math.abs(far) > Math.abs(yaw)) yaw += (far - yaw) * ramp(Math.abs(yaw), 0.6, 0.95);
      }
      target = {
        headYaw: clamp(yaw * k * m, MAX_YAW),
        headPitch: clamp((good.pitch - n.pitch) * k * (tr.pitchInvert ? -1 : 1), MAX_PITCH),
        headRoll: clamp((good.roll - n.roll) * k * m, MAX_ROLL),
        lean: clamp(-(good.x - n.x) * 0.012 * tr.lean * m, 0.35),
      };
      this.held = target;
      if (bodyHead) this.anchor = { pose: target, yaw, far, pitch: bodyHead.pitch };
      this.lostSince = 0;
      p.lost = p.byBody = false;
      // Blinks: on or off here, the model softens the movement (blink.js). Mirror swaps which avatar eye responds.
      const th = tr.blinkThreshold;
      // A shut eye has to open clearly before it counts as open, so it doesn't flutter around the threshold.
      const shut = (v, was) => v > (was ? th * 0.75 : th), both = (good.blinkL + good.blinkR) / 2;
      let L = this.shutL = shut(tr.winks ? good.blinkL : both, this.shutL), R = this.shutR = shut(tr.winks ? good.blinkR : both, this.shutR);
      if (tr.mirror) [L, R] = [R, L];
      p.blinkL = L && tr.detectBlinks; p.blinkR = R && tr.detectBlinks;
      // Designed face: relative to the calibrated face, scaled so a clear expression reaches about 1.
      const c = (v) => clamp(v, 1);
      // Eyelids: open at rest (calibrated, else just under the threshold), shut at the blink threshold.
      const lid = (v, rest) => {
        const open = Math.min(th - 0.05, Math.max(th - 0.25, rest == null ? th - 0.15 : rest + 0.05));
        return tr.detectBlinks ? Math.max(0, Math.min(1, (v - open) / (th - open))) : 0;
      };
      let lidL = lid(good.blinkL, n.blinkL), lidR = lid(good.blinkR, n.blinkR);
      if (!tr.winks) lidL = lidR = (lidL + lidR) / 2;
      let browL = c((good.browL - (n.browL || 0)) * 2.5), browR = c((good.browR - (n.browR || 0)) * 2.5);
      if (tr.mirror) { [lidL, lidR] = [lidR, lidL]; [browL, browR] = [browR, browL]; }
      exprTarget = {
        gx: c((good.gazeX - (n.gazeX || 0)) * 2 * m), gy: c((good.gazeY - (n.gazeY || 0)) * 2),
        smile: c((good.smile - (n.smile || 0)) * 2), browL, browR, lidL, lidR,
        round: c((good.round || 0) - (n.round || 0)), smirk: c(((good.smirk || 0) - (n.smirk || 0)) * 1.5 * m),
      };
    } else if (this.anchor && bodyHead) {
      target = this.held = this.followBody(bodyHead, settings);
      this.lostSince = 0;
      p.lost = false; p.byBody = true;
      p.blinkL = p.blinkR = false;
    } else {
      // Face lost: stay where we were (optionally drift back to centre after a while).
      p.byBody = false;
      if (!this.lostSince) this.lostSince = now;
      p.lost = !!this.held;
      p.blinkL = p.blinkR = false;
      const ret = tr.returnAfter;
      if (this.held && (ret <= 0 || now - this.lostSince < ret * 1000)) target = this.held;
      else { target = { headYaw: 0, headPitch: 0, headRoll: 0, lean: 0 }; returning = !!this.held; }
    }

    // Frame-rate independent exponential smoothing, plus a turn-speed limit
    // so the head can never snap across in a single frame.
    const sm = Math.min(0.97, tr.smoothing);
    let a = 1 - Math.pow(sm, dt * 60 * 0.5 + 0.0001);
    if (returning) a *= 0.2;
    const maxStep = tr.maxSpeed * dt;
    for (const key of ['headYaw', 'headPitch', 'headRoll', 'lean']) {
      const step = (target[key] - p[key]) * a;
      const lim = key === 'lean' ? maxStep * 0.5 : maxStep;
      p[key] += Math.max(-lim, Math.min(lim, step));
    }
    const ke = 1 - Math.exp(-dt / 0.04);   // light smoothing: expressions should feel instant
    for (const key in NO_EXPR) p.expr[key] += (exprTarget[key] - p.expr[key]) * ke;
    return p;
  }
}
