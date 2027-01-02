// Body type: gives a skin Steve's (4px) or Alex's (3px) arms, whichever it was painted for.

/**
 * The skin with its arms repainted for the other width: painted / wanted: true = slim (3px), false = classic (4px).
 * Slim arms lose one of the two middle columns (the one nearer the body); classic arms repeat the middle one.
 */
export function fitArms(skin, painted, wanted) {
  if (painted === wanted) return skin;
  const { width, height, data: src } = skin.data, out = new Uint8ClampedArray(src), s = skin.scale;
  const from = painted ? 3 : 4, to = wanted ? 3 : 4, D = 4;
  // Which painted column each new column shows, from the character's right to left.
  const columns = (left) => (wanted ? (left ? [0, 2, 3] : [0, 1, 3]) : [0, 1, 1, 2]);
  const copy = (sx, dx, y, rows) => {   // one skin pixel wide
    for (let j = y * s; j < (y + rows) * s; j++) {
      const a = (j * width + sx * s) * 4;
      out.set(src.subarray(a, a + s * 4), (j * width + dx * s) * 4);
    }
  };
  for (const [u, v, left] of [[40, 16, false], [40, 32, false], [32, 48, true], [48, 48, true]]) {
    const cols = columns(left);
    cols.forEach((c, i) => {
      copy(u + D + c, u + D + i, v, 4 + 12);                                          // top, front
      copy(u + D + from + c, u + D + to + i, v, 4);                                   // bottom
      copy(u + 2 * D + from + (from - 1 - c), u + 2 * D + to + (to - 1 - i), v + 4, 12);   // back, seen from behind
    });
    for (let i = 0; i < D; i++) copy(u + D + from + i, u + D + to + i, v + 4, 12);    // the side facing the character's left
  }
  return { ...skin, data: { width, height, data: out }, slim: wanted };
}
