"""What rises above the roofs or hangs between them: trees, strings, towers, mountains. Nobody collides with these."""
import math
import numpy as np
from kit import at, rgb, shade
from registry import decor
from town import IRON, arch, panel, surround

PI = math.pi


# ---------- greenery ----------

@decor('palm')
def palm(k, o):
    H = o.get('h', 6); a = k.rng.uniform(0, 6.3); lean = k.rng.uniform(.2, .7); t = np.linspace(0, 1, 9); P = np.stack([np.cos(a) * lean * t ** 2, H * t, np.sin(a) * lean * t ** 2], 1); k.tube(P, .19 - .07 * t + .02 * (np.arange(9) % 2), 'plank', 0x9c7a56, 9, a=.95); x, y, z = P[-1]
    for i in range(13):
        b = i / 13 * 2 * PI + k.rng.normal(0, .15); rise = k.rng.uniform(.2, 1.3); L = k.rng.uniform(2.1, 2.9); c = shade(0x7f9a48, k.rng.uniform(.75, 1.15)); s = np.linspace(0, 1, 7); fx, fy = L * s * (1 - .12 * s), rise * 1.5 * s - (1.0 + rise) * 1.5 * s ** 2
        for q in (-1, 1): k.grid(lambda u, v: (x + math.cos(b) * np.interp(u, s, fx) - q * math.sin(b) * v * .42 * np.sin(PI * np.clip(u * .92 + .06, 0, 1)) ** .6, y + np.interp(u, s, fy) - .22 * v, z + math.sin(b) * np.interp(u, s, fx) + q * math.cos(b) * v * .42 * np.sin(PI * np.clip(u * .92 + .06, 0, 1)) ** .6), 6, 1, 'plain', lambda u, v: np.array(c) * (1.06 - .3 * v[..., None]), a=.8, two=True)
    for i in range(6): b = i * 1.05; k.blob(.1, .12, .1, 'plain', 0xb8702c, x + math.cos(b) * .22, y - .2, z + math.sin(b) * .22, .05, 8)
@decor('tree')
def tree(k, o):
    s = o['h'] / 5.2; k.tube([(0, -.1, 0), (.12, 1.3, .05), (-.1, 2.6, .1), (.1, 3.8, 0)], [.26 * s, .19 * s, .15 * s, .1 * s], 'plank', 0x9a8874, 8, a=.95); P = []
    for i in range(6): a = i * 1.05; e = (math.cos(a) * 1.7 * s, (3.7 + (i % 3) * .5) * s, math.sin(a) * 1.7 * s); k.tube([(0, 2.5, 0), (e[0] * .5, e[1] - .5, e[2] * .5), e], [.1, .06, .03], 'plank', 0x9a8874, 6, a=.95); P += [np.array(e) + k.rng.normal(0, .5, 3) for _ in range(24)]
    P += [np.array([0, 4.8 * s, 0]) + k.rng.normal(0, .65, 3) for _ in range(34)]; k.cards(P, .48, 0x7f9a48, 0, .5)
@decor('pine')
def pine(k, o):
    s = o['h'] / 6.4; k.tube([(0, 0, 0), (0, 3, 0), (0, 6.4 * s, 0)], [.17, .11, .03], 'plank', 0x7a6a5c, 7, a=.95); P = []
    for y in np.arange(1.2, 6.4 * s, .42): r = (6.6 * s - y) * .3; n = int(4 + r * 5); P += [(math.cos(i / n * 6.283 + y) * r * k.rng.uniform(.35, 1), y - r * .18, math.sin(i / n * 6.283 + y) * r * k.rng.uniform(.35, 1)) for i in range(n)]
    k.cards(P, .55, 0x4f6f5a, 3, .35)
@decor('cypress')
def cypress(k, o):
    H = o['h']; k.tube([(0, 0, 0), (0, H * .3, 0)], [.16, .1], 'plank', 0x8a7058, 7, a=.95); n = int(H * 26); t = k.rng.random(n) ** .8; a = k.rng.uniform(0, 6.3, n); r = H * .115 * np.sin(PI * np.clip(t * .93 + .07, 0, 1)) ** .55 * (1 - .45 * t)
    k.lathe([(H * .02, H * .08), (H * .085, H * .25), (H * .08, H * .5), (H * .045, H * .78), (.02, H * .97)], 'plain', 0x3f5a34, 0, 0, 0, 9, a=.95); k.cards(np.stack([np.cos(a) * r, H * (.07 + t * .93), np.sin(a) * r], 1), .34, 0x5f7f45, 3, .15, .9)


# ---------- strings and cloth ----------

