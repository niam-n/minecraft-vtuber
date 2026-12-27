// Hair that swings: the front half of the head's outer layer hangs from the top of the head in rows (the back half
// stays still, see addHairSkin in model.js). Each row is a springy copy of the head's rotation that trails the real
// one; the rows near the tips are looser than the ones at the roots, so a turn runs down the hair, and it sways a few
// times before it settles.
// The hair waves but never stretches: a strand is a chain of links one pixel long, so where it leans it also
// reaches less far down. The rows stay level (tilting them would pull the hair longer on one side).

export const HAIR_ROWS = 8;
const LIMIT = 0.6;       // the furthest a row can trail (radians, at amount 2); it gets there gently
const TIPS = 1.3;        // > 1: the rows near the tips do more of the bending, so a hat or fringe stays put
const LEAN = 0.65;       // the furthest a link goes sideways, of its length
const TWIST = 0.09;      // the furthest a row turns from the one above it (radians)...
const RADIUS = 5.2;      // ...which moves strands this far from the middle sideways, on average (pixels)
const STEP = 1 / 120;    // small steps keep the springs stable at a low frame rate
const mix = (a, b, t) => a + (b - a) * t;

export class HairSwing {
  constructor() {
    this.t = null;
    this.rows = Array.from({ length: HAIR_ROWS }, () => ({ x: [0, 0, 0], v: [0, 0, 0] }));
    this.links = this.rows.map(() => ({ x: 0, y: -1, z: 0, turn: 0 }));
  }

  /**
   * target: the head's [pitch, yaw, roll], t: seconds, amount: how far it trails, softness: 0 (stiff) .. 1 (loose).
   * Returns where each row is from the one above it: moved by x, y, z (pixels) and turned (radians, around y).
   */
  update(target, t, amount, softness) {
    const dt = this.t === null ? 0 : t - this.t, rest = !(dt > 0 && dt < 0.25);   // first frame, or back after a pause
    const soft = Math.max(0, Math.min(1, softness)), damping = mix(0.5, 0.16, soft), lean = [0, 0, 0];
    let above = 0;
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
      const link = this.links[r];
      let sx = Math.sin(lean[2]), sz = -Math.sin(lean[0]);
      const side = Math.hypot(sx, sz), less = side > 1e-6 ? (LEAN * Math.tanh(side / LEAN)) / side : 1;
      sx *= less; sz *= less;
      // Leaning and turning at once would pull strands long on one side of the head: the more it leans, the less it turns.
      link.turn = TWIST * Math.tanh((lean[1] - above) / TWIST) * (1 - (side * less) / LEAN);
      above = lean[1];
      const round = RADIUS * link.turn;
      link.x = sx; link.z = sz;
      link.y = -Math.sqrt(1 - sx * sx - sz * sz - round * round);
    });
    return this.links;
  }
}
