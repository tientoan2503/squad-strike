// Đo một map: node .claude/skills/lam-map/scripts/kiem-tra.mjs <id>. Chạy từ thư mục gốc của dự án, xong trong khoảng 10 giây.
import { pathToFileURL } from 'node:url';
const at = (f) => import(pathToFileURL(`${process.cwd()}/${f}`));
const { MAPS } = await at('shared/maps.js'), { useMap, lineOfSight, clear } = await at('shared/map.js'), { coverage, findPath } = await at('server/bots.js');
const id = process.argv[2] ?? 'rift', m = MAPS[id];
if (!m) { console.log('Không có map', id, '- chọn:', Object.keys(MAPS).join(', ')); process.exit(1); }
useMap(id);
const eye = (s, h = 1.6) => [s.x, s.y + h, s.z], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), spots = coverage();
console.log(`${id}: ${m.half.x * 2} x ${m.half.z * 2} m, ${m.boxes.length} khối va chạm, ${(m.objects ?? []).length} vật rời, ${spots.length} ô đi được`);

// 1. Vật kẹt vào tường, vào đất hay vào nhau
let stuck = 0;
for (const a of m.boxes.filter((b) => b.prop)) for (const b of m.boxes) {
  if (a === b || b.ramp || (a.quad && (!b.prop || b.quad)) || a.max[1] <= b.min[1] + 0.03 || a.min[1] >= b.max[1] - 0.03) continue;
  const lo = [0, 2].map((i) => Math.max(a.min[i], b.min[i]) + 0.03), hi = [0, 2].map((i) => Math.min(a.max[i], b.max[i]) - 0.03);
  if (lo[0] >= hi[0] || lo[1] >= hi[1]) continue;
  let hit = false;
  for (let i = 0; i <= 8 && !hit; i++) for (let j = 0; j <= 8 && !hit; j++) hit = !clear(b, lo[0] + ((hi[0] - lo[0]) * i) / 8, lo[1] + ((hi[1] - lo[1]) * j) / 8);
  if (hit) { stuck++; console.log('  KẸT', a.prop, a.min.map((v) => v.toFixed(1)).join(', '), 'trong', b.prop ?? (b.k || 'tường')); }
}
console.log('Vật bị kẹt:', stuck);

// 2. Chống camp nhà
for (const team of ['blue', 'red']) {
  const halls = (m.fountains ?? []).filter((f) => f.team === team).map((f) => f.r), inside = (s) => halls.some(([a, b, c, d]) => s.x > a && s.x < c && s.z > b && s.z < d), start = m.spawns[team];
  const out = spots.filter((s) => (halls.length ? !inside(s) : dist(s, start[0]) > 25)), seen = start.map((s) => out.filter((q) => dist(q, start[0]) > 34 && lineOfSight(eye(q), eye(s, 1.2))).length);
  console.log(`${team}: mỗi điểm hồi sinh bị nhìn thấy từ`, seen.join(', '), 'ô ngoài nhà, cách trên 34 m (nên là 0)');
  if (!halls.length) continue;
  const doors = [], home = spots.filter(inside);
  for (const s of out) if (home.some((h) => dist(h, s) < 1.1 && Math.abs(h.y - s.y) < 0.5)) { const d = doors.find((q) => q.some((c) => dist(c, s) < 2)); if (d) d.push(s); else doors.push([s]); }
  const mid = doors.map((d) => d[d.length >> 1]), away = out.filter((q) => mid.every((d) => dist(q, d) > 14)), sees = away.map((q) => mid.map((d) => lineOfSight(eye(q), eye(d, 1.2))));
  console.log(`  ${mid.length} cửa (nên từ 2). Số ô ở xa canh được 0, 1, 2... cửa cùng lúc:`, [...mid, 0].map((_, k) => sees.filter((v) => v.filter(Boolean).length === k).length).join(', '));
  mid.forEach((d, i) => console.log(`  cửa ${d.x}, ${d.z}: bị ngắm từ xa nhất ${Math.max(0, ...away.filter((_, j) => sees[j][i]).map((q) => dist(q, d))).toFixed(0)} m`));
}

// 2b. Bắn tỉa từ nhà sang nhà: lấy mẫu những ô cách điểm hồi sinh dưới 30 m
const home = (team) => spots.filter((s) => dist(s, m.spawns[team][2]) < 30).filter((_, i, l) => i % Math.ceil(l.length / 250) === 0), us = home('blue'), them = home('red');
let long = 0; const where = new Map();
for (const a of us) for (const b of them) if (lineOfSight(eye(a), eye(b, 1.3))) { long++; const k = `(${a.x}, ${a.z}) -> (${b.x}, ${b.z})`; if (where.size < 5) where.set(k, 1); }
console.log(`Nhà này nhìn thấy nhà kia: ${((100 * long) / (us.length * them.length)).toFixed(2)}% số cặp ô (nên là 0)`, [...where.keys()].join(' '));

// 3. Cân bằng: quãng đường tới từng điểm
const walk = (a, b) => { let f = [a.x, a.z], n = 0; for (const p of findPath(a, b)) { n += Math.hypot(p[0] - f[0], p[1] - f[1]); f = p; } return n; };
for (const s of [...(m.lanes ?? []).map((l, i) => ({ n: `đường ${i + 1}`, ...l })), ...m.sites.map(({ n, r, y }) => ({ n: `điểm ${n}`, x: (r[0] + r[2]) / 2, y, z: (r[1] + r[3]) / 2 }))]) console.log(`${s.n}: đỏ ${walk(m.spawns.red[2], s).toFixed(0)} m, xanh ${walk(m.spawns.blue[2], s).toFixed(0)} m`);

// 4. Đường ngắm dài và chỗ trống
const some = spots.filter((_, i) => i % 6 === 0), longest = some.map((a) => some.reduce((n, b) => { const d = dist(a, b); return d > n && lineOfSight(eye(a), eye(b)) ? d : n; }, 0)).sort((a, b) => a - b);
console.log(`Đường ngắm: dài nhất ${longest.at(-1).toFixed(0)} m, trung bình ${longest[longest.length >> 1].toFixed(0)} m`);
const things = m.boxes.filter((b) => b.prop || b.on !== undefined || ['lowwall', 'parapet', 'pillar'].includes(b.k)), bare = spots.filter((s) => things.every((b) => Math.hypot(Math.max(b.min[0] - s.x, 0, s.x - b.max[0]), Math.max(b.min[2] - s.z, 0, s.z - b.max[2])) > 6));
console.log(`Cách chỗ nấp hơn 6 m: ${((100 * bare.length) / spots.length).toFixed(0)}% số ô`, bare.filter((_, i) => i % 40 === 0).map((s) => `(${s.x}, ${s.z})`).join(' '));
process.exit(0);
