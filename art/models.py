"""One function per box kind or decor kind. Box models get the size of their collision box (w, h, d) and must fill it.
Local frame: origin at the middle of the floor of the box; -z is the front."""
import math
import numpy as np
from kit import at, rgb, shade

PI = math.pi
STEEL, DARK, WHITE, RUBBER = 0x6d7378, 0x24282c, 0xd8d8d0, 0x1b1c1e
WOOD, OLDWOOD = 0xc9a071, 0x9a7a58
BOX, DECOR = {}, {}
def box(*names):
    def f(fn):
        for n in names: BOX[n] = fn
        return fn
    return f
def decor(*names):
    def f(fn):
        for n in names: DECOR[n] = fn
        return fn
    return f

# ---------- walls, floors, roofs ----------

STRUCT = {  # kind: material, tint, trim along the bottom, coping on top
    'conc': ('conc', 0xffffff, 0, 1), 'brick': ('brick', 0xffffff, 1, 0), 'plaster': ('plaster', 0xe8dcc0, 1, 0), 'sheet': ('sheet', 0x8a959b, 0, 0),
    'panel': ('paint', 0xc6ced0, 1, 0), 'stone': ('stone', 0xd8b8a4, 0, 0), 'ruin': ('ruin', 0xffffff, 0, 0), 'ruinstone': ('stone', 0xd0ae98, 0, 0), 'stonelow': ('oldstone', 0xe4dccb, 0, 1),
}
@box(*STRUCT)
def wall(k, w, h, d, o):
    mat, c, trim, cope = STRUCT[o['k']]; c = o.get('c', c)
    k.flatbox(w, h, d, mat, c, 'xXzZ' + ('Y' if h > .2 else '') + ('y' if o['y'] > .1 else ''))
    long = max(w, d); X = w >= d; t = min(w, d)
    if o['y'] < .1 and h > .5 and not o.get('edge') and t < 1.2:
        if trim:  # skirting
            s = shade(c, .55) if mat != 'brick' else 0x8d8a84
            m = 'plain' if mat == 'paint' else 'conc'
            if X: k.box(w + .02, .16, d + .05, m, s, b=.01, seg=3)
            else: k.box(w + .05, .16, d + .02, m, s, b=.01, seg=3)
    if t < 1.2 and (o.get('edge') or o.get('cap') or (cope and h > 1.5)):
        tiled = o['k'] == 'stone' or o['k'] == 'plaster'
        e = .22 if tiled else .1
        if tiled: tilecap(k, w, d, h, .5)
        else: k.box(w + e, .14, d + e, 'conc', 0xd9d6cc, y=h, b=.03, seg=4)
    elif o['k'] in ('ruin', 'ruinstone', 'stonelow'):
        # broken crest: loose blocks on the edge
        n = int(long / .45)
        for i in range(n):
            if o['k'] != 'stonelow' and k.rng.random() < .3: continue
            q = (i + .5) / n * long - long / 2; hh = k.rng.uniform(.06, .3 if o['k'] != 'stonelow' else .1)
            with at(k, q if X else 0, h - .02, 0 if X else q, ry=k.rng.normal(0, .08)): k.box(.43 if X else t * .96, hh, t * .96 if X else .43, mat, shade(c, k.rng.uniform(.75, 1)), b=.03)
        for _ in range(int(long * 1.2)):
            s = k.rng.uniform(.08, .22); a = k.rng.uniform(-long / 2, long / 2); q = k.rng.choice([-1, 1]) * (t / 2 + k.rng.uniform(.08, .5))
            with at(k, a if X else q, 0, q if X else a, ry=k.rng.uniform(0, 3)): k.box(s, s * .7, s * .8, mat, shade(c, k.rng.uniform(.6, .95)), b=.02)
    if o['k'] == 'sheet' and h > 2 and long > 1:  # rails holding the cladding
        for y in np.arange(1.2, h, 2.1):
            for s in (-1, 1):
                with at(k, 0 if X else s * (t / 2 + .03), y, s * (t / 2 + .03) if X else 0): k.box(w if X else .06, .1, .06 if X else d, 'paint', shade(c, .7), b=.008, seg=3)

def tilecap(k, w, d, h, rise):
    """Small tiled roof along the top of a wall."""
    X = w >= d; L, t = (w, d) if X else (d, w); half = t / 2 + .28
    with at(k, 0, h, 0, ry=0 if X else PI / 2):
        k.box(L, .1, t + .3, 'plaster', 0xcabda6, b=.02, seg=4)
        for s in (-1, 1):
            k.grid(lambda u, v: ((u - .5) * L, .08 + rise * (1 - v) ** .8, s * v * half), max(2, int(L / 2.5)), 3, 'tiles', 0xcf9c7a, uv=(L * .42, half * .5)) if s > 0 else \
                k.grid(lambda u, v: ((.5 - u) * L, .08 + rise * (1 - v) ** .8, s * v * half), max(2, int(L / 2.5)), 3, 'tiles', 0xcf9c7a, uv=(L * .42, half * .5))
        k.tube([(-L / 2, rise + .1, 0), (0, rise + .1, 0), (L / 2, rise + .1, 0)], .08, 'plaster', 0xb9a78a, 6)

@box('roof', 'plank', 'ceiling', 'slab', 'terrace2', 'stone_')
def slabbox(k, w, h, d, o):
    m = {'roof': ('conc', 0x8f908c), 'plank': ('plank', 0xffffff), 'ceiling': ('plaster', o.get('c', 0xcfc6b2)), 'slab': ('slab', 0xffffff), 'terrace2': ('oldstone', 0xe8dfce)}[o['k']]
    k.flatbox(w, h, d, *m, faces='xXzZY' + ('y' if o['y'] > .1 and o['k'] != 'roof' else ''))
    if o['k'] == 'roof': k.flatbox(w, h, d, 'conc', 0xe2e5e4, 'y')
    if o['k'] == 'roof' and w * d > 20:
        for s in (-1, 1):
            k.box(w + .12, .22, .1, 'paint', 0x5b6064, y=h - .08, z=s * (d / 2 + .02), b=.01, seg=4); k.box(.1, .22, d + .12, 'paint', 0x5b6064, x=s * (w / 2 + .02), y=h - .08, b=.01, seg=4)
        if o['y'] < 8:
            for _ in range(int(w * d / 45)): k.blob(k.rng.uniform(.3, .8), .02, k.rng.uniform(.3, .8), 'ground', 0x9a958a, k.rng.uniform(-.4, .4) * w, h + .005, k.rng.uniform(-.4, .4) * d, seg=8)
    if o['k'] == 'terrace2':
        for y, e in ((h - .16, .1), (0, .12)):
            for s in (-1, 1): k.box(w + e * 2, .16, .12, 'oldstone', 0xd8cdb8, y=y, z=s * (d / 2 + e / 2), b=.02, seg=3); k.box(.12, .16, d + e * 2, 'oldstone', 0xd8cdb8, x=s * (w / 2 + e / 2), y=y, b=.02, seg=3)
    if o['k'] == 'slab' and h < 1.4 and w * d < 6: k.box(w + .03, .05, d + .03, 'conc', 0xcfccc2, y=h - .045, b=.01)

@box('tileroof')
def tileroof(k, w, h, d, o):
    """Gabled tile roof over a flat collision slab."""
    k.flatbox(w, h, d, 'plank', 0xd8c0a0, 'y')
    X = w >= d; L, D = (w, d) if X else (d, w); rise = min(1.6, D * .22); half = D / 2 + .25; c = 0xd8a888
    with at(k, 0, 0, 0, ry=0 if X else PI / 2):
        for s in (-1, 1):
            f = lambda u, v, s=s: (((u - .5) if s > 0 else (.5 - u)) * (L + .3), .12 + rise * (1 - v) ** 1.12, s * v * half)
            k.grid(f, max(3, int(L / 2)), 4, 'tiles', c, uv=((L + .3) * .42, half * .46))
            k.grid(lambda u, v, s=s: (((.5 - u) if s > 0 else (u - .5)) * (L + .3), .06 + rise * (1 - v) ** 1.12, s * v * half), max(3, int(L / 2)), 2, 'plank', 0xb89878)
            k.box(L + .3, .09, .06, 'plank', 0xa06a48, y=.03, z=s * (half - .02), b=.01, seg=2.5)
            n = int(L / .9)
            for i in range(n): k.box(.07, .07, .5, 'plank', 0xa06a48, (i + .5) / n * L - L / 2, .02, s * (half - .3), b=.01)
        for s in (-1, 1): k.prism([(-half * .98, .05), (half * .98, .05), (0, rise + .06)], .12, 'plaster', 0xdcc394, z=0) if False else None
        with at(k, 0, 0, 0, ry=PI / 2):
            for s in (-1, 1): k.prism([(-half * .96, .06), (half * .96, .06), (0, rise + .08)], .1, 'plaster', 0xd9c49c, z=s * (L / 2 - .2))
        k.box(L + .4, .16, .22, 'plaster', 0xc9b594, y=rise + .08, b=.03, seg=2.5)
        for s in (-1, 1): k.box(.3, .3, .24, 'plaster', 0xb89f78, x=s * (L / 2 + .1), y=rise + .1, b=.05)

@box('skylight')
def skylight(k, w, h, d, o):
    X = w >= d; L, D = (w, d) if X else (d, w); n = max(2, int(L / 1.7))
    with at(k, 0, 0, 0, ry=0 if X else PI / 2):
        k.box(L, .02, D, 'glass', 0xcfe0e6, y=h * .5, b=.002, seg=9, a=.08)
        for i in range(n + 1): k.box(.07, h + .05, D, 'paint', 0x4d5256, x=(i / n - .5) * L, b=.008, seg=4)
        for s in (-1, 1): k.box(L, h + .05, .08, 'paint', 0x4d5256, z=s * (D / 2 - .04), b=.008, seg=4)

@box('glass')
def glass(k, w, h, d, o): k.box(w, h, d, 'glass', 0xbfe4e8, b=.004, seg=9, a=.05)

@decor('frame')
def frame(k, o):
    """Trim around a door or window. Local x runs along the wall."""
    w, h, t = o['w'], o['h'], o['t'] + .1
    c = o.get('c') or (0x5a4a3c if not o.get('glass') else 0x2f7d86); m = 'paint'; b = .07
    for s in (-1, 1): k.box(b, h + (b if not o['door'] else 0), t, m, c, x=s * (w / 2 - b / 2 + .02), y=0 if o['door'] else -b / 2, b=.01, seg=3)
    k.box(w + .04, b, t, m, c, y=h - b + .02, b=.01, seg=3)
    if not o['door']: k.box(w + .16, .06, t + .1, 'conc', 0xcfc9bb, y=-.05, b=.012, seg=3)
    if o['door']: k.box(w, .02, t - .02, 'metal', 0x8f9498, y=.0, b=.004, a=.45, seg=3)
    if o.get('glass') and o['door'] and w < 2.2: k.box(w - .3, .03, .04, 'glow', 0x6fe8e0, y=h + .1, z=t / 2, b=.005); k.box(w - .3, .03, .04, 'glow', 0x6fe8e0, y=h + .1, z=-t / 2, b=.005)

@box('stair')
def stair(k, w, h, d, o):
    c = 0xc98f2b
    k.box(w, .05, d, 'plate', 0x9aa0a4, y=h - .05, b=.008)
    X = w < d; run = min(w, d)
    for s in (-1, 1):
        if X: k.box(run, h, .05, 'paint', c, z=s * (d / 2 - .03), b=.006)
        else: k.box(.05, h, run, 'paint', c, x=s * (w / 2 - .03), b=.006)
    k.box(w - .02, .04, d - .02, 'plate', 0x7e8488, y=max(0, h - .3), b=.004)
@box('stairtop')
def stairtop(k, w, h, d, o):
    k.box(w, .1, d, 'plate', 0x9aa0a4, y=h - .1, b=.01)
    for x in (-1, 1):
        for z in (-1, 1): k.box(.1, h - .1, .1, 'paint', 0xc98f2b, x * (w / 2 - .05), 0, z * (d / 2 - .05), b=.01)
    for s in (-1, 1): brace(k, (s * (w / 2 - .05), .1, -d / 2 + .1), (s * (w / 2 - .05), h - .2, d / 2 - .1), .03, 'paint', 0xc98f2b)
    k.box(w - .1, h - .15, d - .12, 'sheet', 0x6a7278, b=.01)
def brace(k, p, q, r, mat, c, seg=6): k.tube([p, q], r, mat, c, seg)

@box('catwalk')
def catwalk(k, w, h, d, o):
    k.flatbox(w, h, d, 'plate', 0x8b9196, 'xXzZYy')
    X = w >= d; L, D = (w, d) if X else (d, w)
    with at(k, 0, 0, 0, ry=0 if X else PI / 2):
        for s in (-1, 1): k.box(L, .22, .1, 'paint', 0xc98f2b, y=-.08, z=s * (D / 2 - .05), b=.01, seg=3)
        for i in range(int(L / 2.4) + 1): k.box(.1, .16, D - .1, 'paint', 0x5d6469, x=-L / 2 + .3 + i * 2.4 if -L / 2 + .3 + i * 2.4 < L / 2 else L / 2 - .3, y=-.17, b=.01, seg=3)
@box('rail')
def rail(k, w, h, d, o):
    X = w >= d; L = max(w, d); n = max(1, round(L / 1.5))
    with at(k, 0, 0, 0, ry=0 if X else PI / 2):
        for i in range(n + 1): k.cyl(.024, h, 'paint', 0xd29a30, (i / n - .5) * (L - .06), 0, 0, seg=8)
        for y in (h, h * .55): k.cyl(.026, L, 'paint', 0xd29a30, -L / 2, y, 0, seg=8, axis='x', rows=max(1, int(L / 2)))
        k.box(L, .12, .02, 'paint', 0x4d5256, b=.004, seg=3)
@box('balustrade')
def balustrade(k, w, h, d, o):
    X = w >= d; L, D = (w, d) if X else (d, w); n = max(1, round(L / 1.6)); c = 0xe6ddca
    with at(k, 0, 0, 0, ry=0 if X else PI / 2):
        k.box(L, .12, D, 'oldstone', c, b=.02, seg=2); k.box(L, .12, D * .8, 'oldstone', c, y=h - .12, b=.03, seg=2)
        for i in range(n + 1): k.box(.22, h + .12, D + .02, 'oldstone', c, x=(i / n - .5) * (L - .22), b=.03); k.lathe([(0, .2), (.07, .16), (.09, .08), (.05, 0)][::-1], 'oldstone', c, (i / n - .5) * (L - .22), h + .12, 0, 8)
        for i in range(n): k.box((L - .22) / n - .5, h - .36, D * .35, 'oldstone', shade(c, .9), x=((i + .5) / n - .5) * (L - .22), y=.18, b=.04)

