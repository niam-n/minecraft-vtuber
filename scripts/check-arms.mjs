// node scripts/check-arms.mjs: Body type refits a skin's arms between Steve's 4px and Alex's 3px, every face and pixel.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module.
const copy = new URL('./.arms-check.mjs', import.meta.url);
fs.copyFileSync(new URL('../src/bodytype.js', import.meta.url), copy);
const { fitArms } = await import(copy).finally(() => fs.rmSync(copy));

// Every texel says where it came from: which arm face, and which column / row of it.
const ARMS = [[40, 16, false], [40, 32, false], [32, 48, true], [48, 48, true]];
const faces = (w) => [   // name, x, y, columns, rows
  ['right', 0, 4, 4, 12], ['front', 4, 4, w, 12], ['left', 4 + w, 4, 4, 12], ['back', 8 + w, 4, w, 12], ['top', 4, 0, w, 4], ['bottom', 4 + w, 0, w, 4]];
function paint(w, scale) {
  const size = 64 * scale, data = new Uint8ClampedArray(size * size * 4);
  ARMS.forEach(([u, v], arm) => faces(w).forEach(([, x, y, cols, rows], f) => {
    for (let j = 0; j < rows * scale; j++) for (let i = 0; i < cols * scale; i++) {
      data.set([1 + arm * 6 + f, i, j, 255], (((v + y) * scale + j) * size + (u + x) * scale + i) * 4);
    }
  }));
  return { data: { width: size, height: size, data }, scale, slim: w === 3 };
}

for (const scale of [1, 2]) for (const [from, to] of [[4, 3], [3, 4]]) {
  const skin = paint(from, scale), before = skin.data.data.slice(), fit = fitArms(skin, from === 3, to === 3);
  assert.deepEqual(skin.data.data, before, 'the skin itself is not changed');
  assert.equal(fit.slim, to === 3);
  ARMS.forEach(([u, v, left], arm) => faces(to).forEach(([name, x, y, cols, rows], f) => {
    const keep = to === 4 ? [0, 1, 1, 2] : left ? [0, 2, 3] : [0, 1, 3];
    for (let j = 0; j < rows * scale; j++) for (let i = 0; i < cols * scale; i++) {
      const px = Math.floor(i / scale), sub = i % scale;
      const col = name === 'right' || name === 'left' ? px : name === 'back' ? from - 1 - keep[to - 1 - px] : keep[px];
      const k = (((v + y) * scale + j) * 64 * scale + (u + x) * scale + i) * 4;
      assert.deepEqual([...fit.data.data.subarray(k, k + 4)], [1 + arm * 6 + f, col * scale + sub, j, 255], `${from}px to ${to}px, x${scale}, arm ${arm}, ${name} ${i},${j}`);
    }
  }));
}
const same = paint(4, 1);
assert.equal(fitArms(same, false, false), same, 'nothing to refit');
console.log('ok: body type arms');
