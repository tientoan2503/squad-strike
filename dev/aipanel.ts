// What Claude makes of the numbers on the gun monitor: asks for it, and shows what came back. Carried out by dev/review.js.
import { el } from './gunboard';

interface Change { key: string; from: number; to: number; why: string }
interface Review {
  headline: string; summary: string;
  guns: { id: string; name: string; verdict: 'strong' | 'weak' | 'fine' | 'role' | 'unsure'; sure: 'high' | 'medium' | 'low'; why: string; changes: Change[] }[];
  pairs: { title: string; why: string }[]; gaps: { where: string; need: string; idea: string }[]; limits: string[]; next: { goal: string; how: string }[];
}
interface Kept { at: number; by: string; cost?: number; filter: Asked; review: Review }
interface State { running: boolean; secs: number; written: number; wrong: string; reviews: Kept[] }
export interface Asked { match: string; map: string; mode: string; who: string; test: boolean; old: boolean }

const VERDICT = { strong: ['▲', 'Mạnh quá', 'hot'], weak: ['▼', 'Yếu quá', 'cold'], role: ['◆', 'Lệch vai', 'warn'], fine: ['●', 'Ổn', 'ok'], unsure: ['○', 'Chưa đủ số liệu', 'few'] } as const, SURE = { high: 'Chắc', medium: 'Khá chắc', low: 'Chưa chắc' };
const NUMBERS: Record<string, string> = { dmg: 'Sát thương', head: 'Nhân khi trúng đầu', rpm: 'Viên mỗi phút', mag: 'Băng đạn', reload: 'Nạp (giây)', pellets: 'Số viên hoa cải', spread: 'Tản gốc', bloom: 'Tản thêm khi bắn liên tục', run: 'Tản khi chạy', up: 'Giật dọc', side: 'Giật ngang', climb: 'Số viên giật mạnh dần', range: 'Tầm giữ đủ sát thương', draw: 'Rút súng', aim: 'Ngắm', walk: 'Tốc độ đi', bolt: 'Lên đạn', held: 'Giật ngang khi ghìm', low: 'Giật khi ngồi', jolt: 'Rung tay', 'free.up': 'Giật dọc khi không ngắm', 'free.side': 'Giật ngang khi không ngắm', 'scope.spread': 'Tản trong ống ngắm' };
const post = (to: string, m: unknown = {}) => fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) });
const n = (v: number) => v.toLocaleString('vi', { maximumFractionDigits: 5 });

function body(r: Review) {
  const box = el('div', '', 'review'), list = el('div', '', 'grid');
  box.append(el('p', r.headline, 'lead'), el('p', r.summary));
  const rank = ['strong', 'weak', 'role', 'unsure', 'fine'];
  for (const g of [...r.guns].sort((a, b) => rank.indexOf(a.verdict) - rank.indexOf(b.verdict))) {
    const [mark, word, tone] = VERDICT[g.verdict], c = el('article', '', 'card'), h = el('h3', g.name), v = el('p');
    v.append(el('span', `${mark} ${word}`, tone), el('small', ` · ${SURE[g.sure]}`));
    c.append(h, v, el('p', g.why));
    for (const k of g.changes) { const p = el('p', '', 'change'), by = Math.round((k.to / k.from - 1) * 100); p.append(el('b', `${NUMBERS[k.key] ?? k.key}: ${n(k.from)} → ${n(k.to)}`), ` (${by > 0 ? '+' : ''}${by}%). ${k.why}`); c.append(p); }
    list.append(c);
  }
  box.append(list);
  const part = (title: string, rows: [string, string][]) => { if (!rows.length) return; const c = el('article', '', 'card'); c.append(el('h3', title), ...rows.map(([a, b]) => { const p = el('p'); if (b) p.append(el('b', a), ' ', b); else p.append(a); return p; })); more.append(c); }, more = el('div', '', 'grid');
  part('So các súng', r.pairs.map((p) => [`${p.title}.`, p.why]));
  part('Chỗ thiếu, gợi ý súng mới', r.gaps.map((g) => [`${g.where}.`, `${g.need} ${g.idea}`]));
  part('Số liệu chưa trả lời được', r.limits.map((l) => [l, '']));
  part('Nên chạy thử tiếp', r.next.map((x) => [`${x.goal}.`, x.how]));
  box.append(more);
  return box;
}

