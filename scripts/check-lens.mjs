// node scripts/check-lens.mjs: an agent looks into the lens only when it is ahead and nothing else is on, and a camera that peeks for too long is sent back.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Facing, Glance, lensFrom, Patience, peeking, turnHead } from '../src/lens.mjs';

const copy = new URL('./.lens-check.mjs', import.meta.url);   // the package is CommonJS for Node
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8').replace(/^import .* from '\.\/\w+\.js';$/gm, ''));
const { CAMERA_PRESETS, Stage } = await import(copy).finally(() => fs.rmSync(copy));

const V = (...p) => new THREE.Vector3(...p), HEAD = V(0, 28, 0), HOME = { pos: [28, 24, 76], target: [0, 16, 0] };   // main.js: siteSettings
const body = { hips: V(0, 11, 0), chest: V(0, 19, 0), front: V(0, 0, 1) };
const look = (pos, target, aspect = 16 / 9) => {
  const camera = new THREE.PerspectiveCamera(30, aspect, 0.5, 1000);
  camera.position.set(...pos); camera.lookAt(...target);
  return peeking(camera, camera.position, body);
};

// ---- where a camera may be
for (const aspect of [16 / 9, 9 / 19.5]) {
  for (const [name, { pos, target }] of Object.entries({ ...CAMERA_PRESETS, HOME })) assert.equal(look(pos, target, aspect), null, `${name} is a fair view`);
  for (let a = 0; a < 360; a += 15) {
    const [x, z] = [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)];
    for (const [y, d] of [[60, 60], [30, 40], [16, 80], [4, 90]]) assert.equal(look([x * d, y, z * d], [0, 16, 0], aspect), null, `all of it, from ${a} degrees, ${y} up, ${d} away`);
    assert.equal(look([x * 25, 1, z * 25], [0, 14, 0], aspect), 'below', `from the floor, ${a} degrees`);
    assert.equal(look([x * 40, -30, z * 40], [0, 16, 0], aspect), 'below', `through the floor, ${a} degrees`);
    assert.equal(look([x * 14, 13, z * 14], [0, 11, 0], aspect), 'close', `the hips fill the picture, ${a} degrees`);
  }
}
assert.equal(look([0, 20, 16], [0, 19, 0]), 'close', 'the chest fills the picture');
assert.equal(look([0, 20, -16], [0, 19, 0]), null, 'the hair on the back may be looked at');
assert.equal(look([0, 28, 14], [0, 28, 0]), null, 'so may the face');
assert.equal(look([14, 8, 0], [0, 3, 0]), null, 'and the boots');
assert.equal(look([16, 7, 4], [2, 5, 0]), null, 'and the stocking');
assert.equal(look([0, 14, 12], [0, 28, 0]), null, 'the face from below, the hips not in the picture');

// ---- how long
const patience = new Patience(), run = (bad, secs) => { let over = 0; for (let i = 0; i < Math.round(secs * 60); i++) over += patience.update(1 / 60, bad); return over; };
assert.equal(run('below', 4.9), 0, 'not before 5 seconds');
assert.equal(run('below', 0.2), 1, 'then once');
assert.equal(run('below', 4.8), 0, 'and it begins anew');
assert.equal(run(null, 5), 0); assert.equal(run('close', 4.9), 0, 'looking elsewhere for a while is forgiven');
assert.equal(run(null, 0.5) + run('close', 0.9), 1, 'a moment elsewhere is not');

// ---- the way back
const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 1000), stage = Object.assign(Object.create(Stage.prototype), { camera, held: true, locked: false, own: true, framing: V(), controls: { target: V(0, 12, 0), enabled: true, update() {} } });
camera.position.set(-10, -20, -40);
stage.glideTo(HOME);
assert.deepEqual(stage.bound().toArray(), HOME.pos, 'on its way there it counts as being there');
let last = camera.position.clone();
for (let i = 0; i < 90; i++) {
  stage.glideOn(1 / 60);
  assert.ok(camera.position.distanceTo(last) < 6, 'no jump');
  assert.ok(Math.hypot(camera.position.x, camera.position.z) > 20, 'not through the model');
  last = camera.position.clone();
}
assert.ok(camera.position.distanceTo(V(...HOME.pos)) < 0.01 && stage.controls.target.distanceTo(V(...HOME.target)) < 0.01, 'home');
assert.equal(stage.controls.enabled, false, 'still dragging: it stays there');
stage.held = false; stage.glideOn(1 / 60);
assert.ok(stage.bound().distanceTo(camera.position) < 1e-9);
assert.ok(stage.controls.enabled && !stage.glide, 'let go: the camera is the visitor\'s again');

