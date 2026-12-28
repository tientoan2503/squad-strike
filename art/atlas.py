"""Prints detailed models flat into pictures, for maps built from plain blocks (art/blocks.py).

  Blender -b --factory-startup -P art/atlas.py

Writes public/tex/facade_c|_n.webp (windows, doors, stones, crates; see CELLS and ROWS) and steps_c|_n.webp (stairs seen from above).
_c is colour with the shade of nooks in it, _n is slope of the surface in red and green and roughness in blue.
"""
import math, os, sys
import numpy as np
try: import bpy
except ImportError: bpy = None  # only the layout is wanted
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
PI = math.pi
PPM = 256; W, H = 2048, 4096; PAD = 8
SIDE = W / PPM                       # metres that a full-width row covers before it repeats

# name -> what it shows: x0, y0, x1, y1 in metres around the model. `_paint` cells hold only what takes the colour of the house.
CELLS = dict(
    shutters=(-1.25, -.25, 1.25, 1.85), shutters_paint=(-1.25, -.25, 1.25, 1.85), arched=(-.85, -.2, .85, 2.15), arched_paint=(-.85, -.2, .85, 2.15),
    tall=(-1.3, -.2, 1.3, 2.4), tall_paint=(-1.3, -.2, 1.3, 2.4), gate=(-1.05, 0, 1.05, 2.8), gate_paint=(-1.05, 0, 1.05, 2.8),
    crate=(-.68, .01, .68, 1.38), crates=(-.58, .01, .58, .88), sacks=(-1.15, .02, 1.15, .95), tarp=(-1.7, .02, 1.7, 1.74), arch=(-.75, -.05, .75, 1.95),
    patch0=(-.8, -.65, .8, .65), patch1=(-.8, -.65, .8, .65), barrel=(0, 0, 2.5, 1.1), lid=(-.45, -.45, .45, .45),
    rail=(-1.03, .06, 1.03, .9), fruit=(-2.1, -.42, 2.1, .42), wheel=(-.42, -.42, .42, .42),
)
# These have no holes.
SOLID = ('crate', 'crates', 'sacks', 'tarp', 'barrel', 'lid', 'fruit', 'eaves', 'rafters', 'jamb', 'ledge')
# name -> height in metres; these run across the whole picture and repeat sideways.
ROWS = dict(eaves=.5, rafters=.9, quoins=.62, jamb=.5, ledge=.125)

def layout():
    """Where everything sits: name -> (x, y, w, h) in pixels from the lower left corner. Multiples of 8 survive the packing of coordinates."""
    up = lambda v: int(math.ceil(v * PPM / 8) * 8); at, y = {}, 0
    for n, h in ROWS.items(): at[n] = (0, y + PAD, W, up(h)); y += up(h) + 2 * PAD
    x = row = 0
    for n, (x0, y0, x1, y1) in sorted(CELLS.items(), key=lambda q: -(q[1][3] - q[1][1])):
        w, h = up(x1 - x0), up(y1 - y0)
        if x + w + 2 * PAD > W: x = 0; y += row; row = 0
        at[n] = (x + PAD, y + PAD, w, h); x += w + 2 * PAD; row = max(row, h + 2 * PAD)
    assert y + row <= H, y + row
    return at
AT = layout()
def cell(n):
    """Corners of a cell as u0, v0, u1, v1."""
    x, y, w, h = AT[n]; return x / W, y / H, (x + w) / W, (y + h) / H


