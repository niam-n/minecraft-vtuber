// Sticker mouth: a tiny drawn mouth on its own piece just in front of the face, made of square blocks like
// the rest of the character, only smaller than the skin's pixels (blocks(); pixel: 0 draws it smooth: lips()). It opens as far as you do, smiles and frowns, and goes round ("o") or wide ("ee") with
// your lips. One of the designed face's mouth styles (facerig.js); its settings are rig.mouth.sticker.
// Kept small and flat on purpose: a white strip of teeth, a pink tongue and no outline.
// Wide mouths with dark insides and drawn lips look creepy on a blocky face, and colours that aren't the
// skin's own look pasted on: by default they're worked out from the skin around the mouth (skinColours).
// Places and sizes are in skin pixels on the 8×8 face, x from the viewer's left, y from the top.
import * as THREE from 'three';

export const LOOKS = { smile: 'Smile', cat: 'Cat (ω)', fang: 'Little fang' };

export const STICKER_DEFAULTS = () => ({
  version: 7,              // older ones looked different: settings.js starts them anew
  look: 'smile',
  pixel: 0.2,              // size of its blocks; 0 = smooth curves instead
  x: 4, y: 7.4, w: 1.4,    // centre of the closed mouth (eyes often end at 7: a smile stays below them), and its width
  open: 0.95,              // height when wide open
  rest: 0.5,               // how much it smiles when you don't
  thick: 0.065,            // smooth only: how thick the closed mouth is, in the middle
  match: true,             // colours from the skin; the ones below are for when it's off
  line: '#9a6352', inside: '#b16f60', tongue: '#dd9e8d', teeth: '#faf3eb',
  showTeeth: true,
});

const CHIN = 7.93;         // the mouth never reaches below this (the face ends at 8)
const STEPS = 48;          // points along each lip
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;

/** Settings can come from a file: a missing or broken number must not stop the drawing. */
function safe(s) {
  const out = { ...STICKER_DEFAULTS(), ...s };
  for (const [k, v] of Object.entries(STICKER_DEFAULTS())) if (typeof v === 'number' && !Number.isFinite(out[k])) out[k] = v;
  return out;
}

const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
/** The colour between two [r, g, b]. */
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

/**
 * Mouth colours that belong to a skin tone ('#rrggbb'). Skins shade a face by going darker and redder in
 * steps; the mouth carries on from there, with a little rose. The teeth are white with some skin in it.
 */
export function skinColours(tone) {
  const skin = rgb(tone), light = Math.max(...skin) / 241;
  const step = (n) => skin.map((v, i) => v * [0.78, 0.66, 0.63][i] ** n);
  const rose = (n, k) => between(step(n), [205 * light, 105 * light, 100 * light], k);
  const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  return { line: hex(rose(1.9, 0.1)), inside: hex(rose(1.6, 0.35)), tongue: hex(between(step(0.7), [240 * light, 150 * light, 140 * light], 0.5)), teeth: hex(between(skin, [255, 255, 255], 0.65)) };
}

/**
 * The mouth's outline in skin pixels: { up, low: [[x, y], ...], height, hw, rim, open }. It's drawn with a line
 * rim wide around it, which rounds every corner.
 * One shape does it all: shut it's a short curved bar, and it grows into a small "D" (or "o") as it opens.
 * input: flow 0..1 how open, smile -1..1, round -1 (wide) .. 1 (round), smirk -1..1 (+ = the viewer's right corner higher).
 */
