"""Builds the skins of the detective Ope Watson, the partner of Arii, the detective cat: skins/ope-watson.png (cream
coat), -vest.png (no coat) and -black.png (black coat). 64x64, 4 px arms.

    python build.py [output folder]

Drawn the same way as ../detective-cat/build.py, which explains the letters, and with its palette (black hair, red eyes),
its sleeve and its shoes, so that the two belong together. From his picture on the website: the red tie and its gold
clip. The monocle is worn the way the Shinigami skin wears one: a raised pale lens over the left eye.
"""
import importlib.util, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'skins')
spec = importlib.util.spec_from_file_location('detective_cat', os.path.join(HERE, '..', 'detective-cat', 'build.py'))
cat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cat)

HEAD = {
    # Like hers, the hair is raised along the upright edges of the head and sunk (and darker) in the middle of each side,
    # of the back, of the crown and above the fringe. The fringe is swept to one side and parted over his left eye. The
    # corners of the block stay flat and the ring on the crown is closed in front and behind: a round head, not two horns.
    # Short hair: the ears, the jaw and the nape are bare.
    # The outer layer stays off columns 1-2 and 5-6 of rows 4-6 (blinking); on his left the MONOCLE covers the eye.
    ('front', 'base'): '22211222 23211232 23321r32 2332rr23 2LLrrLL2 2WBssBW2 sWCssCWs ssssssss',
    ('front', 'outer'): '........ .45..43. 34543.45 4543..34 4......3 5......4 3......5 ........',
    ('right', 'base'): '22222222 22211222 32111123 32111123 3211ss23 2211rn12 2111rsss 111rssss',
    ('right', 'outer'): '........ .3....4. 45....35 354..453 45....54 34.....3 .4...... ........',
    ('left', 'base'): '22222222 22211222 32111123 32111123 32ss1123 21nr1122 sssr1112 ssssr111',
    ('left', 'outer'): '........ .3....4. 54....53 354..453 54....45 4.....34 ......3. ........',
    ('back', 'base'): '22222222 22211222 32111123 32111123 32111123 22111122 21111112 rr1111rr',
    ('back', 'outer'): '........ .3....3. 35....53 454..345 354..453 45....54 .4....3. ........',
    ('top', 'base'): '22222222 22222222 23211232 23211232 23211232 23211232 23211232 22211222',
    ('top', 'outer'): '........ ..3443.. .34..43. .43..34. .34..43. .34..43. ..4334.. ........',
    ('bottom', 'base'): '11111111 12222221 1rrrrrr1 rrrrrrrr rrrrrrrr rrrrrrrr rrrrrrrr rrrrrrrr',
}
# The lens is see-through in Minecraft (LENS_ALPHA) and solid in the app, which therefore never blinks that eye. The brow
# above it has to be raised too, or it would vanish at every blink. The chain runs down and back to the ear.
MONOCLE = {
    ('front', 'outer'): '........ ........ ........ ........ .....LL. .....Ww. .....ww. ......g.',
    ('left', 'outer'): '........ ........ ........ ........ ........ ........ .g...... h.......',
}
LENS, LENS_ALPHA = [(5, 5), (6, 5), (5, 6), (6, 6)], 191   # column, row on the front of the head
VEST = {   # shirt, tie, waistcoat with a watch chain
    ('front', 'base'): 'aacnncaa aab77baa kab67bak kkb67bkk lkk67kkl llk78kll mlkkkklm llkkkkll mlkkkklm llkkkkll mmmmmmmm lllkklll',
    ('front', 'outer'): '.aa..aa. ...67... m..67..m qm.Gg.mq .q.67.q. ........ .g....g. ..h..h.. ...gh... q......q ........ ........',
    ('right', 'base'): 'aaaa aaaa kbbk kkkk llll mlml llll mlml llll llll mmmm llll',
    ('left', 'base'): 'aaaa aaaa kbbk kkkk llll lmlm llll lmlm llll llll mmmm llll',
    ('back', 'base'): 'aabbbbaa abbbbbba kkkkkkkk lkkkkkkl mlkkkklm llkmmkll mlkkkklm llkkkkll mlkkkklm llkkkkll mmmmmmmm lllkklll',
    ('back', 'outer'): '.bbbbbb. ........ m......m q......q ........ ..q..q.. ...qq... ........ ........ q......q ........ ........',
    ('top', 'base'): 'aaaaaaaa aannnnaa aannnnaa aaannaaa', ('bottom', 'base'): 'kkkkkkkk kkkkkkkk kkkkkkkk kkkkkkkk',
}
COAT = {   # open, over a white shirt and the waistcoat; the back has a storm flap, a belt and a vent
    ('front', 'base'): 'baWnnWab baW77Wab bbW67Wbb bbW67Wbb bbk67kbb bbk78kbb bbkkkkbb bbkkkkbb bbkkkkbb bbkkkkbb bbmmmmbb bbllllbb',
    ('front', 'outer'): 'aW....Wa ba.67.ab ba.67.ab bd.Gg.db bb.67.bb ab....ba abg..gba ab.hh.ba dd....dd ab....ba ab....ba ab....ba',
    ('right', 'base'): 'bbbb bbbb bbbb bbbb bbbb bbbb bbbb cccc bbbb bbbb bbbb bbbb',
    ('left', 'base'): 'bbbb bbbb bbbb bbbb bbbb bbbb bbbb cccc bbbb bbbb bbbb bbbb',
    ('back', 'base'): 'bbbbbbbb bbbbbbbb bbbbbbbb cccccccc bbbbbbbb bbbbbbbb bbbbbbbb cccccccc bbbccbbb bbbccbbb bbbccbbb bbbccbbb',
    ('back', 'outer'): 'aaaaaaaa abbbbbba abbbbbba cccccccc b......b b......b b......b cdccccdc b......b bb....bb bb....bb bb....bb',
    ('top', 'base'): 'aaaaaaaa aannnnaa aannnnaa aaannaaa', ('bottom', 'base'): 'kkkkkkkk kkkkkkkk kkkkkkkk kkkkkkkk',
}
BLACK_COAT = {   # gold along the opening and the hem, over the cream shirt
    ('front', 'base'): 'kaannaak kab77bak kka67akk kkb67bkk kka67akk kkb78bkk kkaaaakk kkaaaakk kkaaaakk kkbaabkk kkmmmmkk kkllllkk',
    ('front', 'outer'): 'maa..aam mm.67.mm lq.67.ql lg.Gg.gl lg.67.gl lg....gl lg....gl lg....gl lg....gl lg....gl lg....gl lg....gl',
    ('right', 'base'): 'llll llll llll llll llll llll llll kkkk llll llll llll llll',
    ('left', 'base'): 'llll llll llll llll llll llll llll kkkk llll llll llll llll',
    ('back', 'base'): 'llllllll llllllll llllllll kkkkkkkk llllllll llllllll llllllll kkkkkkkk lllkklll lllkklll lllkklll lllkklll',
    ('back', 'outer'): 'mmmmmmmm mllllllm mllllllm qqqqqqqq l......l l......l l......l mgmmmmgm l......l ll....ll ll....ll ll....ll',
    ('top', 'base'): 'kkkkkkkk kknnnnkk kknnnnkk kkannakk', ('bottom', 'base'): 'kkkkkkkk kkkkkkkk kkkkkkkk kkkkkkkk',
}
LEG = {   # the right one; trousers with a raised hem, black socks, her shoes
    ('front', 'base'): 'lllk lmlk lmlk lmlk lmlk lmlk lmlk lmlk lmlk kkkk xxxx xxxx',
    ('front', 'outer'): '.... .... .... .... .... .... .... .... qqqm .... xyyx xzzx',
    ('right', 'base'): 'llll llll llll llll llll llll llll llll llll kkkk xxxx xxxx',
    ('right', 'outer'): '.... .... .... .... .... .... .... .... qqqq .... xxxx xxyx',
    ('left', 'base'): 'kkkk kkkk kkkk kkkk kkkk kkkk kkkk kkkk kkkk kkkk xxxx xxxx',
    ('left', 'outer'): '.... .... .... .... .... .... .... .... .... .... xxxx xxxx',
    ('back', 'base'): 'klll klll klll klll klll klll klll klll klll kkkk xxxx xxxx',
    ('back', 'outer'): '.... .... .... .... .... .... .... .... mqqq .... xyyx xxxx',
    ('top', 'base'): 'kkkk kkkk kkkk kkkk', ('bottom', 'base'): 'xxxx xxxx xxxx xxxx', ('bottom', 'outer'): 'xxxx xxxx xxxx xxxx',
}
COAT_TAIL = {   # the coat over the thighs
    ('front', 'outer'): 'ab.. ab.. ab.. ab.. bb.. cc.. .... .... .... .... .... ....',
    ('right', 'outer'): 'bbbb bbbb bbbb bbbb bbbb cccc .... .... .... .... .... ....',
    ('back', 'outer'): 'cbbb cbbb cbbb cbbb cbbb dccc .... .... .... .... .... ....',
}
BLACK_COAT_TAIL = {
    ('front', 'outer'): 'lg.. lg.. lg.. lg.. lg.. hh.. .... .... .... .... .... ....',
    ('right', 'outer'): 'llll llll llll llll llll hhhh .... .... .... .... .... ....',
    ('back', 'outer'): 'klll klll klll klll klll hhhh .... .... .... .... .... ....',
}
BLACK_ARM = {(side, sheet): ' '.join(r.translate(str.maketrans('abc', 'lkk')) if sheet == 'base' and i < 8 else r for i, r in enumerate(rows.split()))
             for (side, sheet), rows in cat.ARM.items() if side != 'top'} | {('top', 'base'): 'llll llll llll llll'}

