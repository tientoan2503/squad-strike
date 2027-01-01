"""The pilot of the robot, on trial, from a model of someone else:
  "Cat with jet pack" (https://sketchfab.com/3d-models/cat-with-jet-pack-9afc8fd58c0d4f7d827f2007d6ac1e80) by Muru, licensed under CC-BY-4.0,
  after a drawing by Su Jian (https://www.artstation.com/artwork/Dxyyg9).
Here it is another person: no jet pack, no sword, no eight-sided badge, short ears, ginger fur, a moustache, a cog on the chest and other clothes: the coat is a short jacket, the legs are longer, and the boots have shafts.
Everything below the belt is in shapes of its own (`legs`), left out while the cat sits in the robot.

  python art/cat.py <cat_with_jet_pack.glb>      writes dev/cat/cat.json and three pictures for each of its two materials

y up, z to the front, as in the game; the size stays that of the model: 0.34 from where its feet were to the top of the helmet; ours are DOWN lower. dev/robotcat.ts reads it.
"""
import base64, gzip, io, json, os, struct, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'cat')
SIZE = 1024
BONES = ['hips', 'spine', 'torso', 'neck', 'head'] + [n + s for s in '01' for n in ('shoulder', 'upper', 'elbow', 'fore', 'wrist', 'hand', 'groin', 'thigh', 'knee', 'shin', 'foot')]
B = {n: i for i, n in enumerate(BONES)}
# What stays, by the start of its name, and what it is
KEEP = {'eyes_': 'eye', 'head_': 'fur', 'jacket_part': 'patch', 'jacket_low': 'coat', 'scarf1': 'scarf', 'scarf2': 'scarf', 'hand1': 'glove', 'hand2': 'glove', 'hand3': 'glove', 'hand4': 'glove',
        'hat1': 'helmet', 'glasses_belt': 'strap', 'glasses_fastener': 'brass', 'glasses_low': 'goggles', 'glasses_skin': 'goggles', 'glasses_cube2': 'brass', 'glasses_cube5': 'brass',
        'bag_belt_center': 'strap', 'bag_fastener': 'brass', 'bag_l_': 'strap', 'bag_r_': 'strap', 'bag_ring': 'brass',
        'pants': 'trousers', 'shoes': 'boot', 'belt_low': 'strap', 'belt_fastener': 'brass'}
LEGS = ('pants', 'shoes', 'belt_')
HEAD = ('eyes_', 'head_', 'hat', 'glasses')
MID, TURN = .007, np.radians(25)          # the middle of the face; the body of the model is turned away from it by this much
REACH = .45                               # how much longer the arms are than those of the model: they have to get to the levers
SHOULDER, ELBOW, WRIST = (.060, .150, 0), (.083, .113 - .017 * REACH, 0), (.090, .076 - .054 * REACH, .002)
FLOOR = .050                              # nothing but the coat and the legs is kept below
HEM = .060                                # the coat ends here
CROTCH, LONG, DOWN = .056, 1.95, .056     # below the first the trousers are this much longer; how far down the soles go
HIP, KNEE, ANKLE = (.034, .046, 0), (.036, .006, .003), (.034, -.034, -.002)


def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (np.asarray(b) - a) * np.asarray(t)[..., None]
def lum(c): return c @ np.array([.3, .59, .11])


