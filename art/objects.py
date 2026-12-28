"""First list of objects for a map made of blocks: takes over everything the detailed map has, piece by piece.

  node art/dump.mjs <work>
  python art/objects.py <work> <detailed map> <map made of blocks> [walls]

Writes shared/maps/<map made of blocks>.objects.json. After that the list is edited by hand; running this again starts it afresh.
With `walls` only balconies, awnings and lanterns are placed anew, to follow windows and doors; everything else is kept.
"""
import json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import blocks
from kit import at, move, rgb, rot
WORK, FROM, TO = sys.argv[1:4]; WALLS = 'walls' in sys.argv; ON_WALLS = ('balcony', 'awning', 'lantern'); M = json.load(open(f'{WORK}/{FROM}.json', encoding='utf-8')); SIZE = {n: o['size'] for n, o in json.load(open(HERE + '/../shared/props.json', encoding='utf-8')).items()}
out = []; r2 = lambda v: round(float(v), 3) + 0.
def put(id, x, y, z, turn=0, size=None, c=None):
    """size: how large it should be, before it is turned."""
    o = dict(id=id, p=[r2(x), r2(y), r2(z)]); turn = round(turn) % 360
    if turn: o['turn'] = turn
    s = [r2(a / b) for a, b in zip(size, SIZE[id])] if size else [1, 1, 1]
    if s != [1, 1, 1]: o['s'] = s
    if c is not None: o['c'] = '#%02x%02x%02x' % tuple(round(v * 255) for v in rgb(c))
    out.append(o)
ONE = dict(tarp='tarp', stand='cart', car='car', fountain='fountain', well='well', shelf='shelf', planter='planter', sacks='sacks'); CLAY = (0xc0643c, 0xd98a58, 0x9a4e34, 0xe0b080)
path = f'{HERE}/../shared/maps/{TO}.objects.json'
if WALLS: out += [o for o in json.load(open(path, encoding='utf-8')) if o['id'] not in ON_WALLS]
for b in [] if WALLS else M['boxes']:
    k = b['k']; (x0, y, z0), (x1, y1, z1) = b['min'], b['max']; w, h, d = x1 - x0, y1 - y, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if k in ONE: long = w >= d; put(ONE[k], cx, y, cz, 0 if long else 90, (w, h, d) if long else (d, h, w), b.get('c'))
    elif k in ('crate', 'crates'):
        n = b.get('n', 1); nx, nz = (2, 2) if n == 4 else (2, 1) if n == 2 and w > d * 1.3 else (1, 1); tall = 2 if n == 2 and h > 1.5 else 1; H = h / tall
        for i in range(nx):
            for j in range(nz):
                for t in range(tall): put('crate' if H > 1 else 'crate_low', x0 + (i + .5) * w / nx, y + t * H, z0 + (j + .5) * d / nz, 0, (w / nx, H, d / nz))
    elif k == 'barrels':
        n, m = max(1, round(w / .85)), max(1, round(d / .85))
        for i in range(n):
            for j in range(m): put('barrel', x0 + (i + .5) * w / n, y, z0 + (j + .5) * d / m, 0, (w / n, h, d / m))
    elif k == 'pots':
        for i, (a, q) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))): put('pot', cx + a * w / 4, y, cz + q * d / 4, 0, (w / 2, h * (1, .82, .9, .74)[i], d / 2), CLAY[i])
for o in M['decor']:
    if o['k'] == 'shade' and not WALLS: put('cloth', *o['p'], math.degrees(o['ry']), (o['w'], .05, o['d']), o['c'])
    if o['k'] != 'facade': continue
    for n, m, a, _ in blocks.spots(o):
        def wall(id, x, y, size=None, c=None): q = move(*o['p']) @ rot('y', o['ry']) @ m @ np.array([x, y, 0, 1]); f = rot('y', o['ry']) @ [0, 0, 1, 0]; q = q[:3] - f[:3] * (m[2, 3] - .02); put(id, *q, math.degrees(o['ry']), size, c)
        if n == 'tall': wall('balcony', 0, 0)
        if n == 'awning': wall('awning', 0, 2.53, (a[0], *SIZE['awning'][1:]), a[1])
        if n == 'gate': wall('lantern', 1.27, 1.97)
open(path, 'w', encoding='utf-8', newline='\n').write('[\n' + ',\n'.join('  ' + json.dumps(o) for o in out) + '\n]\n')
from collections import Counter; print(len(out), dict(Counter(o['id'] for o in out)))
