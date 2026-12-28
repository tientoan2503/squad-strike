"""House fronts, roofs, floors and stairs of the towns that shared/maps/carve.js cuts out of solid ground.
A front stands on its wall with +z toward the street; x runs along the wall. What it looks like comes from the `looks` of the map."""
import math
import numpy as np
from kit import REP, at, move, rgb, shade
from registry import box, decor

PI = math.pi
GLASS, IRON, LEAF, BLOOM = 0x26333a, 0x3a3634, 0x7d9a45, 0xd2447f


def arch(w, h, n=8, point=1.0):
    """Outline of an arched opening standing on y = 0. point above 1 makes it taller."""
    r = w / 2; base = h - r * point; t = np.linspace(0, PI, n + 1)
    return [(-r, 0), (r, 0)] + [(math.cos(a) * r, base + math.sin(a) * r * point) for a in t]
def surround(k, w, h, c, z=.0, d=.22, b=.2, n=9, point=1.0, mat='sandrock'):
    """Jambs and wedge stones around an arch."""
    r = w / 2; base = h - r * point; m = max(2, round(base / .42))
    for s in (-1, 1):
        for i in range(m): e = b + (.07 if i % 2 else 0); k.box(e, base / m - .012, d, mat, shade(c, k.rng.uniform(.9, 1.06)), s * (r + e / 2 - .01), i * base / m, z, b=.018, seg=3)
    for i in range(n):
        t = (i + .5) / n * PI; key = .06 if i == n // 2 else 0
        with at(k, math.cos(t) * (r + b / 2 + key / 2), base + math.sin(t) * (r * point + b / 2 + key / 2), z, rz=t - PI / 2):
            k.box((r + b) * PI / n - .012, b + key, d + key, mat, shade(c, k.rng.uniform(.9, 1.06)), centre=True, b=.016, seg=3)
def panel(k, w, h, mat, c, x=0, y=0, z=0, u=0.0):
    """Upright sheet whose picture starts at its lower left corner."""
    r = REP[mat]; k.grid(lambda a, b: ((a - .5) * w + x, b * h + y, 0 * a + z), max(1, int(w / 1.3)), 1, mat, c, uv=(w * r, h * r))
def glass(k, w, h, z=.031, y0=0.0, n=0, point=1.0, lo=0x1d2c36, hi=0x7fa6b8):
    """Pane that carries a painted reflection of the sky. n: arched, with that many steps."""
    lo, hi = np.array(rgb(lo)), np.array(rgb(hi)); r = w / 2; base = h - r * point if n else h
    top = lambda x: base + (np.sqrt(np.maximum(0, r * r - x * x)) * point if n else 0)
    k.grid(lambda u, v: ((u - .5) * w, y0 + v * top((u - .5) * w), 0 * u + z), max(6, n), 6, 'plain', lambda u, v: lo + (hi - lo) * np.clip((v + .35 * u - .42) * 1.1, 0, 1)[..., None] ** 1.5 * np.where((v * 6 + u * 2.5) % 2.6 < .5, 1.35, 1)[..., None], a=.2)
def patch(k, x, y, r, mat, c, rim, z=.02):
    """A ragged hole in the plaster."""
    n = 30; t = np.arange(n) / n * 2 * PI; q = r * (1 + .22 * np.sin(t * 2 + k.rng.random() * 6) + .16 * np.sin(t * 5 + k.rng.random() * 6) + k.rng.normal(0, .035, n)); F = [[n, i, (i + 1) % n] for i in range(n)]
    for e, zz, m, col in ((1.0, z, mat, c), (1.12, z - .006, 'plain', rim)):
        P = np.stack([x + np.cos(t) * (q * e + (e - 1) * .3) * 1.3, y + np.sin(t) * (q * e + (e - 1) * .3), np.full(n, zz)], 1); k.add(m, np.concatenate([P, [[x, y, zz]]]), [[0, 0, 1]] * (n + 1), F, col, .95)


# ---------- windows and doors: each stands on y = 0 of its own frame ----------

