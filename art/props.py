"""Objects that stand on their own and can be put into any map: crates, carts, balconies and so on.

  python art/props.py        (plain Python with numpy; Blender is not needed)

Writes public/props.json. Sizes come from shared/props.json; each model stands on y = 0, centred on x and z, and fills that size.
Wall pieces (balcony, awning, lantern, flowerbox) have the wall at z = 0 and reach out along +z.
Whatever is drawn in PAINT takes the colour given where the object is placed. Light comes from the map it stands in.
"""
import base64, gzip, json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from atlas import cell
from kit import REP, Kit, at, rgb, shade

PI = math.pi; ROOT = os.path.dirname(HERE)
STONE, WOOD, IRON, LEAF, BLOOM = 0xf4e6cc, 0x9a6a46, 0x3a3634, 0x7d9a45, 0xd2447f
PAINT = (1., 0., 1.)            # shade(PAINT, k) is a darker shade of the colour
MAKE = {}
def prop(n):
    def f(fn): MAKE[n] = fn; return fn
    return f

class PropKit(Kit):
    """Flat rectangles are ordinary parts here."""
    def flat(self, o, u, v, mat, c=0xffffff, res=1, uv=None, on=None):
        o, u, v = (np.asarray(q, float) for q in (o, u, v)); P = np.array([o, o + u, o + u + v, o + v]); n = np.cross(u, v); n /= np.linalg.norm(n)
        if uv is None: d = np.abs(n).argmax(); uv = P[:, [[2, 1], [0, 2], [0, 1]][d]] * REP[mat]
        self.add(mat, P, [n] * 4, [[0, 1, 2], [0, 2, 3]], c, .6, np.array(uv, float))
def corners(n, u=(0, 1), v=(0, 1)):
    a, b, c, d = cell(n); x = lambda t: a + (c - a) * t; y = lambda t: b + (d - b) * t
    return [(x(u[0]), y(v[0])), (x(u[1]), y(v[0])), (x(u[1]), y(v[1])), (x(u[0]), y(v[1]))]
def picbox(k, w, h, d, n, c=0xffffff, top=None):
    """A block with the same picture on every side."""
    x, z = w / 2, d / 2; uv = corners(n)
    for o, u in (((x, 0, z), (0, 0, -d)), ((-x, 0, -z), (0, 0, d)), ((-x, 0, z), (w, 0, 0)), ((x, 0, -z), (-w, 0, 0))): k.flat(o, u, (0, h, 0), 'facade', c, 1, uv)
    if top: k.flat((-x, h, z), (w, 0, 0), (0, 0, -d), 'facade', c, 1, corners(top))
def both(k, o, u, v, mat, c=0xffffff, uv=None):
    """A sheet seen from either side."""
    o, u, v = (np.asarray(q, float) for q in (o, u, v)); k.flat(o, u, v, mat, c, uv=uv); k.flat(o + u, -u, v, mat, c, uv=None if uv is None else [uv[1], uv[0], uv[3], uv[2]])

# ---------- on the ground ----------
@prop('crate')
def crate(k, w, h, d): picbox(k, w - .02, h - .01, d - .02, 'crate', top='lid')
@prop('crate_low')
def crate_low(k, w, h, d): picbox(k, w - .02, h - .01, d - .02, 'crates', top='lid')
@prop('barrel')
def barrel(k, w, h, d):
    """Ten sides; staves and hoops are printed."""
    r, q = w / 2, 10; u0, v0, u1, v1 = cell('barrel'); a0, b0, a1, b1 = cell('lid'); t = np.linspace(0, 2 * PI, q + 1); co, si = np.cos(t), np.sin(t); s = np.arange(q)
    for y, f, y1, f1, v, V in ((0, .84, h / 2, 1, v0, (v0 + v1) / 2), (h / 2, 1, h, .84, (v0 + v1) / 2, v1)):
        k.add('facade', np.concatenate([np.stack([co * r * g, 0 * t + p, si * r * g], 1) for p, g in ((y, f), (y1, f1))]), np.tile(np.stack([co, 0 * t, si], 1), (2, 1)), np.concatenate([np.stack([s, s + q + 1, s + 1], 1), np.stack([s + 1, s + q + 1, s + q + 2], 1)]), uv=np.concatenate([np.stack([u1 - (u1 - u0) * t / (2 * PI), 0 * t + p], 1) for p in (v, V)]))
    s = np.arange(1, q - 1); k.add('facade', np.stack([co[:q] * r * .84, 0 * co[:q] + h - .01, si[:q] * r * .84], 1), [[0, 1, 0]] * q, np.stack([0 * s, s + 1, s], 1), uv=np.stack([a0 + (a1 - a0) * (co[:q] * .5 + .5), b0 + (b1 - b0) * (si[:q] * .5 + .5)], 1))
