"""Tools for building, baking and exporting the weapons (see guns.py).

Side views are drawn as (f, u): f metres toward the muzzle, u metres up, from the pistol grip. x points to the shooter's right.
Every part exists twice: `lo` with single chamfers for the game, `hi` with rounded edges to bake from.
Paint, panel lines, screws, lettering and wear are worked out per texel from baked positions, not modelled.
"""
import bpy, bmesh, base64, gzip, json, math, os, struct, subprocess, time
import numpy as np
from mathutils import Matrix, Vector

to_three = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'node_modules/@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2')


# ---------------------------------------------------------------- outlines

#: Largest turn between two edges of a rounded corner, in degrees; set to the level of detail while a part is built.
TURN = [30]

class Outline(list):
    """Corners already rounded, plus what is needed to draw the same outline further in."""
    def inset(self, d):
        """d(f, u): how far the edge with this middle moves inward."""
        c = [np.array(p[:2], float) for p in self.pts]
        m, turn = len(c), sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(c, c[1:] + c[:1]))
        lines = []
        for i in range(m):
            e = c[(i + 1) % m] - c[i]
            e /= np.linalg.norm(e)
            n = np.array([-e[1], e[0]]) * (1 if turn > 0 else -1)
            k = d(*((c[i] + c[(i + 1) % m]) / 2))
            lines.append((c[i] + n * k, e, k, n))
        out = []
        for i in range(m):
            (p, e, k, n), (q, g, l, _) = lines[i - 1], lines[i]
            x = e[0] * g[1] - e[1] * g[0]
            at = c[i] + n * k if abs(x) < 1e-3 else p + e * (((q - p)[0] * g[1] - (q - p)[1] * g[0]) / x)
            r = self.pts[i][2] if len(self.pts[i]) > 2 else 0
            out.append((*at, r and (max(r - max(k, l), 1e-9) if x * turn > 0 else r + min(k, l))))
        return poly(*out, turn=self.turn, steps=self.steps)


def poly(*pts, turn=None, steps=None):
    """Outline from (f, u) or (f, u, r) corners; r rounds the corner. steps: pieces per corner, to match another outline point for point."""
    out = Outline()
    out.pts, out.turn, out.steps = pts, turn or TURN[0], []
    for i, p in enumerate(pts):
        r = p[2] if len(p) > 2 else 0
        a, b, c = np.array(pts[i - 1][:2], float), np.array(p[:2], float), np.array(pts[(i + 1) % len(pts)][:2], float)
        if not r:
            out.steps.append(0)
            out.append(tuple(b))
            continue
        d, e = a - b, c - b
        ld, le = np.linalg.norm(d), np.linalg.norm(e)
        if min(ld, le) < 1e-7:
            n = steps[i] if steps else 0
            out.steps.append(n)
            out += [tuple(b)] * (n + 1)
            continue
        d, e = d / ld, e / le
        half = math.acos(np.clip(d @ e, -1, 1)) / 2
        t = min(r / math.tan(half), ld * .49, le * .49)
        r = t * math.tan(half)
        m = d + e
        o = b + m / np.linalg.norm(m) * (r / math.sin(half))
        s, f = b + d * t - o, b + e * t - o
        a0, a1 = math.atan2(s[1], s[0]), math.atan2(f[1], f[0])
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        n = steps[i] if steps else max(1, math.ceil(abs(math.degrees(da)) / out.turn - .01))
        out.steps.append(n)
        for k in range(n + 1): out.append((o[0] + r * math.cos(a0 + da * k / max(n, 1)), o[1] + r * math.sin(a0 + da * k / max(n, 1))))
    return out


def ring(cf, cu, r, n=24, a0=0): return [(cf + r * math.cos(a0 + i / n * 2 * math.pi), cu + r * math.sin(a0 + i / n * 2 * math.pi)) for i in range(n)]


def strap_line(path, t):
    """Outline of a band of thickness t along a path."""
    p = np.array(path, float)
    d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    n = np.stack([-d[:, 1], d[:, 0]], 1) * t / 2
    return [tuple(x) for x in np.vstack([p + n, (p - n)[::-1]])]


def curve(pts, n=16):
    """Smooth path through points."""
    p = [np.array(x, float) for x in pts]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n // (len(p) - 3) + 1):
            t = k / (n // (len(p) - 3) + 1)
            a, b, c, d = p[i - 1:i + 3]
            out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(p[-2])]


def slots(f0, f1, n, u0, u1, lean=0, gap=.4, r=.003):
    """A row of slanted openings."""
    step = (f1 - f0) / n
    w = step * (1 - gap)
    return [poly((f0 + i * step, u0, r), (f0 + i * step + w, u0, r), (f0 + i * step + w + lean, u1, r), (f0 + i * step + lean, u1, r)) for i in range(n)]


# ---------------------------------------------------------------- solids

