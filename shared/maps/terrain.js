// Builds open country the way town.js builds towns: solid rock everywhere, with lanes, dens and paths cut out of it.
// Edges run straight or slantwise (45 degrees) between whole metres, so walls are smooth faces and never rows of steps.
//
// An area is { n, y | slope, o: [oct, ...], m, c, look, wet, solid }; a later area wins where two overlap.
//   oct    [x0, z0, x1, z1, s0, s1, d0, d1]: a rectangle whose corners are cut off by s0 <= x + z <= s1 and d0 <= x - z <= d1
//   t      its colour on the small map
//   slope  [height at from, height at to, x, z, from, to]: rises along [x, z], which has length 1; from and to are metres along it
//   solid  true puts rock back
//   edge   { colour } of a stone rim where the ground drops off from it
const Q = Math.SQRT1_2, FAR = 999;

export const rect = (x0, z0, x1, z1) => [x0, z0, x1, z1, -FAR, FAR, -FAR, FAR];
/** An eight-sided place r metres around a point. */
export const round = (x, z, r) => { const k = Math.round(r * 1.42); return [x - r, z - r, x + r, z + r, x + z - k, x + z + k, x - z - k, x - z + k]; };
/** A strip that runs slantwise: between two values of x + z and two of x - z. */
export const band = (s0, s1, d0, d1) => [-FAR, -FAR, FAR, FAR, s0, s1, d0, d1];
/** Half a turn around the middle of the map. */
export const turned = ([a, b, c, d, e, f, g, h]) => [-c, -d, -a, -b, -f, -e, -h, -g];
export const turnedSlope = ([lo, hi, x, z, from, to]) => [hi, lo, x, z, -to, -from];