@decor('pennants')
def pennants(k, o):
    """String of small flags along z."""
    L = o['len']; sag = L * .07; n = max(4, int(L / .55)); f = lambda q: -4 * sag * q * (1 - q); t = np.linspace(0, 1, 13); k.tube(np.stack([0 * t, f(t), (t - .5) * L], 1), .012, 'plain', 0x4a4038, 4); cs = o.get('cs', [0xc8452f, 0xe8b03a, 0x2f8f86, 0xf0e4c8, 0x3a6ea8])
    for i in range(n): q = (i + .5) / n; z = (q - .5) * L; y = f(q); V = [[0, y, z - .17], [0, y, z + .17], [.05, y - .42, z]]; c = cs[i % len(cs)]; k.add('plain', V, [[1, 0, 0]] * 3, [[0, 2, 1]], c, .95); k.add('plain', V, [[-1, 0, 0]] * 3, [[0, 1, 2]], c, .95)
@decor('shade')
def shadecloth(k, o):
    """Cloth stretched over a lane."""
    w, d = o['w'], o['d']; c = np.array(rgb(o['c'])); k.grid(lambda u, v: ((u - .5) * w, -.5 * np.sin(PI * u) * np.sin(PI * v) - .15 * np.sin(PI * v) + .2 * (u - .5), (.5 - v) * d), 10, 8, 'plain', lambda u, v: c * (.92 + .08 * np.sin(u * 40)[..., None]), a=.95, two=True)
    for x in (-1, 1):
        for z in (-1, 1): k.tube([(x * w / 2, .1 * x, z * d / 2), (x * (w / 2 + .7), .35, z * (d / 2 + .3))], .014, 'plain', 0x4a4038, 4)

# ---------- towers ----------

@decor('minaret')
def minaret(k, o):
    c = o['c']; k.box(3, 9, 3, 'stucco', 0xf8ead0, b=.05, seg=2)
    for y, e, h in ((2.6, .3, .26), (8.7, .5, .4)): k.box(3 + e, h, 3 + e, 'sandrock', 0xf4e2bd, y=y, b=.05, seg=2)
    for a in range(4):
        with at(k, ry=a * PI / 2):
            panel(k, 2.6, .75, 'zellige', c, 0, 3.0, 1.53); panel(k, 2.6, .75, 'zellige', c, 0, 7.85, 1.53)
            with at(k, 0, 4.6, 1.5): k.prism(arch(.9, 2.3, 8, 1.3), .08, 'plain', 0x3a2e28); surround(k, .9, 2.3, 0xf4e2bd, .02, .2, .18, 7, 1.3)
            for x in (-1.3, -.45, .45, 1.3): k.box(.44, .5, .2, 'sandrock', 0xf4e2bd, x, 9.1, 1.6, b=.03)
    k.box(1.9, 2.2, 1.9, 'stucco', 0xf8ead0, y=9.1, b=.05, seg=2); k.box(2.3, .24, 2.3, 'sandrock', 0xf4e2bd, y=11.2, b=.04, seg=2); k.lathe([(1.0, 11.4), (1.12, 11.9), (1.0, 12.6), (.6, 13.3), (.12, 13.8), (.05, 15.0)], 'plain', c, 0, 0, 0, 24, a=.3); k.blob(.16, .16, .16, 'metal', 0xe0b050, 0, 14.4, 0, .02, 10)
@decor('dome')
def dome(k, o):
    c = o['c']; k.box(9, 1.6, 7, 'stucco', 0xf8efe0, b=.05, seg=2); k.box(9.4, .25, 7.4, 'sandrock', 0xf4e6cc, y=1.5, b=.05, seg=2); k.cyl(3.5, 1.9, 'stucco', 0xf8efe0, 0, 1.6, 0, seg=32); k.lathe([(3.62, 2.3), (3.62, 3.05)], 'zellige', c, 0, 0, 0, 32)
    for i in range(8):
        t = i / 8 * 2 * PI
        with at(k, math.cos(t) * 3.5, 1.75, math.sin(t) * 3.5, ry=PI / 2 - t): k.prism(arch(.55, .5, 6), .06, 'plain', 0x3a2e28)
    k.lathe([(3.7, 3.4), (3.72, 3.65), (3.6, 4.3), (3.2, 5.4), (2.3, 6.6), (1.1, 7.4), (.16, 7.75), (.07, 9.2)], 'plain', c, 0, 0, 0, 36, a=.3)
    for i in range(12): t = i / 12 * 2 * PI; k.tube([(math.cos(t) * r, y, math.sin(t) * r) for r, y in ((3.72, 3.65), (3.62, 4.3), (3.22, 5.4), (2.32, 6.62), (1.1, 7.42), (.1, 7.8))], .05, 'plain', shade(c, .8), 5, a=.3)
    k.blob(.2, .2, .2, 'metal', 0xe0b050, 0, 8.5, 0, .02, 10)
