"""blender -b --python art/agents.py -- <bodies.blend> <output folder> <id> [<id> ...]"""
import bpy, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agentkit as K, agentbake, agentlooks
src, out, *ids = sys.argv[sys.argv.index('--') + 1:]
for id in ids:
    t = time.time()
    bpy.ops.wm.open_mainfile(filepath=src)
    for o in bpy.data.objects: o.hide_render = True
    fn, sex = agentlooks.ALL[id]
    a = fn(K.Body(sex))
    print('built', id, round(time.time() - t, 1), 's')
    agentbake.export(a, out)
    print('done', id, round(time.time() - t, 1), 's')
