"""Builds skins/detective-cat.png, a 64x64 skin made after a reference sheet, and the same as the app's default skin
(src/detective-cat.png).

    python build.py [output folder]    with a folder, it only writes the skin there

Each side of a part is drawn as rows of letters (PALETTE), one letter per pixel, the way it lies in the skin file:
'.' leaves the pixel see-through. Left and right are the character's own. 'right' sides have the front of the body on
the right, 'left' sides on the left. base = inner layer, outer = second layer.
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'skins')
DEFAULT = os.path.join(HERE, '..', '..', 'src', 'detective-cat.png')

PALETTE = {
    # hair
    '1': '#1b1b20', '2': '#29282e', '3': '#38373e', '4': '#48474f', '5': '#56555e',
    # tail: lighter than the hair behind it
    'u': '#696872', 'v': '#4f4e57',
    # face and skin: fair and slightly pink. Much lighter and the app no longer tells the whites of the eyes from it
    # (src/faces.js, closedEyes: a distance above 22).
    's': '#fce9e1', 'p': '#f7bfb8', 'r': '#edc7be', 'n': '#d7a59c',
    # L, the lashes: halfway between pure black (too hard) and the silvery black of the raised hair (too pale). Not exactly
    # one of the hair colours, or the two would count as one when the app looks for the skin tone.
    'L': '#323238', 'W': '#f7f9f9', 'w': '#dce1e9',
    'B': '#b4534e', 'C': '#de786c',   # the irises (upper, lower half), matching the bows
    # blouse and shoulder cape
    'a': '#f7edd3', 'b': '#e8dabb', 'c': '#d8c196', 'd': '#b89c70',
    # gold
    'G': '#f8cf4c', 'g': '#e6b02d', 'h': '#c58322', 'i': '#8f5f14', 'o': '#d9a545',
    # the bows at the neck and on the leg (light, main, shade, knot)
    '6': '#f29c8c', '7': '#de786c', '8': '#b4534e', '9': '#b4534e',
    # waistband and skirt
    'k': '#1c1c1d', 'l': '#2a2a2b', 'm': '#3a3a3b', 'q': '#4b4b4c',
    # socks and shoes. The socks are as cold as the hair: a neutral or warm black turns brown in the app's light
    'S': '#27272c', 'D': '#1c1c20', 'x': '#1a1a1f', 'y': '#2b2b31', 'z': '#40404a',
}

PARTS = {  # width, height, depth, base sheet x, y, outer sheet x, y
    'head': (8, 8, 8, 0, 0, 32, 0), 'body': (8, 12, 4, 16, 16, 16, 32),
    'right arm': (4, 12, 4, 40, 16, 40, 32), 'left arm': (4, 12, 4, 32, 48, 48, 48),
    'right leg': (4, 12, 4, 0, 16, 0, 32), 'left leg': (4, 12, 4, 16, 48, 0, 48),
}

HEAD = {
    # The ears stand as high as they can near the two front corners: on the top two rows an inner ear in the tone of the
    # face with a rim in the hair's lightest tone on both sides, and the tip above it on the top face. They are on the
    # inner layer: raised, they would stand in front of the tip, which can't come further forward. The lock of the fringe
    # starts between them, one row lower, and the raised fringe lies in front of them.
    # The hair is raised along the upright edges of the head and sunk (and darker) in the middle of each side and of the
    # back, as on Wendy and Rose. On the crown only the four corners are raised, with nothing between them: the front ones
    # back up the tips of the ears, which look bigger for it. The upper ends of the sides and back, and the jaw there, stay
    # flat so that the head reads as round.
    # The fringe is swept to one side: parted over the left eye, getting longer towards the right temple, so that the
    # forehead shows as one slanting patch (two separate gaps read as a second pair of eyebrows). The side
    # locks end in a raised tip that curls in over the cheek, below the eye; the blush is under it, out to the corner of
    # the jaw, and shows when the hair swings. Higher up, over the corner of the eye, a raised tip breaks the app's
    # blink, whose lids skip covered pixels.
    # Each eye is 2x2 with two lash pixels across its top and two down its outer side; the upright ones sit under the
    # side locks and show when the hair swings.
    # The app takes the commonest colour on rows 2-7 of the face as the skin tone (src/faces.js, toneOf): keep every
    # hair colour there below the 8 pixels of 's'. The outer layer stays off columns 1-2 and 5-6 of rows 4-6: blinking.
    ('front', 'base'): '5s5115s5 5s5115s5 22322122 23rrrr32 2LLrrLL2 LwBssBwL LWCssCWL ppsssspp'.replace('.', 's'),
    ('front', 'outer'): '........ ...34... 22345.32 2345..32 3......1 4......5 5......5 54....45',
    ('right', 'base'): '22222222 22211222 32122123 32122123 32122123 22122122 21111112 11111111',
    ('right', 'outer'): '........ .3...... 35....42 453...53 354..544 35....55 .4....45 ..3..32.',
    ('left', 'base'): '22222222 22211222 32122123 32122123 32122123 22122122 21111112 11111111',
    ('left', 'outer'): '........ ......3. 24....53 35...354 445..453 55....53 54....4. .23..3..',
    ('back', 'base'): '22222222 22211222 32111123 32122123 32122123 22122122 21111112 11111111',
    ('back', 'outer'): '........ .3....3. 35....53 354..453 453..354 35....53 34....43 .3....3.',
    ('top', 'base'): '22222222 23211232 23211232 23211232 23211232 23222232 23233232 22222222',
    ('top', 'outer'): '34....43 .3....3. ........ ........ ........ .3....3. 34....43 .5....5.',
    ('bottom', 'base'): '11111111 12222221 12222221 11111111 2rrrrrr2 2rrrrrr2 2rrrrrr2 2rrrrrr2',
}
BODY = {
    ('front', 'base'): '22bnnb22 22aaaa22 22bccb22 22baab22 2aabbaa2 b2adaa2b cbabaabc '
                       'lomllmol lllllmll kollllok mlmllmlm mkmllmkm',
    ('front', 'outer'): '33....33 366..663 47699674 338..833 3.7..7.3 .3....3. ...g.... '
                        '...h.... ....g... ....h... .....g.g qqmqqmhq',
    ('right', 'base'): 'bb22 bb22 bb22 bbb2 abb2 aabb cccc llll llll kkkk mkkm mkkm',
    # the outermost columns stay empty: there they would lie in the plane of the arms and flicker
    ('right', 'outer'): '.... .... .... .... .... .... .... .... .... .... .... .qq.',
    ('left', 'base'): '22bb 22bb 22bb 2bbb 2bba bbaa cccc llll llll kkkk mkkm mkkm',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... .... .qq.',
    ('back', 'base'): '12222221 22222222 22222112 22211112 12211112 b2211112 cbc111bc '
                      'lllkkkll lllkkkll kkkkkkkk mlkkkllm mkmllmkm',
    ('back', 'outer'): '3.33.3.3 34.44.43 34.4...3 34.4.uu. 33..uuv. .3..u... ....u... '
                       '....u... ....v... ...uv... ..uv.... qqmqqmqq',
    ('top', 'base'): '22222222 bbnnnnbb bbnnnnbb 22bnnb22',
    ('top', 'outer'): '3......3 ........ ........ 3......3',
    ('bottom', 'base'): 'kkkkkkkk kkkkkkkk kkkkkkkk kkkkkkkk',
}
ARM = {  # the right one: 'right' is its outside, 'left' faces the body; the left arm is its mirror image
    # A slim sleeve, flat down to a thin raised cuff all around the wrist, two rows of bare hand below it. On the side
    # facing the body the cuff's two edge pixels stay empty: there the blocks would lie in the plane of the body's front
    # and back and flicker.
    ('front', 'base'): 'aaab aabb aabb aabb aabb aabb aabb aabc aabc cccc sssp sspr',
    ('front', 'outer'): '.... .... .... .... .... .... .... .... aaab cccc .... ....',
    ('right', 'base'): 'aaaa aaaa aaaa aaaa aaaa aaaa aaaa baab aaaa cccc ssss psss',
    ('right', 'outer'): '.... .... .... .... .... .... .... .... aaaa cccc .... ....',
    ('left', 'base'): 'bbbb bbbb bbbb bbbb bbbb bbbb bbbb bccb bccb cccc pppp rrrr',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .bb. .cc. .... ....',
    ('back', 'base'): 'baaa bbaa bbaa bbaa bbaa bbaa bbaa cbaa cbaa cccc psss rpss',
    ('back', 'outer'): '.... .... .... .... .... .... .... .... baaa cccc .... ....',
    ('top', 'base'): 'aaaa aaaa aaaa aaaa',
    ('top', 'outer'): '.... .... .... ....',
    ('bottom', 'base'): 'rrrr rrrr rrrr rrrr',
}
LEG = {  # the top of the sock is the raised part, the gold band under it lies flat
    ('front', 'base'): 'sssr sssr SSSD gggh SSSD SSSD SSSD SSSD SSSD SSSD xxxx xxxx',
    ('front', 'outer'): '.... .... SSS. .... .... .... .... .... .... .xx. xyyx xzzx',
    ('right', 'base'): 'ssss ssss SSSS gggg SSSS SSSS SSSS SSSS SSSS SSSS xxxx xxxx',
    ('right', 'outer'): '.... .... SSSS .... .... .... .... .... .... .... xxxx xxyx',
    ('left', 'base'): 'kkkk kkkk DDDD hhhh DDDD DDDD DDDD DDDD DDDD DDDD xxxx xxxx',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... xxxx xxxx',
    ('back', 'base'): 'rsss rsss DSSS hggg DSSS DSSS DSSS DSSS DSSS DSSS xxxx xxxx',
    ('back', 'outer'): '.... .... .SSS .... .... .... .... .... .... .... xyyx xxxx',
    ('top', 'base'): 'kkkk kkkk kkkk kkkk',
    ('bottom', 'base'): 'xxxx xxxx xxxx xxxx',
    ('bottom', 'outer'): 'xxxx xxxx xxxx xxxx',
}
# The small bow on the outside of the left leg, built like Rose's: two raised loops, the knot sunk between them, two
# flat tails under them, and a black strap from the hem of the skirt down to the top of the sock.
THIGH_BOW = {
    ('left', 'base'): '..k. ..k. .... .999 .7.7 .... .... .... .... .... .... ....',
    ('left', 'outer'): '..k. ..k. .... .6.6 .... .... .... .... .... .... .... ....',
}


def area(part, side, sheet):
    w, h, d, bx, by, ox, oy = PARTS[part]
    x, y = (bx, by) if sheet == 'base' else (ox, oy)
    dx, dy, sw, sh = {'right': (0, d, d, h), 'front': (d, d, w, h), 'left': (d + w, d, d, h),
                      'back': (2 * d + w, d, w, h), 'top': (d, 0, w, d), 'bottom': (d + w, 0, w, d)}[side]
    return x + dx, y + dy, sw, sh


def mirrored(sides):
    swap = {'right': 'left', 'left': 'right'}
    return {(swap.get(side, side), sheet): ' '.join(r[::-1] for r in rows.split()) for (side, sheet), rows in sides.items()}


def paint(img, part, sides):
    for (side, sheet), text in sides.items():
        x, y, w, h = area(part, side, sheet)
        rows = text.split()
        assert len(rows) == h and all(len(r) == w for r in rows), f'{part} {side} {sheet}: needs {h} rows of {w}, has {[len(r) for r in rows]}'
        for j, row in enumerate(rows):
            for i, c in enumerate(row):
                if c != '.':
                    v = PALETTE[c]
                    img.putpixel((x + i, y + j), tuple(int(v[k:k + 2], 16) for k in (1, 3, 5)) + (255,))


def build():
    img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    for part, sides in [('head', HEAD), ('body', BODY), ('right arm', ARM), ('left arm', mirrored(ARM)),
                        ('right leg', LEG), ('left leg', mirrored(LEG)), ('left leg', THIGH_BOW)]:
        paint(img, part, sides)
    # What the app takes for the skin tone (src/faces.js, toneOf): the commonest visible colour on rows 2-7 of the face.
    face = [img.getpixel((40 + c, 8 + r)) if img.getpixel((40 + c, 8 + r))[3] else img.getpixel((8 + c, 8 + r)) for r in range(2, 8) for c in range(8)]
    tone = '#%02x%02x%02x' % max(face, key=face.count)[:3]
    assert tone == PALETTE['s'], f'the app would take {tone} for the skin tone'
    return img


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else OUT
    os.makedirs(out, exist_ok=True)
    for target in [os.path.join(out, 'detective-cat.png')] + ([DEFAULT] if out == OUT else []):
        build().save(target)
        print('saved', os.path.normpath(target))
