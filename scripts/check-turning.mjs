// node scripts/check-turning.mjs: an agent turns round on its feet, and points at what it says, wherever that is and wherever the visitor is.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fastest, marks } from '../src/agent.mjs';
import { THINGS } from '../src/things.mjs';
import { legTo, pointing, standTo, turnBy, Turner } from '../src/turning.mjs';

const copy = new URL('./.turning-check.mjs', import.meta.url);   // the package is CommonJS for Node
fs.writeFileSync(copy, fs.readFileSync(new URL('../src/office-data.js', import.meta.url)));
const { QUADS, SIDES } = await import(copy).finally(() => fs.rmSync(copy));

const V = (...p) => new THREE.Vector3(...p), UP = V(0, 1, 0), deg = (r) => (r * 180) / Math.PI, rad = (d) => (d * Math.PI) / 180, FPS = 60;

// ---- Turning round
for (const [from, to] of [[0, 90], [0, 180], [90, -30], [-170, 170], [0, 60], [0, -26], [40, -100]]) {
  const turner = new Turner(), what = `${from} to ${to} degrees`;
  turner.aim(rad(from)); for (let i = 0; i < 200; i++) turner.update(1 / FPS);
  let was = turner.update(1 / FPS), steps = 0, secs = 0, order = [];
  assert.ok(Math.abs(turnBy(rad(from), was.yaw + was.head)) < 0.02, `${what}: it began there`);
  const far = Math.abs(turnBy(was.yaw, rad(to))), small = far < rad(25), hips = turner.aim(rad(to));
  for (let i = 0; i < 3 * FPS; i++) {
    const now = turner.update(1 / FPS), world = (s) => s.feet.map((f) => s.yaw + f.yaw);
    for (const k of ['yaw', 'chest', 'head']) assert.ok(Math.abs(now[k] - was[k]) < rad(14), `${what}: ${k} jumps`);
    assert.ok(now.feet.filter((f) => f.y > 0).length < 2, `${what}: one foot at a time`);
    if (now.w === 1 && was.w === 1) world(now).forEach((yaw, k) => { if (!now.feet[k].y && !was.feet[k].y) assert.ok(Math.abs(yaw - world(was)[k]) < 1e-9, `${what}: a foot slides`); });
    if (now.w === 1) assert.ok(Math.max(...now.feet.map((f) => Math.abs(f.yaw))) < rad(75), `${what}: a leg is wrung`);
    now.feet.forEach((f, k) => { if (f.y > 0 && !was.feet[k].y) steps++; });
    if (Math.abs(turnBy(now.yaw + now.head, rad(to))) > 0.03) order.head = i;
    if (Math.abs(now.yaw - hips) > 0.03) { order.hips = i; secs = i / FPS; }
    was = now;
  }
  assert.ok(Math.abs(turnBy(was.yaw + was.head, rad(to))) < 1e-6, `${what}: the face is there`);
  assert.ok(small ? steps === 0 : Math.abs(turnBy(was.yaw, rad(to))) < 1e-6 && steps >= 2 && steps <= 5, `${what}: ${steps} steps`);
  assert.ok(small || order.head < order.hips, `${what}: the head comes first`);
  assert.ok(was.w === 0 && secs < 1.5, `${what}: ${secs} s`);
}
{ const turner = new Turner(); assert.equal(turner.aim(rad(20)), 0, 'a little to the side: the feet stay'); assert.equal(turner.aim(rad(20)), 0); for (let i = 0; i < 90; i++) turner.update(1 / FPS); assert.equal(turner.steps.length, 0); assert.equal(turner.aim(rad(15), true), 0); for (let i = 0; i < 90; i++) turner.update(1 / FPS); assert.deepEqual([turner.head, turner.chest], [0, 0], 'straight: as the hips are'); }
{   // Somewhere else, half way: no jump
  const turner = new Turner(); turner.aim(rad(170)); let was = turner.update(1 / FPS);
  for (let i = 0; i < 240; i++) { if (i === 25) turner.aim(rad(-60)); if (i === 50) turner.aim(rad(30)); const now = turner.update(1 / FPS); for (const k of ['yaw', 'chest', 'head']) assert.ok(Math.abs(now[k] - was[k]) < rad(14)); now.feet.forEach((f, k) => assert.ok(Math.abs(f.y - was.feet[k].y) < 0.6, 'a foot falls')); was = now; }
  assert.ok(Math.abs(turnBy(was.yaw + was.head, rad(30))) < 1e-6);
}
for (const side of [-1, 1]) for (const yaw of [0, 0.6, -0.6]) for (const y of [0, 1.7]) for (const hip of [V(), V(0.6, -0.5, 0), V(0, -2, 0.5)]) {   // the foot is where it was put
  const body = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0.1, -0.05)), joint = V(side * 2, 0, 0).applyQuaternion(body).add(hip).add(V(0, 12, 0));
  const to = V(side * 2, y, 0).applyAxisAngle(UP, yaw), { q, e } = legTo(body, joint, to, V(0, 0, 1).applyAxisAngle(UP, yaw));
  const foot = V(0, -6.5, 0).applyQuaternion(new THREE.Quaternion().fromArray(e)).add(V(0, -5.5, 0)).applyQuaternion(new THREE.Quaternion().fromArray(q)).applyQuaternion(body).add(joint);
  assert.ok(foot.distanceTo(to) < 0.25, `foot ${foot.toArray().map((x) => x.toFixed(2))}, not ${to.toArray()}`);
}

