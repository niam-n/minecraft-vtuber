// Builds a 3D Minecraft character from a skin as voxel geometry.
// Units: 1 world unit = 1 Minecraft pixel. The model faces +Z, Y is up,
// feet at y = 0. The character's right side is at -X.
import * as THREE from 'three';
import { Accessories } from './accessories.mjs';
import { composeState, skinTone, toneAt } from './faces.js';
import { Nametag } from './nametag.js';
import { FaceRig, mouthRow } from './facerig.js';
import { Lid, LidSlide } from './blink.js';
import { HairSwing, HAIR_ROWS, HAIR_SIDES } from './hair.js';
import { isIdle, sampleMove, turnsHead } from './moves.js';
import { turnHead } from './lens.mjs';
import { legTo } from './turning.mjs';

/**
 * The six faces of a Minecraft "box UV" part of size W×H×D texels.
 * su/sv: offset of the face's strip inside the part's texture block.
 * cell(i, j): which grid cell (cx, cy, cz) texture pixel (i, j) of the strip belongs to.
 */
export function faceSpecs(W, H, D) {
  return [
    { name: 'right',  axis: 0, sign: -1, su: 0,         sv: D, cols: D, rows: H, cell: (i, j) => [0, H - 1 - j, i] },
    { name: 'front',  axis: 2, sign: 1,  su: D,         sv: D, cols: W, rows: H, cell: (i, j) => [i, H - 1 - j, D - 1] },
    { name: 'left',   axis: 0, sign: 1,  su: D + W,     sv: D, cols: D, rows: H, cell: (i, j) => [W - 1, H - 1 - j, D - 1 - i] },
    { name: 'back',   axis: 2, sign: -1, su: 2 * D + W, sv: D, cols: W, rows: H, cell: (i, j) => [W - 1 - i, H - 1 - j, 0] },
    { name: 'top',    axis: 1, sign: 1,  su: D,         sv: 0, cols: W, rows: D, cell: (i, j) => [i, H - 1, j] },
    { name: 'bottom', axis: 1, sign: -1, su: D + W,     sv: 0, cols: W, rows: D, cell: (i, j) => [i, 0, j] },
  ];
}

// Part layout: size in MC pixels, base/outer texture origins, and the box's
// min corner relative to its pivot group. Arms get their width at build time.
function partDefs(slim) {
  const aw = slim ? 3 : 4;
  return {
    head:     { size: [8, 8, 8],   uv: [0, 0],   outer: [32, 0],  min: [-4, 0, -4],      inflate: 0.5 },
    body:     { size: [8, 12, 4],  uv: [16, 16], outer: [16, 32], min: [-4, 0, -2],      inflate: 0.25 },
    rightArm: { size: [aw, 12, 4], uv: [40, 16], outer: [40, 32], min: [-aw / 2, -10, -2], inflate: 0.25 },
    leftArm:  { size: [aw, 12, 4], uv: [32, 48], outer: [48, 48], min: [-aw / 2, -10, -2], inflate: 0.25 },
    rightLeg: { size: [4, 12, 4],  uv: [0, 16],  outer: [0, 32],  min: [-2, -12, -2],    inflate: 0.25 },
    leftLeg:  { size: [4, 12, 4],  uv: [16, 48], outer: [0, 48],  min: [-2, -12, -2],    inflate: 0.25 },
  };
}

const _c = new THREE.Color();
const _idleQ = new THREE.Quaternion(), _armQ = new THREE.Quaternion();
function srgb(r, g, b) { _c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return [_c.r, _c.g, _c.b]; }