export function lips(s, input) {
  const o = clamp(input.flow || 0, 0, 1), round = clamp(input.round || 0, -1, 1), r = Math.max(0, round), wide = Math.max(0, -round);
  const e = clamp(s.rest + (input.smile || 0) * (1 + s.rest), -1, 1), cat = s.look === 'cat', size = (s.w / 0.75) ** 0.6;   // curves grow with the mouth, but less
  const smirk = Math.sign(input.smirk || 0) * clamp((Math.abs(input.smirk || 0) - 0.3) / 0.7, 0, 1);   // faces are never quite even
  const k = clamp(o / 0.3, 0, 1);                           // from a line to an opening
  // Barely open is a small dot, not a wide slit: slits look like painted lips.
  const hw = (s.w / 2) * (cat ? 1.05 : mix(1, mix(0.72, 1.1, o), k)) * (1 + 0.08 * Math.max(0, e) + 0.15 * wide - 0.35 * r);
  const bend = 0.17 * e * size * (1 - 0.7 * k) * (1 - 0.7 * r);
  const middle = (x) => {
    const t = Math.abs(x), tilt = -smirk * 0.09 * size * x * t;
    if (cat) return 0.13 * size * (Math.sin(Math.PI * t) - 0.35) - (0.02 + 0.08 * e) * size * t ** 3 + tilt;
    return bend * (0.4 - t * t) + tilt;
  };
  // Outline corners: 2 = round, more = squarer. Smiling flattens the top ("D"), frowning the bottom.
  const oval = (x, n) => (1 - Math.min(1, Math.abs(x)) ** n) ** (1 / n);
  const nUp = mix(2.2, mix(2.6 + 1.6 * Math.max(0, e), 2, r), k), nLow = mix(2.2, mix(2.2 + 1.6 * Math.max(0, -e), 2, r), k);
  const lift = cat ? 0 : mix(0.35, 0.45, r), base = cat ? middle(0.5) : middle(0);
  const room = CHIN - s.thick / 2 - s.y - base;
  const height = Math.min(o ** 0.8 * Math.max(0, s.open * (cat ? 0.7 : 1) - s.thick) * (1 - 0.2 * wide), Math.max(0.05, room / (1 - lift)));
  const rim = s.thick * 0.3, bar = s.thick / 2 - rim, up = [], low = [];
  for (let i = 0; i <= STEPS; i++) {
    // Points bunch up at the corners, where the outline turns fastest.
    const x = -Math.cos((i / STEPS) * Math.PI), y = s.y + middle(x);
    // The cat's opens under its middle, between the two bumps.
    const hang = cat ? Math.max(bar * oval(x, 2.2), oval(x / 0.6, 2.4) * (s.y + base + bar + height - y) * clamp(height / 0.05, 0, 1)) : (bar + height * (1 - lift)) * oval(x, nLow);
    up.push([s.x + x * (hw - rim), y - (bar + height * lift) * oval(x, cat ? 2.2 : nUp)]);
    low.push([s.x + x * (hw - rim), y + hang]);
  }
  return { up, low, height, hw, rim, round: r, open: k };
}

/**
 * The same mouth in square blocks: { rects: [[part, x0, y0, x1, y1], ...], height, hw, open }, in skin pixels.
 * Shut it's a row of blocks with the end ones a step higher (smile) or lower (frown). Opening, the lower jaw
 * slides down, and the end blocks become the stepped corners of a "D", or of a plain box for "o".
 * Edges stay straight and square but slide freely, so it moves as smoothly as the soft blinks.
 */
