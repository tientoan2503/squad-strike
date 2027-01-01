"""One texture set and two compact meshes per character.

<id>.json: a JSON array of base64 pieces of a gzip file. Unpacked: u32 header length, header (JSON), then the arrays it lists.
<id>_c.webp: colour with ambient occlusion. <id>_n.webp: normal x, normal y, roughness.
"""
import bpy, base64, gzip, json, os, shutil, struct, subprocess, time
import numpy as np
import agentkit as K
from agentkit import V, BONES

to_three = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def solo(o):
    for x in list(bpy.context.selected_objects): x.select_set(False)
    o.hide_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def merge(a):
    """All game parts as one mesh. pid / vid remember where every vertex came from."""
    copies = []
    for i, p in enumerate(a.parts):
        c = K.copy(p.lo, f'm{i}')
        n = len(c.data.vertices)
        for nm, vals in (('pid', np.full(n, i)), ('vid', np.arange(n))): c.data.attributes.new(nm, 'INT', 'POINT').data.foreach_set('value', vals.astype(np.int32))
        c.data.uv_layers.new(name='atlas')
        copies.append(c)
    o = K.join(copies, 'near')
    uv = o.data.uv_layers['atlas']
    o.data.uv_layers.active = uv
    uv.active_render = True
    return o


def ints(o, name):
    x = np.empty(len(o.data.vertices), np.int32)
    o.data.attributes[name].data.foreach_get('value', x)
    return x


def loops(o):
    x = np.empty(len(o.data.loops), np.int32)
    o.data.loops.foreach_get('vertex_index', x)
    return x


def unwrap(o, a, margin):
    solo(o)
    me, pid, at = o.data, ints(o, 'pid'), loops(o)
    grid = np.array(['grid' in p.lo.data.uv_layers for p in a.parts])
    first = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', first)
    face_part = pid[at[first]]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.polygons.foreach_set('select', ~grid[face_part])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=1.22, island_margin=0, area_weight=.4, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(o.data.loops) * 2)
    lay = o.data.uv_layers['atlas'].data
    lay.foreach_get('uv', uv)
    uv, own = uv.reshape(-1, 2), np.empty(len(at) * 2)
    if grid.any():
        me.uv_layers['grid'].data.foreach_get('uv', own)
        uv = np.where(grid[pid[at]][:, None], own.reshape(-1, 2), uv)
    # Every part gets texture in proportion to its real area, times its own importance.
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', t)
    t, v = t.reshape(-1, 3), K.coords(o)
    p3, p2 = v[at[t]], uv[t]
    real = np.linalg.norm(np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]), axis=1)
    e, f = p2[:, 1] - p2[:, 0], p2[:, 2] - p2[:, 0]
    flat = abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0])
    tp, n = pid[at[t[:, 0]]], len(a.parts)
    k = np.sqrt(np.bincount(tp, real, n) / np.maximum(np.bincount(tp, flat, n), 1e-12)) * np.array([p.uvk for p in a.parts])
    lay.foreach_set('uv', (uv * k[pid[at]][:, None]).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def only(o, name, pids):
    """The part of the merged mesh that belongs to some parts."""
    import bmesh
    c = K.copy(o, name)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    lay = bm.verts.layers.int['pid']
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[lay] not in pids], context='VERTS')
    bm.to_mesh(c.data)
    bm.free()
    return c


def emit_only(on):
    for m in bpy.data.materials:
        if m.use_nodes and 'flat' in m.node_tree.nodes:
            N = m.node_tree
            N.links.new(N.nodes['flat' if on else 'bsdf'].outputs[0], N.nodes['out'].inputs[0])


