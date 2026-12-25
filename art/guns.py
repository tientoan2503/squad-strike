"""The weapons. Run with
  Blender -b --factory-startup -P art/guns.py -- [ids...]     writes public/guns/<id>.json and three textures each.
GUN_OUT and GUN_SIZE in the environment change the folder and the texture size.
"""
import bpy, math, os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import numpy as np
from gunkit import *

# c colour, r roughness, m metalness, wear how readily it chips, edge how much edges lighten, under what shows below, um whether that is metal
BASE = dict(
    poly=dict(c=0x2a2e33, r=.60, m=0, wear=.12, under=0x565c63, um=0, grain=.10, tex=.00007),
    metal=dict(c=0x3b4047, r=.40, m=.80, wear=.45, under=0xa3a8ae),
    steel=dict(c=0x9aa0a6, r=.30, m=1, wear=.2, under=0xd0d4d8, scr=.8),
    rubber=dict(c=0x1b1d20, r=.88, m=0, wear=0, edge=.35, grain=.12, tex=.0001),
    white=dict(c=0xe9ebe6, r=.55, m=0, wear=.3),
    brass=dict(c=0xc99a4a, r=.28, m=1, wear=.1, under=0xe6c98a),
    lens=dict(c=0x2c4a78, r=.08, m=.55, wear=0, edge=0, grain=0, scr=0, tex=0),
    glint=dict(c=0x9cc4f0, r=.10, m=.3, wear=0, edge=0, grain=0, scr=0, tex=0),
    dark=dict(c=0x0c0d0f, r=.9, m=0, wear=0, edge=0),
)


def shell(c, **k): return dict(c=c, r=.47, m=.05, wear=.55, under=0x8b9095, edge=.55, grain=.05) | k


# ---------------------------------------------------------------- shared pieces

def grip(g, mat='rubber', f=0):
    out = lambda q: poly((-.036 + f, .038), (.020 + f, .038), (.017 + f, .010, .010), (.010 + f, -.014, .012), (.006 + f, -.040, .014), (-.017 + f, -.092, .006), (-.060 + f, -.088, .008), (-.062 + f, -.078, .006), (-.037 + f, -.022, .016), (-.043 + f, .008, .010))
    g.part('grip', lambda q: prism(out(q), .034, rim=.0095, rseg=6 if q else 2), mat, bevel=.001, uvk=.72, lo_bevel=False)
    # Fine diamond pattern where the palm sits.
    def scales(P, N):
        x, fo, u = P.T
        a, b = (fo * .9 + u * .42) * 520, (fo * .42 - u * .9) * 520
        k = (abs((a + b) % 2 - 1) + abs((a - b) % 2 - 1)) / 2
        area = step(-.082, -.074, u) * (1 - step(-.004, .004, u)) * (abs(N[:, 0]) > .5)
        return (k - .5) * .0011 * area
    g.bump(scales, 'grip')
    g.part('guard', lambda q: prism(strap_line(curve([(.012 + f, .004), (.022 + f, -.012), (.048 + f, -.013), (.063 + f, .004), (.066 + f, .032)], 20 if q else 10), .0045), .013), 'poly', bevel=.0012, uvk=.7)
    g.part('trigger', lambda q: prism(strap_line(curve([(.036 + f, .034), (.031 + f, .016), (.039 + f, .000)], 12 if q else 6), .0055), .008), 'accent', bevel=.0012, uvk=.6)


def rail(g, f0, f1, u, mat='poly', name='rail', pitch=.0135, w=.0215):
    n = round((f1 - f0) / pitch)
    comb = [(f0, u)]
    for i in range(n):
        a = f0 + i * pitch
        comb += [(a + .0024, u + .0008), (a + .0024, u + .0062), (a + .0105, u + .0062), (a + .0105, u + .0008)]
    comb += [(f0 + n * pitch, u + .0008), (f0 + n * pitch, u - .004), (f0, u - .004)]
    g.part(name, lambda q: prism(comb, w), mat, bevel=.0009, lo_bevel=False, uvk=.85)


def tube(prof, u, x=0, lo=16, hi=48, **k): return lambda q: lathe(prof, u, x, hi if q else lo, **k)


def reflex(g, f, u, kind='arch', c=0xff3a24, mat='poly'):
    """Red dot sight. Returns where the eye lines up. f: middle of the window, u: top of the rail."""
    eye = u + .046
    if kind == 'arch':
        g.part('sightbase', lambda q: prism(poly((f - .038, u), (f + .034, u), (f + .034, u + .008), (f + .026, u + .017, .004), (f - .024, u + .017, .004), (f - .038, u + .009)), .036, rim=.003), mat, bevel=.0012)
        outer = [(-.0305, 0), (.0305, 0), (.0305, .042), (.0205, .058), (-.0205, .058), (-.0305, .042)]
        inner = [(-.0262, .004), (.0262, .004), (.0262, .0402), (.0188, .0535), (-.0188, .0535), (-.0262, .0402)]
        g.part('hood', lambda q: bar([(x, u + .014 + y) for x, y in outer], f - .017, f + .021), mat,
               cut=[lambda q: bar([(x, u + .014 + y) for x, y in inner], f - .05, f + .05),
                    lambda q: box(.1, .06, .03, 0, u + .078, f - .026, rx=.62),
                    lambda q: box(.1, .05, .02, 0, u + .030, f + .031, rx=-.32)], bevel=.0011)
        g.part('sightknob', lambda q: lathe([(.030, .0075), (.0375, .0075), (.0385, .0062)], u + .014 + .012, 0, 24 if q else 10, axis='x', at=f - .002), 'metal', bevel=.0006, uvk=.6)
        g.screw(f - .012, u + .0095, .0030, 'lr', 'sightbase')
        g.screw(f + .012, u + .0095, .0030, 'lr', 'sightbase')
        g.plain('glass', 0x9fd6e8, lambda q: bar([(x, u + .014 + y) for x, y in inner], f + .012, f + .0135), 0)
    elif kind == 'ring':
        g.part('sightbase', lambda q: prism(poly((f - .026, u), (f + .026, u), (f + .026, u + .010), (f + .014, u + .022), (f - .014, u + .022), (f - .026, u + .010)), .026, rim=.003), mat, bevel=.0012)
        R = .0262
        g.part('hood', lambda q: lathe([(f - .020, R + .0032), (f - .017, R + .0046), (f + .012, R + .0046), (f + .019, R + .0030)], eye, 0, 64 if q else 28), mat, cut=[lambda q: lathe([(f - .05, R), (f + .05, R)], eye, 0, 64 if q else 28)], bevel=.0008)
        g.part('sightknob', lambda q: merge(lathe([(R + .002, .0070), (R + .0115, .0070), (R + .0125, .0058)], eye, 0, 24 if q else 10, axis='x', at=f - .002), lathe([(eye + R + .002, .0062), (eye + R + .0075, .0062)], 0, 0, 24 if q else 10, axis='u', at=f - .002)), 'metal', bevel=.0006, uvk=.6)
        g.screw(f, u + .012, .0034, 'lr', 'sightbase')
        g.plain('glass', 0x9fe8c0, lambda q: lathe([(f + .008, R), (f + .0095, R)], eye, 0, 28), 0)
    else:  # an open frame that leans forward
        g.part('sightbase', lambda q: prism(poly((f - .040, u), (f + .030, u), (f + .030, u + .010, .003), (f + .012, u + .0165, .004), (f - .030, u + .0165, .004), (f - .040, u + .008)), .040, rim=.004), mat, bevel=.0012)
        outer = [(-.0310, 0), (.0310, 0), (.0310, .030), (.0265, .0555), (-.0265, .0555), (-.0310, .030)]
        inner = [(-.0272, .005), (.0272, .005), (.0272, .0290), (.0232, .0518), (-.0232, .0518), (-.0272, .0290)]
        g.part('hood', lambda q: bar([(x, u + .013 + y) for x, y in outer], f + .002, f + .012), mat, cut=[lambda q: bar([(x, u + .013 + y) for x, y in inner], f - .05, f + .05)], bevel=.0011)
        g.part('hoodfoot', lambda q: both(lambda s: prism(poly((f - .026, u + .012), (f + .010, u + .012), (f + .010, u + .036), (f + .003, u + .036)), .0040, s * .0291)), mat, bevel=.0009)
        g.screw(f - .016, u + .008, .0032, 'lr', 'sightbase')
        g.plain('glass', 0xb9a4f0, lambda q: bar([(x, u + .013 + y) for x, y in inner], f + .006, f + .0072), 0)
    g.plain('glow', c, lambda q: lathe([(f + .0100, .0011), (f + .0104, .0011)], eye, 0, 12), 0)
    return (0, eye, -f)


def scope(g, f, u, L, r, mat='poly'):
    """Telescope over a rail at height u. L: overall length. Returns the eye point."""
    c = u + r + .020
    a, b = f - L / 2, f + L / 2
    prof = [(a, r * .80), (a + .004, r * .98), (a + L * .16, r * .98), (a + L * .22, r * .70), (f - .024, r * .70), (f - .020, r * .84), (f + .020, r * .84), (f + .024, r * .70), (b - L * .30, r * .70), (b - L * .20, r * 1.16), (b - .004, r * 1.16), (b, r * 1.06)]
    g.part('scope', tube(prof, c, lo=24, hi=72), mat, bevel=.0011, angle=20,
           cut=[lambda q: lathe([(a - .01, r * .80), (a + .010, r * .74)], c, 0, 72 if q else 24), lambda q: lathe([(b - .016, r * .98), (b + .01, r * 1.02)], c, 0, 72 if q else 24)])
    g.part('glassback', tube([(a + .008, r * .78), (a + .012, r * .78)], c, lo=24), 'lens', bevel=0)
    g.part('glassfront', tube([(b - .018, r * 1.0), (b - .013, r * 1.0)], c, lo=24), 'lens', bevel=0)
    g.paint('glint', lambda f, uu, x: (np.hypot(x, uu - c) < r * .72) & (np.hypot(x - r * .20, uu - c + r * .22) > r * .74), ('glassback', 'glassfront'))
    g.part('dials', lambda q: merge(lathe([(c + r * .7, r * .48), (c + r * 1.30, r * .48), (c + r * 1.36, r * .40)], 0, 0, 40 if q else 14, axis='u', at=f), lathe([(r * .7, r * .48), (r * 1.30, r * .48), (r * 1.36, r * .40)], c, 0, 40 if q else 14, axis='x', at=f), lathe([(-r * 1.30, r * .48), (-r * .7, r * .48)], c, 0, 40 if q else 14, axis='x', at=f)), 'metal', bevel=.0008)
    def knurl(P, N):
        x, fo, uu = P.T
        d1, d2 = np.hypot(x, fo - f), np.hypot(uu - c, fo - f)
        up = np.where(uu - c > abs(x), np.arctan2(x, fo - f), np.arctan2(uu - c, fo - f))
        side = np.where(uu - c > abs(x), abs(N[:, 2]) < .5, abs(N[:, 0]) < .5)
        return np.cos(up * 22) * .00035 * side
    g.bump(knurl, 'dials')
    g.bump(lambda P, N: np.where((P[:, 1] > a + L * .05) & (P[:, 1] < a + L * .15), np.cos(np.arctan2(P[:, 0], P[:, 2] - c) * 34) * .0004, 0), 'scope')
    for i, s in enumerate((-1, 1)):
        m = f + s * L * .145
        g.part(f'ring{i}', lambda q, m=m: merge(lathe([(m - .009, r * .70 + .0052), (m + .009, r * .70 + .0052)], c, 0, 48 if q else 20), prism(poly((m - .011, u - .001), (m + .011, u - .001), (m + .009, c - r * .3), (m - .009, c - r * .3)), .019)), 'metal', bevel=.001)
        g.part(f'clamp{i}', lambda q, m=m: box(.030, .011, .020, 0, u + .004, m), 'metal', bevel=.0014)
        g.screw(m, u + .004, .0034, 'lr', f'clamp{i}')
    g.seam(b - L * .19, only='scope')
    g.seam(a + L * .17, only='scope')
    return (0, c, -a)


def brake(g, f0, f1, u, r, ports=3, mat='metal', lean=.004):
    n = f1 - f0
    cuts = [lambda q, i=i: prism([(p[0], p[1]) for p in slots(f0 + n * .22, f1 - n * .10, ports, u - r * .5, u + r * .5, lean, .45, .0012)[i]], .2) for i in range(ports)]
    g.part('brake', lambda q: bar([(x * 1.0, u + y) for x, y in ring(0, 0, r / math.cos(math.pi / 8), 8, math.pi / 8)], f0, f1), mat, bevel=.0014,
           cut=cuts + [lambda q: lathe([(f1 - .02, r * .52), (f1 + .02, r * .52)], u, 0, 40 if q else 14)])
    g.part('brakecore', tube([(f0 + .004, r * .62), (f1 - .019, r * .62)], u, lo=10), 'dark', bevel=0, uvk=.4)
    g.part('brakenut', tube([(f0 - .008, r * .80), (f0 + .001, r * .80)], u, lo=16), 'steel', bevel=.0008, uvk=.7)