@box('dock')
def dock(k, w, h, d, o):
    k.flatbox(w, h, d, 'conc', 0xd8d6cf)
    for s in (-1, 1): k.box(w, .1, .08, 'metal', 0x73787c, y=h - .1, z=s * (d / 2 + .02), b=.01, a=.5, seg=3); k.box(.08, .1, d, 'metal', 0x73787c, x=s * (w / 2 + .02), y=h - .1, b=.01, a=.5, seg=3)
    for i in range(5):
        k.box(.32, .5, .14, 'plain', RUBBER, x=(i / 4 - .5) * (w - 1.4), y=h - .75, z=-d / 2 - .06, b=.03, a=.9)
    for i in range(int(w / .5)): k.box(.24, .012, .12, 'plain', 0xd3a02b if i % 2 else 0x202224, x=(i + .5) * .5 - w / 2, y=h, z=-d / 2 + .1, b=.002, a=.8)
@box('terrace')
def terrace(k, w, h, d, o):
    c = o.get('c', 0xd8b878); k.flatbox(w, h, d, 'plaster', c, 'xXzZ'); k.flatbox(w, .001, d, 'check', 0xd2a184, 'Y', y=h)
    for s in (-1, 1): k.box(w + .1, .16, .1, 'plaster', shade(c, .75), y=h - .2, z=s * (d / 2 + .02), b=.02, seg=3); k.box(.1, .16, d + .1, 'plaster', shade(c, .75), x=s * (w / 2 + .02), y=h - .2, b=.02, seg=3)
    window(k, -w * .22, 1.1, -d / 2, 1.1, 1.2, 0x6c7f5e); window(k, w * .24, 1.1, -d / 2, 1.1, 1.2, 0x6c7f5e); door(k, 0, -d / 2, 0x6c7f5e)
@box('planter')
def planter(k, w, h, d, o):
    c = 0xd9cdb6; t = .35
    for s in (-1, 1): k.box(w, h, t, 'oldstone', c, z=s * (d / 2 - t / 2), b=.04, seg=1.4); k.box(t, h, d - 2 * t, 'oldstone', c, x=s * (w / 2 - t / 2), b=.02, seg=1.4)
    k.box(w - .5, .1, d - .5, 'ground', 0x6b5844, y=h - .16, b=.02, seg=.8)
    for _ in range(26):
        a = k.rng.uniform(0, 6.3); r = k.rng.uniform(1, 2); k.cards([(math.cos(a) * r, h + .05, math.sin(a) * r)], .16, 0x6f9a4a, 0, .5)
@box('plinth')
def plinth(k, w, h, d, o):
    for i, (e, y, hh) in enumerate(((0, 0, h * .5), (.35, h * .5, h * .5))): k.box(w - e * 2, hh, d - e * 2, 'plate', 0x8a9498, y=y, b=.03, seg=1.8)
    for s in (-1, 1): k.box(w - .8, .04, .03, 'glow', 0x6fe8e0, y=h * .5 - .06, z=s * (d / 2 + .005), b=.004); k.box(.03, .04, d - .8, 'glow', 0x6fe8e0, x=s * (w / 2 + .005), y=h * .5 - .06, b=.004)

# ---------- freight ----------

def container(k, w, h, d, c, t, open_=False):
    """Long side along local x."""
    c = rgb(c); dk = shade(c, .7); n = max(8, int(w / .36))
    for s in (-1, 1):
        with at(k, 0, 0, 0, ry=0 if s > 0 else PI): k.ribs(w - .24, h - .3, n, .045, 'paint', c, 2, y=.17, z=d / 2 - .055, two=open_)
    if not open_: k.box(w - .1, .02, d - .1, 'paint', shade(c, .92), y=h - .05, b=.003, seg=1.6)
    else:
        with at(k, 0, h - .06, 0, rx=PI / 2): k.box(w - .1, d - .1, .02, 'paint', dk, centre=True, b=.003)
        k.box(w - .1, .05, d - .16, 'plank', 0xd8bb92, y=.09, b=.004, seg=1.2)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(.14, h, .14, 'paint', dk, sx * (w / 2 - .07), 0, sz * (d / 2 - .07), b=.02)
            for y in (0, h - .13): k.box(.18, .13, .17, 'metal', 0x54585c, sx * (w / 2 - .09), y, sz * (d / 2 - .085), b=.02, a=.6)
        for y in (.02, h - .13): k.box(.1, .12, d - .2, 'paint', dk, sx * (w / 2 - .05), y, b=.012)
    for sz in (-1, 1):
        for y, hh in ((.02, .16), (h - .12, .11)): k.box(w - .2, hh, .09, 'paint', dk, 0, y, sz * (d / 2 - .045), b=.012, seg=3)
    if not open_:
        with at(k, -w / 2 + .05, 0, 0, ry=-PI / 2): k.ribs(d - .24, h - .3, 7, .04, 'paint', c, 2, y=.17, z=-.02)
        for s in (-1, 1):  # doors with lock rods
            k.box(.05, h - .34, d / 2 - .17, 'paint', c, w / 2 - .055, .18, s * (d / 4 - .02), b=.012)
            for q in (.24, .62): k.cyl(.018, h - .3, 'metal', 0x8d9296, w / 2 - .01, .16, s * q, seg=6, a=.4); k.box(.05, .05, .22, 'metal', 0x8d9296, w / 2 - .01, 1.05, s * q, b=.008, a=.4)
    else:
        for sx in (-1, 1):
            for sz in (-1, 1):
                with at(k, sx * (w / 2 - .02), 0, sz * (d / 2 - .03), ry=sx * sz * -.22 + (0 if sx > 0 else PI)): k.box(1.1, h - .34, .05, 'paint', c, .56, .18, 0, b=.012)
    if t:
        for s in (-1, 1): k.sign(t, w * .2 * s, h * .62, s * (d / 2 + .012), .62, 0xe9e7dd, ry=0 if s > 0 else PI, flat=1)

@box('cont')
def cont(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): container(k, d, h, w, o['c'], o.get('t'))
    else: container(k, w, h, d, o['c'], o.get('t'))
@decor('opencont')
def opencont(k, o): container(k, 6.06, 2.6, 2.44, o['c'], '', True)

@box('crate', 'crates')
def crate(k, w, h, d, o):
    n = o.get('n', 1)
    if n == 4: spots = [(-w / 4, -d / 4, w / 2, d / 2), (w / 4, -d / 4, w / 2, d / 2), (-w / 4, d / 4, w / 2, d / 2), (w / 4, d / 4, w / 2, d / 2)]
    elif n == 2 and w > d * 1.3: spots = [(-w / 4, 0, w / 2, d), (w / 4, 0, w / 2, d)]
    else: spots = [(0, 0, w, d)]
    tall = 2 if n == 2 and h > 1.5 else 1
    for x, z, cw, cd in spots:
        for j in range(tall):
            H = h / tall; c = shade(WOOD, k.rng.uniform(.85, 1.15)); b = .09
            with at(k, x, j * H, z):
                cw_, cd_ = cw - .03, cd - .03
                k.box(cw_ - .06, H - .04, cd_ - .06, 'plank', shade(c, .85), y=.02, b=.01)
                for sx in (-1, 1):
                    for sz in (-1, 1): k.box(b, H, b, 'plank', c, sx * (cw_ / 2 - b / 2), 0, sz * (cd_ / 2 - b / 2), b=.01)
                for y in (0, H - b):
                    for s in (-1, 1): k.box(cw_ - 2 * b, b, .05, 'plank', c, 0, y, s * (cd_ / 2 - .025), b=.008); k.box(.05, b, cd_ - 2 * b, 'plank', c, s * (cw_ / 2 - .025), y, 0, b=.008)
                for s in (-1, 1):
                    L = math.hypot(cw_, H) - .22; A = math.atan2(H - .18, cw_ - .18)
                    with at(k, 0, H / 2, s * (cd_ / 2 - .03), rz=A * s): k.box(L * .93, .1, .035, 'plank', c, centre=True, b=.006)

@box('barrels')
def barrels(k, w, h, d, o):
    r = min(w, d) * .235; cs = [o.get('c', 0x2f6d92), 0xb0702a, 0x4f7a55, 0x7a3d2a]
    for i, (x, z) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        c = cs[(i + k.rng.integers(2)) % 4] if i else cs[0]; R = .11
        k.lathe([(0, h), (r * .9, h), (r * .92, h - .03), (r, h - .03), (r, h * .67), (r * 1.04, h * .655), (r, h * .64), (r, h * .36), (r * 1.04, h * .345), (r, h * .33), (r, 0)][::-1], 'paint', shade(c, k.rng.uniform(.8, 1.05)), x * (w / 2 - r * 1.05), 0, z * (d / 2 - r * 1.05), 16)
        k.cyl(.035, .025, 'metal', 0x9aa0a4, x * (w / 2 - r * 1.05) + r * .5, h, z * (d / 2 - r * 1.05), seg=8, a=.4)
@box('tyres')
def tyres(k, w, h, d, o):
    n = max(2, round(h / .24)); r = min(w, d) / 2
    for i in range(n):
        H = h / n; q = k.rng.uniform(-.03, .03, 2)
        k.lathe([(r * .55, .03), (r * .62, 0), (r * .92, .01), (r, .06), (r, H - .06), (r * .92, H - .01), (r * .62, H), (r * .55, H - .03), (r * .55, .03)], 'plain', 0x2a2b2d, q[0], i * H, q[1], 20, a=.95)
@box('spool')
def spool(k, w, h, d, o):
    r = h / 2
    for s in (-1, 1): k.cyl(r, .1, 'plank', WOOD, s * (w / 2 - .05) - .05, r, 0, seg=24, axis='x', bevel=.01)
    k.cyl(r * .62, w - .2, 'plain', 0x24272b, -w / 2 + .1, r, 0, seg=20, axis='x', a=.6, caps=False)
    for i in range(12): k.lathe([(r * .62, 0), (r * .66, .05), (r * .62, .1)], 'plain', 0x2d3136, -w / 2 + .14 + i * (w - .36) / 11, r, 0, 16, a=.5, axis='x')
    for s in (-1, 1): k.box(.2, .12, .5, 'plank', OLDWOOD, 0, 0, s * r * .72, b=.02)
@box('barrier')
def barrier(k, w, h, d, o):
    X = w >= d; L, D = (w, d) if X else (d, w); u = D / 2
    prof = [(-u, 0), (u, 0), (u, .09), (u * .55, .36), (u * .34, h - .03), (u * .28, h), (-u * .28, h), (-u * .34, h - .03), (-u * .55, .36), (-u, .09)]
    n = max(1, round(L / 1.7))
    with at(k, 0, 0, 0, ry=PI / 2 if X else 0):
        for i in range(n):
            z = ((i + .5) / n - .5) * L; k.prism(prof, L / n - .025, 'conc', shade(0xffffff, k.rng.uniform(.88, 1)), z=z, seg=.9)
            for s in (-1, 1):
                for j in range(3):
                    with at(k, s * (u * .45), h * .66, z + (j - 1) * L / n * .3, rz=s * .11): k.box(.012, .16, L / n * .15, 'plain', 0xd3a02b if j % 2 == 0 else 0x2a2c2e, b=.002, a=.85)
