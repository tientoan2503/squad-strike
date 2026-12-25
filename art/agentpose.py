"""blender -b --python art/agentpose.py -- <bodies.blend> <poses.json> <output folder> <id> ...

Portraits for the menus, from the detailed parts rather than the game mesh: <id>_face.webp and <id>_full.webp, both transparent.
poses.json comes from the game itself: open art/poses.html on the dev server. Per character it holds `bones` (4x4, column by column, rest to pose) and
`gun` (triangles, plain colours or the name of a texture set in public/guns). Render again after changing characters or guns.
"""
import bpy, json, os, subprocess, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agentkit as K, agentbuild as B, agentlooks
from agentkit import V

to_blender = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
to_three = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def pose(a, bones):
    M = np.array(bones, float).reshape(-1, 4, 4).transpose(0, 2, 1)
    for p in a.parts:
        w, v = a.weigh(p.hi, p), to_three(K.coords(p.hi))
        w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
        moved = np.einsum('vb,bij,vj->vi', w, M, np.column_stack([v, np.ones(len(v))]))
        K.set_coords(p.hi, to_blender(moved[:, :3]))
        p.lo.hide_render = True
    return M


def textured(o, tree, n, g):
    """Colour, normal and surface pictures of a weapon."""
    ix = np.empty(len(o.data.loops), int)
    o.data.loops.foreach_get('vertex_index', ix)
    o.data.uv_layers.new(name='uv').data.foreach_set('uv', np.array(g['uv'], np.float32).reshape(-1, 2)[ix].ravel())
    def picture(k, space):
        t = tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'guns', f"{g['map']}_{k}.webp"), check_existing=True)
        t.image.colorspace_settings.name = space
        return t.outputs[0]
    split, bump = tree.nodes.new('ShaderNodeSeparateColor'), tree.nodes.new('ShaderNodeNormalMap')
    tree.links.new(picture('c', 'sRGB'), n['Base Color'])
    tree.links.new(picture('m', 'Non-Color'), split.inputs[0])
    tree.links.new(split.outputs[1], n['Roughness'])
    tree.links.new(split.outputs[2], n['Metallic'])
    tree.links.new(picture('n', 'Non-Color'), bump.inputs['Color'])
    tree.links.new(bump.outputs[0], n['Normal'])


def gun(parts):
    for i, g in enumerate(parts):
        o = K.mesh_object(f'gun{i}', to_blender(np.array(g['verts']).reshape(-1, 3)), np.array(g['tris']).reshape(-1, 3), smooth=False)
        m = bpy.data.materials.new(f'gun{i}')
        m.use_nodes = True
        n = m.node_tree.nodes['Principled BSDF'].inputs
        n['Base Color'].default_value = (*g['color'], 1)
        n['Metallic'].default_value, n['Roughness'].default_value, n['Alpha'].default_value = g['metal'], g['rough'], g['alpha']
        if g.get('map'): textured(o, m.node_tree, n, g)
        n['Emission Color'].default_value, n['Emission Strength'].default_value = (*g['glow'], 1), 1.5
        o.data.materials.append(m)


def lamps(k=1):
    """Warm key from the front left, cool fill, two hard rims."""
    B.lights(key=0xffe2c4, rim=0xcfe2ff, k=k)
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.location.y > 0: o.data.energy *= 2.1
    w = bpy.context.scene.world.node_tree.nodes['Background'].inputs
    w[0].default_value, w[1].default_value = (.26, .33, .44, 1), .42


def save(path, size, samples=72):
    png = path + '.png'
    B.render(png, 'CYCLES', samples, transparent=True)
    subprocess.run(['/opt/homebrew/bin/cwebp', '-quiet', '-q', '86', '-alpha_q', '92', '-m', '6', png, '-o', path + '.webp'], check=True)
    os.remove(png)


if __name__ == '__main__':
    src, poses, out, *ids = sys.argv[sys.argv.index('--') + 1:]
    data = json.load(open(poses))
    for id in ids:
        t = time.time()
        bpy.ops.wm.open_mainfile(filepath=src)
        for o in bpy.data.objects: o.hide_render = True
        fn, sex = agentlooks.ALL[id]
        a = fn(K.Body(sex))
        M = pose(a, data[id]['bones'])
        gun(data[id]['gun'])
        lamps()
        at = lambda p: to_blender((M[K.IDX['head']] @ np.append(to_three(np.array(p)[None])[0], 1))[None, :3])[0]
        eye, k = at(a.eye * V(0, 1, 1)), a.scale
        # Head and shoulders, with the face in the upper half.
        top = max(K.coords(p.hi)[:, 2].max() for p in a.parts if p.bone == 'head' and p.kind != 'rubber') - eye[2]
        zoom = max(1, (top + .018) / .197)
        B.camera(eye + V(-.52, -1.75, .02), eye + V(.012, .04, -.068 * zoom), 122 / zoom, (256, 320))
        save(f'{out}/{id}_face', 0)
        pts = np.vstack([K.coords(p.hi) for p in a.parts] + [to_blender(np.array(g['verts']).reshape(-1, 3)) for g in data[id]['gun']])
        lo, hi = pts.min(0), pts.max(0)
        mid = (lo + hi) / 2
        B.camera(V(mid[0] - 1.5, -7.0, 1.25), V(mid[0], 0, mid[2]), 85, (640, 900))
        # Fit the frame to what is in it.
        from bpy_extras.object_utils import world_to_camera_view as project
        from mathutils import Vector
        sc = bpy.context.scene
        bpy.context.view_layer.update()
        q = np.array([project(sc, sc.camera, Vector(p))[:2] for p in pts[::7]])
        w_, h_ = np.ptp(q[:, 0]) * 640, np.ptp(q[:, 1]) * 900
        s = 712 / h_
        sc.render.resolution_x, sc.render.resolution_y = int(w_ * s) + 28, 740
        cam = sc.camera.data
        cam.sensor_fit = 'VERTICAL'
        cam.sensor_height = 36 * 740 / (900 * s) * (1 if 900 > 640 else 1)
        cam.shift_x = ((q[:, 0].min() + q[:, 0].max()) / 2 - .5) * 640 * s / 740
        cam.shift_y = ((q[:, 1].min() + q[:, 1].max()) / 2 - .5) * 900 * s / 740
        save(f'{out}/{id}_full', 0)
        cam.shift_x = cam.shift_y = 0
        print('portraits', id, round(time.time() - t, 1), 's', {n: os.path.getsize(f'{out}/{id}_{n}.webp') // 1024 for n in ('face', 'full')}, 'KB')
