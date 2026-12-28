"""Towns built from plain blocks: every wall, floor, slope and crate is a flat rectangle, and its details are printed on it.

Same plan, same boxes and same places for windows and doors as art/town.py, but the pictures come from art/atlas.py.
Rectangles get their own patch of the lightmap; pictures laid over a wall share the wall's patch.
"""
import math
import numpy as np
import cover, landmarks, town
from atlas import AT, CELLS, H, ROWS, SIDE, W, cell
from kit import Kit, at, move, rgb, shade
from registry import BOX, DECOR

PI = math.pi
STONE, WOOD, IRON = 0xf4e6cc, 0x9a6a46, 0x3a3634
FULL = dict(facade=DECOR['facade'])
def box(n):
    def f(fn): BOX[n] = fn; return fn
    return f
def decor(n):
    def f(fn): DECOR[n] = fn; return fn
    return f

# ---------- pictures ----------
def corners(n, u=(0, 1), v=(0, 1)):
    a, b, c, d = cell(n); x = lambda t: a + (c - a) * t; y = lambda t: b + (d - b) * t
    return [(x(u[0]), y(v[0])), (x(u[1]), y(v[0])), (x(u[1]), y(v[1])), (x(u[0]), y(v[1]))]
def strip(n, a, b, v=(0, 1)):
    """Part of a row that runs from a to b metres."""
    _, lo, _, hi = cell(n); y = lambda t: lo + (hi - lo) * t
    return [(a / SIDE, y(v[0])), (b / SIDE, y(v[0])), (b / SIDE, y(v[1])), (a / SIDE, y(v[1]))]
def sticker(k, wall, n, x=0, y=0, z=.02, c=0xffffff):
    """A picture from the atlas on a wall, at the place its model would have."""
    x0, y0, x1, y1 = CELLS[n]; k.flat((x0 + x, y0 + y, z), (x1 - x0, 0, 0), (0, y1 - y0, 0), 'facade', c, uv=corners(n), on=wall)
def picbox(k, w, h, d, n, c=0xffffff, y=0, top=None, sides='xXzZ', res=1.0):
    """A block with the same picture on every side."""
    x, z = w / 2, d / 2; uv = corners(n)
    for f, o, u in (('X', (x, y, z), (0, 0, -d)), ('x', (-x, y, -z), (0, 0, d)), ('Z', (-x, y, z), (w, 0, 0)), ('z', (x, y, -z), (-w, 0, 0))):
        if f in sides: k.flat(o, u, (0, h, 0), 'facade', c, res, uv)
    if top: k.flat((-x, y + h, z), (w, 0, 0), (0, 0, -d), 'facade', c, res, corners(top))

# ---------- house fronts ----------
class Ghost(Kit):
    """Runs the detailed model only to learn what goes where. It throws the same dice, so nothing moves."""
    def add(s, mat, V, N, F, c=0xffffff, a=.6, uv=None):
        if len(np.asarray(F).reshape(-1)) and uv is None: s.rng.random(2)
def spots(k, o):
    """Windows, doors, awnings and bare patches of a front: (kind, frame, arguments)."""
    g = Ghost(); g.rng = k.rng; found = []; keep = {n: getattr(town, n) for n in ('gate', 'awning', 'patch')}; wins = dict(town.WINDOW)
    def note(n, fn):
        def f(q, *a, **b): found.append((n, q.m.copy(), a, b)); return fn(q, *a, **b)
        return f
    for n, fn in keep.items(): setattr(town, n, note(n, fn))
    for n, fn in wins.items(): town.WINDOW[n] = note(n, fn)
    try: FULL['facade'](g, o)
    finally:
        for n, fn in keep.items(): setattr(town, n, fn)
        town.WINDOW.update(wins)
    return found

