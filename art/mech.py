"""The outside of the robot, on trial, from a model of someone else:
  "Le Epic Mech" (https://sketchfab.com/3d-models/le-epic-mech-18feb3c805c44b98bfa62a9a00886ece) by Jungle Jim, licensed under CC-BY-4.0.
Here it is turned left to right, taken apart at its joints and painted anew. Run with
  Blender -b --factory-startup -P art/mech.py -- <le_epic_mech.glb> [ids...]     writes dev/guns_new/<id>.json and three textures each.
See it on /dev/robot.html (V).

The size stays that of the model, about a metre high; dev/robotbody.ts makes it as large as the robot is. x to the right, f forward, u up.
  mech_body  the hull with the shoulders; the hips are the group bolt.
  mech_leg   the right leg where it stands in the model: thigh, shin (mag) and foot (bolt). The left one is its mirror image.
  mech_r     the gun from the elbow on. Its two sets of barrels are mag (upper) and bolt (lower) and turn about the lines through muzzle and sight.
  mech_l     the rocket pod with the cannon under it, from the elbow on. muzzle is the front of the pod. Its rockets are the group mag, and one that flies is the group bolt.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy
from mathutils import Matrix, Vector
from gunkit import *
from robot import COLORS, smooth

MIDDLE = .016  # the model stands a little beside its own middle
TINTS = list(COLORS)

# Which pieces make up what (numbered from the largest), and the paint of each
HULL, HIPS = (0, 7, 11, 15, 21, 25, 26, 28, 30, 31, 32, 36, 38, 43, 44, 47, 49, 50, 54, 55, 59, 60), (9, 51, 56)
THIGH, SHIN, FOOT = (20, 27), (29, 40), (13, 57)
GUN, UPPER, LOWER = (6, 8, 64), (3,), (2,)  # piece 1 was the belt; see belt()
POD = (4, 5, 10, 16, 17, 18, 19, 23, 24, 33, 34, 35, 39, 45, 46, 48, 52, 53, 61, 62, 63)
COAT = {0: 'blue', 15: 'red', 25: 'red', 26: 'white', 36: 'white', 32: 'red', 44: 'gold', 9: 'red', 20: 'white', 29: 'blue', 40: 'red', 13: 'navy',
        6: 'red', 8: 'white', 4: 'blue', 10: 'white', 23: 'blue', 24: 'gold', 16: 'blue', 5: 'red', 33: 'white', 35: 'white'}
WHOLE = {21: 'gold', 57: 'gold', 19: 'gold', 44: 'gold'}  # painted all over, whatever they were
BELT = ((.470, .548), (.512, .552), (.545, .520), (.546, .470), (.510, .428), (.462, .416), (.405, .420))  # x, u: in the model, before the arm is levelled
ELBOW = dict(mech_r=(.286, -.020, .600), mech_l=(-.304, -.012, .583))
RED, LAMP, FIRE, ICE = 0xff3b28, 0xfff0c0, 0xffa526, 0x35d4ff


def pixels(name):
    im = next(i for i in bpy.data.images if i.name.startswith(name))
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return (a.reshape(im.size[1], im.size[0], 4)[..., :3] * 255).round().astype(np.int16)


def groups(n, pairs):
    root = np.arange(n)
    def find(a):
        while root[a] != a:
            root[a] = root[root[a]]
            a = root[a]
        return a
    for a, b in pairs:
        a, b = find(a), find(b)
        if a != b: root[a] = b
    return np.array([find(i) for i in range(n)])


def load(path):
    """Points, triangles and uv of the model, the piece of every triangle, what it is made of and the light it gives."""
    bpy.ops.import_scene.gltf(filepath=path)
    o = next(o for o in bpy.data.objects if o.type == 'MESH' and 'cabin' in o.name)
    me = o.data
    v = np.array([o.matrix_world @ p.co for p in me.vertices])
    tri, nf = loops(o).reshape(-1, 3), len(me.polygons)
    uv = np.empty(nf * 6)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 3, 2)
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    v, tri = v[first], weld.ravel()[tri]
    whole = lambda t, n: groups(n, np.concatenate([t[:, :2], t[:, 1:]]))[t[:, 0]]
    r = whole(tri, len(v))
    ids, at, n = np.unique(r, return_index=True, return_counts=True)
    num = {k: i for i, k in enumerate(ids[np.argsort(-n, kind='stable')])}
    piece = np.array([num[k] for k in r])

    # The old texture tells paint (blue or rust, somewhere on the same island) from metal, and which faces are lamps
    look, light = pixels('Image_2'), pixels('Image_4')
    spots = np.array([(1 / 3,) * 3, (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.45, .45, .1), (.1, .45, .45), (.45, .1, .45)])
    p = np.einsum('fkc,sk->fsc', uv, spots)
    ix, iy = (np.clip((p[..., k] * 4096).astype(int), 0, 4095) for k in (0, 1))
    c, glow = look[iy, ix], np.median(light[iy, ix], 1)
    R, B = c[..., 0], c[..., 2]
    paint = ((B - R > 18) | ((R - B > 50) & (R < 215))).mean(1)
    _, at = np.unique(np.round(uv.reshape(-1, 2), 5), axis=0, return_inverse=True)
    at = at.ravel().reshape(-1, 3)
    _, isl = np.unique(whole(at, at.max() + 1), return_inverse=True)
    area = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1)
    share = np.bincount(isl, paint * area) / np.maximum(np.bincount(isl, area), 1e-12)
    m = np.median(c, 1)
    grey = m.max(1) - m.min(1) < 14
    kind = np.where(share[isl] > .08, 3, np.where(grey & (m.mean(1) > 120), 2, np.where(grey, 1, 0)))

    v[:, 0] = MIDDLE - v[:, 0]
    return v, tri[:, ::-1], uv[:, ::-1], piece, kind, glow


def patches(v, tri, faces, flat):
    """Numbers the smooth patches among some faces: neighbours whose normals agree. Also gives the size of every face."""
    t = tri[faces]
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    area = np.linalg.norm(n, axis=1)
    n /= np.maximum(area, 1e-12)[:, None]
    edges, pairs = {}, []
    for i, k in enumerate(t):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            e = tuple(sorted((k[a], k[b])))
            if e in edges and n[edges[e]] @ n[i] > flat: pairs.append((edges[e], i))
            edges[e] = i
    return groups(len(t), pairs), area


def coat(M):
    """The paint of every face, and the colour of those that shine."""
    v, tri, _, piece, kind, glow = M
    # The big shells of the legs are of one kind all over, not blotched
    for k in (20, 29, 40):
        on = np.nonzero(piece == k)[0]
        patch, area = patches(v, tri, on, .80)
        share = np.stack([np.bincount(patch, (kind[on] == j) * area, len(on)) for j in range(4)])
        share[3] *= 3
        kind[on] = share.argmax(0)[patch]
    mid = v[tri].mean(1)
    tint = np.array([TINTS.index(k) for k in ('joint', 'dim', 'bare', 'blue')])[kind]
    for k in np.unique(piece):
        on = piece == k
        if k in COAT: tint[on & (kind == 3)] = TINTS.index(COAT[k])
        if k == 8: tint[on & (kind == 2)] = TINTS.index('gold')  # the rounds on top of the ammunition box
        if k in WHOLE: tint[on] = TINTS.index(WHOLE[k])
    x, f, u = mid.T
    # The panes: smooth patches of the front that the old texture left at least partly bare
    front = np.nonzero((piece == 0) & (f > .06) & (abs(x) < .125) & (u > .60) & (u < .87))[0]
    patch, area = patches(v, tri, front, .94)
    bare = np.bincount(patch, (kind[front] < 3) * area) / np.maximum(np.bincount(patch, area), 1e-12)
    tint[front] = np.where(bare[patch] > .2, TINTS.index('visor'), TINTS.index('blue'))
    shine = np.zeros(len(tri), int)
    on = glow.max(1) > 40
    shine[on] = LAMP
    shine[on & (glow[:, 1] < 60)] = RED
    shine[on & np.isin(piece, (9, 51, 56, 24, 28, 45, 46, 48, 53, 61, 62, 63, 64))] = ICE
    for k, name in ((2, 'joint'), (3, 'joint'), (4, 'red')):
        tint[on & (piece == k)] = TINTS.index(name)
        shine[piece == k] = 0
    return tint, shine


def cut(M, tint, faces, name, turn):
    v, tri, uv = M[0], M[1][faces], M[2][faces]
    used, t = np.unique(tri, return_inverse=True)
    me = bpy.data.meshes.new(name)
    me.from_pydata([turn @ Vector(p) for p in v[used]], [], t.reshape(-1, 3).tolist())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
    me.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', tint[faces].astype(np.int32))
    o = link(me, name)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=math.radians(38))
    m = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    m.keep_sharp = True
    return applied(o)


def take(g, M, tint, shine, pieces, group='body', turn=Matrix()):
    for k in pieces:
        on = M[3] == k
        if (on & (shine == 0)).any():
            p = Part()
            p.name, p.mat, p.group, p.uvk, p.wear = f'p{k}', 'blue', group, 1, 1
            p.lo, p.hi = (cut(M, tint, on & (shine == 0), f'p{k}_{s}', turn) for s in ('lo', 'hi'))
            g.parts.append(p)
        for c in np.unique(shine[on]):
            if c: g.extra.append(('glow', int(c), group, cut(M, tint, on & (shine == c), f'g{k}', turn)))


def points(M, *pieces): return M[0][np.unique(M[1][np.isin(M[3], pieces)])]
def three(p): return (float(p[0]), float(p[2]), float(-p[1]))


def level(M, piece, elbow):
    """Moves the elbow to 0, 0, 0 and turns the arm until the long axis of a piece points straight ahead."""
    p = points(M, piece)
    d = np.linalg.svd(p - p.mean(0), full_matrices=False)[2][0]
    d = Vector(d if d[1] > 0 else -d)
    print(f'    axis of {piece}: {[round(a, 3) for a in d]}', flush=True)
    return d.rotation_difference(Vector((0, 1, 0))).to_matrix().to_4x4() @ Matrix.Translation(-Vector(elbow))


def tip(M, turn, *pieces):
    p = np.array([turn @ Vector(q) for q in points(M, *pieces)])
    c = (p.min(0) + p.max(0)) / 2
    return three((c[0], p[:, 1].max(), c[2]))


def add(g, turn, name, mat, shape, group='body'):
    """A piece of our own among those of the model."""
    p = g.part(name, lambda q: shape(16 if q else 10), mat, group=group, bevel=0, lo_bevel=False, angle=40)
    for o in (p.lo, p.hi):
        o.data.transform(turn)
        o.data.uv_layers.new(name='UVMap')
        o.data.attributes.new('tint', 'INT', 'FACE').data.foreach_set('value', np.full(len(o.data.polygons), TINTS.index(mat), np.int32))


def rockets(g, M, turn, noses):
    """Nine rockets in the pod, where the model has flat red lamps. They are the group mag and slide."""
    v, tri = M[0], M[1][noses]
    used, t = np.unique(tri, return_inverse=True)
    t = t.reshape(-1, 3)
    isl = groups(len(used), np.concatenate([t[:, :2], t[:, 1:]]))
    p = np.array([turn @ Vector(q) for q in v[used]])
    at = [(p[isl == k].min(0) + p[isl == k].max(0)) / 2 for k in np.unique(isl)]
    print('    rockets', len(at), [[round(float(a), 3) for a in q] for q in at], flush=True)
    r = .0128
    add(g, Matrix(), 'noses', 'red', lambda q: merge(*[lathe([(f + .004, r), (f + .012, r * .97), (f + .022, r * .74), (f + .030, r * .40), (f + .034, r * .08)], u, x, q) for x, f, u in at]), 'mag')
    add(g, Matrix(), 'shells', 'white', lambda q: merge(*[lathe([(f - .040, r * .8), (f - .036, r), (f + .004, r)], u, x, q) for x, f, u in at]), 'mag')
    add(g, Matrix(), 'rims', 'gold', lambda q: merge(*[lathe([(f + .001, r * 1.02), (f + .0025, r * 1.12), (f + .0055, r * 1.12), (f + .007, r * 1.02)], u, x, q) for x, f, u in at]), 'mag')
    # The one that flies, about 0, 0, 0
    for name, mat, shape in (('fly', 'white', lambda q: lathe([(-.036, .0074), (-.034, .0106), (-.030, .0131), (.008, .0131), (.010, .0125)], 0, 0, 2 * q)),
                             ('flynose', 'red', lambda q: lathe([(.0094, .0129), (.0114, .0138), (.0168, .0133), (.0236, .0110), (.0293, .0074), (.0331, .0034), (.0344, .0008)], 0, 0, 2 * q)),
                             ('flyring', 'gold', lambda q: merge(*[lathe([(f - .002, .0131), (f - .001, .0140), (f + .001, .0140), (f + .002, .0131)], 0, 0, 2 * q) for f in (-.0205, .0065)])),
                             ('flyfins', 'red', lambda q: merge(*[box(.0018, .036, .012, 0, 0, -.031, rz=a) for a in (.785, 2.356)]))):
        add(g, Matrix(), name, mat, shape, 'bolt')
    add(g, Matrix(), 'back', 'joint', lambda q: merge(*[box(r * 2.5, r * 2.5, .002, x, u, f - .001) for x, f, u in at]))


def belt(g, turn):
    """Rounds side by side, points forward, hanging in a short bow from the ammunition box to the gun."""
    line = np.array(smooth([(x, 0, u) for x, u in BELT], 24))[:, [0, 2]]
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    n = round(way[-1] / .0172)
    at = np.stack([np.interp(np.linspace(0, way[-1], n), way, line[:, k]) for k in (0, 1)], 1)
    put = lambda name, mat, shape: add(g, turn, name, mat, shape)
    f = -.022
    put('case', 'gold', lambda q: merge(*[lathe([(f - .046, .0066), (f - .043, .0082), (f - .040, .0066), (f - .037, .0080), (f + .010, .0076), (f + .018, .0050)], u, x, q) for x, u in at]))
    put('bullet', 'red', lambda q: merge(*[lathe([(f + .017, .0050), (f + .028, .0045), (f + .038, .0026), (f + .042, .0008)], u, x, q) for x, u in at]))
    # Two chains of links hold them: a ring round every case and a bridge to the next
    def chain(q):
        out = []
        for c in (f - .026, f + .000):
            out += [lathe([(c - .0045, .0092), (c + .0045, .0092)], u, x, q) for x, u in at]
            for (x, u), (y, w) in zip(at, at[1:]): out.append(box(math.hypot(y - x, w - u), .0070, .0090, (x + y) / 2, (u + w) / 2, c, rz=math.atan2(-(w - u), y - x)))
        return merge(*out)
    put('chain', 'dim', chain)
    # Where it leaves the box and where it goes into the gun
    for k, (i, j) in enumerate(((0, 1), (-1, -2))):
        (x, u), (y, w) = at[i], at[j]
        put(f'mouth{k}', 'joint', lambda q: box(.030, .032, .104, x, u, f - .002, rz=math.atan2(-(w - u), y - x)))


# The two thrusters low on the back: where the round end of each begins, and the way it points
THRUST = [((x, -.160, .556), (s * .14, -.89, -.43)) for x, s in ((-.084, -1), (.092, 1))]

def thrusters(g, M):
    """Open bells with a fire deep inside, in place of the round ends of the model, which are shut and have a flame painted on."""
    mid = M[0][M[1]].mean(1)
    for k, (at, way) in enumerate(THRUST):
        way = Vector(way).normalized()
        w = mid - np.array(at)
        along = w @ np.array(way)
        M[3][(M[3] == 0) & (along > .001) & (np.linalg.norm(w - along[:, None] * np.array(way), axis=1) < .045)] = -1
        turn = Matrix.Translation(at) @ Vector((0, 1, 0)).rotation_difference(way).to_matrix().to_4x4()
        add(g, turn, f'collar{k}', 'gold', lambda q: lathe([(-.006, .0375), (-.004, .0395), (.004, .0395), (.006, .0375)], 0, 0, 2 * q))
        add(g, turn, f'bell{k}', 'dim', lambda q: lathe([(-.004, .0350), (.007, .0325), (.016, .0335), (.028, .0385), (.035, .0415), (.037, .0405), (.036, .0380), (.027, .0335), (.010, .0255), (.004, .0240)], 0, 0, 2 * q))
        o = finish(lathe([(.0045, .0190), (.0065, .0185)], 0, 0, 20), f'fire{k}', [], 0, 1, 40)
        o.data.transform(turn)
        g.extra.append(('glow', FIRE, 'body', o))


# The middle of every pane of the canopy
PANES = [(.006, .115, .830), (.006, .180, .780), (.006, .207, .723), (.068, .159, .772), (-.062, .157, .770), (.052, .193, .723), (-.045, .193, .723)]


def panes(M):
    """The faces that are glass. The two upper panes at the sides are one sheet with the rim under the frame, so they end at a height."""
    v, tri, _, piece, _, _ = M
    on = np.nonzero(piece == 0)[0]
    patch, area = patches(v, tri, on, .94)
    t = v[tri[on]]
    mid, n = t.mean(1), np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    ids, back = np.unique(patch, return_inverse=True)
    size = np.bincount(back, area)
    c, d = (np.stack([np.bincount(back, a[:, k] * w) for k in range(3)], 1) for a, w in ((mid, area), (n, np.ones(len(on)))))
    c /= size[:, None]
    d /= np.maximum(np.linalg.norm(d, axis=1), 1e-12)[:, None]
    out = np.zeros(len(tri), bool)
    for at in PANES:
        k = np.where((d @ (0, .8, .6) > .5) & (size > 6e-4), np.linalg.norm(c - np.array(at), axis=1), 9).argmin()
        print('    pane', at, c[k].round(3), int((back == k).sum()), flush=True)
        out[on[back == k]] = True
    side = back == np.where(np.linalg.norm(c - np.array((.005, .15, .72)), axis=1) < .08, size, 0).argmax()
    out[on[side & (mid[:, 2] > .772) & (abs(mid[:, 0] - .005) > .035)]] = True
    return out


def cockpit(g):
    """What is behind the glass: a dark tub, a seat, a console with a screen and the two levers. The pilot is put there by dev/robotseat.ts."""
    c, put = .005, lambda name, mat, shape: add(g, Matrix(), name, mat, shape)
    put('tub', 'joint', lambda q: merge(box(.186, .200, .004, c, .752, -.058), *[box(.004, .200, .122, c + s * .092, .752, .002) for s in (-1, 1)], box(.186, .004, .122, c, .852, .002)))
    put('floor', 'joint', lambda q: prism(poly((-.058, .646), (.186, .646), (.186, .651), (-.058, .651)), .150, c))
    put('ribs', 'dim', lambda q: merge(*[box(.010, .190, .008, c + x, .752, -.053) for x in (-.070, -.046, .046, .070)], *[box(.006, .010, .100, c + s * .088, u, .004) for s in (-1, 1) for u in (.700, .770, .830)]))
    put('seat', 'dim', lambda q: merge(prism(poly((-.046, .654), (-.024, .654), (-.034, .800, .006), (-.050, .800, .006)), .104, c, rim=.006), prism(poly((-.046, .652), (.040, .652), (.044, .668, .006), (-.040, .672)), .112, c, rim=.005)))
    put('pads', 'red', lambda q: merge(*[prism(poly((-.026, .676), (-.019, .676), (-.027, .786, .004), (-.034, .786, .004)), .020, c + x, rim=.002) for x in (-.040, .040)], box(.052, .034, .016, c, .824, -.038)))
    put('console', 'dim', lambda q: prism(poly((.112, .650), (.182, .650), (.182, .682), (.166, .702, .004), (.140, .702, .004), (.112, .672, .004)), .108, c, rim=.004))
    put('hood', 'blue', lambda q: prism(poly((.138, .701), (.176, .692), (.172, .702), (.142, .709)), .080, c, rim=.002))
    for s, paint in ((-1, 'blue'), (1, 'red')):
        put(f'lever{s}', 'bare', lambda q: box(.007, .050, .007, c + s * .066, .680, .104))
        put(f'knob{s}', paint, lambda q: box(.015, .020, .019, c + s * .066, .712, .102))
    glow = lambda colour, shape: g.extra.append(('glow', colour, 'body', finish(shape, 'lit', [], 0, 1, 40)))
    glow(ICE, box(.064, .0015, .022, c, .6885, .1262, rx=.82))
    glow(FIRE, merge(*[box(.010, .0015, .010, c + s * .044, .6885, .1262, rx=.82) for s in (-1, 1)]))
    glow(ICE, merge(*[box(.0015, .003, .080, c + s * .0885, .800, .004) for s in (-1, 1)]))


def make(id, M, tint, shine):
    zero = (0, 0, 0)
    g = Gun(id, muzzle=zero, gripL=zero, home=zero, sight=zero)
    g.gap, g.relief = .0022, next(i for i in bpy.data.images if i.name.startswith('Image_5'))
    g.relief.colorspace_settings.name = 'Non-Color'
    if id == 'mech_body':
        thrusters(g, M)
        clear = panes(M)
        M[3][clear] = -1
        g.extra.append(('glass', 0x9fd4ea, 'body', cut(M, tint, clear, 'panes', Matrix())))
        cockpit(g)
        take(g, M, tint, shine, HULL)
        take(g, M, tint, shine, HIPS, 'bolt')
        # A white chin with a gold line over it, and a white stripe down the back
        g.swap('blue', 'white', lambda f, u, x: (u < .600) & (f > -.10), 'p0')
        g.swap('blue', 'gold', lambda f, u, x: (u < .608) & (f > -.10), 'p0')
        g.swap('red', 'white', lambda f, u, x: abs(f + .029) < .030, ('p15', 'p25'))
    if id == 'mech_leg':
        for p, group in ((THIGH, 'body'), (SHIN, 'mag'), (FOOT, 'bolt')): take(g, M, tint, shine, p, group)
        g.swap('blue', 'white', lambda f, u, x: abs(u - .125) < .010, 'p29')
    if id == 'mech_r':
        turn = level(M, 3, ELBOW[id])
        for p, group in ((GUN, 'body'), (UPPER, 'mag'), (LOWER, 'bolt')): take(g, M, tint, shine, p, group, turn)
        belt(g, turn)
        g.places.update(muzzle=tip(M, turn, 3), sight=tip(M, turn, 2))
    if id == 'mech_l':
        turn = level(M, 18, ELBOW[id])
        noses = (M[3] == 4) & (tint == TINTS.index('red')) & (M[0][M[1]].mean(1)[:, 1] > .08)  # those behind stay, as lamps for the pilot
        M[3][noses] = -1
        take(g, M, tint, shine, POD, 'body', turn)
        rockets(g, M, turn, noses)
        g.places.update(muzzle=tip(M, turn, 4), sight=tip(M, turn, 24))
        g.swap('blue', 'white', lambda f, u, x: abs(f - .115) < .010, 'p4')
    print(id, {k: [round(a, 3) for a in v] for k, v in g.places.items()}, flush=True)
    return g


if __name__ == '__main__':
    here, (path, *want) = os.path.dirname(os.path.abspath(__file__)), sys.argv[sys.argv.index('--') + 1:]
    for id in want or ('mech_body', 'mech_leg', 'mech_r', 'mech_l'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.world = bpy.data.worlds.new('w')
        bpy.context.scene.world.light_settings.distance = .10
        M = load(path)
        g = make(id, M, *coat(M))
        for o in list(bpy.data.objects):
            if o.type == 'EMPTY' or 'cabin' in o.name or 'Plane' in o.name: bpy.data.objects.remove(o)
        export(g, COLORS, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'dev', 'guns_new'), int(os.environ.get('GUN_SIZE') or (2048 if id == 'mech_body' else 1024)), far=5000)
