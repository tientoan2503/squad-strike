import { inArea } from './terrain.js';

// Builds a map the way tactical maps are drawn: solid town everywhere, with lanes and rooms cut out of it.
// Works on a half-metre grid, so every edge of an area should fall on a multiple of 0.5.
// Boxes are what players collide with; decor (fronts, floors, trims) is modelled by art/town.py.

const CELL = 0.5, PI = Math.PI;
const SIDES = [[-1, 0, PI / 2], [1, 0, -PI / 2], [0, -1, 0], [0, 1, PI]];

/**
 * areas: what people walk on. A later area wins where two overlap.
 *   n       name shown to players, also the callout
 *   r       rectangles [x0, z0, x1, z1]
 *   y       height of the floor
 *   ramp    ['x' | 'z', height at the low end of that axis, height at the high end]; replaces y and takes one rectangle
 *   stairs  true to show the ramp as steps
 *   m, c    material and tint of the floor
 *   look    which entry of `looks` its walls take
 *   trim    colour of the tiles or paint along its walls, its doors and shutters
 *   roof    headroom under a ceiling; without it the area is open to the sky
 *   hop     true if one has to jump to get in, which bots never do
 * looks: name -> what walls are made of, see facade() in art/town.py
 * wall: height of the lowest roofs; tops: extra heights of houses; tints: their colours; gables: colours of tiled roofs, if any
 * slopes: true makes players walk ramps and stairs as smooth slopes instead of rows of steps
 * keep: [x, z, radius] spots on walls that stay bare, for signs
 */
