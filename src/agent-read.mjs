// What an agent (a language model with this avatar as its body) can ask for, and reading what it wrote. No imports: the server the
// agent runs on uses this too, to answer its tool calls; agent.mjs makes the movements, in the browser. AGENT.md explains it all to the agent.
//
// The way of a movement: the agent calls a tool -> called() checks it and the agent gets an answer at once -> the page holds the
// movement until the agent's voice gets to the words that come after the call -> window.vtuber.perform(what) (remote.js) does it.
//
// `what`, for perform, is one of:
//   laugh            a movement by its id (or its name, or the name of one it made before)
//   idol 20          the same, and for how many seconds, if it is one that repeats
//   stop             ends what is on
//   { ... }          a new movement: { name, secs | bpm + beats, loop, keys: [{ t, take, ...parts }], waves: [...] }, also as text

export const LIMITS = { secs: [0.5, 20], keys: 24, waves: 8, pixelsPerSec: 200, turnPerSec: 600, stepPerSec: 45, chars: 6000 };
/** Seconds one that repeats goes on when the agent doesn't say, and at most. */
export const REPEAT = { usual: 8, most: 120 };

export const PLACE_NAMES = ['down', 'hip', 'behind', 'folded', 'belly', 'chest', 'together', 'ready', 'desk', 'cheek', 'chin', 'mouth', 'eyes', 'ear', 'hat', 'paw', 'front', 'wave', 'up', 'out'];
export const ELBOW_NAMES = ['low', 'side', 'out', 'back'];
const HANDS = ['rh', 'lh', 'both', 'hands'], ELBOWS = ['re', 'le', 'elbows'], LISTS = ['hip', 'hips', 'torso', 'head', 'rf', 'lf', 'rk', 'lk', 'place'], NUMBERS = ['t', 'take', 'air', 'spin'];
export const WAVING = ['rh', 'lh', 'both', 'hands', 'hip', 'hips', 'torso', 'head', 'rf', 'lf', 'air'];

/** The tools for the agent, as function declarations (JSON schema). */
export const TOOLS = [
  {
    name: 'avatar_play',
    description: 'Move your body with a movement there is: one from [MOVEMENTS], or one you made earlier in this call. It is held until your voice says the words that come after this call, and then done along with them.',
    parameters: {
      type: 'object',
      properties: {
        movement: { type: 'string', description: 'Its id, such as laugh or idol; the name you gave it, if you made it; or stop, to end the one that is on.' },
        seconds: { type: 'number', description: `Only for one marked ~, which repeats: for how long. ${REPEAT.usual} when left out.` },
      },
      required: ['movement'],
    },
  },
  {
    name: 'avatar_make',
    description: 'Move your body with a new movement that you make up yourself, for anything [MOVEMENTS] does not have. It is held and done along with your words like the others, and avatar_play can do it again by its name.',
    parameters: {
      type: 'object',
      properties: { movement: { type: 'string', description: 'The movement as one JSON object, written as [MAKING A MOVEMENT] explains: {"name":...,"secs":...,"keys":[...],"waves":[...]}' } },
      required: ['movement'],
    },
  },
];

const num = (x) => (Number.isFinite(+x) ? +x : 0);
/** What an agent wrote -> { stop }, { play, secs } or { make, secs }. Forgives small slips in the JSON. */
export function understand(text) {
  if (text && typeof text === 'object') return { make: text, secs: num(text.for) };
  const said = String(text ?? '').replace(/```(json)?/g, '').trim();
  if (said.length > LIMITS.chars) throw new Error('too long');
  if (said.startsWith('{')) {
    let make;
    try { make = JSON.parse(said); } catch {
      make = JSON.parse(said.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/,\s*([}\]])/g, '$1').replace(/([[,:]\s*)\+(\d)/g, '$1$2'));
    }
    return { make, secs: num(make.for) };
  }
  const [, play, secs] = said.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?)\s*s?)?$/s);
  return /^(stop|none)$/i.test(play) ? { stop: true } : { play, secs: num(secs) };
}

/** For finding a movement by whatever name the agent uses for it. */
export const plain = (s) => String(s).normalize('NFD').replace(/đ/gi, 'd').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/** The name of a new movement. No number at its end: in "idol 20" that is the seconds. */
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

/** A call of one of TOOLS -> { what } for perform, or { error } for the agent. known: the movements it can play, by name. */
export function called(name, args, known) {
  const text = args?.movement;
  try {
    if (name === 'avatar_make') {
      const { make } = understand(text), wrong = problem(make);
      if (!wrong) make.name = titled(make.name);
      return wrong ? { error: wrong } : { what: JSON.stringify(make), name: make.name };
    }
    const { stop, play, secs, make } = understand(text);
    if (make) return called('avatar_make', args, known);   // the wrong tool, but it is clear what it wants
    if (stop) return { what: 'stop', name: 'stop' };
    const found = known.find((k) => plain(k) === plain(play));
    if (!found) return { error: `There is no movement "${String(play).slice(0, 60)}". Take one from [MOVEMENTS], or make it with avatar_make.` };
    const long = num(args.seconds) || secs;
    return { what: long > 0 ? `${found} ${Math.min(long, REPEAT.most)}` : found, name: found };
  } catch (e) { return { error: `That could not be read as JSON (${e.message}). Write one strict JSON object.` }; }
}
