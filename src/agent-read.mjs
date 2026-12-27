// What an agent (a language model with this avatar as its body) can ask for, and reading what it wrote. Nothing of the browser here: the server the
// agent runs on uses this too, to answer its tool calls; agent.mjs makes the movements, in the browser. AGENT.md explains it all to the agent.
//
// The way of a movement: the agent calls a tool -> called() checks it and the agent gets an answer at once -> the page holds the
// movement until the agent's voice gets to the words that come after the call -> window.vtuber.perform(what) (remote.js) does it.
//
// `what`, for perform, is a list of these, done one after another, or one of them:
//   laugh            a movement by its id (or its name, or the name of one it made before)
//   idol 2           the same, until the voice has said so many sentences, then the next one. Without a number, or a voice: all of it
//   pointAt globe    points at something in the room (things.mjs), turning to it as far as needed; also with a number
//   stop             ends what is on
//   { ... }          a new movement: { name, secs | bpm + beats, loop, keys: [{ t, take, ...parts }], waves: [...] }, also as text

import { THINGS } from './things.mjs';

export const LIMITS = { steps: 8, sentences: 20, secs: [0.5, 20], keys: 24, waves: 8, pixelsPerSec: 200, turnPerSec: 600, stepPerSec: 45, chars: 6000 };
/** Seconds: one that repeats does whole rounds for at least this long when no sentences are counted. */
export const LEAST = 3;

export const PLACE_NAMES = ['down', 'hip', 'behind', 'folded', 'belly', 'chest', 'together', 'ready', 'desk', 'cheek', 'chin', 'mouth', 'eyes', 'ear', 'hat', 'paw', 'front', 'wave', 'up', 'out'];
export const ELBOW_NAMES = ['low', 'side', 'out', 'back'];
const HANDS = ['rh', 'lh', 'both', 'hands'], ELBOWS = ['re', 'le', 'elbows'], LISTS = ['hip', 'hips', 'torso', 'head', 'rf', 'lf', 'rk', 'lk', 'place'], NUMBERS = ['t', 'take', 'air', 'spin'];
export const WAVING = ['rh', 'lh', 'both', 'hands', 'hip', 'hips', 'torso', 'head', 'rf', 'lf', 'air'];

/** The tools for the agent, as function declarations (JSON schema). */
export const TOOLS = [
  {
    name: 'avatar_play',
    description: 'Move your body with movements there are: from [MOVEMENTS], or ones you made earlier in this call. Usually a combo of 2 to 4 that lasts about as long as what you say, and then an Idle one to come to rest in: they are done in this order, each when the one before is over. They are held until your voice says the words that come after this call, and then done along with them.',
    parameters: {
      type: 'object',
      properties: {
        movements: {
          type: 'array',
          description: `In the order they are done, ${LIMITS.steps} at most.`,
          items: {
            type: 'object',
            properties: {
              movement: { type: 'string', description: 'Its id, such as laugh or idol; the name you gave it, if you made it; or stop, to end the one that is on; or pointAt, with a thing.' },
              thing: { type: 'string', enum: Object.keys(THINGS), description: 'Only with pointAt: what in the room you point at. You turn as far as it takes, look at it, and then at the guest again.' },
              sentences: { type: 'integer', description: 'For how many sentences of your reply it goes on: when your voice has said that many, the next movement begins. Leave it out to do all of the movement, however long that takes.' },
            },
            required: ['movement'],
          },
        },
      },
      required: ['movements'],
    },
  },
  {
    name: 'avatar_make',
    description: 'Move your body with a new movement that you make up yourself, for anything [MOVEMENTS] does not have. It is held and done along with your words like the others, and avatar_play can do it again by its name, also in a row with others.',
    parameters: {
      type: 'object',
      properties: { movement: { type: 'string', description: 'The movement as one JSON object, written as [MAKING A MOVEMENT] explains: {"name":...,"secs":...,"keys":[...],"waves":[...]}' } },
      required: ['movement'],
    },
  },
];

