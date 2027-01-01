// Has Claude read what the gun monitor counted and say what it means. Only numbers of guns go out, no names of people; what comes back is kept in dev/monitor-log/reviews/.
// Signing in is up to whoever runs the dev server: ANTHROPIC_API_KEY, or `ant auth login`. Without it, the same text can be copied and put to Claude by hand.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AGENTS, HIP } from '../shared/config.js';
import { MAPS } from '../shared/maps.js';
import { BANDS, BAND_NAMES, GUNS, PARTS, POSE_NAMES, SIT_NAMES, STEP, homeOf, picked, range, summarise } from './gunstats.js';
import { local } from './local.mjs';
import { readMatches } from './monitor.js';
import { TRIALS } from './trialguns.js';

const DIR = fileURLToPath(new URL('./monitor-log/reviews/', import.meta.url)), MODEL = 'claude-opus-5-6';
/** Dollars for a million tokens, in and out. */
const PRICE = [4, 20];

const SYSTEM = `Bạn là người cân bằng súng cho Squad Strike, game bắn súng 3D trên trình duyệt, làm cho vui. Bạn nhận số liệu đo trong trận và số thiết kế của từng súng, rồi viết bản đánh giá cho người làm game. Người này không rành thống kê, nên viết tiếng Việt ngắn, dễ hiểu, giải thích vì sao.

Mỗi dòng súng phải có vai riêng, không cần súng nào cũng thắng 50% ở mọi tầm:
- Súng trường: mức trung bình, cân giữa tốc độ bắn, khoảng cách và sát thương.
- Tiểu liên: rút, ngắm và xả đạn nhanh; đổi lại tản rộng ở xa và sát thương yếu hơn.
- Súng máy: đạn to, băng nhiều, sát thương khá, tốc độ bắn ngang súng trường; rút, ngắm và di chuyển chậm hơn.
- Súng thiện xạ (DMR): ở giữa súng trường và bắn tỉa.
- Hoa cải: chỉ mạnh ở sát người. Bắn tỉa: chỉ mạnh ở xa.

Cách đọc số liệu:
- "thắng" là phần trăm thắng đấu súng, chỉ tính khi hai bên cầm súng khác nhau. [thấp–cao] là khoảng sai số 95%. Hai khoảng chồng lên nhau thì chưa kết luận được súng nào hơn. Ô ít lần đấu thì đừng dựa vào.
- "hạ" là thời gian trung vị từ phát trúng đầu tiên đến lúc địch chết, chỉ tính địch đang đầy máu. 0 giây nghĩa là một phát chết.
- "trúng" chỉ tính phát có địch gần tâm.
- Nguồn "bot test" là bot có giật, tản và tay run mô phỏng người. Cách chúng chọn tư thế và nhận ra địch ở xa là ước lượng, và chúng ít khi áp sát dưới 6 m, nên súng tầm gần bị thiệt. Nguồn "bot thường" không có giật, nên không dùng để kết luận về giật.

Yêu cầu:
- Chỉ dùng số có trong dữ liệu. Điều suy đoán thì nói rõ là suy đoán.
- Đề xuất đổi số: mỗi súng nhiều nhất 2 số, mỗi số đổi không quá 20%, chỉ khi số liệu đủ chắc. Chọn số đánh đúng nguyên nhân và giữ vai của súng. Súng đang ổn thì để trống. "key" là đường dẫn đúng như trong số thiết kế, ví dụ dmg hoặc free.up.
- Chỗ thiếu: tình huống hay gặp mà ít súng làm tốt, đúng với vai. Gợi ý súng mới bằng vai trò và chỉ số, không chép súng quân sự có thật.
- Nêu điều số liệu này chưa trả lời được, và lượt thử tiếp theo nên chạy để trả lời.`;

const text = { type: 'string' }, obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false }), list = (items) => ({ type: 'array', items });
const SCHEMA = obj({
  headline: { type: 'string', description: 'Kết luận quan trọng nhất, một câu' },
  summary: { type: 'string', description: 'Tình hình chung, 2 đến 4 câu' },
  guns: list(obj({
    id: { type: 'string', description: 'Mã súng trong dữ liệu' },
    verdict: { type: 'string', enum: ['strong', 'weak', 'fine', 'role', 'unsure'], description: 'strong: mạnh quá, weak: yếu quá, fine: ổn, role: sức ổn nhưng lệch vai, unsure: chưa đủ số liệu' },
    sure: { type: 'string', enum: ['high', 'medium', 'low'] },
    why: { type: 'string', description: 'Vì sao, kèm số liệu làm chứng, 1 đến 3 câu' },
    changes: list(obj({ key: text, to: { type: 'number' }, why: { type: 'string', description: 'Một câu' } })),
  })),
  pairs: list(obj({ title: text, why: text })),
  gaps: list(obj({ where: text, need: text, idea: text })),
  limits: list(text),
  next: list(obj({ goal: text, how: { type: 'string', description: 'Nhân vật, súng, bản đồ, kỹ năng, số trận' } })),
});
SCHEMA.properties.pairs.description = 'Điều đáng chú ý khi so các súng với nhau: trùng vai, khắc nhau, ai giữ tầm nào. Nhiều nhất 4';

