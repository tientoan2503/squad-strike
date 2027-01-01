"""LS-20, on trial in place of Ong Vàng, from a model of someone else:
  "Cyberpunk light auto gun" (https://sketchfab.com/3d-models/cyberpunk-light-auto-gun-4a87c7587a824786a7e8eda2036e0665) by Léonard_Doye / Leoskateman, licensed under CC-BY-4.0.
Here it is made lower and slimmer with a steeper grip and a narrower stock; the side handles, the iron sights and the emblem are gone, a sight, a rail and number plates are new, and it is painted anew. Run with
  Blender -b --factory-startup -P art/smg2.py -- <light-auto-gun.glb>     writes dev/guns_new/smg2.json and three textures.
See it in the list of guns on /dev/, or with /dev/guns.html?guns=smg,smg2
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy
from mathutils import Vector
from gunkit import *
from guns import BASE, shell, rail, reflex, tube

PAINTS = BASE | dict(shell=shell(0xe2a51c), frame=dict(c=0x34373b, r=.58, m=.05, wear=.30, under=0x6b7178, edge=.45, grain=.08), accent=shell(0xf4ead0, wear=.2), bare=dict(c=0x868c92, r=.36, m=.85, wear=.2, under=0xc4c8cc, scr=.7))
TINTS = list(PAINTS)
SIZE = .335
# Pieces are told apart by how many points they have and in what order they come.
MAG, HANDLES, BODY, PAD = 'mag', ('handle0', 'handle1'), 'body', 'pad'


def pieces(path):
    """name -> points, faces, uv per corner. In the axes of the model."""
    bpy.ops.import_scene.gltf(filepath=path)
    out = []
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        me = o.data
        v, f = np.array([o.matrix_world @ p.co for p in me.vertices]), [tuple(p.vertices) for p in me.polygons]
        uv = np.empty(len(me.loops) * 2)
        me.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        _, weld = np.unique(np.round(v, 4), axis=0, return_inverse=True)
        weld = weld.ravel()
        root = np.arange(weld.max() + 1)
        def find(a):
            while root[a] != a:
                root[a] = root[root[a]]
                a = root[a]
            return a
        for q in f:
            for b in q[1:]: root[find(weld[q[0]])] = find(weld[b])
        own, first = np.array([find(weld[q[0]]) for q in f]), np.cumsum([0] + [len(q) for q in f])
        for k in np.unique(own):
            fs = [i for i in np.nonzero(own == k)[0] if len(set(weld[list(f[i])])) > 2]
            if not fs: continue
            used = sorted({a for i in fs for a in f[i]})
            at = {a: j for j, a in enumerate(used)}
            out.append((o.name, len(used), v[used], [[at[a] for a in f[i]] for i in fs], np.concatenate([uv[first[i]:first[i + 1]] for i in fs])))
        bpy.data.objects.remove(o)
    return out


def frame(P):
    """The model stands a little askew. Returns the middle and the axes x (right), f (ahead), u (up), read from the twins on either side and from the stock's rods."""
    twins = [[p for p in P if p[1] == n and '007' in p[0]] for n in (209, 111)]
    mean = lambda p: p[2].mean(0)
    pairs = [sorted(t, key=lambda p: mean(p)[0]) for t in twins]
    x = sum((mean(a) - mean(b)) / np.linalg.norm(mean(a) - mean(b)) for a, b in pairs)   # the model looks along -y, so its right is -x
    rod = pairs[1][0][2]
    f = np.linalg.svd(rod - rod.mean(0), full_matrices=False)[2][0]
    f = f if f[1] < 0 else -f
    f /= np.linalg.norm(f)
    x -= f * (x @ f)
    x /= np.linalg.norm(x)
    return sum(mean(a) + mean(b) for a, b in pairs) / 4, np.stack([x, f, np.cross(x, f)])


def shaped(p):
    """Our own proportions: x, f, u in metres, the grip at the origin where every gun has it."""
    x, f, u = np.array(p, float).T
    x = x + .0095 * f - .0004                                           # the last bit of its turn
    ahead = step(.070, .150, f)
    low = np.minimum(u - .030, 0)
    f = f + (1 - ahead) * -low * .20 * step(-.26, -.12, f)             # a steeper grip
    u = np.where(u > .030, .030 + (u - .030) * .70, .030 + low * (1 - .38 * ahead))
    f = np.where(f < -.110, -.110 + (f + .110) * 1.02, f)               # the stock ends where that of the old one does
    return np.stack([x * .92, f, u], 1)