def pad(g, f, u0, u1, w=.036, t=.018, lean=0):
    """Rubber butt pad ending at f (the rear)."""
    g.part('pad', lambda q: prism(poly((f, u0, .006), (f + t, u0 + .002), (f + t + lean, u1 - .002), (f + lean, u1, .006)), w, rim=.005, rseg=3 if q else 1), 'rubber', bevel=.001)
    n = 7
    for i in range(n):
        y = u0 + (u1 - u0) * (i + 1) / (n + 1)
        g.line([(f - .01, y), (f + t * .6, y)], 'lr', .0024, 'pad')
    g.bump(lambda P, N: -(1 - step(.0006, .0014, abs((P[:, 2] - u0) % ((u1 - u0) / (n + 1)) - 0))) * .0007 * (N[:, 1] < -.5), 'pad')


# ---------------------------------------------------------------- weapons

def ar():
    """Diều Hâu: an olive shell with a hooked beak at the front."""
    m = BASE | dict(shell=shell(0x6d7350), shell2=shell(0x474c38), accent=shell(0xe8742c, wear=.3))
    g = Gun('ar', muzzle=(0, .062, -.612), gripL=(0, .015, -.30), home=(0, 0, -.1))
    g.fade = lambda f, u, x: 1.08 - .16 * step(-.1, .42, f)
    grip(g)
    g.part('core', lambda q: bar(octa(.040, .030, .097, .5, .3), -.116, .205), 'metal')
    g.part('lower', lambda q: prism(poly((-.140, .056), (-.128, .036, .006), (-.030, .022, .01), (.030, .026), (.060, .026), (.064, -.014, .004), (.140, -.020, .004), (.146, .030), (.168, .034), (.176, .056)), .044, rim=.004), 'poly', cut=[lambda q: box(.031, .08, .066, 0, -.02, .100)])
    side = lambda q: poly((-.158, .066), (-.140, .050), (-.020, .046), (.020, .034), (.156, .034), (.196, .058), (.178, .0985), (-.120, .0985), (-.158, .084))
    g.part('shell', lambda q: prism(side(q), .0535, rim=.0105, where=lambda f, u: u > .07), 'shell',
           cut=[lambda q: prism(poly((-.012, .066, .003), (.066, .066, .003), (.074, .088, .003), (-.012, .088, .003)), .03, .030),
                lambda q: prism(poly((-.052, .073, .002), (.092, .073, .002), (.092, .0835, .002), (-.052, .0835, .002)), .03, -.0335)])
    g.part('port', lambda q: prism(poly((-.010, .068), (.066, .068), (.071, .086), (-.010, .086)), .004, .0215), 'steel', bevel=.0008)
    g.part('cheek', lambda q: both(lambda s: prism(poly((.084, .040), (.150, .040), (.182, .060), (.172, .080), (.112, .080)), .003, s * .0268)), 'shell2', bevel=.0010)
    g.part('hinge', lambda q: lathe([(-.0258, .0055), (.0258, .0055)], .044, 0, 32 if q else 12, axis='x', at=.158), 'metal', bevel=.0008)
    g.part('switch', lambda q: both(lambda s: merge(lathe([(min(s * .021, s * .0268), .0062), (max(s * .021, s * .0268), .0062)], .036, 0, 32 if q else 12, axis='x', at=-.012), box(.0035, .0052, .020, s * .0268, .034, -.004, rx=-.35))), 'metal', bevel=.0008, uvk=.8)
    # Fore-end: dark spine, painted jaw below, beak in front
    g.part('fore', lambda q: bar(octa(.047, .034, .096, .5, .45), .200, .405), 'poly',
           cut=[lambda q, s=s: prism(s, .2) for s in slots(.226, .400, 5, .066, .083, .010, .34)] + [lambda q: lathe([(.15, .0165), (.5, .0165)], .062, 0, 48 if q else 16)])
    g.part('jaw', lambda q: prism(poly((.198, .031), (.385, .029, .004), (.440, .050, .003), (.446, .064), (.428, .086, .004), (.406, .098), (.396, .098), (.404, .060, .008), (.380, .050, .006), (.226, .050, .004), (.206, .058)), .0535, rim=.007), 'shell', cut=[lambda q: lathe([(.15, .0165), (.5, .0165)], .062, 0, 48 if q else 16)])
    g.part('stop', lambda q: prism(poly((.306, .032), (.352, .032), (.346, .010, .004), (.330, .004, .004)), .024, rim=.004), 'rubber')
    g.part('inner', tube([(.19, .0125), (.43, .0125)], .062, lo=12), 'metal', bevel=0, uvk=.5)
    g.part('barrel', tube([(.420, .0105), (.448, .0105), (.450, .0135), (.466, .0135), (.468, .0098), (.536, .0098)], .062), 'metal', bevel=.0007, angle=25)
    brake(g, .537, .612, .062, .0185, 3)
    rail(g, -.090, .400, .0985)
    # Stock: open frame on a tube
    g.part('tube', tube([(-.300, .0145), (-.150, .0145)], .066, lo=14), 'metal', bevel=.0006)
    g.part('stock', lambda q: prism(poly((-.170, .046, .004), (-.176, .090, .006), (-.286, .094, .004), (-.288, -.040, .004), (-.256, -.042, .008), (-.224, .020, .012)), .040, rim=.007, rseg=1), 'shell',
           cut=[lambda q: prism(poly((-.198, .040, .004), (-.270, .040, .004), (-.270, -.012, .004), (-.252, -.012, .006), (-.226, .026, .006)), .1), lambda q: both(lambda s: prism(poly((-.186, .058, .003), (-.274, .058, .003), (-.274, .076, .003), (-.186, .076, .003)), .006, s * .020))])
    g.part('collar', lambda q: bar(octa(.044, .042, .097, .6), -.180, -.1575), 'metal')
    pad(g, -.304, -.046, .096)
    # Moving parts
    mag = lambda q: [*curve([(.058, .030), (.061, -.040), (.078, -.105), (.104, -.158)], 16 if q else 7), *curve([(.166, -.134), (.146, -.086), (.134, -.036), (.132, .030)], 16 if q else 7)]
    g.part('magbody', lambda q: prism(mag(q), .0275, rim=.0035), 'poly', group='mag', bevel=.001)
    g.part('magfoot', lambda q: prism(poly((.096, -.154), (.166, -.126), (.174, -.142, .004), (.102, -.171, .004)), .034, rim=.004), 'accent', group='mag')
    for i in range(5): g.line([(.060 + i * .006 + .012 * (i / 4) ** 2, -.038 - i * .023), (.136 + i * .006 + .012 * (i / 4) ** 2, -.024 - i * .023)], 'lr', .0022, 'magbody')
    g.part('handle', lambda q: merge(box(.020, .0085, .013, -.033, .078, .030), lathe([(-.046, .0068), (-.036, .0068)], .078, 0, 28 if q else 10, axis='x', at=.030)), 'metal', group='bolt', bevel=.0012)
    g.part('slide', lambda q: box(.004, .0085, .118, -.0235, .078, .020), 'steel', group='bolt', bevel=.0006)
    sight = reflex(g, .046, .1047, 'arch')
    # Livery
    g.paint('accent', lambda f, u, x: abs(f + u * .55 - .164) < .0035, 'shell')
    g.paint('shell2', lambda f, u, x: (f + u * .55 > .1675) & (f + u * .55 < .181), 'shell')
    g.paint('accent', lambda f, u, x: abs(f - .412 + (u - .06) * .5) < .0032, 'jaw')
    g.seam(-.085, only='shell', lean=-.25)
    g.line([(-.136, .060), (-.075, .057)], 'lr', only='shell')
    g.screw(-.146, .074, .0040, 'lr', 'shell')
    g.screw(.104, .043, .0036, 'lr', 'shell')
    g.screw(.214, .041, .0034, 'lr', 'jaw')
    g.screw(.372, .040, .0034, 'lr', 'jaw')
    g.screw(-.274, .084, .0034, 'lr', 'stock')
    g.text('07', .006, .0505, .0165, 'l', 'white', 'shell')
    g.text('07', -.030, .0505, .0165, 'r', 'white', 'shell')
    g.text('SQUAD STRIKE', -.030, .0600, .0070, 'l', 'accent', 'shell')
    g.text('SQUAD STRIKE', -.198, .0830, .0070, 'l', 'white', 'stock')
    for i in range(3): g.paint('accent', lambda f, u, x, i=i: (abs(f + abs(u - .0665) * .8 - (-.206 - i * .010)) < .0022) & (abs(u - .0665) < .0062), 'stock')
    g.paint('shell2', lambda f, u, x: f + u * .55 < -.236, 'stock')
    g.places['sight'] = sight
    return g, m


def smg():
    """Ong Vàng: a wasp. Banded abdomen for a barrel shroud, a folding wire stock for legs."""
    m = BASE | dict(shell=shell(0xe2a51c), shell2=shell(0x2a2620, wear=.3), accent=shell(0xf4ead0, wear=.2))
    g = Gun('smg', muzzle=(0, .060, -.385), gripL=(0, -.002, -.235), home=(0, 0, -.13))
    grip(g)
    g.part('core', lambda q: bar(octa(.040, .028, .094, .5, .3), -.088, .215), 'metal')
    g.part('lower', lambda q: prism(poly((-.108, .056), (-.100, .034, .006), (-.034, .024, .008), (.030, .026), (.092, .026), (.096, -.020, .004), (.166, -.020, .004), (.172, .030), (.196, .040), (.200, .056)), .043, rim=.004), 'poly', cut=[lambda q: box(.029, .08, .046, 0, -.02, .131)])
    g.part('shell', lambda q: prism(poly((-.116, .060), (-.098, .046), (-.030, .044), (.010, .036), (.080, .036), (.108, .060), (.094, .0955), (-.090, .0955), (-.116, .082)), .0525, rim=.011, where=lambda f, u: u > .062), 'shell',
           cut=[lambda q: prism(poly((-.010, .062, .003), (.052, .062, .003), (.058, .083, .003), (-.010, .083, .003)), .03, .030)])
    g.part('port', lambda q: prism(poly((-.008, .064), (.052, .064), (.056, .081), (-.008, .081)), .004, .0215), 'steel', bevel=.0008)
    g.part('neck', lambda q: prism(poly((.086, .096), (.104, .062), (.090, .036), (.160, .036), (.206, .046), (.212, .080), (.196, .0955)), .049, rim=.008), 'shell2',
           cut=[lambda q, s=s: prism(s, .2) for s in slots(.122, .192, 3, .056, .076, .008, .5)])
    # Abdomen: five bands, each a little thinner
    n, f0, f1 = 5, .206, .356
    def bands(q):
        prof, w = [(f0 - .004, .020)], (f1 - f0) / n
        for i in range(n):
            a, r = f0 + i * w, .0305 - i * .0014
            prof += [(a + .0005, r - .0050), (a + w * .16, r - .0008), (a + w * .5, r), (a + w * .84, r - .0014), (a + w * .985, r - .0058)]
        return lathe(prof + [(f1 + .004, .016)], .060, 0, 56 if q else 22)
    holes = [lambda q, a=a: lathe([(-.05, .0052), (.05, .0052)], .060, 0, 24 if q else 8, axis='x', at=f0 + (f1 - f0) / n * (a + .5)) for a in (0, 1, 2, 3)]
    g.part('bands', bands, 'shell', cut=holes, bevel=.0009, angle=40)
    g.paint('shell2', lambda f, u, x: np.floor((f - f0) / (f1 - f0) * n) % 2 == 1, 'bands')
    g.part('tip', tube([(f1, .0165), (f1 + .006, .0165), (f1 + .008, .0135), (.386, .0135)], .060), 'metal', bevel=.0009, cut=[lambda q: lathe([(.370, .0075), (.40, .0075)], .060, 0, 32 if q else 12)])
    g.part('fore', lambda q: prism(poly((.206, .036), (.264, .036), (.262, .024, .006), (.254, -.010, .012), (.258, -.050, .008), (.246, -.066, .006), (.222, -.064, .008), (.216, -.040, .012), (.220, -.006, .012), (.212, .020, .006)), .028, rim=.007, rseg=3 if q else 2), 'rubber', bevel=.001, lo_bevel=False)
    g.bump(lambda P, N: -(1 - step(.0008, .0018, abs((P[:, 2] + .05) % .011 - .0055))) * .0006 * (P[:, 2] < .004), 'fore')
    g.part('saddle', lambda q: box(.036, .012, .066, 0, .036, .236), 'poly', bevel=.002)
    rail(g, -.086, .200, .0955)
    # Wire stock
    g.part('hinge', lambda q: bar(octa(.046, .034, .090, .5), -.134, -.110), 'metal', cut=[lambda q: box(.018, .1, .012, 0, .06, -.136)])
    g.part('hingepin', lambda q: lathe([(-.0262, .0052), (.0262, .0052)], .062, 0, 32 if q else 12, axis='x', at=-.122), 'steel', bevel=.0008)
    g.part('wires', lambda q: both(lambda s: prism(poly((-.128, .070), (-.128, .082), (-.262, .086, .012), (-.286, .072, .010), (-.290, -.016, .008), (-.276, -.018, .004), (-.274, .056, .012), (-.256, .072, .010)), .0085, s * .0165)), 'metal', bevel=.0022)
    g.part('butt', lambda q: prism(poly((-.302, -.030, .008), (-.282, -.030, .006), (-.280, .070, .006), (-.294, .088, .008), (-.304, .080, .006)), .046, rim=.006), 'rubber')
    for i in range(6): g.line([(-.31, -.012 + i * .014), (-.27, -.012 + i * .014)], 'lr', .0022, 'butt')
    # Moving parts
    mag = lambda q: [*curve([(.114, .030), (.115, -.050), (.120, -.110), (.129, -.166)], 12 if q else 6), *curve([(.166, -.160), (.157, -.106), (.152, -.050), (.150, .030)], 12 if q else 6)]
    g.part('magbody', lambda q: prism(mag(q), .0245, rim=.003), 'poly', group='mag', bevel=.001)
    g.part('magfoot', lambda q: prism(poly((.122, -.162), (.170, -.154), (.174, -.170, .004), (.126, -.178, .004)), .030, rim=.004), 'shell', group='mag')
    for i in range(6): g.line([(.100, -.040 - i * .019), (.180, -.036 - i * .019)], 'lr', .0020, 'magbody')
    g.part('handle', lambda q: merge(box(.016, .008, .011, -.031, .0785, .062), lathe([(-.043, .0060), (-.034, .0060)], .0785, 0, 28 if q else 10, axis='x', at=.062)), 'steel', group='bolt', bevel=.0011)
    sight = reflex(g, .020, .1017, 'ring', 0x46ff7a)
    # Livery: the sting stripes
    band = lambda f, u: (f + u * .8 + .072) / .0115
    g.paint('shell2', lambda f, u, x: (np.floor(band(f, u)) % 2 == 0) & (f + u * .8 < -.012) & (f + u * .8 > -.072), 'shell')
    g.seam(.066, only='shell', lean=.35)
    g.line([(-.104, .058), (.090, .054)], 'lr', only='shell')
    g.screw(-.100, .068, .0036, 'lr', 'shell')
    g.screw(.082, .046, .0034, 'lr', 'shell')
    g.screw(.200, .062, .0036, 'lr', 'neck')
    g.text('09', .040, .0510, .0190, 'l', 'shell2', 'shell')
    g.text('09', -.026, .0480, .0110, 'r', 'shell2', 'shell')
    g.text('V', .148, .0440, .0090, 'l', 'accent', 'neck')
    g.places['sight'] = sight
    return g, m


