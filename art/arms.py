"""Paints the arms people see in first person. Everybody has the same pair (art/arms.mjs); one picture makes it somebody's.

  python art/arms.py [agents...]

Writes to public/agents:
  <agent>_arm.webp  colour. Half see-through is bare skin: no folds and softer light. Solid is cloth or leather.
  arms_n.webp       folds and seams for everybody: normal x, normal y, roughness
and art/arms_guide.png, the picture to draw over when making one by hand: where everything lies, with the edges of the mesh.

A new agent needs a line in LOOKS, or a picture of their own drawn over the guide (square, WebP).
"""
import base64, gzip, json, os, struct, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'agents')
SIZE = 1024
Y, X = np.meshgrid((np.arange(SIZE) + .5) / SIZE, (np.arange(SIZE) + .5) / SIZE, indexing='ij')
# Where things lie, as in art/arms.mjs. S: 0 shoulder, 1 elbow, 2 wrist. A: once around the arm. G: 0 the end of the glove, .31 wrist, 1 finger tips.
S, A = Y * 2.2 - .2, X * 2
G, BACK = (Y - .02) / .4, X < .75
U = np.where(BACK, X - .52, X - .76) / .22
SLEEVE, HAND, CUFF, STRAP = X < .505, (X > .505) & (Y < .44), (X > .505) & (Y >= .44) & (Y < .6), (X > .505) & (Y >= .6)
RA = (X - .52) / .46


def rgb(c): return np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t[..., None]
def noise(u, v, nu, nv, seed):
    """Smooth noise of nu by nv cells that meets itself around u."""
    g = np.random.default_rng(seed).random((nv + 2, nu)); x, y = (u % 1) * nu, np.clip(v, 0, 1) * nv
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = x - i, y - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    at = lambda i, j: g[j, i % nu]
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b


V = Y
STROKE = .6 * noise(A + V * .8, V, 9, 26, 1) + .4 * noise(A - V * 1.2, V, 22, 60, 2)
# Folds gather at the elbow and above the cuff.
WHERE = np.exp(-((S - 1.02) / .26) ** 2) + .8 * np.exp(-((S - 1.6) / .15) ** 2) + .22
FOLDS = np.abs(np.sin(S * 15 + 3.4 * noise(A, V, 4, 9, 3) + 1.5 * np.sin(A * 2 * np.pi))) ** .7 * WHERE * SLEEVE


class Picture:
    def __init__(self):
        self.c, self.skin = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE))
    def lay(self, m, color, skin=0.):
        """Covers what is under the mask m."""
        m = np.clip(m * 1., 0, 1); self.c = mix(self.c, rgb(color), m); self.skin += (skin - self.skin) * m
    def band(self, a, b, color, part=None, skin=0., thick=.010):
        """Something worn around the sleeve from place a to b, light along its upper edge and with a shadow under it."""
        part = 1 if part is None else part
        shade = step(b + .05, b, S) * step(b - .01, b, S) * SLEEVE * part * .5
        self.c *= (1 - shade)[..., None]
        m = step(a - .003, a + .003, S) * step(b + .003, b - .003, S) * SLEEVE * part
        self.lay(m, color, skin)
        self.c *= (1 + m * (.35 * step(a + thick * 2, a, S) - .35 * step(b - thick * 2, b, S)))[..., None]


