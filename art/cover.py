"""Things to hide behind. Each fills its collision box."""
import math
import numpy as np
from kit import at, rgb, shade
from registry import box

PI = math.pi
WOOD, STONE, GLASS, IRON, DARK = 0xe4d2b8, 0xf4e6cc, 0x26333a, 0x3a3634, 0x24282c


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
                k.box(cw_ - .06, .03, cd_ - .06, 'plank', shade(c, .85), y=H - .05, b=.004, seg=1.2)
                # Panels end at the frame: corners hidden behind it would bake black.
                for a, L, D in ((0, cw_, cd_), (PI, cw_, cd_), (PI / 2, cd_, cw_), (-PI / 2, cd_, cw_)):
                    with at(k, ry=a): k.grid(lambda u, v: ((u - .5) * (L - 2 * b), b + v * (H - 2 * b), 0 * u + D / 2 - .03), max(2, round(L)), 2, 'plank', shade(c, .85))
                for sx in (-1, 1):
                    for sz in (-1, 1): k.box(b, H, b, 'plank', c, sx * (cw_ / 2 - b / 2), 0, sz * (cd_ / 2 - b / 2), b=.01)
                for y in (0, H - b):
                    for s in (-1, 1): k.box(cw_ - 2 * b, b, .05, 'plank', c, 0, y, s * (cd_ / 2 - .025), b=.008); k.box(.05, b, cd_ - 2 * b, 'plank', c, s * (cw_ / 2 - .025), y, 0, b=.008)
                for s in (-1, 1):
                    L = math.hypot(cw_, H) - .22; A = math.atan2(H - .18, cw_ - .18)
                    with at(k, 0, H / 2, s * (cd_ / 2 - .03), rz=A * s): k.box(L * .93, .1, .035, 'plank', c, centre=True, b=.006)

@box('lowwall')
def lowwall(k, w, h, d, o):
    k.flatbox(w, h - .1, d, o.get('m', 'stucco'), o['c'], 'xXzZ'); k.box(w + .1, .14, d + .1, 'sandrock', o.get('cap', 0xf4e6cc), y=h - .13, b=.03, seg=2)
    if h > .8: k.box(w + .05, .2, d + .05, 'sandrock', shade(o.get('cap', 0xf4e6cc), .92), b=.03, seg=2)
@box('door')
def door(k, w, h, d, o):
    """One leaf of a heavy wooden gate."""
    c = o['c']; X = w > d; L = max(w, d)
    with at(k, ry=0 if X else PI / 2):
        k.box(L, h, .13, 'oldpaint', c, b=.015, seg=1.3)
        for s in (-1, 1):
            for y in (.2, h / 2 - .1, h - .42):
                k.box(L - .04, .16, .03, 'plain', IRON, y=y, z=s * .075, b=.008, seg=1.5, a=.5)
                for i in range(int(L / .28)): k.box(.06, .06, .03, 'plain', 0xb58a44, x=(i + .5) / int(L / .28) * L - L / 2, y=y + .05, z=s * .095, b=.012, a=.35)
