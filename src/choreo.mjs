// Turns "at this moment the hands are here and the hips there" into a movement for the avatar: arms and legs are bent to
// reach, and it is put on the floor. The app's own movements (moves-own.mjs, dances.mjs) are written with this and worked
// out when they are first played; scripts/build-moves.mjs uses parts of it for the ones from animation libraries.
//
// A movement is { secs, at(t) } or, on a beat, { bpm, beats, at(b) }; loop: starts again at the end; lead: seconds it then
// takes from standing to its start (0.4). at gives what differs
// from standing still (STAND), in the avatar's space: y up, facing +z, its right side at -x, pixels, turns in radians:
//   hip [x, y, z]          hips moved from where they are when standing (y < 0 bends the knees)
//   hips, torso, head      [pitch, yaw, roll] as seen from outside, each on its own: + is forward, to its left, to its right
//   rf, lf [x, y, z]       right and left foot on the floor; rk, lk: where that knee points
//   rh, lh [x, y, z, h]    hands, from the bottom of the torso (shoulders: x -6, y 10; an arm is 10 long; the head starts at
//                          y 12, its face is at z 4). h 1: the place is on the head and goes along with it. re, le: where the
//                          elbow points. The left ones are written as if they were right ones, so the same numbers mirror.
//   air                    height of the lowest point above the ground; free: hip says how high it is, whatever is lowest
//   spin                   turns everything, feet too; place [x, z]: then puts all of it there
import * as THREE from 'three';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]), Q = () => new THREE.Quaternion();
const TAU = Math.PI * 2, clamp = (x) => Math.min(1, Math.max(0, x));

// ---- For writing movements
/** Waves that repeat every `period`. */
export const sin = (t, period = 1, late = 0) => Math.sin(((t - late) / period) * TAU);
export const cos = (t, period = 1, late = 0) => Math.cos(((t - late) / period) * TAU);
export const smooth = (f) => f * f * (3 - 2 * f), linear = (f) => f;
export const mix = (a, b, f) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * f) : a + (b - a) * f);
/** 0 -> 1 -> 0 between two moments. */
export const arc = (t, from, to) => (t > from && t < to ? Math.sin(((t - from) / (to - from)) * Math.PI) : 0);

const SHOULDER = new THREE.Vector3(-6, 10, 0), NECK = new THREE.Vector3(0, 12, 0);
/** A hand between two places: it swings around the shoulder, not straight past it. */
export function swing(a, b, f) {
  const from = V(a).sub(SHOULDER), to = V(b).sub(SHOULDER), length = from.length() + (to.length() - from.length()) * f;
  const at = from.normalize().applyQuaternion(Q().slerp(Q().setFromUnitVectors(from, to.normalize()), f)).multiplyScalar(length).add(SHOULDER);
  return [at.x, at.y, at.z, mix(a[3] || 0, b[3] || 0, f)];
}

/** Which keys ([[moment, ...], ...], going round every `period`) t is between, and how far: it leaves in time to need `move`. */
function between(t, period, keys, move) {
  t = ((t % period) + period) % period;
  let i = keys.findLastIndex((k) => k[0] <= t);
  if (i < 0) i = keys.length - 1;
  const a = keys[i], z = keys[(i + 1) % keys.length], next = z[0] > t ? z[0] : z[0] + period;
  const gap = next - (a[0] > t ? a[0] - period : a[0]), take = Math.min(z[2] ?? move, gap);
  return [a[1], z[1], clamp((t - (next - take)) / take)];
}
/** Value at t of keys [[moment, value], ...]: gets to each at its moment, in `move`, and stays there until the next. */
export function hit(t, period, keys, move = 0.5, ease = smooth, blend = mix) {
  const [a, z, f] = between(t, period, keys, move);
  return blend(a, z, ease(f));
}
/** The same for a hand. */
export const hand = (t, period, keys, move, ease) => hit(t, period, keys, move, ease, swing);

