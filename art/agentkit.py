"""Modelling kit for the characters: bodies, garments, plates, straps, hair, skin weights.

Everything here lives in Blender's frame: z up, the character faces -y, their left is +x.
"""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector, geometry, noise
from mathutils.bvhtree import BVHTree

BONES = ['hips', 'torso', 'head', 'upper0', 'upper1', 'fore0', 'fore1', 'hand0', 'hand1', 'thigh0', 'thigh1', 'shin0', 'shin1', 'foot0', 'foot1',
         'spine', 'neck', 'shoulder0', 'shoulder1', 'elbow0', 'elbow1', 'wrist0', 'wrist1', 'groin0', 'groin1', 'knee0', 'knee1']
IDX = {n: i for i, n in enumerate(BONES)}
# A joint is bent by a helper bone that turns half as far as its neighbours, which keeps the volume of the limb.
HALF = [('spine', 'hips', 'torso'), ('neck', 'torso', 'head')] + [(h + s, a + (s if a not in ('torso', 'hips') else ''), b + s)
        for s in '01' for h, a, b in (('shoulder', 'torso', 'upper'), ('elbow', 'upper', 'fore'), ('wrist', 'fore', 'hand'), ('groin', 'hips', 'thigh'), ('knee', 'thigh', 'shin'))]
SCALE = 1.05
# Joints of the left side, measured on the meshes.
JOINTS = {
    'male': dict(shoulder=(.170, .015, 1.385), elbow=(.268, .012, 1.13), wrist=(.360, -.046, .922), knuckle=(.392, -.083, .82), hip=(.092, -.005, .90), knee=(.128, .000, .478), ankle=(.172, .050, .088), toe=(.215, -.06, .02), waist=(0, -.01, 1.02), neck=(0, .012, 1.445), top=(0, 0, 1.684)),
    'female': dict(shoulder=(.152, .012, 1.338), elbow=(.222, .026, 1.10), wrist=(.326, -.014, .898), knuckle=(.366, -.06, .795), hip=(.085, -.005, .885), knee=(.106, .004, .478), ankle=(.124, .030, .088), toe=(.15, -.08, .02), waist=(0, -.015, 1.02), neck=(0, .008, 1.40), top=(0, 0, 1.641)),
}
V = lambda *a: np.array(a, float)
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)


def mesh_object(name, verts, faces, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def coords(o):
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', v)
    return v.reshape(-1, 3)


def set_coords(o, v):
    o.data.vertices.foreach_set('co', np.asarray(v, float).ravel())
    o.data.update()


def normals(o):
    n = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('normal', n)
    return n.reshape(-1, 3)


def faces_of(o): return [tuple(p.vertices) for p in o.data.polygons]


def apply(o):
    """Bakes modifiers and transform into the mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(o.matrix_world)
    o.modifiers.clear()
    old = o.data
    o.data = me
    o.matrix_world = Matrix()
    if old.users == 0: bpy.data.meshes.remove(old)
    return o


def modify(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m


def copy(o, name):
    c = o.copy()
    c.data = o.data.copy()
    c.name = name
    bpy.context.scene.collection.objects.link(c)
    return c


def adjacency(o):
    e = np.empty(len(o.data.edges) * 2, int)
    o.data.edges.foreach_get('vertices', e)
    return e.reshape(-1, 2)


def relax(o, n=5, k=0.5, mask=None, keep_edges=True):
    """Laplacian smoothing that leaves open borders alone unless told otherwise."""
    v, e = coords(o), adjacency(o)
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)
    w = np.full(len(v), k) if mask is None else mask * k
    if keep_edges: w = np.where(border(o), 0, w)
    for _ in range(n):
        s = np.zeros_like(v)
        np.add.at(s, e[:, 0], v[e[:, 1]])
        np.add.at(s, e[:, 1], v[e[:, 0]])
        v += (s / deg[:, None] - v) * w[:, None]
    set_coords(o, v)
    return o


def border(o):
    b = np.zeros(len(o.data.vertices), bool)
    cnt = {}
    for p in o.data.polygons:
        for k in p.edge_keys: cnt[k] = cnt.get(k, 0) + 1
    for k, c in cnt.items():
        if c == 1: b[list(k)] = True
    return b


def relax_border(o, n=6, k=0.5):
    """Evens out the outline of an open mesh."""
    cnt = {}
    for p in o.data.polygons:
        for e in p.edge_keys: cnt[e] = cnt.get(e, 0) + 1
    e = np.array([k_ for k_, c in cnt.items() if c == 1])
    if not len(e): return o
    v = coords(o)
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)
    on = deg == 2
    for _ in range(n):
        s = np.zeros_like(v)
        np.add.at(s, e[:, 0], v[e[:, 1]])
        np.add.at(s, e[:, 1], v[e[:, 0]])
        v[on] += (s[on] / deg[on][:, None] - v[on]) * k
    set_coords(o, v)
    return o


def cut(o, point, normal, where=None):
    """Removes everything on the side the normal points to, leaving a straight edge. where(x, y, z) limits the cut to one area."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    fs = [f for f in bm.faces if where is None or where(*f.calc_center_median())]
    geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector(point), plane_no=Vector(normal), clear_outer=True)
    bm.to_mesh(o.data)
    bm.free()
    return o


