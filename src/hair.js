// Hair that swings: the front half of the head's outer layer hangs from the top of the head in rows (the back half
// stays still, see addHairSkin in model.js). Each row is a springy copy of the head's rotation that trails the real
// one; the rows near the tips are looser than the ones at the roots, so a turn runs down the hair, and it sways a few
// times before it settles.
// The hair never goes into the head: it lies on three of its sides, and on each of them it can slide along the head
// and lift off it, but where it is pushed inwards the head stops it.
// It waves but never stretches: a strand is a chain of links one pixel long, so where it leans it also reaches less
// far down. The rows stay level (tilting them would pull the hair longer on one side).

export const HAIR_ROWS = 8;
export const HAIR_SIDES = 3;   // the head's front (+z), its side at +x and its side at -x
const LIMIT = 0.6;       // the furthest a row can trail (radians, at amount 2); it gets there gently
const TIPS = 1.3;        // > 1: the rows near the tips do more of the bending, so a hat or fringe stays put
const LEAN = 0.65;       // the furthest a link goes sideways, of its length
const SLIDE = 0.4;       // the furthest a turn of the head alone makes a link go sideways, of its length
const RADIUS = 4.5;      // how far the hair is from the middle of the head (pixels)
const STEP = 1 / 120;    // small steps keep the springs stable at a low frame rate
const mix = (a, b, t) => a + (b - a) * t;
const TOP = { x: 0, y: 0, z: 0 };

export class HairSwing {
  constructor() {
    this.t = null;
    this.rows = Array.from({ length: HAIR_ROWS }, () => ({ x: [0, 0, 0], v: [0, 0, 0] }));
    this.sides = Array.from({ length: HAIR_SIDES }, () => this.rows.map(() => ({ ...TOP })));
  }

  /**
   * target: the head's [pitch, yaw, roll], t: seconds, amount: how far it trails, softness: 0 (stiff) .. 1 (loose).
   * Returns, for each side of the head, how far the lower edge of each row is from where it hangs at rest (x, y, z in pixels).
   */
  update(target, t, amount, softness) {
    const dt = this.t === null ? 0 : t - this.t, rest = !(dt > 0 && dt < 0.25);   // first frame, or back after a pause
    const soft = Math.max(0, Math.min(1, softness)), damping = mix(0.5, 0.16, soft), lean = [0, 0, 0];
    let turned = 0;
    this.t = t;
    this.rows.forEach(({ x, v }, r) => {
      const w = mix(14, 5, soft) * mix(1.25, 0.8, r / (HAIR_ROWS - 1));   // how stiff this row is (rad/s)
      const share = 0.5 * amount * ((r + 1) / HAIR_ROWS) ** TIPS;
      for (let a = 0; a < 3; a++) {
        if (rest) { x[a] = target[a]; v[a] = 0; }
        else for (let left = dt; left > 1e-6; left -= STEP) {
          const s = Math.min(left, STEP);
          v[a] += (w * w * (target[a] - x[a]) - 2 * damping * w * v[a]) * s;
          x[a] += v[a] * s;
        }
        lean[a] = LIMIT * Math.tanh((x[a] - target[a]) / LIMIT) * share;
      }
      // This row's link, from the row above it: it leans with the head's nod and tilt...
      let sx = Math.sin(lean[2]), sz = -Math.sin(lean[0]);
      const side = Math.hypot(sx, sz), less = side > 1e-6 ? (LEAN * Math.tanh(side / LEAN)) / side : 1;
      sx *= less; sz *= less;
      // ...and slides around the head with its turn. The more it leans, the less it slides: that keeps it within its length.
      const slide = SLIDE * Math.tanh((RADIUS * (lean[1] - turned)) / SLIDE) * (1 - (side * less) / LEAN);
      turned = lean[1];
      this.hang(0, r, sx + slide, sz);
      this.hang(1, r, sx, sz - slide);
      this.hang(2, r, sx, sz + slide);
    });
    return this.sides;
  }

  /** Hangs a row from the one above it, moved by x and z, on one side of the head: along the head or off it, never into it. */
  hang(side, r, x, z) {
    const row = this.sides[side][r], above = r ? this.sides[side][r - 1] : TOP;
    row.x = above.x + x; row.z = above.z + z;
    if (side === 0) row.z = Math.max(0, row.z);
    else row.x = side === 1 ? Math.max(0, row.x) : Math.min(0, row.x);
    row.y = above.y + 1 - Math.sqrt(1 - (row.x - above.x) ** 2 - (row.z - above.z) ** 2);
  }
}
