// The charts of the gun monitor (dev/gunreport.ts), drawn as SVG. Every one shows its numbers under the pointer and with the keyboard, and has a table of them below.
export interface Tip { head: string; rows: [string, string, string?][] }
export interface Line { name: string; color: string; pts: ({ y: number; note: string } | null)[] }
export interface Span { id: string; name: string; v: number; lo: number; hi: number; tip: Tip; few?: boolean; was?: { v: number; lo: number; hi: number } }

/** One colour for each place in the comparison; told apart by the colour-blind, too, in this order and on this background. */
export const SLOTS = ['#338ced', '#e76624', '#00a888', '#d28e05'];
const COLD = [51, 140, 237], HOT = [226, 84, 76], MID = [62, 74, 82];
export const CSS = `
.card { min-width: 0; margin: 0; padding: 14px 16px 10px; border-radius: 6px; background: #1d272d; }
.card h3 { margin: 0; font-size: 15px; font-weight: 600; } .card > p { margin: 2px 0 8px; color: #aebac1; font-size: 13px; }
.card svg { display: block; width: 100%; overflow: visible; } .card svg text { fill: #aebac1; font: 12px system-ui, sans-serif; font-variant-numeric: tabular-nums; } .card svg text.ink { fill: #e8edf0; }
.card svg [tabindex] { outline: none; } .card svg [tabindex]:focus-visible .hit, .card svg .hit:hover, .card svg [tabindex]:hover > .hit { fill: #ffffff12; } .card svg [role=button] { cursor: pointer; }
.card details { margin-top: 8px; } .card summary { width: max-content; color: #aebac1; font-size: 13px; font-weight: 400; cursor: pointer; }
.keys { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0 0 6px; font-size: 13px; } .keys span { display: inline-flex; gap: 6px; align-items: center; } .keys i { width: 14px; height: 3px; border-radius: 2px; } .keys i.dot { width: 10px; height: 10px; border-radius: 50%; }
#tip { position: fixed; z-index: 90; max-width: 300px; padding: 8px 11px; border-radius: 5px; background: #0d1317; box-shadow: 0 3px 14px #0009; color: #aebac1; font: 13px/1.5 system-ui, sans-serif; font-variant-numeric: tabular-nums; pointer-events: none; }
#tip b { display: block; color: #e8edf0; } #tip div { display: flex; gap: 8px; align-items: center; } #tip strong { color: #e8edf0; font-weight: 600; } #tip i { flex: none; width: 12px; height: 3px; border-radius: 2px; }`;

const NS = 'http://www.w3.org/2000/svg', clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function put(to: Element, tag: string, at: Record<string, string | number>, text = '') {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  to.append(e);
  return e as SVGElement;
}
const html = (tag: string, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };

