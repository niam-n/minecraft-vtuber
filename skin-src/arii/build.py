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
    # J keeps clear of 2: with 3 in its place the two looked the same. K is as far above J as J above 2 (at #4a4954, half
    # that step, the outline of the ears and cheeks was hard to see); from #5b5a66 on it turns grey
    'J': '#3f3e47', 'K': '#555460',
    # 2 twice more and K once more, a hair's breadth off, for the hair around the face: were they all 2 or K, the app would
    # take that for the skin tone
    'M': '#2a292f', 'N': '#28272d', 'Q': '#565561',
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
    # The ears stand as high as they can near the two front corners: on the top two rows an inner ear in the shaded skin of
    # the hands above and the shadow of the neck below (the face's own tone looked white between the blacks), with a rim in
    # the hair's lightest tone on both sides, and the tip above it on the top face. They are on the
    # inner layer: raised, they would stand in front of the tip, which can't come further forward. The lock of the fringe
    # starts between them, one row lower, and the raised fringe lies in front of them.
    # The rim's colour goes on over the top and round the side of the head, one pixel deep and two behind the tip: it
    # makes the ears stand out and gives them depth. The rim is K, the lightest of the three blacks (the
    # user's choice; it was J while the inner ear was still in the light tone of the face).
    # That lock is black. The raised hair on the sides has the rim's colour in the column next to the face: it carries the
    # outer rims on down the cheeks, in one plane with them, and it ends in the tips of the front locks that curl in over
    # the cheeks, with the pixel above them: a line that draws the cat, from each ear to the cheek (the user's design). The
    # rest of the front locks stays black: K belongs to the ears and this outline, with the two pixels that join them under
    # the lock; inside it the fringe is 2, and J where it lies on the lashes (the user's rule).
    # The hair is raised along the upright edges of the head and sunk (and darker) in the middle of each side and of the
    # back, as on Wendy and Rose. The two upper back corners are puffed up into a block like Wendy's, 2x2 on the crown,
    # the back and the side (Rose's 3x3 shows as a dark bar beside the ears from the front). The rest of the crown stays
    # flat, but for the tips of the ears: raised hair right behind a tip hides its point. The jaw at the back stays flat
    # so that the head reads as round.
    # Under the side locks the cheek goes on round the corner of the face, two pixels deep: hair there showed as a black
    # cheek when the locks swing.
    # The hair is black (2) on every face and on both layers, and the two other tones are nothing but two levels of shine:
    # K in the middle, J where it fades. All around the head one bright band, row 3, and a fainter, shorter one below it;
    # on the crown the same two from ear to ear, as on Rose; on her long hair the shine lies on the strands, two rows in J.
    # The user's rules: black must dominate (with a brighter raised layer, or with light strands all over, the hair looked
    # grey and busy), and hair, ears and skirt share the same three tones, 2, J and K. K must
    # still read as black. In an earlier design with more light hair 5 (#56555e), about as light as K is now, looked like a
    # faded grey, and tints of blue or violet like a new colour; K went up to its present value later, at the user's wish.
    # The fringe is swept to one side: parted over the left eye, getting longer towards the right temple, and
    # lying over the inner lash of the right eye (the user: cover them freely, as long as the hair looks good). The
    # forehead shows as one slanting gap: two gaps read as a second pair of eyebrows, an even fringe looked dull. The two
    # upper corners of the raised fringe are left off, which rounds it. It is black but
    # for the two pixels under the lock between the ears, in the rim's colour (K, here Q), and the tip on the row of the
    # lashes (J): a black tip ran together with them. The side
    # locks end in a raised tip that curls in over the cheek, below the eye; the blush is under it, out to the corner of
    # the jaw, and shows when the hair swings. Higher up, over the corner of the eye, a raised tip breaks the app's
    # blink, whose lids skip covered pixels.
    # Each eye is 2x2 with two lash pixels across its top and two down its outer side; the upright ones sit under the
    # side locks and show when the hair swings.
    # The app takes the commonest colour on rows 2-7 of the face as the skin tone (src/faces.js, toneOf): keep every
    # hair colour there below the 8 pixels of 's', hence M, N and Q. Blinking skips what the outer
    # layer covers: hair on row 4 (the lashes) does no harm, as they drop two rows, but keep it off the eyes, rows 5-6.
    ('front', 'base'): 'KrK11KrK KnK11KnK 22222222 22rrrr22 2LLrrLL2 LwBssBwL LWCssCWL ppsssspp'.replace('.', 's'),
    ('front', 'outer'): '........ ...22... .22QQ22. MMMMM.MM N.JJ...N N......N K......K KK....KK',
    ('right', 'base'): '2222222K 2222222K 22222222 2JKKKKJ2 22JJJJ22 222222rs 222222rs 222222rs',
    ('right', 'outer'): '22...... 22...... 22....2K 2JK...JK 22J..J2K 22....2K .2....2K ..2..22.',
    ('left', 'base'): 'K2222222 K2222222 22222222 2JKKKKJ2 22JJJJ22 sr222222 sr222222 sr222222',
    ('left', 'outer'): '......22 ......22 K2....22 KJ...KJ2 K2J..J22 K2....22 K2....2. .22..2..',
    ('back', 'base'): '22222222 22222222 22222222 2JKKKKJ2 22JJJJ22 22222222 22222222 22222222',
    ('back', 'outer'): '22....22 22....22 22....22 2JK..KJ2 22J..J22 22....22 22....22 .2....2.',
    ('top', 'base'): '22222222 22JJJJ22 22222222 22222222 2JKKKKJ2 22222222 2K2222K2 KKK22KKK',
    ('top', 'outer'): '22....22 22....22 ........ ........ ........ ........ ........ .K....K.',
    ('bottom', 'base'): '11111111 12222221 12222221 11111111 2rrrrrr2 2rrrrrr2 rrrrrrrr rrrrrrrr',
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
