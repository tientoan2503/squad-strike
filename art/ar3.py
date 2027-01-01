"""LA-15, on trial in place of Diều Hâu, from a model of someone else:
  "Sci-Fi AK Rifle gameready (Free)" (https://sketchfab.com/3d-models/sci-fi-ak-rifle-gameready-free-2d0d3410970d49c6865d00be15048f72) by Egor Likhachev, after a concept by Eldar Safin (https://www.artstation.com/ravenor), licensed under CC-BY-4.0.
Here the magazine is straight and short, the fore-end, the barrel and the top are lower and shorter; the iron sights, the lettering, the emblem and a dozen small pieces are gone; a muzzle, a rail, a sight and a magazine foot are new, and it is painted anew. Run with
  Blender -b --factory-startup -P art/ar3.py -- <sci-fi-ak.glb>     writes dev/guns_new/ar3.json and three textures.
See it in the list of guns on /dev/, or with /dev/guns.html?guns=ar,ar3
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy
from gunkit import *
from guns import BASE, brake, rail, shell
from smg2 import pieces

PAINTS = BASE | dict(shell=shell(0xd9d6cc, under=0x6f757b, wear=.35), frame=dict(c=0x2c3035, r=.60, m=.05, wear=.28, under=0x6b7178, edge=.45, grain=.08), accent=shell(0xd9691f, wear=.35))
TINTS = list(PAINTS)
SIZE = .27
# Pieces by their place in the order of size, largest first
MAG, HANDLE, BARREL = 2, 46, 15
LEFT_OUT = {16, 18, 20, 24, 26, 29, 33, 38, 39, 40, 41, 42, 45, 47, 49, 50, 51, 52, 53}
DARK = {5, 12, 14, 17, 21, 22, 25, 27, 28, 34, 35, 36, 37, 43, 44, 48}


def straight(v):
    """The curved magazine made straight, shorter, and a little narrower. In the axes of the model, which looks along -x."""
    X, y, z = v.T
    d = np.maximum(-.25 - z, 0)
    rear = np.interp(-z, (.263, .433, .603, .773), (.185, .128, .043, -.099))
    front = np.interp(-z, (.168, .301, .603, .70), (-.052, -.0895, -.288, -.37))
    t = (rear - X) / (rear - front)
    d = d + np.clip(t, 0, 1) * .15 * np.clip(d / .35, 0, 1)
    k = step(0, .06, d)
    return np.stack([X + ((.182 - t * .235 - .17 * d) - X) * k, y, np.where(d > 0, -.25 - d * .80, z)], 1)


def place(v):
    """Ours: x to the right, f ahead, u up, in metres, with the grip where every gun has it."""
    X, y, z = np.asarray(v, float).T
    f, u = (.449 - X) * SIZE + .040, (z + .19) * SIZE + .004
    f = np.where(f > .270, .270 + (f - .270) * .84, f)
    u = np.where(u > .085, .085 + (u - .085) * .70, u)
    return np.stack([y * SIZE * 1.06, f, u], 1)


def pictures():
    """Reads the old paint: where it is black, and how dark its grooves are. Smooths the relief where old paint was chipped, lettered or stamped."""
    im = {k: bpy.data.images[k] for k in ('Image_0', 'Image_2')}
    n = im['Image_0'].size[0]
    def read(i):
        a = np.empty(n * n * 4, np.float32)
        i.pixels.foreach_get(a)
        return a.reshape(n, n, 4)
    c, r = read(im['Image_0']), read(im['Image_2'])
    hi = c[..., :3].max(2)
    orange = (c[..., 0] - c[..., 2] > .25)
    edge = orange ^ np.roll(orange, 1, 0) | orange ^ np.roll(orange, 1, 1)
    def grown(m, k):
        for _ in range(k): m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
        return m
    band = grown(edge, 9)
    r[band, :3] = (.5, .5, 1)
    relief = bpy.data.images.new('relief', n, n, is_data=True)
    relief.pixels.foreach_set(r.ravel())
    relief.pack()
    dark = hi < .54
    wide = grown(~grown(~dark, 5), 5) & dark
    wide = ~grown(~grown(wide, 5), 5)                    # the light lines inside a black area go with it
    ink = np.where(wide, 1, np.minimum(step(.28, .72, 1 - hi), .7))
    out = bpy.data.images.new('ink', n, n, is_data=True)
    c[..., :3], c[..., 3] = ink[..., None], 1
    out.pixels.foreach_set(c.ravel())
    out.pack()
    # A spot without relief or grooves, for what is our own
    s = 16
    flat = (abs(r[..., :3] - (.5, .5, 1)).max(2) + ink).reshape(n // s, s, n // s, s).max((1, 3))
    iy, ix = np.unravel_index(flat.argmin(), flat.shape)
    return relief, out, ((ix + .5) * s / n, (iy + .5) * s / n)


def put(g, name, v, piece, mat, group='body'):
    _, _, _, f, uv = piece
    def make(level):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(q) for q in v], [], f)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
        me.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', np.full(len(f), TINTS.index(mat), np.int32))
        o = link(me, f'{name}_{level}')
        w = o.modifiers.new('weld', 'WELD')
        w.merge_threshold = 1e-5
        if level == 'lo' and len(f) > 200:
            d = o.modifiers.new('d', 'DECIMATE')
            d.ratio, d.use_collapse_triangulate = .62, True
        o = applied(o)
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        o.data.set_sharp_from_angle(angle=math.radians(38))
        m = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        return applied(o)
    p = Part()
    p.name, p.mat, p.group, p.uvk, p.wear, p.lo, p.hi = name, mat, group, 1, 1, make('lo'), make('hi')
    g.parts.append(p)


def optic(g, f, u):
    """A sight in the manner of the Soviet ones, shorter and without their magnification: a tube with a dial on top and a rubber cup, on a bracket that hangs on the left of the receiver. Returns where the eye lines up. f: middle, u: top of the rail."""
    eye, a, b = u + .046, f - .048, f + .042
    # The bore widens to the front, so that little of its wall is seen. Only the tube shows it; what sits on the tube is cut a little wider
    hole = lambda wide=0: lambda q: lathe([(a - .03, .0203 + wide), (b + .03, .0297 + wide)], eye, 0, 40)
    turned = lambda *prof: lambda q: lathe(prof, eye, 0, 40)
    # The bracket: two legs and a foot, a lever, and the cell for the lamp at its rear
    x = -.0312
    g.part('bracket', lambda q: merge(prism(poly((f + .008, u - .034), (f + .029, u - .034), (f + .025, u + .010, .005), (f + .018, eye - .004, .003), (f + .004, eye - .004, .003)), .0070, x, rim=.0014),
                                      prism(poly((f - .034, u - .034), (f - .016, u - .034), (f - .012, eye - .004, .003), (f - .022, eye - .004, .003), (f - .034, u + .010, .006)), .0070, x, rim=.0014),
                                      prism(poly((f - .034, u - .046, .005), (f + .022, u - .046, .005), (f + .030, u - .032, .004), (f + .028, u - .020), (f - .034, u - .020)), .0078, x, rim=.0016)), 'frame', bevel=.0008)
    g.part('sightlever', lambda q: prism(poly((f - .028, u - .041, .003), (f + .016, u - .041, .003), (f + .016, u - .033, .003), (f - .028, u - .032, .003)), .0045, x - .0056, rim=.0012), 'accent', bevel=.0009)
    g.part('lamp', lambda q: lathe([(f - .050, .0070), (f - .048, .0084), (f - .038, .0084), (f - .037, .0070), (f - .026, .0070)], u + .002, x, 28 if q else 14), 'metal', bevel=.0005)
    # The tube, its block in the middle, the cup for the eye and the front
    g.part('tube', turned((a - .002, .0255), (b - .024, .0277), (b - .016, .0308), (b, .0308)), 'frame', cut=[hole()], bevel=0)
    g.part('block', lambda q: bar([(x, eye + y) for x, y in ring(0, 0, .0302 / math.cos(math.pi / 8), 8, math.pi / 8)], f - .020, f + .014), 'shell', cut=[hole(.0009)], bevel=.0010)
    g.part('cup', turned((a - .004, .0268), (a - .002, .0290), (a + .005, .0290), (a + .006, .0278), (a + .009, .0278), (a + .010, .0290), (a + .014, .0290)), 'rubber', cut=[hole(.0009)], bevel=0)
    g.part('band', turned((b - .008, .0320), (b - .003, .0320)), 'accent', cut=[hole(.0015)], bevel=0)
    g.part('dials', lambda q: merge(lathe([(eye + .028, .0112), (eye + .035, .0112), (eye + .0355, .0098), (eye + .0430, .0098), (eye + .0440, .0088)], 0, 0, 32 if q else 16, axis='u', at=f - .002), lathe([(.028, .0092), (.0370, .0092), (.0380, .0082)], eye, 0, 32 if q else 16, axis='x', at=f - .002)), 'metal', bevel=.0005)
    for c in ((f + .018, u - .002), (f - .025, u - .008)): g.screw(*c, .0030, 'l', 'bracket')
    at = a + .010       # where the mark and the glass are
    g.plain('glass', 0x9fd6e8, lambda q: lathe([(at + .0010, .0226), (at + .0020, .0226)], eye, 0, 32), 0)
    def arrow(top, w, h, t):
        """A thin arrow with a rounded tip and round ends. top: how far its tip is below the point of aim."""
        k = np.linspace(0, 1, 9)[:, None]
        a0, tip, b0 = np.array([-w * .34, -h * .34]), np.zeros(2), np.array([w * .34, -h * .34])
        path = np.vstack([[-w, -h], (1 - k) ** 2 * a0 + 2 * k * (1 - k) * tip + k ** 2 * b0, [w, -h]])
        lean = math.atan2(h, w)
        end = lambda c, a: [(c[0] + t / 2 * math.cos(a + q), c[1] + t / 2 * math.sin(a + q)) for q in np.linspace(math.pi / 2, -math.pi / 2, 7)[1:-1]]
        rim = strap_line(path, t)
        n = len(path)
        rim = np.array(rim[:n] + end(path[-1], -lean) + rim[n:] + end(path[0], math.pi + lean))
        return bar([(x, eye - top + y - rim[:, 1].max()) for x, y in rim], at - .0004, at)
    g.plain('glow', 0xff5a48, lambda q: merge(arrow(0, .0024, .0031, .00062), arrow(.0054, .0015, .0019, .00050), arrow(.0083, .0015, .0019, .00050)), 0)
    def scale():
        w = .00045
        rod = lambda x0, x1, y0, y1: box(x1 - x0, y1 - y0, .0004, (x0 + x1) / 2, eye + (y0 + y1) / 2, at - .0002)
        out = []
        for s in (-1, 1):
            out += [rod(s * x - w / 2, s * x + w / 2, -h, 0) for x, h in ((.0052, .0015), (.0066, .0015), (.0080, .0015), (.0094, .0015), (.0108, .0030))]
            out.append(rod(min(s * .0122, s * .0196), max(s * .0122, s * .0196), -.0007, 0))
        out.append(rod(-.00035, .00035, -.0196, -.0140))
        # How far a standing person is, by their height between the line and the curve
        far = [(x, -.0122 + .0052 * ((x + .0134) / .0098) ** 2.2) for x in np.linspace(-.0134, -.0036, 9)]
        out.append(bar([(x, eye + y) for x, y in strap_line(far, w)], at - .0004, at))
        out += [rod(x - w / 2, x + w / 2, y, y + .0013) for x, y in far[::2]]
        out.append(rod(-.0134, -.0036, -.0138, -.0138 + w))
        return merge(*out)
    g.plain('glow', 0x0b0d10, lambda q: scale(), 0)
    return (0, eye, -(f + .010))


def ar3(path):
    P = sorted(pieces(path), key=lambda p: -np.prod(np.ptp(p[2], 0) + .002))
    zero = (0, 0, 0)
    g = Gun('ar3', muzzle=zero, gripL=zero, home=zero, sight=zero)
    g.gap = .0030
    g.black = 'frame'
    g.relief, g.ink, spot = pictures()
    at = {}
    for k, p in enumerate(P):
        if k in LEFT_OUT: continue
        v = at[k] = place(straight(p[2]) if k == MAG else p[2])
        if k == BARREL: v[:, 1] = np.where(v[:, 1] > .40, .40 + (v[:, 1] - .40) * .66, v[:, 1])
        put(g, 'mag' if k == MAG else 'handle' if k == HANDLE else f'p{k}_', v, p, 'frame' if k in DARK else 'shell', 'mag' if k == MAG else 'bolt' if k == HANDLE else 'body')
    barrel, mag, fore = at[BARREL], at[MAG], at[12]
    u, tip = (barrel[:, 2].min() + barrel[:, 2].max()) / 2, barrel[:, 1].max()
    brake(g, tip - .006, tip + .052, u, .0165, 2)
    # The foot of the magazine, along its slanted end
    low = [mag[np.argmin(mag[:, 2] + s * .9 * mag[:, 1])] for s in (1, -1)]      # front, rear
    a, b = np.array(low[1][1:]), np.array(low[0][1:])
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([d[1], -d[0]])
    a, b = a - d * .003, b + d * .003
    g.part('foot', lambda q: prism(poly(tuple(a - n * .006), (*(a + n * .010), .004), (*(b + n * .012), .004), tuple(b - n * .006)), .0375, rim=.004), 'accent', group='mag')
    g.part('knob', lambda q: merge(lathe([(-.046, .0066), (-.027, .0066)], at[HANDLE][:, 2].mean(), 0, 28 if q else 10, axis='x', at=at[HANDLE][:, 1].mean())), 'metal', group='bolt', bevel=.0010)
    # A low bridge over the top carries the rail
    top = max(at[7][:, 2].max(), at[13][:, 2].max()) - .0015
    g.part('bridge', lambda q: prism(poly((-.030, top - .012), (.214, top - .012), (.206, top + .0005, .003), (-.022, top + .0005, .003)), .0235, rim=.003), 'frame')
    rail(g, -.020, .202, top)
    g.places['sight'] = optic(g, .052, top + .0062)
    three = lambda x, f, u: (float(x), float(u), float(-f))
    g.places.update(muzzle=three(0, tip + .052, u), home=three(0, mag[mag[:, 2] > -.005][:, 1].mean(), 0), gripL=three(0, .312, fore[:, 2].min()))
    for p in g.parts:
        for o in (p.lo, p.hi):
            if 'UVMap' in o.data.uv_layers: continue
            o.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.tile(spot, len(o.data.loops)))
            o.data.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', np.full(len(o.data.polygons), TINTS.index(p.mat), np.int32))
    # Clean bands of orange: two across the fore-end, one on the magazine, the end of the stock
    lean = lambda f, u: f + (u - .06) * -.55
    g.swap('shell', 'accent', lambda f, u, x: ((lean(f, u) > .292) & (lean(f, u) < .318)) | ((lean(f, u) > .328) & (lean(f, u) < .336)), ('p1_', 'p8_'))
    g.swap('shell', 'accent', lambda f, u, x: u < -.072 + (f - .15) * .5, 'mag')
    g.swap('shell', 'accent', lambda f, u, x: f - u * .25 < -.262, ('p0_', 'p9_'))
    g.text('07', -.128, .0470, .0150, 'l', 'frame', 'p9_')
    g.text('07', -.145, .0470, .0150, 'r', 'frame', 'p9_')
    print('   ', {k: [round(c, 3) for c in v] for k, v in g.places.items()}, 'top', round(top, 4), 'handle', at[HANDLE].mean(0).round(3), 'mag', mag.min(0).round(3), mag.max(0).round(3), 'spot', spot, flush=True)
    return g


if __name__ == '__main__':
    here, path = os.path.dirname(os.path.abspath(__file__)), sys.argv[sys.argv.index('--') + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.world = bpy.data.worlds.new('w')
    bpy.context.scene.world.light_settings.distance = .12
    g = ar3(path)
    for o in list(bpy.data.objects):
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    export(g, PAINTS, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'dev', 'guns_new'), int(os.environ.get('GUN_SIZE') or 1024), far=1500)