const pc = (a, b) => (b ? Math.round((100 * a) / b) : null), win = (t) => { if (!t.duels) return '-'; const [lo, hi] = range(t.won, t.duels); return `${pc(t.won, t.duels)}% [${Math.round(lo)}–${Math.round(hi)}] /${t.duels}`; };
const hit = (t) => (t.n ? `${pc(t.hit, t.n)}% /${t.n}` : '-');
const WHO = { h: 'người chơi', b: 'bot thường', t: 'bot test' };

/** What Claude gets to read. */
export function dossier(all, f) {
  const some = picked(all, f), { guns, people, cells, fights } = summarise(some, f), out = [], line = (...l) => out.push(l.join(' | '));
  const count = (k, names) => Object.entries(Object.groupBy(some, (r) => r[k])).map(([v, l]) => `${names(v)} ${l.length}`).join(', ');
  out.push(`Nguồn: ${WHO[f.who]}. ${some.length} trận, ${Math.round(some.reduce((n, r) => n + r.ms, 0) / 60000)} phút. Bản đồ: ${count('map', (v) => MAPS[v]?.name ?? v)}. Chế độ: ${count('mode', (v) => (v === 'guns' ? 'không kỹ năng' : `${v}, có kỹ năng`))}.`);
  out.push(`Máu nhân vật: ${[...new Set(people.map((p) => AGENTS[p.id]?.hp))].join(', ')}. Không ngắm thì tản x${HIP.spread}, giật x${HIP.kick}.`, '', '## Số thiết kế (key: giá trị; góc tính bằng radian, thời gian bằng giây, rpm là viên mỗi phút)');
  for (const g of guns) { const { name, kind, ...w } = GUNS[g.id]; out.push(`${g.id} = ${name} (${kind}${TRIALS[g.id] ? `, đang thử, dự kiến thay ${TRIALS[g.id]}` : ''}${w.sidearm ? ', súng phụ' : ''}; tầm mong muốn: ${homeOf(g.id).map((i) => BAND_NAMES[i]).join(', ') || 'chưa đặt'}): ${JSON.stringify(w)}`); }
  out.push('', '## Kết quả chung');
  line('súng', 'thắng', 'hạ (s)', 'sát thương/phút', 'trúng', 'trúng đầu', 'viên/mạng', 'mạng', 'chết khi đang nạp', 'đạn còn khi nạp');
  for (const g of guns) line(g.id, win(g), g.ttk === null ? '-' : g.ttk / 1000, Math.round(g.dmg / (g.ms / 60000)), hit(g.shots), pc(g.shots.head, g.shots.hit) + '%', g.kills ? (g.all / g.kills).toFixed(1) : '-', g.kills, `${pc(g.caught, g.deaths)}% /${g.deaths}`, g.reloads ? `${pc(g.left, g.reloads)}%` : '-');
  out.push('', '## Thắng theo khoảng cách');
  line('súng', ...BAND_NAMES);
  for (const g of guns) line(g.id, ...g.bands.map(win));
  out.push('', '## Trúng theo khoảng cách');
  line('súng', ...BAND_NAMES);
  for (const g of guns) line(g.id, ...g.bands.map(hit));
  out.push('', '## Trúng theo cách bắn');
  line('súng', 'viên 1–5', 'viên 6–15', 'viên 16+', ...SIT_NAMES, ...POSE_NAMES, 'từ viên 6 không ghìm', 'từ viên 6 có ghìm');
  for (const g of guns) line(g.id, ...[...g.nth, ...g.sits, ...g.poses, ...g.held].map(hit));
  out.push('', '## Trúng vào đâu (phần trăm số phát trúng)');
  for (const g of guns) { const n = Object.values(g.parts).reduce((a, p) => a + p.n, 0); if (n) line(g.id, ...Object.entries(PARTS).filter(([k]) => g.parts[k]).map(([k, v]) => `${v} ${pc(g.parts[k].n, n)}%`)); }
  out.push('', '## Đối đầu (hàng thắng cột bao nhiêu phần trăm / số lần)');
  line('súng', ...guns.map((g) => g.id));
  for (const g of guns) line(g.id, ...guns.map((o) => { const v = g.versus[o.id]; return v ? `${pc(v.won, v.duels)}/${v.duels}` : '-'; }));
  if (people.length > 1) { out.push('', '## Nhân vật (có thể cầm súng khác nhau)'); for (const p of people) line(p.name, win(p), `${Math.round(p.dmg / (p.ms / 60000))} sát thương/phút`); }
  const sum = fights.reduce((a, b) => a + b, 0);
  if (sum) out.push('', `## Đấu súng xảy ra ở bao xa (phần trăm mỗi ${STEP} m, từ 0 m)`, fights.map((n) => pc(n, sum)).join(', '));
  out.push('', '## Từng tình huống: tỉ lệ gặp, hạ trung vị, súng thắng từ 50%');
  BANDS.forEach((_, i) => cells[i].forEach((c, k) => { if (c.n >= 20) line(`${BAND_NAMES[i]}, ${SIT_NAMES[k].toLowerCase()}`, `${Math.round(100 * c.share)}% (${c.n})`, c.ttk === null ? '-' : `${c.ttk / 1000} s`, c.good.join(' ') || 'không có'); }));
  return { empty: !guns.length, text: out.join('\n') };
}

