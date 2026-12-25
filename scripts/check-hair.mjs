// node scripts/check-hair.mjs: the hair trails the head, swings further when softer, always settles, and never stretches.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const copy = new URL('./.hair-check.mjs', import.meta.url);   // the package is CommonJS for Node
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/hair.js', import.meta.url)));
const { HairSwing, HAIR_ROWS } = await import(copy).finally(() => fs.rmSync(copy));

/** Where a strand that starts at (x, z) on the top of the head runs: a point per row. Rows are nested, like the model's bones. */
const strand = (links, x, z) => {
  const out = [[x, 0, z]];
  let ox = 0, oy = 0, oz = 0, a = 0;
  for (const l of links) {
    ox += l.x * Math.cos(a) + l.z * Math.sin(a); oz += -l.x * Math.sin(a) + l.z * Math.cos(a); oy += l.y; a += l.turn;
    out.push([ox + x * Math.cos(a) + z * Math.sin(a), oy, oz - x * Math.sin(a) + z * Math.cos(a)]);
  }
  return out;
};
/** How far each row has moved, in pixels, the way the axis moves it: 0 nod (forward / back), 1 turn, 2 tilt (sideways). */
const moved = (links, axis) => (axis === 1 ? strand(links, 0, 4.5).map((p) => p[0]) : strand(links, 0, 0).map((p) => (axis ? p[0] : -p[2]))).slice(1);
/** The longest and shortest a pixel of hair gets, over strands all around the head. */
const stretch = (links) => {
  let lo = 1, hi = 1;
  for (const [x, z] of [[0, 4.5], [4.5, 4.5], [4.5, 0], [4.5, -4.5], [0, -4.5], [-4.5, -4.5], [-4.5, 0], [-4.5, 4.5]]) {
    const s = strand(links, x, z);
    for (let i = 1; i < s.length; i++) { const d = Math.hypot(...s[i].map((v, k) => v - s[i - 1][k])); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  }
  return [lo, hi];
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
assert.ok(lo > 0.88 && hi < 1.12, `stretches: ${lo.toFixed(2)} .. ${hi.toFixed(2)}`);

for (const s of [0, 0.7, 1]) assert.ok(Math.abs(peak(tip(turn(s, { fps: 30 }))) - peak(tip(turn(s, { fps: 144 })))) < 0.3, `softness ${s}: same at 30 and 144 fps`);
assert.equal(peak(tip(turn(1, { amount: 0 }))), 0);
// After a pause (hidden tab) it starts from rest instead of whipping round.
const back = new HairSwing(), rest = (links) => links.every((l) => Math.abs(l.x) + Math.abs(l.z) + Math.abs(l.turn) + Math.abs(l.y + 1) < 1e-9);
back.update([0, 0, 0], 0, 3, 1);
assert.ok(rest(back.update([0, 1, 0], 5, 3, 1)), 'rests after a pause');
console.log('ok: hair swing');
