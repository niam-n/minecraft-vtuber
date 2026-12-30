// node scripts/check-skinface.mjs: an edited face stays with its skin, and a new skin starts with its own.
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The package is CommonJS for Node: load the browser modules as ES modules.
register('data:text/javascript,' + encodeURIComponent(`export async function load(url, ctx, next) {
  return next(url, url.includes('/src/') ? { ...ctx, format: 'module' } : ctx); }`));
const { changeFaceSkin, isDefaultRig } = await import('../src/facerig.js');
const { DEFAULTS } = await import('../src/settings.js');

const face = DEFAULTS().face, rig = face.rig;
face.patches = { designed: ['#ffffff'], blink: [null] };   // eyes painted out
rig.useEyes = true; rig.sides.R.pupil.w = 1.5;
const mine = structuredClone({ ...face, skins: undefined });
assert.equal(changeFaceSkin(face, 'a', 'b', false), false);
assert.equal(face.patches, null, 'a new skin gets a face guessed from it');
assert.ok(!rig.useEyes && isDefaultRig(rig), 'no eyes from the other skin');
assert.equal(face.rig, rig, 'still the object the settings panel uses');
face.patches = { blink: ['#000000'] };   // guessed, not edited
assert.equal(changeFaceSkin(face, 'b', 'a', false), true);
assert.deepEqual({ ...face, skins: undefined }, mine, 'the first skin gets its whole face back');
assert.deepEqual(Object.keys(face.skins), ['a'], 'a guessed face is not remembered');
rig.sides.R.pupil.w = 2;
assert.equal(face.skins.a.rig.sides.R.pupil.w, 1.5, 'the remembered face is a copy');
assert.equal(changeFaceSkin(face, 'a', 'a', false), true);
assert.equal(rig.sides.R.pupil.w, 2, 'loading the same skin again keeps the newest edits');
changeFaceSkin(face, 'a', 'default', true);
assert.ok(rig.useEyes && rig.useMouth, 'the default design is on for the default skin');
for (let i = 0; i < 20; i++) { rig.useEyes = true; changeFaceSkin(face, `s${i}`, `s${i + 1}`, false); }
assert.equal(Object.keys(face.skins).length, 12);
assert.ok(face.skins.s19 && !face.skins.a, 'the oldest are forgotten first');
console.log('ok: faces stay with their skin');
