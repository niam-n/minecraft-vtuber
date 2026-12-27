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
    '1': '#1b1b20', '2': '#29282e', '3': '#38373e', '4': '#48474f', '5': '#56555e',   # 3 to 5 only for ../ope-watson
    # her three blacks are 2 (the main one), J (the middle one) and K (the lightest), J and K a little colder than 3 to 5.
    # J keeps clear of 2: with 3 in its place the two looked the same. Lighter values for K, up to #9c9bab, were
    # tried for the ears and dropped
    'J': '#3f3e47', 'K': '#4a4954',
    # 2 three times more, a hair's breadth off, for the hair around the face: were it all 2, the app would take black for the
    # skin tone
    'M': '#2a292f', 'N': '#28272d', 'Q': '#2a282e',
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
    # gold (o: the two cat badges on the waistband, the brightest, to stand out)
    'G': '#f8cf4c', 'g': '#e6b02d', 'h': '#c58322', 'i': '#8f5f14', 'o': '#f8cf4c',
    # the bows at the neck and on the leg (light, main, shade, knot)
    '6': '#f29c8c', '7': '#de786c', '8': '#b4534e', '9': '#b4534e',
    # neutral blacks: k is the strap on her leg, the others are for ../ope-watson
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
    # The ears are stepped triangles near the two front corners, built like those of a skin the user picked as an
    # example. The tip is one raised pixel on the top face, and it goes on down the front for one more row, so that
    # nothing stands in front of it. On the two rows below, the raised rims spread out to both sides of the inner ear,
    # which lies one pixel deep between them: the inner rim is one pixel high, the outer one two, and it goes round the
    # corner onto the side of the head. The rim is the hair's middle tone (J) and the inner ear is the pink of her blush
    # (p) above and skin (r) below: the user's choice after a rim in the lightest tone (K), in the darkest (2: seen from
    # the side the ears were lost in the hair), in lighter greys and in skin, and an inner ear all pink, the other way
    # up, with the darker skin (n) below, of white and black and of the hair's three tones (in 2 it was lost in the hair,
    # in K it was one grey block with the rim). The rim's colour is on the inner layer under all of this, too, and on the
    # flat pixel behind each tip. Also tried and dropped: flat ears one row higher, and ears on the corners themselves.
    # The fringe lies between the ears and leaves the inner ears free. The raised hair beside the face goes on right
    # behind them, and a column behind it starts one row lower and is as long. Right below the ears one row of the raised
    # hair is left out, from the corner of the fringe all along the side: a groove that makes the ears stand on their own
    # and, open to the back, the head look round from the front (the user's design). No strand of shine touches an ear
    # (the user's rule): the two columns behind it and the pixels right below it stay black. The column behind the hair
    # beside the face has a strand of its own (the user's design).
    # The hair is raised along the upright edges of the head and sunk in the middle of each side and of the back, as on
    # Wendy and Rose. The crown is flat but for the tips of the ears and a 2x2 block on each back corner: raised hair
    # right behind a tip hides its point. At the back corners the raised hair is a lock like the ones in front, after the
    # same example as the ears (the user's wish): full at the top, blocks on the crown included, drawn in on rows 4 and
    # 5, where only a strand on the back goes on, full again below, and curled in under the head by one pixel.
    # The sides of the head are hair all the way to the edge of the face and round the lower edge onto the underside, and
    # so is the lowest pixel of the face at the corner of the jaw, with no raised hair over it (the user's design;
    # before, the cheek went on round the corner, two pixels deep, and showed as skin when the locks swung).
    # The hair is black (2) on every face and on both layers, with upright strands of the middle tone (J); K is not used
    # on the head (the user's rule: 1 the main tone, 2 the second one). The strands run in the columns of the example's:
    # 2, 4, 5 and 7 of the back, 2, 4 and 5 of the sides, from row 2 down, each of another length so that they do not end
    # in one line and make a box; they are gone by row 7 and start again in the same columns of her long hair. The fringe
    # is all black (the user's choice, after trying a 2x2 patch and two strands). On the crown they run across, in from
    # both sides on every other row, as on the example, and leave a dark parting that drifts to her left towards the
    # front; the rim of the crown is black. Black must dominate: with a brighter raised layer, or with the example's own
    # shading in her tones (light at the top, darker row by row, tried and dropped), the hair looked grey. The hair, the
    # ears' rims and the skirt share the same tones, 2 and J, and the skirt has K besides.
    # The fringe is swept to one side: parted almost in the middle (the user's choice; before, over the left eye), longer
    # on her right, and lying over the inner lash of the right eye (the user: cover them freely, as long as the hair
    # looks good). On the row of the lashes the last strand on her left lies right beside the side lock, so that the
    # forehead shows two pixels wide there and one pixel above: two gaps read as a second pair of eyebrows, an even
    # fringe looked dull, and so did one that comes to a point in the middle with no gap. The two upper corners of the
    # raised fringe, right below the ears, are left off, which rounds it. The side locks end in a raised tip that curls
    # in over the cheek, below the eye, and on under the chin by one pixel; the blush is under it and shows when the hair
    # swings. Higher up, over the corner of the eye, a raised tip breaks the app's blink, whose lids skip covered pixels.
    # Each eye is 2x2 with two lash pixels across its top and two down its outer side; the upright ones sit under the
    # side locks and show when the hair swings.
    # The app takes the commonest colour on rows 2-7 of the face as the skin tone (src/faces.js, toneOf): keep every
    # hair colour there below the 8 pixels of 's', hence M, N and Q. Blinking skips what the outer
    # layer covers: hair on row 4 (the lashes) does no harm, as they drop two rows, but keep it off the eyes, rows 5-6.
    ('front', 'base'): 'JJ2222JJ JpJ22JpJ JrJ22JrJ 22rrrr22 QLLrrLLQ LwBssBwL LWCssCWL NpsssspN'.replace('.', 's'),
    ('front', 'outer'): '.J....J. J.J22J.J J.222N.J .MMM.MM. Q.Q...QQ M......M N......N .N....N.',
    ('right', 'base'): '2222222J 2J2JJ22J 2J2JJ22J 2J2JJ222 2J2J2222 222J2222 22222222 22222222',
    ('right', 'outer'): '22...... 2J....2J 2....22J ........ .....J22 2....J22 2....222 .....22.',
    ('left', 'base'): 'J2222222 J22JJ2J2 J22JJ2J2 222JJ2J2 2222J2J2 2222J222 22222222 22222222',
    ('left', 'outer'): '......22 J2....J2 J22....2 ........ 22J..... 22J....2 222....2 .22.....',
    ('back', 'base'): '22222222 2J2JJ2J2 2J2JJ2J2 2J2JJ2J2 2J2J22J2 222J2222 22222222 22222222',
    ('back', 'outer'): '22....22 2......2 2J....J2 .J....J. .J....J. 22....22 2......2 .2....2.',
    ('top', 'base'): '22222222 2JJ22JJ2 22222222 2JJJ2JJ2 22222222 2JJJ22J2 22222222 JJ2222JJ',
    ('top', 'outer'): '22....22 22....22 ........ ........ ........ ........ ........ .J....J.',
    ('bottom', 'base'): '11111111 12222221 12222221 11111111 2rrrrrr2 2rrrrrr2 2rrrrrr2 2rrrrrr2',
    ('bottom', 'outer'): '.2....2. ........ ........ ........ ........ ........ ........ .2....2.',
}
BODY = {   # her cream jacket has slipped off the shoulders and hangs open: it shows along both edges of the front, below the
    # hair, and ends three rows above the hem of the skirt, two rows above its own sleeves. In front it ends one row higher,
    # so that some skirt shows beside the badges.
    # The hem of the skirt is a wave, as on Rose: in front and behind it is one row longer in the middle six pixels than at
    # the corners and the sides. The last row is raised all along those six (flat in the middle, as on Rose, it looked as
    # if two pixels were missing), the corners one row above it. Unlike Rose's hem it lies all on the body: a row on the
    # legs moves with them and comes off the skirt.
    # The skirt has Rose's plaid. Along a row a pair of pixels, a single one, a pair, all around without a break (24 pixels,
    # eight times three). The pairs take turns row by row between the darkest and the lightest of the hair's three tones: 7,
    # 9 and 11 are 2, 8 and 10 are K. The single columns between them take turns, too, always unlike the pairs beside them:
    # J on the dark rows, 2 on the light ones. The user's rule: 2 leads, K is its counterpart, J only where stripes cross,
    # and a crossing must not vanish in the row (2 on the dark rows made them plain black bars, J all the way down was a
    # stripe of its own). With J for the light pairs the rows were too close and the plaid was lost, with more light than
    # dark the skirt looked washed out. The chain
    # (its links light and dark by turns) and the two badges lie flat on the cloth; raised are only the hem and, as on
    # Rose, the upper ends of the two single columns in front
    ('front', 'base'): '22EnnE22 22AAAA22 22EFFE22 22EAAE22 2AAEEAA2 f2AHAA2f fEAgAAEf '
                       'j2Jh2J2j Ko2Kg2oK 22J22h2h KK2KK2gK s2J22J2s',
    ('front', 'outer'): '22....22 266..662 27699672 228..822 2.7..7.2 e2....2e e......e '
                        'j.J..J.j ........ ........ K......K .2J22J2.',
    ('right', 'base'): 'EE22 EE22 EE22 EEE2 ffff ffff ffff ffff jjjj J22J 2KK2 ssss',
    # the raised hem closes the corners; its outermost columns touch the sleeves' hems and rely on model.js not to flicker
    ('right', 'outer'): '.... .... .... .... .... .... .... .... .... .... 2KK2 ....',
    ('left', 'base'): '22EE 22EE 22EE 2EEE ffff ffff ffff ffff jjjj J22J 2KK2 ssks',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... 2KK2 ....',
    ('back', 'base'): '22222222 22222222 22222222 22222222 22222222 e2222222 eee222ee '
                      'eeffffee jjjjjjjj 22J22J22 KK2KK2KK s2J22J2s',
    ('back', 'outer'): '2.22.2.2 2J.JJ.J2 2J.J...2 22.2.uu. 22..uuv. .2..u... ....u... '
                       '....u... jjjjvjjj ...uv... K......K .2J22J2.',
    ('top', 'base'): '22222222 EEnnnnEE EEnnnnEE 22EnnE22',
    ('top', 'outer'): 'J......J ........ ........ J......J',
    ('bottom', 'base'): 'ssssssss ssssssss ssssssss ssssssss',   # meets the tops of the legs: the same skin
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
JACKET_ARM = {  # Her white shoulder, then the sleeve of the slipped jacket and one row of bare
    # hand. No white cuff between them (the user tried it, and sleeves over the whole hand, and took both out). The
    # sleeve is slim and flat (no volume on the arms); raised are only its neckline, a thin band slanting down from the
    # outside of the arm to the front and the back, and its hem; both run all around the arm, also on the side facing
    # the body.
    ('front', 'base'): 'AAAE AAAE AAEE EEFF ffFF eeef eefe eeef eeef eeff jjjj sspr',
    ('front', 'outer'): '.... .... e... eee. ..ee .... .... .... .... .... jjjj ....',
    ('right', 'base'): 'AAAA AAAA EEEE ffff eeee eeee efee eeee eeee eeee jjjj psss',
    ('right', 'outer'): '.... .... eeee .... .... .... .... .... .... .... jjjj ....',
    ('left', 'base'): 'EEEE EEEE EEEE FFFF FFFF ffff ffff ffff ffff ffff jjjj rrrr',
    ('left', 'outer'): '.... .... .... .... eeee .... .... .... .... .... jjjj ....',
    ('back', 'base'): 'EAAA EAAA EEAA FFEE FFff feee efee feee feee ffee jjjj rpss',
    ('back', 'outer'): '.... .... ...e .eee ee.. .... .... .... .... .... jjjj ....',
    ('top', 'base'): 'AAAA AAAA AAAA AAAA',
    # one tone, the user's choice after trying two halves, a patch of skin in a white ring and all white
    ('bottom', 'base'): 'rrrr rrrr rrrr rrrr',
}
LEG = {  # two rows of thigh (skin in the shade on the inside), plain black socks; their smooth top band is the raised part
    ('front', 'base'): 'sssr sssr SSSD SSSD SSSD SSSD SSSD SSSD SSSD SSSD xxxx xxxx',
    ('front', 'outer'): '.... .... SSS. .... .... .... .... .... .... .xx. xyyx xzzx',
    ('right', 'base'): 'ssss ssss SSSS SSSS SSSS SSSS SSSS SSSS SSSS SSSS xxxx xxxx',
    ('right', 'outer'): '.... .... SSSS .... .... .... .... .... .... .... xxxx xxyx',
    ('left', 'base'): 'rrrr rrrr DDDD DDDD DDDD DDDD DDDD DDDD DDDD DDDD xxxx xxxx',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... xxxx xxxx',
    ('back', 'base'): 'rsss rsss DSSS DSSS DSSS DSSS DSSS DSSS DSSS DSSS xxxx xxxx',
    ('back', 'outer'): '.... .... .SSS .... .... .... .... .... .... .... xyyx xxxx',
    ('top', 'base'): 'ssss ssss ssss ssss',   # shows at the hip when a leg swings: skin, like the thigh
    ('bottom', 'base'): 'xxxx xxxx xxxx xxxx',
    ('bottom', 'outer'): 'xxxx xxxx xxxx xxxx',
}
# The small bow on the outside of the left leg, built like Rose's: two raised loops, the knot sunk between them, two
# flat tails under them, and a flat black strap (nothing raised) from the hem of the skirt down to the knot. It lies on
# the sock's top band.
THIGH_BOW = {
    ('left', 'base'): '..k. ..k. .999 .7.7 .... .... .... .... .... .... .... ....',
    ('left', 'outer'): '.... .... .6_6 .... .... .... .... .... .... .... .... ....',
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
