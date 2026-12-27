// node scripts/check-agent.mjs: what an agent writes (AGENT.md, src/agent.mjs) becomes movements a body can do, whatever the
// numbers are, and AGENT.md tells the truth: its places, movements and examples exist and work.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mock } from 'node:test';
import { compose, ELBOWS, fastest, listed, marks, PLACES, wholeTime } from '../src/agent.mjs';
import { called, ELBOW_NAMES, LEAST, LIMITS, PLACE_NAMES, plain, problem, TOOLS, understand } from '../src/agent-read.mjs';
import { lowest } from '../src/choreo.mjs';
import { MOVE_GROUPS, OWN_MOVES } from '../src/moves-own.mjs';
import { THINGS } from '../src/things.mjs';
import { pointing } from '../src/turning.mjs';

// The browser's modules, as .mjs copies: the package is CommonJS for Node. The website's skins (skin.js) need a browser, and none is used here.
const copies = ['moves', 'moves-data', 'remote'].map((f) => [f, new URL(`./.agent-check-${f}.mjs`, import.meta.url)]);
for (const [f, to] of copies) {
  fs.writeFileSync(to, fs.readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8').replace(/^import .* from '\.\/skin\.js';$/m, '')
    .replace(/'\.\/([\w-]+)\.js'/g, "'./.agent-check-$1.mjs'").replace(/'\.\/([\w-]+\.mjs)'/g, "'../src/$1'"));
}
const { addMove, madeMoves, MovePlayer, onTap, Remote } = await Promise.all(copies.map(([, at]) => import(at))).then((all) => Object.assign({}, ...all)).finally(() => copies.forEach(([, at]) => fs.rmSync(at)));

const poses = (m) => Array.from({ length: m.n }, (_, i) => Object.fromEntries(Object.entries(m.tracks).map(([k, { c, v }]) => [k, v.length === c ? v : v.slice(i * c, i * c + c)])));
const q = (a) => new THREE.Quaternion().fromArray(a || [0, 0, 0, 1]), v = (x, y, z) => new THREE.Vector3(x, y, z);
/** Fit for a body: numbers, not in the ground, nothing faster than the app's own movements are, and it joins up. */
function fit(m, why) {
  for (const { v: list } of Object.values(m.tracks)) assert.ok(list.every(Number.isFinite), `${why}: numbers`);
  const low = Math.min(...poses(m).map(lowest)), fast = fastest(m);
  assert.ok(low > -0.1, `${why}: sinks ${(-low).toFixed(1)} px into the ground`);
  assert.ok(fast < LIMITS.pixelsPerSec * 1.25, `${why}: ${fast.toFixed(0)} px a second`);
  assert.ok(m.n / m.fps < LIMITS.secs[1] * 5, `${why}: takes ${(m.n / m.fps).toFixed(0)} s`);
  return { fast, seen: Array.from({ length: m.n }, (_, i) => marks(m, i)) };
}