@decor('facade')
def facade(k, o):
    s, w, (fl, fr), top = o['s'], o['w'], o['floor'], o['top']; lo = min(fl, fr); tint = rgb(o['c']); trim = o.get('trim')
    c = tint if s.get('painted') else shade(s.get('tint', 0xffffff), .86 + .14 * min(1, sum(tint) / 2.6))
    # Around an outer corner each layer runs on by its own thickness, so that the two sides meet.
    past = [q == 'out' for q in o['ends']]; run = lambda z: (-w / 2 - z * past[0], w + z * (past[0] + past[1]))
    x, d = run(.012); wall = k.flat((x, lo, .012), (d, 0, 0), (0, top - lo, 0), s['wall'], c); found = spots(k, o)
    def band(y, h, mat, col=0xffffff, uv=None, z=.022): x, d = run(z); t = (fr - fl) / w; k.flat((x, fl + y + t * (x + w / 2), z), (d, t * d, 0), (0, h, 0), mat, col, uv=uv, on=wall)
    if not o.get('over'):
        y = 0
        if s.get('foot'): y = s.get('high', .42); band(0, y, s['foot'], s.get('footc', 0xffffff)); band(y, .11, 'facade', uv=strip('ledge', 0, w)); y += .11
        if trim is not None and s.get('dado'): t = s.get('tall', .85); band(y, t, s['dado'] if s['dado'] != 'tile' else 'zellige', s.get('wash', trim)); band(y + t, .09, 'facade', uv=strip('ledge', 0, w))
    if o.get('inside'): return
    # Top of the wall: beams in the picture, and a real slab of roof hanging over the street.
    x, d = run(.022); k.flat((x, top - .5, .022), (d, 0, 0), (0, .5, 0), 'facade', uv=strip('eaves', 0, w), on=wall)
    e, t = .62, .1; l, r = (e if q == 'out' else 0 for q in o['ends']); a, b = -w / 2 - l, w / 2 + r; L = b - a; y0, y1 = top - .14, top + .1; q = .42
    k.flat((a, y0 + t, e), (L, 0, 0), (0, y1 - y0 + .1, -e - .3), 'tiles', s.get('roof', 0xd58f68), .5, [(0, 0), (L * q, 0), (L * q, .4), (0, .4)])
    k.flat((a, y1, 0), (L, 0, 0), (0, y0 - y1, e), 'facade', 0xffffff, .5, strip('rafters', 0, L)); k.flat((a, y0, e), (L, 0, 0), (0, t, 0), 'plank', WOOD, .5)
    if l: k.flat((a, y1, 0), (0, y0 - y1, e), (0, t + .06, 0), 'plank', WOOD, .5)
    if r: k.flat((b, y0, e), (0, y1 - y0, -e), (0, t + .06, 0), 'plank', WOOD, .5)
    if s.get('quoin') and not o.get('over'):
        # Corner stones: long ones on this side where the other side has short ones.
        d = ROWS['quoins']; h = top - .5 - lo
        for end, side, off in ((o['ends'][1], 1, 0), (o['ends'][0], -1, .5)):
            if end != 'out': continue
            u = strip('quoins', off, off + h); x = side * w / 2
            if side > 0: k.flat((x - d, lo, .032), (d + .032, 0, 0), (0, h, 0), 'facade', uv=[u[3], u[0], u[1], u[2]], on=wall)
            else: k.flat((x - .032, lo, .032), (d + .032, 0, 0), (0, h, 0), 'facade', uv=[u[0], u[3], u[2], u[1]], on=wall)

    for n, m, a, b in found:
        old = k.m; f = m.copy(); f[2, 3] = 0; k.m = old @ f
        if n == 'patch': sticker(k, wall, 'patch0' if a[2] < .44 else 'patch1', a[0], a[1], .026)
        elif n == 'awning': awning(k, a[0], a[1])
        elif n + '_paint' in CELLS: sticker(k, wall, n, z=.036); sticker(k, wall, n + '_paint', c=a[1], z=.046)
        k.m = old
def awning(k, w, c, y=2.75, d=1.25):
    for i, (a, b) in enumerate(zip(np.linspace(-w / 2, w / 2, 7), np.linspace(-w / 2, w / 2, 7)[1:])):
        col = 0xf1e6cc if i % 2 else c; k.flat((a, y, d), (b - a, 0, 0), (0, .62, -d), 'plain', col, .5); k.flat((a, y + .6, 0), (b - a, 0, 0), (0, -.62, d), 'plain', shade(col, .8), .5); k.flat((a, y - .22, d), (b - a, 0, 0), (0, .22, 0), 'plain', col, .5)
