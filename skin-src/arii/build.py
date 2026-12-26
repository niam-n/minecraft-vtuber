"""Builds skins/arii.png: Arii, the detective cat, a 64x64 skin made after a reference sheet and then after her illustration.
The app's default skin is the same picture (src/arii.png).

    python build.py [output folder]    with a folder, it only writes the skin there

Each side of a part is drawn as rows of letters (PALETTE), one letter per pixel, the way it lies in the skin file:
'.' leaves the pixel see-through, or as an earlier part drew it; '_' clears it. Left and right are the character's own.
'right' sides have the front of the body on the right, 'left' sides on the left. base = inner layer, outer = second
layer.
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'skins')
DEFAULT = os.path.join(HERE, '..', '..', 'src', 'arii.png')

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
    # cream: only for ../ope-watson, whose coat it is (Arii's blouse had it too, and looked stained)
    'a': '#f7edd3', 'b': '#e8dabb', 'c': '#d8c196', 'd': '#b89c70',
    # her blouse: pure white with cool grey folds, as in the illustration of her
    'A': '#fdfdfc', 'E': '#ebebee', 'F': '#d5d5db', 'H': '#adadb6',
    # her jacket (light, main, folds and hems, deepest folds), the cream of the illustration
    'e': '#f8e4c8', 'f': '#ecd4b0', 'j': '#d9ba92', 't': '#b9966c',
    # gold (o: the four buttons of the waistband, the brightest, to stand out)
    'G': '#f8cf4c', 'g': '#e6b02d', 'h': '#c58322', 'i': '#8f5f14', 'o': '#f8cf4c',
    # the bows at the neck and on the leg (light, main, shade, knot)
    '6': '#f29c8c', '7': '#de786c', '8': '#b4534e', '9': '#b4534e',
    # neutral blacks: k is the underside of her skirt and the strap on her leg, the others are for ../ope-watson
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
    # The rim's colour goes on over the top and round the side of the head, one pixel deep and two behind the tip: it
    # makes the ears stand out and gives them depth.
    # The hair is raised along the upright edges of the head and sunk (and darker) in the middle of each side and of the
    # back, as on Wendy and Rose. The two upper back corners are puffed up into a block like Wendy's, 2x2 on the crown,
    # the back and the side (Rose's 3x3 shows as a dark bar beside the ears from the front). The rest of the crown stays
    # flat, but for the tips of the ears: raised hair right behind a tip hides its point. The jaw at the back stays flat
    # so that the head reads as round.
    # Under the side locks the cheek goes on round the corner of the face, two pixels deep: hair there showed as a black
    # cheek when the locks swing.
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
    ('right', 'base'): '22222225 22211225 32122123 32122123 32122123 221221rs 211111rs 111111rs',
    ('right', 'outer'): '33...... 34...... 35....42 453...53 354..544 35....55 .4....45 ..3..32.',
    ('left', 'base'): '52222222 52211222 32122123 32122123 32122123 sr122122 sr111112 sr111111',
    ('left', 'outer'): '......33 ......43 24....53 35...354 445..453 55....53 54....4. .23..3..',
    ('back', 'base'): '22222222 22211222 32111123 32122123 32122123 22122122 21111112 11111111',
    ('back', 'outer'): '33....33 34....43 35....53 354..453 453..354 35....53 34....43 .3....3.',
    ('top', 'base'): '22222222 23211232 23211232 23211232 23211232 23222232 25233252 55522555',
    ('top', 'outer'): '33....33 34....43 ........ ........ ........ ........ ........ .5....5.',
    ('bottom', 'base'): '11111111 12222221 12222221 11111111 2rrrrrr2 2rrrrrr2 rrrrrrrr rrrrrrrr',
}
BODY = {   # her cream jacket has slipped off the shoulders and hangs open: it shows along both edges of the front, below the
    # hair, and ends three rows above the hem of the skirt, one row above its own sleeves.
    # In front the hem of the skirt is a wave, as on Rose: it dips one row onto the legs in the middle six pixels, and its
    # raised ones take turns between the two rows. Not behind: the dip goes with the legs, which mostly bend forwards, and
    # would come off the skirt there.
    # The skirt is Rose's plaid, pixel for pixel, from the waistband down, in the tones of the hair (2, 4, 5), so that its
    # white is as bright as the shine of the hair: light stripes run down columns 1, 3, 4 and 6 and across every other row,
    # lightest where they meet. The buttons and the chain lie on top
    ('front', 'base'): '22EnnE22 22AAAA22 22EFFE22 22EAAE22 2AAEEAA2 f2AHAA2f fEAEAAEf '
                       'fo4554of j424424j 4o4554o4 44244244 45455454',
    ('front', 'outer'): '33....33 366..663 47699674 338..833 3.7..7.3 e3....3e e..g...e '
                        'e..h...e j...g..j ....h... .....g.g 4..55.h4',
    ('right', 'base'): 'EE22 EE22 EE22 EEE2 ffff ffff ffff ffff jjjj 4224 4444 4224',
    # the outermost columns stay empty: there they would lie in the plane of the arms and flicker
    ('right', 'outer'): '.... .... .... .... .... .... .... .... .... .... .... .22.',
    ('left', 'base'): '22EE 22EE 22EE 2EEE ffff ffff ffff ffff jjjj 4224 4444 4224',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... .... .22.',
    ('back', 'base'): '12222221 22222222 22222112 22211112 12211112 e2211112 eee111ee '
                      'eeffffee jjjjjjjj 45455454 44244244 45455454',
    ('back', 'outer'): '3.33.3.3 34.44.43 34.4...3 34.4.uu. 33..uuv. .3..u... ....u... '
                       '....u... jjjjvjjj ...uv... ..uv.... 45455454',
    ('top', 'base'): '22222222 EEnnnnEE EEnnnnEE 22EnnE22',
    ('top', 'outer'): '3......3 ........ ........ 3......3',
    ('bottom', 'base'): 'kkkkkkkk kkkkkkkk kkkkkkkk kkkkkkkk',
}
ARM = {  # a bare shirt sleeve, now only worn by ../ope-watson. The right one: 'right' is its outside, 'left' faces the
    # body; the left arm is its mirror image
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
JACKET_ARM = {  # Her white shoulder, then the sleeve of the slipped jacket, one row of shirt cuff and one row of bare hand
    # (the user wants one pixel here, two on ../ope-watson). The sleeve is slim and flat (no volume on the arms); raised
    # are only its neckline, a thin band slanting down from the outside of the arm to the front and the back, and its
    # hem. The edge pixels facing the body stay empty (flicker).
    ('front', 'base'): 'AAAE AAAE AAEE EEFF ffFF eeef eefe eeef eeff jjjj AAAE sspr',
    ('front', 'outer'): '.... .... e... eee. ..ee .... .... .... .... jjjj .... ....',
    ('right', 'base'): 'AAAA AAAA EEEE ffff eeee eeee efee eeee eeee jjjj AAAA psss',
    ('right', 'outer'): '.... .... eeee .... .... .... .... .... .... jjjj .... ....',
    ('left', 'base'): 'EEEE EEEE EEEE FFFF FFFF ffff ffff ffff ffff jjjj EEEE rrrr',
    ('left', 'outer'): '.... .... .... .... .ee. .... .... .... .... .jj. .... ....',
    ('back', 'base'): 'EAAA EAAA EEAA FFEE FFff feee efee feee ffee jjjj EAAA rpss',
    ('back', 'outer'): '.... .... ...e .eee ee.. .... .... .... .... jjjj .... ....',
    ('top', 'base'): 'AAAA AAAA AAAA AAAA',
    ('bottom', 'base'): 'rrrr rrrr rrrr rrrr',
}
LEG = {  # the dip of the skirt's hem (front), two rows of thigh below it (skin in the shade on the inside), plain black
    # socks; their smooth top band is the raised part
    ('front', 'base'): 's424 sssr sssr SSSD SSSD SSSD SSSD SSSD SSSD SSSD xxxx xxxx',
    ('front', 'outer'): '.42. .... .... SSS. .... .... .... .... .... .xx. xyyx xzzx',
    ('right', 'base'): 'ssss ssss ssss SSSS SSSS SSSS SSSS SSSS SSSS SSSS xxxx xxxx',
    ('right', 'outer'): '.... .... .... SSSS .... .... .... .... .... .... xxxx xxyx',
    ('left', 'base'): 'rrrr rrrr rrrr DDDD DDDD DDDD DDDD DDDD DDDD DDDD xxxx xxxx',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... xxxx xxxx',
    ('back', 'base'): 'rsss rsss rsss DSSS DSSS DSSS DSSS DSSS DSSS DSSS xxxx xxxx',
    ('back', 'outer'): '.... .... .... .SSS .... .... .... .... .... .... xyyx xxxx',
    ('top', 'base'): 'kkkk kkkk kkkk kkkk',
    ('bottom', 'base'): 'xxxx xxxx xxxx xxxx',
    ('bottom', 'outer'): 'xxxx xxxx xxxx xxxx',
}
# The small bow on the outside of the left leg, built like Rose's: two raised loops, the knot sunk between them, two
# flat tails under them, and a black strap from the hem of the skirt down to the knot. It lies on the sock's top band.
THIGH_BOW = {
    ('left', 'base'): '..k. ..k. ..k. .999 .7.7 .... .... .... .... .... .... ....',
    ('left', 'outer'): '..k. ..k. ..k. .6_6 .... .... .... .... .... .... .... ....',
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
                if c == '_':
                    img.putpixel((x + i, y + j), (0, 0, 0, 0))
                elif c != '.':
                    v = PALETTE[c]
                    img.putpixel((x + i, y + j), tuple(int(v[k:k + 2], 16) for k in (1, 3, 5)) + (255,))


def build():
    img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    for part, sides in [('head', HEAD), ('body', BODY), ('right arm', JACKET_ARM), ('left arm', mirrored(JACKET_ARM)),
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
    for target in [os.path.join(out, 'arii.png')] + ([DEFAULT] if out == OUT else []):
        build().save(target)
        print('saved', os.path.normpath(target))