export function blocks(s, input) {
  const o = clamp(input.flow || 0, 0, 1), round = clamp(input.round || 0, -1, 1), r = Math.max(0, round), wide = Math.max(0, -round), cat = s.look === 'cat';
  const c = clamp(s.pixel, 0.05, s.w / (cat ? 7 : 4)), k = clamp(o / 0.25, 0, 1), rects = [];
  const e = clamp(s.rest + (input.smile || 0) * (1 + s.rest), -1, 1);
  const smirk = Math.sign(input.smirk || 0) * clamp((Math.abs(input.smirk || 0) - 0.3) / 0.7, 0, 1);
  const hw = Math.max(c * 1.5, (s.w / 2) * (1 - (cat ? 0.15 : 0.35) * r * k + 0.12 * wide));
  const put = (part, x0, y0, x1, y1) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3) rects.push([part, s.x + x0, y0, s.x + x1, y1]); };
  const grow = o ** 0.8 * Math.max(0, Math.min(s.open * (1 - 0.15 * wide), CHIN - s.y + 0.45) - c);   // how far it opens: down to the chin, then up a little
  if (cat) {
    // Seven blocks: the ends and the middle up, two and two down. It opens under the middle.
    const u = (hw * 2) / 7, h = Math.min(c, u), top = s.y - h / 2, up = h * (0.75 + 0.25 * e), tilt = smirk * h * 0.5;
    const deep = Math.min(grow * 0.65, CHIN - top - h);
    [[0, -up + tilt], [1, 0], [2, 0], [3, -up], [4, 0], [5, 0], [6, -up - tilt]].forEach(([i, dy]) => put('line', -hw + i * u, top + dy, -hw + (i + 1) * u, top + dy + h));
    put('inside', -1.5 * u, top + (deep > 0 ? 0 : h), 1.5 * u, top + h + deep);
    put('tongue', -u, top + h + deep * 0.45, u, top + h + deep);
    return { rects, height: deep, hw, open: k };
  }
  const top = Math.min(s.y - c / 2 - grow * 0.3, CHIN - c - grow), bottom = top + c + grow, body = k > 0 ? 'inside' : 'line';
  put(body, -hw + c, top, hw - c, bottom);
  for (const side of [-1, 1]) {
    // Shut: one block, moved up or down. Open: as tall as the mouth but for a step at the bottom (smile) or top (frown).
    const lift = c * clamp(e + side * smirk * 0.8, -1, 1), box = Math.min(1, r * 1.5), step = c * Math.min(1, grow / c) * (1 - box);
    const y0 = mix(top - lift, top + step * Math.max(0, -e), k), y1 = mix(top - lift + c, bottom - step * (e < 0 ? 1 + e : 1), k);
    put(body, side < 0 ? -hw : hw - c, y0, side < 0 ? -hw + c : hw, y1);
  }
  // Teeth and tongue once there's room: whole blocks, sliding in. Round lips hide the teeth.
  const teeth = s.showTeeth && e > -0.5 ? clamp(grow - c * 0.8, 0, c * 0.9) * (r > 0.4 ? 0 : 1) : 0;
  put('tongue', -hw + c * 1.5 - c * 0.5 * r, bottom - clamp((grow - c * 0.9) * 0.55, 0, c * 2), hw - c * 1.5 + c * 0.5 * r, bottom);
  put('teeth', -hw + c * 0.5, top, hw - c * 0.5, top + teeth);
  if (s.look === 'fang' && teeth > 0) put('teeth', hw - c * 2, top + teeth, hw - c, top + teeth + clamp(grow - c * 1.7, 0, c * 0.8));
  return { rects, height: grow, hw, open: k };
}

