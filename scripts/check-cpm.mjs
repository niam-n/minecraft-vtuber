// node scripts/check-cpm.mjs [file.cpmproject ...]: CPM projects are read right, and broken or hostile ones are refused.
// The project tested here is made below, so no one's model is copied into this repo. Give files to try real ones too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

// The package is CommonJS for Node, so load a .mjs copy of the browser module (messages stay in English).
const copy = new URL('./.cpm-check.mjs', import.meta.url);
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/cpmfile.js', import.meta.url), 'utf8')
  .replace(/^import .* from '\.\/i18n\.js';$/m, 'const t = (s, v = {}) => s.replace(/\\{(\\w+)\\}/g, (_, k) => v[k]);'));
const { readCpmProject, cpmFromBytes, cpmFromDataURL } = await import(copy).finally(() => fs.rmSync(copy));

/** A zip of { name: string | Buffer }. */
function zip(files) {
  const locals = [], central = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const raw = Buffer.from(body), data = zlib.deflateRawSync(raw), n = Buffer.from(name);
    const head = Buffer.alloc(30), dir = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    locals.push(head, n, data); central.push(dir, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...locals, dir, end]));
}
const refused = (p, why) => assert.rejects(p, (e) => { assert.match(e.message, why); return true; });

// Two ids that are the same number once JavaScript rounds them.
const EYE = '7343766349376241049', LID = '7343766349376241050';
const config = `{ "skinType": "slim", "skinSize": { "x": 128, "y": 128 }, "elements": [
  { "id": "head", "show": false, "pos": { "x": 0, "y": 1, "z": 0 }, "children": [
    { "name": "Eye", "storeID": ${EYE}, "texture": true, "textureSize": 2, "u": 3, "v": 4, "size": { "x": 1, "y": 2, "z": 0 }, "hidden": false, "color": "ff0000" },
    { "name": "Lid", "storeID": ${LID}, "size": { "x": 1e99, "y": -5, "z": null }, "hidden": true, "children": [{ "name": "Lash", "storeID": 5 }] } ] },
  { "id": "armor_helmet", "customPart": true, "show": false, "children": [] } ] }`;
const frame = (id) => `{ "components": [{ "storeID": ${id}, "show": true, "rotation": { "x": 350 }, "color": "0" }] }`;
const anim = (name, more = '') => `{ "name": "${name}", "duration": 500, "additive": true, "frames": [${frame(LID)}]${more} }`;
const files = {
  'config.json': config,
  'animations/v_global_Blink_1.json': anim('Blink'), 'animations/v_standing__2.json': anim('Idle'), 'animations/v_swimming__3.json': anim('Swim'),
  'animations/v_speaking__4.json': anim('Talk'), 'animations/v_head_rotation_yaw__5.json': anim('Yaw'), 'animations/g_standing_Wave_6.json': anim('Wave#2', ', "loop": true'),
  'animations/c_Sit_7.json': anim('Sit'), 'animations/g_Hat_8.json': anim('$layer$Hat'), 'animations/g_x_9.json': anim('$value$Glow'), 'animations/g_broken.json': '{',
};
const p = await readCpmProject(zip(files));
assert.equal(p.slim, true);
assert.deepEqual(p.grid, [128, 128]);
assert.equal(p.roots.length, 6, 'limbs the file leaves out are there too; armour is not');
assert.deepEqual(p.roots.map((r) => r.id), ['0', '1', '2', '3', '4', '5'], 'body parts go by their number in animations');
const [head] = p.roots;
assert.deepEqual([head.part, head.show, head.pos], ['head', false, [0, 1, 0]]);
assert.deepEqual(head.children.map((e) => e.id), [EYE, LID], '64-bit ids stay apart');
assert.deepEqual([head.children[0].texSize, head.children[1].texSize], [2, 0]);
assert.ok(head.children[1].size.every((v) => v >= 0 && v <= 4096), 'sizes are bounded');
assert.equal(head.children[1].children[0].name, 'Lash');
assert.deepEqual(p.animations.map((a) => a.id).sort(), ['gesture:Wave', 'idle:Blink', 'idle:Idle', 'layer:Hat', 'pose:Sit', 'speaking:Talk', 'value:Glow', 'yaw:Yaw'], 'only what can play here');
assert.ok(p.animations.every((a) => a.frames[0].has(LID)));

const kept = await cpmFromBytes(zip(files), 'x');
assert.deepEqual((await cpmFromDataURL(kept.dataURL)).project.roots, kept.project.roots, 'saved and loaded again');

await refused(readCpmProject(new Uint8Array(100)), /not a zip/);
await refused(readCpmProject(zip({ 'a.txt': 'hi' })), /config\.json is missing/);
await refused(readCpmProject(zip({ 'config.json': '{' })), /config\.json is damaged/);
await refused(readCpmProject(zip({ 'config.json': '{"elements":[]}' })), /no body parts/);
await refused(readCpmProject(zip({ 'config.json': config, 'skin.png': 'not a png' })), /texture/);
await refused(readCpmProject(zip({ 'config.json': Buffer.alloc(30e6, ' ') })), /too much data/);
const cut = zip(files); cut[cut.length - 6] ^= 0x7f;
await refused(readCpmProject(cut), /damaged/);
let deep = '{}'; for (let i = 0; i < 100; i++) deep = `{"children":[${deep}]}`;
await refused(readCpmProject(zip({ 'config.json': `{"elements":[{"id":"head","children":[${deep}]}]}` })), /too many parts/);
await refused(cpmFromDataURL('https://example.com/x'), /not a zip/);