@box('tarp')
def tarp(k, w, h, d, o):
    """Goods under a roped cloth."""
    c = np.array(rgb(o['c'])); r = k.rng.random(6) * 6; X = w >= d; L, D = (w, d) if X else (d, w); m = lambda a: np.sign(a) * np.minimum(1, np.abs(a) * 1.0)
    with at(k, ry=0 if X else PI / 2):
        lump = lambda x, z: .10 * np.sin(x * 1.9 + r[0]) + .07 * np.sin(z * 2.7 + r[1]) + .04 * np.sin(x * 4.1 + z * 3 + r[2])
        k.grid(lambda u, v: ((u - .5) * (L - .1), h - .16 + lump((u - .5) * L, (v - .5) * D) - .14 * np.maximum(np.abs(u - .5), np.abs(v - .5)) ** 6 * 64, (.5 - v) * (D - .1)), max(6, int(L * 2.5)), max(5, int(D * 2.5)), 'plain', o['c'], a=.95)
        for q, W, E in ((0, L, D), (PI, L, D), (PI / 2, D, L), (-PI / 2, D, L)):
            with at(k, ry=q): k.grid(lambda u, v: ((u - .5) * (W - .1 * v), .16 + (h - .44) * v + .05 * np.sin(u * W * 3 + r[3]) * (1 - v), E / 2 - .05 - .05 * v + .045 * np.sin(u * W * 5.2 + r[4]) * (1 - v * .7)), max(8, int(W * 5)), 3, 'plain', lambda u, v: c * (.82 + .18 * v[..., None]) * (.94 + .06 * np.sin(u * W * 5.2 + r[4])[..., None]), a=.95)
        k.box(L - .06, .18, D - .06, 'plank', 0xb8895c, b=.02, seg=1.6)
        for i in range(max(2, int(L / 1.4))): x = (i + .5) / max(2, int(L / 1.4)) * L - L / 2; k.tube([(x, .2, D / 2 + .01), (x, h * .6, D / 2 - .01), (x, h - .12, D / 2 - .12), (x, h + .02, 0), (x, h - .12, .12 - D / 2), (x, h * .6, .01 - D / 2), (x, .2, -D / 2 - .01)], .022, 'plain', 0xd9c294, 5)
@box('sacks')
def sacks(k, w, h, d, o):
    X = w >= d; L, D = (w, d) if X else (d, w); rows = max(1, round(h / .26)); n = max(1, round(L / .62)); deep = max(1, round(D / .5))
    with at(k, ry=0 if X else PI / 2):
        for j in range(rows):
            for i in range(n - (j % 2 if n > 1 else 0)):
                for q in range(deep): m = n - (j % 2 if n > 1 else 0); k.blob(L / n * .54, h / rows * .6, D / deep * .54, 'plain', shade(0xd8bd8c, k.rng.uniform(.82, 1.06)), (i + .5) / m * L * (m / n) - L * (m / n) / 2, (j + .5) * h / rows, (q + .5) / deep * D - D / 2, .06, 10, .95)
@box('pots')
def pots(k, w, h, d, o):
    """Clay jars."""
    r = min(w, d) / 4; col = (0xc0643c, 0xd98a58, 0x9a4e34, 0xe0b080)
    for i, (x, z) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        q = r * k.rng.uniform(.88, 1.0); H = h * k.rng.uniform(.72, 1.0); c = col[(i + int(k.rng.integers(4))) % 4]
        k.lathe([(q * .5, 0), (q * .82, H * .22), (q * .98, H * .5), (q * .8, H * .74), (q * .46, H * .88), (q * .58, H * .97), (q * .56, H), (q * .42, H * .97), (0, H * .86)], 'stucco', c, x * w / 4, 0, z * d / 4, 14); k.lathe([(q * .99, H * .44), (q * 1.0, H * .5), (q * .97, H * .56)], 'plain', 0xf0dcb0, x * w / 4, 0, z * d / 4, 14)
def wheel(k, x, y, z, r, w):
    k.lathe([(r * .55, -w / 2), (r * .9, -w / 2), (r, -w / 2 + .05), (r, w / 2 - .05), (r * .9, w / 2), (r * .55, w / 2)], 'plain', 0x242527, x, y, z, 18, a=.95, axis='x')
    k.lathe([(0, w * .3), (r * .2, w * .32), (r * .3, w * .2), (r * .56, w * .34)][::-1], 'metal', 0x9aa0a4, x, y, z, 12, a=.45, axis='x'); k.lathe([(0, -w * .3), (r * .2, -w * .32), (r * .3, -w * .2), (r * .56, -w * .34)], 'metal', 0x9aa0a4, x, y, z, 12, a=.45, axis='x')
def glasspane(k, m, t, H, W):
    with at(k, m[0], m[1], 0, rz=t): k.box(H, .02, W, 'plain', GLASS, centre=True, b=0, seg=2, a=.1)
