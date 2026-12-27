// The app's own movements, written for this avatar and for streaming with it: feelings, streaming, everyday life, detective.
// Nothing here comes from an animation library. choreo.mjs explains how they are written; the dances are in dances.mjs.
// Idle ones are small and slow: they go on for hours. legs: true shows the whole body while it's on; without it the view stays where it is (they work from the chest up).
import { acting, arc, BACK, BEHIND, cos, CHIN, DOWN, EAR, EYE, hand, hit, linear, LOW, mix, MOUTH, movement, ON_HIP, OUT, plus, pose, READY, SIDE, sin, smooth, step, swing } from './choreo.mjs';
import { DANCES } from './dances.mjs';

export const MOVE_GROUPS = { react: 'Reactions', idle: 'Idle', mood: 'Feelings', stream: 'Streaming', dance: 'Dances', detective: 'Detective', daily: 'Everyday', rest: 'Sit and rest', survival: 'Survival', action: 'Action' };

const TAU = Math.PI * 2;
const HIPS = { rh: ON_HIP, lh: ON_HIP, re: SIDE, le: SIDE };
const FOLDED = { rh: [2.6, 8.4, 5], lh: [2.6, 6.4, 4.6], re: [-1, -0.25, 0.5], le: [-1, -0.25, 0.5] };
const TOGETHER = { re: [-0.6, -1, -0.1], le: [-0.6, -1, -0.1] };   // elbows, with the hands together in front
const shake = (t, size, period = 1 / 6) => size * sin(t, period);   // trembling: four poses to a shake
/** Walking on the spot: feet, and the hips' bob. */
const walking = (t, period, stride, height, wide = 2) => {
  const [ry, rz] = step(t / period, stride, height), [ly, lz] = step(t / period + 0.5, stride, height);
  return { rf: [-wide, ry, rz], lf: [wide, ly, lz], hip: [0, -0.5 - 0.35 * cos(t, period / 2), 0] };
};

// ---------------------------------------------------------------- Idle: these go on in the background, under everything else (moves.js)
const STANCE = { rf: [-2.3, 0, 0], lf: [2.3, 0, 0.3] };
const BACKHAND = [-1, 0, -0.6];   // elbow of a hand behind the back
const IDLE = [
  { id: 'idleNatural', short: 'Natural', label: 'Natural (a bit of everything)', secs: 24, loop: true, at: (t) => {
    const s = hit(t, 24, [[2, -1], [10, 1], [18.5, -0.3]], 1.5), b = sin(t, 4), g = hit(t, 24, [[4.6, [0, 0.38]], [7, [0, 0.03]], [12.6, [-0.05, -0.42]], [15.4, [0.03, 0]], [21, [-0.16, 0.14]], [23.2, [0, 0]]], 0.8);
    return { ...STANCE, hip: [1.1 * s, -0.5 + 0.08 * b, 0], hips: [0, 0, 0.035 * s], torso: [0.015 - 0.02 * b, 0.2 * g[1], -0.03 * s], head: [g[0] + 0.015 * sin(t, 4, 0.5), g[1] + 0.03 * sin(t, 12), 0.05 * s],
      rh: plus({ h: hand(t, 24, [[0.6, DOWN], [13.4, ON_HIP], [19.6, DOWN]], 0.9) }, { h: [0, 0.18 * b, 0.25 * sin(t, 8)] }).h, re: hit(t, 24, [[0.6, BACK], [13.4, SIDE], [19.6, BACK]], 0.9),
      lh: [-7.5 - 0.2 * s, 0.9 + 0.18 * b, 1.5 + 0.3 * sin(t, 8, 1)] };
  } },
  { id: 'idleBreathe', short: 'Breathe', label: 'Breathe (almost still)', secs: 8, loop: true, at: (t) => { const b = sin(t, 4); return {
    ...STANCE, hip: [0.35 * sin(t, 8), -0.45 + 0.12 * b, 0], torso: [0.02 - 0.03 * b, 0.02 * sin(t, 8, 1), 0], head: [0.02 + 0.02 * sin(t, 4, 0.6), 0.04 * sin(t, 8, 2), 0.025 * sin(t, 8)],
    rh: [-7.7 - 0.25 * b, 1 + 0.35 * b, 1.7], lh: [-7.7 - 0.25 * b, 1 + 0.35 * b, 1.7],
  }; } },
  { id: 'idleShift', short: 'Shift', label: 'Shift your weight', secs: 9, loop: true, at: (t) => { const s = hit(t, 9, [[1.4, -1], [5.9, 1]], 1.4), late = hit(t, 9, [[1.7, -1], [6.2, 1]], 1.4), b = sin(t, 3); return {
    rf: [-2.6, 0, 0.4], lf: [2.6, 0, 0.4], hip: [1.7 * s, -0.75 + 0.08 * b, 0], hips: [0, 0, 0.06 * s], torso: [0.02 - 0.02 * b, 0.05 * s, -0.06 * s], head: [0.02, 0.1 * late, 0.08 * late],
    rh: [-7.6 + 0.4 * late, 0.9 + 0.15 * b, 1.5 + 0.5 * late], lh: [-7.6 - 0.4 * late, 0.9 + 0.15 * b, 1.5 - 0.5 * late],
  }; } },
  { id: 'idleLook', short: 'Look', label: 'Look about (without a webcam)', secs: 14, loop: true, at: (t) => { const g = hit(t, 14, [[1.4, [-0.04, 0.55]], [4.6, [-0.02, -0.5]], [8, [-0.28, 0.12]], [11, [0.02, 0]]], 0.8), b = sin(t, 3.5); return {
    ...STANCE, hip: [0.9 * g[1], -0.45 + 0.08 * b, 0], torso: [0.015 - 0.02 * b, 0.3 * g[1], 0], head: [g[0], g[1], 0.1 * g[1]], rh: [-7.6, 0.9 + 0.2 * b, 1.6 - 0.8 * g[1]], lh: [-7.6, 0.9 + 0.2 * b, 1.6 + 0.8 * g[1]],
  }; } },
  { id: 'idleSway', short: 'Sway', label: 'Sway, hands behind your back', secs: 3.6, loop: true, at: (t) => { const s = sin(t, 3.6), late = sin(t, 3.6, 0.25); return {
    rf: [-2.2, 0, 0], lf: [2.2, 0, 0], hip: [1.2 * s, -0.45 - 0.2 * Math.abs(s), 0], torso: [-0.03, 0.05 * s, -0.09 * s], head: [0.02, 0, 0.13 * late], rh: BEHIND, lh: BEHIND, re: BACKHAND, le: BACKHAND,
  }; } },
  { id: 'idlePolite', short: 'Polite', label: 'Hands together in front', secs: 8, loop: true, at: (t) => { const b = sin(t, 4), s = sin(t, 8); return {
    rf: [-1.9, 0, 0], lf: [1.9, 0, 0], hip: [0.5 * s, -0.3 + 0.08 * b, 0], torso: [0.03 - 0.02 * b, 0, -0.02 * s], head: [0.04 + 0.02 * sin(t, 4, 0.5), 0.05 * sin(t, 8, 1.5), 0.06 * s],
    rh: [-2.1, 2.5 + 0.2 * b, 4.1], lh: [-2.1, 2.5 + 0.2 * b, 4.1], re: [-1, -0.3, -0.6], le: [-1, -0.3, -0.6],
  }; } },
  { id: 'idleHip', short: 'Hand on hip', label: 'One hand on your hip', secs: 8, loop: true, at: (t) => { const b = sin(t, 4), s = sin(t, 8); return {
    rf: [-2.9, 0, 1], lf: [2.1, 0, 0], hip: [1.3 + 0.25 * s, -0.6 + 0.08 * b, 0], hips: [0, 0, 0.06], torso: [-0.01 - 0.02 * b, 0.08, -0.07], head: [0, 0.06 * s - 0.05, 0.08 + 0.04 * s],
    rh: [-7.7, 0.9 + 0.2 * b, 1.6 + 0.4 * s], lh: ON_HIP, le: SIDE,
  }; } },
  { id: 'idleFolded', short: 'Arms folded', label: 'Arms folded, relaxed', secs: 8, loop: true, at: (t) => { const b = sin(t, 4), s = hit(t, 8, [[1.2, 1], [5.2, -1]], 1.3), h = plus(FOLDED, { rh: [0, 0.22 * b, 0.15 * b], lh: [0, 0.22 * b, 0.15 * b] }); return {
    rf: [-2.7, 0, 0.3], lf: [2.7, 0, 0.3], hip: [0.9 * s, -0.5, 0], hips: [0, 0, 0.03 * s], torso: [-0.02 - 0.025 * b, 0, -0.03 * s], head: [0.03, 0.1 * s, 0.05 * s], ...h,
  }; } },
  { id: 'idlePockets', short: 'Pockets', label: 'Hands in your pockets', secs: 7, loop: true, at: (t) => { const b = sin(t, 3.5), s = sin(t, 7); return {
    rf: [-2.5, 0, 0.8], lf: [2.4, 0, -0.2], hip: [0.9 * s, -0.6, 0.6], hips: [-0.04, 0, 0.03 * s], torso: [0.09 - 0.02 * b, 0.05 * s, -0.04 * s], head: [0.02, 0.08 * sin(t, 7, 0.6), 0.07 * s],
    rh: [-4.9, 1.6 + 0.12 * b, 2.6], lh: [-4.9, 1.6 + 0.12 * b, 2.6], re: [-1, 0, -0.5], le: [-1, 0, -0.5],
  }; } },
  { id: 'idleFidget', short: 'Fidget', label: 'Bored (swing your arms, tap your toes)', secs: 9.6, loop: true, at: (t) => {
    const w = smooth(Math.min(1, arc(t, 0, 4.8) * 1.6)) * sin(t, 1.2), tap = t > 5.6 && t < 8 ? Math.max(0, sin(t, 0.4)) : 0, down = smooth(Math.min(1, arc(t, 5, 8.8) * 1.6));
    return { rf: [-2.3, 0.9 * tap, 1.8 * down], lf: [2.3, 0, 0], hip: [0.9 * down, -0.5 - 0.15 * Math.abs(w), 0], torso: [0.03 + 0.05 * w, 0, -0.04 * down], head: [0.02 + 0.24 * down - 0.04 * w, -0.1 * down, 0.06 * sin(t, 4.8)],
      rh: [-7.2, 1.3 + 0.5 * Math.abs(w), 1.5 + 3.6 * w], lh: [-7.2, 1.3 + 0.5 * Math.abs(w), 1.5 + 3.6 * w] };
  } },
  { id: 'idleBounce', short: 'Bounce', label: 'Bounce lightly', secs: 1.4, loop: true, at: (t) => { const b = sin(t, 0.7), s = sin(t, 1.4); return {
    rf: [-2.5, 0, 0], lf: [2.5, 0, 0.3], hip: [0.5 * s, -0.9 + 0.5 * b, 0], torso: [0.03 - 0.02 * b, 0.05 * s, -0.02 * s], head: [0.02 + 0.03 * sin(t, 0.7, 0.1), 0, 0.05 * s], rh: [-7.4, 3.2 + 0.5 * sin(t, 0.7, 0.1), 3.8], lh: [-7.4, 3.2 + 0.5 * sin(t, 0.7, 0.1), 3.8],
  }; } },
  { id: 'idleGroove', short: 'Groove', label: 'Nod along to music', bpm: 96, beats: 8, at: (b) => { const nod = cos(b, 1), s = sin(b, 4); return {
    rf: [-2.5, 0, 0.2], lf: [2.5, 0.6 * Math.max(0, cos(b, 1)), 0.5], hip: [0.9 * s, -0.7 - 0.3 * nod, 0], torso: [0.03 + 0.03 * nod, 0.08 * s, -0.04 * s], head: [0.05 + 0.1 * cos(b, 1, 0.08), 0.06 * s, 0.07 * sin(b, 4, 0.3)],
    rh: [-7.3, 2.4 - 0.4 * nod, 3 + 0.5 * s], lh: [-7.3, 2.4 - 0.4 * nod, 3 - 0.5 * s],
  }; } },
  { id: 'idleFloat', short: 'Float', label: 'Float in the air', secs: 6, loop: true, lead: 1, at: (t) => { const u = sin(t, 6), late = sin(t, 6, 0.6); return {
    air: 4.5 + 1.3 * u, rf: [-1.8, 1.2 + 0.4 * late, -1.8 - 0.4 * late], lf: [1.8, 2.2 + 0.4 * late, -3.2 - 0.4 * late], hips: [0.08, 0, 0], torso: [0.03 + 0.03 * late, 0.06 * sin(t, 6, 2), 0.03 * sin(t, 6, 1)], head: [-0.02 - 0.04 * late, 0, 0.05 * sin(t, 6, 1.4)],
    rh: [-9.4, 3 - 0.9 * late, 1.6], lh: [-9.4, 3 - 0.9 * late, 1.6], re: OUT, le: OUT,
  }; } },
  { id: 'idleLedge', short: 'Ledge', label: 'Sit on a ledge, swing your legs', legs: true, secs: 4.8, loop: true, lead: 1, at: (t) => {
    const leg = (late) => { const a = 0.42 * sin(t, 2.4, late); return [6.5 * Math.sin(a) + 5.3, 7.7 - 6.5 * Math.cos(a)]; }, [rz, ry] = leg(0), [lz, ly] = leg(1.2), s = sin(t, 4.8);
    return { free: true, hip: [0, -4.3, 0], torso: [-0.06 - 0.02 * sin(t, 2.4), 0, 0.05 * s], head: [0.04, 0.08 * sin(t, 4.8, 0.8), 0.09 * s], rf: [-2.2, ry, rz], lf: [2.2, ly, lz], rk: [0, 1, 1], lk: [0, 1, 1],
      rh: [-6.9, 0.7, -0.6], lh: [-6.9, 0.7, -0.6], re: [-1, 0, -0.5], le: [-1, 0, -0.5] };
  } },
  { id: 'idleReady', short: 'Ready', label: 'Ready to fight', secs: 1.6, loop: true, at: (t) => { const b = sin(t, 0.8), s = sin(t, 1.6); return {
    rf: [-3, 0, -2.2], lf: [2.6, 0, 2.2], hip: [0.3 * s, -1.7 + 0.4 * b, 0], torso: [0.1, -0.3, 0], head: [0.02, 0.04 * s, 0], rh: [-3.6, 8.4 + 0.3 * sin(t, 0.8, 0.1), 5.6], lh: [-4.4, 9 + 0.3 * sin(t, 0.8, 0.15), 7.4], re: LOW, le: LOW,
  }; } },
  { id: 'idleInspector', short: 'Inspector', label: 'Detective on duty', secs: 12, loop: true, at: (t) => { const g = hit(t, 12, [[1.6, [0.1, 0.42]], [4.8, [0.16, -0.38]], [8, [-0.04, 0.05]]], 1.1), b = sin(t, 4), nod = 0.1 * arc(t, 9.2, 10.4); return {
    rf: [-2.5, 0, 0.3], lf: [2.5, 0, 0], hip: [1.4 * g[1], -0.5 + 0.06 * b, 0], torso: [0.07 + 0.3 * g[0] - 0.02 * b, 0.35 * g[1], 0], head: [g[0] + nod, g[1], 0.16 * g[1]], rh: BEHIND, lh: BEHIND, re: BACKHAND, le: BACKHAND,
  }; } },
];

