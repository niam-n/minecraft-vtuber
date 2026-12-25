// node scripts/build-moves.mjs <folder>: turns animation files into src/moves-data.js, the avatar's movements.
// <folder>/emotecraft/*.json: Emotecraft emotes (github.com/KosmX/Emotecraft-emotes, CC0).
// <folder>/quaternius/lib.gltf + .bin, <folder>/quaternius2/lib.glb: Quaternius's Universal Animation Library 1 and 2,
// free versions (CC0). Clips are found by name in either one, so a movement can use both.
// (The app's own movements need no files and are not made here: src/moves-own.mjs.)
// Which ones, and what they're called: moves-list.json (clips: played one after the other; intro: how many of them
// come before the part that repeats; hold: stays in its last pose until it's turned off; once: ends by itself though the
// emote repeats; start, lead: seconds an emote or a clip takes from standing to its first pose; rise: pixels higher; leap: [from, to, height], off the
// ground between two moments, in seconds; stay: walks nowhere; fps: more poses, for fast ones).
// With --all, every one it finds goes to <folder>/all-moves.js instead.
//
// A movement is a list of poses, fps per second, in the avatar's own space (model.js): y up, the character
// faces +z, its right side is at -x, pixels. Tracks, each { c: numbers per pose, v: [...] } (one pose = it never changes):
//   rp, rq      the whole body: moved by, and turned around the hips
//   tq, hq      torso and head (rotations as quaternions, in the turned body's space)
//   raq lae ... right / left arm: q from the shoulder (in the torso's space), e elbow, p moved by
//   rlq rle ... right / left leg: q from the hip, e knee, p moved by
import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { leadTo, lift, pack } from '../src/choreo.mjs';

const LIST = JSON.parse(fs.readFileSync(new URL('./moves-list.json', import.meta.url), 'utf8'));
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), DOWN = V(0, -1, 0);
const rot = (axis, a) => Q().setFromAxisAngle(axis, a);

// ---- Emotecraft: angles per part in Minecraft's model space (y down, facing -z), 20 poses a second.
// How the mod plays them: github.com/KosmX/minecraftPlayerAnimator (KeyframeAnimationPlayer, PlayerRendererMixin).
const REST = { head: [0, 0, 0], rightArm: [-5, 2, 0], leftArm: [5, 2, 0], rightLeg: [-1.9, 12, 0.1], leftLeg: [1.9, 12, 0.1], body: [0, 0, 0] };
const EASE = {
  LINEAR: (f) => f, CONSTANT: () => 0,
  INQUAD: (f) => f * f, OUTQUAD: (f) => 1 - (1 - f) ** 2, INOUTQUAD: (f) => (f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2),
  INSINE: (f) => 1 - Math.cos((f * Math.PI) / 2), OUTSINE: (f) => Math.sin((f * Math.PI) / 2), INOUTSINE: (f) => (1 - Math.cos(f * Math.PI)) / 2,
};
function emotecraft(file, start) {
  const e = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).emote, parts = {};
  const late = start ? start * 20 - Math.min(...e.moves.map((m) => m.tick)) : 0;
  const loop = String(e.isLoop) === 'true', end = e.endTick + late, back = loop ? e.returnTick + late : 0, begin = e.beginTick || 0;
  const degrees = e.degrees === undefined || String(e.degrees) === 'true';
  for (const m of e.moves) for (let [part, o] of Object.entries(m)) {
    if (!o || typeof o !== 'object') continue;
    if (part === 'torso') part = 'body';   // its name in files without a version
    if (!REST[part]) throw new Error(`${file}: unknown part ${part}`);
    const ease = EASE[String(m.easing || 'linear').toUpperCase().replace(/^EASE/, '')];
    if (!ease) throw new Error(`${file}: unknown easing ${m.easing}`);
    for (const [axis, value] of Object.entries(o)) {
      const angle = !/^[xyz]$/.test(axis), key = { tick: m.tick + late, value: value * (angle && degrees ? Math.PI / 180 : 1), ease };
      const keys = ((parts[part] ||= {})[axis] ||= []);
      keys.push(key);
      if (angle && m.turn) keys.push({ ...key, value: key.value + Math.PI * 2 * m.turn });
    }
  }
  for (const p of Object.values(parts)) for (const k of Object.values(p)) k.sort((a, b) => a.tick - b.tick);
  const at = (part, axis, tick, looped) => {
    const keys = parts[part]?.[axis], rest = 'xyz'.includes(axis) ? REST[part]['xyz'.indexOf(axis)] : 0;
    if (!keys) return rest;
    const length = end - back + 1, before = keys.filter((k) => k.tick <= tick), after = keys.filter((k) => k.tick > tick);
    let a = before.at(-1), b = after[0];
    if (loop && looped && (!a || a.tick < back)) { const l = keys.at(-1); a = { ...l, tick: l.tick - length }; }
    a ||= { tick: begin, value: rest, ease: EASE.LINEAR };
    if (!b && loop) { const n = keys.find((k) => k.tick >= back); if (n) b = { ...n, tick: n.tick + length }; }
    if (!b || b.tick <= a.tick) return a.value;
    return a.value + (b.value - a.value) * a.ease(THREE.MathUtils.clamp((tick - a.tick) / (b.tick - a.tick), 0, 1));
  };
  const poses = [];
  for (let t = loop ? 0 : begin; t <= end; t++) {
    const p = {}, get = (part, axis) => at(part, axis, t, loop && t >= back);
    // Model space to ours: half a turn around x, so x stays and y and z change sign.
    const turn = (part) => rot(Z, -get(part, 'roll')).multiply(rot(Y, -get(part, 'yaw'))).multiply(rot(X, get(part, 'pitch')));
    const bend = (part) => { const a = get(part, 'axis'); return rot(V(Math.cos(a), 0, -Math.sin(a)), get(part, 'bend')); };
    const moved = (part) => { const [x, y, z] = REST[part]; return [get(part, 'x') - x, y - get(part, 'y'), z - get(part, 'z')]; };
    if (parts.body) {
      // The whole body, in blocks (one is 16 / 0.9375 pixels), y up, facing -z: half a turn around y.
      p.rp = [-get('body', 'x'), get('body', 'y'), -get('body', 'z')].map((v) => (v * 16) / 0.9375);
      p.rq = rot(Z, -get('body', 'roll')).multiply(rot(Y, get('body', 'yaw'))).multiply(rot(X, -get('body', 'pitch'))).toArray();
      p.tq = bend('body').toArray();
    }
    const torso = Q().fromArray(p.tq || [0, 0, 0, 1]);
    if (parts.head) { p.hq = torso.clone().multiply(turn('head')).toArray(); p.hp = moved('head'); }
    for (const [part, k] of [['rightArm', 'ra'], ['leftArm', 'la'], ['rightLeg', 'rl'], ['leftLeg', 'll']]) {
      if (!parts[part]) continue;
      p[`${k}q`] = turn(part).toArray(); p[`${k}e`] = bend(part).toArray(); p[`${k}p`] = moved(part);
    }
    poses.push(p);
  }
  return { fps: 20, n: poses.length, loop, from: back, tracks: pack(lift(poses)) };
}