def bake(o, a, size, rays=64):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    # On the processor: the jobs are small, and a graphics card short of memory fails without stopping the bake.
    sc.cycles.device = 'CPU'
    b = sc.render.bake
    b.use_clear, b.margin, b.normal_space = False, 0, 'TANGENT'
    b.max_ray_distance = 0
    im = {}
    for n in ('c', 'ao', 'n', 'r'):
        im[n] = bpy.data.images.new(f'bake_{n}', size, size, alpha=True, float_buffer=True, is_data=True)
        im[n].pixels.foreach_set(np.zeros(size * size * 4, np.float32))
    for m in bpy.data.materials:
        if m.use_nodes and 'flat' in m.node_tree.nodes:
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.name = 'target'
    soft = [i for i, p in enumerate(a.parts) if len(p.lo.data.vertices) != len(p.hi.data.vertices)]
    hard = [i for i in range(len(a.parts)) if i not in soft]
    jobs = [(only(o, 'hardset', set(hard)), None, 0)] + [(only(o, f'soft{i}', {i}), a.parts[i].hi, a.parts[i].cage) for i in soft]
    o.hide_render = True
    for j, *_ in jobs: j.hide_render = True
    his = [p.hi for p in a.parts]
    for key, kind, samples in (('c', 'EMIT', 1), ('r', 'ROUGHNESS', 1), ('n', 'NORMAL', 1), ('ao', 'AO', rays)):
        t0 = time.time()
        emit_only(key == 'c')
        sc.cycles.samples = samples
        for m in bpy.data.materials:
            if m.use_nodes and 'target' in m.node_tree.nodes:
                m.node_tree.nodes['target'].image = im[key]
                m.node_tree.nodes.active = m.node_tree.nodes['target']
        for low, hi, cage in jobs:
            low.hide_render = False
            # The set of hard parts stands in for its own originals while it is baked.
            if key != 'ao':
                for h in his: h.hide_render = h is not hi
            else:
                for i, h in enumerate(his): h.hide_render = hi is None and i in hard or not a.parts[i].cast and h is not hi
            solo(low)
            if hi:
                hi.hide_set(False)
                hi.select_set(True)
            bpy.ops.object.bake(type=kind, use_selected_to_active=bool(hi), cage_extrusion=cage)
            low.hide_render = True
        print('  baked', key, round(time.time() - t0, 1), 's', len(jobs), 'jobs')
    for h in his: h.hide_render = False
    emit_only(False)
    for j, *_ in jobs: bpy.data.objects.remove(j)
    out = {}
    for k, i in im.items():
        px = np.empty(size * size * 4, np.float32)
        i.pixels.foreach_get(px)
        out[k] = px.reshape(size, size, 4)
        bpy.data.images.remove(i)
    return out


def spread(px, mask, n=10):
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


def webp(path, q, alpha=None):
    """<path>.png to <path>.webp, with cwebp where it is installed, otherwise with the Pillow of the system's Python."""
    tool = shutil.which('cwebp') or shutil.which('/opt/homebrew/bin/cwebp')
    if tool: cmd = [tool, '-quiet', '-q', str(q), *(['-sharp_yuv'] if alpha is None else ['-alpha_q', str(alpha)]), '-m', '6', path + '.png', '-o', path + '.webp']
    else: cmd = ['python', '-c', 'import sys; from PIL import Image; p, q, a = sys.argv[1:]; Image.open(p + ".png").convert("RGB" if a == "-" else "RGBA").save(p + ".webp", quality=int(q), method=6, **(dict(use_sharp_yuv=True) if a == "-" else dict(alpha_quality=int(a))))', path, str(q), '-' if alpha is None else str(alpha)]
    subprocess.run(cmd, check=True)


def write(path, rgb, q):
    h, w, _ = rgb.shape
    im = bpy.data.images.new('out', w, h, is_data=True)
    im.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = path + '.png', 'PNG'
    im.save()
    bpy.data.images.remove(im)
    webp(path, q)
    os.remove(path + '.png')


