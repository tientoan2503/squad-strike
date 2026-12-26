"""Paints the map materials: flat areas of colour laid down in broad strokes, a few clean details, light picked out along edges.

  Blender -b --factory-startup -P art/paint.py -- [names...]

Writes two small images per material to public/tex (TEX_OUT in the environment changes the folder). Every image repeats without a seam.
  <name>_c.webp  colour; the ones the map colours itself (TINTED) are close to white
  <name>_n.webp  normal x, normal y, roughness
Rows run from top to bottom, like the wall they are painted on.
"""
import math, os, subprocess, sys
import numpy as np

SIZE = 1024
PI_ = math.pi
Y, X = np.meshgrid((np.arange(SIZE) + .5) / SIZE, (np.arange(SIZE) + .5) / SIZE, indexing='ij')


def rgb(c): return np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(a) > np.ndim(t) or np.ndim(b) > np.ndim(t) else t)


# ---------------------------------------------------------------- brushes

def noise(fx, fy, seed, octaves=1):
    """Smooth noise with fx by fy cells, 0..1."""
    r, out, total = np.random.default_rng(seed), 0, 0
    for o in range(octaves):
        nx, ny, k = fx << o, fy << o, .5 ** o
        g = r.random((ny, nx)); x, y = X * nx - .5, Y * ny - .5
        i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        q = lambda a, b: g[b % ny, a % nx]
        out = out + k * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v); total += k
    return out / total


def strokes(n, length, width, angle, seed, wobble=.25, bristle=.35, start=.5):
    """A surface covered in overlapping brush strokes, each with its own value 0..1. length and width are shares of the image; angle in degrees, 0 along x."""
    r, out = np.random.default_rng(seed), np.full((SIZE, SIZE), float(start))
    for _ in range(n):
        L, W = length * r.uniform(.6, 1.3) * SIZE / 2, width * r.uniform(.6, 1.3) * SIZE / 2
        a = math.radians(angle) + r.normal(0, wobble); co, si = math.cos(a), math.sin(a)
        R = int(abs(co) * L + abs(si) * W) + 2, int(abs(si) * L + abs(co) * W) + 2
        cx, cy = r.integers(SIZE, size=2); dy, dx = np.mgrid[-R[1]:R[1] + 1, -R[0]:R[0] + 1]
        p, q = (dx * co + dy * si) / L, (dy * co - dx * si) / W
        hair = np.interp(q, np.linspace(-1, 1, 24), r.random(24))
        k = step(1, .72, abs(p) + hair * bristle * .6) * step(1, .8, abs(q)) * r.uniform(.45, .9) * (1 - bristle * .5 * hair)
        at = np.ix_((cy + np.arange(-R[1], R[1] + 1)) % SIZE, (cx + np.arange(-R[0], R[0] + 1)) % SIZE)
        out[at] += (r.random() - out[at]) * k
    return out


def ramp(v, *colours):
    """Colours for values 0..1, blended in soft bands so that areas stay flat."""
    v = np.clip(v, 0, 1) * (len(colours) - 1); i = np.minimum(v.astype(int), len(colours) - 2); c = np.array([rgb(q) for q in colours])
    return mix(c[i], c[i + 1], step(.18, .82, v - i))


def grid(cols, rows, shift=0.0, jitter=0.0, seed=0):
    """Cells of a wall or floor. Returns a random number per cell and the distances to the vertical and horizontal joints, in shares of the image."""
    r = np.random.default_rng(seed); j = np.floor(Y * rows).astype(int); x = X * cols + (j % 2) * shift; i = np.floor(x).astype(int)
    lean = r.normal(0, jitter, (rows, cols)) if jitter else np.zeros((rows, cols)); u = x - i
    a, b = lean[j, i % cols], lean[j, (i + 1) % cols]
    return r.random((rows, cols))[j, i % cols], np.minimum(abs(u - a), abs(1 + b - u)) / cols, np.minimum(Y * rows - j, j + 1 - Y * rows) / rows, Y * rows - j


# ---------------------------------------------------------------- materials: colour 0..1, height in pixels, roughness

