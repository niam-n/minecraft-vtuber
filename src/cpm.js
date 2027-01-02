// Draws a CPM model (cpmfile.js) on the avatar's body: its parts hang from the same head, body, arm and leg groups as
// the skin's (model.js), so tracking, poses, the nametag and the camera work the same. Drawing rules follow CPM's own
// renderer (tom5454/CustomPlayerModels, MIT: BoxRender, ModelRenderManager).
// CPM uses Minecraft's directions: Y down, facing -Z, feet at y = 24. Turning that half a turn around X gives this app's.
import * as THREE from 'three';
import { CpmAnimator } from './cpmanim.js';
import { unpremultiply } from './facerig.js';

const DEG = Math.PI / 180;
// Vanilla parts: pivot in the app's group, box offset and size, texture origins of the base and outer layers, outer layer's swell.
const vanilla = (slim) => {
  const aw = slim ? 3 : 4;
  return {
    head: { at: [0, 0, 0], offset: [-4, -8, -4], size: [8, 8, 8], uv: [0, 0], outer: [32, 0], inflate: 0.5 },
    body: { at: [0, 12, 0], offset: [-4, 0, -2], size: [8, 12, 4], uv: [16, 16], outer: [16, 32], inflate: 0.25 },
    leftArm: { at: [0, 0, 0], offset: [-1, -2, -2], size: [aw, 12, 4], uv: [32, 48], outer: [48, 48], inflate: 0.25 },
    rightArm: { at: [0, 0, 0], offset: [1 - aw, -2, -2], size: [aw, 12, 4], uv: [40, 16], outer: [40, 32], inflate: 0.25 },
    leftLeg: { at: [-0.1, 0, 0], offset: [-2, 0, -2], size: [4, 12, 4], uv: [16, 48], outer: [0, 48], inflate: 0.25 },
    rightLeg: { at: [0.1, 0, 0], offset: [-2, 0, -2], size: [4, 12, 4], uv: [0, 16], outer: [0, 32], inflate: 0.25 },
  };
};
/** Where Minecraft's arms pivot, in the torso's space (the voxel arms pivot in their middle instead). */
export const CPM_ARM = { x: 5, y: 10 };
/** Every body part's place in Minecraft, which animations that don't add count from. */
const HOME = { head: [0, 0, 0], body: [0, 0, 0], leftArm: [5, 2, 0], rightArm: [-5, 2, 0], leftLeg: [1.9, 12, 0], rightLeg: [-1.9, 12, 0] };

const BOX = { offset: [0, 0, 0], size: [1, 1, 1], meshScale: [1, 1, 1], inflate: 0, texSize: 1, u: 0, v: 0, mirror: false, singleTex: false, extrude: false, faceUV: null };

