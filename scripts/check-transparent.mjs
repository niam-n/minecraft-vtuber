// node scripts/check-transparent.mjs: transparent base-layer pixels leave holes (and only when the setting is on),
// and semi-transparent outer-layer pixels are see-through.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module. buildPart only needs
// three.js, so the copy's imports of the app's other modules (which need a browser) are stubbed out.
const copy = new URL('./.transparent-check.mjs', import.meta.url);
const src = fs.readFileSync(new URL('../src/model.js', import.meta.url), 'utf8')
  .replace(/^import \{ ([^}]+) \} from '\.\/[\w]+\.js';$/gm, (_, names) => `const ${names.split(',').map((n) => `${n.trim()} = null`).join(', ')};`);
fs.writeFileSync(copy, src + '\nexport { buildPart };\n');
const { buildPart } = await import(copy).finally(() => fs.rmSync(copy));

// An opaque 64×64 skin; the head's front face is the 8×8 block at (8, 8).
const skin = () => ({ scale: 1, data: { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4).fill(255) } });
const clear = (s, x, y) => { s.data.data[(y * 64 + x) * 4 + 3] = 0; };
const HEAD = { size: [8, 8, 8], uv: [0, 0], outer: [32, 0], min: [-4, 0, -4], inflate: 0.5 };
const faces = (s, opts) => buildPart(HEAD, s, { showOuter: false, ...opts }).index.count / 6;

const all = 6 * 64;
assert.equal(faces(skin(), { transparent: true }), all, 'opaque head: every face');
const holey = skin(); clear(holey, 8, 8);
assert.equal(faces(holey, { transparent: false }), all, 'setting off: drawn as before');
assert.equal(faces(holey, { transparent: true }), all - 1, 'one hole: that face gone, nothing added');
const gone = skin();
for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) clear(gone, x, y);
assert.equal(faces(gone, { transparent: true }), 0, 'all transparent: nothing');

// Outer layer: the head's front is the 8×8 block at (40, 8). Two see-through pixels side by side, one solid.
for (const [outerStyle, solid, see] of [['voxel', 6, 2 * 4], ['flat', 1, 2]]) {   // voxels: no wall between the two, none on the skin
  const s = skin(), a = (x, v) => { s.data.data[(8 * 64 + x) * 4 + 3] = v; };
  for (let y = 0; y < 16; y++) for (let x = 32; x < 64; x++) clear(s, x, y);
  a(40, 72); a(41, 150); a(44, 255);
  const g = buildPart(HEAD, s, { showOuter: true, outerStyle, outerThickness: 0.5, transparent: true });
  assert.deepEqual(g.groups.map((r) => [r.count / 6, r.materialIndex]), [[all + solid, 0], [see, 1]], `${outerStyle}: solid and see-through faces`);
  const alphas = new Set([...g.index.array.slice(g.groups[1].start)].map((i) => Math.round(g.attributes.color.getW(i) * 255)));
  assert.deepEqual([...alphas].sort((x, y) => x - y), [72, 150], `${outerStyle}: opacity kept`);
}
console.log('ok: transparent skin pixels');