// ---- turning to it
const facing = new Facing(), turn = (eye, secs) => { facing.aim(V(...eye), V()); let most = 0; for (let i = 0; i < secs * 60; i++) { const was = facing.yaw; facing.update(1 / 60); most = Math.max(most, Math.abs(facing.yaw - was)); } return most; };
const toward = (x, z) => Math.sin(facing.yaw) * x + Math.cos(facing.yaw) * z;   // 1: it faces that way
assert.equal(facing.update(1 / 60), 0, 'it stands as at first until it is told to turn');
turn([60, 20, 0], 2); assert.ok(toward(1, 0) > 0.9999, 'to its left');
turn([0, 90, 0.5], 1); assert.ok(toward(1, 0) > 0.9999, 'not to a camera right above it');
assert.ok(turn([-10, 20, -60], 2) < 0.12, 'smoothly'); assert.ok(toward(-10 / Math.hypot(10, 60), -60 / Math.hypot(10, 60)) > 0.9999);
const before = facing.yaw; turn([10, 20, -60], 2); assert.ok(Math.abs(facing.yaw - before) < 0.4, 'the short way round');

// ---- into the lens
const lens = (...eye) => lensFrom(V(...eye), HEAD);
assert.ok(lens(...HOME.pos).ahead && lens(0, 28, 60).ahead);
for (const eye of [[60, 28, 0], [-60, 28, 10], [0, 28, -60], [0, 90, 50], [0, -30, 50]]) assert.ok(!lens(...eye).ahead, `not ahead: ${eye}`);
const at = lens(20, 38, 60), to = V(0, 0, 1).applyEuler(new THREE.Euler(at.pitch, at.yaw, 0, 'YXZ'));
assert.ok(to.distanceTo(V(20, 10, 60).normalize()) < 1e-6, 'the face points at the lens');
const Q = (...e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), torso = Q(0.2, -0.5, 0.1), faces = (head) => V(0, 0, 1).applyQuaternion(torso.clone().multiply(head));
for (const w of [0, 0.5, 1]) {
  const head = Q(0.1, 0.3, 0), was = faces(head), start = was.angleTo(to);
  turnHead(head, torso, { ...at, w });
  if (w === 1) assert.ok(faces(head).distanceTo(to) < 1e-6, 'on a turned torso the face points at the lens, too');
  else assert.ok(w ? faces(head).angleTo(to) < start * 0.7 : faces(head).distanceTo(was) < 1e-9, 'part of the way, or none');
}
const spell = (glance, secs, where, free) => Array.from({ length: secs * 60 }, () => glance.update(1 / 60, where, free)?.w || 0);
const w = spell(new Glance(), 600, at, true), looks = w.filter((k, i) => k > 0 && !w[i - 1]).length;
assert.ok(looks > 40 && looks < 110, `${looks} looks in 10 minutes`);
assert.ok(Math.max(...w) === 1 && w.every((k, i) => !i || Math.abs(k - w[i - 1]) < 0.12), 'all the way, and smoothly');
const share = w.filter((k) => k > 0.5).length / w.length;
assert.ok(share > 0.15 && share < 0.5, `into the lens ${Math.round(share * 100)}% of the time`);
assert.equal(Math.max(...spell(new Glance(), 120, at, false)), 0, 'never during another movement');
assert.equal(Math.max(...spell(new Glance(), 120, lens(0, 28, -60), true)), 0, 'never over its shoulder');
for (const [where, free] of [[at, false], [lens(0, 28, -60), true]]) {
  const glance = new Glance();
  while (glance.k < 1) glance.update(1 / 60, at, true);
  assert.equal(spell(glance, 1, where, free)[17], 0, 'it looks away at once when that changes');
}
console.log(`ok: ${looks} looks into the lens in 10 minutes, ${Math.round(share * 100)}% of the time; peeking is over after 5 seconds`);
