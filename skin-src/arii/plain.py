"""Builds the set-aside versions of the two skins, next to the real ones: skins/arii-plain.png (no chain and no badges
on the skirt, a deeper, warm beige jacket, blacker shine in the hair, a switch on the right sock) and
skins/ope-watson-warm.png (his coat in the same beige, brighter gold).

    python plain.py [output folder]

Only what differs from build.py and ../ope-watson/build.py is written here. The user kept these on 2026-12-27, after trying
to calm Arii's colours, and went back to the version with the jewellery and the bow for the app and the website.
"""
import importlib.util, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name, *path):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, *path))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def arii():
    cat = load('arii', 'build.py')
    cat.PALETTE.update(e='#e3cbaf', f='#dabfa2', j='#c7a487')
    # Her blacks have other parts here than in build.py (the user's design): J, right next to the main black, is the shine
    # of the hair, which melts into it, and takes turns with the main black in the single columns of the skirt's plaid, as in
    # build.py; K, darker than there (at #45444e the ears looked like a grey mouse's) but clear of the main black, is the
    # ears' rims and the plaid's light pairs
    cat.PALETTE.update(J='#33323a', K='#3d3c44')
    cat.BODY['front', 'base'] = ('22EnnE22 22AAAA22 22EFFE22 22EAAE22 2AAEEAA2 f2AAAA2f fEAAAAEf '
                                 'j2J22J2j KK2KK2KK 22J22J22 KK2KK2KK s2J22J2s')
    # The shine of the hair on the crown, the sides and the back is laid out pixel by pixel by the user: ask before moving a
    # strand
    cat.HEAD.update({
        ('top', 'base'): '22222222 22J2JJ22 22222222 2J2JJ2J2 22222222 J2J22J2J 22222222 KK2222KK',
        ('left', 'base'): 'K2222222 K22JJJ22 K22J222J 222J2J2J 222J2J2J 222JJJ22 22222222 22222222',
        ('left', 'outer'): '......22 K2....22 K22....J ........ 2J2..... 2J2....2 222....2 .22.....',
        ('back', 'base'): '22222222 222JJJ2J 2J2J2J2J 2J2JJJ2J 2J2J2222 2J2J22J2 222222J2 22222222',
        ('back', 'outer'): '22....22 2......J 2J....2J .J....2. .J....2. 2J....J2 2......2 .2....2.',
        ('right', 'base'): '2222222K 22JJJ22K 222J222K 2J2J2222 2J2J2222 2J2J2222 2J222222 22222222',
        ('right', 'outer'): '22...... 22....2K 2....22K ........ .....J22 2....J22 2....222 .....22.',
    })
    for key in (('front', 'base'), ('front', 'outer'), ('top', 'outer')):   # J is only the ears there
        cat.HEAD[key] = cat.HEAD[key].replace('J', 'K')
    img = cat.build()
    # a switch on the outside of the right sock, one row below its rim (the user's idea): two pixels side by side, flat, the
    # front one in the blouse's white, the back one in the bow's dark red
    cat.paint(img, 'right leg', {('right', 'base'): '.... .... .... .... .8A.' + ' ....' * 7})
    return img


def ope():
    man = load('ope', '..', 'ope-watson', 'build.py')
    man.cat.PALETTE.update(a='#e3cfb6', b='#d9c1a7', c='#c7a88b', d='#a37d65', G='#ffdc5e', g='#f5c03c', h='#d29330')
    return man.build('ope-watson.png')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'skins')
    os.makedirs(out, exist_ok=True)
    for name, build in (('arii-plain.png', arii), ('ope-watson-warm.png', ope)):
        build().save(os.path.join(out, name))
        print('saved', os.path.normpath(os.path.join(out, name)))
