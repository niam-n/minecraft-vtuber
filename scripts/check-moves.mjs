// node scripts/check-moves.mjs: movements are complete, never jump or sink into the ground, blend in and out,
// play the same in OBS, and leave the head to you.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THINGS } from '../src/things.mjs';
import { pointing, standTo, turnBy, Turner } from '../src/turning.mjs';

// The package is CommonJS for Node, so load the browser modules from a folder that isn't.
const dir = new URL('./.moves-check/', import.meta.url);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir);
fs.writeFileSync(new URL('package.json', dir), '{"type":"module"}');
for (const f of fs.readdirSync(new URL('../src/', import.meta.url))) {
  if (!/\.m?js$/.test(f)) continue;
  let src = fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  // The model's face and nametag need a browser's canvas; nothing here looks at them.
  if (f === 'model.js') src = src.replace(/^import .* from '\.\/(?!moves)\w+\.js';$/gm, '')
    + '\nconst composeState = (s) => s.data, skinTone = () => null, mouthRow = () => 0;'
    + '\nclass Nametag {}\nclass FaceRig { constructor() { this.meshes = [new THREE.Object3D()]; } update() {} }\nclass Lid { update() { return (this.k = 0); } }\nclass HairSwing { }\nconst HAIR_ROWS = 8;\nclass LidSlide { constructor() { this.meshes = []; } hide() {} }\n';
  fs.writeFileSync(new URL(f, dir), src);
}
const load = (f) => import(new URL(f, dir));
const [{ addMove, MOVES, MOVE_GROUPS, MovePlayer, MoveFollower, sampleMove, moveLength }, { Avatar }, { POSES }, { poseMoved }, { fitView }, { DEFAULTS }] =
  await Promise.all(['moves.js', 'model.js', 'poses.js', 'relay.js', 'scene.js', 'settings.js'].map(load)).finally(() => fs.rmSync(dir, { recursive: true, force: true }));

// ---- The data
const ids = [...POSES, ...MOVES].map((m) => m.id);
assert.equal(new Set(ids).size, ids.length, 'ids are unique, also among the poses: they share the keys');
for (const m of MOVES) {
  assert.ok(m.label && m.short && MOVE_GROUPS[m.group], `${m.id}: names and group`);
  assert.ok(m.n > 0 && m.fps > 0 && m.from >= 0 && m.from < m.n, `${m.id}: length`);
  for (const [k, { c, v }] of Object.entries(m.tracks)) {
    assert.ok(v.length === c || v.length === c * m.n, `${m.id} ${k}: a value for every pose`);
    assert.ok(v.every(Number.isFinite), `${m.id} ${k}: numbers`);
    if (c === 4) for (let i = 0; i < v.length; i += 4) assert.ok(Math.abs(Math.hypot(...v.slice(i, i + 4)) - 1) < 0.01, `${m.id} ${k}: rotations`);
  }
}
for (const m of MOVES) for (const [from, to, which] of m.eyes || []) assert.ok(from >= 0 && from < to && to < moveLength(m) && /^(L|R|LR)$/.test(which), `${m.id}: eyes`);
{   // A wink: one eye, for a moment, with no random blink in it; and the eyes are your own again after it.
  const player = new MovePlayer(), eyes = (blink) => { const { blinkL, blinkR } = player.eyes({ blinkL: blink, blinkR: blink }); return [blinkL, blinkR]; }, go = (s) => { for (let i = 0; i < Math.round(s * 50); i++) player.update(0.02); };
  assert.deepEqual(eyes(true), [true, true], 'nothing on: your own blinks');
  player.toggle('wink'); go(0.3); assert.deepEqual(eyes(true), [false, false], 'before it both are open');
  go(0.7); assert.deepEqual([eyes(false), eyes(true)], [[true, false], [true, false]], 'its left eye only');
  go(0.6); assert.deepEqual(eyes(false), [false, false]);
  go(2); assert.deepEqual(eyes(true), [true, true], 'over'); player.toggle('laugh'); go(0.2); assert.deepEqual(eyes(true), [true, true], 'one that leaves the eyes alone');
}