@box('rack')
def rack(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return rack(k, d, h, w, o)
    n = max(1, round(w / 2.5)); c = 0x2f5f93
    for i in range(n + 1):
        for s in (-1, 1): k.box(.08, h, .08, 'paint', c, (i / n - .5) * (w - .08), 0, s * (d / 2 - .04), b=.008)
        for y in (.3, 1.2, 2.0): brace(k, ((i / n - .5) * (w - .08), y, -d / 2 + .05), ((i / n - .5) * (w - .08), min(h, y + .7), d / 2 - .05), .014, 'paint', c, 5)
    lv = [.12, h * .46, h * .8] if h > 2.2 else [.1, h * .52]
    for j, y in enumerate(lv):
        for s in (-1, 1): k.box(w, .1, .05, 'paint', 0xc76a28, 0, y - .1 if j else y - .08, s * (d / 2 - .03), b=.008, seg=3)
        k.box(w - .1, .03, d - .1, 'plank', WOOD, y=y, b=.004, seg=1.5); top = (lv + [h])[j + 1] - y - .14
        x = -w / 2 + .12
        while x < w / 2 - .5:
            q = k.rng.uniform(.4, 1.0); q = min(q, w / 2 - .1 - x); hh = k.rng.uniform(.5, .98) * top
            if k.rng.random() < .86:
                if k.rng.random() < .62: k.box(q - .04, hh, d - k.rng.uniform(.16, .35), 'plain', shade(k.rng.choice([0xa9825a, 0xb58d62, 0x99744f]), k.rng.uniform(.85, 1.1)), x + q / 2, y + .03, 0, b=.008, a=.9); k.box(.07, hh + .004, d - .15, 'plain', 0xcbb185, x + q / 2, y + .031, 0, b=.003, a=.5) if q > .45 else None
                else: k.box(q - .06, hh * .8, d - .25, 'paint', shade(k.rng.choice([0x3f7a72, 0x55606a, 0xa8402c]), 1), x + q / 2, y + .03, 0, b=.02)
            x += q
@decor('truck')
def truck(k, o):
    """Front at -z. Fits a cab box and a cargo box."""
    c = rgb(o['c']); W = 2.5
    k.box(W - .5, .22, 8.7, 'plain', 0x26292c, y=.62, z=.9, b=.03, a=.8)
    with at(k, 0, 0, -3.3):  # cab
        pr = [(-1.05, .55), (1.05, .55), (1.05, 2.62), (-.72, 2.62), (-1.05, 1.62)]
        with at(k, 0, 0, 0, ry=-PI / 2): k.prism([(-z, y) for z, y in pr][::-1], W - .08, 'paint', c, seg=1.3)
        with at(k, 0, 2.1, -.93, rx=-.32): k.box(W - .3, .92, .03, 'plain', 0x14181b, centre=True, b=.01, a=.08)
        for s in (-1, 1):
            k.box(.02, .72, .95, 'plain', 0x14181b, s * (W / 2 - .035), 1.68, .1, b=.008, a=.08); k.box(.02, 1, .02, 'plain', DARK, s * (W / 2 - .03), .8, .62, b=.003); k.box(.03, .05, .2, 'plain', DARK, s * (W / 2 - .02), 1.45, .45, b=.01)
            k.box(.1, .42, .22, 'plain', 0x222528, s * (W / 2 + .12), 1.75, -.95, b=.03); k.box(.4, .22, .06, 'glow', 0xb9b39a, s * .85, .82, -1.07, b=.03); k.box(.42, .07, .3, 'plate', 0x8b9095, s * 1.0, .5, .15, b=.02)
        k.box(W - .2, .34, .16, 'plain', 0x2b2e31, y=.44, z=-1.05, b=.05, a=.7)
        for i in range(4): k.box(1.3, .05, .04, 'plain', 0x1b1d1f, y=1.12 + i * .1, z=-1.07, b=.01)
        k.box(W - .3, .16, .7, 'paint', shade(c, .85), y=2.6, z=.4, b=.06)
    L = 6.4  # cargo box
    with at(k, 0, 0, 1.2):
        for s in (-1, 1):
            with at(k, 0, 0, 0, ry=s * PI / 2): k.ribs(L - .1, 2.36, 20, .03, 'paint', 0xd3d5d0, 3, y=.9, z=W / 2 - .05)
        with at(k, 0, 0, 0): k.ribs(W - .1, 2.36, 6, .02, 'paint', 0xc3c6c1, 2, y=.9, z=L / 2 - .03)
        with at(k, 0, 0, 0, ry=PI): k.ribs(W - .1, 2.36, 6, .02, 'paint', 0xc3c6c1, 2, y=.9, z=L / 2 - .03)
        k.box(W, .08, L, 'paint', 0xbfc2bd, y=3.22, b=.03, seg=1.8); k.box(W, .12, L, 'plain', 0x2c2f32, y=.82, b=.02, seg=2)
        for x in (-1, 1):
            for z in (-1, 1): k.box(.08, 2.4, .08, 'paint', shade(c, .9), x * (W / 2 - .04), .85, z * (L / 2 - .04), b=.01)
        for s in (-1, 1): k.box(.1, .12, .1, 'glow', 0xc22a1a, s * 1.05, .66, L / 2 - .02, b=.02); k.sign('NHANH', s * (W / 2 + .01), 2.1, 0, .8, 0x2f6d92, ry=s * PI / 2, flat=1)
    for z in (-3.35, 2.1, 3.35):
        for s in (-1, 1): wheel(k, s * (W / 2 - .2), .5, z, .5, .32)
def wheel(k, x, y, z, r, w):
    k.lathe([(r * .55, -w / 2), (r * .9, -w / 2), (r, -w / 2 + .05), (r, w / 2 - .05), (r * .9, w / 2), (r * .55, w / 2)], 'plain', 0x242527, x, y, z, 18, a=.95, axis='x')
    k.lathe([(0, w * .3), (r * .2, w * .32), (r * .3, w * .2), (r * .56, w * .34)][::-1], 'metal', 0x9aa0a4, x, y, z, 12, a=.45, axis='x'); k.lathe([(0, -w * .3), (r * .2, -w * .32), (r * .3, -w * .2), (r * .56, -w * .34)], 'metal', 0x9aa0a4, x, y, z, 12, a=.45, axis='x')
@decor('pallet')
def pallet(k, o):
    for j in range(2 if k.rng.random() < .5 else 3):
        for i in range(5): k.box(1.2, .022, .14, 'plank', WOOD, y=.12 + j * .145, z=(i - 2) * .22, b=.004)
        for x in (-.5, 0, .5): k.box(.1, .1, 1, 'plank', OLDWOOD, x, .02 + j * .145, b=.006)
@decor('cone')
def cone(k, o):
    k.box(.36, .03, .36, 'plain', 0x2a2b2d, b=.01, a=.9)
    for r0, r1, y, h, c in ((.14, .108, .03, .17, 0xd9541e), (.108, .078, .2, .16, 0xe8e6dc), (.078, .028, .36, .24, 0xd9541e)): k.cyl(r0, h, 'plain', c, 0, y, 0, r1=r1, seg=14, a=.7, caps=y > .3)

# ---------- yard fittings ----------

@decor('mast')
def mast(k, o):
    """Light mast outside the perimeter wall; reaches in toward -z."""
    k.far = False; r = o.get('reach', 1); k.box(.5, .3, .5, 'conc', y=-5.5, b=.03); k.cyl(.11, 10, 'metal', 0x8b9195, 0, -5.3, 0, r1=.07, seg=8, a=.5, rows=3)
    k.box(1.7, .08, .08, 'metal', 0x73787c, y=4.6, z=-r * .5, b=.01, a=.5); brace(k, (0, 4.4, 0), (0, 4.62, -r * .5), .035, 'metal', 0x73787c)
    for x in (-.6, 0, .6):
        with at(k, x, 4.6, -r * .5 - .12, rx=.7): k.box(.42, .3, .2, 'plain', 0x3b3f43, centre=True, b=.03, a=.6); k.box(.36, .24, .02, 'glow', 0xdfe9ff if o.get('on') else 0x9c9c92, z=-.105, centre=True, b=.005)
@decor('vent')
def vent(k, o):
    k.box(1.2, .5, 1.2, 'paint', 0x8a9194, b=.02); k.cyl(.38, .5, 'metal', 0x9aa0a4, 0, .5, 0, seg=16, a=.45)
    k.lathe([(0, .32), (.3, .26), (.52, 0)][::-1], 'metal', 0xa4a9ad, 0, 1.02, 0, 16, a=.4)
    k.box(.8, .7, .5, 'paint', 0x9ba29f, x=1.6, b=.02); k.cyl(.2, .03, 'plain', DARK, 1.6, .38, .25, seg=14, axis='z')
@decor('walllamp')
def walllamp(k, o):
    """On a wall, light toward +z."""
    c = o.get('c', 0xffd9a0); k.box(.14, .2, .06, 'paint', 0x3d4245, y=-.1, z=.0, b=.01); k.tube([(0, .05, .02), (0, .2, .15), (0, .2, .42)], .02, 'paint', 0x3d4245, 6)
    k.lathe([(.05, .1), (.09, .06), (.24, -.06)][::-1], 'paint', 0x4b5458, 0, .12, .44, 14); k.lathe([(.23, -.055), (0, -.03)], 'glow', shade(c, 1) if o.get('on') else 0x8d8a7e, 0, .12, .44, 12)
@decor('hanglamp')
def hanglamp(k, o):
    dr = o.get('drop', 1); k.cyl(.012, dr, 'plain', DARK, 0, .1, 0, seg=5)
    k.lathe([(.07, .18), (.1, .1), (.34, -.08)][::-1], 'paint', 0x4d5a5e, 0, .05, 0, 16); k.lathe([(.33, -.075), (0, -.045)], 'glow', o.get('c', 0xffd9a0), 0, .05, 0, 14)
@decor('tube')
def tube_(k, o):
    k.box(1.5, .07, .16, 'plain', 0xc9ccc9, y=.12, b=.012); k.cyl(.025, 1.36, 'glow', shade(o.get('c', 0xffffff), 1), -.68, .085, 0, seg=8, axis='x')
@decor('panellight')
def panellight(k, o):
    L = 2.4 if o.get('long') else 1.2; k.box(L, .06, .5, 'plain', 0xdfe4e4, y=.08, b=.01); k.box(L - .08, .02, .42, 'glow', o.get('c', 0xffffff), y=.062, b=.004)
@decor('lantern')
def lantern(k, o):
    k.cyl(.01, .5, 'plain', DARK, 0, .2, 0, seg=5); k.lathe([(.05, -.22), (.16, -.12), (.19, 0), (.16, .12), (.05, .22)], 'glow', 0xff9a4a, 0, 0, 0, 12)
    for y in (-.25, .2): k.cyl(.07, .05, 'paint', 0x7c2a1c, 0, y, 0, seg=10)
    k.cyl(.02, .22, 'plain', 0xb8402c, 0, -.46, 0, seg=6, r1=.008)
@decor('buttress')
def buttress(k, o):
    k.box(.16, 4.6, .5, 'conc', 0xe6e3da, x=-.02, b=.03, seg=1.6); k.box(.24, .5, .62, 'conc', 0xe6e3da, b=.04)
@decor('pipe')
def pipe(k, o):
    k.cyl(.07, o['h'], 'metal', 0x767c80, 0, 0, 0, seg=8, a=.5, rows=3)
    for y in np.arange(.6, o['h'], 1.6): k.box(.2, .05, .16, 'metal', 0x5b6064, y=y, b=.008, a=.6)
@decor('panel')
def epanel(k, o):
    k.box(.9, 1.3, .16, 'paint', 0x77837c, b=.02); k.box(.02, 1.1, .02, 'plain', DARK, y=.1, z=.085, b=.002); k.cyl(.03, 2.8, 'metal', 0x767c80, -.3, 1.3, 0, seg=6)
    k.prism([(-.12, 0), (.12, 0), (0, .2)], .01, 'plain', 0xe0b020, .22, .9, .085)
@decor('paint')
def paint(k, o):
    w, d = o['w'], o['d']; nx, nz = max(1, int(w / 4)), max(1, int(d / 4)); k.grid(lambda u, v: ((u - .5) * w, 0 * u + .012, (.5 - v) * d), nx, nz, 'plain', shade(o['c'], .8), a=.85)
@decor('puddle')
def puddle(k, o):
    r = o['r']; q = k.rng.random(3) * 6
    def f(u, v): R = r * v * (1 + .22 * np.sin(u * 2 * PI * 2 + q[0]) + .16 * np.sin(u * 2 * PI * 3 + q[1])); return (R * np.cos(-u * 2 * PI) * 1.4, 0 * u + .014, R * np.sin(-u * 2 * PI))
    k.grid(f, 24, 2, 'plain', 0x0d0f11, a=.03)
@decor('truss')
def truss(k, o):
    w = o['w']; c = 0x6a7176
    for y in (-.05, -.6): k.box(.08, .08, w, 'paint', c, y=y, b=.008, seg=4)
    n = int(w / 1.2)
    for i in range(n): z = (i / n - .5) * w; brace(k, (0, -.04, z), (0, -.56, z + w / n / 2), .02, 'paint', c, 5); brace(k, (0, -.56, z + w / n / 2), (0, -.04, z + w / n), .02, 'paint', c, 5)
@decor('yardcrane')
def yardcrane(k, o):
    k.far = True; c = 0x9c5f35
    for x in (-13, 13):
        for z in (-5, 5): k.box(1, 26, 1, 'paint', c, x, 0, z, b=.05, seg=13)
        k.box(1, 1.1, 11, 'paint', c, x, 9, 0, b=.05, seg=9); brace(k, (x, 1, -5), (x, 25, 5), .28, 'paint', c, 5)
    for z in (-2.4, 2.4): k.box(64, 1.6, .8, 'paint', c, 8, 26, z, b=.05, seg=16)
    for x in (-13, 0, 13): brace(k, (0, 41, 0), (x * 2.6 + 8, 27.6, 0), .16, 'paint', c, 5)
    k.box(1, 15, 1, 'paint', c, 0, 26, 0, b=.05, seg=8); k.box(4, 3, 4, 'paint', 0xb9bdb8, 18, 22.6, 0, b=.1, seg=4)
@decor('stacks')
def stacks(k, o):
    k.far = True; cs = [0xa8402c, 0x2f6d92, 0x4f7a55, 0xc98f2b, 0xb9bdb8, 0xc05f28]
    for i in range(o['n']):
        a = i / o['n'] * 2 * PI + k.rng.normal(0, .03); r = k.rng.uniform(1, 1.28); x, z = math.cos(a) * o['rx'] * r, math.sin(a) * o['rz'] * r; al = abs(math.cos(a)) * o['rz'] > abs(math.sin(a)) * o['rx']
        for j in range(k.rng.integers(1, 5)): k.box(2.44 if al else 12.2, 2.55, 12.2 if al else 2.44, 'sheet', k.rng.choice(cs), x, j * 2.6, z, b=.03, seg=13)
        if i % 5 == 0: k.box(16 if not al else 10, 9, 10 if not al else 16, 'sheet', 0x8c9499, math.cos(a) * o['rx'] * 1.6, 0, math.sin(a) * o['rz'] * 1.6, b=.05, seg=20)

# ---------- indoor things ----------

@box('desk', 'table', 'counter')
def desk(k, w, h, d, o):
    if d > w * 1.05:
        with at(k, 0, 0, 0, ry=PI / 2): return desk(k, d, h, w, o)
    if o['k'] == 'counter':
        k.box(w - .06, h - .06, d - .1, 'check', 0xe3e6e2, b=.01, seg=.9); k.box(w, .06, d, 'metal', 0xb6babc, y=h - .06, b=.012, a=.3, seg=1.2)
        for i in range(3): k.lathe([(0, 0), (.13, 0), (.15, .02), (.15, .26), (.13, .28), (0, .29)], 'metal', 0xb9bdbf, (i - 1) * w * .28, h, 0, 14, a=.3)
        for i in range(5): k.lathe([(.04, 0), (.09, .06), (.095, .065)], 'plain', 0xe6e2d6, k.rng.uniform(-.45, .45) * w, h, k.rng.uniform(-.3, .3) * d, 10, a=.4)
        return
    metal = o['k'] == 'desk'; k.box(w, .045, d, 'plank' if not metal else 'paint', WOOD if not metal else 0xa9b0ae, y=h - .045, b=.01, seg=1.2)
    for x in (-1, 1):
        for z in (-1, 1): k.box(.05, h - .04, .05, 'metal', 0x5b6064, x * (w / 2 - .05), 0, z * (d / 2 - .05), b=.006, a=.5)
    if metal:
        k.box(.44, h - .1, d * .85, 'paint', 0x7d8784, w / 2 - .3, .04, 0, b=.012)
        for i in range(3): k.box(.38, .02, .012, 'plain', DARK, w / 2 - .3, .16 + i * .19, -d * .43, b=.002)
        with at(k, -w * .15, h, d * .1, ry=.2): k.box(.5, .32, .03, 'plain', 0x1d2022, y=.12, b=.01, a=.3); k.box(.46, .27, .004, 'glow', 0x3f8fa0, y=.145, z=-.017, b=.001); k.cyl(.08, .012, 'plain', DARK, 0, 0, 0, seg=10); k.cyl(.015, .14, 'plain', DARK, 0, 0, .01, seg=6)
        k.box(.42, .02, .14, 'plain', 0x2c2f32, -w * .15, h, -d * .22, b=.006); k.box(.22, .03, .3, 'plain', 0xe6e4da, w * .12, h, 0, b=.004, a=.9); k.box(.3, .22, .22, 'plain', 0xa9825a, w * .34, h, .08, b=.008, a=.9)
    else:
        for i in range(4): k.lathe([(.04, 0), (.085, .055), (.09, .06)], 'plain', 0xe6e2d6, k.rng.uniform(-.35, .35) * w, h, k.rng.uniform(-.35, .35) * d, 10, a=.4)
        k.cyl(.04, .14, 'plain', 0xb8432f, .1, h, 0, seg=8); k.cyl(.035, .1, 'plain', 0x3f8a57, -.05, h, .08, seg=8)
@box('fridge', 'locker')
def fridge(k, w, h, d, o):
    if d > w * 1.2:
        with at(k, 0, 0, 0, ry=PI / 2): return fridge(k, d, h, w, o)
    if o['k'] == 'fridge': k.box(w, h, d, 'plain', 0xd9dedd, b=.03, a=.35); k.box(w - .12, h * .62, .02, 'plain', 0x1a2226, y=h * .3, z=-d / 2 - .002, b=.005, a=.06); k.box(w - .1, .16, .03, 'glow', 0xc23a2a, y=h - .2, z=-d / 2 - .004, b=.006); return
    n = max(1, round(w / .5))
    for i in range(n):
        x = ((i + .5) / n - .5) * w; k.box(w / n - .01, h - .06, d, 'paint', 0x5f7a80 if i % 2 else 0x67838a, x, .06, 0, b=.01)
        for s in (-1, 1):
            for j in range(4): k.box(w / n * .5, .012, .006, 'plain', DARK, x, h - .2 - j * .04, s * (d / 2 + .001), b=.001)
            k.box(.02, .12, .02, 'metal', 0xb0b5b8, x + w / n * .32, h * .5, s * (d / 2 + .008), b=.004, a=.3)
    k.box(w, .06, d - .06, 'plain', DARK, b=.005)
@box('shelf')
def shelf(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return shelf(k, d, h, w, o)
    for s in (-1, 1): k.box(.04, h, d, 'plank', WOOD, s * (w / 2 - .02), 0, 0, b=.006)
    k.box(w, h, .03, 'plank', OLDWOOD, b=.004, seg=1.2)
    cs = [0xb8432f, 0x2f7f8c, 0xd9972e, 0x3f8a57, 0x6a4f9a, 0xd8d2c2, 0x33506e]
    for j in range(4):
        y = j * (h - .05) / 3.4 if j < 4 else 0; y = min(y, h - .04); k.box(w - .06, .035, d, 'plank', WOOD, y=y, b=.005, seg=1.2)
        if y > h - .2: continue
        for s in (-1, 1):
            x = -w / 2 + .1
            while x < w / 2 - .16:
                q = k.rng.uniform(.1, .26); k.box(q - .015, k.rng.uniform(.14, .36), d * .3, 'plain', shade(k.rng.choice(cs), k.rng.uniform(.75, 1.1)), x + q / 2, y + .035, s * d * .27, b=0, a=.75); x += q
@box('bed')
def bed(k, w, h, d, o):
    for x in (-1, 1):
        for z in (-1, 1): k.box(.06, h * .7, .06, 'metal', 0x7b8286, x * (w / 2 - .05), 0, z * (d / 2 - .05), b=.006, a=.5)
    k.box(w, .1, d, 'metal', 0x8b9296, y=h * .45, b=.01, a=.5); k.box(w - .06, h * .4, d - .06, 'plain', 0x8fa7a3, y=h * .55, b=.05, a=.95, seg=.5); k.box(.4, .12, d * .7, 'plain', 0xe2e4de, -w / 2 + .28, h * .92, 0, b=.05, a=.95)
@box('machine')
def machine(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return machine(k, d, h, w, o)
    c = o.get('c', 0x3f7a72); k.box(w, .14, d, 'paint', 0x3c4144, b=.02, seg=1.4); k.box(w * .56, h - .14, d * .9, 'paint', c, -w * .2, .14, 0, b=.05, seg=1.2)
    k.box(w * .38, h * .62, d * .82, 'paint', shade(c, .85), w * .29, .14, 0, b=.05); k.cyl(d * .27, .3, 'metal', 0x8b9195, w * .29, .14 + h * .62, 0, seg=16, a=.4)
    for s in (-1, 1):
        k.box(w * .4, h * .34, .03, 'plain', 0x2a2e31, -w * .2, h * .5, s * d * .455, b=.01)
        for i in range(6): k.box(w * .36, .015, .02, 'metal', 0x9aa0a4, -w * .2, h * .53 + i * h * .05, s * d * .47, b=.003, a=.4)
        k.box(.34, .24, .05, 'plain', 0x3a4043, w * .27, h * .42, s * d * .42, b=.01); k.box(.12, .05, .02, 'glow', 0x58d08a, w * .23, h * .5, s * d * .45, b=.004); k.box(.05, .05, .02, 'glow', 0xd8452c, w * .34, h * .5, s * d * .45, b=.004)
    k.tube([(w * .44, h * .4, d * .3), (w * .47, h * .8, d * .3), (w * .2, h * .92, d * .3), (-w * .1, h * .92, d * .3)], .045, 'metal', 0x9aa0a4, 8, a=.4)
    k.box(w * .5, .03, .03, 'plain', 0xd3a02b, -w * .2, .22, -d * .46, b=.004)
@box('console')
def console(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return console(k, d, h, w, o)
    pr = [(-d / 2, 0), (d / 2, 0), (d / 2, h), (d * .2, h), (-d * .42, h * .72), (-d / 2, h * .72)]
    with at(k, 0, 0, 0, ry=-PI / 2): k.prism([(-a, b) for a, b in pr][::-1], w, 'paint', 0x8f9a9c, seg=1.2)
    n = max(2, int(w / .7)); ang = math.atan2(h * .28, d * .62)
    for i in range(n):
        x = ((i + .5) / n - .5) * (w - .1)
        with at(k, x, h * .87, -d * .13, rx=-ang): k.box(w / n - .12, .01, d * .42, 'glow', [0x2f8f98, 0x3f8f5a, 0xb0702a][i % 3], b=.002)
        for j in range(5): k.cyl(.014, .016, 'glow', [0xd8452c, 0xe0b040, 0x58d08a][k.rng.integers(3)], x - .2 + j * .1, h * .72, -d * .46, seg=6)
    k.box(w - .1, h * .5, .02, 'plain', 0x3a4246, 0, h * .12, -d / 2 - .005, b=.004)
@box('server')
def server(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return server(k, d, h, w, o)
    n = max(1, round(w / .85))
    for i in range(n):
        x = ((i + .5) / n - .5) * w; k.box(w / n - .02, h, d, 'plain', 0x1f2427, x, 0, 0, b=.012, a=.45)
        for s in (-1, 1):
            for j in range(9):
                y = .15 + j * (h - .3) / 9; k.box(w / n - .14, (h - .3) / 9 - .03, .02, 'metal', 0x3b4246, x, y, s * (d / 2 + .003), b=.004, a=.5, skip='z' if s > 0 else 'Z')
                for q in range(4):
                    if k.rng.random() < .75: k.dot(.035, .02, 'glow', [0x4fe0d0, 0x58d08a, 0x4fe0d0, 0xe0a040][k.rng.integers(4)], x - w / n * .3 + q * .09, y + .06, s * (d / 2 + .016), s)
@box('tank')
def tank(k, w, h, d, o):
    r = min(w, d) / 2; k.cyl(r, .34, 'paint', 0x7f8a8d, 0, 0, 0, seg=22, bevel=.03); k.cyl(r, .4, 'paint', 0x7f8a8d, 0, h - .4, 0, seg=22, bevel=.03)
    k.cyl(r * .86, h - .74, 'glass', 0x9fe8e0, 0, .34, 0, seg=22, a=.05, caps=False)
    for i in range(4): a = i * PI / 2 + .78; k.box(.06, h - .7, .06, 'metal', 0x9aa4a6, math.cos(a) * r * .9, .34, math.sin(a) * r * .9, b=.01, a=.35)
    k.tube([(0, .4, 0), (.12, .8, .05), (-.1, 1.2, -.05), (.08, 1.6, .06), (0, h - .5, 0)], [.05, .09, .12, .08, .03], 'plain', 0x3f8a57, 8, a=.6); k.cards([(math.sin(i * 2) * .2, .8 + i * .16, math.cos(i * 2) * .2) for i in range(7)], .22, 0x6fc07a, 0)
@decor('tanklight')
def tanklight(k, o): k.cyl(.55, .02, 'glow', o['c'], 0, .35, 0, seg=20)
@box('reactor')
def reactor(k, w, h, d, o):
    r = w / 2; k.cyl(r, .7, 'paint', 0x7f8a8d, 0, .5, 0, seg=32, bevel=.06); k.cyl(r * .92, 1.1, 'paint', 0xb4bfc1, 0, h - 1.1, 0, seg=32, bevel=.06)
    k.lathe([(r * .92, 1.2), (r * .62, 1.7), (r * .55, 2.2), (r * .55, h - 2.2), (r * .66, h - 1.5), (r * .92, h - 1.1)], 'paint', 0x59666a, 0, 0, 0, 32, rows=2)
    for y in np.linspace(2.3, h - 2.3, 5): k.lathe([(r * .55, -.1), (r * .6, -.06), (r * .6, .06), (r * .55, .1)], 'glow', 0x5fe6dc, 0, y, 0, 32)
    for i in range(8):
        a = i * PI / 4; c, s = math.cos(a), math.sin(a)
        k.tube([(c * r * .95, .9, s * r * .95), (c * r * .98, 2, s * r * .98), (c * r * .98, h - 2, s * r * .98), (c * r * .9, h - .9, s * r * .9)], .11, 'metal', 0xa7b0b3, 8, a=.35)
        with at(k, c * r * .82, 1.2, s * r * .82, ry=-a): k.box(.3, h - 2.4, .12, 'paint', 0xc98f2b if i % 2 else 0x8f9a9c, b=.03)
    k.tube([(0, h, 0), (0, h + .6, 0), (0, h + 1.2, 0)], .6, 'paint', 0x7f8a8d, 16)
    for i in range(4): a = i * PI / 2 + .4; k.tube([(math.cos(a) * 1.4, h - .3, math.sin(a) * 1.4), (math.cos(a) * 3, h + .5, math.sin(a) * 3), (math.cos(a) * 9, h + .6, math.sin(a) * 9)], .16, 'paint', 0x8f9a9c, 8)

# ---------- steel mill ----------

@box('furnace')
def furnace(k, w, h, d, o):
    c = 0x5a4a42; r = w / 2; k.box(w, .5, d, 'conc', 0x9b948a, b=.04, seg=1.4)
    k.lathe([(r * .98, .5), (r * .98, 2.6), (r * .8, 4.2), (r * .8, 5.2), (r * .55, h)], 'rust', 0xffffff, 0, 0, 0, 28, rows=2, a=.7)
    for y in (1.1, 2.55, 4.2, 5.2): rr = np.interp(y, [.5, 2.6, 4.2, 5.2, h], [r * .98, r * .98, r * .8, r * .8, r * .55]); k.lathe([(rr, -.09), (rr + .07, -.07), (rr + .07, .07), (rr, .09)], 'paint', 0x3c3836, 0, y, 0, 28)
    for i in range(4):
        with at(k, 0, 0, 0, ry=i * PI / 2):
            k.box(1.5, 1.5, .4, 'paint', 0x3a3431, 0, .7, -r + .1, b=.05); k.box(1.1, 1.05, .1, 'glow', 0xff6a1c, 0, .95, -r - .1, b=.02); k.box(1.3, .12, .5, 'paint', 0x6a5a4a, 0, 2.2, -r - .02, b=.02)
            for x in (-.35, 0, .35): k.box(.07, 1.1, .05, 'paint', 0x2b2725, x, .92, -r - .17, b=.01)
        a = i * PI / 2 + PI / 4; k.box(.4, h - .6, .4, 'paint', 0x454a4e, math.cos(a) * r * 1.2, .4, math.sin(a) * r * 1.2, b=.03, seg=2) if False else None
        for s in (-1, 1): pass
    for x in (-1, 1):
        for z in (-1, 1): k.box(.34, h, .34, 'paint', 0x4c5256, x * (r - .17), 0, z * (r - .17), b=.03, seg=2); k.box(.44, .1, .44, 'paint', 0x4c5256, x * (r - .17), .5, z * (r - .17), b=.02)
    for s in (-1, 1): k.box(w, .3, .24, 'paint', 0x4c5256, 0, h - .3, s * (r - .17), b=.02, seg=2); k.box(.24, .3, d, 'paint', 0x4c5256, s * (r - .17), h - .3, 0, b=.02, seg=2)
    k.tube([(0, h - .2, 0), (0, h + 1.4, 0), (.3, h + 2.2, 0), (2, h + 2.6, 0)], .7, 'rust', 0xffffff, 16)
@box('roller')
def roller(k, w, h, d, o):
    for s in (-1, 1):
        k.box(w, .24, .16, 'paint', 0x4f6a72, 0, h - .34, s * (d / 2 - .08), b=.02, seg=1.6)
        for i in range(int(w / 1.5) + 1): k.box(.14, h - .3, .14, 'paint', 0x3c4a50, -w / 2 + .1 + i * (w - .2) / int(w / 1.5), 0, s * (d / 2 - .09), b=.01)
    n = int(w / .42)
    for i in range(n): k.cyl(.11, d - .3, 'metal', 0x8d9296, (i + .5) / n * w - w / 2, h - .16, -d / 2 + .15, seg=10, axis='z', a=.35)
    if o.get('hot'): k.box(w * .8, .14, .7, 'glow', 0xff5a14, 0, h - .06, 0, b=.03, seg=.8)
    else: k.box(w * .8, .1, .8, 'metal', 0x6d7276, 0, h - .06, 0, b=.02, a=.5, seg=1)
@box('coil')
def coil(k, w, h, d, o):
    r = h / 2 - .04
    k.lathe([(r * .42, .04), (r, .04), (r, d - .04), (r * .42, d - .04), (r * .42, .04)], 'metal', 0x9aa1a6, 0, r + .06, -d / 2, 28, a=.32, axis='z')
    for i in range(1, 9): q = r * (.42 + .58 * i / 9); [k.lathe([(q, 0), (q + .012, .012), (q + .024, 0)], 'metal', 0x6f767a, 0, r + .06, z, 24, a=.4, axis='z') for z in (-d / 2 + .036, d / 2 - .05)]
    for s in (-1, 1): k.box(.05, .02, d, 'plain', DARK, 0, h - .05, 0, b=.004); k.box(.26, .2, d * .9, 'plank', OLDWOOD, s * r * .6, 0, 0, b=.02)
@box('column')
def column(k, w, h, d, o):
    c = 0x5f666b; [k.box(w, h, .05, 'paint', c, 0, 0, s * (d / 2 - .025), b=.006, seg=2.4) for s in (-1, 1)]; k.box(.05, h, d - .1, 'paint', c, b=.004, seg=2.4); k.box(w + .16, .05, d + .16, 'paint', 0x4c5256, b=.01)
    k.box(w + .012, .5, d + .012, 'plain', 0xd3a02b, y=.6, b=.004, a=.7)
@box('wagon')
def wagon(k, w, h, d, o):
    c = rgb(o['c']); fl = 1.05; k.box(w, .3, d - .6, 'paint', 0x3a3f43, y=fl - .3, b=.03, seg=2)
    for x in (-1, 1):
        with at(k, x * (w / 2 - 1.5), 0, 0):
            k.box(1.9, .3, d - .8, 'paint', 0x2e3236, y=.42, b=.03)
            for q in (-.7, .7):
                for s in (-1, 1): k.cyl(.44, .14, 'metal', 0x6a6f73, q, .46, s * .75 - .07, seg=20, axis='z', a=.45, bevel=.02); k.box(.34, .3, .1, 'paint', 0x3a3f43, q, .36, s * (d / 2 - .34), b=.02)
        k.box(.36, .22, .3, 'metal', 0x5b6064, x * (w / 2 - .1), .72, 0, b=.04, a=.6)
    if o.get('tank'):
        r = (h - fl) / 2 + .05; k.lathe([(0, -.04), (r * .6, 0), (r * .92, .16), (r, .4), (r, w - .8), (r * .92, w - .56), (r * .6, w - .4), (0, w - .36)], 'paint', c, -w / 2 + .2, h - r, 0, 24, axis='x', rows=1)
        for x in (-.3, .3): k.lathe([(r, -.05), (r + .02, -.04), (r + .02, .04), (r, .05)], 'paint', 0x3a3f43, x * w, h - r, 0, 24, axis='x')
        k.cyl(.35, .12, 'paint', c, 0, h - .08, 0, seg=14); [k.box(w - .3, .1, .2, 'plate', 0x7e8488, 0, fl, s * (d / 2 - .15), b=.01, seg=2) for s in (-1, 1)]
    else:
        for s in (-1, 1):
            with at(k, 0, 0, 0, ry=0 if s > 0 else PI): k.ribs(w - .2, h - fl - .1, int(w / .62), .07, 'paint', c, 2, y=fl, z=d / 2 - .09)
            k.box(w, .12, .16, 'paint', shade(c, .8), 0, h - .12, s * (d / 2 - .08), b=.02, seg=2); k.box(.12, h - fl, d, 'paint', c, s * (w / 2 - .06), fl, 0, b=.02)
        k.grid(lambda u, v: ((u - .5) * (w - .3), h - .3 + .22 * np.sin(u * PI * 3) ** 2 * np.sin(v * PI), (.5 - v) * (d - .3)), 14, 4, 'ground', 0x4a4540)
    for s in (-1, 1): k.sign('LT-0%d' % k.rng.integers(1, 9), -w * .34, fl + (h - fl) * .5, s * (d / 2 + .01), .34, 0xe0dccf, ry=0 if s > 0 else PI, flat=1)
@box('silo')
def silo(k, w, h, d, o):
    r = w / 2 - .06; c = 0x98a0a3
    for x in (-1, 1):
        for z in (-1, 1): k.box(.22, h * .4, .22, 'paint', 0x4c5256, x * (r * .72), 0, z * (r * .72), b=.02)
    k.lathe([(.35, .5), (r, h * .36), (r, h - .6), (.4, h), (0, h)], 'sheet', c, 0, 0, 0, 26, rows=1, caps=True)
    for y in np.linspace(h * .38, h - .62, 4): k.lathe([(r, -.05), (r + .05, -.04), (r + .05, .04), (r, .05)], 'paint', 0x6a7276, 0, y, 0, 26)
    k.box(w - .1, 1.6, d - .1, 'conc', 0x9b988f, b=.03, seg=1.3)
    for s in (-1, 1): k.cyl(.02, h, 'paint', 0xd29a30, s * .22, 0, -r - .05, seg=6, rows=2)
    for y in np.arange(.3, h, .32): k.cyl(.012, .44, 'paint', 0xd29a30, -.22, y, -r - .05, seg=5, axis='x')
@box('beams')
def beams(k, w, h, d, o):
    if d > w:
        with at(k, 0, 0, 0, ry=PI / 2): return beams(k, d, h, w, o)
    for i in (-1, 1): k.box(.16, .16, d, 'plank', OLDWOOD, i * w * .32, 0, 0, b=.01)
    rows = 3; hh = (h - .16) / rows
    for j in range(rows):
        n = 5
        for i in range(n):
            z = ((i + .5) / n - .5) * d; q = d / n - .03; L = w - k.rng.uniform(0, .2); c = 0xa88a78 if (i + j) % 3 else 0x8e8f8e; y = .16 + j * hh
            for yy in (0, hh - .04): k.box(L, .035, q, 'rust', c, 0, y + yy, z, b=.004, seg=2)
            k.box(L, hh - .07, .03, 'rust', shade(c, .8), 0, y + .035, z, b=.003, seg=2)
@decor('bigtruss')
def bigtruss(k, o):
    w = o['w']; c = 0x59626a
    for y in (-.12, -1.3): k.box(.2, .16, w, 'paint', c, y=y, b=.01, seg=4)
    n = 14
    for i in range(n): z = (i / n - .5) * w; brace(k, (0, -.1, z), (0, -1.22, z + w / n / 2), .045, 'paint', c, 5); brace(k, (0, -1.22, z + w / n / 2), (0, -.1, z + w / n), .045, 'paint', c, 5)
@decor('bridgecrane')
def bridgecrane(k, o):
    w = o['w']
    for x in (-.6, .6): k.box(.3, .7, w, 'paint', 0xd29a30, x, 0, 0, b=.02, seg=3)
    k.box(1.8, .6, 1.4, 'paint', 0x5b6064, y=.7, z=2, b=.04); k.cyl(.02, 2.2, 'plain', DARK, -.15, -1.7, 2, seg=5); k.cyl(.02, 2.2, 'plain', DARK, .15, -1.7, 2, seg=5); k.box(.4, .4, .3, 'paint', 0xd29a30, y=-2, z=2, b=.05)
    k.tube([(0, -2, 2), (0, -2.25, 2), (.14, -2.4, 2), (.02, -2.52, 2), (-.12, -2.42, 2)], .04, 'metal', 0x8d9296, 8)
@decor('duct')
def duct(k, o):
    L = o['len']; k.cyl(.55, L, 'metal', 0x858c90, 0, 0, 0, seg=16, axis='x', a=.45, rows=int(L / 3), caps=True)
    for i in range(int(L / 3)): k.lathe([(.55, -.05), (.6, -.04), (.6, .04), (.55, .05)], 'metal', 0x6f767a, i * 3 + 1, 0, 0, 16, axis='x')
@decor('chimney')
def chimney(k, o):
    k.far = True; h = o.get('h', 42); k.lathe([(2.4, 0), (1.5, h)], 'brick', 0xc9a08c, 0, 0, 0, 18, rows=4)
    for y in (h * .86, h * .94): k.lathe([(1.68, 0), (1.72, .1), (1.7, 1.6), (1.62, 1.7)], 'plain', 0xb8392a, 0, y, 0, 18)
    for i in range(3): a = i * 2.1; k.box(.3, .3, .3, 'glow', 0xff2a1a, math.cos(a) * 1.6, h - .4, math.sin(a) * 1.6)
@decor('rails')
def rails(k, o):
    L = o['len']
    for s in (-1, 1): k.box(L, .07, .07, 'metal', 0x8a7f78, z=s * .75, b=.01, a=.4, seg=6)
    for i in range(int(L / .75)): k.box(.24, .035, 2.4, 'plank', 0x8a7260, x=(i + .5) * .75 - L / 2, b=.006)
@decor('piperack')
def piperack(k, o):
    L = o['len']
    for i in range(int(L / 6) + 1):
        x = i * 6 - L / 2
        for y in (0,): k.box(.16, 3.9, .16, 'paint', 0x4c5256, x, 0, .5, b=.01, seg=2)
        k.box(.12, .12, 1.4, 'paint', 0x4c5256, x, 3.6, .1, b=.01)
    for z, r, c in ((-.35, .16, 0x8a3b2a), (0, .12, 0x9aa0a4), (.34, .2, 0x5b7a6a)): k.cyl(r, L, 'paint', c, -L / 2, 3.74 + r, z, seg=10, axis='x', rows=int(L / 3), caps=True)
@decor('plant')
def plant(k, o):
    k.far = True
    for i in range(o['n']):
        a = i / o['n'] * 2 * PI + k.rng.normal(0, .06); q = k.rng.uniform(1.05, 1.5); x, z = math.cos(a) * o['rx'] * q, math.sin(a) * o['rz'] * q; h = k.rng.uniform(8, 26); w = k.rng.uniform(8, 18)
        if i % 3 == 0:
            r = k.rng.uniform(3, 6); k.cyl(r, h * .8, 'sheet', 0x59636a, x, 0, z, seg=16)
            for j in range(3): k.box(.4, .4, .4, 'glow', 0xffb060, x - math.cos(a) * r, h * .25 * (j + .6), z - math.sin(a) * r)
        else:
            with at(k, x, 0, z, ry=-a + PI / 2):
                k.box(w, h, w * .7, 'sheet', 0x4d575e, b=.05, seg=30)
                for _ in range(int(w * h / 26)): k.box(1.1, .7, .06, 'glow', k.rng.choice([0xffb868, 0xffd9a0, 0x9fc4ff]), k.rng.uniform(-.44, .44) * w, k.rng.uniform(.1, .92) * h, w * .35 + .05, b=.01)
        if i % 4 == 1: k.lathe([(1.2, 0), (.8, h * 1.7)], 'conc', 0x7d7f80, x + 4, 0, z, 10); k.box(.5, .5, .5, 'glow', 0xff2a1a, x + 4, h * 1.7, z)
@box('locker_')
def _l(k, *a): pass

# ---------- street ----------

def window(k, x, y, z, w, h, c, lit=False):
    """Shuttered window on a wall facing -z."""
    if k.plainer:
        k.dot(w, h, 'plain', 0x1c2529 if not lit else 0xffd9a0, x, y, z - .03, -1, a=.1); k.box(w + .2, .08, .14, 'plaster', 0xe2d8c0, x, y - .08, z - .04, b=0, skip='Z')
        for s in (-1, 1): k.box(w / 2 - .02, h, .04, 'paint', c, x + s * (w * .75 + .02), y, z - .03, b=0, skip='Z')
        return
    k.box(w, h, .05, 'plain', 0x1c2529 if not lit else 0xffd9a0, x, y, z, b=.005, a=.1); k.box(w + .22, .07, .16, 'plaster', 0xe2d8c0, x, y - .08, z - .04, b=.015); k.box(w + .18, .09, .14, 'plaster', 0xe2d8c0, x, y + h, z - .03, b=.015)
    for s in (-1, 1):
        k.box(.05, h, .09, 'paint', shade(c, .8), x + s * (w / 2), y, z - .02, b=.005); an = k.rng.choice([0, .35, 1.2, 2.6])
        with at(k, x + s * (w / 2 + .03), y, z - .06, ry=s * (PI - an) if s < 0 else -(PI - an) + PI * 0):
            k.box(w / 2 - .03, h - .02, .035, 'paint', c, -s * -(w / 4) if s < 0 else -(w / 4), .01, 0, b=.005)
            for j in range(0 if k.plainer else 4): k.box(w / 2 - .13, .04, .045, 'paint', shade(c, .75), (w / 4) if s < 0 else -(w / 4), h * (.14 + j * .2), 0, b=.003)
    k.box(.04, h, .07, 'paint', shade(c, .8), x, y, z - .01, b=.005)
def door(k, x, z, c, w=1.1, h=2.2):
    k.box(w + .2, h + .1, .08, 'paint', shade(c, .7), x, 0, z, b=.01); k.box(w, h, .1, 'paint', c, x, 0, z - .01, b=.01)
    for s in (-1, 1):
        for y in (.2, 1.2): k.box(w * .36, .8, .03, 'paint', shade(c, .85), x + s * w * .23, y, z - .06, b=.012)
def shutter(k, x, z, w, h, c):
    n = int(h / .22)
    def f(u, v): return ((u - .5) * w + x, h * v, z - .02 * np.abs(np.sin(v * n * PI)))
    k.grid(f, 2, n * 2, 'shutter', c); [k.box(.08, h + .1, .12, 'paint', 0x5b6064, x + s * (w / 2 + .03), 0, z, b=.01) for s in (-1, 1)]; k.box(w + .2, .28, .2, 'paint', shade(c, .8), x, h, z, b=.02)
def balcony(k, x, y, z, w, dep, c):
    k.box(w, .12, dep, 'plaster', shade(c, .85), x, y - .12, z - dep / 2, b=.02); n = int(w / (.4 if k.plainer else .22))
    for i in range(n + 1): k.box(.022, .85, .022, 'paint', 0x2f3a3c, x + (i / n - .5) * (w - .06), y, z - dep + .04, b=0)
    for s in (-1, 1):
        for j in range(0 if k.plainer else 3): k.box(.022, .85, .022, 'paint', 0x2f3a3c, x + s * (w / 2 - .03), y, z - dep + .14 + j * .22, b=0)
        k.box(.05, .04, dep, 'paint', 0x2f3a3c, x + s * (w / 2 - .03), y + .85, z - dep / 2, b=.006)
    k.box(w, .04, .05, 'paint', 0x2f3a3c, x, y + .85, z - dep + .03, b=.006)
def facadeFront(k, w, h, c, z, first, t, busy=True, big=False):
    """Everything on a street front facing -z between height `first` and h."""
    acc = [0x4f7d6a, 0x3f6d8c, 0x7a4a34, 0x5f7f52, 0x9a4436][k.rng.integers(5)]; fl = np.arange(first, h - 1.6, 2.7)
    for i, y in enumerate(fl):
        k.box(w, .12, .14, 'plaster', shade(c, 1.08), 0, y, z - .05, b=.02, seg=2.5); n = max(1, round(w / 2.3)); bal = k.rng.random() < .55 and not big
        for j in range(n):
            x = ((j + .5) / n - .5) * w
            if bal and j == (n - 1) // 2: k.box(1.1, 2.05, .06, 'paint', acc, x, y + .14, z - .01, b=.01); k.box(.8, 1.7, .03, 'plain', 0x1c2529, x, y + .26, z - .05, b=.004, a=.1)
            else: window(k, x, y + .75, z - .01, min(1.15, w / n - .7), 1.3, acc)
        if bal: balcony(k, 0, y + .12, z, min(w - .5, 3.6), .75, c); [k.cards([((q - .5) * min(w - 1, 3), y + .5, z - .62)], .3, 0x5f8f45, 0, .4) for q in k.rng.random(3)]
        if k.rng.random() < .6: ac(k, w * .36, y + .3, z - .22)
    if t: k.box(min(w - .3, 5.4 if big else 3.6), .72 if not big else 1.1, .1, 'paint', [0x7a2a1e, 0x234f5c, 0x2f5a3a, 0x24364f][k.rng.integers(4)], 0, first - .62 if first > 3 else 2.72, z - .13, b=.02); k.sign(t, 0, (first - .26 if first > 3 else 3.08) + (.18 if big else 0), z - .19, .56 if not big else .85, 0xf2ddA0, ry=PI)
def ac(k, x, y, z):
    k.box(.78, .54, .3, 'plain', 0xd4d5cf, x, y, z, b=.02, a=.6); k.lathe([(.2, 0), (.21, .01), (.02, .02)], 'plain', 0x3b4043, x - .12, y + .27, z - .15, 14, axis='z'); k.tube([(x + .3, y + .1, z + .1), (x + .42, y - .5, z + .14), (x + .42, y - 1.6, z + .14)], .018, 'plain', 0xb9b9b0, 5)
def parapet(k, w, h, d, c):
    for s in (-1, 1): k.box(w, .5, .14, 'plaster', c, 0, h, s * (d / 2 - .07), b=.02, seg=2.5); k.box(.14, .5, d, 'plaster', c, s * (w / 2 - .07), h, 0, b=.02, seg=3)
    k.box(w + .16, .1, .26, 'plaster', shade(c, 1.1), 0, h + .5, -d / 2 + .06, b=.02, seg=2.5)
    q = k.rng.random()
    if q < .4: [k.box(.08, .9, .08, 'paint', 0x5b6064, x, h, z) for x in (-.5, .5) for z in (1, 2)]; k.cyl(.55, 1.5, 'metal', 0xc2c7ca, -.75, h + 1.45, 1.5, seg=16, axis='x', a=.3)
    elif q < .75: k.box(w * .5, 2, d * .3, 'plaster', shade(c, .92), 0, h, d * .2, b=.02, seg=2); k.box(w * .56, .12, d * .34, 'sheet', 0x8a5a48, 0, h + 2, d * .2, b=.02)
    else: [k.cards([(k.rng.uniform(-.4, .4) * w, h + .75, -d / 2 + .3)], .35, 0x5f8f45, 0, .4) for _ in range(4)]
@box('house')
def house(k, w, h, d, o):
    c = o['c']; k.flatbox(w, h, d, 'plaster', c, 'xXzZY'); z = -d / 2
    if k.rng.random() < .55: shutter(k, 0, z - .03, w - 1, 2.5, [0x7f9aa0, 0x8f8a72, 0x6f8a7a][k.rng.integers(3)])
    else: door(k, -w * .22, z - .02, 0x6a4030); window(k, w * .22, .95, z - .01, 1.3, 1.3, 0x6a4030)
    facadeFront(k, w, h, c, z, 3.3, o.get('t')); parapet(k, w, h, d, c)
    with at(k, 0, 0, 0, ry=PI):  # plain back
        for y in np.arange(.9, h - 1.5, 2.9): window(k, -w * .2, y, z - .01, .9, 1.1, 0x6b7a6a) if k.rng.random() < .8 else None; ac(k, w * .25, y + .4, z - .16) if k.rng.random() < .5 else None
        door(k, w * .2, z - .02, 0x4f6a5a, .9, 2.05)
    k.tube([(w / 2 - .12, h, d / 2 + .06), (w / 2 - .12, h / 2, d / 2 + .06), (w / 2 - .12, 0, d / 2 + .06)], .05, 'plain', 0xa9a99f, 6)
@box('upper')
def upper(k, w, h, d, o):
    c = o['c']; k.flatbox(w, h, d, 'plaster', c, 'xXzZYy'); facadeFront(k, w, h, c, -d / 2, .1, o.get('t'), big=o.get('big')); parapet(k, w, h, d, c)
    if o.get('t'):
        pass
    with at(k, 0, 0, 0, ry=PI):
        for i in range(max(2, int(w / 4))): window(k, ((i + .5) / max(2, int(w / 4)) - .5) * w, .9, -d / 2 - .01, 1, 1.2, 0x6b7a6a)
@box('pillar')
def pillar(k, w, h, d, o):
    c = o['c']; k.box(w * .8, h, d * .8, 'plaster', c, b=.05, seg=1.2); k.box(w, .35, d, 'plaster', shade(c, .75), b=.03); k.box(w, .16, d, 'plaster', c, y=h - .3, b=.03); k.box(w * .9, .1, d * .9, 'plaster', c, y=h - .42, b=.02)
@box('shopfront')
def shopfront(k, w, h, d, o):
    c = o['c']; k.flatbox(w, h, d, 'plaster', c, 'xXzZ'); z = -d / 2; n = 4
    for i in range(n):
        x = ((i + .5) / n - .5) * w
        if i in (0, 3): k.box(w / n - .5, 2.1, .06, 'plain', 0x172024, x, .55, z - .02, b=.01, a=.05); k.box(w / n - .36, .5, .2, 'paint', 0x7a2a1e, x, .06, z - .05, b=.02); k.box(w / n - .36, .1, .16, 'paint', 0x7a2a1e, x, 2.62, z - .04, b=.02); [k.sign(t, x, y, z - .07, s, 0xf2dda0, ry=PI, flat=1) for t, y, s in ([('PHIM MỚI', 2.2, .3)])]
        else: shutter(k, x, z - .02, w / n - .5, 2.6, 0x7f9aa0)
@box('stall')
def stall(k, w, h, d, o):
    c = o['c']
    for x in (-1, 1):
        for z in (-1, 1): k.cyl(.03, 2.3 if z < 0 else 2.55, 'paint', 0x8f9498, x * (w / 2 - .05), 0, z * (d / 2 - .05), seg=6)
    k.box(w, .05, d, 'plank', WOOD, y=h - .05, b=.01, seg=1.2); k.box(w - .1, .05, d - .1, 'plank', OLDWOOD, y=.25, b=.01)
    k.grid(lambda u, v: ((u - .5) * w, .06 + (h - .1) * v, 0 * u - d / 2 + .02 - .03 * np.sin(u * PI * 9)), 26, 2, 'plain', shade(c, .8), a=.95, two=True)
    def cl(u, v): s = (np.floor(u * 8) % 2)[..., None]; return s * np.array(rgb(c)) + (1 - s) * np.array(rgb(0xe9e2d0))
    for y0 in (0, -.012): k.grid(lambda u, v: ((u - .5) * (w + .5), 2.52 + y0 - .42 * (1 - v) - .06 * np.sin(v * PI), (.5 - v) * -(d + .9) if False else (v - .5) * (d + .9) * 1.0), 32, 4, 'plain', cl, a=.95, two=True) if y0 == 0 else None
    f = o.get('f', 0); cols = [[0xe0702c, 0xc23a2a, 0xe8b93a], [0x6f9a4a, 0x8fb04a, 0x4f7a3a], [0xb8925a, 0xd8c08a, 0x9a5a3a]][f]
    for i in range(6):
        x = ((i % 3 + .5) / 3 - .5) * (w - .1); z = (i // 3 - .5) * d * .48; cc = cols[i % 3]
        with at(k, x, h, z, rx=.18): k.box(w / 3 - .08, .09, d * .42, 'plank', WOOD, b=.008)
        for _ in range(11): r = k.rng.uniform(.055, .09); k.blob(r, r * .85, r, 'plain', shade(cc, k.rng.uniform(.8, 1.1)), x + k.rng.uniform(-.33, .33) * w / 3, h + .1 + r * k.rng.uniform(.2, 1), z + k.rng.uniform(-.16, .16) * d, rough=.05, seg=5, a=.55)
@box('bikes')
def bikes(k, w, h, d, o):
    for i, z in enumerate((-d * .27, d * .27)):
        c = shade(o['c'], 1) if i == 0 else rgb([0x3a4046, 0xd8d2c2, 0x2f6d92][k.rng.integers(3)])
        with at(k, k.rng.uniform(-.05, .05), 0, z, rx=.1):
            for x in (-.62, .62): k.lathe([(.2, -.05), (.27, -.055), (.29, 0), (.27, .055), (.2, .05), (.2, -.05)], 'plain', 0x222426, x, .29, 0, 16, a=.95, axis='z'); k.cyl(.18, .02, 'metal', 0x9aa0a4, x, .29, -.01, seg=10, axis='z', a=.3); k.cyl(.05, .12, 'metal', 0x9aa0a4, x, .29, -.06, seg=8, axis='z', a=.3)
            k.tube([(.62, .3, 0), (.5, .7, 0), (.42, .98, 0)], .035, 'metal', 0x9aa0a4, 6, a=.3); k.tube([(.42, .98, -.3), (.4, 1.02, 0), (.42, .98, .3)], .018, 'plain', DARK, 6)
            k.tube([(.45, .82, 0), (.34, .46, 0), (.05, .36, 0), (-.25, .42, 0)], [.1, .12, .13, .12], 'paint', c, 8); k.blob(.36, .15, .13, 'paint', c, -.36, .6, 0, rough=.05, seg=10); k.box(.72, .09, .24, 'plain', 0x1d1e20, -.22, .73, 0, b=.04, a=.6); k.blob(.13, .13, .12, 'paint', c, .5, .9, 0, rough=.05, seg=8)
            k.box(.03, .1, .09, 'glow', 0xb8b4a0, .63, .87, 0, b=.02); k.tube([(-.1, .28, .13), (-.5, .27, .15), (-.75, .33, .15)], .035, 'metal', 0x8d9296, 6, a=.3); k.blob(.16, .11, .12, 'metal', 0x6d7276, 0, .3, 0, rough=.1, seg=8, a=.4)
@box('van')
def van(k, w, h, d, o):
    """Front at -x."""
    c = rgb(o['c']); pr = [(-w / 2, .42), (w / 2, .42), (w / 2, h - .12), (w / 2 - .1, h), (-w / 2 + 1.1, h), (-w / 2 + .42, 1.12), (-w / 2 + .05, 1.0)]
    k.prism(pr, d - .08, 'paint', c, seg=.9); k.prism([(a * 1.0, min(b, .62)) for a, b in ((-w / 2, .36), (w / 2, .36), (w / 2, .62), (-w / 2, .62))], d, 'plain', 0x33383c)
    with at(k, -w / 2 + .75, 1.55, 0, rz=.93 - PI / 2): k.box(.03, .92, d - .3, 'plain', 0x12181b, centre=True, b=.008, a=.06)
    for s in (-1, 1):
        k.prism([(-w / 2 + .62, 1.14), (-w / 2 + 1.75, 1.14), (-w / 2 + 1.75, h - .22), (-w / 2 + 1.2, h - .22)], .02, 'plain', 0x12181b, z=s * (d / 2 - .03), a=.06); k.box(.02, 1.3, .02, 'plain', 0x3b4043, -w / 2 + 1.85, .5, s * (d / 2 - .035), b=.003); k.box(w * .5, .02, .02, 'plain', shade(c, .6), w * .2, 1.1, s * (d / 2 - .035), b=.003)
        for x in (-w / 2 + .85, w / 2 - .85): wheel(k, x, .34, s * (d / 2 - .12), .34, .2) if False else None
        k.box(.06, .16, .3, 'glow', 0xb9b39a, -w / 2 + .02, .78, s * (d / 2 - .3), b=.03); k.box(.03, .3, .12, 'glow', 0x9c2418, w / 2 - .01, .85, s * (d / 2 - .14), b=.01); k.box(.12, .2, .1, 'plain', DARK, -w / 2 + .78, 1.25, s * (d / 2 + .04), b=.02)
        for x in (-w / 2 + .85, w / 2 - .85):
            with at(k, x, .34, s * (d / 2 - .1), ry=PI / 2): wheel(k, 0, 0, 0, .34, .2)
    k.box(w * .5, .05, d - .5, 'metal', 0x8d9296, w * .12, h, 0, b=.02, a=.4); [k.box(.5, .3, .6, 'plain', 0xa9825a, w * .1 + i * .55 - .4, h + .05, (i % 2 - .5) * .4, b=.01, a=.9) for i in range(3)]
@box('baskets')
def baskets(k, w, h, d, o):
    for i, (x, z) in enumerate(((-1, -1), (1, -1), (0, 1))):
        r = w * .24; H = h * k.rng.uniform(.42, .5); X, Z = x * w * .24, z * d * .24
        for j in range(2):
            y = j * H; k.lathe([(r * .75, 0), (r, H * .8), (r * 1.05, H * .86), (r * .96, H * .86), (r * .9, H * .7), (0, H * .68)], 'plank', 0xd8b070, X, y, Z, 14)
            if j == 1 or i == 2:
                for _ in range(9): q = r * .24; k.blob(q, q, q, 'plain', shade([0xe0702c, 0x6f9a4a, 0xe8d23a][i], k.rng.uniform(.8, 1.1)), X + k.rng.uniform(-.5, .5) * r, y + H * .74, Z + k.rng.uniform(-.5, .5) * r, rough=.05, seg=6, a=.55)
@box('bricks')
def bricks(k, w, h, d, o):
    k.box(w * .96, h * .82, d * .92, 'brick', 0xffd0b8, b=.01)
    for _ in range(24): 
        with at(k, k.rng.uniform(-.44, .44) * w, h * .82 + k.rng.choice([0, .07]), k.rng.uniform(-.4, .4) * d, ry=k.rng.choice([0, PI / 2]) + k.rng.normal(0, .1)): k.box(.22, .07, .1, 'plain', shade(0xa65a3e, k.rng.uniform(.75, 1.1)), b=.006, a=.95)
@box('kiosk')
def kiosk(k, w, h, d, o):
    c = o['c']; k.box(w - .1, .95, d - .1, 'paint', c, b=.02); [k.box(.1, h, .1, 'paint', shade(c, .7), x * (w / 2 - .06), 0, z * (d / 2 - .06), b=.01) for x in (-1, 1) for z in (-1, 1)]; k.box(w - .3, 1.2, d - .3, 'plain', 0x2a2f2e, y=.95, b=.02, a=.9)
    k.box(w, .12, d, 'paint', c, y=h - .12, b=.02); k.box(w, .05, d, 'metal', 0xb6babc, y=.95, b=.01, a=.35)
    for s in (0, PI):
        with at(k, 0, 0, 0, ry=s):
            k.box(w, .4, .06, 'paint', 0xe9e2d0, y=h - .52, z=-d / 2 + .02, b=.01); k.sign(o['t'], 0, h - .32, -d / 2 - .02, .3, 0x2a5a4a, ry=PI)
            for i in range(9): k.cyl(.035, .24, 'plain', [0x8fb04a, 0xe0702c, 0xc23a2a][i % 3], (i / 8 - .5) * (w - .6), 1.0, -d / 2 + .16, seg=8, a=.2)
@box('watertank')
def watertank(k, w, h, d, o):
    r = w / 2 - .04; k.box(w, .3, d, 'conc', b=.03); k.lathe([(r, .3), (r, h - .3), (r * .8, h - .1), (.22, h), (0, h)], 'metal', 0xc4c9cc, 0, 0, 0, 24, a=.28)
    for y in np.linspace(.42, h - .34, 6): k.lathe([(r, -.03), (r + .025, 0), (r, .03)], 'metal', 0xb0b6ba, 0, y, 0, 24, a=.3)
@decor('pole')
def pole(k, o):
    k.lathe([(.17, 0), (.11, 8.6)], 'conc', 0xe6e2d6, 0, 0, 0, 10, rows=3)
    for y in (7.4, 8.1): k.box(1.6, .1, .1, 'plank', 0x7d6a58, y=y, b=.01); [k.cyl(.035, .12, 'plain', 0xd8d2c2, x, y + .1, 0, seg=6) for x in (-.7, -.35, .35, .7)]
    k.box(.5, .7, .4, 'paint', 0x7f8a86, .38, 5.6, 0, b=.03); k.box(.36, .46, .2, 'plain', 0xcfd2cc, .2, 2.2, -.1, b=.02); k.box(.3, .4, .02, 'plain', 0x2f6d92, 0, 3, -.16, b=.004)
@decor('wires')
def wires(k, o):
    pts = o['pts']
    for a, b in zip(pts, pts[1:]):
        for y, x in ((7.55, -.7), (7.55, .7), (8.25, -.35), (8.25, .35), (6.6, 0), (6.4, .1), (6.3, -.1)):
            sag = k.rng.uniform(.4, 1.1); t = np.linspace(0, 1, 11); k.tube(np.stack([a[0] + (b[0] - a[0]) * t, y - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t + x], 1), .014 if y > 7 else .024, 'plain', 0x1d1e20, 4, a=.9)
@decor('awning')
def awning(k, o):
    w, c = o['w'], rgb(o['c']); n = int(w / .5)
    def cl(u, v): s = (np.floor(u * n) % 2)[..., None]; return s * np.array(c) + (1 - s) * np.array(rgb(0xe9e2d0))
    k.grid(lambda u, v: ((u - .5) * w, .55 * v, -1.5 * (1 - v)), n * 2, 3, 'plain', cl, a=.95, two=True); k.grid(lambda u, v: ((u - .5) * w, -.22 * (1 - v) - .03 * np.sin(u * n * PI) ** 2 * (1 - v), 0 * u - 1.5), n * 2, 1, 'plain', cl, a=.95, two=True)
    for i in range(int(w / 3) + 1): x = (i / int(w / 3) - .5) * (w - .1); brace(k, (x, -.35, -.02), (x, .02, -1.46), .015, 'paint', 0x5b6064)
@decor('lanterns')
def lanterns(k, o):
    L = o['len']; t = np.linspace(0, 1, 13); y = -.9 * 4 * t * (1 - t); k.tube(np.stack([0 * t, y, (t - .5) * L], 1), .012, 'plain', 0x2a2b2d, 4)
    for i in range(9):
        q = (i + 1) / 10; k_y = -.9 * 4 * q * (1 - q); c = [0xc8382a, 0xe0a030, 0xc8382a, 0x3f8a6a][i % 4]
        k.lathe([(.04, -.2), (.15, -.11), (.18, 0), (.15, .11), (.04, .2)], 'plain', c, 0, k_y - .28, (q - .5) * L, 10, a=.8); [k.cyl(.05, .04, 'plain', 0x3a2a1c, 0, k_y + v, (q - .5) * L, seg=8) for v in (-.5, -.1)]; k.cyl(.012, .2, 'plain', 0xd8a030, 0, k_y - .7, (q - .5) * L, seg=5)
@decor('laundry')
def laundry(k, o):
    L = o['len']; k.tube([(-L / 2, 0, 0), (0, -.14, 0), (L / 2, 0, 0)], .01, 'plain', 0x3a3b3d, 4)
    for i in range(int(L / .6)):
        x = (i + .5) * .6 - L / 2; w, h = k.rng.uniform(.34, .5), k.rng.uniform(.5, .8); q = k.rng.uniform(0, 6)
        k.grid(lambda u, v: (x + (u - .5) * w, -.1 - h * (1 - v), .05 * np.sin(u * 7 + q) * (1 - v)), 6, 4, 'plain', k.rng.choice([0xe2e4de, 0xb8432f, 0x2f7f8c, 0xd9b24a, 0x5a6a8a, 0xd89a86]), a=.98, two=True)
@decor('potplant')
def potplant(k, o):
    v = o.get('v', 0); k.lathe([(.16, 0), (.24, .34), (.27, .36), (.27, .42), (.22, .42), (.2, .36), (0, .36)], 'plaster', 0xb8683e, 0, 0, 0, 14)
    if v == 2: k.tube([(0, .36, 0), (.05, .9, 0), (0, 1.5, .05)], .03, 'plank', 0x8a7050, 6); k.cards([(math.cos(i * 2.4) * .28, 1.4 + (i % 4) * .14, math.sin(i * 2.4) * .28) for i in range(14)], .3, 0x5f8f45, 0)
    else: k.cards([(math.cos(i * 2.4) * .16, .6 + (i % 5) * .1, math.sin(i * 2.4) * .16) for i in range(12)], .27, [0x5f8f45, 0x7fa04a][v % 2], 2 if v else 0)
@decor('stools')
def stools(k, o):
    k.box(.7, .04, .7, 'plain', 0x2f6fb0, y=.44, b=.015, a=.5); [k.box(.04, .44, .04, 'plain', 0x2f6fb0, x, 0, z, b=.006) for x in (-.3, .3) for z in (-.3, .3)]
    for i in range(3):
        a = i * 2.1 + .4; X, Z = math.cos(a) * .72, math.sin(a) * .72; c = [0xc23a2a, 0x2f6fb0][i % 2]; k.box(.28, .03, .28, 'plain', c, X, .26, Z, b=.012, a=.5); [k.box(.035, .27, .035, 'plain', c, X + x, 0, Z + z, b=.006) for x in (-.11, .11) for z in (-.11, .11)]
    k.lathe([(.05, 0), (.1, .065)], 'plain', 0xe6e2d6, .1, .48, 0, 10, a=.4)
@decor('facade')
def facade(k, o):
    """House fronts along the edge of the map, facing +z after the turn, so built facing -z here and turned."""
    w = o['w']; n = 3; cs = [0xe0b050, 0xe8dcc0, 0x7fb0a8, 0xd89a86, 0x9fbfd0, 0xb4cba0, 0xc9a35c]
    k.plainer = True
    with at(k, 0, 0, 0, ry=PI):
        for i in range(n):
            x = ((i + .5) / n - .5) * w; c = cs[(o['v'] * 3 + i) % 7]; h = 8 + k.rng.uniform(0, 4.5); q = w / n
            with at(k, x, 0, 0):
                k.box(q - .04, h, .3, 'plaster', c, z=.12, b=.02, seg=2)
                if i % 2: shutter(k, 0, -.05, q - 1.2, 2.5, 0x8f8a72)
                else: door(k, -q * .2, -.04, 0x6a4030); window(k, q * .22, .95, -.04, 1.2, 1.3, 0x6a4030)
                facadeFront(k, q - .1, h, c, -.04, 3.2, ['', 'KIM KHÍ', 'BÁNH MÌ', 'TIỆM ĐỒNG HỒ', 'GIÀY DÉP', 'CHÈ HUẾ', 'ẢNH VIỆN'][(o['v'] + i * 2) % 7]); k.box(q, .4, .5, 'plaster', shade(c, 1.05), y=h, z=.12, b=.03)
    k.plainer = False
@decor('manhole')
def manhole(k, o): k.cyl(.42, .012, 'metal', 0x4c5054, 0, .004, 0, seg=20, a=.6); [k.box(.6 if abs(i) < 2 else .4, .008, .04, 'metal', 0x35393c, z=i * .13, y=.014, b=.002) for i in range(-2, 3)]
@decor('kerb')
def kerb(k, o): k.box(o['w'], .1, .22, 'conc', 0xe2dfd4, b=.025, seg=1.5)
@decor('rooftops')
def rooftops(k, o):
    k.far = True; cs = [0xe0b050, 0xe8dcc0, 0x7fb0a8, 0xd89a86, 0x9fbfd0, 0xb4cba0]
    for i in range(o['n']):
        a = i / o['n'] * 2 * PI + k.rng.normal(0, .04); q = k.rng.uniform(1.0, 1.55); x, z = math.cos(a) * o['rx'] * q, math.sin(a) * o['rz'] * q; h = k.rng.uniform(9, 19); w = k.rng.uniform(5, 9)
        with at(k, x, 0, z, ry=-a + PI / 2):
            k.box(w, h, 9, 'plaster', k.rng.choice(cs), b=.04, seg=20)
            for j in range(int(w * h / 14)): k.box(1.1, 1.3, .06, 'plain', 0x3a464a, k.rng.uniform(-.4, .4) * w, k.rng.uniform(.3, .9) * h, 4.52, b=0, a=.2)
            if i % 3 == 0: k.cyl(.8, 1.8, 'metal', 0xc2c7ca, -.9, h + 1.4, 0, seg=12, axis='x', a=.3)
            elif i % 3 == 1: k.prism([(-w / 2 - .3, 0), (w / 2 + .3, 0), (0, 1.9)], 9.6, 'tiles', 0xd8a888, y=h, seg=12)
@decor('banyan')
def banyan(k, o):
    rng = k.rng; c = 0x8a7a68
    for i in range(11):  # fused trunk of many roots
        a = i / 11 * 2 * PI; r = .5 + .14 * rng.random(); k.tube([(math.cos(a) * r * 1.8, -.05, math.sin(a) * r * 1.8), (math.cos(a) * r, .7, math.sin(a) * r), (math.cos(a + .3) * r * .72, 2.4, math.sin(a + .3) * r * .72), (math.cos(a + .6) * r * .9, 4.4, math.sin(a + .6) * r * .9)], [.2, .26, .28, .22], 'plank', shade(c, rng.uniform(.85, 1.1)), 8, a=.95)
    tips = []
    for i in range(9):
        a = i / 9 * 2 * PI + rng.normal(0, .2); R = rng.uniform(3.2, 5); h = rng.uniform(5.6, 7.4); p = [(math.cos(a) * .4, 4, math.sin(a) * .4), (math.cos(a) * R * .4, 5.1, math.sin(a) * R * .4), (math.cos(a) * R * .75, h - .5, math.sin(a) * R * .75), (math.cos(a) * R, h, math.sin(a) * R)]
        k.tube(p, [.3, .2, .12, .05], 'plank', c, 7, a=.95); tips += [p[3], p[2]]
        if i % 2: x, z = math.cos(a) * R * .6, math.sin(a) * R * .6; k.tube([(x, 5.3, z), (x * 1.02, 3.9, z), (x, 3.2, z * 1.02)], [.03, .02, .01], 'plank', c, 5)
    P = []
    for t in tips: P += [np.array(t) + rng.normal(0, 1, 3) * [1.15, .55, 1.15] for _ in range(26)]
    P += [np.array([rng.normal(0, 1.8), 6.9 + rng.normal(0, .5), rng.normal(0, 1.8)]) for _ in range(90)]
    k.cards(P, .62, 0x6f9445, 0, .5)

# ---------- citadel ----------

@box('post')
def post(k, w, h, d, o):
    k.lathe([(.3, 0), (.31, .08), (.27, .2), (.2, .26)], 'oldstone', 0xe0d6c2, 0, 0, 0, 12); k.lathe([(.19, .24), (.2, h * .5), (.18, h)], 'plain', o['c'], 0, 0, 0, 14, a=.42, rows=2)
    for y in (h - .45, .5): k.lathe([(.2, 0), (.215, .02), (.215, .1), (.2, .12)], 'metal', 0xc69a3a, 0, y, 0, 14, a=.4)
    for s in (0, PI / 2):
        with at(k, 0, h - .3, 0, ry=s): k.prism([(-.7, .3), (-.5, .12), (-.2, 0), (.2, 0), (.5, .12), (.7, .3)], .12, 'paint', shade(o['c'], .8))
def bigroof(k, w, d, h, skirt, c=0xd8a070):
    """Curved hipped roof with upturned corners, seen from below too."""
    W, D = w / 2, d / 2; rl = max(1, W - D * .8)
    prof = lambda v: h * (1 - v) ** 1.45  # v: 0 ridge, 1 eave
    lift = lambda e: .85 * np.abs(e) ** 5
    for s in (-1, 1):
        f = lambda u, v, s=s: ((u * 2 - 1) * (rl + (W - rl) * v) * s, prof(v) + lift(u * 2 - 1) * v ** 3, s * D * v); k.grid(f, 26, 10, 'tiles', c, uv=(w * .42, D * .5)); k.grid(lambda u, v: tuple(q - (.09 if i == 1 else 0) for i, q in enumerate(f(1 - u, v))), 20, 5, 'plank', 0x9a4a34)
        g = lambda u, v, s=s: (s * (rl + (W - rl) * v), prof(v) + lift(u * 2 - 1) * v ** 3, -(u * 2 - 1) * D * v * s); k.grid(g, 16, 10, 'tiles', c, uv=(d * .42, W * .3)); k.grid(lambda u, v: tuple(q - (.09 if i == 1 else 0) for i, q in enumerate(g(1 - u, v))), 12, 5, 'plank', 0x9a4a34)
        for t in (-1, 1):
            q = np.linspace(0, 1, 12); k.tube(np.stack([s * (rl + (W - rl) * q), prof(q) + .85 * q ** 3 + .1, t * D * q], 1), np.linspace(.16, .13, 12), 'plaster', 0xe0c89a, 7); k.tube([(s * W, .95, t * D), (s * (W + .25), 1.15, t * (D + .25)), (s * (W + .4), 1.55, t * (D + .35)), (s * (W + .3), 1.8, t * (D + .28))], [.12, .1, .07, .02], 'plaster', 0xd8b060, 6)
    k.box(rl * 2 + .5, .42, .3, 'plaster', 0xe0c89a, y=h - .06, b=.05, seg=1.5)
    for s in (-1, 1): k.tube([(s * rl, h + .2, 0), (s * (rl + .4), h + .5, 0), (s * (rl + .3), h + 1.0, 0), (s * (rl - .1), h + 1.15, 0)], [.18, .15, .1, .03], 'plaster', 0xd8b060, 7)
    k.lathe([(0, .5), (.3, .3), (.36, 0), (.3, -.3), (0, -.5)][::-1], 'plaster', 0xd8b060, 0, h + .75, 0, 12, axis='y')
    n = int(w / .8)
    for i in range(n):
        for s in (-1, 1): x = ((i + .5) / n - .5) * w * .96; k.box(.09, .09, .9, 'paint', 0x8f2f22, x, -.16 + .85 * abs(x / W) ** 5 * .6, s * (D - .5), b=.01)
@decor('hallroof')
def hallroof(k, o):
    bigroof(k, o['w'], o['d'], o['h'], 1)
    for s in (-1, 1): k.box(o['w'] - 6, .5, .1, 'paint', 0x8f2f22, y=-.75, z=s * 7.6, b=.02, seg=2); k.box(o['w'] - 6, .08, .14, 'metal', 0xc69a3a, y=-.82, z=s * 7.6, b=.01, a=.4, seg=3)
@decor('pavroof')
def pavroof(k, o): bigroof(k, o['w'], o['d'], o['h'], .6); k.box(o['w'] - 1.2, .2, o['d'] - 1.2, 'plank', 0x9a4a34, y=-.2, b=.02, seg=3)
@box('altar')
def altar(k, w, h, d, o):
    k.box(w, h * .16, d, 'plain', 0x8f2f22, b=.02, a=.4); k.box(w * .82, h * .66, d * .8, 'plain', 0x7c2a1c, y=h * .16, b=.02, a=.4); k.box(w, h * .18, d, 'plain', 0x8f2f22, y=h * .82, b=.03, a=.4)
    for s in (-1, 1): k.box(w * .7, h * .4, .03, 'metal', 0xc69a3a, y=h * .28, z=s * d * .41, b=.01, a=.35)
    k.lathe([(.1, 0), (.2, .12), (.22, .24), (.17, .3), (.2, .34)], 'metal', 0xb8863a, 0, h, 0, 14, a=.35)
    for x in (-.35, .35): k.lathe([(.06, 0), (.03, .1), (.05, .3), (.08, .34)], 'metal', 0xb8863a, x * w, h, 0, 10, a=.35)
@box('pond')
def pond(k, w, h, d, o):
    t = .32
    for s in (-1, 1): k.box(w, h, t, 'oldstone', 0xe4dccb, z=s * (d / 2 - t / 2), b=.05, seg=1.4); k.box(t, h, d - 2 * t, 'oldstone', 0xe4dccb, x=s * (w / 2 - t / 2), b=.03, seg=1.4)
    k.box(w - .5, .02, d - .5, 'plain', 0x16302c, y=h - .13, b=.002, seg=1.2, a=.03)
    for _ in range(int(w * d * .8)):
        x, z, r = k.rng.uniform(-.42, .42) * w, k.rng.uniform(-.4, .4) * d, k.rng.uniform(.16, .36); a0 = k.rng.uniform(0, 6)
        k.grid(lambda u, v: (x + r * v * np.cos(-(a0 + u * 5.8)), h - .1 + .03 * v * v, z + r * v * np.sin(-(a0 + u * 5.8))), 12, 1, 'plain', shade(0x4f8a48, k.rng.uniform(.8, 1.2)), a=.5)
        if k.rng.random() < .22:
            k.cyl(.012, .36, 'plain', 0x4f7a3a, x, h - .12, z, seg=5)
            for i in range(8):
                with at(k, x, h + .24, z, ry=i * PI / 4): k.grid(lambda u, v: ((u - .5) * .1 * np.sin(v * PI * .85 + .2), .2 * v - .06 * v ** 3, .03 + .13 * v), 2, 3, 'plain', shade(0xe88aa8, 1.05 - .1 * (i % 2)), a=.6, two=True)
@box('rock')
def rock(k, w, h, d, o):
    k.blob(w * .5, h * .72, d * .5, 'oldstone', 0xb9b2a2, 0, h * .3, 0, .2, 18, uvs=.25); k.blob(w * .28, h * .34, d * .3, 'oldstone', 0xa8a294, w * .24, h * .14, -d * .22, .25, 12, uvs=.25)
    for _ in range(5): a = k.rng.uniform(0, 6.3); k.cards([(math.cos(a) * w * .5, .12, math.sin(a) * d * .5)], .22, 0x7a9a4a, 1, .4)
@box('urn')
def urn(k, w, h, d, o):
    r = w * .46; c = 0x5d6a58
    for i in range(3): a = i * 2.094 + .5; k.tube([(math.cos(a) * r * .78, 0, math.sin(a) * r * .78), (math.cos(a) * r * .72, .25, math.sin(a) * r * .72), (math.cos(a) * r * .68, .55, math.sin(a) * r * .68)], [.11, .08, .13], 'metal', c, 8, a=.5)
    k.lathe([(0, .38), (r * .6, .42), (r * .95, .7), (r, .95), (r * .84, 1.18), (r * .78, 1.24), (r * .98, h - .28), (r * .98, h - .2), (r * .82, h - .2), (r * .7, 1.2), (0, 1.1)], 'metal', c, 0, 0, 0, 26, a=.45)
    for s in (-1, 1): k.tube([(s * r * .8, h - .26, -.16), (s * r * .95, h - .02, -.18), (s * r * .95, h, 0), (s * r * .95, h - .02, .18), (s * r * .8, h - .26, .16)], .055, 'metal', c, 7, a=.45)
    for y in (.82, 1.02): k.lathe([(r * 1.0, -.02), (r * 1.025, 0), (r * 1.0, .02)], 'metal', 0x7d8a70, 0, y, 0, 26, a=.4)
@box('stele')
def stele(k, w, h, d, o):
    k.box(w, .3, d, 'oldstone', 0xd8cdb8, b=.04); k.prism([(-w * .36, .3), (w * .36, .3), (w * .36, h - .3), (w * .24, h - .06), (0, h), (-w * .24, h - .06), (-w * .36, h - .3)], d * .4, 'oldstone', 0xc4baa6)
    for s in (-1, 1):
        for i in range(7): k.box(w * .5, .03, .01, 'plain', 0x6a6458, y=.55 + i * .15, z=s * (d * .2 + .002), b=.002, a=.95)
@decor('bamboo')
def bamboo(k, o):
    s = o.get('s', 1); P = []
    for i in range(13):
        a, r = k.rng.uniform(0, 6.3), k.rng.uniform(.05, .75); x, z = math.cos(a) * r, math.sin(a) * r; h = k.rng.uniform(4.5, 7.5) * s; lx, lz = math.cos(a) * .9, math.sin(a) * .9; t = np.linspace(0, 1, 7)
        k.tube(np.stack([x + lx * t ** 2.4, h * t, z + lz * t ** 2.4], 1), np.linspace(.045, .015, 7), 'plain', shade(0x8fa04a, k.rng.uniform(.75, 1.15)), 6, a=.5)
        P += [(x + lx * q ** 2.4 + k.rng.normal(0, .22), h * q, z + lz * q ** 2.4 + k.rng.normal(0, .22)) for q in k.rng.uniform(.45, 1, 11)]
    k.cards(P, .42, 0x8aa84e, 1, .5)
@decor('tree')
def tree(k, o):
    s = o.get('s', 1); k.tube([(0, -.1, 0), (.12, 1.3, .05), (-.1, 2.6, .1), (.1, 3.8, 0)], [.26 * s, .19 * s, .15 * s, .1 * s], 'plank', 0x9a8874, 8, a=.95); P = []
    for i in range(6): a = i * 1.05; e = (math.cos(a) * 1.7 * s, (3.7 + (i % 3) * .5) * s, math.sin(a) * 1.7 * s); k.tube([(0, 2.5, 0), (e[0] * .5, e[1] - .5, e[2] * .5), e], [.1, .06, .03], 'plank', 0x9a8874, 6, a=.95); P += [np.array(e) + k.rng.normal(0, .5, 3) for _ in range(24)]
    P += [np.array([0, 4.8 * s, 0]) + k.rng.normal(0, .65, 3) for _ in range(34)]; k.cards(P, .48, 0x7f9a48, 0, .5)
@decor('stonelamp')
def stonelamp(k, o):
    c = 0xcfc6b2; k.box(.6, .16, .6, 'oldstone', c, b=.03); k.cyl(.13, .9, 'oldstone', c, 0, .16, 0, seg=10, r1=.1); k.box(.5, .1, .5, 'oldstone', c, y=1.06, b=.02); [k.box(.08, .36, .08, 'oldstone', c, x, 1.16, z, b=.01) for x in (-.17, .17) for z in (-.17, .17)]; k.box(.22, .24, .22, 'glow', 0xff9a4a, y=1.2, b=.02)
    k.lathe([(.44, 0), (.3, .14), (.08, .28), (.06, .4), (0, .42)], 'oldstone', c, 0, 1.52, 0, 4 * 2)
@decor('flag')
def flag(k, o):
    k.cyl(.045, 6, 'plain', 0x7c2a1c, 0, 0, 0, seg=8, r1=.03, a=.5); k.lathe([(.05, 0), (.08, .1), (0, .3)], 'metal', 0xc69a3a, 0, 6, 0, 8)
    k.grid(lambda u, v: (.05 + 1.1 * u, 3 + 2.7 * v - .12 * u, .13 * np.sin(u * 5 + v * 3) * u), 10, 10, 'plain', o['c'], a=.95, two=True); k.grid(lambda u, v: (1.15 + .14 * u, 2.88 + 2.7 * v, .13 * np.sin(5 + v * 3) + .04 * np.sin(v * 40)), 1, 24, 'plain', 0xe0b040, a=.95, two=True)
@decor('hills')
def hills(k, o):
    k.far = True
    for i in range(o['n']):
        a = i / o['n'] * 2 * PI + k.rng.normal(0, .05); q = k.rng.uniform(.95, 1.5); x, z = math.cos(a) * o['rx'] * q, math.sin(a) * o['rz'] * q; s = k.rng.uniform(4, 8); k.blob(s, s * 1.1, s, 'grass', shade(0x7a9458, k.rng.uniform(.7, 1.05)), x, s * .4, z, .3, 8, uvs=.12)
    for i in range(20): a = i / 20 * 2 * PI; k.blob(34, k.rng.uniform(14, 34), 26, 'grass', 0x5f7a5c, math.cos(a) * 118, -4, math.sin(a) * 104, .22, 14, uvs=.06)

# ---------- station ----------

@decor('pipes')
def pipes(k, o):
    L = o['len']
    for z, r, c in ((-.9, .07, 0x9aa4a6), (-.7, .05, 0xc98f2b), (.9, .09, 0x2f7d86)): k.cyl(r, L, 'paint', c, -L / 2, 0, z, seg=8, axis='x', rows=int(L / 3), caps=True)
    for i in range(int(L / 3)): k.box(.05, .26, 2, 'metal', 0x6d7276, i * 3 - L / 2 + .5, -.06, 0, b=.008, a=.5)
@decor('stripe')
def stripe(k, o): k.box(o['len'], .12, .02, 'plain', o['c'], b=.003, a=.6, seg=3) if False else None
@decor('dish')
def dish(k, o):
    k.box(1.6, .4, 1.6, 'conc', b=.03); k.cyl(.2, 1.6, 'paint', 0xc6ced0, 0, .4, 0, seg=12)
    with at(k, 0, 2.6, 0, rx=-.8, ry=.6): k.lathe([(0, 0), (.8, .14), (1.5, .52), (1.8, .8)], 'paint', 0xdfe4e4, 0, 0, 0, 24, rows=1); k.lathe([(1.8, .8), (1.5, .56), (.8, .18), (0, .04)], 'paint', 0xc6ced0, 0, 0, 0, 24); [brace(k, (math.cos(a) * 1.6, .6, math.sin(a) * 1.6), (0, 1.5, 0), .025, 'metal', 0x8d9296) for a in (0, 2.1, 4.2)]; k.cyl(.12, .3, 'paint', 0x59666a, 0, 1.4, 0, seg=8)
@decor('pine')
def pine(k, o):
    s = o.get('s', 1) * k.rng.uniform(.9, 1.2); k.tube([(0, 0, 0), (0, 3, 0), (0, 6.4 * s, 0)], [.17, .11, .03], 'plank', 0x7a6a5c, 7, a=.95); P = []
    for y in np.arange(1.2, 6.4 * s, .42): r = (6.6 * s - y) * .3; n = int(4 + r * 5); P += [(math.cos(i / n * 6.283 + y) * r * k.rng.uniform(.35, 1), y - r * .18, math.sin(i / n * 6.283 + y) * r * k.rng.uniform(.35, 1)) for i in range(n)]
    k.cards(P, .55, 0x4f6f5a, 3, .35)
@decor('peaks')
def peaks(k, o):
    k.far = True
    for i in range(o['n']):
        a = i / o['n'] * 2 * PI + k.rng.normal(0, .06); q = k.rng.uniform(.92, 1.3); s = k.rng.uniform(5, 10); x, z = math.cos(a) * o['rx'] * q, math.sin(a) * o['rz'] * q
        for j in range(3): k.lathe([(s * (.34 - j * .09), 0), (0, s * .5)], 'grass', shade(0x4f6a5c, k.rng.uniform(.7, 1.05)), x, s * (.2 + j * .3), z, 7)
    for i in range(18): a = i / 18 * 2 * PI + .1; h = k.rng.uniform(26, 62); k.blob(30, h, 24, 'oldstone', 0x8d93a4, math.cos(a) * 120, -6, math.sin(a) * 108, .34, 16, uvs=.03)
@decor('sign')
def sign(k, o):
    if o.get('t'): k.sign(o['t'], 0, 0, 0, o['s'], o['c'], **{q: o[q] for q in ('flat', 'neon') if q in o})