@box('car')
def car(k, w, h, d, o):
    """Old saloon car, front at -x."""
    X = w >= d; L, D = (w, d) if X else (d, w); c = rgb(o['c']); dk = shade(c, .72); cream = 0xefe6d2
    with at(k, ry=0 if X else PI / 2):
        k.box(L - .1, .5, D - .12, 'paint', c, y=.36, b=.1, seg=1.2, a=.35); k.box(L - .5, .16, D - .2, 'plain', DARK, y=.22, b=.03)
        for s in (-1, 1): k.box(L * .3, .1, D - .2, 'paint', c, x=s * L * .345, y=.82, b=.05, seg=1.2, a=.35)
        cab = [(-L * .22, .84), (L * .3, .84), (L * .22, h - .1), (L * .17, h - .02), (-L * .06, h - .02), (-L * .1, h - .08)]; k.prism(cab, D - .34, 'paint', c, seg=1.2, a=.35)
        for s in (-1, 1):
            z = s * (D / 2 - .165); k.prism([(-L * .17, .92), (L * .03, .92), (L * .03, h - .16), (-L * .075, h - .16)], .02, 'plain', GLASS, z=z, a=.1); k.prism([(L * .055, .92), (L * .25, .92), (L * .195, h - .16), (L * .055, h - .16)], .02, 'plain', GLASS, z=z, a=.1)
            k.box(L - .16, .05, .03, 'plain', cream, y=.66, z=s * (D / 2 - .055), b=.01, seg=3, a=.3)
            for x in (-L * .31, L * .31):
                with at(k, x, .34, s * (D / 2 - .09)): k.cyl(.43, .07, 'plain', 0x1c1d1f, 0, 0, -.035, seg=20, axis='z', a=.95)
                with at(k, x, .34, s * (D / 2 - .1), ry=PI / 2): wheel(k, 0, 0, 0, .34, .2)
            k.box(.05, .17, .3, 'glow', 0xfff0c8, -L / 2 + .05, .6, s * (D / 2 - .34), b=.05); k.box(.05, .14, .34, 'glow', 0x9c2418, L / 2 - .05, .62, s * (D / 2 - .32), b=.02)
            k.box(.16, .1, .06, 'plain', cream, -L * .16, .96, s * (D / 2 + .0), b=.02, a=.3); k.box(.14, .03, .03, 'metal', 0xc8ccd0, L * .0, .78, s * (D / 2 - .05), b=.006, a=.3)
        for s in (-1, 1): k.box(.12, .13, D - .06, 'metal', 0xc8ccd0, x=s * (L / 2 - .05), y=.36, b=.04, seg=2, a=.3)
        k.box(.04, .18, D * .42, 'plain', 0x23272a, -L / 2 + .04, .56, 0, b=.02)
        for i in range(5): k.box(.03, .02, D * .4, 'metal', 0xc8ccd0, -L / 2 + .02, .58 + i * .032, 0, b=0, a=.3)
        for s, x0, x1, y0, y1 in ((-1, -L * .222, -L * .105, .88, h - .12), (1, L * .302, L * .222, .88, h - .14)): t = math.atan2(y1 - y0, x1 - x0); H = math.hypot(x1 - x0, y1 - y0); glasspane(k, ((x0 + x1) / 2 + s * .012, (y0 + y1) / 2), t, H * .9, D - .5)
        if o.get('rack'):
            for x in (-.02, .16): k.box(.05, .05, D - .4, 'plain', IRON, x=L * x, y=h, b=.01)
            k.box(.8, .3, .55, 'plank', 0xa9744a, L * .06, h + .05, -.2, b=.03, seg=2); k.box(.6, .22, .4, 'plain', 0x7a4030, L * .1, h + .05, .35, b=.05, a=.8)