@decor('portal')
def portal(k, o):
    """Mouth of a covered lane: two posts and a beam, with the stones printed on."""
    w, h = o['w'], o['h']; b, d, e = .34, .5, .42; z = .13; u = lambda t, q=(0, 1): (lambda r: [r[3], r[0], r[1], r[2]])(strip('jamb', 0, t, q))
    for s in (-1, 1):
        x = s * (w / 2 + .02) - (b if s > 0 else 0); k.flat((x, 0, z), (b, 0, 0), (0, h - e, 0), 'facade', uv=u(h - e, (0, .7)))
        if s > 0: k.flat((x, 0, z - d), (0, 0, d), (0, h - e, 0), 'facade', uv=u(h - e))
        else: k.flat((x + b, 0, z), (0, 0, -d), (0, h - e, 0), 'facade', uv=u(h - e))
        k.flat((x + b, 0, z - d), (-b, 0, 0), (0, h - e, 0), 'facade', uv=u(h - e, (0, .7)))
    k.flat((-w / 2 - .02, h - e, z), (w + .04, 0, 0), (0, e + .14, 0), 'facade', uv=strip('jamb', 0, w)); k.flat((w / 2 + .02, h - e, z - d), (-w - .04, 0, 0), (0, e, 0), 'facade', uv=strip('jamb', 0, w)); k.flat((-w / 2, h - e, z - d), (w, 0, 0), (0, 0, d), 'facade', uv=strip('jamb', 0, w))

# ---------- roofs, floors, stairs ----------
def gable(k, w, h, d, c):
    """Hipped roof: four faces."""
    X = w >= d; L, D = (w, d) if X else (d, w); half = D / 2; rise = min(2.4, D * .24); e = min(half, L / 2 - .3)
    with at(k, 0, h + .2, 0, ry=0 if X else PI / 2):
        for q in (0, PI):
            with at(k, ry=q):
                k.grid(lambda u, v: ((u - .5) * (L - 2 * e * v), rise * v, half * (1 - v)), max(1, round(L / 5)), 1, 'tiles', c, uv=(L * .42, D * .25)); k.grid(lambda u, v: (L / 2 - e * v, rise * v, (.5 - u) * D * (1 - v)), max(1, round(D / 5)), 1, 'tiles', shade(c, .95), uv=(D * .42, D * .25))