def pdw():
    """Mạch Vòng: a closed bullpup body with lit traces and an amber magazine lying on top."""
    m = BASE | dict(shell=shell(0x56646f), shell2=shell(0x2f3840, wear=.35), accent=shell(0xf2a72a, wear=.2), amber=dict(c=0xb8791f, r=.18, m=.1, wear=.1, um=0, under=0xe0b060, edge=.8), round=dict(c=0x5c3a10, r=.3, m=.5, wear=0))
    g = Gun('pdw', muzzle=(0, .060, -.345), gripL=(0, 0, -.17), home=(0, .114, 0))
    grip(g)
    g.part('core', lambda q: bar(octa(.038, .022, .096, .5, .4), -.190, .238), 'metal')
    g.part('shell', lambda q: prism(poly((-.206, .098, .006), (.190, .098, .008), (.262, .080, .010), (.250, .036, .008), (.150, .026, .010), (.110, .026), (.090, .032), (.030, .032), (-.040, .036, .010), (-.066, .016, .016), (-.098, -.052, .010), (-.196, -.070, .006), (-.210, -.040, .006)), .054, rim=.010), 'shell',
           cut=[lambda q: prism(poly((-.110, .012, .010), (-.126, -.030, .006), (-.176, -.040, .006), (-.182, .012, .006)), .1),
                lambda q: both(lambda s: prism(poly((.020, .052, .003), (.204, .052, .003), (.222, .066, .003), (.204, .078, .003), (.034, .078, .003)), .004, s * .027)),
                lambda q: both(lambda s: prism(poly((-.186, .030, .003), (-.076, .030, .003), (-.056, .060, .003), (-.076, .082, .003), (-.186, .082, .003)), .004, s * .027)),
                lambda q: box(.026, .02, .30, 0, .1015, .045)])
    g.part('inlay', lambda q: both(lambda s: prism(poly((-.182, .034), (-.080, .034), (-.062, .060), (-.080, .078), (-.182, .078)), .0030, s * .0252)), 'shell2', bevel=.0009)
    for i in range(4): g.line([(-.170 + i * .022, .040), (-.156 + i * .022, .072)], 'lr', .0034, 'inlay')
    g.part('fore', lambda q: prism(poly((.118, .030), (.214, .030), (.206, .010, .006), (.196, -.022, .010), (.184, -.036, .006), (.158, -.036, .008), (.150, -.012, .014), (.132, .010, .010)), .030, rim=.007, rseg=3 if q else 2), 'rubber', lo_bevel=False, bevel=.001)
    g.bump(lambda P, N: -(1 - step(.0008, .0018, abs((P[:, 2] + .05) % .0095 - .0047))) * .0006 * (P[:, 2] < .010), 'fore')
    g.part('barrel', tube([(.238, .0150), (.262, .0150), (.264, .0125), (.296, .0125)], .060), 'metal', bevel=.0008)
    brake(g, .292, .345, .060, .0200, 2, lean=.003)
    g.part('cradle', lambda q: both(lambda s: prism(poly((-.110, .094), (.196, .094), (.186, .107), (-.100, .107)), .0045, s * .0225)), 'shell2', bevel=.0012)
    g.part('bridge', lambda q: merge(*[prism(poly((.040, .098), (.116, .098), (.106, .1335, .003), (.052, .1335, .003)), .0042, s * .0252) for s in (-1, 1)], prism(poly((.052, .1275), (.106, .1275), (.106, .1335), (.052, .1335)), .0500)), 'poly', bevel=.0012)
    g.part('latch', lambda q: prism(poly((-.140, .096), (-.092, .096), (-.092, .119, .004), (-.128, .119, .004)), .040, rim=.005), 'poly')
    pad(g, -.222, -.070, .096, .042, .016)
    # Magazine, relative to nothing: the export moves it to its home.
    g.part('magbody', lambda q: prism(poly((-.090, .104), (.182, .104), (.190, .110), (.184, .1262, .004), (-.090, .1262, .003)), .0405, rim=.004), 'amber', group='mag', bevel=.001)
    g.part('magfoot', lambda q: prism(poly((.172, .1025), (.198, .1025), (.198, .122, .005), (.172, .1285, .003)), .0435, rim=.004), 'poly', group='mag')
    def rounds(f, u, x):
        k = (f + .084) % .0125 - .00625
        return (abs(k) < .0046) & (abs(x) < .0145) & (f < .168) & (f > -.084)
    g.paint('round', rounds, 'magbody')
    g.paint('round', lambda f, u, x: (abs((f + .084) % .0125 - .00625) < .0046) & (abs(u - .1145) < .0042) & (f < .168) & (abs(x) > .0195), 'magbody')
    g.part('handle', lambda q: both(lambda s: box(.012, .0085, .024, s * .029, .0875, .100)), 'metal', group='bolt', bevel=.0012)
    sight = reflex(g, .080, .1330, 'open', 0xffb62e)
    # Lit traces
    for u, a, b in ((.0592, .060, .196), (.0650, .036, .176), (.0708, .060, .150)):
        g.plain('glow', 0xffa92e, lambda q, u=u, a=a, b=b: both(lambda s: box(.0010, .0022, b - a, s * .0252, u, (a + b) / 2)), 0)
        g.part(f'node{a}', lambda q, u=u, a=a, b=b: both(lambda s: merge(lathe([(min(s * .0246, s * .0262), .0040), (max(s * .0246, s * .0262), .0040)], u, 0, 24 if q else 8, axis='x', at=a), lathe([(min(s * .0246, s * .0262), .0040), (max(s * .0246, s * .0262), .0040)], u, 0, 24 if q else 8, axis='x', at=b))), 'steel', bevel=.0005, uvk=.7)
    g.paint('shell2', lambda f, u, x: (abs(x) < .0258) & (abs(x) > .0244) & (u > .0515) & (u < .0785) & (f > .018) & (f < .224), 'shell')
    g.paint('accent', lambda f, u, x: abs(f + u * .6 + .062) < .0036, 'shell')
    g.seam(-.040, only='shell', lean=-.6, w=.0012)
    for i in range(3): g.paint('accent', lambda f, u, x, i=i: (abs(f + abs(u - .0645) * .8 - (.012 - i * .009) + .046) < .0020) & (abs(u - .0645) < .0055), 'shell')
    g.seam(.226, only='shell', lean=.4)
    g.screw(-.198, .090, .0036, 'lr', 'shell')
    g.screw(-.190, -.054, .0036, 'lr', 'shell')
    g.screw(.236, .072, .0036, 'lr', 'shell')
    g.screw(.004, .046, .0036, 'lr', 'shell')
    g.text('04', -.004, .0560, .0200, 'l', 'white', 'shell')
    g.text('04', -.034, .0560, .0200, 'r', 'white', 'shell')
    g.text('SQUAD STRIKE', -.086, .0865, .0070, 'l', 'white', 'shell')
    g.places['sight'] = sight
    return g, m