/** An element's quads: [{ p: 4 corners, uv: 4 [u, v] in texture grid pixels, n: normal }], counter-clockwise from outside. */
export function boxQuads(el) {
  const e = { ...BOX, ...el }, d = e.inflate, ts = e.texSize || 1;
  const [w, h, l] = e.size.map((v) => Math.ceil(v * ts));
  let [x, y, z] = e.offset.map((v) => v - d);
  let [ex, ey, ez] = e.offset.map((v, i) => v + e.size[i] * e.meshScale[i] + d);
  const U = e.u * ts, V = e.v * ts, out = [];
  const flip = e.mirror && !e.faceUV;
  if (e.extrude && !e.singleTex && e.texSize) return extruded([x, y, z], [ex, ey, ez], U, V, w, h, e.mirror);
  if (flip) [x, ex] = [ex, x];
  // Corners: a-d on the front (z), e-h on the back.
  const A = [x, y, z], B = [ex, y, z], C = [ex, ey, z], D = [x, ey, z], E = [x, y, ez], F = [ex, y, ez], G = [ex, ey, ez], H = [x, ey, ez];
  const quad = (p, uv, n) => {
    if (flip) { p.reverse(); uv.reverse(); n = [-n[0], n[1], n[2]]; }
    out.push({ p, uv, n });
  };
  const rect = (p, n, u1, v1, u2, v2) => quad(p, [[u2, v1], [u1, v1], [u1, v2], [u2, v2]], n);
  const sides = {
    east: [[F, B, C, G], [1, 0, 0]], west: [[A, E, H, D], [-1, 0, 0]], up: [[F, E, A, B], [0, -1, 0]],
    down: [[C, D, H, G], [0, 1, 0]], north: [[B, A, D, C], [0, 0, -1]], south: [[E, F, G, H], [0, 0, 1]],
  };
  if (e.singleTex) {
    // One picture on every side; a flat box shows it from both sides.
    const flat = ex === x ? 'x' : ey === y ? 'y' : ez === z ? 'z' : '';
    const [fw, fh] = flat === 'x' ? [l, h] : flat === 'y' ? [w, l] : flat === 'z' ? [w, h] : [Math.max(w, h, l), Math.max(w, h, l)];
    const show = { x: ['west', 'east'], y: ['up', 'down'], z: ['north', 'south'] }[flat] || Object.keys(sides);
    show.forEach((s, i) => { const back = flat && i; rect(...sides[s], back ? U + fw : U, V, back ? U : U + fw, V + fh); });
    return out;
  }
  if (e.faceUV) {
    for (const [s, f] of Object.entries(e.faceUV)) {
      if (!sides[s]) continue;
      const uv = [0, 1, 2, 3].map((i) => { const k = (i + f.rot + 3) % 4; return [k === 0 || k === 1 ? f.sx : f.ex, k === 0 || k === 3 ? f.sy : f.ey]; });
      quad(sides[s][0], uv, sides[s][1]);
    }
    return out;
  }
  rect(...sides.up, U + l, V, U + l + w, V + l);
  rect(...sides.down, U + l + w, V + l, U + l + 2 * w, V);
  rect(...sides.west, U, V + l, U + l, V + l + h);
  rect(...sides.north, U + l, V + l, U + l + w, V + l + h);
  rect(...sides.east, U + l + w, V + l, U + 2 * l + w, V + l + h);
  rect(...sides.south, U + 2 * l + w, V + l, U + 2 * l + 2 * w, V + l + h);
  return out;
}