/** Draws the mouth on ctx, whose units are skin pixels. input: see lips(), and tone: the skin around the mouth, '#rrggbb'. */
export function drawSticker(ctx, sticker, input) {
  const s = safe(sticker);
  if (s.match && input.tone) Object.assign(s, skinColours(input.tone));
  if (s.pixel > 0) {
    // Blocks cover more than a thin line does, so the shut mouth is softer. It turns into the inside as it opens.
    const css = (c) => `rgb(${c.map(Math.round).join()})`, m = blocks(s, input), line = s.match && input.tone ? between(rgb(s.line), rgb(input.tone), 0.22) : rgb(s.line);
    const colour = { line: css(line), inside: css(between(line, rgb(s.inside), m.open)), tongue: s.tongue, teeth: s.teeth };
    const snap = (x) => Math.round(x * DETAIL) / DETAIL;   // whole texels: no seams between blocks side by side
    for (const [part, x0, y0, x1, y1] of m.rects) { ctx.fillStyle = colour[part]; ctx.fillRect(snap(x0), y0, snap(x1) - snap(x0), y1 - y0); }
    return;
  }
  const { up, low, height, hw, rim, round, open } = lips(s, input), mid = STEPS / 2, bottom = low[mid][1];
  ctx.save();
  ctx.beginPath();
  up.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  [...low].reverse().forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  // The rim of an open mouth is half skin: it keeps the teeth apart from the face without drawing lips.
  const css = (c) => `rgb(${c.map(Math.round).join()})`, inside = between(rgb(s.line), rgb(s.inside), open);
  ctx.strokeStyle = css(input.tone ? between(inside, rgb(input.tone), 0.45 * open) : inside);
  ctx.lineWidth = rim * 2; ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = css(inside);
  ctx.fill();
  ctx.clip();
  // The tongue comes up from the bottom once there's room for it.
  const th = Math.max(0, height - 0.1) * 0.75;
  if (th > 0) {
    ctx.fillStyle = s.tongue;
    ctx.beginPath(); ctx.ellipse(s.x, bottom + th * 0.2, hw * mix(0.66, 0.7, round) * (s.look === 'cat' ? 0.6 : 1), th, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Teeth: one plain white strip along the top, no lines between them. Hidden behind round lips.
  const room = clamp((height - 0.13) / 0.08, 0, 1) * (s.showTeeth ? 1 : 0), strip = s.look === 'cat' ? 0 : room * clamp(1 - round * 1.4, 0, 1) * height * 0.36;
  ctx.fillStyle = s.teeth;
  if (strip > 0.005) {
    ctx.beginPath();
    up.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    const edge = up[mid][1] + strip;   // a nearly straight lower edge, a touch lower in the middle
    ctx.lineTo(s.x + hw, edge - strip * 0.12);
    ctx.quadraticCurveTo(s.x, edge + strip * 0.12, s.x - hw, edge - strip * 0.12);
    ctx.closePath(); ctx.fill();
  }
  // The little fang: one pointed tooth below the strip.
  if (s.look === 'fang' && room > 0) {
    const x = s.x + hw * 0.42, y = up[mid][1] + strip * 0.8, w = hw * 0.32, h = room * Math.min(0.2, height * 0.3);
    ctx.beginPath(); ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.25, y + h * 0.7, x, y + h); ctx.quadraticCurveTo(x + w * 0.25, y + h * 0.7, x + w / 2, y);
    ctx.fill();
  }
  ctx.restore();
}

// ---- On the model ---------------------------------------------------------------------------
const W = 4, H = 3, DETAIL = 128;   // the piece's size in skin pixels, and texels per skin pixel

/** The mouth on the model: a small see-through plane just in front of the face, under the hat layer. */
export class MouthSticker {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W * DETAIL; this.canvas.height = H * DETAIL;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;   // stays sharp when the head turns
    // Blended, not cut out like the pixel-art parts: thin lines keep soft edges at any size.
    const opts = { map: this.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 };
    this.lit = new THREE.MeshStandardMaterial({ ...opts, metalness: 0 });
    this.unlit = new THREE.MeshBasicMaterial(opts);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.lit);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    this.key = '';
  }

  /** s: the sticker settings, or null for no sticker mouth. edits: changes when the settings are edited in place. */
  update(s, input, model, edits) {
    this.mesh.visible = !!s;
    if (!s) return;
    this.mesh.material = model.shading === 'unlit' ? this.unlit : this.lit;
    this.lit.roughness = model.roughness;
    const key = `${[input.flow, input.smile, input.round, input.smirk].map((v) => Math.round((v || 0) * 60)).join()}|${edits}|${input.tone}`;
    if (key === this.key && s === this.s) return;
    this.key = key; this.s = s;
    // The piece is centred on the mouth but kept on the face, whose front is 8×8 at z = 4.
    const { x, y } = safe(s), cx = clamp(x, W / 2, 8 - W / 2), cy = clamp(y, H / 2, 8 - H / 2), { ctx } = this;
    this.mesh.position.set(cx - 4, 8 - cy, 4.01);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(DETAIL, 0, 0, DETAIL, (W / 2 - cx) * DETAIL, (H / 2 - cy) * DETAIL);
    drawSticker(ctx, s, input);
    this.texture.needsUpdate = true;
  }
}
