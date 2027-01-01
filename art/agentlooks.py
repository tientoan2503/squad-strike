"""The ten characters: what each one wears, part by part."""
import bpy, math
import numpy as np
from mathutils import Vector
import agentkit as K
from agentkit import V, unit, smoothstep
from agentbuild import Agent, lin, mix

rng = np.random.default_rng(7)
near = lambda v, c, r: np.exp(-(((v - c) / np.array(r)) ** 2).sum(1))
both = lambda v, c, r: near(v, c, r) + near(v, c * V(-1, 1, 1), r)


# ---------------------------------------------------------------- shared pieces

def head(a, skin, lip=0x9a5348, blush=.5, stubble=0, shade=None, freckles=0, age=0, full=1.0, extra=None, shut=False):
    """shade: colour of the eyelids. freckles, age (lines and folds): 0..1. full: thickness of the lips. shut: brings the lips together, whatever gap the scan left."""
    m, z0 = a.mark, a.j['neck'][2]
    o = a.subject('head', lambda c: (c[:, 2] > z0 - .075) & (abs(c[:, 0]) < .14))
    K.modify(o, 'SUBSURF', levels=2, render_levels=2)
    K.apply(o)
    if shut: close_lips(a, o)
    base = lin(skin)
    deep, warm, light = base * V(.56, .42, .40), base * V(1.10, .70, .64), np.minimum(base * 1.22 + .02, 1)
    spots = np.random.default_rng(3)
    dots = [(s * spots.uniform(.004, .040), spots.uniform(-.034, -.008), spots.uniform(.0009, .0017)) for s in (1, -1) for _ in range(16)]
    def line(v, p, q, wide):
        """A painted stroke in the front view, fading out toward its ends."""
        p, q = V(*p), V(*q)
        x = v[:, [0, 2]]
        t = np.clip(((x - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1)
        return np.exp(-(np.linalg.norm(x - p - t[:, None] * (q - p), axis=1) / wide) ** 2) * np.sin(np.pi * np.clip(t, .08, .92)) * (v[:, 1] < -.03)
    def paint(v, c):
        e = a.eye
        # Planes of the face: warm in the middle, shaded under the cheekbones, brow and jaw, light on the ridges.
        c = mix(c, warm, np.clip((both(v, m['cheek'] + V(-.006, 0, -.006), (.020, .04, .014)) + near(v, m['nose'], (.016, .02, .012)) * .7 + both(v, m['ear'], (.02, .04, .04)) * .7) * blush * .7, 0, 1))
        c = mix(c, deep, np.clip(both(v, m['cheek'] + V(.010, .02, -.030), (.014, .05, .016)) * .42 + both(v, e + V(-.009, 0, .011), (.012, .03, .007)) * .45 + near(v, m['chin'] + V(0, .03, -.026), (.05, .05, .012)) * .5, 0, .7))
        c = mix(c, light, np.clip(near(v, m['nose'] + V(0, 0, .014), (.0042, .03, .022)) * .5 + both(v, m['cheek'] + V(.002, 0, .008), (.014, .04, .006)) * .35 + near(v, m['chin'], (.012, .03, .008)) * .25, 0, 1))
        c = mix(c, lin(shade) if shade else deep, np.clip(both(v, e + V(.002, 0, .0095), (.017, .03, .0055)) * (.9 if shade else .5), 0, .8))
        c = mix(c, deep, np.clip(both(v, e + V(-.002, 0, -.0125), (.013, .03, .0035)) * (.22 + .4 * age), 0, 1))
        # Lips: two clean shapes that meet in a dark line.
        mz, w = m['mouth'][2], abs(m['corner'][0]) * .86
        x = np.clip(abs(v[:, 0]) / w, 0, 1.2)
        rise = np.where(v[:, 0] > 0, 1, -1) * 0 + x ** 2 * (a.corner_up[0] * (v[:, 0] > 0) + a.corner_up[1] * (v[:, 0] <= 0))
        z = v[:, 2] - mz - rise
        up, dn = .0072 * full * (1 - x ** 2.2) * (1 - .22 * np.exp(-(x / .13) ** 2)), .0088 * full * (1 - x ** 2.6)
        front = (v[:, 1] < m['corner'][1] + .02) * (x < 1)
        c = mix(c, lin(lip) * .80, front * smoothstep(-.0004, .0004, z) * (1 - smoothstep(up - .0008, up + .0008, z)) * .85)
        c = mix(c, lin(lip), front * smoothstep(-.0004, .0004, -z) * (1 - smoothstep(dn - .0008, dn + .0008, -z)) * .85)
        c = mix(c, light, np.clip(near(v, m['mouth'] + V(0, 0, -.0050), (.009, .03, .0016)), 0, 1) * .35)
        c = mix(c, base * .16, np.exp(-(z / .00085) ** 2) * (x < 1.06) * front ** 0 * (v[:, 1] < m['corner'][1] + .02) * .9)
        c = mix(c, deep, np.clip(near(v, m['mouth'] + V(0, 0, -.0125), (.013, .03, .0026)), 0, 1) * .45)
        if stubble:
            jaw = np.clip((m['nostril'][2] - v[:, 2]) / .010, 0, 1) * np.clip((v[:, 2] - m['chin'][2] + .05) / .03, 0, 1) * np.clip((.03 - v[:, 1]) / .03, 0, 1) * np.clip((m['cheek'][2] - .020 + (abs(v[:, 0]) - .04) * .7 - v[:, 2]) / .010, 0, 1)
            c = mix(c, base * V(.40, .42, .46), jaw * stubble * (1 - np.clip(near(v, m['mouth'], (.026, .03, .009)) * 1.8, 0, 1)))
        for x_, z_, r in dots:
            if freckles: c = mix(c, base * V(.62, .42, .34), freckles * (np.hypot(v[:, 0] - x_, v[:, 2] - m['nose'][2] - z_ - .030) < r) * (v[:, 1] < -.08) * .7)
        if age:
            k = 0
            for s in (1, -1):
                k = k + line(v, (s * .017, m['nostril'][2] + .004), (s * .037, m['mouth'][2] - .004), .0017) + line(v, (s * (e[0] + .019), e[2] + .001), (s * (e[0] + .033), e[2] + .007), .0010) + line(v, (s * (e[0] + .019), e[2] - .002), (s * (e[0] + .033), e[2] - .004), .0010)
                k = k + line(v, (s * (e[0] - .012), e[2] - .013), (s * (e[0] + .014), e[2] - .016), .0012) * .8
            for h in (.016, .026): k = k + line(v, (-.036, m['brow'][2] + h), (.036, m['brow'][2] + h), .0013) * .8
            c = mix(c, deep, np.clip(k * age, 0, .85))
        return extra(v, c) if extra else c
    a.add(o, 'skin', skin, lo=3000, uvk=2.5, paint=paint)
    return o


def close_lips(a, o):
    """Moves both lips to the line that paint draws between them."""
    m, tree, v = a.mark, K.bvh(o), K.coords(o)
    wide = abs(m['corner'][0])
    X, mid, gap = np.linspace(-wide * .95, wide * .95, 41), [], []
    line = lambda x: m['mouth'][2] + (np.clip(abs(x) / (wide * .86), 0, 1.2) ** 2) * np.where(np.asarray(x) > 0, *a.corner_up)
    for x in X:
        z = np.arange(line(x) - .006, line(x) + .006, .0002)
        y = np.array([(lambda h: h[1] if h else 9)(tree.ray_cast(Vector((x, -.4, q)), Vector((0, 1, 0)), .6)[0]) for q in z])
        deep = np.where(y > np.median(np.sort(y)[:20]) + .0035)[0]
        mid.append((z[deep[-1]] + z[deep[0]]) / 2 if len(deep) else np.nan)
        gap.append((z[deep[-1]] - z[deep[0]]) if len(deep) else 0)
    # Where the lips already touch, both sides move as one, so the skin past the corners does not tear.
    mid, gap = np.array(mid), np.array(gap)
    ok = ~np.isnan(mid)
    mid = np.interp(X, X[ok], mid[ok])
    gap *= np.clip((1 - abs(X) / (wide * .95)) / .12, 0, 1)
    soft = lambda q: np.convolve(np.pad(q, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid')
    z, to, mid, half = v[:, 2], line(v[:, 0]), np.interp(v[:, 0], X, soft(mid)), np.interp(v[:, 0], X, soft(gap), 0, 0) / 2
    up, dn, over = mid + half, mid - half, .0003 * np.clip(half / .0006, 0, 1)
    near_ = np.exp(-(np.maximum(abs(v[:, 0]) - wide * .9, 0) / .004) ** 2) * (v[:, 1] < m['corner'][1] + .03)
    v[:, 2] += near_ * np.where(z > mid, (to - over - up) * np.exp(-(np.maximum(z - up, 0) / .007) ** 2), (to + over - dn) * np.exp(-(np.maximum(dn - z, 0) / .008) ** 2))
    K.set_coords(o, v)


def lid_line(a, s, n=13):
    """Points along the edge of the upper eyelid, from the nose outward, and the directions they face."""
    e, r = a.eye * V(s, 1, 1), a.eye_ball
    half, pts, out = .0150 * a.eye_k * a.scale, [], []
    for t in np.linspace(-.96, 1.0, n):
        x = e[0] + s * half * t
        edge = e[2] - .004 + .004 * t
        for z in np.arange(e[2] + .016, e[2] - .006, -.0003):
            h, _, _, _ = a.tree.ray_cast(Vector((x, e[1] - .08, z)), Vector((0, 1, 0)), .16)
            d = r * r - (x - e[0]) ** 2 - (z - e[2]) ** 2
            if h is None or h[1] > e[1] - math.sqrt(max(d, 0)) + .0006:
                edge = z
                break
        y = e[1] - math.sqrt(max(r * r - (x - e[0]) ** 2 - (edge - e[2]) ** 2, (r * .35) ** 2))
        pts.append(V(x, y - .0012, edge))
        out.append(unit(V((x - e[0]) * .8, -r, (edge - e[2]) * .6)))
    pts = np.array(pts)
    for _ in range(2): pts[1:-1] = pts[:-2] * .25 + pts[1:-1] * .5 + pts[2:] * .25
    return pts, np.array(out)


def lashes(a, color=0x120d0e, width=.0030, wing=.004):
    """One dark shape along the upper lid. wing: how far it is drawn out and up past the corner."""
    for s in (1, -1):
        pts, out = lid_line(a, s)
        if wing:
            h, n_, _, _ = a.tree.ray_cast(Vector(pts[-1] + V(s * wing, -.05, wing * .62)), Vector((0, 1, 0)), .12)
            if h is not None: pts, out = np.vstack([pts, np.array(h) + np.array(n_) * .0008]), np.vstack([out, np.array(n_)])
        a.add(K.clump(pts, out, width, thick=.45, tip=.10, root=.45, belly=.62), 'hair', color, bone='head')


def eyes(a, iris, glow=0, inward=.02):
    """inward: how far the pupils turn toward the nose."""
    for s in (1, -1):
        c, r = a.eye * V(s, 1, 1), a.eye_ball
        o = K.place(K.lathe([(0, -r)] + [(r * math.sin(t), -r * math.cos(t)) for t in np.linspace(0, math.pi, 35)[1:-1]] + [(0, r)], 40, 'eye'), c, axes=((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        def col(v, c=c, s=s):
            p = (v - c) / r
            d = np.where(p[:, 1] < 0, np.hypot(p[:, 0] + s * inward, p[:, 2]), 9)
            out = mix(np.broadcast_to(lin(0xece6e2), v.shape), lin(0x8f8791), smoothstep(.10, .62, p[:, 2]) * .75)
            low = np.clip(.5 - p[:, 2] / .9, 0, 1)
            ring = lin(iris) * (.35 + 1.35 * low ** 1.4)[:, None] + low[:, None] ** 3 * .10
            out = mix(out, lin(iris) * .10, 1 - smoothstep(.70, .75, d))
            out = mix(out, ring, 1 - smoothstep(.60, .67, d))
            out = mix(out, V(.004, .004, .006), 1 - smoothstep(.27, .32, d))
            glint = np.hypot(p[:, 0] + .24, p[:, 2] - .26)
            return mix(out, V(1, 1, 1), (1 - smoothstep(.11, .15, glint)) * (d < 9))
        a.add(o, 'eye', col, lo=160, bone='head', uvk=3.4, glow=glow)


def brows(a, color, width=.0085, arch=.003, rise=.003, low=.004, long=.040, gap=None):
    """rise: how much higher the outer end sits; negative for a gentle, sloping brow. low: how far they sit down toward the eyes. gap: 0..1, a cut through the left one."""
    m = a.mark['brow']
    for s in (1, -1):
        pts, nn = [], []
        for t in np.linspace(0, 1, 11):
            q = V(s * (.0115 + long * t) * a.scale, m[1] - .03, m[2] - low + arch * math.sin(t * math.pi * .9) + rise * t - .0035 * max(0, t - .72) / .28)
            h, n, _, _ = a.tree.ray_cast(Vector(q), Vector((0, 1, 0)), .12)
            if h is None: continue
            pts.append(np.array(h) + np.array(n) * .0007)
            nn.append(np.array(n))
        pts, nn = np.array(pts), np.array(nn)
        cut = [(0, len(pts))] if gap is None or s < 0 else [(0, int(gap * 10) + 1), (int(gap * 10) + 2, len(pts))]
        for i, (p, q) in enumerate(cut):
            last = q == len(pts)
            a.add(K.clump(pts[p:q], nn[p:q], width * (1 if i == 0 else .72), thick=.16, tip=.12 if last else .9, root=.72, belly=.30), 'hair', color, bone='head')


def trousers(a, color, ease=.13, loose=.020, hem=.215, lo=1700, paint=None, kind='cloth', seams=(), pockets=None):
    hip, sc = a.j['hip'][2], a.scale
    o = K.garment(a.body, 'trousers', lambda c: (c[:, 2] < hip + .19 * sc) & (c[:, 2] > .05) & ~((abs(c[:, 0]) > .24 * sc) & (c[:, 2] > .7 * sc)),
                  [((0, 0, hip + .155 * sc), (0, 0, 1)), ((0, 0, hem), (0, 0, -1))], offset=lambda v: .010 + loose * np.clip((hip + .02 - v[:, 2]) / .25, 0, 1) * np.clip((v[:, 2] - hem) / .10, .15, 1) * (1 + .5 * np.clip((.62 - v[:, 2]) / .2, 0, 1)), smooth=14)
    K.drape(o, a.body, lambda v: np.clip((v[:, 2] - hip - .10) / .04, 0, 1) + np.clip((hem + .04 - v[:, 2]) / .03, 0, 1), ease=ease)
    K.relax(o, 1, .3)
    for p, n, where in [((.0, .004, 0), (0, 1, 0), lambda x, y, z: z < hip - .06)] + list(seams): K.score(o, p, n, where, groove=.002)
    a.add(o, kind, color, lo=lo, paint=paint)
    if pockets is not None:
        t = K.bvh(o)
        for s in (1, -1):
            c = a.joint('hip', s) * .45 + a.joint('knee', s) * .55 + V(0, .004, 0)
            b, g = V(s, -.12, 0), f'thigh{1 if s > 0 else 0}'
            out = unit(b)
            right = np.cross((0, 0, 1), out)
            a.add(K.panel(t, K.round_poly([(-.062, -.085), (.062, -.085), (.066, .06), (-.066, .06)], .012), c + out * .3, right, (0, 0, 1), offset=.004, thick=.020, bevel=.007, reach=.5), 'cloth', pockets, bone=g)
            a.add(K.panel(t, K.round_poly([(-.070, .030), (0, .016), (.070, .030), (.070, .076), (-.070, .076)], .006), c + out * .3, right, (0, 0, 1), offset=.022, thick=.008, bevel=.003, reach=.5), 'cloth', pockets, bone=g)
    return o


def boots(a, color, sole=0x17181a, top=.262, trim=None):
    for s in (1, -1):
        o = K.garment(a.body, 'boot', lambda c, s=s: (c[:, 2] < top + .03) & (c[:, 0] * s > 0), [((0, 0, top), (0, 0, 1))], offset=lambda v: .014 + .012 * np.clip((v[:, 2] - .13) / .05, 0, 1), smooth=26, levels=0)
        K.seal(o)
        K.modify(o, 'REMESH', mode='VOXEL', voxel_size=.007)
        K.apply(o)
        K.relax(o, 14, .5)
        v = K.coords(o)
        v[:, 2] = np.maximum(v[:, 2], .022)
        K.set_coords(o, v)
        a.add(o, 'leather', color, lo=420, bone=None)
        f = v[v[:, 2] < .07]
        toe, ank = a.joint('toe', s), a.joint('ankle', s)
        ax = unit((toe - ank) * V(1, 1, 0))
        side = V(-ax[1], ax[0], 0)
        x, y = (f - ank) @ side, (f - ank) @ ax
        rows = []
        for t in np.linspace(0, 1, 11):
            q = y.min() + (y.max() - y.min()) * t
            k = abs(y - q) < .02
            rows.append((q, x[k].min(), x[k].max()))
        out = [(l, q) for q, l, _ in rows] + [(r, q) for q, _, r in rows[::-1]]
        ring = [ank + side * (p[0] * 1.06) + ax * (p[1] * 1.02) for p in K.round_poly(out, .02, 2)]
        lvl = lambda z, k: [V(p[0], p[1], z) + (V(p[0], p[1], 0) - V(ank[0], ank[1], 0)) * k for p in ring]
        so = K.fix_normals(K.loft([lvl(0, -.03), lvl(.006, 0), lvl(.026, .01), lvl(.032, -.02)], caps=(True, True), name='sole'))
        a.add(so, 'rubber', sole, bone=f'foot{1 if s > 0 else 0}')
        t, b = K.bvh(o), v[(v[:, 2] > top - .04)]
        c = V(b[:, 0].mean(), b[:, 1].mean(), top - .014)
        a.add(K.ring(t, c, (0, 0, 1), width=.034, thick=.007, n=20, reach=.16), 'rubber', sole)
        for z in (.150, .198):
            b = v[abs(v[:, 2] - z) < .01]
            c = V(b[:, 0].mean(), b[:, 1].mean(), z)
            a.add(K.ring(t, c, (0, 0, 1), width=.024, thick=.005, n=20, reach=.16), 'rubber', sole)
            h, n, _, _ = t.ray_cast(Vector(c), Vector(ax), .16)
            a.add(K.place(K.bevbox(.030, .010, .030, .003), np.array(h) + ax * .006, axes=(side, ax, (0, 0, 1))), 'metal', trim or 0x6d7178)
        # Toe cap.
        h = ank + ax * .30 + V(0, 0, .06 - ank[2])
        a.add(K.panel(t, K.round_poly([(-.040, -.026), (.040, -.026), (.036, .022), (-.036, .022)], .010), h, side, (0, 0, 1), offset=.002, thick=.008, bevel=.003, reach=.35), 'rubber', sole, bone=f'foot{1 if s > 0 else 0}')


def gloves(a, color, fingers=None):
    """Whole hands; fingers: skin colour when the fingertips are bare."""
    for s in (1, -1):
        w, al = a.joint('wrist', s), a.hand[s]['along']
        o = K.garment(a.body, 'glove', lambda c, s=s: ((c - w) @ al > -.10) & (c[:, 0] * s > .2 * a.scale) & (np.linalg.norm(c - w, axis=1) < .26), [(w - al * .078, -al)], offset=.0022, smooth=1, levels=1)
        def paint(v, c, w=w, al=al):
            return c if fingers is None else mix(c, lin(fingers), smoothstep(.098, .102, (v - w) @ al))
        a.add(o, 'leather', color, lo=900, bone=None, uvk=1.5, paint=paint)
        a.add(K.ring(K.bvh(o), w - al * .022, al, width=.026, thick=.005, n=18, reach=.12), 'rubber', 0x1b1c1f)


def jacket(a, color, hem, collar, cuff=.86, offset=.018, ease=.09, lo=1900, paint=None, kind='cloth', seams=(), cuffs=0x1d1e22, over=None, band=None):
    """band: colour of a knitted neckband that finishes the collar.
    seams: planes (point, normal, where) along which panels meet; paint can change colour there. over: what the hem has to cover."""
    sc, z0 = a.scale, a.j['neck'][2]
    body = lambda where: lambda x, y, z: where(*a.aside((x, y, z))[0])
    o = K.garment(a.body, 'jacket', lambda c: (c[:, 2] > hem - .08) & (c[:, 2] < z0 + .1) | ((abs(c[:, 0]) > .25 * sc) & (c[:, 2] > .85 * sc)),
                  [a.sleeve_cut(s, cuff) for s in (1, -1)] + [((0, 0, hem), (0, 0, -1), body(lambda x, y, z: abs(x) < .25 * sc)), ((0, -.03, z0 + collar), (0, -.25, 1))], offset=offset, smooth=16)
    def pins(v):
        r = np.clip((hem + .03 - v[:, 2]) / .02, 0, 1) * (abs(a.aside(v)[:, 0]) < .25 * sc) + np.clip((v[:, 2] - z0 + .02) / .02, 0, 1)
        for s in (1, -1): r += np.clip((a.on_arm(v, s) - cuff + .08) / .05, 0, 1) * (v[:, 0] * s > .2 * sc)
        return r
    K.drape(o, a.body, pins, ease=ease)
    if over: K.clear(o, over, .006, 2, keep=(K.coords(o)[:, 2] > hem + .10) | (abs(a.aside(K.coords(o))[:, 0]) > .25 * sc))
    for p, n, where in seams: K.score(o, p, n, body(where), groove=.0025)
    a.add(o, kind, color, lo=lo, paint=paint and (lambda v, c: paint(a.aside(v), c)))
    if band:
        # Wide enough to hide the cut edge of the cloth underneath.
        mid = V(0, a.j['neck'][1] * .5 - .004, z0 + collar + .002)
        a.add(K.ring(a.tree, mid, (0, -.25, 1), width=.044, thick=.012, n=32, lift=offset + .002, reach=.12, smooth=14), 'knit', band)
    t = K.bvh(o)
    for s in (1, -1):
        e, w = a.joint('elbow', s), a.joint('wrist', s)
        a.add(K.ring(t, e + (w - e) * (cuff - .035), w - e, width=.042, thick=.006, n=20, reach=.13), 'knit', cuffs)
    return o


HAIRLINE = ((0, 30, 50, 68, 76, 88, 100, 112, 135, 180), (33, 34, 27, 12, -8, 8, 6, -15, -35, -45))


def haircap(a, skull, color, line=HAIRLINE, offset=.004, fade=None, lo=420):
    """Close-cropped hair over the whole scalp, down to a hairline given as (angle from the face, lowest elevation)."""
    o = K.garment(a.body, 'cap', lambda c: (c[:, 2] > a.j['neck'][2] + .02) & (abs(c[:, 0]) < .12 * a.scale), [], offset=0, smooth=0, levels=1)
    def scalp(c):
        az, el = skull.angles(c)
        return el > np.interp(az, *line)
    c, _ = K.filtered(o, 'haircap', scalp)
    bpy.data.objects.remove(o)
    K.drop_loose(c)
    K.relax_border(c, 8)
    K.relax(c, 3)
    v, n = K.coords(c), K.normals(c)
    edge = K.border(c)
    K.set_coords(c, v + n * np.where(edge, -.0005, offset)[:, None])
    return a.add(c, 'crop', color, lo=lo, bone='head', paint=fade)


def drapery(a, tree, top, bottom, az, flare=.10, folds=(9, .012), rows=12, cols=40, lift=.012, centre=(0, 0), thick=.006, name='drape', weights=None, kind='cloth', color=0, lo=None, paint=None, tuck=False):
    """Hanging cloth round the body. az: from, to in degrees (0 front, 90 their left, 180 back). bottom: height or function of the angle.
    tuck: starts close to the body, to come out from under another layer."""
    A = np.linspace(az[0], az[1], cols)
    bot = np.array([bottom(x) if callable(bottom) else bottom for x in A])
    grid, r0 = [], np.zeros(cols)
    for i in range(rows):
        t = i / (rows - 1)
        row = []
        for k, x in enumerate(A):
            z = top + (bot[k] - top) * t
            d = V(math.sin(math.radians(x)), -math.cos(math.radians(x)), 0)
            h, _, _, dist = tree.ray_cast(Vector((centre[0], centre[1], z)), Vector(d), .34)
            r = (dist if h is not None else r0[k]) + (lift * min(1, .3 + t * 2.4) if tuck else lift)
            r0[k] = max(r0[k], r)          # cloth never tucks back in under what it hangs from
            row.append((d, z, k))
        for _ in range(3): r0 = np.maximum(r0, np.convolve(np.pad(r0, 1, 'edge'), [.25, .5, .25], 'valid'))
        wave = np.sin(np.radians(A) * folds[0] + .8 * np.sin(np.radians(A) * 2.3)) * folds[1] * t ** .8
        grid.append([V(centre[0], centre[1], z) + d * (r0[k] + flare * t * t + wave[k]) for d, z, k in row])
    o = K.loft(grid, closed=False, name=name)
    if K.normals(o)[cols // 2] @ (grid[0][cols // 2] - V(centre[0], centre[1], top)) < 0: o.data.flip_normals()
    K.modify(o, 'SUBSURF', levels=1, render_levels=1)
    K.apply(o)
    n_out = len(o.data.vertices)
    K.shell(o, thick)
    o['outer'] = n_out
    a.add(o, kind, color, lo=lo or int(rows * cols * 1.3), paint=paint, weights=weights or skirt_weights(a))
    return o


def skirt_weights(a, stiff=.40):
    """Coat tails: hung from the hips, each side following its own thigh."""
    z0 = a.j['hip'][2]
    def f(v):
        w = np.zeros((len(v), len(K.BONES)))
        t = np.clip((z0 + .015 - v[:, 2]) / .17, 0, 1)
        left = smoothstep(-.10, .10, v[:, 0])
        leg = t * (1 - stiff * smoothstep(.02, .11, v[:, 1]))          # a lifted knee takes the front along, the back hangs
        up = np.clip((v[:, 2] - a.j['waist'][2] + .02) / .10, 0, 1)
        w[:, K.IDX['thigh1']], w[:, K.IDX['thigh0']] = leg * left, leg * (1 - left)
        w[:, K.IDX['torso']] = up
        w[:, K.IDX['hips']] = np.maximum(0, 1 - leg - up)
        return w
    return f


def cape_weights(a):
    """Capes swing with the back and trail a little toward the hips."""
    top, z0 = a.j['waist'][2] + .15, a.j['hip'][2] - .25
    def f(v):
        w = np.zeros((len(v), len(K.BONES)))
        t = np.clip((top - v[:, 2]) / (top - z0), 0, 1)
        w[:, K.IDX['torso']], w[:, K.IDX['hips']] = 1 - t, t
        return w
    return f


def hood(a, color, opening, depth=.026, point=.05, low=-.012, lo=900):
    """A deep hood grown from the head. opening: hairline-style limits of the face gap."""
    skull, z0 = K.Scalp(a.body), a.j['neck'][2]
    o = K.garment(a.body, 'hoodbase', lambda c: (c[:, 2] > z0 - low) & (abs(c[:, 0]) < .15 * a.scale), [], offset=0, smooth=22, levels=1)
    def keep(c):
        az, el = skull.angles(c)
        return el > np.interp(az, *opening)
    h, _ = K.filtered(o, 'hood', keep)
    bpy.data.objects.remove(o)
    K.drop_loose(h)
    K.relax_border(h, 14)
    v, n = K.coords(h), K.normals(h)
    az, el = skull.angles(v)
    v = v + n * depth
    v[:, 1] -= .030 * np.clip((110 - az) / 85, 0, 1)      # brim reaches forward over the brow
    back = np.exp(-((az - 180) / 50) ** 2 - ((el - 28) / 30) ** 2)
    v += V(0, 1, .35) * (point * back)[:, None]
    K.set_coords(h, v)
    ear = np.min([np.linalg.norm((v - a.mark['ear'] * V(s, 1, 1)) * V(.5, 1, 1), axis=1) for s in (1, -1)], axis=0)
    K.relax(h, 90, .6, mask=np.clip((.085 - ear) / .03, 0, 1))          # no ears showing through the cloth
    K.relax(h, 4, .4)
    K.shell(h, .007)
    return a.add(h, 'cloth', color, lo=lo, bone={'head': .85, 'neck': .15})


def disc(a, at, out, r, h, kind, color, up=(0, 0, 1), bevel=.003, seg=18, r2=None, **k):
    """A round part whose axis points along out."""
    out = unit(out)
    x = unit(np.cross(up if abs(np.dot(unit(up), out)) < .95 else (0, 1, 0), out))
    return a.add(K.place(K.rod(r, h, bevel, seg, r2), at, axes=(x, np.cross(out, x), out)), kind, color, **k)


def block(a, at, size, kind, color, axes=None, bevel=.006, taper=(1, 1), **k):
    return a.add(K.place(K.bevbox(*size, bevel, 2 if min(size) > .03 else 1, taper), at, axes=axes), kind, color, **k)


def hit(tree, o, d, reach=.6):
    h, n, _, _ = tree.ray_cast(Vector(o), Vector(unit(d)), reach)
    return (np.array(h), np.array(n)) if h is not None else (np.array(o, float), -unit(d))


def headset(a, color, glow, skull, mic=True):
    for s in (1, -1):
        c = a.mark['ear'] * V(s, 1, 1) + V(s * .006, .008, .004)
        disc(a, c, (s, 0, 0), .034, .030, 'hard', color, bone='head')
        disc(a, c + V(s * .017, 0, 0), (s, 0, 0), .020, .006, 'glow', glow, bone='head', glow=1, team=1)
    p = [skull.point(x, e)[0] for x, e in ((90, 2), (90, 35), (90, 65), (0, 90), (-90, 65), (-90, 35), (-90, 2))]
    p = [q + unit(q - skull.c) * .022 for q in p]
    a.add(K.sweep(K.smooth_path(p, 22), K.band(.026, .010), [unit(q - skull.c) for q in K.smooth_path(p, 22)]), 'hard', color, bone='head')
    if mic: a.add(K.tube([a.mark['ear'] + V(.004, -.01, -.02), a.mark['jaw'] + V(.016, -.03, .004), a.mark['corner'] + V(.022, -.022, -.016)], .0035, 10, 6), 'rubber', 0x17181a, bone='head')


def moustache(a, color, width=.018, droop=.012, length=.042):
    """Two rows of overlapping locks combed out from under the nose."""
    m = a.mark
    for s in (1, -1):
        for row, (start, up, w, k) in enumerate(((.000, .0030, .78, .80), (.000, -.0035, .74, .90), (.008, -.0005, .72, 1.0))):
            pts, nn = [], []
            for t in np.linspace(0, 1, 8):
                q = V(s * (start - .003 + (length * k - start) * t), m['mouth'][1] - .04, (m['nostril'][2] + m['mouth'][2]) / 2 + .0010 + up * (1 - t * .6) - droop * t ** 2.2)
                h, n = hit(a.tree, q, (0, 1, 0), .14)
                pts.append(h + n * (.0022 + .0012 * row))
                nn.append(n)
            a.add(K.clump(np.array(pts), np.array(nn), width * w, thick=.42, tip=.10, root=.72, belly=.4), 'hair', color, bone='head')


def beard(a, color, length=.03, grey=None, lo=500):
    """Full beard: the jaw's own surface, thickened downward, broken up with a few locks."""
    m = a.mark
    o = K.garment(a.body, 'beard', lambda c: (c[:, 2] < m['ear'][2] - .02) & (c[:, 2] > m['chin'][2] - .025) & (c[:, 1] < m['ear'][1] - .012) & ~((abs(c[:, 0]) < .027) & (c[:, 2] > m['mouth'][2] - .010) & (c[:, 2] < m['mouth'][2] + .010)) & ~((c[:, 2] > m['mouth'][2] + .012) & (abs(c[:, 0]) < .047) & (c[:, 2] > m['nostril'][2] - .004)) & ~((abs(c[:, 0]) < .058) & (c[:, 2] > m['mouth'][2] + .026)), [], offset=0, smooth=2, levels=1)
    K.relax_border(o, 6)
    v, n, e = K.coords(o), K.normals(o), K.border(o)
    low = np.clip((m['mouth'][2] - v[:, 2]) / .05, 0, 1)
    K.set_coords(o, v + n * np.where(e, -.001, .005 + .006 * low)[:, None] + V(0, -.25, -1) * (length * low ** 1.5 * np.where(e, .3, 1))[:, None])
    K.clear(o, a.tree, .0045, 2, keep=e)
    a.add(o, 'crop', color, lo=lo, bone='head')
    for x in np.linspace(-.040, .040, 7):
        h, n = hit(a.tree, V(x, -.5, m['chin'][2] + .012), (0, 1, 0), .6)
        path = K.smooth_path([h + n * .004, h + n * .012 + V(0, 0, -.022), h + n * .004 + V(-x * .45, .004, -.040 - length * .7)], 6)
        a.add(K.clump(path, np.tile(n, (6, 1)), .034, .34), 'hair', grey or color, bone='head')


def locks(a, skull, color, rows, paint=None, bone='head', lift=(.004, .02), stick=1.0, droop=0.0, jitter=1.0):
    """Rows of hair: (angles from the face, elevation, heading fn(az, start) or vector, length, width)."""
    for azs, el, heading, length, width in rows:
        for az in azs:
            p = skull.point(az + rng.uniform(-3, 3) * jitter, el + rng.uniform(-2, 2) * jitter)
            hd = heading(az, p[0]) if callable(heading) else V(*heading)
            path, nn = skull.strand(p, hd, length * rng.uniform(1 - .1 * jitter, 1 + .1 * jitter), 7, lift=lift, droop=droop, curl=rng.uniform(-.05, .05) * jitter, stick=stick)
            a.add(K.clump(path, nn, width * rng.uniform(.92, 1.08), .42), 'hair', color, bone=bone, paint=paint)


# ---------------------------------------------------------------- Lôi

def loi(base):
    a = Agent('loi', base, 1.0, face=dict(eyes=1.20, lid=.52, tilt=.0030, slim=.012, chin=.006, nose=.90, bridge=.0022, lips=.0010, brow=.003, low=.955, smile=.0012, smirk=.0034, cheeks=.002, hollow=.002))
    skin, orange, dark, grey = 0xd8a27c, 0xe0702c, 0x24272c, 0x3b3f46
    plaster = lambda v, c: mix(c, lin(0xe9dcc6), (abs(v[:, 2] - a.mark['nose'][2] - .017 - v[:, 0] * .12) < .0042) * (abs(v[:, 0]) < .0165) * (v[:, 1] < -.05) * .95)
    head(a, skin, blush=.5, lip=0xa8604f, extra=plaster)
    eyes(a, 0xd98a2b)
    lashes(a, width=.0024, wing=.0025)
    brows(a, 0x1c1613, .0100, .0020, rise=.0065, low=.0060, gap=.62)
    legs = K.bvh(trousers(a, grey, pockets=0x33373d))
    boots(a, 0x2a2c30, trim=orange)
    gloves(a, dark, fingers=skin)
    hem, z0 = a.j['waist'][2] + .03, a.j['neck'][2]
    def cloth(v, c):
        body = abs(v[:, 0]) < .235
        c = mix(c, lin(dark), body * (abs(v[:, 0]) > .108) * (v[:, 2] < z0 - .17) * 1.0)
        for s in (1, -1): c = mix(c, lin(dark), (v[:, 0] * s > .2) * (a.on_arm(v, s) > .42) * 1.0)
        return mix(c, lin(0xf3ead8), body * (v[:, 2] > z0 - .17) * (v[:, 2] < z0 - .158) * 1.0)
    trunk = lambda x, y, z: abs(x) < .235
    low = lambda x, y, z: abs(x) < .2 and z < z0 - .16
    seams = [((0, 0, z0 - .17), (0, 0, 1), trunk), ((0, 0, z0 - .158), (0, 0, 1), trunk), ((.108, 0, 0), (1, 0, 0), low), ((-.108, 0, 0), (1, 0, 0), low)] + [a.sleeve_cut(s, .42) for s in (1, -1)]
    j = jacket(a, orange, hem, .012, paint=cloth, seams=seams, band=dark)
    t = K.bvh(j)
    a.add(K.ring(t, (0, .0, hem + .012), (0, 0, 1), width=.045, thick=.007, n=36), 'knit', dark)
    a.add(K.ring(a.tree, (0, .0, hem - .055), (0, 0, 1), width=.042, thick=.018, n=36), 'leather', 0x1a1b1e)
    # Chest rig: a bib plate, two pouches and shoulder straps.
    zc = z0 - .20
    a.add(K.panel(t, K.round_poly([(-.105, -.075), (.105, -.075), (.125, .04), (.07, .085), (-.07, .085), (-.125, .04)], .012), (0, -.5, zc), (1, 0, 0), (0, 0, 1), offset=.004, thick=.014, reach=.6), 'hard', dark, bone='torso')
    for x in (-.058, .058):
        h, n, _, _ = t.ray_cast(Vector((x, -.5, zc - .02)), Vector((0, 1, 0)), .6)
        p = np.array(h) + V(0, -.034, 0)
        a.add(K.place(K.bevbox(.078, .036, .10, .008, 2), p), 'cloth', grey, bone='torso')
        a.add(K.place(K.bevbox(.082, .040, .034, .007, 2), p + V(0, -.002, .038)), 'cloth', dark, bone='torso')
        a.add(K.place(K.bevbox(.020, .006, .016, .002), p + V(0, -.024, .022)), 'glow', orange, bone='torso', glow=1, team=1)
    for s in (1, -1):
        a.add(K.strap(t, [V(s * .085, -.16, zc + .07), V(s * .095, -.08, z0 - .015), V(s * .09, .06, z0 - .03), V(s * .07, .15, z0 - .20)], .036, .006), 'cloth', dark)
    # One big shoulder plate on the left, with the bolt.
    sh, el = a.joint('shoulder', 1), a.joint('elbow', 1)
    d = unit(el - sh)
    out = unit(V(.8, -.25, .55))
    up = unit(-d - out * (-d @ out))
    right = np.cross(up, out)
    c = sh + d * .055
    a.add(K.panel(t, K.round_poly([(-.075, -.095), (.0, -.125), (.075, -.095), (.088, .03), (.045, .085), (-.045, .085), (-.088, .03)], .014), c + out * .3, right, up, offset=.012, thick=.016, bevel=.006, bulge=.012, reach=.5, name='pauldron'), 'hard', orange, bone={'upper1': .6, 'shoulder1': .4})
    bolt = [(.012, .062), (-.034, -.012), (-.004, -.012), (-.014, -.072), (.034, .010), (.004, .010)]
    a.add(K.panel(t, bolt, c + out * .3, right, up, offset=.040, thick=.005, bevel=.0015, soften=0, reach=.5, name='bolt'), 'glow', 0xffc07a, bone={'upper1': .6, 'shoulder1': .4}, glow=1, team=1)
    # Knee pads.
    for s in (1, -1):
        k = a.joint('knee', s)
        a.add(K.panel(legs, K.round_poly([(-.045, -.06), (.045, -.06), (.055, .02), (.035, .06), (-.035, .06), (-.055, .02)], .012), k + V(0, -.4, .01), (1, 0, 0), (0, 0, 1), offset=.004, thick=.014, bulge=.012, reach=.5), 'hard', dark, bone=f'knee{1 if s > 0 else 0}')
    # Hair: faded at the sides, thick on top and swept up and back, with dyed tips.
    skull = K.Scalp(a.body)
    ink = 0x1d1714
    def fade(v, c):
        az, el = skull.angles(v)
        low = 1 - smoothstep(4, 34, el - np.interp(az, *HAIRLINE))
        return mix(c, lin(skin) * .55, low * .6 * smoothstep(40, 75, az))
    haircap(a, skull, ink, fade=fade)
    top = a.j['top'][2]
    def tips(v, c): return mix(c, lin(0xf07a22), smoothstep(top + .008, top + .050, v[:, 2] - v[:, 1] * .15) * np.clip((skull.c[1] + .055 - v[:, 1]) / .07, 0, 1) * .95)
    for el_, n, spread, length, w, rise in [(38, 7, 42, .115, .046, .95), (50, 8, 60, .115, .048, .85), (63, 8, 80, .105, .048, .65), (76, 7, 105, .095, .046, .45), (87, 5, 150, .085, .046, .25), (70, 7, 160, .07, .044, .1)]:
        for i in range(n):
            az = (i / (n - 1) - .5) * 2 * spread + rng.uniform(-5, 5)
            if el_ == 70: az = 180 + (i / (n - 1) - .5) * 140
            p = skull.point(az, el_ + rng.uniform(-3, 3))
            hd = V(p[0][0] * 2.2 + rng.uniform(-.15, .15), .75, rise)
            path, nn = skull.strand(p, hd, length * rng.uniform(.9, 1.15), 7, lift=(.003, .034), curl=rng.uniform(-.06, .06), stick=.5)
            a.add(K.clump(path, nn, w * rng.uniform(.9, 1.15), .5), 'hair', ink, bone='head', paint=tips)
    return a


# ---------------------------------------------------------------- Bóng

def bong(base):
    a = Agent('bong', base, 1.0, face=dict(eyes=1.30, lid=.50, tilt=.0050, slim=.016, chin=.002, nose=.84, bridge=.0030, lips=.001, low=.93, cheeks=.002))
    skin, violet, ink, plum = 0xe2b596, 0x8a5bd6, 0x1d1a26, 0x3a2c58
    head(a, skin, lip=0x8d3f55, shade=0x6d4a8c, blush=.4)
    eyes(a, 0xa678ff)
    lashes(a, width=.0044, wing=.0095)
    brows(a, 0x17121c, .0070, .0030, rise=.0075, low=.0060)
    legs = K.bvh(trousers(a, ink, loose=.018, ease=.11, hem=.285))
    boots(a, 0x17151d, trim=violet, top=.33)
    gloves(a, ink)
    hem, z0 = a.j['waist'][2] - .02, a.j['neck'][2]
    trunk = lambda x, y, z: abs(x) < .19
    def suit(v, c):
        c = mix(c, lin(plum), (abs(v[:, 0]) < .05) * (v[:, 2] < z0 - .06) * 1.0)
        for s in (1, -1): c = mix(c, lin(plum), (v[:, 0] * s > .17) * (a.on_arm(v, s) < -.35) * 1.0)
        return c
    j = jacket(a, ink, hem, .05, offset=.014, ease=.02, paint=suit, kind='leather', seams=[((.05, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .1 and z < z0 - .05), ((-.05, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .1 and z < z0 - .05), ((0, 0, z0 - .06), (0, 0, 1), lambda x, y, z: abs(x) < .1)] + [a.sleeve_cut(s, -.35 + 1, True) for s in (1, -1)])
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .02), (0, 0, 1), width=.05, thick=.010, n=36), 'leather', 0x121118)
    a.add(K.strap(t, [V(-.13, -.12, z0 - .10), V(0, -.2, z0 - .22), V(.12, -.10, hem + .05), V(.10, .12, hem + .05), V(-.02, .2, z0 - .22), V(-.13, .10, z0 - .09)], .030, .005, closed=True, n=40), 'leather', violet)
    # Arm wraps and one light blade guard on the right forearm.
    for s in (1, -1):
        for u in np.linspace(.35, .78, 5):
            e, w = a.joint('elbow', s), a.joint('wrist', s)
            a.add(K.ring(t, e + (w - e) * u, unit(w - e) + V(.12, .1, 0) * (-1) ** int(u * 10), width=.022, thick=.004, n=16, reach=.12), 'cloth', plum)
    # Hood, half mask, short cape with three long points.
    opening = ((0, 28, 48, 62, 80, 110, 180), (44, 40, 22, -20, -46, -80, -90))
    hood(a, violet, opening)
    m = a.mark
    mask = K.garment(a.body, 'mask', lambda c: (c[:, 2] < m['nose'][2] + .012 - 1.0 * np.clip(abs(c[:, 0]) - .02, 0, .02) * .3) & (c[:, 2] > z0 - .01) & (c[:, 1] < .02) & (abs(c[:, 0]) < .1), [], offset=.005, smooth=9, levels=1)
    K.relax_border(mask, 10)
    K.relax(mask, 6, .5)
    K.clear(mask, a.tree, .005, 2)
    a.add(K.shell(mask, .004), 'hard', 0x16131d, lo=420, bone='head')
    for s in (1, -1):
        h, n = hit(a.tree, m['corner'] * V(s, 1, 1) + V(s * .012, -.1, .004), (0, 1, 0))
        block(a, h + n * .010, (.022, .005, .0045), 'glow', violet, axes=(np.cross(n, (0, 0, 1)), n, (0, 0, 1)), bevel=.0012, bone='head', glow=1, team=1)
    skull = K.Scalp(a.body)
    haircap(a, skull, 0x17121c)
    locks(a, skull, 0x17121c, [((-34, -20, -6, 8), 42, lambda az, p: V(.9, -.3, -.8), .115, .030), ((22, 36), 40, lambda az, p: V(.7, .1, -1), .11, .026), ((-48,), 34, (-.4, 0, -1), .12, .026)], paint=lambda v, c: mix(c, lin(violet), smoothstep(m['brow'][2] + .03, m['brow'][2] - .03, v[:, 2]) * 0 + np.clip((m['brow'][2] + .02 - v[:, 2]) / .05, 0, 1) * .8), lift=(.004, .014), droop=.1)
    tail = lambda x: z0 - .66 - .16 * abs(math.sin(math.radians((x - 90) * 1.5))) ** 2.5
    drapery(a, t, z0 - .035, tail, (100, 262), flare=.10, folds=(10, .012), cols=52, rows=14, lift=.014, tuck=True, color=violet, weights=cape_weights(a), paint=lambda v, c: mix(c, lin(plum), np.clip((z0 - .40 - v[:, 2]) / .22, 0, 1)), lo=950)
    for x in (72, -72):
        h, n = hit(t, V(0, 0, z0 - .10), (math.sin(math.radians(x)), -math.cos(math.radians(x)), 0))
    collar = K.garment(a.body, 'mantle', lambda c: (c[:, 2] > z0 - .16) & (c[:, 2] < z0 + .05) & (abs(c[:, 0]) < .24), [((0, 0, z0 - .125), (0, 0, -1)), ((0, 0, z0 + .03), (0, 0, 1))], offset=lambda v: .036 + .014 * np.clip((abs(v[:, 0]) - .09) / .06, 0, 1), smooth=24)
    K.relax(collar, 6, .5)
    a.add(K.shell(collar, .006), 'cloth', violet, lo=700)
    disc(a, V(0, hit(K.bvh(collar), (0, -.6, z0 - .055), (0, 1, 0))[0][1] - .004, z0 - .055), (0, -1, .3), .020, .010, 'metal', 0xb9b2cc, bone='torso')
    for s in (1, -1):
        h, n = hit(legs, a.joint('hip', s) * V(1.0, 1, 1) + V(s * .3, 0, -.16), (-s, 0, 0))
        for d in (-.026, 0, .026): block(a, h + V(s * .010, d, 0), (.010, .012, .12), 'metal', 0x8d88a0, taper=(1, .3), bone=f'thigh{1 if s > 0 else 0}', bevel=.002)
        a.add(K.ring(legs, h * V(.55, 1, 1) + V(0, 0, .03), (0, 0, 1), width=.024, thick=.004, n=20, reach=.16), 'leather', 0x121118)
    return a


# ---------------------------------------------------------------- Cú Vọ

def cuvo(base):
    a = Agent('cuvo', base, 1.01, face=dict(eyes=1.06, lid=.60, nose=1.10, bridge=.0016, chin=.005, cheeks=.005, brow=.006, slim=.006, hollow=.006, low=1.0, smile=-.001))
    skin, green, dark, khaki = 0xb98560, 0x5f9a5e, 0x2c3a2c, 0x77704f
    head(a, skin, blush=.45, stubble=.5, age=1)
    eyes(a, 0x9a8f3a)
    lashes(a, 0x2a211c, width=.0020, wing=0)
    brows(a, 0x8d8a84, .0125, .0015, rise=.0035, low=.0060)
    beard(a, 0x8a8780, .030, 0xa8a59d)
    moustache(a, 0x9c9991, .018, .014)
    skull, z0, m = K.Scalp(a.body), a.j['neck'][2], a.mark
    haircap(a, skull, 0x7e7b75)
    legs = K.bvh(trousers(a, khaki, pockets=0x5f5a40))
    boots(a, 0x3a3024, trim=0x8a7a4a)
    gloves(a, 0x3a3024, fingers=skin)
    hem = a.j['waist'][2] - .04
    j = jacket(a, dark, hem, .03)
    t = K.bvh(j)
    a.add(K.ring(a.tree, (0, 0, hem - .01), (0, 0, 1), width=.045, thick=.026, n=36), 'leather', 0x3a3024)
    # Boonie hat: crown, wide drooping brim, band of leaves.
    top = a.j['top'][2]
    c = V(0, skull.c[1] + .002, top - .062)
    crown = K.lathe([(.109, 0), (.112, .012), (.109, .040), (.100, .062), (.086, .073), (0, .077)], 26, 'crown')
    K.warp(crown, lambda v: v * V(.94, 1.14, 1) + c)
    a.add(crown, 'cloth', green, bone='head')
    def brim(v):
        r, th = np.linalg.norm(v[:, :2], axis=1), np.arctan2(v[:, 0], -v[:, 1])
        k = np.clip((r - .10) / .10, 0, 1)
        return np.column_stack([v[:, 0] * .96, v[:, 1] * 1.08, v[:, 2] - k ** 1.6 * (.022 + .026 * np.sin(th) ** 2) + k * .006 * np.sin(th * 5)]) + c
    b = K.lathe([(.100, .004), (.125, .006), (.155, .005), (.185, .003), (.190, .000), (.185, -.003), (.155, -.002), (.125, 0), (.100, -.002), (.100, .004)], 40, 'brim')
    K.warp(b, brim)
    a.add(b, 'cloth', green, bone='head', paint=lambda v, c_: mix(c_, lin(dark), (np.linalg.norm((v - c)[:, :2] / V(.96, 1.08), axis=1) > .178) * 1.0))
    band_ = K.lathe([(.111, .004), (.117, .005), (.117, .022), (.110, .023)], 26, 'hatband')
    K.warp(band_, lambda v: v * V(.95, 1.14, 1) + c)
    a.add(band_, 'leather', 0x3a3024, bone='head')
    for k, x in enumerate((62, 80, 98, 118)):
        d = V(math.sin(math.radians(x)), -math.cos(math.radians(x)), 0)
        p = c + d * V(.113, .134, 0) + V(0, 0, .012)
        a.add(K.clump(K.smooth_path([p, p + d * .012 + V(0, .02, .05), p + d * .02 + V(0, .05, .085 + .012 * (k % 2))], 7), np.tile(d, (7, 1)), .030, .3), 'cloth', (0x6fae5c, 0x4f7f43)[k % 2], bone='head')
    # Mechanical eye over the right one.
    e = a.eye * V(-1, 1, 1) + V(0, -.012, 0)
    disc(a, e + V(0, -.012, 0), (0, -1, 0), .0215, .024, 'metal', 0x5a5f58, bone='head')
    disc(a, e + V(0, -.026, 0), (0, -1, 0), .0155, .008, 'glow', 0x9dff8a, bone='head', glow=1, team=1)
    a.add(K.tube([e + V(-.018, -.006, .004), e + V(-.045, .02, .012), a.mark['ear'] * V(-1, 1, 1) + V(-.012, .0, .03)], .0045, 10, 6), 'rubber', 0x1d1f1c, bone='head')
    # Poncho: leaf-cut edge, longer behind; it stays open at the arms.
    man = K.garment(a.body, 'poncho', lambda c: (c[:, 2] > z0 - .26) & (c[:, 2] < z0 + .06) & (abs(c[:, 0]) < .33), [((0, 0, z0 + .035), (0, -.2, 1))] + [a.sleeve_cut(s, .60, True) for s in (1, -1)] + [((0, 0, z0 - .20), (0, 0, -1), lambda x, y, z: abs(x) < .2)], offset=.034, smooth=24)
    K.clear(man, t, .024)
    K.shell(man, .007)
    camo = lambda v, c: mix(c, lin(0x3f6a40), (np.sin(v[:, 0] * 31 + np.sin(v[:, 2] * 23) * 1.6) * np.sin(v[:, 2] * 27 + v[:, 1] * 19) > .25) * 1.0)
    a.add(man, 'cloth', green, lo=1100, paint=camo)
    mt = K.bvh(man)
    leaf = lambda x: z0 - .55 - .10 * abs(math.sin(math.radians(x * 3.5))) - .10 * math.exp(-((x - 180) / 50) ** 2)
    drapery(a, t, z0 - .13, leaf, (118, 242), flare=.09, folds=(9, .014), cols=48, rows=12, lift=.030, tuck=True, color=green, weights=cape_weights(a), paint=camo, lo=700)
    lf = lambda x: z0 - .36 - .07 * abs(math.sin(math.radians(x * 5)))
    drapery(a, t, z0 - .16, lf, (-62, 62), flare=.03, folds=(9, .008), cols=36, rows=9, lift=.026, tuck=True, color=green, weights=lambda v: K.follow(type('q', (), {'data': type('d', (), {'vertices': v})})(), None, None, None, 'torso'), paint=camo, lo=480)
    # Bandolier of long rounds.
    path = [V(-.14, -.14, z0 - .07), V(-.03, -.25, z0 - .20), V(.10, -.24, z0 - .33), V(.15, -.05, z0 - .38)]
    front = K.bvh(K.join([K.copy(p.hi, 'x') for p in a.parts if p.hi.name.startswith(('poncho', 'drape', 'jacket'))], 'probe'))
    bpy.data.objects['probe'].hide_render = True
    st = K.strap(front, path, .046, .007, n=26)
    a.add(st, 'leather', 0x4a3a26, bone='torso')
    q = K.smooth_path(path, 11)
    for k in range(1, 9):
        h, n = hit(front, q[k] + V(0, -.2, 0), (0, 1, 0))
        d = unit(q[k + 1] - q[k - 1])
        x = unit(np.cross(d, n))
        a.add(K.place(K.lathe([(0, -.030), (.0065, -.030), (.0065, .012), (.0045, .018), (.0015, .036), (0, .037)], 9), h + n * .014, axes=(d, np.cross(x, d), x)), 'metal', 0xc79a4a, bone='torso')
    return a


# ---------------------------------------------------------------- Ưng

def ung(base):
    a = Agent('ung', base, .985, face=dict(eyes=1.36, lid=.24, tilt=.0026, slim=.015, chin=.002, nose=.82, bridge=.0030, lips=.0010, cheeks=.0015, low=.92, smile=.0040))
    skin, blue, navy, fleece = 0xd9a781, 0x3a80d0, 0x1f2a3d, 0xe8dcc4
    head(a, skin, lip=0xb8655c, blush=.95, freckles=1)
    eyes(a, 0x4a92dd)
    lashes(a, width=.0034, wing=.0050)
    brows(a, 0x2b1c14, .0072, .0042, rise=.0030, low=.0035)
    legs = K.bvh(trousers(a, navy, hem=.255, pockets=0x18212f))
    boots(a, 0x2b2420, trim=0xb8bcc4, top=.30)
    gloves(a, 0x4a3324)
    hem, z0, m = a.j['waist'][2] + .015, a.j['neck'][2], a.mark
    trunk = lambda x, y, z: abs(x) < .205
    def cloth(v, c):
        for s in (1, -1):
            u = a.on_arm(v, s)
            c = mix(c, lin(0xf2f4f6), (v[:, 0] * s > .19) * (u > .10) * (u < .24) * 1.0)
            c = mix(c, lin(navy), (v[:, 0] * s > .19) * (u > .24) * 1.0)
        return mix(c, lin(navy), (abs(v[:, 0]) < .205) * (v[:, 2] < z0 - .28) * 1.0)
    j = jacket(a, blue, hem, .02, offset=.022, ease=.11, paint=cloth, seams=[((0, 0, z0 - .28), (0, 0, 1), trunk), ((0, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .1 and y < 0)] + [a.sleeve_cut(s, u) for s in (1, -1) for u in (.10, .24)])
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .012), (0, 0, 1), width=.055, thick=.008, n=36), 'knit', navy)
    # Thick fleece collar, open in front.
    pts = []
    for x in np.linspace(-158, 158, 15) + 180:
        d = V(math.sin(math.radians(x)), -math.cos(math.radians(x)), 0)
        pts.append(V(0, a.j['neck'][1], z0 + .002 - .050 * max(0, -d[1]) ** 2) + d * V(.098, .098, 0) * (1 + .12 * max(0, -d[1])))
    a.add(K.tube(pts, .036, 34, 10, scale=[(1.0, .72)] * 34), 'knit', fleece, bone={'torso': .7, 'neck': .3})
    # Harness with a chest buckle.
    zc = z0 - .19
    for s in (1, -1):
        a.add(K.strap(t, [V(0, -.2, zc), V(s * .07, -.16, zc + .08), V(s * .095, -.02, z0 - .035), V(s * .08, .13, z0 - .12)], .032, .006), 'leather', 0x2b2420)
        a.add(K.strap(t, [V(0, -.2, zc), V(s * .09, -.14, zc - .06), V(s * .15, 0, zc - .07), V(s * .08, .14, zc - .04)], .030, .006), 'leather', 0x2b2420)
        a.add(K.ring(legs, a.joint('hip', s) + V(s * .020, 0, -.225), (s * .12, 0, 1), width=.034, thick=.006, n=22, reach=.16), 'leather', 0x2b2420)
    h, n = hit(t, (0, -.6, zc), (0, 1, 0))
    disc(a, h + n * .012, n, .030, .016, 'metal', 0xb8bcc4, bone='torso')
    disc(a, h + n * .021, n, .016, .006, 'glow', blue, bone='torso', glow=1, team=1)
    a.add(K.ring(a.tree, (0, 0, hem - .05), (0, 0, 1), width=.040, thick=.018, n=36), 'leather', 0x2b2420)
    # Jetpack.
    h, _ = hit(t, (0, .6, z0 - .20), (0, -1, 0))
    y = h[1] + .055
    P = V(0, y, z0 - .20)
    T = dict(bone='torso')
    block(a, P, (.17, .095, .27), 'hard', 0xdfe4ea, bevel=.018, taper=(.8, .85), **T)
    block(a, P + V(0, .045, .03), (.10, .030, .13), 'hard', blue, bevel=.010, **T)
    block(a, P + V(0, .062, .03), (.012, .006, .09), 'glow', 0x8fd0ff, bevel=.002, glow=1, team=1, **T)
    for s in (1, -1):
        q = P + V(s * .115, .012, -.02)
        o = K.lathe([(0, .150), (.020, .146), (.038, .128), (.046, .095), (.046, -.06), (.040, -.085), (.050, -.125), (.044, -.127), (.034, -.090), (0, -.085)], 18, 'thruster')
        a.add(K.place(o, q), 'metal', 0x9aa3ad, paint=lambda v, c, q=q: mix(mix(c, lin(blue), ((v - q)[:, 2] > .095) * 1.0), V(.05, .05, .055), ((v - q)[:, 2] < -.085) * 1.0), **T)
        disc(a, q + V(0, 0, -.100), (0, 0, -1), .036, .006, 'glow', 0x7fd0ff, glow=1, team=1, **T)
        w = K.place(K.slab(K.round_poly([(0, -.045), (.10, .03), (.215, .155), (.205, .175), (.08, .105), (0, .075)], .010), .014, .004, 'wing'), P + V(s * .14, .02, .02), axes=((s, .0, 0), (0, .12, 1), (0, -s, .12 * s)))
        a.add(w, 'hard', blue, paint=lambda v, c: mix(c, lin(0xf2f4f6), (abs(v[:, 0]) > .30) * 1.0), **T)
    # Chin-length bob with a side parting, and a headset.
    skull, hair = K.Scalp(a.body), 0x3a2318
    haircap(a, skull, hair, offset=.010)
    down = lambda az, p: V(p[0] * 2.0 + math.copysign(.12, az), .15 + p[1] * 1.0, -1)
    rows = [(np.linspace(42, 180, 9), 30, down, .185, .052), (-np.linspace(42, 170, 8), 30, down, .185, .052), (np.linspace(35, 175, 8), 52, down, .20, .054), (-np.linspace(35, 165, 7), 52, down, .20, .054)]
    rows += [((14, 24, 34), 47, lambda az, p: V(1.2, -.15, -.55), .135, .040), ((-6, -18, -32), 48, lambda az, p: V(-1.1, -.10, -.75), .15, .042), ((20, 60, 100, 140), 74, lambda az, p: V(p[0] * 3 + .3, p[1] * 1.5, -.3), .15, .052), ((-20, -60, -100, -140), 74, lambda az, p: V(p[0] * 3 - .3, p[1] * 1.5, -.3), .15, .052)]
    locks(a, skull, hair, rows, lift=(.008, .022), droop=.35, stick=.9, paint=lambda v, c: mix(c, lin(0x6b4028), np.clip((v[:, 2] - m['ear'][2]) / .1, 0, 1) * .35))
    headset(a, 0xdfe4ea, blue, skull)
    return a


# ---------------------------------------------------------------- Voi Thép

def voithep(base):
    def big(v, w, a):
        """Broader everywhere, most of all in the shoulders, chest and arms."""
        I, out = K.IDX, v.copy()
        arm = [w[:, [I[n + str(i)] for n in ('upper', 'fore', 'hand', 'elbow', 'wrist')]].sum(1) + w[:, I[f'shoulder{i}']] * .5 for i in (0, 1)]
        for i, s in ((0, -1), (1, 1)): out[:, 0] += s * .045 * np.clip(arm[i], 0, 1)
        body = np.clip(1 - arm[0] - arm[1] - w[:, I['head']] - w[:, I['neck']] * .5, 0, 1)
        out[:, 0] *= 1 + .17 * body
        belly = np.exp(-((v[:, 2] - 1.12) / .17) ** 2) * body
        out[:, 1] += (v[:, 1] - .01) * .16 * body - .030 * belly * (v[:, 1] < 0)
        n = np.zeros(len(v))
        for i, s in ((0, -1), (1, 1)):
            for b0, b1, k in (('shoulder', 'elbow', .20), ('elbow', 'wrist', .18)):
                p, q = a.joint(b0, s), a.joint(b1, s)
                d = unit(q - p)
                t = (v - p) @ d
                near_ = p + d * np.clip(t, 0, np.linalg.norm(q - p))[:, None]
                on = w[:, [I[('upper' if b0 == 'shoulder' else 'fore') + str(i)], I[f'elbow{i}']]].sum(1)
                out += (v - near_) * (k * on)[:, None]
        for n_ in ('shoulder', 'elbow', 'wrist', 'knuckle'): a.j[n_] = a.j[n_] + V(.045, 0, 0)
        a.j['wrist_r'] = a.j['wrist_r'] - V(.045, 0, 0)
        for s in (1, -1): a.hand[s]['W'] = a.hand[s]['W'] + V(s * .045, 0, 0)
        for n_ in ('hip', 'knee', 'ankle', 'toe'): a.j[n_] = a.j[n_] * V(1.10, 1, 1)
        return out
    a = Agent('voithep', base, 1.07, shape=big, face=dict(eyes=1.02, lid=.55, nose=1.18, jaw=.010, chin=.010, cheeks=.003, brow=.009, lips=.001, low=1.0))
    skin, tan, steel, dark = 0xa9714b, 0xb08a4a, 0x545a60, 0x24262a
    m, z0 = a.mark, a.j['neck'][2]
    scar = lambda v, c: mix(c, lin(0xc58a6c), (abs((v[:, 0] - a.eye[0] - .012) + (v[:, 2] - a.eye[2]) * .35) < .0026) * (abs(v[:, 2] - a.eye[2] - .004) < .042) * (v[:, 1] < -.05) * .8)
    head(a, skin, blush=.35, stubble=.55, age=.45, extra=scar)
    eyes(a, 0x7a4d2a)
    lashes(a, width=.0020, wing=0)
    brows(a, 0x14100e, .0135, .0010, rise=.0020, low=.0065, gap=.5)
    moustache(a, 0x14100e, .024, .026, .046)
    skull = K.Scalp(a.body)
    haircap(a, skull, 0x5d4234, offset=.0012)
    legs = K.bvh(trousers(a, 0x4a4438, hem=.255, pockets=0x3c372d))
    boots(a, 0x2a2724, trim=tan, top=.30)
    gloves(a, dark)
    hem = a.j['waist'][2] - .06
    j = jacket(a, 0x3a3d40, hem, .03, offset=.016, ease=.06)
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .02), (0, 0, 1), width=.075, thick=.016, n=36), 'leather', 0x2d2620)
    # Breastplate, belly plates, back plate.
    up = V(0, 0, 1)
    T = dict(bone='torso')
    zc = z0 - .20
    a.add(K.panel(t, K.round_poly([(-.15, -.10), (0, -.135), (.15, -.10), (.19, .05), (.13, .145), (.05, .125), (-.05, .125), (-.13, .145), (-.19, .05)], .016), (0, -.7, zc), (1, 0, 0), up, offset=.010, thick=.022, bevel=.007, bulge=.022, soften=8, reach=.9), 'hard', tan, **T)
    for k in (0, 1): a.add(K.ring(t, (0, 0, zc - .165 - k * .062), (0, 0, 1), width=.050, thick=.013, n=40), 'hard', steel, bone={'torso': .55, 'spine': .45})
    a.add(K.panel(t, K.round_poly([(-.16, -.17), (.16, -.17), (.19, .06), (.11, .14), (-.11, .14), (-.19, .06)], .02), (0, .7, zc), (-1, 0, 0), up, offset=.010, thick=.024, bevel=.007, bulge=.020, soften=8, reach=.9), 'hard', tan, **T)
    for x in (-.065, .065): block(a, V(x, hit(t, (x, .7, zc), (0, -1, 0))[0][1] + .062, zc + .01), (.050, .040, .19), 'metal', steel, **T)
    h, n = hit(K.bvh(a.parts[-6].hi), (0, -.7, zc + .035), (0, 1, 0))
    tusk = [(-.012, -.05), (0, -.062), (.012, -.05), (.020, .012), (.058, -.018), (.050, .018), (.022, .046), (-.022, .046), (-.050, .018), (-.058, -.018), (-.020, .012)]
    a.add(K.panel(K.bvh(a.parts[-6].hi), tusk, (0, -.7, zc + .02), (1, 0, 0), up, offset=.001, thick=.005, bevel=.0015, soften=0, reach=.9), 'glow', 0xffd08a, glow=1, team=1, **T)
    # Collar ring that guards the neck.
    rows = []
    for r, z in ((.128, -.045), (.150, -.03), (.158, .012), (.150, .052), (.140, .054), (.146, .012), (.136, -.02)):
        rows.append([V(r * 1.12 * math.sin(x), a.j['neck'][1] - r * math.cos(x) - .004, z0 + z - .034 * max(0, math.cos(x)) ** 2 * (z > -.03)) for x in np.linspace(0, 2 * math.pi, 33)[:-1]])
    a.add(K.fix_normals(K.loft(rows + [rows[0]], name='gorget')), 'hard', steel, paint=lambda v, c: mix(c, lin(tan), (v[:, 2] + .034 * np.clip((a.j['neck'][1] - .004 - v[:, 1]) / .158, 0, 1) ** 2 > z0 + .012) * 1.0), **T)
    # Pauldrons in three layers.
    for s in (1, -1):
        sh, el = a.joint('shoulder', s), a.joint('elbow', s)
        d, i = unit(el - sh), 1 if s > 0 else 0
        out = unit(V(s * .85, -.10, .55))
        u = unit(-d - out * (-d @ out))
        r = np.cross(u, out)
        for k, (c, w, h_, off, col) in enumerate(((.015, .118, .092, .030, tan), (.105, .108, .062, .020, steel), (.170, .096, .050, .012, tan))):
            a.add(K.panel(t, K.round_poly([(-w, -h_ * .9), (0, -h_ * 1.15), (w, -h_ * .9), (w * 1.05, h_ * .5), (w * .55, h_), (-w * .55, h_), (-w * 1.05, h_ * .5)], .016), sh + d * c + out * .4, r, u, offset=off, thick=.022, bevel=.007, bulge=.020, soften=10, reach=.7, name='pauldron'), 'hard', col, bone={f'upper{i}': .55 if k == 0 else 1, f'shoulder{i}': .45 if k == 0 else 0})
        o = unit(V(s * .4, .35, .1) - d * (V(s * .4, .35, .1) @ d))
        w = a.joint('wrist', s)
        f = unit(w - el)
        o = unit(V(s, -.2, 0) - f * (V(s, -.2, 0) @ f))
        a.add(K.panel(t, K.round_poly([(-.050, -.10), (.050, -.10), (.062, .07), (.030, .115), (-.030, .115), (-.062, .07)], .012), el + (w - el) * .52 + o * .3, np.cross(-f, o), -f, offset=.010, thick=.018, bevel=.005, bulge=.012, soften=6, reach=.5), 'hard', tan, bone=f'fore{i}')
        h_ = .075
        a.add(K.panel(legs, K.round_poly([(-.055, -h_), (.055, -h_), (.066, h_ * .4), (.040, h_), (-.040, h_), (-.066, h_ * .4)], .014), V(a.joint('knee', s)[0], -.6, a.joint('knee', s)[2] + .01), (1, 0, 0), up, offset=.010, thick=.020, bevel=.006, bulge=.016, soften=8, reach=.9), 'hard', tan, bone=f'knee{i}')
        a.add(K.panel(legs, K.round_poly([(-.075, -.10), (.075, -.10), (.085, .07), (-.085, .07)], .016), a.joint('hip', s) + V(s * .5, -.06, -.08), (0, s, 0), up, offset=.010, thick=.018, bevel=.006, bulge=.010, soften=6, reach=.7), 'hard', tan, bone=f'thigh{i}')
    return a


# ---------------------------------------------------------------- Rơ Le

def role(base):
    a = Agent('role', base, .99, face=dict(eyes=1.12, lid=.46, nose=1.10, bridge=.0024, slim=.009, ears=.004, chin=.002, brow=.003, cheeks=.004, hollow=.003, low=.985, smile=.0035))
    skin, yellow, blue, dark = 0xd0986f, 0xe5b022, 0x37475c, 0x25282d
    head(a, skin, blush=.8, stubble=.2, age=.9)
    eyes(a, 0x5f8fb8)
    lashes(a, 0x3a3230, width=.0018, wing=0)
    grey = 0xb9b7b2
    brows(a, 0x8e8b86, .0125, .0040, rise=-.0010, low=.0030)
    moustache(a, grey, .024, .010, .044)
    skull, z0, m = K.Scalp(a.body), a.j['neck'][2], a.mark
    line = ((0, 25, 45, 62, 76, 88, 100, 112, 135, 180), (42, 46, 36, 14, -6, 8, 6, -15, -35, -45))
    haircap(a, skull, 0x94918c, line=line, offset=.006)
    back = lambda az, p: V(p[0] * .8, 1, .25 if abs(az) < 60 else -.35)
    locks(a, skull, grey, [(np.linspace(-44, 44, 7), 50, back, .14, .040), (np.linspace(-80, 80, 7), 66, back, .14, .042), ((60, 80, 100), 28, back, .12, .036), ((-60, -80, -100), 28, back, .12, .036), (np.linspace(120, 240, 6), 40, lambda az, p: V(p[0], .3, -1), .12, .044)], lift=(.006, .010))
    legs = K.bvh(trousers(a, blue, pockets=0x2c394b))
    boots(a, 0x4a3524, trim=yellow)
    gloves(a, 0x6b4a2c)
    hem = a.j['waist'][2] - .05
    trunk = lambda x, y, z: abs(x) < .215
    bands = (z0 - .235, z0 - .195)
    def cloth(v, c):
        body = abs(v[:, 0]) < .215
        c = mix(c, lin(dark), body * (abs(v[:, 0]) > .128) * (v[:, 2] < bands[0]) * 1.0)
        c = mix(c, lin(0xe9edf0), body * (v[:, 2] > bands[0]) * (v[:, 2] < bands[1]) * 1.0)
        for s in (1, -1):
            u = a.on_arm(v, s)
            c = mix(c, lin(0xe9edf0), (v[:, 0] * s > .2) * (u > .02) * (u < .16) * 1.0)
            c = mix(c, lin(blue), (v[:, 0] * s > .2) * (u >= .16) * 1.0)
        return c
    j = jacket(a, yellow, hem, .012, band=dark, offset=.022, ease=.10, paint=cloth, seams=[((0, 0, z), (0, 0, 1), trunk) for z in bands] + [((s * .128, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .2 and z < bands[0]) for s in (1, -1)] + [a.sleeve_cut(s, u) for s in (1, -1) for u in (.02, .16)], over=legs)
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .010), (0, 0, 1), width=.052, thick=.014, n=36), 'leather', 0x5a3c22)
    # Tool belt.
    probe = K.bvh(a.parts[-1].hi)
    for x, size, col in ((38, (.075, .05, .10), 0x6b4a2c), (-38, (.06, .05, .12), 0x6b4a2c), (95, (.09, .06, .12), dark), (-95, (.09, .06, .12), dark), (145, (.09, .05, .09), 0x6b4a2c), (-145, (.09, .05, .09), 0x6b4a2c)):
        d = V(math.sin(math.radians(x)), -math.cos(math.radians(x)), 0)
        h, _ = hit(probe, V(0, 0, hem + .01), d)
        side = np.cross((0, 0, 1), d)
        block(a, h + d * .018 + V(0, 0, -.045), size, 'leather', col, axes=(side, d, (0, 0, 1)), bevel=.009, bone='hips')
        block(a, h + d * .021 + V(0, 0, -.045 + size[2] * .36), (size[0] * 1.06, size[1] * 1.06, .03), 'leather', 0x3b2817, axes=(side, d, (0, 0, 1)), bevel=.006, bone='hips')
    for k, x in enumerate((30, 40, 48)):
        d = V(math.sin(math.radians(x)), -math.cos(math.radians(x)), 0)
        h, _ = hit(probe, V(0, 0, hem + .01), d)
        disc(a, h + d * .02 + V(0, 0, .035), (0, 0, 1), .008, .07, 'rubber' if k % 2 else 'metal', (0xc0392b, 0x9aa3ad, yellow)[k], bone='hips', seg=9)
    # Round goggles pushed up on the forehead.
    for s in (1, -1):
        p, n = skull.point(s * 17, 41)
        n = unit(n + V(0, -.6, 0))
        disc(a, p + n * .020, n, .031, .026, 'metal', 0x8a6a34, bone='head', seg=22)
        disc(a, p + n * .033, n, .024, .005, 'glow', 0xffd25a, bone='head', glow=1, team=1, seg=22)
    pts = [skull.point(x, e)[0] for x, e in zip(np.linspace(38, 322, 11), (38, 34, 28, 22, 17, 15, 17, 22, 28, 34, 38))]
    P = K.smooth_path([q + unit(q - skull.c) * .014 for q in pts], 26)
    a.add(K.sweep(P, K.band(.022, .004), [unit(q - skull.c) for q in P]), 'leather', 0x3b2817, bone='head')
    # Mechanical right arm: a frame of rods, rings and a motor, worn over the sleeve.
    el, w, sh = a.joint('elbow', -1), a.joint('wrist', -1), a.joint('shoulder', -1)
    f = unit(w - el)
    for u, r in ((.18, .052), (.50, .047), (.82, .040)):
        a.add(K.ring(t, el + (w - el) * u, f, width=.030, thick=.012, n=18, reach=.13), 'metal', 0x9aa3ad if u != .5 else yellow, bone='fore0')
    ou = unit(V(-1, -.3, 0) - f * (V(-1, -.3, 0) @ f))
    si = np.cross(f, ou)
    for k in (-1, 0, 1):
        o = unit(ou + si * k * .8)
        a.add(K.tube([el + (w - el) * .14 + o * .066, el + (w - el) * .5 + o * .066, el + (w - el) * .86 + o * .056], .0065, 8, 7), 'metal', 0x6d757e, bone='fore0')
    disc(a, el + ou * .060, ou, .040, .030, 'metal', yellow, bone='elbow0')
    disc(a, el + ou * .077, ou, .022, .008, 'glow', 0xffd25a, bone='elbow0', glow=1, team=1)
    a.add(K.ring(t, sh + (el - sh) * .62, unit(el - sh), width=.036, thick=.012, n=18, reach=.14), 'metal', 0x9aa3ad, bone='upper0')
    a.add(K.tube([sh + (el - sh) * .62 + ou * .075, sh + (el - sh) * .82 + ou * .088, el + ou * .072], .009, 9, 7), 'rubber', dark, bone={'upper0': .7, 'elbow0': .3})
    # Backpack: battery case, copper coil and a tall aerial.
    h, _ = hit(t, (0, .6, z0 - .22), (0, -1, 0))
    P, T = V(0, h[1] + .062, z0 - .22), dict(bone='torso')
    block(a, P, (.25, .115, .30), 'hard', dark, bevel=.016, **T)
    block(a, P + V(0, .055, -.075), (.20, .03, .10), 'hard', yellow, bevel=.008, **T)
    for x in (-.06, 0, .06): block(a, P + V(x, .073, -.075), (.030, .006, .06), 'glow', 0xffd25a, bevel=.002, glow=1, team=1, **T)
    q = P + V(-.055, .035, .11)
    disc(a, q + V(0, 0, .06), (0, 0, 1), .026, .19, 'rubber', 0x17181a, **T)
    for k in range(7): a.add(K.place(K.lathe([(.032, -.006), (.040, -.004), (.040, .004), (.032, .006), (.032, -.006)], 14), q + V(0, 0, .02 + k * .017)), 'metal', 0xb86a35, **T)
    a.add(K.place(K.lathe([(0, -.020), (.022, -.014), (.028, 0), (.022, .014), (0, .020)], 14), q + V(0, 0, .172)), 'metal', 0xc8ccd0, **T)
    a.add(K.tube([P + V(.09, .02, .13), P + V(.095, .03, .33), P + V(.105, .05, .55)], .0045, 9, 6), 'metal', 0x3a3e44, **T)
    a.add(K.place(K.lathe([(0, -.009), (.009, 0), (0, .009)], 8), P + V(.105, .05, .555)), 'glow', 0xff5a3a, glow=1, **T)
    for s in (1, -1): a.add(K.strap(t, [V(s * .085, .14, z0 - .10), V(s * .10, .02, z0 - .035), V(s * .10, -.12, z0 - .10), V(s * .12, -.12, z0 - .26), V(s * .14, .04, z0 - .32)], .038, .007), 'leather', dark)
    return a