// ---- On the model
const settings = DEFAULTS();
Object.assign(settings.animation, { breathing: 0, idleSway: 0, talkBob: 0, elbowBend: 0 }); settings.model.hair = false;
const skin = { scale: 1, slim: false, data: { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4).fill(255) } };
const avatar = new Avatar(), g = avatar.groups;
avatar.build(skin, settings);
const still = (o = {}) => ({ headYaw: 0, headPitch: 0, headRoll: 0, lean: 0, torsoYaw: 0, torsoRoll: 0, blinkL: false, blinkR: false, mouthLevel: 0, talk: 0, mouthOpen: 0, t: 0, expr: {}, ...o });
const show = (moves, o) => { if (!o?.t) avatar.back.t = Infinity; avatar.update(still({ moves, ...o }), settings); avatar.root.updateMatrixWorld(true); };
/** World places of the face, hands, feet and head; and the lowest corner of everything. */
const marks = () => ({
  face: g.head.localToWorld(new THREE.Vector3(0, 4, 4)), head: g.head.localToWorld(new THREE.Vector3(0, 4, 0)),
  handL: avatar.elbows.left.localToWorld(new THREE.Vector3(0, -6.5, 0)), handR: avatar.elbows.right.localToWorld(new THREE.Vector3(0, -6.5, 0)),
  footL: avatar.knees.left.localToWorld(new THREE.Vector3(0, -6.5, 0)), footR: avatar.knees.right.localToWorld(new THREE.Vector3(0, -6.5, 0)),
});
/** How far the body's lower edge comes off the top of the thighs, in pixels: its corners, and halfway along the sides, may be inside them, not above. Either may have stretched. */
const corner = (name, x, y, z) => { const p = avatar.meshes[name].geometry.userData.rest || avatar.meshes[name].geometry.attributes.position; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z) < 1e-6) return i; return assert.fail(`${name}: no corner at ${x}, ${y}, ${z}`); };
const placed = (name, i) => avatar.meshes[name].localToWorld(avatar.meshes[name].getVertexPosition(i, new THREE.Vector3()));
const SEAMS = [['leftLeg', 2, 4], ['rightLeg', -2, -4]].flatMap(([leg, x, bx]) => [-2, -1, 0, 1, 2].map((z) => [leg, corner(leg, x, 0, z), corner('body', bx, 0, z), z]));
const seen = (from, name, i) => avatar.groups[from].worldToLocal(placed(name, i));
const gap = () => Math.max(...SEAMS.map(([leg, i, j, z]) => {   // up from the thigh's edge, or along the leg, if its first rows are bent
  const edge = avatar.thighs[leg === 'leftLeg' ? 'left' : 'right'][z > 0 ? 1 : 0], off = placed('body', j).sub(placed(leg, i));
  return Math.min(...[edge, avatar.groups[leg]].map((o) => off.dot(new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())))));
}));
/** How far the body's front edge is from where it is without the legs, and its back edge to the side: legs that turn or tilt sideways don't drag it along. */
const pulled = () => Math.max(...SEAMS.map(([, , j, z]) => {
  const now = seen('torso', 'body', j).applyQuaternion(avatar.spineBones[0].quaternion.clone().invert()), rest = new THREE.Vector3().fromBufferAttribute(avatar.meshes.body.geometry.attributes.position, j);
  return z === 2 ? now.distanceTo(rest) : Math.abs(now.x - rest.x) - 0.02;
}));
{   // The edges don't jerk as a leg swings through: their speed hardly changes from one frame to the next.
  const player = new MovePlayer(), trail = [];
  player.toggle('twoStep');
  for (let t = 0; t < 4; t += 1 / 60) { show(player.update(1 / 60, '')); trail.push(SEAMS.flatMap(([leg, i, j]) => [seen('torso', 'body', j), seen(leg, leg, i)])); }
  const jerk = Math.max(...trail.slice(2).flatMap((now, i) => now.map((p, k) => p.clone().add(trail[i][k]).addScaledVector(trail[i + 1][k], -2).length())));
  assert.ok(jerk < 0.2, `twoStep: an edge at the hips jerks by ${jerk.toFixed(2)} px`);
}
// A kick from a squat doesn't draw the back in and let it out again.
const seat = [-4, 4].flatMap((x) => [0, 1, 2, 3].map((y) => corner('body', x, y, -2))), kicks = [];
for (let t = 0.6; t < 2.6; t += 1 / 30) { show([{ id: 'cossack', t, w: 1 }]); kicks.push(seat.map((i) => seen('torso', 'body', i).applyQuaternion(avatar.spineBones[0].quaternion.clone().invert()).z)); }
seat.forEach((_, k) => { const z = kicks.map((s) => s[k]), far = Math.max(...z) - Math.min(...z); assert.ok(far < 0.3, `cossack: the back goes in and out by ${far.toFixed(2)} px`); });

