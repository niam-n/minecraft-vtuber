// node scripts/check-body.mjs: shoulders, arms and head keep following you at wide angles and when
// part of you is outside the picture, and the model's joints put the shoulders and face where they should be.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load the browser modules from a folder that isn't.
const dir = new URL('./.body-check/', import.meta.url);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir);
fs.writeFileSync(new URL('package.json', dir), '{"type":"module"}');
for (const f of fs.readdirSync(new URL('../src/', import.meta.url))) {
  if (!f.endsWith('.js')) continue;
  let src = fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  if (f === 'tracking.js') src = src.replace(/^import .*tasks-vision';$/m, '');
  // The model's face and nametag need a browser's canvas; nothing here looks at them.
  if (f === 'model.js') src = src.replace(/^import .* from '\.\/\w+\.js';$/gm, '')
    + '\nconst composeState = (s) => s.data, skinTone = () => null, mouthRow = () => 0;'
    + '\nclass Nametag {}\nclass FaceRig { constructor() { this.meshes = [new THREE.Object3D()]; } update() {} }\nclass Lid { update() { return (this.k = 0); } }\nclass HairSwing { }\nconst HAIR_ROWS = 8;\nclass LidSlide { constructor() { this.meshes = []; } hide() {} }\n';
  fs.writeFileSync(new URL(f, dir), src);
}
const load = (f) => import(new URL(f, dir));
const [{ measureBody, BodyFilter }, { ArmFilter }, { PoseFilter }, { DEFAULTS, mergeImported }, { Avatar }] =
  await Promise.all(['body.js', 'arms.js', 'tracking.js', 'settings.js', 'model.js'].map(load))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));

