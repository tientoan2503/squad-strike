// Everything the gun monitor has to say about the matches chosen on its page: charts, comparisons and tables. Counted by dev/gunstats.js, drawn by dev/charts.ts.
import { CSS, SLOTS, columns, dots, hideTip, keys, lines, scatter, shade, spans, tells, tint, type Line, type Span, type Tip } from './charts';
import { dress, el, num, pct, remark, sec, share, sums, table, won, type Filter, type Gun, type Match, type Tally } from './gunboard';
import { BANDS, BAND_NAMES, ENOUGH, GUNS, NTH_NAMES, PARTS, POSE_NAMES, SIT_NAMES, SPRAY, STEP, STEPS, homeOf, range } from './gunstats.js';

interface Spec { name: string; kind: string; dmg: number; rpm: number; mag: number; reload: number; pellets: number; range: number; spread: number; bloom: number; up: number; side: number; head: number; draw?: number; aim?: number; walk?: number; free: { up: number; side: number } }
const SPEC = GUNS as unknown as Record<string, Spec>, KEEP = 'ss.compare', MOST = SLOTS.length;
const rate = (w: number, n: number) => (n ? (100 * w) / n : 0), code = (id: string) => SPEC[id].name.split(' ')[0], deg = (r: number) => (r * 180) / Math.PI;
const text = (t: string) => el('td', t), margin = (w: number, n: number) => { const [a, b] = range(w, n); return `${Math.round(a)}–${Math.round(b)}%`; };

/** What can be set against each other. better: 1 more, -1 less, 0 neither. */
const MEASURES: { key: string; name: string; get: (g: Gun) => number | null; say: (v: number) => string; better: number }[] = [
  { key: 'win', name: 'Thắng đấu súng (%)', get: (g) => (g.duels ? rate(g.won, g.duels) : null), say: pct, better: 1 },
  { key: 'ttk', name: 'Hạ một người (giây)', get: (g) => (g.ttk === null ? null : g.ttk / 1000), say: (v) => sec(v * 1000), better: -1 },
  { key: 'dpm', name: 'Sát thương mỗi phút', get: (g) => (g.ms ? g.dmg / (g.ms / 60000) : null), say: num, better: 1 },
  { key: 'hit', name: 'Trúng (%)', get: (g) => (g.shots.n ? rate(g.shots.hit, g.shots.n) : null), say: pct, better: 1 },
  { key: 'head', name: 'Trúng đầu (%)', get: (g) => (g.shots.hit ? rate(g.shots.head, g.shots.hit) : null), say: pct, better: 1 },
  { key: 'bullets', name: 'Viên cho một mạng', get: (g) => (g.kills ? g.all / g.kills : null), say: (v) => num(v, 1), better: -1 },
  { key: 'kd', name: 'Mạng mỗi lần chết', get: (g) => (g.deaths ? g.kills / g.deaths : null), say: (v) => num(v, 2), better: 1 },
  { key: 'caught', name: 'Chết khi đang nạp (%)', get: (g) => (g.deaths ? rate(g.caught, g.deaths) : null), say: pct, better: -1 },
];
const DESIGN: [string, (w: Spec) => number | undefined, number][] = [
  ['Sát thương mỗi phát', (w) => w.dmg * w.pellets, 0], ['Viên mỗi phút', (w) => w.rpm, 0], ['Sát thương mỗi giây', (w) => (w.dmg * w.pellets * w.rpm) / 60, 0], ['Nhân khi trúng đầu', (w) => w.head, 1], ['Băng đạn', (w) => w.mag, 0], ['Nạp (giây)', (w) => w.reload, 1], ['Tầm giữ đủ sát thương (m)', (w) => w.range, 0],
  ['Giật dọc khi ngắm (độ)', (w) => deg(w.up), 2], ['Giật ngang khi ngắm (độ)', (w) => deg(w.side), 2], ['Tản gốc (độ)', (w) => deg(w.spread), 2], ['Tản thêm khi bắn liên tục (độ)', (w) => deg(w.bloom), 2],
];

