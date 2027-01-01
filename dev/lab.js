// Runs the matches of test bots (dev/labmatch.mjs) for the page of the gun monitor, a few at a time, each in a process of its own.
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { AGENTS } from '../shared/config.js';
import { MAPS } from '../shared/maps.js';
import { GUNS } from './gunstats.js';
import { local } from './local.mjs';

const MATCH = fileURLToPath(new URL('./labmatch.mjs', import.meta.url)), ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Half of the computer at most. */
const HANDS = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));
let job = null;

const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const from = (l, all, least = 1) => Array.isArray(l) && l.length >= least && new Set(l).size === l.length && l.every((id) => typeof id === 'string' && Object.hasOwn(all, id));
/** The order as it may be carried out, or null. */
export function order(m) {
  if (!m || !from(m.agents, AGENTS) || !from(m.guns, GUNS, 0) || !from(m.maps, MAPS) || !whole(m.bots, 2, 12) || !whole(m.minutes, 1, 30) || !whole(m.matches, 1, 60)) return null;
  return { agents: m.agents, guns: m.guns, maps: m.maps, bots: m.bots, minutes: m.minutes, matches: m.matches, skills: !!m.skills };
}
const some = (l, all, what) => (l.length === 1 ? all[l[0]].name : l.length === Object.keys(all).length ? `mọi ${what}` : `${l.length} ${what}`);
const title = (o) => [some(o.agents, AGENTS, 'nhân vật'), o.guns.length ? some(o.guns, GUNS, 'súng') : 'súng riêng của từng người', some(o.maps, MAPS, 'map'), o.skills ? 'có kỹ năng' : 'không kỹ năng'].join(', ');

const stop = () => { if (job) for (const p of job.kids) p.kill(); };
process.on('exit', stop);

export const startLab = local(20000, (m) => {
  const o = order(m);
  if (!o) return 'Lựa chọn không hợp lệ';
  if (job?.kids.size) return 'Đang chạy một lượt khác';
  const n = Math.min(HANDS, o.matches), run = { id: `bot-${Date.now()}`, name: title(o) };
  const j = job = { run, parts: Array(n).fill(0), kids: new Set(), wrong: '', stopped: false };
  for (let i = 0; i < n; i++) {
    const mine = Array.from({ length: o.matches }, (_, k) => k).filter((k) => k % n === i);
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', MATCH, JSON.stringify({ ...o, mine, run })], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let err = '';
    j.kids.add(p);
    p.stdout.on('data', (d) => { const v = Number(String(d).trim().split('\n').at(-1)); if (Number.isFinite(v)) j.parts[i] = v; });
    p.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    p.on('error', (e) => { j.wrong = e.message; j.kids.delete(p); });
    p.on('exit', (code) => { j.kids.delete(p); if (code && !j.stopped) { j.wrong = 'Trận bot bị lỗi, xem ở terminal'; console.error(err); } });
  }
}, false);
export const stopLab = local(100, () => { if (job) job.stopped = true; stop(); }, false);
export function labState(req, res) {
  const s = job && { id: job.run.id, name: job.run.name, running: job.kids.size > 0, done: job.parts.reduce((a, b) => a + b, 0) / job.parts.length, wrong: job.wrong, stopped: job.stopped };
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(s ?? {}));
}