def score(o, point, normal, where=None, groove=0):
    """Cuts an edge line into the surface without removing anything, so that paint can change exactly there. groove: depth of the seam."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    fs = [f for f in bm.faces if where is None or where(*f.calc_center_median())]
    geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    r = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector(point), plane_no=Vector(normal))
    if groove:
        bm.normal_update()
        line = {v for x in r['geom_cut'] for v in (x.verts if isinstance(x, bmesh.types.BMEdge) else [x])}
        flat = Vector(normal).normalized()
        # Sink within the cutting plane, so the line itself stays put.
        for v, n in [(v, v.normal - flat * v.normal.dot(flat)) for v in line]:
            if n.length > .2: v.co -= n.normalized() * groove
    bm.to_mesh(o.data)
    bm.free()
    return o


def seal(o):
    """Closes open borders."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(o.data)
    bm.free()
    return o


def drop_loose(o, keep=None):
    """Keeps the largest connected piece, or the piece nearest to `keep`."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    seen, parts = set(), []
    for v in bm.verts:
        if v in seen: continue
        q, part = [v], []
        seen.add(v)
        while q:
            a = q.pop()
            part.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); q.append(b)
        parts.append(part)
    best = max(parts, key=len) if keep is None else min(parts, key=lambda p: min((v.co - Vector(keep)).length for v in p) - (0 if len(p) > 20 else -9))
    ids = set(best)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in ids], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    return o


def filtered(o, name, fn):
    """Copy of the faces whose centre satisfies fn(xyz array) -> bool array."""
    v, f = coords(o), faces_of(o)
    c = np.array([v[list(a)].mean(0) for a in f])
    keep = fn(c)
    used = sorted({i for a, k in zip(f, keep) if k for i in a})
    new = {i: j for j, i in enumerate(used)}
    out = mesh_object(name, v[used], [[new[i] for i in a] for a, k in zip(f, keep) if k])
    out['src'] = 0
    for g in o.vertex_groups: out.vertex_groups.new(name=g.name)
    return out, used


def bvh(o):
    return BVHTree.FromPolygons([Vector(p) for p in coords(o)], faces_of(o), all_triangles=False)


# ---------------------------------------------------------------- bodies

class Body:
    """A base body with joints and weights. Built once per sex, then copied and reshaped per agent."""
    def __init__(self, sex):
        self.sex = sex
        src = bpy.data.objects[f'GEO-body_{sex}_realistic']
        v = coords(src) * SCALE
        v[:, 2] -= v[:, 2].min()
        v[:, 0] -= (v[:, 0].max() + v[:, 0].min()) / 2
        self.v, self.f = v, faces_of(src)
        self.j = {k: V(*p) * SCALE for k, p in JOINTS[sex].items()}
        eye = src.children[0] if src.children[0].name.endswith('.L') else src.children[1]
        self.eye = np.array(src.matrix_world.inverted() @ eye.matrix_world.translation) * SCALE
        self.eye_r = eye.dimensions[0] / 2 * SCALE
        self.curl()
        self.w = self.heat()

    def at(self, name, s=1): return self.j[name] * V(s, 1, 1)

    def pieces(self, idx):
        """Connected groups among some vertices."""
        inside, adj = set(int(i) for i in idx), {int(i): [] for i in idx}
        for f in self.f:
            for a, b in zip(f, f[1:] + f[:1]):
                if a in inside and b in inside: adj[a].append(b); adj[b].append(a)
        seen, out = set(), []
        for i in inside:
            if i in seen: continue
            q, part = [i], []
            seen.add(i)
            while q:
                a = q.pop()
                part.append(a)
                for b in adj[a]:
                    if b not in seen: seen.add(b); q.append(b)
            out.append(np.array(part))
        return out

    def curl(self):
        """Bends the straight fingers of the base mesh round an imaginary grip."""
        self.hand = {}
        first = dict(self.j)
        for s in (1, -1):
            v = self.v
            W, K = (first[k] * V(s, 1, 1) for k in ('wrist', 'knuckle'))
            up = unit(K - W)
            sel = np.where(((v - W) @ up > 0.012) & (v[:, 0] * s > 0.2) & (np.linalg.norm(v - W, axis=1) < 0.26))[0]
            _, _, ax = np.linalg.svd(v[sel] - v[sel].mean(0), full_matrices=False)
            along = ax[0] if ax[0] @ up > 0 else -ax[0]
            palm = ax[2] if ax[2][0] * s < 0 else -ax[2]          # faces the thigh
            across = np.cross(along, palm)
            if across[1] > 0: across = -across                    # points to the thumb
            W = W + along * .045
            self.j['wrist' if s > 0 else 'wrist_r'] = W
            t = (v[sel] - W) @ along
            fingers = [q for q in self.pieces(sel[t > .127]) if len(q) > 20]
            fingers.sort(key=lambda q: -(v[q].mean(0) @ across))
            thumb = min((q for q in self.pieces(sel[t > .085])), key=len)
            P = v[sel] - W
            x, y, z = P @ across, P @ palm, P @ along
            # Which finger each vertex belongs to, by distance to the finger's own line.
            lines = []
            for q in fingers:
                c = v[q].mean(0) - W
                _, _, a = np.linalg.svd(v[q] - v[q].mean(0), full_matrices=False)
                d = a[0] if a[0] @ along > 0 else -a[0]
                lines.append((c, d, ((v[q] - W) @ along).max()))
            is_thumb = (z < .125) & (z > .0) & (x > .032 + z * .28)
            dist = np.stack([np.linalg.norm(np.cross(P - c, d), axis=1) for c, d, _ in lines])
            own = dist.argmin(0)
            base = .1
            new = P.copy()
            soft = lambda a, c, h: np.clip((a - c) / h + .5, 0, 1)
            flex = [(.55, 1.0, .5), (.9, 1.2, .6), (.95, 1.25, .6), (1.0, 1.25, .6)] if s < 0 else [(.75, 1.0, .5), (.82, 1.05, .55), (.9, 1.1, .55), (.95, 1.1, .55)]
            for k, (c, d, tip) in enumerate(lines):
                m = (own == k) & ~is_thumb & (z > .06)
                L = tip - base
                foot = c + d * ((base - c @ along) / (d @ along))
                q = P[m]
                # Bring the splayed finger into line first, then flex joint by joint from the tip down.
                a = math.atan2(d @ across, d @ along) * .8
                w = soft(z[m], base + .005, .035)
                q = foot + turn(q - foot, palm if np.cross(palm, along) @ across > 0 else -palm, -a * w)
                for frac, ang, h in ((.74, flex[k][2], .02), (.42, flex[k][1], .024), (.0, flex[k][0], .036)):
                    o_ = foot + (along * (L * frac)) + palm * .004
                    w = soft(z[m], base + L * frac, h)
                    q = o_ + turn(q - o_, across, ang * w * sgn(across, along, palm))
                new[m] = q
            m = is_thumb
            root = across * .03 + along * .03
            q = P[m]
            far = np.clip(((q - root) @ unit(across * .6 + along * .8)) / .05, 0, 1)
            q = root + turn(q - root, along, .75 * far * sgn(along, across, palm))
            tip = root + unit(across * .45 + along * .75 + palm * .35) * .055
            w = np.clip(((q - tip) @ unit(along)) / .03 + .5, 0, 1)
            q = tip + turn(q - tip, unit(across), .5 * w * sgn(across, along, palm))
            new[m] = q
            self.v = v.copy()
            self.v[sel] = W + new
            self.hand[s] = dict(W=W, along=along, palm=palm, across=across, sel=sel)
        # Even out the creases the bending left.
        o = mesh_object('tmp', self.v, self.f)
        mask = np.zeros(len(self.v))
        for h in self.hand.values(): mask[h['sel']] = np.clip(((self.v[h['sel']] - h['W']) @ h['along'] - .03) / .03, 0, 1)
        relax(o, 3, .45, mask)
        self.v = coords(o)
        bpy.data.objects.remove(o)

    def joint(self, name, s=1):
        if name == 'wrist': return self.j['wrist' if s > 0 else 'wrist_r']
        return self.j[name] * V(s, 1, 1)

    def frames(self):
        """Bones as (head, tail)."""
        j, out = self.joint, {}
        out['hips'] = (self.j['waist'] - V(0, 0, .02), V(0, 0, self.j['hip'][2] - .03))
        out['torso'] = (self.j['waist'], self.j['neck'] - V(0, 0, .02))
        out['head'] = (self.j['neck'] + V(0, 0, .02), self.j['top'])
        for i, s in ((0, -1), (1, 1)):
            h = self.hand[s]
            out[f'upper{i}'] = (j('shoulder', s), j('elbow', s))
            out[f'fore{i}'] = (j('elbow', s), j('wrist', s))
            out[f'hand{i}'] = (j('wrist', s), j('wrist', s) + h['along'] * .14)
            out[f'thigh{i}'] = (j('hip', s), j('knee', s))
            out[f'shin{i}'] = (j('knee', s), j('ankle', s))
            out[f'foot{i}'] = (j('ankle', s), j('toe', s))
        return out

    def heat(self):
        """Blender's bone-heat weights on the main bones, then the helper bones take the middle of every joint."""
        o = mesh_object('heat', self.v, self.f)
        arm = bpy.data.armatures.new('a')
        rig = bpy.data.objects.new('a', arm)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for n, (a, b) in self.frames().items():
            e = arm.edit_bones.new(n)
            e.head, e.tail = a, b
        bpy.ops.object.mode_set(mode='OBJECT')
        for x in bpy.context.selected_objects: x.select_set(False)
        o.select_set(True)
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        w = np.zeros((len(self.v), len(BONES)))
        names = {g.index: IDX[g.name] for g in o.vertex_groups}
        for i, vert in enumerate(o.data.vertices):
            for g in vert.groups: w[i, names[g.group]] = g.weight
        bpy.data.objects.remove(o)
        bpy.data.objects.remove(rig)
        assert (w.sum(1) > 0).mean() > .99, 'heat weighting failed'
        e = np.array([(a, b) for f in self.f for a, b in zip(f, f[1:] + f[:1])])
        deg = np.bincount(e.ravel(), minlength=len(w)).astype(float)
        for _ in range(4):
            s = np.zeros_like(w)
            np.add.at(s, e[:, 0], w[e[:, 1]])
            np.add.at(s, e[:, 1], w[e[:, 0]])
            w = w * .5 + s / deg[:, None] * .5
        return halves(w / w.sum(1, keepdims=True))