// Places for a hand (right one), and ways for an elbow to point.
export const DOWN = [-7.5, 0.8, 1.5], ON_HIP = [-5.8, 3, 1], CHEEK = [-4.6, 13, 5.4], READY = [-6, 6.5, 6.5], BEHIND = [-3.6, 4, -4];
export const MOUTH = [-2, 13.3, 6.6, 1], CHIN = [-1.6, 11.8, 5.9, 1], EYE = [-2.3, 15.8, 6.4, 1], EAR = [-6.4, 15.6, 1.4, 1];
export const BACK = [-0.4, -1, -0.5], OUT = [-1, 0, -0.2], SIDE = [-1, -0.35, -0.25], LOW = [-0.3, -1, 0.1];
export const STAND = { hip: [0, 0, 0], hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rf: [-2, 0, 0], lf: [2, 0, 0], rk: [-0.18, 0, 1], lk: [-0.18, 0, 1], rh: DOWN, lh: DOWN, re: BACK, le: BACK };
/** A whole pose: standing still, but for these. */
export const pose = (o = {}) => ({ ...STAND, ...o });
/** A pose with something added to parts of it. */
export function plus(p, add) {
  const out = { ...p };
  for (const k in add) out[k] = Array.isArray(add[k]) ? (p[k] || [0, 0, 0]).map((x, i) => x + (add[k][i] || 0)) : (p[k] || 0) + add[k];
  return out;
}
/** at() for a movement that goes through poses: keys [[moment, pose, seconds to get there = 0.35], ...]; extra(t): added on top. */
export function acting(period, keys, extra) {
  return (t) => {
    const [a, z, f] = between(t, period, keys, 0.35), g = smooth(f), out = {};
    for (const k in STAND) out[k] = (k === 'rh' || k === 'lh' ? swing : mix)(a[k], z[k], g);
    for (const k of ['air', 'spin']) if (a[k] || z[k]) out[k] = mix(a[k] || 0, z[k] || 0, g);
    if (a.place || z.place) out.place = mix(a.place || [0, 0], z.place || [0, 0], g);
    return extra ? plus(out, extra(t)) : out;
  };
}
/** A foot walking on the spot: [height, z] at a phase (0..1 is two steps). On the ground it goes back at an even pace. */
export function step(phase, stride, height) {
  phase -= Math.floor(phase);
  return phase < 0.5 ? [0, stride * (1 - 4 * phase)] : [height * Math.sin((phase - 0.5) * TAU), stride * (-1 + 2 * smooth((phase - 0.5) * 2))];
}

// ---- Working it out
const euler = ([pitch, yaw, roll]) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));

/** Turns of a limb with two parts, so its end gets to `to` (from its joint) and it bends towards `bend`. front: +1 or -1, whether its front is on the inside of the bend. */
export function reach(to, bend, a, b, front) {
  const length = THREE.MathUtils.clamp(to.length(), Math.abs(a - b) + 0.3, a + b - 0.02), dir = to.clone().normalize();
  const out = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize(), c = (a * a + length * length - b * b) / (2 * a * length), s = Math.sqrt(Math.max(0, 1 - c * c));
  const upper = dir.clone().multiplyScalar(c).addScaledVector(out, s), lower = dir.clone().multiplyScalar(length).addScaledVector(upper, -a).normalize();
  const y = upper.clone().negate(), z = dir.clone().multiplyScalar(front * s).addScaledVector(out, -front * c), x = y.clone().cross(z).normalize();
  const q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  return { q: q.toArray(), e: Q().setFromUnitVectors(new THREE.Vector3(0, -1, 0), lower.applyQuaternion(q.clone().invert()).normalize()).toArray() };
}

