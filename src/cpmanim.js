// Plays a CPM model's animations (cpmfile.js) on its parts (cpm.js), by CPM's own rules: lower priority first, additive ones
// add to what's there, the others replace it. No page or three.js code, so scripts/check-cpm.mjs can run it.
const DEG = Math.PI / 180;
const CHANNELS = ['pos', 'rotation', 'scale'];

/** Angles (radians) turned the short way from one to the next: 350° to 10° goes 20° on, not 340° back. */
function unwrap(v) {
  for (let i = 1; i < v.length; i++) v[i] += Math.round((v[i - 1] - v[i]) / (2 * Math.PI)) * 2 * Math.PI;
  return v;
}

/** f(step) for one value over the frames (step: 0 .. number of frames), or null when it's always `rest`. */
export function curve(values, type, angle, rest) {
  if (values.every((v) => Math.abs(v - rest) < 1e-6)) return null;
  const n = values.length;
  if (n === 1) return () => values[0];
  if (type === 'no_interpolate') return (s) => values[Math.floor(s) % n];
  const loop = !type.endsWith('single'), pad = loop ? 2 : 1;
  // The frames with a few more around them: the other end's when looping, the edge ones again when not.
  const ext = [];
  for (let i = -pad; i < n + pad + 1; i++) ext.push(values[loop ? (i + 2 * n) % n : Math.min(n - 1, Math.max(0, i))]);
  if (angle) unwrap(ext);
  const at = (s) => { const x = s + pad, i = Math.min(ext.length - 2, Math.floor(x)); return [i, x - i]; };
  if (!type.startsWith('poly')) {
    const ease = type.startsWith('trig') ? (f) => Math.sin(f * Math.PI / 2) : (f) => f;
    return (s) => { const [i, f] = at(loop ? s : s / n * (n - 1)); return ext[i] + ease(f) * (ext[i + 1] - ext[i]); };
  }
  // Natural cubic spline through every frame: m = the second derivative at each.
  const m = new Array(ext.length).fill(0), c = [...m], d = [...m];
  for (let i = 1; i < ext.length - 1; i++) {
    const w = 4 - c[i - 1];
    c[i] = 1 / w;
    d[i] = (6 * (ext[i + 1] - 2 * ext[i] + ext[i - 1]) - d[i - 1]) / w;
  }
  for (let i = ext.length - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (s) => {
    const [i, f] = at(s), g = 1 - f;
    return g * ext[i] + f * ext[i + 1] + ((g ** 3 - g) * m[i] + (f ** 3 - f) * m[i + 1]) / 6;
  };
}

/** An animation made ready for a model's parts. byId: part id -> { el, home } (home: a body part's place in Minecraft, else null). */
function compile(a, byId) {
  const ids = new Set(a.frames.flatMap((f) => [...f.keys()])), parts = [];
  for (const id of ids) {
    const node = byId.get(id);
    if (!node) continue;
    const { el } = node, own = { pos: el.pos.map((v, i) => v + (node.home?.[i] ?? 0)), rotation: el.rotation, scale: [1, 1, 1] };
    const rest = a.additive ? { pos: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } : own;
    const curves = CHANNELS.map((c) => [0, 1, 2].map((i) => {
      const k = c === 'rotation' ? DEG : 1;
      return curve(a.frames.map((f) => (f.get(id)?.[c][i] ?? rest[c][i]) * k), a.interpolator, c === 'rotation', a.additive || c === 'scale' ? rest[c][i] * k : NaN);
    }));
    const show = a.frames.map((f) => f.get(id)?.show ?? null);
    const color = (el.recolor || !el.texSize) && !el.root ? a.frames.map((f) => f.get(id)?.color ?? el.color) : null;
    const changes = !a.additive || curves.flat().some(Boolean) || show.some((s) => s !== null && s === el.hidden) || color?.some((v) => v !== el.color);
    if (changes) parts.push({ node, curves, show: el.root ? null : show, colors: color && [16, 8, 0].map((b) => curve(color.map((v) => (v >> b) & 255), a.interpolator, false, NaN)) });
  }
  return { ...a, parts };
}

/** Put an animation's moment (step: 0 .. number of frames) on the parts. */
function apply(a, step) {
  const frame = Math.min(a.frames.length - 1, Math.floor(step));
  for (const { node, curves, show, colors } of a.parts) {
    for (let i = 0; i < 3; i++) {
      const [p, r, s] = [curves[0][i], curves[1][i], curves[2][i]];
      if (a.additive) { if (p) node.pos[i] += p(step); if (r) node.rot[i] += r(step); } else { node.pos[i] = p(step) - (node.home?.[i] ?? 0); node.rot[i] = r(step); }
      if (s) { const v = s(step); if (v) node.scale[i] = a.additive ? node.scale[i] * v : v; }
    }
    // Body parts set outright, not added to: they leave the head tracking or arm pose they'd otherwise add to.
    if (!a.additive && node.home) node.set = true;
    if (show) node.show = show[frame] ?? (!node.el.hidden && node.show);
    if (colors) node.color = colors.reduce((n, c) => (n << 8) | Math.min(255, Math.max(0, Math.round(c(step)))), 0);
  }
}

/** A blink that plays by itself. (A gesture or layer called Blink is a button like any other.) */
const isBlink = (a) => a.type === 'idle' && /blink/i.test(a.name);
/** The frame of a blink animation with the eyes closed: where the most parts are swapped, else moved the furthest. */
function closedFrame(a) {
  let best = 0, most = -1;
  a.frames.forEach((f, i) => {
    let score = 0;
    for (const { node } of a.parts) {
      const c = f.get(node.el.id);
      if (c) score += (c.show === node.el.hidden ? 1000 : 0) + CHANNELS.reduce((n, k) => n + c[k].reduce((m, v) => m + Math.min(Math.abs(v - (k === 'scale' ? 1 : 0)), 360 - Math.abs(v)), 0), 0) / 1000;
    }
    if (score > most) { most = score; best = i; }
  });
  return best;
}

export class CpmAnimator {
  constructor(project, byId) {
    this.anims = project.animations.map((a) => compile(a, byId)).sort((a, b) => a.priority - b.priority);
    for (const a of this.anims) if (isBlink(a)) a.closed = closedFrame(a);
    this.once = null;   // { id, start }: a gesture that plays through one time
    this.t = 0;
  }

  /** What the panel lists, one entry per name: { id, name, type, loop, group, on (layers: on by default), value }. */
  get list() {
    const out = new Map();
    for (const a of this.anims) if (!a.hidden && ['pose', 'gesture', 'layer', 'value'].includes(a.type) && !out.has(a.id)) out.set(a.id, { id: a.id, name: a.name, type: a.type, loop: a.loop, group: a.group, value: a.layerDefault });
    const order = ['gesture', 'pose', 'layer', 'value'];
    return [...out.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  }
  get blinks() { return this.anims.some(isBlink); }

  play(id) { this.once = { id, start: this.t }; }

  /** pose: the tracked pose. s: settings.cpm. t: seconds. */
  update(pose, s, t) {
    const back = t < this.t - 0.5;   // a recording started again
    this.t = t;
    if (back) this.once = null;
    const ms = Math.max(0, t) * 1000, closed = !!(pose.blinkL && pose.blinkR);
    // A value 0..1 picks the moment (CPM: thousandths of the whole).
    const value = (a, v) => (Math.floor(Math.min(1, Math.max(0, v)) * 1000) / 1001) * a.frames.length;
    const talk = pose.mouthLevel ? Math.max(pose.talk || 0, pose.mouthLevel / 2) : 0;
    const turned = (pose.headYaw || 0) * (1 - (pose.follow || 0)) / DEG;
    for (const a of this.anims) {
      const loop = (ms % a.duration) / a.duration * a.frames.length;
      if (s.blink && a.closed !== undefined) { if (closed) apply(a, a.closed); continue; }
      const picked = s.layers?.[a.id];
      if (a.type === 'idle') { if (s.idle && (a.global || !s.pose)) apply(a, loop); }
      else if (a.type === 'speaking') { if (talk && !s.talk) apply(a, value(a, talk)); }
      else if (a.type === 'yaw') apply(a, value(a, 0.5 - turned / 180));   // to the model's right: up, like in the game
      else if (a.type === 'pitch') apply(a, value(a, 0.5 + (pose.headPitch || 0) / DEG / 180));
      else if (a.type === 'layer') { if (picked ?? !!a.layerDefault) apply(a, loop); }
      else if (a.type === 'value') apply(a, value(a, Number.isFinite(picked) ? picked : a.layerDefault));
      else if (a.id === this.once?.id) {
        const at = (t - this.once.start) * 1000;
        if (at < a.duration) apply(a, at / a.duration * a.frames.length);
      } else if (a.id === s.pose || a.id === s.gesture || (talk && a.id === s.talk)) apply(a, loop);
    }
  }
}