class GeoBuffer {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // One axis-aligned face of a box centred at c with half-sizes hs.
  boxFace(c, hs, axis, sign, color) {
    const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    if (sign < 0) corners.reverse();
    const base = this.pos.length / 3;
    const n = [0, 0, 0]; n[axis] = sign;
    for (const [s1, s2] of corners) {
      const p = [c[0], c[1], c[2]];
      p[axis] += sign * hs[axis];
      p[a1] += s1 * hs[a1];
      p[a2] += s2 * hs[a2];
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.col.push(color[0], color[1], color[2]);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  box(c, hs, color) { for (let a = 0; a < 3; a++) { this.boxFace(c, hs, a, 1, color); this.boxFace(c, hs, a, -1, color); } }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Which part shows where the faces of two parts lie in one plane, as the sides of a thigh and a bent shin do: the one with
 * the lower rank. Without this they flicker. Per part: above its joint, and below it; the head and what is worn have 0.
 */
const RANKS = { body: [1, 1], rightArm: [2, 3], leftArm: [2, 3], rightLeg: [4, 6], leftLeg: [5, 7] };
function setRanks(geo, [upper, lower] = [0, 0], splitY = -Infinity) {
  const pos = geo.attributes.position, rank = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) rank[i] = pos.getY(i) > splitY - 1e-4 ? upper : lower;
  geo.setAttribute('rank', new THREE.BufferAttribute(rank, 1));
}
/** Draws every vertex a little further away the higher its rank, straight along the line of sight: nothing changes its shape. */
function byRank(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float rank;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mvPosition.xyz *= 1.0 + 0.0002 * rank;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return material;
}

/** Builds base + outer layer geometry for one body part. */
function buildPart(def, skin, opts) {
  const s = skin.scale, e = 1 / s;               // texels per MC pixel, MC pixels per texel
  const [W, H, D] = def.size.map((v) => v * s);  // grid size in texels
  const dims = def.size;                           // size in world units
  const P0 = def.min;
  const img = skin.data;
  const px = (x, y) => { const k = (y * img.width + x) * 4; return [img.data[k], img.data[k + 1], img.data[k + 2], img.data[k + 3]]; };
  const buf = new GeoBuffer();
  const specs = faceSpecs(W, H, D);

  // ---- Base layer: one voxel per surface cell, each face coloured by its own texture pixel.
  // Transparent pixels (opts.transparent) leave a hole; Minecraft itself draws the base layer opaque.
  // Through a hole you see the inside of the part: the materials draw both sides of every face.
  const cells = new Map();
  const [bu, bv] = def.uv.map((v) => v * s);
  for (const f of specs) {
    for (let j = 0; j < f.rows; j++) for (let i = 0; i < f.cols; i++) {
      const [r, g, b, a] = px(bu + f.su + i, bv + f.sv + j);
      if (opts.transparent && a < 128) continue;
      const cell = f.cell(i, j);
      const key = cell[0] + W * (cell[1] + H * cell[2]);
      let entry = cells.get(key);
      if (!entry) cells.set(key, (entry = { cell, faces: {} }));
      entry.faces[f.axis * 2 + (f.sign > 0 ? 1 : 0)] = srgb(r, g, b);
    }
  }
  const hsBase = [e / 2, e / 2, e / 2];
  for (const { cell, faces } of cells.values()) {
    const c = [0, 1, 2].map((a) => P0[a] + (cell[a] + 0.5) * e);
    for (const [fk, color] of Object.entries(faces)) {
      const axis = fk >> 1, sign = fk & 1 ? 1 : -1;
      buf.boxFace(c, hsBase, axis, sign, color);
    }
  }

  // ---- Outer layer (hat / jacket / sleeves / trousers).
  const outerStart = buf.pos.length / 3;
  if (opts.showOuter) {
    const [ou, ov] = def.outer.map((v) => v * s);
    const t = opts.outerThickness;
    const center = dims.map((d, a) => P0[a] + d / 2);
    for (const f of specs) {
      const a1 = (f.axis + 1) % 3, a2 = (f.axis + 2) % 3;
      const surface = P0[f.axis] + (f.sign > 0 ? dims[f.axis] : 0);
      for (let j = 0; j < f.rows; j++) for (let i = 0; i < f.cols; i++) {
        const [r, g, b, a] = px(ou + f.su + i, ov + f.sv + j);
        if (a < 128) continue;
        const color = srgb(r, g, b);
        const cell = f.cell(i, j);
        const c = [0, 1, 2].map((ax) => P0[ax] + (cell[ax] + 0.5) * e);
        if (opts.outerStyle === 'voxel') {
          c[f.axis] = surface + f.sign * t / 2;
          const hs = [0, 0, 0];
          hs[f.axis] = t / 2; hs[a1] = e / 2; hs[a2] = e / 2;
          buf.box(c, hs, color);
        } else {
          // Vanilla style: a flat textured shell inflated slightly around the part.
          const inf = def.inflate;
          const k = dims.map((d) => (d + 2 * inf) / d);
          const hs = [0, 0, 0];
          hs[a1] = e / 2 * k[a1]; hs[a2] = e / 2 * k[a2];
          for (const ax of [a1, a2]) c[ax] = center[ax] + (c[ax] - center[ax]) * k[ax];
          c[f.axis] = surface + f.sign * inf;
          buf.boxFace(c, hs, f.axis, f.sign, color);   // seen from inside too (double-sided materials)
        }
      }
    }
  }
  const geo = buf.toGeometry();
  geo.userData.outerStart = outerStart;   // vertices from here on are the outer layer (see addHairSkin)
  setRanks(geo);
  return geo;
}

/**
 * Fake elbow: every vertex above the middle of the joint row follows the upper arm
 * (bone 0), everything below follows the forearm (bone 1). The joint row's voxels
 * straddle that line, so that row of pixels stretches when the elbow bends.
 */
function addElbowSkin(geo, splitY) {
  const pos = geo.attributes.position;
  const idx = new Uint16Array(pos.count * 4), w = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    idx[i * 4] = pos.getY(i) > splitY - 1e-4 ? 0 : 1;
    w[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}

/**
 * Hair: only the front half of the head's outer layer swings. It lies on three sides of the head (the front and the
 * front half of the left and right), and each has a bone per pixel row, for the row's lower edge; a vertex between
 * two of them is blended. The rest follows a fixed bone (0): the head itself, the back half, and what lies on the
 * top of the head or under it. A voxel is on one side as a whole, so none is pulled long between two.
 */
function addHairSkin(geo) {
  const { position: pos, normal, rank } = geo.attributes, start = geo.userData.outerStart;
  const idx = new Uint16Array(pos.count * 4), w = new Float32Array(pos.count * 4);
  // Four vertices make a face. A step inwards from its middle is inside its voxel, which lies where that is furthest out.
  const inside = (q, get) => (pos[get](q) + pos[get](q + 2)) / 2 - normal[get](q) * 0.01;
  for (let i = 0; i < pos.count; i++) {
    if (i < start) { w[i * 4] = 1; continue; }
    const q = i - ((i - start) % 4), x = inside(q, 'getX'), y = inside(q, 'getY') - HAIR_ROWS / 2, z = inside(q, 'getZ');
    const out = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)), side = z < 0 || out === Math.abs(y) ? -1 : out === z ? 0 : x > 0 ? 1 : 2;
    if (z < 0) rank.setX(i, 1);   // the front half shows where it swings over the back one
    if (side < 0) { w[i * 4] = 1; continue; }
    const r = THREE.MathUtils.clamp(HAIR_ROWS - pos.getY(i), 0, HAIR_ROWS);   // rows below the top of the head
    const k = Math.min(Math.floor(r), HAIR_ROWS - 1), f = r - k, bone = side * HAIR_ROWS + k;
    idx[i * 4] = k ? bone : 0; idx[i * 4 + 1] = bone + 1;   // the first row hangs from the head
    w[i * 4] = 1 - f; w[i * 4 + 1] = f;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}
/**
 * Bendy waist: the body's rows turn and tilt step by step from the hips to the shoulders, so the
 * shoulders can move while the hips mostly stay. One bone per step, all at the waist; each vertex
 * is blended between the two nearest.
 */
const SPINE_BONES = 7, BODY_ROWS = 12;
function addSpineSkin(geo) {
  const pos = geo.attributes.position;
  const idx = new Uint16Array(pos.count * 4), w = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const r = THREE.MathUtils.clamp(pos.getY(i) / BODY_ROWS, 0, 1) * (SPINE_BONES - 1);
    const k = Math.min(Math.floor(r), SPINE_BONES - 2), f = r - k;
    idx[i * 4] = k; idx[i * 4 + 1] = k + 1;
    w[i * 4] = 1 - f; w[i * 4 + 1] = f;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}
/**
 * Hips: something stretches where a leg swings away from the body, so that no gap opens. HIPS.md has all the rules and why.
 * When a leg comes forward, that's the body's last rows, at the back; when it goes back, the thigh's first rows, at the front.
 * Turning and tilting sideways are the leg's own business: its first rows twist, and the body doesn't follow. Its front never does:
 * pulled along, it would cave in. The faces are cut into thin slices for it. The body's lower edge laps a little over the thighs and
 * then turns in under the body, in the sides' colours: the underside itself showed as a thin dark line. That is drawn behind
 * everything here (its rank), and so are the thighs' top edges, whose corners poked through the sides.
 */
const HIP_ROWS = 5, THIGH_ROWS = 2, TWIST_ROWS = 3, HIP_SLICE = 0.25, HIP_LAP = 0.05, HIP_HEM = 0.25, UNDERSIDE = 60, TUCKED = 50, THIGH_TOP = 40;   // HIP_ROWS: up to where Arii's skirt meets the shirt
const HIP_OFF = 3;   // how far a leg's joint is from its place under the body, in pixels, when the two no longer hold on to each other
const HIP_HOLD = 0.8, HIP_BACK = 0.25;   // seconds: how long the back stays down after a leg has drawn it there, and how gently it goes up then
const HIP_EASE = 1.05, HIP_MOST = 1.4;   // radians
/** How far the body goes along with a leg's swing: less and less from HIP_EASE on, never past HIP_MOST. The thigh's first rows bend by the rest. */
const hipSwing = (a) => (a < HIP_EASE ? a : HIP_MOST - (HIP_MOST - HIP_EASE) * Math.exp((HIP_EASE - a) / (HIP_MOST - HIP_EASE)));
/** Draws the thigh's top edge behind the body. */
function hideTop(geo, inner) {
  const { position, normal, color, rank } = geo.attributes, end = geo.userData.outerStart, top = [];
  let like = -1;
  for (let i = 0; i < end; i++) if (position.getY(i) > -1e-4) rank.setX(i, THIGH_TOP);
  // Next to the other leg, a corner of it shows from behind when this leg goes ahead: there it looks like the back it borders on.
  for (let q = 0; q < end; q += 4) {   // every face has four vertices of its own
    const vs = [q, q + 1, q + 2, q + 3];
    if (vs.some((v) => position.getX(v) * inner < 1 - 1e-4) || Math.max(...vs.map((v) => position.getY(v))) < -1e-4) continue;
    if (normal.getZ(q) < -0.5) like = q; else if (normal.getY(q) > 0.5 && vs.every((v) => position.getZ(v) < 1e-4)) top.push(...vs);
  }
  if (like >= 0) for (const v of top) { normal.setXYZ(v, 0, 0, -1); color.setXYZ(v, color.getX(like), color.getY(like), color.getZ(like)); }
}
/** Cuts the faces from one height to another into slices; with a hem, the ones at the bottom lap over. */
function sliceRows(geo, from, to, hemmed = false) {
  const { position, normal, color } = geo.attributes, buf = new GeoBuffer(), tucked = [];
  let outerStart = 0;
  for (let q = 0; q < position.count; q += 4) {   // every face has four vertices of its own
    const base = q < geo.userData.outerStart, ys = [0, 1, 2, 3].map((i) => position.getY(q + i)), low = Math.min(...ys), high = Math.max(...ys);
    const n = low < to - 1e-4 && low > from - 1e-4 ? Math.max(1, Math.round((high - low) / HIP_SLICE)) : 1;
    const cuts = Array.from({ length: n + 1 }, (_, k) => low + ((high - low) * k) / n);
    const bottom = hemmed && base && low < 1e-4, hem = bottom && high > low;
    const side = base && Math.abs(normal.getX(q)) > 0.5, under = side && !hemmed && Math.abs(high - to) < 1e-4;
    if (hem) cuts.unshift(-HIP_LAP, -HIP_LAP); else if (bottom) cuts.fill(-HIP_LAP);   // the lap is a slice of its own: it folds right at the thigh's corner
    if (hemmed && !base) for (const c in cuts) if (Math.abs(cuts[c]) < 1e-4) cuts[c] = -HIP_LAP;   // the raised layer hangs as low as the lap, or a slit shows below it
    if (under) cuts.push(HIP_LAP);   // the sides lap over only towards the corners; in between, the thigh goes on under the body: a strap there meets in one line
    for (let k = 0; k + 1 < cuts.length; k++) {
      const at = buf.pos.length / 3;
      if (hem && !k) tucked.push(at, at + 1, at + 2, at + 3);
      for (let i = 0; i < 4; i++) {
        const c = ys[i] > low ? k + 1 : k, x = position.getX(q + i), z = position.getZ(q + i), turn = hem && !c ? HIP_HEM : under && c === cuts.length - 1 ? HIP_LAP : 0;
        buf.pos.push(turn && hem ? THREE.MathUtils.clamp(x, turn - 4, 4 - turn) : x, cuts[c] * (side && cuts[c] < 0 && hem ? Math.max(0, Math.abs(z) - 1) : 1), turn ? THREE.MathUtils.clamp(z, turn - 2, 2 - turn) : z);
        buf.nor.push(normal.getX(q + i), normal.getY(q + i), normal.getZ(q + i));
        buf.col.push(color.getX(q + i), color.getY(q + i), color.getZ(q + i));
      }
      buf.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    if (base) outerStart = buf.pos.length / 3;
  }
  geo.dispose();
  const out = buf.toGeometry();
  out.userData.outerStart = outerStart; out.userData.tucked = tucked;   // tucked: the part of the lower edge that turns in
  return out;
}
/** Along the sides, the back half goes with the back edge, so that what runs down there (a strap) isn't broken; the front half stays with the front edge. */
const atFront = (z) => (z > 1e-4 ? 1 : 0);
/**
 * Four more bones after the spine's, for the right leg, then the left one (joinLegs): two for the back, two for the sides up to their
 * last column. They take over at the back, row by row.
 */
function addHipSkin(geo) {
  const { position, normal, skinIndex, skinWeight, rank } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y > HIP_ROWS - 1e-4) continue;
    const x = position.getX(i), z = position.getZ(i), share = Math.min(1, 1 - y / HIP_ROWS) * (1 - atFront(z)), middle = Math.abs(x) < 1 - 1e-4;
    // The two columns in the middle go between both legs, the last one of a side from the side to the back.
    const other = middle ? 1 - THREE.MathUtils.smoothstep(Math.abs(x), -1, 1) : THREE.MathUtils.clamp(2 + z, 0, 1), leg = x > 0 ? 1 : 0;
    skinIndex.setZ(i, SPINE_BONES + leg); skinIndex.setW(i, SPINE_BONES + (middle ? 1 - leg : 2 + leg));
    skinWeight.setXYZW(i, skinWeight.getX(i) * (1 - share), skinWeight.getY(i) * (1 - share), share * (1 - other), share * other);
    if (i < geo.userData.outerStart && y < 1e-4 && normal.getY(i) < 0) rank.setX(i, UNDERSIDE);
  }
  for (const i of geo.userData.tucked) rank.setX(i, TUCKED);   // behind the thigh too, or a strap's end on it showed beside the strap, seen at a slant
}
/** Where down the thigh there is a bone that turns by its own part of the leg's twist: blending straight from one end to the other would pinch it. */
const RINGS = [0, 0.5, 1, 1.5, 2, TWIST_ROWS];
/** The height that counts for each corner of a leg. What is raised keeps its shape, a row of it turns as one piece: a bow isn't wrung like skin. */
function heights({ attributes: { position, normal }, userData: { outerStart } }) {
  const ys = Array.from({ length: position.count }, (_, i) => position.getY(i));
  for (let q = outerStart; q < ys.length; q += 4) {   // every face has four vertices of its own
    const four = ys.slice(q, q + 4), middle = (Math.min(...four) + Math.max(...four)) / 2 - 0.01 * Math.sign(Math.round(normal.getY(q)));
    ys.fill(Math.floor(middle) + 0.5, q, q + 4);
  }
  return ys;
}
/**
 * More bones for a leg (joinLegs): towards the top of the thigh its four edges take over, inner back and front, outer back and front;
 * below, the RINGS.
 */
function addThighSkin(geo, side, ys) {
  const { position, skinIndex, skinWeight } = geo.attributes, ring = (n) => (n === RINGS.length - 1 ? 0 : n ? 6 + n : 4);
  for (let i = 0; i < position.count; i++) {
    const y = -ys[i], k = RINGS.findIndex((r, n) => n && y <= r + 1e-4), z = position.getZ(i);
    if (k < 0) continue;
    // It starts to turn gently, or a strap over the seam would have a kink there. Down the outer side even the back half keeps to the
    // body's edge when the leg goes back, all but the last column.
    const share = THREE.MathUtils.smoothstep(-y, -THIGH_ROWS, 0), front = position.getX(i) * side > 2 - 1e-4 ? THREE.MathUtils.clamp(2 + z, 0, 1) : atFront(z);
    const part = THREE.MathUtils.clamp((y - RINGS[k - 1]) / (RINGS[k] - RINGS[k - 1]), 0, 1), out = THREE.MathUtils.clamp((position.getX(i) * side + 2) / 4, 0, 1);
    const all = [[ring(k), part * (1 - share)], [ring(k - 1), (1 - part) * (1 - share)], [2, share * (1 - front) * (1 - out)], [3, share * front * (1 - out)], [5, share * (1 - front) * out], [6, share * front * out]].filter(([, w]) => w > 1e-6);
    if (all.length > 4) throw new Error('more than four bones on a corner of the thigh');
    while (all.length < 4) all.push([0, 0]);
    skinIndex.setXYZW(i, ...all.map(([b]) => b)); skinWeight.setXYZW(i, ...all.map(([, w]) => w));
  }
}
/**
 * The corners that turn with a leg's twist, before any bone moves them: x, z and y of the axis are cx, 0 and up; `part` is how much of
 * the angle each takes (nothing: it stays).
 */
function turning(geo, cx, part) {
  const position = geo.attributes.position, rest = (geo.userData.rest ??= position.clone()), list = [], parts = [];
  for (let i = 0; i < rest.count; i++) {
    const k = part(rest.getX(i), rest.getY(i), i); if (!k) continue;
    let n = parts.indexOf(k); if (n < 0) n = parts.push(k) - 1;
    list.push([i, rest.getX(i) - cx, rest.getZ(i), n]);
  }
  let last = 0;
  return (angle) => {
    if (Math.abs(angle - last) < 1e-5) return;
    last = angle; const cos = parts.map((k) => Math.cos(angle * k)), sin = parts.map((k) => Math.sin(angle * k)), { array } = position;
    for (const [i, x, z, n] of list) { array[3 * i] = cx + x * cos[n] + z * sin[n]; array[3 * i + 2] = z * cos[n] - x * sin[n]; }
    position.needsUpdate = true;
  };
}
const HIP_FOLLOW = 0.35;     // how much of the shoulders' turn the hips and legs make

// How far the shoulder joints move with the arms, in pixels: up as an arm is raised, forward as it reaches out.
const SHOULDER_UP = 1.5, SHOULDER_FORWARD = 1;

/** Skins mesh to bones (children of mesh) in their current pose, which becomes the rest pose. */
function bindSkin(mesh, group, bones) {
  mesh.frustumCulled = false;
  group.add(mesh);
  group.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  group.remove(mesh);
}
// Cape: a 10×16×1 box, texture at (0,0) of a 64×32 cape image. Built facing +Z and
// turned around, so the texture's front (the design) faces away from the back.
const CAPE_DEF = { size: [10, 16, 1], uv: [0, 0], outer: [0, 0], min: [-5, -16, 0], inflate: 0 };
const DEG = Math.PI / 180;

const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);
const _legQ = new THREE.Quaternion(), _to = new THREE.Vector3(), _rest = new THREE.Vector3(), _rest2 = new THREE.Vector3();
const _torsoQ = new THREE.Quaternion(), _e = new THREE.Euler(), _dir = new THREE.Vector3();
const _q = new THREE.Quaternion(), _toQ = new THREE.Quaternion(), ONE = new THREE.Quaternion();
const KNEE = -5.5;           // the knee's row, from the hip: its middle stretches, like the elbow's
const HIP = 12;              // height the whole body turns around in a movement

