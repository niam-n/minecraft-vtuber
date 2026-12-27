// Movements as data: how an agent (a language model with this avatar as its body) plays the ones there are and makes new
// ones. AGENT.md explains it to the agent, in the same words and numbers; scripts/check-agent.mjs keeps the two together.
// What it writes, the tools it has and how they are read: agent-read.mjs.
//
// Whatever the numbers are, something a body can do comes out: joints have limits, hands stay out of the body, and a
// movement is slowed down where it would be a blur. Only something without any poses or waves is refused.
import * as THREE from 'three';
import { acting, BACK, BEHIND, CHEEK, CHIN, DOWN, EAR, EYE, LOW, MOUTH, movement, ON_HIP, OUT, plus, pose, READY, SIDE, STAND } from './choreo.mjs';
import { DUR, LIMITS, titled } from './agent-read.mjs';

const RAD = Math.PI / 180, clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (x, or = 0) => (Number.isFinite(+x) && x !== null && x !== '' ? +x : or);
const list = (a, n, or) => (Array.isArray(a) ? Array.from({ length: n }, (_, i) => num(a[i], or[i] || 0)) : null);

// ---- Hands and elbows by name. A place is written for the right hand; `l` where the left one goes somewhere else.
export const ELBOWS = { low: LOW, side: SIDE, out: OUT, back: BACK };
const TOGETHER = [-0.6, -1, -0.1], HIDDEN = [-1, 0, -0.6];
export const PLACES = {
  down: { r: DOWN, e: BACK }, hip: { r: ON_HIP, e: SIDE }, behind: { r: BEHIND, e: HIDDEN }, folded: { r: [2.6, 8.4, 5], l: [2.6, 6.4, 4.6], e: [-1, -0.25, 0.5] },
  belly: { r: [-1.4, 4.8, 4.7], e: SIDE }, chest: { r: [-0.8, 8.8, 4.8], e: SIDE }, together: { r: [-1.95, 11, 6.6], e: TOGETHER }, ready: { r: READY, e: BACK }, desk: { r: [-4.6, 5.6, 8.4], e: SIDE },
  cheek: { r: CHEEK, e: SIDE }, chin: { r: CHIN, e: LOW }, mouth: { r: MOUTH, e: LOW }, eyes: { r: EYE, e: SIDE }, ear: { r: EAR, e: SIDE }, hat: { r: [-3.2, 17.6, 5.4, 1], e: SIDE },
  paw: { r: [-4.8, 13, 7], e: LOW }, front: { r: [-7, 10.5, 9.6], e: LOW }, wave: { r: [-10, 16.5, 4], e: LOW }, up: { r: [-6.4, 19.8, 0.5], e: SIDE }, out: { r: [-15, 10, 1], e: OUT },
};

/** Out of the body and the head: a place in them comes out at the front, or at the back if it was behind. */
function clear([x, y, z, h = 0]) {
  const deep = y < 12 ? (Math.abs(x) < 5.4 && y > -1 ? 4.4 : 0) : (Math.abs(x) < 5.6 && y < 19.5 ? 5.6 : 0);
  return [x, y, Math.abs(z) < deep ? (z < -1 ? -deep : deep) : z, h];
}
/** Where the elbow goes when nothing is said. */
const elbow = ([, y, z]) => (y < 2.5 && z < 4 ? BACK : y > 10 && y < 18 ? LOW : SIDE);

function handAt(value, side) {
  const named = PLACES[String(value).toLowerCase()];
  if (named) return { h: [...(named[side] || named.r), 0].slice(0, 4), e: named.e };
  const at = list(value, 4, []);
  if (!at) return null;
  const h = clear([clamp(at[0], -17, 12), clamp(at[1], -6, 21), clamp(at[2], -11, 11), at[3] ? 1 : 0]);
  return { h, e: elbow(h) };
}

// ---- One key: the parts it names, over the pose before it
const HIP = [[-6, 6], [-11, 2], [-8, 8]], FOOT = [[-13, 13], [0, 20], [-13, 13]];
const box = (a, lim) => a.map((x, i) => clamp(x, ...lim[i]));
/** Turns in degrees -> radians, no further from what it sits on than a joint goes. */
const turned = (a, on, lim) => a.map((x, i) => clamp(x * RAD, on[i] - lim[i] * RAD, on[i] + lim[i] * RAD));

