// Whole-body movements (dances, sitting down, jumps, ...): the ones from animation libraries are in moves-data.js (made by
// scripts/build-moves.mjs, which explains the tracks), the app's own in moves-own.mjs. MOVEMENTS.md lists them all. While one is on it moves the body, and the
// face stays yours: blinks, mouth and head turns go on top. The pose stream only says which movement is on
// and how far it is, { id, t, w }, so OBS overlays play it themselves, smoothly (model.js draws it).
import * as THREE from 'three';
import { MOVES as LIBRARY } from './moves-data.js';
import { MOVE_GROUPS, OWN_MOVES } from './moves-own.mjs';

export { MOVE_GROUPS };
export const MOVES = [...LIBRARY, ...OWN_MOVES];
const BY_ID = new Map(MOVES.map((m) => [m.id, m]));
const made = [];   // movements an agent made (agent.mjs), oldest first; only the last MADE_MOST are kept
const MADE_MOST = 40;
const passing = [];   // the ones of a moment, kept until they have faded out
const FADE_IN = 0.3, FADE_OUT = 0.4, FADE_IDLE = 0.8;   // seconds

/** Whether the legs matter in a movement: then all of the model is shown. */
export const wholeBody = (id) => { const m = BY_ID.get(id); return !!m && (m.legs ?? m.group !== 'react'); };
/** Takes in a movement an agent made and gives it an id. One with the same name is replaced for the next time. once: it is not made to be played again (pointing at something). */
export function addMove(move, once = false) {
  move.id = `made${(addMove.count = (addMove.count || 0) + 1)}`;
  BY_ID.set(move.id, move);
  const all = once ? passing : made;
  all.push(move);
  if (all.length > (once ? 4 : MADE_MOST)) BY_ID.delete(all.shift().id);
  return move;
}
export const madeMoves = () => made;

/** Idle movements go on in the background, under your own arms, the poses and the other movements. */
export const isIdle = (id) => BY_ID.get(id)?.group === 'idle';
/** Whether a movement says where the head points: by itself, or with the whole torso. */
export const turnsHead = (id) => { const t = BY_ID.get(id)?.tracks || {}; return 'hq' in t || 'tq' in t; };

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

/** Turns movements on and off, one at a time; the last one fades out while the next fades in. The idle one goes on below them. */
export class MovePlayer {
  constructor() { this.active = null; this.playing = []; this.under = []; }   // playing, under (idle ones): [{ id, t, w }]

  /** Start a movement (not an idle one: update takes that), or stop it if it's on. Returns the one that's now on (or null). */
  toggle(id) {
    this.active = this.active === id || !BY_ID.has(id) ? null : id;
    if (this.active) this.playing.push({ id, t: 0, w: 0 });
    return this.active;
  }

  stop() { this.active = null; }

  /** The face with the eyes as the movement that is on has them, if it has: eyes: [[from, to, 'L' | 'R' | 'LR'], ...], when which are shut. No other blinks then. */
  eyes(pose) {
    const p = this.playing.at(-1), shut = this.active && BY_ID.get(this.active).eyes;
    if (!shut) return pose;
    const now = (side) => shut.some(([from, to, which]) => p.t >= from && p.t < to && which.includes(side));
    return { ...pose, blinkL: now('L'), blinkR: now('R') };
  }

  /** Moves on by dt seconds; idle: the movement to have in the background. Returns what to show, for pose.moves, lowest first (nothing on: undefined). */
  update(dt, idle = '') {
    if (isIdle(idle) && !this.under.some((p) => p.id === idle)) this.under.push({ id: idle, t: 0, w: 0 });
    for (const p of this.under) { p.t += dt; p.w = Math.max(0, Math.min(1, p.w + (p.id === idle ? dt : -dt) / FADE_IDLE)); }
    this.under = this.under.filter((p) => p.w > 0 || p.id === idle);
    this.playing.forEach((p, i) => {
      p.t += dt;
      const on = this.active === p.id && i === this.playing.length - 1;
      // A movement that ends fades out over its last moments.
      if (on && p.t > moveLength(BY_ID.get(p.id)) - FADE_OUT * 0.5) this.active = null;
      p.w = Math.max(0, Math.min(1, p.w + (this.active === p.id && on ? dt / FADE_IN : -dt / FADE_OUT)));
    });
    this.playing = this.playing.filter((p, i) => p.w > 0 || (i === this.playing.length - 1 && this.active === p.id));
    const all = [...this.under, ...this.playing];
    if (all.length) return all.map((p) => ({ id: p.id, t: +p.t.toFixed(3), w: +(p.w * p.w * (3 - 2 * p.w)).toFixed(3) }));
  }
}