def paint():
    """2.2 m of lacquered metal: broad upright strokes, nothing else, so that corrugations and seams of the models read."""
    v = strokes(500, .55, .12, 90, 61, wobble=.05, bristle=.2) * .5 + noise(2, 2, 62, 2) * .5
    return ramp(v, 0xcfcfcf, 0xd8d8d8, 0xe1e1e1, 0xe9e9e9), v * .5, .50 + .12 * v


def plank():
    """1.8 m, nine upright boards with the grain suggested by a few long strokes."""
    r = np.random.default_rng(91); k = 9; i = np.floor(X * k).astype(int); d = np.minimum((X * k) % 1, 1 - (X * k) % 1) / k
    v = strokes(900, .60, .014, 90, 92, wobble=.02, bristle=.5) * .55 + r.random(k)[i] * .45
    c = ramp(v, 0x9a7350, 0xa9805a, 0xb58c65, 0xc19a72); gap = step(.0036, .0018, d); lip = step(.0085, .0042, d) * (1 - gap)
    return mix(mix(c, c * 1.12, lip * .8), rgb(0x5f4430), gap), step(.002, .007, d) * 3 + v, .74 + .1 * v


def star(x, y): return np.minimum(np.maximum(abs(x), abs(y)), (abs(x) + abs(y)) * .7071)

def zellige():
    """0.75 m, two by two glazed star tiles. Grey pieces take the map's colour, the others keep their own."""
    i, j = np.floor(X * 2).astype(int), np.floor(Y * 2).astype(int); x, y = (X * 2) % 1 - .5, (Y * 2) % 1 - .5; d = star(x, y); q = (.5 - abs(x) + .5 - abs(y)) * .7071; r = np.random.default_rng(121).random((2, 2, 5))[j, i]
    v = strokes(700, .10, .04, 45, 122, wobble=1.5) - .5; cream, ochre = rgb(0xf6e6c0), rgb(0xe6a63c); g = lambda k: np.full(3, k)
    ray = np.minimum(abs(x), abs(y)); c = mix(cream * np.ones((SIZE, SIZE, 3)), g(.62), step(.076, .070, ray) * step(.30, .31, d))
    for size, col, n in ((.32, g(.86), 0), (.215, cream, 1), (.125, g(.55), 2), (.055, ochre, 3)): c = mix(c, col * (1 + (r[..., n] - .5) * .14)[..., None], step(size + .003, size - .003, d))
    c = mix(c, g(.80), step(.163, .157, q)); c = mix(c, ochre, step(.078, .072, q))
    edge = np.minimum.reduce([abs(d - s) for s in (.32, .215, .125, .055)] + [abs(q - .16), abs(q - .075)] + [np.where(d > .32, abs(ray - .073), 1)]); joint = step(.0095, .0045, edge)
    c = mix(c * (1 + v * .16)[..., None], rgb(0xcdbd9a), joint); lit = step(.022, .010, edge) * (1 - joint)
    return c * (1 + lit * .07)[..., None], step(.004, .016, edge) * 4 + v * .8, .34 + .5 * joint + .06 * v

TINTED = {'paint'}
ALL = dict(paint=paint, plank=plank, zellige=zellige)


def save(a, path, q):
    a = np.round(np.clip(a, 0, 1) * 255).astype(np.uint8); ppm = path + '.ppm'
    with open(ppm, 'wb') as f: f.write(b'P6\n%d %d\n255\n' % (a.shape[1], a.shape[0]) + a.tobytes())
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', ppm, '-o', path], check=True, env=os.environ | dict(PATH='/opt/homebrew/bin:/usr/local/bin:' + os.environ.get('PATH', '')))
    os.remove(ppm)


if __name__ == '__main__':
    out = os.environ.get('TEX_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex')
    os.makedirs(out, exist_ok=True)
    for name in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) or ALL:
        c, h, rough = ALL[name]()
        nx, ny = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; k = np.sqrt(nx * nx + ny * ny + 1)
        save(c, f'{out}/{name}_c.webp', 84)
        save(np.stack([nx / k * .5 + .5, ny / k * .5 + .5, np.broadcast_to(rough, h.shape)], -1), f'{out}/{name}_n.webp', 86)
        print(name, 'mean', c.mean((0, 1)).round(2), flush=True)
