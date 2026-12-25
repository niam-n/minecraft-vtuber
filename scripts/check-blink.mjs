// node scripts/check-blink.mjs: blinks move smoothly, always finish, and the brow slides onto the eye.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const copy = new URL('./.blink-check.mjs', import.meta.url);   // the package is CommonJS for Node
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/blink.js', import.meta.url)));
const { Lid, headFront, lidMove } = await import(copy).finally(() => fs.rmSync(copy));

/** The lid at each frame while the eye is shut for the first `shut` of `frames` frames. */
const run = (shut, frames, fps = 60, time = 0.14) => {
  const lid = new Lid();
  return Array.from({ length: frames }, (_, i) => lid.update(i < shut ? 1 : 0, 1 / fps, time));
};
for (const fps of [30, 60, 144]) for (const shut of [1, 3, 8]) {
  const ks = run(shut, fps, fps), what = `${fps} fps, shut for ${shut} frames`;
  assert.equal(Math.max(...ks), 1, `${what}: shuts all the way`);
  assert.equal(ks.at(-1), 0, `${what}: opens again`);
  const top = ks.indexOf(1);
  ks.forEach((k, i) => i && assert.ok(i <= top ? k >= ks[i - 1] : k <= ks[i - 1], `${what}: one movement down, one up`));
  ks.forEach((k, i) => i && assert.ok(Math.abs(k - ks[i - 1]) <= 1 / fps / (0.14 * 0.7) + 1e-9, `${what}: never jumps`));
}
const ks = run(1, 60);
assert.ok(ks.filter((k, i) => k < 1 && k > 0 && i > ks.indexOf(1)).length > ks.indexOf(1), 'opens slower than it shuts');
assert.deepEqual(run(2, 4, 60, 0), [1, 1, 0, 0], 'softness 0 switches at once');
const held = new Lid();
for (let i = 0; i < 60; i++) held.update(1, 1 / 60, 0.14);
assert.equal(held.k, 1, 'stays shut while the eye is');
for (let i = 0; i < 60; i++) held.update(0.4, 1 / 60, 0.14);
assert.ok(Math.abs(held.k - 0.4) < 1e-9, 'designed eyes can rest half closed');

// A skin file with a brow (row 4), lid (row 5) and eye (row 6) on the viewer's left; closing drops the brow onto the eye.
const SKIN = [230, 200, 170], BROW = [20, 15, 10], WHITE = [240, 240, 240];
const skin = (scale, cells, outer = false) => {
  const w = 64 * scale, data = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < 8 * scale; y++) for (let x = 0; x < 8 * scale; x++) {
    const c = cells[`${Math.floor(x / scale)},${Math.floor(y / scale)}`] || (outer ? null : SKIN);
    if (c) data.set([...c, 255], ((8 * scale + y) * w + (outer ? 40 : 8) * scale + x) * 4);
  }
  return { data, width: w, height: w };
};
for (const scale of [1, 2]) {
  const open = headFront(skin(scale, { '1,4': BROW, '2,4': BROW, '1,5': WHITE, '2,5': WHITE, '1,6': WHITE, '2,6': BROW }), scale, false);
  const shut = headFront(skin(scale, { '1,6': BROW, '2,6': BROW }), scale, false);
  const m = lidMove(open, shut, 0);
  assert.deepEqual([m.top, m.rows, m.travel, m.slide], [4 * scale, 3 * scale, 2 * scale, true], `scale ${scale}: the brow slides two pixels down`);
  assert.deepEqual([m.cols[0], m.cols.length], [scale, 2 * scale], 'only that eye moves');
  assert.equal(lidMove(open, shut, 1), null, 'the other eye has nothing to move');
}
const same = headFront(skin(1, {}), 1, false);
assert.equal(lidMove(same, same, 0), null);
const mask = headFront(skin(1, Object.fromEntries([1, 2, 3, 4, 5, 6].map((r) => [`1,${r}`, BROW]))), 1, false);
assert.equal(lidMove(same, mask, 0).slide, false, 'a big painted change is uncovered, not slid');
const hat = headFront(skin(1, { '1,4': BROW }, true), 1, true);
assert.equal(hat.px[(4 * 8 + 1) * 4 + 3], 255, 'reads the hat layer');
assert.equal(hat.px[3], 0, 'and its see-through parts');
console.log('ok: soft blinks');
