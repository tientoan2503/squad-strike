"""Builds one map around its collision boxes, bakes its light and writes public/maps/<id>.json, <id>_light.webp and <id>_probe data.

  node art/dump.mjs <work>
  Blender -b --factory-startup -P art/maps.py -- <work> <map id> [quick] [nobake] [save]
"""
import base64, gzip, json, math, os, sys, time
import bpy
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from kit import Kit, at, REP, rgb
from registry import BOX, DECOR
PI = math.pi
args = sys.argv[sys.argv.index('--') + 1:]; WORK, ID, FLAGS = args[0], args[1], args[2:]
ROOT = os.path.dirname(HERE); OUT = ROOT + '/public/maps'; os.makedirs(OUT, exist_ok=True)
M = json.load(open(f'{WORK}/{ID}.json', encoding='utf-8')); L = M['light']; BLOCKS = M.get('blocks'); HX, HZ = M['half']['x'], M['half']['z']
if BLOCKS: import blocks
else: import cover, landmarks, town
T0 = time.time(); say = lambda *a: print(f'[{ID} {time.time() - T0:5.1f}s]', *a, flush=True)
QUICK = 'quick' in FLAGS; SIZE = 1024 if QUICK else 2048; RANGE = 6.0; GAMMA = 2.2

# ---------- geometry ----------
k = Kit(); stats = {}
def count(): return sum(len(p[0]) for ps in k.parts.values() for p in ps)
def track(name, fn):
    n = count(); fn(); stats[name] = stats.get(name, 0) + count() - n
k.flat((-HX - 1, -.02, HZ + 1), (2 * HX + 2, 0, 0), (0, 0, -2 * HZ - 2), M['ground'], M.get('groundc', 0xffffff), .1)
far = 260
for x0, z0, w, d in ((-far, -far, 2 * far, far - HZ - 1), (-far, HZ + 1, 2 * far, far - HZ - 1), (-far, -HZ - 1, far - HX - 1, 2 * HZ + 2), (HX + 1, -HZ - 1, far - HX - 1, 2 * HZ + 2)):
    k.flat((x0, -.04, z0 + d), (w, 0, 0), (0, 0, -d), M['outside'], M.get('outsidec', 0xffffff), .03)
for i, b in enumerate(M['boxes'] + M.get('models', [])):
    if not b['k']: continue
    k.rng = np.random.default_rng(i * 7 + 3); (x0, y0, z0), (x1, y1, z1) = b['min'], b['max']; o = dict(b, y=y0); fn = BOX[b['k']]
    with at(k, (x0 + x1) / 2, y0, (z0 + z1) / 2): track(b['k'], lambda: fn(k, x1 - x0, y1 - y0, z1 - z0, o))
for i, d in enumerate(M['decor']):
    k.rng = np.random.default_rng(i * 13 + 5)
    with at(k, *d['p'], ry=d['ry']): track('.' + d['k'], lambda: DECOR[d['k']](k, d))
    k.far = False
say('vertices', count(), 'flats', len(k.flats), sorted(stats.items(), key=lambda q: -q[1])[:16])

# Drop rectangles completely buried in boxes.
OPAQUE = [b for b in M['boxes'] if b['k'] in ('block', 'ground', 'earth', 'lowwall', 'crate', 'crates', 'tarp', 'door')]
BMIN = np.array([b['min'] for b in OPAQUE]); BMAX = np.array([b['max'] for b in OPAQUE])
def buried(P, eps=.004, chunk=200000):
    """Which points lie inside a solid box."""
    lo, hi = P.min(0), P.max(0); sel = ((BMIN < hi) & (BMAX > lo)).all(1); r = np.zeros(len(P), bool)
    for i in np.nonzero(sel)[0]:
        q = ((P > BMIN[i] + eps) & (P < BMAX[i] - eps)).all(1); b = OPAQUE[i]
        if q.any():
            for x, z, c in b.get('cuts') or (): q &= x * P[:, 0] + z * P[:, 2] < c - eps
            if (b.get('ramp') or ' ')[0] == 'd': _, l, h, x, z, s, t = b['ramp']; q &= P[:, 1] < l + (h - l) * np.clip((x * P[:, 0] + z * P[:, 2] - s) / (t - s), 0, 1) - eps
        r |= q
    return r