# ---------------------------------------------------------------- Hoả Hổ

def hoaho(base):
    a = Agent('hoaho', base, 1.02, face=dict(eyes=1.10, lid=.66, tilt=.0034, nose=1.04, bridge=.0010, jaw=.007, chin=.009, brow=.009, cheeks=.004, hollow=.004, low=.975, smile=-.0024))
    skin, red, black, ash = 0xc08a62, 0xcf3f28, 0x1f1e20, 0x4a4541
    m, z0 = a.mark, a.j['neck'][2]
    def tiger(v, c):
        k = np.zeros(len(v))
        for s in (1, -1):
            for i, (z, sl) in enumerate(((-.006, .30), (-.024, .10), (-.042, -.12))):
                u = v[:, 0] * s
                k += (abs(v[:, 2] - (a.eye[2] - .020 + z + (u - .05) * sl)) < .0055 * np.clip((u - .030) / .035, 0, 1)) * (u > .030) * (v[:, 1] < .0) * (u < .09)
        for z, wd in ((.030, .016), (.042, .022), (.054, .015)): k += (abs(v[:, 2] - (m['brow'][2] + z - .02 + abs(v[:, 0]) * .35)) < .0036) * (abs(v[:, 0]) < wd) * (v[:, 1] < 0)
        return mix(c, lin(0x9c2416), np.clip(k, 0, 1) * .92)
    head(a, skin, blush=.3, stubble=.65, age=.25, extra=tiger)
    eyes(a, 0xe07a1c)
    lashes(a, width=.0024, wing=.0015)
    brows(a, 0x120e0c, .0135, .0005, rise=.0105, low=.0085)
    skull, ink = K.Scalp(a.body), 0x181210
    haircap(a, skull, ink, fade=lambda v, c: mix(c, lin(skin) * .5, .55 * np.clip((38 - skull.angles(v)[1]) / 30, 0, 1)))
    knot = skull.point(180, 74)[0] + V(0, .012, .022)
    def to_knot(az, p): return knot - p
    locks(a, skull, ink, [(np.linspace(-58, 58, 9), 42, to_knot, .16, .036), (np.linspace(75, 285, 11), 40, to_knot, .125, .038), (np.linspace(-90, 90, 6), 62, to_knot, .11, .036)], lift=(.004, .014), stick=.95)
    a.add(K.place(K.lathe([(0, -.030), (.024, -.022), (.034, 0), (.026, .022), (0, .030)], 14), knot + V(0, .012, .022), rot=(-.5, 0, 0)), 'hair', ink, bone='head')
    a.add(K.place(K.lathe([(.024, -.007), (.032, -.004), (.032, .004), (.024, .007), (.024, -.007)], 14), knot + V(0, .002, -.002), rot=(-.5, 0, 0)), 'leather', red, bone='head')
    for k in range(6):
        d = V(math.sin(k * 1.05), .5 + math.cos(k * 1.05), .9)
        q = knot + V(0, .014, .034)
        a.add(K.clump(K.smooth_path([q, q + d * .035, q + d * .055 + V(0, .025, -.012)], 6), np.tile(unit(V(d[0], -1, 1)), (6, 1)), .026, .5), 'hair', ink, bone='head')
    legs = K.bvh(trousers(a, black, hem=.245, pockets=0x2a292b))
    boots(a, 0x2a1f1a, trim=red, top=.29)
    gloves(a, 0x2a2422)
    hem = a.j['waist'][2] - .05
    trunk = lambda x, y, z: abs(x) < .22
    def cloth(v, c):
        for s in (1, -1):
            u = a.on_arm(v, s)
            c = mix(c, lin(black), (v[:, 0] * s > .2) * (u > .35) * 1.0)
            for k in range(3): c = mix(c, lin(black), (v[:, 0] * s > .19) * (abs(u + .75 - k * .24 - (v[:, 1] * 1.6)) < .045 * np.clip((v[:, 1] + .02) / -.05 + 1.2, 0, 1)) * 1.0)
        return mix(c, lin(black), (abs(v[:, 0]) < .055) * (v[:, 1] < 0) * (v[:, 2] < z0 - .05) * 1.0)
    front = lambda x, y, z: abs(x) < .1 and y < 0 and z < z0 - .04
    j = jacket(a, red, hem, .014, band=black, offset=.020, ease=.09, paint=cloth, seams=[((s * .055, 0, 0), (1, 0, 0), front) for s in (1, -1)] + [a.sleeve_cut(s, .35) for s in (1, -1)])
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .02), (0, 0, 1), width=.055, thick=.012, n=36), 'leather', 0x33251c)
    h, n = hit(K.bvh(a.parts[-1].hi), (0, -.6, hem + .02), (0, 1, 0))
    block(a, h + V(0, -.006, 0), (.06, .014, .05), 'metal', 0xb08a4a, bone='hips')
    # Coat tails split at the front and the back, edges scorched black.
    edge = lambda v, c: mix(c, lin(black), (v[:, 2] < a.j['hip'][2] - .235 + .028 * np.sin(np.arctan2(v[:, 0], v[:, 1]) * 26)) * 1.0)
    for lo_, hi_ in ((38, 172), (188, 322)):
        drapery(a, K.bvh(K.join([K.copy(a.parts[i].hi, 'x') for i in range(len(a.parts)) if a.parts[i].hi.name.startswith(('jacket', 'trousers'))], f'probe{lo_}')), hem + .015, a.j['hip'][2] - .30, (lo_, hi_), flare=.07, folds=(11, .009), cols=34, rows=11, lift=.012, color=red, paint=edge, lo=560)
        bpy.data.objects[f'probe{lo_}'].hide_render = True
    # Respirator hanging at the collar.
    h, n = hit(t, (0, -.6, z0 - .085), (0, 1, 0))
    q, T = h + V(0, -.034, 0), dict(bone='torso')
    a.add(K.place(K.lathe([(0, -.030), (.030, -.026), (.044, -.004), (.040, .018), (.026, .030), (0, .032)], 18), q, axes=((1, 0, 0), (0, 0, 1), (0, -1, 0))), 'rubber', black, **T)
    for s in (1, -1):
        disc(a, q + V(s * .046, -.014, -.012), (s * .8, -.6, -.2), .024, .026, 'metal', ash, **T)
        disc(a, q + V(s * .057, -.023, -.015), (s * .8, -.6, -.2), .017, .004, 'hard', red, **T)
        a.add(K.strap(t, [V(s * .045, -.2, z0 - .075), V(s * .085, -.05, z0 - .012), V(s * .05, .09, z0 + .005)], .016, .004), 'rubber', black)
    # Bandolier with round grenades.
    path = [V(.14, -.12, z0 - .07), V(.03, -.24, z0 - .21), V(-.10, -.22, z0 - .33), V(-.16, -.04, z0 - .38)]
    a.add(K.strap(t, path, .046, .007, n=26), 'leather', 0x33251c, bone='torso')
    p = K.smooth_path(path, 9)
    for k in (3, 4, 5, 6):
        h, n = hit(t, p[k] + V(0, -.2, 0), (0, 1, 0))
        a.add(K.place(K.lathe([(0, -.028), (.018, -.022), (.026, 0), (.018, .022), (.009, .027), (.009, .036), (0, .037)], 12), h + n * .030, axes=((1, 0, 0), np.cross((.35, 0, .94), (1, 0, 0)), (.35, 0, .94))), 'hard', 0x55603a, **T)
        block(a, h + n * .032 + V(.012, 0, .034), (.010, .006, .034), 'metal', 0xb9b2a4, bevel=.0015, **T)
    # Two fuel tanks with a hose over the shoulder.
    h, _ = hit(t, (0, .6, z0 - .22), (0, -1, 0))
    P = V(0, h[1] + .068, z0 - .20)
    for s in (1, -1):
        c = P + V(s * .072, 0, 0)
        tank = K.lathe([(0, -.185), (.036, -.178), (.060, -.150), (.064, -.12), (.064, .11), (.060, .14), (.036, .168), (.016, .172), (.016, .19), (0, .19)], 20, 'tank')
        a.add(K.place(tank, c), 'metal', red, paint=lambda v, k_, c=c: mix(mix(k_, lin(0xe8e0d0), (abs((v - c)[:, 2] - .03) < .022) * 1.0), lin(ash), ((v - c)[:, 2] > .145) * 1.0), **T)
        for z in (-.10, .10): a.add(K.place(K.lathe([(.064, -.011), (.069, -.009), (.069, .009), (.064, .011)], 20), c + V(0, 0, z)), 'rubber', black, **T)
    disc(a, P + V(0, .052, .03), (0, 1, 0), .024, .020, 'metal', 0xb08a4a, **T)
    disc(a, P + V(0, .064, .03), (0, 1, 0), .017, .004, 'glow', 0xff8a3a, glow=1, team=1, **T)
    a.add(K.tube([P + V(-.072, 0, .185), P + V(-.10, -.02, .225), V(-.115, .02, z0 + .03), V(-.125, -.12, z0 - .09), V(-.15, -.13, z0 - .25)], .010, 22, 8), 'rubber', black, **T)
    for s in (1, -1): a.add(K.strap(t, [V(s * .08, .13, z0 - .10), V(s * .105, .02, z0 - .035), V(s * .115, -.12, z0 - .11), V(s * .15, -.04, z0 - .30)], .034, .006), 'leather', black)
    return a