const filter = (m) => ({ match: String(m?.match ?? ''), map: String(m?.map ?? ''), mode: String(m?.mode ?? ''), who: Object.hasOwn(WHO, m?.who) ? m.who : 'h', test: !!m?.test, old: !!m?.old });
/** Drops what does not fit the guns as they are: unknown guns and numbers, and steps that are too large. */
export function sound(r) {
  const at = (w, key) => key.split('.').reduce((o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined), w);
  return { ...r, guns: r.guns.filter((g) => Object.hasOwn(GUNS, g.id)).map((g) => ({ ...g, name: GUNS[g.id].name, changes: g.changes.map((c) => ({ ...c, from: at(GUNS[g.id], c.key) })).filter((c) => typeof c.from === 'number' && Number.isFinite(c.to) && c.to > 0 && c.to !== c.from && Math.abs(c.to / c.from - 1) <= 0.25) })) };
}
export function keep(review, more) {
  const r = { at: Date.now(), ...more, review: sound(review) };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(`${DIR}${r.at}.json`, JSON.stringify(r));
  return r;
}
const kept = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().reverse().slice(0, 20).flatMap((f) => { try { return [JSON.parse(fs.readFileSync(DIR + f, 'utf8'))]; } catch { return []; } }) : []);

let job = null;
const wrong = (A, e) => {
  if (e instanceof A.APIUserAbortError) return 'Đã dừng.';
  if (e instanceof A.AuthenticationError) return 'signin';
  if (e instanceof A.RateLimitError) return 'Claude đang giới hạn số lượt. Chờ một phút rồi thử lại.';
  if (e instanceof A.APIConnectionError) return 'Không nối được tới Claude. Kiểm tra mạng rồi thử lại.';
  if (e instanceof A.APIError) return /credit/i.test(e.message) ? 'Tài khoản Claude API hết tiền. Nạp thêm ở mục Billing trong Claude Console.' : `Claude báo lỗi ${e.status ?? ''}: ${e.message}`;
  return /auth|credential|api.?key/i.test(String(e?.message)) ? 'signin' : String(e?.message ?? e);
};
async function ask(j, data) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  try {
    const stream = new Anthropic().beta.messages.stream({
      model: MODEL, max_tokens: 64000, system: SYSTEM, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `${data}\n\nViết bản đánh giá từ số liệu trên.` }],
    });
    j.stop = () => stream.abort();
    stream.on('text', (_, all) => { j.written = all.length; });
    const m = await stream.finalMessage();
    if (m.stop_reason !== 'end_turn') throw new Error(m.stop_reason === 'max_tokens' ? 'Bài viết dài quá nên bị cắt. Thử lọc bớt súng.' : `Claude không viết được bài này (${m.stop_reason}). Thử lại.`);
    const u = m.usage;
    keep(JSON.parse(m.content.filter((b) => b.type === 'text').map((b) => b.text).join('')), { by: m.model, filter: j.filter, cost: (u.input_tokens * PRICE[0] + u.output_tokens * PRICE[1]) / 1e6 });
  } catch (e) { j.wrong = wrong(Anthropic, e); }
}
export const startReview = local(2000, (m) => {
  if (job?.running) return 'Claude đang viết một bài khác';
  const f = filter(m), d = dossier(readMatches(), f);
  if (d.empty) return 'Chưa có số liệu nào với lựa chọn này';
  const j = job = { running: true, filter: f, began: Date.now(), written: 0, wrong: '', stop: () => {} };
  ask(j, d.text).catch((e) => { j.wrong = String(e?.message ?? e); }).finally(() => { j.running = false; });
}, false);
export const stopReview = local(100, () => { job?.stop(); }, false);
const send = (res, v, type = 'application/json') => { res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(v); };
export const reviewState = (req, res) => send(res, JSON.stringify({ running: !!job?.running, secs: job ? Math.round((Date.now() - job.began) / 1000) : 0, written: job?.written ?? 0, wrong: job?.wrong ?? '', reviews: kept() }));
/** The same as plain text, to be put to Claude by hand. */
export const brief = (req, res) => {
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  send(res, `${SYSTEM}\n\n# Số liệu\n\n${dossier(readMatches(), filter({ ...q, test: q.test === '1', old: q.old === '1' })).text}\n\nViết bản đánh giá từ số liệu trên: kết luận chính, từng súng (mạnh, yếu, ổn, lệch vai; vì sao; đổi số nào), so các súng, chỗ thiếu, điều chưa biết, lượt thử tiếp theo.`, 'text/plain');
};
