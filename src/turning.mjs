// How an agent turns round to someone, and points at things in the room (main.js, ?agent). scripts/check-turning.mjs checks it.
import * as THREE from 'three';
import { acting, LOW, movement, ON_HIP, pose, reach } from './choreo.mjs';

const { clamp, degToRad: rad, smoothstep } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0);
/** From one direction to another, the short way round, in radians. */
export const turnBy = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const SMALL = rad(25);            // not worth a step: the head and the shoulders are enough
const WIDE = rad(50);             // how far a foot goes ahead of the other
const STEP = 0.24, HIGH = 1.7;    // seconds and pixels, of a step
const NECK = rad(65), WAIST = rad(40);

/** Turns round as people do: the head first, then the shoulders, then the hips, and the feet step after them, one at a time. Yaws are in the world, in radians. */
export class Turner {
  constructor() {
    this.t = this.root = this.chest = this.head = this.w = 0;
    this.way = Object.fromEntries(['root', 'chest', 'head'].map((k) => [k, { from: 0, to: 0, start: 0, end: 0 }]));
    this.feet = { r: { yaw: 0, y: 0 }, l: { yaw: 0, y: 0 } };
    this.steps = [];
  }
  send(part, to, start, end) {
    if (Math.abs(this.way[part].to - to) > 0.01) this.way[part] = { from: this[part], to, start: this.t + start, end: this.t + end };
  }

  /** Turns to a yaw. Returns the one its hips will have, which stay as they are when it is only a little: then the head and the shoulders do it, or nothing (straight). */
  aim(to, straight = false) {
    const hips = this.way.root.to, by = turnBy(hips, to), goal = hips + by;
    if (Math.abs(by) < SMALL) {
      const k = straight ? 0 : by;
      this.send('head', hips + k, 0, 0.4); this.send('chest', hips + k / 2, 0.05, 0.5);
      return hips;
    }
    const far = goal - this.root, n = Math.ceil(Math.abs(far) / WIDE) + 1, all = n * STEP, { r, l } = this.feet;
    this.send('head', goal, 0, Math.max(0.35, 0.6 * all)); this.send('chest', goal, 0.06, 0.85 * all); this.send('root', goal, 0.1, all);
    const order = (r.y || l.y ? l.y : far > 0) ? [l, r] : [r, l];   // the one in the air, or the one on that side
    this.steps = Array.from({ length: n }, (_, i) => ({ foot: order[i % 2], to: this.root + far * Math.min(1, (i + 1) / Math.max(1, n - 1)), start: this.t + i * STEP }));
    return goal;
  }
  /** Seconds until it is there. */
  get left() { return Math.max(0, this.way.root.end - this.t); }

  /** What to show: yaw, for the whole model; chest and head, how far they are turned on it; and for stepRound (model.js) the feet, and w, how much they count. */
  update(dt) {
    this.t += dt;
    for (const [k, { from, to, start, end }] of Object.entries(this.way)) this[k] = this.t >= end ? to : from + (to - from) * smoothstep(this.t, start, end);
    this.chest = this.root + clamp(this.chest - this.root, -WAIST, WAIST);
    this.head = this.chest + clamp(this.head - this.chest, -NECK, NECK);
    for (const s of this.steps) {
      if (this.t < s.start) break;
      const f = Math.min(1, (this.t - s.start) / STEP), { yaw, y } = (s.from ||= { ...s.foot });
      s.foot.yaw = yaw + (s.to - yaw) * smoothstep(f, 0, 1);
      s.foot.y = f < 1 ? y * (1 - f) + HIGH * Math.sin(Math.PI * f) : 0;
      s.done = f === 1;
    }
    this.steps = this.steps.filter((s) => !s.done);
    this.w = clamp(this.w + (this.steps.length ? dt : -dt) / 0.12, 0, 1);
    const { r, l } = this.feet;
    if (!this.w) r.yaw = l.yaw = this.root;
    const seen = ({ yaw, y }) => ({ yaw: yaw - this.root, y });
    return { yaw: this.root, chest: this.chest - this.root, head: this.head - this.root, w: smoothstep(this.w, 0, 1), feet: [seen(r), seen(l)], sway: ((r.y - l.y) / HIGH) * 0.6 };
  }
}