// ---- Quaternius: a human skeleton. The avatar's limbs get the directions of the human's.
// Library 2 has the same skeleton with other names for the bones (upperarm_l): they get library 1's (DEF-upper_arm.L).
const BONES = { pelvis: 'hips', neck_01: 'neck', Head: 'head', spine_01: 'spine.001', spine_02: 'spine.002', spine_03: 'spine.003', clavicle: 'shoulder', upperarm: 'upper_arm', lowerarm: 'forearm', hand: 'hand', thigh: 'thigh', calf: 'shin', foot: 'foot', ball: 'toe' };
const boneName = (n) => { const [, bone, side] = n.match(/^(.*?)(?:_([lr]))?$/); return BONES[bone] ? `DEF-${BONES[bone]}${side ? `.${side.toUpperCase()}` : ''}` : n; };
function gltf(file) {
  const raw = fs.readFileSync(file), glb = raw.readUInt32LE(0) === 0x46546c67, text = glb ? raw.subarray(20, 20 + raw.readUInt32LE(12)) : raw;
  const j = JSON.parse(text.toString('utf8')), bin = glb ? raw.subarray(20 + text.length + 8) : fs.readFileSync(path.join(path.dirname(file), j.buffers[0].uri));
  const data = (i) => {
    const a = j.accessors[i], b = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    if (a.componentType !== 5126 || b.byteStride) throw new Error('unexpected glTF data');
    return new Float32Array(Uint8Array.from(bin.subarray((b.byteOffset || 0) + (a.byteOffset || 0), (b.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * 4)).buffer);
  };
  const nodes = j.nodes.map((n) => ({ name: boneName(n.name), children: n.children || [], p: V(...(n.translation || [0, 0, 0])), q: Q().fromArray(n.rotation || [0, 0, 0, 1]), s: V(...(n.scale || [1, 1, 1])) }));
  const parent = {};
  nodes.forEach((n, i) => n.children.forEach((c) => { parent[c] = i; }));
  const clips = Object.fromEntries(j.animations.map((a) => [a.name, a.channels.map((c) => ({ node: c.target.node, path: c.target.path, times: data(a.samplers[c.sampler].input), values: data(a.samplers[c.sampler].output), step: a.samplers[c.sampler].interpolation === 'STEP' }))]));
  const byName = Object.fromEntries(nodes.map((n, i) => [n.name, i]));
  /** World position and rotation of the bones at time t of a clip. */
  const pose = (clip, t) => {
    const local = nodes.map((n) => ({ p: n.p.clone(), q: n.q.clone(), s: n.s.clone() }));
    for (const { node, path: what, times, values, step } of clips[clip]) {
      let i = 0;
      while (i < times.length - 2 && times[i + 1] <= t) i++;
      const f = times.length < 2 ? 0 : THREE.MathUtils.clamp((t - times[i]) / (times[i + 1] - times[i]), 0, 1) * (step ? 0 : 1), k = Math.min(i + 1, times.length - 1);
      if (what === 'rotation') local[node].q.fromArray(values, i * 4).slerp(Q().fromArray(values, k * 4), f);
      else local[node][what === 'translation' ? 'p' : 's'].fromArray(values, i * 3).lerp(V().fromArray(values, k * 3), f);
    }
    const world = {}, get = (i) => (world[i] ||= (() => { const m = new THREE.Matrix4().compose(local[i].p, local[i].q, local[i].s); return parent[i] === undefined ? m : get(parent[i]).clone().multiply(m); })());
    return (name) => { const p = V(), q = Q(); get(byName[name]).decompose(p, q, V()); return { p, q }; };
  };
  return { clips, pose, length: (clip) => Math.max(...clips[clip].map((c) => c.times.at(-1))) };
}
let loaded;
const libs = (dir) => (loaded ||= [gltf(path.join(dir, 'quaternius', 'lib.gltf')), gltf(path.join(dir, 'quaternius2', 'lib.glb'))]);
/** names: clips played one after the other, the first `intro` of them only once; lead: seconds to get there from standing. */
function quaternius(dir, names, loop, { fps = 24, intro = 0, lead = 0 } = {}) {
  const poses = [];
  let from = 0;
  const LIMBS = [['ra', 'R', 'upper_arm', 'forearm', 'hand'], ['la', 'L', 'upper_arm', 'forearm', 'hand'], ['rl', 'R', 'thigh', 'shin', 'foot'], ['ll', 'L', 'thigh', 'shin', 'foot']];
  for (const [i, name] of names.entries()) {
    if (i === intro) from = poses.length;
    const lib = libs(dir).find((l) => l.clips[name]);
    if (!lib) throw new Error(`no clip ${name}`);
    const rest = lib.pose('A_TPose', 0), hip0 = rest('DEF-hips').p, scale = 12 / rest('DEF-thigh.L').p.y;
    const low = (at) => Math.min(...['L', 'R'].flatMap((s) => [at(`DEF-foot.${s}`).p.y - rest(`DEF-foot.${s}`).p.y, at(`DEF-toe.${s}`).p.y - rest(`DEF-toe.${s}`).p.y]));
    const length = lib.length(name), n = Math.max(1, Math.round(length * fps));
    for (let i = 0; i < n; i++) {
      const at = lib.pose(name, (i / n) * length), p = {}, turned = (bone) => at(bone).q.multiply(rest(bone).q.invert());
      const hips = turned('DEF-hips'), un = hips.clone().invert(), hip = at('DEF-hips').p.sub(hip0).multiplyScalar(scale);
      // The torso leans the way the neck is from the hips (a human back is curved, so its bones lean more) and twists with the chest.
      const chest = un.clone().multiply(turned('DEF-spine.003')), twist = Q().set(0, chest.y, 0, chest.w).normalize();
      const up = (a) => a('DEF-neck').p.sub(a('DEF-hips').p).normalize(), torso = Q().setFromUnitVectors(up(rest), up(at).applyQuaternion(un)).multiply(twist), unT = torso.clone().invert();
      p.rp = hip.toArray(); p.rq = hips.toArray(); p.tq = torso.toArray();
      p.hq = un.clone().multiply(turned('DEF-head')).toArray();
      let sole = Infinity;
      for (const [k, side, a, b, c] of LIMBS) {
        const [A, B, C] = [a, b, c].map((x) => at(`DEF-${x}.${side}`).p), to = un.clone(), arm = k[1] === 'a';
        if (arm) to.premultiply(unT);
        const upper = B.clone().sub(A).normalize().applyQuaternion(to), fore = C.clone().sub(B).normalize().applyQuaternion(to);
        // Which way the limb's front faces: where it bends when it's bent, else as the bone is turned.
        const front = Z.clone().applyQuaternion(turned(`DEF-${a}.${side}`)).applyQuaternion(to), bend = fore.clone().multiplyScalar(arm ? 1 : -1);
        front.addScaledVector(upper, -front.dot(upper)).normalize(); bend.addScaledVector(upper, -bend.dot(upper));
        const bent = THREE.MathUtils.smoothstep(bend.length(), 0.1, 0.5), z = front.multiplyScalar(1 - bent).addScaledVector(bend.normalize(), bent);
        const y = upper.clone().negate(), x = y.clone().cross(z).normalize();
        const q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))), e = Q().setFromUnitVectors(DOWN, fore.clone().applyQuaternion(q.clone().invert()).normalize());
        p[`${k}q`] = q.toArray(); p[`${k}e`] = e.toArray();
        if (!arm) {
          // The lowest corner of this leg, from the hips, with the avatar's own proportions.
          for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
            const f = V(cx, -6.5, cz).applyQuaternion(e).add(V(0, -5.5, 0)).applyQuaternion(q).add(V(side === 'L' ? 2 : -2, 0, 0)).applyQuaternion(hips);
            sole = Math.min(sole, f.y);
          }
        }
      }
      // Feet as high above the ground as the human's.
      p.rp[1] = low(at) * scale - sole - 12;
      poses.push(p);
    }
  }
  if (lead) { poses.unshift(...leadTo(poses[0], Math.round(lead * fps))); from += Math.round(lead * fps); }
  return { fps, n: poses.length, loop, from, tracks: pack(lift(poses)) };
}