// ---------------------------------------------------------------- Feelings
const MOOD = [
  { id: 'laugh', short: 'Laugh', label: 'Laugh', secs: 3.2, loop: true, at: acting(3.2, [
    [0, pose({ torso: [-0.18, 0, 0.04], head: [-0.3, 0, 0.08], rh: [-1.4, 5, 4.7], lh: [-7.5, 5, 4], re: SIDE }), 0.7],
    [1.6, pose({ hip: [0, -1, -1], torso: [0.34, 0, -0.04], head: [0.2, 0, -0.08], rh: [-1.4, 4.6, 4.9], lh: [-6.5, 3.5, 4.5], re: SIDE }), 0.7],
  ], (t) => ({ hip: [0, 0.35 * sin(t, 0.8 / 3), 0], torso: [0.05 * sin(t, 0.8 / 3), 0, 0], head: [0.06 * sin(t, 0.8 / 3, 0.05), 0, 0] })) },
  { id: 'rofl', short: 'ROFL', label: 'Roll on the floor laughing', legs: true, secs: 2.4, loop: true, lead: 0.8, at: (t) => ({
    hip: [0, -10, 0], hips: [-1.45, 0, 0], torso: [-1.3 + 0.07 * sin(t, 0.3), 0, 0], head: [-1 + 0.12 * sin(t, 0.3), 0, 0.2 * sin(t, 1.2)], spin: -0.95 + 0.3 * sin(t, 2.4),
    rf: [-2.6, 9 + 2.6 * sin(t, 0.6), 5 - 2.4 * cos(t, 0.6)], lf: [2.6, 9 - 2.6 * sin(t, 0.6), 5 + 2.4 * cos(t, 0.6)],
    rh: [-1.4, 5.4, 4.7], lh: [-1.4, 3.4, 4.7], re: SIDE, le: SIDE,
  }) },
  { id: 'cry', short: 'Cry', label: 'Cry', secs: 2.4, loop: true, at: (t) => {
    const sob = arc(t % 0.8, 0, 0.3);
    return { hip: [0, -0.8 + 0.5 * sob, 0], torso: [0.24 - 0.07 * sob, 0, 0.05 * sin(t, 2.4)], head: [0.32 - 0.1 * sob, 0, 0.1 * sin(t, 2.4)],
      rh: [-2.4 + 0.5 * sin(t, 0.6), 15.4 + 0.5 * cos(t, 0.6), 6.3, 1], lh: [-2.4 + 0.5 * sin(t, 0.6, 0.3), 15.4 + 0.5 * cos(t, 0.6, 0.3), 6.3, 1], re: LOW, le: LOW };
  } },
  { id: 'angry', short: 'Angry', label: 'Angry (stamp your feet)', legs: true, secs: 0.8, loop: true, at: (t) => ({
    hip: [0.5 * cos(t, 0.8), -0.8, 0], torso: [0.2, 0.12 * sin(t, 0.8), 0], head: [0.14, 0.05 * shake(t, 1, 0.2), 0],
    rf: [-2.6, 3.4 * arc(t, 0, 0.36), 0.8 * arc(t, 0, 0.36)], lf: [2.6, 3.4 * arc(t, 0.4, 0.76), 0.8 * arc(t, 0.4, 0.76)],
    rh: [-8, 3.4 - 1.8 * sin(t, 0.8), 4], lh: [-8, 3.4 + 1.8 * sin(t, 0.8), 4], re: OUT, le: OUT,
  }) },
  { id: 'deskSlam', short: 'Desk slam', label: 'Slam the desk', secs: 2.2, at: acting(2.2, [
    [0, pose()], [0.4, pose({ torso: [-0.18, 0, 0], head: [-0.16, 0, 0], rh: [-5.5, 17.4, 5], lh: [-5.5, 17.4, 5], re: OUT, le: OUT }), 0.35],
    [0.58, pose({ hip: [0, -1.4, -1], torso: [0.42, 0, 0], head: [0.1, 0, 0], rh: [-4.6, 5.6, 8.4], lh: [-4.6, 5.6, 8.4], re: SIDE, le: SIDE }), 0.18],
    [1.6, pose({ hip: [0, -1.2, -1], torso: [0.36, 0, 0], head: [0, 0, 0], rh: [-4.6, 5.6, 8.4], lh: [-4.6, 5.6, 8.4], re: SIDE, le: SIDE }), 0.5],
  ], (t) => ({ head: [0, t > 0.7 && t < 1.7 ? 0.05 * sin(t, 0.2) : 0, 0], torso: [0.08 * arc(t, 0.58, 0.8), 0, 0] })) },
  { id: 'scared', short: 'Scared', label: 'Scared (tremble)', secs: 3, loop: true, at: (t) => ({
    hip: [0.25 * shake(t, 1), -2.4, -1.2], torso: [0.24, 0.12 * sin(t, 3), 0], head: [0.04, 0.32 * hit(t, 3, [[0.4, -1], [1.7, 1]], 0.3), 0.03 * shake(t, 1)],
    rf: [-1.8, 0, 0.3], lf: [1.8, 0, 0], rk: [0.25, 0, 1], lk: [0.25, 0, 1],
    rh: [-2.1 + 0.3 * shake(t, 1), 12.4, 6.6, 1], lh: [-2.1 - 0.3 * shake(t, 1), 12.4, 6.6, 1], re: LOW, le: LOW,
  }) },
  { id: 'jumpScare', short: 'Jump scare', label: 'Jump scare', secs: 2.4, at: acting(2.4, [
    [0, pose()], [0.4, pose({ hip: [0, 0, -3], torso: [-0.22, 0, 0], head: [-0.22, 0, 0], rf: [-4, 0, -3], lf: [4, 0, -2], rh: [-13, 15, 4], lh: [-13, 15, 4], re: OUT, le: OUT }), 0.24],
    [0.95, pose({ hip: [0, -2.4, -3.5], torso: [0.22, 0, 0], head: [0, 0.1, 0], rf: [-3, 0, -3], lf: [3, 0, -2], rh: [-2.4, 11, 6.6], lh: [-2.4, 11, 6.6], re: LOW, le: LOW }), 0.4],
    [1.9, pose({ hip: [0, -2, -3.2], torso: [0.2, 0, 0], head: [0, -0.1, 0], rf: [-3, 0, -3], lf: [3, 0, -2], rh: [-2.4, 11, 6.6], lh: [-2.4, 11, 6.6], re: LOW, le: LOW }), 0.6],
  ], (t) => ({ air: 5 * arc(t, 0.16, 0.56), hip: [t > 0.9 && t < 2 ? shake(t, 0.3) : 0, 0, 0] })) },
  { id: 'sleepy', short: 'Sleepy', label: 'Nod off', secs: 5, loop: true, at: (t) => {
    const drop = t < 3.7 ? smooth(t / 3.7) + 0.06 * sin(t, 1.85) * (t / 3.7) : 1 - smooth(Math.min(1, (t - 3.7) / 0.3)), up = arc(t, 3.8, 4.5);
    return { hip: [0, -0.9 * drop, 0], torso: [0.2 * drop - 0.05 * up, 0, 0.12 * drop], head: [0.72 * drop - 0.16 * up, 0.25 * up * sin(t, 0.7, 3.8), 0.22 * drop], rh: [-7 + drop, 0.9, 1.5 + 1.5 * drop], lh: [-7 + drop, 0.9, 1.5 + 1.5 * drop] };
  } },
  { id: 'dizzy', short: 'Dizzy', label: 'Dizzy', legs: true, secs: 2.4, loop: true, at: (t) => ({
    hip: [1.8 * cos(t, 2.4), -0.8, 1.2 * sin(t, 2.4)], torso: [0.16 * sin(t, 2.4, 0.2), 0, -0.18 * cos(t, 2.4, 0.2)], head: [0.3 * sin(t, 2.4, 0.45), 0.1, -0.3 * cos(t, 2.4, 0.45)],
    rf: [-3, 1.2 * arc(t, 0.2, 0.7), 1.2 * sin(t, 2.4)], lf: [3, 1.2 * arc(t, 1.4, 1.9), -1.2 * sin(t, 2.4)],
    rh: [-4.4, 17.4, 3.6, 1], lh: [-10.5, 6 + 1.5 * sin(t, 2.4), 3 + 1.5 * cos(t, 2.4)], re: SIDE, le: OUT,
  }) },
  { id: 'mindBlown', short: 'Mind blown', label: 'Mind blown', secs: 2.8, at: acting(2.8, [
    [0, pose()], [0.45, pose({ hip: [0, -1.2, 0], torso: [0.12, 0, 0], head: [0.1, 0, 0], rh: [-5.6, 16, 2.4, 1], lh: [-5.6, 16, 2.4, 1], re: SIDE, le: SIDE }), 0.4],
    [1.15, pose({ hip: [0, -0.2, -0.8], torso: [-0.16, 0, 0], head: [-0.24, 0, 0], rh: [-12.5, 17.5, 2.5], lh: [-12.5, 17.5, 2.5], re: OUT, le: OUT }), 0.28],
    [2.2, pose({ torso: [-0.08, 0, 0], head: [-0.1, 0, 0], rh: [-15, 9, 3], lh: [-15, 9, 3], re: OUT, le: OUT }), 0.9],
  ], (t) => ({ head: [0, t < 1 ? 0.03 * shake(t, 1) : 0.1 * arc(t, 1.4, 2.5) * sin(t, 0.55), 0] })) },
  { id: 'proud', short: 'Proud', label: 'Proud (hands on hips)', secs: 3, loop: true, at: (t) => ({
    hip: [0.4 * sin(t, 3), 0, 0.6], torso: [-0.12 - 0.03 * sin(t, 1.5), 0, 0], head: [-0.16 + 0.06 * sin(t, 1.5), 0.1 * sin(t, 3), 0.04], rf: [-3.2, 0, 0], lf: [3.2, 0, 0], ...HIPS,
  }) },
  { id: 'evilLaugh', short: 'Evil laugh', label: 'Evil laugh', secs: 4, loop: true, at: acting(4, [
    [0, pose({ hip: [0, -1.4, 0], torso: [0.26, 0, 0], head: [0.24, 0, 0], rh: [-8, 6, 7], lh: [-8, 6, 7], re: LOW, le: LOW }), 0.8],
    [1.6, pose({ hip: [0, 0, 0.6], torso: [-0.2, 0, 0], head: [-0.38, 0, 0], rh: [-12, 10.5, 6], lh: [-12, 10.5, 6], re: LOW, le: LOW }), 1.2], [3.2, pose({ hip: [0, 0, 0.6], torso: [-0.2, 0, 0], head: [-0.38, 0, 0], rh: [-12, 11.5, 6], lh: [-12, 11.5, 6], re: LOW, le: LOW })],
  ], (t) => ({ hip: [0, 0.3 * sin(t, 0.25), 0], torso: [0.03 * sin(t, 0.25), 0, 0], head: [0.05 * sin(t, 0.25), 0, 0] })) },
  { id: 'nope', short: 'Nope', label: 'Nope! (arms crossed in an X)', secs: 2.2, at: acting(2.2, [
    [0, pose()], [0.4, pose({ torso: [0.06, 0, 0], head: [0.05, 0, 0], rh: [1.4, 13.4, 6.6], lh: [1.4, 13.4, 5], re: LOW, le: LOW }), 0.35], [1.75, pose({ torso: [0.06, 0, 0], head: [0.05, 0, 0], rh: [1.4, 13.4, 6.6], lh: [1.4, 13.4, 5], re: LOW, le: LOW })],
  ], (t) => ({ head: [0, 0.32 * (t > 0.4 && t < 1.6 ? sin(t, 0.4, 0.4) : 0), 0] })) },
  { id: 'shush', short: 'Shh', label: 'Shh!', secs: 2.6, at: acting(2.6, [
    [0, pose()], [0.45, pose({ hip: [0, -0.8, 0], torso: [0.2, 0, 0], head: [0.06, 0, 0.06], rh: [-1.1, 13, 7, 1], re: LOW }), 0.4], [1.1, pose({ hip: [0, -0.8, 0], torso: [0.2, 0.1, 0], head: [0.06, 0.4, 0], rh: [-1.1, 13, 7, 1], re: LOW }), 0.25],
    [1.6, pose({ hip: [0, -0.8, 0], torso: [0.2, -0.1, 0], head: [0.06, -0.4, 0], rh: [-1.1, 13, 7, 1], re: LOW }), 0.3], [2.1, pose({ hip: [0, -0.8, 0], torso: [0.2, 0, 0], head: [0.06, 0, 0.06], rh: [-1.1, 13, 7, 1], re: LOW }), 0.25],
  ]) },
  { id: 'please', short: 'Please', label: 'Please! (begging)', secs: 2, loop: true, at: (t) => ({
    hip: [0, -1.2 + 0.4 * sin(t, 0.5), 0], torso: [0.2, 0, 0.05 * sin(t, 2)], head: [-0.06, 0, 0.16 * sin(t, 2)], rk: [0.2, 0, 1], lk: [0.2, 0, 1],
    rh: [-1.95, 11 + 0.9 * sin(t, 0.5), 6.9], lh: [-1.95, 11 + 0.9 * sin(t, 0.5), 6.9], ...TOGETHER,
  }) },
  { id: 'impatient', short: 'Impatient', label: 'Impatient (tap your foot)', legs: true, secs: 3.2, loop: true, at: (t) => ({
    hip: [1.1, -0.3, 0], torso: [0, 0, -0.05], head: [0.04 - 0.14 * arc(t, 1.8, 2.8), hit(t, 3.2, [[0, 0], [1.6, 0], [2, -0.45], [2.8, -0.45], [3.1, 0]], 0.3), 0.08], rf: [-3, 1.3 * Math.max(0, sin(t, 0.4)), 1.4], lf: [2, 0, 0], ...FOLDED,
  }) },
];