function posed(before, k) {
  const p = { ...before }, both = k.both ?? k.hands;
  for (const [hand, arm, side] of [['rh', 're', 'r'], ['lh', 'le', 'l']]) {
    const to = handAt(k[hand] ?? both, side);
    if (to) { p[hand] = to.h; p[arm] = to.e; }
    const e = k[arm] ?? k.elbows, way = ELBOWS[String(e).toLowerCase()] || list(e, 3, BACK);
    if (way && Math.hypot(...way) > 0.1) p[arm] = way;
  }
  const hip = list(k.hip, 3, before.hip), air = k.air === undefined ? null : num(k.air);
  if (hip) p.hip = box(hip, HIP);
  for (const f of ['rf', 'lf']) { const to = list(k[f], 3, before[f]); if (to) p[f] = box(to, FOOT); }
  for (const n of ['rk', 'lk']) { const to = list(k[n], 3, STAND[n]); if (to && Math.hypot(...to) > 0.1) p[n] = to; }
  if (air !== null) p.air = clamp(air, 0, 14);
  if (k.spin !== undefined) p.spin = clamp(num(k.spin), -1440, 1440) * RAD;
  const place = list(k.place, 2, [0, 0]);
  if (place) p.place = place.map((x) => clamp(x, -14, 14));
  const deg = (n) => list(k[n], 3, before[n].map((x) => x / RAD)) || before[n].map((x) => x / RAD);
  p.hips = turned(deg('hips'), [0, 0, 0], [100, 90, 100]);
  p.torso = turned(deg('torso'), p.hips, [80, 50, 45]);
  p.head = turned(deg('head'), p.torso, [60, 80, 40]);
  return p;
}

// ---- Waves
const ANGLES = new Set(['hips', 'torso', 'head']), POINTS = new Set(['hip', 'rh', 'lh', 'rf', 'lf']);
/** One wave -> [{ part, add(t) }]: what it adds to a part at a moment. `secs`: how long the movement is. */
function wave(w, secs, loop) {
  const both = w.part === 'both' || w.part === 'hands', parts = both ? ['rh', 'lh'] : [w.part], bounce = !!w.bounce;
  const angles = ANGLES.has(w.part), by = w.part === 'air' ? [num(Array.isArray(w.by) ? w.by[1] || w.by[0] : w.by)] : list(w.by, 3, []);
  if (!by || !(both || angles || POINTS.has(w.part) || w.part === 'air') || !by.some(Boolean)) return [];
  const from = clamp(num(w.from), 0, secs), to = clamp(num(w.to, secs), from, secs), always = loop && w.from === undefined && w.to === undefined;
  let every = clamp(num(w.every, 0.5), 1 / 6, 20);
  if (always) every = secs / Math.max(1, Math.round(secs / every));   // the end meets the start
  // Smaller rather than slower when it is too fast: the rhythm is what one hears and sees.
  const size = Math.hypot(...by), fast = (size * Math.PI * (bounce ? 1 : 2)) / every, most = w.part === 'head' ? 900 : angles ? 450 : 110;
  const k = Math.min(1, most / fast, (angles ? 45 : 8) / size) * (angles ? RAD : 1), late = num(w.late), soft = Math.min(0.2, (to - from) / 4) || 1;
  const add = (t) => {
    const f = always ? 1 : clamp((t - from) / soft, 0, 1) * clamp((to - t) / soft, 0, 1), a = ((t - from - late) / every) * Math.PI;
    const s = f * k * (bounce ? Math.abs(Math.sin(a)) : Math.sin(2 * a));
    return w.part === 'air' ? by[0] * s : by.map((x) => x * s);
  };
  return parts.map((part) => ({ part, add }));
}

