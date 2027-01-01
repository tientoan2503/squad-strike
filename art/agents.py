"""blender -b --python art/agents.py -- <bodies.blend> <output folder> <id> [<id> ...]"""
import bpy, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agentkit as K, agentbake, agentlooks
from agentseven import so7, so10   # on trial, see there
ALL = dict(agentlooks.ALL, so7=(so7, 'male'), so10=(so10, 'male'))
src, out, *ids = sys.argv[sys.argv.index('--') + 1:]
for id in ids:
    t = time.time()
    bpy.ops.wm.open_mainfile(filepath=src)
    for o in bpy.data.objects: o.hide_render = True
    fn, sex = ALL[id]
    a = fn(K.Body(sex))
    print('built', id, round(time.time() - t, 1), 's')
    agentbake.export(a, out, fine=getattr(a, 'fine', 1))
    print('done', id, round(time.time() - t, 1), 's')