@box('stand')
def stand(k, w, h, d, o):
    """Market counter with its goods; stands under open sky."""
    X = w >= d; L, D = (w, d) if X else (d, w); c = o['c']; H = min(h, .95)
    with at(k, ry=0 if X else PI / 2):
        k.box(L, H - .06, D - .1, 'oldpaint', c, b=.02, seg=1.6); k.box(L + .06, .07, D + .04, 'plank', 0xc49a6c, y=H - .07, b=.015, seg=1.6); n = max(2, round(L / .7))
        for i in range(n):
            x = (i + .5) / n * L - L / 2; col = (0xe08a2c, 0xc23b2a, 0x8fae3c, 0xe8c83c, 0x7a3f6a)[(i + int(k.rng.integers(5))) % 5]; k.box(L / n - .1, .14, D - .2, 'plank', 0xb8895c, x=x, y=H, b=.012, seg=2)
            for _ in range(16): q = .075; k.blob(q, q, q, 'plain', shade(col, k.rng.uniform(.85, 1.1)), x + k.rng.uniform(-.5, .5) * (L / n - .26), H + .17 + k.rng.uniform(0, .05), k.rng.uniform(-.5, .5) * (D - .4), rough=.04, seg=8, a=.6)


@box('barrels')
def barrels(k, w, h, d, o):
    """Oak casks standing on end."""
    n, m = max(1, round(w / .85)), max(1, round(d / .85)); r = min(w / n, d / m) / 2
    for i in range(n):
        for j in range(m):
            x, z, H, c = (i + .5) / n * w - w / 2, (j + .5) / m * d - d / 2, h * k.rng.uniform(.93, 1), shade(0xb8804e, k.rng.uniform(.8, 1.08)); k.lathe([(r * .8, 0), (r * .93, H * .2), (r * .98, H * .5), (r * .93, H * .8), (r * .8, H), (r * .74, H), (r * .74, H - .05), (0, H - .05)], 'plank', c, x, 0, z, 16)
            for y, q in ((.1, .885), (.27, .97), (.73, .97), (.9, .885)): k.lathe([(r * q, -.03), (r * q + .012, 0), (r * q, .03)], 'plain', IRON, x, y * H, z, 16, a=.45)
@box('shelf')
def shelf(k, w, h, d, o):
    """Dresser with jars and books, open to both sides."""
    X = w >= d; L, D = (w, d) if X else (d, w); cs = (0xb8432f, 0x2f7f8c, 0xd9972e, 0x3f8a57, 0xc0643c, 0xd8d2c2)
    with at(k, ry=0 if X else PI / 2):
        for s in (-1, 1): k.box(.07, h, D, 'oldpaint', 0x8a5a3a, s * (L / 2 - .035), b=.01, seg=2)
        k.box(L, h, .04, 'plank', shade(WOOD, .6), b=.004, seg=1.2)
        for y in (.05, h * .36, h * .68, h - .06):
            k.box(L - .1, .05, D, 'plank', shade(WOOD, .8), y=y, b=.008, seg=1.2)
            if y > h - .2: continue
            for s in (-1, 1):
                x = -L / 2 + .16
                while x < L / 2 - .16:
                    q = k.rng.uniform(.12, .26); H = k.rng.uniform(.16, .4); c = shade(cs[int(k.rng.integers(6))], k.rng.uniform(.8, 1.1))
                    if k.rng.random() < .5: k.lathe([(q * .3, 0), (q * .46, H * .4), (q * .3, H * .8), (q * .34, H)], 'plain', c, x + q / 2, y + .05, s * D * .26, 8)
                    else: k.box(q - .02, H, D * .3, 'plain', c, x + q / 2, y + .05, s * D * .26, b=.006)
                    x += q
@box('pillar')
def pillar(k, w, h, d, o):
    c = o.get('c', STONE); k.box(w, .4, d, 'sandrock', c, b=.05, seg=1); k.box(w * .84, .16, d * .84, 'sandrock', c, y=.4, b=.05, seg=1); k.box(w * .72, h - 1.1, d * .72, 'sandrock', c, y=.55, b=.06, seg=.9)
    k.box(w * .84, .16, d * .84, 'sandrock', c, y=h - .56, b=.05, seg=1); k.box(w, .4, d, 'sandrock', c, y=h - .4, b=.05, seg=1)
