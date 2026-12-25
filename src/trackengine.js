// The face and body trackers (MediaPipe). They run in a worker (trackworker.js), so the 20-40 ms they take per
// webcam frame don't hold up drawing; in a browser where that fails, on the page itself (tracking.js).

// Offline app: the models (models/*.task, bundled by `npm run models`) and the engine come
// from the app itself, never from the internet. (A website build keeps them where site.js says.)
import { SITE } from './site.js';

const FACE_MODEL = `${SITE.models}face_landmarker.task`;
const POSE_MODEL = (q) => `${SITE.models}pose_landmarker_${q}.task`;

/**
 * The tracking engine (~10 MB of WebAssembly), downloaded once per page and shared. Without this
 * every tracker (face, body, a CPU fallback, each change of body-tracker quality) fetches it
 * again, and private windows and phones often don't cache a file this big, so each fetch
 * is a full download.
 */
async function shareWasm(fileset) {
  if (typeof fileset?.wasmBinaryPath !== 'string' || fileset.wasmBinaryPath.startsWith('blob:')) return fileset;
  try {
    const res = await fetch(fileset.wasmBinaryPath);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = new Blob([await res.arrayBuffer()], { type: 'application/wasm' });
    return { ...fileset, wasmBinaryPath: URL.createObjectURL(blob) };
  } catch (e) {
    if (SITE.web) throw new Error('The tracking files could not be downloaded. Check your connection and try again');
    console.warn('Could not preload the tracking engine; each tracker will load it', e);
    return fileset;
  }
}

/** Creates a tracker on the graphics card or the CPU (on: 'GPU' | 'CPU'), or on the other one if that fails. */
async function create(Landmarker, fileset, on, modelAssetPath, options) {
  const make = async (delegate) => {
    // In a worker the library loads its engine as a module, which only introduces itself the first time.
    if (fileset.module) globalThis.ModuleFactory = (await import(fileset.wasmLoaderPath)).default;
    return Landmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', ...options });
  };
  try { return await make(on); } catch (e) { console.warn(`Tracking on the ${on} failed`, e); return make(on === 'GPU' ? 'CPU' : 'GPU'); }
}

export class TrackEngine {
  /** lib: the @mediapipe/tasks-vision module. worker: whether this runs in one. on: 'GPU' | 'CPU'. */
  constructor(lib, { worker = false, on = 'GPU' } = {}) {
    this.lib = lib; this.worker = worker; this.on = on;
    this.face = this.body = null;
    this.quality = null;
  }

  /** face: false when this one only tracks the body. */
  async init(face = true) {
    const files = await this.lib.FilesetResolver.forVisionTasks(SITE.wasm, this.worker);
    if (SITE.wasmFiles) files.wasmBinaryPath = files.wasmBinaryPath.replace(SITE.wasm, SITE.wasmFiles);
    this.fileset = await shareWasm(files);
    this.fileset.module = this.worker;
    if (face) this.face = await create(this.lib.FaceLandmarker, this.fileset, this.on, FACE_MODEL, {
      numFaces: 1,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.4,   // a bit lower than default: keeps tracking at wider angles
      minTrackingConfidence: 0.4,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  }

  /** Turn body/arm tracking on (quality: 'lite' | 'full') or off (null). */
  async setPose(quality) {
    if (quality === this.quality) return;
    this.body?.close();
    this.body = null;
    this.quality = quality;
    if (!quality) return;
    const body = await create(this.lib.PoseLandmarker, this.fileset, this.on, POSE_MODEL(quality), {
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    if (this.quality === quality) this.body = body; else body.close();   // switched again while loading
  }

  /** One webcam frame. withBody: run the body tracker too. Returns plain data (body: undefined when it didn't run). */
  detect(frame, ts, withBody) {
    const out = {}, t0 = performance.now();
    if (this.face) {
      const face = this.face.detectForVideo(frame, ts);
      out.face = {
        landmarks: face.faceLandmarks?.[0] ?? null,
        matrix: face.facialTransformationMatrixes?.[0]?.data ?? null,
        shapes: Object.fromEntries((face.faceBlendshapes?.[0]?.categories ?? []).map((c) => [c.categoryName, c.score])),
        ms: performance.now() - t0,
      };
    }
    const t1 = performance.now();
    if (withBody && this.body) {
      const body = this.body.detectForVideo(frame, ts);
      out.body = { image: body.landmarks?.[0] ?? null, world: body.worldLandmarks?.[0] ?? null, ms: performance.now() - t1 };
    }
    return out;
  }
}
