"""Turns the parts of a character into game files: materials, texture baking, skinning, export and portraits."""
import bpy, math
import numpy as np
from mathutils import Vector, Matrix
import agentkit as K
from agentkit import V, unit, smoothstep, IDX, BONES


def lin(c):
    """sRGB hex or triple to linear."""
    if isinstance(c, int): c = ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


mix = lambda a, b, t: np.asarray(a) + (np.asarray(b) - np.asarray(a)) * (t[..., None] if np.ndim(t) else t)


# ---------------------------------------------------------------- materials

LOOKS = {  # roughness, colour variation, noise scale, bump, wear on edges, dirt
    'cloth': dict(rough=.86, vary=.10, scale=14, bump=.10, fine=260, wear=.10),
    'knit': dict(rough=.95, vary=.12, scale=30, bump=.35, fine=170, wear=0),
    'leather': dict(rough=.55, vary=.14, scale=22, bump=.12, fine=120, wear=.35),
    'hard': dict(rough=.46, vary=.05, scale=9, bump=.02, fine=60, wear=.55),
    'metal': dict(rough=.32, vary=.08, scale=12, bump=.02, fine=80, wear=.5, metal=1),
    'rubber': dict(rough=.78, vary=.06, scale=12, bump=.04, fine=90, wear=.15),
    'skin': dict(rough=.52, vary=.035, scale=30, bump=.03, fine=220, wear=0),
    'hair': dict(rough=.44, vary=.05, scale=10, bump=0, fine=60, wear=0),
    'crop': dict(rough=.7, vary=.10, scale=60, bump=.25, fine=420, wear=0),
    'eye': dict(rough=.12, vary=0, scale=10, bump=0, fine=60, wear=0),
    'glow': dict(rough=.4, vary=0, scale=10, bump=0, fine=60, wear=0, glow=1),
}