@prop('sacks')
def sacks(k, w, h, d): picbox(k, w, h, d, 'sacks', top='sacks')
@prop('tarp')
def tarp(k, w, h, d): picbox(k, w, h - .1, d, 'tarp', PAINT); k.flatbox(w, h - .1, d, 'plain', PAINT, 'Y')
@prop('cart')
def cart(k, w, h, d):
    """Fruit cart: a painted tray on two axles, the fruit is printed."""
    b, y0, y1 = .06, .42, h - .12; x, z = w / 2, d / 2 - .06
    k.flatbox(w, y1 - y0, d - .12, 'oldpaint', PAINT, 'xXyzZ', y=y0); k.flatbox(w + .02, b, d, 'plank', 0xc49a6c, 'xXzZ', y=y1)
    k.flat((-x, y1 + b, z + b), (w, 0, 0), (0, 0, -2 * z - 2 * b), 'facade', uv=corners('fruit'))
    for s in (-1, 1):
        k.box(.08, y0, .08, 'plank', WOOD, s * (x - .1), 0, z - .1, b=0); k.box(.08, y0, .08, 'plank', WOOD, s * (x - .1), 0, .1 - z, b=0); k.box(.06, .06, d - .1, 'plank', WOOD, s * w * .28, .39, 0, b=0)
        for q in (-1, 1): both(k, (s * w * .28 - .42, 0, q * (d / 2 - .01)), (.84, 0, 0), (0, .84, 0), 'facade', uv=corners('wheel'))
@prop('car')
def car(k, w, h, d):
    """Old saloon car, front at -x: a body, a cabin and four wheels."""
    L, D = w, d; k.box(L, .58, D, 'paint', PAINT, y=.3, b=.07, seg=2.4, a=.35); k.prism([(-L * .22, .88), (L * .3, .88), (L * .22, h), (-L * .1, h)], D - .3, 'paint', PAINT, seg=3, a=.35)
    for s in (-1, 1):
        z = s * (D / 2 - .145); k.prism([(-L * .165, .93), (L * .04, .93), (L * .04, h - .12), (-L * .08, h - .12)], .01, 'plain', 0x26333a, z=z, a=.1, seg=3); k.prism([(L * .06, .93), (L * .25, .93), (L * .195, h - .12), (L * .06, h - .12)], .01, 'plain', 0x26333a, z=z, a=.1, seg=3)
        for x in (-L * .31, L * .31): k.cyl(.34, .24, 'plain', 0x242527, x, .34, s * (D / 2 - .1) - .12, seg=12, axis='z', a=.95); k.cyl(.17, .27, 'plain', 0xb8bcc0, x, .34, s * (D / 2 - .1) - .135, seg=8, axis='z', a=.4)
        k.box(.03, .16, .28, 'glow', 0xfff0c8, -L / 2, .56, s * (D / 2 - .3), b=0, seg=3); k.box(.03, .12, .3, 'glow', 0x9c2418, L / 2, .58, s * (D / 2 - .3), b=0, seg=3)
    for x0, x1 in ((-L * .22, -L * .1), (L * .3, L * .22)):
        q = 1 if x1 < 0 else -1; z = D / 2 - .3; y0, y1 = .93, h - .1; f = lambda y: x0 + (x1 - x0) * (y - .88) / (h - .88) - q * .012; n = np.array([-q, .5, 0])
        k.add('plain', [(f(y0), y0, -z), (f(y0), y0, z), (f(y1), y1, z), (f(y1), y1, -z)], [n / np.linalg.norm(n)] * 4, [[0, 1, 2], [0, 2, 3]] if q > 0 else [[0, 2, 1], [0, 3, 2]], 0x26333a, .1)