// The hem at the back is level, whichever leg is ahead (but for the little a leg's twist takes with it). A strap down the back half of a thigh's side runs on over the body: both ends
// of the seam are in one place, and it curves there.
for (const id of ['idleNatural', 'walk', 'run', 'squats', 'twoStep', 'bike', 'sit']) for (let t = 0.1; t < 3; t += 0.1) {
  show([{ id, t, w: 1 }]);
  const [l, r] = SEAMS.filter(([, , , z]) => z === -2).map(([, , j]) => seen('torso', 'body', j).applyQuaternion(avatar.spineBones[0].quaternion.clone().invert()).y);
  assert.ok(Math.abs(l - r) < 0.25, `${id} at ${t.toFixed(1)}: the hem is ${Math.abs(l - r).toFixed(2)} px lower on one side`);
  for (const [leg, x, bx] of [['leftLeg', 2, 4], ['rightLeg', -2, -4]]) for (const z of [-1, 0]) {
    const at = (name, cx, y) => seen('torso', name, corner(name, cx, y, z)), body = at('body', bx, 0), thigh = at(leg, x, 0), off = body.distanceTo(thigh);
    assert.ok(off < 0.02, `${id} at ${t.toFixed(1)}: a strap is broken by ${off.toFixed(2)} px at the hips`);
    const kink = THREE.MathUtils.radToDeg(at('body', bx, 0.25).sub(body).angleTo(thigh.sub(at(leg, x, -0.25))));
    assert.ok(kink < 20, `${id} at ${t.toFixed(1)}: a strap turns by ${kink.toFixed(0)} degrees in one spot at the hips`);
  }
}
{   // The raised layer hangs as low as the body's lap over the thighs: no slit below it.
  const open = { ...skin, data: { ...skin.data, data: skin.data.data.slice() } }, other = new Avatar();
  for (let v = 32; v < 36; v++) open.data.data.fill(0, (v * 64 + 28) * 4, (v * 64 + 36) * 4);   // nothing raised on the body's underside
  other.build(open, settings);
  const { geometry } = other.meshes.body, y = [...geometry.attributes.position.array].filter((_, i) => i % 3 === 1), n = geometry.userData.outerStart;
  const low = [y.slice(0, n), y.slice(n)].map((l) => l.reduce((a, b) => Math.min(a, b)));
  assert.ok(Math.abs(low[0] - low[1]) < 1e-6, `the raised skirt ends ${(low[1] - low[0]).toFixed(2)} px above the body's lap`);
}
{   // What turns in below the body's edge is drawn behind the thighs' top edges, or it shows beside a strap as a small notch.
  const { position: p, rank } = avatar.meshes.body.geometry.attributes, leg = avatar.meshes.leftLeg.geometry.attributes, tops = [];
  for (let i = 0; i < leg.position.count; i++) if (Math.abs(leg.position.getY(i)) < 1e-4) tops.push(leg.rank.getX(i));
  let tucked = 0;
  for (let i = 0; i < avatar.meshes.body.geometry.userData.outerStart; i++) if (p.getY(i) < 1e-4 && Math.abs(Math.abs(p.getX(i)) - 3.75) < 1e-4) { tucked++; assert.ok(rank.getX(i) > Math.max(...tops), 'the turned-in edge of the body is drawn before the thighs'); }
  assert.ok(tucked, 'the body has a turned-in edge');
}
// The back clings to the thighs: the hem's corners lie on their surface or in them, however the legs twist or tilt.
const line = new THREE.Line3(), spot = new THREE.Vector3(), tri = new THREE.Triangle(), nor = new THREE.Vector3(), SKIN = Object.fromEntries(['leftLeg', 'rightLeg'].map((leg) => {
  const { index: { array }, attributes: { position }, userData: { outerStart } } = avatar.meshes[leg].geometry, all = [];
  for (let k = 0; k < array.length; k += 3) { const abc = [...array.slice(k, k + 3)]; if (abc[0] < outerStart && abc.some((i) => position.getY(i) > -5)) all.push(abc); }
  return [leg, all];
}));
/** How far a point is outside a thigh; 0 on it or in it. */
const outside = (leg, p) => {
  const mem = {}, at = (i) => (mem[i] ??= seen('torso', leg, i)); let best = Infinity, off = 0;
  for (const [a, b, c] of SKIN[leg]) {
    if (tri.set(at(a), at(b), at(c)).getArea() < 1e-6) continue;
    const d = tri.closestPointToPoint(p, spot).distanceTo(p), o = spot.sub(p).dot(tri.getNormal(nor)) > 1e-9 ? 0 : d;
    if (d < best - 1e-6 || (d < best + 1e-6 && o < off)) { best = d; off = o; }
  }
  return off;
};
for (const id of ['idleNatural', 'walk', 'run', 'squats', 'twoStep', 'jump', 'punch', 'dance']) for (let t = 0.05; t < 3; t += 0.1) {
  show([{ id, t, w: 1 }]);
  for (const [leg, s] of [['leftLeg', 1], ['rightLeg', -1]]) for (const x of [2, 1, -1]) {
    const off = outside(leg, seen('torso', 'body', corner('body', (x + 2) * s, 0, -2)));
    assert.ok(off < 0.3, `${id} at ${t.toFixed(2)}: the hem at the back is ${off.toFixed(2)} px off the thigh`);
  }
}
// A thigh turned far out isn't wrung: below the first 3 rows, which take their part of the twist, its edges stay straight.
for (let t = 0.05; t < 4; t += 0.2) {
  show([{ id: 'treePose', t, w: 1 }]);
  for (const x of [2, -2]) for (const z of [2, -2]) {
    const [a, b, c] = [-3, -4, -5].map((y) => seen('torso', 'leftLeg', corner('leftLeg', x, y, z))), off = line.set(a, c).closestPointToPoint(b, true, spot).distanceTo(b);
    assert.ok(off < 0.1, `treePose at ${t.toFixed(2)}: the bent thigh is wrung, its edge ${off.toFixed(2)} px off straight`);
  }
  for (const y of [-0.5, -1, -1.5]) for (const [a, b] of [[[-2, 2], [2, 2]], [[2, -2], [2, 2]], [[-2, -2], [-2, 2]]]) {   // nor pinched right under the hem
    const wide = seen('torso', 'leftLeg', corner('leftLeg', a[0], y, a[1])).distanceTo(seen('torso', 'leftLeg', corner('leftLeg', b[0], y, b[1])));
    assert.ok(wide > 3.5, `treePose at ${t.toFixed(2)}: the bent thigh is only ${wide.toFixed(2)} px wide`);
  }
}
// Legs whose joints are somewhere else don't hold on to the body: the thighs stay blocks.
const APART = ['meditate', 'campfire'];
for (const id of APART) for (let t = 4; t < 6; t += 0.5) {
  show([{ id, t, w: 1 }]);
  for (const leg of ['leftLeg', 'rightLeg']) for (const x of [2, -2]) for (const z of [2, -2]) {
    const long = seen('torso', leg, corner(leg, x, 0, z)).distanceTo(seen('torso', leg, corner(leg, x, -3, z)));
    assert.ok(Math.abs(long - 3) < 0.01, `${id} at ${t.toFixed(1)}: the thigh is pulled to the body, 3 rows are ${long.toFixed(2)} px long`);
  }
}
// Going on for a while, the back stays down instead of going up and down with every step.
for (const id of ['walk', 'run', 'twoStep', 'dance', 'cossack']) {
  const ys = [];
  for (let k = 0; k < 300; k++) {
    show([{ id, t: 1 + k / 60, w: 1 }], { t: 10 + k / 60 });
    assert.ok(gap() < 0.05, `${id} going on: a gap of ${gap().toFixed(2)} px at the hips`);
    if (k > 90) ys.push(seen('torso', 'body', corner('body', 0, 0, -2)).applyQuaternion(avatar.spineBones[0].quaternion.clone().invert()).y);
  }
  assert.ok(Math.max(...ys) - Math.min(...ys) < 0.2, `${id}: the back goes up and down by ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} px`);
}
const SWINGS = { sword: 10, throw: 10, swordCombo: 12 };   // hands really go this fast in these, over several frames
show(); const rest = marks();
assert.ok(rest.footL.distanceTo(new THREE.Vector3(2, 0, 0)) < 1e-6 && rest.head.distanceTo(new THREE.Vector3(0, 28, 0)) < 1e-6, 'standing still, nothing has moved');
for (const o of [{}, { torsoYaw: 0.7, torsoRoll: 0.2 }, { lean: 0.3, headYaw: 1 }]) { show([], o); assert.ok(gap() < 1e-3, `turning and leaning: a gap of ${gap().toFixed(3)} px at the hips`); }
for (const m of MOVES) {
  const end = m.loop ? (2 * m.n - m.from) / m.fps : moveLength(m), step = 1 / 60;
  const player = new MovePlayer();
  const idle = m.group === 'idle' ? m.id : '';
  if (!idle) player.toggle(m.id);
  let last = null, moved = 0, low = Infinity, fast = 0, open = -Infinity;
  for (let t = 0; t <= end; t += step) {   // as it's played, fading in
    show(player.update(step, idle));
    const now = marks();
    open = Math.max(open, gap(), pulled());
    low = Math.min(low, avatar.bounds(new THREE.Box3()).min.y);
    for (const k in now) {
      assert.ok(Number.isFinite(now[k].x + now[k].y + now[k].z), `${m.id}: ${k} is somewhere`);
      if (last) fast = Math.max(fast, now[k].distanceTo(last[k]));
      moved = Math.max(moved, now[k].distanceTo(rest[k]));
    }
    last = now;
  }
  assert.ok(moved > 1.5, `${m.id}: does something (${moved.toFixed(1)} px)`);
  if (process.argv.includes('-v')) console.log(m.id.padEnd(14), 'lowest', low.toFixed(1), 'moves', moved.toFixed(1), 'per frame at most', fast.toFixed(1), 'gap', open.toFixed(4));
  assert.ok(fast < (SWINGS[m.id] || 6), `${m.id}: jumps ${fast.toFixed(1)} px in one frame`);
  assert.ok(low > -1, `${m.id}: sinks ${(-low).toFixed(1)} px into the ground`);
  assert.ok(open < 0.05 || APART.includes(m.id), `${m.id}: a gap of ${open.toFixed(2)} px between legs and body, or its front pulled along`);
  // Your own head turn still shows, on top.
  show([{ id: m.id, t: 0.5, w: 1 }]); const plain = marks();
  show([{ id: m.id, t: 0.5, w: 1 }], { headYaw: 0.6 }); const turned = marks();
  assert.ok(turned.face.sub(turned.head).angleTo(plain.face.sub(plain.head)) > 0.2, `${m.id}: the head still turns`);
}
show(); for (const [k, v] of Object.entries(marks())) assert.ok(v.distanceTo(rest[k]) < 1e-6, `${k} is back after the movements`);