def lmg():
    """Búa Tạ: a slab of a gun with a finned barrel, a drum-sized box and the belt on show."""
    m = BASE | dict(shell=shell(0x8a7f68), shell2=shell(0x4b463c), accent=shell(0xd8452a, wear=.3))
    g = Gun('lmg', muzzle=(0, .070, -.795), gripL=(0, 0, -.34), home=(0, -.01, -.12))
    grip(g)
    g.part('core', lambda q: bar(octa(.058, .036, .094, .3, .3), -.112, .256), 'metal', bevel=.0018)
    g.part('keel', lambda q: prism(poly((-.112, .040), (-.104, .022, .006), (.040, .020), (.052, .010, .004), (.246, .010, .004), (.254, .040)), .040, rim=.004), 'metal')
    g.part('shell', lambda q: prism(poly((-.120, .040, .004), (-.050, .032, .006), (.040, .032, .006), (.058, .006, .004), (.244, .006, .004), (.262, .028), (.262, .074), (.232, .090), (.050, .090), (.030, .072), (-.120, .072)), .0665, rim=.007), 'shell',
           cut=[lambda q: prism(poly((.070, .050, .003), (.170, .050, .003), (.170, .100), (.070, .100)), .034, -.030), lambda q: prism(poly((.074, .040, .003), (.176, .040, .003), (.186, .070, .003), (.074, .070, .003)), .010, .034)])
    g.part('port', lambda q: prism(poly((.074, .042), (.176, .042), (.182, .068), (.074, .068)), .004, .0290), 'steel', bevel=.0008)
    g.part('cover', lambda q: prism(poly((-.104, .090), (.200, .090), (.190, .112, .006), (.140, .1215, .004), (-.086, .1215, .004), (-.104, .108, .004)), .061, rim=.012, where=lambda f, u: u > .1), 'shell2')
    g.part('coverpin', lambda q: lathe([(-.034, .0060), (.034, .0060)], .096, 0, 32 if q else 12, axis='x', at=.192), 'steel', bevel=.0010)
    g.part('collar', lambda q: bar(octa(.062, .020, .112, .5), .256, .284), 'metal', bevel=.002)
    g.part('fore', lambda q: prism(poly((.280, .012, .006), (.440, .018, .006), (.462, .040, .004), (.462, .070), (.440, .088, .004), (.280, .088)), .062, rim=.010), 'shell',
           cut=[lambda q, s=s: prism(s, .2) for s in slots(.300, .444, 4, .034, .074, .016, .46, .004)])
    g.part('inner', tube([(.27, .0170), (.47, .0170)], .066, lo=14), 'dark', bevel=0, uvk=.5)
    fins = [(.452, .0160)]
    for i in range(11): fins += [(.462 + i * .0205, .0160), (.463 + i * .0205, .0262 - i * .0002), (.4715 + i * .0205, .0262 - i * .0002), (.4725 + i * .0205, .0160)]
    g.part('fins', tube(fins + [(.694, .0160)], .070, lo=16), 'metal', bevel=.0007, lo_bevel=False)
    g.part('rib', lambda q: prism(poly((.450, .096), (.690, .096), (.690, .102), (.680, .108), (.460, .108), (.450, .102)), .010), 'poly', cut=[lambda q, s=s: prism(s, .1) for s in slots(.466, .682, 7, .0985, .1045, 0, .35, .001)])
    g.part('gas', lambda q: merge(lathe([(.450, .0100), (.640, .0100), (.652, .0080)], .030, 0, 32 if q else 12), bar(octa(.030, .020, .092, .5), .640, .664)), 'metal', bevel=.001)
    brake(g, .694, .795, .070, .0275, 3, lean=.006)
    g.part('legs', lambda q: both(lambda s: merge(lathe([(.400, .0068), (.640, .0068)], .010, s * .024, 24 if q else 10), lathe([(.640, .0068), (.648, .0098), (.664, .0098), (.670, .0070)], .010, s * .024, 24 if q else 10))), 'poly', bevel=.0008, uvk=.8)
    g.part('yoke', lambda q: box(.064, .022, .022, 0, .012, .400), 'metal', bevel=.002)
    # Carry handle, folded to the left so that it stays out of the sight picture
    g.part('carry', lambda q: merge(box(.010, .046, .014, -.034, .118, .214, rz=-.5), lathe([(.120, .0108), (.124, .0125), (.222, .0125), (.226, .0108)], .140, -.047, 32 if q else 12)), 'rubber', bevel=.0010)
    g.bump(lambda P, N: np.cos(P[:, 1] * 900) * .0004 * ((P[:, 2] > .125)), 'carry')
    rail(g, -.082, .134, .1215, name='rail')
    g.part('stock', lambda q: prism(poly((-.104, .026, .004), (-.104, .084, .004), (-.270, .092, .004), (-.300, .088, .004), (-.302, -.050, .006), (-.264, -.052, .010), (-.220, .004, .016)), .046, rim=.009), 'shell',
           cut=[lambda q: prism(poly((-.150, .034, .006), (-.256, .034, .006), (-.256, -.016, .008), (-.226, .016, .010)), .1), lambda q: both(lambda s: prism(poly((-.126, .052, .003), (-.286, .052, .003), (-.286, .074, .003), (-.126, .074, .003)), .006, s * .0235))])
    pad(g, -.320, -.056, .094, .042, .020)
    # Box and belt
    g.part('magbody', lambda q: prism(poly((.058, .002, .004), (.184, .002, .004), (.190, -.020, .004), (.186, -.118, .012), (.066, -.118, .012), (.056, -.020, .004)), .094, x=0, rim=.009), 'shell2', group='mag', cut=[lambda q: both(lambda s: prism(poly((.080, -.040, .005), (.168, -.040, .005), (.168, -.098, .005), (.080, -.098, .005)), .006, s * .0470))])
    g.part('magband', lambda q: prism(poly((.052, -.012), (.192, -.012), (.192, -.028), (.052, -.028)), .101, rim=.004), 'poly', group='mag')
    g.part('maglatch', lambda q: both(lambda s: box(.006, .026, .018, s * .0510, -.022, .122)), 'accent', group='mag', bevel=.0014)
    belt = [(-.039, .012), (-.0445, .024), (-.0455, .037), (-.0425, .050), (-.035, .060), (-.023, .066)]
    g.part('belt', lambda q: merge(*[lathe([(.082, .0048), (.128, .0050), (.130, .0044), (.142, .0036), (.154, .0014)], y, x, 20 if q else 8) for x, y in belt]), 'brass', group='mag', bevel=0)
    g.part('links', lambda q: merge(*[box(.0150, .0016, .013, (a[0] + b[0]) / 2 - .003, (a[1] + b[1]) / 2, f, rz=-math.atan2(b[1] - a[1], b[0] - a[0])) for a, b in zip(belt, belt[1:]) for f in (.098, .120)]), 'metal', group='mag', bevel=0)
    g.part('handle', lambda q: merge(box(.024, .012, .013, .043, .052, -.020), lathe([(.050, .0078), (.064, .0078)], .052, 0, 28 if q else 10, axis='x', at=-.020)), 'steel', group='bolt', bevel=.0014)
    sight = reflex(g, .020, .1277, 'arch')
    # Livery
    g.paint('accent', lambda f, u, x: (abs(f + u * .5 - .240) < .0045), 'shell')
    g.paint('accent', lambda f, u, x: (abs(f - .452 + abs(u - .052) * .3) < .0045), 'fore')
    haz = lambda f, u: np.floor((f + u) / .012) % 2 == 0
    g.paint('white', lambda f, u, x: haz(f, u) & (u > .078) & (abs(x) > .024) & (f < -.05), 'cover')
    for i in range(7): g.line([(.004 + i * .009, .1), (.004 + i * .009, .114)], 'lr', .0032, 'cover')
    g.seam(-.034, only='shell', lean=.3)
    g.line([(-.110, .048), (-.040, .046)], 'lr', only='shell')
    for f, u in ((-.106, .060), (.064, .018), (.234, .020), (.244, .062)): g.screw(f, u, .0044, 'lr', 'shell')
    for f, u in ((.292, .080), (.292, .024), (.446, .030)): g.screw(f, u, .0040, 'lr', 'fore')
    g.screw(-.092, .100, .0040, 'lr', 'cover')
    g.screw(-.284, -.036, .0040, 'lr', 'stock')
    g.text('90', .150, -.0880, .0360, 'l', 'white', 'magbody')
    g.text('90', .098, -.0880, .0360, 'r', 'white', 'magbody')
    g.text('90', .034, .0415, .0220, 'l', 'white', 'shell')
    g.text('SQUAD STRIKE', -.142, .0590, .0080, 'l', 'shell2', 'stock')
    g.places['sight'] = sight
    return g, m


def shotgun():
    """Phá Cửa: twin tubes, a ribbed pump, spare shells on the flank and a violet charge line."""
    m = BASE | dict(shell=shell(0x5b4686), shell2=shell(0x30284a, wear=.4), accent=shell(0xb58cff, wear=.2), red=dict(c=0xc23a2c, r=.42, m=0, wear=.1, under=0xe08070, um=0))
    g = Gun('shotgun', muzzle=(0, .072, -.635), gripL=(0, .012, -.30), home=(0, .046, -.06))
    grip(g)
    g.part('core', lambda q: bar(octa(.044, .018, .094, .45, .4), -.092, .176), 'metal')
    g.part('shell', lambda q: prism(poly((-.114, .044, .004), (-.050, .028, .008), (.016, .026), (.030, .040), (.100, .040), (.112, .026), (.170, .020, .004), (.196, .050), (.178, .096), (-.096, .096), (-.114, .082)), .0545, rim=.0105, where=lambda f, u: u > .07 or f < -.06), 'shell',
           cut=[lambda q: prism(poly((.020, .058, .003), (.106, .058, .003), (.112, .082, .003), (.020, .082, .003)), .03, .030)])
    g.part('port', lambda q: prism(poly((.022, .060), (.104, .060), (.110, .080), (.022, .080)), .004, .0225), 'steel', bevel=.0008)
    g.part('collar', lambda q: bar(octa(.050, .014, .096, .55, .5), .172, .206), 'metal', bevel=.0018)
    g.part('barrel', tube([(.200, .0190), (.216, .0190), (.220, .0168), (.580, .0168)], .072, lo=18), 'metal', bevel=.0008)
    g.part('rib', lambda q: prism(poly((.210, .088), (.560, .088), (.556, .0965), (.210, .0965)), .0085), 'poly', cut=[lambda q, s=s: prism(s, .1) for s in slots(.226, .552, 10, .0895, .0935, 0, .3, 0)])
    g.part('tubemag', tube([(.200, .0150), (.516, .0150), (.518, .0168), (.540, .0168), (.546, .0120)], .034, lo=16), 'poly', bevel=.0009)
    g.part('clampring', lambda q: prism(poly((.478, .022, .004), (.502, .022, .004), (.508, .056), (.500, .092, .004), (.482, .092, .004), (.474, .056)), .044, rim=.010), 'metal')
    brake(g, .572, .635, .072, .0265, 2, lean=.004)
    # Pump
    g.part('pump', lambda q: prism(poly((.226, .048, .005), (.230, .014, .004), (.244, .0065, .004), (.366, .0065, .004), (.380, .016, .004), (.384, .048, .005), (.370, .058, .004), (.236, .058, .004)), .056, rim=.0105, where=lambda f, u: u < .040), 'shell2', group='bolt', bevel=.0012,
           cut=[lambda q: lathe([(.2, .0165), (.42, .0165)], .034, 0, 40 if q else 14), lambda q: box(.034, .05, .3, 0, .072, .30)] +
               [lambda q, i=i: merge(box(.1, .012, .0075, 0, .0045, .253 + i * .0208), *[box(.012, .044, .0075, s * .0335, .010, .253 + i * .0208, rz=s * -.5) for s in (-1, 1)]) for i in range(6)])
    g.part('pumpcap', lambda q: both(lambda s: prism(poly((.262, .030, .003), (.352, .030, .003), (.360, .044, .003), (.352, .050, .003), (.262, .050, .003)), .0030, s * .0285)), 'shell', group='bolt', bevel=.0009)
    # Spare shells in a carrier on the left
    g.part('carrier', lambda q: merge(box(.0045, .036, .136, -.0285, .058, .034), box(.0125, .0070, .136, -.0335, .070, .034), box(.0125, .0055, .136, -.0335, .046, .034)), 'rubber', bevel=.0012)
    at = [-.018 + i * .026 for i in range(5)]
    g.part('rounds', lambda q: merge(*[lathe([(.0415, .0094), (.0860, .0094), (.0885, .0074)], 0, -.0375, 28 if q else 12, axis='u', at=f) for f in at]), 'red', bevel=.0006, lo_bevel=False)
    g.part('heads', lambda q: merge(*[lathe([(.0310, .0100), (.0325, .0106), (.0342, .0098), (.0432, .0098)], 0, -.0375, 28 if q else 12, axis='u', at=f) for f in at]), 'brass', bevel=0)
    g.part('spare', lambda q: lathe([(.034, .0092), (.080, .0092), (.084, .0076)], .046, 0, 28 if q else 12), 'red', group='mag', bevel=0)
    g.part('sparehead', lambda q: lathe([(.030, .0098), (.041, .0098)], .046, 0, 28 if q else 12), 'brass', group='mag', bevel=.0006)
    # Stock
    g.part('neck', lambda q: prism(poly((-.092, .036), (-.092, .086), (-.140, .082), (-.150, .024, .008)), .040, rim=.008), 'poly')
    g.part('stock', lambda q: prism(poly((-.126, .082, .006), (-.240, .074, .004), (-.242, -.062, .006), (-.206, -.062, .010), (-.160, .004, .016), (-.128, .030, .010)), .044, rim=.010), 'shell',
           cut=[lambda q: prism(poly((-.166, .034, .005), (-.216, .020, .005), (-.216, -.026, .006), (-.186, .004, .010)), .1)])
    g.part('cheek', lambda q: prism(poly((-.136, .078), (-.230, .071), (-.226, .088, .005), (-.146, .096, .006)), .034, rim=.008), 'rubber')
    pad(g, -.260, -.066, .076, .040, .020)
    rail(g, -.080, .120, .0955)
    for s in (-1, 1): g.plain('glow', 0xa06bff, lambda q, s=s: box(.0012, .0030, .052, s * .0272, .0415, .144), 0)
    sight = reflex(g, .040, .1017, 'open', 0xb07dff)
    # Livery
    g.paint('shell2', lambda f, u, x: (f - u * .7 > .098) & (f - u * .7 < .106), 'shell')
    g.paint('accent', lambda f, u, x: (f - u * .7 > .110) & (f - u * .7 < .1155), 'shell')
    g.paint('shell2', lambda f, u, x: f - u * .5 < -.232, 'stock')
    g.paint('accent', lambda f, u, x: abs(f - u * .5 + .2275) < .0022, 'stock')
    g.seam(-.052, only='shell', lean=.4)
    for f, u in ((-.100, .066), (.166, .032), (.160, .082)): g.screw(f, u, .0038, 'lr', 'shell')
    g.screw(-.148, .062, .0040, 'lr', 'stock')
    g.text('12', -.066, .0560, .0200, 'l', 'white', 'shell')
    g.text('12', -.092, .0480, .0200, 'r', 'white', 'shell')
    g.text('SQUAD STRIKE', .096, .0855, .0065, 'r', 'accent', 'shell')
    g.places['sight'] = sight
    return g, m