@box('post')
def post(k, w, h, d, o):
    k.box(w * 1.5, .3, d * 1.5, 'sandrock', STONE, b=.04); k.box(w * .8, h - .3, d * .8, 'oldpaint', 0x8a5a3a, y=.3, b=.03, seg=1)
    for s in (0, PI / 2):
        with at(k, ry=s): k.box(1.1, .16, .16, 'oldpaint', 0x8a5a3a, y=h - .2, b=.03)
def basin(k, w, h, d, t=.34, c=STONE):
    for s in (-1, 1): k.box(w, h, t, 'sandrock', c, z=s * (d / 2 - t / 2), b=.05, seg=1.2); k.box(t, h, d - 2 * t, 'sandrock', c, x=s * (w / 2 - t / 2), b=.03, seg=1.2); k.box(w + .12, .14, t + .1, 'sandrock', c, y=h - .13, z=s * (d / 2 - t / 2), b=.04, seg=1.2); k.box(t + .1, .14, d - 2 * t, 'sandrock', c, y=h - .13, x=s * (w / 2 - t / 2), b=.04, seg=1.2)
def water(k, w, d, y): k.grid(lambda u, v: ((u - .5) * w, y + .012 * np.sin(u * 19) * np.sin(v * 17), (.5 - v) * d), 10, 10, 'plain', lambda u, v: np.array(rgb(0x3f9fb0)) * (.85 + .3 * np.clip(np.sin(u * 23 + 3 * np.sin(v * 9)) - .55, 0, 1))[..., None], a=.12)
@box('well')
def well(k, w, h, d, o):
    basin(k, w, h, d, .4); water(k, w - .7, d - .7, h - .5)
    for s in (-1, 1): k.box(.14, 1.5, .14, 'oldpaint', 0x8a5a3a, s * (w / 2 - .2), h, 0, b=.02)
    k.cyl(.07, w - .3, 'plank', 0x9a6a46, -(w - .3) / 2, h + 1.2, 0, seg=8, axis='x')
    for s in (0, PI):
        with at(k, 0, h + 1.45, 0, ry=s): k.grid(lambda u, v: ((u - .5) * (w + .5), .62 * (1 - v), v * (d / 2 + .15)), 3, 2, 'tiles', 0xd58a62, uv=(w * .5, .5), two=True)
    k.tube([(.1, h + 1.2, .08), (.1, h + .55, .08)], .015, 'plain', 0xd9c294, 5); k.lathe([(.13, 0), (.17, .28)], 'plank', 0xa8764c, .1, h + .27, .08, 10)