// ---- All of it
/** Where the hands, the feet and the head are in one pose of a movement; the floor is y 0. */
export function marks({ tracks }, i) {
  const q = (k) => { const v = tracks[k]?.v; return new THREE.Quaternion().fromArray(v ? (v.length === 4 ? v : v.slice(i * 4, i * 4 + 4)) : [0, 0, 0, 1]); };
  const p = tracks.rp?.v, body = q('rq'), torso = q('tq'), hip = new THREE.Vector3(...(p ? (p.length === 3 ? p : p.slice(i * 3, i * 3 + 3)) : [0, 0, 0])).setY((p ? p[p.length === 3 ? 1 : i * 3 + 1] : 0) + 12);
  const end = (limb, x, y, long, short) => new THREE.Vector3(0, -short, 0).applyQuaternion(q(`${limb}e`)).add(new THREE.Vector3(0, -long, 0)).applyQuaternion(q(`${limb}q`)).add(new THREE.Vector3(x, y, 0));
  const out = { rh: end('ra', -6, 10, 3.5, 6.5).applyQuaternion(torso), lh: end('la', 6, 10, 3.5, 6.5).applyQuaternion(torso), rf: end('rl', -2, 0, 5.5, 6.5), lf: end('ll', 2, 0, 5.5, 6.5),
    head: new THREE.Vector3(0, 4, 0).applyQuaternion(q('hq')).add(new THREE.Vector3(0, 12, 0).applyQuaternion(torso)) };
  for (const m of Object.values(out)) m.applyQuaternion(body).add(hip);
  return out;
}
const furthest = (a, b) => Math.max(...Object.keys(a).map((k) => a[k].distanceTo(b[k])));
/** Pixels a second at the fastest, of whatever goes furthest; for one that repeats, also from its end to its start. */
export function fastest(move) {
  const all = Array.from({ length: move.n }, (_, i) => marks(move, i));
  return move.fps * Math.max(0, ...all.slice(1).map((m, i) => furthest(all[i], m)), move.loop ? furthest(all.at(-1), all[move.from]) : 0);
}
/** Gives the moments in which a body would be a blur the time they need: { secs, at }, and `lead`, how long it takes to get to the start. */
function unhurried(secs, loop, at) {
  const FINE = 4, move = movement({ secs: secs * FINE, loop, at: (t) => at(t / FINE) }), steps = move.n - move.from - (loop ? 0 : 1), step = secs / steps;
  const away = (a, b) => Math.hypot(...[0, 1].map((i) => (b?.[i] || 0) - (a?.[i] || 0)));
  const lead = Math.max(0.4, (1.6 * furthest(marks({ tracks: {} }, 0), marks(move, move.from))) / LIMITS.pixelsPerSec, away([0, 0], at(0).place) / LIMITS.stepPerSec);
  const ends = [0];   // when each step is over, in the new time
  let was = marks(move, move.from), before = at(0);
  for (let i = 1; i <= steps; i++) {
    const now = marks(move, loop && i === steps ? move.from : move.from + i), p = at(loop && i === steps ? secs - 1e-6 : i * step);
    ends.push(ends[i - 1] + Math.max(step, furthest(was, now) / LIMITS.pixelsPerSec, Math.abs((p.spin || 0) - (before.spin || 0)) / RAD / LIMITS.turnPerSec, away(before.place, p.place) / LIMITS.stepPerSec));
    was = now; before = p;
  }
  const whole = ends[steps];
  if (whole < secs * 1.001) return { secs, at, lead };
  return { secs: whole, lead, at: (t) => { const i = clamp(ends.findLastIndex((e) => e <= t), 0, steps - 1); return at((i + clamp((t - ends[i]) / (ends[i + 1] - ends[i]), 0, 1)) * step); } };
}
const fullTurns = (p) => Math.round((p.spin || 0) / (2 * Math.PI)) * 2 * Math.PI;