def br():
    """Nanh Hổ: rust red with claw marks, a fang under the muzzle and a heavy brake."""
    m = BASE | dict(shell=shell(0xa8402a), shell2=shell(0x26211f, wear=.35), accent=shell(0xefe3c4, wear=.35))
    g = Gun('br', muzzle=(0, .064, -.685), gripL=(0, .010, -.33), home=(0, 0, -.11))
    grip(g)
    g.part('core', lambda q: bar(octa(.044, .024, .100, .5, .3), -.112, .218), 'metal')
    g.part('lower', lambda q: prism(poly((-.140, .054), (-.128, .032, .006), (-.034, .020, .010), (.028, .024), (.062, .024), (.066, -.022, .004), (.160, -.030, .004), (.168, .026), (.198, .036), (.204, .054)), .049, rim=.005), 'poly', cut=[lambda q: box(.038, .1, .084, 0, -.03, .114)])
    g.part('shell', lambda q: prism(poly((-.156, .070), (-.136, .046), (-.020, .042), (.026, .032), (.176, .032), (.214, .062), (.188, .1025), (-.100, .1045), (-.156, .092)), .0590, rim=.0120, where=lambda f, u: u > .072 or f > .19), 'shell',
           cut=[lambda q: prism(poly((-.004, .066, .003), (.082, .066, .003), (.092, .090, .003), (-.004, .090, .003)), .03, .032),
                lambda q: prism(poly((-.066, .074, .002), (.084, .074, .002), (.084, .086, .002), (-.066, .086, .002)), .03, -.0370)])
    g.part('port', lambda q: prism(poly((-.002, .068), (.082, .068), (.090, .088), (-.002, .088)), .004, .0235), 'steel', bevel=.0008)
    g.part('spine', lambda q: bar(octa(.050, .036, .1025, .5, .4), .200, .452), 'poly', cut=[lambda q: lathe([(.1, .019), (.6, .019)], .064, 0, 40 if q else 16)] + [lambda q, s=s: prism(s, .2) for s in slots(.226, .446, 5, .070, .092, -.010, .42)])
    g.part('jaw', lambda q: prism(poly((.206, .026, .004), (.424, .022, .004), (.452, .010, .003), (.470, .040), (.464, .074), (.440, .082, .004), (.424, .062, .006), (.236, .062, .006), (.216, .054)), .0600, rim=.010, where=lambda f, u: u < .045 or f > .45), 'shell', cut=[lambda q: lathe([(.1, .019), (.6, .019)], .064, 0, 40 if q else 16)])
    g.part('fang', lambda q: prism(poly((.392, .026), (.436, .024), (.418, -.026, .003), (.408, -.034, .002)), .024, rim=.007), 'accent')
    g.part('stop', lambda q: prism(poly((.290, .028), (.382, .026), (.376, .010, .005), (.300, .012, .005)), .034, rim=.005), 'rubber')
    g.part('inner', tube([(.20, .0145), (.47, .0145)], .064, lo=12), 'metal', bevel=0, uvk=.5)
    g.part('barrel', tube([(.450, .0128), (.486, .0128), (.488, .0165), (.508, .0165), (.510, .0125), (.584, .0125)], .064), 'metal', bevel=.0008)
    brake(g, .582, .685, .064, .0262, 3, lean=-.008)
    g.part('brakefin', lambda q: prism(poly((.596, .084), (.668, .084), (.656, .098, .003), (.612, .098, .003)), .012, rim=.002), 'metal')
    rail(g, -.090, .446, .1045)
    g.part('tube', tube([(-.300, .0155), (-.146, .0155)], .068, lo=14), 'metal', bevel=.0006)
    g.part('collar', lambda q: bar(octa(.048, .044, .102, .6), -.178, -.1555), 'metal')
    g.part('stock', lambda q: prism(poly((-.164, .040, .004), (-.168, .096, .006), (-.292, .100, .004), (-.294, -.054, .005), (-.250, -.056, .010), (-.206, .014, .016)), .046, rim=.009), 'shell',
           cut=[lambda q: prism(poly((-.196, .034, .005), (-.272, .034, .005), (-.272, -.024, .006), (-.254, -.024, .008), (-.218, .022, .010)), .1)])
    g.part('riser', lambda q: prism(poly((-.186, .094), (-.284, .097), (-.280, .110, .004), (-.198, .108, .004)), .036, rim=.006), 'rubber')
    pad(g, -.312, -.060, .102, .042, .020)
    mag = lambda q: [*curve([(.070, .030), (.071, -.050), (.078, -.104), (.090, -.152)], 14 if q else 6), *curve([(.172, -.136), (.162, -.096), (.156, -.046), (.154, .030)], 14 if q else 6)]
    g.part('magbody', lambda q: prism(mag(q), .0345, rim=.004), 'metal', group='mag', bevel=.0011)
    g.part('magfoot', lambda q: prism(poly((.082, -.146), (.174, -.128), (.180, -.146, .004), (.088, -.166, .004)), .041, rim=.004), 'poly', group='mag')
    for i in range(3): g.line([(.088 + i * .022, -.036), (.089 + i * .022, -.085), (.098 + i * .022, -.132)], 'lr', .0040, 'magbody')
    g.part('handle', lambda q: merge(box(.020, .009, .015, -.036, .080, .034), lathe([(-.052, .0076), (-.040, .0076)], .080, 0, 28 if q else 10, axis='x', at=.034)), 'steel', group='bolt', bevel=.0013)
    g.part('slide', lambda q: box(.004, .0095, .142, -.0262, .080, .012), 'steel', group='bolt', bevel=.0006)
    sight = reflex(g, .050, .1107, 'arch')
    # Claw marks: three tapering slashes
    def claw(f, u, x, f0, n=3, gap=.022, u0=.030, u1=.104, w=.0052):
        t = np.clip((u - u0) / (u1 - u0), 0, 1)
        hit = np.zeros(len(f), bool)
        for i in range(n):
            c = f0 + i * gap + t * .030 + np.sin(t * 3) * .004
            hit |= abs(f - c) < w * np.clip(np.sin(np.clip(t * (1.05 - i * .10) + .03, 0, 1) * math.pi), 0, 1) ** .7
        return hit
    g.paint('shell2', lambda f, u, x: claw(f, u, x, .088), 'shell')
    g.paint('shell2', lambda f, u, x: claw(f, u, x, .372, u0=.018, u1=.084, w=.0056), 'jaw')
    g.paint('shell2', lambda f, u, x: claw(f, u, x, -.292, n=2, u0=-.05, u1=.10, w=.0050), 'stock')
    g.seam(-.088, only='shell', lean=-.3)
    g.line([(.216, .048), (.360, .046)], 'lr', only='jaw')
    for f, u in ((-.140, .080), (.012, .046), (.196, .064)): g.screw(f, u, .0040, 'lr', 'shell')
    for f, u in ((.224, .038), (.356, .036)): g.screw(f, u, .0038, 'lr', 'jaw')
    g.screw(-.280, .088, .0038, 'lr', 'stock')
    g.text('58', -.012, .0500, .0190, 'l', 'accent', 'shell')
    g.text('58', -.062, .0500, .0190, 'r', 'accent', 'shell')
    g.text('SQUAD STRIKE', -.198, .0850, .0075, 'l', 'accent', 'stock')
    g.line([(-.190, .078), (-.262, .078)], 'lr', .0020, 'stock')
    g.places['sight'] = sight
    return g, m


def dmr():
    """Mắt Ưng: a pale, slim body with a blue wing along the fore-end."""
    m = BASE | dict(shell=shell(0xbfc8d0, under=0x70777e), shell2=shell(0x2e6fc0), accent=shell(0x2e6fc0), poly=BASE['poly'] | dict(c=0x323a43))
    g = Gun('dmr', muzzle=(0, .062, -.835), gripL=(0, .020, -.34), home=(0, 0, -.1))
    grip(g)
    g.part('core', lambda q: bar(octa(.038, .028, .096, .5, .3), -.104, .200), 'metal')
    g.part('lower', lambda q: prism(poly((-.130, .054), (-.120, .034, .006), (-.032, .022, .010), (.028, .026), (.056, .026), (.060, -.012, .004), (.142, -.018, .004), (.150, .030), (.176, .040), (.180, .054)), .042, rim=.004), 'poly', cut=[lambda q: box(.031, .1, .074, 0, -.03, .101)])
    g.part('shell', lambda q: prism(poly((-.146, .064), (-.126, .048), (-.018, .044), (.020, .034), (.150, .034), (.206, .072), (.196, .0965), (-.112, .0965), (-.146, .084)), .0510, rim=.0100, where=lambda f, u: u > .066), 'shell',
           cut=[lambda q: prism(poly((-.006, .064, .003), (.066, .064, .003), (.076, .084, .003), (-.006, .084, .003)), .03, .029),
                lambda q: prism(poly((-.058, .0715, .002), (.070, .0715, .002), (.070, .0815, .002), (-.058, .0815, .002)), .03, -.0325)])
    g.part('port', lambda q: prism(poly((-.004, .066), (.066, .066), (.074, .082), (-.004, .082)), .004, .0205), 'steel', bevel=.0008)
    g.part('fore', lambda q: bar(octa(.0440, .036, .0945, .55, .6), .196, .512, start=octa(.0470, .034, .0945, .55, .5)), 'shell', cut=[lambda q, s=s: prism(s, .2) for s in slots(.360, .506, 4, .058, .078, .014, .36)] + [lambda q: lathe([(.33, .0150), (.6, .0150)], .062, 0, 40 if q else 16)])
    g.part('wing', lambda q: both(lambda s: prism(poly((.188, .046), (.300, .046), (.352, .064), (.366, .080), (.262, .080), (.214, .070)), .0035, s * .0238)), 'accent', bevel=.0010)
    g.part('wing2', lambda q: both(lambda s: prism(poly((.204, .034), (.300, .036), (.340, .050), (.306, .042), (.210, .040)), .0030, s * .0232)), 'poly', bevel=.0008)
    g.part('nose', lambda q: bar(octa(.040, .040, .0900, .6, .6), .510, .526), 'accent')
    g.part('inner', tube([(.34, .0120), (.53, .0120)], .062, lo=12), 'metal', bevel=0, uvk=.5)
    g.part('barrel', tube([(.520, .0125), (.560, .0125), (.566, .0108), (.690, .0102), (.692, .0130), (.712, .0130), (.714, .0100), (.758, .0100)], .062), 'metal', bevel=.0007)
    g.bump(lambda P, N: -np.clip(np.cos(np.arctan2(P[:, 0], P[:, 2] - .062) * 6) - .35, 0, 1) * .0016 * (P[:, 1] > .580) * (P[:, 1] < .680), 'barrel')
    brake(g, .754, .835, .062, .0185, 4, lean=.003)
    g.part('stop', lambda q: prism(poly((.336, .038), (.392, .038), (.384, .018, .005), (.350, .014, .006)), .024, rim=.005), 'rubber')
    rail(g, -.080, .500, .0955)
    g.part('stock', lambda q: prism(poly((-.134, .040, .004), (-.134, .090, .004), (-.282, .092, .004), (-.284, -.052, .005), (-.246, -.052, .008), (-.236, -.006, .014), (-.200, .026, .014)), .040, rim=.008), 'shell',
           cut=[lambda q: prism(poly((-.160, .046, .005), (-.262, .046, .005), (-.262, .022, .005), (-.212, .038, .010)), .1)])
    g.part('collar', lambda q: bar(octa(.0425, .044, .0915, .6), -.160, -.1455), 'accent')
    g.part('riser', lambda q: prism(poly((-.166, .086), (-.262, .088), (-.258, .104, .005), (-.180, .102, .005)), .032, rim=.007), 'poly')
    g.part('riserpost', lambda q: both(lambda s: lathe([(min(s * .017, s * .0212), .0070), (max(s * .017, s * .0212), .0070)], .072, 0, 32 if q else 12, axis='x', at=-.208)), 'steel', bevel=.0008)
    pad(g, -.303, -.056, .094, .038, .019)
    mag = lambda q: [(.066, .030), *curve([(.066, -.030), (.069, -.070), (.076, -.112)], 10 if q else 5), *curve([(.150, -.100), (.143, -.062), (.139, -.026)], 10 if q else 5), (.138, .030)]
    g.part('magbody', lambda q: prism(mag(q), .0275, rim=.0035), 'poly', group='mag', bevel=.001)
    g.part('magfoot', lambda q: prism(poly((.068, -.108), (.152, -.094), (.157, -.110, .004), (.073, -.124, .004)), .034, rim=.004), 'accent', group='mag')
    for i in range(3): g.line([(.05, -.036 - i * .022), (.16, -.024 - i * .022)], 'lr', .0022, 'magbody')
    g.part('handle', lambda q: merge(box(.018, .0082, .012, -.032, .0765, .026), lathe([(-.045, .0064), (-.035, .0064)], .0765, 0, 28 if q else 10, axis='x', at=.026)), 'accent', group='bolt', bevel=.0012)
    g.part('slide', lambda q: box(.004, .0080, .124, -.0225, .0765, .006), 'steel', group='bolt', bevel=.0006)
    sight = scope(g, .060, .1017, .205, .024)
    g.paint('accent', lambda f, u, x: abs(f - u * .9 - .072) < .0042, 'shell')
    g.paint('poly', lambda f, u, x: (f - u * .9 > .080) & (f - u * .9 < .0845), 'shell')
    g.paint('accent', lambda f, u, x: f < -.256 - (u - .02) * .2, 'stock')
    g.seam(-.078, only='shell', lean=-.35)
    g.line([(-.134, .058), (-.066, .056)], 'lr', only='shell')
    for f, u in ((-.132, .076), (.006, .046)): g.screw(f, u, .0036, 'lr', 'shell')
    for f, u in ((.222, .056), (.336, .072)): g.screw(f, u, .0034, 'lr', 'wing')
    g.screw(-.172, .076, .0034, 'lr', 'stock')
    g.text('21', -.010, .0490, .0185, 'l', 'accent', 'shell')
    g.text('SQUAD STRIKE', -.172, .0520, .0070, 'l', 'poly', 'stock')
    g.text('21', -.052, .0490, .0185, 'r', 'accent', 'shell')
    g.places['sight'] = sight
    return g, m


