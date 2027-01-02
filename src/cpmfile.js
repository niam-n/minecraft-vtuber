// Reads Customizable Player Models projects (.cpmproject, github.com/tom5454/CustomPlayerModels): a zip with
// config.json (the parts), skin.png (their texture) and animations/*.json. No page or three.js code in here, so
// scripts/check-cpm.mjs can run it. Files come from other people: everything is bounded and checked before it's used.
import { t } from './i18n.js';

export const MAX_CPM_BYTES = 2 * 1024 * 1024;   // the file: it's kept in the settings the overlay gets
const MAX_UNPACKED = 24 * 1024 * 1024, MAX_FILES = 1000, MAX_PARTS = 4000, MAX_DEPTH = 64, MAX_FRAMES = 2000, MAX_TEXTURE = 1024;

const notCpm = (why) => new Error(t('Not a CPM project file: {why}', { why }));
const isPng = (b) => b.length > 24 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v);

async function inflate(bytes, max) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw notCpm(t('it unpacks to too much data')); }   // a zip bomb
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** The files in a zip, name -> bytes. Only the ones wanted(name) picks are unpacked. */
export async function readZip(bytes, wanted = () => true) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 65558 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw notCpm(t('it is not a zip'));
  const files = new Map(), count = v.getUint16(end + 10, true);
  if (count > MAX_FILES) throw notCpm(t('it has too many files'));
  let at = v.getUint32(end + 16, true), left = MAX_UNPACKED;
  try {
    for (let i = 0; i < count; i++) {
      if (v.getUint32(at, true) !== 0x02014b50) throw new RangeError();
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true);
      const local = v.getUint32(at + 42, true), name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
      if (!wanted(name)) continue;
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = bytes.subarray(start, start + size);
      if (raw.length !== size || (method !== 0 && method !== 8)) throw new RangeError();
      const data = method ? await inflate(raw, left) : raw;
      left -= data.length;
      if (left < 0) throw notCpm(t('it unpacks to too much data'));
      files.set(name, data);
    }
  } catch (e) {
    if (e instanceof RangeError || e instanceof TypeError) throw notCpm(t('the zip is damaged'));
    throw e;
  }
  return files;
}

/** JSON from the zip. Part ids are 64-bit numbers, more than a JS number holds exactly: they're kept as text. */
function json(bytes) {
  let text;   // CPM on Windows can save names in the system's encoding ("¬_¬")
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  text = text.replace(/"storeID"\s*:\s*(-?\d+)/g, '"storeID":"$1"');
  const out = JSON.parse(text);
  if (!out || typeof out !== 'object') throw new SyntaxError();
  return out;
}

const num = (v, d = 0, max = 4096) => (Number.isFinite(v) ? Math.min(max, Math.max(-max, v)) : d);
const vec = (v, d = 0) => [num(v?.x, d), num(v?.y, d), num(v?.z, d)];
const color = (v) => { const n = parseInt(v, 16); return Number.isFinite(n) ? n & 0xffffff : 0xffffff; };
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const text = (v, d = '') => (typeof v === 'string' ? v.slice(0, 80) : d);

/** The body parts CPM parts hang from, in the file's names -> this app's (model.js groups). */
// In CPM's own order: animations name a body part by its place in it (0 = head).
export const CPM_ROOTS = { head: 'head', body: 'body', left_arm: 'leftArm', right_arm: 'rightArm', left_leg: 'leftLeg', right_leg: 'rightLeg' };

