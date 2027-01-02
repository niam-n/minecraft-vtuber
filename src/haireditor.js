// Motion painter for hair and clothes: which outer-layer pixels keep still (red) and which swing (model.js stillTest).
import { t } from './i18n.js';
import { HEAD_SIDES, patchSize } from './faces.js';
import { outerSides, stillSlot, stillRes } from './model.js';

const SIZE = 272;   // the picture's longest side, on screen
const SIDE_LABELS = { front: t('Front'), back: t('Back'), left: t('Left'), right: t('Right'), top: t('Top'), bottom: t('Bottom') };

const PART_LABELS = { body: t('Jacket'), rightArm: t('Right sleeve'), leftArm: t('Left sleeve') };

export class HairEditor {
  constructor(app) {
    this.app = app;
    this.part = 'head';   // or one of PART_LABELS
    this.side = 'front';
    this.tool = 'still';
    this.open = false;
    this.hover = null;
    this.el = document.createElement('div');
    this.el.id = 'hair-editor';
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="fe-head"><b></b><span class="fe-sub">${t('paint the pixels that keep still')}</span><button class="fe-x" title="${t('Close')}">x</button></div>
      <div class="fe-row he-parts">${Object.entries(PART_LABELS).map(([k, v]) => `<button data-part="${k}">${v}</button>`).join('')}</div>
      <div class="fe-sides">${Object.keys(HEAD_SIDES).map((k) => `<button data-side="${k}">${SIDE_LABELS[k]}</button>`).join('')}</div>
      <p class="fe-help"></p>
      <div class="fe-canvas-wrap"><canvas></canvas></div>
      <div class="fe-tools">
        <button data-tool="still" title="${t('Keep still (left click)')}">${t('Keep still')}</button>
        <button data-tool="move" title="${t('Moves (right click)')}">${t('Moves')}</button>
      </div>
      <div class="fe-row">
        <button class="he-all" data-v="1">${t('All keep still')}</button>
        <button class="he-all" data-v="0">${t('All move')}</button>
      </div>
      <div class="fe-row he-parts">
        <button class="he-whole" data-v="1">${t('Whole piece keeps still')}</button>
        <button class="he-whole" data-v="0">${t('Whole piece moves')}</button>
      </div>
      <p class="fe-hint"></p>`;
    this.hints = { head: t('Only the outer layer is shown. Red pixels keep still when your head moves; the rest swing with hair motion. Glasses or a mask? Paint them red.'),
      clothes: t('Only the outer layer is shown. Red pixels keep still; the rest trail your body and arms with clothes motion.') };
    document.body.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.bind();
  }

  /** The skin as the model wears it: Body type can refit the arms. */
  get skin() { return this.part.endsWith('Arm') ? this.app.avatar.armSkin : this.app.skin; }
  /** The side being painted (model.js outerSides), plus: m, cells per skin pixel (2 on HD skins); n, cells per row. */
  get grid() {
    const f = outerSides(this.part, this.app.avatar.slim)[this.side], m = patchSize(this.app.skin) / 8;
    return { ...f, m, n: f.cols * m };
  }
  /** This side's cells of '0' / '1', `wide` skin pixels per row: slim arms show only the first three. */
  cells(side = this.side) {
    const { wide, rows } = outerSides(this.part, false)[side], { m } = this.grid, w = wide * m;
    const [slot, key] = stillSlot(this.app.settings.model, this.part, side), p = slot[key], from = stillRes(p, { wide, rows });
    return Array.from({ length: w * rows * m }, (_, i) =>
      (from && p[Math.floor(Math.floor(i / w) * from / m) * wide * from + Math.floor((i % w) * from / m)] === '1' ? '1' : '0'));
  }
  /** Whether cell (c, row) shows any outer-layer pixel (an empty cell can't be painted: it doesn't exist on the model). */
  shown(c, row) {
    const { data, scale: s } = this.skin, { x: ox, y: oy, m } = this.grid, k = s / m;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      if (data.data[((oy * s + row * k + y) * data.width + ox * s + c * k + x) * 4 + 3]) return true;
    }
    return false;
  }

  bind() {
    const q = (s) => this.el.querySelector(s);
    q('.fe-x').onclick = () => this.toggle(false);
    this.el.querySelectorAll('[data-side]').forEach((b) => (b.onclick = () => { this.side = b.dataset.side; this.refresh(); }));
    this.el.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => { this.tool = b.dataset.tool; this.refresh(); }));
    this.el.querySelectorAll('[data-part]').forEach((b) => (b.onclick = () => this.show(b.dataset.part)));
    const fill = (sides, v) => this.set(Object.fromEntries(sides.map((side) => [side, this.cells(side).fill(v)])));
    this.el.querySelectorAll('.he-all').forEach((b) => (b.onclick = () => fill([this.side], b.dataset.v)));
    this.el.querySelectorAll('.he-whole').forEach((b) => (b.onclick = () => fill(Object.keys(HEAD_SIDES), b.dataset.v)));

    /** The cell under the pointer as [column, row], or null. */
    const cellAt = (e) => {
      const r = this.canvas.getBoundingClientRect(), { n, rows, m } = this.grid;
      const c = Math.floor(((e.clientX - r.left) / r.width) * n), row = Math.floor(((e.clientY - r.top) / r.height) * rows * m);
      return c >= 0 && c < n && row >= 0 && row < rows * m ? [c, row] : null;
    };
    let mode = null;
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      const at = cellAt(e);
      if (!at) return;
      mode = e.button === 2 || this.tool === 'move' ? '0' : '1';
      this.canvas.setPointerCapture(e.pointerId);
      this.apply(at, mode);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const at = cellAt(e);
      if (String(at) !== String(this.hover)) { this.hover = at; this.draw(); }
      if (mode && at) this.apply(at, mode);
    });
    this.canvas.addEventListener('pointerup', () => { mode = null; });
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
  }

  apply([c, row], v) {
    const cells = this.cells(), { wide, m } = this.grid, i = row * wide * m + c;
    if (cells[i] === v || !this.shown(c, row)) return;
    cells[i] = v;
    this.set({ [this.side]: cells });
  }

  /** Saves the cells of these sides and rebuilds the model so it moves the new way. */
  set(sides) {
    for (const [side, cells] of Object.entries(sides)) {
      const [slot, key] = stillSlot(this.app.settings.model, this.part, side);
      if (cells.includes('1')) slot[key] = cells.join(''); else delete slot[key];
    }
    if (this.part === 'head') this.app.avatar.invalidateFaces(); else this.app.rebuildModel();
    this.app.save();
    this.draw();
  }

  /** Opens it on the hair ('head') or the clothes ('body'). */
  show(part) { this.part = part; this.toggle(true); }

  toggle(force) {
    this.open = force ?? !this.open;
    this.el.style.display = this.open ? 'block' : 'none';
    if (this.open) this.refresh();
  }

  refresh() {
    if (!this.open) return;
    const head = this.part === 'head';
    this.el.querySelector('.fe-head b').textContent = head ? t('Hair editor') : t('Clothes editor');
    this.el.querySelector('.fe-hint').textContent = head ? this.hints.head : this.hints.clothes;
    this.el.querySelectorAll('.he-parts').forEach((row) => { row.style.display = head ? 'none' : ''; });
    this.el.querySelectorAll('[data-part]').forEach((b) => b.classList.toggle('on', b.dataset.part === this.part));
    this.el.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('on', b.dataset.side === this.side));
    this.el.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === this.tool));
    const m = this.app.settings.model;
    const help = this.el.querySelector('.fe-help');
    help.textContent = head && !m.hair ? t('Hair motion is off, so nothing moves yet (Model → Hair motion).')
      : !head && !m.cloth ? t('Clothes motion is off, so nothing moves yet (Model → Clothes motion).')
      : !m.showOuter ? t('The outer layer is hidden (Model → Outer layer), so there is nothing to move.') : '';
    help.hidden = !help.textContent;
    this.draw();
  }

  draw() {
    if (!this.open) return;
    const { data, scale: s } = this.skin, { x: ox, y: oy, cols, rows, wide, m, n } = this.grid, w = cols * s, h = rows * s;
    // Only the outer layer: its empty pixels stay see-through (the checkerboard behind).
    const img = new ImageData(w, h);
    for (let y = 0; y < h; y++) {
      const k = ((oy * s + y) * data.width + ox * s) * 4;
      img.data.set(data.data.subarray(k, k + w * 4), y * w * 4);
    }
    const tmp = (this._tmp ||= document.createElement('canvas'));
    tmp.width = w; tmp.height = h;
    tmp.getContext('2d').putImageData(img, 0, 0);
    const ctx = this.ctx, C = Math.floor(SIZE / Math.max(cols, rows)) / m, W = n * C, H = rows * m * C;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W; this.canvas.height = H;
      this.canvas.style.width = `${W}px`; this.canvas.style.height = `${H}px`;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(tmp, 0, 0, W, H);
    const cells = this.cells();
    for (let row = 0; row < rows * m; row++) for (let c = 0; c < n; c++) {
      if (cells[row * wide * m + c] !== '1' || !this.shown(c, row)) continue;
      ctx.fillStyle = 'rgba(230,40,40,0.6)'; ctx.fillRect(c * C, row * C, C, C);
      ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2; ctx.strokeRect(c * C + 1, row * C + 1, C - 2, C - 2);
    }
    ctx.lineWidth = 1;
    const line = (i, x0, y0, x1, y1) => {
      ctx.strokeStyle = i % m ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    };
    for (let i = 1; i < n; i++) line(i, Math.round(i * C) + 0.5, 0, Math.round(i * C) + 0.5, H);
    for (let i = 1; i < rows * m; i++) line(i, 0, Math.round(i * C) + 0.5, W, Math.round(i * C) + 0.5);
    if (this.hover) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.strokeRect(this.hover[0] * C + 1, this.hover[1] * C + 1, C - 2, C - 2);
    }
  }
}