@box('fountain')
def fountain(k, w, h, d, o):
    basin(k, w, h * .62, d, .4); water(k, w - .7, d - .7, h * .5); H = h * .62
    k.lathe([(.55, 0), (.4, .3), (.24, .5), (.22, H + .5), (.34, H + .62), (1.02, H + .82), (1.06, H + .92), (.9, H + .88), (.2, H + .76), (.14, H + 1.3), (.3, H + 1.42), (.46, H + 1.5), (.4, H + 1.52), (.1, H + 1.46), (0, H + 1.9)], 'sandrock', STONE, 0, 0, 0, 20)
    for i in range(8): a = i * PI / 4; k.tube([(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((1.02, H + .9), (1.18, H + .8), (1.26, H + .4), (1.3, H * .8))], [.02, .025, .03, .035], 'plain', 0xb8e0e8, 5, a=.1)
@box('planter')
def planter(k, w, h, d, o):
    """Raised bed with a small tree."""
    basin(k, w, h, d, .35); k.box(w - .6, .1, d - .6, 'mudbrick', 0x7a6048, y=h - .2, b=.02, seg=.8); n = int(w * d * 5)
    k.cards(np.stack([k.rng.uniform(-.5, .5, n) * (w - .7), h + k.rng.uniform(0, .4, n), k.rng.uniform(-.5, .5, n) * (d - .7)], 1), .26, 0x7d9a45, 0, .5); k.cards(np.stack([k.rng.uniform(-.5, .5, n // 2) * (w - .8), h + k.rng.uniform(.25, .5, n // 2), k.rng.uniform(-.5, .5, n // 2) * (d - .8)], 1), .13, 0xe0669a, 0, .6)
    k.tube([(0, h - .2, 0), (.1, h + 1.4, .05), (-.05, h + 2.6, 0)], [.13, .1, .07], 'plank', 0x9a8068, 8, a=.95); P = k.rng.normal(0, 1, (60, 3)); P /= np.linalg.norm(P, axis=1)[:, None]; k.cards(P * [1.35, .95, 1.35] * k.rng.uniform(.6, 1, (60, 1)) + [0, h + 3.2, 0], .46, 0x86a04c, 0, .5)
@box('stupa')
def stupa(k, w, h, d, o):
    """Small white shrine; its spire reaches above the box."""
    for e, y, H in ((1, 0, .5), (.84, .5, .4), (.7, .9, .3)): k.box(w * e, H, d * e, 'stucco', 0xfaf4e8, y=y, b=.05, seg=1.2); k.box(w * e + .08, .1, d * e + .08, 'sandrock', 0xe8b04a, y=y + H - .08, b=.03, seg=1.2)
    r = w * .3; k.lathe([(r * .82, 1.2), (r, 1.7), (r * .96, 2.15), (r * .7, 2.55), (r * .3, h - .28)], 'stucco', 0xfaf4e8, 0, 0, 0, 24); k.box(r * .9, .5, r * .9, 'stucco', 0xf0c860, y=h - .32, b=.03)
    k.lathe([(r * .4, h + .18), (r * .42, h + .26), (r * .3, h + .5), (r * .32, h + .56), (r * .22, h + .85), (r * .24, h + .9), (r * .1, h + 1.3), (.03, h + 1.9)], 'metal', 0xe0b050, 0, 0, 0, 14, a=.35)
    for a in range(4):
        with at(k, ry=a * PI / 2): k.grid(lambda u, v: ((u - .5) * .5, 1.35 + v * .7, r * .93 + .05), 1, 1, 'plain', 0x8a3428)
@box('bell')
def bell(k, w, h, d, o):
    """Bronze bell in a timber frame on a stone base."""
    k.box(w, .7, d, 'ashlar', 0xe0dcd0, b=.05, seg=1.2)
    for x in (-1, 1):
        for z in (-1, 1): k.box(.2, h - .7 + .5, .2, 'oldpaint', 0x9a3c2a, x * (w / 2 - .16), .7, z * (d / 2 - .16), b=.02, seg=1.2)
    for s in (-1, 1): k.box(w, .2, .16, 'oldpaint', 0x9a3c2a, y=h + .1, z=s * (d / 2 - .16), b=.02, seg=1.2); k.box(.16, .2, d, 'oldpaint', 0x9a3c2a, x=s * (w / 2 - .16), y=h + .1, b=.02, seg=1.2)
    r = w * .34; k.lathe([(r * 1.02, .85), (r * 1.06, .95), (r * .92, 1.15), (r * .84, h - .7), (r * .66, h - .35), (r * .2, h - .15), (.08, h + .1)], 'metal', 0xb8863a, 0, 0, 0, 24, a=.4)
    for y in (1.2, h - .75): k.lathe([(r * .9, -.03), (r * .95, 0), (r * .9, .03)], 'metal', 0xd8a84a, 0, y, 0, 24, a=.35)
    for s in (0, PI):
        with at(k, 0, h + .3, 0, ry=s): k.grid(lambda u, v: ((u - .5) * (w + .9), .9 * (1 - v) ** 1.3, v * (d / 2 + .45)), 4, 4, 'tiles', 0x7c8894, uv=(w * .5, .7), two=True)