# ---------------------------------------------------------------- Sương

def suong(base):
    a = Agent('suong', base, 1.02, face=dict(eyes=1.36, lid=.60, tilt=.0022, slim=.013, chin=.002, nose=.84, bridge=.0024, ears=.010, lips=.0016, cheeks=.0030, low=.90, smile=.0016, seam=.0034, sculpt=mist_face))
    skin, white, ice, slate = 0xefc6ae, 0xe9eef3, 0x79c4e6, 0x3a4656
    m, z0 = a.mark, a.j['neck'][2]
    head(a, skin, lip=0xc27583, shade=0xc9aab0, blush=.8, shut=True, extra=painted_brows(a, 0x8d8f9c))
    eyes(a, 0x7fd0f5, inward=.10)
    lashes(a, 0x39404c, width=.0032, wing=.0024)
    skull, silver = K.Scalp(a.body), 0xf4f9fe
    haircap(a, skull, 0xdfe8f2, offset=.003, lo=330)
    legs = K.bvh(trousers(a, slate, loose=.010, ease=.08, hem=.315))
    boots(a, 0xdfe5ea, trim=ice, top=.36)
    gloves(a, slate)
    hem = a.j['waist'][2] - .02
    def cloth(v, c):
        c = mix(c, lin(ice), (abs(v[:, 0]) < .022) * (v[:, 1] < 0) * 1.0)
        for s in (1, -1): c = mix(c, lin(ice), (v[:, 0] * s > .17) * (a.on_arm(v, s) > .70) * 1.0)
        return c
    j = jacket(a, white, hem, .055, offset=.014, ease=.06, paint=cloth, seams=[((s * .022, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .06 and y < 0) for s in (1, -1)] + [a.sleeve_cut(s, .70) for s in (1, -1)])
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .025), (0, 0, 1), width=.050, thick=.013, n=48), 'leather', slate)
    h, n = hit(K.bvh(a.parts[-1].hi), (0, -.6, hem + .025), (0, 1, 0))
    a.add(K.place(K.lathe([(0, -.012), (.026, 0), (0, .014)], 6), h, axes=((1, 0, 0), (0, 0, 1), n)), 'glow', ice, bone='hips', glow=.8, team=1)
    # Long coat, open in front, with an ice-blue lining and border.
    both_ = K.join([K.copy(p.hi, 'x') for p in a.parts if p.hi.name.startswith(('jacket', 'trousers'))], 'probe')
    both_.hide_render = True
    low = a.j['knee'][2] - .10
    border_ = lambda v, c: mix(c, lin(ice), (v[:, 2] < low + .035 + .02 * np.cos(np.arctan2(v[:, 0], v[:, 1]) * 2)) * 1.0)
    drapery(a, K.bvh(both_), hem + .012, lambda x: low + .10 * max(0, math.cos(math.radians(x))) ** 2, (32, 328), flare=.12, folds=(12, .012), cols=76, rows=18, lift=.023, color=white, paint=border_, lo=1500, tuck=True)
    # The trousers shrink back where the coat hides them, so a lifted knee does not push through it.
    for p in a.parts:
        if not p.hi.name.startswith('trousers'): continue
        for o in (p.hi, p.lo):
            v = K.coords(o)
            round_ = np.degrees(np.arctan2(abs(v[:, 0]), -v[:, 1]))
            hide = smoothstep(36, 56, round_) * smoothstep(a.j['hip'][2] - .26, a.j['hip'][2] - .14, v[:, 2]) * (1 - smoothstep(hem - .03, hem, v[:, 2]))
            K.set_coords(o, v - K.normals(o) * (.030 * hide)[:, None])
    # Soft standing collar, open in front, low enough behind for the hair to fall over it.
    rows, ny = [], a.j['neck'][1]
    for r, z in ((.080, -.040), (.079, -.012), (.081, .014), (.087, .036), (.091, .040), (.095, .034), (.092, .012), (.090, -.012), (.092, -.042)):
        rows.append([V(r * math.sin(x), ny - r * math.cos(x) * 1.04 + .004, z0 + z - .030 * max(0, math.cos(x)) ** 1.5) for x in np.linspace(math.radians(30), math.radians(330), 40)])
    c = K.fix_normals(K.loft(rows + [rows[0]], closed=False, name='collar'))
    a.add(c, 'cloth', white, lo=330, paint=lambda v, k: mix(k, lin(ice), (np.linalg.norm((v - V(0, ny + .004, 0))[:, :2], axis=1) < .0875) * (v[:, 2] > z0 - .045) * 1.0), bone={'torso': .75, 'neck': .25})
    # Crystals growing from the left shoulder.
    sh, el = a.joint('shoulder', 1), a.joint('elbow', 1)
    d = unit(el - sh)
    out = unit(V(.75, -.10, .65))
    B = {'upper1': .5, 'shoulder1': .5}
    u = unit(-d - out * (-d @ out))
    a.add(K.panel(t, K.round_poly([(-.062, -.07), (0, -.09), (.062, -.07), (.068, .03), (.030, .065), (-.030, .065), (-.068, .03)], .012), sh + d * .04 + out * .3, np.cross(u, out), u, offset=.010, thick=.012, bevel=.004, bulge=.010, reach=.5), 'hard', slate, bone=B)
    for (x, y, l, r, tx, ty) in ((0, .01, .135, .026, .1, .35), (.032, -.018, .095, .020, .55, .1), (-.034, -.012, .100, .021, -.5, .2), (.012, -.050, .070, .017, .2, -.45), (-.012, .045, .080, .017, -.15, .75), (.040, .030, .062, .014, .8, .6)):
        rt = np.cross(u, out)
        ax = unit(out + rt * tx + u * ty)
        p, _ = hit(t, sh + d * .04 + rt * x + u * y + out * .3, -out)
        sx = unit(np.cross(ax, (0, 1, .2)))
        a.add(K.place(K.lathe([(r * .8, -.01), (r, l * .55), (0, l)], 6, 'crystal'), p + out * .012, axes=(sx, np.cross(ax, sx), ax)), 'glow', 0xa8e4ff, bone=B, glow=.55, team=.6)
    man = K.bvh(K.join([K.copy(p.hi, 'x') for p in a.parts if p.hi.name.startswith(('jacket', 'collar'))], 'probe2'))
    bpy.data.objects['probe2'].hide_render = True
    mist_hair(a, skull, man, silver, ice)
    return a