// ---- On and off
const player = new MovePlayer(), run = (s) => { let out; for (let i = 0; i < s * 60; i++) out = player.update(1 / 60); return out; };
assert.equal(player.update(1 / 60), undefined, 'nothing on: nothing to show');
assert.equal(player.toggle('dance'), 'dance');
assert.ok(player.update(1 / 60)[0].w < 0.1, 'starts softly');
assert.deepEqual(run(20).map((m) => [m.id, m.w]), [['dance', 1]], 'a dance goes on until it is stopped');
player.toggle('hello');
assert.equal(run(0.1).length, 2, 'the next one fades in over the last one');
assert.deepEqual(run(0.6).map((m) => [m.id, m.w]), [['hello', 1]]);
run(3); assert.equal(player.active, null, 'a greeting ends by itself'); assert.equal(player.update(0.01), undefined);
player.toggle('faint'); assert.equal(run(9)[0].w, 1, 'fainting: stays down'); player.toggle('faint'); assert.equal(player.active, null); assert.equal(run(1), undefined, 'and gets up');
player.toggle('sit'); run(1); player.toggle('sit'); run(0.1); player.toggle('sit'); assert.deepEqual(run(1).map((m) => m.w), [1], 'off and on again quickly');

// ---- Idle ones: under everything else
{
  const p = new MovePlayer(), go = (s, idle) => { let out; for (let i = 0; i < s * 60; i++) out = p.update(1 / 60, idle); return out?.map((m) => [m.id, m.w]); };
  assert.deepEqual(go(30, 'idleSway'), [['idleSway', 1]], 'goes on for ever');
  p.toggle('hello'); assert.deepEqual(go(1, 'idleSway'), [['idleSway', 1], ['hello', 1]], 'a movement goes over it');
  assert.deepEqual(go(3, 'idleSway'), [['idleSway', 1]], 'and it is still there afterwards');
  assert.equal(go(0.3, 'idleFloat').length, 2, 'the next idle one fades in'); assert.deepEqual(go(1, 'idleFloat'), [['idleFloat', 1]]);
  assert.equal(go(1, ''), undefined, 'off'); assert.equal(go(1, 'dance'), undefined, 'only idle ones go in the background');

  const near = (a, b, why, far = 1e-3) => { for (const k in a) assert.ok(a[k].distanceTo(b[k]) < far, `${why}: ${k} is ${a[k].distanceTo(b[k]).toFixed(3)} px off`); };
  show([{ id: 'sit', t: 3, w: 1 }]); const sitting = marks();
  show([{ id: 'idleFloat', t: 2, w: 1 }, { id: 'sit', t: 3, w: 1 }]); near(marks(), sitting, 'a whole-body movement hides it');
  // Your own arm: it points where you point, with the idle movement below it or not.
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.2, 0, 0.3)), qe = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.8, 0, 0));
  const arms = { left: { q, qe, w: 1, seen: true }, right: { q, qe, w: 0, seen: false } }, reach = () => { const m = marks(); return m.handL.sub(g.leftArm.getWorldPosition(new THREE.Vector3())); };
  show(undefined, { arms }); const own = reach();
  show([{ id: 'idleFolded', t: 2, w: 1 }], { arms });
  assert.ok(reach().angleTo(own) < 0.1, 'tracked arms go over it'); assert.ok(marks().handR.distanceTo(rest.handR) > 5, 'the other arm stays with it');
  // Your turn and lean add up with it.
  const turn = () => new THREE.Vector3(0, 0, 1).applyQuaternion(g.torso.getWorldQuaternion(new THREE.Quaternion())).x;
  show([{ id: 'idleBreathe', t: 0, w: 1 }], { torsoYaw: 0.4 }); assert.ok(turn() > 0.3, 'the shoulders still turn with you');
}

