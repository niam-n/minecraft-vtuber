// Soft blinks. The simple eyes have two faces, open and closed; instead of switching between them, the
// closed eye slides down over the open one (the brow drops onto the eye) and back up. The slide is drawn
// on a plane just in front of the face, since skin pixels can't move by less than a pixel.
import * as THREE from 'three';

/**
 * One eye's lid over time: k goes 0 (open) .. 1 (shut). It shuts quicker than it opens, and once it starts
 * to shut it goes all the way and stays a moment, so a short or shaky blink never stops half way.
 */
export class Lid {
  constructor() { this.k = 0; this.shutting = false; this.held = 0; }

  /** target: 0..1 (1 = shut), time: seconds a blink's movement takes (0 = at once). */
  update(target, dt, time) {
    if (time <= 0) { this.shutting = false; return (this.k = target); }
    if (target > 0.99) this.shutting = true;
    if (this.shutting && this.k >= 1) {
      this.held += dt;
      if (target <= 0.99 && this.held >= time * 0.3) this.shutting = false;
    } else this.held = 0;
    const goal = this.shutting ? 1 : target;
    this.k = goal > this.k ? Math.min(goal, this.k + dt / (time * 0.7)) : Math.max(goal, this.k - dt / (time * 1.3));
    return this.k;
  }
}

/** The front of the head in composed skin data: { n, px }, n × n texels as RGBA. outer: the hat layer. */
export function headFront(data, scale, outer) {
  const n = 8 * scale, px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    const at = ((n + y) * data.width + (outer ? 40 : 8) * scale) * 4;
    px.set(data.data.subarray(at, at + n * 4), y * n * 4);
  }
  return { n, px };
}

/**
 * How one eye's closed face moves over its open one: { cols, top, rows, travel, slide } in texels, or null
 * when they're the same. half: 0 = the viewer's left. slide: the closed eye comes down as a piece, travel
 * texels; otherwise (a big painted change) it's uncovered from the top.
 */
export function lidMove(open, closed, half) {
  const { n } = open, cols = [], at = (f, x, y) => f.px.subarray((y * n + x) * 4, (y * n + x) * 4 + 4);
  let top = n, bottom = -1;
  for (let x = (half * n) / 2; x < ((half + 1) * n) / 2; x++) {
    let changed = false;
    for (let y = 0; y < n; y++) {
      const a = at(open, x, y), b = at(closed, x, y);
      if (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]) continue;
      changed = true; top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (changed) cols.push(x);
  }
  if (!cols.length) return null;
  const rows = bottom - top + 1, px = n / 8;
  // The brow is the open face's top row and the closed one's bottom row: start with it already in place.
  const same = cols.filter((x) => { const a = at(open, x, top), b = at(closed, x, bottom); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 40; });
  const brow = same.length * 2 > cols.length;
  return { cols, top, rows, travel: brow ? Math.max(rows - px, 0) || rows : rows, slide: rows <= 3 * px };
}

const SIZE = 256;   // the plane's texels across the 8-pixel face (or more, for very detailed skins)

/** The sliding lids on the model: one plane on the face, one on the hat layer (when that's where the eye is painted). */
export class LidSlide {
  constructor() {
    this.layers = [0, 1].map((outer) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const opts = { map: texture, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
      const lit = new THREE.MeshStandardMaterial({ ...opts, metalness: 0 }), unlit = new THREE.MeshBasicMaterial(opts);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), lit);
      mesh.receiveShadow = true;
      mesh.visible = false;
      return { outer: !!outer, canvas, ctx: canvas.getContext('2d'), texture, lit, unlit, mesh };
    });
  }

  get meshes() { return this.layers.map((l) => l.mesh); }

  /** faces: { open, closed } composed skin data. */
  setFaces(faces, scale) {
    if (faces === this.faces) return;
    this.faces = faces;
    for (const l of this.layers) {
      const open = headFront(faces.open, scale, l.outer);
      l.closed = headFront(faces.closed, scale, l.outer);
      l.moves = [0, 1].map((half) => lidMove(open, l.closed, half));
    }
  }

  /** ks: how far the lid on the viewer's left and right is, 0..1; only those in between are drawn. */
  draw(ks, model) {
    for (const l of this.layers) {
      const parts = ks.map((k, half) => (k > 0 && k < 1 && l.moves?.[half] ? { k, half, m: l.moves[half] } : null)).filter(Boolean);
      l.mesh.visible = parts.length > 0 && (!l.outer || model.showOuter);
      if (!l.mesh.visible) continue;
      l.mesh.material = model.shading === 'unlit' ? l.unlit : l.lit;
      l.lit.roughness = model.roughness;
      const flat = l.outer && model.outerStyle !== 'voxel';   // the vanilla hat layer is a slightly bigger box
      l.mesh.position.set(0, 4, l.outer ? 4.01 + (flat ? 0.5 : model.outerThickness) : 4.008);
      l.mesh.scale.setScalar(flat ? 9 / 8 : 1);
      const { ctx, closed } = l, u = SIZE / closed.n;
      ctx.clearRect(0, 0, SIZE, SIZE);
      for (const { k, m } of parts) {
        const up = m.slide ? m.travel * (1 - k) : 0, end = m.slide ? m.rows : m.rows * k;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, m.top * u, SIZE, end * u); ctx.clip();
        for (const x of m.cols) for (let y = m.top; y < m.top + m.rows; y++) {
          const i = (y * closed.n + x) * 4;
          if (closed.px[i + 3] < 128) continue;
          const y0 = Math.round((y - up) * u), y1 = Math.round((y + 1 - up) * u);
          ctx.fillStyle = `rgb(${closed.px[i]},${closed.px[i + 1]},${closed.px[i + 2]})`;
          ctx.fillRect(Math.round(x * u), y0, Math.round((x + 1) * u) - Math.round(x * u), y1 - y0);
        }
        ctx.restore();
      }
      l.texture.needsUpdate = true;
    }
  }

  hide() { for (const l of this.layers) l.mesh.visible = false; }
}