/** Guns being compared, each in a place of its own, so that its colour stays when another one goes. */
const slots: (string | null)[] = (() => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); if (Array.isArray(l)) return SLOTS.map((_, i) => (typeof l[i] === 'string' && SPEC[l[i]] ? l[i] : null)); } catch { /* the first time */ } return ['ar', 'ar2', 'ar3', null]; })();
const order = { key: 'win', down: true }, axes = { x: 'dpm', y: 'win' };
let redraw = () => {};

function card(title: string, sub: string, grid: HTMLElement, rows?: () => HTMLElement, wide = false) {
  const c = el('figure', '', 'card'), plot = el('div');
  if (wide) c.style.gridColumn = '1 / -1';
  c.append(el('h3', title), ...(sub ? [el('p', sub)] : []), plot);
  if (rows) {
    const d = el('details'), s = el('summary', 'Xem bảng số');
    d.append(s);
    d.ontoggle = () => { if (d.open && d.children.length === 1) d.append(rows()); };
    c.append(d);
  }
  grid.append(c);
  return plot;
}
function section(body: HTMLElement, id: string, title: string, sub = '') {
  const h = el('h2', title), grid = el('div', '', 'grid');
  h.id = id;
  body.append(h, ...(sub ? [el('p', sub)] : []), grid);
  return grid;
}
const winTip = (head: string, t: { won: number; duels: number }, more: Tip['rows'] = []): Tip => ({ head, rows: [[pct(rate(t.won, t.duels)), 'thắng'], [margin(t.won, t.duels), 'khoảng sai số'], [num(t.duels), 'lần đấu'], ...more] });
const span = (id: string, name: string, t: { won: number; duels: number }, more: Tip['rows'] = []): Span => { const [lo, hi] = range(t.won, t.duels); return { id, name, v: rate(t.won, t.duels), lo, hi, few: t.duels < ENOUGH.duels, tip: winTip(name, t, more) }; };
/** A table whose cells are coloured by the share of duels won. */
function heat(heads: string[], rows: { name: string; cells: ({ won: number; duels: number; mine?: boolean } | null)[] }[], enough: number, tip: (r: number, c: number) => string) {
  const box = el('div', '', 'wide'), t = el('table', '', 'heat'), tr = el('tr');
  tr.append(el('th'), ...heads.map((h) => el('th', h)));
  t.append(tr, ...rows.map((r, i) => {
    const line = el('tr');
    line.append(el('th', r.name), ...r.cells.map((c, k) => {
      const td = el('td', c?.duels ? pct(rate(c.won, c.duels)) : '', c && c.duels >= enough ? '' : 'few');
      if (c?.mine) td.classList.add('mine');
      if (c?.duels) { if (c.duels >= enough) td.style.background = tint(rate(c.won, c.duels)); tells(td, winTip(tip(i, k), c)); }
      return td;
    }));
    return line;
  }));
  box.append(t);
  return box;
}
const scaleKey = () => { const k = el('div', '', 'scale'), bar = el('i'); bar.style.background = `linear-gradient(90deg, ${[25, 37, 50, 63, 75].map((v) => tint(v)).join(', ')})`; k.append('Thua nhiều', bar, 'Thắng nhiều', el('small', 'Ô không tô màu: quá ít lần đấu')); return k; };