town.gable = gable
@decor('ramp')
def ramp(k, o):
    """A slope, or real steps to look at. Players walk the smooth line through the middle of the steps (`slopes` in shared/maps/carve.js)."""
    w, d, lo, hi = o['w'], o['d'], o['lo'], o['hi']; X = o['axis'] == 'x'; L, D = (w, d) if X else (d, w)
    if not o.get('stairs'):
        if X: k.flat((-w / 2, lo, d / 2), (w, hi - lo, 0), (0, 0, -d), o['m'], o['c'])
        else: k.flat((-w / 2, hi, d / 2), (w, 0, 0), (0, lo - hi, -d), o['m'], o['c'])
        return
    up = np.array([1., 0, 0] if X else [0, 0, 1.]) * (1 if hi > lo else -1); side = np.cross(up, [0, 1, 0]); n = round(L / .5); go = L / n; rise = abs(hi - lo) / n; low = min(lo, hi)
    at_ = lambda p, y: up * (p - L / 2) - side * D / 2 + [0, y, 0]; riser = shade(o['stone'], .8)
    for i in range(n):
        y = low + (i + .5) * rise; under = low if i == 0 else y - rise; u = (i // 4 * 1.7) % 4
        k.flat(at_(i * go, under), side * D, (0, y - under, 0), 'marble', riser, .7)
        k.flat(at_(i * go, y), side * D, up * go, 'steps', uv=[(u / 4, i % 4 / 4), ((u + D) / 4, i % 4 / 4), ((u + D) / 4, (i % 4 + .72) / 4), (u / 4, (i % 4 + .72) / 4)])
    k.flat(at_(L, low + (n - .5) * rise), side * D, (0, rise / 2, 0), 'marble', riser, .7)
@decor('lip')
def lip(k, o): w = o['w']; k.flat((-w / 2, -.19, .03), (w, 0, 0), (0, .2, 0), 'sandrock', o['c'], .5); k.flat((-w / 2, .012, .03), (w, 0, 0), (0, 0, -.36), 'sandrock', o['c'], .5)
@decor('seam')
def seam(k, o): k.flat((-o['w'] / 2, .014, .2), (o['w'], 0, 0), (0, 0, -.4), 'sandrock', o['c'], .5)
@decor('joists')
def joists(k, o): pass
@decor('bombsite')
def bombsite(k, o):
    w, d, c = o['w'], o['d'], o['c']
    for s in (-1, 1): k.flat((-w / 2, .02, s * d / 2 + .08), (w, 0, 0), (0, 0, -.16), 'plain', c, .5); k.flat((s * w / 2 - .08, .02, d / 2), (.16, 0, 0), (0, 0, -d), 'plain', c, .5)
@decor('tube')
def tube(k, o): k.box(1.36, .06, .14, 'glow', o.get('c', 0xffffff), y=.08, b=0, seg=3)
@decor('shade')
def shadecloth(k, o):
    w, d, c = o['w'], o['d'], o['c']; k.flat((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), 'plain', c); k.flat((-w / 2, -.02, -d / 2), (w, 0, 0), (0, 0, d), 'plain', shade(c, .9))

# ---------- things to hide behind ----------
@box('crate')
@box('crates')
def crate(k, w, h, d, o):
    n = o.get('n', 1)
    if n == 4: spots_ = [(x * w / 4, z * d / 4, w / 2, d / 2) for x in (-1, 1) for z in (-1, 1)]
    elif n == 2 and w > d * 1.3: spots_ = [(-w / 4, 0, w / 2, d), (w / 4, 0, w / 2, d)]
    else: spots_ = [(0, 0, w, d)]
    tall = 2 if n == 2 and h > 1.5 else 1
    for x, z, cw, cd in spots_:
        for j in range(tall):
            with at(k, x, j * h / tall, z): f = k.rng.uniform(.88, 1.08); picbox(k, cw - .02, h / tall - .01, cd - .02, 'crate' if h / tall > 1 else 'crates', (min(1, f),) * 3, top='lid')
@box('sacks')
def sacks(k, w, h, d, o): picbox(k, w, h, d, 'sacks', top='sacks')
@box('tarp')
def tarp(k, w, h, d, o): picbox(k, w, h - .1, d, 'tarp', shade(o['c'], 1.1), sides='xXzZ'); k.flatbox(w, h - .1, d, 'plain', o['c'], 'Y')
@box('lowwall')
def lowwall(k, w, h, d, o): c = o.get('c', STONE); k.flatbox(w, h - .12, d, 'ashlar', c, 'xXzZ'); k.flatbox(w + .08, .12, d + .08, 'sandrock', o.get('cap', STONE), 'xXzZY', y=h - .12, res=.6)
@box('stand')
def stand(k, w, h, d, o): k.flatbox(w - .06, h - .07, d - .06, 'oldpaint', o['c'], 'xXzZ'); k.flatbox(w, .07, d, 'plank', 0xc49a6c, 'xXzZY', y=h - .07, res=.6)
@box('shelf')
def shelf(k, w, h, d, o): k.flatbox(w, h, d, 'oldpaint', 0x8a5a3a, 'xXzZY')
@box('barrels')
def barrels(k, w, h, d, o):
    """Casks with ten sides; staves and hoops are printed."""
    n, m = max(1, round(w / .85)), max(1, round(d / .85)); r = min(w / n, d / m) / 2; q = 10; u0, v0, u1, v1 = cell('barrel'); a0, b0, a1, b1 = cell('lid')
    for i in range(n):
        for j in range(m):
            x, z, Y = (i + .5) / n * w - w / 2, (j + .5) / m * d - d / 2, h * k.rng.uniform(.93, 1); t = np.linspace(0, 2 * PI, q + 1); c = (k.rng.uniform(.85, 1),) * 3; co, si = np.cos(t), np.sin(t)
            for y, f, y1, f1, v, V in ((0, .84, Y / 2, 1, v0, (v0 + v1) / 2), (Y / 2, 1, Y, .84, (v0 + v1) / 2, v1)):
                P = np.concatenate([np.stack([x + co * r * g, 0 * t + p, z + si * r * g], 1) for p, g in ((y, f), (y1, f1))]); N = np.tile(np.stack([co, 0 * t, si], 1), (2, 1)); U = np.concatenate([np.stack([u1 - (u1 - u0) * t / (2 * PI), 0 * t + p], 1) for p in (v, V)]); s = np.arange(q)
                k.add('facade', P, N, np.concatenate([np.stack([s, s + q + 1, s + 1], 1), np.stack([s + 1, s + q + 1, s + q + 2], 1)]), c, uv=U)
            s = np.arange(1, q - 1); k.add('facade', np.stack([x + co[:q] * r * .84, 0 * co[:q] + Y - .01, z + si[:q] * r * .84], 1), [[0, 1, 0]] * q, np.stack([0 * s, s + 1, s], 1), c, uv=np.stack([a0 + (a1 - a0) * (co[:q] * .5 + .5), b0 + (b1 - b0) * (si[:q] * .5 + .5)], 1))
@box('pillar')
def pillar(k, w, h, d, o):
    c = o.get('c', STONE); k.flatbox(w, .5, d, 'sandrock', c, 'xXzZY'); k.flatbox(w * .76, h - 1, d * .76, 'sandrock', c, 'xXzZ', y=.5); k.flatbox(w, .5, d, 'sandrock', c, 'xXzZy', y=h - .5)
def basin(k, w, h, d, t=.36):
    """A square pool."""
    k.flatbox(w, h, d, 'sandrock', STONE, 'xXzZ'); x, z = w / 2, d / 2
    for s in (0, PI):
        with at(k, ry=s): k.flat((-x, h, z), (w, 0, 0), (0, 0, -t), 'sandrock', STONE); k.flat((x - t, h, z - t), (t, 0, 0), (0, 0, 2 * t - d), 'sandrock', STONE); k.flat((x - t, h - .4, t - z), (2 * t - w, 0, 0), (0, .4, 0), 'sandrock', shade(STONE, .9), .6) if s else k.flat((x - t, h - .4, t - z), (2 * t - w, 0, 0), (0, .4, 0), 'sandrock', shade(STONE, .9), .6); k.flat((t - x, h - .4, t - z), (0, 0, d - 2 * t), (0, .4, 0), 'sandrock', shade(STONE, .9), .6)
    k.flat((t - x, h - .3, z - t), (w - 2 * t, 0, 0), (0, 0, 2 * t - d), 'plain', 0x3f9fb0)
@box('fountain')
def fountain(k, w, h, d, o): basin(k, w, h * .7, d); k.flatbox(.6, h + .1, .6, 'sandrock', STONE, 'xXzZ'); k.flatbox(1.7, .22, 1.7, 'sandrock', STONE, 'xXyYzZ', y=h + .1, res=.6); k.flatbox(.36, .8, .36, 'sandrock', STONE, 'xXzZY', y=h + .32, res=.6)
@box('well')
def well(k, w, h, d, o):
    basin(k, w, h, d, .4)
    for s in (-1, 1):
        with at(k, s * (w / 2 - .2), h, 0): k.flatbox(.16, 1.5, .16, 'plank', WOOD, 'xXzZ', res=.6)
    for s in (0, PI):
        with at(k, 0, h + 1.45, 0, ry=s): L, D = w + .5, d / 2 + .15; k.flat((-L / 2, 0, D), (L, 0, 0), (0, .62, -D), 'tiles', 0xd58a62, .6); k.flat((-L / 2, .6, 0), (L, 0, 0), (0, -.62, D), 'plank', WOOD, .6)
@box('car')
def car(k, w, h, d, o):
    """Old saloon car, front at -x: a body, a cabin and four wheels."""
    X = w >= d; L, D = (w, d) if X else (d, w); c = o['c']
    with at(k, ry=0 if X else PI / 2):
        k.box(L, .58, D, 'paint', c, y=.3, b=.07, seg=2.4, a=.35); cab = [(-L * .22, .88), (L * .3, .88), (L * .22, h), (-L * .1, h)]; k.prism(cab, D - .3, 'paint', c, seg=3, a=.35)
        for s in (-1, 1):
            z = s * (D / 2 - .145); k.prism([(-L * .165, .93), (L * .04, .93), (L * .04, h - .12), (-L * .08, h - .12)], .01, 'plain', 0x26333a, z=z, a=.1, seg=3); k.prism([(L * .06, .93), (L * .25, .93), (L * .195, h - .12), (L * .06, h - .12)], .01, 'plain', 0x26333a, z=z, a=.1, seg=3)
            for x in (-L * .31, L * .31): k.cyl(.34, .24, 'plain', 0x242527, x, .34, s * (D / 2 - .1) - .12, seg=12, axis='z', a=.95); k.cyl(.17, .27, 'plain', 0xb8bcc0, x, .34, s * (D / 2 - .1) - .135, seg=8, axis='z', a=.4)
            k.box(.03, .16, .28, 'glow', 0xfff0c8, -L / 2, .56, s * (D / 2 - .3), b=0, seg=3); k.box(.03, .12, .3, 'glow', 0x9c2418, L / 2, .58, s * (D / 2 - .3), b=0, seg=3)
        for x0, x1 in ((-L * .22, -L * .1), (L * .3, L * .22)): q = 1 if x1 < 0 else -1; z = D / 2 - .3; y0, y1 = .93, h - .1; f = lambda y: x0 + (x1 - x0) * (y - .88) / (h - .88) - q * .012; P = [(f(y0), y0, -z), (f(y0), y0, z), (f(y1), y1, z), (f(y1), y1, -z)]; n = np.array([-q, .5, 0]); k.add('plain', P, [n / np.linalg.norm(n)] * 4, [[0, 1, 2], [0, 2, 3]] if q > 0 else [[0, 2, 1], [0, 3, 2]], 0x26333a, .1)

# ---------- towers ----------
@decor('campanile')
def campanile(k, o):
    c, w = o['c'], 3.8; S = 0xfaf0dc
    k.flatbox(w, 11, w, 'mudbrick', 0xffe0cc, 'xXzZ'); k.flatbox(w - .5, 3, w - .5, 'mudbrick', 0xffe0cc, 'xXzZ', y=11)
    for y in (3.4, 7.2, 10.8, 14): k.flatbox(w + .5, .3, w + .5, 'sandrock', S, 'xXyYzZ', y=y, res=.5)
    for a in range(4):
        with at(k, ry=a * PI / 2):
            for y, z in ((4.6, w / 2), (8.3, w / 2), (11.4, w / 2 - .25)):
                x0, y0, x1, y1 = CELLS['arch']; q = 1.25; k.flat((x0 * q, y + y0 * q, z + .03), ((x1 - x0) * q, 0, 0), (0, (y1 - y0) * q, 0), 'facade', uv=corners('arch'))
            k.grid(lambda u, v: ((u - .5) * (w + .5) * (1 - v), 14.3 + 4.6 * v, (w / 2 + .25) * (1 - v)), 1, 1, 'tiles', c, uv=(w * .42, 2.2))
@decor('dome')
def dome(k, o):
    c = o['c']; k.flatbox(9, 1.6, 7, 'stucco', 0xf8efe0, 'xXzZ'); k.flatbox(9.4, .25, 7.4, 'sandrock', STONE, 'xXyYzZ', y=1.5, res=.5); k.cyl(3.5, 1.9, 'stucco', 0xf8efe0, 0, 1.6, 0, seg=16, caps=False)
    k.lathe([(3.72, 3.4), (3.6, 4.3), (3.2, 5.4), (2.3, 6.6), (1.1, 7.4), (.05, 7.8)], 'plain', c, 0, 0, 0, 16, a=.3, crease=60); k.cyl(.07, 1.6, 'metal', 0xe0b050, 0, 7.6, 0, seg=5, caps=False)
@decor('turret')
def turret(k, o): k.cyl(2.3, 6.4, 'rubble', 0xfff0dc, 0, 0, 0, seg=14, caps=False); k.lathe([(2.35, 6.2), (2.9, 6.3), (.05, 10.6)], 'tiles', 0xd58a62, 0, 0, 0, 14)