const DEG = Math.PI / 180, dt = 1 / 60;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, want ${b}`);
const settings = (mirror, edit = () => {}) => { const s = DEFAULTS(); s.tracking.mirror = mirror; edit(s); return s; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * MediaPipe landmarks of a person facing the camera: their left is +x, up is +y, towards the camera +z
 * (metres). turn / tilt: shoulders, head: turn of the head, all in radians, + = to their left / left side up.
 */
function person({ turn = 0, tilt = 0, head = 0, nod = 0, arms = {}, hide = [] } = {}) {
  const image = [], world = [];
  const put = (i, v) => {
    world[i] = { x: v.x, y: -v.y, z: -v.z };
    image[i] = { x: 0.5 + v.x, y: 0.5 - v.y, z: -v.z, visibility: hide.includes(i) ? 0.05 : 0.95 };
  };
  const body = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tilt));
  const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(nod, head, 0, 'YXZ'));
  put(0, V(0, 0.2, 0.1).applyQuaternion(face)); put(7, V(0.07, 0.2, 0).applyQuaternion(face)); put(8, V(-0.07, 0.2, 0).applyQuaternion(face));
  for (const [side, sign, S, E, W] of [['left', 1, 11, 13, 15], ['right', -1, 12, 14, 16]]) {
    const a = arms[side] || { upper: V(0, -1, 0), fore: V(0, -1, 0) };
    const s = V(sign * 0.17, 0, 0).applyQuaternion(body), e = s.clone().addScaledVector(a.upper.clone().normalize(), 0.28);
    const w = e.clone().addScaledVector(a.fore.clone().normalize(), 0.25);
    put(S, s); put(E, e); put(W, w);
    // Hand points: a resting hand, knuckles forward.
    put(W + 2, w.clone().add(V(0, -0.05, -0.03))); put(W + 4, w.clone().add(V(0, -0.05, 0.03)));
  }
  return { image, world };
}

// ---- Shoulders: turned as far as yours, on the right side, whether or not Mirror is on.
const shoulders = (p, s, calm = person(), headYaw = 0) => {
  const f = new BodyFilter(), pose = { headYaw, headRoll: 0 };
  for (let i = 0; i < 90; i++) f.update(pose, measureBody(calm.image, calm.world), s, dt);   // learns the resting shoulders
  for (let i = 0; i < 120; i++) f.update(pose, p && measureBody(p.image, p.world), s, dt);
  return pose;
};
for (const mirror of [true, false]) for (const deg of [-60, -30, 45, 60]) {
  const o = shoulders(person({ turn: deg * DEG }), settings(mirror));
  near(o.torsoYaw / DEG, deg * (mirror ? -1 : 1), 1.5, `shoulders turned ${deg}°, mirror ${mirror}`);
  near(shoulders(person({ tilt: deg / 4 * DEG }), settings(mirror)).torsoRoll / DEG, deg / 4 * (mirror ? -1 : 1), 1, `shoulders tilted ${deg / 4}°, mirror ${mirror}`);
}
near(shoulders(person({ turn: 0.1 }), settings(false), person({ turn: 0.1 })).torsoYaw, 0, 0.01, 'the resting turn is learned');
const cal = (quality) => settings(false, (s) => { s.tracking.neutral.body = { yaw: 0.3, tilt: 0, quality }; });
near(shoulders(person({ turn: 0.3 }), cal('full')).torsoYaw, 0, 0.01, 'a calibrated turn is the neutral');
near(shoulders(person({ turn: 0.3 }), cal('lite')).torsoYaw, 0.3, 0.02, 'but not one calibrated with the other model');
near(shoulders(null, settings(false), person(), 1).torsoYaw, 0.3, 0.01, 'shoulders out of view: they follow the head');
near(shoulders(person({ turn: 1 }), settings(false, (s) => { s.arms.torso = 0; }), person(), 1).torsoYaw, 0.3, 0.01, 'turned off: they follow the head');
assert.equal(measureBody(null, null), null);

// ---- Arms: followed while the shoulder and either the elbow or the wrist are seen.
const DOWN = V(0, -1, 0);
const armUp = { left: { upper: V(1, 0.3, 0.4), fore: V(0.2, 1, 0.6) } };
const follow = (hide, s = settings(false), arms = armUp) => {
  const f = new ArmFilter(), p = person({ arms, hide });
  let a;
  for (let i = 0; i < 180; i++) a = f.update(p.image, p.world, s, dt);
  return a;
};
const L = { S: 11, E: 13, W: 15, hand: [17, 19] };
for (const [what, hide] of [['all in view', []], ['wrist and hand out of view', [L.W, ...L.hand]], ['elbow out of view', [L.E]]]) {
  const a = follow(hide).left;
  assert.ok(a.seen && a.w > 0.99, `${what}: followed`);
  near(DOWN.clone().applyQuaternion(a.q).angleTo(armUp.left.upper) / DEG, 0, 1, `${what}: upper arm`);
  near(DOWN.clone().applyQuaternion(a.qe).applyQuaternion(a.q).angleTo(armUp.left.fore) / DEG, 0, 1, `${what}: forearm`);
}
assert.equal(follow([L.E, L.W, ...L.hand]).left.seen, false, 'nothing below the shoulder seen: idle');
assert.equal(follow([L.S]).left.seen, false, 'shoulder not seen: idle');
assert.ok(follow([]).right.seen && follow([], settings(true)).right.seen, 'the other arm too, and mirrored');
near(DOWN.clone().applyQuaternion(follow([], settings(true)).right.q).x, -armUp.left.upper.clone().normalize().x, 0.02, 'mirrored: your left arm is the avatar\'s right');

// ---- A hand behind the head: hidden by it, and the tracker's guess is in front of the face.
{
  // hand: how visible the hand is. Returns the avatar's hand from its shoulder, in torso space (+z: forwards), step by step.
  const raise = (side, hand, { mirror = false, turn = 0, quality = 'full', frames = 120, z = 0.6 } = {}) => {
    const sign = side === 'left' ? 1 : -1, s = settings(mirror, (x) => { x.arms.quality = quality; });
    const up = { upper: V(sign * 0.75, 0.6, 0.1), fore: V(-sign * 1, 0.15, z) }, p = person({ arms: { [side]: up } }), W = side === 'left' ? 15 : 16;
    const body = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), f = new ArmFilter(), out = [], yaw = turn * (mirror ? -1 : 1);
    p.world.forEach((w) => { const v = V(w.x, -w.y, -w.z).applyQuaternion(body); w.x = v.x; w.y = -v.y; w.z = -v.z; });
    for (let i = 0; i < frames; i++) {
      const v = typeof hand === 'function' ? hand(i) : hand;
      p.image[W].visibility = Math.min(1, v * 2); p.image[W + 2].visibility = p.image[W + 4].visibility = v;
      const a = f.update(p.image, p.world, s, dt, yaw)[mirror ? (side === 'left' ? 'right' : 'left') : side];
      out.push(DOWN.clone().applyQuaternion(a.q).multiplyScalar(3.5).addScaledVector(DOWN.clone().applyQuaternion(a.qe).applyQuaternion(a.q), 6.5).applyAxisAngle(V(0, 1, 0), -yaw));
    }
    return out;
  };
  for (const side of ['left', 'right']) for (const mirror of [false, true]) for (const quality of ['lite', 'full']) for (const turn of [0, 0.5, -0.5]) {
    const o = { mirror, quality, turn }, at = `${side}, mirror ${mirror}, ${quality}, turned ${turn}`;
    assert.ok(raise(side, 0.05, o).at(-1).z < -4, `hidden hand: behind the head (${at})`);
    assert.ok(raise(side, 0.9, o).at(-1).z > 1, `hand in view: in front, as tracked (${at})`);
  }
  // Going behind the head and coming back: no jumps, and a visibility that wavers doesn't make it flicker.
  const move = raise('left', (i) => (i < 60 || i > 180 ? 0.9 : 0.05), { frames: 260 });
  const steps = move.slice(1).map((v, i) => v.distanceTo(move[i]));
  assert.ok(Math.max(...steps) < 1.6, `smooth on the way: ${Math.max(...steps)}`);
  assert.ok(move[59].z > 1 && move[170].z < -4 && move.at(-1).z > 1, 'there and back');
  const waver = raise('left', (i) => (i < 60 ? 0.05 : i % 8 < 4 ? 0.1 : 0.36), { frames: 240 }).slice(60);
  assert.ok(Math.max(...waver.map((v) => v.z)) < -4, 'wavering visibility: stays behind');
}

// ---- Head: goes on turning when the face tracker loses the face, and stays there if you do.
const raw = (yaw, pitch = 0) => ({ yaw, pitch, roll: 0, x: 0, y: 0, z: 0, blinkL: 0, blinkR: 0, gazeX: 0, gazeY: 0, browL: 0, browR: 0, smile: 0 });
for (const mirror of [true, false]) for (const quality of ['lite', 'full']) for (const side of [-1, 1]) {
  const s = settings(mirror, (x) => { x.arms.quality = quality; }), f = new PoseFilter(), gain = quality === 'lite' ? 2.4 : 1.5;
  let now = 0, seq = 0, p;
  // face: the face tracker's turn (null = lost). real: where the head is. The body tracker understates it, and has a bias.
  const step = (face, real, n = 90) => { for (let i = 0; i < n; i++) p = f.update(face === null ? null : raw(face * side), s, dt, (now += 1000 * dt), ++seq, real === null ? null : { yaw: real * side / gain + 0.1, pitch: 0 }); return p.headYaw / DEG * side * (mirror ? -1 : 1); };
  const at = `${quality}, side ${side}, mirror ${mirror}`;
  near(step(0, 0, 300), 0, 1, `front (${at})`);
  near(step(0.4, 0.4), 0.4 / DEG, 2, `face seen: the face decides (${at})`);
  near(step(null, 80 * DEG), 80, 3, `face lost: the turn goes on (${at})`);
  assert.ok(p.byBody && !p.lost);
  near(step(null, null), 80, 3, `nothing seen: held where it got to (${at})`);
  assert.ok(p.lost && !p.byBody);
  near(step(null, 0), 0, 3, `turned back before the face is found (${at})`);
}
{ // Looking down: the nod goes on too.
  const s = settings(false), f = new PoseFilter();
  let now = 0, p;
  for (let i = 0; i < 120; i++) p = f.update(raw(0, 0.5), s, dt, (now += 16), i, { yaw: 0, pitch: 0.2 });
  for (let i = 0; i < 120; i++) p = f.update(null, s, dt, (now += 16), 120, { yaw: 0, pitch: 0.35 });
  near(p.headPitch, 0.7, 0.02, 'nod goes on');
}

// ---- Model: the face points where the head angles say whatever the shoulders do, and the waist twists.
const skin = { scale: 1, slim: false, data: { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4).fill(255) } };
const s = settings(false, (x) => { x.animation.idleSway = x.animation.breathing = x.animation.talkBob = 0; });
const avatar = new Avatar();
avatar.build(skin, s);
const show = (pose) => { avatar.update({ headYaw: 0, headPitch: 0, headRoll: 0, lean: 0, talk: 0, t: 1, mouthLevel: 0, ...pose }, s); avatar.root.updateMatrixWorld(true); };
const facing = (o) => V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
for (const [torsoYaw, torsoRoll] of [[0, 0], [0.9, 0.2], [-0.9, -0.2]]) {
  show({ headYaw: 0.5, headPitch: 0.2, headRoll: 0.1, torsoYaw, torsoRoll });
  const q = avatar.groups.head.getWorldQuaternion(new THREE.Quaternion());
  near(q.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.5, 0.1, 'YXZ'))), 0, 1e-3, `head direction with the shoulders at ${torsoYaw}`);
}
show({ torsoYaw: 0.8 });
near(Math.atan2(facing(avatar.groups.torso).x, facing(avatar.groups.torso).z), 0.8, 1e-3, 'chest turned');
const mesh = avatar.meshes.body, pos = mesh.geometry.attributes.position;
const turnAt = (y) => { // how far the body's front face at height y has turned
  let i = 0; while (!(Math.abs(pos.getY(i) - y) < 1e-6 && pos.getX(i) > 3.9 && pos.getZ(i) > 1.9)) i++;
  const rest = V(pos.getX(i), 0, pos.getZ(i)), v = mesh.getVertexPosition(i, V(0, 0, 0)).applyMatrix4(mesh.matrixWorld);
  return Math.atan2(v.x, v.z) - Math.atan2(rest.x, rest.z);
};
near(turnAt(12), 0.8, 0.01, 'waist: the shoulders make the whole turn');
near(turnAt(0), 0.8 * 0.35, 0.01, 'waist: the hips make part of it');
assert.ok(turnAt(6) > turnAt(0) + 0.1 && turnAt(6) < turnAt(12) - 0.1, 'waist: the middle is in between');
show({});
near(turnAt(12), 0, 1e-6, 'waist: straight at rest'); near(turnAt(0), 0, 1e-6, 'waist: straight at rest');
show({ lean: 0.2, torsoRoll: 0.1, torsoYaw: 0.5 });
const heights = (y) => { const h = []; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - y) < 1e-6) h.push(mesh.getVertexPosition(i, V(0, 0, 0)).applyMatrix4(mesh.matrixWorld).y); return Math.max(...h) - Math.min(...h); };
near(heights(0), 0, 1e-3, 'leaning: the hips stay level on the legs');
assert.ok(heights(12) > 2, 'leaning: the shoulders tilt');
show({});
const arm = (dir) => ({ q: new THREE.Quaternion().setFromUnitVectors(DOWN, dir), qe: new THREE.Quaternion(), w: 1, seen: true });
near(avatar.groups.leftArm.position.y, 10, 1e-6, 'shoulder joint at rest');
show({ arms: { left: arm(V(0, 1, 0)), right: arm(V(0, 0, 1)) } });
assert.ok(avatar.groups.leftArm.position.y > 11, 'raised arm: the shoulder rises');
assert.ok(avatar.groups.rightArm.position.z > 0.9, 'reaching arm: the shoulder comes forward');
show({ headYaw: 1 });   // from an older control page: no torso angles
near(facing(avatar.groups.torso).x, Math.sin(0.3), 1e-3, 'no torso angles: the chest follows the head');

// ---- Settings saved before arm tracking 2: the old defaults move on, picked values stay.
const old = (arms, perf = {}) => mergeImported({ arms: { enabled: true, quality: 'lite', depth: 0.6, minVisibility: 0.6, ...arms }, perf }).arms;
assert.deepEqual([old().quality, old().depth, old().minVisibility, old().version], ['full', 1, 0.3, 2]);
assert.deepEqual([old({ depth: 0.8 }).depth, old({ minVisibility: 0.5 }).minVisibility], [0.8, 0.5]);
assert.equal(old({}, { bodyEvery: 3 }).quality, 'lite', 'the Fast preset keeps Lite');
assert.equal(old({ version: 2, quality: 'lite', depth: 0.6 }).depth, 0.6, 'only once');
console.log('ok: shoulders, arms, head and joints');