// ---------------------------------------------------------------- Streaming
/** Pointing at something on the screen, with little pushes. x, y: which way. */
const pointing = (x, y, z, head, torso) => (t) => {
  const push = 0.5 + 0.5 * sin(t, 0.6), arm = [-6 + x * (8.6 + 1.2 * push), 10 + y * (8.6 + 1.2 * push), z], on = x > 0;   // x > 0: with the left hand, across the picture
  return { torso, head: [head[0], head[1], head[2] + 0.05 * sin(t, 1.2)], hip: [on ? 0.6 : -0.6, -0.4 - 0.3 * push, 0], ...(on ? { lh: [-12 - arm[0], arm[1], arm[2]], rh: ON_HIP, le: LOW, re: SIDE } : { rh: arm, lh: ON_HIP, re: LOW, le: SIDE }) };
};
const STREAM = [
  { id: 'hiChat', short: 'Hi chat', label: 'Hi chat! (both hands)', secs: 2.6, at: acting(2.6, [
    [0, pose()], [0.4, pose({ torso: [0.06, 0, 0], head: [0, 0, 0.12], rh: [-10, 16.5, 4], lh: [-10, 16.5, 4], re: LOW, le: LOW }), 0.38], [1.3, pose({ torso: [0.06, 0, 0], head: [0, 0, -0.12], rh: [-10, 16.5, 4], lh: [-10, 16.5, 4], re: LOW, le: LOW }), 0.4], [2.1, pose({ torso: [0.06, 0, 0], head: [0, 0, 0.12], rh: [-10, 16.5, 4], lh: [-10, 16.5, 4], re: LOW, le: LOW }), 0.4],
  ], (t) => { const w = arc(t, 0.2, 2.4), s = Math.min(1, 2 * w) * sin(t, 0.4); return { rh: [2 * s, -0.4 * Math.abs(s), 0], lh: [2 * s, -0.4 * Math.abs(s), 0], hip: [0, -0.9 * w * Math.abs(sin(t, 0.8)), 0] }; }) },
  { id: 'byeBye', short: 'Bye', label: 'Bye-bye', secs: 3, at: acting(3, [
    [0, pose()], [0.45, pose({ torso: [0.08, 0, 0.12], head: [0, 0, 0.18], rh: [-10.5, 17, 3.5], re: LOW }), 0.4], [2.5, pose({ torso: [0.08, 0, 0.12], head: [0, 0, 0.18], rh: [-10.5, 17, 3.5], re: LOW })],
  ], (t) => ({ rh: [2.4 * Math.min(1, 3 * arc(t, 0.3, 2.7)) * sin(t, 0.45), 0, 0] })) },
  { id: 'thanks', short: 'Thanks', label: 'Thank you! (hands together, bow)', secs: 3, at: acting(3, [
    [0, pose()], [0.5, pose({ head: [-0.04, 0, 0.1], rh: [-1.95, 11, 6.6], lh: [-1.95, 11, 6.6], ...TOGETHER }), 0.45], [1.3, pose({ hip: [0, -0.3, -1.6], torso: [0.55, 0, 0], head: [0.6, 0, 0], rh: [-1.95, 11, 6.6], lh: [-1.95, 11, 6.6], ...TOGETHER }), 0.5],
    [2.3, pose({ head: [-0.04, 0, -0.1], rh: [-1.95, 11, 6.6], lh: [-1.95, 11, 6.6], ...TOGETHER }), 0.5],
  ]) },
  { id: 'celebrate', short: 'Celebrate', label: 'Celebrate (new sub!)', legs: true, bpm: 136, beats: 4, at: (b) => {
    const up = 0.5 + 0.5 * cos(b, 1, 0.45), side = b < 2 ? 1 : -1;
    return { hip: [0, -1.9 + 1.7 * up, 0], torso: [0.12 - 0.16 * up, 0, 0.09 * sin(b, 4)], head: [0.06 - 0.14 * up, 0, 0.12 * sin(b, 4)], rf: [-2.6 - 0.8 * up, 0, -1 * up * side], lf: [2.6 + 0.8 * up, 0, up * side],
      rh: swing([-8, 8, 5.5], [-10.5, 18.4, 2], up), lh: swing([-8, 8, 5.5], [-10.5, 18.4, 2], up), re: SIDE, le: SIDE, air: 4.2 * Math.max(0, cos(b, 1, 0.45)) };
  } },
  { id: 'pointLeft', short: '← Point', label: '← Point to the left of the screen', secs: 1.2, loop: true, at: pointing(-1, 0.05, 2.5, [0, -0.3, 0.1], [0, -0.12, 0.1]) },
  { id: 'pointRight', short: 'Point →', label: 'Point to the right of the screen →', secs: 1.2, loop: true, at: pointing(1, 0.05, 2.5, [0, 0.3, -0.1], [0, 0.12, -0.1]) },
  { id: 'pointUp', short: 'Point ↑', label: 'Point up ↑', secs: 1.2, loop: true, at: pointing(-0.18, 0.98, 1.5, [-0.18, -0.1, 0.12], [-0.04, 0, 0.05]) },
  { id: 'pointDown', short: 'Point ↓', label: 'Point down ↓ (subscribe!)', secs: 1.2, loop: true, at: (t) => {
    const y = 2.6 - 1.4 * sin(t, 0.6), h = [-3.6, y, 5.4]; return { hip: [0, -0.6 - 0.4 * sin(t, 0.6), 0], torso: [0.14, 0, 0], head: [0.08, 0, 0.12 * sin(t, 1.2)], rh: h, lh: h, re: OUT, le: OUT };
  } },
  { id: 'you', short: 'You!', label: 'You! (point at the viewer)', secs: 2.2, at: acting(2.2, [
    [0, pose()], [0.4, pose({ torso: [-0.05, -0.2, 0], head: [-0.05, 0, 0.1], rh: [-7.5, 13.5, 2], lh: ON_HIP, re: OUT, le: SIDE }), 0.35], [0.65, pose({ hip: [0, -0.5, 0.6], torso: [0.14, 0.24, 0], head: [0.03, 0, 0.12], rh: [-8, 10.9, 9.5], lh: ON_HIP, re: LOW, le: SIDE }), 0.2],
    [1.7, pose({ hip: [0, -0.5, 0.6], torso: [0.14, 0.24, 0], head: [0.03, 0, -0.08], rh: [-8, 10.9, 9.5], lh: ON_HIP, re: LOW, le: SIDE }), 0.3],
  ]) },
  // The flick of the hand and the hip come with the wink, on the beat of it; then all of it is held, with the eye still shut for a moment.
  { id: 'wink', short: 'Wink', label: 'Wink ;)', secs: 2.4, eyes: [[0.66, 1.4, 'L']], at: acting(2.4, [
    [0, pose()], [0.5, pose({ hip: [-0.7, -0.9, 0], torso: [0.05, 0.14, 0.05], head: [0.12, 0.05, 0.12], rh: [-5.4, 15.6, 5.2, 1], lh: ON_HIP, re: SIDE, le: SIDE }), 0.42],
    [0.76, pose({ hip: [1.3, -0.5, 0.3], hips: [0, 0, 0.05], torso: [0.02, -0.12, -0.07], head: [-0.03, 0.06, -0.24], rh: [-9.6, 16.4, 6], lh: ON_HIP, re: OUT, le: SIDE }), 0.2],
    [1.75, pose({ hip: [1.1, -0.6, 0.3], hips: [0, 0, 0.05], torso: [0.03, -0.1, -0.07], head: [-0.02, 0.06, -0.19], rh: [-9.2, 15.9, 6], lh: ON_HIP, re: OUT, le: SIDE }), 0.8],
  ]) },
  { id: 'highFive', short: 'High five', label: 'High five!', secs: 2, at: acting(2, [
    [0, pose()], [0.45, pose({ torso: [-0.08, -0.2, 0], head: [-0.05, 0, 0.08], rh: [-8.5, 16, 0.5], re: OUT }), 0.4], [0.72, pose({ hip: [0, -0.3, 0.8], torso: [0.16, 0.2, 0], head: [0, 0, 0.08], rh: [-7.4, 14.8, 8.4], re: LOW }), 0.2],
    [1.35, pose({ torso: [0.04, 0.05, 0], head: [-0.02, 0, 0.12], rh: [-6.5, 14.5, 7], re: LOW }), 0.4],
  ]) },
  { id: 'comeCloser', short: 'Closer', label: 'Lean in to the camera', secs: 4, loop: true, at: (t) => ({
    hip: [0.5 * sin(t, 4), -0.6, -2.4], torso: [0.52, 0, 0.05 * sin(t, 4)], head: [0.06, 0.14 * sin(t, 4), 0.2 * sin(t, 4)], rh: BEHIND, lh: BEHIND, re: [-1, 0, -0.6], le: [-1, 0, -0.6],
  }) },
  { id: 'listen', short: 'Listen', label: 'Listen (hand to your ear)', secs: 3, loop: true, at: (t) => ({
    hip: [-0.8, -0.4, 0], torso: [0.16, 0.22, 0.16], head: [0.04 + 0.06 * sin(t, 1), 0.42, 0.2], rh: [-6.4, 15.8, 2.4, 1], lh: ON_HIP, re: SIDE, le: SIDE,
  }) },
  { id: 'readChat', short: 'Read chat', label: 'Read chat', secs: 4.8, loop: true, at: (t) => {
    const line = (t % 1.6) / 1.6, across = line < 0.8 ? line / 0.8 : 1 - smooth((line - 0.8) / 0.2);
    return { torso: [0.12, -0.16, 0], head: [0.02 + 0.05 * Math.floor(t / 1.6) * (line < 0.8 ? 1 : 1 - (line - 0.8) * 5) + 0.1 * arc(t, 4.2, 4.75), -0.5 + 0.24 * across, 0.04], rh: CHIN, lh: [-0.4, 7, 4.8], re: LOW, le: SIDE };
  } },
  { id: 'peekaboo', short: 'Peekaboo', label: 'Peekaboo', secs: 3.2, loop: true, at: acting(3.2, [
    [0.4, pose({ hip: [0, -1.4, 0], torso: [0.14, 0, 0], head: [0.14, 0, 0], rh: [-2.05, 15.2, 6.5, 1], lh: [-2.05, 15.2, 6.5, 1], re: LOW, le: LOW }), 0.4], [1.9, pose({ torso: [0.04, 0, 0], head: [-0.02, 0, 0.16], rh: [-9.5, 14.8, 5], lh: [-9.5, 14.8, 5], re: LOW, le: LOW }), 0.25], [3, pose({ torso: [0.04, 0, 0], head: [-0.02, 0, -0.1], rh: [-9.5, 14.8, 5], lh: [-9.5, 14.8, 5], re: LOW, le: LOW }), 0.5],
  ], (t) => ({ rh: [t > 1.9 && t < 3 ? 0.9 * sin(t, 0.22, 1.9) * arc(t, 1.9, 3) : 0, 0, 0], lh: [t > 1.9 && t < 3 ? 0.9 * sin(t, 0.22, 1.9) * arc(t, 1.9, 3) : 0, 0, 0] })) },
  { id: 'catPaws', short: 'Nyan', label: 'Nyan! (cat paws)', bpm: 120, beats: 4, at: (b) => {
    const k = sin(b, 2); return { hip: [0.9 * cos(b, 4), -0.8 - 0.4 * cos(b), 0], hips: [0, 0, 0.06 * cos(b, 4)], torso: [0.08, 0, -0.06 * cos(b, 4)], head: [0.02, 0, 0.2 * cos(b, 4)], rk: [0.2, 0, 1], lk: [0.2, 0, 1],
      rh: [-4.8, 13 + 1.7 * k, 7 + 0.8 * k], lh: [-4.8, 13 - 1.7 * k, 7 - 0.8 * k], re: LOW, le: LOW };
  } },
  { id: 'bunnyEars', short: 'Bunny', label: 'Bunny ears (hop)', legs: true, bpm: 126, beats: 4, at: (b) => {
    const up = Math.max(0, sin(b, 1)), flap = 1.6 * smooth(0.5 + 0.5 * sin(b, 1, 0.3)); return { hip: [0, -1.4 + 1.1 * up, 0], torso: [0.05, 0, 0.05 * sin(b, 4)], head: [0.03, 0, 0.12 * sin(b, 4)], rf: [-1.9, 0, 0], lf: [1.9, 0, 0],
      rh: [-4.4 - 0.7 * flap, 19.2 - 0.5 * flap, 0.6, 1], lh: [-4.4 - 0.7 * flap, 19.2 - 0.5 * flap, 0.6, 1], re: SIDE, le: SIDE, air: 2.6 * up };
  } },
  { id: 'blowKiss', short: 'Kiss', label: 'Blow a kiss', secs: 2.4, at: acting(2.4, [
    [0, pose()], [0.5, pose({ torso: [0.05, 0, 0.05], head: [0.05, 0, 0.12], rh: MOUTH, lh: BEHIND, re: LOW, le: [-1, 0, -0.6] }), 0.45], [0.85, pose({ torso: [0.05, 0, 0.05], head: [0.06, 0, 0.14], rh: MOUTH, lh: BEHIND, re: LOW, le: [-1, 0, -0.6] })],
    [1.25, pose({ hip: [0, 0, 0.5], torso: [0.18, 0.1, 0], head: [-0.06, 0, -0.1], rh: [-6, 12.2, 9.5], lh: BEHIND, re: LOW, le: [-1, 0, -0.6] }), 0.35], [1.8, pose({ hip: [0, 0, 0.5], torso: [0.16, 0.1, 0], head: [-0.06, 0, -0.14], rh: [-7.5, 11.8, 9], lh: BEHIND, re: LOW, le: [-1, 0, -0.6] })],
  ]) },
  { id: 'typing', short: 'Type', label: 'Type on the keyboard', secs: 3, loop: true, at: (t) => {
    const tap = (late) => 0.8 * Math.max(0, sin(t, 0.25, late)) * (t > 2.3 && t < 2.75 ? 0 : 1);
    return { torso: [0.14, 0, 0], head: [0.16 - 0.14 * arc(t, 1.9, 2.95), 0.06 * sin(t, 3), 0], rh: [-3.4 + 0.7 * sin(t, 1), 5.4 + tap(0), 7.6], lh: [-3.4 + 0.7 * sin(t, 1.5), 5.4 + tap(0.125), 7.6], re: SIDE, le: SIDE };
  } },
  { id: 'gamepad', short: 'Gamepad', label: 'Play with a gamepad', secs: 4, loop: true, at: (t) => {
    const lean = hit(t, 4, [[0, 0], [0.9, 1], [1.7, -1], [2.5, 0.3], [3.1, 0]], 0.45), hot = arc(t, 2.4, 3.6); return { hip: [0, -0.3 - 0.6 * hot, 0], torso: [0.1 + 0.16 * hot, 0, 0.18 * lean], head: [0.1, -0.1 * lean, 0.14 * lean],
      rh: [-2.5, 7.4 + 0.35 * sin(t, 0.25) + 0.9 * hot, 7], lh: [-2.5, 7.4 + 0.35 * sin(t, 0.2) + 0.9 * hot, 7], re: SIDE, le: SIDE };
  } },
  { id: 'headphones', short: 'Vibe', label: 'Vibe to the music (headphones)', bpm: 100, beats: 8, at: (b) => ({
    hip: [0.8 * sin(b, 4), -0.7 - 0.5 * cos(b), 0], torso: [0.06 + 0.04 * cos(b), 0, -0.05 * sin(b, 4)], head: [0.08 + 0.14 * cos(b), 0, 0.14 * sin(b, 4)], rh: EAR, lh: EAR, re: SIDE, le: SIDE,
  }) },
  { id: 'sing', short: 'Sing', label: 'Sing (with a microphone)', bpm: 96, beats: 16, at: (b) => {
    const out = hit(b, 16, [[0, 0], [2, 1], [5, 1], [7, 0], [10, 1.35], [14, 1.35]], 1.6), high = hit(b, 16, [[0, 0], [10, 1], [14, 1]], 1.6);
    return { hip: [1.1 * sin(b, 4), -0.6 - 0.3 * cos(b, 2), 0], torso: [0.03 - 0.12 * high, 0.1 * sin(b, 8), -0.06 * sin(b, 4)], head: [0.04 - 0.16 * high, 0.14 * sin(b, 8), 0.12 * sin(b, 4)],
      rh: [-1.7, 11.7, 7, 1], lh: mix([-6.5, 7.5, 6.5], [-13, 13.5, 5], Math.min(1.2, out)), re: LOW, le: LOW };
  } },
  { id: 'airGuitar', short: 'Guitar', label: 'Air guitar', legs: true, bpm: 138, beats: 8, at: (b) => {
    const strum = cos(b, 1), solo = hit(b, 8, [[0, 0], [5, 1], [7.3, 1]], 0.7); return { hip: [0, -1.8 - 0.4 * cos(b), 0.4], hips: [-0.06 * solo, 0.2, 0], torso: [0.12 - 0.36 * solo, 0.26, 0.1], head: [0.12 + 0.2 * cos(b) * (1 - solo) - 0.36 * solo, 0.05, 0.08],
      rf: [-4.4, 0, 1.4], lf: [4.4, 0, -0.6], rh: [-1.4, 4.6 + 1.6 * strum, 5], lh: [-11.6, 9.6 + 2.6 * solo + 0.5 * sin(b, 2), 5.6], re: SIDE, le: LOW };
  } },
  { id: 'airDrums', short: 'Drums', label: 'Air drums', bpm: 132, beats: 8, at: (b) => {
    const beat = (late) => 2.6 * Math.abs(sin(b, 2, late)), crash = arc(b, 6.6, 7.9); return { hip: [0, -0.9 - 0.3 * cos(b), 0], torso: [0.12, 0.16 * sin(b, 4), 0], head: [0.08 + 0.13 * cos(b), 0.12 * sin(b, 4), 0],
      rh: mix([-4.6, 5.4 + beat(0), 7.4], [-10.5, 12.5, 5.5], crash), lh: mix([-4.6, 5.4 + beat(0.5), 7.4], [-10.5, 12.5, 5.5], crash), re: SIDE, le: SIDE };
  } },
  { id: 'lightSticks', short: 'Light sticks', label: 'Wave light sticks', bpm: 132, beats: 8, at: (b) => {
    const s = sin(b, 2), front = hit(b, 8, [[0, 0], [4, 1], [7.4, 1]], 0.6), jab = 0.5 + 0.5 * cos(b); return { hip: [0.9 * s * (1 - front), -0.8 - 0.4 * cos(b), 0], torso: [0.04 + 0.08 * front, 0, -0.08 * s * (1 - front)], head: [0.03, 0, -0.08 * s * (1 - front)],
      rh: swing([-8.5 + 2.6 * s, 18, 3], [-5.5, 12 + 3 * jab, 7 + 1.4 * jab], front), lh: swing([-8.5 - 2.6 * s, 18, 3], [-5.5, 12 + 3 * jab, 7 + 1.4 * jab], front), re: SIDE, le: SIDE };
  } },
  { id: 'transform', short: 'Transform', label: 'Transform! (spin and pose)', legs: true, secs: 4, at: acting(4, [
    [0, pose()], [0.5, pose({ hip: [0, -3.4, 0], torso: [0.24, 0, 0], head: [0.3, 0, 0], rh: [1.4, 9.4, 5.2], lh: [1.4, 9, 4.4], re: LOW, le: LOW }), 0.45], [1.5, pose({ torso: [-0.05, 0, 0], head: [-0.1, 0, 0], rh: [-9.5, 17.5, 1.5], lh: [-9.5, 17.5, 1.5], re: SIDE, le: SIDE, spin: TAU }), 1],
    [2.2, pose({ hip: [1.2, -0.4, 0], hips: [0, 0, -0.1], torso: [-0.04, 0, 0.08], head: [-0.02, 0, 0.2], rh: [-10.5, 18.2, 2.5], lh: ON_HIP, re: LOW, le: SIDE, rf: [-3.4, 0, 1], lf: [3, 3.6, -4.6], spin: TAU * 2 }), 0.7],
    [3.5, pose({ hip: [1.2, -0.4, 0], hips: [0, 0, -0.1], torso: [-0.04, 0, 0.08], head: [-0.02, 0, 0.14], rh: [-10.5, 18.2, 2.5], lh: ON_HIP, re: LOW, le: SIDE, rf: [-3.4, 0, 1], lf: [3, 3.6, -4.6], spin: TAU * 2 })], [4, pose({ spin: TAU * 2 }), 0.45],
  ], (t) => ({ air: 5 * arc(t, 0.75, 1.75) })) },
];