def arrays(o, table):
    """Vertices split where uv or normal differ, ready for the graphics card."""
    me = o.data
    me.calc_loop_triangles()
    vi = loops(o)
    uv = np.empty(len(vi) * 2)
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    nor = np.empty(len(vi) * 3)
    me.corner_normals.foreach_get('vector', nor)
    uv, nor = np.clip(uv.reshape(-1, 2), 0, 1), to_three(nor.reshape(-1, 3))
    key = np.column_stack([vi, np.round(uv * 65535), np.round(nor * 24)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    tri = inv.ravel()[tri]
    # Order vertices by first use, which also compresses better.
    _, at = np.unique(tri, return_index=True)
    order = tri[np.sort(at)]
    new = np.empty(len(first), int)
    new[order] = np.arange(len(order))
    first = first[order]
    v = vi[first]
    return dict(p=to_three(K.coords(o))[v], n=nor[first], uv=uv[first], tri=new[tri], **{k: x[v] for k, x in table.items()})


def four(w):
    """The four strongest bones of every vertex, as bytes that add up to 255."""
    ix = np.argsort(-w, axis=1)[:, :4]
    k = np.take_along_axis(w, ix, 1)
    k /= k.sum(1, keepdims=True)
    q = np.floor(k * 255)
    q[:, 0] += 255 - q.sum(1)
    return ix.astype(np.uint8), q.astype(np.uint8)


def export(a, folder, size=1024, far=4600, log=print, fine=1):
    os.makedirs(folder, exist_ok=True)
    W = [a.weigh(p.lo, p) for p in a.parts]
    o = merge(a)
    unwrap(o, a, .0022)
    px = bake(o, a, size * fine, 64 // fine ** 2)
    if fine > 1:
        # Edges between colours come out smooth when several points share a pixel.
        for k, x in px.items():
            x = x.reshape(size, fine, size, fine, 4)
            on = (x[..., 3:] > .5).astype(np.float32)
            n = on.sum((1, 3))
            px[k] = np.concatenate([(x[..., :3] * on).sum((1, 3)) / np.maximum(n, 1), (n > 0).astype(np.float32)], 2)
    mask = px['c'][..., 3] > .5
    ao = np.clip(px['ao'][..., :1], 0, 1)
    c = px['c'][..., :3] * (.22 + .78 * ao ** 1.15)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    write(f'{folder}/{a.id}_c', np.clip(spread(c, mask), 0, 1), 84)
    write(f'{folder}/{a.id}_n', np.clip(spread(np.dstack([px['n'][..., :2], px['r'][..., :1]]), mask), 0, 1), 82)

    kind = np.array([[p.kind == 'metal', p.glow, p.team, p.kind in ('skin', 'hair', 'crop', 'eye')] for p in a.parts], float)
    pid, vid = ints(o, 'pid'), ints(o, 'vid')
    w = np.array([W[p][i] for p, i in zip(pid, vid)])
    near = arrays(o, dict(w=w, m=kind[pid]))
    f = K.copy(o, 'far')
    tris = sum(len(p.vertices) - 2 for p in f.data.polygons)
    K.modify(f, 'DECIMATE', ratio=far / tris, use_collapse_triangulate=True)
    K.apply(f)
    pid2, tree = ints(f, 'pid'), __import__('mathutils').kdtree.KDTree(len(w))
    v = K.coords(o)
    for i, p in enumerate(v): tree.insert(p, i)
    tree.balance()
    nearest = np.array([tree.find(p)[1] for p in K.coords(f)])
    lod = arrays(f, dict(w=w[nearest], m=kind[pid[nearest]]))

    lo = np.minimum(near['p'].min(0), lod['p'].min(0)) - 1e-4
    hi = np.maximum(near['p'].max(0), lod['p'].max(0)) + 1e-4
    blob, views, head = b'', {}, dict(id=a.id, bones=BONES, min=lo.tolist(), size=(hi - lo).tolist())
    for name, g in (('near', near), ('far', lod)):
        ix, k = four(g['w'])
        n = len(g['p'])
        pack = dict(p=np.round((g['p'] - lo) / (hi - lo) * 65535).astype('<u2'), n=np.round(np.clip(g['n'], -1, 1) * 127).astype('i1'), uv=np.round(g['uv'] * 65535).astype('<u2'),
                    b=ix, w=k, m=np.round(g['m'] * 255).astype(np.uint8), i=g['tri'].astype('<u2' if n < 65536 else '<u4'))
        head[name] = dict(verts=n, tris=len(g['tri']) // 3)
        for k2, x in pack.items():
            blob += b'\0' * (-len(blob) % 4)
            head[name][k2] = [len(blob), int(x.size)]
            blob += x.tobytes()
    J = {n: to_three(np.array([a.joint(n, s) for s in (-1, 1)])).round(5).tolist() for n in ('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toe')}
    J.update({n: to_three(a.j[n][None])[0].round(5).tolist() for n in ('waist', 'neck', 'top')})
    J['hand'] = [{k: to_three(a.hand[s][k][None])[0].round(5).tolist() for k in ('along', 'palm', 'across')} for s in (-1, 1)]
    head['joints'] = J
    h = json.dumps(head, separators=(',', ':')).encode()
    h += b' ' * (-(len(h) + 4) % 4)
    z = base64.b64encode(gzip.compress(struct.pack('<I', len(h)) + h + blob, 9, mtime=0)).decode()
    with open(f'{folder}/{a.id}.json', 'w') as fh: json.dump([z[i:i + 60000] for i in range(0, len(z), 60000)], fh, separators=(',', ':'))
    log(a.id, head['near']['verts'], 'v', head['near']['tris'], 't; far', head['far']['verts'], 'v', head['far']['tris'], 't; atlas used', round(float(mask.mean()), 3),
        '; KB', {x: os.path.getsize(f'{folder}/{a.id}{x}') // 1024 for x in ('.json', '_c.webp', '_n.webp')})
    return o
