// node scripts/build-moves.mjs <folder>: turns animation files into src/moves-data.js, the avatar's movements.
// <folder>/emotecraft/*.json: Emotecraft emotes (github.com/KosmX/Emotecraft-emotes, CC0).
// <folder>/quaternius/lib.gltf + .bin: Quaternius's Universal Animation Library, free version (CC0).
// Which ones, and what they're called: moves-list.json (clips: played one after the other; hold: stays in its last
// pose until it's turned off; rise: pixels higher; fps: more poses, for fast ones). With --all, every one it finds goes to <folder>/all-moves.js instead.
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

const LIST = JSON.parse(fs.readFileSync(new URL('./moves-list.json', import.meta.url), 'utf8'));
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), DOWN = V(0, -1, 0);
const rot = (axis, a) => Q().setFromAxisAngle(axis, a);

/** Poses ({ key: number[] } each) -> tracks: rounded, turns made continuous, still ones kept once. */
function pack(poses) {
  const tracks = {};
  for (const key of Object.keys(poses[0])) {
    const c = poses[0][key].length, v = [];
    let last = null;
    for (const p of poses) {
      let a = p[key];
      if (c === 4 && last && a.reduce((s, x, i) => s + x * last[i], 0) < 0) a = a.map((x) => -x);   // the same turn, the short way round
      last = a;
      v.push(...a.map((x) => Math.round(x * (c === 4 ? 1000 : 100)) / (c === 4 ? 1000 : 100) + 0));
    }
    const still = v.every((x, i) => x === v[i % c]);
    if (still && v.slice(0, c).every((x, i) => x === (c === 4 && i === 3 ? 1 : 0)) && /[pe]$/.test(key)) continue;   // nothing at all
    tracks[key] = { c, v: still ? v.slice(0, c) : v };
  }
  return tracks;
}

/** Height of the avatar's lowest corner in a pose: the hips moved by p.rp. */
function lowest(p) {
  const q = (k) => Q().fromArray(p[k] || [0, 0, 0, 1]), body = q('rq'), torso = q('tq');
  let low = Infinity;
  const box = (w, y0, y1, d, place) => { for (const x of [-w, w]) for (const y of [y0, y1]) for (const z of [-d, d]) low = Math.min(low, place(V(x, y, z)).applyQuaternion(body).y); };
  box(4, 0, 12, 2, (v) => v.applyQuaternion(torso));
  box(4.5, -0.5, 8.75, 4.5, (v) => v.applyQuaternion(q('hq')).add(V(0, 12, 0).applyQuaternion(torso)));
  for (const [k, x] of [['ra', -6], ['la', 6], ['rl', -2], ['ll', 2]]) {
    const arm = k[1] === 'a', joint = arm ? -3.5 : -5.5, end = arm ? -10 : -12, limb = q(`${k}q`), bend = q(`${k}e`);
    const place = (v) => { v.applyQuaternion(limb).add(V(x, arm ? 10 : 0, 0)).add(V(...(p[`${k}p`] || []))); return arm ? v.applyQuaternion(torso) : v; };
    box(2, joint, arm ? 2 : 0, 2, place);
    box(2, end - joint, 0, 2, (v) => place(v.applyQuaternion(bend).add(V(0, joint, 0))));
  }
  return low + 12 + (p.rp?.[1] || 0);
}
/** Lifts poses that go into the ground. */
function lift(poses) {
  const up = poses.map((p) => Math.max(0, -lowest(p)));
  if (Math.max(...up) > 0.05) poses.forEach((p, i) => { p.rp ||= [0, 0, 0]; p.rp[1] += up[i]; });
  return poses;
}

