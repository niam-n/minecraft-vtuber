// node scripts/check-hair.mjs: the hair trails the head, swings further when softer, always settles, never stretches and never
// goes into the head; and only the front half of it moves.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const copy = new URL('./.hair-check.mjs', import.meta.url);   // the package is CommonJS for Node
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/hair.js', import.meta.url)));
const { HairSwing, HAIR_ROWS, HAIR_SIDES } = await import(copy).finally(() => fs.rmSync(copy));

/** How far each row has moved, in pixels, the way the axis moves it: 0 nod (forward / back, seen on a side of the head), 1 turn, 2 tilt (sideways, seen on the front). */
const moved = (sides, axis) => (axis ? sides[0].map((p) => p.x) : sides[1].map((p) => -p.z));
/** The longest and shortest a pixel of hair gets, on every side of the head. */
const stretch = (sides) => {
  const d = sides.flatMap((rows) => rows.map((p, r) => { const o = rows[r - 1] || { x: 0, y: 0, z: 0 }; return Math.hypot(p.x - o.x, p.y - o.y - 1, p.z - o.z); }));
  return [Math.min(...d), Math.max(...d)];
};

/** Turn the head 35° in 0.35 s, then hold it: how far every row has moved, per frame. */
const turn = (softness, { fps = 60, axis = 1, amount = 3, seconds = 8 } = {}) => {
  const h = new HairSwing();
  return Array.from({ length: seconds * fps }, (_, i) => {
    const u = Math.min(1, i / fps / 0.35), target = [0, 0, 0];
    target[axis] = 0.61 * u * u * (3 - 2 * u);
    return moved(h.update(target, i / fps, amount, softness), axis);
  });
};
const tip = (frames) => frames.map((r) => r[HAIR_ROWS - 1]), peak = (v) => Math.max(...v.map(Math.abs));
const settled = (v) => v.findLastIndex((x) => Math.abs(x) > 0.15) / 60;   // seconds until it stays within 0.15 px

for (const axis of [0, 1, 2]) {
  const v = tip(turn(0.7, { axis })), s = [0.35, 0.7, 1].map((x) => peak(tip(turn(x, { axis }))));
  if (process.argv.includes('-v')) console.log(`axis ${axis}: tips move ${Math.min(...v).toFixed(1)} .. ${Math.max(...v).toFixed(1)} px, settle in ${settled(v).toFixed(1)} s; softness 0.35 / 0.7 / 1: ${s.map((x) => x.toFixed(1))} px`);
  assert.ok(Math.min(...v.slice(0, 30)) < -1, `axis ${axis}: trails behind the turn`);
  assert.ok(Math.max(...v) > 0.3, `axis ${axis}: swings past when the head stops`);
  assert.ok(Math.abs(v.at(-1)) < 0.05, `axis ${axis}: settles`);
}
const soft = [0, 0.35, 0.7, 1].map((s) => tip(turn(s)));
for (let i = 1; i < soft.length; i++) {
  assert.ok(peak(soft[i]) > peak(soft[i - 1]) && settled(soft[i]) > settled(soft[i - 1]), 'softer: further and longer');
}
assert.ok(settled(soft[2]) < 3, `the default settles soon enough: ${settled(soft[2])}s`);

// Runs down the hair: the tips peak after the roots, and move the most.
const rows = turn(0.7), when = (r) => { const v = rows.map((f) => -f[r]); return v.indexOf(Math.max(...v)); };
assert.ok(when(HAIR_ROWS - 1) > when(0), 'the tips follow the roots');
assert.ok(peak(rows.map((f) => f[0])) < peak(rows.map((f) => f[HAIR_ROWS - 1])) / 5, 'the top row stays put');

// It waves, it doesn't stretch: shaken wildly, and in a somersault, every pixel of hair stays about a pixel long.
const wild = new HairSwing(), flip = new HairSwing();
let lo = 1, hi = 1;
for (let i = 0; i < 2000; i++) {
  for (const l of [stretch(wild.update([Math.sin(i), Math.sin(i / 7) * 2, Math.sign(Math.sin(i / 11))], i / 60, 3, 1)), stretch(flip.update([Math.min(i / 60, 1) * 2 * Math.PI, 0, 0], i / 60, 3, 0.7))]) { lo = Math.min(lo, l[0]); hi = Math.max(hi, l[1]); }
}
if (process.argv.includes('-v')) console.log(`a pixel of hair stays ${lo.toFixed(2)} .. ${hi.toFixed(2)} px long`);
assert.ok(lo > 0.999 && hi < 1.001, `stretches: ${lo.toFixed(2)} .. ${hi.toFixed(2)}`);

for (const s of [0, 0.7, 1]) assert.ok(Math.abs(peak(tip(turn(s, { fps: 30 }))) - peak(tip(turn(s, { fps: 144 })))) < 0.3, `softness ${s}: same at 30 and 144 fps`);
assert.equal(peak(tip(turn(1, { amount: 0 }))), 0);
// After a pause (hidden tab) it starts from rest instead of whipping round.
const back = new HairSwing(), rest = (sides) => sides.flat().every((p) => Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) < 1e-9);
back.update([0, 0, 0], 0, 3, 1);
assert.ok(rest(back.update([0, 1, 0], 5, 3, 1)), 'rests after a pause');