def read(path):
    raw = open(path, 'rb').read()
    n, = struct.unpack('<I', raw[12:16])
    j, blob = json.loads(raw[20:20 + n]), raw[20 + n + 8:]
    def view(i): v = j['bufferViews'][i]; return blob[v.get('byteOffset', 0):][:v['byteLength']], v.get('byteStride')
    def get(i):
        a = j['accessors'][i]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        data, stride = view(a['bufferView']); size = np.dtype(t).itemsize * w; stride = stride or size
        x = np.frombuffer(data, np.uint8, stride * (a['count'] - 1) + size, a.get('byteOffset', 0))
        rows = np.lib.stride_tricks.as_strided(x, (a['count'], size), (stride, 1))
        return np.ascontiguousarray(rows).view(t).reshape(-1, w)
    out = []
    def walk(i, m):
        o = j['nodes'][i]
        if 'matrix' in o: m = m @ np.array(o['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = o.get('rotation', (0, 0, 0, 1)); r = np.eye(4)
            r[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(o.get('scale', (1, 1, 1)))
            r[:3, 3] = o.get('translation', (0, 0, 0)); m = m @ r
        if 'mesh' in o:
            for p in j['meshes'][o['mesh']]['primitives']:
                A = p['attributes']; nm = np.linalg.inv(m[:3, :3]).T
                v = get(A['POSITION']) @ m[:3, :3].T + m[:3, 3]; q = get(A['NORMAL']) @ nm.T
                out.append(dict(name=j['meshes'][o['mesh']].get('name', o.get('name', '')), mat=j['materials'][p['material']], p=v, n=q / np.linalg.norm(q, axis=1, keepdims=True), uv=get(A['TEXCOORD_0']).astype(float), t=get(p['indices']).reshape(-1, 3).astype(int)))
        for c in o.get('children', []): walk(c, m)
    for i in j['scenes'][j.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    def picture(i): return np.asarray(Image.open(io.BytesIO(view(j['images'][j['textures'][i]['source']]['bufferView'])[0])).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)) / 255.
    return out, picture


def spin(x, a): c, s = np.cos(a), np.sin(a); return np.stack([c * x[:, 0] + s * x[:, 2], x[:, 1], -s * x[:, 0] + c * x[:, 2]], 1)


def unfold(o):
    """Half of the model wears the other half's place on the picture, one picture further along. Brings it back."""
    n = o['t'].ravel(); shift = np.floor(o['uv'][o['t']].mean(1) + 1e-6).repeat(3, 0)
    for k in ('p', 'n'): o[k] = o[k][n]
    o['uv'], o['t'] = o['uv'][n] - shift, np.arange(len(n)).reshape(-1, 3)
    key = np.round(np.column_stack([o['p'] * 1e5, o['n'] * 500, o['uv'] * 1e4])).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    for k in ('p', 'n', 'uv'): o[k] = o[k][first]
    o['t'] = inv.ravel().reshape(-1, 3)


def sleeves(p, t):
    """How much of every point of the coat belongs to an arm. Below the armpit sleeves and trunk are apart; above it one runs into the other."""
    _, weld = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_inverse=True); weld = weld.ravel(); n = weld.max() + 1
    y, x = np.zeros(n), np.zeros(n); y[weld], x[weld] = p[:, 1], p[:, 0]
    e = np.unique(np.sort(np.concatenate([weld[t[:, [0, 1]]], weld[t[:, [1, 2]]], weld[t[:, [2, 0]]]]), 1), axis=0); root = np.arange(n)
    low = e[(y[e] < .129).all(1)]
    while True:
        old = root.copy(); np.minimum.at(root, low[:, 0], root[low[:, 1]]); np.minimum.at(root, low[:, 1], root[low[:, 0]])
        if (old == root).all(): break
    far = np.bincount(root, abs(x), n) / np.maximum(np.bincount(root, minlength=n), 1)
    k, fixed = (far[root] > .06).astype(float), (y < .129) | (abs(x) < .030)
    k[abs(x) < .030] = 0; free = ~fixed; k[free] = .5; count = np.maximum(np.bincount(e.ravel(), minlength=n), 1)
    for _ in range(400): k[free] = ((np.bincount(e[:, 0], k[e[:, 1]], n) + np.bincount(e[:, 1], k[e[:, 0]], n)) / count)[free]
    return k[weld]


def tip(o):
    """The goggles sit higher on the forehead, so that the brows show."""
    a = -.20; c, s = np.cos(a), np.sin(a)
    for k, m in (('p', np.array([0, .265, -.005])), ('n', 0)):
        q = o[k] - m; o[k] = np.stack([q[:, 0], c * q[:, 1] - s * q[:, 2], s * q[:, 1] + c * q[:, 2]], 1) + m


def ears(p):
    """Little more than half as long, and wider for it. Everything under the helmet stays."""
    x, y, z = p[:, 0].copy(), p[:, 1].copy(), p[:, 2].copy()
    s, up = np.sign(x), np.maximum(y - .262, 0) * step(.045, .06, abs(x))
    k = step(0, .05, up)
    root = .076
    x = np.where(up > 0, s * (root + (abs(x) - root) * (1 - .22 * k) + up * .02), x)
    return np.stack([x, y - up * .44 * k, z], 1)


def limbs(o):
    """A short jacket, longer legs, larger boots."""
    p, n, kind = o['p'], o['n'], o['kind']
    if kind == 'coat':
        low = (p[:, 1] < HEM) & (o['arm'] < .5); p[low, 1] = HEM + (p[low, 1] - HEM) * .10
    if kind == 'trousers':
        low = p[:, 1] < CROTCH; p[low, 1] = CROTCH + (p[low, 1] - CROTCH) * LONG; n[low, 1] /= LONG
        # Narrower towards the boots, and the legs well apart
        s = np.where(p[:, 0] < 0, -1, 1); k = step(.040, -.022, p[:, 1])
        p[:, 0] = np.where(k > 0, s * (HIP[0] + (abs(p[:, 0]) - HIP[0]) * (1 - .28 * k)), p[:, 0]); p[:, 2] *= 1 - .36 * k
        o['n'] = n / np.linalg.norm(n, axis=1, keepdims=True)
    if kind == 'boot':
        s = np.where(p[:, 0] < 0, -1, 1); mid = np.array([.034, 0, .007]); q = np.stack([abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
        q = mid + (q - mid) * [1.22, 1.35, 1.32]; p[:] = np.stack([q[:, 0] * s, q[:, 1] - DOWN, q[:, 2]], 1)


def weigh(o):
    """Which bones carry every point."""
    p, w = o['p'], np.zeros((len(o['p']), len(BONES)))
    if o['on']: w[:, B['head']] = 1; return w
    if o['kind'] == 'scarf':
        k = step(.165, .20, p[:, 1]); w[:, B['torso']], w[:, B['neck']] = 1 - k, k; return w
    side = (p[:, 0] > 0).astype(int); x, y = abs(p[:, 0]), p[:, 1]
    if o['name'].startswith('belt_'): w[:, B['hips']] = 1; return w
    if o['kind'] in ('trousers', 'boot'):
        down = lambda top, end: step(top, end, y)
        for i in (0, 1):
            k = (side == i) * 1.
            if o['kind'] == 'boot': w[:, B[f'foot{i}']] += k; continue
            leg = down(.062, .030) * step(.0, .012, x); shin = down(KNEE[1] + .014, KNEE[1] - .014); bent = 1 - abs(shin * 2 - 1)
            w[:, B[f'thigh{i}']] += k * leg * np.where(shin < .5, 1 - bent, 0); w[:, B[f'knee{i}']] += k * leg * bent; w[:, B[f'shin{i}']] += k * leg * np.where(shin >= .5, 1 - bent, 0)
        w[:, B['hips']] += 1 - w.sum(1); return w
    arm = np.ones(len(p)) if o['kind'] == 'glove' or o['kind'] == 'patch' else o['arm'] if 'arm' in o else np.zeros(len(p))
    S, E, W = (np.array(q) for q in (SHOULDER, ELBOW, WRIST))
    def along(a, b): d = b[:2] - a[:2]; return ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d)
    top, low = along(S, E), along(E, W)
    root = step(-.35, .35, top); fore = step(-.45, .35, low); hand = step(.75, 1.15, low)
    for i in (0, 1):
        k = arm * (side == i)
        w[:, B[f'shoulder{i}']] += k * (1 - root) * .6; w[:, B['torso']] += k * (1 - root) * .4
        bent = 1 - abs(fore * 2 - 1)
        w[:, B[f'upper{i}']] += k * root * np.where(fore < .5, 1 - bent, 0); w[:, B[f'elbow{i}']] += k * root * bent
        w[:, B[f'fore{i}']] += k * root * np.where(fore >= .5, 1 - bent, 0) * (1 - hand); w[:, B[f'hand{i}']] += k * root * np.where(fore >= .5, 1 - bent, 0) * hand
    low = step(.092, .064, y) * (o['kind'] == 'coat')
    w[:, B['torso']] += (1 - arm) * (1 - low); w[:, B['hips']] += (1 - arm) * low
    return w / w.sum(1, keepdims=True)


def draw(parts, picks):
    """For every pixel of a material: which part it belongs to and where on it that is."""
    who, at = np.full((SIZE, SIZE), -1), np.zeros((SIZE, SIZE, 4))
    for i in picks:
        o = parts[i]; uv = o['uv'] * SIZE - .5; q = np.column_stack([o['p'], o.get('arm', np.zeros(len(o['p'])))])
        for t in o['t']:
            a, b, c = uv[t]; lo, hi = np.floor(uv[t].min(0)).astype(int), np.ceil(uv[t].max(0)).astype(int) + 1
            d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(d) < 1e-9 or (hi - lo).max() > SIZE * .8: continue
            lo, hi = np.maximum(lo, 0), np.minimum(hi, SIZE)
            Y, X = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]
            v = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d; w = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d
            on = (v > -.02) & (w > -.02) & (v + w < 1.02)
            who[Y[on], X[on]] = i; at[Y[on], X[on]] = (1 - v[on] - w[on])[:, None] * q[t[0]] + v[on][:, None] * q[t[1]] + w[on][:, None] * q[t[2]]
    for _ in range(6):
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            near = np.roll(who, d, ax); new = (who < 0) & (near >= 0); who[new] = near[new]; at[new] = np.roll(at, d, ax)[new]
    return who, at


GINGER, STRIPE, CREAM = (.88, .50, .19), (.55, .23, .07), (.98, .93, .83)
IVORY, BLUE, RED, GOLD, TAN = (.92, .88, .79), (.13, .27, .66), (.80, .13, .10), (.93, .66, .24), (.60, .35, .17)
SAND, BARK = (.66, .52, .34), (.40, .21, .10)


def paint(kind, c, s, at):
    """New colour, roughness and metal for the pixels of one kind. c: old colour, s: old roughness and metal."""
    x, y, z, arm = at.T; L = lum(c); mid = np.median(L); r, m = s[:, 0].copy(), s[:, 1].copy()
    shade = np.clip(L / max(mid, .02), .25, 1.7)[:, None]
    flat = lambda col, k=1.: np.array(col) * shade ** k
    if kind == 'fur':
        pale, pink = step(.52, .66, L), step(.10, .22, c[:, 0] - c[:, 1])
        ax = abs(x)
        wave = np.sin((y * 1.0 + ax * .55 - z * .25) * 330 + 1.6 * np.sin(z * 60) + 1.2 * np.sin(ax * 90))
        n = flat(GINGER, .9)
        n = mix(n, STRIPE, step(.35, .75, wave) * .75 * step(.022, .036, ax) * (y < .262))
        n = mix(n, flat(CREAM, .35), step(.200, .190, y) * step(.040, .024, ax) * step(.02, .04, z)); n = mix(n, np.array((1.0, .66, .33)), pale * .8)
        n = mix(n, c * np.array([1.05, .80, .72]), pink * (1 - pale) * (y > .25)); n = mix(n, (.72, .27, .25), step(.0115, .0095, np.hypot(x, (y - .211) * 1.5)) * step(.062, .064, z)); n = mix(n, c, step(.22, .13, L))
        return n, np.maximum(r, .6), m * 0
    if kind == 'eye':
        n = mix(c, np.stack([c[:, 2] * .55, c[:, 1] * 1.25, c[:, 0] * .70], 1), step(.15, .35, c[:, 0] - c[:, 2])); return n, r * .4, m * 0
    if kind == 'coat':
        n = flat(BLUE, .85); cuff = arm * step(.1045, .1035, y); edge = arm * step(.0022, .0012, abs(y - .104)); hood = step(.163, .165, y); line = np.maximum(step(.0022, .0012, abs(y - .164)), (1 - arm) * step(HEM + .0035, HEM + .0025, y))
        n = mix(n, flat(IVORY, .5), np.maximum(cuff, hood)); return mix(n, GOLD, np.maximum(edge, line)), np.maximum(r, .65), m * 0
    if kind == 'patch': return flat(GOLD, .6), r, m * 0
    if kind == 'scarf': return flat(RED, .7), np.maximum(r, .7), m * 0
    if kind == 'trousers': return mix(flat(SAND, .8), flat(SAND, .8) * .72, step(-.016, -.022, y)), np.maximum(r, .75), m * 0
    if kind == 'boot': return mix(flat(BARK, .7), flat(IVORY, .5) * .8, step(-DOWN + .0095, -DOWN + .0085, y)), np.clip(r, .45, .7), m * 0
    if kind == 'glove': return flat(TAN, .7), np.maximum(r, .5), m * 0
    if kind == 'helmet':
        n = flat(IVORY, .55); band = step(.0125, .0115, abs(x)); line = step(.0022, .0012, abs(abs(x) - .0145))
        n = mix(mix(n, flat(RED, .55), band), GOLD, line * .9); return n, np.clip(r, .45, .8), m * 0
    if kind == 'strap': return mix(flat(TAN, .7) * .8, np.clip(L, .3, 1)[:, None] * 1.25 * np.array(GOLD), m > .6), r, m * .6
    metal = np.clip(L / .62, .35, 1.25)[:, None] * np.array(GOLD)
    if kind == 'goggles':
        glass = (c[:, 0] - c[:, 1] > .012) & (L > .5); n = np.where(glass[:, None], np.array([.16, .62, .80]) * np.clip(L / .62, .6, 1.2)[:, None], np.where((m > .5)[:, None] | (L > .3)[:, None], metal, flat(TAN, .7) * .7))
        return n, np.where(glass, .08, np.clip(r, .25, .6)), np.where(glass, 0, np.where(L > .3, .75, m * 0))
    return metal, np.clip(r, .25, .6), m * 0 + .75


def lock(path, wide, thick, rows=9, around=7):
    """A tuft: a flat pointed tube along a bent line. wide and thick in metres, at its fullest."""
    path = np.array(path, float); t = np.linspace(0, 1, rows); k = t * (len(path) - 1); u = np.linspace(0, len(path) - 1, len(path))
    c = np.stack([np.polyval(np.polyfit(u, path[:, i], len(path) - 1), k) for i in range(3)], 1)
    d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.array([0, .15, 1.]); side = np.cross(d, out); side /= np.linalg.norm(side, axis=1, keepdims=True); out = np.cross(side, d)
    fat = np.sin(np.pi * np.clip(t * .82 + .18, 0, 1)) ** .8; a = np.arange(around) / around * 2 * np.pi
    p = c[:, None] + fat[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] * wide / 2 + np.sin(a)[None, :, None] * out[:, None] * thick / 2)
    ids = np.arange(rows * around).reshape(rows, around); q = np.roll(ids, -1, 1)
    tri = np.concatenate([np.stack([ids[:-1], ids[1:], q[:-1]], 2).reshape(-1, 3), np.stack([q[:-1], ids[1:], q[1:]], 2).reshape(-1, 3)])
    return p.reshape(-1, 3), tri


def shaft(s, rows=7, around=18):
    """The shaft of a boot, with a fold at the top. It goes up into the trouser leg."""
    y, r = np.array([-.043, -.036, -.026, -.0215, -.0205, -.0165, -.0155]), np.array([.0155, .0150, .0158, .0162, .0200, .0205, .0160]); a = np.arange(around) / around * 2 * np.pi
    p = np.stack([HIP[0] * s + np.cos(a)[None] * r[:, None], np.repeat(y[:, None], around, 1), -.001 + np.sin(a)[None] * r[:, None] * 1.08], 2).reshape(-1, 3)
    i = np.arange(rows * around).reshape(rows, around); q = np.roll(i, -1, 1)
    return p, np.concatenate([np.stack([i[:-1], i[1:], q[:-1]], 2).reshape(-1, 3), np.stack([q[:-1], i[1:], q[1:]], 2).reshape(-1, 3)])


def cog(teeth=10, r=.0165, deep=.0035, thick=.006):
    a = np.concatenate([(np.array([-.32, -.18, .18, .32]) + i) / teeth * 2 * np.pi for i in range(teeth)]); R = np.tile([r - deep, r, r, r - deep], teeth); n = len(a)
    ring = lambda rad, z: np.stack([np.cos(a) * rad, np.sin(a) * rad, np.full(n, z)], 1)
    rings = [ring(R, -thick / 2), ring(R, thick / 2 - .001), ring(R - .001, thick / 2), ring(np.full(n, r * .52), thick / 2), ring(np.full(n, r * .47), thick * .15), ring(np.full(n, 1e-5), thick * .15)]
    p, tri = np.concatenate(rings), []
    for k in range(len(rings) - 1):
        for i in range(n): j = (i + 1) % n; tri += [(k * n + i, k * n + j, (k + 1) * n + i), (k * n + j, (k + 1) * n + j, (k + 1) * n + i)]
    return p, np.array(tri)


def dome(r, h, rows=6, around=20):
    a, b = np.meshgrid(np.arange(around) / around * 2 * np.pi, np.linspace(0, np.pi / 2, rows)); p = np.stack([np.cos(a) * np.cos(b) * r, np.sin(a) * np.cos(b) * r, np.sin(b) * h], 2).reshape(-1, 3)
    i = np.arange(rows * around).reshape(rows, around); q = np.roll(i, -1, 1)
    return p, np.concatenate([np.stack([i[:-1], q[:-1], i[1:]], 2).reshape(-1, 3), np.stack([q[:-1], q[1:], i[1:]], 2).reshape(-1, 3)])


def shaded(p, t, sharp):
    """Normals: smooth where the faces round a point nearly agree, split where they do not."""
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); size = np.linalg.norm(f, axis=1); ok = size > 1e-14; t, f = t[ok], f[ok]; g = f / np.linalg.norm(f, axis=1, keepdims=True)
    at = [[] for _ in p]
    for i, k in enumerate(t):
        for v in k: at[v].append(i)
    P, N, T = [], [], np.arange(len(t) * 3).reshape(-1, 3)
    for i, k in enumerate(t):
        for v in k: near = [j for j in at[v] if g[j] @ g[i] > sharp]; n = f[near].sum(0); P.append(p[v]); N.append(n / np.linalg.norm(n))
    return np.array(P), np.array(N), T