// ---- In OBS: messages every frame, or a few times a second
for (const gap of [1, 15]) {
  const src = new MovePlayer(), obs = new MoveFollower();
  let msg, at = 0, worst = 0, off = 0, was = null;
  src.toggle('walk');
  for (let i = 0; i < 240; i++) {
    const now = src.update(1 / 60);
    if (i % gap === 0) { msg = JSON.parse(JSON.stringify(now)); at = i; }
    const out = obs.update(msg, (i - at) / 60, 1 / 60, gap > 1 ? 0.17 : 1);
    if (i > 60) { off = Math.max(off, Math.abs(out[0].t - now[0].t)); worst = Math.max(worst, Math.abs(out[0].t - was - 1 / 60)); }
    was = out[0].t;
  }
  assert.ok(off < 0.03 && worst < 0.01, `plays along (every ${gap} frames): ${off.toFixed(3)} s off, uneven by ${worst.toFixed(3)} s`);
}
const one = (id, t, w) => ({ moves: [{ id, t, w }] });
assert.equal(poseMoved(one('sit', 5, 1), one('sit', 1, 1)), false, 'a movement that goes on is not news');
assert.equal(poseMoved(one('sit', 5, 1), {}), true); assert.equal(poseMoved(one('sit', 1, 1), one('walk', 1, 1)), true); assert.equal(poseMoved(one('sit', 1, 1), one('sit', 1, 0.5)), true);
assert.equal(sampleMove('no such move', 1), null, 'a movement this version does not have');
show([{ id: 'no such move', t: 1, w: 1 }]);

