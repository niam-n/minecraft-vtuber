// node scripts/build-web.mjs <folder> [--cdn <address of that folder on a CDN>]
// Makes the website version of the app. Everything runs in the visitor's browser, so it only needs a place for files:
//   <folder>/app/     the page, its code and libraries (about 4 MB): serve app/index.html, on its own or in an iframe
//                     with allow="camera". It shows only the model; the page around it has the controls (src/remote.js).
//                     app/agent.json is for a language model that gets the model as its body: { prompt, moves } (AGENT.md with the movements there are,
//                     and their ids); its tools are in app/src/agent-read.mjs
//   <folder>/files/   the tracking engine and models (about 49 MB). With --cdn, visitors get these from there instead;
//                     on localhost the page always uses the copies next to it
//   <folder>/skins/   skin PNGs (put them there yourself) and their list, skins.json, which this keeps up to date. New
//                     visitors wear the one marked "default":true; what is written in the list by hand is kept
// Not on a website: the OBS overlay and the official capes, which need server.js; and the movements from animation
// libraries (src/moves-data.js): it has only the app's own.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listed } from '../src/agent.mjs';
import { MOVE_GROUPS, OWN_MOVES } from '../src/moves-own.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--cdn');
const cdn = at < 0 ? '' : args.splice(at, 2)[1]?.replace(/\/*$/, '/');
const out = args[0] && path.resolve(args[0]);
if (!out || (at >= 0 && !/^https:\/\//.test(cdn || ''))) { console.error('usage: node scripts/build-web.mjs <folder> [--cdn https://…]'); process.exit(1); }

// The look of the website, on top of the app's own defaults.
const FIRST = {
  model: { hair: true },
  face: { rig: { useMouth: true, mouth: { style: 'sticker' } } },
  tracking: { showPreview: false },
  animation: { idleMove: 'idleNatural' },   // it never just stands there
  audio: { faceQuiet: 0.08 },   // the mouth opens in ordinary speech, also for someone who didn't calibrate
  scene: {
    background: 'transparent',   // the website's own shows through (its iframe needs color-scheme: dark, like the app) ...
    place: 'office',             // ... around the detective's office
    camera: { pos: [57, 26, 57], target: [0, 16, 0] },   // the whole model in the middle, with room to raise the arms, from the side with Arii's leg bow
  },
};

const app = path.join(out, 'app'), files = path.join(out, 'files'), skins = path.join(out, 'skins');
const version = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name, 'package.json'), 'utf8')).version;
const vision = 'node_modules/@mediapipe/tasks-vision';
const engine = `wasm-${version(vision)}`;   // in the address, so an updated app never gets an old engine from a cache

const copy = (from, to) => {
  const src = path.join(ROOT, from);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  // Unchanged big files keep their date, and nothing that watches the folder wakes up for them.
  const same = fs.existsSync(to) && fs.statSync(to).size === fs.statSync(src).size && fs.readFileSync(to).equals(fs.readFileSync(src));
  if (!same) fs.copyFileSync(src, to);
};
const write = (to, text) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); };

// ---- app/: made from scratch each time (only ever delete a folder this script made)
if (fs.existsSync(app)) {
  if (!fs.existsSync(path.join(app, 'src', 'site.js'))) throw new Error(`${app} is not a build of this app: not touching it`);
  fs.rmSync(app, { recursive: true });
}
const NOT_ON_A_WEBSITE = new Set(['site.js', 'capes.json', 'moves-data.js', 'default-skin.png']);
for (const name of fs.readdirSync(path.join(ROOT, 'src'), { recursive: true })) {
  const rel = name.split(path.sep).join('/');
  if (NOT_ON_A_WEBSITE.has(rel) || fs.statSync(path.join(ROOT, 'src', name)).isDirectory()) continue;
  copy(`src/${rel}`, path.join(app, 'src', name));
}
for (const f of ['three/build/three.module.js', 'three/build/three.core.js', 'three/examples/jsm/controls/OrbitControls.js', 'three/LICENSE',
  'lil-gui/dist/lil-gui.esm.js', 'lil-gui/dist/lil-gui.min.css', 'lil-gui/LICENSE.md',
  '@mediapipe/tasks-vision/vision_bundle.mjs', '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js',
]) copy(`node_modules/${f}`, path.join(app, 'vendor', f));
copy('scripts/Apache-2.0.txt', path.join(app, 'vendor/@mediapipe/tasks-vision/LICENSE'));
copy('LICENSE', path.join(app, 'LICENSE'));

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replaceAll('"/vendor/', '"./vendor/').replace('src="/src/', 'src="./src/')
  .replace('<title>', '<meta name="robots" content="noindex">\n  <title>')   // the page around it is the one to find
  .replace('Drop a skin PNG, a cape, a background image/video, or a settings file', 'Drop a skin PNG')
  .replace('</head>', '  <style>body > :not(#bg, #stage, #drop) { display: none !important; }</style>\n</head>');   // only the model
if (/["'(]\/(src|vendor|models|api)\//.test(html)) throw new Error('index.html still has an address from the top of the site');
write(path.join(app, 'index.html'), html);
write(path.join(app, 'src', 'moves-data.js'), '// The website has only the movements made for this app (moves-own.mjs, dances.mjs).\nexport const MOVES = [];\n');
const guide = fs.readFileSync(path.join(ROOT, 'AGENT.md'), 'utf8').replace(/\r\n/g, '\n').replace(/^<!--[^]*?-->\s*/, '').trim();
write(path.join(app, 'agent.json'), `${JSON.stringify({ prompt: guide.replace('{{moves}}', () => listed(MOVE_GROUPS, OWN_MOVES)), moves: OWN_MOVES.map((m) => m.id) })}\n`);
write(path.join(app, 'config.js'), `export default ${JSON.stringify({ version: JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version })};\n`);
write(path.join(app, 'src', 'site.js'), `// Made by scripts/build-web.mjs: where the website version's files are.
const app = new URL('../', import.meta.url).href;
const here = /(^|\\.)localhost$|^127\\.0\\.0\\.1$/.test(location.hostname);
const big = here ? new URL('../', app).href : ${cdn ? JSON.stringify(cdn) : "new URL('../', app).href"};
export const SITE = {
  web: true,
  root: app,
  models: \`\${big}files/models/\`,
  wasm: \`\${app}vendor/@mediapipe/tasks-vision/wasm\`,
  wasmFiles: \`\${big}files/${engine}\`,
  skins: \`\${big}skins/\`,
  first: ${JSON.stringify(FIRST)},
};
`);