def picture(look):
    p = Picture(); skin = look.get('skin', 0xc08e68)
    bare = look.get('bare', False)
    # Sleeve: one colour after another down the arm.
    for start, color in look['sleeve']: p.lay(SLEEVE * step(start - .004, start + .004, S), color, 1. if bare else 0.)
    if 'stripes' in look:
        end, color = look['stripes']
        w = np.sin(S * 24 + 2.2 * np.sin(A * 4 * np.pi + 1) + 2.5 * noise(A, V, 5, 14, 7)) + .9 * (noise(A, V, 8, 22, 8) - .5)
        p.lay(step(.45, .6, w) * SLEEVE * step(end, end - .02, S), color)
    if 'trim' in look:
        at, color = look['trim']; p.lay(step(.016, .012, abs(S - at)) * SLEEVE, color)
    if not bare:
        # A seam down the arm.
        p.c *= (1 - .3 * step(.006, .003, abs(A % 1 - .30)) * SLEEVE)[..., None]
        p.c *= (1 + SLEEVE * (.10 * (FOLDS - .35)))[..., None]
    for b in look.get('bands', []): p.band(*b)
    if 'plate' in look:
        # A pad over the outside of the forearm.
        color = look['plate']; d = np.maximum(abs(A - .30) / .20, abs(S - 1.52) / .26); m = step(1.0, .985, d)
        p.c *= (1 - .45 * step(1.16, 1, d) * SLEEVE)[..., None]; p.lay(m * SLEEVE, color)
        p.c *= (1 + SLEEVE * m * (.28 * step(.86, .9, d) - .35 * step(.03, 0, abs(d - .84))))[..., None]
    # Glove: a pad over the knuckles, seams between the fingers' bones, a patch on the palm.
    glove = look['glove']; p.lay(HAND, glove)
    pad = step(.5, .44, abs(U - .45)) * step(.50, .53, G) * step(.72, .69, G)
    p.c *= (1 + HAND * BACK * (-.22 * pad + .5 * pad * step(.55, .53, G)))[..., None]
    for k in (.33, .5, .67): p.c *= (1 - .3 * HAND * BACK * step(.012, .004, abs(U - k)) * step(.36, .4, G) * step(.52, .5, G))[..., None]
    p.c *= (1 - .18 * HAND * ~BACK * step(.4, .36, abs(U - .5)) * step(.36, .40, G) * step(.66, .62, G))[..., None]
    if 'tips' in look:
        p.c *= (1 - .4 * HAND * step(.83, .87, G))[..., None]; p.lay(HAND * step(.868, .874, G), look['tips'], 1.)
    if 'open' in look:
        # Bare hands: skin with a little red over the knuckles.
        p.lay(HAND, skin, 1.); p.c *= (1 - HAND[..., None] * BACK[..., None] * (step(.10, 0, abs(G - .56)) * .5)[..., None] * np.array([.05, .22, .22]))
    # Cuff and strap.
    for m, top, end in ((CUFF, .46, .58), (STRAP, .62, .70)):
        k = (Y - top) / (end - top); p.lay(m, look['cuff'])
        p.c *= (1 + m * (.5 * step(.22, .05, k) - .3 * step(.75, .95, k)))[..., None]
    p.c *= (1 + CUFF * .35 * (step(.05, .03, abs((Y - .46) / .12 - .5)) * (np.sin(RA * 2 * np.pi * 34) > 0)))[..., None]
    if 'accent' in look: p.lay(STRAP * step(.12, .08, abs(RA - .30)) * step(.03, .025, abs(Y - .66)), look['accent'])
    # The brush.
    p.c *= (.90 + .20 * STROKE * SLEEVE + .20 * noise(U + G * .4, V, 5, 40, 5) * ~SLEEVE)[..., None]
    return np.concatenate([np.clip(p.c, 0, 1), (1 - .5 * p.skin)[..., None]], 2)


GOLD = 0xd9a441
LOOKS = {
    'loi': dict(sleeve=[(-1, 0xc4602f), (.62, 0x30343d), (1.38, 0x24272d)], trim=(.62, 0xffc07a), cuff=0x2b2d32, glove=0x23272b, tips=0xdba17c, accent=0xc4602f),
    'bong': dict(sleeve=[(-1, 0x41306f), (.62, 0x1e1a28)], bands=[(1.30, 1.38, 0x553f9c), (1.46, 1.54, 0x553f9c), (1.62, 1.70, 0x553f9c)], cuff=0x2c2440, glove=0x1d1b26, accent=0x7c5fd0),
    'cuvo': dict(sleeve=[(-1, 0x557352), (.55, 0x39443a), (1.38, 0x313a2f)], cuff=0x2b2620, glove=0x4b3c2b, tips=0xc08e68, accent=0x8a7a4e),
    'ung': dict(sleeve=[(-1, 0x3b6ca3), (.5, 0xb9c3c9), (1.25, 0x3f454d)], trim=(.5, 0x8fd4ff), bands=[(1.12, 1.26, 0xdfe3e4)], cuff=0x26221f, glove=0x553a28, accent=0x3b6ca3),
    'voithep': dict(sleeve=[(-1, 0x3f4249)], bands=[(.1, .3, 0xa88a54)], plate=0xb08f52, cuff=0x33312f, glove=0x26282d, accent=0xb08f52),
    'role': dict(sleeve=[(-1, 0xc4953a), (.45, 0x3b424e), (1.30, 0x323946)], trim=(.45, 0xf2ead2), bands=[(1.14, 1.30, 0xdcd5c6)], cuff=0x2a303b, glove=0x24272d, accent=0xc4953a),
    'hoaho': dict(sleeve=[(-1, 0xa03a31), (.7, 0x332c2d), (1.38, 0x2a2322)], stripes=(.7, 0x261a19), trim=(.7, 0xffb14a), cuff=0x3b241d, glove=0x382c27, accent=0xa03a31),
    'suong': dict(sleeve=[(-1, 0xaebac3), (.55, 0x5c7891)], trim=(.55, 0xa6e6ff), bands=[(1.66, 1.74, 0xb9dbe6)], cuff=0x33404f, glove=0x465063, accent=0xa6e6ff),
    'sen': dict(sleeve=[(-1, 0xb3c0ba), (.6, 0x2f5a57)], trim=(.6, 0x68e4cd), bands=[(1.22, 1.32, 0x7cc4b4)], cuff=0x1e3634, glove=0x2f9186, accent=0x68e4cd),
    'cong': dict(sleeve=[(-1, 0xb56b3c)], bare=True, bands=[(.42, .60, 0x37203e), (.485, .535, 0xb5488a), (1.40, 1.45, GOLD), (1.50, 1.55, GOLD), (1.60, 1.65, GOLD)], cuff=0x38291e, glove=0x45342a, tips=0xc27a62, accent=GOLD),
    # On trial, the pilot of the robot, see art/cat.py.
    'meo': dict(sleeve=[(-1, 0x2145a8), (1.28, 0xeae0c9)], trim=(1.28, 0xe0a83f), cuff=0x5f3a1f, glove=0x99592b, accent=0xe0a83f),
    # On trial, see art/agentseven.py.
    'so7': dict(sleeve=[(-1, 0xae2f2c), (.66, 0xc08a66)], bare=True, skin=0xc08a66, open=True, bands=[(.60, .66, 0x1c6a4c)], cuff=0xe6dcc6, glove=0xc08a66),
    'so10': dict(sleeve=[(-1, 0x74b3df), (.66, 0xd0a283)], bare=True, skin=0xd0a283, open=True, bands=[(.50, .57, 0xe9b53a)], cuff=0xf1f3f2, glove=0xd0a283),
}