def painted_brows(a, color, wide=.0031, arch=.0040, drop=.0012, long=.037):
    """Soft brows drawn on the skin: full near the nose, thin at the temple."""
    m = a.mark['brow']
    def f(v, c):
        t = (abs(v[:, 0]) / a.scale - .0125) / long
        k = np.clip(t, 0, 1)
        z = v[:, 2] - (m[2] - drop + arch * np.sin(k * math.pi * .85) - .0030 * np.maximum(0, k - .7) / .3)
        half = wide * (1 - .72 * k ** 1.8)
        hairs = .86 + .14 * np.sin(v[:, 0] * 2600 + z * 1500)
        return mix(c, lin(color), smoothstep(-.10, .10, t) * (1 - smoothstep(.93, 1.04, t)) * (1 - smoothstep(half * .55, half * 1.25, abs(z))) * (v[:, 1] < -.05) * hairs * .88)
    return f


def mist_face(v, G, m, eye):
    """A soft oval: rounder cheeks, a small chin, a short upper lip and a light nose."""
    k = G(m['mouth'] * V(0, 1, 1), (.036, .05, .013))
    v[:, 0] -= v[:, 0] * .15 * k
    v[:, 2] += .0036 * k
    m['corner'][0] *= .87
    for n in ('mouth', 'corner'): m[n][2] += .0036
    for s in (1, -1):
        S = V(s, 1, 1)
        v[:, 0] -= s * .0055 * G(m['chin'] * V(0, 1, 1) + V(s * .034, .012, .004), (.020, .04, .024))          # corners of the chin
        v[:, 1] -= .0040 * G(m['cheek'] * S + V(-s * .012, 0, -.020), (.022, .04, .022))                       # full under the cheekbone
        v[:, 1] += .0020 * G(eye * S + V(s * .004, 0, .024), (.024, .04, .010))                                # a flatter brow ridge
        v[:, 0] -= s * .0016 * G(m['nose'] * V(0, 1, 1) + V(s * .013, .012, -.006), (.007, .02, .009))         # smaller wings of the nose
    v[:, 2] += .0050 * G(m['nose'] + V(0, .004, -.006), (.020, .03, .013))                                     # a short nose, tip a little up
    v[:, 1] += .0020 * G(m['nose'] + V(0, .004, .016), (.012, .03, .012))
    v[:, 1] -= .0014 * G(m['mouth'] + V(0, 0, .005), (.010, .03, .005)) + .0020 * G(m['mouth'] + V(0, 0, -.006), (.012, .03, .006))
    v[:, 1] -= .0030 * G(V(0, eye[1], eye[2] + .055), (.045, .05, .030))                                       # rounded forehead