// ---- What is said in AGENT.md
const guide = fs.readFileSync(new URL('../AGENT.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const said = guide.match(/^- Places: (.*)\.$/m)[1].replace(/\([^)]*\)/g, '').split(',').map((s) => s.trim());
assert.deepEqual(said.sort(), Object.keys(PLACES).sort(), 'AGENT.md names the places there are');
assert.deepEqual([PLACE_NAMES, ELBOW_NAMES].map((n) => [...n].sort()), [PLACES, ELBOWS].map((o) => Object.keys(o).sort()), 'agent-read.mjs names them too');
for (const t of TOOLS) assert.ok(guide.includes(t.name), `AGENT.md: ${t.name}`);
for (const e of Object.keys(ELBOWS)) assert.match(guide.match(/^- re, le or elbows:.*$/m)[0], new RegExp(`\\b${e}\\b`));
assert.ok(guide.includes(`${LIMITS.secs[0]} to ${LIMITS.secs[1]}`), 'AGENT.md has the limits');
for (const id of ['idleFolded', 'idleNatural', 'idleHip', 'idleGroove', 'idlePolite', 'ponder', 'eureka', 'accuse']) assert.ok(OWN_MOVES.some((m) => m.id === id), `AGENT.md: ${id}`);
const examples = guide.split('Examples:\n')[1].trim().split('\n');
assert.equal(examples.length, 3);
for (const line of examples) { const { make } = understand(line), m = compose(make); assert.equal(problem(make), null); fit(m, make.name); assert.equal(m.short, make.name); }
const names = listed(MOVE_GROUPS, OWN_MOVES);
for (const m of OWN_MOVES) assert.match(names, new RegExp(`\\b${m.id}${m.group === 'idle' ? '' : ` [\\d.]+${m.loop ? '~' : ''}`} \\(`), `listed: ${m.id}`);
assert.ok(guide.split('{{moves}}').length === 3, 'one place for the list, and one mention of it');

// ---- What it may write
assert.deepEqual(understand(' laugh '), { play: 'laugh', sentences: 0 });
assert.deepEqual(understand('idol 2'), { play: 'idol', sentences: 2 }); assert.deepEqual(understand('paw wash 1 sentence'), { play: 'paw wash', sentences: 1 }); assert.equal(understand('idol 99').sentences, LIMITS.sentences);
for (const seconds of ['laugh 3.2~', 'laugh 3.2', 'laugh 5s']) assert.deepEqual(understand(seconds), { play: 'laugh', sentences: 0 }, 'seconds are no sentences'); assert.deepEqual(understand('Stop'), { stop: true });
assert.deepEqual(understand('```json\n{name:"x", secs: 2, keys:[{t:0.5, head:[+10,0,0],}],}\n```').make, { name: 'x', secs: 2, keys: [{ t: 0.5, head: [10, 0, 0] }] }, 'small slips in the JSON');
assert.throws(() => understand('{"name": "cut'), SyntaxError); assert.throws(() => understand('x'.repeat(LIMITS.chars + 1)), /long/);
assert.equal(plain('Rửa Mặt Đi'), 'ruamatdi');
{   // Its tools: what goes to the page, or what is wrong, in words it can mend it by.
  const known = ['laugh', 'idol', 'paw wash'], play = (...movements) => called('avatar_play', { movements }, known), make = (movement) => called('avatar_make', { movement }, known);
  assert.deepEqual(play({ movement: 'laugh' }, { movement: 'Paw Wash' }, { movement: 'idol', sentences: 2 }, { movement: 'idol 2' }, { movement: 'stop' }), { what: ['laugh', 'paw wash', 'idol 2', 'idol 2', 'stop'], names: ['laugh', 'paw wash', 'idol', 'idol', 'stop'] }, 'a row, in order');
  assert.deepEqual([play('laugh'), called('avatar_play', { movement: 'laugh' }, known)].map((c) => c.what), [['laugh'], ['laugh']], 'one, written more simply');
  assert.deepEqual(play({ movement: 'laugh', sentences: 1.4 }, { movement: 'laugh', sentences: 1e6 }, { movement: 'laugh', sentences: 'x' }, { movement: 'laugh', sentences: -1 }, { movement: 'laugh', sentences: 0 }).what, ['laugh 1', `laugh ${LIMITS.sentences}`, 'laugh', 'laugh', 'laugh'], 'sentences');
  assert.match(play({ movement: 'laugh' }, { movement: 'moonwalk' }).error, /moonwalk.*avatar_make/); assert.match(play({}).error, /no movement/); assert.ok(called('avatar_play', undefined, known).error);
  const at = (thing, sentences) => play({ movement: 'pointAt', thing, sentences });   // something in the room, by its name or nearly
  assert.deepEqual(at('case board'), { what: ['pointAt case board'], names: ['pointAt case board'] }); assert.deepEqual(at('The Globe', 5).what, ['pointAt globe 5']);
  assert.deepEqual([at('green lamp').what, at('clocks').what, play('pointAt window 3').what, play('point at the hourglass').what, play({ movement: 'pointAt globe', thing: 'globe' }).what], [['pointAt lamp'], ['pointAt clock'], ['pointAt window 3'], ['pointAt hourglass'], ['pointAt globe']]);
  assert.match(at('piano').error, /one of: window, desk/); assert.match(at().error, /needs a thing/); assert.ok(at('a').error);
  assert.deepEqual(called('avatar_play', { movements: ['point at me'] }, ['point at me']).what, ['point at me'], 'one it made itself by that name');
  for (const thing of Object.keys(THINGS)) { assert.deepEqual(understand(at(thing, 4).what[0]), { play: `pointAt ${thing}`, thing, sentences: 4 }); assert.ok(`pointAt ${thing}`.length <= 40, 'the website cuts names there'); }
  assert.match(play().error, /1 to 8/); assert.match(play(...Array(LIMITS.steps + 1).fill('laugh')).error, /1 to 8/);
  assert.deepEqual(make(examples[0]).what, [JSON.stringify(JSON.parse(examples[0]))]); assert.deepEqual(play(examples[1], understand(examples[1]).make.name).names, Array(2).fill(understand(examples[1]).make.name), 'the wrong one of the two is fine, and what it made can come again in the same row');
  assert.match(make('{"name":"x","keys":[{"t":1,"rh":"nose"}]}').error, /"rh".*nose.*cheek/); assert.match(make('{"name":"x","keys":[{"t":1,"tail":[1,2,3]}]}').error, /tail/); assert.match(make('{"name":"x","keys":[{"head":[1,2,3]}]}').error, /"t"/);
  assert.match(make('{"name":"x","keys":[{"t":1,"head":20}]}').error, /head/); assert.match(make('{"name":"x"}').error, /keys/); assert.match(make('{"keys":[{"t":1}]}').error, /name/); assert.match(make('{"name": "cut').error, /JSON/); assert.match(make('{"name":"x","waves":[{"part":"tail","by":[1,0,0]}]}').error, /wave/);
}
for (const nothing of [null, 7, [], {}, { name: 'x' }, { keys: [], waves: [] }, { waves: [{ part: 'tail', by: [1, 0, 0] }] }]) assert.throws(() => compose(nothing), Error, JSON.stringify(nothing));

// ---- What comes out
for (const m of OWN_MOVES) if (process.argv.includes('-v') || fastest(m) > 420) console.log(m.id, fastest(m).toFixed(0), 'px a second');
const near = (a, b, far, why) => assert.ok(a.distanceTo(b) < far, `${why}: ${a.toArray().map((x) => x.toFixed(1))}, not ${b.toArray()}`);
{
  const m = compose({ name: 'point', secs: 2, keys: [{ t: 0.5, rh: [-12, 14, 4] }] }), { seen } = fit(m, 'point'), i = Math.round(0.8 * m.fps);
  near(seen[i].rh, v(-12, 26, 4), 0.3, 'a hand gets where it is sent'); near(seen[i].lh, seen[0].lh, 0.05, 'the other one stays'); near(seen.at(-1).rh, seen[0].rh, 0.05, 'and it is back at the end');
  assert.equal(m.loop, false); assert.equal(m.legs, false);
}
{   // A pose stays until something changes it.
  const { seen } = fit(compose({ secs: 3, keys: [{ t: 0.4, both: 'hip' }, { t: 1.5, head: [0, 30, 0] }, { t: 2.5 }] }), 'keeps'), hip = seen[12], later = seen[50];
  near(hip.rh, later.rh, 0.05, 'the hands stay on the hips'); near(v(-hip.lh.x, hip.lh.y, hip.lh.z), hip.rh, 0.1, 'both: the two alike');
}
{   // Which way things turn, as AGENT.md says.
  const turn = (o) => { const m = compose({ secs: 2, keys: [{ t: 0.5, ...o }, { t: 1.5 }] }); return poses(m)[24]; }, face = (p) => v(0, 0, 1).applyQuaternion(q(p.hq)).applyQuaternion(q(p.rq)), top = (p) => v(0, 1, 0).applyQuaternion(q(p.hq));
  assert.ok(face(turn({ head: [20, 0, 0] })).y < -0.2, 'pitch: down'); assert.ok(face(turn({ head: [0, 30, 0] })).x > 0.3, 'yaw: to its left'); assert.ok(top(turn({ head: [0, 0, 20] })).x < -0.2, 'roll: to its right');
  assert.ok(face(turn({ spin: 90 })).x > 0.9, 'spin: to its left');
}
{   // A hand sent into the body or the face stops in front of it.
  for (const [x, y, z] of [[0, 6, 0], [-2, 9, 1], [-3, 15, 2], [0, 14, 0]]) { const s = fit(compose({ secs: 2, keys: [{ t: 0.5, rh: [x, y, z] }, { t: 1.5 }] }), 'clear').seen[24]; assert.ok(s.rh.z > 4, `hand at ${x},${y},${z}: inside the body`); }
}
{   // One turn after another: a loop doesn't unwind, and neither does the end of one that plays once.
  const around = compose({ secs: 2, loop: true, keys: [{ t: 0 }, { t: 1.6, take: 1.6, spin: 360 }] }), once = compose({ secs: 2, keys: [{ t: 1, take: 0.8, spin: 720 }] });
  const back = (m) => { const f = poses(m).slice(m.from).map((p) => v(0, 0, 1).applyQuaternion(q(p.rq))); return f.slice(1).filter((z, i) => f[i].clone().cross(z).y < -1e-3).length; };
  assert.equal(back(around), 0, 'a loop goes on turning the same way'); assert.equal(back(once), 0, 'and so does a spin');
}
{   // Too fast for a body: it is slowed down there, and only there.
  const m = compose({ secs: 1, keys: [{ t: 0.1, take: 0.1, spin: 720, place: [14, 0] }] }); assert.ok((m.n - 1) / m.fps > 2, 'slower'); fit(m, 'fast');
  const calm = compose({ secs: 4, keys: [{ t: 1, take: 0.8, both: 'hip' }, { t: 3 }] }); assert.equal(calm.n, 4 * calm.fps + 1, 'one that is not too fast keeps its time');
}
{   // In beats
  const m = compose({ bpm: 120, beats: 8, keys: [{ t: 0, hip: [0, -1, 0] }], waves: [{ part: 'hip', by: [0, 1, 0], every: 1, bounce: true }] }); assert.ok(m.loop && m.n - m.from === 4 * m.fps, 'eight beats at 120 are four seconds'); fit(m, 'beats');
}

{   // A tap on the picture, and what is none
  const on = {}, does = (...events) => { let taps = 0; onTap({ addEventListener: (type, f) => { on[type] = f; } }, () => { taps++; }); for (const [type, timeStamp, clientX, more] of events) on[`pointer${type}`]({ timeStamp, clientX, clientY: 0, isPrimary: true, button: 0, ...more }); return taps; };
  assert.equal(does(['down', 0, 10], ['up', 120, 12], ['down', 300, 10], ['up', 400, 10]), 2);
  assert.equal(does(['down', 0, 10], ['up', 120, 60]), 0, 'dragging');
  assert.equal(does(['down', 0, 10], ['up', 900, 10]), 0, 'holding');
  assert.equal(does(['down', 0, 10, { button: 2 }], ['up', 90, 10, { button: 2 }]), 0, 'the other button');
  assert.equal(does(['down', 0, 10], ['down', 20, 90, { isPrimary: false }], ['up', 90, 90, { isPrimary: false }], ['up', 100, 10]), 0, 'pinching');
  assert.equal(does(['down', 0, 10], ['cancel', 20, 10], ['up', 90, 10]), 0);
}
{   // Rows of movements, as the page asks for them (remote.js), on a clock of our own: what is on top at every moment, and how the model stands.
  mock.timers.enable({ apis: ['setTimeout'] });
  // voice: the seconds at which its sentences end, the last of them being the end of it
  let turns; const run = (what, secs, before, voice) => {
    turns = [];
    const app = { moves: new MovePlayer(), settings: { animation: { idleMove: 'idleNatural' } }, toggleMove(id) { this.moves.toggle(id); }, faceLens() { turns.push('visitor'); }, pointAt(thing, dur) { turns.push(thing); return addMove(Object.assign(pointing(v(...THINGS[thing]), { yaw: 0, pitch: 0 }, dur, 0), { short: `pointAt ${thing}` }), true); } }, remote = new Remote(app), seen = [];
    globalThis.window = { dispatchEvent() {} }; remote.ready();
    const go = (s, note) => { for (let i = 0; i < s * 50; i++) { mock.timers.tick(20); const shown = app.moves.update(0.02, app.settings.animation.idleMove); note?.(shown); } };
    if (before) { remote.perform(before); go(3); }
    const said = what === null ? remote.reset() : remote.perform(what, !!voice), ends = [...voice || []];
    let last, now = 0;
    go(secs, (shown) => { last = shown; const id = app.moves.active || app.settings.animation.idleMove; if (seen.at(-1)?.id !== id || shown.filter((m) => m.id === id).at(-1).t < seen.at(-1).t) seen.push({ id, from: 0 }); seen.at(-1).t = shown.filter((m) => m.id === id).at(-1).t; now += 0.02; if (now >= ends[0]) { ends.shift(); remote.said(); if (!ends.length) remote.hush(); } });
    return { said, ids: seen.map((s) => s.id), last };
  };
  assert.deepEqual(run(['pointAt globe', 'hatTip', 'idleFolded'], 9).said, { names: ['pointAt globe', 'hatTip', 'idleFolded'] }); assert.deepEqual(turns, ['globe', 'visitor'], 'it turns to the thing when it points, and back when that is over');
  run(['pointAt globe', 'pointAt window'], 9); assert.deepEqual(turns, ['globe', 'window', 'visitor'], 'from one thing to the next'); assert.equal(madeMoves().length, 0, 'pointing is nothing it made itself');
  assert.equal(run('pointAt globe 2', 6, null, [3, 6.5]).ids.length, 1, 'the arm stays out for two sentences'); assert.deepEqual(turns, ['globe']); assert.deepEqual(run('pointAt globe 2', 8, 'idleGroove', [3, 6.5]).last.map((m) => m.id), ['idleGroove']); assert.deepEqual(turns, ['globe', 'visitor']);
  { turns = []; const said = [], remote = new Remote({ faceLens() { said.push('visitor'); } }); remote.away = true; remote.face(); assert.deepEqual(said, [], 'its voice begins while it points: it goes on pointing'); remote.away = false; remote.face(); assert.deepEqual(said, ['visitor']); }
  const move = (id) => OWN_MOVES.find((m) => m.id === id), length = (id) => wholeTime(move(id));
  assert.equal(length('hatTip').toFixed(1), '2.6'); for (const m of OWN_MOVES.filter((o) => o.loop)) { const rounds = wholeTime(m) * m.fps / (m.n - m.from); assert.ok(Math.abs(rounds - Math.round(rounds)) < 1e-6 && wholeTime(m) >= LEAST - 1e-6, `${m.id}: whole rounds`); }
  const row = run(['accuse', 'hatTip', 'hatTip', 'idol', 'laugh'], length('accuse') + 2 * length('hatTip') + length('idol') + length('laugh') + 1);
  assert.deepEqual(row.said, { names: ['accuse', 'hatTip', 'hatTip', 'idol', 'laugh'] }); assert.deepEqual(row.ids, ['accuse', 'hatTip', 'hatTip', 'idol', 'laugh', 'idleNatural'], 'one after another, the same one twice too');
  const at = (what, secs) => run(what, secs).ids;
  const along = (what, secs, voice) => run(what, secs, null, voice).ids;   // with the voice
  assert.deepEqual([along(['accuse 1', 'hatTip'], 0.9, [1, 5]), along(['accuse 1', 'hatTip'], 1.2, [1, 5])], [['accuse'], ['accuse', 'hatTip']], 'the end of its sentence cuts one short');
  assert.deepEqual([along(['laugh 2', 'hatTip'], 7.9, [4, 8, 12]), along(['laugh 2', 'hatTip'], 8.2, [4, 8, 12])], [['laugh'], ['laugh', 'hatTip']], 'one that repeats goes on for its two sentences');
  assert.deepEqual(along(['wink 1', 'hatTip 1', 'idleHip'], 13, [6, 12]), ['wink', 'idleNatural', 'hatTip', 'idleNatural', 'idleHip'], 'one that is over before its sentence: it stands until then, so that the next one is on time');
  assert.deepEqual(along(['idleFolded 1', 'hatTip 1', 'idleHip'], 9, [3, 6]), ['idleFolded', 'hatTip', 'idleFolded', 'idleHip']);
  assert.deepEqual(along(['ponder 1', 'eureka 1', 'accuse 1', 'idleFolded'], 20, [2.5, 4, 6.2]), ['ponder', 'eureka', 'accuse', 'idleFolded'], 'the combo in AGENT.md: it comes to rest in the last one');
  assert.deepEqual(along(['idol 3', 'hatTip 2', 'idleFolded'], 12, [2]), ['idol', 'hatTip', 'idleFolded'], 'fewer sentences than it counted: nothing waits for more, and the rest is done in full');
  assert.deepEqual(along(['laugh 1', 'idleHip'], 9, [2, 4, 6, 8]), ['laugh', 'idleHip'], 'more of them: it stands');
  assert.deepEqual(along(['hatTip', 'laugh 1', 'idleHip'], 6, [1, 5, 9]), ['hatTip', 'laugh', 'idleHip'], 'counted from where it starts'); assert.deepEqual(at(['laugh 5', 'hatTip'], length('laugh') + 0.8), ['laugh', 'hatTip'], 'no voice: in full');
  assert.deepEqual([at(['accuse', 'hatTip'], length('accuse') - 0.5), at(['accuse', 'hatTip'], length('accuse'))], [['accuse'], ['accuse', 'hatTip']], 'without it all of it is done');
  assert.deepEqual([at('laugh', length('laugh') - 0.2), at('laugh', length('laugh') + 0.5)], [['laugh'], ['laugh', 'idleNatural']], 'one that repeats: whole rounds');
  for (const what of ['hatTip', 'laugh', 'stop', ['idol', 'hatTip']]) assert.deepEqual(run(what, 14, 'idleGroove').last.map((m) => m.id), ['idleGroove'], `${what}: back to the last idle one`);
  assert.deepEqual(run(['idleFolded', 'hatTip', 'idleNatural'], 14, 'idleGroove').ids, ['idleFolded', 'hatTip', 'idleNatural'], 'until another one, also within a row');
  assert.deepEqual(run('idleFolded', 30).ids, ['idleFolded'], 'an idle one stays');
  assert.deepEqual(run('stop', 3, 'idol').ids, ['idleNatural']); assert.deepEqual(run(null, 3, ['idleGroove', 'idol']).ids, ['idleNatural'], 'reset: as at first'); assert.deepEqual(run(['nothing', 'hatTip'], 1).said, { names: ['hatTip'] }); assert.match(run('nothing', 1).said.error, /nothing/);
  mock.timers.reset();
}

// ---- Whatever the numbers are
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
const wild = (n, size) => Array.from({ length: n }, () => (rnd() < 0.04 ? pick([null, 'x', 1e9, -1e9, undefined]) : (rnd() * 2 - 1) * size));
let worst = 0;
for (let i = 0; i < 400; i++) {
  const secs = 0.5 + rnd() * 6, part = () => Object.fromEntries([['hip', 3, 14], ['hips', 3, 120], ['torso', 3, 120], ['head', 3, 120], ['rf', 3, 16], ['lf', 3, 16], ['place', 2, 20], ['rk', 3, 1]].filter(() => rnd() < 0.35).map(([k, n, size]) => [k, wild(n, size)]));
  const hand = () => (rnd() < 0.6 ? pick([...Object.keys(PLACES), 'nowhere']) : wild(rnd() < 0.3 ? 4 : 3, 20));
  const keys = Array.from({ length: Math.floor(rnd() * 8) }, () => ({ t: rnd() * secs * 1.2, ...part(), ...(rnd() < 0.5 && { rh: hand() }), ...(rnd() < 0.3 && { lh: hand() }), ...(rnd() < 0.3 && { both: hand() }), ...(rnd() < 0.2 && { air: rnd() * 20 }), ...(rnd() < 0.2 && { spin: (rnd() - 0.5) * 3000 }), ...(rnd() < 0.5 && { take: rnd() }), ...(rnd() < 0.2 && { elbows: pick(['low', 'side', 'up', [1, 2, 3]]) }) }));
  const waves = Array.from({ length: Math.floor(rnd() * 4) + (keys.length ? 0 : 1) }, () => ({ part: pick(['rh', 'lh', 'both', 'head', 'torso', 'hips', 'hip', 'rf', 'air']), by: wild(3, 12).map((x) => x || 1), every: rnd() * 1.5, ...(rnd() < 0.5 && { from: rnd() * secs, to: rnd() * secs }), bounce: rnd() < 0.3 }));
  const spec = { name: `wild ${i}`, secs, loop: rnd() < 0.5, keys, waves };
  try { worst = Math.max(worst, fit(compose(spec), spec.name).fast); } catch (e) { console.error(JSON.stringify(spec)); throw e; }
}
console.log(`ok: ${examples.length} examples, 400 wild ones (at most ${worst.toFixed(0)} px a second), ${(guide.length + names.length) / 4 | 0} tokens or so of AGENT.md with its list`);
