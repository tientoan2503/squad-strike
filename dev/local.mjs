// Shared by everything on the dev server that writes files: only a page opened on this same machine may, and dist/ follows.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/** Turns `work(message)` into a request handler. work returns a problem to report, or nothing when all went well. `build`: whether the game itself changes by it. */
export const local = (limit, work, build = true) => async (req, res) => {
  const end = (code, text) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end(text); };
  const { origin, host } = req.headers;
  if (req.method !== 'POST' || !HERE.includes(req.socket.remoteAddress) || origin !== `http://${host}` || req.headers['content-type'] !== 'application/json') { end(403, 'Chỉ lưu được từ máy đang chạy dev'); return; }
  try {
    const parts = [];
    let size = 0;
    for await (const part of req) { if ((size += part.length) > limit) { end(413, 'Dữ liệu quá dài'); return; } parts.push(part); }
    const problem = work(JSON.parse(Buffer.concat(parts).toString('utf8')));
    if (problem) { end(400, problem); return; }
    if (build) rebuild();
    end(200, 'ok');
  } catch (e) { end(500, String(e)); }
};

let running = false, again = false;
/** Refreshes dist/, which "npm run play" serves, so the normal game shows the change after a reload. One build at a time. */
function rebuild() {
  if (running) { again = true; return; }
  running = true;
  // A process of its own: inside the dev server this would come out as a development build, test panel included.
  const { NODE_ENV, ...env } = process.env, root = fileURLToPath(new URL('..', import.meta.url));
  const p = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'warn'], { cwd: root, env, stdio: 'inherit' });
  const done = () => { running = false; if (again) { again = false; rebuild(); } };
  p.on('error', (e) => { console.error('Không build lại được:', e.message); done(); });
  p.on('exit', (code) => { console.log(code ? 'Build lại bị lỗi, bản npm run play vẫn như cũ.' : 'Đã build lại. Tải lại trang game để thấy.'); done(); });
}