def material(kind, pattern=None):
    name = kind + (':' + pattern.name if pattern else '')
    m = bpy.data.materials.get(name)
    if m: return m
    s = LOOKS[kind]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    add = lambda t, **k: _node(N, t, k)
    link = lambda a, b: L.new(a, b)
    out = add('ShaderNodeOutputMaterial', name='out')
    bsdf = add('ShaderNodeBsdfPrincipled', name='bsdf')
    flat = add('ShaderNodeEmission', name='flat')
    col = add('ShaderNodeAttribute', attribute_name='Col')
    base = col.outputs['Color']
    if pattern:
        uv = add('ShaderNodeUVMap', uv_map='strip')
        img = add('ShaderNodeTexImage', image=pattern, extension='REPEAT')
        scale = add('ShaderNodeVectorMath', operation='MULTIPLY')
        scale.inputs[1].default_value = (pattern['per'], 1, 1)
        link(uv.outputs[0], scale.inputs[0])
        link(scale.outputs[0], img.inputs[0])
        base = img.outputs['Color']
    geo = add('ShaderNodeNewGeometry')
    pos = add('ShaderNodeAttribute', attribute_name='rest').outputs['Vector']
    noise = add('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = s['scale']
    noise.inputs['Detail'].default_value = 5
    link(pos, noise.inputs['Vector'])
    if kind == 'hair':
        # Streaks run along each lock.
        uv = add('ShaderNodeUVMap', uv_map='strip')
        st = add('ShaderNodeVectorMath', operation='MULTIPLY')
        st.inputs[1].default_value = (9, 26, 1)
        link(uv.outputs[0], st.inputs[0])
        streak = add('ShaderNodeTexNoise')
        streak.inputs['Scale'].default_value = 1
        streak.inputs['Detail'].default_value = 2
        rnd = add('ShaderNodeVectorMath', operation='ADD')
        link(st.outputs[0], rnd.inputs[0])
        link(pos, rnd.inputs[1])
        link(rnd.outputs[0], streak.inputs['Vector'])
        base = _ramped(N, L, base, streak.outputs[0], .35, .65, .62, 1.28)
        bump = add('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .5
        bump.inputs['Distance'].default_value = .002
        link(streak.outputs[0], bump.inputs['Height'])
        link(bump.outputs[0], bsdf.inputs['Normal'])
    if s['vary']: base = _ramped(N, L, base, noise.outputs[0], .3, .7, 1 - s['vary'], 1 + s['vary'])
    if s['wear']:
        # Raised edges catch the light, hollows collect grime.
        base = _ramped(N, L, base, geo.outputs['Pointiness'], .512, .56, 1, 1 + s['wear'])
        base = _ramped(N, L, base, geo.outputs['Pointiness'], .42, .49, .72, 1)
    if s['bump'] and kind != 'hair':
        fine = add('ShaderNodeTexNoise')
        fine.inputs['Scale'].default_value = s['fine']
        fine.inputs['Detail'].default_value = 3
        link(pos, fine.inputs['Vector'])
        bump = add('ShaderNodeBump')
        bump.inputs['Strength'].default_value = s['bump']
        bump.inputs['Distance'].default_value = .004
        link(fine.outputs[0], bump.inputs['Height'])
        link(bump.outputs[0], bsdf.inputs['Normal'])
    rough = _ramp(N, L, noise.outputs[0], .3, .7, max(.05, s['rough'] - .07), min(1, s['rough'] + .07))
    link(rough, bsdf.inputs['Roughness'])
    link(base, bsdf.inputs['Base Color'])
    link(base, flat.inputs['Color'])
    bsdf.inputs['Metallic'].default_value = s.get('metal', 0)
    if kind == 'skin':
        bsdf.inputs['Subsurface Weight'].default_value = .18
        bsdf.inputs['Subsurface Radius'].default_value = (.012, .004, .002)
        bsdf.inputs['Subsurface Scale'].default_value = 1
    if kind == 'cloth' or kind == 'knit':
        bsdf.inputs['Sheen Weight'].default_value = .25
        bsdf.inputs['Sheen Roughness'].default_value = .4
    if s.get('glow'):
        link(base, bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 5
    link(bsdf.outputs[0], out.inputs[0])
    return m


def _node(N, t, k):
    n = N.new(t)
    for a, b in k.items(): setattr(n, a, b)
    return n


def _ramp(N, L, src, a, b, lo, hi):
    r = N.new('ShaderNodeMapRange')
    r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = a, b, lo, hi
    L.new(src, r.inputs[0])
    return r.outputs[0]


def _ramped(N, L, base, src, a, b, lo, hi):
    m = N.new('ShaderNodeVectorMath')
    m.operation = 'SCALE'
    L.new(base, m.inputs[0])
    L.new(_ramp(N, L, src, a, b, lo, hi), m.inputs['Scale'])
    return m.outputs[0]


def pattern(name, rgb, per):
    """An image strip repeated along straps. rgb: rows x cols x 3 in sRGB; per: repeats per metre."""
    if name in bpy.data.images: return bpy.data.images[name]
    h, w, _ = rgb.shape
    im = bpy.data.images.new(name, w, h)
    px = np.ones((h, w, 4))
    px[..., :3] = rgb
    im.pixels.foreach_set(px[::-1].astype(np.float32).ravel())
    im.pack()
    im['per'] = per
    return im


# ---------------------------------------------------------------- the character

class Part:
    cast = True          # whether it darkens the parts around it when shadows are baked
    cage = .012          # how far off the game mesh may lie from the detailed one
    def __init__(s, hi, lo, kind, bone, glow, team, uvk, weights): s.hi, s.lo, s.kind, s.bone, s.glow, s.team, s.uvk, s.weights = hi, lo, kind, bone, glow, team, uvk, weights


class Agent:
    def __init__(self, id, base, scale=1.0, shape=None, face=None):
        """base: K.Body. shape(v, w): moves body vertices. face: morphs, see morph()."""
        self.id, self.base, self.sex = id, base, base.sex
        self.v = base.v.copy() * scale
        self.scale = scale
        self.j = {k: p * scale for k, p in base.j.items()}
        self.hand = {s: dict(h, W=h['W'] * scale) for s, h in base.hand.items()}
        self.eye, self.eye_r = base.eye * scale, base.eye_r * scale
        z0 = .0063 if self.sex == 'male' else -.0021
        g = lambda x, y, z: V(x, y, z + z0 if self.sex == 'male' else z + z0) * 1.05 * scale
        if self.sex == 'male': self.mark = dict(mouth=g(0, -.150, 1.502), corner=g(.030, -.128, 1.502), nose=g(0, -.164, 1.54), nostril=g(0, -.150, 1.531), chin=g(0, -.135, 1.462), jaw=g(.062, -.06, 1.475), cheek=g(.055, -.105, 1.545), brow=g(.034, -.135, 1.592), ear=g(.083, -.02, 1.56), hair=g(0, -.125, 1.645))
        else: self.mark = dict(mouth=g(0, -.150, 1.464), corner=g(.026, -.128, 1.464), nose=g(0, -.165, 1.502), nostril=g(0, -.150, 1.491), chin=g(0, -.135, 1.425), jaw=g(.056, -.06, 1.437), cheek=g(.052, -.105, 1.507), brow=g(.034, -.133, 1.553), ear=g(.08, -.02, 1.52), hair=g(0, -.125, 1.606))
        if shape: self.v = shape(self.v, base.w, self)
        if face: self.morph(**face)
        self.f = base.f
        self.w = base.w
        self.body = K.mesh_object('body', self.v, self.f)
        self.body.hide_render = True
        self.tree = K.bvh(self.body)
        self.parts = []

    def joint(self, n, s=1):
        if n == 'wrist': return self.j['wrist' if s > 0 else 'wrist_r']
        return self.j[n] * V(s, 1, 1)

    # -- face
    def morph(self, eyes=1.12, jaw=0, chin=0, nose=1.0, lips=0, cheeks=0, brow=0, ears=0, slim=0, tilt=0, lid=.05, smile=.0015, smirk=0, low=1.0, hollow=0, bridge=0, seam=0, sculpt=None):
        """Lengths in metres. low: length of the face below the eyes, 1 for unchanged. hollow: sunken cheeks. bridge: narrower nose.
        smirk: how much higher the left corner of the mouth sits.
        seam: how far above the mark the lips really meet. sculpt(v, G, mark, eye): last touches by hand, moving v in place."""
        v, m = self.v, self.mark
        for k in ('mouth', 'corner'): m[k] = m[k] + V(0, 0, seam)
        if low != 1:
            # The neck takes up the difference, so the collar stays where it is.
            top, chin_z, foot = self.eye[2], m['chin'][2] - .012, self.j['neck'][2] - .03
            def shorten(q):
                z = q[..., 2]
                drop = np.where(z > top, 0, np.where(z > chin_z, (z - top) * (low - 1), (chin_z - top) * (low - 1) * np.clip((z - foot) / (chin_z - foot), 0, 1)))
                q[..., 2] = z + drop * (np.abs(q[..., 0]) < .14)
            shorten(v)
            for k in m: shorten(m[k])
        head = smoothstep(self.j['neck'][2] - .01, self.j['neck'][2] + .03, v[:, 2]) * (abs(v[:, 0]) < .14)
        G = lambda c, r: np.exp(-((v - c) ** 2 / np.array(r) ** 2).sum(1)) * head
        for s in (1, -1):
            S = V(s, 1, 1)
            e = self.eye * S
            k = G(e, (.026, .03, .02))[:, None]
            v += (v - e) * V(eyes - 1, 0, (eyes - 1) * .55) * k
            # The upper lid rests on the iris; wide open eyes look startled.
            v[:, 2] -= (.0021 + lid * .0085) * G(e + V(0, 0, .0085), (.021, .03, .0075)) * (v[:, 2] > e[2])
            v[:, 2] += (.0004 + lid * .002) * G(e - V(0, 0, .0085), (.020, .03, .006)) * (v[:, 2] < e[2])
            v[:, 2] += (smile + (smirk if s > 0 else 0)) * G(m['corner'] * S, (.012, .03, .012))
            v[:, 1] += hollow * G(m['cheek'] * S - V(s * .004, 0, .030), (.020, .04, .020))
            v[:, 0] -= s * hollow * .7 * G(m['cheek'] * S - V(-s * .004, -.02, .030), (.022, .04, .022))
            v[:, 0] -= s * bridge * G(m['nose'] * V(0, 1, 1) + V(s * .011, .012, .004), (.009, .02, .026))
            if tilt: v[:, 2] += tilt * G(e, (.03, .03, .02)) * np.clip((v[:, 0] * s - e[0] * s) / .02, -1, 1)
            v[:, 0] += s * jaw * G(m['jaw'] * S, (.03, .05, .035))
            v[:, 0] -= s * slim * G(m['jaw'] * S - V(0, 0, -.02), (.04, .07, .05))
            v += V(s * .4, -.6, 0) * cheeks * G(m['cheek'] * S, (.022, .03, .02))[:, None]
            v[:, 1] -= brow * G(m['brow'] * S, (.03, .03, .012))
            if ears: v[:, 0] -= s * ears * G(m['ear'] * S, (.03, .04, .05)) * (v[:, 0] * s > m['ear'][0] - .008)
        n = G(m['nose'], (.02, .03, .022))[:, None]
        v += (v - m['nose'] - V(0, .02, 0)) * (nose - 1) * n
        v += V(0, -.7, -.7) * chin * G(m['chin'], (.028, .04, .022))[:, None]
        z = (v[:, 2] - m['mouth'][2])
        v[:, 1] -= lips * G(m['mouth'], (.026, .03, .011))
        v[:, 2] += lips * .8 * np.sign(z) * G(m['mouth'], (.024, .03, .010)) * smoothstep(0, .004, abs(z))
        # The scan's lips stand slightly apart; closed they look calm instead of startled.
        z = v[:, 2] - m['mouth'][2] - np.clip(abs(v[:, 0]) / m['corner'][0], 0, 1.1) ** 2 * (smile + smirk * (v[:, 0] > 0))
        v[:, 2] -= z * .62 * G(m['mouth'], (.027, .03, .0075))
        v[:, 2] -= z * .86 * G(m['mouth'], (.032, .04, .0042))
        if sculpt: sculpt(v, G, m, self.eye)
        self.v, self.eye_k = v, eyes
        self.eye_ball = self.eye_r * (1.02 + (eyes - 1) * .30)
        self.corner_up = (smile + smirk, smile)

    # -- parts
    def add(self, hi, kind, color, lo=None, bone=None, glow=0, team=0, uvk=1.0, paint=None, img=None, weights=None):
        """hi: detailed mesh. lo: vertex budget for the game version (None: use as is). color: hex or function(xyz) -> linear rgb."""
        me = hi.data
        n = len(me.vertices)
        v = K.coords(hi)
        # Colour is worked out for each corner of each face, a touch inside it, so it changes cleanly along scored lines.
        at = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', at)
        mid = np.repeat(np.array([v[list(p.vertices)].mean(0) for p in me.polygons]), [p.loop_total for p in me.polygons], axis=0)
        q = v[at] * .7 + mid * .3
        c = np.broadcast_to(lin(color), (len(q), 3)).copy() if not callable(color) else color(q)
        if paint: c = paint(q, c)
        for a in [a.name for a in me.attributes if a.name in ('Col', 'rest')]: me.attributes.remove(me.attributes[a])
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.hstack([c, np.ones((len(c), 1))]).astype(np.float32).ravel())
        me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.astype(np.float32).ravel())
        me.materials.clear()
        me.materials.append(material(kind, img))
        if 'strip' not in me.uv_layers: me.uv_layers.new(name='strip')
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        if kind in ('hard', 'metal', 'rubber', 'leather', 'glow') and lo is None:
            K.modify(hi, 'WEIGHTED_NORMAL', weight=80, mode='FACE_AREA', keep_sharp=True)
            K.apply(hi)
        low = K.copy(hi, hi.name + '_lo')
        if lo: K.thin(low, lo)
        low.hide_render = True
        self.parts.append(Part(hi, low, kind, bone, glow, team, uvk, weights))
        return hi

    def pair(self, o, *a, **k):
        """Adds a left-side part and its mirror image."""
        b = k.pop('bone', None)
        m = K.flip(o)
        self.add(o, *a, bone=b + '1' if isinstance(b, str) and b[-1] not in '01' and b + '1' in IDX else b, **k)
        self.add(m, *a, bone=b + '0' if isinstance(b, str) and b[-1] not in '01' and b + '0' in IDX else b, **k)

    def weigh(self, o, part):
        if callable(part.weights): return part.weights(K.coords(o))
        K.follow.v = self.v
        return K.follow(o, self.tree, self.f, self.w, part.bone)

    # -- standard pieces
    def subject(self, name, keep):
        """A copy of the body's surface to grow garments from, hands kept out of the way."""
        return K.garment(self.body, name, keep, [], offset=0, smooth=0, levels=0)

    def sleeve_cut(self, s, u, upper=False):
        a, b = (self.joint('shoulder', s), self.joint('elbow', s)) if upper else (self.joint('elbow', s), self.joint('wrist', s))
        n = unit(b - a)
        return (a + (b - a) * u, n, lambda x, y, z: x * s > .17 * self.scale)

    def aside(self, v):
        """Points on the lower half of a sleeve moved straight out from the trunk, so that x alone tells sleeves from body."""
        v = np.array(v, float).reshape(-1, 3)
        for s in (1, -1):
            e, w = self.joint('elbow', s), self.joint('wrist', s)
            p = self.joint('shoulder', s) * .55 + e * .45
            d = np.full(len(v), 9.0)
            for a, b, r in ((p, e, .076), (e, w, .1)):
                t = np.clip(((v - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
                d = np.minimum(d, np.linalg.norm(v - a - t[:, None] * (b - a), axis=1) / r)
            n = unit(w - e)
            o = unit(V(s, 0, 0) - n * (s * n[0]))
            v += (np.clip((.27 * self.scale - v[:, 0] * s) / abs(o[0]), 0, None) * (d < self.scale))[:, None] * o
        return v

    def on_arm(self, v, s):
        """How far along the forearm: 0 at the elbow, 1 at the wrist (for the side s)."""
        a, b = self.joint('elbow', s), self.joint('wrist', s)
        return ((v - a) @ (b - a)) / ((b - a) @ (b - a))


# ---------------------------------------------------------------- preview

def lights(key=0xffe9d2, rim=0xcfe0ff, k=1.0):
    sc = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    def area(loc, to, size, power, c):
        d = bpy.data.lights.new('l', 'AREA')
        d.size, d.energy, d.color = size, power * k, lin(c)
        o = bpy.data.objects.new('l', d)
        o.location = loc
        o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(o)
    area((-2.2, -2.6, 3.0), (0, 0, 1.2), 1.4, 170, key)
    area((2.6, -2.2, 1.6), (0, 0, 1.1), 2.2, 32, 0xbfd4ff)
    area((2.0, 2.2, 2.4), (0, 0, 1.3), .8, 120, rim)
    area((-2.4, 1.8, 2.2), (0, 0, 1.3), .7, 80, rim)
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.20, .23, .28, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .8


def camera(loc, to, lens=70, res=(800, 1000), ortho=None):
    sc = bpy.context.scene
    c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if c.name not in sc.collection.objects: sc.collection.objects.link(c)
    c.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: c.data.ortho_scale = ortho
    c.data.lens = lens
    c.data.clip_start = .02
    c.location = loc
    c.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = res


def render(path, engine='BLENDER_EEVEE', samples=16, transparent=False):
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.film_transparent = transparent
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    if engine == 'CYCLES':
        sc.cycles.device = 'CPU'
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
    else: sc.eevee.taa_render_samples = samples
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