let bubble: HTMLElement | null = null;
export function hideTip() { if (bubble) bubble.hidden = true; }
export function showTip(t: Tip, x: number, y: number) {
  if (!bubble) { bubble = html('div'); bubble.id = 'tip'; bubble.setAttribute('role', 'status'); document.body.append(bubble); }
  bubble.replaceChildren(html('b', t.head), ...t.rows.map(([value, name, color]) => {
    const row = html('div');
    if (color) { const key = html('i'); key.style.background = color; row.append(key); }
    row.append(html('strong', value), name);
    return row;
  }));
  bubble.hidden = false;
  const r = bubble.getBoundingClientRect();
  bubble.style.left = `${clamp(x + 14, 8, innerWidth - r.width - 8)}px`;
  bubble.style.top = `${y + 16 + r.height > innerHeight ? y - r.height - 12 : y + 16}px`;
}
/** Shows t while the pointer or the keyboard is on e. */
export function tells(e: Element, t: Tip) {
  e.setAttribute('tabindex', '0');
  e.setAttribute('aria-label', `${t.head}: ${t.rows.map(([v, n]) => `${v} ${n}`).join(', ')}`);
  e.addEventListener('pointermove', (m) => showTip(t, (m as PointerEvent).clientX, (m as PointerEvent).clientY));
  e.addEventListener('pointerleave', hideTip);
  e.addEventListener('focus', () => { if (e.matches(':focus-visible')) { const r = e.getBoundingClientRect(); showTip(t, r.left + Math.min(r.width / 2, 260), r.bottom - 10); } });
  e.addEventListener('blur', hideTip);
}
function sheet(box: HTMLElement, h: number, label: string) {
  const w = Math.max(280, box.clientWidth), svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('height', String(h));
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', label);
  box.append(svg);
  return { svg, w };
}
export function keys(names: [string, string][], dot = false) {
  const box = html('div');
  box.className = 'keys';
  box.append(...names.map(([name, color]) => { const s = html('span'), i = html('i'); i.style.background = color; if (dot) i.className = 'dot'; s.append(i, name); return s; }));
  return box;
}
/** From weak to strong around fifty percent, gray in between. */
export function tint(v: number, far = 25) {
  const k = clamp((v - 50) / far, -1, 1), to = k < 0 ? COLD : HOT, a = Math.abs(k) * 0.8;
  return `rgb(${MID.map((m, i) => Math.round(m + (to[i] - m) * a)).join(' ')})`;
}
export const shade = (k: number) => `rgb(${[38, 50, 58].map((m, i) => Math.round(m + ([37, 112, 205][i] - m) * clamp(k, 0, 1))).join(' ')})`;

/** Shares with the range each can lie in, around fifty percent. was: the same of another run. */
export function spans(box: HTMLElement, rows: Span[], label: string, pick?: (id: string) => void) {
  const ROW = 27, top = 22, left = 128, right = 46, { svg, w } = sheet(box, top + rows.length * ROW + 6, label), ends = rows.filter((r) => !r.few).flatMap((r) => [r.lo, r.hi, ...(r.was ? [r.was.lo, r.was.hi] : [])]);
  const lo = Math.max(0, Math.floor(Math.min(40, ...ends) / 10) * 10), hi = Math.min(100, Math.ceil(Math.max(60, ...ends) / 10) * 10), x = (v: number) => left + ((clamp(v, lo, hi) - lo) / (hi - lo)) * (w - left - right);
  for (let v = lo; v <= hi; v += 10) { if (v !== 50) put(svg, 'line', { x1: x(v), x2: x(v), y1: top - 4, y2: top + rows.length * ROW, stroke: '#303c44' }); put(svg, 'text', { x: x(v), y: 12, 'text-anchor': 'middle' }, `${v}%`); }
  put(svg, 'line', { x1: x(50), x2: x(50), y1: top - 4, y2: top + rows.length * ROW, stroke: '#aebac1', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' });
  rows.forEach((r, i) => {
    const y = top + i * ROW + ROW / 2, g = put(svg, 'g', pick ? { role: 'button' } : { role: 'img' }), sure = !r.few && (r.lo > 50 || r.hi < 50), color = r.was ? SLOTS[0] : sure ? `rgb(${(r.v > 50 ? HOT : COLD).join(' ')})` : '#8d9ba3';
    put(g, 'rect', { class: 'hit', x: 0, y: y - ROW / 2, width: w, height: ROW, rx: 4, fill: 'transparent' });
    put(g, 'text', { x: 4, y: y + 4, class: r.few ? '' : 'ink' }, r.name);
    if (r.was) { put(g, 'line', { x1: x(r.was.v), x2: x(r.v), y1: y, y2: y, stroke: '#5b6a73', 'stroke-width': 2 }); put(g, 'circle', { cx: x(r.was.v), cy: y, r: 5, fill: '#8d9ba3', stroke: '#1d272d', 'stroke-width': 2 }); }
    else put(g, 'line', { x1: x(r.lo), x2: x(r.hi), y1: y, y2: y, stroke: color, 'stroke-width': 2, opacity: r.few ? 0.35 : 0.65, 'stroke-linecap': 'round' });
    put(g, 'circle', { cx: x(r.v), cy: y, r: 5.5, fill: color, stroke: '#1d272d', 'stroke-width': 2, opacity: r.few ? 0.5 : 1 });
    put(g, 'text', { x: w - 4, y: y + 4, 'text-anchor': 'end', class: r.few ? '' : 'ink' }, `${Math.round(r.v)}%`);
    tells(g, r.tip);
    if (pick) { g.addEventListener('click', () => pick(r.id)); g.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(r.id); } }); }
  });
}
const nice = (max: number) => [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => max / s <= 5) ?? 5000;