@decor('tank')
def tank(k, o):
    c = o['c']
    for x in (-1.5, 1.5):
        for z in (-1.5, 1.5): k.box(.24, 4.4, .24, 'plank', 0x8a6246, x, 0, z, b=.02, seg=2)
    for a in range(4):
        with at(k, ry=a * PI / 2): k.tube([(-1.5, .3, 1.5), (1.5, 4.0, 1.5)], .05, 'plank', 0x8a6246, 5); k.tube([(1.5, .3, 1.5), (-1.5, 4.0, 1.5)], .05, 'plank', 0x8a6246, 5)
    k.box(4.2, .22, 4.2, 'plank', 0x9a7250, y=4.2, b=.02, seg=2); k.lathe([(2.2, 4.4), (2.2, 6.2), (2.2, 8)], 'oldpaint', c, 0, 0, 0, 28)
    for y in (4.8, 6.1, 7.5): k.cyl(2.25, .1, 'plain', IRON, 0, y, 0, seg=28, a=.5)
    k.lathe([(2.5, 7.95), (1.2, 8.9), (.1, 9.4)], 'tiles', 0xc8785a, 0, 0, 0, 24)
@decor('flagpole')
def flagpole(k, o):
    c = o['c']; k.box(5, 1.8, 4, 'stucco', 0xf0e8d8, b=.05, seg=2); k.box(5.3, .22, 4.3, 'sandrock', 0xf4e6cc, y=1.7, b=.04, seg=2); k.cyl(.14, 10, 'paint', 0xdfe3e6, 0, 1.8, 0, seg=10)
    k.grid(lambda u, v: (.14 + u * 5.4, 8.2 + v * 3.4 - .3 * u, .28 * np.sin(u * PI * 2.2)), 12, 2, 'plain', lambda u, v: np.where((np.abs(v - .5) < .17)[..., None], np.array(rgb(0xf0e8d4)), np.array(rgb(c))), two=True)
@decor('campanile')
def campanile(k, o):
    """Square brick bell tower with a pyramid roof."""
    c, w = o['c'], 3.8; k.box(w, 11, w, 'mudbrick', 0xffe0cc, b=.05, seg=2)
    for x in (-1, 1):
        for z in (-1, 1): k.box(.5, 11, .5, 'sandrock', 0xfaf0dc, x * (w / 2 - .2), 0, z * (w / 2 - .2), b=.04, seg=2)
    for y in (3.4, 7.2, 10.8): k.box(w + .5, .3, w + .5, 'sandrock', 0xfaf0dc, y=y, b=.06, seg=2)
    k.box(w - .5, 3, w - .5, 'plain', 0x3a2e28, y=11.1, b=.02, seg=2); k.box(w + .6, .36, w + .6, 'sandrock', 0xfaf0dc, y=14, b=.06, seg=2)
    for a in range(4):
        with at(k, ry=a * PI / 2):
            for y in (4.6, 8.3): k.prism(arch(.7, 1.5), .08, 'plain', 0x3a2e28, y=y, z=w / 2); surround(k, .7, 1.5, 0xfaf0dc, w / 2, .18, .16) if y > 5 else None
            for x in (-1.6, -.54, .54, 1.6): k.lathe([(.2, 11.1), (.14, 11.3), (.13, 13.6), (.2, 13.9)], 'sandrock', 0xfaf0dc, x, 0, w / 2 - .2, 10)
            k.grid(lambda u, v: ((u - .5) * (w + .5) * (1 - v), 14.3 + 4.6 * v, (w / 2 + .25) * (1 - v)), 4, 4, 'tiles', c, uv=(w * .42, 2.2))
    k.blob(.24, .24, .24, 'metal', 0xe0b050, 0, 19, 0, .02, 10); k.cyl(.04, 1.2, 'metal', 0xe0b050, 0, 19, 0, seg=6)