def folds():
    h = -.0018 * FOLDS + .0007 * STROKE * SLEEVE - .0012 * step(.010, .002, abs(A % 1 - .30)) * SLEEVE
    pad = step(.5, .44, abs(U - .45)) * step(.50, .53, G) * step(.72, .69, G) * BACK * HAND
    h = h + .0012 * pad + .0005 * noise(U + G * .4, V, 5, 40, 5) * HAND
    for k in (.33, .5, .67): h = h - .0008 * HAND * BACK * step(.02, .004, abs(U - k)) * step(.36, .4, G) * step(.52, .5, G)
    # A pixel is about 0.65 mm of cloth.
    dy, dx = np.gradient(h, .00065); n = np.stack([-dx, dy, np.ones_like(h)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
    rough = np.where(SLEEVE, .86, np.where(HAND, .68, .6))
    return np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough], 2)


def guide():
    with open(os.path.join(OUT, 'arms.json')) as f: raw = gzip.decompress(base64.b64decode(''.join(json.load(f))))
    size, = struct.unpack('<I', raw[:4]); head = json.loads(raw[4:4 + size]); part = head['near']; at = 4 + size
    uv = np.frombuffer(raw, '<u2', part['uv'][1], at + part['uv'][0]).reshape(-1, 2) / 65535; ix = np.frombuffer(raw, '<u2', part['i'][1], at + part['i'][0]).reshape(-1, 3)
    im = Image.new('RGB', (SIZE * 2, SIZE * 2), 0x2b2b2b); d = ImageDraw.Draw(im); k = SIZE * 2
    for t in ix[:len(ix) // 2]: d.polygon([(uv[v][0] * k, (1 - uv[v][1]) * k) for v in t], outline=(125, 135, 145))
    for s, name in ((0, 'shoulder'), (1, 'elbow'), (2, 'wrist')): y = (s + .2) / 2.2 * k; d.line([(0, y), (k / 2, y)], (255, 170, 60), 4); d.text((12, y - 48), name, (255, 170, 60), font_size=38)
    for x, y, name in ((.53, .425, 'back of hand'), (.77, .425, 'palm'), (.53, .585, 'cuff'), (.53, .705, 'strap')): d.text((x * k, y * k), name, (255, 170, 60), font_size=38)
    im.quantize(16).save(os.path.join(HERE, 'arms_guide.png'), optimize=True)


def save(a, name, **how): Image.fromarray((a * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), method=6, exact=True, **how); print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


def paint(id): save(picture(LOOKS[id]), f'{id}_arm.webp', quality=84)


if __name__ == '__main__':
    names = sys.argv[1:]
    with Pool(4) as pool: pool.map(paint, names or LOOKS)
    if not names: save(folds(), 'arms_n.webp', quality=88); guide()