def sniper():
    """Trường Tiễn: a long arrow. Fluted barrel, chassis with a feathered tail, cream fletching marks."""
    m = BASE | dict(shell=shell(0x4f6b4a), shell2=shell(0x2f3c2e, wear=.4), accent=shell(0xe6d7a8, wear=.35))
    g = Gun('sniper', muzzle=(0, .070, -.925), gripL=(0, .012, -.28), home=(0, 0, -.12))
    grip(g)
    g.part('receiver', lambda q: bar(octa(.044, .044, .0935, .6, .3), -.092, .236), 'metal', bevel=.0014,
           cut=[lambda q: prism(poly((-.012, .066, .004), (.090, .066, .004), (.090, .12), (-.012, .12)), .034, .018), lambda q: prism(poly((-.120, .052, .003), (-.028, .052, .003), (-.028, .064, .003), (-.120, .064, .003)), .03, .030)])
    g.part('chassis', lambda q: prism(poly((-.150, .062), (-.130, .030, .008), (-.030, .020, .012), (.030, .022), (.064, .016, .004), (.176, .012, .004), (.196, .026), (.392, .032, .004), (.420, .050), (.404, .0665), (.206, .0665), (.190, .058), (-.080, .058), (-.100, .0665)), .0560, rim=.0085), 'shell',
           cut=[lambda q: both(lambda s: prism(poly((.212, .036, .003), (.378, .040, .003), (.392, .052, .003), (.222, .054, .003)), .007, s * .0285)), lambda q: box(.040, .1, .108, 0, 0, .120)])
    g.part('well', lambda q: prism(poly((.058, .020), (.182, .016), (.178, -.012, .004), (.064, -.010, .004)), .046, rim=.004), 'poly', cut=[lambda q: box(.0385, .1, .104, 0, 0, .120)])
    g.part('inlay', lambda q: both(lambda s: prism(poly((.216, .038), (.376, .042), (.388, .051), (.224, .052)), .0030, s * .0250)), 'poly', bevel=.0008, cut=[lambda q, s=s: prism(s, .2) for s in slots(.234, .372, 6, .0435, .0485, .004, .3, 0)])
    # Barrel with six flutes
    g.part('barrel', tube([(.230, .0205), (.262, .0205), (.270, .0165), (.840, .0132), (.842, .0160), (.852, .0160)], .070, lo=18), 'metal', bevel=.0009)
    g.bump(lambda P, N: -np.clip(np.cos(np.arctan2(P[:, 0], P[:, 2] - .070) * 8) - .2, 0, 1) * .0028 * step(.440, .456, P[:, 1]) * (1 - step(.800, .816, P[:, 1])), 'barrel')
    for i, f in enumerate((.432, .826)): g.part(f'band{i}', tube([(f - .007, .0182), (f + .007, .0182)], .070, lo=18), 'accent', bevel=.001)
    g.part('brake', lambda q: bar(octa(.050, .048, .092, .5), .850, .925), 'metal', bevel=.0018,
           cut=[lambda q, s=s: prism(s, .2) for s in slots(.862, .920, 3, .056, .084, -.008, .44, .002)] + [lambda q: lathe([(.90, .010), (.95, .010)], .070, 0, 40 if q else 14)])
    g.part('brakecore', tube([(.852, .0120), (.905, .0120)], .070, lo=10), 'dark', bevel=0, uvk=.4)
    g.part('legs', lambda q: both(lambda s: merge(lathe([(.300, .0062), (.560, .0062)], .024, s * .0225, 24 if q else 10), lathe([(.556, .0062), (.562, .0090), (.580, .0090), (.586, .0064)], .024, s * .0225, 24 if q else 10), lathe([(.440, .0080), (.452, .0080)], .024, s * .0225, 24 if q else 10))), 'poly', bevel=.0007, uvk=.8)
    g.part('yoke', lambda q: prism(poly((.284, .034), (.324, .034), (.320, .014, .004), (.290, .014, .004)), .058, rim=.004), 'metal')
    # Tail
    g.part('stock', lambda q: prism(poly((-.108, .028, .006), (-.108, .060), (-.160, .062, .010), (-.178, .072, .004), (-.292, .070, .004), (-.294, -.066, .005), (-.262, -.068, .010), (-.252, -.026, .014), (-.206, .004, .014), (-.160, .010, .014)), .048, rim=.010), 'shell',
           cut=[lambda q: prism(poly((-.176, .028, .005), (-.270, .028, .005), (-.270, .000, .006), (-.250, .000, .008), (-.212, .018, .012)), .1)])
    g.part('cheek', lambda q: prism(poly((-.150, .0735, .004), (-.284, .0735, .004), (-.278, .0985, .008), (-.166, .0985, .010)), .041, rim=.010, rseg=2 if q else 1), 'rubber')
    g.part('posts', lambda q: merge(*[lathe([(.064, .0058), (.080, .0058)], 0, 0, 24 if q else 10, axis='u', at=f) for f in (-.186, -.252)]), 'steel', bevel=0, uvk=.6)
    g.part('wheel', lambda q: both(lambda s: lathe([(min(s * .020, s * .0275), .0090), (max(s * .020, s * .0275), .0090)], .052, 0, 40 if q else 14, axis='x', at=-.218)), 'steel', bevel=.0010)
    g.bump(lambda P, N: np.cos(np.arctan2(P[:, 2] - .052, P[:, 1] + .218) * 18) * .0005 * (abs(N[:, 0]) < .5), 'wheel')
    pad(g, -.316, -.072, .074, .046, .024)
    rail(g, -.084, .168, .0935, mat='metal')
    # Magazine and bolt. The bolt turns about x = 0, u = .068.
    g.part('magbody', lambda q: prism(poly((.072, .024), (.170, .024), (.170, -.060, .006), (.078, -.056, .006)), .0355, rim=.004), 'poly', group='mag', bevel=.0011)
    g.part('magfoot', lambda q: prism(poly((.072, -.052), (.176, -.056), (.176, -.070, .004), (.074, -.066, .004)), .041, rim=.004), 'accent', group='mag')
    for i in range(3): g.line([(.096 + i * .024, -.044), (.096 + i * .024, .000)], 'lr', .0036, 'magbody')
    g.part('boltbody', tube([(-.104, .0100), (-.100, .0118), (-.084, .0118), (-.083, .0098), (.088, .0098)], .068, lo=16), 'steel', group='bolt', bevel=.0006)
    g.part('boltarm', lambda q: merge(prism(poly((-.040, .058), (-.020, .058), (-.020, .074), (-.040, .074)), .016, .014), _rod((.012, .066), (.058, .0515), -.030, .0052, 24 if q else 10)), 'steel', group='bolt', bevel=.0006)
    g.part('knob', lambda q: _knob((.066, .048), -.030, .0118, q), 'accent', group='bolt', bevel=0, angle=60)
    sight = scope(g, .060, .0997, .330, .030)
    # Livery: fletching on the tail and the fore-end
    g.paint('accent', lambda f, u, x: (abs((f + abs(u - .045) * 1.1 - .330) % .014 - .007) < .0028) & (f + abs(u - .045) * 1.1 > .336) & (f + abs(u - .045) * 1.1 < .378), 'chassis')
    g.paint('shell2', lambda f, u, x: (f - u * .8 < -.272), 'stock')
    g.paint('accent', lambda f, u, x: abs(f - u * .8 + .2675) < .0028, 'stock')
    g.paint('shell2', lambda f, u, x: (f + u * .6 > .184) & (f + u * .6 < .204), 'chassis')
    g.seam(.052, only='chassis', lean=-.3)
    g.line([(-.120, .044), (.040, .040)], 'lr', only='chassis')
    for f, u in ((-.122, .054), (.024, .032), (.200, .036), (.404, .050)): g.screw(f, u, .0038, 'lr', 'chassis')
    g.screw(-.152, .050, .0040, 'lr', 'stock')
    g.screw(-.282, -.052, .0036, 'lr', 'stock')
    g.text('50', .150, .0250, .0190, 'l', 'accent', 'chassis')
    g.text('SQUAD STRIKE', .036, .0480, .0065, 'l', 'accent', 'chassis')
    g.text('50', .078, .0250, .0190, 'r', 'accent', 'chassis')
    g.places['sight'] = sight
    return g, m


def _rod(a, b, f, r, n):
    """Straight pin between two (x, u) points."""
    d = Vector((b[0] - a[0], 0, b[1] - a[1]))
    bm = lathe([(0, r), (d.length, r)], 0, 0, n, axis='u')
    bm.transform(Matrix.Translation((a[0], f, a[1])) @ Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4())
    return bm


def _knob(c, f, r, q):
    n = 14 if q else 6
    return lathe([(c[0] - r * .95 * math.cos(math.pi * i / n), max(r * math.sin(math.pi * i / n), r * .12)) for i in range(n + 1)], c[1], 0, 36 if q else 12, axis='x', at=f)


def pistol():
    """Dự Phòng: a dark slide with cuts at both ends on a sand frame."""
    m = BASE | dict(shell=shell(0xa7977b), shell2=shell(0x4a4438), accent=shell(0xe8742c, wear=.2), slide=dict(c=0x575d66, r=.40, m=.65, wear=.6, under=0xb0b6bc, edge=.6))
    g = Gun('pistol', muzzle=(0, .074, -.186), gripL=(-.012, -.025, -.008), home=(0, 0, 0))
    out = lambda q: poly((-.054, .050, .006), (-.050, .0612), (.020, .0612), (.020, .016, .006), (.012, -.006, .010), (.004, -.040, .012), (-.004, -.078, .004), (-.050, -.076, .005), (-.048, -.066, .006), (-.034, -.016, .016), (-.038, .012, .010), (-.054, .034, .006))
    g.part('grip', lambda q: prism(out(q), .0320, rim=.0080, rseg=6 if q else 2, where=lambda f, u: u < .040), 'shell', bevel=.001, lo_bevel=False)
    g.part('panel', lambda q: both(lambda s: prism(poly((-.030, .010, .006), (.010, .010, .006), (.000, -.066, .005), (-.040, -.064, .006), (-.026, -.014, .012)), .0030, s * .0160)), 'rubber', bevel=.0012)
    def scales(P, N):
        x, fo, u = P.T
        a, b = (fo * .9 + u * .42) * 560, (fo * .42 - u * .9) * 560
        return ((abs((a + b) % 2 - 1) + abs((a - b) % 2 - 1)) / 2 - .5) * .0011 * (abs(N[:, 0]) > .6)
    g.bump(scales, 'panel')
    g.part('frame', lambda q: prism(poly((-.020, .042), (-.020, .0615), (.160, .0615), (.160, .040, .006), (.146, .034, .004), (.084, .034, .004), (.072, .042), (.020, .046)), .0300, rim=.0035, where=lambda f, u: u < .055), 'shell')
    g.part('railcut', lambda q: prism(poly((.090, .035), (.152, .035), (.148, .027), (.142, .027), (.140, .031), (.130, .031), (.128, .027), (.120, .027), (.118, .031), (.108, .031), (.106, .027), (.094, .027)), .0215), 'shell2', bevel=.0008)
    g.part('guard', lambda q: prism(strap_line([(.014, .010), (.024, -.004), (.052, -.006), (.070, .000), (.078, .016), (.080, .040)], .0055), .0125), 'shell', bevel=.0014)
    g.part('trigger', lambda q: prism(strap_line(curve([(.040, .044), (.034, .026), (.042, .008)], 12 if q else 6), .0055), .0080), 'accent', bevel=.0012)
    g.part('levers', lambda q: both(lambda s: merge(prism(poly((-.018, .050, .002), (.034, .052, .002), (.034, .058, .002), (-.018, .060, .002)), .0030, s * .0158), lathe([(min(s * .014, s * .0172), .0045), (max(s * .014, s * .0172), .0045)], .018, 0, 24 if q else 10, axis='x', at=.012))), 'metal', bevel=.0007)
    # Slide
    g.part('slide', lambda q: prism(poly((-.052, .062), (-.052, .080, .004), (-.044, .0905), (.170, .0905), (.182, .084), (.182, .062)), .0320, rim=.0065, where=lambda f, u: u > .075), 'slide', group='bolt', bevel=.0011,
           cut=[lambda q: prism(poly((.040, .078, .002), (.094, .078, .002), (.094, .1), (.040, .1)), .022, .010), lambda q: lathe([(.160, .0078), (.20, .0078)], .0745, 0, 32 if q else 14)] +
               [lambda q, s=s: both(lambda k: prism(s, .0036, k * .0162)) for s in slots(-.044, -.006, 5, .058, .0830, .004, .46, .0006) + slots(.128, .160, 4, .058, .0830, .004, .46, .0006)] +
               [lambda q: box(.0115, .006, .042, 0, .0910, .114)])
    g.part('chamber', lambda q: prism(poly((.043, .070), (.091, .070), (.091, .0885), (.043, .0885)), .0225), 'steel', group='bolt', bevel=.0010)
    g.part('bore', tube([(.150, .0072), (.186, .0072)], .0745, lo=14), 'steel', bevel=.0006, cut=[lambda q: lathe([(.170, .0046), (.20, .0046)], .0745, 0, 24 if q else 10)])
    g.part('rear', lambda q: prism(poly((-.044, .0895), (-.022, .0895), (-.026, .0985), (-.044, .0985)), .0230), 'metal', group='bolt', bevel=.0008, cut=[lambda q: box(.0068, .012, .1, 0, .1000, -.03)])
    g.part('front', lambda q: prism(poly((.154, .0895), (.170, .0895), (.168, .0985), (.160, .0985)), .0044), 'metal', group='bolt', bevel=.0006)
    for x in (-.0078, .0078): g.plain('glow', 0x5dff8a, lambda q, x=x: lathe([(-.0447, .0014), (-.0441, .0014)], .0945, x, 10), 0, 'bolt')
    g.plain('glow', 0xff8a3a, lambda q: lathe([(.1575, .0013), (.1600, .0013)], .0955, 0, 10), 0, 'bolt')
    g.part('magbody', lambda q: prism(poly((-.041, -.080), (-.010, -.080), (.010, .040), (-.018, .040)), .0220), 'metal', group='mag', bevel=.0010, uvk=.6)
    g.part('magfoot', lambda q: prism(poly((-.056, -.078, .003), (.002, -.080, .004), (.002, -.092, .004), (-.058, -.090, .004)), .0310, rim=.005), 'poly', group='mag')
    g.paint('accent', lambda f, u, x: abs(f - u * .5 - .076) < .0022, 'slide')
    g.seam(.112, only='slide', w=.0010)
    g.line([(.086, .046), (.150, .046)], 'lr', .0016, 'frame')
    g.screw(.066, .053, .0030, 'lr', 'frame')
    g.screw(-.040, .046, .0030, 'lr', 'grip')
    g.text('45', .034, .0665, .0125, 'l', 'white', 'slide')
    g.text('45', -.002, .0665, .0125, 'r', 'white', 'slide')
    g.places['sight'] = (0, .0960, 0)
    return g, m