def extras():
    """The pieces of our own: [points, normals, triangles, colour, metal, glow, bone]."""
    out = []
    def add(shape, col, bone, sharp=.6, metal=0, glow=0, move=(0, 0, 0), tilt=0):
        p, t = shape
        if tilt: c, s = np.cos(tilt), np.sin(tilt); p = np.stack([p[:, 0], c * p[:, 1] - s * p[:, 2], s * p[:, 1] + c * p[:, 2]], 1)
        P, N, T = shaded(p + np.array(move), t, sharp); out.append((P, N, T, np.tile(col, (len(P), 1)), metal, glow, bone))
    rng = np.random.default_rng(4)
    for s in (-1, 1):
        # The moustache: big locks from under the nose, out over the cheeks and up at the ends
        for i, (far, rise, drop, wide) in enumerate(((.050, .014, -.012, .0125), (.044, .002, -.017, .0125), (.035, -.012, -.018, .0115), (.022, -.022, -.013, .0095))):
            z = .0675 - i * .0006
            path = [(s * .0015, .2035 - i * .0012, z), (s * far * .38, .2035 + drop * .62, z + .0035), (s * far * .78, .2035 + drop * .75 + rise * .30, z - .010 - far * .10), (s * far, .2035 + rise, z - .017 - far * .20)]
            add(lock(path, wide, .0075), np.array((.86, .85, .84)) * (1 - .10 * i), 'head', .2)
        # Eyebrows, thick and a little wild
        for i, (far, up) in enumerate(((.044, .012), (.040, .006))):
            add(lock([(s * .013, .2470 - i * .002, .0600), (s * .026, .2505 - i * .002, .0590), (s * far, .2470 + up, .0480)], .0065, .005, 7, 6), np.array((.84, .83, .82)) * (1 - .08 * i), 'head', .2)
    for i, s in enumerate((-1, 1)): add(shaft(s), BARK, f'shin{i}', .4)
    add(cog(), GOLD, 'torso', .85, .8, 0, (0, .118, .0725), -.12)
    add(dome(.0072, .0045), (.18, .75, .95), 'torso', .3, 0, 1, (0, .118, .0735), -.12)
    return out