def sgn(axis, a, b):
    """+1 when a positive turn about axis carries a towards b."""
    return 1 if np.cross(axis, a) @ b > 0 else -1


def turn(p, axis, ang):
    """Rotates points about an axis through the origin, each by its own angle."""
    axis, ang = unit(axis), np.broadcast_to(ang, len(p))[:, None]
    return p * np.cos(ang) + np.cross(axis, p) * np.sin(ang) + axis * (p @ axis)[:, None] * (1 - np.cos(ang))


def halves(w):
    for h, a, b in HALF:
        A, B, H = IDX[a], IDX[b], IDX[h]
        s = w[:, A] + w[:, B]
        t = np.divide(w[:, B], s, out=np.zeros_like(s), where=s > 1e-6)
        shared = np.minimum(t, 1 - t) * 2 * s
        w[:, H] += shared
        w[:, A] -= np.minimum(shared / 2, w[:, A])
        w[:, B] -= np.minimum(shared / 2, w[:, B])
    return w


# ---------------------------------------------------------------- garments

def garment(body, name, keep, planes, offset=.012, smooth=10, levels=1):
    """Cloth grown from the body: the faces chosen by keep(centres), trimmed by planes [(point, outward normal)], lifted off the skin."""
    o, _ = filtered(body, name, keep)
    for p in planes: cut(o, *p)
    drop_loose(o)
    relax_border(o, 4)
    relax(o, smooth, .5)
    # Lift along normals of the smoothed surface, so muscles do not show through.
    v, n = coords(o), normals(o)
    off = offset(v) if callable(offset) else offset
    set_coords(o, v + n * np.asarray(off).reshape(-1, 1) if np.ndim(off) else v + n * off)
    relax(o, 3, .4)
    if levels:
        modify(o, 'SUBSURF', levels=levels, render_levels=levels)
        apply(o)
    return o


