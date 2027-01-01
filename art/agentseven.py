"""Số 7 and Số 10, on trial: two footballers on the free male body of Quaternius (Universal Base Characters, CC0, https://quaternius.com).

The body, face and skin are his; hair, kit and shoes are made here. Shown on /dev/ only.
The model is not part of the project: unpack the free pack and point SEVEN_BODY at "Exports/Godot - UE/Male.glb".
"""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import agentkit as K
import agentbuild as B
from agentkit import V, unit, smoothstep, IDX, BONES
from agentbuild import Agent, lin, mix

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.environ.get('SEVEN_BODY') or os.path.join(HERE, '..', '..', 'SquadStrie-local', 'quaternius', 'model', 'Exports', 'Godot - UE', 'Male.glb')
SIDES = ((1, 'l', '1'), (-1, 'r', '0'))


def about(axis, ang): return np.array(Matrix.Rotation(ang, 3, Vector(axis)))
def between(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


class Body:
    """Stands in for agentkit.Body: arms lowered and hands closed exactly as those of the others, so that guns fit."""
    sex = 'male'

    def __init__(self, base, big=1.0):
        """big: the head, for somebody who is going to be made smaller as a whole."""
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(SOURCE))
        new = {o.name.split('.')[0]: o for o in set(bpy.data.objects) - before}
        rig = new['Armature']
        turned = self.pose(rig, base)
        self.own = {}
        for name, key in (('M_Human_Body', 'body'), ('M_Eyes', 'eyes'), ('M_Eyebrows', 'brows'), ('M_Eyelashes', 'lashes')):
            o = new[name]
            for m in o.modifiers:
                if m.type == 'ARMATURE': m.use_deform_preserve_volume = True
            self.groups = {g.index: g.name for g in o.vertex_groups}
            K.apply(o)
            o.parent = None
            o.matrix_world = Matrix()
            o.data.uv_layers[0].name = 'strip'
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5)
            if key == 'body': bmesh.ops.join_triangles(bm, faces=bm.faces[:], cmp_uvs=True, angle_face_threshold=.6, angle_shape_threshold=.6)
            bm.to_mesh(o.data)
            bm.free()
            if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
            for e in o.data.edges: e.use_edge_sharp = False
            o.hide_render = True
            self.own[key] = o
            if key == 'body': self.w = self.weights(o)
        for n in ('Icosphere', 'M_Hair_SimpleParted', 'Armature'):
            if n in new: bpy.data.objects.remove(new[n])
        at = lambda b: turned(b)
        if big != 1:
            foot = at('neck_01')
            for o in self.own.values():
                v = K.coords(o)
                K.set_coords(o, v + (v - foot) * (big - 1) * (smoothstep(foot[2], foot[2] + .09, v[:, 2]) * (abs(v[:, 0]) < .14))[:, None])
        self.v, self.f = K.coords(self.own['body']), K.faces_of(self.own['body'])
        self.j = dict(shoulder=at('upperarm_l'), elbow=at('lowerarm_l'), hip=at('thigh_l'), knee=at('calf_l'), ankle=at('foot_l') + V(0, 0, .025), toe=at('ball_l') + V(0, -.02, .008),
                      waist=at('spine_01') * V(0, 1, 1), neck=V(0, .022, at('neck_01')[2]), top=V(0, 0, self.v[:, 2].max()), wrist=at('hand_l'), wrist_r=at('hand_r'))
        self.hand = {s: dict(base.hand[s], W=at(f'hand_{n}')) for s, n, _ in SIDES}
        e = K.coords(self.own['eyes'])
        e = e[e[:, 0] > 0]
        self.eye = (e.min(0) + e.max(0)) / 2
        self.eye_r = np.ptp(e[:, 0]) / 2

    def pose(self, rig, base):
        """Turns the bones. Returns where the head of a bone went."""
        to = np.array(rig.matrix_world)
        rest = {b.name: (to @ np.append(b.head_local, 1))[:3] for b in rig.data.bones}
        R = {}
        for s, n, _ in SIDES:
            J = lambda k: base.j[k] * V(s, 1, 1)
            W, h = base.hand[s]['W'], base.hand[s]
            out = V(s, 0, 0)
            up = between(out, unit(J('elbow') - J('shoulder')))
            lower = between(up @ out, unit(W - J('elbow'))) @ up
            hand = np.stack([h['along'], h['palm'], h['across']], 1) @ np.stack([out, V(0, 0, -1), V(0, -1, 0)], 1).T
            assert np.linalg.det(hand) > .9
            # Half of what the hand turns over is taken up by the forearm.
            ax = unit(W - J('elbow'))
            a, b = (q - ax * (q @ ax) for q in (lower @ V(0, -1, 0), hand @ V(0, -1, 0)))
            lower = about(ax, .5 * math.atan2(np.cross(a, b) @ ax, a @ b)) @ lower
            R[f'upperarm_{n}'], R[f'lowerarm_{n}'], R[f'hand_{n}'] = up, lower, hand
            curl = lambda ang: about(h['across'], ang * K.sgn(h['across'], h['along'], h['palm']))
            flex = [(.55, 1.0, .5), (.9, 1.2, .6), (.95, 1.25, .6), (1.0, 1.25, .6)] if s < 0 else [(.75, 1.0, .5), (.82, 1.05, .55), (.9, 1.1, .55), (.95, 1.1, .55)]
            for f, bend in zip(('index', 'middle', 'ring', 'pinky'), flex):
                for i in range(3): R[f'{f}_0{i + 1}_{n}'] = curl(sum(bend[:i + 1])) @ hand
            roll = about(h['along'], .45 * K.sgn(h['along'], h['across'], h['palm']))
            R[f'thumb_01_{n}'] = R[f'thumb_02_{n}'] = roll @ hand
            R[f'thumb_03_{n}'] = curl(.35) @ roll @ hand
            # Feet a little apart.
            R[f'thigh_{n}'] = about((0, 1, 0), -s * .055)
            R[f'calf_{n}'] = about((0, 1, 0), -s * .035)
            R[f'foot_{n}'] = about((0, 0, 1), s * .16)
        whole, inv = {}, np.linalg.inv(to)
        for b in rig.data.bones:                      # parents come first
            up = whole.get(b.parent.name if b.parent else None, np.eye(4))
            r = R.get(b.name, up[:3, :3])
            m = np.eye(4)
            m[:3, :3] = r
            m[:3, 3] = (up @ np.append(rest[b.name], 1))[:3] - r @ rest[b.name]
            whole[b.name] = m
        for b in rig.data.bones:
            rig.pose.bones[b.name].matrix = Matrix(inv @ whole[b.name] @ to) @ b.matrix_local
            bpy.context.view_layer.update()
        return lambda n: (whole[n] @ np.append(rest[n], 1))[:3]

    def weights(self, o):
        w = np.zeros((len(o.data.vertices), len(BONES)))
        def to(n):
            i = '1' if n.endswith('_l') else '0'
            for k, b in (('clavicle', 'torso'), ('upperarm', 'upper' + i), ('lowerarm', 'fore' + i), ('hand', 'hand' + i), ('index', 'hand' + i), ('middle', 'hand' + i), ('ring', 'hand' + i), ('pinky', 'hand' + i), ('thumb', 'hand' + i),
                         ('thigh', 'thigh' + i), ('calf', 'shin' + i), ('foot', 'foot' + i), ('ball', 'foot' + i), ('Head', 'head')):
                if n.startswith(k): return {b: 1}
            return {'pelvis': {'hips': 1}, 'root': {'hips': 1}, 'spine_01': {'hips': .5, 'torso': .5}, 'neck_01': {'torso': .5, 'head': .5}}.get(n, {'torso': 1})
        table = {i: to(n) for i, n in self.groups.items()}
        for i, q in enumerate(o.data.vertices):
            for g in q.groups:
                for b, k in table[g.group].items(): w[i, IDX[b]] += k * g.weight
        w /= w.sum(1, keepdims=True)
        e = K.adjacency(o)
        deg = np.bincount(e.ravel(), minlength=len(w)).astype(float)
        for _ in range(3):
            s = np.zeros_like(w)
            np.add.at(s, e[:, 0], w[e[:, 1]])
            np.add.at(s, e[:, 1], w[e[:, 0]])
            w = w * .5 + s / deg[:, None] * .5
        return K.halves(w)


