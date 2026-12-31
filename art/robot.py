"""The robot with a pilot in it, on trial: what the pilot sees. Run with
  Blender -b --factory-startup -P art/robot.py -- [ids...]     writes dev/guns_new/<id>.json and three textures each.
See it on /dev/robot.html.

Drawn like the weapons (gunkit.py): x to the right, f forward, u up, in metres.
  robo_pit  the open cockpit, from the eye of the pilot at 0, 0, 0. The two levers move on their own (groups mag and bolt).
  robo_wrench  what the pilot fights with after jumping out.
The arms, and the robot from outside, are art/mech.py.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy, traceback
from gunkit import *
from gunkit import _loft
from guns import BASE, shell
from guns_new import wire

PAINT = BASE | dict(white=shell(0xf0eee6, r=.34, wear=.10, under=0x8b9095, edge=.3), blue=shell(0x1747d8, r=.30, wear=.08, under=0x7fa0ff, um=0, edge=.35), red=shell(0xdc2a1c, r=.30, wear=.08, under=0xff9a80, um=0, edge=.35), navy=shell(0x182a6e, wear=.04, under=0x4a5a8c, um=0, edge=.3), hose=dict(c=0x23262c, r=.7, m=0, wear=0, edge=0, grain=.05),
                    gold=dict(c=0xe2a536, r=.28, m=.85, wear=.05, under=0xf6d98c, edge=.35), alloy=dict(c=0x6a7079, r=.42, m=.6, wear=.35, under=0xb4babf, edge=.6), leather=dict(c=0x6b2a1e, r=.6, m=0, wear=0, edge=.15, grain=.10, tex=.0001),
                    suit=dict(c=0xf08020, r=.62, m=0, wear=0, edge=.2, grain=.08), skin=dict(c=0xe8a882, r=.55, m=0, wear=0, edge=0, grain=.02, scr=0))


# The paint of the robot, inside and out
COLORS = PAINT | dict(
    blue=PAINT['blue'] | dict(c=0x1c55d6, wear=.22, under=0x9aa6b8, um=.6), red=PAINT['red'] | dict(wear=.22, under=0xb8aaa4, um=.6), white=PAINT['white'] | dict(c=0xf2efe6, wear=.22),
    navy=PAINT['navy'] | dict(wear=.15), gold=PAINT['gold'] | dict(wear=.12),
    bare=dict(c=0x9aa1a8, r=.38, m=.75, wear=.2, under=0xc8ced2, edge=.5), dim=dict(c=0x4c525b, r=.45, m=.6, wear=.3, under=0xa0a6ac, edge=.6), joint=dict(c=0x24272d, r=.6, m=.2, wear=.12, under=0x7c828a, edge=.5, grain=.08),
    visor=dict(c=0x0b2436, r=.12, m=.2, wear=0, edge=.1, scr=.1, grain=0))


def rail(path, w, t, turn=(0, 0, 0), c=.3):
    """A chamfered beam along points (x, f, u). w: across, seen by the pilot; t: from front to back; turn: a middle the inner side faces."""
    p = np.array(path, float)
    rings = []
    for i, at in enumerate(p):
        d = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        n = np.array(turn, float) + (0, at[1], 0) - at
        n -= d * (n @ d)
        n /= np.linalg.norm(n)
        b = np.cross(d, n)
        k = w[i] if hasattr(w, '__len__') else w
        rings.append([tuple(at + n * a + b * s) for s, a in octa(t, -k / 2, k / 2, c)])
    return _loft(rings)


def smooth(points, n):
    """Points along a curve through the given ones."""
    p = [np.array(v, float) for v in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(n):
            t = j / n
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [*out, p[-2]]


LEVER = .290  # how far the levers stand from the middle: clear of the gauges at .212, which the pilot reads past them

def pit():
    """Inside the canopy of the robot of art/mech.py: its two blue posts, the gold bar round them, and under the glass a console of bare metal."""
    g = Gun('robo_pit', muzzle=(0, 0, -.6), gripL=(0, 0, -.5), home=(-LEVER, -.315, -.430), sight=(LEVER, -.315, -.430))
    g.coarse, g.gap = 3, .0040
    side = lambda s, pts: [(s * x, f, u) for x, f, u in pts]
    tilt = lambda pts, f0=.500, u0=-.285, a=-.45: [(f0 + f * math.cos(a) - u * math.sin(a), u0 + f * math.sin(a) + u * math.cos(a)) for f, u in pts]
    face = lambda s, x, u: (s * x, .500 + u * math.sin(.45), -.285 + u * math.cos(.45))  # a point on the face of the console

    # ---- the frame of the canopy: straight pieces that meet at hard corners, as outside
    post = [(.500, .690, -.262), (.590, .650, .020), (.500, .540, .330), (.385, .240, .520)]
    for s in (-1, 1):
        g.part(f'post{s}', lambda q, s=s: rail(side(s, post), [.046, .040, .036, .036], .060, (0, 0, 0), .32), 'blue', bevel=.004, angle=30)
        g.part(f'seal{s}', lambda q, s=s: rail(side(s, [(x - .017, f - .004, u) for x, f, u in post]), .020, .036, (0, 0, 0), .25), 'joint', bevel=.002, angle=30)
        g.part(f'belt{s}', lambda q, s=s: rail(side(s, [(.590, .650, .020), (.700, .420, .012), (.735, .120, .005)]), .036, .050, (0, 0, 0), .32), 'blue', bevel=.004, angle=30)
        # Knots where the pieces meet: a clamp with two bolts
        g.part(f'knot{s}', lambda q, s=s: box(.074, .082, .078, s * .592, .020, .650, ry=s * .30, rz=-s * .05), 'dim', bevel=.008)
        g.part(f'cap{s}', lambda q, s=s: box(.052, .056, .088, s * .590, .020, .647, ry=s * .30, rz=-s * .05), 'bare', bevel=.006)
        g.part(f'bolts{s}', lambda q, s=s: merge(*[_shift(lathe([(-.010, .0085), (.006, .0085), (.010, .0060)], 0, 0, 6), s * .578, .596, .020 + d) for d in (-.030, .030)]), 'gold', bevel=.0010)
        g.part(f'knee{s}', lambda q, s=s: box(.064, .050, .070, s * .500, .330, .540, rx=-.5, rz=-s * .5), 'dim', bevel=.007)
        # The gold bar that guards the glass, outside, on two stand-offs
        hoop = [(.470, .800, -.300), (.640, .745, -.130), (.700, .700, .060), (.640, .600, .330), (.520, .400, .520)]
        g.part(f'hoop{s}', lambda q, s=s: wire(side(s, smooth(hoop, 4)), .0170, q), 'gold', bevel=0, lo_bevel=False)
        for i, (a, b) in enumerate((((.575, .665, -.060), (.668, .722, -.050)), ((.565, .625, .120), (.695, .685, .120)))):
            g.part(f'stay{s}{i}', lambda q, s=s, a=a, b=b: wire(side(s, [a, b]), .0095, q), 'bare', bevel=0, lo_bevel=False)
        # A cable along the post, held by clips
        cable = [(.462, .560, -.300), (.505, .640, -.200), (.552, .620, -.060), (.556, .612, .070), (.522, .575, .200), (.462, .520, .318), (.380, .330, .470)]
        g.part(f'hose{s}', lambda q, s=s: wire(side(s, smooth(cable, 3)), .0085, q), 'hose', bevel=0, lo_bevel=False)
        g.part(f'clips{s}', lambda q, s=s: merge(*[box(.030, .010, .030, s * x, u, f + .004, rz=-s * z) for x, f, u, z in ((.532, .634, -.130, .2), (.545, .597, .130, -.3))]), 'bare', bevel=.0015)
        # A handle to climb out by
        g.part(f'handle{s}', lambda q, s=s: wire(side(s, [(.560, .600, -.235), (.545, .545, -.222), (.560, .470, -.216), (.590, .400, -.220), (.612, .385, -.250)]), .0095, q), 'bare', bevel=0, lo_bevel=False)
    g.part('cross', lambda q: rail([(-.500, .540, .336), (-.170, .580, .362), (.170, .580, .362), (.500, .540, .336)], .036, .056, (0, 0, 0), .32), 'blue', bevel=.004, angle=30)
    g.part('sill', lambda q: rail([(-.510, .690, -.262), (-.200, .735, -.262), (.200, .735, -.262), (.510, .690, -.262)], .044, .060, (0, 0, 0), .32), 'blue', bevel=.004, angle=30)
    g.part('front', lambda q: wire([(-.470, .800, -.300), (-.200, .840, -.300), (.200, .840, -.300), (.470, .800, -.300)], .0170, q), 'gold', bevel=0, lo_bevel=False)

    # ---- the console: a glare shield over a face that looks up at the pilot, and a wing on either side that turns towards the pilot
    g.part('shield', lambda q: bar([(-.395, -.262), (.395, -.262), (.372, -.232), (.215, -.219), (-.215, -.219), (-.372, -.232)], .535, .700, end=[(-.440, -.285), (.440, -.285), (.420, -.262), (.250, -.252), (-.250, -.252), (-.420, -.262)]), 'dim', bevel=.004)
    g.part('ridge', lambda q: prism(poly((.528, -.226), (.690, -.262), (.690, -.246, .004), (.560, -.208, .010), (.528, -.208, .004)), .250, rim=.010), 'blue', bevel=.003)
    g.part('desk', lambda q: prism(poly((.30, -.47), (.64, -.47), (.64, -.262), (.548, -.236, .004), (.538, -.232, .004), (.478, -.352, .012), (.30, -.392, .01)), .780, rim=.008), 'joint', bevel=.003)
    for s in (-1, 1):
        g.part(f'wing{s}', lambda q, s=s: _loft([[(s * x, f, u) for x, f, u in r] for r in (
            ((.392, .300, -.392), (.392, .478, -.352), (.392, .540, -.236), (.392, .650, -.250), (.392, .650, -.470), (.392, .300, -.470)),
            ((.560, .180, -.372), (.548, .350, -.330), (.520, .520, -.236), (.540, .640, -.250), (.560, .640, -.470), (.560, .180, -.470)))]), 'dim', bevel=.004)
        g.part(f'rail{s}', lambda q, s=s: rail(side(s, [(.505, .640, -.246), (.545, .500, -.232), (.590, .340, -.300), (.610, .100, -.330)]), .060, .060, (0, 0, -.2), .32), 'blue', bevel=.004, angle=30)
        # The plate round the lever and its gauge
        g.part(f'plate{s}', lambda q, s=s: prism(poly(*tilt([(-.006, -.072), (.020, -.072), (.020, .066), (-.006, .066)])), .132, s * .212, rim=.006), 'dim', bevel=.002)
        g.part(f'dial{s}', lambda q, x=s * .212: _aim(lathe([(-.020, .049), (-.015, .054), (.030, .054)], 0, 0, 48 if q else 24), x, .500, -.283, .45), 'bare', bevel=.002, cut=[lambda q, x=s * .212: _aim(lathe([(-.06, .045), (-.008, .045)], 0, 0, 48 if q else 24), x, .500, -.283, .45)])
        # Switches in two rows under a guard, and a grille
        g.part(f'panel{s}', lambda q, s=s: prism(poly(*tilt([(-.004, -.060), (.016, -.060), (.016, .058), (-.004, .058)])), .088, s * .336, rim=.004), 'joint', bevel=.002)
        for i in range(3):
            x = .309 + i * .027
            g.part(f'nut{s}{i}', lambda q, x=x, s=s: _aim(lathe([(-.010, .0080), (.004, .0080)], 0, 0, 6), *face(s, x, .030), .45), 'bare', bevel=.0010)
            g.part(f'flip{s}{i}', lambda q, x=x, s=s, i=i: _aim(lathe([(-.030, .0030), (-.028, .0042), (-.004, .0026)], 0, 0, 16 if q else 8), *face(s, x, .030 + (.004 if i % 2 else -.004)), .45 + (.35 if i % 2 else -.35)), 'bare', bevel=.0006)
            g.part(f'key{s}{i}', lambda q, x=x, s=s: _aim(box(.0190, .0150, .016), *face(s, x, -.008), .45), ('red', 'gold', 'white')[i], bevel=.0016)
        g.part(f'grille{s}', lambda q, s=s: merge(*[_aim(box(.074, .0034, .012), *face(s, .336, -.030 - i * .0085), .45) for i in range(3)]), 'bare', bevel=.0008)
        g.part(f'guard{s}', lambda q, s=s: wire([(s * .296, face(1, 0, .030)[1] - .004, face(1, 0, .030)[2]), (s * .298, .478, -.244), (s * .374, .478, -.244), (s * .376, face(1, 0, .030)[1] - .004, face(1, 0, .030)[2])], .0030, q), 'gold', bevel=0, lo_bevel=False)
        # Cables from the console into the wall
        for i in range(3):
            g.part(f'cord{s}{i}', lambda q, s=s, i=i: wire(smooth(side(s, [(.400 + i * .020, .455 - i * .02, -.330), (.440 + i * .016, .405 - i * .03, -.300 + i * .004), (.505 + i * .008, .370 - i * .04, -.305), (.575, .330 - i * .05, -.335)]), 3), .0075, q), ('hose', 'red' if s > 0 else 'blue', 'hose')[i], bevel=0, lo_bevel=False)
    g.part('bezel', lambda q: prism(poly(*tilt([(-.016, -.058), (.03, -.058), (.03, .058), (-.016, .058)])), .270, rim=.007), 'dim', bevel=.003, cut=[lambda q: prism(poly(*tilt([(-.05, -.044), (-.012, -.044), (-.012, .044), (-.05, .044)])), .240)])
    for s in (-1, 1):
        g.part(f'grip_{s}', lambda q, s=s: prism(poly(*tilt([(-.026, -.040), (.00, -.054), (.00, .054), (-.026, .040)])), .010, s * .134, rim=.002), 'gold', bevel=.0012)
    # Rings of light: under the shield, and round the gauges
    g.plain('glow', 0x35d4ff, lambda q: _aim(box(.200, .0028, .004), *face(1, 0, .0665)[:1], .500 + .0665 * math.sin(.45) - .006, -.285 + .0665 * math.cos(.45), .45), 0)
    for s in (-1, 1):
        g.plain('glow', 0x35d4ff if s < 0 else 0xffa526, lambda q, s=s: _aim(wire([(.0508 * math.sin(a), -.0175, .0508 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 41)], .0011, 0, 5), s * .212, .500, -.283, .45), 0)
        g.plain('glow', 0x35d4ff, lambda q, s=s: rail(side(s, [(.588, .606, -.012), (.588, .606, .052)]), .008, .006, (0, 0, 0)), 0)

    # ---- levers, each on its own ball: a stem, a hand grip with grooves for the fingers, a head with a button and a guard for the hand
    def lever(group, s):
        x0, paint = s * LEVER, 'red' if s > 0 else 'blue'
        g.part(f'boot{s}', lambda q: _shift(lathe([(-.378, .052), (-.366, .056), (-.360, .046), (-.352, .049), (-.345, .038), (-.338, .041), (-.331, .029), (-.322, .031), (-.312, .016)], 0, 0, 32 if q else 16, axis='u'), x0, .430, 0), 'rubber', bevel=0, lo_bevel=False)
        g.part(f'stick{s}', lambda q: wire([(x0, .430, -.330), (x0, .426, -.285), (x0 - s * .004, .416, -.245)], .0085, q), 'bare', group=group, bevel=0, lo_bevel=False)
        def tube(rows, q): return _loft([[(x0 - s * .006 + r * math.cos(a) * .84, .413 - (u + .25) * .28 + r * math.sin(a) * 1.18, u) for a in np.linspace(0, 2 * math.pi, 28 if q else 16, endpoint=False)] for u, r in rows])
        g.part(f'grip{s}', lambda q: tube(((-.256, .0150), (-.252, .0185), (-.243, .0165), (-.234, .0185), (-.225, .0165), (-.216, .0185), (-.207, .0165), (-.198, .0185), (-.190, .0170)), q), 'joint', group=group, bevel=0, lo_bevel=False, angle=60)
        g.part(f'head{s}', lambda q: _loft([[(x0 - s * .006 + x, .413 - (u + .25) * .28 + y, u) for x, y in octa(w, -l * .6, l * .4, .4)] for u, w, l in ((-.192, .030, .036), (-.184, .040, .050), (-.160, .042, .054), (-.150, .032, .044))]), paint, group=group, bevel=.0025, angle=30)
        g.part(f'collar{s}', lambda q: _shift(lathe([(-.266, .0165), (-.262, .0215), (-.255, .0215), (-.252, .0180)], 0, 0, 24 if q else 12, axis='u'), x0 - s * .005, .414, 0), 'gold', group=group, bevel=.0010)
        g.part(f'hand{s}', lambda q: prism(poly((.376, -.256), (.430, -.262), (.434, -.254), (.386, -.248, .004), (.366, -.190, .004), (.358, -.190)), .016, x0 - s * .006, rim=.002), 'bare', group=group, bevel=.0012)
        g.part(f'thumb{s}', lambda q: _shift(lathe([(-.156, .0092), (-.144, .0092), (-.141, .0074)], 0, 0, 24 if q else 12, axis='u'), x0 - s * .006, .384, 0), 'gold', group=group, bevel=.0010)
        g.plain('glow', 0x35d4ff if s < 0 else 0xff3b28, lambda q: _shift(lathe([(-.153, .0036), (-.1475, .0036), (-.1465, .0026)], 0, 0, 12, axis='u'), x0 + .008, .398, 0), 0, group=group)
    lever('mag', -1)
    lever('bolt', 1)

    # ---- marks: joints between plates, screws, worn stripes of warning on the shield
    g.bump(lambda P, N: (1 - step(.0014, .0034, abs(P[:, 2] % .0110 - .0055))) * .0016, ('hose-1', 'hose1'))
    for x in (-.330, .330): g.line([(.53, x), (.70, x * 1.1)], 't', .0022, 'shield')
    g.seam(.610, .0022, ('shield', 'ridge'))
    g.paint('gold', lambda f, u, x: (f < .552) & (((x + u * .9) % .036) < .018) & (abs(x) > .150), 'shield')
    for s in (-1, 1):
        g.seam(.430, .0022, f'wing{s}')
        for u in (-.140, .140): g.bump(lambda P, N, u=u: -(1 - step(.0010, .0026, abs(P[:, 2] - u))) * .0016, (f'post{s}',))
        g.paint('white', lambda f, u, x: abs(u - .180) < .014, f'post{s}')
    for x in (-.250, .250): g.bump(lambda P, N, x=x: -(1 - step(.0010, .0026, abs(P[:, 0] - x))) * .0016, ('sill', 'cross'))
    return g


def _shift(bm, x, f, u):
    bm.transform(Matrix.Translation((x, f, u)))
    return bm


def _aim(bm, x, f, u, a):
    """Turns something drawn along f so that its rear looks up at the pilot, and puts it down."""
    bm.transform(Matrix.Translation((x, f, u)) @ Matrix.Rotation(-a, 4, 'X'))
    return bm


def wrench():
    """The wrench of the pilot. The fist closes round 0, 0, 0 and it points forward."""
    g = Gun('robo_wrench', muzzle=(0, 0, -.44), gripL=(0, 0, 0), home=(0, 0, 0), sight=(0, 0, 0))
    g.part('shaft', lambda q: bar(octa(.017, -.015, .015, .5), .06, .36, end=octa(.020, -.020, .020, .5)), 'bare', bevel=.0014)
    g.part('groove', lambda q: both(lambda s: prism(poly((.105, -.006, .004), (.325, -.008, .004), (.325, .008, .004), (.105, .006, .004)), .003, s * .0095)), 'red', bevel=.0008)
    g.part('head', lambda q: prism(poly((.340, -.020, .010), (.376, -.052, .014), (.430, -.060, .014), (.486, -.038, .004), (.474, -.021, .003), (.440, -.024, .006), (.424, -.010, .008), (.424, .012, .008), (.440, .026, .006), (.488, .030, .003), (.494, .050, .004), (.436, .066, .014), (.378, .056, .014), (.340, .020, .010)), .030, rim=.004), 'bare', bevel=.0012)
    g.part('collar', lambda q: lathe([(.052, .0170), (.056, .0205), (.070, .0205), (.074, .0170)], 0, 0, 24 if q else 12), 'gold', bevel=.0010)
    g.part('grip', lambda q: lathe([(-.090, .0150), (-.086, .0180), (-.060, .0160), (-.030, .0175), (0, .0160), (.030, .0175), (.052, .0160)], 0, 0, 28 if q else 14), 'rubber', bevel=0, lo_bevel=False)
    g.part('pommel', lambda q: lathe([(-.112, .0120), (-.108, .0190), (-.092, .0190), (-.088, .0140)], 0, 0, 24 if q else 12), 'red', bevel=.0010)
    g.bump(lambda P, N: -(1 - step(.0008, .0020, abs((P[:, 1] + np.arctan2(P[:, 0], P[:, 2]) * .0032) % .0200 - .0100))) * .0012, 'grip')
    g.screw(.392, 0, .0060, 'lr', 'head')
    return g


ALL = dict(robo_pit=pit, robo_wrench=wrench)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for id in want or ALL:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.world = bpy.data.worlds.new('w')
        bpy.context.scene.world.light_settings.distance = .20
        try: g = ALL[id]()
        except Exception:
            print(id, 'FAILED')
            traceback.print_exc()
            continue
        export(g, COLORS, os.environ.get('GUN_OUT') or os.path.join(here, '..', 'dev', 'guns_new'), int(os.environ.get('GUN_SIZE') or (2048 if id == 'robo_pit' else 512)), far=3000)