/** A flat picture made thick, like a held item: front, back, and the edge of every pixel (its clear ones aren't drawn). */
function extruded([x, y, z], [ex, ey, ez], U, V, w, h, mirror) {
  const W = ex - x, H = ey - y, D = ez - z, out = [];
  const at = mirror ? ([a, b, c]) => [x + W * a, y + H - H * b, z - D * c] : ([a, b, c]) => [ex - W * a, ey - H * b, ez + D * c];
  const dir = mirror ? ([a, b, c]) => [a, -b, -c] : ([a, b, c]) => [-a, -b, c];
  const add = (p, uv, n) => out.push({ p: p.map(at), uv, n: dir(n) });
  const u2 = U + w, v2 = V + h;
  add([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [[u2, v2], [U, v2], [U, V], [u2, V]], [0, 0, 1]);
  add([[0, 1, -1], [1, 1, -1], [1, 0, -1], [0, 0, -1]], [[u2, V], [U, V], [U, v2], [u2, v2]], [0, 0, -1]);
  for (let k = 0; k < Math.min(w, 256); k++) {
    const a = k / w, b = (k + 1) / w, u = u2 - k - 0.5;
    add([[a, 0, -1], [a, 0, 0], [a, 1, 0], [a, 1, -1]], [[u, v2], [u, v2], [u, V], [u, V]], [-1, 0, 0]);
    add([[b, 1, -1], [b, 1, 0], [b, 0, 0], [b, 0, -1]], [[u, V], [u, V], [u, v2], [u, v2]], [1, 0, 0]);
  }
  for (let k = 0; k < Math.min(h, 256); k++) {
    const a = k / h, b = (k + 1) / h, v = v2 - k - 0.5;
    add([[0, b, 0], [1, b, 0], [1, b, -1], [0, b, -1]], [[u2, v], [U, v], [U, v], [u2, v]], [0, 1, 0]);
    add([[1, a, 0], [0, a, 0], [0, a, -1], [1, a, -1]], [[U, v], [u2, v], [u2, v], [U, v]], [0, -1, 0]);
  }
  return out;
}

function toGeometry(quads, [gw, gh]) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const q of quads) {
    const b = pos.length / 3;
    // Just inside its own pixels: on the very edge, rounding could pick the neighbour's (see also centroid).
    const mid = [0, 1].map((k) => (q.uv[0][k] + q.uv[2][k]) / 2), inset = (v, k) => v + Math.sign(mid[k] - v) * Math.min(0.02, Math.abs(mid[k] - v));
    q.p.forEach((p, i) => { pos.push(...p); nor.push(...q.n); uv.push(inset(q.uv[i][0], 0) / gw, inset(q.uv[i][1], 1) / gh); });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Anti-aliasing works out texture places for the middle of a screen pixel, which at a part's edge can be off the part:
 * lines of the neighbouring texture showed along the edges. centroid keeps them on it.
 */
export function centroid(shader) {
  for (const [s, chunk] of [['vertexShader', 'uv_pars_vertex'], ['fragmentShader', 'uv_pars_fragment']]) {
    shader[s] = shader[s].replace(`#include <${chunk}>`, THREE.ShaderChunk[chunk].replace('varying vec2 vMapUv', 'centroid varying vec2 vMapUv'));
  }
}

/** The model's own texture as a canvas, or null (it then wears the loaded skin). Decode before new CpmModel. */
export async function cpmTexture(cpm) {
  if (!cpm.project.texture || cpm.canvas) return;
  const img = await createImageBitmap(new Blob([cpm.project.texture], { type: 'image/png' }));
  cpm.canvas = document.createElement('canvas');
  cpm.canvas.width = img.width; cpm.canvas.height = img.height;
  cpm.canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
}

export class CpmModel {
  /** cpm: from cpmfile.js, after cpmTexture(). skin: the loaded skin, for models without a texture. */
  constructor(cpm, skin) {
    const p = (this.project = cpm.project);
    this.cpm = cpm;
    this.skin = skin;
    this.source = cpm.canvas || skin.canvas;
    this.grid = cpm.canvas ? p.grid : [64, 64];
    // Animated textures are drawn into a copy.
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.source.width; this.canvas.height = this.source.height;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.drawImage(this.source, 0, 0);
    this.pixels = this.source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, this.source.width, this.source.height);
    this.texture = Object.assign(new THREE.CanvasTexture(this.canvas), { flipY: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace });
    this.materials = new Map();
    this.drawn = new Map();       // animated texture -> the frame in this.canvas
    this.meshes = [];
    this.nodes = [];              // every part: { el, group, ... } in file order
    this.byId = new Map();
    this.containers = [];         // [the avatar's group name, what to put in it]
    const def = vanilla(p.slim);
    for (const r of p.roots) {
      const box = new THREE.Group(), v = def[r.part];
      box.position.fromArray(v.at);
      box.rotation.x = Math.PI;
      const root = this.addNode({ ...r, name: r.part, hidden: false, scale: [1, 1, 1], root: true }, box, r);
      root.home = HOME[r.part];
      if (r.show) for (const [uv, inflate] of [[v.uv, 0], [v.outer, v.inflate]]) this.addMesh(root, { ...BOX, offset: v.offset, size: v.size, u: uv[0], v: uv[1], inflate }, [64, 64]);
      for (const c of r.children) this.addElement(c, root, r);
      this.containers.push([r.part, box, r, root]);
    }
    this.findFace();
    this.animator = new CpmAnimator(p, this.byId);
    this.copies = this.nodes.filter((n) => n.el.copy && this.byId.has(n.el.copy.from));
    this.reset();
  }

  addNode(el, parent, root) {
    const group = new THREE.Group();
    group.rotation.order = 'ZYX';
    parent.add(group);
    const node = { el, group, root, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], show: true, color: el.color, mesh: null, parent: null, home: null, set: false };
    this.nodes.push(node);
    if (el.id) this.byId.set(el.id, node);
    return node;
  }

  addElement(el, parent, root) {
    const node = this.addNode(el, parent.group, root);
    node.parent = parent;
    // Items Minecraft would put in a hand or on the head: nothing to draw.
    if (!el.item && (el.size.some((v) => v) || el.inflate)) this.addMesh(node, el, this.grid);
    for (const c of el.children) this.addElement(c, node, root);
  }

  addMesh(node, el, grid) {
    const quads = boxQuads(el);
    if (!quads.length) return;
    const mesh = new THREE.Mesh(toGeometry(quads, grid));
    const flat = !el.inflate && el.size.some((v) => !v);   // a flat part has a front and a back in the same place
    mesh.userData = { quads, grid, el, flat, seeThrough: !!el.texSize && this.seeThrough(quads, grid), own: !el.texSize || el.recolor };
    mesh.castShadow = !el.glow;
    mesh.receiveShadow = true;
    if (mesh.userData.seeThrough) mesh.renderOrder = 1;
    node.group.add(mesh);
    if (!node.el.root) node.mesh = mesh;
    this.meshes.push(mesh);
  }

  /** Does the part of the texture these quads show have half-clear pixels? */
  seeThrough(quads, [gw, gh]) {
    const { data, width, height } = this.pixels, clamp = (v, m) => Math.max(0, Math.min(m, v));
    return quads.some((q) => {
      const us = q.uv.map((v) => v[0] / gw * width), vs = q.uv.map((v) => v[1] / gh * height);
      const x1 = clamp(Math.ceil(Math.max(...us)), width), y1 = clamp(Math.ceil(Math.max(...vs)), height);
      for (let y = clamp(Math.floor(Math.min(...vs)), height); y < y1; y++) for (let x = clamp(Math.floor(Math.min(...us)), width); x < x1; x++) {
        const a = data[(y * width + x) * 4 + 3];
        if (a > 25 && a < 250) return true;
      }
      return false;
    });
  }

  /** lit / unlit, like the skin's materials. Parts that glow are always unlit. */
  applyMaterial(m) {
    for (const mesh of this.meshes) {
      const { el, flat, seeThrough, own } = mesh.userData, unlit = m.shading === 'unlit' || el.glow;
      const key = `${unlit}${flat}${seeThrough}${own ? mesh.id : ''}`;
      let mat = this.materials.get(key);
      if (!mat) {
        const opts = { map: el.texSize ? this.texture : null, alphaTest: seeThrough ? 0.01 : 0.1, transparent: seeThrough, side: flat || seeThrough ? THREE.FrontSide : THREE.DoubleSide };
        mat = unlit ? new THREE.MeshBasicMaterial(opts) : new THREE.MeshStandardMaterial({ ...opts, metalness: 0 });
        mat.onBeforeCompile = centroid;
        this.materials.set(key, mat);
      }
      if (!unlit) mat.roughness = m.roughness;
      if (own) mat.color.setHex(el.color);
      mesh.material = mat;
    }
  }

  /** Parts you can hide: those that show without an animation. { id, name, depth }. */
  get parts() {
    const out = [], add = (n, depth) => { if (!n.el.root && n.el.id && !hiddenAt(n)) out.push({ id: n.el.id, name: n.el.name || '?', depth }); };
    for (const n of this.nodes) { let d = 0; for (let p = n.parent; p && !p.el.root; p = p.parent) d++; add(n, d); }
    return out;
  }

  /** Hang the parts on the avatar's groups. */
  attach(groups) { for (const [name, box] of this.containers) groups[name].add(box); }
  detach() { for (const [, box] of this.containers) box.removeFromParent(); }

  // ---- The designed face (facerig.js) on this model's head. Heads come in any shape (snouts, angled cheeks), so it isn't
  // a flat plane: it's projected from the front onto every side of the head that faces forward, like a slide projector.

  /** Finds the head's forward sides, the model's own eyes and mouth (by name), and its skin tone. */
  findFace() {
    this.front = [];   // { mesh, q (quad), p (its corners seen from the front, on the resting head) }
    const n = new THREE.Vector3(), v = new THREE.Vector3(), one = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const node of this.nodes) {
      const { el } = node;
      if (node.root.part !== 'head') continue;
      const words = el.root ? [] : el.name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/);
      node.own = words.some((w) => EYE_WORDS.test(w)) ? 'eyes' : words.some((w) => MOUTH_WORDS.test(w)) ? 'mouth' : node.parent?.own || null;
      node.rest = new THREE.Matrix4().compose(v.fromArray(el.pos), q.setFromEuler(e.set(...el.rotation.map((d) => d * DEG), 'ZYX')), one.fromArray(el.scale));
      if (node.parent) node.rest.premultiply(node.parent.rest);
      const turn = new THREE.Matrix3().getNormalMatrix(node.rest);
      for (const mesh of this.meshes) {
        // Not on flat parts (hair cards, the model's own eyes), nor on what's hidden until an animation shows it.
        if (mesh.parent !== node.group || mesh.userData.flat || mesh.userData.el.glow || node.own || hiddenAt(node)) continue;
        for (const quad of mesh.userData.quads) {
          if (n.fromArray(quad.n).applyMatrix3(turn).normalize().z > -0.25) continue;
          this.front.push({ mesh, q: quad, p: quad.p.map((c) => v.fromArray(c).applyMatrix4(node.rest).toArray()) });
        }
      }
    }
    this.front.sort((a, b) => Math.min(...b.p.map((c) => c[2])) - Math.min(...a.p.map((c) => c[2])));   // back to front
    // The skin tone is the colour the face has most of (the lower half: hair and markings are mostly above).
    const pic = this.facePicture({ faceX: 0, faceY: 0, faceSize: 1 }), { data } = pic.getContext('2d').getImageData(0, pic.height / 2, pic.width, pic.height / 2);
    const seen = new Map();
    for (let i = 0; i < data.length; i += 16) if (data[i + 3] > 200) { const c = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]; seen.set(c, (seen.get(c) || 0) + 1); }
    this.tone = `#${([...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0xd9c3c3).toString(16).padStart(6, '0')}`;
  }

  /** The face's place on the 8×8 designed face for a point of the resting head: [x from the viewer's left, y from the top]. */
  static onFace([x, y], s) {
    const k = Math.max(0.1, s.faceSize || 1);
    return [(x - (s.faceX || 0)) / k + 4, (y + 4 + (s.faceY || 0)) / k + 4];
  }

  /** The head from the front without its own eyes and mouth, as the Face designer shows it: 8×8 skin pixels, FACE_SCALE each. */
  facePicture(s) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    c.width = c.height = 8 * FACE_SCALE;
    ctx.imageSmoothingEnabled = false;
    for (const { mesh, q, p } of this.front) {
      const [gw, gh] = mesh.userData.grid, kx = this.source.width / gw, ky = this.source.height / gh;
      const [a, b, , d] = p.map((v) => CpmModel.onFace(v, s).map((n) => n * FACE_SCALE)), [ua, ub, uc, ud] = q.uv.map(([u, v]) => [u * kx, v * ky]);
      // The picture's u and v run along two of the quad's sides: which ones depends on how it's turned.
      const x = ub[0] !== ua[0] ? [b, ub] : [d, ud], y = ub[1] !== ua[1] ? [b, ub] : [d, ud], du = x[1][0] - ua[0], dv = y[1][1] - ua[1];
      ctx.save();
      if (mesh.userData.el.texSize) {
        if (!du || !dv) { ctx.restore(); continue; }
        const X = [(x[0][0] - a[0]) / du, (x[0][1] - a[1]) / du], Y = [(y[0][0] - a[0]) / dv, (y[0][1] - a[1]) / dv];
        ctx.setTransform(X[0], X[1], Y[0], Y[1], a[0] - X[0] * ua[0] - Y[0] * ua[1], a[1] - X[1] * ua[0] - Y[1] * ua[1]);
        const u = Math.min(ua[0], uc[0]), v = Math.min(ua[1], uc[1]), w = Math.abs(du), h = Math.abs(dv);
        ctx.drawImage(this.source, u, v, w, h, u, v, w, h);
      } else {
        ctx.fillStyle = `#${mesh.userData.el.color.toString(16).padStart(6, '0')}`;
        ctx.beginPath(); p.forEach((v) => ctx.lineTo(...CpmModel.onFace(v, s).map((n) => n * FACE_SCALE))); ctx.fill();
      }
      ctx.restore();
    }
    return c;
  }

  /** Puts the designed face (texture: its canvas) on the head's forward sides; again when its place or size changes. */
  buildFace(s, texture) {
    const key = `${s.faceX},${s.faceY},${s.faceSize}`;
    if (this.faceKey === key) return;
    this.faceKey = key;
    this.clearFace();
    if (!this.faceMaterials) {
      const opts = { map: texture, transparent: true, alphaTest: 0.01, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
      // Only inside the 8×8 face, and only where the part under it is drawn: its texture may have holes.
      const project = (shader) => {
        shader.uniforms.skinMap = { value: this.texture };
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 skinUv;\ncentroid varying vec2 vSkinUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvSkinUv = skinUv;');
        unpremultiply(shader);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D skinMap;\ncentroid varying vec2 vSkinUv;')
          .replace('vec4 faceTexel', 'if (vMapUv != clamp(vMapUv, 0.0, 1.0) || (vSkinUv.x >= 0.0 && texture2D(skinMap, vSkinUv).a < 0.5)) discard;\nvec4 faceTexel');
      };
      this.faceMaterials = { lit: new THREE.MeshStandardMaterial({ ...opts, metalness: 0 }), unlit: new THREE.MeshBasicMaterial(opts) };
      for (const m of Object.values(this.faceMaterials)) m.onBeforeCompile = project;
    }
    const byMesh = new Map();
    for (const f of this.front) byMesh.set(f.mesh, [...(byMesh.get(f.mesh) || []), f]);
    this.faceMeshes = [...byMesh].map(([mesh, list]) => {
      const g = toGeometry(list.map((f) => f.q), mesh.userData.grid);
      if (!mesh.userData.el.texSize) g.attributes.uv.array.fill(-1);
      g.setAttribute('skinUv', g.attributes.uv);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(list.flatMap((f) => f.p.flatMap((v) => { const [x, y] = CpmModel.onFace(v, s); return [x / 8, 1 - y / 8]; })), 2));
      const m = new THREE.Mesh(g, this.faceMaterials.lit);
      m.receiveShadow = true;
      m.renderOrder = 2;
      mesh.parent.add(m);
      return m;
    });
  }
  clearFace() {
    for (const m of this.faceMeshes || []) { m.geometry.dispose(); m.removeFromParent(); }
    this.faceMeshes = [];
  }

  /** Every part back to how the file has it. */
  reset() {
    for (const n of this.nodes) {
      const e = n.el;
      for (let i = 0; i < 3; i++) { n.pos[i] = e.pos[i]; n.rot[i] = e.rotation[i] * DEG; n.scale[i] = e.scale[i]; }
      n.show = !e.hidden; n.color = e.color; n.set = false;
    }
  }

  /** pose.t: seconds. face: { eyes, mouth (designed ones in use), on (anything of it to draw), texture }. */
  update(pose, settings, groups, face) {
    this.reset();
    this.animator.update({ ...pose, follow: settings.tracking.bodyFollow }, settings.cpm, pose.t);
    this.copyTransforms();
    for (const n of this.nodes) {
      n.group.position.fromArray(n.pos);
      n.group.rotation.set(n.rot[0], n.rot[1], n.rot[2]);
      n.group.scale.set(...n.scale.map((v) => Math.max(v, 0.01)));
      n.group.visible = n.show && !settings.cpm.off[n.el.id] && !(n.own && face[n.own]);   // the designed eyes or mouth replace the model's
      if (n.mesh?.userData.own) n.mesh.material.color.setHex(n.color);
    }
    // "Disable vanilla animation": this part doesn't turn with the head or arm, only with the model's own animations.
    for (const [name, box, r, root] of this.containers) {
      if (r.still || root.set) box.quaternion.copy(groups[name].quaternion).invert().multiply(HALF_TURN);
      else box.quaternion.copy(HALF_TURN);
    }
    if (face.on) {
      this.buildFace(settings.cpm, face.texture);
      const mat = this.faceMaterials[settings.model.shading === 'unlit' ? 'unlit' : 'lit'];
      if (mat === this.faceMaterials.lit) mat.roughness = settings.model.roughness;
      for (const m of this.faceMeshes) m.material = mat;
    }
    for (const m of this.faceMeshes || []) m.visible = face.on;
    this.animateTexture(pose.t * 1000);
  }

  /** Parts set to copy another part's place, turn or size. */
  copyTransforms() {
    for (const n of this.copies) {
      const c = n.el.copy, from = this.byId.get(c.from);
      [n.pos, n.rot, n.scale].forEach((to, k) => {
        const src = [from.pos, from.rot, from.scale][k];
        for (let i = 0; i < 3; i++) {
          if (!c.on[k * 3 + i]) continue;
          const v = src[i] * c.multiply;
          to[i] = !c.additive ? v : k === 2 ? to[i] * (v || 1) : to[i] + v;
        }
      });
      if (c.visible) n.show = n.show && from.show;
    }
  }

  animateTexture(ms) {
    if (!this.cpm.canvas) return;
    let changed = false;
    for (const a of this.project.animated) {
      const step = Math.max(0, ms) / a.time, frame = Math.floor(step) % a.count, mix = a.blend ? Math.round((step % 1) * 10) / 10 : 0;
      if (this.drawn.get(a) === frame + mix) continue;
      this.drawn.set(a, frame + mix);
      const draw = (f, alpha) => {
        this.ctx.globalAlpha = alpha;
        this.ctx.drawImage(this.source, a.from[0] + (a.across ? a.size[0] * f : 0), a.from[1] + (a.across ? 0 : a.size[1] * f), ...a.size, ...a.start, ...a.size);
      };
      this.ctx.clearRect(...a.start, ...a.size);
      draw(frame, 1);
      if (mix) draw((frame + 1) % a.count, mix);
      this.ctx.globalAlpha = 1;
      changed = true;
    }
    if (changed) this.texture.needsUpdate = true;
  }

  dispose() {
    this.detach();
    this.clearFace();
    for (const m of Object.values(this.faceMaterials || {})) m.dispose();
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.texture.dispose();
  }
}
/** Hidden in the file, itself or with a part it hangs from. */
function hiddenAt(node) { for (let n = node; n; n = n.parent) if (n.el.hidden) return true; return false; }
/** Words in part names that mean the model's own eyes or mouth. */
const EYE_WORDS = /^(eyes?|eyeballs?|pupils?|iris|irises|eyebrows?|brows?|eyelids?|lids?|eyelash(es)?|lash(es)?|sclera)$/;
const MOUTH_WORDS = /^(mouths?|lips?|teeth|tooth|tongue)$/;
export const FACE_SCALE = 32;
const HALF_TURN = new THREE.Quaternion(1, 0, 0, 0);
