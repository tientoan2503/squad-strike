// Writes src/pose.json for the sliders on /dev/. Dev server only, and only for a page opened on this same machine.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AGENTS } from '../shared/config.js';

const FILE = new URL('../src/pose.json', import.meta.url), HERE = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/** The text to store, or null when `next` is not every stance and movement, plus those some agents do their own way, each with a full set of sensible numbers. */
export function checked(next, now) {
  if (!next || typeof next !== 'object') return null;
  const isObj = (a) => !!a && typeof a === 'object' && !Array.isArray(a);
  const same = (a, b) => isObj(a) && Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => Object.hasOwn(a, k));
  /** Copies the stances of `from` in the file's own order, or returns null if any number is missing or wild. */
  const tidy = (from) => {
    const out = {};
    for (const [stance, set] of Object.entries(now.all)) {
      if (!Object.hasOwn(from, stance)) continue;
      const mine = from[stance];
      if (!same(mine, set) || !Object.values(mine).every((v) => Number.isFinite(v) && Math.abs(v) <= 3)) return null;
      out[stance] = Object.fromEntries(Object.keys(set).map((k) => [k, Math.round(mine[k] * 1000) / 1000]));
    }
    return Object.keys(from).every((k) => k in out) ? out : null;
  };
  if (!same(next, now) || !same(next.all, now.all) || !isObj(next.own)) return null;
  const all = tidy(next.all), own = {};
  for (const [id, sets] of Object.entries(next.own)) {
    if (!Object.hasOwn(AGENTS, id) || !isObj(sets) || !(own[id] = tidy(sets))) return null;
    if (!Object.keys(own[id]).length) delete own[id];
  }
  return all && JSON.stringify({ all, own }, null, 2) + '\n';
}

/** Refreshes dist/, which "npm run play" serves, so the normal game shows the new pose after a reload. */
function rebuild() {
  // A process of its own: inside the dev server this would come out as a development build, test panel included.
  const { NODE_ENV, ...env } = process.env, root = fileURLToPath(new URL('..', import.meta.url));
  const p = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'warn'], { cwd: root, env, stdio: 'inherit' });
  p.on('error', (e) => console.error('Không build lại được:', e.message));
  p.on('exit', (code) => console.log(code ? 'Build lại bị lỗi, bản npm run play vẫn dùng dáng cũ.' : 'Đã build lại với dáng mới. Tải lại trang game để thấy.'));
}

export async function savePose(req, res) {
  const end = (code, text) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end(text); };
  const { origin, host } = req.headers;
  if (req.method !== 'POST' || !HERE.includes(req.socket.remoteAddress) || origin !== `http://${host}` || req.headers['content-type'] !== 'application/json') { end(403, 'Chỉ lưu được từ máy đang chạy dev'); return; }
  try {
    let body = '';
    for await (const part of req) if ((body += part).length > 200000) { end(413, 'Dữ liệu quá dài'); return; }
    const text = checked(JSON.parse(body), JSON.parse(fs.readFileSync(FILE, 'utf8')));
    if (!text) { end(400, 'Số không hợp lệ'); return; }
    fs.writeFileSync(FILE, text);
    rebuild();
    end(200, 'ok');
  } catch (e) { end(500, String(e)); }
}