// ---- An agent turns round (turning.mjs), however it stands: a foot on the floor stays where it is, nothing jumps, and the waist holds
{
  const dt = 1 / 60, rad = Math.PI / 180, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), way = (v) => Math.atan2(v.x, v.z), show2 = (moves, t, turn) => { avatar.root.rotation.y = turn.yaw; show(moves, { t, turn }); return marks(); };
  const looks = () => way(new THREE.Vector3(0, 0, 1).applyQuaternion(g.head.getWorldQuaternion(new THREE.Quaternion())));
  let slip = 0, jump = 0, open = 0;
  for (const id of ['', ...MOVES.filter((m) => m.group === 'idle' && !m.source).map((m) => m.id)]) for (const to of [180, -90, 50, 20]) {
    const turner = new Turner(), moves = () => (id ? [{ id, t: 0.5, w: 1 }] : []);   // held still, to see only the turning
    let was = show2(moves(), 1, turner.update(dt)), air = [true, true]; const start = looks();
    turner.aim(to * rad);
    for (let i = 1; i < 120; i++) {
      const turn = turner.update(dt), now = show2(moves(), 1 + i * dt, turn);
      ['footR', 'footL'].forEach((k, f) => { const up = turn.feet[f].y > 0; if (!up && !air[f]) { const far = flat(now[k], was[k]); slip = Math.max(slip, far); assert.ok(far < 0.12, `${id || 'standing'}, turning ${to}: a foot slides ${far.toFixed(2)} px at ${(i * dt).toFixed(2)} s`); } air[f] = up; });
      for (const k of Object.keys(now)) jump = Math.max(jump, now[k].distanceTo(was[k]));
      open = Math.max(open, gap());
      was = now;
    }
    assert.ok(Math.abs(turnBy(start + to * rad, looks())) < 0.03, `${id || 'standing'}, turning ${to}: looks ${((looks() - start) / rad).toFixed(0)} degrees round`);
  }
  assert.ok(jump < 2.2, `turning: something jumps ${jump.toFixed(1)} px in a frame`); assert.ok(open < 0.05, `turning: the waist opens by ${open.toFixed(2)} px`);
  // And pointing, as main.js does it: the hand is out towards the thing, the face turns to the visitor.
  for (const [name, at] of Object.entries(THINGS)) for (const a of [0, 100]) {
    const turner = new Turner(), thing = new THREE.Vector3(...at), eye = new THREE.Vector3(Math.sin(a * rad) * 80, 28, Math.cos(a * rad) * 80);
    turner.aim((a + 20) * rad); for (let i = 0; i < 120; i++) turner.update(dt);   // it stood a little to the side
    const yaw = turner.aim(standTo(way(eye), way(thing)), true), own = (v) => v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
    const move = pointing(own(thing), { yaw: way(own(eye)), pitch: 0 }, 0, turner.left); move.short = `pointAt ${name}`; const { id } = addMove(move, true), whole = (move.n - 1) / move.fps;
    let now, best = 0;
    for (let t = 0; t < whole - 0.5; t += dt) {
      now = show2([{ id, t, w: Math.min(1, t / 0.3) }], 1 + t, turner.update(dt)); open = Math.max(open, gap());
      const side = way(own(thing)) > 0.1 ? 'L' : 'R', shoulder = g[side === 'L' ? 'leftArm' : 'rightArm'].getWorldPosition(new THREE.Vector3()), arm = now[`hand${side}`].clone().sub(shoulder);
      if (t > 1.3) best = Math.max(best, Math.abs(turnBy(way(thing), way(arm))) / rad);
    }
    assert.ok(best < 60, `pointAt ${name}: ${best.toFixed(0)} degrees off`); assert.ok(Math.abs(turnBy(looks(), way(eye))) < 0.12, `pointAt ${name}: looks past the visitor by ${(turnBy(looks(), way(eye)) / rad).toFixed(0)} degrees`);
  }
  assert.ok(open < 0.05, `pointing: the waist opens by ${open.toFixed(2)} px`);
  avatar.root.rotation.y = 0;
  if (process.argv.includes('-v')) console.log(`turning: slips ${slip.toFixed(3)} px a frame, moves ${jump.toFixed(2)} px a frame, waist ${open.toFixed(3)}`);
}