def mist_hair(a, skull, man, silver, ice):
    """Long hair with a side parting: one unbroken sheet from the parting down the back, and loose locks round the face."""
    z0, ny, up = a.j['neck'][2], a.j['neck'][1], 21
    way = lambda az, el: V(math.sin(math.radians(az)) * math.cos(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)))
    def onto(d, lift):
        d = unit(d)
        h, _, _, _ = skull.tree.ray_cast(Vector(skull.c + d * .4), Vector(-d), .4)
        return np.array(h) + d * lift
    part = K.smooth_path([way(17, 50), way(19, 68), way(40, 84), way(180, 76)], 41)
    bone = lambda v: (lambda o, t: (o.__setitem__((slice(None), K.IDX['head']), t), o.__setitem__((slice(None), K.IDX['torso']), 1 - t), o)[2])(np.zeros((len(v), len(K.BONES))), smoothstep(z0 - .05, z0 + .07, v[:, 2]))
    cold = lambda v, c: mix(c, lin(ice), smoothstep(z0 - .10, z0 - .34, v[:, 2]) * .7)
    cols, rows = 145, 46
    A = np.linspace(-1, 1, cols)                    # -1 the edge at their right temple, 0 the middle of the back, 1 the left temple
    tuft = lambda x, n, seed: (lambda i: (lambda r: (r[i % 97], abs((x * n) % 1 - .5) * 2))(np.random.default_rng(seed).random(97)))(int(math.floor(x * n)))
    paths = []
    for u in A:
        s, k = (1 if u >= 0 else -1), abs(u)        # k: 0 back .. 1 temple
        az = 180 - 116 * k
        root = V(*(np.interp((1 - k ** .8) * 40, np.arange(41), part[:, i]) for i in range(3)))
        end = way(s * az, 8 - 4 * k)
        P = []
        for t in np.linspace(0, 1, 7):
            P.append(onto(root * (1 - t) + end * t + unit(root + end) * .25 * math.sin(math.pi * t), (.020 - .007 * k ** 2) * math.sin(math.pi * min(1, t * .62 + .06)) + (.0005 if t == 0 else 0)))
        # Below the ears everything gathers behind the neck and hangs down the back.
        rnd, edge = tuft(u + 2, 9, 4)
        bottom = z0 - .33 + .10 * k ** 2 + .045 * edge + .030 * rnd
        top = P[-1][2]
        for i, z in enumerate(np.linspace(top, bottom, 10)[1:]):
            f = smoothstep(top, z0 + .02, z)
            g = (180 - s * (1 - f) * (180 - az) - s * f * 62 * k)
            d = V(math.sin(math.radians(g)), -math.cos(math.radians(g)), 0)
            c0 = V(0, ny + .004, z)
            r = 0
            for tree in (man, a.tree):
                h, _, _, dist = tree.ray_cast(Vector(c0 + d * .45), Vector(-d), .45)
                if h is not None and (tree is man or z > z0 - .02): r = max(r, .45 - dist)
            P.append(c0 + d * (max(r, .082) + .017))
        # A strand never dives back in under a wider place faster than hair can fall.
        paths.append(K.smooth_path(P, rows))
    G_ = np.array(paths)                            # cols x rows x 3
    for _ in range(5):
        G_[1:-1] = G_[:-2] * .25 + G_[1:-1] * .5 + G_[2:] * .25
        G_[:, 1:-1] = G_[:, :-2] * .25 + G_[:, 1:-1] * .5 + G_[:, 2:] * .25
    du, dt = np.gradient(G_, axis=0), np.gradient(G_, axis=1)
    N = np.cross(du, dt)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    if N[cols // 2, rows // 2][1] < 0: N = -N
    # At the parting the strands start on top of each other, so the way out comes from the skull there.
    away = G_ - skull.c
    away /= np.linalg.norm(away, axis=2, keepdims=True)
    by = smoothstep(.02, .14, np.linspace(0, 1, rows))[None, :, None]
    N = away * (1 - by) + N * by
    N /= np.linalg.norm(N, axis=2, keepdims=True)
    T = np.linspace(0, 1, rows)
    # Bundles of strands: rounded ridges that wander a little on their way down, coarse ones and fine ones.
    ridge = lambda n, wob, ph: np.abs(np.sin(np.pi * (n * A[:, None] / 2 + wob * np.sin(T[None] * 5 + A[:, None] * 7 + ph)))) ** .75
    H = (ridge(17, .20, 0) * .0066 + ridge(43, .28, 1.7) * .0016) * smoothstep(0, .16, T)[None]
    H = H * (1 - .75 * smoothstep(.45, .85, abs(A))[:, None] * (1 - smoothstep(.10, .36, T))[None])          # flat where the front locks lie on it
    out = G_ + N * H[..., None]
    fade = np.clip((1 - T) / .14, .12, 1)[None, :, None] * np.clip((1 - abs(A)) / .06, .25, 1)[:, None, None]
    inn = G_ - N * .011 * fade
    out = G_ + (out - G_) * np.clip((1 - T) / .10, .1, 1)[None, :, None]
    ring = [list(out[:, r]) + list(inn[::-1, r]) for r in range(rows)]
    o = K.loft(ring, closed=True, caps=(True, True), name='mane')
    if (K.normals(o)[[(rows // 2) * 2 * cols + c for c in range(20, cols - 20)]] * N[20:cols - 20, rows // 2]).sum() < 0: o.data.flip_normals()
    # Which way the strands run, for the streaks.
    lay, wide = o.data.uv_layers.new(name='strip').data, 2 * cols
    at = np.empty(len(o.data.loops), int)
    o.data.loops.foreach_get('vertex_index', at)
    c_ = np.where(at % wide < cols, at % wide, wide - 1 - at % wide)
    lay.foreach_set('uv', np.stack([at // wide / (rows - 1) * .55, c_ / (cols - 1) * 6], 1).ravel())
    a.add(o, 'hair', silver, lo=1750, weights=bone, paint=cold)
    a.parts[-1].cast, a.parts[-1].cage = False, .035

    strands = [(-1, 0), (-.80, .40), (-.52, .40), (-.24, .70), (.06, .58), (.36, .72), (.62, .42), (.84, .40), (1, 0), (0, -.35)]
    def lock(pts, width, thick=.36, tip=.05, belly=.42, root=.26, n=19):
        P = K.smooth_path(pts, n)
        nn = np.array([unit((p - V(0, skull.c[1] + .01, min(p[2], skull.c[2]))) * V(1, 1, .8)) for p in P])
        t = np.linspace(0, 1, n)
        k = np.where(t < belly, root + (1 - root) * np.sin(np.minimum(t / belly, 1) * math.pi / 2) ** .8, 1 - (1 - tip) * (np.maximum(t - belly, 0) / (1 - belly)) ** 1.8) * width / 2
        a.add(K.sweep(P, [(x, y * thick) for x, y in strands], nn, [(q, q) for q in k], name='lock'), 'hair', silver, weights=bone, paint=cold)
    S, m = skull, a.mark
    def fringe(s, az0, el0, over, temple, low, width, fwd):
        """From the parting over the forehead (over: azimuth, elevation), past the temple and down beside the cheek to height low."""
        P = [onto(way(az0, el0), .002), onto(way(*over), .020), onto(way(s * temple[0], temple[1]), .017)]
        x, y, z = P[-1]
        for t in (.33, .66, 1.0): P.append(V(x + s * (.006 * math.sin(t * 2.6) - .016 * t ** 2), y - fwd * math.sin(t * math.pi * .8) + .010 * t, z + (low - z) * t))
        lock(P, width)
    chin = m['chin'][2]
    fringe(-1, 17, 55, (-14, 46), (60, 20), chin - .030, .054, .012)
    fringe(-1, 18, 63, (-20, 53), (70, 22), chin - .055, .052, .004)
    fringe(-1, 17, 49, (-12, 39), (47, 23), m['mouth'][2] + .006, .042, .010)
    fringe(1, 19, 55, (36, 45), (62, 20), chin - .035, .044, .010)
    fringe(1, 20, 63, (42, 51), (72, 22), chin - .060, .048, .003)
    fringe(1, 18, 49, (32, 38), (50, 24), m['nose'][2] - .006, .034, .009)


# ---------------------------------------------------------------- Sen

def sen(base):
    a = Agent('sen', base, .98, face=dict(eyes=1.42, lid=.12, tilt=.0006, slim=.010, nose=.80, bridge=.0030, lips=.0014, cheeks=.0010, low=.90, smile=.0042))
    skin, teal, white, ink = 0xe0ae8a, 0x2fb3a4, 0xf0f4f3, 0x2b3a40
    m, z0 = a.mark, a.j['neck'][2]
    head(a, skin, lip=0xc4686e, blush=1.1, shade=0xb98a7c)
    eyes(a, 0x8a5a34)
    lashes(a, width=.0036, wing=.0040)
    brows(a, 0x1a1412, .0072, .0034, rise=-.0012, low=.0025)
    legs = K.bvh(trousers(a, ink, loose=.012, ease=.09))
    boots(a, 0xe4e9e8, trim=teal, sole=0x24484a, top=.27)
    gloves(a, 0x2a8f84)
    hem = a.j['waist'][2] + .01
    yoke = z0 - .265
    trunk = lambda x, y, z: abs(x) < .195
    def cloth(v, c):
        c = mix(c, lin(teal), (abs(v[:, 0]) < .195) * (v[:, 2] < yoke) * (abs(v[:, 0]) > .085) * 1.0)
        for s in (1, -1):
            u = a.on_arm(v, s)
            c = mix(c, lin(teal), (v[:, 0] * s > .17) * (u > .30) * (u < .40) * 1.0)
        return c
    j = jacket(a, white, hem, .012, band=0x2f4a4e, offset=.016, ease=.08, paint=cloth, seams=[((0, 0, yoke), (0, 0, 1), trunk)] + [((s * .085, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .16 and z < yoke) for s in (1, -1)] + [a.sleeve_cut(s, u) for s in (1, -1) for u in (.30, .40)])
    t = K.bvh(j)
    a.add(K.ring(t, (0, 0, hem + .012), (0, 0, 1), width=.040, thick=.007, n=36), 'leather', ink)
    # Long split panels, front and back, like an áo dài.
    both_ = K.join([K.copy(p.hi, 'x') for p in a.parts if p.hi.name.startswith(('jacket', 'trousers'))], 'probe')
    both_.hide_render = True
    b, low = K.bvh(both_), a.j['knee'][2] - .06
    petal = lambda v, c: mix(c, lin(teal), np.clip((low + .20 - v[:, 2]) / .20, 0, 1) ** 1.3)
    for x0, x1 in ((-46, 46), (132, 228)):
        mid = (x0 + x1) / 2
        drapery(a, b, hem + .01, lambda x, mid=mid: low - .05 * math.cos(math.radians((x - mid) * 1.9)), (x0, x1), flare=.05, folds=(6, .006), cols=26, rows=16, lift=.012, color=white, paint=petal, lo=430)
    # Cross-body strap and pouch with a lotus badge.
    a.add(K.strap(t, [V(.10, -.10, z0 - .05), V(.0, -.2, z0 - .22), V(-.13, -.10, hem + .05), V(-.10, .10, hem + .05), V(.02, .16, z0 - .22), V(.11, .08, z0 - .05)], .030, .005, closed=True, n=40), 'leather', ink)
    def lotus(at, n, size, bone, glow=1):
        n = unit(n)
        up = unit(V(0, 0, 1) - n * n[2])
        r = np.cross(up, n)
        for x, l, w in ((0, 1, .42), (.62, .92, .40), (-.62, .92, .40), (1.15, .78, .34), (-1.15, .78, .34)):
            d, e = r * math.sin(x) + up * math.cos(x), r * math.cos(x) - up * math.sin(x)
            o = K.slab([(0, 0), (w * .5, .42), (w * .42, .70), (0, 1), (-w * .42, .70), (-w * .5, .42)], .10, .02, 'petal')
            a.add(K.place(o, at + n * (.004 - abs(x) * .001), axes=(e, d, n), scale=(size, size * l, size)), 'glow', 0xff9ec0, bone=bone, glow=glow, team=0)
    h, n = hit(t, (-.055, -.6, z0 - .11), (0, 1, 0))
    lotus(h + n * .004 - V(0, 0, .016), n, .040, 'torso', .7)
    h, n = hit(legs, (0, -.02, hem - .075), (-1, 0, 0))
    block(a, h + V(-.030, 0, 0), (.055, .11, .12), 'cloth', white, bevel=.012, bone='hips')
    block(a, h + V(-.060, 0, 0), (.008, .062, .018), 'glow', teal, bevel=.002, bone='hips', glow=1, team=1)
    block(a, h + V(-.060, 0, 0), (.008, .018, .062), 'glow', teal, bevel=.002, bone='hips', glow=1, team=1)
    # Backpack with two canisters of mist.
    h, _ = hit(t, (0, .6, z0 - .21), (0, -1, 0))
    P, T = V(0, h[1] + .045, z0 - .20), dict(bone='torso')
    block(a, P, (.20, .080, .25), 'hard', white, bevel=.022, **T)
    block(a, P + V(0, .040, .045), (.10, .012, .026), 'glow', teal, bevel=.004, glow=1, team=1, **T)
    block(a, P + V(0, .040, .045), (.026, .012, .10), 'glow', teal, bevel=.004, glow=1, team=1, **T)
    for s in (1, -1):
        q = P + V(s * .118, .005, -.01)
        a.add(K.place(K.lathe([(0, -.13), (.026, -.127), (.032, -.115), (.032, -.075)], 16), q), 'metal', 0x9fb0b2, **T)
        a.add(K.place(K.lathe([(.029, -.078), (.029, .078)], 16), q), 'glow', 0x6fe8d8, glow=.6, team=.5, **T)
        a.add(K.place(K.lathe([(.032, .075), (.032, .105), (.024, .122), (.010, .126), (.010, .14), (0, .14)], 16), q), 'metal', 0x9fb0b2, **T)
        a.add(K.strap(t, [V(s * .075, .13, z0 - .09), V(s * .088, .0, z0 - .025), V(s * .10, -.12, z0 - .11), V(s * .13, .0, z0 - .28)], .026, .006), 'leather', ink)
    # Black hair in a bun with a lotus pin, loose strands at the temples.
    skull, ink_h = K.Scalp(a.body), 0x1a1516
    haircap(a, skull, ink_h, offset=.008)
    knot = skull.point(180, 48)[0] + V(0, .022, .012)
    to_knot = lambda az, p: knot - p
    locks(a, skull, ink_h, [(np.linspace(-50, 50, 8), 42, to_knot, .19, .042), (np.linspace(70, 290, 12), 22, to_knot, .14, .042), (np.linspace(-100, 100, 7), 64, to_knot, .15, .044)], lift=(.006, .014), stick=.95)
    a.add(K.place(K.lathe([(0, -.040), (.030, -.030), (.046, 0), (.034, .028), (0, .038)], 18), knot + V(0, .018, .012), rot=(-1.0, 0, 0)), 'hair', ink_h, bone='head')
    for k in range(5):
        A = np.linspace(k * 1.25, k * 1.25 + 2.6, 9)
        pts = np.array([knot + V(0, .024, .016) + V(math.cos(x) * .040, math.sin(x) * .018 + .010, math.sin(x) * .040) for x in A])
        a.add(K.clump(pts, np.array([unit(p - knot) for p in pts]), .032, .5, tip=.3), 'hair', ink_h, bone='head')
    lotus(knot + V(.044, .004, .020), (.9, -.35, .3), .050, 'head', .7)
    locks(a, skull, ink_h, [((52,), 40, lambda az, p: V(.35, -.10, -1), .20, .020), ((-52,), 40, lambda az, p: V(-.35, -.10, -1), .20, .020), ((-10, 8, 24), 46, lambda az, p: V(.9 if az > 0 else -.9, -.05, -.9), .11, .030)], lift=(.006, .012), droop=.2)
    headset(a, white, teal, skull)
    return a


# ---------------------------------------------------------------- Cồng

def brocade(name, ground, main, second, light, scale=1):
    """A woven band in the manner of the Central Highlands: rows of diamonds, zigzags and stripes."""
    h, w = 32, 32
    p = np.zeros((h, w, 3)) + np.array(ground)
    y, x = np.mgrid[0:h, 0:w]
    u, v = abs(x - 15.5), abs(y - 15.5)
    d = u + v
    p[(d < 11.5) & (d > 8)] = main
    p[(d < 5.5)] = second
    p[(d < 2.5)] = light
    zig = abs((x % 8) - 3.5)
    for y0 in (4, 24): p[(y - y0 - zig >= 0) & (y - y0 - zig < 2) & (d >= 11.5)] = light
    p[(y < 2) | (y > 29)] = main
    p[(y == 2) | (y == 29)] = second
    from agentbuild import pattern
    return pattern(name, p, scale)


def cong(base):
    a = Agent('cong', base, 1.01, face=dict(eyes=1.14, lid=.46, tilt=.0014, nose=1.08, bridge=.0008, jaw=.003, chin=.005, cheeks=.005, brow=.004, lips=.0018, hollow=.002, low=.965, smile=.0044))
    skin, rose, indigo, bronze = 0xa86f48, 0xd6588a, 0x232a4a, 0xc08a3e
    m, z0 = a.mark, a.j['neck'][2]
    def gold(v, c):
        k = 0
        for s in (1, -1):
            for i in range(4): k = k + (np.hypot(v[:, 0] - s * (a.eye[0] - .010 + i * .0085), v[:, 2] - a.eye[2] + .0185 - i * .0012) < .0017)
        k = k + (abs(v[:, 0]) < .0024) * (v[:, 2] < a.mark['mouth'][2] - .010) * (v[:, 2] > a.mark['chin'][2] - .012)
        return mix(c, lin(0xf0b955), np.clip(k, 0, 1) * (v[:, 1] < -.04) * .95)
    head(a, skin, blush=.35, stubble=.35, lip=0x9a5648, full=1.15, extra=gold)
    eyes(a, 0x7a4a24)
    lashes(a, width=.0028, wing=.0015)
    brows(a, 0x16110f, .0110, .0030, rise=.0040, low=.0045)
    H = lambda c: (np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255]) / 255)
    weave = brocade('weave', H(0x1a1d33), H(rose), H(0xf0c05a), H(0xf5ece0), 7.5)
    skull, ink = K.Scalp(a.body), 0x1b1513
    haircap(a, skull, ink, offset=.007)
    knot = skull.point(180, 14)[0] + V(0, .016, 0)
    locks(a, skull, ink, [(np.linspace(-50, 50, 8), 40, lambda az, p: knot + V(0, 0, .06) - p, .20, .042), (np.linspace(70, 290, 10), 16, lambda az, p: knot - p, .12, .040), (np.linspace(-110, 110, 7), 62, lambda az, p: knot - p, .17, .046)], lift=(.006, .012), stick=.98)
    a.add(K.place(K.lathe([(.016, -.012), (.022, -.008), (.022, .008), (.016, .012)], 12), knot + V(0, .010, -.004), rot=(1.2, 0, 0)), 'leather', rose, bone='head')
    for k in range(7):
        x = (k - 3) * .011
        P = K.smooth_path([knot + V(x * .4, .008, 0), knot + V(x, .040, -.05), knot + V(x * 1.7, .040, -.13), knot + V(x * 1.4, .030 + .004 * (k % 3), -.215 - .02 * (k % 2))], 9)
        a.add(K.clump(P, np.tile(unit(V(x * 14, 1, .1)), (9, 1)), .034, .6, tip=.15), 'hair', ink, bone={'head': .6, 'neck': .25, 'torso': .15})
    # Woven headband.
    pts = [skull.point(x, e)[0] for x, e in zip(np.linspace(0, 330, 12), 30 - 9 * (1 - np.cos(np.radians(np.linspace(0, 330, 12)))) * .5 * 1.6)]
    P = K.smooth_path([q + unit((q - skull.c) * V(1, 1, 0)) * .014 for q in pts + pts[:1]], 37)[:-1]
    a.add(K.sweep(P, K.band(.034, .004), [unit((q - skull.c) * V(1, 1, .15)) for q in P], closed=True, uv=True, name='headband'), 'cloth', rose, bone='head', img=weave, uvk=1.6)
    legs = K.bvh(trousers(a, 0x2e2f38, pockets=0x25262e))
    boots(a, 0x3a2b20, trim=bronze)
    gloves(a, 0x3a2b20, fingers=skin)
    # Bare arms, sleeveless indigo vest with woven borders.
    for s in (1, -1):
        o = K.garment(a.body, 'arm', lambda c, s=s: (c[:, 0] * s > .13) & (c[:, 2] > .85), [(a.joint('wrist', s) + unit(a.joint('wrist', s) - a.joint('elbow', s)) * .012, unit(a.joint('wrist', s) - a.joint('elbow', s)))], offset=0, smooth=0, levels=1)
        a.add(o, 'skin', skin, lo=520, uvk=1.3)
    hem = a.j['waist'][2] - .07
    o = K.garment(a.body, 'vest', lambda c: (c[:, 2] > hem - .06) & (c[:, 2] < z0 + .08) & (abs(c[:, 0]) < .30) & ~((c[:, 2] < a.j['shoulder'][2] - .10) & (abs(c[:, 0]) > .205)), [((0, 0, hem), (0, 0, -1)), ((0, -.03, z0 + .012), (0, -.35, 1))] + [(a.joint('shoulder', s) + V(s * -.002, 0, 0), (s, 0, -.12), lambda x, y, z, s=s: x * s > .08 and z > a.j['shoulder'][2] - .135) for s in (1, -1)], offset=.018, smooth=12)
    K.drape(o, a.body, lambda v: np.clip((hem + .03 - v[:, 2]) / .02, 0, 1) + np.clip((v[:, 2] - z0 + .03) / .02, 0, 1) + np.clip((abs(v[:, 0]) - .150) / .015, 0, 1), ease=.08)
    for s in (1, -1): K.score(o, (s * .030, 0, 0), (1, 0, 0), lambda x, y, z: abs(x) < .08 and y < 0, groove=.002)
    a.add(o, 'cloth', indigo, lo=1500, paint=lambda v, c: mix(c, lin(rose), (abs(v[:, 0]) < .030) * (v[:, 1] < 0) * 1.0))
    t = K.bvh(o)
    for z, w in ((hem + .078, .062), (z0 - .215, .046)): a.add(K.ring(t, (0, 0, z), (0, 0, 1), width=w, thick=.004, n=40, lift=.003), 'cloth', rose, img=weave, bone=None, uvk=1.3)
    for s in (1, -1): a.add(K.strap(t, [V(s * .062, -.2, hem + .07), V(s * .060, -.2, z0 - .22), V(s * .066, -.16, z0 - .10), V(s * .088, -.02, z0 - .012), V(s * .078, .10, z0 - .05)], .036, .004, n=30, lift=.003), 'cloth', rose, img=weave, uvk=1.3)
    sash = K.ring(t, (0, 0, hem + .012), (0, 0, 1), width=.055, thick=.016, n=36)
    a.add(sash, 'cloth', rose)
    h, n = hit(K.bvh(sash), (.10, -.6, hem + .012), (0, 1, 0))
    for k, (dx, L) in enumerate(((0, .30), (.030, .24))):
        P = K.smooth_path([h + V(dx, -.006, .01), h + V(dx + .008, -.022, -.08), h + V(dx + .012, -.020, -L)], 12)
        a.add(K.sweep(P, K.band(.044, .004), np.tile(V(.1, -1, 0), (12, 1)), uv=True), 'cloth', rose, img=weave if k == 0 else None, weights=skirt_weights(a))
    # Bronze bracelets, a bead necklace with a tusk-shaped charm.
    for s in (1, -1):
        e, w = a.joint('elbow', s), a.joint('wrist', s)
        for u in (.62, .70, .78): a.add(K.ring(a.tree, e + (w - e) * u, w - e, width=.014, thick=.007, n=18, reach=.1), 'metal', bronze, bone=f'fore{1 if s > 0 else 0}')
        sh = a.joint('shoulder', s)
        a.add(K.ring(a.tree, sh + (e - sh) * .55, e - sh, width=.040, thick=.004, n=22, reach=.12), 'cloth', rose, img=weave, bone=f'upper{1 if s > 0 else 0}', uvk=1.3)
    probe = K.bvh(K.join([K.copy(p.hi, 'x') for p in a.parts if p.hi.name.startswith(('vest', 'head'))], 'probe'))
    bpy.data.objects['probe'].hide_render = True
    N = K.smooth_path([V(-.085, .0, z0 - .01), V(-.070, -.10, z0 - .06), V(0, -.16, z0 - .115), V(.070, -.10, z0 - .06), V(.085, .0, z0 - .01)], 19)
    for k, q in enumerate(N):
        p_, n = hit(probe, q + V(0, -.12, .03), V(0, 1, -.25), .3)
        a.add(K.place(K.lathe([(0, -.0085), (.0085, 0), (0, .0085)], 7), p_ + n * .008), 'hard', (0xc0392b, 0xf5ece0, 0x1a1d33)[k % 3], bone='torso')
    p_, n = hit(probe, V(0, -.4, z0 - .135), (0, 1, 0))
    a.add(K.clump(K.smooth_path([p_ + V(-.018, -.010, .014), p_ + V(-.004, -.012, -.012), p_ + V(.020, -.010, -.026)], 7), np.tile(V(0, -1, 0), (7, 1)), .016, .9, tip=.1), 'hard', 0xf0e6d0, bone='torso')
    # The great gong on his back.
    h, _ = hit(t, (0, .6, z0 - .23), (0, -1, 0))
    G, T = V(0, h[1] + .060, z0 - .22), dict(bone='torso')
    tilt = unit(V(0, 1, .10))
    X_, Y_ = V(1, 0, 0), np.cross(tilt, (1, 0, 0))
    gong = K.lathe([(0, -.022), (.225, -.022), (.236, -.012), (.236, .006), (.226, .016), (.190, .018), (.172, .010), (.095, .012), (.072, .020), (.060, .040), (.034, .052), (0, .055)], 44, 'gong')
    def tone(v, c):
        r = np.linalg.norm((v - G) - ((v - G) @ tilt)[:, None] * tilt, axis=1)
        c = mix(c, lin(0x8a5a26), ((r > .100) & (r < .165)) * .55)
        return mix(c, lin(0xe9b860), ((abs(r - .180) < .012) | (r < .062)) * .7)
    a.add(K.place(gong, G, axes=(X_, Y_, tilt)), 'metal', bronze, paint=tone, **T)
    for k in range(12):
        x = k * math.pi / 6
        q = G + (X_ * math.cos(x) + Y_ * math.sin(x)) * .132 + tilt * .012
        a.add(K.place(K.lathe([(.013, 0), (.010, .006), (0, .008)], 9), q, axes=(X_, Y_, tilt)), 'glow', 0xff9ac2, glow=.8, team=1, **T)
    for s in (1, -1): a.add(K.tube([G + V(s * .10, -.01, .215), V(s * .115, .05, z0 - .02), V(s * .11, -.08, z0 - .06), V(s * .145, -.09, z0 - .24)], .011, 18, 8), 'cloth', 0x6b4a2c, **T)
    return a


ALL = dict(loi=(loi, 'male'), bong=(bong, 'female'), cuvo=(cuvo, 'male'), ung=(ung, 'female'), voithep=(voithep, 'male'),
           role=(role, 'male'), hoaho=(hoaho, 'male'), suong=(suong, 'female'), sen=(sen, 'female'), cong=(cong, 'male'))
