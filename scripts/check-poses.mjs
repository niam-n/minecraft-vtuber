// node scripts/check-poses.mjs: every built-in pose points the arms where it says.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module.
const copy = new URL('./.poses-check.mjs', import.meta.url);
fs.copyFileSync(new URL('../src/poses.js', import.meta.url), copy);
const { POSES, aim, PosePlayer, hotkey, isGlobalKey, otherAppsKey, capturePose } = await import(copy).finally(() => fs.rmSync(copy));

const DOWN = new THREE.Vector3(0, -1, 0);
const q = new THREE.Quaternion(), qe = new THREE.Quaternion();
const close = (a, b, what) => assert.ok(a.distanceTo(b) < 1e-4, `${what}: got ${a.toArray()}, want ${b.toArray()}`);
for (const p of POSES) {
  for (const t of [0, 0.3, 1.7]) {
    const { upper, fore } = p.right(t);
    aim(upper, fore, true, q, qe);
    close(DOWN.clone().applyQuaternion(q), upper.clone().normalize(), `${p.id} upper arm`);
    close(DOWN.clone().applyQuaternion(qe).applyQuaternion(q), fore.clone().normalize(), `${p.id} forearm`);
    aim(upper, fore, false, q, qe);
    assert.ok(Number.isFinite(q.x) && qe.equals(new THREE.Quaternion()), `${p.id} no-elbow arm`);
  }
}
// Switching a pose on, then off, blends in and fully out.
const player = new PosePlayer();
const settings = { tracking: { bodyFollow: 0.3 }, model: { elbows: true } };
const pose = () => ({ headYaw: 0, headRoll: 0, lean: 0, mouthLevel: 0, arms: { left: { q: new THREE.Quaternion(), qe: new THREE.Quaternion(), w: 0 }, right: { q: new THREE.Quaternion(), qe: new THREE.Quaternion(), w: 0 } } });
player.toggle('behindHead');
let p;
for (let i = 0; i < 30; i++) p = player.apply(pose(), settings, 1 / 60, i / 60);
assert.equal(p.arms.left.w, 1); assert.equal(p.arms.right.w, 1); assert.equal(p.mouthLevel, 2);
player.toggle('behindHead');
for (let i = 0; i < 30; i++) p = player.apply(pose(), settings, 1 / 60, i / 60);
assert.equal(p.arms.left.w, 0); assert.equal(p.mouthLevel, 0); assert.equal(player.def, null);
// The tracked pose is the filter's state, reused every frame: a pose must not change it.
const tracked = pose();
player.toggle('wave');
for (let i = 0; i < 60; i++) p = player.apply(tracked, settings, 1 / 60, i / 60);
assert.equal(tracked.headRoll, 0);
assert.ok(Math.abs(p.headRoll + 0.15) < 1e-9, `wave head tilt ${p.headRoll}`);
// Your own pose: capture the tracked arms (with the body turned), play it back: the arms end up where they were.
{
  const s2 = { tracking: { bodyFollow: 0.5 }, model: { elbows: true } };
  const tr = { headYaw: 0.4, headRoll: 0.2, lean: 0.1, mouthLevel: 0, arms: {
    left: { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.2, -1.1)), qe: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0)), w: 1, seen: true },
    right: { q: new THREE.Quaternion(), qe: new THREE.Quaternion(), w: 0, seen: false } } };
  const arms = capturePose(tr, s2);
  assert.ok(arms.left && !arms.right, 'only the tracked arm is saved');
  const mine = { id: 'mine', label: 'Mine', arms };
  const pl = new PosePlayer(() => [...POSES, mine]);
  pl.toggle('mine');
  let out;
  for (let i = 0; i < 30; i++) out = pl.apply(tr, s2, 1 / 60, i / 60);
  const a = out.arms.left, want = tr.arms.left;
  close(DOWN.clone().applyQuaternion(a.q), DOWN.clone().applyQuaternion(want.q), 'saved upper arm');
  close(DOWN.clone().applyQuaternion(a.qe).applyQuaternion(a.q), DOWN.clone().applyQuaternion(want.qe).applyQuaternion(want.q), 'saved forearm');
  assert.equal(out.arms.right, tr.arms.right, 'the untracked arm is left alone');
  assert.equal(capturePose({ ...tr, arms: { left: { ...tr.arms.left, w: 0 }, right: tr.arms.right } }, s2), null);
}
// Pose hotkeys: key presses -> Electron accelerators; only combos (and F13-F24) are global.
const key = (code, mods = {}) => hotkey({ code, key: '', ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...mods });
assert.equal(key('Digit1', { ctrlKey: true, shiftKey: true, altKey: true }), 'Ctrl+Shift+Alt+1');
assert.equal(key('KeyW', { metaKey: true }), 'Super+W');
assert.equal(key('Numpad3', { ctrlKey: true }), 'Ctrl+num3');
assert.equal(key('Digit1', { shiftKey: true, key: '!' }), 'Shift+1');   // by key position, not the typed '!'
assert.equal(key('KeyA'), 'A');
assert.equal(key('Minus', { key: '-' }), '-');
assert.equal(key('ControlLeft', { ctrlKey: true, key: 'Control' }), null);   // only a modifier so far
assert.ok(isGlobalKey('Ctrl+Shift+Alt+1') && isGlobalKey('F13') && isGlobalKey('Alt+F') && isGlobalKey('Shift+Alt+1') && isGlobalKey('Super+W') && isGlobalKey('Shift+F13'));
// Shift alone would take capital letters (and '!') from every other app.
assert.ok(!isGlobalKey('Shift+1') && !isGlobalKey('Shift+R') && !isGlobalKey('1') && !isGlobalKey('A') && !isGlobalKey('F5') && !isGlobalKey('') && !isGlobalKey(undefined));
assert.deepEqual(['1', 'R', 'Shift+R', 'num1'].map((k) => otherAppsKey(k, 'Ctrl+Shift')), ['Ctrl+Shift+1', 'Ctrl+Shift+R', 'Ctrl+Alt+Shift+R', 'Ctrl+Alt+num1'], 'R and Shift+R stay apart; the number pad never with Shift');
// Every default hotkey (1-8, Q-I, Shift+R) works in other apps, never by taking the plain key from them.
assert.deepEqual(['1', 'W', 'Shift+R', 'num1', 'F5'].map((k) => otherAppsKey(k, 'Alt')), ['Alt+1', 'Alt+W', 'Alt+Shift+R', 'Alt+num1', 'Alt+F5']);
assert.equal(otherAppsKey('1', 'Ctrl+Alt'), 'Ctrl+Alt+1');
assert.deepEqual([otherAppsKey('1', 'plain'), otherAppsKey('1', ''), otherAppsKey('1', 'Hyper'), otherAppsKey('', 'Alt'), otherAppsKey(undefined, 'plain')], ['1', '', '', '', '']);
assert.deepEqual([otherAppsKey('Ctrl+1', ''), otherAppsKey('F13', 'Alt')], ['Ctrl+1', 'F13'], 'combos work as they are');
assert.equal(otherAppsKey('F4', 'Alt'), '', 'Alt+F4 stays Close');
console.log(`ok: ${POSES.length} poses`);
