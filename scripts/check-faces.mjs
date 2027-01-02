// node scripts/check-faces.mjs: the expressions guessed from a skin close its eyes and open a mouth under them.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module.
const copy = new URL('./.faces-check.mjs', import.meta.url);
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/faces.js', import.meta.url), 'utf8').replace(/^import .*$/gm, 'var t = (s) => s;'));
const { autoPatches } = await import(copy).finally(() => fs.rmSync(copy));

const COLORS = { '.': [255, 243, 233], h: [70, 45, 30], p: [225, 220, 240], q: [205, 195, 225], W: [255, 255, 255], B: [60, 110, 200], K: [20, 20, 24], m: [130, 60, 50] };
/** A 64×64 skin whose face is these 8 rows. */
function skin(rows) {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => data.set([...COLORS[ch], 255], ((8 + y) * 64 + 8 + x) * 4)));
  return { scale: 1, data: { data, width: 64, height: 64 } };
}
const cells = (patch) => patch.flatMap((c, i) => (c ? [`${i >> 3}${i & 7}`] : []));
const guess = (rows) => { const p = autoPatches(skin(rows), true); return { blink: cells(p.blink), quiet: cells(p.mouthQuiet), loud: cells(p.mouthLoud), p }; };

// The usual face: eyes one pixel high, a mouth drawn under them.
const usual = guess(['hhhhhhhh', 'hhhhhhhh', 'h......h', '........', '.WB..BW.', '........', '..mmmm..', '........']);
assert.deepEqual(usual.blink, ['41', '42', '45', '46']);
assert.deepEqual(usual.quiet, ['62', '63', '64', '65']);

// Tall eyes under lashes, pale hair (as white as the eyes) above them, and no mouth.
const tall = guess(['pqppqpqp', 'qppqqppq', 'qpp..ppq', 'q......q', 'KKK..KKK', 'qWB..BWq', 'qWB..BWq', '........']);
for (const c of ['51', '52', '55', '56', '61', '62', '65', '66']) assert.ok(tall.blink.includes(c), `blink covers eye pixel ${c}`);
assert.ok(!tall.blink.some((c) => '34'.includes(c[1])), 'pale skin between the eyes is not an eye');
assert.ok(!tall.blink.some((c) => +c[0] < 4 || +c[0] > 6), 'blink leaves the hair and chin alone');
assert.equal(tall.p.blink[6 * 8 + 1], '#141418', 'the lashes come down');
assert.equal(tall.p.blink[5 * 8 + 1], '#fff3e9', 'covered with skin, not the hair colour');
assert.deepEqual(tall.quiet, ['73', '74'], 'the mouth goes under the eyes');
assert.deepEqual(tall.loud, ['72', '73', '74', '75'], 'and never between or over them');

// Dark hair right above tall eyes isn't lashes.
assert.ok(!guess(['hhhhhhhh', 'hhhhhhhh', 'hhhhhhhh', 'KKKKKKKK', '.WB..BW.', '.WB..BW.', '........', '........']).blink.some((c) => c[0] === '3'));
console.log('ok: guessed blinks and mouths');