def slim(p):
    """The butt was as wide as a hand is long and filled a corner of the first-person view."""
    x, f, u = p.T
    return np.stack([(x - .004) * .40, f, .094 + (u - .112) * .74], 1)


def short(p):
    """The magazine reached to the top of the gun. Its hidden end is pushed down along the grip, so that it is not as long as an arm when it comes out."""
    x, f, u = p.T
    v = np.where(u > -.045, -.045 + (u + .045) * .42, u)
    return np.stack([x, f - (u - v) * .55, v], 1)


def darkness(image):
    """How dark the grooves and holes of the old paint are. Its emblem and stains are left out."""
    n = image.size[0]
    a = np.empty(n * n * 4, np.float32)
    image.pixels.foreach_get(a)
    a = a.reshape(-1, 4)
    r, g, b = a[:, 0], a[:, 1], a[:, 2]
    light = r * .3 + g * .59 + b * .11
    lime = np.median(light[(g > .5) & (b < .35)])
    teal = (b > r + .12) & (g > r + .12)
    d = step(.30, .75, 1 - light / lime) * ~teal
    out = bpy.data.images.new('ink', n, n, is_data=True)
    a[:, :3] = d[:, None]
    a[:, 3] = 1
    out.pixels.foreach_set(a.ravel())
    out.pack()
    return out, a[:, 0].reshape(n, n)


def put(g, name, piece, place, mat, group='body'):
    _, _, v, f, uv = piece
    def make(level):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(q) for q in place(v)], [], f)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
        me.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', np.full(len(f), TINTS.index(mat), np.int32))
        o = link(me, f'{name}_{level}')
        w = o.modifiers.new('weld', 'WELD')
        w.merge_threshold = 1e-5
        o = applied(o)
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        o.data.set_sharp_from_angle(angle=math.radians(40))
        m = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        return applied(o)
    p = Part()
    p.name, p.mat, p.group, p.uvk, p.wear, p.lo, p.hi = name, mat, group, 1, 1, make('lo'), make('hi')
    g.parts.append(p)
    return p


