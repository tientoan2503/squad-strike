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