const dir = process.argv[2], all = process.argv.includes('--all');
if (!dir) { console.error('usage: node scripts/build-moves.mjs <folder> [--all]'); process.exit(1); }
const E = path.join(dir, 'emotecraft');
const wanted = all ? [...fs.readdirSync(E).filter((f) => f.endsWith('.json')).map((f) => ({ id: f.slice(0, -5), emote: f })), ...[...new Set(libs(dir).flatMap((l) => Object.keys(l.clips)))].map((c) => ({ id: c, clips: [c], loop: /Loop|Pose|Idle$/.test(c) }))] : LIST;
const author = (emote) => { const { author: a } = JSON.parse(fs.readFileSync(path.join(E, emote), 'utf8').replace(/^\uFEFF/, '')); return typeof a === 'string' && a.trim() ? ` by ${a.trim()}` : ''; };
const out = wanted.map(({ emote, clips, loop, fps, intro, lead, start, ...info }) => {
  const m = emote ? emotecraft(path.join(E, emote), start) : quaternius(dir, clips, !!loop, { fps, intro, lead });
  if (info.hold) { m.loop = true; m.from = m.n - 1; delete info.hold; }
  const changed = [start && 'gets into the pose more slowly', info.stay && 'stays in one place', info.leap && 'jumps higher', info.rise && 'raised', clips && new Set(clips).size > 1 && 'clips joined'].filter(Boolean).join(', ');
  info.source = (emote ? `Emotecraft: ${emote}${author(emote)}` : `Quaternius ${libs(dir)[0].clips[clips[0]] ? 1 : 2}: ${[...new Set(clips)].join(' + ')}`) + (changed && ` (${changed})`);
  if (info.once) { m.loop = false; m.from = 0; delete info.once; }
  if (info.stay) { const t = m.tracks.rp; t.v = t.v.map((x, i) => (i % 3 === 1 ? x : 0)); delete info.stay; }
  if (info.leap) {
    const t = m.tracks.rp, [from, to, height] = info.leap;
    for (let i = 0; i < m.n; i++) { const f = (i / m.fps - from) / (to - from); if (f > 0 && f < 1) t.v[i * 3 + 1] = Math.round((t.v[i * 3 + 1] + height * 4 * f * (1 - f)) * 100) / 100; }
    delete info.leap;
  }
  if (info.rise) { const t = m.tracks.rp; for (let i = 1; i < t.v.length; i += 3) t.v[i] = Math.round((t.v[i] + info.rise) * 100) / 100; delete info.rise; }
  return { ...info, ...m };
});
const text = `// Made by scripts/build-moves.mjs: don't edit by hand. The animations are CC0, from Emotecraft's emote collection and\n// Quaternius's Universal Animation Library 1 and 2. What the tracks mean: scripts/build-moves.mjs.\nexport const MOVES = [\n${out.map((m) => `${JSON.stringify(m)},\n`).join("")}];\n`;
const file = all ? path.join(dir, 'all-moves.js') : new URL('../src/moves-data.js', import.meta.url);
fs.writeFileSync(file, text);
console.log(`${out.length} movements, ${(text.length / 1024).toFixed(0)} KB`);
