// node scripts/check-mouth.mjs: the sticker mouth stays on the face and opens, smiles and rounds the right way.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load .mjs copies of the browser modules.
const load = async (name) => {
  const copy = new URL(`./.mouth-check-${name}.mjs`, import.meta.url);
  fs.writeFileSync(copy, fs.readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8').replace(/^import .*tasks-vision';$/m, ''));
  return import(copy).finally(() => fs.rmSync(copy));
};
const [{ lips, blocks, drawSticker, skinColours, LOOKS, STICKER_DEFAULTS }, { jawFlow }, { lipRound, PoseFilter }] = await Promise.all(['mouth', 'audio', 'tracking'].map(load));

const range = [-1, -0.5, 0, 0.5, 1], mid = 24, last = 48;
for (const look of Object.keys(LOOKS)) {
  const s = { ...STICKER_DEFAULTS(), look, pixel: 0, y: 7.2, w: 1.15, open: 0.75 }, at = (i) => lips(s, i);
  // On the skin between and under the eyes, above the chin, whatever you do.
  for (const flow of [0, 0.1, 0.5, 1]) for (const smile of range) for (const round of range) for (const smirk of [-1, 0, 1]) {
    const m = at({ flow, smile, round, smirk }), what = `${look} ${JSON.stringify({ flow, smile, round, smirk })}`;
    m.up.forEach(([x, y], i) => {
      const [lx, ly] = m.low[i];
      assert.ok([x, y, lx, ly].every(Number.isFinite), what);
      assert.ok(ly >= y - 1e-9, `${what}: the edges never cross`);
      assert.ok(x > 3 && x < 5 && y > 6.6 && ly + m.rim < 7.95, `${what}: on the face, got ${x}, ${y}..${ly}`);
    });
  }
  const h = [0, 0.1, 0.3, 0.6, 1].map((flow) => at({ flow }).height);
  assert.equal(h[0], 0, `${look}: shut`);
  h.slice(1).forEach((v, i) => assert.ok(v > h[i], `${look}: opens further with the jaw: ${h}`));
  const corner = (i) => { const m = at(i); return m.up[mid][1] - m.up[0][1]; };   // + = the corners above the middle
  assert.ok(corner({ smile: 1 }) > corner({}) && corner({}) > corner({ smile: -1 }), `${look}: smile lifts the corners, frown drops them`);
  assert.ok(at({ flow: 0.5, round: 1 }).hw < at({ flow: 0.5 }).hw * 0.75 && at({ flow: 0.5, round: -1 }).hw > at({ flow: 0.5 }).hw, `${look}: round is narrow, wide is wide`);
  assert.deepEqual(at({ smirk: 0.25 }), at({}), `${look}: a slightly uneven face stays even`);
  // No jump when it starts to open.
  const a = at({ flow: 0 }), b = at({ flow: 0.01 });
  a.low.forEach(([, y], i) => assert.ok(Math.abs(y - b.low[i][1]) < 0.05, `${look}: opens without a jump`));
  const k = at({ smirk: 1 });
  assert.ok(k.up[last][1] < k.up[0][1] - 0.05, `${look}: smirk lifts the viewer's right corner`);
}
assert.ok(lips({ ...STICKER_DEFAULTS(), look: 'smile' }, {}).up[mid][1] > lips({ ...STICKER_DEFAULTS(), look: 'smile' }, {}).up[0][1], 'rests with a slight smile');

// Made of blocks: the same rules, and every part is a proper rectangle.
for (const look of Object.keys(LOOKS)) for (const pixel of [0.1, 0.2, 0.25, 0.5]) {
  const s = { ...STICKER_DEFAULTS(), look, pixel }, at = (i) => blocks(s, i), name = `${look} in ${pixel} blocks`;
  for (const flow of [0, 0.1, 0.5, 1]) for (const smile of range) for (const round of range) for (const smirk of [-1, 0, 1]) {
    for (const [part, x0, y0, x1, y1] of at({ flow, smile, round, smirk }).rects)
      assert.ok(x1 > x0 && y1 > y0 && x0 > 3 && x1 < 5 && y0 > 6.3 && y1 < 7.95, `${name}, ${part} on the face: ${[x0, y0, x1, y1]} at ${JSON.stringify({ flow, smile, round, smirk })}`);
  }
  const h = [0, 0.1, 0.3, 0.6, 1].map((flow) => at({ flow }).height);
  assert.ok(h[0] === 0 && h.slice(1).every((v, i) => v > h[i]), `${name}: opens further with the jaw: ${h}`);
  // The end blocks: up for a smile, down for a frown, the viewer's right one up for a smirk.
  const end = (i, side) => { const m = at(i).rects.filter(([p]) => p === 'line'); return m.reduce((a, b) => (side * (b[1] - a[1]) > 0 ? b : a))[2]; };
  assert.ok(end({ smile: 1 }, 1) < end({}, 1) && end({}, 1) < end({ smile: -1 }, 1), `${name}: smile and frown`);
  assert.ok(end({ smirk: 1 }, 1) < end({ smirk: 1 }, -1) && end({}, 1) === end({}, -1), `${name}: smirk`);
  assert.ok(at({ flow: 0.5, round: 1 }).hw < at({ flow: 0.5 }).hw, `${name}: round is narrower`);
  // Nothing jumps while it opens, closes or changes shape: each edge moves a little at a time.
  const edges = (i) => { const r = at(i).rects.filter(([p]) => p === 'line' || p === 'inside'); return [Math.min(...r.map((v) => v[2])), Math.max(...r.map((v) => v[4])), Math.min(...r.map((v) => v[1])), Math.max(...r.map((v) => v[3]))]; };
  for (let i = 0; i < 100; i++) for (const more of [{}, { smile: 1 }, { round: 1 }]) {
    const a = edges({ flow: i / 100, ...more }), b = edges({ flow: (i + 1) / 100, ...more });
    a.forEach((v, n) => assert.ok(Math.abs(v - b[n]) < 0.05, `${name}: slides, no jumps at ${i}: ${a} -> ${b}`));
  }
  if (look !== 'cat' && pixel <= 0.25) {
    const has = (i, part) => at(i).rects.some(([p]) => p === part);
    assert.ok(has({ flow: 1 }, 'teeth') && has({ flow: 1 }, 'tongue') && !has({ flow: 0 }, 'teeth') && !has({ flow: 1, round: 1 }, 'teeth'), `${name}: teeth when open, not in an "o"`);
  }
}