def _loft(rings, caps=True):
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if caps:
        bm.faces.new(vs[0][::-1])
        bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def prism(pts, w, x=0, rim=0, rseg=1, where=None):
    """Side outline given a width. rim: size of the chamfer along both side faces; where(f, u) limits it to some edges."""
    if not rim: return _loft([[(x + s * w / 2, f, u) for f, u in pts] for s in (-1, 1)])
    if not isinstance(pts, Outline): pts = poly(*pts)
    rows = []
    for i in range(rseg + 1):
        a = i / rseg * math.pi / 2
        d, y = (rim * (1 - math.sin(a)), rim * (1 - math.cos(a))) if rseg > 1 else (rim * (1 - i), rim * i)
        rows.append((w / 2 - y, pts.inset(lambda f, u: d if where is None or where(f, u) else 0) if d > 1e-9 else pts))
    return _loft([[(x - y, f, u) for f, u in r] for y, r in rows] + [[(x + y, f, u) for f, u in r] for y, r in rows[::-1]])


def bar(sec, f0, f1, end=None, start=None):
    """Cross-section (x, u) drawn out along the gun. start / end: optional sections for the ends, same number of corners."""
    return _loft([[(x, f, u) for x, u in s] for f, s in ((f0, start or sec), (f1, end or sec))])


def octa(w, u0, u1, c=.35, cb=None):
    """Chamfered rectangle as a cross-section. c / cb: chamfer at the top and bottom, in parts of the half width."""
    a, b, h = w / 2 * c, w / 2 * (c if cb is None else cb), w / 2
    return [(-h + b, u0), (h - b, u0), (h, u0 + b), (h, u1 - a), (h - a, u1), (-h + a, u1), (-h, u1 - a), (-h, u0 + b)]


def lathe(prof, u=0, x=0, seg=20, axis='f', at=0):
    """Turned shape from (position along the axis, radius) pairs."""
    out = []
    for p, r in prof:
        c = []
        for i in range(seg):
            a = (i + .5) / seg * 2 * math.pi
            s, t = r * math.sin(a), r * math.cos(a)
            c.append({'f': (x + s, p, u + t), 'x': (p, at + s, u + t), 'u': (x + s, at + t, p)}[axis])
        out.append(c)
    return _loft(out)


def box(w, h, l, x=0, u=0, f=0, rx=0, ry=0, rz=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Translation((x, f, u)) @ Matrix.Rotation(rz, 4, 'Y') @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((w, l, h, 1)))
    return bm


def both(make):
    """The same solid on both sides: make(side)."""
    return merge(make(-1), make(1))


def merge(*bms):
    out = bmesh.new()
    for b in bms:
        me = bpy.data.meshes.new('t')
        b.to_mesh(me)
        b.free()
        out.from_mesh(me)
        bpy.data.meshes.remove(me)
    return out


# ---------------------------------------------------------------- parts

def link(me, name):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def from_bm(bm, name):
    me = bpy.data.meshes.new(name)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return link(me, name)