def shutters(k, s, c, open_=.9):
    w, h = 1.0, 1.55
    glass(k, w, h, .012); k.box(.05, h, .05, 'plain', 0xe9dfc8, z=.03, b=0); k.box(w, .05, .05, 'plain', 0xe9dfc8, y=h * .55, z=.03, b=0)
    for q in (-1, 1): k.box(.12, h + .1, .16, 'sandrock', s['stone'], x=q * (w / 2 + .05), y=-.05, z=.03, b=.02, seg=2)
    k.box(w + .5, .2, .2, 'sandrock', s['stone'], y=h, z=.04, b=.025, seg=2); k.box(w + .56, .12, .32, 'sandrock', s['stone'], y=-.14, z=.1, b=.025, seg=2)
    for q in (-1, 1):
        with at(k, q * (w / 2 + .1), 0, .1, ry=-q * (.12 if k.rng.random() < .7 else open_)):
            k.box(w * .54, h, .055, 'oldpaint', c, x=q * w * .27, b=.01, seg=2)
            for y in (.12, h - .22): k.box(w * .5, .09, .03, 'oldpaint', shade(c, .8), x=q * w * .27, y=y, z=.035, b=0, seg=2)
def arched(k, s, c):
    w, h = 1.0, 1.75; glass(k, w, h, .012, n=10, point=1.15); surround(k, w, h, s['stone'], .03, .18, .16, 7, 1.15)
    for i in range(3): x = (i - 1) * .27; k.box(.045, h - .35 + (.22 if i == 1 else 0), .04, 'paint', c, x=x, z=.045, b=0, seg=3)
    for y in (.4, .85): k.box(w, .045, .04, 'paint', c, y=y, z=.045, b=0, seg=3)
    k.box(w + .5, .12, .3, 'sandrock', s['stone'], y=-.12, z=.08, b=.025, seg=2)
def bay(k, s, c):
    """A carved wooden bay with a lattice."""
    w, h, d = 1.5, 1.9, .5; k.box(w - .14, h - .1, d - .1, 'plain', 0x33261d, y=.05, z=d / 2 - .05, b=.01, a=.9)
    for y, e in ((0, .08), (h - .1, .12)): k.box(w + e, .12, d + e / 2, 'oldpaint', c, y=y, z=d / 2, b=.02, seg=2)
    k.box(w, .1, d, 'oldpaint', c, y=h * .42, z=d / 2, b=.012, seg=2)
    for q in (-1, 1): k.box(.1, h, .1, 'oldpaint', c, x=q * (w / 2 - .05), z=d - .05, b=.012, seg=2)
    n = 9
    for i in range(1, n): x = (i / n - .5) * w; k.box(.03, h - .16, .025, 'oldpaint', shade(c, .9), x=x, y=.08, z=d - .04, b=0, seg=3)
    for j in range(1, 8): k.box(w - .16, .03, .03, 'oldpaint', shade(c, .9), y=j / 8 * h, z=d - .03, b=0, seg=3)
    for q in (-1, 1): k.box(.03, h - .16, d - .16, 'oldpaint', shade(c, .85), x=q * (w / 2 - .02), y=.08, z=d / 2 - .02, b=0, seg=3)
    for q in (-.5, .5): k.tube([(q * w * .8, -.55, .04), (q * w * .8, -.18, .16), (q * w * .8, 0, d - .08)], .05, 'oldpaint', c, 6)
    k.grid(lambda u, v: ((u - .5) * (w + .4), h + .42 - .36 * v, (d + .28) * v), 3, 1, 'tiles', 0xc98a66, uv=((w + .4) * .42, .35))
def tall(k, s, c):
    """French window behind a small iron balcony."""
    w, h, d = 1.1, 2.1, .75; glass(k, w, h, .012); k.box(.06, h, .05, 'plain', 0xe9dfc8, z=.03, b=0)
    for y in (.6, 1.35): k.box(w, .05, .05, 'plain', 0xe9dfc8, y=y, z=.03, b=0)
    for q in (-1, 1):
        k.box(.14, h + .06, .16, 'sandrock', s['stone'], x=q * (w / 2 + .06), z=.03, b=.02, seg=2)
        k.box(w * .5, h, .055, 'oldpaint', c, x=q * (w * .78 + .1), z=.06, b=.01, seg=2)
    k.box(w + .6, .22, .26, 'sandrock', s['stone'], y=h, z=.06, b=.03, seg=2); k.box(w + 1.1, .14, d, 'sandrock', s['stone'], y=-.14, z=d / 2, b=.03, seg=2)
    n = 13; W = w + .95
    for i in range(n): k.box(.022, .85, .022, 'plain', IRON, x=(i / (n - 1) - .5) * W, z=d - .08, b=0, a=.5)
    for y in (.84, .1): k.box(W + .04, .035, .035, 'plain', IRON, y=y, z=d - .08, b=0, seg=3, a=.5)
    for q in (-1, 1):
        for y in (.84, .1): k.box(.035, .035, d - .08, 'plain', IRON, x=q * W / 2, y=y, z=d / 2 - .04, b=0, seg=3, a=.5)
        for z in (.2, .42): k.box(.022, .85, .022, 'plain', IRON, x=q * W / 2, z=z, b=0, a=.5)
