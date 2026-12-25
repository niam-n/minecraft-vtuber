// Body-pose landmarks -> how the shoulders are turned and tilted, and a rough head direction that
// keeps working when the face tracker loses the face (turned to the side, looking far down).
import * as THREE from 'three';

// MediaPipe pose landmark indices (subject's own left/right).
const NOSE = 0, EAR_L = 7, EAR_R = 8, SHOULDER_L = 11, SHOULDER_R = 12;
const clamp = (v, a) => Math.max(-a, Math.min(a, v));

/**
 * Angles in radians, not mirrored, signed like the face tracker's (yaw + = towards the subject's own
 * left, pitch + = down; tilt + = their left shoulder up). null when the shoulders aren't visible.
 * image: normalised landmarks (for visibility), world: 3D landmarks in metres (x right, y down, z away).
 */
export function measureBody(image, world) {
  const vis = (i) => image?.[i]?.visibility ?? 0;
  if (!world || Math.min(vis(SHOULDER_L), vis(SHOULDER_R)) < 0.5) return null;
  const l = world[SHOULDER_L], r = world[SHOULDER_R];
  const dx = l.x - r.x, dy = r.y - l.y, dz = r.z - l.z;
  const out = { yaw: Math.atan2(-dz, dx), tilt: Math.atan2(dy, Math.hypot(dx, dz)), head: null };
  if (vis(NOSE) >= 0.5 && Math.max(vis(EAR_L), vis(EAR_R)) >= 0.5) {
    const n = world[NOSE], a = world[EAR_L], b = world[EAR_R];
    const fx = n.x - (a.x + b.x) / 2, fy = (a.y + b.y) / 2 - n.y, fz = (a.z + b.z) / 2 - n.z;
    out.head = { yaw: Math.atan2(fx, fz), pitch: -Math.atan2(fy, Math.hypot(fx, fz)) };
  }
  return out;
}

const MAX_YAW = 1.3, MAX_TILT = 0.4;
const MAX_NECK = 1.4;        // the head can't be turned further than this from the shoulders
const LEARN = 1;             // seconds of tracking that set the resting shoulders when not calibrated
const MAX_REST = 0.25;       // a learned resting turn is never more than this (you may have started turned away)

/** Smoothed shoulder turn (torsoYaw) and tilt (torsoRoll), in avatar space. */
export class BodyFilter {
  constructor() { this.reset(); }

  reset() { this.yaw = 0; this.tilt = 0; this.w = 0; this.rest = null; this.quality = null; }

  /**
   * Adds torsoYaw / torsoRoll to pose. body: measureBody() or null (shoulders not visible: the body
   * then follows the head, as far as "Body follows head" says).
   */
  update(pose, body, settings, dt) {
    const tr = settings.tracking, s = settings.arms, m = tr.mirror ? -1 : 1;
    if (this.quality !== s.quality) { this.quality = s.quality; this.rest = null; }   // each model has its own bias
    const on = !!body && s.enabled && s.torso > 0;
    if (on) {
      const n = tr.neutral.body;
      let rest = n?.quality === s.quality ? n : null;
      if (!rest) {
        const r = (this.rest ||= { yaw: 0, tilt: 0, t: 0 });
        if (r.t < LEARN) {   // running average
          const k = dt / (r.t += dt);
          r.yaw += (clamp(body.yaw, MAX_REST) - r.yaw) * k;
          r.tilt += (clamp(body.tilt, MAX_REST) - r.tilt) * k;
        }
        rest = r;
      }
      const yaw = clamp((body.yaw - rest.yaw) * m * s.torso, MAX_YAW), tilt = clamp((body.tilt - rest.tilt) * m * s.torso, MAX_TILT);
      if (this.w < 0.01) { this.yaw = yaw; this.tilt = tilt; }
      this.yaw += (yaw - this.yaw) * steadyAlpha(tr.smoothing, dt, Math.abs(yaw - this.yaw));
      this.tilt += (tilt - this.tilt) * steadyAlpha(tr.smoothing, dt, Math.abs(tilt - this.tilt));
    }
    this.w += ((on ? 1 : 0) - this.w) * Math.min(1, dt * (on ? 6 : 3));
    const follow = tr.bodyFollow, w = this.w;
    const yaw = pose.headYaw * follow * (1 - w) + this.yaw * w;
    pose.torsoYaw = pose.headYaw + clamp(yaw - pose.headYaw, MAX_NECK);
    pose.torsoRoll = pose.headRoll * 0.15 * follow * (1 - w) + this.tilt * w;
    return pose;
  }
}

/**
 * Smoothing that depends on how far there is to go (radians): steadier than the setting for the
 * small wobbles of a still body, quicker for real movements. Returns the share to move this frame.
 */
export function steadyAlpha(smoothing, dt, distance) {
  const x = THREE.MathUtils.smoothstep(distance, 0.03, 0.35);
  return 1 - Math.pow(Math.min(0.97, smoothing), (dt * 60 * 0.5) * (0.3 + 1.2 * x) + 1e-4);
}
