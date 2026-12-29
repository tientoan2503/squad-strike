"""Towns built from plain blocks: every wall, floor, slope and crate is a flat rectangle, and its details are printed on it.

Same plan and same boxes as art/town.py, but the pictures come from art/atlas.py, and windows and doors stand in even columns.
Rectangles get their own patch of the lightmap; pictures laid over a wall share the wall's patch.
Crates, carts, balconies and the like are not part of a map: see art/props.py and `objects` in shared/maps.
"""
import math
import numpy as np
import cover, landmarks, town
from atlas import AT, CELLS, H, ROWS, SIDE, W, cell
from kit import REP, Kit, at, move, rgb, shade
from registry import BOX, DECOR

PI = math.pi
STONE, WOOD, IRON = 0xf4e6cc, 0x9a6a46, 0x3a3634
# How far each kind of window reaches from its middle; the balcony of a French window is an object, yet it needs its room.
WIDE = {n: CELLS[n] for n in ('shutters', 'arched', 'lattice') if n in CELLS} | dict(tall=(-1.15, -.16, 1.15, CELLS['tall'][3]))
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

# ---------- house fronts ----------
def seeded(*v): return np.random.default_rng([int(round(q * 20)) + 100000 for q in v])
def spots(o):
    """Windows, doors, awnings and bare patches of a front: (kind, frame, arguments).

    Every front is cut into columns of the same width, clear of corner stones and painted signs. All windows sit in the
    middle of a column, one kind for the whole front; the door takes a middle column, with the special window above it."""
    s, w, (fl, fr), top, found = o['s'], o['w'], o['floor'], o['top'], []
    if o.get('inside') or s.get('cliff'): return found
    lo = min(fl, fr); (px, _, pz), ry = o['p'], o['ry']; rng = seeded(px, pz, ry, lo)
    accent = o['trim'] if o.get('trim') is not None else s.get('accent', 0x8a6a4a); under = lambda x: fl + (fr - fl) * (x / w + .5)
    rows = [o['row']]; full = []                              # full: what is taken, as (x0, y0, x1, y1)
    while rows[-1] - 3.1 - lo > 2.6: rows.append(rows[-1] - 3.1)
    def free(q, e=.06): return not any(q[0] < b[2] + e and q[2] > b[0] - e and q[1] < b[3] + e and q[3] > b[1] - e for b in full)
    def put(n, x, y, box, *a): found.append((n, move(x, y, .02), a, {})); full.append((x + box[0], y + box[1], x + box[2], y + box[3]))
    # Stretches of wall that can be used
    edge = [.72 if e == 'out' and s.get('quoin') and not o.get('over') else .2 for e in o['ends']]; free_ = [(-w / 2 + edge[0], w / 2 - edge[1])]
    for a, b in sorted(tuple(q) for q in o.get('bare', [])): free_ = [q for l, r in free_ for q in ((l, min(r, a - .1)), (max(l, b + .1), r)) if q[1] - q[0] > .1]
    # Fronts in one line share their kind of window, however the wall is cut up.
    line = seeded(ry, px * math.sin(ry) + pz * math.cos(ry)); wins = list(s['win']); main = wins[int(line.integers(len(wins)))]
    if main == 'tall': main = next((q for q in wins if q != 'tall'), 'tall')
    other = [q for q in dict.fromkeys(wins) if q != main]; special = other[int(line.integers(len(other)))] if other else main
    narrow = 'arched' if 'arched' in WIDE else main; cols = []
    for l, r in free_:
        L = r - l; n = max(1, round(L / s.get('pace', 3.7)))
        while n > 1 and L / n < 2.75: n -= 1
        cols.append([(l + (i + .5) * L / n, L / n) for i in range(n)])
    door = None
    if not o.get('over') and abs(fl - fr) < .02 and w >= 4.5 and s.get('doors', 1) and rng.random() < .62:
        big = max(cols, key=len, default=[]); mid = [big[i] for i in {(len(big) - 1) // 2, len(big) // 2}] if big else []
        if mid and mid[0][1] >= 2.75: door = mid[int(rng.integers(len(mid)))][0]
    if door is not None:
        put('gate', door, lo, CELLS['gate'], s, s.get('door', accent)); full.append((door + 1.1, lo + 1.9, door + 1.45, lo + 2.5))  # and its lantern
    for row, y in enumerate(rows):
        for part in cols:
            for i, (x, pitch) in enumerate(part):
                if y - under(x) < (2.4 if row else 1.65): continue
                kind = special if (x == door if door is not None else len(part) % 2 and len(part) > 1 and i == len(part) // 2) else main
                for kind in dict.fromkeys((kind, main, narrow)):
                    b = WIDE[kind]; dy = -.35 if kind == 'tall' else 0; q = (x + b[0], y + dy + b[1], x + b[2], y + dy + b[3])
                    if b[2] - b[0] <= pitch - .1 and y + dy - under(x) > 1.2 and free(q): put(kind, x, y + dy, b, s, accent); break
    # An awning, always where the door leaves no room for a window above it.
    bare = door is not None and not any(n in WIDE and abs(m[0, 3] - door) < .1 for n, m, _, _ in found)
    if door is not None and (rng.random() < s.get('cloth', .4) or bare) and free((door - 1.3, lo + 2.9, door + 1.3, lo + 3.37)): put('awning', door, lo, (-1.3, 2.53, 1.3, 3.37), 2.6, accent if rng.random() < .6 else 0xb8452f)
    # Bare patches go where nothing else is.
    if not o.get('over'):
        for _ in range(int(w / 5 + rng.random())):
            q = rng.uniform(.28, .6)
            if rng.random() > s.get('worn', .5): continue
            for _ in range(12):
                x = rng.uniform(-.5, .5) * (w - 1.6 - 2 * q); y = rng.uniform(under(x) + 1.5 + q, top - .8 - q) if top - under(x) > 3.2 else top - 1.1; b = (x - 1.4 * q, y - q, x + 1.4 * q, y + q)
                if any(l < b[0] and b[2] < r for l, r in free_) and free(b, .15): found.append(('patch', np.eye(4), (x, y, q), {})); full.append(b); break
    return found

@decor('facade')
def facade(k, o):
    s, w, (fl, fr), top = o['s'], o['w'], o['floor'], o['top']; lo = min(fl, fr); tint = rgb(o['c']); trim = o.get('trim')
    c = tint if s.get('painted') else shade(s.get('tint', 0xffffff), .86 + .14 * min(1, sum(tint) / 2.6))
    # Around an outer corner each layer runs on by its own thickness, so that the two sides meet.
    past = [q == 'out' for q in o['ends']]; run = lambda z: (-w / 2 - z * past[0], w + z * (past[0] + past[1]))
    x, d = run(.012); wall = k.flat((x, lo, .012), (d, 0, 0), (0, top - lo, 0), s['wall'], c); found = spots(o)
    def band(y, h, mat, col=0xffffff, uv=None, z=.022): x, d = run(z); t = (fr - fl) / w; k.flat((x, fl + y + t * (x + w / 2), z), (d, t * d, 0), (0, h, 0), mat, col, uv=uv, on=wall)
    if not o.get('over'):
        y = 0
        if s.get('foot'): y = s.get('high', .42); band(0, y, s['foot'], s.get('footc', 0xffffff)); band(y, .11, 'facade', uv=strip('ledge', 0, w)); y += .11
        if trim is not None and s.get('dado'): t = s.get('tall', .85); band(y, t, s['dado'] if s['dado'] != 'tile' else 'zellige', s.get('wash', trim)); band(y + t, .09, 'facade', uv=strip('ledge', 0, w))
    if o.get('inside'): return
    if s.get('cliff'):
        # Bare rock instead of a house: grass hangs over its upper edge, and earth is heaped at its foot.
        q = s.get('moss')
        if q is not None:
            x, d = run(.14); k.flat((x, top - .5, .14), (d, 0, 0), (0, .5, 0), 'grass', q); k.flat((x, top, .14), (d, 0, 0), (0, 0, -.14), 'grass', q, .5); k.flat((x, top - .5, 0), (d, 0, 0), (0, 0, .14), 'grass', shade(q, .6), .5)
            if not o.get('over'): band(0, .22, 'grass', shade(q, .85), z=.03)
        else: x, d = run(.1); k.flat((x, top - .4, .1), (d, 0, 0), (0, .4, 0), 'sandrock', s['stone']); k.flat((x, top, .1), (d, 0, 0), (0, 0, -.1), 'sandrock', s['stone'], .5); k.flat((x, top - .4, 0), (d, 0, 0), (0, 0, .1), 'sandrock', s['stone'], .5)
        return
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
        elif n + '_paint' in CELLS: sticker(k, wall, n, z=.036); sticker(k, wall, n + '_paint', c=a[1], z=.046)
        k.m = old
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

# ---------- open country (shared/maps/terrain.js) ----------
def lay(k, o, high, mat, c, res=1, down=False):
    """The top of a piece of ground between o['min'] and o['max'], in the axes of the map: a rectangle, or the triangle that a cut leaves of it."""
    (x0, _, z0), (x1, _, z1) = o['min'], o['max']; P = lambda x, z: np.array([x, high(x, z), z], float); cut = o.get('cuts')
    if cut: x, X = (x0, x1) if cut[0][0] > 0 else (x1, x0); z, Z = (z0, z1) if cut[0][1] > 0 else (z1, z0)
    else: x, X, z, Z = x0, x1, z1, z0
    a, u, v = P(x, z), P(X, z) - P(x, z), P(x, Z) - P(x, z)
    if (np.cross(u, v)[1] > 0) == down: u, v = v, u
    with whole(k): k.flat(a, u, v, mat, c, res, tri=bool(cut))
class whole:
    def __init__(s, k): s.k = k
    def __enter__(s): s.m = s.k.m; s.k.m = np.eye(4)
    def __exit__(s, *a): s.k.m = s.m
@box('earth')
def earth(k, w, h, d, o):
    r, top = o.get('ramp'), o['max'][1]
    high = (lambda x, z: r[1] + (r[2] - r[1]) * min(1, max(0, (r[3] * x + r[4] * z - r[5]) / (r[6] - r[5])))) if r else (lambda x, z: top)
    lay(k, o, high, o['m'], o['c'], .3 if o.get('rock') else 1)
    if o.get('deck'): lay(k, o, lambda x, z: o['min'][1], o['under'], 0xffffff, .7, True)
@decor('ground')
def ground(k, o): x0, z0, x1, z1 = o['r']; lay(k, dict(min=[x0, 0, z0], max=[x1, 0, z1], cuts=o.get('cuts')), lambda x, z: 0, o['m'], o['c'])
@decor('bluff')
def bluff(k, o):
    """A wall of rock or cut stone. floor, top: heights at its left and right end; what lies below the floor is hidden by the ground."""
    w, (fl, fr), (tl, tr), t = o['w'], o['floor'], o['top'], o['t']; r = REP[o['m']]; H = max(tl - fl, tr - fr); a, b = o.get('past', (0, 0))
    uv = lambda x0, x1, y0, y1, q=r, s=0: [((t + x0) * q, (y0 + s * x0) * q), ((t + x1) * q, (y0 + s * x1) * q), ((t + x1) * q, (y1 + s * x1) * q), ((t + x0) * q, (y1 + s * x0) * q)]
    s = (tr - tl) / w; wall = k.flat((-w / 2, tl - H, 0), (w, tr - tl, 0), (0, H, 0), o['m'], o['c'], uv=uv(0, w, tl - H, tl, s=s))
    def strip(y0, y1, z, mat, c, sl, l, rr, over=False):
        x0, x1 = -a * z, w + b * z; L = x1 - x0; q = REP[mat]
        k.flat((x0 - w / 2, y0 + sl * x0, z), (L, sl * L, 0), (0, y1 - y0, 0), mat, c, .5 if over else 1, uv(x0, x1, y0, y1, q), None if over else wall)
        if over: k.flat((x0 - w / 2, y1 + sl * x0, z), (L, sl * L, 0), (0, 0, -z), mat, c, .5); k.flat((x0 - w / 2, y0 + sl * x0, 0), (L, sl * L, 0), (0, 0, z), mat, shade(c, .6), .5)
    f = (fr - fl) / w; bank = o.get('bank')
    if o.get('foot') and H > 1: strip(fl, fl + .42, .025, o['foot'], 0xffffff, f, 0, 0)
    if o.get('moss') is not None:
        if not bank: strip(fl, fl + .2, .025, 'grass', shade(o['moss'], .85), f, 0, 0)
        strip(tl - (.16 if bank else .5), tl + .012, .07 if bank else .14, 'grass', o['moss'], s, 0, 0, True)
    elif o.get('stone') is not None: strip(tl - (.2 if bank else .4), tl + .012, .06 if bank else .12, 'sandrock', o['stone'], s, 0, 0, True)
@box('arch')
def arch(k, w, h, d, o):
    """A piece of a slantwise bridge (arch in terrain.js): deck, or railing, with a ring of stones along the vault."""
    a, b, d0, d1 = o['at']; P = lambda s, e, y: np.array([(s + e) / 2, y, (s - e) / 2], float); (t0, t1), y = o['ramp'][1:3], o['min'][1]; m, c = o['wall'], o['wallc']; r = REP[m]; Q = .5 ** .5
    v = o.get('vault'); rail = o.get('rail'); (b0, b1) = v[:2] if v else (t0 - rail, t1 - rail) if rail else (y, y); top = (o['m'], o['c']) if not rail else ('soil', shade(o['c'], 1.15))
    with whole(k):
        k.flat(P(a, d0, t0), P(b, d0, 0) - P(a, d0, 0), P(a, d1, t1) - P(a, d0, t0), *top)
        if v: e = .1; k.flat(P(a - e, d0, b0), P(a, d1, b1) - P(a, d0, b0), P(b + 2 * e, d0, 0) - P(a, d0, 0), m, shade(c, .9))
        for s, sg in ((a, -1), (b, 1)):
            L, R = (d0, d1) if sg > 0 else (d1, d0); (lb, lt), (rb, rt) = ((b0, t0), (b1, t1)) if sg > 0 else ((b1, t1), (b0, t0)); g = lambda e, y: (sg * e * Q * r, y * r)
            if rail: k.flat(P(s, L, lb), P(s, R, rb) - P(s, L, lb), (0, rail, 0), m, c, uv=[g(L, lb), g(R, rb), g(R, rt), g(L, lt)]); continue
            k.flat(P(s, L, lb), P(s, R, rb) - P(s, L, lb), (0, lt - lb, 0), m, c, uv=[g(L, lb), g(R, rb), g(L, lt)], tri=True); k.flat(P(s, R, rt), P(s, L, lt) - P(s, R, rt), (0, rb - rt, 0), m, c, uv=[g(R, rt), g(L, lt), g(R, rb)], tri=True)
            z = s + sg * .08; k.flat(P(z, L, lt - .2), P(s, R, rt) - P(s, L, lt), (0, .2, 0), 'soil', shade(o['c'], 1.1)); k.flat(P(s, L, lt), P(z, L, 0) - P(s, L, 0), P(s, R, rt) - P(s, L, lt), 'soil', shade(o['c'], 1.1), .5)
            if v:  # each piece of the vault shows two stones
                for i in range(2): e0, e1 = L + (R - L) * (i / 2 + .02), L + (R - L) * (i / 2 + .48); f = lambda e: lb + (rb - lb) * (e - L) / (R - L); k.flat(P(z, e0, f(e0)), P(z, e1, f(e1)) - P(z, e0, f(e0)), (0, .42, 0), 'soil', shade(o['c'], 1.1 - .12 * ((i + round(L)) % 2)))
        if o.get('foot'):
            e, sg = (d1, 1) if o['foot'] > 0 else (d0, -1); t = o['spring']; u = P(b, e, 0) - P(a, e, 0); k.flat(P(a if sg < 0 else b, e, y), u * -sg, (0, t - y, 0), m, c)
        for e, sg, on in zip((d0, d1), (-1, 1), o.get('ends') or ()):
            if on: u = P(b, e, 0) - P(a, e, 0); q = t0 if sg < 0 else t1; k.flat(P(a if sg < 0 else b, e, q - rail), u * -sg, (0, rail, 0), m, c)

@box('parapet')
def parapet(k, w, h, d, o):
    """A low wall that runs slantwise: o['bar'] is its middle x, z, its length, its depth and its turn."""
    x, z, l, t, ry = o['bar']
    with whole(k):
        with at(k, x, o['min'][1], z, ry=ry): k.flatbox(l, h - .12, t, 'mudwall', o.get('c', STONE), 'xXzZ'); k.flatbox(l + .06, .12, t + .08, 'soil', o.get('c', STONE), 'xXzZyY', y=h - .12, res=.6)

# ---------- things to hide behind ----------
@box('lowwall')
def lowwall(k, w, h, d, o): c = o.get('c', STONE); k.flatbox(w, h - .12, d, o.get('of', 'ashlar'), c, 'xXzZ'); k.flatbox(w + .08, .12, d + .08, 'soil' if o.get('of') else 'sandrock', o.get('cap', STONE), 'xXzZY', y=h - .12, res=.6)
@box('pillar')
def pillar(k, w, h, d, o):
    c = o.get('c', STONE); m = o.get('of', 'sandrock'); k.flatbox(w, .5, d, m, c, 'xXzZY'); k.flatbox(w * .76, h - 1, d * .76, m, c, 'xXzZ', y=.5); k.flatbox(w, .5, d, m, c, 'xXzZy', y=h - .5)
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
