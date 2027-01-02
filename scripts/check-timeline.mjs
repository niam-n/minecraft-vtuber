// node scripts/check-timeline.mjs: recording edits (split, cut, trim, move), pose blending and WAV files.
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The package is CommonJS for Node, so load a .mjs copy of the browser module.
const copy = new URL('./.timeline-check.mjs', import.meta.url);
fs.copyFileSync(new URL('../src/timeline.js', import.meta.url), copy);
const T = await import(copy).finally(() => fs.rmSync(copy));

const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: got ${a}, want ${b}`);
const one = [{ in: 0, out: 10, at: 0 }];

// Split: two clips that play the same source back to back.
const s = T.split(one, 4);
assert.deepEqual(s, [{ in: 0, out: 4, at: 0 }, { in: 4, out: 10, at: 4 }]);
assert.deepEqual(T.split(one, 0), one, 'split at an edge changes nothing');
assert.deepEqual(T.clipAt(s, 5), { i: 1, src: 5 });

// Cut a range: what follows moves left; trim start / end are cuts to the edges.
const c = T.cut(one, 2, 5);
assert.deepEqual(c, [{ in: 0, out: 2, at: 0 }, { in: 5, out: 10, at: 2 }]);
near(T.duration(c), 7, 'cut duration');
assert.deepEqual(T.clipAt(c, 3), { i: 1, src: 6 });
assert.deepEqual(T.cut(one, 0, 3), [{ in: 3, out: 10, at: 0 }], 'trim start');
assert.deepEqual(T.cut(one, 8, Infinity), [{ in: 0, out: 8, at: 0 }], 'trim end');
assert.deepEqual(T.cut(c, 1, 3), [{ in: 0, out: 1, at: 0 }, { in: 6, out: 10, at: 1 }], 'cut across two clips');

// Move: leaves a gap, goes on top, never before 0.
const m = T.move(s, 0, 12);
assert.deepEqual(m, [{ in: 4, out: 10, at: 4 }, { in: 0, out: 4, at: 12 }]);
assert.equal(T.clipAt(m, 2), null, 'gap');
near(T.duration(m), 16, 'moved duration');
assert.equal(T.move(s, 1, -3)[1].at, 0);
const over = T.move(s, 0, 5);   // covers the other clip from 5 to 9
assert.deepEqual(T.clipAt(over, 6), { i: 1, src: 1 });

// Undo is the app keeping the old arrays: edits never change their input.
const before = JSON.stringify(s);
T.cut(s, 1, 2); T.split(s, 2); T.move(s, 0, 3);
assert.equal(JSON.stringify(s), before);

// Pose blending: numbers between frames, quaternions stay unit length (and go the short way), steps hold.
const q = (z) => [0, 0, Math.sin(z / 2), Math.cos(z / 2)];
const frames = [
  { t: 0, headYaw: 0, mouthLevel: 0, blinkL: false, arms: { left: { q: q(0), w: 0 } } },
  { t: 1, headYaw: 1, mouthLevel: 2, blinkL: true, arms: { left: { q: q(1).map((v) => -v), w: 1 } } },
];
const mid = T.sample(frames, 0.5);
near(mid.headYaw, 0.5, 'yaw'); near(mid.arms.left.w, 0.5, 'arm weight');
assert.equal(mid.mouthLevel, 0); assert.equal(mid.blinkL, false);
near(Math.hypot(...mid.arms.left.q), 1, 'unit quaternion');
near(2 * Math.atan2(mid.arms.left.q[2], mid.arms.left.q[3]), 0.5, 'halfway rotation');
assert.equal(T.sample(frames, 5).headYaw, 1, 'after the end: the last frame');
assert.equal(T.sample(frames, -1).headYaw, 0, 'before the start: the first frame');

// Flatten: the edited motion in timeline time, for the JSON export.
const flat = T.flatten(frames, [{ in: 0.5, out: 1, at: 0 }], 10);
assert.equal(flat.length, 5);
near(flat[0].headYaw, 0.5, 'first flattened frame'); near(flat[0].t, 0, 'starts at 0');

// Imported frames: a file can't put the wrong types into the pose (packPose would throw every frame).
assert.equal(T.cleanFrame({ headYaw: 1 }), null, 'no time');
const bad = T.cleanFrame({ t: 1, headYaw: 'x', mouthLevel: 7, arms: { left: { q: [1, 2], w: '1' } }, expr: { smile: 0.5, x: 'y' }, evil: 1 });
assert.deepEqual(bad.arms.left, { q: [0, 0, 0, 1], qe: [0, 0, 0, 1], w: 0, seen: false });
assert.equal(bad.headYaw, 0); assert.equal(bad.mouthLevel, 0); assert.deepEqual(bad.expr, { smile: 0.5 }); assert.ok(!('evil' in bad));
assert.deepEqual(T.cleanFrame(flat[0]).arms.left.q, flat[0].arms.left.q, 'an exported frame survives');

// Audio follows the same clips; gaps are silent.
const pcm = Float32Array.from({ length: 10 }, (_, i) => i / 10);
assert.deepEqual([...T.renderPCM(pcm, 1, c)], [0, 0.1, 0.5, 0.6, 0.7, 0.8, 0.9].map(Math.fround));
assert.deepEqual([...T.renderPCM(pcm, 1, [{ in: 0, out: 2, at: 3 }])], [0, 0, 0, 0, 0.1].map(Math.fround));

// WAV: a valid 16-bit mono header and clipped samples.
const wav = new DataView(T.encodeWAV(Float32Array.of(0, 0.5, -2), 48000));
const tag = (o) => String.fromCharCode(...new Uint8Array(wav.buffer, o, 4));
assert.equal(tag(0), 'RIFF'); assert.equal(tag(8), 'WAVE'); assert.equal(tag(36), 'data');
assert.equal(wav.getUint32(4, true), wav.byteLength - 8);
assert.equal(wav.getUint32(24, true), 48000); assert.equal(wav.getUint16(34, true), 16); assert.equal(wav.getUint32(40, true), 6);
assert.deepEqual([wav.getInt16(44, true), wav.getInt16(46, true), wav.getInt16(48, true)], [0, 16383, -32767]);
// Video sizes: presets, custom (kept even and in range, for MP4), and the window's own size.
assert.equal(T.videoSize({ size: '' }), null);
assert.equal(T.videoSize(), null);
assert.deepEqual(T.videoSize({ size: '1920x1080' }), [1920, 1080]);
assert.deepEqual(T.videoSize({ size: '1080x1920' }), [1080, 1920]);
assert.deepEqual(T.videoSize({ size: 'custom', width: 801, height: '599' }), [802, 600]);
assert.deepEqual(T.videoSize({ size: 'custom', width: 99999, height: -5 }), [T.MAX_VIDEO, 64]);
assert.deepEqual(T.videoSize({ size: 'custom', width: 'abc', height: 720 }), [64, 720]);
assert.ok(T.VIDEO_SIZES.every(([, v]) => v === '' || v === 'custom' || T.videoSize({ size: v })), 'every preset parses');
// Emotes follow the edits: a cut removes the ones inside it, a moved clip takes its emotes along.
{
  const emotes = [{ t: 1, id: 'heart' }, { t: 5, id: 'anger' }, { t: 8, id: 'music' }];
  assert.deepEqual(T.placeEmotes(emotes, one).map((e) => [e.at, e.id]), [[1, 'heart'], [5, 'anger'], [8, 'music']]);
  const cutClips = T.cut(one, 4, 6);   // removes 4-6 s: anger goes, music moves 2 s earlier
  assert.deepEqual(T.placeEmotes(emotes, cutClips).map((e) => [+e.at.toFixed(6), e.id]), [[1, 'heart'], [6, 'music']]);
  const moved = T.move(T.split(one, 3), 1, 20);   // the part from 3 s now starts at 20 s
  assert.deepEqual(T.placeEmotes(emotes, moved).map((e) => [+e.at.toFixed(6), e.id]), [[1, 'heart'], [22, 'anger'], [25, 'music']]);
  assert.deepEqual(T.placeEmotes(undefined, one), []);   // takes from before emotes were recorded
  assert.deepEqual(T.cleanEmotes([{ t: 2, id: 'x' }, { t: -1, id: 'y' }, { t: 1, id: 5 }, null, { t: 0.5, id: 'z', extra: 1 }]), [{ t: 0.5, id: 'z' }, { t: 2, id: 'x' }]);
}
// OBS overlay: poses made 1 ms apart in pairs every 30 ms (what a game running did to the control page) must still
// move the model evenly when drawn at 60 fps. Drawing the newest pose repeated a frame, then jumped.
{
  const yaw = (t) => Math.sin(t * 3);   // a head turning, in control-page seconds
  const sent = [];
  for (let t = 10; t < 13; t += 0.031) sent.push(t, t + 0.001);
  const steps = (pick) => {
    const out = [];
    let i = 0, prev = null;
    for (let now = 500.3; now < 503; now += 1 / 60) {   // the overlay's clock: another origin, 2 ms trip
      while (i < sent.length && sent[i] + 490 + 0.002 <= now) pick.push({ type: 'pose', t: sent[i], headYaw: yaw(sent[i]) }, sent[i++] + 490.002);
      const p = pick.at(now);
      if (now > 501 && prev) out.push(Math.abs(p.headYaw - prev.headYaw) * 60);   // speed, once settled
      prev = p;
    }
    return out;
  };
  const newest = { last: null, push(m) { this.last = m; }, at() { return this.last; } };
  const speedRange = (s) => [Math.min(...s), Math.max(...s)];
  const [naiveLo] = speedRange(steps(newest));
  assert.equal(naiveLo, 0, 'drawing the newest pose freezes some frames (else this test shows nothing)');
  const buf = new T.PoseBuffer(), s = steps(buf);
  const frozen = s.filter((v) => v < 1e-6).length;
  assert.equal(frozen, 0, 'no frozen frames');
  // Even motion: each frame's speed within 10% of what the real head did (|3 cos 3t| changes slowly).
  let t = 0;
  for (let now = 501 + 1 / 60, k = 0; k < s.length; k++, now += 1 / 60) {
    const want = Math.abs(3 * Math.cos(3 * (now - 490 - 0.002 - buf.delay))), got = s[k];
    if (want > 1) assert.ok(Math.abs(got - want) < 0.1 * want + 0.05, `frame ${k}: speed ${got.toFixed(3)}, want ${want.toFixed(3)}`), t++;
  }
  assert.ok(t > 60, 'checked enough moving frames');
  assert.ok(buf.delay > 0.03 && buf.delay <= 0.1, `plays ${(buf.delay * 1000).toFixed(0)} ms late: just over the 30 ms waits`);
  // A reloaded control page starts another clock: start over instead of waiting for its poses' time to come.
  buf.push({ t: 3, headYaw: 0.5 }, 503.01);
  assert.equal(buf.at(503.02).headYaw, 0.5);
  // Out of order (the hosted live channel): an older pose is ignored.
  buf.push({ t: 3.02, headYaw: 0.7 }, 503.03); buf.push({ t: 3.01, headYaw: -9 }, 503.031);
  assert.ok(buf.frames.every((f) => f.headYaw !== -9));
}
console.log('ok: timeline edits, pose blending, OBS pose playback, WAV');