def basin(k, w, h, d, t=.36, water=True):
    """A square pool."""
    k.flatbox(w, h, d, 'sandrock', STONE, 'xXzZ'); x, z = w / 2, d / 2; inner = shade(STONE, .8)
    for s in (0, PI):
        with at(k, ry=s): k.flat((-x, h, z), (w, 0, 0), (0, 0, -t), 'sandrock', STONE); k.flat((x - t, h, z - t), (t, 0, 0), (0, 0, 2 * t - d), 'sandrock', STONE); k.flat((x - t, h - .4, z - t), (2 * t - w, 0, 0), (0, .4, 0), 'sandrock', inner); k.flat((t - x, h - .4, z - t), (0, 0, 2 * t - d), (0, .4, 0), 'sandrock', inner)
    k.flat((t - x, h - .3, z - t), (w - 2 * t, 0, 0), (0, 0, 2 * t - d), 'plain', 0x3f9fb0)
@prop('fountain')
def fountain(k, w, h, d):
    H = h * .66; basin(k, w, H, d, .4); k.lathe([(.5, H - .3), (.22, H - .1), (.2, H + .45), (1.0, H + .78), (1.02, H + .88), (.16, H + .76), (.13, H + 1.2), (.42, H + 1.4), (.1, H + 1.4), (0, H + 1.75)], 'sandrock', STONE, 0, 0, 0, 10)
    for i in range(8): a = i * PI / 4; k.tube([(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((1.0, H + .86), (1.2, H + .7), (1.28, H - .3))], .025, 'plain', 0xb8e0e8, 3, a=.1)
@prop('well')
def well(k, w, h, d):
    basin(k, w, h, d, .4)
    for s in (-1, 1): k.box(.16, 1.5, .16, 'plank', WOOD, s * (w / 2 - .2), h, 0, b=0)
    k.cyl(.07, w - .3, 'plank', WOOD, -(w - .3) / 2, h + 1.2, 0, seg=6, axis='x', caps=False)
    for s in (0, PI):
        with at(k, 0, h + 1.45, 0, ry=s): L, D = w + .5, d / 2 + .15; q = [(0, 0), (L * .42, 0), (L * .42, .6), (0, .6)]; k.flat((-L / 2, 0, D), (L, 0, 0), (0, .62, -D), 'tiles', 0xd58a62, uv=q); k.flat((-L / 2, .6, 0), (L, 0, 0), (0, -.62, D), 'plank', WOOD)
@prop('shelf')
def shelf(k, w, h, d):
    k.flatbox(w, h, d, 'plank', shade(WOOD, .8), 'xXzZ'); k.flatbox(w + .06, .06, d + .06, 'plank', WOOD, 'xXzZY', y=h - .06)
    for s in (0, PI):
        with at(k, ry=s):
            for i in range(4): k.dot(w / 4 - .08, h - .3, 'oldpaint', 0x8a5a3a, (i - 1.5) * w / 4, .12, d / 2 + .012)
@prop('pot')
def pot(k, w, h, d):
    r = w / 2; k.lathe([(r * .5, 0), (r * .86, h * .24), (r, h * .5), (r * .8, h * .74), (r * .46, h * .88), (r * .58, h), (r * .42, h), (0, h * .86)], 'stucco', PAINT, 0, 0, 0, 10); k.lathe([(r * 1.0, h * .44), (r * 1.02, h * .5), (r * .98, h * .56)], 'plain', 0xf0dcb0, 0, 0, 0, 10)
@prop('planter')
def planter(k, w, h, d):
    """Raised bed with a small tree."""
    k.flatbox(w, h, d, 'sandrock', STONE, 'xXzZ'); t = .35; x, z = w / 2, d / 2
    for s in (0, PI):
        with at(k, ry=s): k.flat((-x, h, z), (w, 0, 0), (0, 0, -t), 'sandrock', STONE); k.flat((x - t, h, z - t), (t, 0, 0), (0, 0, 2 * t - d), 'sandrock', STONE)
    k.flat((t - x, h - .04, z - t), (w - 2 * t, 0, 0), (0, 0, 2 * t - d), 'mudbrick', 0x7a6048); r = k.rng; n = 46
    k.cards(np.stack([r.uniform(-.5, .5, n) * (w - .9), h + r.uniform(.05, .35, n), r.uniform(-.5, .5, n) * (d - .9)], 1), .34, LEAF, 0, .5); k.cards(np.stack([r.uniform(-.5, .5, 18) * (w - 1), h + r.uniform(.3, .5, 18), r.uniform(-.5, .5, 18) * (d - 1)], 1), .16, 0xe0669a, 0, .6)
    k.tube([(0, h - .1, 0), (.1, h + 1.4, .05), (-.05, h + 2.6, 0)], [.13, .1, .07], 'plank', 0x9a8068, 6, a=.95); P = r.normal(0, 1, (46, 3)); P /= np.linalg.norm(P, axis=1)[:, None]; k.cards(P * [1.35, .95, 1.35] * r.uniform(.6, 1, (46, 1)) + [0, h + 3.2, 0], .52, 0x86a04c, 0, .5)
@prop('cypress')
def cypress(k, w, h, d):
    n = 110; r = k.rng; t = r.random(n) ** .8; a = r.uniform(0, 6.3, n); q = h * .115 * np.sin(PI * np.clip(t * .93 + .07, 0, 1)) ** .55 * (1 - .45 * t); k.lathe([(h * .02, 0), (h * .085, h * .22), (h * .08, h * .5), (h * .045, h * .78), (.02, h * .97)], 'plain', 0x3f5a34, 0, 0, 0, 7, a=.95)
    k.cards(np.stack([np.cos(a) * q, h * (.07 + t * .93), np.sin(a) * q], 1), .5, 0x5f7f45, 3, .15, .9)

# ---------- on walls ----------
@prop('balcony')
def balcony(k, w, h, d):
    """Stone slab with an iron railing; y = 0 is its floor."""
    k.box(w, .14, d, 'sandrock', STONE, y=-.14, z=d / 2, b=0, seg=3); x, z = w / 2 - .06, d - .07; c = corners('rail', (0, .33))
    both(k, (-x, .02, z), (2 * x, 0, 0), (0, h - .03, 0), 'facade', uv=corners('rail'))
    for s in (-1, 1): both(k, (s * x, .02, z), (0, 0, -z), (0, h - .03, 0), 'facade', uv=c)
@prop('awning')
def awning(k, w, h, d):
    """Striped cloth; y = 0 is its lower edge."""
    y = .22; e = np.linspace(-w / 2, w / 2, 7)
    for i, (a, b) in enumerate(zip(e, e[1:])):
        c = 0xf1e6cc if i % 2 else PAINT; k.flat((a, y, d), (b - a, 0, 0), (0, h - y, -d), 'plain', c); k.flat((a, h - .02, 0), (b - a, 0, 0), (0, y - h, d), 'plain', shade(c, .8)); both(k, (a, 0, d), (b - a, 0, 0), (0, y, 0), 'plain', c)
@prop('lantern')
def lantern(k, w, h, d):
    k.box(.03, .03, .3, 'plain', IRON, y=.4, z=.15, b=0); k.box(.18, .28, .18, 'glow', 0xffcf87, y=.03, z=.3, b=0); k.box(.24, .04, .24, 'plain', IRON, y=.31, z=.3, b=0); k.box(.22, .03, .22, 'plain', IRON, z=.3, b=0)
@prop('flowerbox')
def flowerbox(k, w, h, d):
    k.box(w, .2, .22, 'plain', 0xa85a3c, y=0, z=.15, b=0, a=.9); r = k.rng
    for n, y, q, c in ((9, .28, .17, LEAF), (6, .36, .1, BLOOM)): k.cards(np.stack([r.uniform(-.45, .45, n) * w, y + r.uniform(0, .1, n), .16 + r.normal(0, .04, n)], 1), q, c, 0, .5)
@prop('cloth')
def cloth(k, w, h, d):
    """Hung over a lane, sagging a little in the middle."""
    e = np.linspace(-.5, .5, 5); f = lambda t: -.35 * (1 - (2 * t) ** 2)
    for a, b in zip(e, e[1:]): k.flat((-w / 2, f(b), b * d), (w, 0, 0), (0, f(a) - f(b), (a - b) * d), 'plain', PAINT); k.flat((-w / 2, f(a) - .02, a * d), (w, 0, 0), (0, f(b) - f(a), (b - a) * d), 'plain', shade(PAINT, .85))


# ---------- valley (shared/maps/rift.js) ----------
# Its things are blue to violet, like the night they stand in.
MOSS, BARK, PALE = 0x6088e8, 0x6c5c70, 0xaca2b8
def lump(k, w, h, d, c=0x948ca6, y=0, seed=1, seg=14, moss=True):
    """A boulder: a rounded block with dents. It nearly fills its box, so that shots stop where it is seen."""
    r = np.random.default_rng(seed); u, v = np.meshgrid(np.linspace(0, 2 * PI, seg + 1), np.linspace(0, PI / 2 + .25, seg // 2), indexing='ij')
    D = np.stack([np.cos(u) * np.sin(v), np.cos(v), np.sin(u) * np.sin(v)], -1); q = (np.abs(D) ** 5).sum(-1) ** -.2; n = np.ones(u.shape)
    for f in (2.3, 4.6): a = r.normal(size=3) * f; n += .05 * (np.sin(D @ a + r.random() * 6) - 1)
    P = D * (q * n)[..., None] * [w / 2, h, d / 2]; N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N *= np.sign((N * D).sum(-1))[..., None]; N[-1] = N[0]; N[:, 0] = [0, 1, 0]; I = np.arange(u.size).reshape(u.shape)
    F = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    P = P.reshape(-1, 3) + [0, y, 0]; N = N.reshape(-1, 3) / np.maximum(np.linalg.norm(N.reshape(-1, 3), axis=1, keepdims=True), 1e-9)
    if np.cross(P[F[40, 1]] - P[F[40, 0]], P[F[40, 2]] - P[F[40, 0]]) @ N[F[40, 0]] < 0: F = F[:, ::-1]
    up = moss & (N[F][:, :, 1].min(1) > .55); k.add('soil', P, N, F[~up], c, .9)
    if up.any(): k.add('grass', P, N, F[up], MOSS, .9)
def gem(k, r, h, c, y=0, x=0, z=0, lean=0, seg=6):
    """A crystal: a six-sided spindle that glows a little."""
    with at(k, x, y, z, rz=lean): k.lathe([(r * .55, 0), (r, h * .3), (r * .8, h * .68), (.01, h)], 'plain', c, 0, 0, 0, seg, a=.12, crease=5)
@prop('tower')
def tower(k, w, h, d):
    """What is left standing of a lane's guard: foot, shaft, head and the stone that glowed on it."""
    k.flatbox(w, .8, d, 'mudwall', PALE, 'xXzZY'); k.flatbox(w - .3, .2, d - .3, 'soil', PALE, 'xXzZY', y=.8); s = 1.9
    k.flatbox(s, 3.2, s, 'mudwall', 0xa4909c, 'xXzZ', y=1)
    for y in (1.7, 3.3): k.flatbox(s + .08, .3, s + .08, 'plain', PAINT, 'xXzZY', y=y)
    k.flatbox(2.5, .8, 2.5, 'soil', PALE, 'xXyzZY', y=4.2)
    for a in range(4):
        with at(k, ry=a * PI / 2): k.box(.34, .5, .34, 'mudwall', PALE, 1.05, 5, 1.05, b=0, seg=3)
    gem(k, .42, 1.6, PAINT, 5)
@prop('nexus')
def nexus(k, w, h, d):
    k.flatbox(w, .7, d, 'mudwall', PALE, 'xXzZY'); k.flatbox(3.8, .7, 3.8, 'soil', PALE, 'xXzZY', y=.7); k.flatbox(3.84, .16, 3.84, 'plain', PAINT, 'xXzZ', y=1.05)
    gem(k, .95, 3.2, PAINT, 1.4)
    for a in range(4):
        with at(k, ry=a * PI / 2 + PI / 4): gem(k, .22, 1.1, shade(PAINT, .85), 1.4, 1.75)
@prop('cairn')
def cairn(k, w, h, d): lump(k, w, 1.3, d, 0x948ca6); lump(k, 2.4, 1.75, 1.8, 0xa098b2, y=1.25, seed=4)
@prop('rock')
def rock(k, w, h, d): lump(k, w, h, d, seed=2)
@prop('boulder')
def boulder(k, w, h, d): lump(k, w, h, d, 0x8a849e, seed=3)
@prop('log')
def log(k, w, h, d):
    r = h / 2; k.cyl(r, w, 'plank', BARK, -w / 2, r, 0, seg=9, axis='x', caps=False)
    for s in (-1, 1): k.cyl(r * .98, .02, 'plank', 0xb09ac0, s * w / 2 - .01, r, 0, seg=9, axis='x', a=.9)
    k.flat((-w * .32, h + .005, r * .5), (w * .5, 0, 0), (0, 0, -r), 'grass', MOSS)
@prop('stump')
def stump(k, w, h, d): r = w / 2; k.lathe([(r, 0), (r * .84, h * .3), (r * .8, h)], 'plank', BARK, 0, 0, 0, 9); k.cyl(r * .8, .01, 'plank', 0xb09ac0, 0, h - .01, 0, seg=9, a=.9)
@prop('oak')
def oak(k, w, h, d):
    k.tube([(0, 0, 0), (.05, 2.4, 0), (-.05, 5.2, .05)], [.5, .36, .22], 'plank', BARK, 7, a=.95); r = k.rng
    for x, y, z in ((1.3, 5, .3), (-1.2, 5.2, -.5), (.1, 5.4, -1.2)): k.tube([(0, 3.7, 0), (x, y, z)], [.16, .07], 'plank', BARK, 5, a=.95)
    n = 60; P = r.normal(0, 1, (n, 3)); P /= np.linalg.norm(P, axis=1)[:, None]; k.cards(P * [2.3, 1.25, 2.3] * r.uniform(.6, 1, (n, 1)) + [0, 5.7, 0], .85, 0x8a7cc4, 0, .5)
@prop('pine')
def pine(k, w, h, d):
    k.cyl(.2, 1.4, 'plain', BARK, seg=5, caps=False, a=.95)
    for y, r, t, c in ((.9, 1.5, 2.3, 0x2e4058), (2.3, 1.15, 1.9, 0x3a4e68), (3.6, .8, 2, 0x485e78)): k.lathe([(r, y), (.02, y + t)], 'plain', c, 0, 0, 0, 7, a=.95, crease=5); k.lathe([(.1, y + .12), (r, y)], 'plain', shade(c, .6), 0, 0, 0, 7, a=.95)
@prop('bush')
def bush(k, w, h, d):
    """Tall grass one can walk into and hide in."""
    r = k.rng; n = 22; X = np.stack([r.uniform(-.5, .5, n) * (w - .5), r.uniform(.3, h - .4, n), r.uniform(-.5, .5, n) * (d - .4)], 1); k.cards(X, .46, 0x2f5068, 0, .4)
    n = 40; X = np.stack([r.uniform(-.5, .5, n) * (w - .4), 0 * r.random(n) + .6, r.uniform(-.5, .5, n) * (d - .3)], 1); k.cards(X[:30], .6, 0x3f6a7c, 1, .12); k.cards(X[30:], .6, 0x64589c, 1, .12)
@prop('crystal')
def crystal(k, w, h, d):
    lump(k, w, .4, d, 0x7a70a4, moss=False, seg=10); gem(k, .42, h, PAINT)
    for i, (x, z) in enumerate(((.45, .2), (-.4, .35), (-.2, -.5), (.35, -.42))): gem(k, .24, .95 + .12 * i, shade(PAINT, .8), 0, x, z, -.25 * (1 if x > 0 else -1))
MARBLE = 0xd6cede
def drum(k, r, h, y=0, r1=None, jag=0, seed=1, c=MARBLE, n=14):
    """A piece of a fluted shaft. jag: how far its broken upper end goes up and down."""
    r1 = r1 or r; a = np.arange(2 * n) * PI / n; f = np.where(np.arange(2 * n) % 2, .9, 1.); g = np.random.default_rng(seed)
    top = y + h - jag * np.clip(.5 + .5 * np.sin(a + g.random() * 6) + g.uniform(-.25, .25, 2 * n), 0, 1)
    A = np.stack([np.cos(a) * r * f, 0 * a + y, np.sin(a) * r * f], 1); B = np.stack([np.cos(a) * r1 * f, top, np.sin(a) * r1 * f], 1)
    A2, B2 = np.roll(A, -1, 0), np.roll(B, -1, 0); V = np.stack([A, B, B2, A2], 1); m = V.mean(1); N = np.cross(B - A, A2 - A); N *= np.sign((N * (m * [1, 0, 1])).sum(1))[:, None]; N /= np.linalg.norm(N, axis=1)[:, None]
    I = np.arange(len(a))[:, None] * 4; k.add('soil', V.reshape(-1, 3), np.repeat(N, 4, 0), np.concatenate([I + [0, 1, 2], I + [0, 2, 3]]), c, .9)
    for P, up, d in ((B, 1, -.3 * jag), (A, -1, 0)):
        V = np.concatenate([P, [P.mean(0) + [0, d, 0]]]); i = np.arange(len(a)); j = (i + 1) % len(a); F = np.stack([i, j, 0 * i + len(a)], 1); k.add('soil', V, [[0, up, 0]] * len(V), F[:, ::-1] if up > 0 else F, shade(c, .92), .9)
def foot(k): k.lathe([(.95, 0), (.95, .2), (.84, .24), (.9, .34), (.76, .45)], 'soil', MARBLE, 0, 0, 0, 20, a=.9, crease=20)
def head(k, y): k.lathe([(.68, 0), (.74, .08), (.7, .12), (.92, .3), (.95, .32), (.95, .5), (.01, .5)], 'soil', MARBLE, 0, y, 0, 20, a=.9, crease=20)
def rubble(k, spots, seed=5):
    for i, (x, z, s) in enumerate(spots):
        with at(k, x, 0, z, ry=i * 1.9): lump(k, s, s * .5, s * .8, MARBLE, seed=seed + i, seg=8, moss=False)
@prop('column')
def column(k, w, h, d): foot(k); drum(k, .74, 2.1, .45, .71, seed=2); drum(k, .71, 2.16, 2.55, .66, seed=3, c=shade(MARBLE, .95)); head(k, 4.7)
@prop('column_stub')
def column_stub(k, w, h, d): foot(k); drum(k, .74, 1.95, .45, .71, jag=.75, seed=8); rubble(k, ((1.15, .3, .5), (-.6, 1.2, .38), (-1.05, -.7, .3)))
@prop('column_fallen')
def column_fallen(k, w, h, d):
    """It broke into three pieces when it fell; the head is still on the last."""
    for x, l, r, dy, t, s in ((3, 2.3, .75, 0, .05, 1), (.62, 1.75, .74, -.02, -.07, 2), (-1.2, 1.3, .72, -.03, .04, 3)):
        with at(k, x, .74 + dy, 0, ry=t, rz=PI / 2): drum(k, r, l, 0, r - .02, jag=.28, seed=s, c=shade(MARBLE, 1 - .03 * s))
    with at(k, -2.45, .75, 0, ry=.04, rz=PI / 2): k.lathe([(.01, 0), (.66, 0), (.7, .12), (.74, .3), (.75, .5), (.01, .5)], 'soil', MARBLE, 0, 0, 0, 20, a=.9, crease=20)
    rubble(k, ((.75, .85, .4), (-1.3, -.85, .45), (2.2, -.8, .3)), 9)
BONE = 0xc6c0d4
@prop('skull')
def skull(k, w, h, d):
    k.box(1.4, 1.05, 1.5, 'plain', BONE, .6, .35, 0, b=.28, seg=9, a=.8); k.box(1.35, .5, 1, 'plain', BONE, -.65, .35, 0, b=.16, seg=9, a=.8); k.box(1.5, .24, .9, 'plain', shade(BONE, .85), -.5, 0, 0, b=.08, seg=9, a=.8)
    for s in (-1, 1):
        k.box(.34, .3, .08, 'plain', 0x1c1830, .22, .85, s * .72, b=0, a=.9); k.tube([(1, 1.2, s * .5), (1.5, 1.6, s * .75), (2.1, 1.7, s * .8)], [.15, .1, .02], 'plain', shade(BONE, .8), 6, a=.8)
        for i in range(5): k.lathe([(.05, 0), (.005, -.2)], 'plain', 0xfffaea, -1.2 + i * .24, .4, s * .42, 4)
@prop('ribs')
def ribs(k, w, h, d):
    k.tube([(-w / 2, 2.1, 0), (0, 2.18, 0), (w / 2, 2.1, 0)], [.1, .15, .1], 'plain', BONE, 6, a=.8)
    for i in range(5):
        x = -2.2 + i * 1.1; k.box(.16, .24, .16, 'plain', BONE, x, 2.1, 0, b=0, seg=3, a=.8)
        for s in (-1, 1): k.tube([(x, 2.1, 0), (x, 1.98, s * .6), (x, 1.5, s * 1.08), (x, .8, s * 1.2), (x, 0, s * 1.1)], [.1, .1, .09, .08, .06], 'plain', BONE, 5, a=.8)


SCALE = 1024
def octa(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); s = np.where(n >= 0, 1, -1); return np.round(np.where(n[:, 1:2] < 0, (1 - np.abs(n[:, [2, 0]])) * s[:, [0, 2]], n[:, [0, 2]]) * 127).astype(np.int8)
def main():
    sizes = json.load(open(f'{ROOT}/shared/props.json', encoding='utf-8')); blob = bytearray(); head = {}
    assert set(sizes) == set(MAKE), set(sizes) ^ set(MAKE)
    for n, o in sizes.items():
        k = PropKit(); k.rng = np.random.default_rng(4); MAKE[n](k, *o['size']); groups = []
        for m, ps in k.parts.items():
            at_ = np.cumsum([0] + [len(p[0]) for p in ps]); P, N, U, C = (np.concatenate([p[i] for p in ps]) for i in range(4)); F = np.concatenate([p[4] + a for p, a in zip(ps, at_)])
            paint = (C[:, 1] == 0) & (C[:, 0] == C[:, 2]) & (C[:, 0] > 0); C[paint, 1] = C[paint, 0]
            # Little light reaches the foot of a thing and its underside.
            y = np.clip(P[:, 1] / .8, 0, 1); shade_ = np.ones(len(P)) if not o['solid'] else np.where(N[:, 1] > .7, 1, .55 + .45 * y * (2 - y)); shade_ = np.where(N[:, 1] < -.5, .5, shade_)
            U = U - np.floor(U.mean(0)) if m != 'facade' else U
            for a in (np.round(P * SCALE).astype('<i2'), octa(N), np.round(U * 512).astype('<i2'), np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), np.stack([np.round(shade_ * 255), paint * 255], 1).astype(np.uint8), F.astype('<u2')): blob.extend(a.tobytes())
            groups.append(dict(m=m, v=len(P), i=int(F.size)))
        head[n] = groups; print(f"{n:10} {sum(g['i'] for g in groups) // 3:5} triangles", [g['m'] for g in groups])
    z = base64.b64encode(gzip.compress(bytes(blob), 9, mtime=0)).decode(); path = f'{ROOT}/public/props.json'
    open(path, 'w', encoding='utf-8', newline='\n').write('[\n' + json.dumps(dict(scale=SCALE, props=head), separators=(',', ':')) + ',\n"' + z + '"\n]\n'); print(os.path.getsize(path) // 1024, 'KB')
if __name__ == '__main__': main()