def carbine():
    """Sương Giá: a sealed ice-blue body that runs into one long silencer, with frost glowing in its vents and in the magazine."""
    m = BASE | dict(shell=shell(0x7f9bab, under=0x6f8794), shell2=shell(0xb4bec4, wear=.2), accent=shell(0x3fb6e8, wear=.2), ice=dict(c=0x5fa9c6, r=.16, m=.1, wear=.05, um=0, under=0xd8f4ff, edge=.8), poly=BASE['poly'] | dict(c=0x2b3640))
    g = Gun('carbine', muzzle=(0, .062, -.640), gripL=(0, .014, -.285), home=(0, 0, -.1))
    grip(g)
    g.part('core', lambda q: bar(octa(.038, .030, .095, .5, .3), -.110, .200), 'metal')
    g.part('lower', lambda q: prism(poly((-.132, .056), (-.118, .034, .008), (-.030, .022, .010), (.030, .026), (.058, .026), (.064, -.014, .004), (.136, -.022, .004), (.142, .030), (.170, .040), (.176, .056)), .042, rim=.004), 'poly', cut=[lambda q: box(.030, .08, .064, 0, -.02, .098)])
    # One unbroken line from the back of the receiver down to the fore-end
    g.part('shell', lambda q: prism(poly((-.150, .064, .004), (-.128, .046, .006), (.020, .040), (.150, .036), (.330, .036, .010), (.372, .058, .006), (.352, .092, .008), (.120, .0985), (-.110, .0985, .010), (-.150, .082, .006)), .0520, rim=.0130, where=lambda f, u: u > .062), 'shell',
           cut=[lambda q: prism(poly((-.010, .066, .003), (.060, .066, .003), (.070, .087, .003), (-.010, .087, .003)), .03, .030)] +
               [lambda q, s=s: both(lambda k: prism(s, .012, k * .026)) for s in slots(.212, .330, 4, .052, .080, .018, .42, .003)])
    g.part('port', lambda q: prism(poly((-.008, .068), (.060, .068), (.068, .085), (-.008, .085)), .004, .0210), 'steel', bevel=.0008)
    g.part('inner', lambda q: bar(octa(.036, .046, .086, .5), .190, .345), 'dark', bevel=0, uvk=.4)
    g.plain('glow', 0x7fdcff, lambda q: both(lambda s: box(.0010, .0030, .108, s * .0196, .066, .271)), 0)
    g.part('belly', lambda q: prism(poly((.172, .038), (.330, .038), (.316, .022, .006), (.206, .016, .010)), .034, rim=.007), 'rubber')
    # Silencer: a tapering eight-sided can, two rings of frost white
    g.part('neck', tube([(.350, .0170), (.392, .0170)], .062, lo=14), 'metal', bevel=.0008)
    g.part('can', lambda q: bar([(x, .062 + y) for x, y in ring(0, 0, .0250, 8, math.pi / 8)], .386, .632, end=[(x, .062 + y) for x, y in ring(0, 0, .0215, 8, math.pi / 8)]), 'shell2', bevel=.0020,
           cut=[lambda q: lathe([(.606, .0085), (.66, .0085)], .062, 0, 40 if q else 14)])
    g.part('cap', lambda q: bar([(x, .062 + y) for x, y in ring(0, 0, .0232, 8, math.pi / 8)], .622, .640), 'poly', bevel=.0015, cut=[lambda q: lathe([(.60, .0080), (.66, .0080)], .062, 0, 40 if q else 14)])
    g.part('band', lambda q: bar([(x, .062 + y) for x, y in ring(0, 0, .0262, 8, math.pi / 8)], .398, .416), 'accent', bevel=.0012)
    rail(g, -.086, .160, .0985)
    # A thin stock drawn in one curve
    g.part('stock', lambda q: prism(poly((-.140, .050, .004), (-.140, .092, .006), (-.284, .090, .005), (-.288, -.044, .006), (-.258, -.046, .010), (-.262, .020, .020), (-.220, .058, .020), (-.170, .056, .010)), .034, rim=.009), 'shell')
    g.part('strut', lambda q: prism(poly((-.136, .050), (-.150, .034, .004), (-.262, -.020, .004), (-.268, -.034), (-.254, -.034), (-.140, .022, .006), (-.120, .040)), .018, rim=.004), 'metal')
    pad(g, -.304, -.048, .092, .034)
    mag = lambda q: [*curve([(.060, .030), (.062, -.040), (.076, -.100), (.098, -.150)], 14 if q else 6), *curve([(.156, -.128), (.140, -.084), (.132, -.036), (.130, .030)], 14 if q else 6)]
    g.part('magbody', lambda q: prism(mag(q), .0265, rim=.005), 'ice', group='mag', bevel=.001)
    g.part('magfoot', lambda q: prism(poly((.090, -.146), (.156, -.120), (.164, -.136, .004), (.096, -.163, .004)), .033, rim=.004), 'shell2', group='mag')
    g.part('handle', lambda q: merge(box(.018, .0080, .012, -.032, .078, .024), lathe([(-.044, .0062), (-.034, .0062)], .078, 0, 28 if q else 10, axis='x', at=.024)), 'accent', group='bolt', bevel=.0012)
    sight = reflex(g, .040, .1047, 'ring', 0x7fe4ff)
    g.paint('shell2', lambda f, u, x: (f + u * .9 > .196) & (f + u * .9 < .214), 'shell')
    g.paint('accent', lambda f, u, x: (f + u * .9 > .220) & (f + u * .9 < .2255), 'shell')
    # Snowflake: three crossing strokes
    def flake(f, u, x):
        a, b = f + .100, u - .071
        r, t = np.hypot(a, b), np.arctan2(b, a)
        return (r < .0125) & (abs(np.sin(t * 3)) * r < .0024)
    g.paint('shell2', flake, 'shell')
    g.seam(-.060, only='shell', lean=.4)
    g.line([(-.130, .057), (.140, .050)], 'lr', only='shell')
    for f, u in ((-.138, .072), (.160, .046)): g.screw(f, u, .0036, 'lr', 'shell')
    g.text('03', .006, .0500, .0165, 'l', 'shell2', 'shell')
    g.text('03', -.030, .0500, .0165, 'r', 'shell2', 'shell')
    g.places['sight'] = sight
    return g, m


def drumgun():
    """Trống Đồng: a short, round-shouldered gun built around its magazine, a bronze drum with a star at its heart."""
    m = BASE | dict(shell=shell(0x8f4460), shell2=shell(0x2d2536, wear=.3), accent=shell(0xf0c060, wear=.2), bronze=dict(c=0xb07c3a, r=.38, m=.55, wear=.35, under=0xe8c078, edge=.6), relief=dict(c=0x5a3a1c, r=.6, m=.3, wear=0))
    g = Gun('drumgun', muzzle=(0, .062, -.500), gripL=(0, -.010, -.262), home=(0, 0, -.122))
    grip(g)
    g.part('core', lambda q: bar(octa(.042, .028, .094, .5, .3), -.110, .220), 'metal')
    g.part('lower', lambda q: prism(poly((-.120, .056), (-.108, .034, .006), (-.030, .022, .010), (.030, .026), (.074, .026), (.080, .010, .004), (.164, .010, .004), (.170, .030), (.206, .038), (.212, .056)), .046, rim=.005), 'poly', cut=[lambda q: box(.032, .08, .070, 0, 0, .122)])
    g.part('shell', lambda q: prism(poly((-.140, .062, .010), (-.110, .044, .010), (.040, .038), (.200, .038, .008), (.226, .062, .010), (.204, .0965, .014), (-.106, .0965, .020), (-.140, .084, .010)), .0580, rim=.0150, where=lambda f, u: u > .058), 'shell',
           cut=[lambda q: prism(poly((.004, .062, .004), (.076, .062, .004), (.076, .084, .004), (.004, .084, .004)), .03, .033)])
    g.part('port', lambda q: prism(poly((.006, .064), (.076, .064), (.076, .082), (.006, .082)), .004, .0232), 'steel', bevel=.0008)
    # Barrel: cooling rings under a bronze cap
    prof = [(.212, .0190)]
    for i in range(9): prof += [(.222 + i * .0215, .0170), (.223 + i * .0215, .0245), (.2325 + i * .0215, .0245), (.2335 + i * .0215, .0170)]
    g.part('rings', tube(prof + [(.424, .0170)], .062, lo=18), 'metal', bevel=.0008, lo_bevel=False)
    g.part('barrel', tube([(.420, .0135), (.450, .0135)], .062), 'metal', bevel=.0007)
    g.part('bell', tube([(.440, .0160), (.456, .0190), (.484, .0222), (.500, .0262)], .062, lo=20, hi=64), 'bronze', bevel=.0012, cut=[lambda q: lathe([(.470, .0110), (.501, .0200)], .062, 0, 48 if q else 16)])
    g.part('post', lambda q: prism(poly((.404, .080), (.420, .080), (.417, .104, .003), (.408, .104, .003)), .0060), 'poly')
    g.part('fore', lambda q: prism(poly((.222, .044), (.300, .044), (.302, .030, .006), (.284, .004, .014), (.286, -.050, .010), (.270, -.066, .008), (.246, -.064, .008), (.240, -.040, .012), (.244, .000, .014), (.226, .026, .006)), .034, rim=.010, rseg=3 if q else 2), 'shell2', bevel=.001, lo_bevel=False)
    for i in range(3): g.line([(.23, -.010 - i * .017), (.30, -.010 - i * .017)], 'lr', .0040, 'fore')
    rail(g, -.080, .150, .0965)
    # Stock
    g.part('stock', lambda q: prism(poly((-.120, .044, .006), (-.120, .088, .008), (-.262, .084, .008), (-.268, -.050, .010), (-.232, -.054, .012), (-.196, .010, .024), (-.150, .034, .014)), .044, rim=.014), 'shell2')
    g.part('butt', lambda q: prism(poly((-.258, .086, .004), (-.272, .086, .006), (-.278, -.054, .006), (-.262, -.054, .004)), .046, rim=.006), 'bronze')
    # The drum
    F, U, R = .122, -.052, .0660
    turn = lambda prof: lambda q: lathe(prof, U, 0, 72 if q else 28, axis='x', at=F)
    g.part('drum', turn([(-.0270, R - .008), (-.0235, R - .001), (-.0195, R), (.0195, R), (.0235, R - .001), (.0270, R - .008)]), 'bronze', group='mag', bevel=.0012)
    g.part('heads', lambda q: both(lambda s: lathe(sorted([(s * .0260, .0540), (s * .0292, .0525)]), U, 0, 72 if q else 28, axis='x', at=F)), 'bronze', group='mag', bevel=.0010)
    g.part('boss', lambda q: both(lambda s: lathe(sorted([(s * .0285, .0090), (s * .0325, .0070)]), U, 0, 40 if q else 14, axis='x', at=F)), 'steel', group='mag', bevel=.0010)
    g.part('tower', lambda q: prism(poly((.094, -.010), (.150, -.010), (.150, .040), (.094, .040)), .0280, rim=.003), 'poly', group='mag')
    polar = lambda f, u: (np.hypot(f - F, u - U), np.arctan2(u - U, f - F))
    def star(f, u, x):
        r, t = polar(f, u)
        k = abs((t / (2 * math.pi) * 12) % 1 - .5) * 2
        return (r < .012 + .0125 * k ** 1.3)
    def circles(f, u, x):
        r, t = polar(f, u)
        teeth = (r > .0330) & (r < .0400) & (abs((t / (2 * math.pi) * 28) % 1 - .5) * 2 > (r - .0330) / .0070)
        dots = np.hypot(r - .0455, (((t / (2 * math.pi) * 30) % 1) - .5) * 2 * math.pi * .0455 / 30) < .0021
        return teeth | dots | (abs(r - .0305) < .0009) | (abs(r - .0420) < .0008) | (abs(r - .0492) < .0009)
    g.paint('relief', circles, 'heads')
    g.paint('accent', star, 'heads')
    g.bump(lambda P, N: np.where(abs(N[:, 0]) < .3, np.cos(np.arctan2(P[:, 2] - U, P[:, 1] - F) * 40) * .0006, 0), 'drum')
    g.part('handle', lambda q: merge(box(.018, .0085, .012, -.034, .078, .040), lathe([(-.047, .0068), (-.036, .0068)], .078, 0, 28 if q else 10, axis='x', at=.040)), 'accent', group='bolt', bevel=.0012)
    sight = reflex(g, .026, .1027, 'arch', 0xffc24a)
    # Livery: a woven band of diamonds, the pattern of Tempo's jacket
    row = lambda f, u, u0, h: abs(((f + 1) / .018) % 1 - .5) * 2 + abs(u - u0) / h
    g.paint('shell2', lambda f, u, x: abs(u - .0535) < .0072, 'shell')
    g.paint('accent', lambda f, u, x: (row(f, u, .0535, .0062) < .85) & (row(f, u, .0535, .0062) > .40), 'shell')
    g.paint('accent', lambda f, u, x: abs(f + .140 - (u - .06) * .4) < .0026, 'stock')
    g.seam(-.060, only='shell', lean=-.2)
    for f, u in ((-.126, .072), (.206, .066)): g.screw(f, u, .0038, 'lr', 'shell')
    g.text('08', -.040, .0680, .0170, 'l', 'accent', 'shell')
    g.text('08', -.040, .0680, .0170, 'r', 'accent', 'shell')
    g.places['sight'] = sight
    return g, m