/** other: another run to be set against these matches. */
export function report(box: HTMLElement, matches: Match[], f: Filter, other: { name: string; matches: Match[] } | null) {
  dress();
  if (!document.getElementById('charts-css')) { const s = el('style', CSS); s.id = 'charts-css'; document.head.append(s); }
  hideTip();
  redraw = () => report(box, matches, f, other);
  const { guns, people, cells, fights } = sums(matches, f), body = el('div', '', 'gb'), at = new Map(guns.map((g) => [g.id, g]));
  box.replaceChildren(body);
  if (!guns.length) { body.append(el('p', f.who === 'h' ? 'Chưa có số liệu của người chơi. Đánh một trận trên bản dev, bắn vài băng rồi quay lại đây.' : f.who === 't' ? 'Chưa có số liệu của bot test. Mở phần Cho bot đánh thử, chọn rồi bấm Chạy.' : 'Chưa có số liệu của bot thường.')); return; }
  const toggle = (id: string) => {
    const i = slots.indexOf(id), free = slots.findIndex((s) => !s || !at.has(s));
    if (i >= 0) slots[i] = null; else slots[free >= 0 ? free : MOST - 1] = id;
    localStorage.setItem(KEEP, JSON.stringify(slots));
    const y = scrollY;
    redraw();
    scrollTo(0, y);
  };
  if (!slots.some((s) => s && at.has(s))) guns.slice(0, 3).forEach((g, i) => { slots[i] = g.id; });

  // At a glance
  const duels = guns.reduce((n, g) => n + g.duels, 0) / 2, ttks = guns.flatMap((g) => g.ttks).sort((a, b) => a - b), ranked = guns.filter((g) => g.duels >= ENOUGH.duels).sort((a, b) => b.won / b.duels - a.won / a.duels), total = fights.reduce((a, b) => a + b, 0);
  let sum = 0;
  const middle = fights.findIndex((n) => (sum += n) >= total / 2), tiles = el('div', '', 'tiles');
  const tile = (name: string, value: string, sub: string) => { const d = el('div'); d.append(el('span', name), el('b', value), el('small', sub)); tiles.append(d); };
  tile('Trận', num(matches.length), `${num(matches.reduce((n, m) => n + m.ms, 0) / 60000)} phút`);
  tile('Lần đấu súng', num(duels), 'giữa hai súng khác nhau');
  if (ttks.length) tile('Hạ một người', sec(ttks[ttks.length >> 1]), 'một nửa số lần nhanh hơn mức này');
  if (total) tile('Đấu nhau ở', `${middle * STEP}–${(middle + 1) * STEP} m`, 'một nửa số lần gần hơn');
  if (ranked.length > 1) { const a = ranked[0], b = ranked[ranked.length - 1]; tile('Mạnh nhất', code(a.id), `thắng ${pct(rate(a.won, a.duels))}`); tile('Yếu nhất', code(b.id), `thắng ${pct(rate(b.won, b.duels))}`); tile('Chênh lệch', `${Math.round(rate(a.won, a.duels) - rate(b.won, b.duels))} điểm`, 'càng nhỏ càng cân'); }
  body.append(tiles);

  // All guns
  const one = section(body, 'tong', 'Tổng quan các súng', 'Bấm một súng ở biểu đồ hay ở bảng để đưa vào phần so sánh bên dưới.');
  const byWin = [...guns].sort((a, b) => rate(b.won, b.duels) - rate(a.won, a.duels)).filter((g) => g.duels);
  if (byWin.length) spans(card('Tỉ lệ thắng đấu súng', 'Vạch ngang là khoảng sai số. Đỏ: chắc chắn trên 50%. Xanh: chắc chắn dưới 50%. Xám: chưa kết luận được.', one, () => table(['Súng', 'Thắng'], byWin.map((g) => [text(g.name), won(g.won, g.duels, ENOUGH.duels)]))), byWin.map((g) => span(g.id, g.name, g)), 'Tỉ lệ thắng của từng súng', toggle);
  else one.append(el('p', 'Mọi người cầm cùng một súng nên không có súng nào để so thắng thua.'));
  {
    const plot = card('Súng nằm ở đâu', 'Chọn hai chỉ số để xem súng nào mạnh vì lý do gì.', one), bar = el('div', '', 'axes'), [mx, my] = [axes.x, axes.y].map((k) => MEASURES.find((m) => m.key === k)!);
    for (const k of ['x', 'y'] as const) { const l = el('label', k === 'x' ? 'Ngang' : 'Dọc'), s = el('select'); s.append(...MEASURES.map((m) => new Option(m.name, m.key, false, m.key === axes[k]))); s.onchange = () => { axes[k] = s.value; const y = scrollY; redraw(); scrollTo(0, y); }; l.append(s); bar.append(l); }
    plot.before(bar);
    const seen = guns.flatMap((g) => { const x = mx.get(g), y = my.get(g); return x === null || y === null ? [] : [{ id: g.id, name: code(g.id), x, y, color: slots.includes(g.id) ? SLOTS[slots.indexOf(g.id)] : '#8d9ba3', tip: { head: g.name, rows: [[mx.say(x), mx.name], [my.say(y), my.name]] as Tip['rows'] } }]; });
    if (seen.length > 1) scatter(plot, seen, { x: mx.name, y: my.name, label: 'Các súng theo hai chỉ số' }, toggle); else plot.append(el('p', 'Cần ít nhất hai súng.'));
  }
  {
    const plot = card('Bảng đầy đủ', 'Bấm tên cột để sắp xếp. Số nhỏ là khoảng sai số và số lần đếm.', one, undefined, true), cols = MEASURES, sorted = [...guns].sort((a, b) => { const m = cols.find((c) => c.key === order.key)!, [x, y] = [m.get(a), m.get(b)]; return x === null ? 1 : y === null ? -1 : (order.down ? 1 : -1) * (y - x); });
    const t = table(['Súng', 'Nhận xét', ...cols.map((c) => c.name.replace(/ \((%|giây)\)/, '')), 'Mạng', 'Đạn còn khi nạp', 'Cầm'], sorted.map((g) => [text(g.name), remark(g), won(g.won, g.duels, ENOUGH.duels), text(sec(g.ttk)), text(num(g.dmg / (g.ms / 60000))), share(g.shots.hit, g.shots.n, ENOUGH.shots), share(g.shots.head, g.shots.hit), text(num(g.all / g.kills, 1)), text(num(g.kills / g.deaths, 2)), share(g.caught, g.deaths, 20), text(num(g.kills)), text(g.reloads ? pct(rate(g.left, g.reloads)) : '–'), text(`${num(g.ms / 60000)} phút`)]));
    const [head, ...lines] = [...t.querySelectorAll('tr')];
    cols.forEach((c, i) => { const th = head.children[i + 2], b = el('button', th.textContent! + (order.key === c.key ? (order.down ? ' ↓' : ' ↑') : '')); b.type = 'button'; b.onclick = () => { order.down = order.key === c.key ? !order.down : c.better >= 0; order.key = c.key; const y = scrollY; redraw(); scrollTo(0, y); }; th.replaceChildren(b); if (order.key === c.key) th.setAttribute('aria-sort', order.down ? 'descending' : 'ascending'); });
    lines.forEach((tr, i) => { const id = sorted[i].id, b = el('button', sorted[i].name, 'name'); tr.className = 'pick'; tr.onclick = () => toggle(id); b.type = 'button'; b.setAttribute('aria-pressed', String(slots.includes(id))); if (slots.includes(id)) b.style.setProperty('--key', SLOTS[slots.indexOf(id)]); tr.children[0].replaceChildren(b); });
    plot.append(t);
  }

  // Side by side
  const two = section(body, 'sosanh', 'So sánh súng', `Chọn tối đa ${MOST} súng. Mỗi súng giữ một màu ở mọi biểu đồ trong phần này.`), chips = el('div', '', 'chips');
  chips.append(...guns.map((g) => g.id).sort((a, b) => Object.keys(SPEC).indexOf(a) - Object.keys(SPEC).indexOf(b)).map((id) => { const b = el('button', SPEC[id].name), i = slots.indexOf(id); b.type = 'button'; b.setAttribute('aria-pressed', String(i >= 0)); if (i >= 0) b.style.setProperty('--key', SLOTS[i]); b.disabled = i < 0 && slots.every((s) => s && at.has(s)); b.onclick = () => toggle(id); return b; }));
  two.before(chips);
  const these = slots.flatMap((id, i) => (id && at.has(id) ? [{ g: at.get(id)!, name: code(id), color: SLOTS[i] }] : []));
  if (these.length) {
    const names = these.map((t) => [t.name, t.color] as [string, string]), few = (t: Tally, least = 20) => (t.n >= least ? { y: rate(t.hit, t.n), note: `${num(t.n)} phát` } : null);
    const numbers = (xs: string[], all: Line[], unit = '%') => () => table(['', ...all.map((l) => l.name)], xs.map((x, i) => [text(x), ...all.map((l) => { const p = l.pts[i], td = text(p ? `${Math.round(p.y)}${unit} ` : '–'); if (p) td.append(el('small', p.note)); return td; })]).filter((r) => r.slice(1).some((c) => c.textContent !== '–')));
    const draw = (title: string, sub: string, xs: string[], get: (g: Gun) => Line['pts'], o: Partial<Parameters<typeof lines>[3]> = {}) => { const all = these.map((t) => ({ name: t.name, color: t.color, pts: get(t.g) })), plot = card(title, sub, two, numbers(xs, all, o.unit)); plot.append(keys(names)); lines(plot, xs, all, { label: title, ...o }); };
    draw('Thắng theo khoảng cách', 'Đường nét đứt là 50%. Chỗ quá ít lần đấu thì bỏ trống.', BAND_NAMES, (g) => g.bands.map((b) => (b.duels >= ENOUGH.cell ? { y: rate(b.won, b.duels), note: `sai số ${margin(b.won, b.duels)}, ${b.duels} lần` } : null)), { half: true });
    draw('Trúng theo khoảng cách', `Mỗi mốc là ${STEP} m.`, Array.from({ length: STEPS }, (_, i) => (i === STEPS - 1 ? `${i * STEP}+` : `${i * STEP}`)), (g) => g.reach.map((t) => few(t)), { foot: 'Mét', every: 2 });
    draw('Trúng theo viên thứ mấy trong loạt', 'Khi đang ngắm. Đường tụt nhanh nghĩa là giật và tản khó giữ.', Array.from({ length: SPRAY }, (_, i) => `${i + 1}`), (g) => g.spray[1].map((t) => few(t)), { foot: 'Viên thứ', every: 5 });
    draw('Hạ xong nhanh cỡ nào', 'Bao nhiêu phần trăm số lần hạ đã xong sau từng ấy giây kể từ phát trúng đầu tiên. Đường càng dựng đứng càng nguy hiểm.', Array.from({ length: 31 }, (_, i) => num(i / 10, 1)), (g) => Array.from({ length: 31 }, (_, i) => (g.ttks.length >= 20 ? { y: rate(g.ttks.filter((t) => t <= i * 100).length, g.ttks.length), note: `${g.ttks.length} lần hạ` } : null)), { foot: 'Giây', every: 5 });
    {
      const rows: [string, (g: Gun) => Tally][] = [...SIT_NAMES.map((n, i) => [n, (g: Gun) => g.sits[i]] as [string, (g: Gun) => Tally]), ...POSE_NAMES.slice(0, 3).map((n, i) => [n === 'Di chuyển' ? 'Đang di chuyển' : `Tư thế ${n.toLowerCase()}`, (g: Gun) => g.poses[i]] as [string, (g: Gun) => Tally]), ...NTH_NAMES.map((n, i) => [n, (g: Gun) => g.nth[i]] as [string, (g: Gun) => Tally]), ['Viên 6+, không ghìm', (g) => g.held[0]], ['Viên 6+, có ghìm', (g) => g.held[1]]];
      const list = rows.map(([name, get]) => ({ name, at: these.map((t) => few(get(t.g))) })), plot = card('Trúng theo cách bắn', 'Chấm càng lệch phải càng dễ trúng.', two, () => table(['', ...names.map(([n]) => n)], rows.map(([n, get]) => [text(n), ...these.map((t) => { const s = get(t.g); return share(s.hit, s.n); })])));
      plot.append(keys(names, true));
      dots(plot, list, names, 'Trúng theo cách bắn');
    }
    {
      const parts = Object.entries(PARTS), of = (g: Gun) => Object.values(g.parts).reduce((n, p) => n + p.n, 0), plot = card('Trúng vào đâu', 'Phần trăm số phát trúng rơi vào từng phần cơ thể.', two, () => table(['', ...names.map(([n]) => n)], parts.map(([k, n]) => [text(n), ...these.map((t) => share(t.g.parts[k]?.n ?? 0, of(t.g)))])));
      if (these.some((t) => of(t.g) >= 20)) { plot.append(keys(names, true)); dots(plot, parts.map(([k, name]) => ({ name, at: these.map((t) => { const n = of(t.g); return n >= 20 ? { y: rate(t.g.parts[k]?.n ?? 0, n), note: `${num(t.g.parts[k]?.n ?? 0)} phát` } : null; }) })), names, 'Trúng vào đâu'); } else plot.append(el('p', 'Trận cũ chưa ghi phần này.'));
    }
    {
      const plot = card('Đặt cạnh nhau', 'Chữ đậm có dấu ★ là tốt nhất trong các súng đang so. Chênh ít thì có thể chỉ do sai số.', two, undefined, true), rows: HTMLElement[][] = [], line = (name: string, vs: (number | null | undefined)[], say: (v: number) => string, better: number) => { const real = vs.filter((v): v is number => v !== null && v !== undefined), best = better > 0 ? Math.max(...real) : Math.min(...real), some = better && real.length > 1 && new Set(real).size > 1; rows.push([text(name), ...vs.map((v) => (v === null || v === undefined ? text('–') : el('td', `${some && v === best ? '★ ' : ''}${say(v)}`, some && v === best ? 'best' : '')))]); }, head = (t: string) => { const td = text(t); td.className = 'part'; td.colSpan = these.length + 1; rows.push([td]); };
      head('Đo trong trận');
      for (const m of MEASURES) line(m.name, these.map((t) => m.get(t.g)), m.say, m.better);
      head('Số thiết kế');
      for (const [name, get, d] of DESIGN) line(name, these.map((t) => get(SPEC[t.g.id])), (v) => num(v, d), 0);
      const t = table(['', ...these.map((x) => x.g.name)], rows);
      [...t.querySelectorAll('th')].slice(1).forEach((th, i) => { th.className = 'key'; th.style.setProperty('--key', these[i].color); });
      plot.append(t);
    }
  }

  // Every gun against every distance and every other gun
  if (byWin.length > 1) {
    const three = section(body, 'doidau', 'Súng nào giữ tầm nào, khắc súng nào');
    const near = card('Thắng theo khoảng cách', 'Ô có viền là tầm súng đó được thiết kế cho. Súng đúng vai thì ô có viền phải đỏ hơn các ô khác.', three);
    near.append(scaleKey(), heat(BAND_NAMES, byWin.map((g) => ({ name: g.name, cells: g.bands.map((b, i) => ({ ...b, mine: homeOf(g.id).includes(i) })) })), ENOUGH.cell, (r, c) => `${byWin[r].name}, ${BAND_NAMES[c]}`));
    const pairs = card('Đối đầu từng cặp', 'Đọc theo hàng: súng ở đầu hàng thắng súng ở đầu cột bao nhiêu phần trăm.', three);
    pairs.append(scaleKey(), heat(byWin.map((g) => code(g.id)), byWin.map((g) => ({ name: code(g.id), cells: byWin.map((o) => g.versus[o.id] ?? null) })), ENOUGH.cell, (r, c) => `${byWin[r].name} gặp ${byWin[c].name}`));
  }

  // What is missing
  const four = section(body, 'thieu', 'Chỗ thiếu súng', 'Kiểu đánh nào hay gặp mà ít súng làm tốt thì đáng làm súng mới.');
  if (total) columns(card('Đấu nhau ở bao xa', `Phần trăm số lần đấu, mỗi cột ${STEP} m.`, four, () => table(['Khoảng cách', 'Số lần'], fights.map((n, i) => [text(i === STEPS - 1 ? `trên ${i * STEP} m` : `${i * STEP}–${(i + 1) * STEP} m`), share(n, total, 0)]))), fights.map((n, i) => ({ name: i === STEPS - 1 ? `${i * STEP}+` : `${i * STEP}`, v: rate(n, total), tip: { head: i === STEPS - 1 ? `Trên ${i * STEP} m` : `${i * STEP}–${(i + 1) * STEP} m`, rows: [[pct(rate(n, total)), 'số lần đấu'], [num(n), 'lần']] } })), 'Đấu nhau ở bao xa', 'Mét');
  {
    const plot = card('Từng tình huống', 'Nền càng sáng càng hay gặp. Trong ô: tỉ lệ gặp, thời gian hạ, súng thắng từ 50%. ▲ là chỗ thiếu nhất.', four), most = Math.max(0, ...cells.flat().map((c) => c.lack ?? 0)), top = Math.max(0.01, ...cells.flat().map((c) => c.share)), t = table(['', ...SIT_NAMES], BANDS.map((_, i) => [text(BAND_NAMES[i]), ...cells[i].map((c, k) => {
      const td = el('td', c.n ? `${c.lack && c.lack === most ? '▲ ' : ''}${pct(100 * c.share)} · ${sec(c.ttk)}` : '–', c.n < ENOUGH.duels ? 'few' : ''), good = c.good.map(code);
      if (!c.n) return td;
      td.style.background = shade((c.share / top) * 0.85);
      td.append(el('br'), el('small', c.lack === null ? 'chưa đủ số liệu' : !good.length ? 'chưa súng nào tốt' : good.length > 3 ? `${good.slice(0, 3).join(', ')} và ${good.length - 3} súng khác` : good.join(', ')));
      tells(td, { head: `${BAND_NAMES[i]}, ${SIT_NAMES[k].toLowerCase()}`, rows: [[num(c.n), 'lần đấu'], [sec(c.ttk), 'để hạ một người'], [good.join(', ') || 'Chưa có', 'thắng từ 50%'], ...(c.lack === null ? [] : [[num(c.lack, 1), 'điểm thiếu'] as [string, string]])] });
      return td;
    })]));
    t.querySelector('table')!.classList.add('cells');
    plot.append(t);
  }

  if (people.length > 1) {
    const five = section(body, 'nhanvat', 'Nhân vật', 'Muốn biết riêng nhân vật mạnh hay yếu thì cho mọi người cầm cùng một súng.'), some = people.filter((p) => p.duels);
    if (some.length) spans(card('Tỉ lệ thắng của nhân vật', 'Chỉ tính khi gặp nhân vật khác.', five, () => table(['Nhân vật', 'Thắng'], some.map((p) => [text(p.name), won(p.won, p.duels, ENOUGH.duels)]))), some.map((p) => span(p.id, p.name, p)), 'Tỉ lệ thắng của nhân vật');
    card('Chi tiết', '', five).append(table(['Nhân vật', 'Sát thương / phút', 'Mạng', 'Chết', 'Mạng mỗi lần chết', 'Chơi'], people.map((p) => [text(p.name), text(num(p.dmg / (p.ms / 60000))), text(num(p.kills)), text(num(p.deaths)), text(num(p.kills / p.deaths, 2)), text(`${num(p.ms / 60000)} phút`)])));
  }

  if (other) {
    // Guns may have got other numbers since: that is what is being compared.
    const was = new Map(sums(other.matches, { ...f, old: true }).guns.map((g) => [g.id, g])), both = sums(matches, { ...f, old: true }).guns.filter((g) => g.duels && was.get(g.id)?.duels).sort((a, b) => b.won / b.duels - a.won / a.duels), six = section(body, 'truocsau', 'So với lượt khác', `Xám: ${other.name}. Xanh: số liệu đang xem. Chỉ súng nào có dấu ★ mới đổi rõ, hơn mức sai số.`);
    const apart = (a: Gun, b: Gun) => { const p = a.won / a.duels, q = b.won / b.duels; return Math.abs(p - q) > 1.96 * Math.sqrt((p * (1 - p)) / a.duels + (q * (1 - q)) / b.duels); };
    if (!both.length) six.append(el('p', 'Hai lượt này không có súng nào chung để so.'));
    else {
      spans(card('Thắng đấu súng, trước và sau', '', six), both.map((g) => { const b = was.get(g.id)!, [lo, hi] = range(b.won, b.duels); return { ...span(g.id, `${apart(g, b) ? '★ ' : ''}${code(g.id)}`, g, [[pct(rate(b.won, b.duels)), 'ở lượt kia'], [margin(b.won, b.duels), 'sai số ở lượt kia']]), was: { v: rate(b.won, b.duels), lo, hi } }; }), 'Trước và sau');
      const diff = (a: number | null, b: number | null, d = 0) => text(a === null || b === null ? '–' : `${a >= b ? '+' : '−'}${num(Math.abs(a - b), d)}`), m = (k: string) => MEASURES.find((x) => x.key === k)!.get;
      card('Đổi bao nhiêu', 'Số sau trừ số trước.', six).append(table(['Súng', 'Thắng (điểm %)', 'Hạ (giây)', 'Sát thương / phút', 'Trúng (điểm %)'], both.map((g) => { const b = was.get(g.id)!; return [text(g.name), diff(m('win')(g), m('win')(b), 1), diff(m('ttk')(g), m('ttk')(b), 2), diff(m('dpm')(g), m('dpm')(b)), diff(m('hit')(g), m('hit')(b), 1)]; })));
    }
  }
}
let wide = innerWidth, wait = 0;
addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(wait); wait = window.setTimeout(() => redraw(), 150); });