def smg2(path):
    P = pieces(path)
    mid, axes = frame(P)
    local = lambda v: (np.asarray(v) - mid) @ axes.T * SIZE
    trigger = local(next(p for p in P if p[1] == 48)[2])
    shift = np.array([0, .040 - trigger[:, 1].mean(), .004 - trigger[:, 2].mean()])
    place = lambda v: shaped(local(v) + shift)
    box_ = lambda p: (place(p[2]).min(0).round(3).tolist(), place(p[2]).max(0).round(3).tolist())
    zero = (0, 0, 0)
    g = Gun('smg2', muzzle=zero, gripL=zero, home=zero, sight=zero)
    images = {i.name: i for i in bpy.data.images}
    g.relief = images['Image_2']
    g.relief.colorspace_settings.name = 'Non-Color'
    g.ink, _ = darkness(images['Image_0'])
    g.gap = .0030
    seen, muzzles, body = {}, [], None
    for p in sorted(P, key=lambda p: -p[1]):
        obj, n = p[0], p[1]
        k = seen[(obj[-3:], n)] = seen.get((obj[-3:], n), -1) + 1
        print('   ', obj, n, *box_(p), flush=True)
        if '004' in obj: put(g, 'mag', p, lambda v: short(place(v)), 'frame', 'mag')
        elif '006' in obj: put(g, f'handle{k}', p, place, 'bare', 'bolt')
        elif n == 756:
            body = place(p[2])
            put(g, 'hull', p, place, 'shell')
        elif n == 322: put(g, 'pad', p, lambda v: slim(place(v)), 'rubber')
        elif n in (284, 111): put(g, f'rod{n}{k}', p, place, 'metal')
        elif n == 134:
            muzzles.append(place(p[2]))
        elif n == 48: put(g, 'trigger', p, place, 'accent')
        elif n == 80 and abs(place(p[2])[:, 0].mean()) > .015 and place(p[2])[:, 1].mean() < .2: put(g, f'switch{k}', p, place, 'metal')
        # The rest, side handles, iron sights, lamp, front rails, screws, is left out
    m = np.concatenate(muzzles)
    top = body[abs(body[:, 1] - .05) < .06][:, 2].max()
    print('    top', top, 'muzzle', m.min(0), m.max(0), flush=True)
    # Two barrels, one over the other, in a shared block with ports, and a collar where they leave the body
    a, b, tipf = m[:, 2].min() + .0105, m[:, 2].max() - .0105, .392
    for k, u in enumerate((a, b)):
        g.part(f'barrel{k}', tube([(.325, .0085), (tipf - .030, .0085), (tipf - .029, .0100), (tipf, .0100)], u), 'metal', bevel=.0008, cut=[lambda q, u=u: lathe([(tipf - .030, .0058), (tipf + .01, .0058)], u, 0, 32 if q else 12)])
    mid_ = (a + b) / 2
    g.part('collar', lambda q: prism(poly((.336, mid_ - .034, .004), (.354, mid_ - .026, .004), (.354, mid_ + .026, .004), (.336, mid_ + .040, .006)), .046, rim=.005), 'metal', bevel=.0012)
    g.part('block', lambda q: prism(poly((.362, mid_ - .0225, .004), (.386, mid_ - .0225, .004), (.386, mid_ + .0225, .004), (.362, mid_ + .0225, .004)), .0275, rim=.004), 'bare', bevel=.0010,
           cut=[lambda q, s=s: prism(s, .1) for s in [poly((c, w - .0055), (c + .0045, w - .0055), (c + .0045, w + .0055), (c, w + .0055)) for c in (.3665, .3765) for w in (a, b)]])
    rail(g, -.050, .150, top)
    sight = reflex(g, .035, top + .0062, 'ring', 0x46ff7a)
    three = lambda x, f, u: (float(x), float(u), float(-f))
    magp = [q for q in g.parts if q.name == 'mag'][0]
    mv = coords(magp.lo)
    hi = mv[mv[:, 2] > mv[:, 2].max() - .03]
    g.places.update(muzzle=three(0, tipf, mid_), sight=sight, home=three(0, hi[:, 1].mean(), hi[:, 2].mean()))
    under = body[(abs(body[:, 1] - .235) < .03)][:, 2].min()
    g.places['gripL'] = three(0, .235, under)
    # Everything of our own gets the coordinates of a flat spot in the old pictures, and a paint
    n = g.relief.size[0]
    a = np.empty(n * n * 4, np.float32)
    g.relief.pixels.foreach_get(a)
    a = a.reshape(n, n, 4)
    ink = np.empty(n * n * 4, np.float32)
    g.ink.pixels.foreach_get(ink)
    ink = ink.reshape(n, n, 4)[..., 0]
    s = 16
    flat = (abs(a[..., :3] - (.5, .5, 1)).max(2) + ink)[:n // s * s, :n // s * s].reshape(n // s, s, n // s, s).max((1, 3))
    iy, ix = np.unravel_index(flat.argmin(), flat.shape)
    spot = ((ix + .5) * s / n, (iy + .5) * s / n)
    print('    flat spot', spot, flat.min(), flush=True)
    for p in g.parts:
        for o in (p.lo, p.hi):
            if 'UVMap' in o.data.uv_layers: continue
            o.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.tile(spot, len(o.data.loops)))
            o.data.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', np.full(len(o.data.polygons), TINTS.index(p.mat), np.int32))
    # Honey above the old panel line, charcoal below
    g.swap('shell', 'frame', lambda f, u, x: u < np.interp(f, (-.12, .05, .07, .24, .26, .40), (.046, .046, .050, .050, .058, .058)), 'hull')
    # What it keeps of the old one: the stripes and the number
    g.paint('frame', lambda f, u, x: (u > .040) & ((f > .318) | ((np.floor((f + u * .8 - .285) / .0125) % 2 == 0) & (f + u * .8 > .285) & (f + u * .8 < .3475))), 'hull')
    g.text('09', .036, .0700, .0190, 'l', 'frame', 'hull')
    g.text('09', .012, .0700, .0190, 'r', 'frame', 'hull')
    print('   ', {k: [round(c, 3) for c in v] for k, v in g.places.items()}, flush=True)
    return g


if __name__ == '__main__':
    here, path = os.path.dirname(os.path.abspath(__file__)), sys.argv[sys.argv.index('--') + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.world = bpy.data.worlds.new('w')
    bpy.context.scene.world.light_settings.distance = .12
    g = smg2(path)
    for o in list(bpy.data.objects):
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    export(g, PAINTS, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'dev', 'guns_new'), int(os.environ.get('GUN_SIZE') or 1024), far=1500)