def applied(o):
    """Replaces the object's mesh by the result of its modifiers."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    old, o.data = o.data, me
    bpy.data.meshes.remove(old)
    return o


def finish(bm, name, cuts, bevel, segs, angle):
    o = from_bm(bm, name)
    for c in cuts:
        k = from_bm(c, 'cut')
        m = o.modifiers.new('b', 'BOOLEAN')
        m.object, m.operation, m.solver = k, 'DIFFERENCE', 'EXACT'
        applied(o)
        bpy.data.objects.remove(k)
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(b, angle_limit=.01, verts=b.verts, edges=b.edges)
    b.to_mesh(o.data)
    b.free()
    if bevel:
        m = o.modifiers.new('v', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit, m.use_clamp_overlap = bevel, segs, 'ANGLE', math.radians(angle), False
        size = lambda: np.array([f(c) for f in (min, max) for c in zip(*(v.co for v in o.data.vertices))])
        was, plain = size(), o.data.copy()
        applied(o)
        if abs(size() - was).max() > 2e-3:
            print(f'    bevel of {name} broke out, clamped', flush=True)
            o.data = plain
            m = o.modifiers.new('v', 'BEVEL')
            m.width, m.segments, m.limit_method, m.angle_limit, m.use_clamp_overlap = bevel, segs, 'ANGLE', math.radians(angle), True
            applied(o)
    if len(o.data.polygons) < 4: print(f'    {name} came out empty', flush=True)
    o.data.materials.clear()
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    o.data.set_sharp_from_angle(angle=math.radians(52))
    m = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    m.keep_sharp = True
    return applied(o)


class Part:
    pass


class Gun:
    def __init__(self, id, **places):
        self.id, self.parts, self.places, self.marks, self.extra = id, [], places, [], []
        self.fade = None
        self.gap = None  # space between the pieces of the texture, when it should not grow with coarse
        self.cage = None  # how far the bake looks outward, when large round parts need more than coarse gives
        self.relief = None  # a normal map the shapes already have, on their uv layer 'UVMap'
        self.ink = None  # a grey picture on the same uv layer: how dark its grooves and holes are
        self.black = None  # the paint for places where that picture is full white: dark areas, not grooves
        self.clean = False  # takes out single odd texels, which the bake leaves along the edges between flat triangles
        self.coarse = 1  # how many times larger than a weapon it is: the margins of the bake grow with it

    def part(self, name, shape, mat, cut=(), bevel=.0014, group='body', angle=32, uvk=1.0, wear=1.0, lo_bevel=True):
        """shape and the entries of cut are functions of the level of detail (0 for the game, 1 for baking)."""
        p = Part()
        p.name, p.mat, p.group, p.uvk, p.wear = name, mat, group, uvk, wear
        TURN[0] = 30
        p.lo = finish(shape(0), name + '_lo', [c(0) for c in cut], bevel if lo_bevel else 0, 1, angle)
        TURN[0] = 11
        p.hi = finish(shape(1), name + '_hi', [c(1) for c in cut], bevel, 3, angle)
        self.parts.append(p)
        return p

    def plain(self, kind, color, shape, bevel=.0006, group='body'):
        """A piece without texture: kind 'glow' or 'glass'."""
        self.extra.append((kind, color, group, finish(shape(0), kind, [], bevel, 1, 40)))

    # Marks are applied per texel, in order. side: 'l', 'r', 'lr', 't' (top) or 'b' (bottom).
    def line(self, pts, side='lr', w=.0013, only=None): self.marks.append(('line', pts, side, w, only))
    def seam(self, f, w=.0013, only=None, lean=0): self.marks.append(('seam', f, w, only, lean))
    def screw(self, f, u, r=.0036, side='lr', only=None): self.marks.append(('screw', f, u, r, side, only))
    def paint(self, mat, test, only=None): self.marks.append(('paint', mat, test, only))
    def text(self, s, f, u, size, side='l', mat='white', only=None): self.marks.append(('text', s, f, u, size, side, mat, only))
    def swap(self, a, b, test, only=None): self.marks.append(('swap', a, b, test, only))
    def bump(self, fn, only): self.marks.append(('bump', fn, only))


# ---------------------------------------------------------------- numbers for texels

def _hash(i, j, k):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + 1013904223).astype(np.int64)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xffff).astype(np.float32) / 65535


def noise(p):
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    x, y, z = i.T
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * _hash(x + a, y + b, z + c)
    return out


def fbm(p, n=3): return sum(noise(p * 2.03 ** k + 17 * k) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))
def step(a, b, x): return (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lin(c): return np.array([(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)], np.float32)


# ---------------------------------------------------------------- baking

def coords(o):
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', v)
    return v.reshape(-1, 3)


def set_coords(o, v):
    o.data.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    o.data.update()


def loops(o):
    x = np.empty(len(o.data.loops), np.int32)
    o.data.loops.foreach_get('vertex_index', x)
    return x


def solo(o):
    for x in list(bpy.context.selected_objects): x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def joined(objs, name):
    copies = []
    for i, src in enumerate(objs):
        c = link(src.data.copy(), name)
        n = len(c.data.vertices)
        c.data.attributes.new('pid', 'INT', 'POINT').data.foreach_set('value', np.full(n, i, np.int32))
        c.data.attributes.new('pos', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', (coords(c) + 1).astype(np.float32).ravel())
        c.data.uv_layers.new(name='atlas')
        copies.append(c)
    solo(copies[0])
    for c in copies: c.select_set(True)
    if len(copies) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.uv_layers.active = o.data.uv_layers['atlas']
    o.data.uv_layers['atlas'].active_render = True  # the one that is baked to
    return o


def pids(o):
    x = np.empty(len(o.data.vertices), np.int32)
    o.data.attributes['pid'].data.foreach_get('value', x)
    return x


def unwrap(o, g, margin):
    solo(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.13, island_margin=0, area_weight=.5, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    me, at, v, pid = o.data, loops(o), coords(o), pids(o)
    lay = me.uv_layers['atlas'].data
    uv = np.empty(len(at) * 2)
    lay.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    # Islands: faces that share an edge with the same coordinates on it.
    nf = len(me.polygons)
    first, count = np.empty(nf, np.int32), np.empty(nf, np.int32)
    me.polygons.foreach_get('loop_start', first)
    me.polygons.foreach_get('loop_total', count)
    nor, area = np.empty(nf * 3), np.empty(nf)
    me.polygons.foreach_get('normal', nor)
    me.polygons.foreach_get('area', area)
    nor = nor.reshape(-1, 3)
    face = np.repeat(np.arange(nf), count)
    root = list(range(nf))
    def find(a):
        while root[a] != a:
            root[a] = root[root[a]]
            a = root[a]
        return a
    seen = {}
    key = [(int(a), round(float(x), 5), round(float(y), 5)) for a, (x, y) in zip(at, uv)]
    for l, k in enumerate(key):
        if k in seen: root[find(face[l])] = find(seen[k])
        else: seen[k] = int(face[l])
    isl = np.array([find(i) for i in range(nf)])
    _, isl = np.unique(isl, return_inverse=True)
    n = isl.max() + 1
    m = np.stack([np.bincount(isl, nor[:, k] * area, n) for k in range(3)], 1)
    m /= np.maximum(np.linalg.norm(m, axis=1), 1e-9)[:, None]
    # The player sees the left, the top and the back; those get the sharpest texture.
    see = 1 + .18 * np.maximum(-m[:, 0], 0) - .2 * np.maximum(m[:, 0], 0) + .1 * np.maximum(m[:, 2], 0) - .35 * np.maximum(-m[:, 2], 0) - .25 * np.maximum(m[:, 1], 0) + .12 * np.maximum(-m[:, 1], 0)
    # True size of every island, so that a metre is the same number of texels everywhere.
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', t)
    t = t.reshape(-1, 3)
    p3, p2, ti = v[at[t]], uv[t], isl[face[t[:, 0]]]
    real = np.linalg.norm(np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]), axis=1)
    e, f = p2[:, 1] - p2[:, 0], p2[:, 2] - p2[:, 0]
    flat = abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0])
    k = np.sqrt(np.bincount(ti, real, n) / np.maximum(np.bincount(ti, flat, n), 1e-12)) * see
    own = np.array([p.uvk for p in g.parts])
    k = k[isl[face]] * own[pid[at]]
    lay.foreach_set('uv', (uv * k[:, None]).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def materials(relief=None, ink=None):
    """Emitters that show data instead of colour."""
    def make(name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        N = m.node_tree
        N.nodes.clear()
        out, em = N.nodes.new('ShaderNodeOutputMaterial'), N.nodes.new('ShaderNodeEmission')
        N.links.new(em.outputs[0], out.inputs[0])
        t = N.nodes.new('ShaderNodeTexImage')
        t.name = 'target'
        N.nodes.active = t
        return m, N, em
    pos, N, em = make('pos')
    a = N.nodes.new('ShaderNodeAttribute')
    a.attribute_name = 'pos'
    N.links.new(a.outputs['Vector'], em.inputs[0])
    ident, N, em = make('id')
    a = N.nodes.new('ShaderNodeAttribute')
    a.attribute_name = 'pid'
    N.links.new(a.outputs['Fac'], em.inputs[0])
    mask, N, em = make('mask')
    c = N.nodes.new('ShaderNodeCombineColor')
    for i, (inside, dist) in enumerate(((True, .0032), (False, .006))):
        n = N.nodes.new('ShaderNodeAmbientOcclusion')
        n.inside, n.only_local, n.samples = inside, True, 12
        n.inputs['Distance'].default_value = dist
        N.links.new(n.outputs['AO'], c.inputs[i])
    N.links.new(c.outputs[0], em.inputs[0])
    tint, N, em = make('tint')
    a = N.nodes.new('ShaderNodeAttribute')
    a.attribute_name = 'tint'
    N.links.new(a.outputs['Fac'], em.inputs[0])
    out = dict(pos=pos, id=ident, mask=mask, tint=tint)
    if relief:
        out['relief'], N, em = make('relief')
        uv, im, nm, d = (N.nodes.new('ShaderNode' + k) for k in ('UVMap', 'TexImage', 'NormalMap', 'BsdfDiffuse'))
        uv.uv_map = nm.uv_map = 'UVMap'
        im.image = relief
        N.links.new(uv.outputs[0], im.inputs[0])
        N.links.new(im.outputs[0], nm.inputs['Color'])
        N.links.new(nm.outputs[0], d.inputs['Normal'])
        N.links.new(d.outputs[0], N.nodes['Material Output'].inputs[0])
        N.nodes.active = N.nodes['target']
    if ink:
        out['ink'], N, em = make('ink')
        uv, im = N.nodes.new('ShaderNodeUVMap'), N.nodes.new('ShaderNodeTexImage')
        uv.uv_map, im.image = 'UVMap', ink
        N.links.new(uv.outputs[0], im.inputs[0])
        N.links.new(im.outputs[0], em.inputs[0])
        N.nodes.active = N.nodes['target']
    return out


def wear_material(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)


def bake_maps(lo, hi, size, coarse=1, cage=None, relief=None, ink=None):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    b = sc.render.bake
    b.use_clear, b.margin, b.max_ray_distance = True, 0, 0
    M = materials(relief, ink)
    # Parts are pulled apart, so that every ray meets only its own original.
    flat = {}
    for o in (lo, hi):
        v = coords(o)
        flat[o] = v
        w = v.copy()
        w[:, 0] += pids(o) * .6 * coarse
        set_coords(o, w)
    out = {}
    def run(key, kind, mat, samples, s, active=True, space='TANGENT'):
        t0 = time.time()
        im = bpy.data.images.new(key, s, s, alpha=True, float_buffer=True, is_data=True)
        for x in M.values(): x.node_tree.nodes['target'].image = im
        wear_material(lo, M[mat])
        wear_material(hi, M[mat])
        sc.cycles.samples = samples
        b.normal_space = space
        solo(lo)
        hi.hide_render = not active
        if active: hi.select_set(True)
        bpy.context.view_layer.objects.active = lo
        bpy.ops.object.bake(type=kind, use_selected_to_active=active, cage_extrusion=(cage or .0016 * coarse) if active else 0)
        px = np.empty(s * s * 4, np.float32)
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
        out[key] = px.reshape(s, s, 4)
        print(f'    {key} {time.time() - t0:.1f}s', flush=True)
    run('pos', 'EMIT', 'pos', 1, size)
    run('id', 'EMIT', 'id', 1, size, active=False)
    if 'tint' in lo.data.attributes: run('tint', 'EMIT', 'tint', 1, size, active=False)
    if ink: run('ink', 'EMIT', 'ink', 4, size)
    run('n', 'NORMAL', 'relief' if relief else 'pos', 4 if relief else 1, size)
    run('no', 'NORMAL', 'pos', 1, size, space='OBJECT')
    run('mask', 'EMIT', 'mask', 10, size // 2)
    for o, v in flat.items(): set_coords(o, v)
    run('ao', 'AO', 'pos', 48, size // 2, active=False)
    for x in M.values(): bpy.data.materials.remove(x)
    return out


# ---------------------------------------------------------------- painting

def glyphs(s, size):
    """Triangles of a line of text, height `size`, starting at the origin."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = s
    try: cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    except RuntimeError: print('    font not found, using the built-in one')
    o = link(cu, 't')
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    me.calc_loop_triangles()
    v = np.array([x.co[:2] for x in me.vertices])
    t = np.array([x.vertices[:] for x in me.loop_triangles])
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    v -= v.min(0)
    return (v * size / v[:, 1].max())[t]


