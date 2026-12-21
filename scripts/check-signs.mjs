// node scripts/check-signs.mjs: hand signs turn poses on only when held, and off a moment after.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load .mjs copies of the browser modules.
async function load(name) {
  const copy = new URL(`./.${name}-check-signs.mjs`, import.meta.url);
  fs.copyFileSync(new URL(`../src/${name}.js`, import.meta.url), copy);
  return import(copy).finally(() => fs.rmSync(copy));
}
const { SignWatcher, SIGN_POSES, WAVE_POSE, countTurns } = await load('signs');
const { POSES } = await load('poses');

// Turns: direction changes after a big enough swing; small jitter isn't one.
assert.equal(countTurns([0, 1, 0, 1, 0], 0.5), 3);
assert.equal(countTurns([0, 0.2, 0, 0.2, 0], 0.5), 0);
assert.equal(countTurns([0, 0.3, 0.6, 0.3, 0], 0.5), 1);

// Every sign leads to a pose that exists.
for (const id of [...Object.values(SIGN_POSES), WAVE_POSE]) assert.ok(POSES.some((p) => p.id === id), `no pose ${id}`);

const hand = (sign, score = 0.9, x = 0.5) => ({ sign, score, x, size: 0.1 });
const run = (w, frames, t0, dt = 0.1) => {   // frames: array of hand lists; returns what each run shows
  return frames.map((hands, i) => w.update(hands, t0 + i * dt));
};

// Held: shows on the 3rd run in a row, not before.
let w = new SignWatcher();
assert.deepEqual(run(w, [[hand('Thumb_Up')], [hand('Thumb_Up')], [hand('Thumb_Up')]], 0), [null, null, 'thumbsUp']);
// A one-run miss doesn't drop it; it goes off once the sign has been gone for over 0.6 s.
assert.equal(w.update([hand('None')], 0.3), 'thumbsUp');
assert.equal(w.update([hand('Thumb_Up')], 0.4), 'thumbsUp');
assert.equal(w.update([], 0.9), 'thumbsUp');
assert.equal(w.update([], 1.1), null);
// Another sign held takes over.
w = new SignWatcher();
run(w, [[hand('Thumb_Up')], [hand('Thumb_Up')], [hand('Thumb_Up')]], 0);
assert.deepEqual(run(w, [[hand('Victory')], [hand('Victory')], [hand('Victory')]], 0.3), ['thumbsUp', 'thumbsUp', 'peace']);
// Flicker between signs never shows anything; weak signs don't count.
w = new SignWatcher();
const flicker = Array.from({ length: 12 }, (_, i) => [hand(i % 2 ? 'Thumb_Up' : 'Victory')]);
assert.ok(run(w, flicker, 0).every((s) => s === null), 'flicker');
assert.ok(run(new SignWatcher(), Array(6).fill([hand('ILoveYou', 0.4)]), 0).every((s) => s === null), 'weak sign');
// Two hands: the surer sign wins.
assert.equal(run(new SignWatcher(), Array(3).fill([hand('Thumb_Up', 0.6, 0.3), hand('ILoveYou', 0.95, 0.7)]), 0)[2], 'heart');
// Waving: an open hand (often read as 'None' while it moves) swinging side to side. A still one isn't.
const swing = (i) => [hand(i % 3 ? 'None' : 'Open_Palm', 0.8, 0.5 + 0.06 * Math.sin(i * 1.6))];
assert.equal(run(new SignWatcher(), Array.from({ length: 15 }, (_, i) => swing(i)), 0).at(-1), 'wave');
assert.ok(run(new SignWatcher(), Array(15).fill([hand('Open_Palm')]), 0).every((s) => s === null), 'still hand');
// Webcam or signs switched off: off at once.
w = new SignWatcher();
run(w, Array(3).fill([hand('Thumb_Up')]), 0);
assert.equal(w.update(null, 0.35), null);
console.log('ok: hand signs');
