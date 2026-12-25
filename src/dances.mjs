// Dances written for this avatar, not taken from an animation library: choreo.mjs explains how. bpm: play music of about
// that speed along with them.
import { arc, BACK, CHEEK, cos, hand, hit, linear, mix, ON_HIP, OUT, READY, sin, smooth, swing } from './choreo.mjs';

const TAU = Math.PI * 2;

export const DANCES = [
  // Side, together, side, together; arms low for four beats, then up.
  { id: 'twoStep', group: 'dance', short: 'Two-step', label: 'Two-step', legs: true, bpm: 112, beats: 8, at(b) {
    const s = b % 4, foot = (from, to, a, z) => [a + (z - a) * smooth(Math.min(1, Math.max(0, (s - from) / (to - from)))), 1.6 * arc(s, from, to), 0];
    const k0 = sin(b, 2, 0.25), high = hit(b, 8, [[0, 0], [4, 1]], 0.8);
    const arm = (k) => swing([-7.5 + 0.8 * k, 4.5 + 1.2 * k, 3.5 + 3.5 * k], [-10 + 1.5 * k, 15 + 1.5 * k, 3], high);
    return {
      hip: [hit(b, 4, [[1, -1], [1.7, -3], [3, 1], [3.7, 3]], 1), -1.2 - 0.9 * cos(b), 0],
      hips: [0, 0.12 * sin(b, 4), 0.09 * cos(b, 4)], torso: [0.06, -0.22 * sin(b, 2, 0.25), -0.1 * cos(b, 4)], head: [0.07 + 0.09 * cos(b), 0.12 * sin(b, 4), -0.12 * cos(b, 4)],
      rf: s < 2 ? foot(0, 0.65, 1, -5) : foot(3, 3.65, -5, 1), lf: s < 1.8 ? foot(1, 1.65, 5, -1) : foot(2, 2.65, -1, 5),
      rh: arm(k0), lh: arm(-k0), re: BACK, le: BACK,
    };
  } },

  // Points up and across, four beats a side, then rolls its hands.
  { id: 'disco', group: 'dance', short: 'Disco', label: 'Disco', legs: true, bpm: 120, beats: 12, at(b) {
    const up = [-13, 17, 2.5], across = [2.5, 4, 5.5], a = b * TAU;
    const point = (first) => [0, 1, 2, 3].map((i) => [first + i, i % 2 ? across : up]);
    const roll = (o) => [-1.5, 8 + 2 * Math.sin(a + o), 6.3 + 1.7 * Math.cos(a + o)];
    const R = hand(b, 12, [...point(0), [4, ON_HIP], [7, ON_HIP], [8, null], [11, null]].map(([k, v]) => [k, v || roll(0)]), 0.5);
    const L = hand(b, 12, [[0, ON_HIP], [3, ON_HIP], ...point(4), [8, null], [11, null]].map(([k, v]) => [k, v || roll(Math.PI)]), 0.5);
    const k = hit(b, 12, [[0, 1], [1, -1], [2, 1], [3, -1], [5, 1], [6, -1], [7, 1], [8, 0], [11, 0]]), look = hit(b, 12, [[0, 1], [1, 0], [2, 1], [3, 0], [4, 1], [5, 0], [6, 1], [7, 0], [11, 0]]);
    const soft = hit(b, 12, [[0, 1], [7, 1], [8, 0], [11, 0]], 0.6);
    return {
      hip: [1.6 * k, -1.3 - 0.7 * cos(b) - (1 - soft) * 1.2 * (0.5 - 0.5 * cos(b, 2)), 0],
      hips: [0, -0.12 * k, -0.1 * k], torso: [0.05 + 0.16 * (1 - soft), -0.3 * k, 0.12 * k], head: [-0.22 * look + 0.12 * (1 - soft) * cos(b), -0.45 * k, 0.1 * k],
      rf: [-4, 0, 0], lf: [4, 0, 0], rh: R, lh: L, re: [-1, -0.5, -0.4], le: [-1, -0.5, -0.4],
    };
  } },

  // The twist: hips one way, shoulders the other, down to the floor and up again.
  { id: 'twist', group: 'dance', short: 'Twist', label: 'Twist', legs: true, bpm: 152, beats: 16, at(b) {
    const t = sin(b, 2), low = 0.5 - 0.5 * cos(b, 16), arm = (k) => [-6.8 + 2.6 * k, 6.2 + 1.2 * k, 4.6 + 3.6 * k];
    return {
      hip: [0.5 * t, -1.6 - 3.2 * low - 0.3 * cos(b), -1.2 * low], hips: [0, 0.65 * t, 0], torso: [0.1 + 0.16 * low, -0.5 * t, 0.08 * t], head: [0.02, 0.08 * t, -0.08 * t],
      rf: [-3.2, 0, 1.4 * t], lf: [3.2, 0, -1.4 * t], rh: arm(t), lh: arm(-t), re: BACK, le: BACK,
    };
  } },

  // Stiff, one joint at a time: every move stops dead.
  { id: 'robot', group: 'dance', short: 'Robot', label: 'Robot', legs: true, bpm: 104, beats: 16, at(b) {
    const up = [-9.5, 16.5, 0.5], down = [-9.5, 3.5, 0.5], front = [-6.5, 6.5, 6.5], hang = [-6.5, 0.6, 0.8], go = (keys, move = 0.28) => hit(b, 16, keys, move, linear), arm = (keys) => hand(b, 16, keys, 0.28, linear);
    const walk = (late) => (b >= 8 && b < 12 ? 3.2 * Math.min(1, 2.2 * arc(((b - late) % 2 + 2) % 2, 0, 1)) : 0);
    return {
      hip: [go([[0, 0], [8, 0.8], [9, -0.8], [10, 0.8], [11, -0.8], [12, 0]]), -0.5 - go([[0, 0], [6, 1.6], [7, 0], [14, 1.6], [15, 0]]), 0],
      hips: [0, 0, 0],
      torso: [go([[0, 0], [6, 0.4], [7, 0], [14, 0.35], [15, 0]]), go([[0, 0], [4, -0.5], [5, 0.5], [6, 0], [12, 0.5], [13, -0.5], [14, 0]]), 0],
      head: [go([[0, 0], [6.5, 0.35], [7, 0], [14.5, 0.35], [15, 0]]), go([[0, 0], [0.5, -0.6], [1.5, 0.6], [2.5, -0.6], [3.5, 0], [4.5, -0.5], [5.5, 0.5], [6, 0], [12.5, 0.6], [13.5, -0.6], [14, 0]]), go([[0, 0], [8, 0.18], [9, -0.18], [10, 0.18], [11, -0.18], [12, 0]])],
      rf: [-2.4, walk(0), walk(0) * 0.7], lf: [2.4, walk(1), walk(1) * 0.7],
      rh: arm([[0, up], [1, down], [2, up], [3, down], [4, front], [6, hang], [7, front], [8, hang], [9, front], [10, hang], [11, front], [12, up], [13, up], [14, down], [15, down]]),
      lh: arm([[0, down], [1, up], [2, down], [3, up], [4, front], [6, hang], [7, front], [8, front], [9, hang], [10, front], [11, hang], [12, up], [13, up], [14, down], [15, down]]),
      re: OUT, le: OUT,
    };
  } },

  // Down low with folded arms, kicking; then a jump with everything spread.
  { id: 'cossack', group: 'dance', short: 'Cossack', label: 'Cossack kicks', legs: true, bpm: 126, beats: 8, at(b) {
    const kick = (first) => [0, 2, 4].reduce((k, i) => Math.max(k, arc(b, first + i - 0.35, first + i + 0.6), arc(b - 8, first + i - 0.35, first + i + 0.6)), 0);
    const r = kick(0), l = kick(1), leap = arc(b, 6.35, 7.45), low = hit(b, 8, [[0, 1], [5.6, 1], [6.3, 0.75], [6.7, 0], [7.1, 0], [7.6, 0.8]], 0.6), split = smooth(leap);
    const foot = (side, k) => mix(mix([side * 1.7, 0, 0.8], [side * 3, 4.2, 10.5], k), [side * 9, 5.5, 2.5], split), folded = hit(b, 8, [[0, 1], [5.9, 1], [6.7, 0], [7.1, 0], [7.8, 1]], 0.8);
    return {
      hip: [0, -5.2 * low - 0.4, -1.4 * low], torso: [0.12 * low, 0.12 * (l - r), 0], head: [-0.1 * split, 0.14 * (l - r), 0.06 * (r - l)],
      rf: foot(-1, r), lf: foot(1, l), rh: swing([-13.5, 15.5, 1.5], [2.6, 8.4, 5], folded), lh: swing([-13.5, 15.5, 1.5], [2.6, 6.2, 4.6], folded), re: [-1, -0.15, 0.55], le: [-1, -0.15, 0.55],
      air: 1.1 * Math.abs(sin(b, 2, 0.45)) * (b < 5.7 ? 1 : 0) * low + 9 * Math.sin((leap * Math.PI) / 2),
    };
  } },

  // Hands on cheeks, a point to each side, arms swaying, a spin, and a pose.
  { id: 'idol', group: 'dance', short: 'Idol', label: 'Idol dance', legs: true, bpm: 126, beats: 16, at(b) {
    const s = cos(b, 2), go = (keys, move = 0.6) => hit(b, 16, keys, move), arm = (keys) => hand(b, 16, keys, 0.6), sway = go([[0, 1], [4, 0.5], [8, 1.2], [12, 0], [14, 0], [15.4, 0]], 0.7);
    const toYou = [-4, 9.5, 9], side = (k) => [-9 - 2.5 * k, 16.5 - 1.5 * Math.abs(k), 2], pose = go([[0, 0], [14, 1], [15.4, 1]], 0.5), spin = hit(b, 16, [[0, 0], [12.1, 0], [13.9, 1], [15.99, 1]], 1.8);
    const wave = b >= 7 && b <= 12.5;
    return {
      hip: [1.5 * s * sway + 1.4 * pose, -0.9 - 0.6 * cos(b) * (1 - pose) - 0.2 * pose, 0], hips: [0, 0, 0.1 * s * sway - 0.12 * pose],
      torso: [0.03, go([[0, 0], [4, 0.25], [6, -0.25], [8, 0]]), (wave ? -0.16 : -0.06) * s * sway + 0.1 * pose], head: [0.04 - 0.05 * cos(b), go([[0, 0], [4, 0.15], [6, -0.15], [8, 0]]), -0.2 * s * sway + 0.24 * pose],
      rf: [-2.6, go([[0, 0], [12.4, 0], [13, 0.4], [13.6, 0], [15.4, 0]]), 0], lf: mix([2.6, 0, 0], [3.4, 3.8, -5], pose),
      rh: arm([[0, CHEEK], [3.4, CHEEK], [4, toYou], [5.4, toYou], [6, ON_HIP], [7.4, ON_HIP], [8, side(-s)], [11.4, side(-s)], [12, READY], [13.4, READY], [14, [-5.2, 14.5, 6.2]], [15.4, [-5.2, 14.5, 6.2]]]),
      lh: arm([[0, CHEEK], [3.4, CHEEK], [4, ON_HIP], [5.4, ON_HIP], [6, toYou], [7.4, toYou], [8, side(s)], [11.4, side(s)], [12, READY], [13.4, READY], [14, ON_HIP], [15.4, ON_HIP]]),
      re: [-1, -0.35, -0.25], le: [-1, -0.35, -0.25], spin: spin * TAU, air: 1.6 * arc(b, 12.3, 13.7),
    };
  } },
];
