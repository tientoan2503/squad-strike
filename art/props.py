"""Objects that stand on their own and can be put into any map: crates, carts, balconies and so on.

  python art/props.py        (plain Python with numpy; Blender is not needed)

Writes public/props.json, and shared/shapes.json: the outside of what stops shots, for shared/shapes.js. Sizes come from shared/props.json; each model stands on y = 0, centred on x and z, and fills that size.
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
    """Flat rectangles are ordinary parts here. Shots fly through what is drawn while `soft` is set, and through leaves."""
    soft = False
    def add(self, mat, *a, **o):
        n = len(self.parts.get(mat, ())); super().add(mat, *a, **o)
        if len(self.parts.get(mat, ())) > n and not self.soft and mat != 'leaf': self.hard = getattr(self, 'hard', []) + [self.parts[mat][-1]]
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
    k.soft = True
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
# Green forest in a violet night.
MOSS, BARK, PALE = 0x7cb868, 0x6c5c70, 0xaca2b8
def lump(k, w, h, d, c=0x948ca6, y=0, seed=1, seg=14, moss=True):
    """A boulder: a rounded block with dents. It nearly fills its box, so that shots stop where it is seen."""
    r = np.random.default_rng(seed); u, v = np.meshgrid(np.linspace(0, 2 * PI, seg + 1), np.linspace(0, PI / 2 + .25, seg // 2), indexing='ij')
    D = np.stack([np.cos(u) * np.sin(v), np.cos(v), np.sin(u) * np.sin(v)], -1); q = (np.abs(D) ** 5).sum(-1) ** -.2; n = np.ones(u.shape)
    for f in (2.3, 4.6): a = r.normal(size=3) * f; n += .05 * (np.sin(D @ a + r.random() * 6) - 1)
    P = D * (q * n)[..., None] * [w / 2, h, d / 2]; N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N *= np.sign((N * D).sum(-1))[..., None]; N[-1] = N[0]; N[:, 0] = [0, 1, 0]; I = np.arange(u.size).reshape(u.shape)
    F = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    P[..., 1] = np.maximum(P[..., 1], -.2)  # no deeper into the ground, or it hangs out below a bridge
    P = P.reshape(-1, 3) + [0, y, 0]; N = N.reshape(-1, 3) / np.maximum(np.linalg.norm(N.reshape(-1, 3), axis=1, keepdims=True), 1e-9)
    if np.cross(P[F[40, 1]] - P[F[40, 0]], P[F[40, 2]] - P[F[40, 0]]) @ N[F[40, 0]] < 0: F = F[:, ::-1]
    up = moss & (N[F][:, :, 1].min(1) > .55); k.add('soil', P, N, F[~up], c, .9)
    if up.any(): k.add('grass', P, N, F[up], MOSS, .9)
def gem(k, r, h, c, y=0, x=0, z=0, lean=0, seg=6):
    """A crystal: a six-sided spindle that glows a little."""
    with at(k, x, y, z, rz=lean): k.lathe([(r * .55, 0), (r, h * .3), (r * .8, h * .68), (.01, h)], 'plain', c, 0, 0, 0, seg, a=.12, crease=5)
def claws(k, n, pts, r, mat, c, turn=0.):
    """Bent prongs all around, as they hold the stones of towers."""
    for i in range(n):
        with at(k, ry=turn + i * 2 * PI / n): k.tube([(x, y, 0) for x, y in pts], r, mat, c, 5, a=.9)
@prop('tower')
def tower(k, w, h, d):
    """Guard of a lane: a broad foot, a slender shaft with bands and banners of its team, and a crown of prongs around a glowing stone."""
    k.lathe([(1.4, 0), (1.4, .45), (1.22, .6), (1.16, .95), (.95, 1.15)], 'soil', PALE, 0, 0, 0, 8, a=.9, crease=10); k.lathe([(.95, 1.15), (.72, 2.2), (.7, 3.5), (.88, 4.05)], 'mudwall', 0xb8a8b4, 0, 0, 0, 8, a=.9, crease=10)
    k.lathe([(.88, 4.05), (1.2, 4.35), (1.28, 4.75), (1.05, 4.95), (.01, 4.95)], 'soil', PALE, 0, 0, 0, 8, a=.9, crease=10)
    for y, r in ((1.2, .98), (3.3, .75), (4.45, 1.27)): k.lathe([(r, y), (r + .05, y + .05), (r + .05, y + .2), (r, y + .25)], 'plain', PAINT, 0, 0, 0, 8, a=.3, crease=10)
    for i in range(4):
        with at(k, ry=i * PI / 2 + PI / 8): both(k, (-.26, 1.75, .83), (.52, 0, 0), (0, 1.5, -.06), 'plain', shade(PAINT, .8)); k.add('plain', [(-.26, 1.75, .83), (.26, 1.75, .83), (0, 1.4, .85)], [[0, 0, 1]] * 3, [[0, 2, 1]], shade(PAINT, .8))
    claws(k, 4, ((1.02, 4.7), (1.32, 5.3), (1.2, 6.0), (.72, 6.55)), [.2, .17, .12, .03], 'soil', PALE); gem(k, .5, 1.9, PAINT, 5)
@prop('inhibitor')
def inhibitor(k, w, h, d):
    """The stone of a lane inside its base, afloat over a round step."""
    k.lathe([(1.3, 0), (1.3, .3), (1.1, .36), (1.1, .55), (.01, .55)], 'soil', PALE, 0, 0, 0, 16, a=.9, crease=10); k.lathe([(.82, .56), (.82, .6), (.6, .6), (.6, .56)], 'plain', PAINT, 0, 0, 0, 16, a=.3, crease=10)
    claws(k, 3, ((.95, .4), (1.2, 1.0), (1.05, 1.7), (.7, 2.0)), [.16, .14, .1, .03], 'soil', PALE); gem(k, .46, 1.7, PAINT, .75)
@prop('nexus')
def nexus(k, w, h, d):
    k.flatbox(w, .7, d, 'mudwall', PALE, 'xXzZY'); k.flatbox(3.8, .7, 3.8, 'soil', PALE, 'xXzZY', y=.7); k.flatbox(3.84, .16, 3.84, 'plain', PAINT, 'xXzZ', y=1.05)
    gem(k, .95, 3.2, PAINT, 1.4)
    for a in range(4):
        with at(k, ry=a * PI / 2 + PI / 4): gem(k, .22, 1.1, shade(PAINT, .85), 1.4, 1.75)
    claws(k, 4, ((1.7, 1.3), (2.05, 2.4), (1.75, 3.5), (1.1, 4.1)), [.26, .22, .16, .04], 'soil', PALE)
def eyes(k, x, y, z, r, c):
    for s in (-1, 1): k.blob(r, r, r, 'glow', c, x, y, s * z, rough=0, seg=6)
@prop('baron')
def baron(k, w, h, d):
    """A great worm that has come up out of the river; it looks along +x."""
    with at(k, .55):
        B, L, C = 0x8a6cd0, 0xb08ce8, 0xd0c0f0
        k.tube([(-1.1, -.3, 0), (-1.25, .8, 0), (-1.2, 1.9, 0), (-.75, 2.9, 0), (.05, 3.4, 0), (.95, 3.2, 0)], [1.15, 1.0, .9, .85, .82, .66], 'soil', B, 10, a=.8)
        for y, x, r in ((.3, -.42, .72), (.95, -.5, .62), (1.6, -.48, .56), (2.2, -.25, .5)): k.blob(r * .5, .26, r, 'plain', C, x, y, 0, rough=0, seg=8)
        k.tube([(.3, -.4, -.75), (.25, .5, -.35), (.25, .5, .35), (.3, -.4, .75)], [.3, .36, .36, .3], 'soil', B, 8, a=.8)
        k.blob(.3, .52, .5, 'plain', 0x2a1238, 1.42, 3.12, 0, rough=0, seg=8)
        for i in range(4):  # four jaws around the mouth
            a = i * PI / 2 + PI / 4; y, z = math.sin(a), math.cos(a); k.tube([(.85, 3.2 + y * .45, z * .45), (1.5, 3.2 + y * .85, z * .85), (2.1, 3.15 + y * .5, z * .5)], [.3, .2, .02], 'soil', L, 6, a=.8)
        for i in range(8): a = i * PI / 4; k.tube([(1.4, 3.15 + .44 * math.sin(a), .44 * math.cos(a)), (1.75, 3.15 + .26 * math.sin(a), .26 * math.cos(a))], [.07, .01], 'plain', 0xf4ecff, 4, a=.6)
        for x, y, r in ((-2.1, 1.0, .5), (-2.0, 2.0, .55), (-1.45, 3.0, .6), (-.6, 3.9, .55), (.2, 4.1, .4)):
            n = np.array([x + .5, y - 2.0]); n /= np.linalg.norm(n)
            for s in (-.35, .35): k.tube([(x, y - .15, s), (x + n[0] * r, y + n[1] * r, s * 1.7)], [.16, .01], 'plain', C, 5, a=.6)
        eyes(k, .95, 3.62, .5, .13, 0xe06cff); eyes(k, .6, 3.8, .62, .1, 0xe06cff)
@prop('drake')
def drake(k, w, h, d):
    """A dragon at rest, one wing half open; it looks along +x."""
    B, D, C = 0xe06a3c, 0xb04a30, 0xf4c080
    k.tube([(-2.6, .15, .9), (-2.1, .25, .3), (-1.4, .5, 0), (-.5, .95, 0), (.4, 1.2, 0), (1.0, 1.75, 0), (1.25, 2.4, 0), (1.6, 2.8, 0)], [.04, .16, .4, .72, .7, .42, .3, .3], 'soil', B, 9, a=.8)
    k.blob(.6, .5, .5, 'plain', C, .55, .95, 0, rough=0, seg=8); k.box(.62, .3, .5, 'soil', B, 1.85, 2.7, 0, b=.1, a=.8); k.box(.5, .2, .34, 'soil', B, 2.3, 2.66, 0, b=.07, a=.8); k.box(.75, .1, .32, 'plain', D, 2.05, 2.52, 0, b=.03, a=.8)
    for s in (-1, 1):
        k.tube([(1.65, 2.95, s * .16), (1.25, 3.25, s * .3), (.95, 3.3, s * .34)], [.1, .07, .01], 'plain', C, 5, a=.6)
        k.tube([(.7, 1.1, s * .45), (.95, .6, s * .75), (1.0, .08, s * .7), (1.3, .06, s * .7)], [.26, .2, .14, .05], 'soil', B, 6, a=.8); k.tube([(-.7, .9, s * .4), (-.5, .55, s * .95), (-.95, .1, s * .9), (-.5, .06, s * .95)], [.38, .3, .15, .05], 'soil', B, 6, a=.8)
        A, T, tips = (.35, 1.7, s * .4), (-.2, 3.1, s * 1.15), ((-1.5, 2.9, s * 1.5), (-1.75, 1.9, s * 1.4), (-1.3, 1.05, s * .9))
        k.tube([A, T], [.13, .07], 'soil', B, 5, a=.8)
        for t in tips: k.tube([T, t], [.06, .015], 'soil', B, 4, a=.8)
        ring = [T, *tips, (-.4, 1.35, s * .5), A]
        for p, q in zip(ring[1:], ring[2:]):
            V = np.array([T, p, q], float); n = np.cross(V[1] - V[0], V[2] - V[0]); n /= np.linalg.norm(n); k.add('plain', V, [n] * 3, [[0, 1, 2]], D, .8); k.add('plain', V, [-n] * 3, [[0, 2, 1]], D, .8)
    for x, y in ((-1.4, .88), (-.95, 1.3), (-.45, 1.64), (.1, 1.85), (.6, 1.95), (.9, 2.25), (1.05, 2.65)): k.tube([(x, y - .06, 0), (x - .16, y + .3, 0)], [.1, .01], 'plain', C, 4, a=.6)
    eyes(k, 1.98, 2.86, .24, .07, 0xffb040)
@prop('golem')
def golem(k, w, h, d):
    """Keeper of a camp in the forest: piled rocks with runes, and crystals in the colour of its gift on its back; it looks along +x."""
    G = 0x8a90a4
    for x, y, z, a, b, c, s in ((0, .75, 0, 1.15, 1.15, 1.3, 3), (.05, 0, .45, .62, .9, .55, 5), (.05, 0, -.45, .62, .9, .55, 6), (.2, .1, .78, .6, 1.6, .5, 7), (.2, .1, -.78, .6, 1.6, .5, 8), (.45, 1.6, 0, .62, .55, .62, 9)):
        with at(k, x, 0, z): lump(k, a, b, c, G, y=y, seed=s, seg=10, moss=y > 1)
    for y, z in ((1.25, .3), (1.25, -.3), (1.6, 0)): k.box(.03, .2, .1, 'glow', PAINT, .6, y, z, b=0)
    eyes(k, .76, 1.88, .15, .065, PAINT)
    for x, z, r, t, l in ((-.35, 0, .24, 1.1, .35), (-.3, .42, .17, .8, .2), (-.3, -.42, .17, .8, .5)): gem(k, r, t, PAINT, 1.55, x, z, l)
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
    for y, r, t, c in ((.9, 1.5, 2.3, 0x24523f), (2.3, 1.15, 1.9, 0x2f6a4a), (3.6, .8, 2, 0x3f8258)): k.lathe([(r, y), (.02, y + t)], 'plain', c, 0, 0, 0, 7, a=.95, crease=5); k.lathe([(.1, y + .12), (r, y)], 'plain', shade(c, .6), 0, 0, 0, 7, a=.95)
@prop('bush')
def bush(k, w, h, d):
    """Tall grass one can walk into and hide in."""
    r = k.rng; n = 22; X = np.stack([r.uniform(-.5, .5, n) * (w - .5), r.uniform(.3, h - .4, n), r.uniform(-.5, .5, n) * (d - .4)], 1); k.cards(X, .46, 0x2c6444, 0, .4)
    n = 40; X = np.stack([r.uniform(-.5, .5, n) * (w - .4), 0 * r.random(n) + .6, r.uniform(-.5, .5, n) * (d - .3)], 1); k.cards(X[:30], .6, 0x3f8a58, 1, .12); k.cards(X[30:], .6, 0x6a62a8, 1, .12)
@prop('canopy')
def canopy(k, w, h, d):
    """Undergrowth for the rim of a rock."""
    r = k.rng; n = 13; a = r.uniform(0, 6.3, n); q = np.sqrt(r.random(n)); k.cards(np.stack([np.cos(a) * q * (w / 2 - .5), r.uniform(.3, h - .6, n) * (1.1 - .5 * q), np.sin(a) * q * (d / 2 - .5)], 1), .72, PAINT, 0, .5)
@prop('ivy')
def ivy(k, w, h, d):
    """Hangs down a wall, thinner towards its lower end."""
    r = k.rng; n = 17; t = r.random(n) ** 1.4; k.cards(np.stack([r.uniform(-.5, .5, n) * w * (1.05 - .75 * t), h - .2 - t * (h - .4), r.uniform(.04, .16, n)], 1), .36, PAINT, 0, .3)
@prop('fern')
def fern(k, w, h, d): r = k.rng; n = 5; k.cards(np.stack([r.uniform(-.3, .3, n), r.uniform(.15, .28, n), r.uniform(-.3, .3, n)], 1), .32, PAINT, 2, .3)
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
def arc(k, a0, a1, r0, r1, y0, y1, c, jag=0, n=3):
    """A piece of a round wall. jag: how far its top is broken away."""
    t = np.radians(np.linspace(a0, a1, n + 1)); r = k.rng; hi = y1 - (r.random(n + 1) * jag); lo = np.full(n + 1, y0); U = np.stack([np.cos(t), 0 * t, np.sin(t)], 1); up = np.array([0, 1., 0]); R = REP['ashlar']
    def sheet(P, Q, N, u, v0, v1, shade_=1):
        m = len(P); F = [[i, i + 1, m + i] for i in range(m - 1)] + [[i + 1, m + i + 1, m + i] for i in range(m - 1)]; V = np.concatenate([P, Q]); N = np.concatenate([N, N]); a, b, d = V[F[0]]
        if np.dot(np.cross(b - a, d - a), N[0]) < 0: F = [f[::-1] for f in F]
        k.add('ashlar', V, N, F, shade(c, shade_), .9, np.concatenate([np.stack([u, v0], 1), np.stack([u, v1], 1)]) * R)
    s = t * r1; y = lambda v: v[:, None] * up
    sheet(U * r0 + y(lo), U * r0 + y(hi), -U, s, lo, hi); sheet(U * r1 + y(lo), U * r1 + y(hi), U, s, lo, hi)
    sheet(U * r0 + y(hi), U * r1 + y(hi), np.tile(up, (n + 1, 1)), s, 0 * s + r0, 0 * s + r1, 1.08)
    if y0 > 0: sheet(U * r0 + y(lo), U * r1 + y(lo), np.tile(-up, (n + 1, 1)), s, 0 * s + r0, 0 * s + r1, .8)
    for i, g in ((0, 1), (n, -1)):
        q = np.array([U[i] * r0, U[i] * r1]); w = np.array([np.sin(t[i]), 0, -np.cos(t[i])]) * g; sheet(q + lo[i] * up, q + hi[i] * up, np.array([w, w]), np.array([r0, r1]), np.full(2, lo[i]), np.full(2, hi[i]))
@prop('den_ring')
def den_ring(k, w, h, d):
    """An old round wall about the pit of a den, fallen here and there, and broken steps inside (its pieces are in shared/props.json, as people climb on them)."""
    for i, (a0, a1, r0, r1, y0, y1) in enumerate(json.load(open(f'{ROOT}/shared/props.json', encoding='utf-8'))['den_ring']['ring']):
        # Drawn a little above the ground it lies against, so that the two do not flicker; feet stay level.
        arc(k, a0, a1, r0, r1, y0, y1 + (.05 if y1 == 3.605 else 0), shade(0x8f9cd0, .92 + .12 * (i * 7 % 5) / 4), .22 if y0 > 3 and y1 > 4.7 and y0 < 5 else .05 if r0 < 5 else 0)
@prop('column')
def column(k, w, h, d): foot(k); drum(k, .74, 2.1, .45, .71, seed=2); drum(k, .71, 2.16, 2.55, .66, seed=3, c=shade(MARBLE, .95)); head(k, 4.7)
@prop('column_stub')
def column_stub(k, w, h, d): foot(k); drum(k, .74, 1.95, .45, .71, jag=.75, seed=8); rubble(k, ((1.15, .3, .5), (-.6, 1.2, .38), (-1.05, -.7, .3)))
@prop('column_fallen')
def column_fallen(k, w, h, d):
    """It broke into three pieces when it fell; the head is still on the last. Each piece starts inside the broken end of the one before, so that nobody looks through between them."""
    for x, l, r, dy, t, s in ((3, 2.3, .75, 0, .05, 1), (1.05, 2, .74, -.02, -.07, 2), (-.6, 2.1, .72, -.03, .04, 3)):
        with at(k, x, .74 + dy, 0, ry=t, rz=PI / 2): drum(k, r, l, 0, r - .02, jag=.28, seed=s, c=shade(MARBLE, 1 - .03 * s))
    with at(k, -2.5, .75, 0, ry=.04, rz=PI / 2): k.lathe([(.01, 0), (.66, 0), (.7, .12), (.74, .3), (.75, .5), (.01, .5)], 'soil', MARBLE, 0, 0, 0, 20, a=.9, crease=20)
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
def outside(k):
    """The corners and triangles that stop shots, each corner once."""
    at_ = np.cumsum([0] + [len(p[0]) for p in k.hard]); P = np.round(np.concatenate([p[0] for p in k.hard]) * SCALE).astype('<i2'); F = np.concatenate([p[4] + a for p, a in zip(k.hard, at_)])
    W, step = swaying(np.concatenate([p[5] if len(p) > 5 else np.zeros((len(p[0]), 12)) for p in k.hard]))
    V, ix = np.unique(np.concatenate([P, W], 1), axis=0, return_inverse=True); F = ix.reshape(-1)[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
    used, ix = np.unique(F, return_inverse=True); V = V[used]; F = ix.reshape(-1, 3)
    b = lambda a: base64.b64encode(a.tobytes()).decode()
    return dict(v=b(V[:, :3].astype('<i2')), t=b(F.astype('<u2')), **(dict(w=b(V[:, 3:].astype(np.int8)), k=step) if step else {}))
def swaying(W):
    """Metres in steps small enough for one byte each."""
    most = np.abs(W).max(); step = float(f'{most / 127:.6f}') + 1e-6 if most else 0; return np.round(W / (step or 1)).astype(int), round(step, 7)
def octa(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); s = np.where(n >= 0, 1, -1); return np.round(np.where(n[:, 1:2] < 0, (1 - np.abs(n[:, [2, 0]])) * s[:, [0, 2]], n[:, [0, 2]]) * 127).astype(np.int8)
def main():
    sizes = json.load(open(f'{ROOT}/shared/props.json', encoding='utf-8')); blob = bytearray(); head = {}; shapes = {}
    assert set(sizes) == set(MAKE), set(sizes) ^ set(MAKE)
    for n, o in sizes.items():
        k = PropKit(); k.rng = np.random.default_rng(4); MAKE[n](k, *o['size']); groups = []
        for m, ps in k.parts.items():
            at_ = np.cumsum([0] + [len(p[0]) for p in ps]); P, N, U, C = (np.concatenate([p[i] for p in ps]) for i in range(4)); F = np.concatenate([p[4] + a for p, a in zip(ps, at_)])
            paint = (C[:, 1] == 0) & (C[:, 0] == C[:, 2]) & (C[:, 0] > 0); C[paint, 1] = C[paint, 0]
            # Little light reaches the foot of a thing and its underside.
            y = np.clip(P[:, 1] / .8, 0, 1); shade_ = np.ones(len(P)) if not o['solid'] else np.where(N[:, 1] > .7, 1, .55 + .45 * y * (2 - y)); shade_ = np.where(N[:, 1] < -.5, .5, shade_)
            U = U * 16 if m == 'statue' else U - np.floor(U.mean(0)) if m != 'facade' else U
            for a in (np.round(P * SCALE).astype('<i2'), octa(N), np.round(U * 512).astype('<i2'), np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), np.stack([np.round(shade_ * 255), paint * 255], 1).astype(np.uint8), F.astype('<u2')): blob.extend(a.tobytes())
            groups.append(dict(m=m, v=len(P), i=int(F.size)))
            if m == 'statue': W, step = swaying(k.sway); blob.extend(W.astype(np.int8).tobytes()); groups[-1]['k'] = step
        head[n] = groups
        if o['solid'] or 'parts' in o: shapes[n] = outside(k)
        print(f"{n:10} {sum(g['i'] for g in groups) // 3:5} triangles", [g['m'] for g in groups])
    z = base64.b64encode(gzip.compress(bytes(blob), 9, mtime=0)).decode(); path = f'{ROOT}/public/props.json'
    open(path, 'w', encoding='utf-8', newline='\n').write('[\n' + json.dumps(dict(scale=SCALE, props=head), separators=(',', ':')) + ',\n"' + z + '"\n]\n'); print(os.path.getsize(path) // 1024, 'KB')
    path = f'{ROOT}/shared/shapes.json'; open(path, 'w', encoding='utf-8', newline='\n').write('{"scale":%d,"shapes":{\n' % SCALE + ',\n'.join(f'"{n}":' + json.dumps(s, separators=(',', ':')) for n, s in shapes.items()) + '\n}}\n'); print(os.path.getsize(path) // 1024, 'KB of shapes')
if __name__ == '__main__': main()
