// Hand signs -> preset poses. The Gesture Recognizer names a sign for each hand it sees; a sign held
// steady for a moment turns its pose on, and the pose goes off a moment after the sign ends.
//
// Waving is found from the wrist swinging side to side with an open hand. The recognizer often
// calls a moving open hand 'None', so 'None' counts as open while the hand swings.

/** Recognizer sign -> pose id (poses.js). */
export const SIGN_POSES = { Thumb_Up: 'thumbsUp', Victory: 'peace', ILoveYou: 'heart' };
export const WAVE_POSE = 'wave';

const MIN_SCORE = 0.5;     // a weaker sign counts as no sign
const STEADY = 3;          // recognizer runs in a row before a new sign counts (about 0.4 s)
const RELEASE_S = 0.6;     // a pose stays on this long after its sign was last seen
const WAVE_WINDOW_S = 1.5;
const WAVE_SWING = 0.35;   // in hand sizes (wrist to the middle finger's knuckle)
const WAVE_TURNS = 2;

/** Direction changes in a list of x positions, each after a swing of at least `swing`. */
export function countTurns(xs, swing) {
  let turns = 0, dir = 0, hi = xs[0], lo = xs[0];
  for (const x of xs) {
    hi = Math.max(hi, x); lo = Math.min(lo, x);
    if (dir >= 0 && hi - x >= swing) { if (dir > 0) turns++; dir = -1; hi = lo = x; }
    else if (dir <= 0 && x - lo >= swing) { if (dir < 0) turns++; dir = 1; hi = lo = x; }
  }
  return turns;
}

export class SignWatcher {
  constructor() { this.reset(); }

  reset() {
    this.shown = null;      // pose id being shown
    this.cand = null; this.runs = 0;
    this.lastSeen = -Infinity;
    this.xs = [];           // recent wrist x / hand size of the hand that may be waving
    this.lastX = null;
  }

  /**
   * One recognizer run. hands: [{ sign, score, x, size }] (x: wrist, 0..1 of the picture's width;
   * size: hand size in the same units), or null when signs are off or the webcam stopped.
   * t: seconds. Returns the pose id to show now, or null.
   */
  update(hands, t) {
    if (!hands) { this.reset(); return null; }
    let want = null, best = 0;
    for (const h of hands) {
      const id = h.score >= MIN_SCORE ? SIGN_POSES[h.sign] : null;
      if (id && h.score > best) { want = id; best = h.score; }
    }
    if (this.waving(hands, t)) want = WAVE_POSE;
    if (want && want === this.cand) this.runs++;
    else { this.cand = want; this.runs = want ? 1 : 0; }
    if (want && (this.runs >= STEADY || want === this.shown)) { this.shown = want; this.lastSeen = t; }
    else if (this.shown && t - this.lastSeen > RELEASE_S) this.shown = null;
    return this.shown;
  }

  /** An open hand (or 'None') swinging side to side. Follows the hand nearest the last one. */
  waving(hands, t) {
    const open = hands.filter((h) => h.size > 0.01 && (h.sign === 'Open_Palm' || h.sign === 'None'));
    let h = open[0];
    if (this.lastX != null) for (const o of open) if (Math.abs(o.x - this.lastX) < Math.abs(h.x - this.lastX)) h = o;
    if (!h) { this.xs.length = 0; this.lastX = null; return false; }
    this.lastX = h.x;
    this.xs.push({ t, x: h.x / h.size });
    while (t - this.xs[0].t > WAVE_WINDOW_S) this.xs.shift();
    return countTurns(this.xs.map((p) => p.x), WAVE_SWING) >= WAVE_TURNS;
  }
}