def main():
    from kit import Kit, REP, at, rgb, shade
    import cover, town
    ROOT = os.path.dirname(HERE)
    STONE, WOOD = 0xf2e2c4, 0x9a6a46
    look = dict(stone=STONE)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; gpu(cy)
    cy.samples = 96; cy.use_adaptive_sampling = False; cy.use_denoising = False; sc.render.film_transparent = True; cy.filter_width = 1.1
    sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.rotation_euler = (PI / 2, 0, 0); cam.data.clip_end = 100
    mats = {}
    def material(m):
        """Emits colour, slope, roughness or shade of nooks; which one is decided by the sockets listed in `modes`."""
        if m in mats: return mats[m]
        q = bpy.data.materials.new(m); q.use_nodes = True; nt = q.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
        out, em, at_ = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission'), N('ShaderNodeAttribute'); at_.attribute_name = 'Col'; L(em.outputs[0], out.inputs[0]); col, rough = at_.outputs['Color'], at_.outputs['Alpha']
        geo = N('ShaderNodeNewGeometry'); ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .35; ao.samples = 8
        f = f'{ROOT}/public/tex/{m}'
        if os.path.exists(f + '_c.webp'):
            uv = N('ShaderNodeUVMap'); uv.uv_map = 'UV'; t = N('ShaderNodeTexImage'); t.image = bpy.data.images.load(f + '_c.webp'); L(uv.outputs[0], t.inputs[0])
            x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(col, x.inputs[6]); L(t.outputs[0], x.inputs[7]); col = x.outputs[2]
        mats[m] = dict(mat=q, nt=nt, em=em.inputs[0], colour=col, slope=geo.outputs['Normal'], nook=ao.outputs[1], rough=rough); return mats[m]
    def mesh(m, parts):
        P = np.concatenate([p[0] for p in parts]); UV = np.concatenate([p[2] for p in parts]); C = np.concatenate([p[3] for p in parts]).astype(np.float32); k = np.cumsum([0] + [len(p[0]) for p in parts]); F = np.concatenate([p[4] + o for p, o in zip(parts, k)]); NN = np.concatenate([p[1] for p in parts])
        good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[good]
        me = bpy.data.meshes.new(m); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update()
        C[:, :3] **= 2.2; a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', C.ravel()); u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', UV[F.ravel()].astype(np.float32).ravel())
        me.normals_split_custom_set(np.stack([NN[:, 0], -NN[:, 2], NN[:, 1]], 1)[F.ravel()].tolist())
        me.materials.append(material(m)['mat']); ob = bpy.data.objects.new(m, me); sc.collection.objects.link(ob); return ob
    tmp = bpy.app.tempdir + 'cell.exr'
    def shoot(box, w, h):
        x0, y0, x1, y1 = box; y1 = y0 + (x1 - x0) * h / w; cam.location = ((x0 + x1) / 2, -20, (y0 + y1) / 2); cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = x1 - x0; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
        sc.render.filepath = tmp; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(tmp); im.colorspace_settings.name = 'Non-Color'; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)
    def shot(k, box, w, h, only=None, bold=1.0):
        """Colour with alpha, and slope with roughness. only: materials that count, the rest just hides them (True) or is left out (False)."""
        obs = {m: mesh(m, ps) for m, ps in k.parts.items() if m != 'leaf'}; got = {}
        paint = ('oldpaint', 'paint')
        for m, o in obs.items():
            if only is False and m in paint: o.hide_render = True
            if only is True and m not in paint: o.is_holdout = True
        for mode in ('colour', 'slope', 'nook', 'rough'):
            for m in obs: q = mats[m]; q['nt'].links.new(q[mode], q['em'])
            a = shoot(box, w, h); got[mode] = np.where(a[..., 3:] > .004, a[..., :3] / np.maximum(a[..., 3:], .004), 0); got['a'] = a[..., 3]
        for o in obs.values(): bpy.data.objects.remove(o)
        n = got['slope']; nz = np.maximum(-n[..., 1], .3); s = np.clip(np.stack([n[..., 0] / nz, n[..., 2] / nz], -1) * .8 * bold, -1, 1)
        c = got['colour'] * (got['nook'] ** 1.15) * np.clip(1 + .22 * n[..., 2:3], .7, 1.25)
        return c, got['a'], s, got['rough'][..., 0]
    COL, NOR = np.zeros((H, W, 4), np.float32), np.zeros((H, W, 3), np.float32); NOR[:] = (.5, .5, .85)
    def grow(c, a, s, r, wrap=False):
        """Colours spill under the transparent part and into the border, so that smaller versions of the picture have no dark seams."""
        p = ((PAD, PAD), (0, 0) if wrap else (PAD, PAD)); e = 'edge'; c = np.pad(c, (*p, (0, 0)), e); s = np.pad(s, (*p, (0, 0)), e); r = np.pad(r, p, e); a = np.pad(a, p, e); ok = a > .5; c = c * ok[..., None]
        for _ in range(48):
            if ok.all() or not ok.any(): break
            t = np.zeros_like(c); k = np.zeros(ok.shape)
            for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): t += np.roll(c * ok[..., None], d, ax); k += np.roll(ok, d, ax)
            new = ~ok & (k > 0); c[new] = t[new] / k[new][:, None]; ok |= new
        c[~ok] = c[ok].mean(0) if ok.any() else .3; r = np.where(a > .5, r, .8); return c, a, s, r
    def put(n, got, wrap=False):
        x, y, w, h = AT[n]; c, a, s, r = grow(*got, wrap); a = np.ones_like(a) if n in SOLID else a; px = 0 if wrap else PAD; q = (slice(y - PAD, y + h + PAD), slice(x - px, x + w + px))
        COL[q] = np.concatenate([np.clip(c, 0, 1) ** (1 / 2.2), a[..., None]], -1); NOR[q] = np.concatenate([s * .5 + .5, r[..., None]], -1); print('printed', n, flush=True)
    def kit(seed=3): k = Kit(); k.rng = np.random.default_rng(seed); return k
    def draw(n, fn, only=None, seed=3): k = kit(seed); fn(k); put(n, shot(k, CELLS[n], *AT[n][2:], only))

    class Shut:  # closed shutters, whatever the dice say
        def random(s, *n): return np.zeros(n[0]) if n else 0.
        def __getattr__(s, n): return getattr(np.random.default_rng(1), n)
    iron = lambda p: np.allclose(p[3][0, :3], rgb(town.IRON))
    for n in ('shutters', 'arched', 'tall', 'gate'):
        for only in (False, True):
            def fn(k, n=n):
                if n == 'shutters': k.rng = Shut()
                lantern = town.lantern; town.lantern = lambda *a: None
                getattr(town, n)(k, look, 0xffffff); town.lantern = lantern
                if n == 'tall': k.parts['plain'] = [p for p in k.parts['plain'] if not iron(p)]; k.parts['sandrock'].pop()  # the balcony is an object of its own
            draw(n + ('_paint' if only else ''), fn, only)
    draw('crate', lambda k: cover.crate(k, 1.4, 1.4, 1.4, {})); draw('crates', lambda k: cover.crate(k, 1.2, .9, 1.2, {}), seed=8)
    draw('sacks', lambda k: (k.box(2.3, 1.0, .3, 'plain', 0x8a7450, b=0), cover.sacks(k, 2.4, 1.05, 1.0, {})))
    draw('tarp', lambda k: cover.tarp(k, 3.6, 2.1, 2.4, dict(c=0xf4f0ea)))
    def bell(k): k.prism(town.arch(.8, 1.6), .08, 'plain', 0x3a2e28); town.surround(k, .8, 1.6, STONE, .02, .2, .18, 7)
    draw('arch', bell)
    for i, m in enumerate(('rubble', 'rubble')): draw(f'patch{i}', lambda k: town.patch(k, 0, 0, .47, m, 0xffffff, 0xcdb894), seed=11 + i * 5)
    def barrel(k):  # unrolled staves with their hoops
        n = 20; w = 2.5 / n; k.dot(2.5, 1.1, 'plain', 0x3a2a1c, 1.25, 0, 0)
        for i in range(n): k.box(w - .012, 1.1, .05, 'plank', shade(0xb8804e, k.rng.uniform(.82, 1.08)), (i + .5) * w, 0, 0, b=.012, seg=3)
        for y in (.1, .28, .76, .94): k.box(2.6, .07, .03, 'plain', 0x3a3634, 1.25, y, .035, b=.008, a=.45)
    draw('barrel', barrel)
    def lid(k):
        k.dot(.9, .9, 'plank', 0x6a4a30, 0, -.45, -.1)
        for i in range(6): k.box(.9 / 6 - .012, .9, .05, 'plank', shade(0xb8804e, k.rng.uniform(.8, 1)), (i + .5) * .15 - .45, -.45, 0, b=.01, seg=3)
    draw('lid', lid)

    def rail(k):
        town.tall(k, look, 0xffffff); bars = [p for p in k.parts['plain'] if iron(p) and p[0][:, 2].min() > .6]; k.parts.clear(); k.parts['plain'] = bars
    draw('rail', rail)
    def fruit(k):  # trays seen from above
        k.dot(4.4, 1, 'plank', 0x6a4a30, 0, -.5, -.2); n = 6; w = 4.2 / n
        for i in range(n + 1): k.box(.05, 1, .3, 'plank', 0xb8895c, -2.1 + i * w, -.5, -.05, b=.01)
        for y in (-.45, .4): k.box(4.4, .05, .3, 'plank', 0xb8895c, 0, y, -.05, b=.01)
        for i in range(n):
            col = (0xe08a2c, 0xc23b2a, 0x8fae3c, 0xe8c83c, 0x7a3f6a, 0xd0562c)[i]
            for q in range(70): r = .068; k.blob(r, r, r, 'plain', shade(col, k.rng.uniform(.82, 1.12)), -2.1 + (i + .5) * w + k.rng.uniform(-.5, .5) * (w - .17), k.rng.uniform(-.34, .34), k.rng.uniform(-.08, .06), rough=.04, seg=12, a=.5)
    draw('fruit', fruit)
    def wheel(k):
        for r, h, m in ((.4, .07, 'plank'), (.42, .03, 'plain')): t = np.linspace(0, 2 * PI, 41); k.tube(np.stack([np.cos(t) * (r - .03), np.sin(t) * (r - .03), 0 * t], 1), .035 if m == 'plank' else .02, m, 0xa8764c if m == 'plank' else town.IRON, 8)
        for i in range(5):
            with at(k, 0, 0, 0, rz=i * PI / 5): k.box(.045, .72, .04, 'plank', 0xa8764c, centre=True, b=.01)
        k.cyl(.08, .1, 'plank', 0x8a5a3a, 0, 0, 0, seg=16, axis='z')
    draw('wheel', wheel)

    # Rows are printed a little wider than they are and are the same at both ends.
    def row(n, fn):
        k = kit(5); fn(k); put(n, shot(k, (0, 0, SIDE, ROWS[n]), *AT[n][2:]), True)
    def eaves(k):
        k.dot(SIDE + 1, .5, 'sandrock', 0xf6ead2, SIDE / 2, 0, -.05); k.box(SIDE + 2, .16, .3, 'sandrock', STONE, SIDE / 2, .02, 0, b=.03, seg=3); n = int(SIDE / .5)
        for i in range(-1, n + 1): k.box(.1, .13, .4, 'plank', WOOD, (i + .5) * .5, .3, 0, b=.012, seg=2)
        k.box(SIDE + 2, .08, .5, 'plank', shade(WOOD, .8), SIDE / 2, .43, 0, b=.01, seg=2)
    def rafters(k):
        k.dot(SIDE + 1, 1.2, 'plain', 0x4a3018, SIDE / 2, -.1, -.2)
        n = int(SIDE / .25)
        for i in range(-1, 6): k.box(SIDE + 2, .17, .04, 'plank', shade(WOOD, k.rng.uniform(.7, .9)), SIDE / 2, i * .18, -.1, b=.008, seg=3)
        for i in range(-1, n // 2 + 1): k.box(.1, 1.2, .12, 'plank', WOOD, (i + .5) * .5, -.1, 0, b=.012, seg=2)
    def blocks(k, size, high, e):  # long and short stones in turn
        n = round(SIDE / size); c = [shade(STONE, k.rng.uniform(.86, 1.05)) for _ in range(n)]
        for i in range(-1, n + 1): d = high if i % 2 == 0 else high * e; k.box(size - .012, d + .2, .1, 'sandrock', c[i % n], (i + .5) * size, -.2, 0, b=.022, seg=3)
    row('eaves', eaves); row('rafters', rafters); row('quoins', lambda k: blocks(k, .5, .62, .58)); row('jamb', lambda k: (k.dot(SIDE + 1, .5, 'sandrock', shade(STONE, .55), SIDE / 2, 0, -.05), blocks(k, .5, .5, 1))); row('ledge', lambda k: k.box(SIDE + 2, .115, .2, 'sandrock', STONE, SIDE / 2, .005, 0, b=.025, seg=3))
    save(f'{ROOT}/public/tex/facade_c.webp', COL); save(f'{ROOT}/public/tex/facade_n.webp', NOR)

    # Stairs from above: four steps of half a metre, four metres across. Upwards in the picture is uphill.
    k = kit(9)
    for i in range(-1, 5):
        cut = [0., 1.05, 2.3, 3.2] if i % 2 else [.5, 1.7, 2.6, 3.6]; tint = np.random.default_rng(i % 4 + 40).uniform(.84, 1.02, 4)
        for j in range(-1, 5):
            a = cut[j % 4] + 4 * (j // 4); b = cut[(j + 1) % 4] + 4 * ((j + 1) // 4); k.box(b - a - .02, .54, .2, 'marble', shade(0xf2e2c4, tint[j % 4]), (a + b) / 2, i * .5, i * .17, b=.025, seg=2)
    # The riser is hidden from above, so its shadowed face is drawn as a band below each edge.
    c, a, s, r = shot(k, (0, 0, 4, 2), 1024, 512); v = (np.arange(512) + .5) / 128 % 1; v = v[:, None, None]; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    c = c * np.where(v < .055, 1.16, 1) * (1 - .62 * ss(.76, .80, v)) * (1 - .22 * ss(.45, .78, v)); s[..., 1:] = s[..., 1:] - 1.0 * (v > .78) - .5 * (v < .05); s = np.clip(s, -1, 1)
    save(f'{ROOT}/public/tex/steps_c.webp', np.concatenate([np.clip(c, 0, 1) ** (1 / 2.2), np.ones((512, 1024, 1))], -1)[..., :3]); save(f'{ROOT}/public/tex/steps_n.webp', np.concatenate([s * .5 + .5, r[..., None]], -1))

def gpu(cy):
    """Uses whatever graphics card there is."""
    pr = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'METAL', 'HIP'):
        try: pr.compute_device_type = kind
        except TypeError: continue
        pr.get_devices()
        if any(d.type == kind for d in pr.devices):
            for d in pr.devices: d.use = d.type == kind
            cy.device = 'GPU'; print('renders with', kind, flush=True); return
def save(path, A, quality=90):
    """A picture whose first row is the lowest one, values 0 to 1 as they are."""
    h, w, n = A.shape; im = bpy.data.images.new('out', w, h, alpha=n == 4); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; P = np.ones((h, w, 4), np.float32); P[..., :n] = A; im.pixels.foreach_set(P.ravel()); im.file_format = 'WEBP'; im.save(filepath=path, quality=quality); bpy.data.images.remove(im); print('saved', path, os.path.getsize(path) // 1024, 'KB', flush=True)

if __name__ == '__main__': main()
