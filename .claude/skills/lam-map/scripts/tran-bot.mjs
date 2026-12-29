// Cho 9 bot đánh nhau 6 phút 40 giây trong game, chạy mất khoảng 15 giây: node .claude/skills/lam-map/scripts/tran-bot.mjs <id>. Chạy từ thư mục gốc.
import { pathToFileURL } from 'node:url';
const at = (f) => import(pathToFileURL(`${process.cwd()}/${f}`));
const { Hub } = await at('server/hub.js'), world = await at('shared/map.js'), id = process.argv[2] ?? 'rift'; let now = 1e12; Date.now = () => now;
const hub = new Hub({}), c = hub.connect({ readyState: 1, send() {} });
c.receive({ t: 'join', code: '', mode: 'tdm', map: id, name: 'a', agent: 'loi' });
for (let i = 0; i < 9; i++) c.receive({ t: 'bot', add: true });
c.receive({ t: 'start' });
const room = [...hub.rooms.values()][0]; room.cheat.endless = true;
const T = [], heat = {}, still = new Map(); let stuck = 0, kills = { red: 0, blue: 0 }, dead = new Map(), quick = 0, deaths = 0, born = new Map();
for (let i = 0; i < 8000; i++) {
  const t = performance.now(); hub.tick((now += 50)); T.push(performance.now() - t);
  for (const p of room.players.values()) { if (!p.bot) continue;
    if (p.alive && dead.get(p)) born.set(p, i);
    if (!p.alive && dead.get(p) === false) { kills[p.team]++; deaths++; if (i - (born.get(p) ?? 0) < 80) quick++; }
    dead.set(p, !p.alive); if (!p.alive) continue;
    const s = still.get(p); if (s && Math.hypot(p.x - s.x, p.z - s.z) < 1) { if (++s.n === 300) { stuck++; console.log('bot kẹt ở', p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1)); } } else still.set(p, { x: p.x, z: p.z, n: 0 });
    let n = ''; for (const q of world.MAP.places) if (p.y > q.y - .6 && q.r.some(([a, b, c, d]) => p.x >= a && p.x <= c && p.z >= b && p.z <= d)) n = q.n.replace(/^(Blue|Red) /, ''); heat[n] = (heat[n] ?? 0) + 1; } }
T.sort((a, b) => a - b); const sum = Object.values(heat).reduce((a, b) => a + b);
console.log(id, 'mỗi nhịp server, ms: trung bình', (T.reduce((a, b) => a + b) / T.length).toFixed(3), 'p99', T[T.length * .99 | 0].toFixed(2), 'cao nhất', T.at(-1).toFixed(1), '| số lần chết', kills, '| chết trong 4 giây sau hồi sinh', quick, '| bot kẹt', stuck);
console.log('Bot ở đâu:', Object.entries(heat).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(100 * v / sum).toFixed(0)}%`).join(', '));
process.exit(0);