// ---------------------------------------------------------------- Everyday
const FACE_WASH = (t, late) => [-2.1, 14.4 + 1.5 * sin(t, 0.6, late), 6.6, 1];
const DAILY = [
  { id: 'stretch', short: 'Stretch', label: 'Stretch', secs: 4.8, at: acting(4.8, [
    [0, pose()], [0.9, pose({ hip: [0, 0.2, 0], torso: [-0.1, 0, 0], head: [-0.2, 0, 0], rh: [-6.4, 19.8, 0.5], lh: [-6.4, 19.8, 0.5], re: SIDE, le: SIDE }), 0.8], [1.9, pose({ hip: [1.4, 0, 0], torso: [0, 0, 0.38], head: [0, 0, 0.3], rh: [-6.4, 19.8, 0.5], lh: [-6.4, 19.8, 0.5], re: SIDE, le: SIDE }), 0.7],
    [2.9, pose({ hip: [-1.4, 0, 0], torso: [0, 0, -0.38], head: [0, 0, -0.3], rh: [-6.4, 19.8, 0.5], lh: [-6.4, 19.8, 0.5], re: SIDE, le: SIDE }), 0.8], [3.8, pose({ torso: [-0.14, 0, 0], head: [-0.16, 0, 0], rh: [-15, 11, -1], lh: [-15, 11, -1], re: LOW, le: LOW }), 0.7],
  ]) },
  { id: 'yawn', short: 'Yawn', label: 'Yawn', secs: 3.6, at: acting(3.6, [
    [0, pose()], [0.9, pose({ torso: [-0.12, 0, 0], head: [-0.26, 0, 0.08], rh: [-1.9, 13.6, 6.9, 1], lh: [-12, 16.5, 1], re: LOW, le: OUT }), 0.8], [2.4, pose({ torso: [-0.16, 0, 0], head: [-0.32, 0, 0.1], rh: [-1.9, 13.6, 6.9, 1], lh: [-12.5, 16.8, 1], re: LOW, le: OUT }), 1], [3, pose({ hip: [0, -0.6, 0], torso: [0.1, 0, 0], head: [0.16, 0, 0], rh: [-5, 7, 5] }), 0.5],
  ]) },
  { id: 'drink', short: 'Drink', label: 'Drink', secs: 3.4, at: acting(3.4, [
    [0, pose()], [0.5, pose({ rh: [-4, 8.5, 7.2], re: LOW }), 0.4], [1.05, pose({ torso: [-0.04, 0, 0], head: [-0.12, 0, 0], rh: [-2, 12.6, 7, 1], re: SIDE }), 0.4], [1.6, pose({ torso: [-0.1, 0, 0], head: [-0.34, 0, 0], rh: [-2, 13.4, 7, 1], re: SIDE }), 0.45], [2.3, pose({ torso: [-0.1, 0, 0], head: [-0.36, 0, 0], rh: [-2, 13.4, 7, 1], re: SIDE })], [2.9, pose({ head: [0.04, 0, 0.08], rh: [-4, 8.5, 7.2], re: LOW }), 0.45],
  ]) },
  { id: 'noodles', short: 'Noodles', label: 'Eat noodles', secs: 2.8, loop: true, at: acting(2.8, [
    [0, pose({ torso: [0.18, 0, 0], head: [0.24, 0, 0], rh: [-0.8, 9.6, 7.4], lh: [-2.6, 7.4, 6.6], re: SIDE, le: SIDE }), 0.5], [0.5, pose({ torso: [0.18, 0, 0], head: [0.24, 0, 0], rh: [-0.8, 8.8, 7.4], lh: [-2.6, 7.4, 6.6], re: SIDE, le: SIDE }), 0.2], [1.1, pose({ torso: [0.22, 0, 0], head: [0.16, 0, 0], rh: [-1.6, 12.8, 7.2, 1], lh: [-2.6, 8.6, 6.6], re: SIDE, le: SIDE }), 0.5],
    [2.2, pose({ torso: [0.14, 0, 0], head: [0.02, 0, 0.06], rh: [-1.6, 12.6, 7.2, 1], lh: [-2.6, 8, 6.6], re: SIDE, le: SIDE }), 0.7],
  ], (t) => ({ head: [t > 1.1 && t < 2.1 ? 0.03 * sin(t, 0.25, 1.1) : 0, 0, 0] })) },
  { id: 'brushTeeth', short: 'Teeth', label: 'Brush your teeth', secs: 2, loop: true, at: (t) => ({ torso: [0.08, 0, 0], head: [0.03, 0.08 * sin(t, 2), 0.05], rh: [-2.6 + 0.9 * sin(t, 0.25), 13.2 + 0.4 * sin(t, 2), 6.9, 1], lh: ON_HIP, re: SIDE, le: SIDE }) },
  { id: 'brushHair', short: 'Hair', label: 'Brush your hair', secs: 1.6, loop: true, at: (t) => {
    const down = t < 1.1 ? smooth(t / 1.1) : 1 - smooth((t - 1.1) / 0.5), away = arc(t, 1.05, 1.6); return { torso: [0, 0, 0.05], head: [0.03, 0.12, 0.2], rh: [-5.8 - 1.4 * away, 18 - 6 * down, 2.6 + 1.5 * away, 1], lh: [-6, 3, 3], re: SIDE };
  } },
  { id: 'washFace', short: 'Wash', label: 'Wash your face', secs: 2.4, loop: true, at: (t) => ({ hip: [0, -0.5, -1.4], torso: [0.42, 0, 0], head: [0.4, 0, 0.03 * sin(t, 1.2)], rh: FACE_WASH(t, 0), lh: FACE_WASH(t, 0.15), re: SIDE, le: SIDE }) },
  { id: 'read', short: 'Read', label: 'Read a book', secs: 6, loop: true, at: (t) => {
    const line = (t % 1.5) / 1.5, turn = arc(t, 4.9, 5.8), over = smooth(Math.min(1, Math.max(0, (t - 4.9) / 0.9))); return { torso: [0.08, 0, 0], head: [0.3, 0.13 - 0.26 * (line < 0.85 ? line / 0.85 : 1 - (line - 0.85) / 0.15), 0.03],
      rh: [-2.9 + 3.4 * turn * over, 7.6 + 1.6 * turn, 6.9 + 0.8 * turn], lh: [-2.9, 7.6, 6.9], re: SIDE, le: SIDE };
  } },
  { id: 'phoneScroll', short: 'Scroll', label: 'Scroll on your phone', secs: 3, loop: true, at: (t) => {
    const f = (t % 1) / 1, up = f < 0.3 ? smooth(f / 0.3) : 1 - smooth((f - 0.3) / 0.7); return { hip: [0.6, -0.2, 0], torso: [0.08, 0, 0], head: [0.3, 0.05, 0.05 + 0.03 * sin(t, 3)], lh: [-2, 9, 6.6], rh: [-1.9, 8.6 + 2 * up, 7.6], re: SIDE, le: LOW };
  } },
  { id: 'checkWatch', short: 'Watch', label: 'Check your watch', secs: 2.8, at: acting(2.8, [
    [0, pose()], [0.5, pose({ torso: [0.06, 0.05, 0], head: [0.34, 0.12, 0], lh: [-0.6, 9.6, 6.8], rh: DOWN, le: OUT }), 0.45], [0.95, pose({ torso: [0.08, 0.05, 0], head: [0.36, 0.12, 0], lh: [-0.6, 9.6, 6.8], rh: [-1, 9.4, 8.4], le: OUT, re: LOW }), 0.35], [1.7, pose({ torso: [0.08, 0.05, 0], head: [0.36, 0.12, 0], lh: [-0.6, 9.6, 6.8], rh: [-1, 9.4, 8.4], le: OUT, re: LOW })], [2.2, pose({ head: [-0.1, -0.1, 0.05] }), 0.4],
  ]) },
  { id: 'cook', short: 'Cook', label: 'Stir the pot', secs: 2.4, loop: true, at: (t) => ({ hip: [0.3 * sin(t, 1.2), -0.3, 0], torso: [0.16, 0.05 * sin(t, 1.2), 0], head: [0.26, 0, 0.05 * sin(t, 2.4)], rh: [-2.6 + 1.8 * sin(t, 1.2), 6, 7 + 1.5 * cos(t, 1.2)], lh: [-5.4, 5.4, 6.8], re: SIDE, le: SIDE }) },
  { id: 'sweep', short: 'Sweep', label: 'Sweep the floor', legs: true, secs: 1.8, loop: true, at: (t) => {
    const s = sin(t, 1.8); return { hip: [1.2 * s, -0.7, 0], hips: [0, 0.12 * s, 0], torso: [0.24, 0.36 * s, 0], head: [0.3, 0.2 * s, 0], rf: [-3, 0, 1.2], lf: [3, 0, -0.6], rh: [-1.4, 10.4, 5.8], lh: [-3.2, 4.6, 6.8], re: SIDE, le: SIDE };
  } },
  { id: 'knock', short: 'Knock', label: 'Knock on the door', secs: 3, at: acting(3, [
    [0, pose()], [0.5, pose({ torso: [0.06, 0.1, 0], rh: [-5, 13.5, 6.2], re: LOW }), 0.45], [1.5, pose({ torso: [0.06, 0.1, 0], rh: [-5, 13.5, 6.2], re: LOW })], [2, pose({ hip: [0, 0, 0.4], torso: [0.18, 0.2, 0.06], head: [0.04, 0.45, 0.12], rh: [-6, 8, 5] }), 0.4], [2.5, pose({ hip: [0, 0, 0.4], torso: [0.18, 0.2, 0.06], head: [0.04, 0.45, 0.12], rh: [-6, 8, 5] })],
  ], (t) => ({ rh: [0, 0, t > 0.5 && t < 1.4 ? 2.4 * Math.max(0, sin(t, 0.3, 0.5)) : 0] })) },
  { id: 'umbrella', short: 'Umbrella', label: 'Walk with an umbrella', legs: true, secs: 2.4, loop: true, at: (t) => ({ ...walking(t, 1.2, 2, 1.4), torso: [0.03, 0.05 * sin(t, 1.2), 0], head: [0, 0.16 * sin(t, 2.4), 0.05], rh: [-4.2, 11.4 + 0.2 * cos(t, 0.6), 6], lh: [-7.4, 1.2, 1.5 - 2 * sin(t, 1.2)], re: LOW }) },
  { id: 'cold', short: 'Cold', label: 'Cold (shiver)', secs: 2, loop: true, at: (t) => ({
    hip: [0.22 * shake(t, 1), -1.6 + 0.4 * Math.abs(sin(t, 1)), 0], torso: [0.2 + 0.03 * sin(t, 1), 0, 0], head: [0.08, 0.04 * shake(t, 1), 0], rf: [-1.8, 0, 0], lf: [1.8, 0, 0], rk: [0.25, 0, 1], lk: [0.25, 0, 1],
    rh: [2.8, 9 + 0.7 * sin(t, 0.5), 4.8], lh: [2.8, 7.2 - 0.7 * sin(t, 0.5), 4.6], re: LOW, le: LOW,
  }) },
  { id: 'hot', short: 'Hot', label: 'Hot (fan yourself)', secs: 2.4, loop: true, at: (t) => ({ hip: [0.6, -0.5, 0], torso: [-0.06, 0, 0.05], head: [-0.12 + 0.03 * sin(t, 1.2), 0.1, 0.1], rh: [-5.4 + 0.5 * sin(t, 0.3), 14.2 + 1.2 * sin(t, 0.3), 6.8], lh: [-6.5, 2.4, 2.8], re: LOW }) },
  { id: 'sneeze', short: 'Sneeze', label: 'Sneeze', secs: 2.8, at: acting(2.8, [
    [0, pose()], [0.5, pose({ torso: [-0.08, 0, 0], head: [-0.18, 0, 0], rh: [-4, 10, 6], re: LOW }), 0.4], [0.85, pose({ torso: [-0.05, 0, 0], head: [-0.1, 0, 0], rh: [-3.5, 11, 6.4], re: LOW }), 0.25], [1.25, pose({ torso: [-0.18, 0, 0], head: [-0.36, 0, 0], rh: [-3, 12, 6.8], re: LOW }), 0.35],
    [1.45, pose({ hip: [0, -1.6, -1.4], torso: [0.5, 0, 0], head: [0.55, 0, 0], rh: [-1.9, 13.6, 6.8, 1], re: LOW }), 0.16], [1.75, pose({ hip: [0, -1.4, -1.2], torso: [0.42, 0, 0], head: [0.45, 0, 0], rh: [-1.9, 13.6, 6.8, 1], re: LOW })], [2.3, pose({ torso: [0.04, 0, 0], head: [0.05, 0, 0], rh: [-2.4, 13, 6.8, 1], re: LOW }), 0.45],
  ], (t) => ({ rh: [t > 2 && t < 2.45 ? 0.6 * sin(t, 0.2) : 0, 0, 0] })) },
  { id: 'squats', short: 'Squats', label: 'Squats', legs: true, secs: 1.8, loop: true, at: (t) => { const d = smooth(0.5 - 0.5 * cos(t, 1.8)); return { hip: [0, -5.4 * d, -2.8 * d], torso: [0.42 * d, 0, 0], head: [0.05 * d, 0, 0], rf: [-3, 0, 0], lf: [3, 0, 0], rk: [-0.35, 0, 1], lk: [-0.35, 0, 1], rh: mix(DOWN, [-4.5, 11.5, 9.5], d), lh: mix(DOWN, [-4.5, 11.5, 9.5], d) }; } },
  { id: 'pushUps', short: 'Push-ups', label: 'Push-ups', legs: true, secs: 1.6, loop: true, at: (t) => {
    // From the feet to the shoulders is one straight line: how far it is tilted follows from how long the arms are.
    const arms = 9.7 - 5 * smooth(0.5 - 0.5 * cos(t, 1.6)), tilt = Math.atan2(22, arms), y = 12 * Math.cos(tilt), z = -11 + 12 * Math.sin(tilt);
    return { hip: [0, y - 12, z], hips: [tilt, 0, 0], torso: [tilt, 0, 0], head: [tilt - 0.75, 0, 0], rf: [-2, 0, -11], lf: [2, 0, -11], rh: [-7.4, 10, arms], lh: [-7.4, 10, arms], re: [-1, -0.5, -0.4], le: [-1, -0.5, -0.4], spin: -0.75 };
  } },
  { id: 'bike', short: 'Bike', label: 'Ride a bike', legs: true, secs: 2, loop: true, at: (t) => ({
    free: true, hip: [0.35 * sin(t, 1), 0.5, 0], torso: [0.42, 0, 0.05 * sin(t, 1)], head: [0.02, 0.15 * sin(t, 2), 0], rf: [-2, 4.4 + 2.5 * cos(t, 1), 3 + 2.5 * sin(t, 1)], lf: [2, 4.4 - 2.5 * cos(t, 1), 3 - 2.5 * sin(t, 1)], rh: [-5.4, 9, 9], lh: [-5.4, 9, 9], re: SIDE, le: SIDE, spin: -0.5,
  }) },
  { id: 'treePose', short: 'Yoga', label: 'Yoga (tree pose)', legs: true, secs: 4, loop: true, at: (t) => ({ hip: [-1.3 + 0.15 * sin(t, 2), 0, 0], torso: [0, 0, 0.03 * sin(t, 4)], head: [-0.03, 0, 0.02 * sin(t, 4)], rf: [-1.6, 0, 0], lf: [0.8, 5.4, 1.4], lk: [-1, 0, 0.35], rh: [-1.95, 11.4 + 0.2 * sin(t, 4), 6], lh: [-1.95, 11.4 + 0.2 * sin(t, 4), 6], ...TOGETHER }) },
];