/** A movement written as data -> one like the app's own (moves.js). Throws an Error that says what is missing. */
export function compose(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new Error('a movement is an object: { name, secs, keys, waves }');
  const beat = spec.bpm ? 60 / clamp(num(spec.bpm, 120), 40, 220) : 1, keys = (Array.isArray(spec.keys) ? spec.keys : []).filter((k) => k && typeof k === 'object').slice(0, LIMITS.keys);
  const time = (k) => Math.max(0, num(k.t) * beat), last = keys.reduce((s, k) => Math.max(s, time(k)), 0), loop = spec.loop === undefined ? !!spec.bpm : !!spec.loop;
  const secs = clamp(num(spec.beats) * beat || num(spec.secs) || last + (loop ? 0.4 : 0.8), Math.max(LIMITS.secs[0], Math.min(last, LIMITS.secs[1])), LIMITS.secs[1]);
  const waves = (Array.isArray(spec.waves) ? spec.waves : []).filter((w) => w && typeof w === 'object').slice(0, LIMITS.waves)
    .map((w) => ({ ...w, ...Object.fromEntries(['every', 'from', 'to', 'late'].filter((n) => w[n] !== undefined).map((n) => [n, num(w[n]) * beat])) })).flatMap((w) => wave(w, secs, loop));
  if (!keys.length && !waves.length) throw new Error('a movement needs keys or waves');

  // Key poses in order, each over the one before. One that repeats starts in its first pose, others from standing.
  const line = [];
  for (const k of [...keys].sort((a, b) => time(a) - time(b))) {
    const t = Math.min(time(k), secs), was = line.at(-1);
    if (!was && (loop || t < 0.05)) line.push([0, posed(pose(), k), num(k.take, 0) * beat || 0.35]);
    else {
      if (!was) line.push([0, pose(), 0.35]);
      if (t - line.at(-1)[0] < 0.02) line.at(-1)[1] = posed(line.at(-1)[1], k);   // two at one moment are one
      else line.push([t, posed(line.at(-1)[1], k), num(k.take, 0) * beat || 0.35]);
    }
  }
  if (!line.length) line.push([0, pose(), 0.35]);
  // The end: back to the start, or to standing; full turns stay, so nothing is unwound.
  const [, end] = line.at(-1), to = loop ? line[0][1] : pose(), close = [secs, { ...to, spin: (loop ? to.spin || 0 : 0) + fullTurns(end) }, loop ? line[0][2] : 0.4];
  if (secs - line.at(-1)[0] > 0.05) line.push(close);
  else if (loop && line.length > 1) line[line.length - 1] = close;

  for (let i = 1; i < line.length; i++) { const gap = line[i][0] - line[i - 1][0]; line[i][2] = clamp(line[i][2], Math.min(0.12, gap), gap); }
  const extra = waves.length ? (t) => waves.reduce((sum, { part, add }) => { const a = add(t); return { ...sum, [part]: Array.isArray(a) ? a.map((x, i) => x + (sum[part]?.[i] || 0)) : a + (sum[part] || 0) }; }, {}) : null;
  // Past the last moment `acting` would start again; one that plays once stays at its end.
  const at = acting(secs + (loop ? 0 : 1), line), play = (t) => { const p = at(t); return extra ? plus(p, extra(t)) : p; };
  const name = titled(spec.name);
  const legs = line.some(([, p]) => p.spin || p.air || p.place || p.hip[1] < -2.5 || ['rf', 'lf'].some((f) => p[f][1] > 1 || Math.hypot(p[f][0] - STAND[f][0], p[f][2]) > 3)) || waves.some((w) => ['rf', 'lf', 'air'].includes(w.part));
  let timed = unhurried(secs, loop, play);
  if (timed.secs > secs) timed = unhurried(timed.secs, loop, timed.at);   // again, now that there are more moments to look at
  const made = Object.defineProperties({ id: '', group: 'made', source: 'agent', short: name, label: name, legs }, Object.getOwnPropertyDescriptors(movement({ ...timed, loop })));
  if (!Object.values(made.tracks).every(({ v }) => v.every(Number.isFinite))) throw new Error('the numbers of this movement do not work out');
  return made;
}

/** Seconds a movement takes when nobody says how long: all of it, or whole rounds of one that repeats, so it doesn't break off in the middle. */
export function wholeTime(m) {
  const round = (m.n - (m.loop ? m.from : 1)) / m.fps;
  return m.loop ? round * Math.ceil(DUR.least / round - 1e-6) : round;
}
/** The list of movements for AGENT.md: group by group, with the seconds they take; ~ is for the ones that repeat. */
export const listed = (groups, moves) => Object.entries(groups).map(([id, name]) => [name, moves.filter((m) => m.group === id)]).filter(([, all]) => all.length)
  .map(([name, all]) => `${name}: ${all.map((m) => `${m.id}${m.group === 'idle' ? '' : ` ${+wholeTime(m).toFixed(1)}${m.loop ? '~' : ''}`} (${m.label.replace(/ \(.*|[←→↑↓]/g, '').trim()})`).join(', ')}`).join('\n');