def picture(name, tint=(1, 1, 1), gamma=1.0):
    """A picture of the pack, wrapped the way materials want theirs."""
    im = next(i for i in bpy.data.images if i.name.split('.')[0] == name)
    px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] = np.clip(px[:, :3] ** gamma * np.array(tint), 0, 1)
    out = bpy.data.images.new('seven_' + name, *im.size)
    out.pixels.foreach_set(px.ravel())
    out.pack()
    out['per'] = 1.0
    return out


def carve(material, name):
    """Lets the pack's own relief show on a material."""
    im = next(i for i in bpy.data.images if i.name.split('.')[0] == name)
    N = material.node_tree
    uv, tex, nor = (N.nodes.new(t) for t in ('ShaderNodeUVMap', 'ShaderNodeTexImage', 'ShaderNodeNormalMap'))
    uv.uv_map = nor.uv_map = 'strip'
    im.colorspace_settings.name = 'Non-Color'
    tex.image = im
    N.links.new(uv.outputs[0], tex.inputs[0])
    N.links.new(tex.outputs[0], nor.inputs['Color'])
    bump = next(n for n in N.nodes if n.type == 'BUMP')
    N.links.new(nor.outputs[0], bump.inputs['Normal'])


def lip(o, on, back, thick=.004, deep=.022):
    """Turns the edge of a cloth inward, so that it shows thickness and does not look like paper. on(p): which edges. back(p): the way into the garment."""
    n = K.normals(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    edge = [e for e in bm.edges if e.is_boundary and all(on(np.array(v.co)) for v in e.verts)]
    link = np.array([[v.index for v in e.verts] for e in edge])
    for _ in range(12):                                  # slivers left by the cut point anywhere
        m = n.copy()
        np.add.at(m, link[:, 0], n[link[:, 1]])
        np.add.at(m, link[:, 1], n[link[:, 0]])
        n = m / np.maximum(np.linalg.norm(m, axis=1), 1e-9)[:, None]
    turn = {v: (n[v.index], back(np.array(v.co))) for e in edge for v in e.verts}
    for step in (0, 1):
        out = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
        fresh = [g for g in out if isinstance(g, bmesh.types.BMVert)]
        old = {}
        for v in fresh:
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in turn and w not in fresh: old[v] = turn[w]
        for v in fresh:
            m, b = old[v]
            v.co += Vector(-m * thick) if step == 0 else Vector(b * deep - m * .002)
        turn, edge = old, [g for g in out if isinstance(g, bmesh.types.BMEdge) and all(v in old for v in g.verts)]
    bm.normal_update()
    bm.to_mesh(o.data)
    bm.free()
    return o


def trim(o, on, axis=2, dist=.0045):
    """Clears the slivers a cut leaves along an edge, which would make it ragged. on(p): which edge."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    rim = [v for v in bm.verts if v.is_boundary and on(np.array(v.co))]
    level = {v: v.co.copy() for v in rim}
    near = {e.other_vert(v) for v in rim for e in v.link_edges} - set(rim)
    # Whatever nearly touches the edge joins it.
    goal = {}
    for v in near:
        w = min((e.other_vert(v) for e in v.link_edges if e.other_vert(v) in level), key=lambda w: (w.co - v.co).length)
        if (w.co - v.co).length < dist: goal[v] = w
    bmesh.ops.weld_verts(bm, targetmap=goal)
    rim = [v for v in bm.verts if v.is_boundary and on(np.array(v.co))]
    bmesh.ops.remove_doubles(bm, verts=rim, dist=dist)
    bm.to_mesh(o.data)
    bm.free()
    return o


def lining(a, o, keep, color, lo, weights, gap=.0035):
    """The inside of a wide opening. The game draws only the front of a face, so without it one looks through the cloth. keep(face centres): where."""
    q, _ = K.filtered(o, 'lining', keep)
    K.set_coords(q, K.coords(q) - K.normals(q) * gap)
    q.data.flip_normals()
    a.add(q, 'cloth', color, lo=lo, uvk=.45, weights=weights)


def skin_weights(a, q, only=None):
    """Bone weights of the skin nearest to each point. only(face centre): which skin counts."""
    tree, faces = a.tree, a.f
    if only is not None:
        faces = [f for f in a.f if only(a.v[list(f)].mean(0))]
        tree = BVHTree.FromPolygons([Vector(p) for p in a.v], [tuple(f) for f in faces])
    w = np.zeros((len(q), len(BONES)))
    for i, p in enumerate(q):
        h, _, f, _ = tree.find_nearest(Vector(p))
        ix = list(faces[f])
        d = 1 / (np.linalg.norm(a.v[ix] - np.array(h), axis=1) + 1e-5)
        w[i] = (a.w[ix] * (d / d.sum())[:, None]).sum(0)
    return w


def even(o, x, rounds):
    """Evens out a value over a cloth, along its threads and not through the air."""
    e = np.array([tuple(q.vertices) for q in o.data.edges])
    deg = np.maximum(np.bincount(e.ravel(), minlength=len(x)), 1).astype(float)
    for _ in range(rounds):
        t = np.zeros_like(x)
        np.add.at(t, e[:, 0], x[e[:, 1]])
        np.add.at(t, e[:, 1], x[e[:, 0]])
        x = x * .4 + (t.T / deg).T * .6
    return x


def worn(o, x, rounds, only=None):
    """The evened value as a function of place, read from the nearest point of the cloth itself."""
    x, v = even(o, x, rounds), K.coords(o)
    if only is not None: x, v = x[only], v[only]
    tree = KDTree(len(v))
    for i, p in enumerate(v): tree.insert(Vector(p), i)
    tree.balance()
    return lambda q: x[[tree.find(Vector(p))[1] for p in q]]


def creases(o, lines):
    """Raises soft folds on a cloth. Each line: (face -1 front or 1 back, x0, z0, x1, z1, height, half width), strongest at its start, with a dip beside it."""
    K.modify(o, 'SUBSURF', levels=1, render_levels=1)
    K.apply(o)
    v, n = K.coords(o), K.normals(o)
    up = np.zeros(len(v))
    for face, x0, z0, x1, z1, h, w in lines:
        a, b = V(x0, z0), V(x1, z1)
        q = v[:, (0, 2)]
        u = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        d = np.linalg.norm(q - a - u[:, None] * (b - a), axis=1) / w
        up += 1.25 * h * (1 - u) ** .7 * (np.exp(-d ** 2) - .45 * np.exp(-((d - 1.9) / .8) ** 2)) * smoothstep(.05, .45, n[:, 1] * face)
    K.set_coords(o, v + n * up[:, None])


def footballer(base, id, look):
    """look: see SEVEN and TEN at the end."""
    body = Body(base, look.get('big', 1.0))
    a = Agent(id, body, 1.0)
    L, ink = look, look['hair']
    J, z0, own = a.joint, a.j['neck'][2], body.own
    # Which limb a place belongs to, told by the nearest skin.
    side = lambda *n: a.w[:, [IDX[k + i] for k in n for i in '01']].sum(1)
    arm_v, fore_v = side('shoulder', 'upper', 'elbow', 'fore', 'wrist', 'hand'), side('fore', 'wrist', 'hand', 'elbow')
    arm_f = np.array([arm_v[list(f)].mean() for f in a.f])
    fore_f = np.array([fore_v[list(f)].mean() for f in a.f])
    def armness(v):
        return np.array([arm_f[a.tree.find_nearest(Vector(p))[2]] for p in np.reshape(v, (-1, 3))])
    on_arm = lambda s: lambda x, y, z: x * s > .1 and armness((x, y, z))[0] > .5
    def along(v, p, q): return ((v - p) @ (q - p)) / ((q - p) @ (q - p))

    # ---- face: a hint of a smile, brows less angry than they come
    head = own['body']
    v = K.coords(head)
    e = a.eye
    x, y, z = v.T
    m = look.get('head', 1)                              # how much larger the head is than the one the numbers below were found on
    side, h, x = np.sign(x), (z - e[2]) / m, x / m       # height from the eyes
    on = lambda cx, cz, rx, rz: np.exp(-((abs(x) - cx) / rx) ** 2 - ((h - cz) / rz) ** 2)
    front = 1 - smoothstep(-.03, .02, y)
    skull = (h > -.17) & (abs(x) < .13)
    d = np.zeros_like(v)
    look['face'](d, abs(x), side, h, y, front, on)
    v += d * m * skull[:, None]
    K.set_coords(head, v)
    b = K.coords(own['brows'])
    t = np.clip((abs(b[:, 0]) - .012) / .045, 0, 1)
    b[:, 2] += look['brow'](t)
    mean = np.interp(abs(b[:, 0]), *(lambda o: (abs(b[o, 0]), np.convolve(np.pad(b[o, 2], 20, 'edge'), np.ones(41) / 41, 'valid')))(np.argsort(abs(b[:, 0]))))
    b[:, 2] = mean + (b[:, 2] - mean) * look.get('brow_thick', .85)
    b[:, 1] -= .0024
    K.set_coords(own['brows'], b)

    def skin(name, keep, planes=(), uvk=1.0, paint=None):
        o = K.copy(own['body'], name)
        c = np.array([v[list(f)].mean(0) for f in a.f])
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        ok = keep(c)
        bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, ok) if not k], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
        for p in planes: K.cut(o, *p)
        a.add(o, 'skin', 0xffffff, uvk=uvk, img=tan, paint=paint)
        o.hide_render = False
        return o
    # Height above the neckline of the shirt.
    neck, tilt = V(0, 0, z0 + .020), unit(V(0, -.52, 1))
    over = lambda c: (c - neck) @ tilt
    tan = picture('T_Human_Male_BaseColor', *look['skin'])
    skin('head', lambda c: (over(c) > -.030) & (abs(c[:, 0]) < .13), uvk=2.7, paint=look.get('shadow') and look['shadow'](e))
    carve(bpy.data.materials['skin:' + tan.name], 'T_Human_Male_Normal')
    if look.get('shadow'): shaded(bpy.data.materials['skin:' + tan.name])
    skin('arms', lambda c: arm_f > .55, [(J('shoulder', s) + (J('elbow', s) - J('shoulder', s)) * .38, -unit(J('elbow', s) - J('shoulder', s)), on_arm(s)) for s in (1, -1)], uvk=1.25)
    skin('legs', lambda c: (c[:, 2] < .72) & (c[:, 2] > a.j['knee'][2] - .105) & (arm_f < .5), uvk=.9)
    for key, kind, color, img, uvk in (('eyes', 'eye', 0xffffff, picture('T_Eye_Brown'), 3.2), ('brows', 'crop', ink, None, 1.6), ('lashes', 'hair', 0x0c0808, None, 1.6)):
        a.add(own[key], kind, color, bone='head', uvk=uvk, img=img)
        own[key].hide_render = False

    # ---- socks and shoes
    knee, ankle = a.j['knee'][2], a.j['ankle'][2]
    top = knee - .075
    for s in (1, -1):
        leg = lambda c, s=s: (c[:, 0] * s > 0) & (arm_f < .5)
        o = K.garment(a.body, 'sock', lambda c: leg(c) & (c[:, 2] < top + .05) & (c[:, 2] > .06), [((0, 0, top), (0, 0, 1)), ((0, 0, .080), (0, 0, -1))], offset=.0035, smooth=2)
        K.clear(o, a.tree, .0025, 3)
        calf(o, J('knee', s), J('ankle', s), s)
        K.cut(o, (0, 0, top), (0, 0, 1))
        for z in (.0585, .0685): K.score(o, (0, 0, top - z), (0, 0, 1))
        a.add(o, 'knit', L['sock'], lo=520, uvk=1.15, paint=lambda v, c: mix(c, lin(L['sock_top']), (v[:, 2] > top - .0585) * 1.0))
        q = K.coords(o)
        q = q[q[:, 2] > top - .02]
        a.add(K.ring(K.bvh(o), V(q[:, 0].mean(), q[:, 1].mean(), top - .016), (0, 0, 1), width=.030, thick=.005, n=28, reach=.10, smooth=1), 'knit', L['sock_top'])
        shoe(a, s, K.coords(o), **L['shoe'])

    # ---- shorts: short and straight, cloth that hangs from the hips without flaring
    hip, low = a.j['hip'][2], knee + .150
    thigh = {s: (J('hip', s), J('knee', s)) for s in (1, -1)}
    o = K.garment(a.body, 'shorts', lambda c: (c[:, 2] < hip + .16) & (c[:, 2] > low - .06) & (arm_f < .4), [((0, 0, hip + .10), (0, 0, 1)), ((0, 0, low - .03), (0, 0, -1))], offset=.012, smooth=24)
    v = K.coords(o)
    for s in (1, -1):
        p, q = thigh[s]
        k = (v[:, 0] * s > 0) * (1 - smoothstep(low, hip + .02, v[:, 2]))
        d = v - p - along(v, p, q)[:, None] * (q - p)
        r = np.linalg.norm(d, axis=1)
        want = .106 - .012 * np.clip(-d[:, 0] * s / r, 0, 1)
        v += d / r[:, None] * (np.maximum(want - r, 0) * k)[:, None]
        v[:, 0] = np.where((v[:, 0] * s > -.03) & (v[:, 0] * s < .010) & (k > .25), s * .010, v[:, 0])
    K.set_coords(o, v)
    K.relax(o, 3, .5)
    own_side = np.sign(K.coords(o)[:, 0])
    K.drape(o, a.body, lambda v: np.clip((v[:, 2] - hip - .05) / .03, 0, 1), ease=.035, frames=26, gravity=1.0, bend=.25, stiff=1.6)
    K.relax(o, 2, .35)
    v = K.coords(o)                                       # no wider at the mouth than above it
    for s in (1, -1):
        p, q = thigh[s]
        d = v - p - along(v, p, q)[:, None] * (q - p)
        r = np.linalg.norm(d, axis=1)
        most = .116 + .008 * smoothstep(hip - .06, low, v[:, 2])
        k = (own_side == s) * (1 - smoothstep(hip - .10, hip - .02, v[:, 2]))
        v -= d / r[:, None] * (np.maximum(r - most, 0) * .85 * k)[:, None]
    K.set_coords(o, v)
    K.clear(o, a.tree, .008, 2)
    v = K.coords(o)                                       # hanging, one leg may stray into the other
    below = v[:, 2] < hip - .10
    v[:, 0] = np.where(below, own_side * np.maximum(v[:, 0] * own_side, .007), v[:, 0])
    K.set_coords(o, v)
    creases(o, [(f, s * x0, z0_, s * x1, z1, h, w) for s in (1, -1) for f, x0, z0_, x1, z1, h, w in (
        (-1, .020, hip - .055, .125, hip - .010, .009, .013), (-1, .025, hip - .085, .120, hip - .070, .007, .012), (-1, .060, low, .085, hip - .06, .009, .015), (-1, .140, low, .125, hip - .09, .008, .014),
        (1, .020, hip - .070, .120, hip - .035, .009, .013), (1, .055, low, .070, hip - .07, .009, .015), (1, .125, low, .115, hip - .08, .009, .015))])
    K.clear(o, a.tree, .005, 1)
    K.cut(o, (0, 0, low), (0, 0, -1))
    trim(o, lambda p: p[2] < low + .002)
    beyond = lambda x, y, z: abs(x) > .10 and z < hip + .06
    for y in (-.004, .026): K.score(o, (0, y, 0), (0, 1, 0), beyond, groove=.0012)
    K.score(o, (0, 0, low + .024), (0, 0, 1), groove=.0016)
    K.score(o, (0, 0, 0), (1, 0, 0), lambda x, y, z: z > hip - .10, groove=.002)
    beneath = K.bvh(o)
    bare = K.copy(o, 'bare')
    lip(o, lambda p: p[2] < low + .004, lambda p: V(0, 0, 1))
    v = K.coords(o)
    crotch = hip - .085
    free = skin_weights(a, v)
    legs = np.zeros_like(free)
    for s in (1, -1):
        k, i = v[:, 0] * s >= 0, '1' if s > 0 else '0'
        w = skin_weights(a, v[k], lambda c: c[0] * s > .004 and knee + .06 < c[2] < hip + .02)
        for b in range(len(BONES)):              # nothing below the thigh moves the cloth
            if any(n in BONES[b] for n in ('shin', 'calf', 'knee', 'foot', 'toe')):
                w[:, IDX['thigh' + i]] += w[:, b]
                w[:, b] = 0
        legs[k] = w
    t = smoothstep(crotch, crotch + .07, v[:, 2])[:, None]
    hang = worn(o, legs * (1 - t) + free * t, 12)
    bottom, shirt_w = hip - .050, []
    def worn_shorts(v):
        """Under the shirt the shorts move exactly as the shirt does, so that neither comes through the other."""
        k = smoothstep(bottom - .045, bottom + .010, v[:, 2])[:, None]
        return hang(v) * (1 - k) + shirt_w[0](v) * k
    lining(a, bare, lambda c: c[:, 2] < hip - .02, L['shorts_in'], 700, worn_shorts)
    bpy.data.objects.remove(bare)
    a.add(o, 'cloth', L['shorts'], weights=worn_shorts, lo=1900, uvk=1.0, paint=lambda v, c: mix(c, lin(L['shorts_side']), (v[:, 1] > -.004) * (v[:, 1] < .026) * (abs(v[:, 0]) > .10) * (v[:, 2] < hip + .06) * 1.0))

    # ---- shirt: falls from the chest and the shoulder blades instead of clinging to the waist
    hem, cut = bottom, .74
    sh, el = {s: J('shoulder', s) for s in (1, -1)}, {s: J('elbow', s) for s in (1, -1)}
    mid = {s: sh[s] + (el[s] - sh[s]) * cut for s in (1, -1)}
    way = {s: unit(el[s] - sh[s]) for s in (1, -1)}
    planes = [(mid[s] + way[s] * .02, way[s], on_arm(s)) for s in (1, -1)] + [((0, 0, hem - .03), (0, 0, -1), lambda x, y, z: abs(x) < .26 and armness((x, y, z))[0] < .5), (neck, tilt)]
    o = K.garment(a.body, 'shirt', lambda c: (c[:, 2] > hem - .08) & (c[:, 2] < z0 + .10) & (fore_f < .75), planes,
                  offset=lambda v: .013 - .008 * smoothstep(-.075, -.02, over(v)), smooth=6)
    K.drop_loose(o)
    K.clear(o, a.tree, .012, 4, keep=over(K.coords(o)) > -.06)      # smoothing thins the sleeves
    v = K.coords(o)
    k = armness(v)
    trunk, mid_y = k < .5, .012
    ta = K.bvh(o)
    az, zz = np.linspace(-np.pi, np.pi, 65)[:-1], np.arange(z0 - .20, hem - .05, -.01)
    env, rows = np.zeros(64), []
    for z in zz:
        r = np.array([(lambda h: h[3] if h[0] is not None else 0)(ta.ray_cast(Vector((0, mid_y, z)), Vector((math.sin(t), -math.cos(t), 0)), .24)) for t in az])
        env = np.maximum(r, env - .0012 + .0008 * abs(np.cos(az)))
        for _ in range(2): env = np.maximum(env, np.roll(env, 1) * .25 + env * .5 + np.roll(env, -1) * .25)
        rows.append(env.copy())
    rows = np.array(rows)
    d = v[:, :2] - V(0, mid_y)
    r, t = np.linalg.norm(d, axis=1), np.arctan2(d[:, 0], -d[:, 1])
    fi, fz = (t + np.pi) / (2 * np.pi) * 64, np.clip((zz[0] - v[:, 2]) / .01, 0, len(zz) - 1.001)
    a0, b0, u, w_ = fi.astype(int) % 64, fz.astype(int), fi % 1, fz % 1
    R = (rows[b0, a0] * (1 - u) + rows[b0, (a0 + 1) % 64] * u) * (1 - w_) + (rows[b0 + 1, a0] * (1 - u) + rows[b0 + 1, (a0 + 1) % 64] * u) * w_
    grow = np.maximum(R + .006 + .010 * abs(d[:, 1]) / r - r, 0) * trunk * (1 - smoothstep(z0 - .28, z0 - .20, v[:, 2]))
    v[:, :2] += d / r[:, None] * grow[:, None]
    for s in (1, -1):
        m = (v[:, 0] * s > .1) * k
        u = along(v, sh[s], el[s])
        d = v - sh[s] - u[:, None] * (el[s] - sh[s])
        r = np.linalg.norm(d, axis=1)
        want = .084 - .018 * np.clip(-d[:, 0] * s / r, 0, 1)
        v += d / r[:, None] * (np.maximum(want - r, 0) * m * smoothstep(-.05, .60, u))[:, None]
    K.set_coords(o, v)
    K.relax(o, 3, .5)
    def pins(v):
        """The yoke and the mouths of the sleeves hold still; the rest falls."""
        k = armness(v)
        r = np.clip((over(v) + .045) / .025, 0, 1)
        for s in (1, -1): r = r + np.clip((along(v, sh[s], el[s]) - cut + .10) / .06, 0, 1) * (k > .5) * (v[:, 0] * s > .1)
        return np.clip(np.maximum(r, .35 * (k > .3)), 0, 1)
    K.drape(o, a.body, pins, ease=.085, frames=30, gravity=1.0, bend=.25, stiff=1.6)
    K.relax(o, 2, .35)
    K.clear(o, a.tree, .005, 2)
    creases(o, [(-1, .165, z0 - .255, .050, z0 - .340, .010, .013), (-1, .170, z0 - .300, .075, z0 - .420, .008, .014), (-1, -.165, z0 - .250, -.060, z0 - .325, .010, .013), (-1, -.170, z0 - .310, -.040, z0 - .400, .009, .014),
        (-1, .150, hem + .17, .020, hem + .110, .008, .014), (-1, -.150, hem + .13, -.030, hem + .085, .008, .014), (-1, .085, hem, .100, hem + .15, .008, .015), (-1, -.055, hem, -.075, hem + .12, .007, .015), (-1, -.130, hem, -.120, hem + .10, .007, .014),
        (1, .165, z0 - .260, .090, z0 - .370, .010, .014), (1, -.165, z0 - .260, -.090, z0 - .380, .010, .014), (1, .155, hem + .16, .030, hem + .115, .010, .014), (1, -.155, hem + .19, -.030, hem + .135, .010, .014),
        (1, .070, hem, .085, hem + .14, .008, .015), (1, -.080, hem, -.075, hem + .16, .008, .015)]
        + [(f, s * x0, z0 - q0, s * x1, z0 - q1, .008, .012) for f in (-1, 1) for s in (1, -1) for x0, q0, x1, q1 in ((.185, .200, .255, .130), (.205, .245, .285, .195))])
    K.clear(o, a.tree, .004, 1)
    K.clear(o, beneath, .0085, 3, keep=(K.coords(o)[:, 2] > hem + .14) | (armness(K.coords(o)) > .5))
    K.relax(o, 4, .5)
    K.cut(o, (0, 0, hem), (0, 0, -1), lambda x, y, z: z < hem + .06 and armness((x, y, z))[0] < .5)
    for s in (1, -1): K.cut(o, mid[s], way[s], on_arm(s))
    trim(o, lambda p: p[2] < hem + .002 or any(p[0] * s > .1 and abs((p - mid[s]) @ way[s]) < .002 for s in (1, -1)))
    # Seams near every edge.
    for s in (1, -1):
        K.score(o, mid[s] - way[s] * .020, way[s], on_arm(s), groove=.0014)
    K.score(o, (0, 0, hem + .022), (0, 0, 1), lambda x, y, z: z < hem + .06 and armness((x, y, z))[0] < .5, groove=.0014)
    for x in L.get('stripes', ()):
        for s in (1, -1): K.score(o, (s * x, 0, 0), (1, 0, 0), lambda x, y, z: armness((x, y, z))[0] < .75)
    sleeve = worn(o, armness(K.coords(o)), 40)
    def paint(v, c):
        k = sleeve(v) > .5
        if 'stripes' in L: c = mix(c, lin(L['stripe']), (np.searchsorted(L['stripes'], abs(v[:, 0])) % 2 == 1) * 1.0)
        for s in (1, -1): c = mix(c, lin(L['cuff']), k * (v[:, 0] * s > .1) * ((v - mid[s]) @ way[s] > -.020) * 1.0)
        return c
    t = K.bvh(o)
    sleeve_end = lambda p: any(p[0] * s > .1 and abs((p - mid[s]) @ way[s]) < .003 for s in (1, -1))
    bare = K.copy(o, 'bare')
    lip(o, lambda p: p[2] < hem + .004 or sleeve_end(p), lambda p: V(0, 0, 1) if not sleeve_end(p) else -way[1 if p[0] > 0 else -1])
    def loosen(w):
        """Thighs move the hem only half."""
        for b in ('thigh0', 'thigh1', 'groin0', 'groin1'):
            w[:, IDX['hips']] += w[:, IDX[b]] * .4
            w[:, IDX[b]] *= .6
        return w
    carried = worn(o, loosen(skin_weights(a, K.coords(o))), 60)
    shirt_w.append(carried)
    lining(a, bare, lambda c: (c[:, 2] < hem + .15) & (sleeve(c) < .5), L['shirt_in'], 400, carried)
    lining(a, bare, lambda c: (sleeve(c) > .6) & (np.maximum(*(along(c, sh[s], el[s]) * (c[:, 0] * s > 0) for s in (1, -1))) > .32), L['shirt_in'], 400, carried)
    bpy.data.objects.remove(bare)
    a.add(o, 'cloth', L['shirt'], lo=L.get('shirt_lo', 3000), paint=paint, uvk=1.35, weights=carried)
    a.add(K.ring(a.tree, neck + V(0, .02, .0104) - tilt * .004, tilt, width=.028, thick=.0055, n=48, lift=.0065, reach=.12, smooth=2), 'knit', L['collar'])
    # The captain's band.
    a.add(K.ring(t, mid[1] - way[1] * .066, way[1], width=.040, thick=.003, n=48, reach=.13, lift=.0055, smooth=2), 'cloth', L['band'], weights=worn(o, carried(K.coords(o)), 0, sleeve(K.coords(o)) > .7))
    def number(h): return [[(x * h, y * h) for x, y in part] for part in L['number']]
    for face, z, h in ((-1, z0 - .232, .105 * L.get('digits', 1)), (1, z0 - .235, .225 * L.get('digits', 1))):
        r = V(1, 0, 0) if face < 0 else V(-1, 0, 0)
        for q in number(h): a.add(K.panel(t, q, V(0, face * .5, z), r, (0, 0, 1), offset=.0022, thick=.0014, bevel=.0004, res=.010, soften=0, reach=.7, name='number'), 'cloth', L['ink'], uvk=1.3, weights=carried)
    # Small: a plain shield on the heart, the number on the leg of the shorts.
    front, up = V(1, 0, 0), (0, 0, 1)
    shield = lambda h: [(x * h, y * h) for x, y in ((-.42, .5), (0, .42), (.42, .5), (.42, -.02), (.26, -.34), (0, -.56), (-.26, -.34), (-.42, -.02))]
    for h, c, off in ((.050, L['shield'][0], .0020), (.036, L['shield'][1], .0038)):
        a.add(K.panel(t, shield(h), V(.078, -.5, z0 - .128), front, up, offset=off, thick=.0014, bevel=.0004, res=.008, soften=0, reach=.7, name='shield'), 'cloth', c, uvk=1.6, weights=carried)
    for q in number(.055 * L.get('digits', 1)): a.add(K.panel(beneath, q, V(.098, -.5, low + .070), front, up, offset=.0022, thick=.0014, bevel=.0004, res=.010, soften=0, reach=.7, name='number'), 'cloth', L['shorts_ink'], uvk=1.5, weights=worn_shorts)
    # A wristband.
    if 'wrist' in L: a.add(K.ring(a.tree, J('elbow', 1) + (a.hand[1]['W'] - J('elbow', 1)) * .86, a.hand[1]['W'] - J('elbow', 1), width=.038, thick=.004, n=26, reach=.10, lift=.001, smooth=1), 'knit', L['wrist'])
    L['cut'](a, ink)
    a.fine = 2           # the seams of the kit are thin
    if 'size' in L: shrink(a, L['size'])
    return a


def calf(o, knee, ankle, s):
    """Shapes a sock: a full calf high at the back, a straight shin, and a narrow ankle, which the skin beneath does not have (it is not drawn there)."""
    v = K.coords(o)
    z = v[:, 2]
    u = np.clip((z - ankle[2]) / (knee[2] - ankle[2]), 0, 1)
    mid = ankle + (knee - ankle) * u[:, None]
    d = (v - mid) * V(1, 1, 0)
    r = np.maximum(np.linalg.norm(d, axis=1), 1e-6)
    back, out = np.clip(d[:, 1] / r, 0, 1), np.clip(d[:, 0] * s / r, -1, 1)
    slim = .80 + .20 * smoothstep(.13, .27, z) + .10 * (1 - smoothstep(.085, .12, z))
    v[:, :2] = (mid + d * slim[:, None])[:, :2]
    full = np.exp(-((z - .325) / .062) ** 2) * back * (.013 + .004 * -out) + .005 * np.exp(-((z - .335) / .07) ** 2) * abs(out)
    # Two soft folds where the sock gathers above the shoe.
    fold = .0026 * sum(np.exp(-((z - h - .006 * np.sin(np.arctan2(d[:, 0], d[:, 1]) + s * h * 60)) / .0065) ** 2) for h in (.172, .200))
    v += d / r[:, None] * (full + fold)[:, None]
    K.set_coords(o, v)


def shoe(a, s, sock, white, red, sole, gold):
    """Football boot from cross-sections along the foot, with a knitted collar that closes round the ankle."""
    i, ank, toe = '1' if s > 0 else '0', a.joint('ankle', s), a.joint('toe', s)
    ax = unit((toe - ank) * V(1, 1, 0))
    side = unit(np.cross((0, 0, 1), ax)) * s            # outward
    q = a.v[(a.v[:, 0] * s > 0) & (a.v[:, 2] < .06)]
    y0, y1 = ((q - ank) @ ax).min() - .012, ((q - ank) @ ax).max() + .020
    long, foot = y1 - y0, ank * V(1, 1, 0) + ax * y0
    #        along, half width, height, shift outward, lift of the bottom
    table = np.array([(.000, .014, .070, 0, .010), (.015, .027, .092, 0, .005), (.06, .037, .106, 0, 0), (.16, .0415, .110, 0, 0), (.28, .0405, .112, .001, 0), (.38, .0400, .104, .002, 0), (.48, .0430, .090, .003, 0),
                      (.60, .0490, .076, .004, 0), (.72, .0520, .065, .003, .001), (.83, .0490, .057, .000, .003), (.91, .0410, .050, -.004, .006), (.965, .0280, .042, -.008, .010), (1.0, .0100, .031, -.010, .015)])
    U = np.concatenate([[0, .015], np.linspace(.05, .93, 17), [.962, .986, 1]])
    T = np.stack([np.interp(U, table[:, 0], table[:, k]) for k in range(5)], 1)
    for _ in range(2): T[2:-3, 1:] = T[1:-4, 1:] * .25 + T[2:-3, 1:] * .5 + T[3:-2, 1:] * .25
    A = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    rows, floor = [], .017
    for u, w, h, out, up in T:
        c, d = np.cos(A), np.sin(A)
        z = (np.sign(d) * abs(d) ** .8 + 1) / 2
        x = np.sign(c) * abs(c) ** .66 * w * (1 - .46 * np.clip((z - .30) / .70, 0, 1) ** 1.5 * (.55 + .45 * smoothstep(.06, .10, h)))
        x = x * (1 - .10 * np.clip(1 - z / .25, 0, 1))  # tucked in above the sole
        rows.append([foot + ax * (u * long) + side * (out + p) + V(0, 0, floor + up + r_ * (h - floor - up)) for p, r_ in zip(x, z)])
    o = K.fix_normals(K.loft(rows, caps=(True, True), name='shoe'))
    K.modify(o, 'SUBSURF', levels=2, render_levels=2)
    K.apply(o)
    at = lambda u, z=.05: foot + ax * (long * u) + V(0, 0, z)
    # One broad flash that rises from the sole to the laces with a thin one behind it; heel counter; the front of the sole wraps up over the toe.
    n = unit(ax / long + V(0, 0, 4.6))
    lean = lambda v: ((v - foot) @ ax) / long + (v[:, 2] - .05) * 4.6
    lines = (.27, .315, .35, .47)
    for u in lines: K.score(o, at(u), n)
    heel = (at(.115), unit(ax - V(0, 0, .45)))
    K.score(o, *heel, groove=.0008)
    K.score(o, V(0, 0, .0245), (0, 0, 1), groove=.0010)
    crown = lambda u: np.interp(u, table[:, 0], table[:, 2])
    def paint(v, c):
        u, k = ((v - foot) @ ax) / long, lean(v)
        flank = (v[:, 2] < crown(u) - .016) & (u > .10)
        c = mix(c, lin(red), (k > lines[2]) * (k < lines[3]) * flank * 1.0)
        c = mix(c, lin(gold), (k > lines[0]) * (k < lines[1]) * flank * 1.0)
        c = mix(c, lin(red), ((v - heel[0]) @ heel[1] < 0) * 1.0)
        return mix(c, lin(sole), (v[:, 2] < .0245) * 1.0)
    a.add(o, 'leather', white, lo=760, paint=paint, uvk=1.5, bone='foot' + i)
    out = [(r_[1] + r_[3], r_[0] * long) for r_ in T] + [(-r_[1] + r_[3], r_[0] * long) for r_ in T[::-1]]
    rise = lambda y: .010 * smoothstep(.72, 1, y / long) + .004 * (1 - smoothstep(0, .10, y / long))
    lvl = lambda z, k: [foot + side * (p[0] * k) + ax * (long / 2 + (p[1] - long / 2) * (1 + (k - 1) * .5)) + V(0, 0, z + rise(p[1])) for p in out]
    a.add(K.fix_normals(K.loft([lvl(.010, .84), lvl(.0115, .94), lvl(.016, 1.0), lvl(.0215, 1.0), lvl(.0235, .96)], caps=(True, True), name='sole')), 'rubber', sole, bone='foot' + i)
    for u, w in ((.07, -.52), (.07, .52), (.20, -.52), (.20, .52), (.56, -.66), (.56, .66), (.70, -.70), (.70, .70), (.84, -.52), (.84, .52)):
        k = np.interp(u, T[:, 0], T[:, 1])
        a.add(K.place(K.rod(.0058, .013, .0015, 8, r2=.0078), foot + ax * (u * long) + side * (k * w + np.interp(u, T[:, 0], T[:, 3])) + V(0, 0, .0065 + rise(u * long))), 'hard', gold, bone='foot' + i)
    # The collar: sits in the shoe, narrows to the ankle and ends higher at the back and the front than at the sides.
    turn = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    c0 = foot + ax * (long * .205)
    def hoop(z, k, more):
        """k: 0 the opening of the shoe, 1 the sock at this height."""
        q = sock[abs(sock[:, 2] - max(z, .100)) < .010]
        x, y = (q - c0) @ side, (q - c0) @ ax
        w, l = (np.ptp(x) / 2 + more) * k + .0265 * (1 - k), (np.ptp(y) / 2 + more) * k + .0500 * (1 - k)
        c = c0 + (side * (x.max() + x.min()) + ax * (y.max() + y.min())) / 2 * k
        return [c + side * (w * math.cos(t)) + ax * (l * math.sin(t)) + V(0, 0, z - .005 * k * math.cos(2 * t)) for t in turn]
    levels = [hoop(.080, 0, 0), hoop(.100, .20, .001), hoop(.112, .55, .002), hoop(.125, .90, .004), hoop(.139, 1, .0052), hoop(.1425, 1, .0035), hoop(.140, 1, -.002)]
    c = K.fix_normals(K.loft(levels, name='collar'))
    K.modify(c, 'SUBSURF', levels=1, render_levels=1)
    K.apply(c)
    a.add(c, 'knit', 0xd9dbd6, bone='foot' + i, uvk=1.2)
    # Tongue and laces.
    t = K.bvh(o)
    for k in range(6):
        u = .335 + .050 * k
        c, w = foot + ax * (long * u), .0205 - .0012 * k
        pts = [t.ray_cast(Vector(c + side * x + V(0, 0, .3)), Vector((0, 0, -1)), .5)[0] for x in (-w, -w / 2, 0, w / 2, w)]
        if None in pts: continue
        a.add(K.sweep(K.smooth_path([np.array(p) + V(0, 0, .0016) for p in pts], 8), K.circle(.0030, 6), name='lace'), 'cloth', red, bone='foot' + i)


LINE = ((0, 25, 40, 50, 60, 70, 80, 88, 98, 112, 135, 180), (41, 41, 43, 38, 22, 10, 6, 17, 16, -4, -26, -34))


def hair(a, color):
    """Clipped at the sides and the back, longer on top: brushed up at the front and over to one side."""
    skull = K.Scalp(a.body)
    rng = np.random.default_rng(7)
    def fade(v, c):
        az, el = skull.angles(v)
        low = 1 - smoothstep(0, 30, el - np.interp(az, *LINE))
        return mix(c, lin(0x7a5540), low * .72 * smoothstep(44, 66, az))
    from agentlooks import haircap
    haircap(a, skull, color, line=LINE, offset=.0070, fade=fade)
    def lock(az, el, length, w, lift, turn, thick=.30, root=.42, tip=.10, rise=0):
        p = skull.point(az, el)
        path, nn = skull.strand(p, V(turn + rng.uniform(-.05, .05), 1, rise), length, 10, lift=(0, 0), curl=rng.uniform(-.03, .03), stick=1.0)
        t = np.linspace(0, 1, len(path))
        path = path + nn * np.interp(t, (0, .22, .5, 1), lift)[:, None]
        a.add(K.clump(path, nn, w, thick, tip=tip, root=root, belly=.45), 'hair', color, bone='head')
    # From the crown forward, so that the front lies on top.
    for el, n, spread, length, w, lift in ((46, 9, 100, .066, .036, (.003, .006, .004, -.001)), (62, 7, 150, .100, .042, (.004, .010, .008, .000)), (78, 5, 110, .118, .042, (.006, .016, .014, .003)), (70, 6, 62, .128, .036, (.006, .021, .018, .005)), (57, 8, 52, .125, .030, (.004, .026, .024, .009))):
        for i in range(n):
            az = (i / (n - 1) - .5) * 2 * spread + rng.uniform(-4, 4)
            if el == 46: az = 180 + az * .85
            lock(az, el + rng.uniform(-2, 2), length * rng.uniform(.9, 1.1) * (.72 if -100 < az < -35 else 1), w * rng.uniform(.85, 1.15), lift, -.30 if az > -30 else .15)
    for i in range(9):                                  # the front, standing up from the forehead
        az = (i - 4) * 10.5 + rng.uniform(-2, 2)
        k = 1 - .35 * abs(i - 3.5) / 4.5
        lock(az, 45 + rng.uniform(-1, 1.5), .100 * rng.uniform(.88, 1.12), .025 * rng.uniform(.85, 1.15), (.001, .024 * k, .029 * k, .010), -.22 if i > 1 else .05, thick=.46, tip=.10)
    # A stud in each ear.
    for s in (1, -1):
        q = a.v[(a.v[:, 0] * s > 0) & (abs(a.v[:, 2] - a.eye[2] + .030) < .006) & (a.v[:, 1] > -.02)]
        p = q[np.argmax(q[:, 0] * s)]
        a.add(K.place(K.rod(.0032, .0036, .0012, 10), p + V(s * .001, -.001, 0), V(s, 0, 0)), 'metal', 0xf4f4f0, bone='head')


def shrink(a, k):
    """Makes the whole figure smaller at the end, so that everything above may count in the metres of a tall body."""
    for p in a.parts:
        for o in {p.hi, p.lo}: K.set_coords(o, K.coords(o) * k)
        if callable(p.weights): p.weights = (lambda w: lambda v: w(v / k))(p.weights)
    K.set_coords(a.body, K.coords(a.body) * k)
    a.v = a.v * k
    a.tree = K.bvh(a.body)
    a.j = {n: p * k for n, p in a.j.items()}
    a.hand = {s: dict(h, W=h['W'] * k) for s, h in a.hand.items()}
    a.eye, a.eye_r, a.scale = a.eye * k, a.eye_r * k, k


def shaded(material):
    """Lets the colour of the vertices darken the picture of the skin."""
    N = material.node_tree
    tex = next(n for n in N.nodes if n.type == 'TEX_IMAGE' and n.outputs[0].links and n.outputs[0].links[0].to_node.type != 'NORMAL_MAP')
    to = [q.to_socket for q in tex.outputs[0].links]
    col, mul = N.nodes.new('ShaderNodeAttribute'), N.nodes.new('ShaderNodeVectorMath')
    col.attribute_name, mul.operation = 'Col', 'MULTIPLY'
    N.links.new(tex.outputs[0], mul.inputs[0])
    N.links.new(col.outputs['Color'], mul.inputs[1])
    for q in to: N.links.new(mul.outputs[0], q)


# ---------------------------------------------------------------- Số 7

def face7(d, x, side, h, y, front, on):
    d[:, 2] -= .009 * smoothstep(.030, .110, -h) * (1 - smoothstep(.125, .165, -h)) * front           # a long lower face
    d[:, 0] += side * (.0060 * on(.052, -.080, .022, .026) * (1 - smoothstep(.02, .06, y)))           # square jaw
    d[:, 0] += side * .0050 * on(.022, -.112, .012, .016) * front                                       # broad chin that juts out
    d[:, 1] -= .0045 * on(0, -.108, .024, .016) * front
    d[:, 0] += side * .0030 * on(.055, -.030, .016, .014) * front                                       # cheekbones, hollow below
    d[:, 0] -= side * .0040 * on(.050, -.058, .014, .014) * front
    d[:, 1] -= .0030 * on(0, .020, .040, .010) * front                                                  # brow ridge
    d[:, 0] += side * .0018 * on(.013, -.045, .008, .010) * front                                       # wings of the nose
    d[:, 0] += side * .0030 * on(.027, -.083, .012, .010) * front                                       # wide mouth, the corners up
    for s, k in ((1, .0046), (-1, .0032)): d[:, 2] += k * on(.028, -.083, .012, .010) * front * (side == s)


SEVEN = dict(
    face=face7, brow=lambda t: .0062 * (1 - t) ** 1.2 + .0012 * np.exp(-((t - .60) / .25) ** 2) - .0050 * t ** 2, skin=((1.0, .95, .885), .97), hair=0x1f1511, cut=hair,
    sock=0xc22a30, sock_top=0x0f684a, shorts=0x0f684a, shorts_in=0x0b4a35, shorts_side=0xc22a30, shorts_ink=0xf2e6cc, shirt=0xc22a30, shirt_in=0x8c1e24, cuff=0x0f684a, collar=0x0f684a, band=0xe2d92c, shield=(0x0f684a, 0xf2e6cc), ink=0xf2e6cc, wrist=0xf2e6cc,
    shoe=dict(white=0xeef0ea, red=0xc22a30, sole=0x20262a, gold=0xe2d92c), number=[[(-.33, .5), (.33, .5), (.33, .27), (.02, -.5), (-.24, -.5), (.05, .24), (-.33, .24)]])


def so7(base): return footballer(base, 'so7', SEVEN)


# ---------------------------------------------------------------- Số 10

def face10(d, x, side, h, y, front, on):
    d[:, 2] += .004 * smoothstep(.040, .110, -h) * (1 - smoothstep(.125, .165, -h)) * front           # a shorter, rounder face
    d[:, 0] -= side * .0045 * on(.056, -.088, .020, .026) * (1 - smoothstep(.02, .06, y))             # soft jaw
    d[:, 0] += side * .0030 * on(.052, -.050, .020, .020) * front                                       # fuller cheeks
    d[:, 0] -= side * .0025 * on(.022, -.114, .012, .014) * front                                       # narrow chin
    d[:, 1] -= .0030 * on(0, -.040, .010, .012) * front                                                 # a long, strong nose
    d[:, 2] -= .0025 * on(0, -.047, .012, .010) * front
    d[:, 0] += side * .0022 * on(.012, -.046, .008, .010) * front
    d[:, 1] += .0012 * on(0, -.083, .022, .008) * front                                                 # thin lips, a small smile
    d[:, 2] += .0052 * on(.029, -.083, .013, .010) * front
    d[:, 2] += .0016 * on(.030, .014, .020, .010) * front                                              # calm lids


def shadow10(eye):
    """Where the beard grows, a darker and redder skin that fades out."""
    def paint(v, c):
        return mix(c, np.array((.34, .22, .15)), .85 * grown(*jaw(v, eye), .010))
    return paint


def jaw(v, eye):
    """Where a place lies on a head of the usual size, as grown() wants it."""
    m = TEN['head']
    return abs(v[:, 0]) / m, (v[:, 2] - eye[2]) / m, -.0707 + (v[:, 1] - eye[1]) / m


def grown(x, h, y, soft):
    """0..1: how much beard there is. x from the middle, h from the eyes, y to the back. soft: metres over which it ends."""
    edge = lambda q: np.clip(q / soft + .5, 0, 1)
    lip = np.interp(x, (0, .016, .028, .036, .045), (-.0605, -.0600, -.0650, -.0715, -.0790))
    cheek = np.interp(y, (-.125, -.100, -.080, -.065, -.055, -.047), (-.081, -.078, -.071, -.056, -.028, .012))      # up to the hair in front of the ear
    k = smoothstep(.030, .048, x)
    top = lip * (1 - k) + cheek * k
    low = np.interp(y, (-.14, -.09, -.03, .03), (-.140, -.137, -.122, -.100))
    back = np.interp(h, (-.110, -.085, -.065, -.045), (.008, .002, -.014, -.028))
    lips = ((x / .0255) ** 2 + ((h + .0765) / .0066) ** 2) ** .5
    return edge(top - h) * edge(h - low) * edge(back - y) * edge((lips - 1) * .010)


def beard10(a, color):
    """Short and close: the skin of the jaw itself, a few millimetres out."""
    e = a.eye
    o = K.garment(a.body, 'beard', lambda c: (abs(c[:, 0]) < .12) & (c[:, 2] < e[2] + .02) & (c[:, 2] > e[2] - .18) & (c[:, 1] < .05), [], offset=0, smooth=0, levels=2)
    at = lambda v: grown(*jaw(v, e), .004)
    c, _ = K.filtered(o, 'beard', lambda q: at(q) > .5)
    bpy.data.objects.remove(o)
    K.drop_loose(c)
    K.relax_border(c, 6)
    v, n, edge = K.coords(c), K.normals(c), K.border(c)
    full = .0016 + .0026 * smoothstep(.085, .125, -jaw(v, e)[1])
    K.set_coords(c, v + n * np.where(edge, -.0006, full)[:, None])
    K.clear(c, a.tree, .0017, 2, keep=edge)              # smoothing has sunk it into the cheeks
    thin = lambda v, c: mix(c, lin(0xa06c49), .7 * (1 - grown(*jaw(v, e), .011)))
    a.add(c, 'crop', color, lo=900, bone='head', uvk=2.2, paint=thin)


LINE10 = ((0, 20, 34, 46, 54, 62, 72, 82, 90, 100, 112, 135, 180), (35, 35, 37, 33, 20, 8, -2, 0, 14, 12, -6, -28, -36))


def hair10(a, color):
    """Short at the sides, longer on top, brushed across the forehead and up a little. Comes with the beard."""
    from agentlooks import haircap
    skull = K.Scalp(a.body)
    skull.c = skull.c - V(0, 0, .105 * (TEN['head'] - 1))  # the middle of a larger head lies lower
    rng = np.random.default_rng(10)
    haircap(a, skull, color, line=LINE10, offset=.0070)
    def lock(az, el, length, w, lift, turn, ahead=1, thick=.34, root=.45, tip=.14):
        length, w, lift = length * TEN['head'], w * TEN['head'], np.array(lift) * TEN['head']
        path, nn = skull.strand(skull.point(az, el), V(turn + rng.uniform(-.10, .10), ahead, 0), length, 10, lift=(0, 0), curl=rng.uniform(-.06, .06), stick=1.0)
        path = path + nn * np.interp(np.linspace(0, 1, len(path)), (0, .22, .5, 1), lift)[:, None]
        a.add(K.clump(path, nn, w, thick, tip=tip, root=root, belly=.45), 'hair', color, bone='head')
    # From the crown forward, so that the front lies on top: all of it goes over to one side.
    for el, n, spread, length, w, lift in ((50, 8, 84, .060, .036, (.002, .005, .003, -.002)), (64, 8, 150, .090, .038, (.004, .009, .007, .000)), (79, 6, 130, .110, .038, (.005, .014, .012, .003))):
        for i in range(n):
            az = (i / (n - 1) - .5) * 2 * spread + rng.uniform(-5, 5)
            lock(180 + az if el == 50 else az, el + rng.uniform(-2, 2), length * rng.uniform(.9, 1.1), w * rng.uniform(.85, 1.15), lift, .30)
    for el, n, spread, length, w, up in ((70, 7, 60, .115, .032, .019), (58, 9, 54, .110, .028, .026), (46, 11, 42, .090, .0235, .027)):
        for i in range(n):
            az = (i / (n - 1) - .5) * 2 * spread + rng.uniform(-3, 3)
            k = .72 + .28 * math.cos(math.radians(az + 20) * 1.6)
            lock(az, el + rng.uniform(-1.5, 1.5), length * rng.uniform(.85, 1.12) * (.8 if az > 30 else 1), w * rng.uniform(.85, 1.15), (.001, up * k, up * k, .006), .62, thick=.44, tip=.10)
    beard10(a, 0x74482c)


def arc(x, rx, ry, wx, wy, turn, n=10):
    """Half of a round 0, open to one side: turn 1 or -1."""
    t = np.linspace(-np.pi / 2, np.pi / 2, n)
    p = lambda a, b: [(x + turn * a * math.copysign(abs(math.cos(q)) ** .75, 1), b * math.copysign(abs(math.sin(q)) ** .75, math.sin(q))) for q in t]
    return p(rx, ry) + p(rx - wx, ry - wy)[::-1]


TEN = dict(
    size=.895, big=1.19, head=1.13, face=face10, brow=lambda t: .0098 * (1 - t) ** 1.2 - .0034 * t ** 2, brow_thick=.70, skin=((1.0, .945, .90), .84), hair=0x553521, cut=hair10, shadow=shadow10,
    sock=0xf1f3f2, sock_top=0x74b3df, shorts=0x1b2130, shorts_in=0x11151f, shorts_side=0xf1f3f2, shorts_ink=0xf1f3f2, shirt=0xf1f3f2, shirt_in=0xb4bcc2, stripe=0x74b3df, stripes=(.030, .088, .146), shirt_lo=3600, cuff=0x74b3df, collar=0x74b3df, band=0xe9b53a,
    shield=(0x1b2130, 0xe9b53a), ink=0x1b2130, shoe=dict(white=0xe0b455, red=0xf1f3f2, sole=0x20262a, gold=0x74b3df), digits=.92,
    number=[[(-.46, .30), (-.46, .14), (-.33, .22), (-.33, -.5), (-.11, -.5), (-.11, .5), (-.29, .5)], arc(.24, .29, .5, .20, .20, 1), arc(.24, .29, .5, .20, .20, -1)])


def so10(base): return footballer(base, 'so10', TEN)