// ---- Something stands where THINGS says
const near = ([x, y, z]) => {
  let best = Infinity;
  for (let k = 0; k < QUADS.length; k += 9) {
    const [, side, a, b, c, w, h] = QUADS.slice(k, k + 7), [, right, up] = SIDES[side], from = V(x - a, y - b, z - c), r = V(...right), u = V(...up);
    const i = THREE.MathUtils.clamp(from.dot(r), 0, w), j = THREE.MathUtils.clamp(from.dot(u), 0, h);
    best = Math.min(best, from.sub(r.multiplyScalar(i)).sub(u.multiplyScalar(j)).length());
  }
  return best;
};
for (const [name, at] of Object.entries(THINGS)) assert.ok(near(at) < 3.5, `${name}: nothing there, ${near(at).toFixed(1)} away`);

// ---- Pointing
let worst = 0, most = 0, shy = 0;
for (const [name, at] of Object.entries(THINGS)) for (let a = -180; a < 180; a += 30) {
  const thing = V(...at), guest = V(Math.sin(rad(a)) * 80, 26, Math.cos(rad(a)) * 80), way = (v) => Math.atan2(v.x, v.z), what = `${name}, the visitor at ${a}`;
  const yaw = standTo(way(guest), way(thing)), turned = Math.abs(turnBy(way(guest), yaw)), place = thing.clone().applyAxisAngle(UP, -yaw), eye = turnBy(yaw, way(guest));
  assert.ok(turned < rad(31), `${what}: turns away ${deg(turned)} degrees`);
  for (const [secs, turning] of [[0, 0], [6, 1.2]]) {
    const move = pointing(place, { yaw: eye, pitch: 0.05 }, secs, turning), whole = (move.n - 1) / move.fps, hit = Math.max(0.5, turning * 0.9);
    assert.ok(whole >= Math.max(secs, 2.8) - 0.05 && whole < Math.max(secs, 4.1) + 0.05, `${what}: ${whole} s`);
    assert.ok(fastest(move) < 260, `${what}: a blur, ${fastest(move)} px a second`);
    const at = (t) => marks(move, Math.round(t * move.fps)), read = (k, t) => { const { v } = move.tracks[k], i = v.length === 4 ? 0 : Math.round(t * move.fps) * 4; return new THREE.Quaternion().fromArray(v.slice(i, i + 4)); };
    for (const t of [hit + 0.05, hit + 0.75, whole - 0.6]) {
      const hand = place.x > 0 && way(place) > 0.1 ? 'lh' : 'rh', side = hand === 'lh' ? 1 : -1;
      const { v: p } = move.tracks.rp, i = p.length === 3 ? 0 : Math.round(t * move.fps) * 3, hip = V(p[i], p[i + 1] + 12, p[i + 2]);
      const shoulder = V(side * 6, 10, 0).applyQuaternion(read('tq', t)).applyQuaternion(read('rq', t)).add(hip), off = at(t)[hand].clone().sub(shoulder).angleTo(place.clone().sub(shoulder));
      const beyond = Math.max(0, Math.abs(deg(way(place))) - Math.min(112, 130 - Math.abs(deg(eye))));   // right behind it: at a slant
      if (!beyond) worst = Math.max(worst, deg(off));
      assert.ok(beyond ? beyond < 51 : off < rad(6), `${what}: ${deg(off).toFixed(1)} degrees off at ${t} s`);
      const seen = (v) => v.clone().applyAxisAngle(UP, -eye).x, rel = Math.abs(deg(turnBy(way(guest), way(thing))));   // as the visitor sees it: how far to a side
      if (rel > 50) assert.ok(Math.abs(seen(at(t)[hand])) > 8 && (rel > 170 || Math.sign(seen(at(t)[hand])) === Math.sign(seen(place))), `${what}: the arm is hidden, ${seen(at(t)[hand]).toFixed(1)}`);
    }
    const face = (t) => V(0, 0, 1).applyQuaternion(read('hq', t)).applyQuaternion(read('rq', t));
    assert.ok(Math.abs(turnBy(way(face(hit + 0.5)), way(place))) < rad(70), `${what}: does not look its way`);
    shy = Math.max(shy, deg(Math.abs(turnBy(way(face(whole - 0.6)), eye))));
  }
  most = Math.max(most, deg(turned));
}
assert.ok(shy < 5, `looks past the visitor by ${shy} degrees`);
console.log(`ok: turns round on its feet; points at ${Object.keys(THINGS).length} things with the visitor on 12 sides, at most ${worst.toFixed(1)} degrees off (at a slant when they are right behind), turning away by ${most.toFixed(0)} at most`);