@decor('clocktower')
def clocktower(k, o):
    c, w = o['c'], 4.6; k.box(w, 9.5, w, 'ashlar', 0xfff6e4, b=.05, seg=2)
    for y in (3.6, 9.2): k.box(w + .5, .3, w + .5, 'sandrock', 0xfaf0dc, y=y, b=.06, seg=2)
    for a in range(4):
        with at(k, ry=a * PI / 2):
            k.lathe([(0, .16), (1.55, .16), (1.62, .1), (1.62, 0)][::-1], 'plain', c, 0, 6.4, w / 2, 28, a=.4, axis='z'); k.lathe([(1.6, 0), (1.86, .06), (1.86, .2), (1.6, .24)][::-1], 'sandrock', 0xf0c868, 0, 6.4, w / 2, 28, axis='z')
            for i in range(12): t = i * PI / 6; k.box(.1, .3 if i % 3 == 0 else .18, .05, 'plain', 0xf4d890, math.cos(t) * 1.3, 6.4 + math.sin(t) * 1.3 - .1, w / 2 + .18, b=.01)
            for t, L, b in ((.9, 1.15, .07), (2.5, .8, .1)):
                with at(k, 0, 6.4, w / 2 + .2, rz=t): k.box(b, L, .04, 'plain', 0xf8ecd0, y=0, b=.01)
            for x in (-1.5, -.5, .5, 1.5): k.box(.6, .55, .4, 'sandrock', 0xfaf0dc, x, 9.5, w / 2 - .1, b=.04)
    k.lathe([(1.5, 9.5), (1.6, 11.4), (1.8, 11.6), (1.55, 12.4), (.7, 13.2), (.1, 13.6), (.05, 15)], 'plain', c, 0, 0, 0, 22, a=.35)
@decor('turret')
def turret(k, o):
    """Round tower with a cone of tiles."""
    c = o['c']; k.cyl(2.3, 6, 'rubble', 0xfff0dc, 0, 0, 0, seg=24, rows=3); k.lathe([(2.3, 5.8), (2.6, 6), (2.6, 6.35), (2.35, 6.5)], 'sandrock', 0xf4e6cc, 0, 0, 0, 24); k.lathe([(2.9, 6.3), (1.5, 8.4), (.08, 10.6)], 'tiles', 0xd58a62, 0, 0, 0, 24)
    for i in range(6):
        with at(k, ry=i * PI / 3): k.prism(arch(.6, 1.3), .1, 'plain', 0x3a2e28, y=3.6, z=2.28); surround(k, .6, 1.3, 0xf4e6cc, 2.3, .2, .14) if False else k.box(1.0, .14, .3, 'sandrock', 0xf4e6cc, y=3.42, z=2.3, b=.03)
    k.cyl(.04, 2.4, 'plain', IRON, 0, 10.4, 0, seg=6); k.grid(lambda u, v: (.05 + 1.5 * u, 11.7 + (v - .5) * .9 * (1 - u * .7) + .9, .12 * np.sin(u * 6)), 6, 2, 'plain', c, two=True)

def bigroof(k, w, d, h, skirt, c=0xd8a070):
    """Curved hipped roof with upturned corners, seen from below too."""
    W, D = w / 2, d / 2; rl = max(1, W - D * .8)
    prof = lambda v: h * (1 - v) ** 1.45  # v: 0 ridge, 1 eave
    lift = lambda e: .85 * np.abs(e) ** 5
    for s in (-1, 1):
        f = lambda u, v, s=s: ((u * 2 - 1) * (rl + (W - rl) * v) * s, prof(v) + lift(u * 2 - 1) * v ** 3, s * D * v); k.grid(f, 26, 10, 'tiles', c, uv=(w * .42, D * .5)); k.grid(lambda u, v: tuple(q - (.09 if i == 1 else 0) for i, q in enumerate(f(1 - u, v))), 20, 5, 'plank', 0x9a4a34)
        g = lambda u, v, s=s: (s * (rl + (W - rl) * v), prof(v) + lift(u * 2 - 1) * v ** 3, -(u * 2 - 1) * D * v * s); k.grid(g, 16, 10, 'tiles', c, uv=(d * .42, W * .3)); k.grid(lambda u, v: tuple(q - (.09 if i == 1 else 0) for i, q in enumerate(g(1 - u, v))), 12, 5, 'plank', 0x9a4a34)
        for t in (-1, 1):
            q = np.linspace(0, 1, 12); k.tube(np.stack([s * (rl + (W - rl) * q), prof(q) + .85 * q ** 3 + .1, t * D * q], 1), np.linspace(.16, .13, 12), 'sandrock', 0xe0c89a, 7); k.tube([(s * W, .95, t * D), (s * (W + .25), 1.15, t * (D + .25)), (s * (W + .4), 1.55, t * (D + .35)), (s * (W + .3), 1.8, t * (D + .28))], [.12, .1, .07, .02], 'sandrock', 0xd8b060, 6)
    k.box(rl * 2 + .5, .42, .3, 'sandrock', 0xe0c89a, y=h - .06, b=.05, seg=1.5)
    for s in (-1, 1): k.tube([(s * rl, h + .2, 0), (s * (rl + .4), h + .5, 0), (s * (rl + .3), h + 1.0, 0), (s * (rl - .1), h + 1.15, 0)], [.18, .15, .1, .03], 'sandrock', 0xd8b060, 7)
    k.lathe([(0, .5), (.3, .3), (.36, 0), (.3, -.3), (0, -.5)][::-1], 'sandrock', 0xd8b060, 0, h + .75, 0, 12, axis='y')
    n = int(w / .8)
    for i in range(n):
        for s in (-1, 1): x = ((i + .5) / n - .5) * w * .96; k.box(.09, .09, .9, 'oldpaint', 0x8f2f22, x, -.16 + .85 * abs(x / W) ** 5 * .6, s * (D - .5), b=.01)
