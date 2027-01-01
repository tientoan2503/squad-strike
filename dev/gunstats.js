// What the gun monitor counts and how it is read. Used by the recorder on the dev server (dev/monitor.js) and by what shows it (dev/gunboard.ts). Plain numbers: no names of people anywhere.
import { AGENTS, WEAPONS } from '../shared/config.js';
import { NUMBERS, TRIALS } from './trialguns.js';

/** Upper ends of the distances, in metres; the last one has none. */
export const BANDS = [6, 12, 25, 40, Infinity], BAND_NAMES = ['0–6 m', '6–12 m', '12–25 m', '25–40 m', 'trên 40 m'];
export const bandOf = (d) => BANDS.findIndex((b) => d <= b);
/** How somebody shoots: aiming and still, aiming on the move, or from the hip. */
export const SITS = ['still', 'walk', 'hip'], SIT_NAMES = ['Đứng ngắm', 'Vừa đi vừa ngắm', 'Không ngắm'];
export const POSES = ['stand', 'run', 'low', 'air'], POSE_NAMES = ['Đứng', 'Di chuyển', 'Ngồi', 'Nhảy'];
/** Shots of a burst: the first five, up to the fifteenth, and the rest. */
export const NTH_NAMES = ['Viên 1–5', 'Viên 6–15', 'Viên 16 trở đi'], nthOf = (n) => (n < 5 ? 0 : n < 15 ? 1 : 2);
/** Every shot of a burst by itself, up to this many, and every so many metres by themselves, up to the last step, which has no end. */
export const SPRAY = 40, STEP = 5, STEPS = 15, stepOf = (d) => Math.min(STEPS - 1, Math.floor(d / STEP));
export const PARTS = { head: 'Đầu', neck: 'Cổ', chest: 'Ngực', belly: 'Bụng', upper: 'Bắp tay', fore: 'Cẳng tay', thigh: 'Đùi', shin: 'Cẳng chân', foot: 'Bàn chân' };
/** All guns that can be counted. */
export const GUNS = Object.fromEntries([...Object.entries(WEAPONS).filter(([, w]) => w.reload), ...Object.entries(NUMBERS)]);
/** Changes with any number of a gun, so that what was counted before a change is told from what came after. */
export const version = ({ name, ...w }) => { let h = 5381; for (const c of JSON.stringify(w)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Distances each kind of gun is made for. */
const HOME = { smg: [0, 1], pdw: [0, 1], drumgun: [0, 1], shotgun: [0], mpistol: [0], pistol: [0, 1], revolver: [1, 2], ar: [2, 3], carbine: [1, 2], br: [2, 3], lmg: [2, 3], dmr: [3, 4], sniper: [3, 4] };
export const homeOf = (id) => HOME[TRIALS[id] ?? id] ?? [];
/** Fewer than this many shots or duels say nothing yet. */
export const ENOUGH = { shots: 300, duels: 100, cell: 20 };

/** The range a share really lies in, 19 times out of 20, in percent. */
export function range(won, n) {
  if (!n) return [0, 100];
  const z = 1.96, p = won / n, mid = p + z * z / (2 * n), off = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)), k = 1 + z * z / n;
  return [100 * Math.max(0, mid - off) / k, 100 * Math.min(1, (mid + off) / k)];
}
const median = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const tally = () => ({ n: 0, hit: 0, head: 0 });
const add = (t, n, hit, head) => { t.n += n; t.hit += hit; t.head += head; };

/** Which matches count. f: { match, map, mode, test } */
export const picked = (all, f) => all.filter((r) => (f.match ? (r.run?.id ?? r.id) === f.match : (f.test || !r.test) && (!f.map || r.map === f.map) && (!f.mode || r.mode === f.mode)));
/**
 * Adds matches up. who: 'h' people, 'b' the bots of the game, 't' test bots (dev/labmatch.mjs). old: counts what was shot before the numbers of a gun were last changed, too.
 * A duel between a person and a bot says more about the two than about their guns, so only those among the same kind make a win rate. Nor do two with the same gun, or the same character, say which is better.
 */
