// node scripts/check-office.mjs: the detective's office fits its picture, leaves room for the model, and opens to the camera.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load .mjs copies of the browser modules. No picture is loaded here.
const at = (name) => new URL(name, import.meta.url), read = (name) => fs.readFileSync(at(`../src/${name}`), 'utf8');
const copies = [at('./.office-data-check.mjs'), at('./.office-check.mjs')];
fs.writeFileSync(copies[0], read('office-data.js'));
fs.writeFileSync(copies[1], read('office.js').replace("'./office-data.js'", "'./.office-data-check.mjs'").replace(/new THREE\.TextureLoader\(\)\.load\(.*\);$/m, '{};'));
const [{ GROUPS, QUADS, SHEET, SIDES }, { Office }] = await Promise.all(copies.map((c) => import(c))).finally(() => copies.forEach((c) => fs.rmSync(c)));

const png = fs.readFileSync(at('../src/office.png'));
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], SHEET, 'office.png is not the picture office-data.js was made with');
assert.equal(QUADS.length % 9, 0);

const [W, H] = SHEET, used = new Uint8Array(W * H);
for (let k = 0; k < QUADS.length; k += 9) {
  const [group, side, x, y, z, w, h, u, v] = QUADS.slice(k, k + 9), what = `surface ${k / 9}`;
  assert.ok(GROUPS[group] && SIDES[side], what);
  assert.ok(w > 0 && h > 0 && u > 0 && v > 0 && u + w < W && v + h < H, `${what} is outside the picture`);
  for (let j = v; j < v + h; j++) for (let i = u; i < u + w; i++) assert.equal(used[j * W + i]++, 0, `${what} shares its place in the picture`);
  // The model turns, jumps and raises its arms here.
  const [, right, up] = SIDES[side], ends = [0, 1, 2].map((a) => [[x, y, z][a], [x, y, z][a] + right[a] * w + up[a] * h].sort((p, q) => p - q));
  const inside = ends[0][0] < 18 && ends[0][1] > -18 && ends[2][0] < 18 && ends[2][1] > -18 && ends[1][1] > 0;
  assert.ok(!inside, `${what} is where the model stands`);
}

const office = new Office(), seen = (x, y, z) => { office.openTo({ position: { x, y, z } }); return office.groups.filter((m) => m.visible).map((m) => m.name).join(' '); };
assert.equal(seen(-38, 28, 71), 'floor back right left');
assert.equal(seen(0, 28, -90), 'floor right left front');
assert.equal(seen(-100, 28, 0), 'floor back right front');
assert.equal(seen(100, 28, 100), 'floor back left');
assert.equal(seen(0, 28, 40), 'floor back right left front');
console.log(`office: ${QUADS.length / 9} surfaces fit, the model has room, the walls open to the camera`);