// Settings from a file with broken values still draw (it runs every frame).
const calls = [], ctx = new Proxy({}, { get: (t, k) => t[k] ?? ((...a) => { calls.push([k, a]); return { addColorStop: (o, c) => assert.match(c, /^rgb\(\d+,\d+,\d+\)$/) }; }), set: (t, k, v) => { t[k] = v; return true; } });
for (const pixel of [0, 'x']) drawSticker(ctx, { look: 'nope', x: 'a', w: null, thick: undefined, inside: 'bad', pixel }, { flow: 0.7 });
assert.ok(calls.length > 10 && calls.every(([, a]) => a.every((v) => typeof v !== 'number' || Number.isFinite(v))), 'no broken numbers reach the canvas');

// Colours: the skin's own, darker for the mouth and lighter for the teeth, on any skin tone.
const lum = (hex) => [1, 3, 5].reduce((sum, i, n) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][n], 0);
for (const tone of ['#f1dec5', '#c68642', '#8d5524', '#4a2c1a']) {
  const c = skinColours(tone);
  assert.ok(Object.values(c).every((v) => /^#[0-9a-f]{6}$/.test(v)), `${tone}: ${JSON.stringify(c)}`);
  assert.ok(lum(c.inside) < lum(c.tongue) && lum(c.tongue) < lum(tone) && lum(tone) < lum(c.teeth) && lum(c.line) < lum(tone) * 0.75, `${tone}: ${JSON.stringify(c)}`);
}

// Opening: shut at rest, already moving in quiet speech, fully open at "wide-open".
const a = { faceQuiet: 0.27, faceLoud: 0.56 };
assert.equal(jawFlow(0.12, a), 0, 'a relaxed jaw');
assert.equal(jawFlow(0.14, a, 0.12), 0, 'calibrated: a jaw that rests a little open');
assert.ok(jawFlow(0.2, a) > 0.1, 'quiet speech moves it before the talking threshold');
assert.equal(jawFlow(0.56, a), 1);

// Lips: scores measured on test videos.
const round = (o) => lipRound((k) => o[k] || 0);
assert.ok(Math.abs(round({ mouthPucker: 0.95, jawOpen: 0.1 })) < 0.05, 'a relaxed mouth that scores as puckered stays relaxed');
assert.ok(round({ mouthPucker: 0.95, jawOpen: 0.3 }) > 0.7 && round({ mouthFunnel: 0.4, jawOpen: 0.1 }) > 0.7, '"oh"');
assert.ok(round({ mouthStretchLeft: 0.3, mouthStretchRight: 0.3, jawOpen: 0.1 }) < -0.5, '"ee"');
// Your left corner up: on the viewer's right normally, on their left in the mirror.
for (const mirror of [true, false]) {
  const f = new PoseFilter(), tr = { mirror, winks: true, detectBlinks: true, blinkThreshold: 0.5, smoothing: 0.6, maxSpeed: 10, headSensitivity: 1, lean: 1, returnAfter: 0, neutral: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0 } };
  const raw = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, blinkL: 0, blinkR: 0, gazeX: 0, gazeY: 0, browL: 0, browR: 0, smile: 0, round: 0.5, smirk: 0.4 };
  let p;
  for (let i = 0; i < 60; i++) p = f.update(raw, { tracking: tr }, 1 / 60, i * 16, i);
  assert.ok(p.expr.smirk * (mirror ? -1 : 1) > 0.5 && Math.abs(p.expr.round - 0.5) < 0.01, `smirk side, mirror ${mirror}`);
}
console.log('ok: sticker mouth');