/** asked: what the page shows at the moment. named: what a review was written about, in words. open: shows the numbers a review was written about. */
export function aiPanel(box: HTMLElement, asked: () => Asked, named: (f: Asked) => string, open: (f: Asked) => void) {
  const bar = el('div', '', 'row'), go = el('button', 'Phân tích bằng Claude', 'main'), halt = el('button', 'Dừng'), copy = el('button', 'Chép số liệu cho AI'), which = el('select'), say = el('span'), help = el('div', '', 'help'), out = el('div');
  for (const b of [go, halt, copy]) b.type = 'button';
  halt.hidden = true;
  say.setAttribute('role', 'status');
  which.setAttribute('aria-label', 'Bài phân tích');
  bar.append(go, halt, copy, which, say);
  box.replaceChildren(el('h2', 'AI đánh giá'), el('p', 'Gửi bảng số đang lọc (chỉ số súng và kết quả, không có tên ai) cho Claude Opus 5.6 để viết nhận xét, đề xuất đổi số và gợi ý súng mới. Mỗi lần gửi tính tiền vào tài khoản Claude API.'), bar, help, out);
  let kept: Kept[] = [], timer = 0;
  const time = new Intl.DateTimeFormat('vi', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const draw = () => {
    const r = kept[Number(which.value)] ?? kept[0];
    which.hidden = !kept.length;
    if (!r) { out.replaceChildren(el('p', 'Chưa có bài phân tích nào.')); return; }
    const same = JSON.stringify(r.filter) === JSON.stringify(asked());
    const from = el('p', `${r.by} viết lúc ${time.format(r.at)} về: ${named(r.filter)}.${r.cost ? ` Tốn khoảng ${r.cost.toLocaleString('vi', { maximumFractionDigits: 2 })} đô la.` : ''}${same ? '' : ' Bài này không viết về số liệu đang lọc.'}`, same ? '' : 'warn');
    if (!same) { const b = el('button', 'Mở số liệu của bài này'); b.type = 'button'; b.onclick = () => open(r.filter); from.append(' ', b); }
    out.replaceChildren(from, body(r.review));
  };
  const signin = () => {
    const ol = el('ol');
    ol.append(el('li', 'Cách 1: cài công cụ ant của Anthropic (github.com/anthropics/anthropic-cli/releases, bản Windows), mở cửa sổ lệnh, chạy ant auth login rồi đăng nhập trong trình duyệt.'), el('li', 'Cách 2: tạo khoá API ở platform.claude.com, đặt vào biến môi trường ANTHROPIC_API_KEY trên máy này. Đừng ghi khoá vào file trong repo.'), el('li', 'Xong thì tắt và chạy lại npm run dev, rồi bấm lại nút trên.'));
    help.replaceChildren(el('b', 'Máy này chưa đăng nhập Claude API.'), ol, el('p', 'Không muốn trả tiền API thì bấm Chép số liệu cho AI, dán vào claude.ai là được.'));
  };
  async function look() {
    clearTimeout(timer);
    let s: State;
    try { s = await (await fetch('/dev/ai-state')).json(); } catch { say.textContent = 'Mất kết nối với npm run dev.'; timer = window.setTimeout(look, 5000); return; }
    const fresh = s.reviews[0]?.at !== kept[0]?.at || !kept.length;
    kept = s.reviews;
    go.disabled = s.running;
    halt.hidden = !s.running;
    if (fresh) { which.replaceChildren(...kept.map((r, i) => new Option(`${time.format(r.at)}, ${named(r.filter)}`, String(i)))); draw(); }
    if (s.running) { help.replaceChildren(); say.textContent = s.written ? `Đang viết, ${s.secs} giây` : `Đang đọc số liệu và suy nghĩ, ${s.secs} giây`; timer = window.setTimeout(look, 1000); return; }
    say.textContent = s.wrong && s.wrong !== 'signin' ? s.wrong : '';
    if (s.wrong === 'signin') signin(); else help.replaceChildren();
  }
  which.onchange = draw;
  go.onclick = async () => { go.disabled = true; const r = await post('/dev/ai-start', asked()).catch(() => null); if (r?.ok) void look(); else { go.disabled = false; say.textContent = r ? await r.text() : 'Mất kết nối với npm run dev.'; } };
  halt.onclick = () => void post('/dev/ai-stop');
  copy.onclick = async () => {
    const f = asked(), q = new URLSearchParams({ match: f.match, map: f.map, mode: f.mode, who: f.who, test: f.test ? '1' : '', old: f.old ? '1' : '' });
    try { await navigator.clipboard.writeText(await (await fetch(`/dev/ai-brief?${q}`)).text()); say.textContent = 'Đã chép. Dán vào claude.ai hoặc AI khác.'; } catch { say.textContent = 'Trình duyệt không cho chép. Bấm lại lần nữa.'; }
  };
  void look();
  return { look, draw };
}