def drape(o, body, pins, ease=.08, frames=18, gravity=.6, stiff=2.0, bend=.15, gap=.004, thick=None, quality=6):
    """Runs a short cloth simulation. The cloth wants to be `ease` larger than it is, so it buckles into folds between the pinned rows.

    pins(xyz) -> 0..1 for how firmly each vertex stays where it is.
    """
    sc = bpy.context.scene
    sc.gravity = (0, 0, -9.81)
    g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(np.clip(pins(coords(o)), 0, 1)):
        if w > 0: g.add([i], float(w), 'REPLACE')
    col = copy(body, 'collider')
    c = modify(col, 'COLLISION')
    col.collision.thickness_outer = gap
    col.collision.thickness_inner = .02
    m = modify(o, 'CLOTH')
    s = m.settings
    s.quality = quality
    s.mass = .15
    s.tension_stiffness = s.compression_stiffness = 15 * stiff
    s.shear_stiffness = 5 * stiff
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 10
    s.shear_damping = 5
    s.bending_damping = .5
    s.air_damping = 4
    s.shrink_min = -ease
    s.shrink_max = -ease
    s.vertex_group_mass = 'pin'
    s.effector_weights.gravity = gravity
    m.collision_settings.use_collision = True
    m.collision_settings.collision_quality = 3
    m.collision_settings.distance_min = gap
    m.collision_settings.use_self_collision = False
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    apply(o)
    sc.frame_set(1)
    bpy.data.objects.remove(col)
    o.vertex_groups.clear()
    return o


# ---------------------------------------------------------------- hard parts

def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def round_poly(pts, r, n=3):
    """Outline with rounded corners. r may be one number or one per corner."""
    out, m = [], len(pts)
    pts = [np.array(p, float) for p in pts]
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % m]
        k = r[i] if hasattr(r, '__len__') else r
        la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p)
        k = min(k, la * .45, lb * .45)
        if k <= 0: out.append(p); continue
        s, e = p + (a - p) / la * k, p + (b - p) / lb * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    return out


