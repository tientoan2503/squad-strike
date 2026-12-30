"""New shapes for the weapons, on trial next to those of guns.py: the same painted style, but a silhouette of its own for each. Run with
  Blender -b --factory-startup -P art/guns_new.py -- [ids...]     writes dev/guns_new/<id>.json and three textures each.
See them with /dev/guns.html?guns=ar,ar2 in the list of guns on /dev/, and in a match with ?try=loi&map=toscana_blocks&gun=ar2
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy, traceback
from gunkit import *
from gunkit import _loft
from guns import BASE, shell, tube


def wire(path, r, q, n=None):
    """A round cable or rod bent along points (x, f, u)."""
    p = [np.array(v, float) for v in path]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    k, line = 6 if q else 3, []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(k):
            t = j / k
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    line = np.array([*line, p[-2]])
    along, side, rings = np.gradient(line, axis=0), None, []
    for at, d in zip(line, along):
        d = d / np.linalg.norm(d)
        s = np.cross(d, (.3, .1, 1)) if side is None else side - d * (side @ d)
        side = s / np.linalg.norm(s)
        up = np.cross(side, d)
        m = n or (14 if q else 6)
        rings.append([tuple(at + r * (side * math.cos(i / m * 2 * math.pi) + up * math.sin(i / m * 2 * math.pi))) for i in range(m)])
    return _loft(rings)


def ar2():
    """Diều Hâu: the magazine sits behind the grip, two long painted rails hold the bare barrel between them, and a steel hoop guards the hand."""
    m = BASE | dict(shell=shell(0x6d7350), alloy=dict(c=0x565c61, r=.46, m=.55, wear=.35, under=0xa8adb2, edge=.6, grain=.06),
                    bare=dict(c=0x868c92, r=.36, m=.85, wear=.2, under=0xc4c8cc, scr=.7), accent=shell(0xe8742c, wear=.3), cell=shell(0xcfd2c6, wear=.05, edge=.2, grain=.02, scr=.1))
    B = .058
    g = Gun('ar2', muzzle=(0, B, -.545), gripL=(0, -.004, -.275), home=(0, 0, .150))
    dark = 'poly'

    # ---- body: a slim alloy housing, a dark spine over it
    body = lambda q: poly((-.215, .024, .006), (-.215, .090, .008), (.080, .094, .006), (.128, .084, .006), (.128, .034, .006), (.070, .026, .008), (-.090, .024, .010), (-.098, -.012, .004), (-.196, -.016, .004), (-.202, .024))
    g.part('body', lambda q: prism(body(q), .0440, rim=.0050), 'alloy', bevel=.0014,
           cut=[lambda q: box(.0305, .10, .0700, 0, -.020, -.150),
                lambda q: prism(poly((-.012, .052, .003), (.062, .052, .003), (.062, .076, .003), (-.012, .076, .003)), .03, .0270)])
    # Bolted side plates: a dark one with three vents over the magazine
    g.part('plate', lambda q: both(lambda s: prism(poly((-.196, .0360, .004), (-.084, .0360, .004), (-.058, .0560, .004), (-.058, .0780, .004), (-.196, .0780, .004)), .0050, s * .0230)), dark, bevel=.0014)
    for i in range(4): g.line([(-.176 + i * .018, .0470), (-.164 + i * .018, .0670)], 'lr', .0056, 'plate')
    g.part('port', lambda q: prism(poly((-.010, .054), (.060, .054), (.060, .074), (-.010, .074)), .003, .0150), 'steel', bevel=.0007)
    g.part('spine', lambda q: prism(poly((-.206, .086), (.108, .088), (.118, .096, .004), (.070, .1060, .006), (-.150, .1040, .010), (-.206, .096, .004)), .0300, rim=.0050), dark, bevel=.0012)
    g.part('fire', lambda q: prism(poly((-.052, .030), (.068, .032), (.060, .014, .006), (-.040, .012, .006)), .0360, rim=.004), dark, bevel=.0012)

    # ---- grip: slim and raked, a smooth palm swell with one worked panel
    hold = lambda q: poly((-.036, .026, .006), (.020, .024, .004), (.012, -.006, .014), (.001, -.046, .020), (-.014, -.092, .006), (-.056, -.084, .008), (-.041, -.034, .030), (-.040, .004, .014))
    g.part('grip', lambda q: prism(hold(q), .0330, rim=.0095, rseg=6 if q else 3), 'rubber', bevel=.0008, uvk=.8, lo_bevel=False)
    g.bump(lambda P, N: -(1 - step(.0010, .0022, abs((P[:, 2] - P[:, 1] * .35) % .0090 - .0045))) * .0007 * (abs(N[:, 0]) > .5) * step(-.078, -.070, P[:, 2]) * (1 - step(-.012, -.006, P[:, 2])), 'grip')
    g.part('trigger', lambda q: prism(strap_line(curve([(.040, .018), (.035, .004), (.037, -.008), (.043, -.015)], 14 if q else 6), .0062), .0090), 'accent', bevel=.0012, uvk=.7)
    # Bent steel rod from the foot of the grip round the hand and up into the lower rail
    g.part('hoop', lambda q: wire([(0, f, u) for f, u in poly((-.050, -.080), (.106, -.082, .030), (.172, .014), turn=12)], .0050, q, 20 if q else 8), 'bare', bevel=0, lo_bevel=False)
    g.part('hoopfoot', lambda q: prism(poly((-.060, -.070, .003), (-.012, -.080, .003), (-.014, -.094, .004), (-.060, -.088, .004)), .0350, rim=.004), dark, bevel=.0010)

    # ---- two painted rails with the barrel bare between them
    top = lambda q: poly((.022, .0930), (.100, .0860), (.424, .0890), (.438, .0980), (.430, .1130), (.110, .1160), (.034, .1100))
    low = lambda q: poly((.108, .0330), (.396, .0300), (.410, .0200), (.392, .0050), (.190, .0030), (.116, .0140))
    g.part('top', lambda q: prism(top(q), .0400, rim=.0050), 'shell', bevel=.0014, cut=[lambda q, i=i: prism(poly((.206 + i * .062, .0965, .002), (.240 + i * .062, .0965, .002), (.236 + i * .062, .1055, .002), (.202 + i * .062, .1055, .002)), .1) for i in range(3)])
    g.part('low', lambda q: prism(low(q), .0420, rim=.0070), 'shell', bevel=.0014)
    g.part('palm', lambda q: prism(poly((.196, .0060), (.372, .0070), (.364, .0000, .003), (.206, -.0010, .003)), .0300, rim=.002), 'rubber', bevel=.0010)
    g.bump(lambda P, N: -(1 - step(.0012, .0024, abs(P[:, 1] % .0120 - .0060))) * .0009, 'palm')
    for i, f in enumerate((.146, .286, .400)):
        g.part(f'yoke{i}', lambda q, f=f, i=i: merge(both(lambda s: prism(poly((f - .009, .0240), (f + .009, .0240), (f + .009, .0980), (f - .009, .0980)), .0050, s * .0165)), lathe([(f - .008, .0150), (f + .008, .0150)], B, 0, 32 if q else 14)), 'alloy', bevel=.0012)
        g.screw(f, .0300, .0036, 'lr', f'yoke{i}')
        g.screw(f, .0880, .0036, 'lr', f'yoke{i}')

    # ---- barrel, the rod under the top rail, and a plain long muzzle
    g.part('barrel', tube([(.110, .0125), (.300, .0125), (.304, .0108), (.470, .0108)], B, lo=18, hi=56), 'bare', bevel=.0007, angle=25)
    g.part('rod', tube([(.112, .0050), (.420, .0050)], .0790, lo=10), 'steel', bevel=0, uvk=.6)
    g.part('rodend', tube([(.408, .0080), (.424, .0080)], .0790, lo=12), dark, bevel=.0008, uvk=.6)
    def slits(q): return merge(*[box(.0600, .0050, .0420, 0, B, .505, rz=a) for a in (.0, math.pi / 2)])
    g.part('muzzle', tube([(.458, .0135), (.464, .0170), (.538, .0170), (.545, .0150)], B, lo=20, hi=64), dark, bevel=.0010, angle=30, cut=[lambda q: lathe([(.478, .0098), (.60, .0098)], B, 0, 40 if q else 14), slits])
    g.part('ring', tube([(.4640, .0182), (.4720, .0182)], B, lo=20, hi=64), 'bare', bevel=.0009, uvk=.7)

    # ---- butt: a painted cap over the end of the body, cut away behind the magazine
    butt = lambda q: poly((-.204, .1000, .006), (-.306, .1000, .008), (-.312, -.0320, .006), (-.274, -.0400, .008), (-.224, -.0020, .016), (-.204, .0100, .006))
    g.part('butt', lambda q: prism(butt(q), .0480, rim=.0090), 'shell', bevel=.0014, cut=[lambda q: prism(poly((-.234, .0300, .005), (-.284, .0300, .005), (-.286, -.0120, .006), (-.272, -.0140, .006), (-.234, .0120, .008)), .1)])
    g.part('pad', lambda q: prism(poly((-.322, -.0340, .005), (-.303, -.0360, .002), (-.297, .0990, .002), (-.316, .1010, .006)), .0420, rim=.0045, rseg=3 if q else 1), 'rubber', bevel=.001)
    for i in range(6): g.line([(-.33, -.012 + i * .019), (-.29, -.012 + i * .019)], 'lr', .0030, 'pad')
    g.part('band', lambda q: prism(poly((-.2180, .0150), (-.2040, .0150), (-.2040, .1035, .003), (-.2180, .1035, .003)), .0510, rim=.004), dark, bevel=.0012)

    # ---- magazine behind the grip
    mag = lambda q: [*curve([(-.119, .040), (-.119, -.020), (-.114, -.070), (-.103, -.118)], 14 if q else 6), *curve([(-.166, -.130), (-.178, -.078), (-.182, -.024), (-.182, .040)], 14 if q else 6)]
    g.part('magbody', lambda q: prism(mag(q), .0285, rim=.0040), dark, group='mag', bevel=.0011)
    g.part('magfoot', lambda q: prism(poly((-.169, -.124), (-.101, -.112), (-.097, -.127, .004), (-.167, -.140, .004)), .0350, rim=.004), 'alloy', group='mag', bevel=.0012)
    def ribs(P, N):
        lean = .13 * np.clip(-.02 - P[:, 2], 0, 1)
        d = np.min([abs(P[:, 1] - lean - c) for c in (-.1660, -.1500, -.1340)], 0)
        return (1 - step(.0020, .0042, d)) * .0014 * (abs(N[:, 0]) > .6) * (1 - step(-.034, -.026, P[:, 2])) * step(-.108, -.098, P[:, 2])
    g.bump(ribs, 'magbody')

    # ---- working parts: a knob that rides on the rod in the open gap
    g.part('slide', tube([(.166, .0090), (.206, .0090)], .0790, lo=14, hi=40), 'steel', group='bolt', bevel=.0010)
    g.part('knob', lambda q: merge(lathe([(-.0300, .0052), (-.0060, .0052)], .0790, 0, 24 if q else 10, axis='x', at=.186), lathe([(-.0480, .0074), (-.0460, .0086), (-.0300, .0086), (-.0285, .0070)], .0790, 0, 32 if q else 14, axis='x', at=.186)), dark, group='bolt', bevel=.0008)
    g.part('switch', lambda q: both(lambda s: merge(lathe([(min(s * .0170, s * .0225), .0070), (max(s * .0170, s * .0225), .0070)], .0230, 0, 28 if q else 12, axis='x', at=-.014), box(.0036, .0060, .0220, s * .0225, .0250, -.004, rx=.15))), 'bare', bevel=.0009, uvk=.8)

    # ---- sight: a thin hoop over a cell on the left that feeds it through a cable
    f, eye = .046, .1480
    g.part('sightfoot', lambda q: prism(poly((f - .034, .1000), (f + .034, .1000), (f + .030, .1160, .004), (f + .012, .1240, .003), (f - .020, .1240, .003), (f - .030, .1140, .004)), .0300, rim=.0035), dark, bevel=.0012)
    at = lambda w, u0, u1, r, q: [(a, b) for a, b in poly((-w, u0, r * .6), (w, u0, r * .6), (w, u1, r), (-w, u1, r), turn=9 if q else 18)]
    g.part('hood', lambda q: bar(at(.0320, .1205, .1775, .0190, q), f - .005, f + .009), 'alloy', cut=[lambda q: bar(at(.0284, .1245, .1739, .0160, q), f - .05, f + .05)], bevel=.0010, angle=40)
    g.part('cell', lambda q: prism(poly((.070, .0610, .003), (.110, .0610, .003), (.110, .0800, .003), (.070, .0800, .003)), .0100, -.0265, rim=.002), 'cell', bevel=.0012)
    g.part('cradle', lambda q: merge(box(.0060, .0250, .0050, -.0270, .0705, .0800), box(.0140, .0230, .0050, -.0255, .0705, .1000), box(.0140, .0230, .0050, -.0255, .0705, .0800)), dark, bevel=.0009, uvk=.8)
    g.part('cable', lambda q: wire([(-.0290, .070, .0820), (-.0300, .060, .0960), (-.0260, .050, .1080), (-.0140, .040, .1130)], .0026, q), dark, bevel=0, uvk=.6, lo_bevel=False)
    g.plain('glass', 0x9fd6e8, lambda q: bar(at(.0284, .1245, .1739, .0160, 0), f + .001, f + .0025), 0)
    g.plain('glow', 0xff3a24, lambda q: lathe([(f - .0004, .0012), (f, .0012)], eye, 0, 12), 0)
    g.plain('glow', 0x7dff9a, lambda q: box(.0010, .0026, .0080, -.0318, .0750, .090), 0)
    g.places['sight'] = (0, eye, -f)

    # ---- marks: quiet, a few
    g.line([(.080, .0200), (.380, .0170)], 'lr', .0016, 'low')
    g.line([(.120, .1080), (.420, .1050)], 'lr', .0014, 'top')
    g.line([(-.226, .0780), (-.296, .0780)], 'lr', .0020, 'butt')
    g.seam(-.070, only='body')
    g.seam(.074, only='body')
    for a, b in ((-.080, .0340), (.092, .0420), (.116, .0420)): g.screw(a, b, .0036, 'lr', 'body')
    for a, b in ((-.292, .0890), (-.284, -.0270)): g.screw(a, b, .0036, 'lr', 'butt')
    g.text('07', -.226, .0460, .0230, 'l', 'white', 'butt')
    g.text('07', -.262, .0460, .0230, 'r', 'white', 'butt')
    g.paint('accent', lambda F, u, x: abs(F - .4180) < .0045, 'top')
    return g, m


ALL = dict(ar2=ar2)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for id in want or ALL:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.world = bpy.data.worlds.new('w')
        bpy.context.scene.world.light_settings.distance = .12
        try: g, m = ALL[id]()
        except Exception:
            print(id, 'FAILED')
            traceback.print_exc()
            continue
        export(g, m, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'dev', 'guns_new'), int(os.environ.get('GUN_SIZE') or 1024))