function readElement(e, count, depth) {
  if (++count.n > MAX_PARTS || depth > MAX_DEPTH) throw notCpm(t('it has too many parts'));
  const size = vec(e.size, 1).map((v) => Math.max(0, v));
  const out = {
    id: String(e.storeID ?? ''), name: text(e.name), hidden: !!e.hidden,
    pos: vec(e.pos), rotation: vec(e.rotation), scale: vec(e.rscale, 1).map((v) => Math.max(0.01, v)),   // what CPM draws it at, at least
    size, offset: vec(e.offset), meshScale: vec(e.scale, 1), inflate: num(e.mcScale),
    // 0: a plain coloured box, not a textured one.
    texSize: e.texture ? Math.min(64, Math.max(1, Math.abs(num(e.textureSize, 1)) | 0)) : 0,
    u: num(e.u) | 0, v: num(e.v) | 0, mirror: !!e.mirror, color: color(e.color), recolor: !!e.recolor,
    glow: !!e.glow, singleTex: !!e.singleTex, extrude: !!e.extrude, faceUV: null,
    item: !!e.itemRenderer, copy: null, children: [],
  };
  if (e.faceUV && typeof e.faceUV === 'object') {
    out.faceUV = {};
    for (const side of ['up', 'down', 'north', 'south', 'east', 'west']) {
      const f = e.faceUV[side];
      if (f && typeof f === 'object') out.faceUV[side] = { sx: num(f.sx), sy: num(f.sy), ex: num(f.ex), ey: num(f.ey), rot: ((num(+f.rot) / 90) | 0) & 3 };
    }
  }
  const c = e.copyTransform;
  if (c && typeof c === 'object') out.copy = { from: String(c.storeID ?? ''), on: ['px', 'py', 'pz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz'].map((k) => !!c[k]), visible: !!c.cv, additive: !!c.additive, multiply: num(c.multiply, 1) };
  out.children = list(e.children).map((x) => readElement(x, count, depth + 1));
  return out;
}

const TYPES = [['$layer$', 'layer'], ['$value$', 'value'], ['$pre$', null], ['$post$', null]];
// Poses that fit someone sitting at a desk. CPM's others (swimming, holding a bow...) never happen here.
const VANILLA = ['standing', 'global', 'speaking', 'head_rotation_yaw', 'head_rotation_pitch'];

/** One animations/*.json. type: idle | speaking | yaw | pitch | pose | gesture | layer | value; null when it's never played here. */
function readAnimation(file, a) {
  const kind = file[0], frames = list(a.frames);
  let name = text(a.name, 'Unnamed'), type, global = false;
  if (kind === 'v') {
    // v_<pose>_<name>_<number>.json. "standing" is also how gestures' own names start, but those are g_ files.
    const pose = VANILLA.find((p) => file.slice(2).startsWith(p));
    global = pose === 'global';   // plays in every pose, not only when standing
    type = { standing: 'idle', global: 'idle', speaking: 'speaking', head_rotation_yaw: 'yaw', head_rotation_pitch: 'pitch' }[pose];
  } else if (kind === 'c') type = 'pose';
  else if (kind === 'g') {
    type = 'gesture';
    for (const [prefix, as] of TYPES) if (name.startsWith(prefix)) { type = as; name = name.slice(prefix.length); }
  }
  if (!type || !frames.length || frames.length > MAX_FRAMES) return null;
  const label = name.split('#')[0].trim() || 'Unnamed';   // "Name#2": several files that play as one
  return {
    id: `${type}:${label}`, name: label, type, global, additive: !!a.additive, loop: !!a.loop, hidden: !!a.hidden,
    duration: Math.min(600e3, Math.max(1, num(a.duration, 1000, 600e3))), priority: num(a.priority) | 0,
    interpolator: text(a.interpolator, 'poly_loop').toLowerCase(), layerDefault: num(a.layerDefault), group: text(a.group),
    frames: frames.map((f) => new Map(list(f.components).map((c) => [String(c.storeID ?? ''),
      { pos: vec(c.pos), rotation: vec(c.rotation), scale: vec(c.scale, 1), color: color(c.color), show: !!c.show }]))),
  };
}

/**
 * bytes (Uint8Array) of a .cpmproject -> { slim, texture (PNG bytes or null), grid: [w, h], animated, roots, animations }.
 * Throws an Error with a message for the user.
 */