FL, STUCK = [], [f for f in k.flats if f['on'] is not None]
for f in k.flats:
    if f['on'] is not None: continue
    f['n'] = np.cross(f['u'], f['v']); area = np.linalg.norm(f['n']); f['n'] /= area; f['lu'], f['lv'] = np.linalg.norm(f['u']), np.linalg.norm(f['v'])
    a, b = np.meshgrid(np.linspace(.02, .98, 9), np.linspace(.02, .98, 9)); b = b * (1 - a) if f['tri'] else b; P = f['o'] + a.reshape(-1, 1) * f['u'] + b.reshape(-1, 1) * f['v'] + f['n'] * .02
    if not buried(P).all(): FL.append(f)
say('kept flats', len(FL))

# ---------- lightmap layout ----------
PAD = 2
def pack(ppm):
    items = []
    for i, f in enumerate(FL):
        r = ppm * f['res'] * (1 if f['lu'] * f['lv'] > 1.5 else .8); w, h = max(3, round(f['lu'] * r)), max(3, round(f['lv'] * r)); rot = h > w; items.append((h if not rot else w, w if not rot else h, i, rot))
    items.sort(reverse=True); x = y = row = 0; spot = {}
    for h, w, i, rot in items:
        if w + 2 * PAD > SIZE: return None
        if x + w + 2 * PAD > SIZE: x = 0; y += row; row = 0
        if y + h + 2 * PAD > SIZE: return None
        spot[i] = (x + PAD, y + PAD, w, h, rot); x += w + 2 * PAD; row = max(row, h + 2 * PAD)
    return spot
lo, hi = 1.0, 40.0
for _ in range(14):
    mid = (lo + hi) / 2
    if pack(mid): lo = mid
    else: hi = mid
SPOT = pack(lo); say('texels per metre', round(lo, 2))
def along(f, P):
    """How far points lie along the two sides of a flat, which need not be square to each other."""
    u, v = f['u'], f['v']; q = P - f['o']; uu, vv, uv = u @ u, v @ v, u @ v; qu, qv = q @ u, q @ v; det = uu * vv - uv * uv; return (qu * vv - qv * uv) / det, (qv * uu - qu * uv) / det
def ends(f): return np.array([f['o'], f['o'] + f['u'], f['o'] + f['v']] if f['tri'] else [f['o'], f['o'] + f['u'], f['o'] + f['u'] + f['v'], f['o'] + f['v']])
def luv(f, i, P):
    """Lightmap coordinates of world points on a rectangle."""
    x, y, w, h, rot = SPOT[i]; a, b = along(f, P)
    if rot: a, b = b, a
    return np.stack([(x + a * w) / SIZE, (y + b * h) / SIZE], -1)

def planar(P, n, mat):
    r = REP[mat]; d = np.abs(n).argmax(); return P[:, [2, 1]] * r if d == 0 else P[:, [0, 2]] * r if d == 1 else P[:, [0, 1]] * r
class Bag:
    def __init__(s): s.p, s.n, s.uv, s.c, s.t, s.f, s.at = [], [], [], [], [], [], 0
    def put(s, p, n, uv, c, t, f): s.p.append(p); s.n.append(n); s.uv.append(uv); s.c.append(c); s.t.append(t); s.f.append(f + s.at); s.at += len(p)
    def done(s): return [np.concatenate(q) for q in (s.p, s.n, s.uv, s.c, s.t, s.f)]
