// What an agent (?agent, main.js) does about the visitor's camera: it looks into the lens now and then, and notices when the
// camera stays where nobody should be looking. (Turning to it: turning.mjs.) scripts/check-lens.mjs checks it.
import * as THREE from 'three';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const { clamp, degToRad: rad } = THREE.MathUtils, some = ([a, b]) => a + Math.random() * (b - a);
const GAP = [4, 10], STAY = [1.5, 4];         // seconds between two looks, and that one lasts
const EASE = 0.5, AWAY = 0.25;                // seconds to turn to the lens; to leave it when something else begins
const SIDE = rad(50), UP = rad(35), DOWN = rad(25);   // how far from straight ahead the lens may be to be looked at

/** Where a lens is, seen from the head; both are Vector3s in the frame of the model, which faces +z. ahead: whether it is in front of it. */
export function lensFrom(eye, head) {
  const x = eye.x - head.x, y = eye.y - head.y, z = eye.z - head.z, yaw = Math.atan2(x, z), up = Math.atan2(y, Math.hypot(x, z));
  return { yaw, pitch: -up, ahead: Math.abs(yaw) < SIDE && up < UP && up > -DOWN };
}

/** Looks into the lens at random moments, for a while each. */
export class Glance {
  constructor() { this.k = this.yaw = this.pitch = this.stay = 0; this.wait = some(GAP); }

  /** lens: from lensFrom; free: nothing but an idle movement is on. Returns { yaw, pitch, w }, where to turn the head and how much of the way, or null. */
  update(dt, lens, free) {
    const can = free && lens.ahead;
    if (this.stay > 0) {
      this.stay = can ? this.stay - dt : 0;
      if (this.stay <= 0) { this.stay = 0; this.wait = some(GAP); }
    } else if (can && (this.wait -= dt) <= 0) this.stay = some(STAY);
    if (this.stay) {   // it follows the camera, a little behind
      const f = this.k ? 1 - Math.exp(-dt / 0.12) : 1;
      this.yaw += (lens.yaw - this.yaw) * f; this.pitch += (lens.pitch - this.pitch) * f;
    }
    this.k = clamp(this.k + (this.stay ? dt / EASE : -dt / (can ? EASE : AWAY)), 0, 1);
    return this.k ? { yaw: this.yaw, pitch: this.pitch, w: this.k * this.k * (3 - 2 * this.k) } : null;
  }
}

const _to = new THREE.Quaternion(), _e = new THREE.Euler();
/** Turns a head (its quaternion, on a torso turned by torso) to what Glance.update returned: the face points there whatever the body does. nod: radians on top. */
export function turnHead(head, torso, { yaw, pitch, w }, nod = 0) {
  head.slerp(_to.copy(torso).invert().multiply(_q.setFromEuler(_e.set(pitch + nod, yaw, 0, 'YXZ'))), w);
}

const LOW = rad(20);    // from this far below the hips, a camera looks up at them
const CLOSE = 5.5;      // half of what the picture shows from top to bottom, in skin pixels (the torso is 12 high)
/**
 * Whether a camera (at eye, a Vector3) looks where it shouldn't: 'below', up at the hips from under them; 'close', with the hips or the
 * chest filling the picture; or null. body: { hips, chest, front }, two places and the way the chest faces, in the world.
 */
export function peeking(camera, eye, { hips, chest, front }) {
  const slope = Math.tan(rad(camera.fov) / 2);
  _q.copy(camera.quaternion).invert();
  const at = (place) => {   // where in the picture: -1..1 from the middle to the edges; half: see CLOSE
    _p.copy(place).sub(eye);
    const far = _p.length(), up = Math.asin(clamp(-_p.y / far, -1, 1));
    _p.applyQuaternion(_q);
    const half = -_p.z * slope;
    return { half, up, x: _p.x / (half * camera.aspect), y: _p.y / half };
  };
  const inside = (p, k) => p.half > 0 && Math.abs(p.x) < k && Math.abs(p.y) < k;
  const h = at(hips), c = at(chest);
  if (h.up < -LOW && inside(h, 1)) return 'below';
  if (inside(h, 0.5) && h.half < CLOSE) return 'close';
  if (inside(c, 0.5) && c.half < CLOSE && _p.copy(eye).sub(chest).normalize().dot(front) > 0.3) return 'close';
  return null;
}

const TOO_LONG = 5;     // seconds
/** Counts how long that goes on; time spent looking elsewhere takes it down again. */
export class Patience {
  constructor() { this.spent = 0; }
  /** Returns true when it is over; it then begins anew. */
  update(dt, bad) {
    this.spent = bad ? this.spent + dt : Math.max(0, this.spent - dt);
    if (this.spent < TOO_LONG) return false;
    this.spent = 0;
    return true;
  }
}