export async function readCpmProject(bytes) {
  if (bytes.length > MAX_CPM_BYTES) throw new Error(t('That CPM model is too large (max {n} MB)', { n: MAX_CPM_BYTES / 1024 / 1024 }));
  const files = await readZip(bytes, (n) => n === 'config.json' || n === 'skin.png' || /^animations\/[^/]+\.json$/.test(n));
  if (!files.has('config.json')) throw notCpm(t('config.json is missing'));
  let c;
  try { c = json(files.get('config.json')); } catch { throw notCpm(t('config.json is damaged')); }
  const count = { n: 0 }, roots = [], order = Object.values(CPM_ROOTS);
  for (const e of list(c.elements)) {
    // Custom parts (armour, elytra, cape) only show when they're worn in the game.
    const part = !e.customPart && CPM_ROOTS[String(e.id).toLowerCase()];
    if (!part) continue;
    roots.push({ part, id: e.dup ? String(e.storeID ?? '') : String(order.indexOf(part)), show: !!e.show, pos: vec(e.pos), rotation: vec(e.rotation), still: !!e.disableVanillaAnim,
      children: list(e.children).map((x) => readElement(x, count, 1)) });
  }
  if (!roots.length) throw notCpm(t('it has no body parts'));
  // Files without an own part for a limb leave it as Minecraft draws it.
  for (const part of order) if (!roots.some((r) => r.part === part)) roots.push({ part, id: String(order.indexOf(part)), show: true, pos: [0, 0, 0], rotation: [0, 0, 0], still: false, children: [] });
  const texture = files.get('skin.png') || null;
  if (texture) {
    const v = new DataView(texture.buffer, texture.byteOffset, texture.byteLength);
    if (!isPng(texture) || !(v.getUint32(16) <= MAX_TEXTURE && v.getUint32(20) <= MAX_TEXTURE)) throw notCpm(t('its texture is not a PNG of at most {max}×{max}', { max: MAX_TEXTURE }));
  }
  const animations = [];
  for (const [name, data] of files) {
    if (!name.startsWith('animations/')) continue;
    let a = null;
    try { a = readAnimation(name.slice('animations/'.length), json(data)); } catch { /* one broken animation: the model still works */ }
    if (a) animations.push(a);
  }
  const xy = (v) => [num(v?.x) | 0, num(v?.y) | 0];
  return {
    slim: c.skinType === 'slim', texture, grid: [num(c.skinSize?.x, 64) || 64, num(c.skinSize?.y, 64) || 64],
    animated: list(c.textures?.skin?.anim).slice(0, 64).map((a) => ({ start: xy(a.start), size: xy(a.size), from: xy(a.from), time: num(a.frameTime, 0, 600e3), count: num(a.frameCount) | 0, across: !!a.anX, blend: !!a.interpolate }))
      .filter((a) => a.time > 0 && a.count > 0 && a.size[0] > 0 && a.size[1] > 0),
    roots, animations,
  };
}

const DATA_URL = 'data:application/zip;base64,';
/** A CPM model as the app keeps it: { name, dataURL (the file), project }. */
export async function cpmFromBytes(bytes, name) {
  const project = await readCpmProject(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { name, dataURL: DATA_URL + btoa(bin), project };
}
export async function cpmFromFile(file) {
  if (/\.cpmmodel$/i.test(file.name)) throw new Error(t('.cpmmodel files are exported for the game and can\'t be read here. Use the .cpmproject file from the CPM editor'));
  if (file.size > MAX_CPM_BYTES) throw new Error(t('That CPM model is too large (max {n} MB)', { n: MAX_CPM_BYTES / 1024 / 1024 }));
  return cpmFromBytes(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.cpmproject$/i, '').slice(0, 60));
}
/** From saved, imported or received data. Throws when it isn't one. */
export async function cpmFromDataURL(url, name = '') {
  if (typeof url !== 'string' || !url.startsWith(DATA_URL) || url.length > MAX_CPM_BYTES * 1.4) throw notCpm(t('it is not a zip'));
  return cpmFromBytes(Uint8Array.from(atob(url.slice(DATA_URL.length)), (c) => c.charCodeAt(0)), name);
}

const KEY = 'mcvt.cpm.v1';
export function storeCpm(cpm) {
  try { if (cpm) localStorage.setItem(KEY, cpm.dataURL); else localStorage.removeItem(KEY); }
  catch (e) { console.warn('CPM model too large to remember in the browser', e); }
}
export async function storedCpm(name) {
  const url = localStorage.getItem(KEY);
  if (!url) return null;
  try { return await cpmFromDataURL(url, name); } catch { return null; }
}