def revolver():
    """Sấm Rền: a long eight-sided barrel, a heavy six-shot cylinder and a walnut handle."""
    m = BASE | dict(shell=shell(0x6e4229, wear=.3), shell2=shell(0x3d2a20, wear=.3), accent=shell(0xe8c070, wear=.2), frame=dict(c=0x5c6670, r=.36, m=.70, wear=.5, under=0xb8c0c8, edge=.6))
    g = Gun('revolver', muzzle=(0, .080, -.262), gripL=(-.012, -.025, -.008), home=(0, .0665, -.066))
    C = .0665
    out = lambda q: poly((-.040, .070, .008), (.006, .064, .006), (.014, .030, .010), (.010, .004, .012), (.004, -.034, .016), (.004, -.074, .010), (-.006, -.088, .008), (-.050, -.082, .010), (-.052, -.066, .010), (-.034, -.018, .024), (-.040, .024, .012), (-.054, .052, .008))
    g.part('grip', lambda q: prism(out(q), .0330, rim=.0100, rseg=6 if q else 2, where=lambda f, u: u < .050), 'shell', bevel=.001, lo_bevel=False)
    def scales(P, N):
        x, fo, u = P.T
        a, b = (fo * .9 + u * .42) * 480, (fo * .42 - u * .9) * 480
        return ((abs((a + b) % 2 - 1) + abs((a - b) % 2 - 1)) / 2 - .5) * .0010 * (abs(N[:, 0]) > .6) * step(-.066, -.058, u) * (1 - step(-.012, -.004, u))
    g.bump(scales, 'grip')
    g.part('medal', lambda q: both(lambda s: lathe(sorted([(s * .0150, .0062), (s * .0176, .0055)]), .012, 0, 32 if q else 12, axis='x', at=-.012)), 'accent', bevel=.0006)
    g.part('frame', lambda q: prism(poly((-.044, .058, .006), (-.020, .040, .008), (.030, .036, .006), (.100, .038, .004), (.112, .050, .004), (.112, .092), (.100, .1000), (-.004, .1000, .004), (-.024, .090, .006), (-.046, .078, .008)), .0290, rim=.0055, where=lambda f, u: u > .080 or u < .044 or f < .03), 'frame',
           cut=[lambda q: prism(poly((.040, .0435, .002), (.0925, .0435, .002), (.0925, .0920, .002), (.040, .0920, .002)), .1)])
    g.part('guard', lambda q: prism(strap_line([(.010, .012), (.022, -.002), (.050, -.005), (.070, .002), (.078, .018), (.080, .040)], .0055), .0120), 'frame', bevel=.0014)
    g.part('trigger', lambda q: prism(strap_line(curve([(.042, .042), (.034, .024), (.043, .006)], 12 if q else 6), .0055), .0076), 'steel', bevel=.0012)
    # Barrel: flat sides, a full lug underneath, vents under the top rib
    g.part('barrel', lambda q: bar(octa(.0270, .066, .0945, .6, .4), .106, .262), 'frame', bevel=.0014, cut=[lambda q: lathe([(.236, .0072), (.30, .0072)], .080, 0, 40 if q else 14)])
    g.part('lug', lambda q: prism(poly((.104, .042, .004), (.226, .046, .008), (.250, .066, .006), (.104, .068)), .0205, rim=.005), 'shell2')
    g.part('rib', lambda q: prism(poly((.094, .0930), (.258, .0930), (.252, .1020, .003), (.094, .1020)), .0105), 'frame', cut=[lambda q, s=s: prism(s, .1) for s in slots(.112, .244, 5, .0945, .0990, 0, .35, .001)])
    g.part('bore', tube([(.225, .0075), (.240, .0075)], .080, lo=10), 'dark', bevel=0, uvk=.4)
    # Cylinder: turns about u = C
    flutes = [lambda q, i=i: lathe([(.070, .0052), (.100, .0052)], C + .0262 * math.sin(i * math.pi / 3), .0262 * math.cos(i * math.pi / 3), 24 if q else 8) for i in range(6)]
    g.part('cylinder', tube([(.0440, .0205), (.0460, .0232), (.0850, .0232), (.0890, .0205)], C, lo=24, hi=72), 'frame', group='mag', cut=flutes, bevel=.0008)
    g.part('cases', lambda q: merge(*[lathe([(.0418, .0058), (.0445, .0058)], C + .0145 * math.sin((i + .5) * math.pi / 3), .0145 * math.cos((i + .5) * math.pi / 3), 20 if q else 8) for i in range(6)]), 'brass', group='mag', bevel=0)
    g.part('rod', tube([(.030, .0040), (.100, .0040)], C, lo=8), 'steel', group='mag', bevel=0)
    g.part('hammer', lambda q: prism(poly((-.018, .072), (-.014, .098, .003), (-.030, .108, .003), (-.046, .110, .003), (-.044, .102, .003), (-.034, .096, .005), (-.034, .072)), .0082, rim=.0015), 'steel', group='bolt', bevel=.0008)
    g.part('rear', lambda q: prism(poly((.000, .0990), (.018, .0990), (.014, .1085), (.000, .1085)), .0200), 'metal', bevel=.0008, cut=[lambda q: box(.0066, .012, .1, 0, .1105, .01)])
    g.part('front', lambda q: prism(poly((.226, .1010), (.252, .1010), (.246, .1110, .002), (.240, .1110)), .0042), 'accent', bevel=.0006)
    g.paint('accent', lambda f, u, x: (abs(f - .114) < .0016) | (abs(f - .119) < .0009), 'barrel')
    # Lightning along the barrel
    zig = lambda f: .0800 + .0042 * (np.abs(((f - .130) / .026) % 1 - .5) * 4 - 1)
    g.paint('accent', lambda f, u, x: (abs(u - zig(f)) < .0012) & (f > .130) & (f < .222) & (abs(x) > .012), 'barrel')
    for f, u in ((.028, .046), (-.012, .066), (.104, .046)): g.screw(f, u, .0030, 'lr', 'frame')
    g.places['sight'] = (0, .1068, 0)
    return g, m


def mpistol():
    """Liên Thanh: a square machine pistol with a caged muzzle, a stub of a brace and a magazine twice the length of its handle."""
    m = BASE | dict(shell=shell(0xa27c42), shell2=shell(0x3a3f45, wear=.35), accent=shell(0xf4efe2, wear=.2))
    g = Gun('mpistol', muzzle=(0, .076, -.236), gripL=(-.012, -.025, -.008), home=(0, 0, 0))
    out = lambda q: poly((-.048, .050, .004), (.020, .050), (.020, .016, .006), (.012, -.006, .010), (.004, -.040, .012), (-.004, -.074, .004), (-.050, -.072, .005), (-.034, -.016, .016), (-.040, .020, .010))
    g.part('grip', lambda q: prism(out(q), .0330, rim=.0080, rseg=6 if q else 2, where=lambda f, u: u < .040), 'poly', bevel=.001, lo_bevel=False)
    for i in range(5): g.line([(-.06, -.010 - i * .012), (.03, -.004 - i * .012)], 'lr', .0030, 'grip')
    g.part('guard', lambda q: prism(strap_line([(.012, .012), (.024, -.004), (.054, -.006), (.074, .000), (.082, .016), (.084, .044)], .0060), .0140), 'poly', bevel=.0014)
    g.part('trigger', lambda q: prism(strap_line(curve([(.040, .048), (.034, .028), (.042, .010)], 12 if q else 6), .0055), .0080), 'accent', bevel=.0012)
    g.part('lower', lambda q: prism(poly((-.064, .046, .004), (-.058, .062), (.160, .062), (.158, .036, .004), (.140, .030, .004), (.090, .030, .004), (.078, .042), (.010, .044)), .0340, rim=.004), 'shell2')
    g.part('shell', lambda q: prism(poly((-.070, .062, .004), (-.074, .094, .006), (-.058, .1040, .004), (.146, .1040, .006), (.164, .092, .004), (.164, .058)), .0400, rim=.0065), 'shell',
           cut=[lambda q: prism(poly((.040, .070, .002), (.092, .070, .002), (.092, .088, .002), (.040, .088, .002)), .02, .023), lambda q: box(.0110, .014, .100, 0, .104, .020)] +
               [lambda q, s=s: both(lambda k: prism(s, .004, k * .0205)) for s in slots(-.060, -.022, 4, .066, .092, .008, .44, .001)])
    g.part('port', lambda q: prism(poly((.041, .071), (.091, .071), (.091, .087), (.041, .087)), .004, .0150), 'steel', bevel=.0006)
    # Caged muzzle
    g.part('cage', lambda q: bar(octa(.0340, .056, .0980, .5, .5), .160, .228), 'shell2', bevel=.0015, cut=[lambda q, s=s: prism(s, .1) for s in slots(.170, .222, 3, .066, .088, .006, .5, .002)] + [lambda q: lathe([(.15, .0105), (.25, .0105)], .076, 0, 32 if q else 12)])
    g.part('barrel', tube([(.150, .0082), (.236, .0082)], .076, lo=12), 'metal', bevel=.0006, cut=[lambda q: lathe([(.215, .0050), (.25, .0050)], .076, 0, 24 if q else 10)])
    g.part('brace', lambda q: prism(poly((-.066, .066), (-.066, .092), (-.094, .090, .005), (-.098, .040, .006), (-.086, .038, .004), (-.082, .066, .006)), .0260, rim=.005), 'rubber')
    g.part('knob', lambda q: merge(box(.0095, .010, .016, 0, .1060, .040), lathe([(.1090, .0075), (.1150, .0068)], 0, 0, 24 if q else 10, axis='u', at=.040)), 'steel', group='bolt', bevel=.0008)
    g.part('rear', lambda q: prism(poly((-.066, .1020), (-.048, .1020), (-.050, .1215, .002), (-.064, .1215, .002)), .0230), 'metal', bevel=.0008, cut=[lambda q: box(.0085, .014, .1, 0, .1215, -.05)])
    g.part('front', lambda q: prism(poly((.134, .1020), (.152, .1020), (.148, .1190, .002), (.140, .1190, .002)), .0044), 'metal', bevel=.0006)
    g.plain('glow', 0xffb040, lambda q: lathe([(.1385, .0013), (.1405, .0013)], .1165, 0, 10), 0)
    g.part('magbody', lambda q: prism(poly((-.038, .040), (.008, .040), (-.006, -.040), (-.012, -.150), (-.050, -.146), (-.046, -.040)), .0230, rim=.002), 'metal', group='mag', bevel=.0010, uvk=.7)
    g.part('magfoot', lambda q: prism(poly((-.056, -.142, .003), (-.006, -.147, .004), (-.006, -.160, .004), (-.056, -.155, .004)), .0300, rim=.004), 'shell', group='mag')
    for i in range(4): g.line([(-.060, -.088 - i * .014), (.000, -.088 - i * .014)], 'lr', .0030, 'magbody')
    haz = lambda f, u: np.floor((f - u * .8) / .0085) % 2 == 0
    g.paint('shell2', lambda f, u, x: haz(f, u) & (f > .102) & (f < .150) & (u > .066) & (u < .096), 'shell')
    for f, u in ((-.052, .054), (.030, .052), (.146, .046)): g.screw(f, u, .0032, 'lr', 'lower')
    g.text('09', .010, .0740, .0140, 'l', 'accent', 'shell')
    g.text('09', -.014, .0740, .0140, 'r', 'accent', 'shell')
    g.places['sight'] = (0, .1175, 0)
    return g, m


ALL = dict(ar=ar, smg=smg, pdw=pdw, lmg=lmg, shotgun=shotgun, br=br, dmr=dmr, sniper=sniper, pistol=pistol, carbine=carbine, drumgun=drumgun, revolver=revolver, mpistol=mpistol)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for id in want or ALL:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.world = bpy.data.worlds.new('w')
        bpy.context.scene.world.light_settings.distance = .12
        try: g, m = ALL[id]()
        except Exception:
            print(id, 'FAILED')
            traceback.print_exc()
            continue
        export(g, m, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'public', 'guns'), int(os.environ.get('GUN_SIZE') or 1024))