// ---- files/
for (const f of ['face_landmarker', 'pose_landmarker_lite', 'pose_landmarker_full']) copy(`models/${f}.task`, path.join(files, 'models', `${f}.task`));
for (const f of ['vision_wasm_internal', 'vision_wasm_module_internal']) copy(`${vision}/wasm/${f}.wasm`, path.join(files, engine, `${f}.wasm`));

// ---- skins/skins.json
fs.mkdirSync(skins, { recursive: true });
const listFile = path.join(skins, 'skins.json');
const known = new Map((fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : []).map((s) => [s.file, s]));
const nice = (file) => { const t = file.replace(/\.png$/i, '').replace(/[-_]+/g, ' ').trim(); return t[0].toUpperCase() + t.slice(1); };
const pngs = fs.readdirSync(skins).filter((f) => /\.png$/i.test(f)).sort();
const list = [...known.values()].filter((s) => pngs.includes(s.file));   // keeps the order set by hand; new ones go last
for (const file of pngs) if (!known.has(file)) list.push({ file, name: nice(file) });
write(listFile, `[\n${list.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`);

const size = (dir) => fs.readdirSync(dir, { recursive: true }).reduce((n, f) => { const s = fs.statSync(path.join(dir, f)); return n + (s.isFile() ? s.size : 0); }, 0);
console.log(`app/ ${(size(app) / 1e6).toFixed(1)} MB, files/ ${(size(files) / 1e6).toFixed(1)} MB, ${list.length} skins → ${out}`);
