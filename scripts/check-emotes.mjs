// node scripts/check-emotes.mjs: built-in emote pictures are whole, emotes appear and go away on time, and stack (or not).
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module.
const copy = new URL('./.emotes-check.mjs', import.meta.url);
fs.copyFileSync(new URL('../src/emotes.js', import.meta.url), copy);
const { DEFAULT_EMOTES, ANIMS, emoteFrame, spawn, slotShift, defaultEmote, newEmote, sizeOf, center, centerShift } = await import(copy).finally(() => fs.rmSync(copy));

const { keys, list } = DEFAULT_EMOTES();
for (const e of list) {
  if (e.img) assert.match(e.img, /^data:image\/png;base64,[A-Za-z0-9+/]{100,}=*$/, `${e.id}: picture`);   // a PNG (decoding needs a browser)
  else {
    assert.equal(e.pixels.length, e.n * e.n, `${e.id}: ${e.pixels.length} pixels`);
    assert.ok(e.pixels.every((p) => p === null || /^#[0-9a-f]{6}$/.test(p)), `${e.id}: a letter without a colour`);
    assert.ok(e.pixels.filter(Boolean).length > 10, `${e.id}: empty picture`);
  }
  assert.deepEqual(center(e), [e.cx ?? e.n / 2, e.cy ?? e.n / 2], `${e.id}: centre`);
  assert.ok(Object.values(ANIMS).includes(e.anim), `${e.id}: animation`);
  assert.ok(keys[e.id] && !'hc'.includes(keys[e.id]), `${e.id}: key`);
}
assert.equal(new Set(Object.values(keys)).size, list.length, 'every emote has its own key');

for (const anim of Object.values(ANIMS)) {
  assert.equal(emoteFrame(anim, -0.01, 2), null, `${anim}: not before it starts`);
  assert.equal(emoteFrame(anim, 2, 2), null, `${anim}: gone at the end`);
  const mid = emoteFrame(anim, 1, 2);
  assert.ok(Math.abs(mid.scale - 1) < 1e-9 && mid.alpha === 1, `${anim}: fully shown halfway`);
  const start = emoteFrame(anim, 0, 2), end = emoteFrame(anim, 1.999, 2);
  assert.ok(start.scale * start.alpha < 0.01 || start.dy > 0, `${anim}: comes in`);
  assert.ok(end.scale * end.alpha < 0.01, `${anim}: goes out`);
}
assert.ok(emoteFrame('pop', 0.2, 2).scale > 1, 'pop overshoots');
assert.ok(emoteFrame('float', 1.5, 2).dy > emoteFrame('float', 0.5, 2).dy, 'float rises');
assert.ok(emoteFrame('sink', 1.5, 2).dy < emoteFrame('sink', 0.5, 2).dy, 'float down drops');
assert.equal(emoteFrame('pop', 1, 0), null, 'zero duration: never shows');

// Without Stack an emote replaces what's showing; with Stack it joins, in the first free slot.
const solo = { id: 'a', stack: false }, many = { id: 'b', stack: true };
let a = spawn([], solo, 0);
a = spawn(a, solo, 1);
assert.deepEqual(a.map((e) => [e.def.id, e.start, e.slot]), [['a', 1, 0]]);
a = spawn(spawn(a, many, 2), many, 3);
assert.deepEqual(a.map((e) => e.slot), [0, 1, 2]);
a = spawn(a.filter((e) => e.slot !== 1), many, 4);
assert.deepEqual(a.map((e) => e.slot), [0, 2, 1], 'a freed slot is reused');
for (let i = 0; i < 10; i++) a = spawn(a, many, 5 + i);
assert.equal(a.length, 6, 'at most 6 at once');
assert.equal(spawn(a, solo, 20).length, 1);
const other = { id: 'c', stack: true, x: 6 };
assert.equal(spawn(spawn([], many, 0), other, 1)[1].slot, 0, 'an emote elsewhere has its own slots');
assert.deepEqual(slotShift(0), [0, 0], 'the first one sits on the spot');
for (let i = 1; i < 6; i++) for (let j = 0; j < i; j++) {
  const [a1, b1] = slotShift(i), [a2, b2] = slotShift(j);
  assert.ok(Math.hypot(a1 - a2, b1 - b2) > 0.5, `slots ${i} and ${j} mostly apart`);
}
// Reset: a built-in comes back as it shipped (a fresh copy every time); your own emotes have nothing to reset to.
const angry = defaultEmote('anger');
assert.deepEqual(angry, DEFAULT_EMOTES().list.find((e) => e.id === 'anger'));
angry.pixels.fill(null);
assert.notDeepEqual(defaultEmote('anger').pixels, angry.pixels);
assert.equal(defaultEmote('e123abc'), null);
// Size and centre: settings files can hold anything, so both are kept in range; the centre defaults to the middle.
assert.equal(sizeOf({ n: 512 }), 512); assert.equal(sizeOf({ n: 4096 }), 512); assert.equal(sizeOf({ n: 'x' }), 1);
assert.deepEqual(center(newEmote('a', 'A', 64)), [32, 32]);
assert.deepEqual(centerShift(newEmote('a', 'A', 64)), [0, 0]);                    // middle: no shift
assert.deepEqual(centerShift({ n: 16, cx: 0, cy: 0 }), [0.5, -0.5]);               // top-left pixel on the spot: picture moves right and down
assert.deepEqual(centerShift({ n: 16, cx: 16, cy: 16 }), [-0.5, 0.5]);
assert.deepEqual(center({ n: 16, cx: -3, cy: 99 }), [8, 8]);                      // out of range: the middle
console.log(`ok: ${list.length} emotes`);