/** Height of the avatar's lowest corner in a pose: the hips moved by p.rp. */
export function lowest(p) {
  const q = (k) => Q().fromArray(p[k] || [0, 0, 0, 1]), body = q('rq'), torso = q('tq'), head = q('hq'), v = new THREE.Vector3();
  let low = Infinity;
  const box = (w, y0, y1, d, place) => { for (const x of [-w, w]) for (const y of [y0, y1]) for (const z of [-d, d]) low = Math.min(low, place(v.set(x, y, z)).applyQuaternion(body).y); };
  box(4, 0, 12, 2, (c) => c.applyQuaternion(torso));
  const neck = new THREE.Vector3(0, 12, 0).applyQuaternion(torso);
  box(4.5, -0.5, 8.75, 4.5, (c) => c.applyQuaternion(head).add(neck));
  for (const [k, x] of [['ra', -6], ['la', 6], ['rl', -2], ['ll', 2]]) {
    const arm = k[1] === 'a', joint = arm ? -3.5 : -5.5, end = arm ? -10 : -12, limb = q(`${k}q`), bend = q(`${k}e`), at = new THREE.Vector3(x, arm ? 10 : 0, 0).add(V(p[`${k}p`] || [0, 0, 0]));
    const place = (c) => { c.applyQuaternion(limb).add(at); return arm ? c.applyQuaternion(torso) : c; };
    box(2, joint, arm ? 2 : 0, 2, place);
    box(2, end - joint, 0, 2, (c) => { c.applyQuaternion(bend).y += joint; return place(c); });
  }
  return low + 12 + (p.rp?.[1] || 0);
}
/** Lifts poses that go into the ground. */
export function lift(poses) {
  const up = poses.map((p) => Math.max(0, -lowest(p)));
  if (Math.max(...up) > 0.05) poses.forEach((p, i) => { p.rp ||= [0, 0, 0]; p.rp[1] += up[i]; });
  return poses;
}
/** From standing still to a pose, in n poses. */
export const leadTo = (to, n) => Array.from({ length: n }, (_, i) => {
  const f = THREE.MathUtils.smoothstep(i, 0, n);
  return Object.fromEntries(Object.entries(to).map(([k, a]) => [k, a.length === 4 ? Q().slerp(Q().fromArray(a), f).toArray() : a.map((x) => x * f)]));
});
/** Poses ({ key: number[] } each) -> tracks: rounded, turns made continuous, still ones kept once. */
export function pack(poses) {
  const tracks = {};
  for (const key of Object.keys(poses[0])) {
    const c = poses[0][key].length, v = [];
    let last = null;
    for (const p of poses) {
      let a = p[key];
      if (c === 4 && last && a.reduce((s, x, i) => s + x * last[i], 0) < 0) a = a.map((x) => -x);   // the same turn, the short way round
      last = a;
      v.push(...a.map((x) => Math.round(x * (c === 4 ? 1000 : 100)) / (c === 4 ? 1000 : 100) + 0));
    }
    const still = v.every((x, i) => x === v[i % c]);
    if (still && v.slice(0, c).every((x, i) => x === (c === 4 && i === 3 ? 1 : 0)) && /[pe]$/.test(key)) continue;   // nothing at all
    tracks[key] = { c, v: still ? v.slice(0, c) : v };
  }
  return tracks;
}

/** What at() says -> a pose as the tracks have it (build-moves.mjs explains the keys). */
function solve(d) {
  d = { ...STAND, ...d };
  const hips = euler(d.hips), un = hips.clone().invert(), spin = euler([0, d.spin || 0, 0]), hip = V(d.hip), torso = euler(d.torso), head = euler(d.head), unTorso = torso.clone().invert();
  const p = { rp: hip.clone().applyQuaternion(spin).toArray(), rq: spin.clone().multiply(hips).toArray(), tq: un.clone().multiply(torso).toArray(), hq: un.clone().multiply(head).toArray() };
  for (const [k, side] of [['r', -1], ['l', 1]]) {
    const mirror = (a) => new THREE.Vector3(a[0] * -side, a[1], a[2]), h = d[`${k}h`], to = mirror(h);
    if (h[3]) to.lerp(mirror(h).sub(NECK).applyQuaternion(head).applyQuaternion(unTorso).add(NECK), h[3]);
    const arm = reach(to.sub(new THREE.Vector3(side * 6, 10, 0)), mirror(d[`${k}e`]), 3.5, 6.5, 1);
    const joint = new THREE.Vector3(side * 2, 0, 0).applyQuaternion(hips).add(hip); joint.y += 12;
    const leg = reach(V(d[`${k}f`]).sub(joint).applyQuaternion(un), mirror(d[`${k}k`]), 5.5, 6.5, -1);
    p[`${k}aq`] = arm.q; p[`${k}ae`] = arm.e; p[`${k}lq`] = leg.q; p[`${k}le`] = leg.e;
  }
  if (d.place) { p.rp[0] += d.place[0]; p.rp[2] += d.place[1]; }
  if (!d.free) p.rp[1] += (d.air || 0) - lowest(p);   // on the floor, with the avatar's square feet
  return p;
}

const FPS = 24;
/** { fps, n, loop, from } of a movement, and tracks, which are worked out when they are first needed. */
export function movement({ secs, bpm, beats, loop = !!bpm, lead: slow = 0.4, at }) {
  const whole = beats || secs, count = Math.round((bpm ? (beats * 60) / bpm : secs) * FPS), lead = loop ? Math.round(slow * FPS) : 0;
  const make = () => {
    const poses = Array.from({ length: count + (loop ? 0 : 1) }, (_, i) => solve(at((i / count) * whole)));
    return pack(lift([...(lead ? leadTo(poses[0], lead) : []), ...poses]));
  };
  let tracks;
  return { fps: FPS, n: lead + count + (loop ? 0 : 1), loop, from: lead, get tracks() { return (tracks ||= make()); } };
}