// ---- Animations (cpmanim.js)
const copy2 = new URL('./.cpmanim-check.mjs', import.meta.url);
fs.copyFileSync(new URL('../src/cpmanim.js', import.meta.url), copy2);
const { curve, CpmAnimator } = await import(copy2).finally(() => fs.rmSync(copy2));
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: got ${a}, want ${b}`);
for (const type of ['poly_loop', 'poly_single', 'linear_loop', 'trig_loop', 'no_interpolate']) {
  const f = curve([1, 5, 2, 8], type, false, 0);
  [1, 5, 2, 8].forEach((v, i) => near(f(i), v, `${type} goes through frame ${i}`));
}
near(curve([1, 5], 'linear_loop', false, 0)(1.5), 3, 'a loop runs back into its start');
near(curve([1, 5], 'linear_single', false, 0)(1.999999999), 5, 'a single run ends on its last frame');
near(((curve([350, 10].map((v) => v * Math.PI / 180), 'linear_loop', true, 0)(0.5) * 180 / Math.PI) + 360) % 360, 0, '350° to 10° goes through 0°');
assert.equal(curve([0, 0], 'poly_loop', false, 0), null, 'nothing to do');

const part = (id, more = {}) => ({ el: { id, hidden: false, pos: [0, 0, 0], rotation: [0, 0, 0], texSize: 1, recolor: false, color: 0, ...more }, home: null });
const eye = part('eye'), lid = part('lid', { hidden: true }), tail = part('tail'), parts = [eye, lid, tail];
const reset = () => { for (const n of parts) Object.assign(n, { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], show: !n.el.hidden, color: 0 }); };
const key = (show, x = 0) => ({ pos: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: 0, show });
const make = (id, frames, more) => ({ id, name: id.split(':')[1], type: id.split(':')[0], additive: true, loop: true, hidden: false, duration: 1000, priority: 0, interpolator: 'linear_loop', layerDefault: 0, group: '', frames, ...more });
const A = new CpmAnimator({ animations: [
  make('idle:Blinking', [new Map(), new Map([['eye', key(false)], ['lid', key(true)]])], { global: true }),
  make('idle:Sway', [new Map([['tail', key(true, 1)]])]), make('gesture:Up', [new Map([['tail', key(true, 10)]])]), make('gesture:Once', [new Map([['tail', key(true, 100)]])], { loop: false }),
  make('yaw:Look', [0, 1, 2].map((v) => new Map([['tail', key(true, v * 1000)]])), { interpolator: 'linear_single' }),
] }, new Map(parts.map((n) => [n.el.id, n])));
const s = { idle: true, blink: true, talk: '', pose: '', gesture: '', layers: {} };
const run = (pose, set = {}, at = 0) => { reset(); A.update({ headYaw: 0, headPitch: 0, ...pose }, { ...s, ...set }, at); return [eye.show, lid.show, Math.round(tail.pos[0])]; };
const [, , middle] = run({});
assert.deepEqual(run({}), [true, false, middle], 'open eyes');
assert.deepEqual(run({ blinkL: true, blinkR: true }).slice(0, 2), [false, true], 'your blink closes them');
assert.deepEqual(run({ blinkL: true }).slice(0, 2), [true, false], 'one eye is not a blink');
assert.equal(run({}, { idle: false })[2], middle - 1, 'idle off');
assert.equal(run({}, { gesture: 'gesture:Up' })[2], middle + 10, 'a gesture adds to the idle');
assert.equal(run({ mouthLevel: 1, talk: 0.5 }, { talk: 'gesture:Up' })[2], middle + 10, 'played while talking');
const wink = new CpmAnimator({ animations: [make('gesture:Blink', [new Map([['tail', key(true, 7)]])])] }, new Map([['tail', tail]]));
reset(); wink.update({}, { ...s, gesture: 'gesture:Blink' }, 0);
assert.equal(tail.pos[0], 7, 'a gesture called Blink still plays from its button');
A.play('gesture:Once');
assert.equal(run({}, {}, 0.5)[2], middle + 100, 'plays once'); assert.equal(run({}, {}, 1.5)[2], middle, '...then stops');
assert.ok(run({ headYaw: 1 }, {}, 2)[2] < middle && run({ headYaw: -1 }, {}, 2)[2] > middle, 'head turns drive the look animation: to the right is up');

for (const f of process.argv.slice(2)) {
  const m = await readCpmProject(new Uint8Array(fs.readFileSync(f)));
  const n = (l) => l.reduce((s, e) => s + 1 + n(e.children), 0);
  const kinds = {}; for (const a of m.animations) (kinds[a.type] ||= []).push(a.name);
  console.log(f, { parts: n(m.roots), grid: m.grid, animated: m.animated.length, kinds });
}
console.log('ok: CPM projects');