OUTFITS = {   # file: body, arm, layers of the leg
    'ope-watson.png': (COAT, cat.ARM, [LEG, COAT_TAIL]),
    'ope-watson-vest.png': (VEST, cat.ARM, [LEG]),
    'ope-watson-black.png': (BLACK_COAT, BLACK_ARM, [LEG, BLACK_COAT_TAIL]),
}


def build(name='ope-watson.png'):
    body, arm, legs = OUTFITS[name]
    img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    for part, sides in [('head', HEAD), ('head', MONOCLE), ('body', body), ('right arm', arm), ('left arm', cat.mirrored(arm))]:
        cat.paint(img, part, sides)
    for sides in legs:
        cat.paint(img, 'right leg', sides)
        cat.paint(img, 'left leg', cat.mirrored(sides))
    x, y = cat.area('head', 'front', 'outer')[:2]
    for c, r in LENS:
        img.putpixel((x + c, y + r), img.getpixel((x + c, y + r))[:3] + (LENS_ALPHA,))
    # What the app takes for the skin tone, as in ../detective-cat/build.py.
    face = [img.getpixel((40 + c, 8 + r)) if img.getpixel((40 + c, 8 + r))[3] else img.getpixel((8 + c, 8 + r)) for r in range(2, 8) for c in range(8)]
    tone = '#%02x%02x%02x' % max(face, key=face.count)[:3]
    assert tone == cat.PALETTE['s'], f'the app would take {tone} for the skin tone'
    return img


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else OUT
    os.makedirs(out, exist_ok=True)
    for name in OUTFITS:
        build(name).save(os.path.join(out, name))
        print('saved', os.path.normpath(os.path.join(out, name)))
