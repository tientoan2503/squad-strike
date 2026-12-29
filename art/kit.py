"""Geometry kit for the maps. Works in the game's axes: x right, y up, z toward the viewer, metres.

Two kinds of output:
  flats  large rectangles that get their own patch of the lightmap
  parts  everything else, lit per vertex
"""
import math
import numpy as np

# Texture repeats per metre.
REP = dict(paint=.45, plank=.55, tiles=.42, grass=.3, adobe=.27, stucco=.32, ashlar=.28, marble=.28, rubble=.36, mudbrick=.42, sandrock=.3, sand=.22,
           patio=.33, cobble=.3, fan=.26, terra=.5, oldpaint=.7, zellige=4 / 3, mudwall=.27, soil=.3, plain=1, metal=1, glow=1, glass=1, leaf=1)

def rgb(c):
    if isinstance(c, (tuple, list)): return tuple(c)
    return ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)
def shade(c, k):
    return tuple(min(1, v * k) for v in rgb(c))

def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m[i, i] = c; m[j, j] = c; m[i, j] = -s; m[j, i] = s
    return m
def move(x, y, z):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m

class at:
    """with at(kit, x, y, z, ry=...): draws inside a moved and turned frame."""
    def __init__(self, k, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        self.k = k
        self.m = move(x, y, z) @ rot('y', ry) @ rot('x', rx) @ rot('z', rz) @ np.diag([s, s, s, 1])
    def __enter__(self): self.old = self.k.m; self.k.m = self.old @ self.m
    def __exit__(self, *a): self.k.m = self.old

class Kit:
    def __init__(self):
        self.m = np.eye(4)
        self.parts = {}
        self.flats = []
        self.signs = []
        self.rng = np.random.default_rng(1)
        self.far = False
        self.plainer = False

    # ---------- output ----------
    def add(self, mat, V, N, F, c=0xffffff, a=.6, uv=None):
        """V, N: (n,3) local. F: (m,3). c: colour or per-vertex array. a: roughness of untextured materials."""
        V = np.asarray(V, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3)
        if not len(F): return
        if uv is None:
            r = REP[mat]; d = np.abs(N).argmax(1)
            uv = np.where((d == 0)[:, None], V[:, [2, 1]], np.where((d == 1)[:, None], V[:, [0, 2]], V[:, [0, 1]])) * r
            uv = uv + self.rng.random(2) * 3
        L = self.m[:3, :3]; W = V @ L.T + self.m[:3, 3]
        n = N @ np.linalg.inv(L); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        C = np.empty((len(V), 4)); C[:, :3] = np.asarray(c)[:, :3] if isinstance(c, np.ndarray) else rgb(c); C[:, 3] = a
        self.parts.setdefault(mat, []).append((W, n, np.asarray(uv, float), C, F))

    def flat(self, o, u, v, mat, c=0xffffff, res=1.0, uv=None, on=None, tri=False):
        """Rectangle from corner o along u and v (local). Faces u x v. uv: picture at its four corners. on: takes its light from this rectangle, which it lies on. tri: only the half at o."""
        L = self.m[:3, :3]
        self.flats.append(dict(o=L @ np.asarray(o, float) + self.m[:3, 3], u=L @ np.asarray(u, float), v=L @ np.asarray(v, float), mat=mat, c=rgb(c), res=res, uv=uv, on=on, tri=tri)); return self.flats[-1]
    def flatbox(self, w, h, d, mat, c=0xffffff, faces='xXyYzZ', y=0, res=1.0):
        """Box standing on y, centred on x and z. Capital letter: positive side."""
        x, z = w / 2, d / 2; f = lambda *a: self.flat(*a, mat, c, res)
        if 'X' in faces: f((x, y, z), (0, 0, -d), (0, h, 0))
        if 'x' in faces: f((-x, y, -z), (0, 0, d), (0, h, 0))
        if 'Z' in faces: f((-x, y, z), (w, 0, 0), (0, h, 0))
        if 'z' in faces: f((x, y, -z), (-w, 0, 0), (0, h, 0))
        if 'Y' in faces: f((-x, y + h, z), (w, 0, 0), (0, 0, -d))
        if 'y' in faces: f((-x, y, -z), (w, 0, 0), (0, 0, d))
    def sign(self, t, x, y, z, s, c, ry=0, **o):
        with at(self, x, y, z, ry=ry):
            p = self.m[:3, 3]; f = self.m[:3, 2]
            self.signs.append(dict(t=t, p=[round(float(v), 3) for v in p], ry=round(math.atan2(f[0], f[2]), 4), s=s, c=c, **o))

    # ---------- shapes ----------
    def box(self, w, h, d, mat, c=0xffffff, x=0, y=0, z=0, b=.015, a=.6, seg=1.7, skip='', centre=False):
        """Bevelled box. y is the bottom unless centre."""
        hs = np.array([w, h, d]) / 2; b = min(b, hs.min() * .6); b = 0 if b <= .005 else b
        cc = np.array([x, y if centre else y + h / 2, z])
        g = []
        for i in range(3):
            L = hs[i] - b; n = max(1, int(math.ceil(2 * L / seg))); g.append(np.linspace(-L, L, n + 1))
        V, N, F, idx = [], [], [], {}
        k = 0
        for ax in range(3):
            i, j = (ax + 1) % 3, (ax + 2) % 3
            for s in (-1, 1):
                A, B = np.meshgrid(g[i], g[j], indexing='ij'); P = np.zeros(A.shape + (3,))
                P[..., ax] = s * hs[ax]; P[..., i] = A; P[..., j] = B
                n = np.zeros_like(P); n[..., ax] = s
                V.append(P.reshape(-1, 3)); N.append(n.reshape(-1, 3)); I = np.arange(A.size).reshape(A.shape) + k; idx[ax, s] = I; k += A.size
                if 'xyz'[ax] in skip and s < 0 or 'XYZ'[ax] in skip and s > 0: continue
                q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
                if s < 0: q = q[:, ::-1]
                F.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
        if b <= .005: self.add(mat, np.concatenate(V) + cc, np.concatenate(N), np.concatenate(F), c, a); return
        # chamfers between neighbouring faces, then corners
        def border(ax, s, other, t):
            I = idx[ax, s]; i = (ax + 1) % 3
            return I[-1 if t > 0 else 0, :] if other == i else I[:, -1 if t > 0 else 0]
        P = np.concatenate(V)
        def quadstrip(e0, e1, out):
            q = np.stack([e0[:-1], e0[1:], e1[1:], e1[:-1]], -1)
            n = np.cross(P[q[0, 1]] - P[q[0, 0]], P[q[0, 3]] - P[q[0, 0]])
            if n @ out < 0: q = q[:, ::-1]
            F.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
        for p, q in ((0, 1), (1, 2), (0, 2)):
            for s in (-1, 1):
                for t in (-1, 1):
                    out = np.zeros(3); out[p] = s; out[q] = t
                    quadstrip(border(p, s, q, t), border(q, t, p, s), out)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    S = (sx, sy, sz); tri = []
                    for ax in range(3):
                        I = idx[ax, S[ax]]; tri.append(I[-1 if S[(ax + 1) % 3] > 0 else 0, -1 if S[(ax + 2) % 3] > 0 else 0])
                    n = np.cross(P[tri[1]] - P[tri[0]], P[tri[2]] - P[tri[0]])
                    if n @ np.array(S) < 0: tri = tri[::-1]
                    F.append(np.array([tri]))
        self.add(mat, P + cc, np.concatenate(N), np.concatenate(F), c, a)

    def dot(self, w, h, mat, c, x, y, z, s=1, a=.6):
        """Flat rectangle facing +z or -z."""
        V = np.array([[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]]) + [x, y, z]
        self.add(mat, V, [[0, 0, s]] * 4, [[0, 1, 2], [0, 2, 3]] if s > 0 else [[0, 2, 1], [0, 3, 2]], c, a)

    def cyl(self, r, h, mat, c=0xffffff, x=0, y=0, z=0, r1=None, seg=14, caps=True, a=.6, axis='y', rows=1, bevel=0):
        """Cylinder or cone starting at (x,y,z) and running h along the axis."""
        r1 = r if r1 is None else r1
        prof = [(r, 0), (r1, h)]
        if bevel: prof = [(r - bevel, 0), (r, bevel), (r1, h - bevel), (r1 - bevel, h)]
        self.lathe(prof, mat, c, x, y, z, seg, a, axis, rows, caps)

    def lathe(self, prof, mat, c=0xffffff, x=0, y=0, z=0, seg=16, a=.6, axis='y', rows=1, caps=False, crease=35, arc=2 * math.pi):
        pts = [np.array(p, float) for p in prof]
        if rows > 1:
            q = [pts[0]]
            for i in range(len(pts) - 1): q += [pts[i] + (pts[i + 1] - pts[i]) * (k + 1) / rows for k in range(rows)]
            pts = q
        ns = [np.array([(b - q)[1], -(b - q)[0]]) / (np.linalg.norm(b - q) or 1) for q, b in zip(pts, pts[1:])]
        rings, segs = [], []
        for i in range(len(ns)):
            p0, p1 = pts[i], pts[i + 1]
            n0 = n1 = ns[i]
            if i and ns[i - 1] @ ns[i] > math.cos(math.radians(crease)): n0 = ns[i - 1] + ns[i]; n0 = n0 / np.linalg.norm(n0)
            if i + 1 < len(ns) and ns[i + 1] @ ns[i] > math.cos(math.radians(crease)): n1 = ns[i + 1] + ns[i]; n1 = n1 / np.linalg.norm(n1)
            segs.append((p0, n0, p1, n1))
        ang = np.linspace(0, arc, seg + 1); co, si = np.cos(ang), np.sin(ang)
        V, N, F, U = [], [], [], []
        k = 0; R = REP[mat]; run = 0
        for p0, n0, p1, n1 in segs:
            L = np.linalg.norm(p1 - p0); mid = max(p0[0], p1[0])
            for p, n, t in ((p0, n0, run), (p1, n1, run + L)):
                V.append(np.stack([p[0] * co, np.full_like(co, p[1]), p[0] * si], 1)); N.append(np.stack([n[0] * co, np.full_like(co, n[1]), n[0] * si], 1))
                U.append(np.stack([ang * max(mid, .05) * R, np.full_like(co, t * R)], 1))
            i = np.arange(seg); a0, b0 = k + i, k + i + 1; a1, b1 = a0 + seg + 1, b0 + seg + 1
            F.append(np.stack([a0, a1, b0], 1)); F.append(np.stack([b0, a1, b1], 1)); k += 2 * (seg + 1); run += L
        if caps:
            for p, s in ((pts[0], -1), (pts[-1], 1)):
                if p[0] < 1e-4: continue
                V.append(np.concatenate([np.stack([p[0] * co, np.full_like(co, p[1]), p[0] * si], 1), [[0, p[1], 0]]])); N.append(np.tile([0, s, 0], (seg + 2, 1)))
                U.append(V[-1][:, [0, 2]] * R); i = np.arange(seg); m = np.full(seg, k + seg + 1)
                F.append(np.stack([k + i, m, k + i + 1] if s > 0 else [k + i, k + i + 1, m], 1)); k += seg + 2
        V, N = np.concatenate(V), np.concatenate(N)
        if axis == 'x': V, N = V[:, [1, 0, 2]] * [1, -1, 1], N[:, [1, 0, 2]] * [1, -1, 1]
        if axis == 'z': V, N = V[:, [0, 2, 1]] * [1, -1, 1], N[:, [0, 2, 1]] * [1, -1, 1]
        self.add(mat, V + [x, y, z], N, np.concatenate(F), c, a, np.concatenate(U) + self.rng.random(2))

    def tube(self, pts, r, mat, c=0xffffff, seg=8, a=.6, closed=False):
        P = np.asarray(pts, float); n = len(P); T = np.gradient(P, axis=0)
        if closed: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        up = np.array([0, 1, 0]) if abs(T[0][1]) < .9 else np.array([1, 0, 0])
        V, N = [], []; U = np.cross(T[0], up); U /= np.linalg.norm(U); ang = np.linspace(0, 2 * math.pi, seg + 1)
        rs = np.broadcast_to(np.asarray(r, float), (n,))
        for i in range(n):
            U = U - T[i] * (U @ T[i]); U /= np.linalg.norm(U) or 1; W = np.cross(T[i], U)
            nn = np.cos(ang)[:, None] * U + np.sin(ang)[:, None] * W; V.append(P[i] + nn * rs[i]); N.append(nn)
        F = []; m = seg + 1; i = np.arange(seg)
        for k in range(n if closed else n - 1):
            a0 = k * m + i; b0 = ((k + 1) % n) * m + i
            F.append(np.stack([a0, a0 + 1, b0], 1)); F.append(np.stack([a0 + 1, b0 + 1, b0], 1))
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); R = REP[mat]
        uv = np.stack([np.tile(ang * max(float(rs.max()), .03) * R, n), np.repeat(L * R, m)], 1)
        self.add(mat, np.concatenate(V), np.concatenate(N), np.concatenate(F), c, a, uv)

    def grid(self, fn, nu, nv, mat, c=0xffffff, a=.6, uv=None, two=False):
        """Smooth surface from fn(u, v) -> xyz with u, v in 0..1; faces d/du x d/dv."""
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
        P = np.stack(np.broadcast_arrays(*fn(u, v)), -1).astype(float)
        N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        I = np.arange(u.size).reshape(u.shape); q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
        F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        t = None if uv is None else np.stack([u * uv[0], v * uv[1]], -1).reshape(-1, 2)
        col = c(u, v).reshape(-1, 3) if callable(c) else c
        self.add(mat, P.reshape(-1, 3), N.reshape(-1, 3), F, col, a, t)
        if two: self.add(mat, P.reshape(-1, 3), -N.reshape(-1, 3), F[:, ::-1], col, a, t)

    def prism(self, poly, depth, mat, c=0xffffff, x=0, y=0, z=0, a=.6, seg=1.7):
        """Outline in xy (counter-clockwise) pulled along z, centred on z. Outline must be convex or star-shaped from its centre."""
        p = np.asarray(poly, float); n = len(p); hz = depth / 2; V, N, F = [], [], []; k = 0
        nz = max(1, int(math.ceil(depth / seg))); zs = np.linspace(-hz, hz, nz + 1)
        for i in range(n):
            q0, q1 = p[i], p[(i + 1) % n]; e = q1 - q0; nn = np.array([e[1], -e[0], 0]) / (np.linalg.norm(e) or 1)
            for t in zs: V += [[*q0, t], [*q1, t]]; N += [nn, nn]
            for j in range(nz): b = k + 2 * j; F += [[b, b + 1, b + 3], [b, b + 3, b + 2]]
            k += 2 * (nz + 1)
        m = p.mean(0)
        for s in (-1, 1):
            V += [[*m, s * hz]] + [[*q, s * hz] for q in p]; N += [[0, 0, s]] * (n + 1)
            for i in range(n): t = [k, k + 1 + i, k + 1 + (i + 1) % n]; F.append(t if s > 0 else t[::-1])
            k += n + 1
        self.add(mat, np.array(V) + [x, y, z], N, F, c, a)

    def ribs(self, w, h, n, depth, mat, c=0xffffff, rows=3, a=.6, x=0, y=0, z=0, two=False):
        """Trapezoid corrugated sheet in the xy plane facing +z, standing on y."""
        p = w / n; xs, zs, ns = [], [], []
        prof = [(0, 0), (.42, 0), (.54, 1), (.88, 1)]
        P = [((i + q) * p - w / 2, d * depth) for i in range(n) for q, d in prof] + [(w / 2, 0)]
        P = np.array(P); V, N, F = [], [], []; k = 0; ys = np.linspace(0, h, rows + 1)
        for q0, q1 in zip(P, P[1:]):
            e = q1 - q0; nn = np.array([-e[1], 0, e[0]]) / np.linalg.norm(e)
            for t in ys: V += [[q0[0], t, q0[1]], [q1[0], t, q1[1]]]; N += [nn, nn]
            for j in range(rows): b = k + 2 * j; F += [[b, b + 1, b + 3], [b, b + 3, b + 2]]
            k += 2 * (rows + 1)
        V = np.array(V) + [x, y, z]; N = np.array(N); F = np.array(F)
        self.add(mat, V, N, F, c, a)
        if two: self.add(mat, V, -N, F[:, ::-1], c, a)

    def blob(self, rx, ry, rz, mat, c=0xffffff, x=0, y=0, z=0, rough=.25, seg=14, a=.9, cut=None, uvs=None):
        """Lumpy rock or bush. cut: flatten below this height."""
        rng = self.rng; u = np.linspace(0, 2 * math.pi, seg + 1); v = np.linspace(0, math.pi, seg // 2 + 1)
        U, W = np.meshgrid(u, v, indexing='ij'); D = np.stack([np.cos(U) * np.sin(W), np.cos(W), np.sin(U) * np.sin(W)], -1)
        k = np.ones(U.shape)
        for f in (1.7, 3.3, 6.1): q = rng.normal(size=3) * f; o = rng.random() * 9; k += rough / f * 1.4 * np.sin(D @ q + o)
        P = D * k[..., None] * [rx, ry, rz]
        if cut is not None: P[..., 1] = np.maximum(P[..., 1], cut)
        N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        s = np.sign((N * D).sum(-1)); N = np.where((np.abs(N).sum(-1) < .5)[..., None], D, N * np.where(s == 0, 1, s)[..., None]); N[-1] = N[0]
        I = np.arange(U.size).reshape(U.shape); q = np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 4)
        F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        A = P.reshape(-1, 3); t = A[F]; g = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); flip = (g * D.reshape(-1, 3)[F[:, 0]]).sum(1) < 0; F[flip] = F[flip][:, ::-1]
        r = uvs or REP[mat]; uv = np.stack([U / math.pi * (rx + rz) * r * 1.6, W * ry * r * 1.6], -1).reshape(-1, 2)
        self.add(mat, A + [x, y, z], N.reshape(-1, 3), F, c, a, uv)

    def cards(self, centres, size, c, kind=0, spread=.35, up=.5, a=.9):
        """Leaf clusters: crossed quads using a quarter of the foliage picture. kind 0 broad, 1 bamboo, 2 palm-like, 3 needles."""
        rng = self.rng; C = np.asarray(centres, float).reshape(-1, 3); n = len(C)
        V, N, F, U, K = [], [], [], [], []
        u0, v0 = (kind % 2) * .5, (kind // 2) * .5; mid = C.mean(0)
        for i in range(n):
            s = size * rng.uniform(.75, 1.25); yaw = rng.uniform(0, 6.3); tilt = rng.normal(0, spread)
            A = np.array([math.cos(yaw), 0, math.sin(yaw)]) * s; B = np.array([-math.sin(yaw) * math.sin(tilt), math.cos(tilt), math.cos(yaw) * math.sin(tilt)]) * s
            out = C[i] - mid; out[1] += .3 * np.linalg.norm(out) + up; out /= np.linalg.norm(out) or 1; b = len(V)
            V += [C[i] - A - B, C[i] + A - B, C[i] + A + B, C[i] - A + B]; N += [out] * 4
            U += [[u0, v0], [u0 + .5, v0], [u0 + .5, v0 + .5], [u0, v0 + .5]]; F += [[b, b + 1, b + 2], [b, b + 2, b + 3]]
            K += [shade(c, rng.uniform(.75, 1.15))] * 4
        self.add('leaf', V, N, F, np.array(K), a, np.array(U))