FLAT, PART = {}, {}
QUAD = np.array([[0, 1, 2], [0, 2, 3]])
for i, f in enumerate(FL):
    P = ends(f); n = len(P); FLAT.setdefault(f['mat'], Bag()).put(P, np.tile(f['n'], (n, 1)), planar(P, f['n'], f['mat']) if f['uv'] is None else np.array(f['uv'], float), np.tile([*f['c'], .6], (n, 1)), luv(f, i, P), QUAD[:n - 2])
HOST = {id(f): i for i, f in enumerate(FL)}
for f in STUCK:  # pictures on a wall share its light
    i = HOST.get(id(f['on']))
    if i is None: continue
    g = FL[i]; P = np.array([f['o'], f['o'] + f['u'], f['o'] + f['u'] + f['v'], f['o'] + f['v']]); Q = g['o'] + sum(np.clip(t, 0, 1)[:, None] * g[a] for a, t in zip('uv', along(g, P)))
    FLAT.setdefault(f['mat'], Bag()).put(P, np.tile(g['n'], (4, 1)), planar(P, g['n'], f['mat']) if f['uv'] is None else np.array(f['uv'], float), np.tile([*f['c'], .6], (4, 1)), luv(g, i, Q), QUAD)
FAR = {}
for mat, ps in k.parts.items():
    for W, n, uv, C, F in ps:
        if np.abs(W).max() > 126: FAR.setdefault(mat, Bag()).put(W, n, uv, C, np.zeros((len(W), 3)), F)
        else: PART.setdefault(mat, Bag()).put(W, n, uv, C, np.zeros((len(W), 3)), F)
FLAT = {m: b.done() for m, b in FLAT.items()}; PART = {m: b.done() for m, b in PART.items()}; FAR = {m: b.done() for m, b in FAR.items()}
say('triangles', sum(len(q[5]) for q in FLAT.values()) + sum(len(q[5]) for q in PART.values()))

# ---------- Blender scene ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
from atlas import gpu, save
gpu(cy); cy.max_bounces = 6; cy.diffuse_bounces = 5; cy.transparent_max_bounces = 12; cy.sample_clamp_indirect = 4; cy.caustics_reflective = cy.caustics_refractive = False; cy.use_adaptive_sampling = False
B = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
lin = lambda c: np.asarray(c, float) ** GAMMA
MEAN = {}
for m in REP:
    f = f'{ROOT}/public/tex/{m}_c.webp'
    if os.path.exists(f):
        im = bpy.data.images.load(f); im.scale(64, 64); a = np.empty(64 * 64 * 4, np.float32); im.pixels.foreach_get(a); MEAN[m] = lin(a.reshape(-1, 4)[:, :3]).mean(0); bpy.data.images.remove(im)