// ---------------------------------------------------------------- Detective
// The body is turned in these: a hand straight at the viewer is then off to its right.
const LUNGE = { hip: [0, -1.6, 2.2], torso: [0.16, 0.34, 0], head: [0.04, 0, 0], rf: [-2.6, 0, 5], lf: [3, 0, -2.6], rh: [-9, 10.9, 9.2], lh: ON_HIP, re: LOW, le: SIDE };
const CORNER = { hip: [2.6, -0.6, 0], torso: [0.08, 0, -0.42], head: [0, 0.2, -0.3], rf: [-1.4, 0, -0.6], lf: [3.4, 0, 0.8], rh: [-6, 9.5, 7], lh: [-6.5, 9.5, 6.5], re: SIDE, le: SIDE };
const CAMERA = { rh: [-2.6, 15.6, 7, 1], lh: [-2.6, 15.6, 7, 1], re: SIDE, le: SIDE };
const DETECTIVE = [
  { id: 'magnifier', short: 'Magnifier', label: 'Look through a magnifying glass', secs: 5, loop: true, at: (t) => { const s = hit(t, 5, [[0.6, -1], [2.2, -0.2], [3.2, 1], [4.4, 0.3]], 0.8); return { hip: [0.8 * s, -0.8, -1.2], torso: [0.2, 0.26 * s, 0], head: [0.14, 0.3 * s, 0.06], rh: [-2.4, 15 + 0.3 * sin(t, 2.5), 7.4, 1], lh: BEHIND, re: LOW, le: [-1, 0, -0.6] }; } },
  { id: 'footprint', short: 'Footprint', label: 'Study a footprint (kneel)', legs: true, secs: 5, loop: true, at: (t) => { const s = sin(t, 5); return { hip: [0, -5.4, -1], torso: [0.5, 0.18 * s, 0], head: [0.66 - 0.5 * arc(t, 3.4, 4.8), 0.22 * s, 0.06], rf: [-2.2, 0, -5.4], lf: [2.6, 0, 3.4], rh: [-4.2 + 1.4 * s, 5.4, 9.2], lh: [-3.4, 3, 7], re: SIDE, le: SIDE }; } },
  { id: 'deduce', short: 'Pace', label: 'Pace and think', legs: true, secs: 9.6, loop: true, at: (t) => {
    // Two lengths of the room: on the way it faces where it goes, and it turns by way of the viewer.
    const x = hit(t, 9.6, [[0, -9], [4, 9], [4.8, 9], [8.8, -9]], 4, linear), way = hit(t, 9.6, [[0, 1], [4, 1], [4.8, -1], [8.8, -1]], 0.8), go = Math.abs(way), w = walking(t, 1.6, 1.8 * go, 1.3);
    return { ...w, place: [x, 0], spin: 1.25 * way, torso: [0.1, 0, 0], head: [0.2 - 0.2 * (1 - go), -0.35 * way * go, 0.05], rh: CHIN, lh: BEHIND, re: LOW, le: [-1, 0, -0.6] };
  } },
  { id: 'ponder', short: 'Ponder', label: 'Think it over', secs: 6, loop: true, at: (t) => { const s = hit(t, 6, [[0.8, 1], [3.4, -1]], 1.2); return { hip: [0.7 * s, -0.3, 0], torso: [0.05, 0.08 * s, 0.03 * s], head: [-0.08 + 0.1 * arc(t, 4.6, 5.8), 0.22 * s, 0.14 * s], rh: plus({ h: CHIN }, { h: [0, 0.35 * Math.max(0, sin(t, 0.6)) * (t < 3 ? 1 : 0), 0] }).h, lh: [0.4, 7.2, 5], re: LOW, le: SIDE }; } },
  { id: 'notes', short: 'Notes', label: 'Take notes', secs: 5, loop: true, at: (t) => { const up = hit(t, 5, [[0, 0], [3.6, 1], [4.6, 1]], 0.35), on = 1 - up; return { torso: [0.08, 0, 0], head: [0.32 * on, 0.05 + 0.1 * up, 0.08 * up], lh: [-2.4, 8.4, 6.6], rh: [-0.9 + on * (0.5 * sin(t, 0.25) - 0.8 * ((t % 1.2) / 1.2 - 0.5)), 9 + 0.25 * on * sin(t, 0.2), 7.8], re: SIDE, le: LOW }; } },
  { id: 'accuse', short: 'Accuse', label: 'It was you! (point)', legs: true, secs: 3.2, at: acting(3.2, [
    [0, pose()], [0.55, pose({ hip: [0, -0.4, -1], torso: [-0.1, -0.5, 0], head: [0.08, 0, 0], rh: [-10.5, 15.5, -2], lh: ON_HIP, re: OUT, le: SIDE }), 0.5], [0.8, pose(LUNGE), 0.24], [2.6, pose(LUNGE)],
  ], (t) => ({ torso: [0.07 * arc(t, 0.8, 1), 0, 0], head: [0.05 * arc(t, 1.4, 1.8), 0, 0] })) },
  { id: 'eureka', short: 'Eureka', label: 'Got it! (finger up)', secs: 2.8, at: acting(2.8, [
    [0, pose()], [0.4, pose({ torso: [0.08, 0, 0], head: [0.18, 0, 0.1], rh: CHIN, lh: [0.4, 7.2, 5], re: LOW, le: SIDE }), 0.35], [1, pose({ torso: [0.08, 0, 0], head: [0.2, 0, -0.06], rh: CHIN, lh: [0.4, 7.2, 5], re: LOW, le: SIDE })],
    [1.22, pose({ hip: [0, 0.1, 0], torso: [-0.06, 0, 0], head: [-0.12, 0, 0], rh: [-7.8, 18.8, 4], lh: ON_HIP, re: LOW, le: SIDE }), 0.22], [2.3, pose({ torso: [-0.03, 0, 0], head: [-0.04, 0, 0.12], rh: [-7.8, 18.4, 4.4], lh: ON_HIP, re: LOW, le: SIDE }), 0.5],
  ], (t) => ({ air: 2.4 * arc(t, 1.08, 1.45) })) },
  { id: 'hatTip', short: 'Hat tip', label: 'Tip your hat', secs: 2.6, at: acting(2.6, [
    [0, pose()], [0.5, pose({ head: [0.04, 0, 0], rh: [-3.2, 17.6, 5.4, 1], lh: BEHIND, re: SIDE, le: [-1, 0, -0.6] }), 0.45], [1, pose({ hip: [0, 0, -0.6], torso: [0.2, 0, 0], head: [0.42, 0, 0.08], rh: [-3.2, 17.6, 5.4, 1], lh: BEHIND, re: SIDE, le: [-1, 0, -0.6] }), 0.4], [1.5, pose({ hip: [0, 0, -0.6], torso: [0.2, 0, 0], head: [0.42, 0, 0.08], rh: [-3.2, 17.6, 5.4, 1], lh: BEHIND, re: SIDE, le: [-1, 0, -0.6] })], [2, pose({ head: [-0.04, 0, 0.06], rh: [-7.5, 15.5, 6], lh: BEHIND, re: LOW, le: [-1, 0, -0.6] }), 0.4],
  ]) },
  { id: 'collar', short: 'Collar', label: 'Turn up your collar', secs: 2.8, at: acting(2.8, [
    [0, pose()], [0.5, pose({ torso: [0.06, 0, 0], head: [0.2, 0, 0], rh: [-3.6, 9.6, 5], lh: [-3.6, 9.6, 5], re: SIDE, le: SIDE }), 0.45], [0.85, pose({ torso: [-0.02, 0, 0], head: [0.08, 0, 0], rh: [-4, 12, 4.4], lh: [-4, 12, 4.4], re: SIDE, le: SIDE }), 0.22], [1.5, pose({ torso: [0, -0.1, 0], head: [0.06, -0.45, 0], rh: [-4, 12, 4.4], lh: [-4, 12, 4.4], re: SIDE, le: SIDE }), 0.35], [2.1, pose({ torso: [0, 0.1, 0], head: [0.06, 0.4, 0], rh: [-4, 11.6, 4.4], lh: [-4, 11.6, 4.4], re: SIDE, le: SIDE }), 0.4],
  ]) },
  { id: 'bowTie', short: 'Bow tie', label: 'Fix your bow tie', secs: 2.4, at: acting(2.4, [
    [0, pose()], [0.45, pose({ torso: [-0.06, 0, 0], head: [-0.16, 0, 0], rh: [-2.4, 10.8, 5.4], lh: [-2.4, 10.8, 5.4], ...TOGETHER }), 0.4], [1.6, pose({ torso: [-0.06, 0, 0], head: [-0.12, 0, 0.1], rh: [-2.4, 10.8, 5.4], lh: [-2.4, 10.8, 5.4], ...TOGETHER })], [2, pose({ torso: [-0.06, 0, 0], head: [-0.02, 0, 0.1], rh: [-5.5, 7, 4], lh: [-5.5, 7, 4] }), 0.3],
  ], (t) => { const w = t > 0.45 && t < 1.65 ? 0.5 * sin(t, 0.4, 0.45) : 0; return { rh: [w, 0.4 * w, 0], lh: [-w, -0.4 * w, 0], head: [0, 0.2 * w, 0] }; }) },
  { id: 'tiptoe', short: 'Tiptoe', label: 'Tiptoe', legs: true, secs: 2, loop: true, at: (t) => { const s = sin(t, 2), w = walking(t, 2, 2.4, 4.6, 1.7); return { ...w, hip: [0, -1.6 - 0.8 * cos(t, 1), 0], torso: [0.3, 0.12 * s, 0], head: [-0.02, 0.4 * sin(t, 2, 0.3), 0], rh: [-4.6, 11.5 + 1.6 * s, 7], lh: [-4.6, 11.5 - 1.6 * s, 7], re: LOW, le: LOW, spin: -0.45 }; } },
  { id: 'corner', short: 'Peek', label: 'Peek round a corner', legs: true, secs: 4, at: acting(4, [
    [0, pose()], [0.6, pose({ hip: [-1.4, -1, 0], torso: [0.08, 0, 0.05], head: [0, 0, 0], rf: [-3, 0, 0], rh: [-6, 9.5, 7], lh: [-6.5, 9.5, 6.5], re: SIDE, le: SIDE }), 0.5], [1.4, pose(CORNER), 0.6], [2.4, pose({ ...CORNER, head: [0.05, -0.15, -0.36] }), 0.4],
    [2.8, pose({ hip: [-1.8, -1.4, 0], torso: [0.1, 0, 0.1], head: [0, 0.1, 0], rf: [-3, 0, 0], rh: [-6, 9.5, 7], lh: [-6.5, 9.5, 6.5], re: SIDE, le: SIDE }), 0.22], [3.4, pose({ hip: [-1.2, -1, 0], torso: [0.08, 0, 0.05], head: [0.04, 0, 0], rf: [-3, 0, 0], rh: [-6, 8.5, 6], lh: [-6.5, 8.5, 6] })],
  ]) },
  { id: 'binoculars', short: 'Stakeout', label: 'Stakeout (binoculars)', secs: 6, loop: true, at: (t) => { const s = hit(t, 6, [[0.8, -1], [2, -0.8], [3.8, 1], [5, 0.8]], 1.6); return { hip: [0, -0.8, 0], torso: [0.12, 0.42 * s, 0], head: [0, 0.5 * s, 0], ...CAMERA }; } },
  { id: 'photo', short: 'Photo', label: 'Photograph the evidence', legs: true, secs: 3.6, at: acting(3.6, [
    [0, pose()], [0.6, pose({ hip: [0, -1, -0.6], torso: [0.18, 0, 0], head: [0.06, 0, 0], rf: [-3, 0, 1], ...CAMERA }), 0.5], [1.4, pose({ hip: [0, -1, -0.6], torso: [0.18, 0, 0], head: [0.06, 0, 0], rf: [-3, 0, 1], ...CAMERA })],
    [2, pose({ hip: [1, -4.4, -1.4], torso: [0.3, -0.15, 0.14], head: [0.14, -0.1, 0.16], rf: [-3, 0, 1], lf: [3.4, 0, -0.6], ...CAMERA }), 0.5], [2.9, pose({ hip: [1, -4.4, -1.4], torso: [0.3, -0.15, 0.14], head: [0.14, -0.1, 0.16], rf: [-3, 0, 1], lf: [3.4, 0, -0.6], ...CAMERA })],
  ], (t) => { const click = arc(t, 0.95, 1.1) + arc(t, 2.4, 2.55); return { head: [-0.07 * click, 0, 0], torso: [-0.03 * click, 0, 0] }; }) },
  { id: 'fingerprints', short: 'Prints', label: 'Dust for fingerprints', secs: 4, loop: true, at: (t) => { const at = hit(t, 4, [[0.4, 0], [2.2, 1]], 0.5); return { hip: [0, -0.7, -1], torso: [0.32, 0.08 - 0.16 * at, 0], head: [0.24, 0.1 - 0.2 * at, 0.06], rh: [-3 + 2.2 * at + 0.7 * sin(t, 0.25), 9.4 + 1.4 * at, 8.6], lh: [-4.6, 6.4, 6.6], re: SIDE, le: SIDE }; } },
  { id: 'flashlight', short: 'Flashlight', label: 'Search with a flashlight', legs: true, secs: 5, loop: true, at: (t) => { const s = hit(t, 5, [[0.6, -1], [1.6, -0.5], [3, 1], [4.2, 0.2]], 0.9); return { hip: [0, -2, 0], torso: [0.18, 0.44 * s, 0], head: [0.06, 0.5 * s, 0], rf: [-2.8, 0, 2.2], lf: [2.8, 0, -1.8], rh: [-4.4, 11.6 + 0.5 * sin(t, 2.5), 9.6], lh: [-5.4, 8, 5.4], re: LOW, le: SIDE }; } },
  { id: 'evidence', short: 'Evidence', label: 'Show the evidence', secs: 3.4, at: acting(3.4, [
    [0, pose()], [0.6, pose({ torso: [0.06, 0.1, 0], head: [0.24, 0.12, 0], rh: [1, 7.6, 4.6], re: SIDE }), 0.5], [1.05, pose({ torso: [0.06, 0.1, 0], head: [0.26, 0.12, 0], rh: [0.6, 7, 4.6], re: SIDE })], [1.35, pose({ hip: [0, -0.5, 0.8], torso: [0.14, 0.26, 0], head: [0, 0, 0.05], rh: [-7.8, 13.6, 8.8], lh: ON_HIP, re: LOW, le: SIDE }), 0.28], [2.8, pose({ hip: [0, -0.5, 0.8], torso: [0.12, 0.22, 0], head: [-0.02, 0, -0.08], rh: [-7.8, 13.6, 8.8], lh: ON_HIP, re: LOW, le: SIDE }), 0.6],
  ]) },
  { id: 'whisper', short: 'Psst', label: 'Psst… (whisper)', secs: 3.2, at: acting(3.2, [
    [0, pose()], [0.5, pose({ head: [0.04, -0.45, 0] }), 0.35], [0.9, pose({ head: [0.04, 0.45, 0] }), 0.35], [1.4, pose({ hip: [0.6, -0.8, -0.6], torso: [0.34, 0, -0.1], head: [0.08, 0.1, -0.12], rh: [-4.8, 13.4, 6.4, 1], re: SIDE }), 0.4], [2.7, pose({ hip: [0.6, -0.8, -0.6], torso: [0.34, 0, -0.1], head: [0.08, 0.1, -0.12], rh: [-4.8, 13.4, 6.4, 1], re: SIDE })],
  ], (t) => ({ head: [t > 1.4 && t < 2.6 ? 0.035 * sin(t, 0.3, 1.4) : 0, 0, 0] })) },
  { id: 'caseClosed', short: 'Case closed', label: 'Case closed (dust off your hands)', secs: 3, at: acting(3, [
    [0, pose()], [0.4, pose({ torso: [0.04, 0, 0], head: [0.1, 0, 0], rh: [-1.8, 8.8, 6.8], lh: [-1.8, 8.8, 6.8], ...TOGETHER }), 0.35], [1.5, pose({ torso: [0.04, 0, 0], head: [0.08, 0, 0], rh: [-1.8, 8.8, 6.8], lh: [-1.8, 8.8, 6.8], ...TOGETHER })], [1.95, pose({ torso: [-0.08, 0, 0], head: [-0.08, 0, 0.08], ...HIPS }), 0.4], [2.6, pose({ torso: [-0.08, 0, 0], head: [-0.06, 0, 0.08], ...HIPS })],
  ], (t) => { const w = t > 0.4 && t < 1.5 ? 1.7 * sin(t, 0.3667, 0.4) : 0; return { rh: [0, w, 0], lh: [0, -w, 0], head: [0.12 * arc(t, 2.05, 2.45), 0, 0] }; }) },
  { id: 'suspicious', short: 'Suspicious', label: 'Suspicious', secs: 5, loop: true, at: (t) => { const s = hit(t, 5, [[0.6, 1], [3, -1]], 0.7); return { hip: [0.5 * s, -0.4, -1], torso: [0.24, 0.08 * s, 0.03 * s], head: [0.1, 0.22 * s, 0.17 * s], ...FOLDED }; } },
];

const own = (group, list) => list.map(({ secs, bpm, beats, at, loop, lead, ...m }) => Object.defineProperties({ group, legs: false, source: 'own', ...m, ...(bpm && { bpm }) }, Object.getOwnPropertyDescriptors(movement({ secs, bpm, beats, loop, lead, at }))));
/** Like the ones in moves-data.js; what a movement is made of (tracks) is worked out when it is first played. */
export const OWN_MOVES = [...own('idle', IDLE), ...own('mood', MOOD), ...own('stream', STREAM), ...own('dance', DANCES), ...own('daily', DAILY), ...own('detective', DETECTIVE)];