const num = (x) => (Number.isFinite(+x) ? +x : 0);
/** What an agent wrote -> { stop }, { play, sentences } or { make }; pointing also has its thing. Forgives small slips in the JSON. */
export function understand(text) {
  if (text && typeof text === 'object') return { make: text };
  const said = String(text ?? '').replace(/```(json)?|~\s*$/g, '').trim();   // ~: from the list
  if (said.length > LIMITS.chars) throw new Error('too long');
  if (said.startsWith('{')) {
    let make;
    try { make = JSON.parse(said); } catch {
      make = JSON.parse(said.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/,\s*([}\]])/g, '$1').replace(/([[,:]\s*)\+(\d)/g, '$1$2'));
    }
    return { make };
  }
  const [, play, n, unit] = said.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?)\s*(s|sentences?)?)?$/si);
  const sentences = /^\d+$/.test(n) && !/^s$/i.test(unit) ? Math.min(+n, LIMITS.sentences) : 0;   // laugh 3.2: copied from the list, where that is its seconds
  const at = play.match(/^point\s*at\b\s*(.*)$/is);
  if (at) return { play, thing: thingCalled(at[1]), sentences };
  return /^(stop|none)$/i.test(play) ? { stop: true } : { play, sentences };
}

/** One of THINGS by what an agent calls it ("the globe", "green lamp"), or null. */
function thingCalled(said) {
  const names = Object.keys(THINGS), is = plain(said);
  const near = is.length > 2 ? [...names.filter((n) => is.includes(plain(n))).sort((a, b) => b.length - a.length), ...names.filter((n) => plain(n).includes(is))] : [];
  return names.find((n) => plain(n) === is) || near[0] || null;
}
/** For finding a movement by whatever name the agent uses for it. */
export const plain = (s) => String(s).normalize('NFD').replace(/đ/gi, 'd').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/** The name of a new movement. No number at its end: in "idol 2" that is the sentences. */
export const titled = (name) => String(name || '').replace(/[<>\n]/g, ' ').trim().slice(0, 40).replace(/[\s\d]+$/, '') || 'movement';

/** What is wrong with a new movement, in words the agent can mend it by; null when it will do. (agent.mjs brings numbers into range by itself.) */
export function problem(make) {
  if (!make || typeof make !== 'object' || Array.isArray(make)) return 'A movement is one JSON object: {"name":...,"secs":...,"keys":[...],"waves":[...]}';
  if (!String(make.name || '').trim()) return 'It needs a "name", so that you can play it again.';
  const keys = Array.isArray(make.keys) ? make.keys : [], waves = Array.isArray(make.waves) ? make.waves : [];
  if (!keys.length && !waves.length) return 'It needs "keys" or "waves".';
  const list = (v) => Array.isArray(v) && v.length >= 2 && v.length <= 4 && v.every((x) => typeof x === 'number');
  for (const k of keys) {
    if (!k || typeof k !== 'object') return 'Every key is an object: {"t":0.5,"head":[10,0,0]}';
    if (typeof k.t !== 'number') return 'Every key needs its moment: "t", in seconds (in beats with bpm).';
    for (const [part, v] of Object.entries(k)) {
      const named = HANDS.includes(part) ? PLACE_NAMES : ELBOWS.includes(part) ? ELBOW_NAMES : null;
      if (named ? !(list(v) || named.includes(String(v).toLowerCase())) : LISTS.includes(part) ? !list(v) : NUMBERS.includes(part) ? typeof v !== 'number' : true) {
        return `In the key at t ${k.t}, "${part}": ${JSON.stringify(v)} is not something a body can do. ${named ? `Use [x,y,z] or one of: ${named.join(', ')}.` : `Parts are ${[...HANDS.slice(0, 3), ...ELBOWS].join(', ')}, and as lists of numbers ${LISTS.join(', ')}, and as one number air, spin.`}`.slice(0, 400);
      }
    }
  }
  for (const w of waves) if (!w || !WAVING.includes(w.part) || !(list(w.by) || typeof w.by === 'number')) return `A wave is {"part":"rh","by":[2,0,0],"every":0.4}; part is one of ${WAVING.join(', ')}.`;
  return null;
}

/** A call of one of TOOLS -> { what, names }: the movements for perform, in order, and what they are called; or { error } for the agent, and
 *  then none of them is done. known: the movements it can play, by name. */
export function called(name, args, known) {
  const list = [args?.movements ?? args].flat(), what = [], names = [], all = [...known];
  if (!list.length || list.length > LIMITS.steps) return { error: `Give 1 to ${LIMITS.steps} movements.` };
  for (const one of list) {
    const step = asked(name, typeof one === 'string' ? { movement: one } : one, all);
    if (step.error) return { error: step.error };
    what.push(step.what); names.push(step.name); all.push(step.name);
  }
  return { what, names };
}
function asked(name, one, known) {
  try {
    const { stop, play, sentences, make, thing } = understand(/^\s*point\s*at\s*$/i.test(one?.movement) ? `pointAt ${one.thing ?? ''}` : one?.movement);
    if (make || name === 'avatar_make') {   // also by the wrong tool: it is clear what it wants
      const wrong = problem(make);
      if (wrong) return { error: wrong };
      make.name = titled(make.name);
      return { what: JSON.stringify(make), name: make.name };
    }
    if (stop) return { what: 'stop', name: 'stop' };
    const found = known.find((k) => plain(k) === plain(play)) || (thing && `pointAt ${thing}`);
    if (!found && thing === null) return { error: `pointAt needs a thing, one of: ${Object.keys(THINGS).join(', ')}.` };
    if (!found) return { error: `There is no movement "${String(play).slice(0, 60)}". Take one from [MOVEMENTS], or make it with avatar_make.` };
    const count = Math.min(Math.round(num(one.sentences)) || sentences, LIMITS.sentences);
    return { what: count > 0 ? `${found} ${count}` : found, name: found };
  } catch (e) { return { error: `That could not be read as JSON (${e.message}). Write one strict JSON object.` }; }
}