def panel(tree, outline, origin, right, up, offset=.012, thick=.012, bevel=.004, res=.022, soften=3, reach=.4, name='panel', bulge=0, inner=True):
    """A plate cut to an outline (right, up) and wrapped onto the surface behind it.

    origin: a point in front of the body; the outline is projected against cross(right, up).
    """
    right, up = unit(right), unit(up)
    out = unit(np.cross(right, up))
    pts = [np.array(p, float) for p in outline]
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0: pts.reverse()
    ring = []
    for a, b in zip(pts, pts[1:] + pts[:1]):
        n = max(1, int(round(np.linalg.norm(b - a) / res)))
        ring += [a + (b - a) * i / n for i in range(n)]
    P = np.array(ring)
    lo, hi = P.min(0), P.max(0)
    inside = []
    for x in np.arange(lo[0] + res * .5, hi[0], res):
        for y in np.arange(lo[1] + res * .5, hi[1], res):
            q = np.array([x, y])
            a, b = P, np.roll(P, -1, 0)
            c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0])
            ab = b - a
            t = np.clip(((q - a) * ab).sum(1) / np.maximum((ab * ab).sum(1), 1e-12), 0, 1)
            if c.sum() % 2 and np.linalg.norm(q - a - ab * t[:, None], axis=1).min() > res * .55: inside.append(q)
    nb = len(P)
    all2 = [Vector(p) for p in P] + [Vector(p) for p in inside]
    vs, _, fs, src, _, _ = geometry.delaunay_2d_cdt(all2, [(i, (i + 1) % nb) for i in range(nb)], [], 1, 1e-6)
    order = {}
    for i, o_ in enumerate(src): order[o_[0] if o_ else None] = i
    co, miss = [], []
    for i, q in enumerate(vs):
        o_ = Vector(np.asarray(origin) + right * q.x + up * q.y)
        h, n, _, d = tree.ray_cast(o_, Vector(-out), reach)
        if h is None: h = o_ - Vector(out) * (reach * .5); miss.append(i)
        co.append(np.array(h))
    co = np.array(co)
    if miss:
        ok = [i for i in range(len(co)) if i not in set(miss)]
        for i in miss:
            q = min(ok, key=lambda k: (vs[k] - vs[i]).length)
            co[i] += out * ((co[q] - co[i]) @ out - .3 * (vs[q] - vs[i]).length)
    o = mesh_object(name, co, fs)
    relax(o, soften, .5, keep_edges=False if soften > 0 else True)
    co = coords(o)
    n = normals(o)
    if (n @ out).mean() < 0: n = -n; fs = [f[::-1] for f in fs]
    # Plates bend less sharply than the body below them.
    if bulge:
        w = np.array([min(np.linalg.norm(np.array(q) - P, axis=1).min() / (np.ptp(P, axis=0).min() * .5), 1) for q in vs])
        co = co + n * (bulge * np.sin(w * math.pi / 2))[:, None]
    bpy.data.objects.remove(o)
    loop = [order[i] for i in range(nb)]
    a = co[loop]
    t = np.roll(a, -1, 0) - np.roll(a, 1, 0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    nn = n[loop]
    inward = np.cross(nn, t)
    k = len(co)
    top = co + n * (offset + thick)
    top[loop] = a + nn * (offset + thick) + inward * bevel
    mid = a + nn * (offset + thick - bevel)
    low = a + nn * offset * (0 if inner else 1)
    verts = np.vstack([top, mid, low])
    faces = [tuple(f) for f in fs]
    for i in range(nb):
        j = (i + 1) % nb
        faces.append((loop[j], loop[i], k + i, k + j))
        faces.append((k + j, k + i, k + nb + i, k + nb + j))
    o = mesh_object(name, verts, faces)
    # The rim folds out flat around the face, so a plate is a single piece of texture.
    at = np.array([[q.x, q.y] for q in vs])
    e = at[loop]
    d = np.roll(e, -1, 0) - np.roll(e, 1, 0)
    d = np.stack([d[:, 1], -d[:, 0]], 1) / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9)
    at = np.vstack([at, e + d * bevel * 1.4, e + d * (bevel * 1.4 + thick)])
    vi = np.empty(len(o.data.loops), np.int32)
    o.data.loops.foreach_get('vertex_index', vi)
    o.data.uv_layers.new(name='grid').data.foreach_set('uv', at[vi].ravel())
    return o


def slab(outline, thick, bevel=.003, name='slab'):
    """A free-standing plate: the outline (x, y) extruded along z, centred on z = 0."""
    p = [np.array(q, float) for q in outline]
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) < 0: p.reverse()
    n, h = len(p), thick / 2
    d = [unit(p[(i + 1) % n] - p[i - 1]) for i in range(n)]
    inn = [q + V(-t[1], t[0]) * bevel for q, t in zip(p, d)]
    verts = [V(*q, z) for ring_, z in ((inn, -h), (p, -h + bevel), (p, h - bevel), (inn, h)) for q in ring_]
    tris = [tuple(t) for t in geometry.tessellate_polygon([[Vector((*q, 0)) for q in inn]])]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]
    faces += [t[::-1] for t in tris] + [tuple(i + 3 * n for i in t) for t in tris]
    return fix_normals(mesh_object(name, verts, faces))


def place(o, loc=(0, 0, 0), rot=(0, 0, 0), axes=None, scale=(1, 1, 1)):
    """Moves a part. axes: columns giving where its own x, y, z should point."""
    v = coords(o) * np.array(scale)
    R = np.stack([unit(a) for a in axes], 1) if axes is not None else np.array(__import__('mathutils').Euler(rot).to_matrix())
    set_coords(o, v @ R.T + np.array(loc))
    if np.prod(scale) < 0 or np.linalg.det(R) < 0: o.data.flip_normals()
    return o