/** Several guns along one scale. A place with too few shots stays empty. unit: after every number of the upright scale. */
export function lines(box: HTMLElement, xs: string[], all: Line[], o: { label: string; unit?: string; every?: number; half?: boolean; foot?: string }) {
  const unit = o.unit ?? '%', H = 236, left = 44, right = 14, top = 10, low = o.foot ? 42 : 26, { svg, w } = sheet(box, H, o.label), max = Math.max(1, ...all.flatMap((l) => l.pts.map((p) => p?.y ?? 0))), step = nice(max), end = unit === '%' ? Math.min(100, Math.ceil(max / step) * step) : Math.ceil(max / step) * step;
  const x = (i: number) => left + (i + 0.5) * ((w - left - right) / xs.length), y = (v: number) => top + (1 - v / end) * (H - top - low);
  for (let v = 0; v <= end; v += step) { put(svg, 'line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: v ? '#303c44' : '#55636c' }); put(svg, 'text', { x: left - 7, y: y(v) + 4, 'text-anchor': 'end' }, `${v}${unit}`); }
  if (o.half) { put(svg, 'line', { x1: left, x2: w - right, y1: y(50), y2: y(50), stroke: '#aebac1', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }); }
  const every = o.every ?? 1;
  xs.forEach((t, i) => { if (i % every === 0) put(svg, 'text', { x: x(i), y: H - low + 17, 'text-anchor': 'middle' }, t); });
  if (o.foot) put(svg, 'text', { x: (left + w - right) / 2, y: H - 4, 'text-anchor': 'middle' }, o.foot);
  const hair = put(svg, 'line', { y1: top, y2: H - low, stroke: '#aebac1', visibility: 'hidden' });
  for (const l of all) {
    let d = '', open = false;
    l.pts.forEach((p, i) => { if (p) { d += `${open ? 'L' : 'M'}${x(i)} ${y(p.y)}`; open = true; } else open = false; });
    put(svg, 'path', { d, fill: 'none', stroke: l.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    l.pts.forEach((p, i) => { if (p && (xs.length <= 16 || (!l.pts[i - 1] && !l.pts[i + 1]))) put(svg, 'circle', { cx: x(i), cy: y(p.y), r: 4.5, fill: l.color, stroke: '#1d272d', 'stroke-width': 2 }); });
  }
  const over = put(svg, 'rect', { x: left, y: top, width: w - left - right, height: H - top - low, fill: 'transparent', tabindex: 0, 'aria-label': `${o.label}. Dùng phím mũi tên để xem từng mốc.` });
  let at = 0;
  const go = (i: number, px: number, py: number) => {
    at = clamp(i, 0, xs.length - 1);
    hair.setAttribute('x1', String(x(at)));
    hair.setAttribute('x2', String(x(at)));
    hair.setAttribute('visibility', 'visible');
    showTip({ head: o.foot ? `${o.foot}: ${xs[at]}` : xs[at], rows: all.map((l) => { const p = l.pts[at]; return [p ? `${Math.round(p.y)}${unit}` : '–', `${l.name}${p ? `, ${p.note}` : ', quá ít'}`, l.color]; }) }, px, py);
  }, away = () => { hair.setAttribute('visibility', 'hidden'); hideTip(); }, key = (i: number) => { const r = svg.getBoundingClientRect(); go(i, r.left + (x(clamp(i, 0, xs.length - 1)) / w) * r.width, r.top + 40); };
  over.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); go(Math.floor((((e.clientX - r.left) / r.width) * w - left) / ((w - left - right) / xs.length)), e.clientX, e.clientY); });
  over.addEventListener('pointerleave', away);
  over.addEventListener('blur', away);
  over.addEventListener('focus', () => { if (over.matches(':focus-visible')) key(at); });
  over.addEventListener('keydown', (e) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[(e as KeyboardEvent).key]; if (by) { e.preventDefault(); key(at + by); } });
}
/** One dot for each gun on every row, from nothing to all. */
export function dots(box: HTMLElement, rows: { name: string; at: ({ y: number; note: string } | null)[] }[], guns: [string, string][], label: string) {
  const ROW = 27, top = 22, left = 128, right = 12, { svg, w } = sheet(box, top + rows.length * ROW + 4, label), end = Math.min(100, Math.ceil(Math.max(20, ...rows.flatMap((r) => r.at.map((p) => p?.y ?? 0))) / 20) * 20), x = (v: number) => left + (v / end) * (w - left - right);
  for (let v = 0; v <= end; v += 20) { put(svg, 'line', { x1: x(v), x2: x(v), y1: top - 4, y2: top + rows.length * ROW, stroke: v ? '#303c44' : '#55636c' }); put(svg, 'text', { x: x(v), y: 12, 'text-anchor': 'middle' }, `${v}%`); }
  rows.forEach((r, i) => {
    const y = top + i * ROW + ROW / 2, g = put(svg, 'g', { role: 'img' }), vs = r.at.flatMap((p) => (p ? [p.y] : []));
    put(g, 'rect', { class: 'hit', x: 0, y: y - ROW / 2, width: w, height: ROW, rx: 4, fill: 'transparent' });
    put(g, 'text', { x: 4, y: y + 4, class: 'ink' }, r.name);
    if (vs.length > 1) put(g, 'line', { x1: x(Math.min(...vs)), x2: x(Math.max(...vs)), y1: y, y2: y, stroke: '#45525b', 'stroke-width': 2 });
    r.at.forEach((p, k) => { if (p) put(g, 'circle', { cx: x(p.y), cy: y, r: 5.5, fill: guns[k][1], stroke: '#1d272d', 'stroke-width': 2 }); });
    tells(g, { head: r.name, rows: r.at.map((p, k) => [p ? `${Math.round(p.y)}%` : '–', `${guns[k][0]}${p ? `, ${p.note}` : ', quá ít'}`, guns[k][1]]) });
  });
}
export interface Spot { id: string; name: string; x: number; y: number; color: string; tip: Tip }
export function scatter(box: HTMLElement, all: Spot[], o: { x: string; y: string; label: string }, pick: (id: string) => void) {
  const H = 340, left = 48, right = 30, top = 24, low = 42, { svg, w } = sheet(box, H, o.label);
  const scale = (vs: number[]) => { const a = Math.min(...vs), b = Math.max(...vs), step = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => (b - a) / s <= 5) ?? 1000, lo = Math.floor(a / step - 0.15) * step, hi = Math.ceil(b / step + 0.15) * step; return { lo: Math.max(0, lo), hi, step }; };
  const sx = scale(all.map((p) => p.x)), sy = scale(all.map((p) => p.y)), x = (v: number) => left + ((v - sx.lo) / (sx.hi - sx.lo)) * (w - left - right), y = (v: number) => top + (1 - (v - sy.lo) / (sy.hi - sy.lo)) * (H - top - low), say = (v: number, s: number) => v.toLocaleString('vi', { maximumFractionDigits: s < 0.1 ? 2 : s < 1 ? 1 : 0 });
  for (let v = sx.lo; v <= sx.hi + 1e-9; v += sx.step) { put(svg, 'line', { x1: x(v), x2: x(v), y1: top, y2: H - low, stroke: '#303c44' }); put(svg, 'text', { x: x(v), y: H - low + 17, 'text-anchor': 'middle' }, say(v, sx.step)); }
  for (let v = sy.lo; v <= sy.hi + 1e-9; v += sy.step) { put(svg, 'line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: '#303c44' }); put(svg, 'text', { x: left - 7, y: y(v) + 4, 'text-anchor': 'end' }, say(v, sy.step)); }
  put(svg, 'text', { x: (left + w - right) / 2, y: H - 4, 'text-anchor': 'middle' }, `${o.x} →`);
  put(svg, 'text', { x: 0, y: 11 }, `↑ ${o.y}`);
  // Names go where no dot and no other name is; where there is no room, the pointer tells.
  const taken = all.map((p) => [x(p.x) - 8, y(p.y) - 8, x(p.x) + 8, y(p.y) + 8]);
  for (const p of all) {
    const g = put(svg, 'g', { role: 'button' }), cx = x(p.x), cy = y(p.y), len = p.name.length * 7.2;
    put(g, 'circle', { class: 'hit', cx, cy, r: 13, fill: 'transparent' });
    put(g, 'circle', { cx, cy, r: 5.5, fill: p.color, stroke: '#1d272d', 'stroke-width': 2 });
    const spot = [[cx + 9, cy + 4], [cx - 9 - len, cy + 4], [cx - len / 2, cy - 10], [cx - len / 2, cy + 20]].find(([a, b]) => a > left - 4 && a + len < w && !taken.some((t) => a < t[2] && a + len > t[0] && b - 11 < t[3] && b + 2 > t[1]));
    if (spot) { taken.push([spot[0], spot[1] - 11, spot[0] + len, spot[1] + 2]); put(g, 'text', { x: spot[0], y: spot[1], class: 'ink' }, p.name); }
    tells(g, p.tip);
    g.addEventListener('click', () => pick(p.id));
    g.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(p.id); } });
  }
}
export function columns(box: HTMLElement, rows: { name: string; v: number; tip: Tip }[], label: string, foot: string) {
  const H = 210, left = 40, right = 8, top = 10, low = 42, { svg, w } = sheet(box, H, label), step = nice(Math.max(1, ...rows.map((r) => r.v))), end = Math.ceil(Math.max(1, ...rows.map((r) => r.v)) / step) * step, gap = (w - left - right) / rows.length, y = (v: number) => top + (1 - v / end) * (H - top - low);
  for (let v = 0; v <= end; v += step) { put(svg, 'line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: v ? '#303c44' : '#55636c' }); put(svg, 'text', { x: left - 7, y: y(v) + 4, 'text-anchor': 'end' }, `${v}%`); }
  rows.forEach((r, i) => {
    const g = put(svg, 'g', { role: 'img' }), b = Math.min(24, gap - 2), a = left + gap * i + (gap - b) / 2, h = y(0) - y(r.v), k = Math.min(4, h);
    put(g, 'rect', { class: 'hit', x: left + gap * i, y: top, width: gap, height: H - top - low, fill: 'transparent' });
    if (h > 0) put(g, 'path', { d: `M${a} ${y(0)}v${-(h - k)}q0 ${-k} ${k} ${-k}h${b - 2 * k}q${k} 0 ${k} ${k}v${h - k}z`, fill: SLOTS[0] });
    if (gap > 34 || i % 2 === 0) put(g, 'text', { x: left + gap * (i + 0.5), y: H - low + 17, 'text-anchor': 'middle' }, r.name);
    tells(g, r.tip);
  });
  put(svg, 'text', { x: (left + w - right) / 2, y: H - 4, 'text-anchor': 'middle' }, foot);
}