def material(name, clear=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    nt.links.new(a.outputs[0], d.inputs[0]); s = d.outputs[0]
    if clear: t = nt.nodes.new('ShaderNodeBsdfTransparent'); x = nt.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = clear; nt.links.new(s, x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); s = x.outputs[0]
    nt.links.new(s, o.inputs[0]); return m
SOLID, LEAF = material('solid'), material('leaf', .5)
def mesh(name, P, F, col, mat, uv=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', B(P).astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, F.shape[1], dtype=np.int32))
    if col is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([np.minimum(col, .8), np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    if uv is not None: u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', uv[F.ravel()].astype(np.float32).ravel())
    me.materials.append(mat); me.update(); me.validate(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
albedo = lambda m, c: lin(c[:, :3]) * MEAN.get(m, 1)
P, F, C, U = [], [], [], []; n = 0
for i, f in enumerate(FL):
    p = ends(f); P.append(p); U.append(luv(f, i, p)); F.append(QUAD[:len(p) - 2] + n); n += len(p); C.append(np.tile(lin(f['c']) * MEAN.get(f['mat'], 1), (len(p), 1)))
flats = mesh('flats', np.concatenate(P), np.concatenate(F), np.concatenate(C), SOLID, np.concatenate(U))
for m, q in [*PART.items(), *FAR.items()]:
    if m == 'glass': continue
    mesh('part_' + m, q[0], q[5], np.full((len(q[0]), 3), .6) if m == 'glow' else albedo(m, q[3]), LEAF if m == 'leaf' else SOLID)

# Sky: the same colours as the game's sky shader.
sky = L['sky']; W_, H_ = 256, 128; v, u = np.meshgrid((np.arange(H_) + .5) / H_, (np.arange(W_) + .5) / W_, indexing='ij'); el = (v - .5) * PI; az = (u - .5) * 2 * PI
D = np.stack([np.cos(el) * np.sin(az), np.sin(el), np.cos(el) * np.cos(az)], -1); sd = np.array(L['sun']['dir']); sd = sd / np.linalg.norm(sd)
h = np.clip(D[..., 1], 0, 1)[..., None]; hz, md, tp, gl = (np.array(sky[q]) for q in ('horizon', 'mid', 'top', 'glow')); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
S = hz + (md - hz) * ss(0, .32, h); S = S + (tp - S) * ss(.25, .95, h); g = np.clip((D @ sd), 0, 1)[..., None]; S = S + gl * (g ** 6 * .28 + g ** 40 * .3); S = np.where(D[..., 1:2] < 0, hz * .35, S) * sky['ambient']
im = bpy.data.images.new('sky', W_, H_, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([S, np.ones((H_, W_, 1))], -1).astype(np.float32).ravel())
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputWorld'); bg = nt.nodes.new('ShaderNodeBackground'); tx = nt.nodes.new('ShaderNodeTexEnvironment'); tx.image = im; nt.links.new(tx.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], o.inputs[0])
# Equirect in Blender: u=0.5 looks along -y... our image was built with u=0.5 at +z(game) = -y(Blender), so it lines up.
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = L['sun']['power']; sun.angle = .02; sun.color = lin(rgb(L['sun']['color'])); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
from mathutils import Vector
so.rotation_euler = Vector((sd[0], -sd[2], sd[1])).to_track_quat('Z', 'Y').to_euler()
LO = []
for l in M['lamps']:
    a = bpy.data.lights.new('lamp', 'POINT'); a.energy = l['w'] * L.get('lamp', 1); a.color = lin(rgb(l['c'])); a.shadow_soft_size = .16; ob = bpy.data.objects.new('lamp', a); x, y, z = l['p']; ob.location = (x, -z, y - .12); sc.collection.objects.link(ob); LO.append(ob)
if 'save' in FLAGS: bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/{ID}.blend')
if 'nobake' in FLAGS: sys.exit()

# ---------- bake ----------
img_node = {}
def target(im):
    for m in (SOLID, LEAF):
        nt = m.node_tree; t = img_node.get(m.name) or nt.nodes.new('ShaderNodeTexImage'); img_node[m.name] = t; t.image = im; nt.nodes.active = t
def bake(ob, w, h, spp):
    """Light that arrives on a white surface: sky, lamps and every bounce, but not the direct sun."""
    im = bpy.data.images.new('bake', w, h, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; target(im); out = np.zeros((h, w, 3), np.float32); buf = np.empty(w * h * 4, np.float32)
    for o in sc.objects: o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob; sc.render.bake.margin = 0
    for part in ('sun', 'rest'):
        so.hide_render = part != 'sun'; bg.inputs[1].default_value = 0 if part == 'sun' else 1
        for l in LO: l.hide_render = part == 'sun'
        cy.samples = spp if part == 'rest' else spp // 2
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if part == 'sun' else {'DIRECT', 'INDIRECT'}, use_clear=True, margin=0)
        im.pixels.foreach_get(buf); out += buf.reshape(h, w, 4)[..., :3]
    bpy.data.images.remove(im); return out
LM = bake(flats, SIZE, SIZE, 48 if QUICK else 320); say('lightmap baked')
def fill(A, ok, rounds=64):
    """Spreads good texels over bad ones."""
    A = A.copy(); ok = ok.copy()
    for _ in range(rounds):
        if ok.all() or not ok.any(): break
        s = np.zeros_like(A); c = np.zeros(ok.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            B_ = np.zeros_like(A); K = np.zeros(ok.shape); ys, yd = (slice(max(0, dy), None if dy >= 0 else dy), slice(max(0, -dy), None if dy <= 0 else -dy)); xs, xd = (slice(max(0, dx), None if dx >= 0 else dx), slice(max(0, -dx), None if dx <= 0 else -dx))
            B_[yd, xd] = A[ys, xs] * ok[ys, xs][..., None]; K[yd, xd] = ok[ys, xs]; s += B_; c += K
        new = ~ok & (c > 0); A[new] = s[new] / c[new][:, None]; ok |= new
    return A
def blur(A, r):
    if min(A.shape[:2]) < 2: return A
    ker = np.exp(-np.arange(-2, 3) ** 2 / (2 * r * r)); ker /= ker.sum()
    for ax in (0, 1): p = np.pad(A, [(2, 2) if i == ax else (0, 0) for i in range(3)], 'edge'); A = sum(w * np.take(p, np.arange(j, j + A.shape[ax]), ax) for j, w in enumerate(ker))
    return A
FINAL = np.zeros((SIZE, SIZE, 3), np.float32)
for i, f in enumerate(FL):
    x, y, w, h, rot = SPOT[i]; T = LM[y:y + h, x:x + w]; a, b = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    if rot: a, b = b, a
    P = f['o'] + a.reshape(-1, 1) * f['u'] + b.reshape(-1, 1) * f['v'] + f['n'] * .03; ok = (~buried(P) & (not f['tri'] or a.ravel() + b.ravel() < 1)).reshape(h, w); T = blur(fill(T, ok), .8)
    FINAL[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = np.pad(T, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
enc = lambda A: np.round(np.clip(A / RANGE, 0, 1) ** (1 / GAMMA) * 255).astype(np.uint8)
save(f'{OUT}/{ID}_light.webp', enc(FINAL) / 255, 88); say('lightmap', os.path.getsize(f'{OUT}/{ID}_light.webp') // 1024, 'KB, mean', FINAL[FINAL > 0].mean().round(3))

def quads(P, N):
    """One tiny square per point, each on its own pixel."""
    n = len(P); w = 512; h = -(-n // w); r = .0008; a = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); X = np.cross(a, N); X /= np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-9); Y = np.cross(N, X)
    V = np.stack([P - X * r - Y * r, P + X * r - Y * r, P + X * r + Y * r, P - X * r + Y * r], 1).reshape(-1, 3); px = np.stack([np.arange(n) % w, np.arange(n) // w], 1); U = np.stack([px + [0, 0], px + [1, 0], px + [1, 1], px + [0, 1]], 1).reshape(-1, 2) / [w, h]
    ob = mesh('quads', V, np.arange(4 * n).reshape(-1, 4), np.full((4 * n, 3), .8), SOLID, U); ob.visible_diffuse = ob.visible_shadow = ob.visible_camera = ob.visible_glossy = ob.visible_transmission = False
    A = bake(ob, w, h, 96 if QUICK else 512).reshape(-1, 3)[:n]; bpy.data.objects.remove(ob); return A
ALL = [q for d in (PART, FAR) for m, q in d.items() if m != 'glow']; i = 0
if ALL: P = np.concatenate([q[0] + q[1] * .025 for q in ALL]); N = np.concatenate([q[1] for q in ALL]); A = quads(P, N); bad = buried(P, .01)
for q in ALL:
    n = len(q[0]); a = A[i:i + n].astype(float); b = bad[i:i + n] | (a.max(1) < 1e-4); F = q[5]
    for _ in range(3):  # hidden corners borrow from their neighbours
        s = np.zeros((n, 3)); c = np.zeros(n)
        for x, y in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): g = ~b[F[:, y]]; np.add.at(s, F[g, x], a[F[g, y]]); np.add.at(c, F[g, x], 1)
        new = b & (c > 0); a[new] = s[new] / c[new][:, None] * .75; b &= ~new
    q[4][:] = a; i += n
say('vertices baked')

# Light for the players: up, sideways and down every two metres on two levels.
gx, gz = np.arange(-HX + 1, HX, 2), np.arange(-HZ + 1, HZ, 2); LV = [1.0, 4.3]; G = np.array([[x, y, z] for y in LV for z in gz for x in gx]); dirs = np.array([[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]], float)
A = quads(np.repeat(G, 6, 0) + np.tile(dirs, (len(G), 1)) * .02, np.tile(dirs, (len(G), 1))).reshape(-1, 6, 3); ok = ~buried(G); PB = np.stack([A[:, 0], A[:, 1:5].mean(1), A[:, 5]], 1); sh = (len(LV), len(gz), len(gx), 9); PB = PB.reshape(sh); ok = ok.reshape(sh[:3])
PB = np.stack([fill(PB[l], ok[l]) for l in range(len(LV))]); say('probes', PB.shape, 'mean', PB.mean().round(3))

# ---------- file ----------
def oct_(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); s = np.where(n >= 0, 1, -1); w = np.where(n[:, 1:2] < 0, (1 - np.abs(n[:, [2, 0]])) * s[:, [0, 2]], n[:, [0, 2]]); return np.round(w * 127).astype(np.int8)
blob = bytearray(); groups = []
def planes(a, size):  # differences between neighbours, one byte plane at a time: packs far better
    a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)); d = d.astype(np.int32 if size == 4 else np.int16 if size == 2 else np.int8); raw = d.T.copy().view(np.uint8).reshape(-1, size); blob.extend(raw.T.tobytes())
def write(m, q, flat, scale=256):
    p, n, uv, c, t, F = q; key = np.concatenate([np.round(p * scale), oct_(n), np.round(uv * 512), np.round(c * 255), np.round(t * 65535) if flat else enc(t)], 1).astype(np.int64)
    good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[good]; uq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); K = uq[order]; F = rank[inv[F]]
    used = np.unique(F); re = np.full(len(K), -1); re[used] = np.arange(len(used)); K = K[used]; F = re[F]
    base = np.floor(K[:, 5:7].mean(0) / 512); K[:, 5:7] = np.clip(K[:, 5:7] - base.astype(np.int64) * 512, -32768, 32767)
    groups.append(dict(m=m, flat=int(flat), s=scale, v=len(K), i=int(F.size))); planes(K[:, :3], 2); planes(K[:, 3:5], 1); planes(K[:, 5:7], 2); planes(K[:, 7:11], 1); planes(K[:, 11:13] - (0 if not flat else 32768), 2) if flat else planes(K[:, 11:14], 1); planes(F, 4)
for m, q in FLAT.items():
    big = np.abs(q[0]).max(1) > 126; far = big[q[5]].any(1)
    for sel, sc_ in ((~far, 256), (far, 64)):
        if sel.any(): write(m, (*q[:5], q[5][sel]), True, sc_)
for m, q in PART.items(): write(m, q, False)
for m, q in FAR.items(): write(m, q, False, 64)
probe = enc(PB); blob.extend(probe.tobytes())
head = dict(id=ID, v=1, range=RANGE, gamma=GAMMA, size=len(blob), groups=groups, signs=k.signs, probe=dict(x=len(gx), z=len(gz), y=LV, step=2, x0=float(gx[0]), z0=float(gz[0])))
z = base64.b64encode(gzip.compress(bytes(blob), 9)).decode(); open(f'{OUT}/{ID}.json', 'w', encoding='utf-8', newline='\n').write('[\n' + json.dumps(head, ensure_ascii=False, separators=(',', ':')) + ',\n"' + z + '"\n]\n')
say('done', sum(g['v'] for g in groups), 'vertices', sum(g['i'] for g in groups) // 3, 'triangles', os.path.getsize(f'{OUT}/{ID}.json') // 1024, 'KB')
if 'save' in FLAGS: bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/{ID}.blend')