@decor('pagoda')
def pagoda(k, o):
    c, y = o['c'], 0
    for i, w in enumerate((6.2, 4.9, 3.7)):
        h = 2.6 - i * .2; k.box(w, h, w, 'stucco', 0xfff4e0, y=y, b=.03, seg=1.8); k.box(w + .1, .5, w + .1, 'oldpaint', c, y=y + h - .5, b=.03, seg=1.8)
        for a in range(4):
            with at(k, ry=a * PI / 2):
                n = 4 - i
                for j in range(n + 1): k.box(.2, h, .2, 'oldpaint', c, (j / n - .5) * w, y, w / 2, b=.02, seg=1.4)
                for j in range(n): x = ((j + .5) / n - .5) * w; k.box(.8, 1.0, .06, 'plain', 0xffdf9a, x, y + .7, w / 2 + .02, b=.01); [k.box(.03, 1.0, .05, 'oldpaint', c, x + q, y + .7, w / 2 + .06, b=0, seg=3) for q in (-.26, 0, .26)]
        y += h
        with at(k, 0, y + .15, 0): bigroof(k, w + 2.8, w + 2.8, 1.7, .6, 0x8c96a0)
        y += .9
    k.lathe([(.5, 0), (.3, .4), (.34, .6), (.2, .9), (.24, 1.1), (.1, 1.5), (.03, 2.6)], 'metal', 0xe0b050, 0, y + 1, 0, 14, a=.35)
@decor('shrine')
def shrine(k, o):
    c = o['c']; k.box(6, 3, 4.6, 'stucco', 0xfff4e0, b=.03, seg=1.8); k.box(6.1, .6, 4.7, 'oldpaint', 0x9a3428, y=2.4, b=.03, seg=1.8)
    for x in (-3, -1, 1, 3):
        for z in (-2.3, 2.3): k.box(.26, 3, .26, 'oldpaint', 0x9a3428, x, 0, z, b=.03, seg=1.4)
    with at(k, 0, 3.1, 0): bigroof(k, 9, 7.4, 2.6, .6, c)


# ---------- horizon ----------

@decor('hills')
def hills(k, o):
    """A ring of mountains: green at the foot, rock above, white on top if `snow` is given."""
    k.far = True; near, far, high = o['near'], o['far'], o['high']; f, p = np.array([2, 5, 9, 17, 31, 53]), k.rng.uniform(0, 6.3, 6); amp = np.array([.34, .24, .20, .13, .09, .06])
    foot, rock, snow = np.array(rgb(o.get('foot', 0x6f8f5a))), np.array(rgb(o['c'])), np.array(rgb(o.get('snow', o['c'])))
    # Sums of folded sine waves give sharp crests; the phase drifts outwards so that ridges run at an angle.
    crest = lambda u, v: sum(q * (1 - np.abs(np.sin(u * PI * n + s + v * (.5 + i * .35)))) for i, (q, n, s) in enumerate(zip(amp, f, p)))
    height = lambda u, v: high * (.10 + 1.25 * crest(u, v) ** 1.35) * v ** 1.15
    def colour(u, v): h = height(u, v) / high; a, b = np.clip((h - .10) * 5, 0, 1)[..., None], np.clip((h - .50 + .22 * (crest(u, v) - .5)) * 9, 0, 1)[..., None]; q = foot + (rock - foot) * a; return (q + (snow - q) * b) * (.88 + .12 * np.sin(u * 700 + v * 23))[..., None]
    k.grid(lambda u, v: (np.cos(u * 2 * PI) * (near + (far - near) * v), height(u, v) - 1, np.sin(u * 2 * PI) * (near + (far - near) * v)), 420, 14, 'plain', colour, a=.95)