// ---- The picture: the camera goes back only when something is cut off, and shows it all from there
const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 1000);
cam.position.set(0, 20, 90); cam.lookAt(0, 20, 0);
const box = (y0, y1, x = 4) => new THREE.Box3(new THREE.Vector3(-x, y0, -4), new THREE.Vector3(x, y1, 4));
assert.deepEqual(fitView(box(5, 30), cam).toArray(), [0, 0, 0], 'all of it shows already');
const down = fitView(box(-8, 14), cam);
assert.ok(down.z === 0 && down.y < -1 && down.x === 0, 'lying down: looks lower');
assert.ok(fitView(box(-10, 60), cam).z > 20, 'too tall: further back');
for (const [from, b] of [[[0, 20, 90], box(-10, 60)], [[-38, 28, 71], box(0, 34, 30)], [[1, 22, 6], box(0, 34, 10)], [[0, 20, 1], box(-3, 40, 9)]]) {   // the last two: far too close
  cam.position.set(...from); cam.lookAt(0, 20, 0);
  cam.position.add(fitView(b, cam).applyQuaternion(cam.quaternion)); cam.updateMatrixWorld();
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z), deep = -p.clone().applyMatrix4(cam.matrixWorldInverse).z;
    p.project(cam); assert.ok(deep > 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.95, `from ${from}: corner ${i} shows`);
  }
}
console.log(`ok: ${MOVES.length} movements`);