def lattice(k, s, c):
    """Timber window with paper panes under a small eave."""
    w, h = 1.5, 1.3; glass(k, w, h, .012, lo=0xd8b070, hi=0xfff2d0)
    for q in (-1, 1): k.box(.12, h + .2, .18, 'oldpaint', c, x=q * (w / 2 + .03), y=-.1, z=.03, b=.015, seg=2)
    for y in (-.1, h): k.box(w + .5, .14, .2, 'oldpaint', c, y=y, z=.04, b=.015, seg=2)
    for i in range(1, 6): k.box(.035, h, .035, 'oldpaint', c, x=(i / 6 - .5) * w, z=.045, b=0, seg=3)
    for j in range(1, 4): k.box(w, .035, .035, 'oldpaint', c, y=j / 4 * h, z=.045, b=0, seg=3)
    k.grid(lambda u, v: ((u - .5) * (w + .9), h + .5 - .3 * v, .6 * v), 3, 1, 'tiles', s.get('roof', 0x8a8f98), uv=((w + .9) * .42, .3))
WINDOW = dict(shutters=shutters, arched=arched, bay=bay, tall=tall, lattice=lattice)

def gate(k, s, c):
    """Arched double door on a step, with a lantern."""
    w, h, pt = 1.3, 2.45, s.get('point', 1.0); k.prism(arch(w, h, 8, pt), .05, 'oldpaint', c, z=.0); surround(k, w, h, s['stone'], .02, .26, .24, 9, pt)
    k.box(.03, h - .1, .03, 'plain', shade(c, .4), z=.03, b=0, seg=3)
    for y in (.35, 1.05, 1.75): k.box(w - .06, .08, .03, 'plain', IRON, y=y, z=.03, b=0, seg=3, a=.5)
    for y in (.39, 1.09, 1.79):
        for i in range(6): k.box(.05, .05, .03, 'plain', 0xb58a44, x=(i / 5 - .5) * (w - .22), y=y - .025, z=.05, b=0, a=.35)
    k.box(w + .7, .12, .5, 'sandrock', s['stone'], z=.14, b=.03, seg=2); lantern(k, w / 2 + .62, 2.0)
def lantern(k, x, y):
    k.tube([(x, y + .3, .02), (x, y + .42, .16), (x, y + .34, .3)], .018, 'plain', IRON, 5); k.box(.2, .3, .2, 'glow', 0xffcf87, x=x, y=y, z=.3, b=.03); k.box(.25, .05, .25, 'plain', IRON, x=x, y=y + .29, z=.3, b=.01); k.box(.23, .04, .23, 'plain', IRON, x=x, y=y - .03, z=.3, b=.01)
def awning(k, w, c, y=2.75, d=1.25):
    n = max(4, int(w / .42)); cream = np.array(rgb(0xf1e6cc)); col = lambda u, v: np.where(((np.floor(np.minimum(u, .999) * n) % 2) > 0)[..., None], np.array(rgb(c)), cream)
    k.grid(lambda u, v: ((u - .5) * w, y + .62 * v - .1 * np.sin(PI * v), d * (1 - v) + .03), n * 2, 3, 'plain', col, a=.95, two=True)
    k.grid(lambda u, v: ((u - .5) * w, y - .24 * (1 - v) + .05 * np.abs(np.sin(u * n * PI)) * (1 - v), 0 * u + d + .03), n * 4, 1, 'plain', col, a=.95, two=True)
    for q in (-1, 1): k.tube([(q * (w / 2 - .05), y - .35, .03), (q * (w / 2 - .05), y, d)], .018, 'plain', IRON, 5)