export function carve({ half, areas, looks, wall, tops, tints, gables, slopes, keep = [] }) {
  const W = (half.x * 2) / CELL, H = (half.z * 2) / CELL, at = new Int16Array(W * H).fill(-1), house = new Int16Array(W * H).fill(-1), houses = [];
  const boxes = [], decor = [], ix = (x) => Math.round((x + half.x) / CELL), iz = (z) => Math.round((z + half.z) / CELL);
  areas.forEach((a, n) => { for (const [x0, z0, x1, z1] of a.r) for (let j = iz(z0); j < iz(z1); j++) at.fill(n, j * W + ix(x0), j * W + ix(x1)); });
  const height = (a, x, z) => {
    if (!a.ramp) return a.y;
    const [axis, lo, hi] = a.ramp, [x0, z0, x1, z1] = a.r[0], k = axis === 'x' ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0);
    return lo + (hi - lo) * Math.min(1, Math.max(0, k));
  };
  const cell = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -1 : at[j * W + i]);
  const areaAt = (x, z) => areas[cell(Math.floor((x + half.x) / CELL), Math.floor((z + half.z) / CELL))];
  const floorAt = (x, z) => { const a = areaAt(x, z); return a ? height(a, x, z) : 0; };
  const put = ([x0, z0, x1, z1], y0, y1, k, o = {}) => { boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], k, ...o }); };
  const lay = (k, [x0, z0, x1, z1], y, o = {}) => { decor.push({ k, p: [(x0 + x1) / 2, y, (z0 + z1) / 2], ry: 0, w: x1 - x0, d: z1 - z0, ...o }); };

  /** Covers all cells with the given number by as few rectangles as a greedy sweep finds. */
  const cover = (n) => {
    const done = new Uint8Array(W * H), out = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (at[j * W + i] !== n || done[j * W + i]) continue;
      const open = (x, y) => at[y * W + x] === n && !done[y * W + x];
      let w = 1, h = 1;
      while (i + w < W && open(i + w, j)) w++;
      const row = (y) => { for (let x = i; x < i + w; x++) if (!open(x, y)) return false; return true; };
      while (j + h < H && row(j + h)) h++;
      for (let y = j; y < j + h; y++) done.fill(1, y * W + i, y * W + i + w);
      out.push([i * CELL - half.x, j * CELL - half.z, (i + w) * CELL - half.x, (j + h) * CELL - half.z]);
    }
    return out;
  };

  cover(-1).forEach((r, i) => {
    // Slivers follow the plain wall; anything as wide as a house gets a roof line and a shade of its own.
    const [w, d] = [r[2] - r[0], r[3] - r[1]], big = Math.min(w, d) >= 3, top = wall + (big ? tops[i % tops.length] : 0), c = tints[big ? i % tints.length : 0];
    const gable = big && gables ? gables[i % gables.length] : undefined;
    for (let j = iz(r[1]); j < iz(r[3]); j++) house.fill(houses.length, j * W + ix(r[0]), j * W + ix(r[2]));
    houses.push({ top, c });
    put(r, 0, top, 'block', { c, wall, gable });
    if (Math.min(w, d) >= 6 && !gable) lay('roofstuff', r, top, { c });
  });
  areas.forEach((a, n) => {
    if (a.ramp) {
      const [axis, lo, hi] = a.ramp, [x0, z0, x1, z1] = a.r[0], long = axis === 'x' ? x1 - x0 : z1 - z0, steps = Math.round(long / CELL);
      if (slopes) put(a.r[0], 0, Math.max(lo, hi), '', { ramp: [axis, lo, hi] });
      else for (let i = 0; i < steps; i++) {
        const p = i * CELL, y = lo + ((hi - lo) * (i + 0.5)) / steps;
        put(axis === 'x' ? [x0 + p, z0, x0 + p + CELL, z1] : [x0, z0 + p, x1, z0 + p + CELL], 0, y, '');
      }
      lay('ramp', a.r[0], 0, { axis, lo, hi, m: a.m, c: a.c, stairs: a.stairs, stone: looks[a.look].stone });
    }
    for (const r of cover(n)) {
      if (!a.ramp && a.y > 0) put(r, 0, a.y, 'ground', { m: a.m, c: a.c, side: looks[a.look].foot ?? looks[a.look].wall });
      if (!a.ramp && a.y === 0) lay('floor', r, 0, { m: a.m, c: a.c });
      if (!a.roof) continue;
      const y = (a.ramp ? Math.max(a.ramp[1], a.ramp[2]) : a.y) + a.roof;
      put(r, y, wall, 'block', { c: tints[0] });
      lay('joists', r, y);
    }
  });

  /** Walks along every line between two rows of cells and calls back once per stretch on which key() stays the same. */
  const sweep = (key, found) => {
    for (const [di, dj, ry] of SIDES) {
      const outer = di ? W : H, inner = di ? H : W;
      for (let o = 0; o < outer; o++) {
        let from = 0, cur = null;
        for (let k = 0; k <= inner; k++) {
          const [i, j] = di ? [o, k] : [k, o], v = k < inner ? key(i, j, i + di, j + dj) : null;
          if (v === cur) continue;
          if (cur !== null) {
            const w = (k - from) * CELL, mid = ((from + k) / 2) * CELL, edge = (o + (di + dj > 0 ? 1 : 0)) * CELL;
            const [x, z] = di ? [edge - half.x, mid - half.z] : [mid - half.x, edge - half.z], back = ry === PI / 2 || ry === PI;
            // Cells next to both ends, seen from the wall: left first.
            const side = (q) => { const [a, b] = di ? [o, q] : [q, o]; return [a, b]; }, pair = [side(from), side(k - 1)], past = [side(from - 1), side(k)];
            found({ w, x, z, ry, di, dj, first: pair[0], ends: back ? pair.reverse() : pair, past: back ? past.reverse() : past });
          }
          cur = v; from = k;
        }
      }
    }
  };
  const mid = ([i, j]) => [(i + 0.5) * CELL - half.x, (j + 0.5) * CELL - half.z];
  const bare = (x, z, ry, w) => keep.map(([a, b, r]) => { const dx = a - x, dz = b - z, t = dx * Math.cos(ry) - dz * Math.sin(ry), off = Math.abs(dx * Math.sin(ry) + dz * Math.cos(ry)); return off < 1 && Math.abs(t) < w / 2 + r ? [t - r, t + r] : null; }).filter(Boolean);
  /** Floor at the outer edge of a stretch, half a cell beyond its last cell. */
  const footing = (a, [i, j], [pi, pj]) => { const [x, z] = mid([i, j]); return height(a, x + ((pi - i) * CELL) / 2, z + ((pj - j) * CELL) / 2); };

  // Fronts: one per stretch of wall between corners, seen from the area before it.
  sweep((i, j, a, b) => (cell(i, j) >= 0 && a >= 0 && b >= 0 && a < W && b < H && cell(a, b) < 0 ? `${cell(i, j)}:${house[b * W + a]}` : null), ({ w, x, z, ry, di, dj, first, ends, past }) => {
    const a = areas[cell(...first)], h = houses[house[(first[1] + dj) * W + first[0] + di]], floor = ends.map((e, q) => footing(a, e, past[q]));
    const ceiling = a.roof ? (a.ramp ? Math.max(a.ramp[1], a.ramp[2]) : a.y) + a.roof : 0;
    const corner = past.map(([i, j]) => (cell(i + di, j + dj) >= 0 ? 'out' : cell(i, j) < 0 ? 'in' : ''));
    decor.push({ k: 'facade', p: [x, 0, z], ry, w, floor, top: ceiling || h.top, row: wall - 2.7, inside: !!a.roof, ends: corner, c: h.c, trim: a.trim, s: looks[a.look], bare: bare(x, z, ry, w) });
  });
  // Mouths of covered lanes: the wall above, and stones around the opening.
  sweep((i, j, a, b) => { const p = areas[cell(i, j)], q = areas[cell(a, b)]; return p && q && !p.roof && q.roof ? `${cell(i, j)}:${cell(a, b)}` : null; }, ({ w, x, z, ry, di, dj, first }) => {
    const a = areas[cell(...first)], q = areas[cell(first[0] + di, first[1] + dj)], [fx, fz] = mid([first[0] + di, first[1] + dj]), y = height(q, fx, fz), top = (q.ramp ? Math.max(q.ramp[1], q.ramp[2]) : q.y) + q.roof;
    decor.push({ k: 'facade', p: [x, 0, z], ry, w, floor: [top, top], top: wall, row: wall - 2.7, over: true, ends: ['', ''], c: tints[0], trim: a.trim, s: looks[a.look], bare: bare(x, z, ry, w) });
    if (w >= 1.5) decor.push({ k: 'portal', p: [x, y, z], ry, w, h: top - y, s: looks[a.look] });
  });
  // Where a low ceiling meets a higher one, the wall between the two.
  const ceiling = (a) => (a.ramp ? Math.max(a.ramp[1], a.ramp[2]) : a.y) + a.roof;
  sweep((i, j, a, b) => { const p = areas[cell(i, j)], q = areas[cell(a, b)]; return p?.roof && q?.roof && ceiling(p) - ceiling(q) > 0.1 ? `${cell(i, j)}:${cell(a, b)}` : null; }, ({ w, x, z, ry, di, dj, first }) => {
    const a = areas[cell(...first)], low = ceiling(areas[cell(first[0] + di, first[1] + dj)]);
    decor.push({ k: 'facade', p: [x, 0, z], ry, w, floor: [low, low], top: ceiling(a), row: wall - 2.7, inside: true, over: true, ends: ['', ''], c: tints[0], trim: a.trim, s: looks[a.look], bare: [] });
  });
  // Stone edges where a floor drops away, and a strip where the paving changes.
  sweep((i, j, a, b) => {
    const p = cell(i, j), q = cell(a, b);
    if (p < 0 || q < 0 || p === q || areas[p].ramp) return null;
    const [x, z] = mid([a, b]), d = areas[p].y - height(areas[q], x, z);
    if (d > 0.3) return `lip:${p}`;
    return Math.abs(d) < 0.12 && !areas[q].roof && !areas[p].roof && areas[p].m !== areas[q].m && (areas[q].ramp || p < q) ? `seam:${p}:${q}` : null;
  }, ({ w, x, z, ry, di, dj, first }) => {
    const a = areas[cell(...first)], [bx, bz] = mid([first[0] + di, first[1] + dj]), drop = a.y - height(areas[cell(first[0] + di, first[1] + dj)], bx, bz) > 0.3;
    decor.push({ k: drop ? 'lip' : 'seam', p: [x, a.y, z], ry: ry + PI, w, c: looks[a.look].stone });
  });
  return { boxes, decor, floorAt, places: areas.map(({ n, r, y, ramp, hop }) => ({ n, r, y: ramp ? Math.min(ramp[1], ramp[2]) : y, hop })) };
}

/** Name of the place at a point, for the HUD and for calling out positions. */
export function placeAt(map, x, y, z) {
  let name = '';
  for (const p of map.places ?? []) if (y > p.y - 0.6 && (p.o ? inArea(p, x, z) : p.r.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d))) name = p.n;
  return name;
}