const within = ([x0, z0, x1, z1, s0, s1, d0, d1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && x + z >= s0 && x + z <= s1 && x - z >= d0 && x - z <= d1;
export const inArea = (a, x, z) => a.o.some((o) => within(o, x, z));
export const heightOf = (a, x, z) => {
  if (!a.slope) return a.y;
  const [lo, hi, u, v, from, to] = a.slope;
  return lo + (hi - lo) * Math.min(1, Math.max(0, (u * x + v * z - from) / (to - from)));
};

/**
 * A stone arch that runs slantwise along d, between s0 and s1: a deck that rises to its middle, over a vault people walk under.
 * d: half its length. open: half the width of the vault. All in the units of band. floor, crown: height of the deck at its ends and in
 * the middle. spring, top: height of the vault at its sides and in the middle. bed: ground below. gap: half the opening in its railings.
 */
export function arch({ s0, s1, d, open, gap, floor, crown, spring, top, bed, rail = 1, thick = 0.6, n = 3, m, c, wall, wallc }) {
  const boxes = [], deck = (x) => floor + (crown - floor) * (1 - (x / d) ** 2), vault = (x) => spring + (top - spring) * (1 - (x / open) ** 2);
  const piece = (a, b, d0, d1, lo, ramp, o) => boxes.push({ min: [(a + d0) / 2, lo, (a - d1) / 2], max: [(b + d1) / 2, Math.max(ramp[0], ramp[1]), (b - d0) / 2], k: 'arch', m, c, wall, wallc,
    cuts: [[Q, Q, b * Q], [-Q, -Q, -a * Q], [Q, -Q, d1 * Q], [-Q, Q, -d0 * Q]], ramp: ['d', ...ramp, Q, -Q, d0 * Q, d1 * Q], at: [a, b, d0, d1], ...o });
  const marks = Array.from({ length: 2 * n + 1 }, (_, i) => ((i - n) * open) / n), all = [-d, ...marks, d];
  for (let i = 0; i + 1 < all.length; i++) {
    const [a, b] = [all[i], all[i + 1]], foot = i === 0 || i === all.length - 2;
    const tops = [deck(a), deck(b)], v = foot ? null : [vault(a), vault(b)];
    piece(s0, s1, a, b, v ? Math.min(...v) : bed, tops, v ? { vault: [...v, Q, -Q, a * Q, b * Q] } : { foot: i ? -1 : 1, spring });
    const [from, to] = a >= 0 ? [Math.max(a, gap), b] : [a, Math.min(b, -gap)];
    if (to - from < 0.05) continue;
    for (const [p, q] of [[s0, s0 + thick], [s1 - thick, s1]]) piece(p, q, from, to, Math.min(...tops), [deck(a) + ((deck(b) - deck(a)) * (from - a)) / (b - a) + rail, deck(a) + ((deck(b) - deck(a)) * (to - a)) / (b - a) + rail], { rail, ends: [from === gap || i === 0, to === -gap || i === all.length - 2] });
  }
  return boxes;
}

/** Corners of an oct inside the map, in order, for drawing. */
export function outline(o, half) {
  let p = [[-half.x, -half.z], [half.x, -half.z], [half.x, half.z], [-half.x, half.z]];
  const [x0, z0, x1, z1, s0, s1, d0, d1] = o;
  for (const [a, b, c] of [[-1, 0, -x0], [1, 0, x1], [0, -1, -z0], [0, 1, z1], [-1, -1, -s0], [1, 1, s1], [-1, 1, -d0], [1, -1, d1]]) {
    const out = [];
    p.forEach((q, i) => {
      const r = p[(i + 1) % p.length], f = a * q[0] + b * q[1] - c, g = a * r[0] + b * r[1] - c;
      if (f <= 0) out.push(q);
      if (f * g < 0) out.push([q[0] + ((r[0] - q[0]) * f) / (f - g), q[1] + ((r[1] - q[1]) * f) / (f - g)]);
    });
    p = out;
  }
  return p;
}

/**
 * half: metres from the middle to the edge. wall: height of the rock. looks: name -> { m, c, moss, foot } of its faces.
 * roofs: areas that lie over others, { n, o, y, thick, m, c, look }. cap: { m, c } of the top of the rock.
 */
export function terrain({ half, areas, roofs = [], looks, wall, cap }) {
  const W = half.x * 2, H = half.z * 2, boxes = [], decor = [];
  /** Which area each quarter of each square metre belongs to: north, east, south, west. -1 is rock. */
  const map = (list) => {
    const at = new Int16Array(W * H * 4).fill(-1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = (j * W + i) * 4, x = i + 0.5 - half.x, z = j + 0.5 - half.z;
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b], q) => { const k = list.findLastIndex((l) => inArea(l, x + a / 3, z + b / 3)); at[c + q] = k >= 0 && list[k].solid ? -1 : k; });
      // Two slants that meet in the middle of a square: one of them gives way.
      const [n, e, s, w] = at.subarray(c, c + 4);
      if (!(n === e && s === w) && !(n === w && s === e)) { const [a, b] = n === e || s === w ? [n === e ? n : e, s === w ? s : w] : n === w || s === e ? [n === w ? n : w, s === e ? s : e] : [n, s]; at.set(n === e || s === w ? [a, a, b, b] : [a, b, b, a], c); }
    }
    return at;
  };
  /** Covers all ground of one kind by few rectangles and triangles; calls back with [x0, z0, x1, z1] and the cut, if any. */
  const cover = (at, id, found) => {
    const left = new Uint8Array(W * H * 4);
    for (let c = 0; c < left.length; c++) left[c] = +(at[c] === id);
    const full = (i, j) => i >= 0 && j >= 0 && i < W && j < H && left[(j * W + i) * 4] && left[(j * W + i) * 4 + 1] && left[(j * W + i) * 4 + 2] && left[(j * W + i) * 4 + 3];
    const has = (i, j, a, b) => i >= 0 && j >= 0 && i < W && j < H && left[(j * W + i) * 4 + a] && left[(j * W + i) * 4 + b];
    const take = (i, j, a, b) => { left[(j * W + i) * 4 + a] = left[(j * W + i) * 4 + b] = 0; };
    // Triangles first, the largest first. a, b: the quarters that are ground; sx, sz: the corner it fills.
    const kinds = [[0, 3, -1, -1], [0, 1, 1, -1], [2, 3, -1, 1], [1, 2, 1, 1]];
    const halves = kinds.map(([a, b]) => { const l = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (has(i, j, a, b) && !full(i, j)) l.push([i, j]); return l; });
    for (let size = 24; size > 0; size--) for (const [k, [a, b, sx, sz]] of kinds.entries()) for (const [i, e] of halves[k]) {
      // i, j: the square in the corner; the slanting side runs from square i, e over i - sx * n, e + sz * n.
      const j = e + sz * (size - 1);
      const cells = [];
      let ok = true;
      for (let v = 0; v < size && ok; v++) for (let u = 0; u + v < size && ok; u++) {
        const p = i - sx * u, q = j - sz * v, edge = u + v === size - 1;
        if (edge ? !has(p, q, a, b) || full(p, q) : !full(p, q)) ok = false; else cells.push([p, q, edge]);
      }
      if (!ok) continue;
      for (const [p, q, edge] of cells) if (edge) take(p, q, a, b); else { take(p, q, 0, 1); take(p, q, 2, 3); }
      const x0 = Math.min(i, i - sx * (size - 1)) - half.x, z0 = Math.min(j, j - sz * (size - 1)) - half.z, cx = x0 + size / 2, cz = z0 + size / 2;
      found([x0, z0, x0 + size, z0 + size], [-sx * Q, -sz * Q, -(sx * cx + sz * cz) * Q]);
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!full(i, j)) continue;
      let w = 1, h = 1;
      while (full(i + w, j)) w++;
      const row = (y) => { for (let x = i; x < i + w; x++) if (!full(x, y)) return false; return true; };
      while (row(j + h)) h++;
      for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) { take(x, y, 0, 1); take(x, y, 2, 3); }
      found([i - half.x, j - half.z, i + w - half.x, j + h - half.z]);
    }
  };
  /** Calls back once per straight stretch between two kinds of ground, seen from `a`: [x, z] is its middle, the wall faces ry. */
  const edges = (at, found) => {
    const runs = new Map(), get = (i, j, q) => (i < 0 || j < 0 || i >= W || j >= H ? -1 : at[(j * W + i) * 4 + q]);
    const add = (a, b, nx, nz, x, z, long) => {
      if (a === b) return;
      const off = Math.round((nx * x + nz * z) * 100), t = nz * x - nx * z, key = `${a}:${b}:${nx.toFixed(2)}:${nz.toFixed(2)}:${off}`;
      if (!runs.has(key)) runs.set(key, { a, b, nx, nz, off: nx * x + nz * z, ts: [] });
      runs.get(key).ts.push([t - long / 2, t + long / 2]);
    };
    const both = (a, b, nx, nz, x, z, long) => { add(a, b, nx, nz, x, z, long); add(b, a, -nx, -nz, x, z, long); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i - half.x, z = j - half.z, g = (q) => get(i, j, q), l = Math.SQRT1_2;
      // [nx, nz] points from b to a: the way the face looks.
      both(g(1), get(i + 1, j, 3), -1, 0, x + 1, z + 0.5, 1);
      both(g(2), get(i, j + 1, 0), 0, -1, x + 0.5, z + 1, 1);
      both(g(0), g(1), -Q, -Q, x + 0.75, z + 0.25, l); both(g(3), g(2), -Q, -Q, x + 0.25, z + 0.75, l);
      both(g(0), g(3), Q, -Q, x + 0.25, z + 0.25, l); both(g(1), g(2), Q, -Q, x + 0.75, z + 0.75, l);
    }
    for (const { a, b, nx, nz, off, ts } of runs.values()) {
      if (a < 0) continue;
      ts.sort((p, q) => p[0] - q[0]);
      for (let i = 0; i < ts.length; i++) {
        let [from, to] = ts[i];
        while (i + 1 < ts.length && ts[i + 1][0] < to + 0.01) to = ts[++i][1];
        const t = (from + to) / 2, w = to - from, spot = (k) => [nx * off + nz * k, nz * off - nx * k];
        found({ a, b, w, ry: Math.atan2(nx, nz), mid: spot(t), ends: [spot(from), spot(to)], t: from });
      }
    }
  };
  const solid = (r, cut, y0, y1, o) => { const [x0, z0, x1, z1] = r; boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], k: 'earth', ...(cut ? { cuts: [cut] } : {}), ...o }); };

  const at = map(areas), over = roofs.length ? map(roofs) : null;
  let n = 0;
  cover(at, -1, (r, cut) => solid(r, cut, 0, wall, { m: cap.m, c: cap.c, rock: ++n }));
  areas.forEach((a, id) => {
    if (a.solid) return;
    cover(at, id, (r, cut) => {
      if (!a.slope && a.y <= 0) { decor.push({ k: 'ground', p: [0, 0, 0], ry: 0, r, cuts: cut && [cut], m: a.m, c: a.c }); return; }
      const [lo, hi, u, v, from, to] = a.slope ?? [];
      solid(r, cut, 0, a.slope ? Math.max(lo, hi) : a.y, { m: a.m, c: a.c, ...(a.slope ? { ramp: ['d', lo, hi, u, v, from, to] } : {}) });
    });
  });
  edges(at, ({ a, b, w, ry, mid, ends, t }) => {
    const p = areas[a], look = looks[p.look], q = areas[b], lie = (l) => ends.map(([x, z]) => heightOf(l, x, z)), low = lie(p);
    if (b < 0) { decor.push({ k: 'bluff', p: [mid[0], 0, mid[1]], ry, w, t, floor: low, top: [wall, wall], ...look }); return; }
    // Between two floors, on the side of the lower one.
    const high = lie(q);
    if (Math.max(high[0] - low[0], high[1] - low[1]) > 0.06) decor.push({ k: 'bluff', p: [mid[0], 0, mid[1]], ry, w, t, floor: low, top: high, bank: 1, ...looks[q.look], ...(q.edge ? { stone: q.edge } : {}) });
  });
  roofs.forEach((a, id) => cover(over, id, (r, cut) => solid(r, cut, a.y - a.thick, a.y, { m: a.m, c: a.c, deck: 1, under: looks[a.look].m })));
  // The rim of a roof is seen from outside of it, wherever there is no rock against it.
  if (over) for (const [id, a] of roofs.entries()) {
    const flip = over.map((v) => (v === id ? -1 : 0));
    edges(flip, ({ w, ry, mid, ends, t }) => {
      const [x, z] = mid, l = areas.findLast((f) => inArea(f, x + Math.sin(ry) * 0.3, z + Math.cos(ry) * 0.3));
      if (l && !l.solid && heightOf(l, x, z) < a.y - 0.1) decor.push({ k: 'bluff', p: [x, 0, z], ry, w, t, floor: [a.y - a.thick, a.y - a.thick], top: [a.y, a.y], bank: 1, ...looks[a.look] });
    });
  }
  // What sticks out of a wall runs on around an outer corner by this share of its depth, so that the two sides meet.
  const bluffs = decor.filter((d) => d.k === 'bluff'), spots = new Map(), spot = (x, z) => `${x.toFixed(2)},${z.toFixed(2)}`;
  const tip = (d, s) => spot(d.p[0] + (s * Math.cos(d.ry) * d.w) / 2, d.p[2] - (s * Math.sin(d.ry) * d.w) / 2);
  for (const d of bluffs) for (const s of [-1, 1]) spots.set(tip(d, s), [...(spots.get(tip(d, s)) ?? []), d]);
  for (const d of bluffs) d.past = [-1, 1].map((s) => {
    const next = spots.get(tip(d, s)).find((q) => q !== d && Math.sin(q.ry - d.ry) * s > 0.1 && q.top[0] === d.top[s > 0 ? 1 : 0]);
    return next ? Math.round(Math.tan(Math.abs(Math.asin(Math.sin((next.ry - d.ry) / 2)))) * 1000) / 1000 : 0;
  });

  const floorAt = (x, z) => { const a = areas.findLast((l) => inArea(l, x, z)); return a && !a.solid ? heightOf(a, x, z) : null; };
  const bounds = (o) => { const p = outline(o, half), xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
  const places = [...areas.filter((a) => !a.solid), ...roofs].map((a) => ({ n: a.n, r: a.o.map(bounds), o: a.o, shape: a.o.map((o) => outline(o, half)), y: a.slope ? Math.min(a.slope[0], a.slope[1]) : a.y, ...(a.wet ? { wet: 1 } : {}), ...(a.t ? { t: a.t } : {}) }));
  return { boxes, decor, floorAt, places };
}