def creeper(k, x, top, drop, wide, c, n=60):
    """Leaves hanging over the edge of a wall."""
    t = k.rng.random(n) ** 1.6; P = np.stack([x + k.rng.normal(0, .5, n) * wide * (1 - t * .55), top + .2 - t * drop, .12 + k.rng.random(n) * .2], 1); k.cards(P[: n * 2 // 3], .3, LEAF, 0, .5); k.cards(P[n * 2 // 3:] + [0, 0, .08], .22, c, 0, .6)


def flowerbox(k, x, y):
    k.box(1.0, .2, .22, 'plain', 0xa85a3c, x, y - .05, .32, b=.03, a=.9)
    for n, h, r, c in ((9, .24, .16, LEAF), (6, .32, .09, BLOOM)): k.cards(np.stack([x + k.rng.uniform(-.45, .45, n), y + h + k.rng.uniform(0, .1, n), .33 + k.rng.normal(0, .04, n)], 1), r, c, 0, .5)


# ---------- the top of a wall ----------

def crown(k, s, w, top, c, l, r):
    kind = s['crown']; W, X = w + l + r, (r - l) / 2; st = s['stone']
    if kind == 'eaves':
        k.box(W, .16, .3, 'sandrock', st, X, top - .42, .08, b=.03, seg=3); e = .62; L = w + (l > 0) * e + (r > 0) * e; x = ((r > 0) - (l > 0)) * e / 2
        k.grid(lambda u, v: ((u - .5) * L + x, top + .22 - .36 * v, -.3 + (e + .3) * v), max(2, int(L / 1.6)), 2, 'tiles', s.get('roof', 0xd58f68), uv=(L * .42, .4)); k.box(L, .07, .05, 'plank', 0x9a6a46, x, top - .2, e - .03, b=.008, seg=3)
        for i in range(max(1, int(L / .75))): k.box(.09, .1, e + .1, 'plank', 0x9a6a46, (i + .5) / max(1, int(L / .75)) * L - L / 2 + x, top - .24, e / 2, b=.012, seg=2)
        return
    k.box(W, .2, .42, 'sandrock', st, X, top - .1, .02, b=.04, seg=3)
    if kind == 'dentil':
        k.box(W, .1, .22, 'sandrock', st, X, top - .42, .06, b=.02, seg=3); n = max(1, int(w / .4))
        for i in range(n): k.box(.17, .18, .16, 'sandrock', shade(st, k.rng.uniform(.88, 1)), (i + .5) / n * w - w / 2, top - .3, .08, b=0)
    elif kind == 'viga':
        n = max(1, int(w / .95))
        for i in range(n): k.cyl(.085, .5, 'plank', shade(0xa8764c, k.rng.uniform(.8, 1.1)), (i + .5) / n * w - w / 2, top - .72, -.02, seg=8, axis='z')
        k.box(W, .07, .12, 'sandrock', st, X, top - .95, .04, b=.015, seg=3)
    elif kind == 'merlon':
        n = max(1, round(w / 1.15))
        for i in range(n): x = (i + .5) / n * w - w / 2; k.box(.72, .34, .34, 'stucco', c, x, top + .1, -.02, b=.02, seg=2); k.box(.36, .3, .32, 'stucco', c, x, top + .42, -.02, b=.02, seg=2)
    elif kind == 'rail':
        k.box(W, .12, .3, 'sandrock', st, X, top + .82, -.02, b=.03, seg=3)
        n = max(2, round(w / .46))
        for i in range(n): k.lathe([(.08, 0), (.05, .12), (.1, .3), (.06, .72)], 'sandrock', st, (i + .5) / n * w - w / 2, top + .1, -.02, 6)


@decor('facade')
def facade(k, o):
    """One stretch of wall seen from one place. floor: its height at the left and right end; ends: how far trims run on past the corners."""
    s, w, (fl, fr), top, tint = o['s'], o['w'], o['floor'], o['top'], o['c']; lo = min(fl, fr); flat = abs(fl - fr) < .02; tint = rgb(tint)
    c = tint if s.get('painted') else shade(s.get('tint', 0xffffff), .86 + .14 * min(1, sum(tint) / 2.6))
    k.flat((-w / 2, lo, .012), (w, 0, 0), (0, top - lo, 0), s['wall'], c)
    l, r = (.12 if e == 'out' else 0 for e in o['ends']); trim = o.get('trim')
    if not o.get('over'):
        m = move(0, (fl + fr) / 2, 0); m[1, 0] = (fr - fl) / w; old = k.m; k.m = old @ m; y = 0
        if s.get('foot'):
            y = s.get('high', .42); fine = min(2.2, max(.5, w / 3))  # corners hidden behind the stones of a gateway bake black
            k.box(w + l + r, y, .24, s['foot'], s.get('footc', 0xffffff), (r - l) / 2, 0, 0, b=.03, seg=fine, skip='yz'); k.box(w + l + r, .09, .3, 'sandrock', s['stone'], (r - l) / 2, y, 0, b=.025, seg=fine, skip='z'); y += .09
        if trim is not None and s.get('dado'):
            if s['dado'] == 'tile': panel(k, w, .75, 'zellige', trim, 0, y, .03); y += .75
            else: H = s.get('tall', .85); k.box(w, H, .05, s['dado'], s.get('wash', trim), 0, y, 0, b=.006, seg=2.2, skip='yz'); y += H
            k.box(w + (l + r) * .5, .07, .16, 'sandrock', s['stone'], (r - l) / 4, y, 0, b=.02, seg=2.2, skip='z')
        k.m = old
    if o.get('inside'): return
    crown(k, s, w, top, c, l, r)
    if s.get('frieze'): k.box(w + l + r, .62, .08, 'stucco', s['frieze'], (r - l) / 2, top - 1.15, .0, b=.012, seg=2.2, skip='yz'); k.box(w + l + r, .09, .14, 'sandrock', s['stone'], (r - l) / 2, top - 1.24, .0, b=.02, seg=2.2, skip='z')
    if s.get('quoin') and not o.get('over') and o['ends'][1] == 'out':
        n = int((top - .5 - lo) / .52)
        for i in range(n): a, b = (.62, .36) if i % 2 else (.36, .62); k.box(a, .5, b, 'sandrock', shade(s['stone'], k.rng.uniform(.88, 1.05)), w / 2 + .05 - a / 2, lo + i * .52, .05 - b / 2, b=.025, seg=3)
    taken = [tuple(q) for q in o.get('bare', [])]; room = lambda x, e: abs(x) < w / 2 - e and all(x + e < a or x - e > b for a, b in taken)
    accent = trim if trim is not None else s.get('accent', 0x8a6a4a); rows = [o['row']]
    while rows[-1] - 3.1 - lo > 2.6: rows.append(rows[-1] - 3.1)
    above = lambda x, y: y - fl - (fr - fl) * (x / w + .5)
    if w >= 2.4:
        n = max(1, round(w / s.get('pace', 3.7))); xs = [((i + .5) / n - .5) * w + k.rng.normal(0, .12) for i in range(n)]
        for j, y in enumerate(rows):
            for x in xs:
                if not room(x, 1.05) or above(x, y) < (2.6 if j else 1.65) or k.rng.random() < .1: continue
                kind = s['win'][int(k.rng.integers(len(s['win'])))]
                with at(k, x, y - (.35 if kind == 'tall' else 0), .02): WINDOW[kind](k, s, accent)
                if kind == 'shutters' and k.rng.random() < s.get('green', .3): flowerbox(k, x, y)
    if o.get('over'): return
    if flat and w >= 4.5 and s.get('doors', 1) and k.rng.random() < .62:
        x = k.rng.uniform(-.5, .5) * (w - 3.2)
        if room(x, 1.3):
            with at(k, x, lo, .1): gate(k, s, s.get('door', accent))
            if k.rng.random() < s.get('cloth', .4): 
                with at(k, x, lo, .02): awning(k, 2.6, accent if k.rng.random() < .6 else 0xb8452f)
            taken.append((x - 1.2, x + 1.2))
    for _ in range(int(w / 5 + k.rng.random())):
        x = k.rng.uniform(-.5, .5) * (w - 1); q = k.rng.uniform(.28, .6)
        if k.rng.random() < s.get('worn', .5) and room(x, q * 1.4): patch(k, x, k.rng.choice([lo + 2.2 + k.rng.random() * .5, top - 1.2]) if top - lo > 4.5 else top - .9, q, s.get('under', 'mudbrick'), 0xffffff, shade(c, .8)); taken.append((x - q, x + q))
        elif k.rng.random() < s.get('green', .3) * .8 and room(x, .6): creeper(k, x, top, k.rng.uniform(1.4, 3.2), k.rng.uniform(.9, 1.7), s.get('bloom', BLOOM))

@decor('portal')
def portal(k, o):
    """Mouth of a covered lane: stone jambs and a flat arch, seen from outside."""
    w, h, s = o['w'], o['h'], o['s']; st = s['stone']; rise = min(.55, w * .14)
    for q in (-1, 1):
        n = round((h - rise) / .5)
        for i in range(n): e = .3 + (.1 if i % 2 else 0); k.box(e, (h - rise) / n - .012, .5, 'sandrock', shade(st, k.rng.uniform(.9, 1.05)), q * (w / 2 - e / 2 + .02), i * (h - rise) / n, -.12, b=.02, seg=3)
    n = max(5, int(w / .55) | 1); f = lambda t: h - rise * (2 * t - 1) ** 2
    for i in range(n):
        a, b = i / n, (i + 1) / n; x = ((a + b) / 2 - .5) * w; y = f((a + b) / 2); t = math.atan2(f(b) - f(a), w / n); e = .5 + (.12 if i == n // 2 else 0)
        with at(k, x, y + e / 2 - .06, -.12, rz=t): k.box(w / n - .01, e, .5 + (.06 if i == n // 2 else 0), 'sandrock', shade(st, k.rng.uniform(.9, 1.05)), centre=True, b=.02, seg=3)


# ---------- roofs, floors, stairs ----------

@box('block')
def block(k, w, h, d, o):
    """What is behind the fronts: roofs, and the ceiling over a covered lane."""
    top, base = o['y'] + h, o.get('wall', 0)
    if o['y'] > .1: k.flatbox(w, h, d, o.get('under', 'plank'), 0xe8d6bc, 'y')
    if o.get('gable') and min(w, d) >= 4: gable(k, w, h, d, o['gable'])
    else: k.flatbox(w, h, d, 'sandrock', o['c'], 'Y')
    if top > base + .05 and o['y'] < .1: k.flatbox(w, top - base, d, o.get('m', 'stucco'), o['c'], 'xXzZ', y=base)
def gable(k, w, h, d, c):
    """Hipped tile roof."""
    X = w >= d; L, D = (w, d) if X else (d, w); half = D / 2; rise = min(2.4, D * .24); e = min(half, L / 2 - .3)
    with at(k, 0, h + .2, 0, ry=0 if X else PI / 2):
        for q in (0, PI):
            with at(k, ry=q):
                k.grid(lambda u, v: ((u - .5) * (L - 2 * e * v), rise * v, half * (1 - v)), max(2, int(L / 3)), 3, 'tiles', c, uv=(L * .42, D * .25)); k.grid(lambda u, v: (L / 2 - e * v, rise * v, (.5 - u) * D * (1 - v)), max(2, int(D / 3)), 3, 'tiles', shade(c, .95), uv=(D * .42, D * .25))
        k.box(L - 2 * e + .3, .16, .24, 'tiles', shade(c, .85), y=rise - .04, b=.04, seg=3)
@box('ground')
def ground(k, w, h, d, o): k.flatbox(w, h, d, o['m'], o['c'], 'Y'); k.flatbox(w, h, d, o.get('side', 'rubble'), 0xffffff, 'xXzZ' + ('y' if o.get('deck') else ''))
@decor('floor')
def floor(k, o): k.flat((-o['w'] / 2, 0, o['d'] / 2), (o['w'], 0, 0), (0, 0, -o['d']), o['m'], o['c'])
@decor('ramp')
def ramp(k, o):
    """A slope, or stairs, over a run of collision steps."""
    w, d, lo, hi = o['w'], o['d'], o['lo'], o['hi']; X = o['axis'] == 'x'
    if not o.get('stairs'):
        if X: k.flat((-w / 2, lo, d / 2), (w, hi - lo, 0), (0, 0, -d), o['m'], o['c'])
        else: k.flat((-w / 2, hi, d / 2), (w, 0, 0), (0, lo - hi, -d), o['m'], o['c'])
        return
    L, D = (w, d) if X else (d, w); n = round(L / .5); rise = abs(hi - lo) / n
    for i in range(n):
        y = lo + (hi - lo) * (i + .5) / n; q = (i + .5) * .5 - L / 2; e = np.linspace(-D / 2, D / 2, max(1, round(D / 1.7)) + 1)
        e[1:-1] += k.rng.uniform(-.35, .35, len(e) - 2)  # slabs of uneven length, so that joints do not line up
        for a, b in zip(e, e[1:]):
            t, m = b - a - .02, (a + b) / 2; k.box(.54 if X else t, rise + .1, t if X else .54, 'marble', shade(o['stone'], k.rng.uniform(.8, 1.02)), q if X else m, y - rise - .1, m if X else q, b=.02, seg=1.8, skip='y')
@decor('lip')
def lip(k, o): k.box(o['w'] + .1, .2, .42, 'sandrock', o['c'], y=-.185, z=-.13, b=.03, seg=2, skip='z')
@decor('seam')
def seam(k, o): k.box(o['w'], .03, .4, 'sandrock', o['c'], y=-.012, b=.01, seg=2, skip='y')
@decor('joists')
def joists(k, o):
    """Round beams under a ceiling, across the shorter side."""
    w, d = o['w'], o['d']; X = w >= d; L, D = (w, d) if X else (d, w); n = max(1, round(L / 1.3))
    for i in range(n): q = (i + .5) / n * L - L / 2; c = shade(0xa8764c, k.rng.uniform(.8, 1.1)); k.cyl(.11, D, 'plank', c, q if X else -D / 2, -.1, -D / 2 if X else q, seg=8, axis='z' if X else 'x', caps=False, rows=max(1, int(D / 2)))


# ---------- on walls, roofs and floors ----------

@decor('roofstuff')
def roofstuff(k, o):
    """Odds and ends on a flat roof, near its edges so that they show from the street."""
    w, d = o['w'], o['d']
    for _ in range(1 + int(w * d / 60)):
        x, z = k.rng.uniform(-.5, .5) * (w - 2), k.rng.uniform(-.5, .5) * (d - 2); q = k.rng.random()
        with at(k, x, 0, z, ry=float(k.rng.choice([0, PI / 2, PI, -PI / 2]))):
            if q < .3: k.box(1.9, 1.7, 1.7, 'stucco', o['c'], b=.03, seg=2); k.box(2.1, .14, 1.9, 'sandrock', 0xe8d8b8, y=1.7, b=.03, seg=2); k.box(.8, 1.3, .06, 'oldpaint', 0x7a5a40, y=.05, z=.86, b=.01)
            elif q < .5: k.cyl(.55, 1.1, 'oldpaint', 0x8a6a4a, 0, .5, 0, seg=14); k.lathe([(.62, 1.6), (.05, 2.0)], 'plank', 0x9a6a46, 0, 0, 0, 14); [k.box(.09, .5, .09, 'plank', 0x7a5236, a, 0, b, b=.01) for a in (-.35, .35) for b in (-.35, .35)]
            elif q < .7: k.cyl(.02, 1.4, 'plain', IRON, 0, 0, 0, seg=5); k.lathe([(0, 0), (.3, .07), (.46, .2)], 'plain', 0xd8d4c8, 0, 1.3, 0, 14, axis='z')
            else: [k.box(.05, 1.7, .05, 'plain', IRON, a, 0, 0, b=0) for a in (-1.4, 1.4)]; k.tube([(-1.4, 1.65, 0), (0, 1.55, 0), (1.4, 1.65, 0)], .01, 'plain', IRON, 4); [k.grid(lambda u, v, a=a: (a + (u - .5) * .6, .75 + .85 * v, .03 * np.sin(u * 8)), 4, 1, 'plain', c, a=.95, two=True) for a, c in ((-.8, 0xe8e2d2), (0, 0x3f86a8), (.8, 0xc8573a))]
@decor('bombsite')
def bombsite(k, o):
    w, d, c = o['w'], o['d'], o['c']
    for s in (-1, 1): k.box(w, .02, .16, 'plain', c, y=.012, z=s * d / 2, b=.004, seg=3); k.box(.16, .02, d, 'plain', c, x=s * w / 2, y=.012, b=.004, seg=3)
@decor('tube')
def tube(k, o):
    k.box(1.5, .07, .16, 'plain', 0xc9ccc9, y=.12, b=.012); k.cyl(.025, 1.36, 'glow', shade(o.get('c', 0xffffff), 1), -.68, .085, 0, seg=8, axis='x')
@decor('sign')
def sign(k, o): k.sign(o['t'], 0, 0, 0, o['s'], o['c'], flat=1)