// ---- Emotecraft: angles per part in Minecraft's model space (y down, facing -z), 20 poses a second.
// How the mod plays them: github.com/KosmX/minecraftPlayerAnimator (KeyframeAnimationPlayer, PlayerRendererMixin).
const REST = { head: [0, 0, 0], rightArm: [-5, 2, 0], leftArm: [5, 2, 0], rightLeg: [-1.9, 12, 0.1], leftLeg: [1.9, 12, 0.1], body: [0, 0, 0] };
const EASE = {
  LINEAR: (f) => f, CONSTANT: () => 0,
  INQUAD: (f) => f * f, OUTQUAD: (f) => 1 - (1 - f) ** 2, INOUTQUAD: (f) => (f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2),
  INSINE: (f) => 1 - Math.cos((f * Math.PI) / 2), OUTSINE: (f) => Math.sin((f * Math.PI) / 2), INOUTSINE: (f) => (1 - Math.cos(f * Math.PI)) / 2,
};
function emotecraft(file) {
  const e = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).emote, parts = {};
  const loop = String(e.isLoop) === 'true', end = e.endTick, back = loop ? e.returnTick : 0, begin = e.beginTick || 0;
  const degrees = e.degrees === undefined || String(e.degrees) === 'true';
  for (const m of e.moves) for (let [part, o] of Object.entries(m)) {
    if (!o || typeof o !== 'object') continue;
    if (part === 'torso') part = 'body';   // its name in files without a version
    if (!REST[part]) throw new Error(`${file}: unknown part ${part}`);
    const ease = EASE[String(m.easing || 'linear').toUpperCase().replace(/^EASE/, '')];
    if (!ease) throw new Error(`${file}: unknown easing ${m.easing}`);
    for (const [axis, value] of Object.entries(o)) {
      const angle = !/^[xyz]$/.test(axis), key = { tick: m.tick, value: value * (angle && degrees ? Math.PI / 180 : 1), ease };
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
let lib;
function gltf(dir) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'lib.gltf'), 'utf8')), bin = fs.readFileSync(path.join(dir, j.buffers[0].uri));
  const data = (i) => {
    const a = j.accessors[i], b = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    if (a.componentType !== 5126 || b.byteStride) throw new Error('unexpected glTF data');
    return new Float32Array(Uint8Array.from(bin.subarray((b.byteOffset || 0) + (a.byteOffset || 0), (b.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * 4)).buffer);
  };
  const nodes = j.nodes.map((n) => ({ name: n.name, children: n.children || [], p: V(...(n.translation || [0, 0, 0])), q: Q().fromArray(n.rotation || [0, 0, 0, 1]), s: V(...(n.scale || [1, 1, 1])) }));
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
/** names: clips played one after the other. */
function quaternius(dir, names, loop, fps = 24) {
  lib ||= gltf(dir);
  const rest = lib.pose('A_TPose', 0), poses = [], hip0 = rest('DEF-hips').p, scale = 12 / rest('DEF-thigh.L').p.y;
  const LIMBS = [['ra', 'R', 'upper_arm', 'forearm', 'hand'], ['la', 'L', 'upper_arm', 'forearm', 'hand'], ['rl', 'R', 'thigh', 'shin', 'foot'], ['ll', 'L', 'thigh', 'shin', 'foot']];
  const low = (at) => Math.min(...['L', 'R'].flatMap((s) => [at(`DEF-foot.${s}`).p.y - rest(`DEF-foot.${s}`).p.y, at(`DEF-toe.${s}`).p.y - rest(`DEF-toe.${s}`).p.y]));
  for (const name of names) {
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
  return { fps, n: poses.length, loop, from: 0, tracks: pack(lift(poses)) };
}

const dir = process.argv[2], all = process.argv.includes('--all');
if (!dir) { console.error('usage: node scripts/build-moves.mjs <folder> [--all]'); process.exit(1); }
const E = path.join(dir, 'emotecraft'), U = path.join(dir, 'quaternius');
const wanted = all ? [...fs.readdirSync(E).filter((f) => f.endsWith('.json')).map((f) => ({ id: f.slice(0, -5), emote: f })), ...gltf(U) && Object.keys((lib = gltf(U)).clips).map((c) => ({ id: c, clips: [c], loop: /Loop|Pose|Idle$/.test(c) }))] : LIST;
const out = wanted.map(({ emote, clips, loop, fps, ...info }) => {
  const m = emote ? emotecraft(path.join(E, emote)) : quaternius(U, clips, !!loop, fps);
  if (info.hold) { m.loop = true; m.from = m.n - 1; delete info.hold; }
  if (info.rise) { const t = m.tracks.rp; for (let i = 1; i < t.v.length; i += 3) t.v[i] = Math.round((t.v[i] + info.rise) * 100) / 100; delete info.rise; }
  return { ...info, ...m };
});
const text = `// Made by scripts/build-moves.mjs: don't edit by hand. The animations are CC0, from Emotecraft's emote collection and\n// Quaternius's Universal Animation Library. What the tracks mean: scripts/build-moves.mjs.\nexport const MOVES = [\n${out.map((m) => `${JSON.stringify(m)},\n`).join("")}];\n`;
const file = all ? path.join(dir, 'all-moves.js') : new URL('../src/moves-data.js', import.meta.url);
fs.writeFileSync(file, text);
console.log(`${out.length} movements, ${(text.length / 1024).toFixed(0)} KB`);
