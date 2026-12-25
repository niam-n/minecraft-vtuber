// Things to wear that a skin has no room for: cat ears, a tail, oversized bows, a bell. They are drawn below in blocks, one
// character each, hang from the head, the back or the hips, and swing along. settings.model.wear says what is on.
import * as THREE from 'three';

export const ACCESSORIES = { ears: 'Cat ears', tail: 'Cat tail', headBow: 'Huge bow on your hair', backBow: 'Huge bow on your back', bell: 'Bell on your collar' };

// Characters: which colour, and how much lighter (> 0) or darker.
const PAINT = {
  f: ['fur', 0], h: ['fur', 0.05], i: ['#d79a9d', 0],
  m: ['ribbon', 0], l: ['trim', 0], d: ['ribbon', -0.1], k: ['ribbon', -0.24],
  y: ['#f7bd38', 0], Y: ['#ffe99a', 0], o: ['#b87716', 0], b: ['#38220f', 0],
};
// Seen from the front. Wings are drawn from the knot outwards, to the character's left; the other one mirrors it.
const EAR = ['...f.', '..fff', '.hiif', 'hiiif', 'fiiif'];
const WING = ['....llm..', '..lmmmml.', '.lmmmmmml', 'dmmmdmmml', 'kddddmmmm', 'dmmmdmmml', '.mmmmmmmd', '..mmmmmd.', '....ddd..'];
const KNOT = ['lml', 'mmd', 'mmd', 'dkd'];
const RIBBON = ['kdk', 'mmd', 'lmm', 'lmm', 'lmm', 'lmm', 'lmm', 'lmm', 'm.m'];
const BELL = ['.Y.', 'Yyy', 'yyo', 'obo'];
const SMALL_BOW = ['l...l', 'mlklm', 'd.m.d'];

const WHITE_OR_BLACK = [new THREE.Color(1, 1, 1), new THREE.Color(0, 0, 0)];

/** Blocks from rows of characters: x to the right of `left`, y down from `top`, around z = 0. depth(char, edge): how thick each is. */
function blocks(rows, colors, { left = 0, top = 0, size = 1, depth = () => 1 }) {
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color();
  const at = (x, y) => (rows[y]?.[x] ?? '.') !== '.';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const [name, light] = PAINT[ch], edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
    c.set(colors[name] || name).convertLinearToSRGB().lerp(WHITE_OR_BLACK[+(light < 0)], Math.abs(light)).convertSRGBToLinear();   // mixed as the eye sees it
    const mid = [left + (x + 0.5) * size, top - (y + 0.5) * size, 0], half = [size / 2, size / 2, depth(ch, edge) / 2];
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, first = pos.length / 3, n = [0, 0, 0];
      n[axis] = sign;
      for (const [s, t] of sign > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
        const p = [...mid];
        p[axis] += sign * half[axis]; p[a] += s * half[a]; p[b] += t * half[b];
        pos.push(...p); nor.push(...n); col.push(c.r, c.g, c.b);
      }
      idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

/** How far something that hangs from a turning part is behind it, as turns around the part's own axes. */
class Trail {
  constructor(seconds) { this.seconds = seconds; this.q = null; this.by = new THREE.Vector3(); }
  update(q, dt) {
    if (!this.q || !(dt > 0)) (this.q ||= new THREE.Quaternion()).copy(q);
    this.q.slerp(q, 1 - Math.exp(-dt / this.seconds));
    const d = q.clone().invert().multiply(this.q), s = d.w < 0 ? -2 : 2;
    return this.by.set(d.x * s, d.y * s, d.z * s).clampLength(0, 0.9);
  }
}

const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));
const TAIL = [-0.6, 0.1, 0.25, 0.35, 0.4, 0.38, 0.25, 0, -0.3, -0.45];   // how much each piece bends up from the one before

export class Accessories {
  constructor() { this.meshes = []; this.roots = []; this.moving = []; this.t = null; }

