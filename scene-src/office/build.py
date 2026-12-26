"""Builds the detective's office, the room the model can stand in: src/office.png (every surface, with the light already
painted on) and src/office-data.js (where the surfaces are). src/office.js shows them.

    python build.py [output folder]

Everything is made of boxes on a grid of skin pixels (a block is 16), one texture pixel per unit, as in the game. y is
up, the model stands at 0,0 and faces +z; the room is x -72..72, z -48..64. A box belongs to a group: the wall it stands
at (hidden while the camera is behind that wall) or the floor.
The light is worked out here, not in the app: it costs a visitor nothing and leaves the colours of the skins alone.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src')
X0, X1, Z0, Z1, TOP, WALL = -72, 72, -48, 64, 56, 3
GROUPS = ['floor', 'back', 'right', 'left', 'front']
FACES = {   # normal, to the right, up: as seen from outside the box
    'front': ((0, 0, 1), (1, 0, 0), (0, 1, 0)), 'back': ((0, 0, -1), (-1, 0, 0), (0, 1, 0)),
    'right': ((1, 0, 0), (0, 0, -1), (0, 1, 0)), 'left': ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
    'top': ((0, 1, 0), (1, 0, 0), (0, 0, -1)), 'bottom': ((0, -1, 0), (1, 0, 0), (0, 0, 1)),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
mix = lambda a, b, t: a + (b - a) * np.asarray(t, float)[..., None]


def noise(*k):
    """0..1, always the same for the same whole numbers."""
    h = np.zeros(np.broadcast(*k).shape, np.uint64) + np.uint64(1469598103)
    with np.errstate(over='ignore'):
        for v in k:
            h = (h ^ (np.asarray(v).astype(np.int64) + 4096).astype(np.uint64)) * np.uint64(1099511628211)
            h ^= h >> np.uint64(29)
    return (h % np.uint64(1009)).astype(float) / 1009


# ---- what surfaces look like: functions of c = the texture pixels of one face (i, j from its lower left corner, w, h,
# x, y, z in the room, face), giving their colours
def plain(color, grain=.07, edge=.14):
    """One colour, a little uneven, lighter along the top and darker along the bottom edge."""
    base = rgb(color)
    def paint(c):
        f = 1 + (noise(c.x, c.y, c.z) - .5) * 2 * grain
        if c.face not in ('top', 'bottom') and c.h > 2: f = f + edge * (c.j == c.h - 1) - edge * (c.j == 0)
        return base * f[:, None]
    return paint


def wood(color, along=None, grain=.16):
    base = rgb(color)
    def paint(c):
        a, b = (c.i, c.j) if (along or ('i' if c.w >= c.h else 'j')) == 'i' else (c.j, c.i)
        streak = noise(b, a // 7 + b * 3, len(color)) * .6 + noise(b, 5) * .4
        f = 1 + (streak - .5) * 2 * grain + (noise(c.x, c.y, c.z) - .5) * .06
        if c.h > 3 and c.w > 3: f = f + .1 * (c.j == c.h - 1) - .14 * (c.j == 0)
        return base * f[:, None]
    return paint


def panels(color, size, gap=2):
    """Wood with sunk panels, size wide."""
    base = wood(color)
    def paint(c):
        k, inside = c.i % size, (c.j >= gap) & (c.j < c.h - gap)
        f = 1 - .22 * (inside & ((k == gap) | ((c.j == c.h - gap - 1) & (k >= gap) & (k < size - gap))))
        f = f + .16 * (inside & ((k == size - gap - 1) | ((c.j == gap) & (k >= gap) & (k < size - gap))))
        return base(c) * f[:, None]
    return paint


def picture(img):
    """An image, one pixel each, on the side it is seen from; the other sides take its first pixel."""
    data = np.asarray(img.convert('RGB'), float)
    def paint(c):
        if data.shape[:2] != (c.h, c.w): return np.broadcast_to(data[0, 0], (len(c.i), 3)) * 1.
        return data[c.h - 1 - c.j, c.i]
    return paint


def draw(w, h, bg, fn):
    img = Image.new('RGB', (w, h), bg)
    fn(ImageDraw.Draw(img), img)
    return picture(img)


def art(rows, colors):
    rows = rows.split()
    img = Image.new('RGB', (len(rows[0]), len(rows)))
    for y, r in enumerate(rows):
        for x, k in enumerate(r): img.putpixel((x, y), tuple(int(v) for v in rgb(colors[k])))
    return picture(img)


def floor(c):
    """Oak planks, with a rug under the model. The rug is flat: the model's feet are at y 0."""
    row = c.z // 7
    at = c.x + (noise(row, 3) * 40).astype(int)
    tone = noise(row, at // 34, 1)
    out = rgb('#7b5636') * (1 + (tone - .5) * .34 + (noise(c.z, at // 6, 2) - .5) * .16 + (noise(c.x, c.z, 3) - .5) * .05)[:, None]
    out = np.where(((c.z % 7 == 0) | (at % 34 == 0))[:, None], out * .62, out)
    ax, az = np.abs(c.x + .5), np.abs(c.z - 2 + .5)
    red, dark, gold = rgb('#662a2b'), rgb('#46191d'), rgb('#a57c3a')
    weave = (1 + (noise(c.x, c.z, 9) - .5) * .12)[:, None]
    dx, dz = 42 - ax, 26 - az
    d = np.minimum(dx, dz)
    rug = np.where((d < 2)[:, None], dark, red)
    rug = np.where(((d >= 3) & (d < 4))[:, None], gold, rug)
    rug = np.where(((d >= 4) & (d < 8))[:, None], dark, rug)
    rug = np.where(((d >= 5) & (d < 7) & ((c.x + c.z) % 6 < 2))[:, None], gold, rug)
    rug = np.where(((d >= 8) & (d < 9))[:, None], gold, rug)
    diamond = ax * .62 + az
    rug = np.where((np.abs(diamond - 13) < .7)[:, None], gold, rug)
    rug = np.where((diamond < 12)[:, None], np.where((diamond < 9)[:, None], rug, dark), rug)
    fringe = (dx > -2) & (dx <= 0) & (dz > 0) & (c.z % 2 == 0)
    out = np.where(fringe[:, None], rgb('#cdb98d'), out)
    out = np.where((d > 0)[:, None], rug * weave, out)
    return out


def wallpaper(c):
    """Panelled wood below, green paper with stripes and small gold flowers above."""
    along = c.x if c.face in ('front', 'back') else c.z
    low = panels('#4b2f22', 16)(c._replace_h(20))
    stripe = (along // 8) % 2 == 0
    out = rgb('#6d8270') * (1 + .07 * stripe + (noise(along, c.y, 4) - .5) * .05)[:, None]
    u, v = along % 16 - 4, (c.y + (along // 16 % 2) * 6) % 12 - 5
    out = np.where(((np.abs(u) + np.abs(v)) <= 1)[:, None], rgb('#a59a63'), out)
    out = np.where(((u == 0) & ((v == -2) | (v == -3)))[:, None], rgb('#587060'), out)
    return np.where((c.y < 20)[:, None], low, out)


class Face:
    def __init__(self, box, face):
        self.box, self.face = box, face
        lo, hi = np.array(box['lo']), np.array(box['hi'])
        self.n, self.u, self.v = (np.array(a) for a in FACES[face])
        size = hi - lo
        self.w, self.h = int(size @ np.abs(self.u)), int(size @ np.abs(self.v))
        self.origin = np.where((self.u + self.v + self.n) > 0, lo, hi)   # lower left corner ...
        self.origin = np.where(self.n > 0, hi, np.where(self.n < 0, lo, self.origin))   # ... of this side
        self.crop(0, 0, self.w, self.h)

    def crop(self, i0, j0, i1, j1):
        self.i0, self.j0, self.cw, self.ch = i0, j0, i1 - i0, j1 - j0
        i, j = np.meshgrid(np.arange(i0, i1), np.arange(j0, j1))
        self.i, self.j = i.ravel(), j.ravel()
        self.at = self.origin + (self.i[:, None] + .5) * self.u + (self.j[:, None] + .5) * self.v   # middle of each pixel
        self.x, self.y, self.z = np.floor(self.at - self.n * .5).astype(int).T

    def _replace_h(self, h):   # as if the face were only h high
        k = object.__new__(Face)
        k.__dict__.update(self.__dict__, h=h)
        return k


boxes = []


def box(group, x0, y0, z0, x1, y1, z1, paint, glow=0, solid=True, faces=None):
    """paint: a colour, a function, or a dict of those by side ('' = the others). glow: how bright it is by itself."""
    assert x1 > x0 and y1 > y0 and z1 > z0, (x0, y0, z0, x1, y1, z1)
    boxes.append(dict(group=group, lo=(x0, y0, z0), hi=(x1, y1, z1), paint=paint, glow=glow, solid=solid, faces=faces))


def ball(group, x, y, z, r, paint):
    """A ball of blocks around the grid point x, y, z."""
    k = np.arange(-r, r) + .5
    for b in range(-r, r):
        for c in range(-r, r):
            run = k[k * k + (b + .5) ** 2 + (c + .5) ** 2 <= (r + .1) ** 2]
            if len(run): box(group, x + int(run[0] - .5), y + b, z + c, x + int(run[-1] + .5), y + b + 1, z + c + 1, paint)


WALNUT, OAK, DARK, GOLD, CREAM, RED = '#5a3825', '#8a5d38', '#2a211e', '#c8983c', '#e6d7b4', '#8a2c2c'
BOOKS = ['#7c2a2c', '#2f4660', '#3f5a43', '#6b4a2b', '#a37a34', '#4a2f4a', '#23282e', '#8c4a2c', '#c9b88f', '#355b5e']

# ================================================================ the room
box('floor', X0 - WALL, -4, Z0 - WALL, X1 + WALL, 0, Z1 + WALL, {'top': floor, '': plain('#3a2a20')})
WIN = (-32, 20, 0, 44)   # x0, y0, x1, y1
wall = {'': wallpaper, 'top': plain('#3b251b'), 'bottom': plain('#3b251b')}
box('back', X0 - WALL, 0, Z0 - WALL, WIN[0], TOP, Z0, wall, faces=('front', 'top', 'right'))
box('back', WIN[2], 0, Z0 - WALL, X1 + WALL, TOP, Z0, wall, faces=('front', 'top', 'left'))
box('back', WIN[0], 0, Z0 - WALL, WIN[2], WIN[1], Z0, wall, faces=('front', 'top'))
box('back', WIN[0], WIN[3], Z0 - WALL, WIN[2], TOP, Z0, wall, faces=('front', 'top', 'bottom'))
box('right', X1, 0, Z0, X1 + WALL, TOP, Z1, wall, faces=('left', 'top'))
box('left', X0 - WALL, 0, Z0, X0, TOP, Z1, wall, faces=('right', 'top'))
box('front', X0 - WALL, 0, Z1, X1 + WALL, TOP, Z1 + WALL, wall, faces=('back', 'top'))


def trim(group, along, a, b, gaps, y0, y1, out, paint):
    """A strip of wood along a wall from a to b, but not at the gaps."""
    for p, q in zip([a] + [g[1] for g in gaps], [g[0] for g in gaps] + [b]):
        if q <= p: continue
        if group == 'back': box(group, p, y0, Z0, q, y1, Z0 + out, paint)
        elif group == 'front': box(group, p, y0, Z1 - out, q, y1, Z1, paint)
        elif group == 'right': box(group, X1 - out, y0, p, X1, y1, q, paint)
        else: box(group, X0, y0, p, X0 + out, y1, q, paint)


SHELF, DOOR, HEARTH, CLOCK = (42, 70), (-13, 13), (-18, 18), (-42, -32)
for group, a, b, gaps in [('back', X0, X1, [SHELF]), ('front', X0, X1, [DOOR]),
                          ('left', Z0 + 2, Z1 - 2, [CLOCK, HEARTH]), ('right', Z0 + 2, Z1 - 2, [])]:
    trim(group, 'x', a, b, gaps, 0, 3, 1, wood('#3b251b', 'i'))
    rail = gaps + [(WIN[0] - 6, WIN[2] + 6)] if group == 'back' else gaps
    trim(group, 'x', a, b, sorted(rail), 19, 21, 1, wood('#6b452d', 'i'))
    trim(group, 'x', a, b, [], TOP - 3, TOP, 2, wood('#4b2f22', 'i'))

# ================================================================ back wall: the window, the desk, the books
def night(d, img):
    w, h = img.size
    for y in range(h): d.line([(0, y), (w, y)], fill=tuple(int(v) for v in mix(rgb('#1b2a4a'), rgb('#5a6f96'), y / h)))
    for x, y in [(3, 3), (9, 7), (14, 2), (19, 9), (27, 12), (6, 12), (29, 3)]: d.point((x, y), fill='#c9d6ee')
    d.ellipse([20, 3, 26, 9], fill='#f3ecd0'); d.point([(22, 5), (24, 7)], fill='#d9cfa8')
    for x, t, c in [(0, 14, '#1a2238'), (5, 11, '#141b2e'), (10, 16, '#1c2540'), (15, 12, '#121829'), (17, 9, '#121829'), (21, 15, '#1a2238'), (26, 12, '#141b2e')]:
        d.rectangle([x, t, x + 5, h], fill=c)
        for wy in range(t + 2, h, 3):
            for wx in range(x + 1, x + 5, 2):
                if (wx * 7 + wy * 13) % 5 < 2: d.point((wx, wy), fill='#f0c465')

x0, y0, x1, y1 = WIN
box('back', x0, y0, Z0 - WALL, x1, y1, Z0 - WALL + 1, {'front': draw(x1 - x0, y1 - y0, '#1b2a4a', night)}, glow=1, solid=False, faces=('front',))
frame = wood('#6b452d')
box('back', (x0 + x1) // 2 - 1, y0, Z0 - 2, (x0 + x1) // 2 + 1, y1, Z0 - 1, frame)
box('back', x0, y0 + 9, Z0 - 2, (x0 + x1) // 2 - 1, y0 + 10, Z0 - 1, frame)
box('back', (x0 + x1) // 2 + 1, y0 + 9, Z0 - 2, x1, y0 + 10, Z0 - 1, frame)
box('back', x0 - 2, y0 - 2, Z0, x1 + 2, y0, Z0 + 3, frame)                                       # sill
for k, y in enumerate(range(y1 - 2, y0 + 11, -2)):                                                # blinds, half down
    box('back', x0, y, Z0, x1, y + 1, Z0 + 2, plain('#d8c9a2' if k % 2 else '#cdbc92', .03, 0))
box('back', x0 - 2, y1, Z0, x1 + 2, y1 + 3, Z0 + 3, frame)


def curtain(c):
    along = c.x if c.face in ('front', 'back') else c.z
    out = rgb('#762829') * np.array([.72, .95, 1.16, 1.0, .82])[along % 5][:, None] * (1 + (noise(c.x, c.y) - .5) * .06)[:, None]
    return np.where((c.y < 11)[:, None], rgb(GOLD), out)


for a in (x0 - 8, x1 + 2): box('back', a, 10, Z0 + 1, a + 6, y1 + 5, Z0 + 3, curtain)
box('back', x0 - 10, y1 + 5, Z0 + 1, x1 + 10, y1 + 6, Z0 + 2, GOLD)

# The desk
DX, DZ, DH = (-38, 2), (-37, -20), 15
box('back', DX[0] - 1, DH - 2, DZ[0] - 1, DX[1] + 1, DH, DZ[1] + 1, wood('#6d4229', 'i'))


def drawers(c):
    out = panels(WALNUT, 13, 1)(c)
    if c.face == 'front':
        out = np.where((c.j % 4 == 0)[:, None], out * .6, out)
        out = np.where(((np.abs(c.i - c.w // 2) <= 1) & (c.j % 4 == 2))[:, None], rgb(GOLD), out)
    return out


for a, b in ((DX[0], DX[0] + 13), (DX[1] - 13, DX[1])): box('back', a, 0, DZ[0], b, DH - 2, DZ[1], {'front': drawers, '': panels(WALNUT, 17, 2)})
box('back', DX[0] + 13, 3, DZ[1] - 2, DX[1] - 13, DH - 2, DZ[1] - 1, panels(WALNUT, 14, 2))
# On it: a banker's lamp, a typewriter, a case file with a magnifying glass, a telephone, books and a cup
T = DH
box('back', -11, T, -32, -5, T + 1, -27, GOLD)
box('back', -9, T + 1, -30, -8, T + 8, -29, GOLD)
box('back', -14, T + 8, -32, -3, T + 11, -27, {'bottom': plain('#fff2c4', .02), '': plain('#3f8f62', .05, .2)}, glow=.95)
box('back', -13, T + 11, -31, -4, T + 12, -28, plain('#56a878', .04), glow=.9)
box('back', -29, T, -31, -19, T + 3, -23, plain('#26262b'))


def keys(c):
    on = (c.i % 2 == 1) & (c.j % 2 == 1) & (c.i < c.w - 1)
    return np.where(on[:, None], rgb('#e2d6b8'), plain('#1d1d21')(c))


box('back', -28, T + 3, -26, -20, T + 4, -23, {'top': keys, '': plain('#1d1d21')})
box('back', -29, T + 3, -31, -19, T + 6, -27, {'front': draw(10, 3, '#2d2d33', lambda d, i: d.line([(3, 1), (6, 1)], fill='#c8983c')), '': plain('#2d2d33')})
box('back', -30, T + 6, -30, -18, T + 7, -28, plain('#3c3c44'))
box('back', -27, T + 7, -30, -21, T + 12, -29, {'front': draw(6, 5, '#f1e8d2', lambda d, i: [d.line([(1, y), (4 - y % 2, y)], fill='#8d8575') for y in (1, 3)]), '': plain('#e6dcc4')})
box('back', -17, T, -26, -8, T + 1, -20, {'top': draw(9, 6, '#d9b978', lambda d, i: (d.rectangle([1, 1, 7, 4], fill='#f1e8d2'), d.line([(2, 2), (5, 2)], fill='#8d8575'), d.rectangle([5, 3, 6, 4], fill='#b03a35'))), '': plain('#c9a868')})
box('back', -4, T, -26, 0, T + 1, -22, {'top': art('gggg gLlg glwg gggg', {'g': GOLD, 'L': '#cfe6ee', 'l': '#9cc3d3', 'w': '#ffffff'}), '': plain(GOLD)})
box('back', -5, T, -21, -4, T + 1, -20, '#3a221a'); box('back', -4, T, -22, -3, T + 1, -21, '#3a221a')
box('back', -36, T, -25, -31, T + 1, -21, plain('#1f1f24')); box('back', -34, T + 1, -24, -33, T + 7, -23, plain(GOLD))
box('back', -35, T + 7, -24, -32, T + 9, -22, plain('#1f1f24')); box('back', -36, T + 3, -24, -35, T + 7, -23, plain('#1f1f24'))
for k, w in enumerate((9, 8, 8)): box('back', -38, T + 2 * k, -36, -38 + w, T + 2 * k + 2, -30, plain(BOOKS[k], .06, .2))
box('back', -16, T, -31, -13, T + 3, -28, {'top': art('ccc cbc ccc', {'c': CREAM, 'b': '#3a2015'}), '': plain(CREAM)})
# The chair behind it
box('back', -24, 7, Z0 + 5, -10, 10, -39, plain('#5e2322')); box('back', -18, 0, -43, -16, 7, -41, plain('#2a2a2e'))


def leather(c):
    button = (c.i % 4 == 2) & (c.j % 5 == 3)
    out = plain('#74292a', .05, .2)(c)
    return np.where(button[:, None], rgb(GOLD) * .8, out * (1 - .1 * (((c.i + c.j) % 4) == 0))[:, None])


box('back', -24, 10, Z0 + 4, -10, 31, Z0 + 7, leather)

# The bookcase
a, b, depth, high = SHELF[0], SHELF[1], 10, 46
box('back', a, 0, Z0, a + 2, high, Z0 + depth, wood(WALNUT, 'j')); box('back', b - 2, 0, Z0, b, high, Z0 + depth, wood(WALNUT, 'j'))
box('back', a + 2, 0, Z0, b - 2, high, Z0 + 1, wood('#39231a', 'j'))
levels = [0, 12, 23, 34, high - 2]
for y in levels: box('back', a + 2, y, Z0 + 1, b - 2, y + 2, Z0 + depth, wood('#6b452d', 'i'))
box('back', a - 1, high, Z0, b + 1, high + 2, Z0 + depth + 1, wood('#6b452d', 'i'))


def spine(color, band):
    base = plain(color, .05, .1)
    def paint(c):
        out = base(c)
        if c.face != 'front': return out
        return np.where(((c.j == c.h - 3) | ((c.j == 2) & band))[:, None], rgb('#d2a748'), out)
    return paint


rng = np.random.default_rng(221)
GAPS = {0: (56, 62), 1: (46, 53), 2: (59, 66), 3: (49, 55)}   # room for something else than books
for s, y in enumerate(levels[:-1]):
    x, space = a + 2, levels[s + 1] - y - 2
    while x < b - 2:
        if GAPS[s][0] <= x < GAPS[s][1]: x = GAPS[s][1]; continue
        w = min(int(rng.choice([1, 2, 2, 3])), (GAPS[s][0] if x < GAPS[s][0] else b - 2) - x)
        tall = space - int(rng.choice([1, 1, 2, 3]))
        box('back', x, y + 2, Z0 + 1, x + w, y + 2 + tall, Z0 + depth - 1 - int(rng.integers(1, 3)), spine(str(rng.choice(BOOKS)), bool(rng.integers(2))))
        x += w
y = levels[0] + 2; box('back', 57, y, Z0 + 3, 62, y + 6, Z0 + 8, {'front': art('kkkkk kgggk kgkgk kgggk kkkkk kkkkk', {'k': '#3d4a45', 'g': GOLD}), '': plain('#3d4a45')})     # a strongbox
y = levels[1] + 2                                                                                                             # a skull
box('back', 47, y + 2, Z0 + 3, 52, y + 6, Z0 + 8, {'front': art('wwwww wwwww wkwkw wwkww', {'w': '#e4dcc6', 'k': '#3a322a'}), '': plain('#e4dcc6')})
box('back', 48, y, Z0 + 4, 51, y + 2, Z0 + 8, {'front': art('kwk www', {'w': '#d8cfb6', 'k': '#6d6455'}), '': plain('#d8cfb6')})
y = levels[2] + 2                                                                                                             # a black cat
box('back', 60, y, Z0 + 3, 65, y + 4, Z0 + 7, plain('#1d1d22')); box('back', 60, y + 4, Z0 + 4, 65, y + 7, Z0 + 8, {'front': art('kkkkk kgkgk kkpkk', {'k': '#1d1d22', 'g': '#f2c33c', 'p': '#de786c'}), '': plain('#1d1d22')})
box('back', 60, y + 7, Z0 + 5, 61, y + 8, Z0 + 7, '#1d1d22'); box('back', 64, y + 7, Z0 + 5, 65, y + 8, Z0 + 7, '#1d1d22')
y = levels[3] + 2; box('back', 50, y, Z0 + 4, 54, y + 1, Z0 + 8, GOLD); box('back', 51, y + 1, Z0 + 5, 53, y + 6, Z0 + 7, plain('#b9d6dc', .03, .3)); box('back', 50, y + 6, Z0 + 4, 54, y + 7, Z0 + 8, GOLD)   # an hourglass


def framed(group, u, y, w, h, paint, wallz, border=GOLD):
    """A picture in a frame on a wall; u: where it starts along the wall, from the left as one sees it."""
    if group == 'back': box(group, u - 1, y - 1, Z0, u + w + 1, y + h + 1, Z0 + 1, border); box(group, u, y, Z0 + 1, u + w, y + h, Z0 + 2, {'front': paint, '': plain(border)}, faces=('front', 'top', 'left', 'right', 'bottom'))
    if group == 'right': box(group, X1 - 1, y - 1, u - 1, X1, y + h + 1, u + w + 1, border); box(group, X1 - 2, y, u, X1 - 1, y + h, u + w, {'left': paint, '': plain(border)})
    if group == 'left': box(group, X0, y - 1, u - 1, X0 + 1, y + h + 1, u + w + 1, border); box(group, X0 + 1, y, u, X0 + 2, y + h, u + w, {'right': paint, '': plain(border)})
    if group == 'front': box(group, u - 1, y - 1, Z1 - 1, u + w + 1, y + h + 1, Z1, border); box(group, u, y, Z1 - 2, u + w, y + h, Z1 - 1, {'back': paint, '': plain(border)})


framed('back', 16, 32, 16, 11, draw(16, 11, '#efe4c8', lambda d, i: (d.rectangle([0, 0, 15, 10], outline='#b99b5e'), d.line([(4, 2), (11, 2)], fill='#5c4a33'), d.line([(3, 4), (12, 4)], fill='#a59675'), d.line([(3, 6), (9, 6)], fill='#a59675'), d.rectangle([11, 7, 12, 8], fill='#b03a35'))), 0, '#3b251b')

# ================================================================ right wall: the case board, the cabinet, the cat's corner
def case_board(d, img):
    w, h = img.size
    for x in range(w):
        for y in range(h): d.point((x, y), fill=tuple(int(v) for v in rgb('#a97a4a') * (.9 + .2 * noise(np.array(x), np.array(y), 8))))
    photos = [(3, 2, '#5b6b78'), (14, 3, '#7a5a4a'), (25, 2, '#4d5d50'), (7, 12, '#6a5a78'), (20, 12, '#5a4a42')]
    for x, y, c in photos:
        d.rectangle([x, y, x + 5, y + 6], fill='#efe7d3'); d.rectangle([x + 1, y + 1, x + 4, y + 4], fill=c)
        d.rectangle([x + 2, y + 2, x + 3, y + 4], fill='#22242a'); d.point((x + 2, y + 2), fill='#e2b48f'); d.point((x + 3, y + 2), fill='#e2b48f')
    d.rectangle([14, 13, 17, 16], fill='#e8cf6a'); d.line([(15, 14), (16, 14)], fill='#8a7430')
    d.rectangle([29, 13, 33, 18], fill='#dcd2b4'); d.line([(30, 15), (32, 16)], fill='#5b7f8c'); d.line([(30, 17), (32, 14)], fill='#a35045')
    pins = [(5, 2), (16, 3), (27, 2), (22, 12), (9, 12), (31, 13)]
    for p, q in [(0, 1), (1, 2), (1, 3), (0, 4), (4, 3), (3, 5), (2, 5)]: d.line([pins[p], pins[q]], fill='#d23b35')
    for p in pins: d.point(p, fill='#ffd9d2')


framed('right', -32, 23, 36, 21, draw(36, 21, '#a97a4a', case_board), 0, '#4b2f22')


def cabinet(c):
    out = plain('#48564f', .04, .1)(c)
    if c.face != 'left': return out
    k = c.j % 8
    out = np.where(((k == 0) | (c.i == 0) | (c.i == c.w - 1))[:, None], out * .68, out)
    out = np.where(((k == 5) & (np.abs(c.i - c.w // 2) <= 2))[:, None], rgb(CREAM), out)
    return np.where(((k == 3) & (np.abs(c.i - c.w // 2) <= 1))[:, None], rgb(GOLD), out)


box('right', 57, 0, -34, 71, 16, -20, cabinet)
box('right', 59, 16, -32, 68, 17, -23, plain('#2b2a2e')); box('right', 61, 17, -30, 66, 18, -25, plain('#a83d38')); box('right', 61, 18, -30, 66, 22, -25, plain('#2b2a2e', .05, .2))   # a hat with a red band
# A plant
box('right', 60, 0, -16, 68, 1, -8, plain('#7a4632')); box('right', 60, 1, -16, 68, 7, -8, plain('#a35b3f')); box('right', 61, 7, -15, 67, 8, -9, plain('#3b2a20'))


def leaves(c):
    k = noise(c.x // 2, c.y // 2, c.z // 2, 6) * .6 + noise(c.x, c.y, c.z) * .4
    return mix(rgb('#2f5a3a'), rgb('#6fa05a'), k) * (1 - .3 * ((c.x + c.y * 2 + c.z) % 7 == 0))[:, None]


box('right', 63, 8, -13, 65, 13, -11, wood('#6b452d', 'j'))
box('right', 60, 13, -16, 68, 18, -8, leaves); box('right', 58, 15, -14, 60, 19, -10, leaves); box('right', 62, 18, -14, 67, 23, -9, leaves); box('right', 61, 14, -18, 66, 17, -16, leaves); box('right', 62, 15, -8, 66, 20, -6, leaves)


def cushion(c):
    out = plain('#b1443f', .06, .14)(c)
    if c.face != 'top': return np.where((c.j == c.h - 1)[:, None], rgb(GOLD), out)
    r = np.hypot(c.i - (c.w - 1) / 2, c.j - (c.h - 1) / 2)
    out = np.where((r < 4.2)[:, None], rgb('#d4655c') * (1 + (noise(c.x, c.z) - .5) * .08)[:, None], out)
    paw = (((np.abs(c.i - 7) <= 1) & (np.abs(c.j - 5) <= 1)) | ((c.j == 7) & np.isin(c.i, (5, 7, 9))) | ((c.j == 8) & (c.i == 7)))
    return np.where(paw[:, None], rgb(CREAM), out)


box('right', 42, 0, -30, 57, 3, -17, cushion)                                                   # the cat's cushion, bowl and wool
box('right', 45, 0, -13, 50, 2, -8, {'top': art('ggggg gsssg gsfsg gsssg ggggg', {'g': GOLD, 's': '#8a5a34', 'f': '#c98a4c'}), '': plain(GOLD)})
ball('right', 55, 2, -10, 2, lambda c: rgb('#c9504a') * (1 - .26 * ((c.x + c.y + c.z) % 3 == 0))[:, None])
# Further along: a table with a globe, and a map
box('right', 58, 10, 16, 71, 12, 34, wood('#6d4229')); [box('right', x, 0, z, x + 2, 10, z + 2, wood(WALNUT, 'j')) for x in (59, 69) for z in (17, 31)]
box('right', 62, 12, 23, 67, 13, 28, GOLD); box('right', 64, 13, 25, 65, 14, 26, GOLD)
ball('right', 64, 18, 25, 4, lambda c: np.where((noise(c.x // 3, c.y // 2, c.z // 3, 12) > .56)[:, None], rgb('#8fa35c'), rgb('#4f86a0')) * (1 + (noise(c.x, c.y, c.z) - .5) * .1)[:, None])


def city_map(d, img):
    w, h = img.size
    for x in range(5, w, 6): d.line([(x, 0), (x + 2, h)], fill='#c7b78f')
    for y in range(4, h, 5): d.line([(0, y), (w, y - 1)], fill='#c7b78f')
    d.line([(0, 14), (8, 11), (15, 13), (24, 7), (w, 9)], fill='#7fa9b8', width=2)
    d.line([(20, 15), (24, 19)], fill='#b03a35'); d.line([(24, 15), (20, 19)], fill='#b03a35'); d.point([(8, 5), (14, 8), (17, 12)], fill='#b03a35')


framed('right', 12, 24, 30, 21, draw(30, 21, '#e2d5af', city_map), 0, '#6b452d')

# ================================================================ left wall: the fireplace, a clock, an armchair
a, b = HEARTH


def brick(c):
    along = c.z if c.face in ('left', 'right') else c.x
    row = c.y // 3
    k = along + (row % 2) * 3
    out = rgb('#8a4a38') * (1 + (noise(k // 6, row, 5) - .5) * .4 + (noise(c.x, c.y, c.z) - .5) * .08)[:, None]
    return np.where(((c.y % 3 == 0) | (k % 6 == 0))[:, None], rgb('#54403a'), out)


box('left', X0, 0, a, X0 + 8, 24, a + 8, brick); box('left', X0, 0, b - 8, X0 + 8, 24, b, brick); box('left', X0, 17, a + 8, X0 + 8, 24, b - 8, brick)
box('left', X0, 0, a + 8, X0 + 1, 17, b - 8, plain('#1d1715', .2)); box('left', X0 + 1, 0, a + 8, X0 + 8, 1, b - 8, plain('#2a2220', .2))
box('left', X0 + 8, 0, a - 1, X0 + 14, 1, b + 1, plain('#4d4a48', .12))
box('left', X0, 24, a - 2, X0 + 10, 27, b + 2, wood('#6d4229'))
for z, y in ((-7, 1), (-2, 1), (3, 1), (-4, 3), (1, 3)): box('left', X0 + 3, y, z, X0 + 6, y + 2, z + 4, wood('#5a3a26'))
for z, h, col in ((-6, 5, '#f08a2c'), (-4, 8, '#f6b13c'), (-1, 10, '#ffd866'), (2, 7, '#f6a035'), (5, 4, '#e8742a')): box('left', X0 + 2, 1, z, X0 + 3, 1 + h, z + 2, plain(col, .1, 0), glow=1, solid=False)
box('left', X0 + 3, 27, -14, X0 + 6, 32, -11, {'': plain(CREAM)}); box('left', X0 + 4, 32, -13, X0 + 5, 34, -12, plain('#ffd866'), glow=1)
box('left', X0 + 3, 27, 9, X0 + 7, 30, 13, plain('#3f5a43')); box('left', X0 + 4, 30, 10, X0 + 6, 34, 12, leaves)


PORTRAIT = """
bbbbbbbbbbbbbbbbbbbbbb bbbbbbbmmmmmmmmbbbbbbb bbbbbmmmmmmmmmmmmbbbbb bbbbmmmmmmmmmmmmmmbbbb bbbmmmkmmmmmmkmmmmmbbb
bbbmmmkkmmmmkkmmmmmbbb bbbmmmkkkkkkkkmmmmmbbb bbbmmmkkkkkkkkmmmmmbbb bbbmmmkgkkkkgkmmmmmbbb bbbmmmkkkkkkkkmmmmmbbb
bbbmmmmkkkkkkmmmmmmbbb bbbbmmmrrkrrmmmmkmbbbb bbbbmmmkrrrkmmmmkkbbbb bbbbbmkkkkkkkmmmkkbbbb bbbbbbkkkkkkkkbbkkbbbb
bbbbbbkkkkkkkkkkkbbbbb wwwwwwkkkkkkkkkkwwwwww wwwwwwwwwwwwwwwwwwwwww"""   # a black cat before a full moon


framed('left', -11, 31, 22, 18, art(PORTRAIT, {'b': '#2f4260', 'm': '#e9ddb0', 'k': '#17171c', 'g': '#f2c33c', 'r': '#c9504a', 'w': '#4a2f25'}), 0)
a, b = CLOCK
box('left', X0, 0, a, X0 + 9, 6, b, panels(WALNUT, 10, 1)); box('left', X0, 6, a + 1, X0 + 8, 30, b - 1, {'right': art('wwwwwwww wkkkkkkw ' + 'wkkkkkkw ' * 12 + 'wkkggkkw wkkggkkw wkggggkw wkggggkw wkkggkkw ' + 'wkkkkkkw ' * 4 + 'wwwwwwww', {'w': WALNUT, 'k': '#241a17', 'g': GOLD}), '': wood(WALNUT, 'j')})
box('left', X0, 30, a, X0 + 9, 42, b, {'right': art('wwwwwwwwww wwggggggww wgccccccgw gcccckcccg gcccckcccg gcccckcccg gcccckkkcg gccccccccg gccccccccg wgccccccgw wwggggggww wwwwwwwwww', {'w': WALNUT, 'g': GOLD, 'c': '#efe4c8', 'k': '#2a211e'}), '': wood(WALNUT, 'j')})
box('left', X0, 42, a + 2, X0 + 7, 44, b - 2, wood('#6b452d'))
box('left', -62, 2, 28, -44, 9, 46, plain('#3f5a4c')); box('left', -62, 9, 42, -44, 24, 46, plain('#466553', .05, .2)); box('left', -62, 9, 28, -58, 14, 42, plain('#466553')); box('left', -48, 9, 28, -44, 14, 42, plain('#466553'))
[box('left', x, 0, z, x + 2, 2, z + 2, '#3b251b') for x in (-62, -46) for z in (28, 44)]
box('left', -57, 9, 38, -49, 15, 42, plain('#b1443f', .06, .2))

# ================================================================ front wall: the door, a coat stand, a bookcase
a, b = DOOR
FONT = {'O': '### #.# #.# #.# ###', 'P': '### #.# ### #.. #..', 'E': '### #.. ##. #.. ###'}


def glass(d, img):
    for x in range(16):
        for y in range(18): d.point((x, y), fill=tuple(int(v) for v in rgb('#c9d2bd') * (.93 + .1 * noise(np.array(x), np.array(y), 2))))
    for k, ch in enumerate('OPE'):
        for y, r in enumerate(FONT[ch].split()):
            for x, p in enumerate(r):
                if p == '#': d.point((3 + k * 4 - (k > 5) + x, 3 + y), fill='#6b4a1f')
    d.line([(3, 10), (12, 10)], fill='#6b4a1f')
    d.rectangle([7, 13, 9, 15], fill='#22242a'); d.point([(6, 12), (8, 11), (10, 12)], fill='#22242a')


box('front', a, 0, Z1 - 2, a + 3, 44, Z1, wood('#6b452d', 'j')); box('front', b - 3, 0, Z1 - 2, b, 44, Z1, wood('#6b452d', 'j')); box('front', a + 3, 41, Z1 - 2, b - 3, 44, Z1, wood('#6b452d', 'i'))
box('front', a + 3, 0, Z1 - 1, b - 3, 19, Z1, panels(WALNUT, 20, 3)); box('front', a + 3, 39, Z1 - 1, b - 3, 41, Z1, wood(WALNUT))
box('front', a + 3, 19, Z1 - 1, a + 5, 39, Z1, wood(WALNUT, 'j')); box('front', b - 5, 19, Z1 - 1, b - 3, 39, Z1, wood(WALNUT, 'j')); box('front', a + 5, 19, Z1 - 1, b - 5, 21, Z1, wood(WALNUT))
box('front', a + 5, 21, Z1 - 1, b - 5, 39, Z1, {'back': draw(16, 18, '#c9d2bd', glass), '': plain('#c9d2bd')}, glow=.8)
box('front', a + 5, 17, Z1 - 3, a + 7, 19, Z1 - 1, GOLD)
box('front', 28, 0, 54, 36, 1, 62, wood(WALNUT)); box('front', 31, 1, 57, 33, 42, 59, wood(WALNUT, 'j')); box('front', 27, 39, 57, 31, 40, 58, GOLD); box('front', 33, 39, 57, 37, 40, 58, GOLD)
box('front', 26, 16, 55, 31, 39, 57, lambda c: plain('#d8c196', .05, .1)(c) * (1 - .16 * (c.i % 3 == 0))[:, None])
box('front', 34, 26, 55, 37, 39, 57, plain('#a83d38'))
framed('front', -52, 26, 24, 16, draw(24, 16, '#d9cba6', lambda d, i: (d.rectangle([2, 2, 9, 13], fill='#efe7d3'), d.rectangle([3, 3, 8, 8], fill='#5b6b78'), d.rectangle([5, 5, 6, 8], fill='#22242a'), d.line([(3, 11), (8, 11)], fill='#8d8575'), d.line([(12, 3), (21, 3)], fill='#5c4a33'), [d.line([(12, y), (20 - y % 3, y)], fill='#a59675') for y in (6, 8, 10, 12)])), 0, '#3b251b')
box('front', -56, 0, 53, -26, 14, 63, panels(WALNUT, 15, 2)); box('front', -57, 14, 52, -25, 16, 63, wood('#6d4229', 'i'))
for k, x in enumerate(range(-54, -40, 3)): box('front', x, 16, 55, x + 2 + k % 2, 24 - k % 3, 61, plain(BOOKS[k]))
box('front', -36, 16, 55, -30, 18, 61, plain('#4a2f25')); box('front', -35, 18, 56, -31, 20, 60, plain(GOLD, .05, .2))

# ================================================================ the light
PAD = np.array([X0 - 8, -6, Z0 - 8])
grid = np.zeros((X1 - X0 + 16, TOP + 24, Z1 - Z0 + 16), bool)
for b in boxes:
    if not b['solid']: continue
    lo, hi = np.array(b['lo']) - PAD, np.array(b['hi']) - PAD
    cell = grid[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    if cell.any(): print('overlap', b['group'], b['lo'], b['hi'])
    cell[...] = True


def solid(p):
    k = np.floor(p).astype(np.int32) - PAD
    inside = ((k >= 0) & (k < grid.shape)).all(1)
    k = np.where(inside[:, None], k, 0)
    return inside & grid[k[:, 0], k[:, 1], k[:, 2]]


faces = []
for b in boxes:
    for name in b['faces'] or FACES:
        f = Face(b, name)
        open_ = ~solid(f.at + f.n * .5)
        if name == 'bottom' and b['lo'][1] <= 0: continue
        if not open_.any(): continue
        i, j = f.i[open_], f.j[open_]
        f.crop(i.min(), j.min(), i.max() + 1, j.max() + 1)
        faces.append(f)

P = np.concatenate([f.at + f.n * .05 for f in faces]).astype(np.float32)
N = np.concatenate([np.broadcast_to(f.n, f.at.shape) for f in faces]).astype(np.float32)
rng = np.random.default_rng(7)


def march(start, step, count):
    """Which rays reach their end without meeting a box."""
    free, p = np.ones(len(start), bool), start.copy()
    for _ in range(count):
        p += step
        free[free] = ~solid(p[free]) if free.any() else free[free]
    return free


light = np.zeros_like(P)
RAYS = 40
for k in range(RAYS):   # daylight from everywhere, less in corners
    d = rng.normal(size=(len(P), 3)).astype(np.float32); d /= np.linalg.norm(d, axis=1)[:, None]
    d = d + N * 1.02; d /= np.linalg.norm(d, axis=1)[:, None]
    light += march(P, d * 1.4, 14)[:, None] * np.array([.60, .54, .47], np.float32) / RAYS


def lamp(at, color, reach, size, samples=8):
    """A light at a point: full strength up close, half at `reach`."""
    for _ in range(samples):
        to = np.array(at, np.float32) + rng.normal(size=3).astype(np.float32) * size - P
        far = np.linalg.norm(to, axis=1)
        face = np.clip((to * N).sum(1) / far, 0, 1)
        on = face > 0
        steps = int(np.ceil(far.max() / 1.5))
        on[on] = march(P[on], (to[on] / steps), steps - 1)
        light[:] += (on * face / (1 + (far / reach) ** 2))[:, None] * np.array(color, np.float32) / samples


lamp((6, 66, 18), (.78, .64, .46), 90, 3)            # the ceiling lamp, which nobody sees
lamp((-8.5, 22, -24), (1.5, 1.05, .55), 17, 1)       # the lamp on the desk
lamp((-8.5, 30, -36), (.55, .42, .22), 14, 1)
lamp((-62, 7, 0), (1.9, .85, .28), 16, 2)            # the fire
moon = np.array([-.62, .66, -1], np.float32); moon /= np.linalg.norm(moon)
facing = np.clip(N @ moon, 0, 1)
on = facing > 0
t = (Z0 - .5 - P[:, 2]) / moon[2]   # only what comes in through the window: where the ray crosses the wall
hit = P + moon * t[:, None]
on &= (t > 0) & (hit[:, 0] > WIN[0]) & (hit[:, 0] < WIN[2]) & (hit[:, 1] > WIN[1]) & (hit[:, 1] < WIN[3])
on[on] = march(P[on], moon * .7, 140)
light += (on * facing)[:, None] * np.array([1.0, 1.5, 2.3], np.float32)
# The floor under and beside furniture must not stay black when that is hidden with its wall.
ground = (P[:, 1] < .1) & (N[:, 1] > 0)
light[ground] = np.maximum(light[ground], np.median(light[ground], axis=0) * .55)

# ================================================================ the picture and the list of surfaces
W = 512
# Each surface has a border of one pixel, a copy of its edge: at an outline the graphics card looks a little past it.
order = sorted(range(len(faces)), key=lambda k: (-faces[k].ch, -faces[k].cw))
x = y = row = 0
for k in order:
    f = faces[k]
    if x + f.cw + 2 > W: x, y, row = 0, y + row, 0
    f.u0, f.v0, x, row = x + 1, y + 1, x + f.cw + 2, max(row, f.ch + 2)
H = -(-(y + row) // 16) * 16
sheet = np.zeros((H, W, 3))
start = 0
to_linear, to_srgb = lambda v: np.clip(v / 255, 0, 1) ** 2.2, lambda v: np.clip(v, 0, 1) ** (1 / 2.2) * 255
quads = []
for f in faces:
    L = light[start:start + len(f.at)]; start += len(f.at)
    paint = f.box['paint']
    if isinstance(paint, dict): paint = paint.get(f.face) or paint.get('') or plain('#000000')
    if isinstance(paint, str): paint = plain(paint)
    glow = f.box['glow']
    L = np.maximum(L, glow) if glow else L
    c = to_linear(paint(f)) * L
    c = c / (1 + np.maximum(c.max(1, keepdims=True) - .8, 0))   # bright spots keep their colour
    tile = to_srgb(c).reshape(f.ch, f.cw, 3)[::-1]
    sheet[f.v0 - 1:f.v0 + f.ch + 1, f.u0 - 1:f.u0 + f.cw + 1] = np.pad(tile, ((1, 1), (1, 1), (0, 0)), 'edge')
    p = f.origin + f.i0 * f.u + f.j0 * f.v
    quads.append([GROUPS.index(f.box['group']), list(FACES).index(f.face), *(int(v) for v in p), int(f.cw), int(f.ch), int(f.u0), int(f.v0)])

out = sys.argv[1] if len(sys.argv) > 1 else OUT
os.makedirs(out, exist_ok=True)
Image.fromarray(np.round(sheet).astype(np.uint8)).save(os.path.join(out, 'office.png'), optimize=True)
with open(os.path.join(out, 'office-data.js'), 'w', newline='\n') as f:
    f.write('// Made by scene-src/office/build.py. Surfaces of the office: group, side, corner x y z, width, height, place in office.png.\n')
    f.write(f'export const GROUPS = {GROUPS!r};\nexport const SIDES = {[[*map(list, v)] for v in FACES.values()]};\nexport const SHEET = [{W}, {H}];\n')
    f.write('export const QUADS = [\n' + '\n'.join(','.join(map(str, q)) + ',' for q in quads) + '\n];\n')
print(f'{len(boxes)} boxes, {len(faces)} surfaces, {len(P)} pixels, sheet {W}x{H}, {os.path.getsize(os.path.join(out, "office.png")) // 1024} KB + {os.path.getsize(os.path.join(out, "office-data.js")) // 1024} KB')
