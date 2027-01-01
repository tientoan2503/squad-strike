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


def rod(path, r, n):
    """A round rod along points (x, f, u) exactly as they are given."""
    p, rings = np.array(path, float), []
    for i, at in enumerate(p):
        a, b = p[max(i - 1, 0)], p[min(i + 1, len(p) - 1)]
        d = (b - a) / np.linalg.norm(b - a)
        up = np.cross((1., 0, 0), d)
        rings.append([tuple(at + r * (np.array((1., 0, 0)) * math.cos(k / n * 2 * math.pi) + up * math.sin(k / n * 2 * math.pi))) for k in range(n)])
    return _loft(rings)


def bolts(at, x, r=.0040, h=.0024):
    """Hexagonal heads with their washers on both sides. at: (f, u) of each, x: the face they sit on."""
    return lambda q: both(lambda s: merge(*[b for f, u in at for b in (lathe([(s * (x - .001), r * 1.35), (s * (x + .0007), r * 1.35)], u, 0, 28 if q else 10, axis='x', at=f), lathe([(s * x, r), (s * (x + h), r)], u, 0, 6, axis='x', at=f))]))


full = poly


def ar2():
    """LR: the magazine sits behind the grip, two long painted rails hold the bare barrel between them, and a steel hoop guards the hand."""
    m = BASE | dict(shell=shell(0x6d7350), alloy=dict(c=0x565c61, r=.46, m=.55, wear=.35, under=0xa8adb2, edge=.6, grain=.06),
                    bare=dict(c=0x868c92, r=.36, m=.85, wear=.2, under=0xc4c8cc, scr=.7), accent=shell(0xe8742c, wear=.3), cell=shell(0xcfd2c6, wear=.05, edge=.2, grain=.02, scr=.1))
    B = .058
    g = Gun('ar2', muzzle=(0, B, -.545), gripL=(0, -.004, -.275), home=(0, 0, .150))
    g.clean = True
    # Small pieces: in the game their corners are cut straight and their edges are only in the normal map
    def poly(*pts, turn=None): return full(*pts, turn=turn or (95 if TURN[0] > 20 and max([p[2] for p in pts if len(p) > 2], default=0) <= .0042 else None))
    part, whole = g.part, {'body0', 'body1', 'top0', 'top1', 'low', 'spine', 'butt', 'pad', 'band', 'hood', 'barrel', 'sightfoot', 'magfoot', 'nose', 'latch', 'cell', 'collar', 'fire', 'trigger'}
    g.part = lambda name, *k, **o: part(name, *k, **{'lo_bevel': name in whole} | o)
    dark = 'poly'
    pair = lambda pts, w, x, rim=0: lambda q: both(lambda s: prism(poly(*pts), w, s * x, rim=rim))
    well = lambda q: box(.0305, .10, .0700, 0, -.020, -.150)

    # ---- body: a slim alloy housing with a pocket on each side, a collar at both ends and a rib along the bottom
    # Two pieces that meet in the middle of the pockets: a flat side with a hole in it tears when its edges are rounded
    halves = {'body0': ((-.215, .024, .006), (-.215, .090, .008), (.008, .0930), (.008, .0250), (-.090, .024, .010), (-.098, -.012, .004), (-.196, -.016, .004), (-.202, .024)),
              'body1': ((.008, .0930), (.080, .094, .006), (.128, .084, .006), (.128, .034, .006), (.070, .026, .008), (.008, .0250))}
    pocket = ((-.046, .0450, .004), (.054, .0450, .004), (.062, .0530, .004), (.062, .0800, .004), (-.036, .0800, .004), (-.046, .0700, .004))
    for name, pts in halves.items():
        g.part(name, lambda q, pts=pts: prism(full(*pts), .0440, rim=.0050, where=lambda f, u: abs(f - .008) > 1e-4), 'alloy', bevel=.0012, cut=[lambda q: prism(poly(*pocket), .0080, -.0230), lambda q: prism(poly((-.012, .052, .003), (.062, .052, .003), (.062, .076, .003), (-.012, .076, .003)), .03, .0270)] + [well] * (name == 'body0'))
    g.part('inlay', lambda q: prism(poly((-.0430, .0480, .003), (.0525, .0480, .003), (.0590, .0545, .003), (.0590, .0770, .003), (-.0345, .0770, .003), (-.0430, .0685, .003)), .0040, -.0198, rim=.0010), dark, bevel=.0008)
    for k in range(4): g.line([(-.006 + k * .012, .0530), (.004 + k * .012, .0720)], 'l', .0030, 'inlay')
    g.part('release', lambda q: merge(prism(poly((-.0340, .0540, .003), (-.0180, .0540, .003), (-.0180, .0650, .003), (-.0280, .0700, .003), (-.0340, .0660, .003)), .0046, -.0230, rim=.0012)), 'bare', bevel=.0007)
    for k in range(3): g.line([(-.0310 + k * .004, .0565), (-.0310 + k * .004, .0635)], 'l', .0014, 'release')
    g.part('rib', lambda q: prism(poly((-.092, .0250), (.064, .0275), (.072, .0360, .003), (-.088, .0350, .003)), .0480, rim=.0020), 'alloy', bevel=.0010)
    g.part('nose', lambda q: prism(poly((.1160, .0340, .003), (.1330, .0370, .003), (.1330, .0800, .003), (.1160, .0850, .003)), .0490, rim=.0035), dark, bevel=.0011)
    g.part('collar', lambda q: prism(poly((-.2030, -.0240, .003), (-.0900, -.0195, .003), (-.0930, -.0040, .003), (-.2010, -.0080, .003)), .0500, rim=.0035), dark, bevel=.0011, cut=[well])
    g.part('pins', bolts(((-.0700, .0300), (.0500, .0318), (-.1060, .0120), (-.1900, .0110)), .0215, .0036, .0034), 'bare', bevel=.0005, lo_bevel=False, uvk=.7)
    # The working side: a carrier behind the port, a lip under it and a wedge that throws the cases clear
    g.part('port', lambda q: prism(poly((-.010, .054), (.060, .054), (.060, .074), (-.010, .074)), .003, .0150), 'steel', bevel=.0007)
    for a in (.006, .012, .018): g.line([(a, .050), (a, .080)], 'r', .0020, 'port')
    g.part('lip', lambda q: prism(poly((-.0130, .0465, .002), (.0630, .0465, .002), (.0610, .0520, .002), (-.0110, .0520, .002)), .0050, .0225, rim=.0012), dark, bevel=.0008)
    g.part('wedge', lambda q: bar([(.0200, .0500), (.0285, .0530), (.0285, .0750), (.0200, .0780)], -.0300, -.0140, start=[(.0200, .0520), (.0222, .0550), (.0222, .0730), (.0200, .0760)]), dark, bevel=.0010)
    # Bolted side plates over the magazine, with real openings and a grating behind them
    vents = [((-.1830 + k * .0200, .0440, .0022), (-.1750 + k * .0200, .0440, .0022), (-.1630 + k * .0200, .0705, .0022), (-.1710 + k * .0200, .0705, .0022)) for k in range(5)]
    g.part('plate', pair(((-.1980, .0340, .004), (-.0840, .0340, .004), (-.0560, .0560, .004), (-.0560, .0800, .004), (-.1980, .0800, .004)), .0066, .0236, .0016), dark, bevel=.0010, cut=[lambda q, v=v: prism(poly(*v), .1) for v in vents])
    g.part('grate', pair(((-.190, .040), (-.080, .040), (-.066, .052), (-.066, .0740), (-.190, .0740)), .0020, .0222), 'bare', bevel=0, uvk=.8)
    g.bump(lambda P, N: -(step(.25, .5, np.cos(P[:, 1] * 2100) * np.cos(P[:, 2] * 2100))) * .0008 * (abs(N[:, 0]) > .5), 'grate')
    for a, b in ((-.1900, .0375), (-.1900, .0765), (-.0620, .0765), (-.0900, .0385)): g.screw(a, b, .0027, 'lr', 'plate')

    # ---- spine: a cover with a groove down each side, a ribbed ridge and a latch that the shooter sees all the time
    g.part('spine', lambda q: prism(poly((-.206, .086), (.108, .088), (.118, .096, .004), (.070, .1060, .006), (-.150, .1040, .010), (-.206, .096, .004)), .0300, rim=.0050), dark, bevel=.0012,
           cut=[lambda q, s=s, a=a: prism(poly((a, .0905, .002), (a + .066, .0905, .002), (a + .066, .0965, .002), (a, .0965, .002)), .0070, s * .0160) for s in (-1, 1) for a in (-.150, -.070)])
    g.part('ridge', lambda q: prism(poly((-.1560, .1010), (.0040, .1030), (.0020, .1086, .002), (-.1520, .1070, .002)), .0130, rim=.0018), 'alloy', bevel=.0008)
    g.bump(lambda P, N: -(1 - step(.0008, .0016, abs(P[:, 1] % .0080 - .0040))) * .0009 * (N[:, 2] > .4) * (abs(P[:, 1] + .074) < .066), 'ridge')
    g.part('latch', lambda q: merge(prism(poly((-.1860, .0960), (-.1640, .1000), (-.1640, .1090, .002), (-.1720, .1090, .002), (-.1860, .1030, .002)), .0170, rim=.0016)), 'accent', bevel=.0008, uvk=.8)
    for k in range(3): g.line([(-.1700 + k * .0025, -.006), (-.1700 + k * .0025, .006)], 't', .0011, 'latch')

    # ---- trigger housing, magazine catch, grip
    g.part('fire', lambda q: prism(poly((-.052, .030), (.068, .032), (.060, .014, .006), (-.040, .012, .006)), .0360, rim=.004), dark, bevel=.0012)
    g.paint('accent', lambda F, u, x: np.hypot(F - .0080, u - .0245) < .0016, 'fire')
    g.paint('white', lambda F, u, x: np.hypot(F - .0030, u - .0165) < .0013, 'fire')
    g.screw(.0480, .0220, .0030, 'lr', 'fire')
    g.part('catch', lambda q: prism(poly((-.0940, .0270), (-.0740, .0270), (-.0720, .0060, .003), (-.0780, -.0110, .003), (-.0850, -.0100, .002), (-.0860, .0080, .003)), .0160, rim=.0016), 'bare', bevel=.0008, uvk=.8)
    hold = lambda q: poly((-.036, .026, .006), (.020, .024, .004), (.012, -.006, .014), (.001, -.046, .020), (-.014, -.092, .006), (-.056, -.084, .008), (-.041, -.034, .030), (-.040, .004, .014))
    g.part('grip', lambda q: prism(hold(q), .0330, rim=.0095, rseg=6 if q else 3), 'rubber', bevel=.0008, uvk=.8, lo_bevel=False)
    def scales(P, N):
        x, f, u = P.T
        a, b = (f * .94 + u * .34) * 400, (u * .94 - f * .34) * 400
        edge = np.maximum(abs(f - .30 * u + .0110) - .0165, abs(u + .0410) - .0300)
        return ((abs((a + b) % 2 - 1) + abs((a - b) % 2 - 1)) / 2 * .0013 * (1 - step(-.0020, 0, edge)) - (1 - step(.0006, .0014, abs(edge - .0015))) * .0008) * (abs(N[:, 0]) > .5)
    g.bump(scales, 'grip')
    g.part('trigger', lambda q: prism(strap_line(curve([(.040, .018), (.035, .004), (.037, -.008), (.043, -.015)], 14 if q else 6), .0062), .0090), 'accent', bevel=.0012, uvk=.7)
    # Steel rod from the foot of the grip round the hand, held by a clamp under the lower rail
    g.part('hoop', lambda q: rod([(0, f, u) for f, u in poly((-.050, -.080), (.106, -.082, .030), (.172, .014), turn=6 if q else 12)][:None], .0050, 24 if q else 10), 'bare', bevel=0, lo_bevel=False)
    g.part('hoopfoot', lambda q: prism(poly((-.060, -.070, .003), (-.010, -.076, .003), (.006, -.0740, .002), (.006, -.0900, .003), (-.014, -.096, .004), (-.060, -.090, .004)), .0350, rim=.005), dark, bevel=.0010)
    g.screw(-.0360, -.0810, .0032, 'lr', 'hoopfoot')
    g.part('clamp', lambda q: prism(poly((.1420, .0140), (.1860, .0100), (.1800, -.0040, .004), (.1600, -.0100, .004), (.1480, -.0060, .004)), .0190, rim=.0025), dark, bevel=.0009)
    g.part('clampbolt', bolts(((.1640, .0000),), .0090, .0034, .0026), 'bare', bevel=.0005, lo_bevel=False, uvk=.7)

    # ---- two painted rails with the barrel bare between them
    tops = {'top0': ((.022, .0930), (.100, .0860), (.194, .0869), (.194, .1152), (.110, .1160), (.034, .1100)), 'top1': ((.194, .0869), (.424, .0890), (.432, .0940), (.428, .1130), (.194, .1152))}
    low = lambda q: poly((.108, .0330), (.396, .0300), (.410, .0200), (.392, .0050), (.190, .0030), (.116, .0140))
    hole = lambda q, i, d=0: poly((.206 + i * .062 - d, .0965 - d, .002 + d), (.240 + i * .062 + d, .0965 - d, .002 + d), (.236 + i * .062 + d, .1055 + d, .002 + d), (.202 + i * .062 - d, .1055 + d, .002 + d))
    for name, pts in tops.items():
        g.part(name, lambda q, pts=pts: prism(full(*pts), .0400, rim=.0050, where=lambda f, u: abs(f - .194) > 1e-4), 'shell', bevel=.0012, cut=[lambda q, i=i: prism(hole(q, i), .1) for i in range(3)] if name == 'top1' else [lambda q, s=s: prism(poly((.1080, .0950, .003), (.1860, .0955, .003), (.1800, .1055, .003), (.1080, .1060, .003)), .0060, s * .0210) for s in (-1, 1)])
    g.part('cap', lambda q: prism(poly((.4230, .0880, .002), (.4330, .0880, .003), (.4460, .0985, .003), (.4420, .1120, .004), (.4230, .1150, .002)), .0424, rim=.0045), dark, bevel=.0010)
    at = lambda f: .1160 - (f - .110) * .0094
    def teeth(q):
        out = [(.1300, at(.1300) - .002)]
        for k in range(20):
            a = .1300 + k * .0134
            out += [(a, at(a) + .0006), (a + .0022, at(a) + .0034), (a + .0090, at(a) + .0034), (a + .0112, at(a) + .0006)]
        return [*out, (.3980, at(.3980) - .002)]
    g.part('tread', lambda q: prism(teeth(q), .0160), dark, bevel=.0007, lo_bevel=False, uvk=.9)
    for a in (.1180, .1740): g.screw(a, .1005, .0030, 'lr', 'top')
    g.line([(.1980, .1100), (.4050, .1083)], 'lr', .0012, 'top')
    side = ((.2120, .0085, .003), (.3660, .0085, .003), (.3800, .0230, .003), (.2240, .0245, .003))
    g.part('low', lambda q: prism(low(q), .0420, rim=.0060), 'shell', bevel=.0012, cut=[lambda q, s=s: prism(poly(*side), .0070, s * .0210) for s in (-1, 1)])
    g.part('pads', pair(((.2145, .0102, .002), (.3650, .0102, .002), (.3765, .0216, .002), (.2255, .0230, .002)), .0040, .0190, .0010), 'rubber', bevel=.0007)
    g.bump(lambda P, N: -(1 - step(.0010, .0022, abs((P[:, 1] + P[:, 2] * .8) % .0100 - .0050))) * .0010 * (abs(N[:, 0]) > .5), 'pads')
    g.part('palm', lambda q: prism(poly((.196, .0060), (.372, .0070), (.364, .0000, .003), (.206, -.0010, .003)), .0300, rim=.002), 'rubber', bevel=.0010)
    g.bump(lambda P, N: -(1 - step(.0012, .0024, abs(P[:, 1] % .0120 - .0060))) * .0009, 'palm')
    g.line([(.1300, .0190), (.2080, .0160)], 'lr', .0013, 'low')
    g.screw(.1950, .0100, .0028, 'lr', 'low')
    # Yokes: waisted plates outside both rails, bolted through, with a split ring round the barrel. The first one stays low, out of the way of the knob.
    for i, f in enumerate((.1480, .2860, .4000)):
        u1 = .0700 if not i else .0990
        arm = ((f - .0095, .0230, .002), (f + .0095, .0230, .002), (f + .0095, .0350, .003), (f + .0055, .0430, .004), *(((f + .0055, .0800, .004), (f + .0095, .0880, .003), (f + .0095, u1, .002), (f - .0095, u1, .002), (f - .0095, .0880, .003), (f - .0055, .0800, .004)) if i else ((f + .0055, u1, .003), (f - .0055, u1, .003))), (f - .0055, .0430, .004), (f - .0095, .0350, .003))
        g.part(f'yoke{i}', pair(arm, .0046, .0200, .0012), 'alloy', bevel=.0008)
        g.part(f'grasp{i}', lambda q, f=f: merge(lathe([(f - .0070, .0158), (f - .0060, .0170), (f + .0060, .0170), (f + .0070, .0158)], B, 0, 36 if q else 16), box(.0400, .0090, .0090, 0, B, f)), dark, bevel=.0007)
        g.part(f'nuts{i}', bolts(((f, .0290), (f, .0935)) if i else ((f, .0290), (f, B)), .0222, .0038, .0024), 'bare', bevel=.0005, lo_bevel=False, uvk=.7)

    # ---- barrel, the block that feeds the rod, the rod with its spring, and a brake with open ports
    g.part('barrel', tube([(.110, .0125), (.300, .0125), (.304, .0108), (.470, .0108)], B, lo=18, hi=56), 'bare', bevel=.0007, angle=25)
    for a in (.1700, .1760, .1820, .3460, .3520, .3580): g.seam(a, .0022, 'barrel')
    g.part('block', lambda q: prism(poly((.3060, .0440, .004), (.3320, .0440, .004), (.3320, .0780, .003), (.3250, .0870, .003), (.3060, .0870, .003)), .0250, rim=.0040), 'alloy', bevel=.0009)
    g.screw(.3190, .0500, .0028, 'lr', 'block')
    g.line([(.3060, .0690), (.3320, .0690)], 'lr', .0012, 'block')
    g.part('rod', tube([(.112, .0046), (.420, .0046)], .0790, lo=10), 'steel', bevel=0, uvk=.6)
    g.part('spring', tube([(.2120, .0076), (.3060, .0076)], .0790, lo=12, hi=32), 'steel', bevel=0, uvk=1.1)
    g.bump(lambda P, N: (np.sin(P[:, 1] * 2 * math.pi / .0062 + np.arctan2(P[:, 0], P[:, 2] - .0790)) - 1) * .0011, 'spring')
    g.part('rodend', tube([(.408, .0080), (.424, .0080)], .0790, lo=12), dark, bevel=.0008, uvk=.6)
    bore = lambda q: lathe([(.474, .0098), (.60, .0098)], B, 0, 40 if q else 14)
    g.part('muzzle', tube([(.456, .0135), (.462, .0172), (.5360, .0172), (.5450, .0150)], B, lo=20, hi=64), dark, bevel=.0009, angle=30, cut=[bore] + [lambda q, a=a: prism(poly((a, B - .0078, .002), (a + .0100, B - .0078, .002), (a + .0160, B + .0078, .002), (a + .0060, B + .0078, .002)), .1) for a in (.4800, .4980, .5160)])
    g.part('ring', tube([(.4620, .0184), (.4630, .0190), (.4710, .0190), (.4720, .0184)], B, lo=20, hi=64), 'bare', bevel=.0005, uvk=.7)
    g.bump(lambda P, N: -(1 - step(.10, .30, abs(np.sin(np.arctan2(P[:, 0], P[:, 2] - B) * 12)))) * .0006, 'ring')

    # ---- butt: a painted frame, a soft rest for the cheek, a button that lets the length out
    butt = lambda q: poly((-.204, .1000, .006), (-.306, .1000, .008), (-.312, -.0320, .006), (-.274, -.0400, .008), (-.224, -.0020, .016), (-.204, .0100, .006))
    g.part('butt', lambda q: prism(butt(q), .0480, rim=.0080), 'shell', bevel=.0012, cut=[lambda q: prism(poly((-.234, .0300, .005), (-.284, .0300, .005), (-.286, -.0120, .006), (-.272, -.0140, .006), (-.234, .0120, .008)), .1)] + [lambda q, s=s: prism(poly((-.2260, .0770, .003), (-.2960, .0770, .003), (-.2960, .0860, .003), (-.2260, .0860, .003)), .0070, s * .0240) for s in (-1, 1)])
    g.part('track', pair(((-.2285, .0790, .001), (-.2935, .0790, .001), (-.2935, .0840, .001), (-.2285, .0840, .001)), .0030, .0212), 'bare', bevel=.0005, uvk=.8)
    for k in range(6): g.line([(-.2400 - k * .0090, .078), (-.2400 - k * .0090, .085)], 'lr', .0026, 'track')
    g.part('cheek', lambda q: prism(poly((-.2960, .0950), (-.2240, .0950), (-.2260, .1060, .005), (-.2920, .1060, .006)), .0370, rim=.0055, rseg=3 if q else 2), 'rubber', bevel=.0008)
    for a in (-.2800, -.2600, -.2400): g.line([(a, -.02), (a, .02)], 't', .0016, 'cheek')
    g.part('button', lambda q: both(lambda s: merge(lathe([(s * .0225, .0078), (s * .0250, .0078)], .0200, 0, 32 if q else 14, axis='x', at=-.2980), lathe([(s * .0225, .0052), (s * .0268, .0052)], .0200, 0, 28 if q else 12, axis='x', at=-.2980))), 'bare', bevel=.0006, uvk=.7)
    g.part('pad', lambda q: prism(poly((-.322, -.0340, .005), (-.303, -.0360, .002), (-.297, .0990, .002), (-.316, .1010, .006)), .0420, rim=.0045, rseg=3 if q else 1), 'rubber', bevel=.001)
    for i in range(11): g.line([(-.33, -.0200 + i * .0108), (-.3070, -.0200 + i * .0108)], 'lr', .0020, 'pad')
    g.part('band', lambda q: prism(poly((-.2200, .0120, .002), (-.2030, .0120, .002), (-.2030, .1040, .003), (-.2200, .1040, .003)), .0520, rim=.004), dark, bevel=.0011)
    for u in (.0240, .0900): g.screw(-.2115, u, .0030, 'lr', 'band')

    # ---- magazine behind the grip: pressed ribs, three openings that show the rounds, a tab to pull it by
    mag = lambda q: [*curve([(-.119, .040), (-.119, -.020), (-.114, -.070), (-.103, -.118)], 14 if q else 6), *curve([(-.166, -.130), (-.178, -.078), (-.182, -.024), (-.182, .040)], 14 if q else 6)]
    lean = lambda u: .13 * np.clip(-.02 - u, 0, 1)
    def gap(u):
        f = -.1500 + lean(u)
        return poly((f - .0095, u - .0050, .0024), (f + .0090, u - .0020, .0024), (f + .0095, u + .0050, .0024), (f - .0090, u + .0020, .0024))
    g.part('magbody', lambda q: prism(mag(q), .0285, rim=.0040), dark, group='mag', bevel=.0009, cut=[lambda q, s=s, u=u: prism(gap(u), .0070, s * .0143) for s in (-1, 1) for u in (-.0480, -.0660, -.0840)])
    g.part('rounds', lambda q: merge(*[prism(gap(u), .0250) for u in (-.0480, -.0660, -.0840)]), 'brass', group='mag', bevel=.0006, uvk=.6)
    def ribs(P, N):
        d = np.min([abs(P[:, 1] - lean(P[:, 2]) - c) for c in (-.1690, -.1310)], 0)
        return (1 - step(.0018, .0036, d)) * .0014 * (abs(N[:, 0]) > .6) * (1 - step(-.034, -.026, P[:, 2])) * step(-.110, -.102, P[:, 2])
    g.bump(ribs, 'magbody')
    for u in (-.1000, -.1060): g.line([(-.1620, u - .0030), (-.1160, u + .0060)], 'lr', .0016, 'magbody')
    g.part('magfoot', lambda q: prism(poly((-.169, -.124), (-.101, -.112), (-.097, -.127, .004), (-.167, -.140, .004)), .0350, rim=.004), 'alloy', group='mag', bevel=.0010)
    g.screw(-.1330, -.1260, .0030, 'lr', 'magfoot')
    g.part('tab', lambda q: prism(poly((-.1520, -.1340), (-.1160, -.1270), (-.1180, -.1390, .004), (-.1490, -.1450, .004)), .0120, rim=.0015), 'accent', group='mag', bevel=.0008, uvk=.7)

    # ---- working parts: a knob that rides on the rod in the open gap
    g.part('slide', tube([(.1660, .0092), (.2060, .0092)], .0790, lo=14, hi=40), 'steel', group='bolt', bevel=.0010)
    for a in (.1710, .2010): g.seam(a, .0016, 'slide')
    g.part('knob', lambda q: merge(lathe([(-.0300, .0052), (-.0060, .0052)], .0790, 0, 24 if q else 10, axis='x', at=.186), lathe([(-.0480, .0072), (-.0465, .0086), (-.0300, .0086), (-.0285, .0070)], .0790, 0, 32 if q else 14, axis='x', at=.186)), dark, group='bolt', bevel=.0008)
    g.bump(lambda P, N: -(1 - step(.0005, .0011, abs(P[:, 0] % .0036 - .0018))) * .0006 * (P[:, 0] < -.0300) * (abs(N[:, 0]) < .5), 'knob')
    g.part('switch', lambda q: both(lambda s: merge(lathe([(s * .0170, .0070), (s * .0212, .0070), (s * .0225, .0056)], .0230, 0, 28 if q else 12, axis='x', at=-.014), box(.0036, .0056, .0220, s * .0225, .0250, -.004, rx=.15))), 'bare', bevel=.0008, uvk=.8)

    # ---- sight: a hoop on a clamp, a wheel for its brightness, a cell on the left that feeds it through a cable
    f, eye = .046, .1480
    g.part('sightfoot', lambda q: prism(poly((f - .034, .1000), (f + .034, .1000), (f + .030, .1160, .004), (f + .012, .1240, .003), (f - .020, .1240, .003), (f - .030, .1140, .004)), .0300, rim=.0035), dark, bevel=.0010)
    g.part('jaw', pair(((f - .026, .0985, .002), (f + .024, .0985, .002), (f + .018, .1120, .003), (f - .020, .1120, .003)), .0050, .0165, .0012), 'alloy', bevel=.0008)
    g.part('jawbolt', bolts(((f - .014, .1050), (f + .012, .1050)), .0188, .0034, .0024), 'bare', bevel=.0005, lo_bevel=False, uvk=.7)
    g.part('step', lambda q: prism(poly((f - .0290, .1125), (f - .0120, .1125), (f - .0120, .1262, .002), (f - .0180, .1262, .002), (f - .0290, .1180, .002)), .0200, rim=.0016), 'alloy', bevel=.0008)
    for k in range(3): g.line([(f - .0265 + k * .0032, -.007), (f - .0265 + k * .0032, .007)], 't', .0011, 'step')
    frame = lambda w, u0, u1, r, q: [(a, b) for a, b in poly((-w, u0, r * .6), (w, u0, r * .6), (w, u1, r), (-w, u1, r), turn=9 if q else 18)]
    g.part('hood', lambda q: bar(frame(.0322, .1203, .1777, .0192, q), f - .0060, f + .0090), 'alloy', cut=[lambda q: bar(frame(.0284, .1245, .1739, .0160, q), f - .05, f + .05)], bevel=.0009, angle=40)
    g.part('bezel', lambda q: bar(frame(.0334, .1191, .1789, .0202, q), f + .0015, f + .0062), dark, cut=[lambda q: bar(frame(.0300, .1228, .1756, .0174, q), f - .05, f + .05)], bevel=.0006, angle=40, uvk=.8)
    g.part('wheel', lambda q: lathe([(.0320, .0078), (.0385, .0078), (.0395, .0066)], .1400, 0, 36 if q else 16, axis='x', at=f + .0015), dark, bevel=.0005, uvk=.8)
    g.bump(lambda P, N: -(1 - step(.15, .40, abs(np.sin(np.arctan2(P[:, 1] - f - .0015, P[:, 2] - .1400) * 11)))) * .0008 * (abs(N[:, 0]) < .5), 'wheel')
    g.part('cell', lambda q: prism(poly((.070, .0610, .003), (.110, .0610, .003), (.110, .0800, .003), (.070, .0800, .003)), .0100, -.0265, rim=.002), 'cell', bevel=.0010)
    g.line([(.0705, .0705), (.0780, .0705)], 'l', .0010, 'cell')
    g.line([(.1020, .0705), (.1095, .0705)], 'l', .0010, 'cell')
    g.part('cradle', lambda q: merge(box(.0060, .0250, .0050, -.0293, .0705, .0800), box(.0060, .0250, .0050, -.0293, .0705, .1000), box(.0100, .0050, .0330, -.0250, .0590, .0900)), dark, bevel=.0008, uvk=.8)
    g.part('plug', lambda q: merge(box(.0080, .0100, .0080, -.0280, .0790, .0690), box(.0080, .0070, .0110, -.0150, .1130, .0400)), dark, bevel=.0010, uvk=.7)
    g.part('cable', lambda q: wire([(-.0290, .068, .0820), (-.0300, .060, .0960), (-.0260, .050, .1080), (-.0150, .042, .1130)], .0026, q), dark, bevel=0, uvk=.6, lo_bevel=False)
    g.plain('glass', 0x9fd6e8, lambda q: bar(frame(.0284, .1245, .1739, .0160, 0), f + .001, f + .0025), 0)
    g.plain('glow', 0xff3a24, lambda q: lathe([(f - .0004, .0012), (f, .0012)], eye, 0, 12), 0)
    g.plain('glow', 0x7dff9a, lambda q: box(.0010, .0026, .0080, -.0318, .0750, .090), 0)
    g.places['sight'] = (0, eye, -f)

    # ---- marks: quiet, a few
    for a, b in ((-.292, .0920), (-.2780, -.0300)): g.screw(a, b, .0034, 'lr', 'butt')
    g.text('07', -.226, .0440, .0230, 'l', 'white', 'butt')
    g.text('07', -.262, .0440, .0230, 'r', 'white', 'butt')
    g.paint('accent', lambda F, u, x: abs(F - .4140) < .0045, 'top')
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