export function summarise(records, { who = 'h', old = false } = {}) {
  const guns = {}, people = {}, cells = BANDS.map(() => SITS.map(() => ({ n: 0, ttk: [], guns: {} }))), now = Object.fromEntries(Object.entries(GUNS).map(([id, w]) => [id, version(w)]));
  const fresh = (id, v) => GUNS[id] && (old || v === now[id]);
  const gun = (id) => (guns[id] ??= { id, name: GUNS[id].name, ms: 0, kills: 0, deaths: 0, caught: 0, reloads: 0, left: 0, dmg: 0, all: 0, shots: tally(), won: 0, duels: 0, ttk: [], bands: BANDS.map(() => ({ won: 0, duels: 0, ...tally() })), nth: NTH_NAMES.map(tally), sits: SITS.map(tally), poses: POSES.map(tally), held: [tally(), tally()], spray: [0, 1].map(() => Array.from({ length: SPRAY }, tally)), reach: Array.from({ length: STEPS }, () => ({ ...tally(), dmg: 0 })), parts: {}, versus: {} });
  const fights = Array.from({ length: STEPS }, () => 0);
  const man = (id) => (people[id] ??= { id, name: AGENTS[id]?.name ?? id, ms: 0, kills: 0, deaths: 0, dmg: 0, won: 0, duels: 0 });
  for (const r of records) {
    for (const [id, v, w, agent, ms, kills, deaths, caught, reloads, left, dmg] of r.use) if (w === who && fresh(id, v)) { const g = gun(id); g.ms += ms; g.kills += kills; g.deaths += deaths; g.caught += caught; g.reloads += reloads; g.left += left; g.dmg += dmg; const p = man(agent); p.ms += ms; p.kills += kills; p.deaths += deaths; p.dmg += dmg; }
    for (const [id, v, w, band, sit, pose, held, nth, n, hit, head] of r.shots) {
      if (w !== who || !fresh(id, v)) continue;
      const g = gun(id);
      g.all += n;
      if (band < 0) continue; // at nobody
      for (const t of [g.shots, g.bands[band], g.nth[nth], g.sits[sit], g.poses[pose]]) add(t, n, hit, head);
      // Holding a gun down only matters once it has begun to climb.
      if (nth && held >= 0) add(g.held[held], n, hit, head);
    }
    for (const [id, v, w, aimed, nth, n, hit] of r.spray ?? []) if (w === who && fresh(id, v)) add(gun(id).spray[aimed][nth], n, hit, 0);
    for (const [id, v, w, step, n, hit, dmg] of r.reach ?? []) if (w === who && fresh(id, v)) { const t = gun(id).reach[step]; add(t, n, hit, 0); t.dmg += dmg; }
    for (const [id, v, w, part, n, dmg] of r.parts ?? []) if (w === who && fresh(id, v)) { const t = (gun(id).parts[part] ??= { n: 0, dmg: 0 }); t.n += n; t.dmg += dmg; }
    for (const [band, a, av, aw, as, b, bv, bw, bs, ttk, by, to, step] of r.duels) {
      if (aw === who && fresh(a, av) && ttk >= 0) { gun(a).ttk.push(ttk); cells[band][as].ttk.push(ttk); }
      if (aw === who || bw === who) { cells[band][aw === who ? as : bs].n++; if (step !== undefined) fights[step]++; }
      if (aw !== who || bw !== who) continue;
      if (by !== to && fresh(a, av) && fresh(b, bv)) for (const [id, won] of [[by, 1], [to, 0]]) { const p = man(id); p.duels++; p.won += won; }
      if (a === b) continue;
      if (fresh(a, av) && fresh(b, bv)) for (const [id, other, won] of [[a, b, 1], [b, a, 0]]) { const c = (gun(id).versus[other] ??= { won: 0, duels: 0 }); c.duels++; c.won += won; }
      for (const [id, v, sit, won] of [[a, av, as, 1], [b, bv, bs, 0]]) {
        if (!fresh(id, v)) continue;
        const g = gun(id), c = (cells[band][sit].guns[id] ??= { won: 0, duels: 0 });
        for (const t of [g, g.bands[band], c]) { t.duels++; t.won += won; }
      }
    }
  }
  const list = Object.values(guns).map((g) => ({ ...g, ttks: g.ttk.sort((a, b) => a - b), ttk: median(g.ttk), fights: g.ttk.length, says: verdicts(g) })).sort((a, b) => b.ms - a.ms);
  return { guns: list, people: Object.values(people).sort((a, b) => b.won / (b.duels || 1) - a.won / (a.duels || 1)), cells: grid(cells), fights };
}
const rate = (t) => (t.n ? t.hit / t.n : 0);
/** What stands out about a gun, in words. Only what the numbers are enough for. */
export function verdicts(g) {
  const out = [];
  if (g.duels >= ENOUGH.duels) {
    const p = 100 * g.won / g.duels, [lo, hi] = range(g.won, g.duels);
    if (p > 55 && lo > 50) out.push('Mạnh quá'); else if (p < 45 && hi < 50) out.push('Yếu quá'); else out.push('Cân');
    const far = g.bands.map((b, i) => ({ i, lo: b.duels >= ENOUGH.cell ? range(b.won, b.duels)[0] : 0 })).filter((b) => b.lo > 50 && !homeOf(g.id).includes(b.i));
    if (homeOf(g.id).length && far.length) out.push(`Lấn vai ở ${far.map((b) => BAND_NAMES[b.i]).join(', ')}`);
  }
  if (g.shots.n >= ENOUGH.shots) {
    const [first, , last] = g.nth;
    if (first.n >= 50 && last.n >= 50 && rate(last) < rate(first) / 3) out.push('Giật gắt từ viên 16');
    const [free, held] = g.held;
    if (free.n >= 100 && held.n >= 100 && rate(held) < rate(free) * 1.1) out.push('Ghìm không có lợi');
  }
  return out.length ? out : ['Chưa đủ số liệu'];
}
/** Every distance and way of shooting: how often it comes up, which guns do well there, and how much a new one is missed. */
function grid(cells) {
  const all = cells.flat().reduce((n, c) => n + c.n, 0), usual = median(cells.flat().flatMap((c) => c.ttk));
  return cells.map((row) => row.map((c) => {
    const ttk = median(c.ttk), share = all ? c.n / all : 0, tried = Object.entries(c.guns).filter(([, g]) => g.duels >= ENOUGH.cell);
    const good = tried.filter(([, g]) => g.won / g.duels >= 0.5).sort((a, b) => b[1].won / b[1].duels - a[1].won / a[1].duels).map(([id]) => id);
    // Few good guns, slow kills and often needed: that is where something is missing.
    const lack = tried.length >= 3 && c.n >= ENOUGH.duels ? 100 * share * (usual ? Math.max(ttk ?? usual, 100) / Math.max(usual, 100) : 1) / Math.max(1, good.length) : null;
    return { n: c.n, share, ttk, good, tried: tried.length, lack };
  }));
}
