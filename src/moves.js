// Whole-body movements (dances, sitting down, jumps, ...), from animation libraries: moves-data.js has them
// (made by scripts/build-moves.mjs, which explains the tracks). While one is on it moves the body, and the
// face stays yours: blinks, mouth and head turns go on top. The pose stream only says which movement is on
// and how far it is, { id, t, w }, so OBS overlays play it themselves, smoothly (model.js draws it).
import * as THREE from 'three';
import { MOVES } from './moves-data.js';

export { MOVES };
export const MOVE_GROUPS = { react: 'Reactions', dance: 'Dances', rest: 'Sit and rest', action: 'Action' };
const BY_ID = new Map(MOVES.map((m) => [m.id, m]));
const FADE_IN = 0.3, FADE_OUT = 0.4;   // seconds

/** Seconds a movement takes; one that loops goes on for ever. */
export const moveLength = (m) => (m.loop ? Infinity : (m.n - 1) / m.fps);

const _q = new THREE.Quaternion();
/** Track values at a pose between two others: fills out (a Quaternion or a Vector3). */
function read({ c, v }, a, b, f, out) {
  if (v.length === c) return out.fromArray(v);
  out.fromArray(v, a * c);
  return c === 4 ? out.slerp(_q.fromArray(v, b * c), f) : out.set(...[0, 1, 2].map((i) => v[a * 3 + i] + (v[b * 3 + i] - v[a * 3 + i]) * f));
}

/** The movement's tracks at t seconds, as { rq: Quaternion, rp: Vector3, ... }; null when there's no such movement. */
export function sampleMove(id, t, out = {}) {
  const m = BY_ID.get(id);
  if (!m) return null;
  let p = Math.max(0, t * m.fps), next;
  if (m.loop) {
    if (p >= m.n) p = m.from + ((p - m.from) % (m.n - m.from));
    next = Math.floor(p) + 1 >= m.n ? m.from : Math.floor(p) + 1;
  } else { p = Math.min(p, m.n - 1); next = Math.min(Math.floor(p) + 1, m.n - 1); }
  for (const key in m.tracks) read(m.tracks[key], Math.floor(p), next, p % 1, (out[key] ||= m.tracks[key].c === 4 ? new THREE.Quaternion() : new THREE.Vector3()));
  for (const key in out) if (!(key in m.tracks)) delete out[key];
  return out;
}

/** For overlays: plays along with the movements in the last pose message, which may come only a few times a second. */
export class MoveFollower {
  constructor() { this.playing = []; }

  /** moves: from the message; age: seconds since it came; ease: 0..1, how far to go to its values this frame. */
  update(moves = [], age, dt, ease) {
    this.playing = moves.map((m) => {
      const p = this.playing.find((o) => o.id === m.id) || { id: m.id, t: m.t, w: 0 }, off = m.t + age - p.t - dt;
      p.t += dt + (Math.abs(off) > 0.3 ? off : off * (1 - Math.exp(-dt / 0.2)));
      p.w += (m.w - p.w) * ease;
      return p;
    });
    return this.playing.length ? this.playing : undefined;
  }
}

/** Turns movements on and off, one at a time; the last one fades out while the next fades in. */
export class MovePlayer {
  constructor() { this.active = null; this.playing = []; }   // playing: [{ id, t, w }]

  /** Start a movement, or stop it if it's on. Returns the one that's now on (or null). */
  toggle(id) {
    this.active = this.active === id || !BY_ID.has(id) ? null : id;
    if (this.active) this.playing.push({ id, t: 0, w: 0 });
    return this.active;
  }

  stop() { this.active = null; }

  /** Moves on by dt seconds. Returns what to show, for pose.moves (nothing on: undefined). */
  update(dt) {
    this.playing.forEach((p, i) => {
      p.t += dt;
      const on = this.active === p.id && i === this.playing.length - 1;
      // A movement that ends fades out over its last moments.
      if (on && p.t > moveLength(BY_ID.get(p.id)) - FADE_OUT * 0.5) this.active = null;
      p.w = Math.max(0, Math.min(1, p.w + (this.active === p.id && on ? dt / FADE_IN : -dt / FADE_OUT)));
    });
    this.playing = this.playing.filter((p, i) => p.w > 0 || (i === this.playing.length - 1 && this.active === p.id));
    if (this.playing.length) return this.playing.map((p) => ({ id: p.id, t: +p.t.toFixed(3), w: +(p.w * p.w * (3 - 2 * p.w)).toFixed(3) }));
  }
}