def inside(tris, a, b):
    hit = np.zeros(len(a), bool)
    for (x0, y0), (x1, y1), (x2, y2) in tris:
        near = np.nonzero((a >= min(x0, x1, x2)) & (a <= max(x0, x1, x2)) & (b >= min(y0, y1, y2)) & (b <= max(y0, y1, y2)))[0]
        if not len(near): continue
        p, q = a[near], b[near]
        s0 = (x1 - x0) * (q - y0) - (y1 - y0) * (p - x0)
        s1 = (x2 - x1) * (q - y1) - (y2 - y1) * (p - x1)
        s2 = (x0 - x2) * (q - y2) - (y0 - y2) * (p - x2)
        hit[near] |= ((s0 >= 0) & (s1 >= 0) & (s2 >= 0)) | ((s0 <= 0) & (s1 <= 0) & (s2 <= 0))
    return hit


def shade(g, maps, size, mats):
    """All texture layers at the baked size: colour, normal, roughness and metalness."""
    px = maps['pos']
    # Blender 5 leaves the empty parts opaque too; there the place reads zero, which is a metre away from any shape
    mask = (px[..., 3] > .5) & (maps['id'][..., 3] > .5) & (px[..., :3] != 0).any(2)
    iy, ix = np.nonzero(mask)
    P = (px[iy, ix, :3] - 1).astype(np.float32)
    x, f, u = P.T
    N = maps['no'][iy, ix, :3] * 2 - 1
    pid = np.round(maps['id'][iy, ix, 0]).astype(int)
    # These two are baked at half the size, so texels at the very edge can be empty: they take the value of a neighbour
    small = {}
    for k in ('mask', 'ao'):
        v = maps[k].copy()
        for _ in range(3):
            for axis, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
                near, empty = np.roll(v, way, axis), v[..., :3].max(2) <= 0
                v[empty] = near[empty]
        if g.clean:
            near = np.stack([np.roll(v[..., :3], (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)])
            v[..., :3] = np.median(near, 0)
        small[k] = v
    half = lambda k, c: small[k][iy // 2, ix // 2, c]
    edge, cav, ao = 1 - half('mask', 0), 1 - half('mask', 1), half('ao', 0)
    edge[~np.isfinite(edge)] = 0
    names = np.array([p.name for p in g.parts])
    pick = lambda only: np.ones(len(x), bool) if only is None else np.isin(pid, [i for i, n in enumerate(names) if any(n.startswith(o) for o in ((only,) if isinstance(only, str) else only))])
    face = dict(l=N[:, 0] < -.35, r=N[:, 0] > .35, t=N[:, 2] > .5, b=N[:, 2] < -.5)
    sides = lambda s: np.any([face[c] for c in s], 0)

    order = list(mats)
    mid = np.array([order.index(p.mat) for p in g.parts])[pid]
    if 'tint' in maps: mid = np.clip(np.round(maps['tint'][iy, ix, 0]).astype(int), 0, len(order) - 1)
    height = np.zeros(len(x), np.float32)
    dirt = np.zeros(len(x), np.float32)
    if 'ink' in maps:
        # The old picture is dark around its islands, so nothing is taken from the last texels before an edge
        deep = mask
        for _ in range(5): deep = deep & np.roll(deep, 1, 0) & np.roll(deep, -1, 0) & np.roll(deep, 1, 1) & np.roll(deep, -1, 1)
        dirt = np.clip(maps['ink'][iy, ix, 0], 0, 1) * deep[iy, ix]
        if g.black:
            full = maps['ink'][iy, ix, 0] > .85
            mid[full], dirt[full] = order.index(g.black), 0
    ink = {}
    for m in g.marks:
        k = m[0]
        if k == 'paint':
            sel = pick(m[3])
            hit = np.zeros(len(x), bool)
            hit[sel] = m[2](f[sel], u[sel], x[sel])
            mid[hit] = order.index(m[1])
        elif k == 'swap':
            hit = pick(m[4]) & (mid == order.index(m[1]))
            hit[hit] = m[3](f[hit], u[hit], x[hit])
            mid[hit] = order.index(m[2])
        elif k in ('line', 'seam'):
            if k == 'seam':
                _, c, w, only, lean = m
                d = abs(f - c - lean * u)
                sel = pick(only)
            else:
                _, pts, side, w, only = m
                sel = pick(only) & sides(side)
                q = np.stack([f, u] if side not in 'tb' else [f, x], 1)
                d = np.full(len(x), 9., np.float32)
                for a, b in zip(pts, pts[1:]):
                    a, b = np.array(a, np.float32), np.array(b, np.float32)
                    t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
                    d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
            cut = (1 - step(w * .25, w * .75, d)) * sel
            height -= cut * w * .55
            dirt = np.maximum(dirt, cut * .85)
        elif k == 'screw':
            _, cf, cu, r, side, only = m
            sel = pick(only) & sides(side)
            q = np.stack([f, x], 1) if side in 'tb' else np.stack([f, u], 1)
            q = q - (cf, cu)
            d = np.linalg.norm(q, axis=1)
            a = np.arctan2(q[:, 1], q[:, 0]) + cf * 90
            hexa = d * np.cos((a + math.pi / 6) % (math.pi / 3) - math.pi / 6)
            on = sel & (d < r)
            rim = sel * (1 - step(r * .08, r * .22, abs(d - r)))
            hole = sel * (1 - step(r * .40, r * .52, hexa))
            height -= rim * r * .22 + hole * r * .3
            dirt = np.maximum(dirt, np.maximum(rim * .8, hole * .95))
            mid[on] = order.index('steel')
        elif k == 'text':
            _, s, cf, cu, size_, side, mt, only = m
            sel = np.nonzero(pick(only) & sides(side))[0]
            tri = glyphs(s, size_)
            # Text reads left to right: toward the rear on the right side, toward the muzzle on the left... seen from outside.
            a = (f[sel] - cf) * (-1 if side == 'l' else 1) if side in 'lr' else (f[sel] - cf)
            b = u[sel] - cu if side in 'lr' else -(x[sel] - cu)
            hit = inside(tri, a, b)
            worn = fbm(P[sel] * 420) > .30
            mid[sel[hit & worn]] = order.index(mt)
        elif k == 'bump':
            sel = pick(m[2])
            height[sel] += m[1](P[sel], N[sel])

    # Material values, then age: lighter edges, chips down to metal, dirt in corners.
    T = [mats[n] for n in order]
    get = lambda k, d=0.: np.array([t.get(k, d) for t in T], np.float32)[mid]
    base = np.stack([lin(t['c']) for t in T])[mid]
    rough, metal, wear = get('r'), get('m'), get('wear', .6) * np.array([p.wear for p in g.parts], np.float32)[pid]
    big, medium, fine = fbm(P * 26), fbm(P * 130), noise(P * 900)
    brushed = noise(P * np.array([950, 45, 950], np.float32))
    col = base * (1 + (big - .5)[:, None] * .22 + (fine - .5)[:, None] * get('grain', .06)[:, None])
    if g.fade: col *= g.fade(f, u, x)[:, None]
    col *= (1 + (brushed - .5) * .16 * metal)[:, None]
    lift = step(.10, .42, edge) * get('edge', .5)
    col += (np.maximum(base * 1.7, base + .035) - col) * (lift * .75)[:, None]
    rough = rough + (big - .5) * .16 + (fine - .5) * .05 + (brushed - .5) * .10 * metal - lift * .08
    line = noise(P @ np.array([[.8, .1, .6], [.2, 1, .1], [-.6, .1, .8]], np.float32) * np.array([1300, 38, 1300], np.float32))
    scr = step(.90, .97, line) * step(.55, .75, big) * get('scr', .5)
    chip = np.clip(step(.30, .42, edge + (medium - .5) * .75 + (fine - .5) * .22 - .06) * wear, 0, 1)
    under = np.stack([lin(t.get('under', 0x8d9298)) for t in T])[mid]
    col += (under - col) * (chip * .92)[:, None]
    col += (base * 1.6 + .02 - col) * (scr * .5)[:, None]
    um = get('um', 1.)
    metal = metal + (um - metal) * chip
    rough = rough + (.34 - rough) * chip * um + scr * .08
    dust = np.clip(step(.12, .6, cav) * .75 + dirt, 0, 1)
    col *= (1 - .72 * dust)[:, None]
    rough = np.clip(rough + dust * .15, .06, 1)
    metal = metal * (1 - dust * .6)
    col *= (.30 + .70 * np.clip(ao, 0, 1) ** 1.1)[:, None]
    height += (fine - .5) * get('tex', .00004)

    # Slope of the height field along both texture axes, in metres per metre.
    H, S = np.zeros((size, size), np.float32), np.full((size, size), -1, np.int32)
    H[iy, ix] = height
    S[iy, ix] = np.arange(len(x))
    n = maps['n'][iy, ix, :3] * 2 - 1
    for axis, (dy, dx) in enumerate(((0, 1), (1, 0))):
        a, b = S[iy, np.maximum(ix - dx, 0)] if dx else S[np.maximum(iy - 1, 0), ix], S[iy, np.minimum(ix + dx, size - 1)] if dx else S[np.minimum(iy + 1, size - 1), ix]
        ok = (a >= 0) & (b >= 0)
        d = np.linalg.norm(P[b] - P[a], axis=1)
        ok &= (d < .006 * g.coarse) & (d > 1e-7)
        n[ok, axis] -= np.clip((height[b] - height[a])[ok] / d[ok], -1.4, 1.4) * n[ok, 2]
    n /= np.linalg.norm(n, axis=1)[:, None]

    out = {}
    for k, v in (('c', col), ('n', n * .5 + .5), ('m', np.stack([np.ones_like(rough), rough, np.clip(metal, 0, 1)], 1))):
        im = np.zeros((size, size, 3), np.float32)
        im[iy, ix] = v
        out[k] = im
    return out, mask


def halve(im, mask):
    """Averages 2 x 2 texels, counting only covered ones."""
    s = mask.shape[0] // 2
    w = mask.reshape(s, 2, s, 2).astype(np.float32)
    n = w.sum((1, 3))
    return (im.reshape(s, 2, s, 2, -1) * w[..., None]).sum((1, 3)) / np.maximum(n, 1)[..., None], n > 0


def spread(px, mask, n=12):
    """Bleeds colours past the edge of every island."""
    px, mask = px.copy(), mask.copy()
    for _ in range(n):
        s, w = np.zeros_like(px), np.zeros(mask.shape)
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            m = np.roll(mask, d, ax)
            s += np.roll(px, d, ax) * m[..., None]
            w += m
        new = ~mask & (w > 0)
        px[new] = s[new] / w[new][:, None]
        mask |= new
    px[~mask] = px[mask].mean(0)
    return px


CWEBP = '/opt/homebrew/bin/cwebp'

def write(path, rgb, q):
    h, w, _ = rgb.shape
    im = bpy.data.images.new('out', w, h, is_data=True)
    im.pixels.foreach_set(np.dstack([np.clip(rgb, 0, 1), np.ones((h, w))]).astype(np.float32).ravel())
    if not os.path.exists(CWEBP):
        # Blender's own WebP: a little softer in the colours, but nothing to install.
        im.filepath_raw, im.file_format = path + '.webp', 'WEBP'
        im.save(quality=min(100, q + 8))
        bpy.data.images.remove(im)
        return
    im.filepath_raw, im.file_format = path + '.png', 'PNG'
    im.save()
    bpy.data.images.remove(im)
    subprocess.run([CWEBP, '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', path + '.png', '-o', path + '.webp'], check=True)
    os.remove(path + '.png')


# ---------------------------------------------------------------- export

def arrays(o):
    """Vertices split where uv or normal differ, ready for the graphics card."""
    me = o.data
    me.calc_loop_triangles()
    vi = loops(o)
    uv = np.zeros(len(vi) * 2)
    if 'atlas' in me.uv_layers: me.uv_layers['atlas'].data.foreach_get('uv', uv)
    nor = np.empty(len(vi) * 3)
    me.corner_normals.foreach_get('vector', nor)
    uv, nor = np.clip(uv.reshape(-1, 2), 0, 1), to_three(nor.reshape(-1, 3))
    key = np.column_stack([vi, np.round(uv * 65535), np.round(nor * 40)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    tri = inv.ravel()[tri]
    _, at = np.unique(tri, return_index=True)
    order = tri[np.sort(at)]
    new = np.empty(len(first), int)
    new[order] = np.arange(len(order))
    first = first[order]
    return dict(p=to_three(coords(o))[vi[first]], n=nor[first], uv=uv[first], tri=new[tri])


def keep(o, ids, name):
    """The part of a merged mesh that belongs to some parts."""
    c = link(o.data.copy(), name)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    lay = bm.verts.layers.int['pid']
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[lay] not in ids], context='VERTS')
    bm.to_mesh(c.data)
    bm.free()
    return c


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def export(g, mats, folder, size=1024, far=1700):
    os.makedirs(folder, exist_ok=True)
    t0 = time.time()
    lo, hi = joined([p.lo for p in g.parts], 'lo'), joined([p.hi for p in g.parts], 'hi')
    for p in g.parts:
        for o in (p.lo, p.hi): o.hide_render = True
    print(f'  {g.id}: {len(g.parts)} parts, {tris(lo)} triangles, original {tris(hi)}', flush=True)
    if os.environ.get('GUN_COUNT'): print('    ', ', '.join(f'{p.lo.name[:-3]} {tris(p.lo)}' for p in sorted(g.parts, key=lambda p: -tris(p.lo))[:9]), flush=True)
    unwrap(lo, g, g.gap or .0032 * g.coarse)
    maps = bake_maps(lo, hi, size * 2, g.coarse, g.cage, g.relief, g.ink)
    tex, mask = shade(g, maps, size * 2, mats)
    small = {k: halve(v, mask) for k, v in tex.items()}
    cover = small['c'][1]
    c = small['c'][0]
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    n = small['n'][0] * 2 - 1
    n = n / np.maximum(np.linalg.norm(n, axis=2), 1e-6)[..., None] * .5 + .5
    write(f'{folder}/{g.id}_c', spread(c, cover), 84)
    write(f'{folder}/{g.id}_n', spread(n, cover), 84)
    write(f'{folder}/{g.id}_m', spread(small['m'][0], cover), 76)

    home = np.array(g.places['home'])
    blob, list_ = b'', []
    total = tris(lo)
    for group in ('body', 'mag', 'bolt'):
        ids = {i for i, p in enumerate(g.parts) if p.group == group}
        if not ids: continue
        near = keep(lo, ids, group)
        dist = link(near.data.copy(), group + '_far')
        m = dist.modifiers.new('d', 'DECIMATE')
        m.ratio, m.use_collapse_triangulate = min(1, far / total), True
        applied(dist)
        list_ += [(group, 0, 'tex', 0, near), (group, 1, 'tex', 0, dist)]
    list_ += [(group, 0, kind, color, o) for kind, color, group, o in g.extra]
    head = dict(id=g.id, places={k: list(v) for k, v in g.places.items()}, parts=[])
    for group, lod, kind, color, o in list_:
        a = arrays(o)
        p = a['p'] - (home if group == 'mag' else 0)
        low = p.min(0) - 1e-5
        span = p.max(0) + 1e-5 - low
        e = dict(g=group, lod=lod, kind=kind, c=color, n=len(p), min=low.round(6).tolist(), size=span.round(6).tolist())
        pack = dict(p=np.round((p - low) / span * 65535).astype('<u2'), nor=np.round(np.clip(a['n'], -1, 1) * 127).astype('i1'), uv=np.round(a['uv'] * 65535).astype('<u2'), i=a['tri'].astype('<u2'))
        if kind != 'tex': del pack['uv']
        for k, v in pack.items():
            blob += b'\0' * (-len(blob) % 4)
            e[k] = [len(blob), int(v.size)]
            blob += v.tobytes()
        head['parts'].append(e)
    h = json.dumps(head, separators=(',', ':')).encode()
    h += b' ' * (-(len(h) + 4) % 4)
    z = base64.b64encode(gzip.compress(struct.pack('<I', len(h)) + h + blob, 9, mtime=0)).decode()
    with open(f'{folder}/{g.id}.json', 'w') as fh: json.dump([z[i:i + 60000] for i in range(0, len(z), 60000)], fh, separators=(',', ':'))
    print(f"  {g.id} done {time.time() - t0:.0f}s, atlas {cover.mean():.2f} used,", ', '.join(f"{e['g']}{'' if not e['lod'] else ' far'} {e['i'][1] // 3}t" for e in head['parts']),
          {x: os.path.getsize(f'{folder}/{g.id}{x}') // 1024 for x in ('.json', '_c.webp', '_n.webp', '_m.webp')}, 'KB', flush=True)
    return lo, hi