// On the model: a pixel moves as a whole, the back half and the head itself stay, and no hair ever goes into the head.
// Loaded as in check-transparent.mjs: the model's imports of the app's other modules need a browser, and none is used here.
const model = new URL('./.hair-model-check.mjs', import.meta.url), known = { HAIR_ROWS, HAIR_SIDES };
fs.writeFileSync(model, fs.readFileSync(new URL('../src/model.js', import.meta.url), 'utf8')
  .replace(/^import \{ ([^}]+) \} from '\.\/[\w]+\.m?js';$/gm, (_, names) => `const ${names.split(',').map((n) => `${n.trim()} = ${known[n.trim()] ?? null}`).join(', ')};`)
  + '\nexport { buildPart, addHairSkin };\n');
const { buildPart, addHairSkin } = await import(model).finally(() => fs.rmSync(model));
const HEAD = { size: [8, 8, 8], uv: [0, 0], outer: [32, 0], min: [-4, 0, -4], inflate: 0.5 };
for (const scale of [1, 2]) for (const [outerStyle, perPixel] of [['voxel', 24], ['flat', 4]]) {   // vertices per pixel of the outer layer
  const size = 64 * scale, skin = { scale, data: { width: size, height: size, data: new Uint8ClampedArray(size * size * 4).fill(255) } };
  const geo = buildPart(HEAD, skin, { showOuter: true, outerStyle, outerThickness: 0.75 }), start = geo.userData.outerStart, what = `${outerStyle}, skin scale ${scale}`;
  addHairSkin(geo);
  const { position: pos, skinIndex, skinWeight, rank } = geo.attributes, count = [0, 0, 0], hair = [];
  for (let i = 0; i < start; i++) assert.ok(skinIndex.getX(i) === 0 && skinWeight.getX(i) === 1 && rank.getX(i) === 0, `${what}: the head itself stays`);
  for (let i = start; i < pos.count; i += perPixel) {
    const all = Array.from({ length: perPixel }, (_, k) => i + k), mid = (get) => all.reduce((sum, k) => sum + pos[get](k), 0) / perPixel;
    const x = mid('getX'), y = mid('getY') - 4, z = mid('getZ'), out = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    const side = z < 0 || out === Math.abs(y) ? -1 : out === z ? 0 : x > 0 ? 1 : 2;
    if (side >= 0) count[side]++;
    for (const k of all) {
      const bones = [[skinIndex.getX(k), skinWeight.getX(k)], [skinIndex.getY(k), skinWeight.getY(k)]].filter(([, w]) => w > 0);
      assert.ok(Math.abs(bones.reduce((sum, [, w]) => sum + w, 0) - 1) < 1e-6, `${what}: weights add up to 1`);
      for (const [b] of bones) assert.ok(b === 0 || Math.floor((b - 1) / HAIR_ROWS) === side, `${what}: a pixel at x ${x.toFixed(2)}, z ${z.toFixed(2)} is on one side as a whole`);
      if (side >= 0 && pos.getY(k) < 1e-6) assert.ok(bones.every(([b]) => b === (side + 1) * HAIR_ROWS), `${what}: the tips hang from the last row`);
      assert.equal(rank.getX(k), z < 0 ? 1 : 0, `${what}: the front half shows where the two overlap`);
      if (side >= 0) hair.push([pos.getX(k), pos.getY(k), pos.getZ(k), bones]);
    }
  }
  const n = 8 * scale;
  assert.deepEqual(count, [n * n, (n * n) / 2, (n * n) / 2], `${what}: the whole front and half of each side`);
  const shaken = new HairSwing();
  let deepest = 0, furthest = 0;
  for (let i = 0; i < 300; i++) {
    const at = [null, ...shaken.update([Math.sin(i / 9), Math.sin(i / 7) * 2, Math.sin(i / 11)], i / 60, 3, 1).flat()];
    for (const [x, y, z, bones] of hair) {
      const p = [x, y, z];
      for (const [b, w] of bones) if (b) { p[0] += w * at[b].x; p[1] += w * at[b].y; p[2] += w * at[b].z; }
      deepest = Math.max(deepest, Math.min(4 - Math.abs(p[0]), 4 - Math.abs(p[2]), p[1], 8 - p[1]));
      furthest = Math.max(furthest, Math.hypot(p[0] - x, p[2] - z));
    }
  }
  if (process.argv.includes('-v')) console.log(`${what}: shaken, hair moves up to ${furthest.toFixed(1)} px and goes ${deepest.toFixed(6)} px into the head`);
  assert.ok(furthest > 1 && deepest < 1e-5, `${what}: hair goes ${deepest.toFixed(2)} px into the head`);
}
console.log('ok: hair swing');