def main(path):
    os.makedirs(OUT, exist_ok=True)
    parts, picture = read(path); keep = []
    for o in parts:
        kind = next((k for n, k in KEEP.items() if o['name'].startswith(n)), None)
        if not kind: continue
        o['kind'], o['on'] = kind, o['name'].startswith(HEAD)
        if o['on']: o['p'] = o['p'] - np.array([MID, 0, 0])
        else: o['p'], o['n'] = spin(o['p'], -TURN), spin(o['n'], -TURN)
        unfold(o)
        if kind == 'coat': o['arm'] = sleeves(o['p'], o['t'])
        if kind in ('coat', 'glove', 'patch'): o['p'][:, 1] -= np.clip(.130 - o['p'][:, 1], 0, .054) * REACH * o.get('arm', 1)
        if o['name'].startswith('glasses'): tip(o)
        if kind == 'fur': o['p'] = ears(o['p'])
        if kind == 'helmet': o['p'][:, 1] = np.where(o['p'][:, 1] < .215, .215 - (.215 - o['p'][:, 1]) * .55, o['p'][:, 1])  # the flaps end above the scarf
        low = o['p'][o['t']][:, :, 1].max(1) > FLOOR; o['legs'] = o['name'].startswith(LEGS)
        o['t'] = o['t'][low] if kind not in ('glove', 'coat') and not o['legs'] else o['t']; limbs(o); keep.append(o)
    shapes, blob = [], b''
    def put(a, t):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4); a = np.ascontiguousarray(a).astype(t); at = [len(blob), int(a.size)]; blob += a.tobytes(); return at
    def four(w):
        ix = np.argsort(-w, 1)[:, :4]; k = np.take_along_axis(w, ix, 1); k /= k.sum(1, keepdims=True); q = np.floor(k * 255); q[:, 0] += 255 - q.sum(1); return ix, q
    names = sorted({o['mat']['name'] for o in keep})
    for m, name in enumerate(names):
        picks = [i for i, o in enumerate(keep) if o['mat']['name'] == name]; mat = keep[picks[0]]['mat']; pbr = mat['pbrMetallicRoughness']
        c, s, nor = picture(pbr['baseColorTexture']['index']), picture(pbr['metallicRoughnessTexture']['index']), picture(mat['normalTexture']['index'])
        who, at = draw(keep, picks); C, R, M = c.copy(), s[..., 1].copy(), s[..., 2].copy()
        for kind in {keep[i]['kind'] for i in picks}:
            on = np.isin(who, [i for i in picks if keep[i]['kind'] == kind])
            C[on], R[on], M[on] = paint(kind, c[on], s[on][:, 1:], at[on])
        off = who < 0; C[off] = C[~off].mean(0)
        save = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/cat{m}_{n}.webp', quality=q, method=6)
        save(C, 'c', 86); save(nor, 'n', 84); save(np.dstack([R * 0 + 1, R, M]), 'm', 74)
        for legs in (False, True):
          P, N, U, W, T, n = [], [], [], [], [], 0
          for i in picks:
            if keep[i]['legs'] != legs: continue
            o = keep[i]; used, t = np.unique(o['t'], return_inverse=True); w = weigh(o)[used]
            P.append(o['p'][used]); N.append(o['n'][used]); U.append(o['uv'][used]); W.append(w); T.append(t.reshape(-1, 3) + n); n += len(used)
          if not n: continue
          ix, k = four(np.concatenate(W)); T = np.concatenate(T)
          shapes.append(dict(pictures=m, legs=legs, p=put(np.concatenate(P), '<f4'), n=put(np.concatenate(N) * 127, 'i1'), uv=put(np.concatenate(U) * [1, -1] + [0, 1], '<f4'), b=put(ix, 'u1'), w=put(k, 'u1'), i=put(T, '<u2')))
          print(name, legs, n, 'points', len(T), 'triangles')
    kin = lambda e: (e[4], e[5], e[6].startswith('shin'))
    for metal, glow, legs in sorted({kin(e) for e in extras()}):
        P, N, C, W, T, n = [], [], [], [], [], 0
        for e in extras():
            p, nn, t, col, a, b, bone = e
            if kin(e) != (metal, glow, legs): continue
            w = np.zeros((len(p), len(BONES))); w[:, B[bone]] = 1; P.append(p); N.append(nn); C.append(col); W.append(w); T.append(t + n); n += len(p)
        ix, k = four(np.concatenate(W)); lin = np.concatenate(C) ** 2.2
        shapes.append(dict(metal=metal, glow=glow, legs=legs, p=put(np.concatenate(P), '<f4'), n=put(np.concatenate(N) * 127, 'i1'), c=put(lin, '<f4'), b=put(ix, 'u1'), w=put(k, 'u1'), i=put(np.concatenate(T), '<u2')))
    both = lambda x, y, z: [[-x, y, z], [x, y, z]]
    hand = [dict(along=[0, -1, .05], palm=[-s, 0, 0], across=[0, 0, 1]) for s in (-1, 1)]
    joints = dict(shoulder=both(*SHOULDER), elbow=both(*ELBOW), wrist=both(*WRIST), hip=both(*HIP), knee=both(*KNEE), ankle=both(*ANKLE), toe=both(.034, -DOWN + .004, .034), waist=[0, .070, 0], neck=[0, .178, 0], top=[0, .337, 0], hand=hand)
    h = json.dumps(dict(bones=BONES, joints=joints, shapes=shapes), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
    z = base64.b64encode(gzip.compress(struct.pack('<I', len(h)) + h + blob, 9, mtime=0)).decode()
    json.dump([z[i:i + 60000] for i in range(0, len(z), 60000)], open(f'{OUT}/cat.json', 'w'), separators=(',', ':'))
    print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))}, 'KB')


if __name__ == '__main__': main(sys.argv[1])