  /** on: settings.model.wear; places: { head, chest, waist, hips }, each a group whose origin is the bottom of that part (the waist, for the last three). */
  build(on, places, material) {
    for (const m of this.meshes) m.geometry.dispose();
    for (const r of this.roots) r.removeFromParent();
    this.meshes = []; this.roots = []; this.moving = []; this.trail = { head: new Trail(0.12), body: new Trail(0.16) };
    if (!on) return;
    const colors = { fur: on.fur, ribbon: on.ribbon, trim: on.trim };
    const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = (parent, ...at) => { const g = group(parent, ...at); this.roots.push(g); return g; };
    const mesh = (parent, rows, opts) => { const m = new THREE.Mesh(blocks(rows, colors, opts), material); m.castShadow = m.receiveShadow = true; parent.add(m); this.meshes.push(m); return m; };

    if (on.ears) for (const side of [-1, 1]) {
      const g = root(places.head, side * 2.6, 8.2, 1.2), rows = side > 0 ? EAR : mirror(EAR);
      mesh(g, rows.map((r) => r.replace(/[ih]/g, 'f')), { left: -2.5, top: 4.4, depth: () => 1 }).position.z = -0.5;
      mesh(g, rows, { left: -2.5, top: 4.4, depth: (ch) => (ch === 'i' ? 0.3 : 1) }).position.z = 0.35;
      this.moving.push((t) => {   // now and then one of them twitches
        const n = Math.floor(t / 3.1), r = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, f = (t - n * 3.1) / 0.3, me = side > 0 ? r < 0.35 : r > 0.65;
        g.rotation.set(-0.08, side * -0.18, side * (-0.13 - (me && f < 1 ? 0.35 * Math.abs(Math.sin(f * Math.PI * 2)) : 0)));
      });
    }
    const bow = (g, trail, size, ribbon) => {
      const thick = (ch, edge) => (edge ? 2 : ch === 'd' || ch === 'k' ? 0.9 : 1.4) * size;
      for (const side of [-1, 1]) {
        const wing = group(g, 0, 0, 0), tail = group(g, side * 0.9 * size, -1.2 * size, -0.2);
        mesh(wing, side > 0 ? WING : mirror(WING), { left: side > 0 ? size : -(WING[0].length + 1) * size, top: 4.5 * size, size, depth: thick });
        const rows = [RIBBON[0], ...Array(ribbon).fill(RIBBON[3]), RIBBON[8]];
        mesh(tail, rows, { left: -1.5 * size, top: 0, size, depth: () => 0.8 });
        this.moving.push((t) => {
          const by = this.trail[trail].by, sway = Math.sin(t * 1.7 + side) * 0.035;
          wing.rotation.set(0, side * (0.2 + by.y * 0.25 * side), side * (0.1 + sway * 0.6) + by.z * 0.35);
          tail.rotation.set(0.06 + Math.max(-0.05, by.x * 0.8) + Math.abs(by.y) * 0.3, 0, side * 0.24 + sway + by.z * 0.9 - by.y * 0.45);
        });
      }
      mesh(g, KNOT, { left: -1.5 * size, top: 2 * size, size, depth: () => 2.8 * size });
    };
    if (on.headBow) bow(root(places.head, 0, 7, -6), 'head', 1, 6);
    if (on.backBow) bow(root(places.waist, 0, 5.5, -4), 'body', 1.15, 8);
    if (on.bell) {
      const g = root(places.chest, 0, 11.6, 3.1);
      mesh(g, BELL, { left: -0.975, top: 0, size: 0.65, depth: (ch, edge) => (edge && ch !== 'b' ? 1.3 : 1.8) });
      this.moving.push((t) => { const by = this.trail.body.by; g.rotation.set(Math.min(0.1, by.x), 0, by.z * 1.3 - by.y * 0.8 + 0.03 * Math.sin(t * 2.3)); });
    }
    if (on.tail) {
      let at = root(places.hips, 0, 0.6, -2.4);
      TAIL.forEach((bend, i) => {
        const piece = at, size = 2.3 - 0.06 * i, long = 1.9;
        const m = mesh(piece, [i % 3 === 1 ? 'h' : 'f'], { left: -size / 2, top: size / 2, size, depth: () => long + 0.5 });
        m.position.z = -long / 2;
        if (i === 7) for (const z of [-1.4]) mesh(piece, SMALL_BOW, { left: -2.5, top: size / 2 + 2, depth: () => 1.2 }).position.z = z;
        this.moving.push((t) => {
          const by = this.trail.body.by, slow = Math.sin(t * 1.5 - i * 0.45);
          piece.rotation.set(bend + 0.03 * Math.sin(t * 1.1 - i * 0.4) + by.x * 0.12, slow * (0.03 + 0.016 * i) + by.y * 0.16, by.z * 0.08);
        });
        at = group(piece, 0, 0, -long);
      });
    }
  }

  /** head, body: which way they are turned now, in the world. */
  update(t, head, body) {
    if (!this.moving.length) return;
    const dt = this.t === null ? 0 : t - this.t, fresh = dt > 0 && dt < 0.25 ? dt : 0;
    this.t = t;
    this.trail.head.update(head, fresh); this.trail.body.update(body, fresh);
    for (const move of this.moving) move(t);
  }
}