/** The rigged avatar: pivot groups + meshes. The head is rebuilt per expression. */
export class Avatar {
  constructor() {
    this.root = new THREE.Group();
    // Double-sided: the insides of parts show through holes (transparent pixels) and inside the outer layer's shell.
    this.material = byRank(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
    this.unlitMaterial = byRank(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.groups = {
      rightLeg: new THREE.Group(), leftLeg: new THREE.Group(), torso: new THREE.Group(),
      body: new THREE.Group(), rightArm: new THREE.Group(), leftArm: new THREE.Group(), head: new THREE.Group(),
      cape: new THREE.Group(),
    };
    const g = this.groups;
    g.rightLeg.position.set(-2, 12, 0);
    g.leftLeg.position.set(2, 12, 0);
    g.torso.position.set(0, 12, 0);
    g.head.position.set(0, 12, 0);
    this.whole = new THREE.Group();              // everything: movements (moves.js) move and turn it
    this.whole.add(g.rightLeg, g.leftLeg, g.torso);
    this.root.add(this.whole);
    this.hips = new THREE.Vector3();             // how far a movement has moved the hips
    this.accessories = new Accessories();
    g.torso.add(g.body, g.rightArm, g.leftArm, g.head, g.cape);
    g.cape.position.set(0, 12, -2);              // hangs from the top of the back
    this.cape = null;
    this.capeSim = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, t: null };
    this.meshes = {};
    this.faceCache = new Map();
    this.faceKey = null;
    // Sits in world space (added to the scene by the host), positioned each frame from the head pivot.
    this.nametag = new Nametag();
    this.faceRig = new FaceRig();
    this.lids = { R: new Lid(), L: new Lid(), t: null };
    this.lidSlide = new LidSlide();
    g.head.add(...this.faceRig.meshes, ...this.lidSlide.meshes);
  }

  build(skin, settings) {
    const m = settings.model;
    this.skin = skin;
    this.settings = settings;
    this.slim = settings.skin.arms === 'auto' ? skin.slim : settings.skin.arms === 'slim';
    const defs = partDefs(this.slim);
    const aw = this.slim ? 3 : 4;
    this.groups.rightArm.position.set(-4 - aw / 2, 10, 0);
    this.groups.leftArm.position.set(4 + aw / 2, 10, 0);
    this.opts = { showOuter: m.showOuter, outerStyle: m.outerStyle, outerThickness: m.outerThickness, transparent: m.transparent };
    this.headDef = defs.head;
    this.tone = skinTone(skin, m.showOuter);   // the designed face's "cover" colour
    this.invalidateFaces();
    // Elbow joint: the row (counted from the shoulder, 0 = top) that stretches.
    // Arm groups pivot at the shoulder; the arm's top is at y = 2.
    const row = Math.max(1, Math.min(10, Math.round(m.elbowRow)));
    const splitY = 1.5 - row;                    // middle of the joint row
    this.elbows = {}; this.knees = {}; this.thighs = {}; this.turns = [[], []];   // turns: right leg, left leg
    this.back = { t: -1, low: 0, peaks: [] };   // see holdBack
    this.hairBones = this.spineBones = null;
    for (const [name, def] of Object.entries(defs)) {
      const old = this.meshes[name];
      if (old) { if (name !== 'head') old.geometry.dispose(); old.parent.remove(old); }
      const isArm = name === 'leftArm' || name === 'rightArm';
      const isLeg = name === 'leftLeg' || name === 'rightLeg', jointed = isLeg || (isArm && m.elbows), split = isLeg ? KNEE : splitY;
      let geo = name === 'head' ? new THREE.BufferGeometry()
        : buildPart(def, skin, this.opts);
      if (name === 'body') geo = sliceRows(geo, 0, HIP_ROWS, true); else if (isLeg) geo = sliceRows(geo, -TWIST_ROWS, 0);
      if (RANKS[name]) setRanks(geo, RANKS[name], jointed ? split : undefined);
      let mesh;
      if (jointed) {
        addElbowSkin(geo, split);
        if (isLeg) {
          const out = name === 'leftLeg' ? 1 : -1, ys = heights(geo);
          hideTop(geo, -out); addThighSkin(geo, out, ys);
          // The thigh begins as far round as the body's edge, all but its inner side, and that wears off going down.
          this.turns[out > 0 ? 1 : 0].push(turning(geo, 0, (x, _, i) => { const down = Math.max(0, -ys[i]); return Math.max(0, 1 - down / TWIST_ROWS) * THREE.MathUtils.lerp(Math.min(1, (x * out + 2) / 4), 1, Math.min(1, down / 2)); }));
        }
        mesh = new THREE.SkinnedMesh(geo, this.material);
        const upper = new THREE.Bone(), elbow = new THREE.Bone();
        elbow.position.set(0, split, 0);
        upper.add(elbow);
        const side = name.startsWith('left') ? 'left' : 'right', bones = [upper, elbow];
        if (isLeg) bones.push(...(this.thighs[side] = Array.from({ length: 3 + RINGS.length }, () => new THREE.Bone())));
        mesh.add(...bones.filter((b) => b !== elbow));
        bindSkin(mesh, this.groups[name], bones);
        (isLeg ? this.knees : this.elbows)[side] = elbow;
      } else if (name === 'head' && m.hair) {
        // The head's geometry comes later (setFace), with addHairSkin's weights for these bones.
        mesh = new THREE.SkinnedMesh(geo, this.material);
        const bones = Array.from({ length: 1 + HAIR_SIDES * HAIR_ROWS }, () => new THREE.Bone());
        mesh.add(...bones);
        bindSkin(mesh, this.groups.head, bones);
        this.hairBones = bones.slice(1);        // the first one never moves
      } else if (name === 'body') {
        addSpineSkin(geo);
        addHipSkin(geo);
        // The buttock turns with its leg, less and less up to the waist; between the legs it stays.
        for (const out of [-1, 1]) this.turns[out > 0 ? 1 : 0].push(turning(geo, 2 * out, (x, y) => (x * out > 1e-4 ? Math.max(0, 1 - Math.max(0, y) / HIP_ROWS) * Math.min(1, x * out / 4) : 0)));
        mesh = new THREE.SkinnedMesh(geo, this.material);
        const spine = Array.from({ length: SPINE_BONES }, () => new THREE.Bone());   // without the bendy waist they stay as they are
        this.hipBones = [-2, 2, -2, 2].map((x) => { const b = new THREE.Bone(); b.position.x = x; return b; });
        const bones = [...spine, ...this.hipBones];
        mesh.add(...bones);
        bindSkin(mesh, this.groups.body, bones);
        if (m.spine) this.spineBones = spine;
      } else {
        mesh = new THREE.Mesh(geo, this.material);
      }
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = name;
      this.meshes[name] = mesh;
      this.groups[name].add(mesh);
    }
    this.setFace({ eyeR: false, eyeL: false, mouth: 0 });
    this.accessories.build(m.wear, { head: this.groups.head, chest: this.groups.torso, waist: this.spineBones?.[2] || this.groups.torso, hips: this.spineBones?.[0] || this.groups.torso }, this.material);
    for (const mesh of this.accessories.meshes) setRanks(mesh.geometry);
    this.buildCape();
    this.applyMaterial(settings);
    this.groups.rightLeg.visible = this.groups.leftLeg.visible = m.showLegs;
    this.root.scale.setScalar(m.scale);
  }

  /** cape: result of prepareCape(), or null for no cape. */
  setCape(cape) {
    this.cape = cape;
    this.buildCape();
    if (this.settings) this.applyMaterial(this.settings);
  }

  buildCape() {
    const old = this.meshes.cape;
    if (old) { old.geometry.dispose(); old.parent.remove(old); delete this.meshes.cape; }
    if (!this.cape || !this.opts) return;
    const geo = buildPart(CAPE_DEF, this.cape, { ...this.opts, showOuter: false });
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.rotation.y = Math.PI;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'cape';
    this.meshes.cape = mesh;
    this.groups.cape.add(mesh);
  }

  /** Spring-damped cape swing: reacts to body turns, lean and breathing. */
  updateCape(t, settings) {
    const g = this.groups, c = settings.cape, sim = this.capeSim;
    if (!this.meshes.cape) return;
    const dt = sim.t === null ? 0 : Math.min(0.1, Math.max(0, t - sim.t));
    sim.t = t;
    const yaw = g.torso.rotation.y;
    const yawVel = dt > 0 ? (yaw - sim.yaw) / dt : 0;
    sim.yaw = yaw;
    const k = c.physics;
    const sway = settings.animation.idleSway;
    // Outward angle: rest tilt + a gentle idle flutter + a kick when the body turns.
    const tx = c.tilt * DEG + Math.sin(t * 1.3) * 0.025 * sway * k + Math.min(Math.abs(yawVel) * 0.12 * k, 0.6);
    // Sideways: trails behind turns. The cape hangs off the torso, so it leans with the back.
    const tz = THREE.MathUtils.clamp(-yawVel * 0.1 * k, -0.5, 0.5);
    if (k <= 0 || dt === 0) { sim.x = tx; sim.z = tz; sim.vx = sim.vz = 0; }
    else {
      const stiff = 60, damp = 9;
      sim.vx += ((tx - sim.x) * stiff - sim.vx * damp) * dt; sim.x += sim.vx * dt;
      sim.vz += ((tz - sim.z) * stiff - sim.vz * damp) * dt; sim.z += sim.vz * dt;
    }
    sim.x = Math.max(sim.x, 1 * DEG);   // never swing into the body
    g.cape.rotation.set(sim.x, 0, sim.z);
    // Stretched rather than rebuilt: the texture layout assumes a 1-pixel-deep box. The front stays on the back.
    this.meshes.cape.scale.z = Math.max(c.thickness, 0.01);   // a scale of 0 breaks the lighting (normals can't be computed)
  }

  applyMaterial(settings) {
    const m = settings.model;
    this.material.roughness = m.roughness;
    const mat = m.shading === 'unlit' ? this.unlitMaterial : this.material;
    for (const mesh of [...Object.values(this.meshes), ...this.accessories.meshes]) mesh.material = mat;
  }

  // ---- Face expressions -------------------------------------------------
  // Each combination of (right eye, left eye, mouth level) gets its own head
  // geometry, built from the skin with the painted expression faces applied.
  // Built on first use and cached, so switching is instant.

  invalidateFaces() {
    for (const geo of this.faceCache.values()) geo.dispose();
    this.faceCache.clear();
    this.faceKey = null;
    this.lidFaces = null;
    this.mouthTones = null;
  }

  /** The skin colour where the sticker mouth sits. */
  mouthTone({ x, y }) {
    const eyes = !!this.settings.face.rig.useEyes, key = `${x},${y},${eyes}`;
    if (!(key in (this.mouthTones ||= {}))) this.mouthTones = { [key]: toneAt(composeState(this.skin, this.settings, { designedEyes: eyes, designedMouth: true }), this.skin.scale, this.settings.model.showOuter, x, y) };
    return this.mouthTones[key];
  }

  setFace(state) {
    const mixed = !!state.designedEyes !== !!state.designedMouth;   // the face is split at the mouth's first row
    const key = `${+!!state.eyeR}${+!!state.eyeL}${state.mouth | 0}${+!!state.designedEyes}${+!!state.designedMouth}${mixed ? mouthRow(this.settings.face.rig) : ''}`;
    if (key === this.faceKey || !this.meshes.head) return;
    let geo = this.faceCache.get(key);
    if (!geo) {
      const data = composeState(this.skin, this.settings, state);
      geo = buildPart(this.headDef, { ...this.skin, data }, this.opts);
      if (this.hairBones) addHairSkin(geo);
      this.faceCache.set(key, geo);
    }
    this.meshes.head.geometry = geo;
    this.faceKey = key;
  }

  /** Draws simple eyes that are part way through a blink. ks: the lid on the viewer's left and right, 0..1. */
  slideLids(face, ks, model) {
    if (!ks.some((k) => k > 0 && k < 1) || !this.skin) return this.lidSlide.hide();
    const key = `${face.mouth | 0}${+face.designedMouth}`;
    const at = (eyes) => composeState(this.skin, this.settings, { ...face, eyeR: eyes, eyeL: eyes });
    const faces = ((this.lidFaces ||= {})[key] ||= { open: at(false), closed: at(true) });
    this.lidSlide.setFaces(faces, this.skin.scale);
    this.lidSlide.draw(ks.map((k) => k * k * (3 - 2 * k)), model);   // eased: starts and stops gently
  }

  /**
   * pose: { headYaw, headPitch, headRoll, lean, torsoYaw, torsoRoll, blinkL, blinkR, mouthLevel, talk, t }
   * The head angles are where the face points, whatever the shoulders do.
   * moves: [{ id, t, w }], the movements that are on (moves.js): each takes over the parts it moves, by w (0..1). Idle
   * ones only take the place of standing still: tracked arms and poses go over them, and they add to how you turn and lean.
   */
  update(pose, settings) {
    const g = this.groups, a = settings.animation, tr = settings.tracking;
    const t = pose.t; this.time = t;
    const follow = tr.bodyFollow;
    const breath = Math.sin(t * 1.6) * 0.18 * a.breathing;
    const talk = pose.talk || 0;

    // Without a tracked body (an OBS overlay fed by an older control page) the shoulders follow the head.
    const torsoYaw = pose.torsoYaw ?? pose.headYaw * follow, torsoRoll = pose.torsoRoll ?? pose.headRoll * 0.15 * follow;
    g.torso.rotation.set(0, torsoYaw, pose.lean + torsoRoll);
    g.torso.position.y = 12 + breath * 0.35;
    // The head hangs off the torso, so undo the torso's own turn and tilt (the lean stays: it tips the head too).
    const nod = talk * (0.04 + Math.sin(t * 14) * 0.03) * a.talkBob;
    g.head.quaternion.setFromEuler(_e.set(pose.headPitch + nod, pose.headYaw, pose.headRoll, 'YXZ'))
      .premultiply(_torsoQ.setFromEuler(_e.set(0, torsoYaw, torsoRoll, 'XYZ')).invert());
    // Hips and legs make part of the turn and stay level; the bendy waist spreads the rest over the body's rows.
    const hipYaw = torsoYaw * HIP_FOLLOW;
    _torsoQ.copy(g.torso.quaternion).invert();
    this.spineBones?.forEach((b, i) => {
      const k = i / (SPINE_BONES - 1);
      b.quaternion.setFromEuler(_e.set(0, hipYaw + (torsoYaw - hipYaw) * k, (pose.lean + torsoRoll) * k, 'XYZ')).premultiply(_torsoQ);
    });
    this.whole.quaternion.identity(); this.hips.set(0, 0, 0); g.head.position.set(0, 12, 0);
    for (const side of ['left', 'right']) this.knees[side]?.quaternion.identity();
    const sway = a.idleSway;
    g.rightArm.rotation.set(Math.sin(t * 0.9) * 0.05 * sway, 0, -0.06 - (Math.sin(t * 1.3) * 0.03 + breath * 0.1) * sway);
    g.leftArm.rotation.set(-Math.sin(t * 0.9) * 0.05 * sway, 0, 0.06 + (Math.sin(t * 1.3 + 1) * 0.03 + breath * 0.1) * sway);
    for (const [leg, side] of [[g.rightLeg, -1], [g.leftLeg, 1]]) {
      leg.rotation.set(0, hipYaw, 0);
      leg.position.set(side * 2 * Math.cos(hipYaw), 12, -side * 2 * Math.sin(hipYaw));
    }

    // Elbows: a slight idle bend.
    for (const side of ['left', 'right']) {
      this.elbows?.[side]?.quaternion.setFromAxisAngle(X_AXIS, -THREE.MathUtils.degToRad(a.elbowBend) - Math.sin(t * 1.1 + (side === 'left' ? 1 : 0)) * 0.04 * sway);
    }
    // Shoulder joints: they rise with a raised arm and come forward with one that reaches out.
    const joint = settings.arms.shoulderMove ?? 1;
    const shoulder = (group) => {
      _dir.set(0, -1, 0).applyQuaternion(group.quaternion);
      group.position.x = Math.sign(group.position.x) * (4 + (this.slim ? 3 : 4) / 2);
      group.position.y = 10 + THREE.MathUtils.smoothstep(_dir.y, -0.3, 0.9) * SHOULDER_UP * joint;
      group.position.z = Math.max(0, _dir.z) * SHOULDER_FORWARD * joint;
    };

    // What goes on in the background; a movement over it that turns the head does so alone.
    const moves = pose.moves || [], over = moves.filter((m) => !isIdle(m.id));
    const head = over.reduce((k, m) => (turnsHead(m.id) ? k * (1 - m.w) : k), 1);
    for (const m of moves) if (isIdle(m.id)) this.applyMove(m, shoulder, true, head);
    if (pose.turn) this.applyTracks({ tq: new THREE.Quaternion().setFromAxisAngle(Y_AXIS, pose.turn.chest), hq: new THREE.Quaternion().setFromAxisAngle(Y_AXIS, pose.turn.head) }, 1, shoulder, true);   // an agent turning round
    if (pose.look) turnHead(g.head.quaternion, _q.copy(this.whole.quaternion).multiply(g.torso.quaternion), pose.look, nod);   // into the lens

    // Tracked arms: blend from the idle pose towards the tracked rotation.
    // Arm rotations come in avatar space; the arms hang off the torso, so undo its rotation.
    for (const side of ['left', 'right']) {
      const arm = pose.arms?.[side];
      if (!arm || arm.w < 0.001) continue;
      const group = side === 'left' ? g.leftArm : g.rightArm;
      _idleQ.copy(group.quaternion);
      _armQ.copy(g.torso.quaternion).invert().multiply(arm.q);
      group.quaternion.copy(_idleQ).slerp(_armQ, arm.w);
      if (arm.qe) this.elbows?.[side]?.quaternion.slerp(arm.qe, arm.w);
    }
    shoulder(g.rightArm); shoulder(g.leftArm);

    for (const m of over) this.applyMove(m, shoulder);
    if (pose.turn) this.stepRound(pose.turn);
    this.whole.position.set(0, -HIP, 0).applyQuaternion(this.whole.quaternion).add(this.hips);
    this.whole.position.y += HIP;
    this.joinLegs();

    _torsoQ.copy(this.whole.quaternion).multiply(g.torso.quaternion);
    this.accessories.update(t, _q.copy(_torsoQ).multiply(g.head.quaternion), _torsoQ);

    if (this.hairBones) {
      const { hairAmount, hairSoftness } = settings.model;
      // How far the head has turned in all, around its own axes: added up turn by turn, so a somersault is no jump.
      const now = _q.copy(this.root.quaternion).multiply(this.whole.quaternion).multiply(g.torso.quaternion).multiply(g.head.quaternion), was = (this.headWas ||= now.clone());
      const by = was.invert().multiply(now), s = by.w < 0 ? -1 : 1, sin = Math.hypot(by.x, by.y, by.z), k = sin > 1e-9 ? (s * 2 * Math.atan2(sin, Math.abs(by.w))) / sin : 0;
      const turned = (this.headTurn ||= [0, 0, 0]);
      turned[0] += by.x * k; turned[1] += by.y * k; turned[2] += by.z * k;
      was.copy(now);
      const rows = (this.hair ||= new HairSwing()).update(turned, t, hairAmount, hairSoftness).flat();
      this.hairBones.forEach((b, i) => b.position.copy(rows[i]));
    }
    // The designed face takes over the eyes and mouth, over the skin with its Default face (not the Normal one).
    const rig = settings.face.rig;
    const noMouth = !!settings.audio?.mouthOff;   // Disable mouth: the skin's own mouth, nothing drawn over it
    g.cape.visible = settings.cape.show;
    this.updateCape(t, settings);

    const eyes = !!rig?.useEyes, mouth = !!rig?.useMouth && !noMouth;
    // Eyelids move over a moment instead of jumping. Designed eyes also follow a half-closed eye.
    const { lids } = this, dt = lids.t === null ? 0 : THREE.MathUtils.clamp(t - lids.t, 0, 0.1);
    lids.t = t;
    for (const s of ['R', 'L']) lids[s].update(pose['blink' + s] ? 1 : eyes ? pose.expr?.['lid' + s] || 0 : 0, dt, (tr.blinkTime ?? 0) / 1000);
    this.faceRig.update(rig, { ...pose, lidR: lids.R.k, lidL: lids.L.k }, this.tone, settings.model, noMouth, rig?.useMouth && rig.mouth.style === 'sticker' && this.skin ? this.mouthTone(rig.mouth.sticker) : null);
    const face = { eyeR: !eyes && lids.R.k >= 1, eyeL: !eyes && lids.L.k >= 1, mouth: mouth ? 0 : pose.mouthLevel, designedEyes: eyes, designedMouth: mouth };
    this.setFace(face);
    this.slideLids(face, eyes ? [0, 0] : [lids.R.k, lids.L.k], settings.model);
  }

  /**
   * Closes the hips. Of a leg's turn, only its swing forward and back counts here. The body's back edge goes down as far as the leg
   * that is further ahead takes it, on both sides, so that the hem stays level. A thigh's front edge doesn't swing back, its back edge
   * swings both ways: so each edge of the thigh is on the body's, or in it.
   */
  /**
   * The back goes down with a leg at once, but stays there for longer than a step takes: going up in between, it jerked each time the
   * legs changed over. `need` is how far down it has to be now, never less. When the clock jumps it starts
   * afresh from there.
   */
  holdBack(need) {
    const b = this.back, t = this.time, dt = t - b.t;
    if (!(dt >= 0 && dt < 0.5)) { b.peaks.length = 0; b.low = need; }
    b.t = t;
    while (b.peaks.length && b.peaks[b.peaks.length - 1][1] <= need) b.peaks.pop();
    b.peaks.push([t, need]);
    while (b.peaks[0][0] < t - HIP_HOLD) b.peaks.shift();   // the first one left is the deepest of the last HIP_HOLD seconds
    const deepest = b.peaks[0][1];
    b.low = Math.max(need, deepest < b.low ? deepest + (b.low - deepest) * Math.exp(-dt / HIP_BACK) : deepest);
    return b.low;
  }
  joinLegs() {
    const { torso, leftLeg, rightLeg } = this.groups, hips = this.spineBones?.[0].quaternion || ONE;   // hips: the turn of the body's lowest row
    for (const o of [torso, leftLeg, rightLeg]) o.quaternion.normalize();   // (movements are rounded: a hair's breadth at the seam)
    _torsoQ.copy(torso.quaternion).invert(); _q.copy(hips).invert();
    const turn = (b, angle) => b.quaternion.copy(hips).multiply(_armQ.setFromAxisAngle(X_AXIS, -angle));
    const aside = [0, 0], swings = [rightLeg, leftLeg].map((leg, s) => {
      const thigh = this.thighs[s ? 'left' : 'right'];
      _toQ.copy(_torsoQ).multiply(leg.quaternion); _legQ.copy(_toQ).invert();
      _to.copy(leg.position).sub(torso.position).applyQuaternion(_torsoQ);
      _rest.set(s ? 2 : -2, 0, 0).applyQuaternion(hips);
      const into = leg.visible ? THREE.MathUtils.smoothstep(_to.distanceTo(_rest), 0.5, HIP_OFF) : 1;   // a joint that is somewhere else: each keeps to itself
      _dir.set(0, -1, 0).applyQuaternion(_toQ).applyQuaternion(_q);
      const swing = hipSwing(Math.atan2(_dir.z, -_dir.y) * THREE.MathUtils.smoothstep(Math.hypot(_dir.y, _dir.z), 0, 0.5));   // forward is positive (straight out to the side there's no telling)
      aside[s] = Math.asin(THREE.MathUtils.clamp(_dir.x, -1, 1)) * (1 - into);
      _dir.applyQuaternion(hips);
      thigh.slice(0, 5).forEach((b, front) => {
        turn(b, front === 1 || front === 4 ? Math.max(0, swing) : swing);
        if (front === 2) b.quaternion.premultiply(_armQ.setFromUnitVectors(_rest2.set(0, -1, 0).applyQuaternion(b.quaternion), _dir));   // the leg as it would be without its twist
        b.quaternion.slerp(_toQ, into).premultiply(_legQ);
        if (front !== 2) b.position.lerpVectors(_rest, _to, into).sub(_to).applyQuaternion(_legQ);
      });
      return swing * (1 - into);
    });
    // The body's back edge: as low on both sides as the leg that is further ahead takes it. On the other side it lies on the thigh's back.
    // The sides go only as far as their own leg takes them, or a strap down the thigh would bend.
    const drop = (a) => 2 * Math.sin(Math.min(a, Math.PI / 2)), low = this.holdBack(Math.max(0, ...swings.map(drop)));
    this.hipBones.forEach((b, i) => {
      const s = i % 2, a = swings[s], to = i < 2 ? low : Math.max(0, drop(a)), down = (to - drop(a)) / Math.max(0.3, Math.cos(a));   // down: from the thigh's edge, along the thigh
      if (i < 2) {
        // The leg's twist is shared out evenly over the body's rows and the thigh's first ones, or it wrings the skin like a towel.
        const all = this.thighs[s ? 'left' : 'right'], [own, , rows] = all, twist = -2 * Math.atan2(rows.quaternion.y, rows.quaternion.w);
        for (const go of this.turns[s]) go(Math.atan2(Math.sin(twist), Math.cos(twist)) * HIP_ROWS / (HIP_ROWS + TWIST_ROWS));
        rows.quaternion.slerp(own.quaternion, THREE.MathUtils.smoothstep(down, 0, 1));   // nor do the rows under the body tilt sideways
        for (let n = 1; n < RINGS.length - 1; n++) all[4 + n].quaternion.copy(rows.quaternion).slerp(ONE, RINGS[n] / TWIST_ROWS);
        // Far out to the side: of the two corners on that side the one the leg goes towards folds into the body, the other keeps to it. Half way
        // is enough; all the way it would come out above the skirt.
        const w = aside[s], outwards = w * (s ? 1 : -1) > 0, fold = w * 0.5 * THREE.MathUtils.smoothstep(Math.abs(w), 0.5, 1);
        all.slice(0, 5).forEach((b, n) => { if (n !== 2 && (n > 2) === outwards) b.quaternion.multiply(_armQ.setFromAxisAngle(_rest2.set(0, 0, 1), fold * (1 - THREE.MathUtils.smoothstep(n % 3 ? -a : a, 0, 0.5)))); });
      }
      const y = a < 0 ? to : 2 * Math.sin(a) + down * Math.cos(a), z = i > 1 && a < 0 ? 2 : THREE.MathUtils.lerp(2 * Math.cos(a) - down * Math.sin(a), 2, THREE.MathUtils.smoothstep(-a, 0.5, 1.2));
      turn(b, Math.atan2(y, z));
      b.scale.z = Math.hypot(y, z) / 2;
      b.position.set(s ? 2 : -2, 0, 0).applyQuaternion(hips);
    });
  }

  /** For lens.mjs, as last drawn: the middle of the hips and of the chest and the way it faces, in the world; and the middle of the head and a lens at eye, in the model's own frame. */
  places(eye) {
    const { torso, head } = this.groups, at = (o, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld), own = (v) => this.root.worldToLocal(v);
    return { hips: at(torso, 0, -1, 0), chest: at(torso, 0, 7, 0), front: new THREE.Vector3(0, 0, 1).transformDirection(torso.matrixWorld), head: own(at(head, 0, 4, 0)), eye: own(eye.clone()) };
  }

  /** Grows a Box3 to hold the character as it stands now, hair included. */
  bounds(box) {
    this.root.updateMatrixWorld(true);
    const add = (o, x, y, z) => box.expandByPoint(_dir.set(x, y, z).applyMatrix4(o.matrixWorld));
    const g = this.groups;
    const { ears, headBow } = this.settings.model.wear || {}, wide = headBow ? 10.5 : 4.5;
    for (const x of [-wide, wide]) for (const z of [-4.5, 4.5]) for (const y of [-0.5, ears || headBow ? 13 : 9]) add(g.head, x, y, z);
    for (const x of [-2, 2]) for (const z of [-2, 2]) {
      add(g.torso, x * 2, 0, z);
      for (const [joint, limb, end] of [[this.elbows.right, g.rightArm, -10], [this.elbows.left, g.leftArm, -10], [this.knees.right, g.rightLeg, -12], [this.knees.left, g.leftLeg, -12]]) {
        if (joint) add(joint, x, end - joint.position.y, z); else add(limb, x, end, z);
      }
    }
    return box;
  }

  /** Blends one movement over the pose the parts are in: w of it, for the parts it has. under: it adds to the torso's turn instead of taking over; head: how much it turns the head. */
  applyMove({ id, t, w }, shoulder, under = false, head = 1) {
    const m = sampleMove(id, t, (this.moveOut ||= {}));
    if (m && w > 0) this.applyTracks(m, w, shoulder, under, head);
  }
  /** While it turns round (Turner, turning.mjs) the feet stay where they are on the floor, however it stands or moves, and step after it one at a time; not when it sits or lies. */
  stepRound({ w, feet, sway }) {
    const { smoothstep } = THREE.MathUtils, g = this.groups, body = this.whole.quaternion;
    const k = w * smoothstep(this.hips.y, -5, -2) * smoothstep(_dir.set(0, 1, 0).applyQuaternion(body).y, 0.8, 0.95);
    if (k < 0.001) return;
    const legs = [[g.rightLeg, this.knees.right, feet[0]], [g.leftLeg, this.knees.left, feet[1]]].filter(([, knee]) => knee);
    const joint = (leg) => { const p = leg.position.clone(); p.y -= HIP; p.applyQuaternion(body).add(this.hips).y += HIP; return p; };
    const to = legs.map(([leg, knee, { yaw, y }]) => {   // where the foot is as it stands or moves, turned back by as much as the foot is behind
      const foot = new THREE.Vector3(0, -6.5, 0).applyQuaternion(knee.quaternion); foot.y -= 5.5;
      foot.applyQuaternion(leg.quaternion).applyQuaternion(body).add(joint(leg)).applyAxisAngle(Y_AXIS, yaw).y += y;
      return [foot, new THREE.Vector3(0, 0, 1).applyQuaternion(leg.quaternion).applyQuaternion(body).applyAxisAngle(Y_AXIS, yaw)];
    });
    this.hips.x += sway * k; this.hips.y -= 0.5 * k;
    legs.forEach(([leg, knee], i) => {
      const { q, e } = legTo(body, joint(leg), ...to[i]);
      leg.quaternion.slerp(_toQ.fromArray(q), k);
      knee.quaternion.slerp(_toQ.fromArray(e), k);
    });
  }
  applyTracks(m, w, shoulder, under = false, head = 1) {
    const g = this.groups;
    if (m.rq) this.whole.quaternion.slerp(m.rq, w);
    if (m.rp) this.hips.lerp(m.rp, w); else if (m.rlq) this.hips.multiplyScalar(1 - w);   // its legs stand on the floor
    if (m.tq || m.rlq || m.llq) {
      // The torso's turn, and the waist's rows in between, from the movement's own hips.
      const to = m.tq || ONE;
      this.spineBones?.forEach((b, i) => { b.quaternion.premultiply(g.torso.quaternion); _q.copy(ONE).slerp(to, i / (SPINE_BONES - 1)); if (under) _q.premultiply(b.quaternion); b.quaternion.slerp(_q, w); });
      _torsoQ.copy(g.torso.quaternion);
      _toQ.copy(to); if (under) _toQ.premultiply(_torsoQ);
      g.torso.quaternion.slerp(_toQ, w);
      _q.copy(g.torso.quaternion).invert();
      this.spineBones?.forEach((b) => b.quaternion.premultiply(_q));
      // The head keeps facing where it did, then the movement turns it, and yours goes on top.
      g.head.quaternion.premultiply(_torsoQ).premultiply(_armQ.copy(ONE).slerp(m.hq || ONE, w * head)).premultiply(_q);
    } else if (m.hq) g.head.quaternion.premultiply(_armQ.copy(ONE).slerp(m.hq, w * head));
    if (m.hp) g.head.position.addScaledVector(m.hp, w);
    for (const [group, k, joint] of [[g.rightArm, 'ra', this.elbows?.right], [g.leftArm, 'la', this.elbows?.left], [g.rightLeg, 'rl', this.knees.right], [g.leftLeg, 'll', this.knees.left]]) {
      const q = m[`${k}q`], e = m[`${k}e`], p = m[`${k}p`];
      if (!q) continue;
      group.quaternion.slerp(q, w);
      if (joint) joint.quaternion.slerp(e || ONE, w); else if (e && k[1] === 'a') group.quaternion.multiply(_q.copy(ONE).slerp(e, w * 0.65));   // one-piece arms point at the hand
      const side = k[0] === 'r' ? -1 : 1, arm = k[1] === 'a';
      if (arm && !p) { shoulder(group); continue; }
      _dir.set(side * (arm ? 4 + (this.slim ? 3 : 4) / 2 : 2), arm ? 10 : 12, 0);   // where it hangs when nothing moves it
      group.position.lerp(p ? _dir.add(p) : _dir, w);
    }
  }

  /** Place the nametag in world space. Must run after update() and before render(). */
  updateNametag(camera, settings) {
    const n = settings.nametag;
    if (!n?.enabled) { this.nametag.group.visible = false; return; }
    // The typed name; else a username from settings imported from the website version; else "Player".
    const text = n.text?.trim() || settings.skin.username?.trim() || 'Player';
    this.nametag.group.visible = true;
    this.nametag.setText(text, {
      fontSize: n.fontSize, color: n.color, bgColor: n.bgColor,
      bgAlpha: n.bgAlpha, shadow: n.shadow, scale: n.scale, font: n.font,
    });
    this.root.updateMatrixWorld(true);
    this.nametag.update(this.groups.head, this.root.scale.x, n.mode, camera, n.offsetY);
  }
}