/** The turns { q, e } of a leg, for a body turned like `body`, from its joint to a foot; front: where its knee points. Vectors in the model's frame. */
export function legTo(body, joint, foot, front) {
  const un = body.clone().invert();
  return reach(foot.clone().sub(joint).applyQuaternion(un), front.clone().applyQuaternion(un), 5.5, 6.5, -1);
}

const ARM = rad(100);             // how far round an arm points without any turning, a little behind the shoulder
const ASIDE = rad(30);            // how far it turns from whoever it talks to for what is further round
/** Which way to stand, to point at something and still face someone. All of them yaws. */
export function standTo(someone, thing) {
  const by = turnBy(someone, thing);
  return someone + clamp(by - clamp(by, -ARM, ARM), -ASIDE, ASIDE);
}

const LOOK = 0.9;                 // seconds it looks at the thing before it turns its eyes back
/**
 * The movement of pointing: the arm goes out to a place and stays there, the head goes along, then back to whoever it is talking to. At something right
 * behind it the arm goes back at a slant, or its own body would hide it: in the picture it still points there. place: Vector3 in the
 * model's frame, as it will stand; someone: { yaw, pitch }, where they are from there; secs: all of it, or 0; turning: seconds until it stands that way.
 */
export function pointing(place, someone, secs, turning) {
  const yaw = Math.atan2(place.x, place.z), side = yaw > 0.1 ? 1 : -1, hit = Math.max(0.5, turning * 0.9), long = Math.max(secs || 0, hit + LOOK + 1.5);
  const up = Math.atan2(place.y - 28, Math.hypot(place.x, place.z)), [arm, rest] = side < 0 ? ['r', 'l'] : ['l', 'r'];
  const most = Math.min(rad(112), rad(130) - Math.abs(someone.yaw));   // no further round than that, and than they can see
  const pointed = (o, back = 0) => {   // back: the arm not quite out
    const torso = new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.torso, 'YXZ')).invert(), joint = V(side * 6, 10, 0);
    const to = place.clone().applyAxisAngle(UP, clamp(yaw, -most, most) - yaw).sub(V(o.hip[0], 12 + o.hip[1], o.hip[2])).applyQuaternion(torso).sub(joint).setLength(9.9 - back).add(joint);
    return pose({ ...o, [`${arm}h`]: [to.x * -side, to.y, to.z], [`${arm}e`]: LOW, [`${rest}h`]: ON_HIP, [`${rest}e`]: [-1, -0.35, -0.25] });
  };
  const there = { hip: [side * 0.8, -0.5, 0], torso: [0, clamp(yaw * 0.2, -rad(12), rad(12)), -side * 0.05], head: [clamp(-up, -rad(40), rad(30)), clamp(yaw, -rad(88), rad(88)), 0] };
  const back = { hip: [side * 0.5, -0.5, 0], torso: [0, side * 0.06, 0], head: [clamp(someone.pitch, -rad(30), rad(30)), clamp(someone.yaw, -rad(80), rad(80)), side * 0.09] };
  const ready = pose({ hip: [-side * 0.4, -0.8, 0], torso: [0.05, -side * 0.1, 0], head: [0, clamp(yaw * 0.5, -rad(40), rad(40)), 0], [`${arm}h`]: [-6.5, 7.5, 6], [`${arm}e`]: LOW });
  const line = [[0, pose(), 0.3], [hit - 0.28, ready, Math.min(0.3, hit - 0.28)], [hit, pointed(there), 0.26], [hit + 0.45, pointed(there, 1.2), 0.12], [hit + 0.6, pointed(there), 0.12], [hit + LOOK + 0.35, pointed(back), 0.35], [long, pose({ head: back.head }), 0.4]];   // still to them, while it turns back
  return Object.defineProperties({ group: 'made', source: 'agent', legs: false }, Object.getOwnPropertyDescriptors(movement({ secs: long, at: acting(long + 1, line) })));
}