def bevbox(w, d, h, bevel=.005, seg=1, taper=(1, 1), name='box'):
    """Box centred on the origin, sizes along x, y, z. taper narrows the top."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else (1, 1)
        v.co = (v.co.x * w * k[0], v.co.y * d * k[1], v.co.z * h)
    if bevel > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w * .45, d * .45, h * .45), segments=seg, profile=.6, affect='EDGES')
    return finish(bm, name)


def finish(bm, name):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lathe(profile, seg=16, name='lathe', arc=1.0):
    """Turns (radius, z) points about z. Points at radius 0 close the shape."""
    verts, faces, rows = [], [], []
    for r, z in profile:
        if r < 1e-6: rows.append([len(verts)]); verts.append((0, 0, z)); continue
        n = seg if arc >= 1 else seg + 1
        rows.append(list(range(len(verts), len(verts) + n)))
        verts += [(r * math.cos(2 * math.pi * arc * i / seg), r * math.sin(2 * math.pi * arc * i / seg), z) for i in range(n)]
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            j = (i + 1) % seg if arc >= 1 else i + 1
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: faces.append((a[0], b[j], b[i]))
            elif len(b) == 1: faces.append((a[i], a[j], b[0]))
            else: faces.append((a[i], a[j], b[j], b[i]))
    o = mesh_object(name, verts, faces)
    if arc >= 1: grid_uv(o, rows)
    return o


def rod(r, h, bevel=.003, seg=14, r2=None, name='rod'):
    """Capped cylinder along z, centred."""
    r2 = r if r2 is None else r2
    b = min(bevel, r * .5, r2 * .5, h * .4)
    return lathe([(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], seg, name)


def smooth_path(pts, n):
    """Catmull-Rom through the points, n samples spaced evenly."""
    p = np.array(pts, float)
    if len(p) == 2: return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    fine = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 16, endpoint=False):
            fine.append(.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    fine = np.array(fine + [p[-1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, fine[:, i]) for i in range(3)], 1)


def sweep(path, section, normal=None, scale=None, closed=False, caps=True, name='sweep', uv=False):
    """Drags a closed cross-section [(across, out)] along a path. normal: per-point 'out' directions; scale: per-point (across, out)."""
    path = np.array(path, float)
    n, m = len(path), len(section)
    t = (np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    if normal is None:
        a = unit(np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (0, 1, 0)))
        normal = []
        for i in range(n):
            a = unit(a - t[i] * (a @ t[i]))
            normal.append(a)
    N = np.array(normal, float)
    N = np.broadcast_to(N, (n, 3)).copy()
    N -= t * (N * t).sum(1, keepdims=True)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    B = np.cross(t, N)
    k = np.ones((n, 2)) if scale is None else np.array([(x, x) if np.ndim(x) == 0 else x for x in scale], float)
    sec = np.array(section, float)
    verts = (path[:, None] + B[:, None] * (sec[None, :, :1] * k[:, None, :1]) + N[:, None] * (sec[None, :, 1:] * k[:, None, 1:])).reshape(-1, 3)
    faces = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for a in range(m):
            b = (a + 1) % m
            faces.append((i * m + a, i * m + b, j * m + b, j * m + a))
    if caps and not closed: faces += [tuple(range(m))[::-1], tuple(range((n - 1) * m, n * m))]
    o = mesh_object(name, verts, faces)
    grid_uv(o, [list(range(i * m, i * m + m)) for i in range(n)], rows_closed=closed)
    fix_normals(o)
    if uv: stripe_uv(o, n, m, path, closed)
    return o


def grid_uv(o, rows, rows_closed=False):
    """Unrolls a surface made of rings of points into one flat piece, in metres. Caps are laid out flat beside it."""
    v, uv = coords(o), o.data.uv_layers.new(name='grid').data
    size = [sum(np.linalg.norm(v[a] - v[b]) for a, b in zip(r, r[1:] + r[:1])) for r in rows]
    # The seam runs along the first point of each ring, and every ring is centred on the same line.
    along, across, at = [0.0], {}, {}
    for a, b in zip(rows, rows[1:] + rows[:1]): along.append(along[-1] + float(np.linalg.norm(v[a].mean(0) - v[b].mean(0)) + abs(size[rows.index(b)] - size[rows.index(a)]) * .12))
    for i, r in enumerate(rows):
        d = -size[i] / 2
        for k, p in enumerate(r):
            at[p], across[p] = (i, k), d
            d += float(np.linalg.norm(v[p] - v[r[(k + 1) % len(r)]]))
    for p in o.data.polygons:
        ids = [at.get(i) for i in p.vertices]
        ring = {i for i, _ in ids}
        if len(ring) == 1:
            q = v[list(p.vertices)]
            x = unit(q[1] - q[0])
            y = np.cross(np.array(p.normal), x)
            for li, c in zip(p.loop_indices, q): uv[li].uv = (float((c - q[0]) @ x), float((c - q[0]) @ y))
            continue
        ks = [k for i, k in ids if len(rows[i]) > 1]
        for li, vi, (i, k) in zip(p.loop_indices, p.vertices, ids):
            n = len(rows[i])
            if n == 1: x = (min(ks) + (0 if max(ks) - min(ks) < 2 else max(ks) - min(ks))) * 0.0
            else: x = size[i] / 2 if k == 0 and max(ks) == n - 1 and n > 2 else across[vi]
            wrap = rows_closed and i == 0 and max(ring) == len(rows) - 1 and len(rows) > 2
            uv[li].uv = (along[-1] if wrap else along[i], x)


def stripe_uv(o, n, m, path, closed):
    """u runs along the strap in metres, v across it from 0 to 1."""
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    if closed: d = np.append(d, d[-1] + np.linalg.norm(path[0] - path[-1]))
    lay = o.data.uv_layers.new(name='strip')
    for p in o.data.polygons:
        wrap = closed and {i // m for i in p.vertices} == {0, n - 1}
        for li, vi in zip(p.loop_indices, p.vertices):
            i, a = divmod(vi, m)
            lay.data[li].uv = (d[n] if wrap and i == 0 else d[i], min(1, max(0, a / (m - 1))))


def fix_normals(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(o.data)
    bm.free()
    return o


def circle(r, n=8, flat=1): return [(r * math.cos(2 * math.pi * i / n), r * flat * math.sin(2 * math.pi * i / n)) for i in range(n)]
def tube(pts, r, n=16, seg=7, scale=None, name='tube'): return sweep(smooth_path(pts, n), circle(r, seg), scale=scale, name=name)
def band(w, t, b=.0015): return [(-w / 2, -t * .3), (-w / 2, t - b), (-w / 2 + b, t), (w / 2 - b, t), (w / 2, t - b), (w / 2, -t * .3)]


def strap(tree, pts, width=.03, thick=.004, n=24, lift=.002, name='strap', closed=False):
    """Webbing that follows the surface along a few guide points."""
    p = smooth_path(pts + [pts[0]] if closed else pts, n + 1 if closed else n)
    if closed: p = p[:-1]
    # Guide points may lie inside the body, so look at the surface from outside: away from the spine.
    q, nn = [], []
    for a in p:
        h, m, _, _ = tree.find_nearest(Vector(a))
        q.append(np.array(h))
        nn.append(np.array(m))
    q, nn = np.array(q), np.array(nn)
    even = lambda x: (np.roll(x, 1, 0) + np.roll(x, -1, 0)) / 2 if closed else np.vstack([x[:1], (x[:-2] + x[2:]) / 2, x[-1:]])
    lift = lift + thick * .5 + width * .06          # a flat strap on a round shoulder needs room at its edges
    for _ in range(8):
        q = even(q) * .5 + q * .5
        for i, a in enumerate(q):
            h, m, _, _ = tree.find_nearest(Vector(a))
            m = np.array(m)
            up = (a - np.array(h)) @ m
            if up < lift: q[i] = a + m * (lift - up)
            nn[i] = nn[i] * .5 + m * .5
        nn = even(nn) * .5 + nn * .5
    return sweep(q, band(width, thick), nn, closed=closed, name=name, uv=True)


def ring(tree, centre, axis, width=.03, thick=.004, n=28, lift=.002, reach=.35, name='ring', flare=0, smooth=3, start=(0, -1, 0)):
    """A belt round a limb or the waist: the outline of the surface where a plane cuts it."""
    c, ax = np.array(centre, float), unit(axis)
    u = unit(np.array(start) - ax * (np.array(start) @ ax))
    w = np.cross(ax, u)
    r = []
    for i in range(n):
        a = 2 * math.pi * i / n
        d = u * math.cos(a) + w * math.sin(a)
        h, _, _, dist = tree.ray_cast(Vector(c), Vector(d), reach)      # from the inside, so arms beside the waist do not count
        r.append(dist if h is not None else np.nan)
    r = np.array(r)
    r = np.where(np.isnan(r), np.nanmedian(r), r)
    for _ in range(smooth): r = np.maximum(r, (np.roll(r, 1) + np.roll(r, -1)) / 2) * .5 + (np.roll(r, 1) + np.roll(r, -1)) * .25
    dirs = np.array([u * math.cos(2 * math.pi * i / n) + w * math.sin(2 * math.pi * i / n) for i in range(n)])
    path = c + dirs * (r + lift)[:, None]
    nn = dirs + ax * flare
    o = sweep(path, band(width, thick), nn, closed=True, name=name, uv=True)
    o['r'] = float(r.mean())
    return o


def loft(rows, closed=True, caps=(False, False), name='loft'):
    """Skins rows of equally many points."""
    rows = [np.array(r, float) for r in rows]
    m = len(rows[0])
    verts = np.vstack(rows)
    faces = []
    for i in range(len(rows) - 1):
        for a in range(m if closed else m - 1):
            b = (a + 1) % m
            faces.append((i * m + a, i * m + b, (i + 1) * m + b, (i + 1) * m + a))
    if caps[0]: faces.append(tuple(range(m))[::-1])
    if caps[1]: faces.append(tuple(range((len(rows) - 1) * m, len(rows) * m)))
    return mesh_object(name, verts, faces)


def clear(o, tree, gap, rounds=3, keep=None):
    """Lifts a layer until it lies at least `gap` above what is underneath. keep: vertices to leave alone."""
    for r in range(rounds):
        v = coords(o)
        for i in range(len(v)):
            if keep is not None and keep[i]: continue
            p, n, _, d = tree.find_nearest(Vector(v[i]), .15)
            if p is None: continue
            s = (Vector(v[i]) - p).dot(n)
            if s < gap: v[i] += np.array(n) * (gap - s)
        set_coords(o, v)
        if r < rounds - 1: relax(o, 2, .4)


def shell(o, thick=.004, bevel=0, out=True):
    """Gives an open sheet thickness."""
    modify(o, 'SOLIDIFY', thickness=thick, offset=1 if out else -1, use_rim=True)
    apply(o)
    if bevel:
        modify(o, 'BEVEL', width=bevel, segments=1, limit_method='ANGLE', angle_limit=.7)
        apply(o)
    return o


def fuse(parts, voxel=.006, smooth=4, name='fused'):
    """Melts overlapping shapes into one smooth body."""
    o = join(parts, name)
    modify(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    apply(o)
    relax(o, smooth, .5)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


def join(parts, name='joined'):
    parts = [p for p in parts if p]
    if len(parts) == 1: parts[0].name = name; return parts[0]
    for x in list(bpy.context.selected_objects): x.select_set(False)
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = name
    parts[0].select_set(False)
    return parts[0]


def thin(o, count):
    """Reduces to about `count` vertices."""
    n = len(o.data.vertices)
    if count >= n: return o
    modify(o, 'DECIMATE', ratio=max(.02, count / n), use_collapse_triangulate=False)
    return apply(o)


def warp(o, fn):
    set_coords(o, fn(coords(o)))
    return o


def flip(o, name=None):
    """Mirror image on the other side of the body."""
    c = copy(o, name or o.name + '_m')
    set_coords(c, coords(c) * V(-1, 1, 1))
    c.data.flip_normals()
    return c


# ---------------------------------------------------------------- hair

class Scalp:
    """The skull as seen by hair: where the surface is and how to stay on top of it."""
    def __init__(self, head):
        self.tree = bvh(head)
        v = coords(head)
        top = v[:, 2].max()
        crown = v[v[:, 2] > top - .16]
        self.c = V(0, (crown[:, 1].min() + crown[:, 1].max()) / 2, top - .105)

    def angles(self, v):
        """The inverse of point(): degrees from the face towards the ear and the nape, and degrees up."""
        d = np.asarray(v) - self.c
        return np.degrees(np.arctan2(abs(d[:, 0]), -d[:, 1])), np.degrees(np.arcsin(d[:, 2] / np.linalg.norm(d, axis=1)))

    def point(self, az, el, lift=0):
        """Surface point by direction: az 0 = face, +90 = their left, el 90 = crown."""
        a, e = math.radians(az), math.radians(el)
        d = V(math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))
        h, n, _, _ = self.tree.ray_cast(Vector(self.c + d * .4), Vector(-d), .4)
        return np.array(h) + unit(d) * lift, unit(np.array(n) + d)

    def strand(self, start, heading, length, steps=8, lift=(.012, .02), droop=.0, curl=0, stick=1.0):
        """Walks along the scalp, then falls free. lift: height above the skin at the root and tip."""
        p, n = np.array(start[0], float), np.array(start[1], float)
        d = unit(np.array(heading, float))
        step, path, nn = length / (steps - 1), [], []
        for i in range(steps):
            t = i / (steps - 1)
            q, m, _, dist = self.tree.find_nearest(Vector(p))
            q, m = np.array(q), np.array(m)
            side = (p - q) @ m
            want = lift[0] + (lift[1] - lift[0]) * t
            k = stick if side < want else stick * max(0, 1 - droop * 3 * t)
            if side < want or (k > 0 and dist < .06): p = p + m * (want - side) * (1 if side < want else k * .6)
            path.append(p.copy())
            nn.append(m if dist < .08 else nn[-1])
            d = unit(d - m * (d @ m) * (k if dist < .06 else 0) * .8 + V(0, 0, -droop * t * 2) + np.cross(m, d) * curl)
            p = p + d * step
        return np.array(path), np.array(nn)


LENS = [(-1, 0), (-.5, .58), (.12, .72), (1, 0), (0, -.35)]


def clump(path, nn, width, thick=.45, tip=.12, root=.75, belly=.35):
    """One chunky lock: lens-shaped, widest at `belly`, tapering to a point."""
    n = len(path)
    t = np.linspace(0, 1, n)
    prof = np.where(t < belly, root + (1 - root) * np.sin(t / belly * math.pi / 2), 1 - (1 - tip) * (np.maximum(t - belly, 0) / (1 - belly)) ** 1.7)
    return sweep(path, [(a, b * thick) for a, b in LENS], nn, [(p * width / 2, p * width / 2) for p in prof], name='lock')


# ---------------------------------------------------------------- skin weights

def follow(o, body_tree, body_faces, body_w, bone=None):
    """Weights for a part: copied from the nearest skin, or all on one bone, or {bone: share}."""
    n = len(o.data.vertices)
    w = np.zeros((n, len(BONES)))
    if isinstance(bone, dict):
        for b, k in bone.items(): w[:, IDX[b]] = k
        return w
    if bone: w[:, IDX[bone]] = 1; return w
    v = coords(o)
    bv = follow.v
    for i, p in enumerate(v):
        h, _, f, _ = body_tree.find_nearest(Vector(p))
        idx = list(body_faces[f])
        d = 1 / (np.linalg.norm(bv[idx] - np.array(h), axis=1) + 1e-5)
        w[i] = (body_w[idx] * (d / d.sum())[:, None]).sum(0)
    return w
