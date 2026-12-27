// node scripts/list-moves.mjs: writes MOVEMENTS.md, the list of every movement and where it comes from.
// With --check it only says whether that list is up to date (npm run check).
import fs from 'node:fs';
import { MOVE_GROUPS, OWN_MOVES } from '../src/moves-own.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const LIBRARY = read('src/moves-data.js').split('\n').filter((l) => l.startsWith('{"id"')).map((l) => JSON.parse(l.replace(/,$/, '')));
const POSES = [...read('src/poses.js').matchAll(/id: '(\w+)', short: '[^']*', label: '([^']*)', key: '(\w)'/g)].map(([, id, label, key]) => ({ id, label, key }));
const MOVES = [...LIBRARY, ...OWN_MOVES], names = new Map(MOVES.map((m) => [m.id, m.label]));
if (!LIBRARY.length || !POSES.length) throw new Error('nothing found: has the way moves-data.js or poses.js is written changed?');

// Sets that work well on keys (Movements → Set keys).
const SETS = {
  'In the background, all the time': ['idleNatural', 'idleSway', 'idleGroove', 'idleInspector', 'idleLedge'],
  'Every stream': ['hiChat', 'thanks', 'celebrate', 'laugh', 'wink', 'readChat', 'pointDown', 'byeBye'],
  'Games': ['gamepad', 'jumpScare', 'scared', 'deskSlam', 'yes', 'proud'],
  'Singing and music': ['sing', 'headphones', 'lightSticks', 'airGuitar', 'idol'],
  'Detective': ['ponder', 'magnifier', 'notes', 'eureka', 'accuse', 'evidence', 'caseClosed', 'hatTip'],
  'Just chatting': ['sitTalk', 'gestures', 'drink', 'phoneScroll', 'stretch', 'yawn'],
};
for (const id of Object.values(SETS).flat()) if (!names.has(id)) throw new Error(`no movement ${id}`);

const cell = (s) => s.replace(/\|/g, '\\|').replace(/§./g, '');
const where = (m) => (m.source === 'own' ? '**Ours**' : cell(m.source));
const row = (m) => `| ${cell(m.label)} | ${where(m)} | ${m.loop ? (m.n - m.from > 1 ? 'until stopped' : 'stays') : `${((m.n - 1) / m.fps).toFixed(1)} s`}${m.bpm ? `, ${m.bpm} BPM` : ''} | \`${m.id}\` |`;
const count = (test) => MOVES.filter(test).length;
const text = `# Movements

<!-- Made by scripts/list-moves.mjs: don't edit by hand. -->

${MOVES.length} movements, all in the *Movements* folder of the panel.

| Where from | How many | Licence |
|---|---|---|
| **Ours**: written in code for this avatar (\`src/moves-own.mjs\`, dances in \`src/dances.mjs\`) | ${OWN_MOVES.length} | the app's own (MIT) |
| [Emotecraft's emote collection](https://github.com/KosmX/Emotecraft-emotes) | ${count((m) => m.source.startsWith('Emotecraft'))} | CC0 |
| Quaternius's [Universal Animation Library 1](https://quaternius.com/packs/universalanimationlibrary.html) | ${count((m) => m.source.startsWith('Quaternius 1'))} | CC0 |
| Quaternius's [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) | ${count((m) => m.source.startsWith('Quaternius 2'))} | CC0 |

CC0 means free for anything, streams included, without naming the author. The ones from outside are listed with the file or
clip they are made from, and what was changed. They were converted to this avatar by \`scripts/build-moves.mjs\`.
Left out on purpose: dances copied from Fortnite and other games.

The website version has only ours.

## Good to have on keys

*Movements → Set keys* puts any of them on a key.

${Object.entries(SETS).map(([name, ids]) => `- **${name}:** ${ids.map((id) => names.get(id)).join(' · ')}`).join('\n')}

${Object.entries(MOVE_GROUPS).map(([group, name]) => { const list = MOVES.filter((m) => m.group === group); return `## ${name} (${list.length})\n\n| Movement | Where from | How long | id |\n|---|---|---|---|\n${list.map(row).join('\n')}\n`; }).join('\n')}
## Preset poses (${POSES.length})

Not movements: arm poses the original app came with, written in code (\`src/poses.js\`). Nothing from outside.

| Pose | Key |
|---|---|
${POSES.map((p) => `| ${cell(p.label)} | ${p.key} |`).join('\n')}
`;
const file = new URL('../MOVEMENTS.md', import.meta.url);
if (process.argv.includes('--check')) {
  if (!fs.existsSync(file) || read('MOVEMENTS.md') !== text) { console.error('MOVEMENTS.md is out of date: run node scripts/list-moves.mjs'); process.exit(1); }
  console.log(`ok: MOVEMENTS.md lists ${MOVES.length} movements`);
} else { fs.writeFileSync(file, text); console.log(`MOVEMENTS.md: ${MOVES.length} movements, ${OWN_MOVES.length} of them ours`); }
