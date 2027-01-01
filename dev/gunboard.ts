// The table of the guns the monitor counted: after a match on the dev server (dev/aftermatch.ts) and on the monitor's own page (dev/gunreport.ts), with what both need.
import { ENOUGH, range, summarise } from './gunstats.js';

export interface Match { id: string; at: number; ms: number; map: string; mode: string; run?: { id: string; name: string }; test: boolean; people: number; bots: number; shots: unknown[]; use: unknown[]; duels: unknown[] }
export interface Filter { who: 'h' | 'b' | 't'; old: boolean }
export interface Tally { n: number; hit: number; head: number }
export interface Gun { id: string; name: string; ms: number; kills: number; deaths: number; caught: number; reloads: number; left: number; dmg: number; all: number; shots: Tally; won: number; duels: number; ttk: number | null; bands: (Tally & { won: number; duels: number })[]; nth: Tally[]; sits: Tally[]; poses: Tally[]; held: Tally[]; says: string[]; ttks: number[]; spray: Tally[][]; reach: (Tally & { dmg: number })[]; parts: Record<string, { n: number; dmg: number }>; versus: Record<string, { won: number; duels: number }> }
export interface Person { id: string; name: string; ms: number; kills: number; deaths: number; dmg: number; won: number; duels: number }
export interface Cell { n: number; share: number; ttk: number | null; good: string[]; tried: number; lack: number | null }

export interface Sums { guns: Gun[]; people: Person[]; cells: Cell[][]; fights: number[] }
export const sums = (matches: Match[], f: Filter) => summarise(matches as never, f) as unknown as Sums;

export const fetchMatches = async () => (await (await fetch('/dev/monitor-data')).json()) as Match[];

const CSS = `
.gb { color: #e8edf0; font: 14px/1.45 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.gb th, .gb td { font: inherit; text-transform: none; letter-spacing: normal; }
.gb h2 { margin: 26px 0 4px; font-size: 17px; }
.gb p { margin: 0 0 10px; max-width: 78ch; color: #aebac1; }
.gb .wide { overflow-x: auto; }
.gb table { border-collapse: collapse; min-width: 100%; }
.gb th, .gb td { padding: 6px 10px; text-align: right; white-space: nowrap; border-bottom: 1px solid #2c383f; }
.gb th { color: #aebac1; vertical-align: bottom; }
.gb th:first-child, .gb td:first-child, .gb .say { text-align: left; }
.gb .say { white-space: normal; min-width: 150px; }
.gb small { color: #8d9ba3; font-size: 12px; }
.gb .few { color: #8d9ba3; }
.gb .hot { color: #ff9d7a; } .gb .cold { color: #8ac7ff; } .gb .ok { color: #a5dc9a; }
.gb tr.pick { cursor: pointer; } .gb tr.pick:hover td { background: #26333b; }`;
let styled = false;
export function dress() { if (!styled) document.head.append(el('style', CSS)); styled = true; }

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
export const pct = (v: number) => `${Math.round(v)}%`, sec = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toLocaleString('vi', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`), num = (v: number, d = 0) => (Number.isFinite(v) ? v.toLocaleString('vi', { maximumFractionDigits: d }) : '–');
/** A share with how many it was counted from; pale while those are too few. */
export function share(hit: number, n: number, enough = 50) {
  const td = el('td', n ? pct((100 * hit) / n) : '–', n < enough ? 'few' : '');
  if (n) td.append(' ', el('small', `/${num(n)}`));
  return td;
}
export function won(w: number, n: number, enough: number) {
  const td = el('td', n ? pct((100 * w) / n) : '–', n < enough ? 'few' : '');
  if (n) { const [lo, hi] = range(w, n); td.append(' ', el('small', `${Math.round(lo)}–${Math.round(hi)}, ${n} lần`)); }
  return td;
}
export function table(heads: string[], rows: HTMLElement[][]) {
  const box = el('div', '', 'wide'), t = el('table'), tr = el('tr');
  tr.append(...heads.map((h) => el('th', h, h === 'Nhận xét' ? 'say' : '')));
  t.append(tr, ...rows.map((r) => { const line = el('tr'); line.append(...r); return line; }));
  box.append(t);
  return box;
}

/** What stands out about a gun, by plain rules (dev/gunstats.js). */
export function remark(g: Gun) {
  const td = el('td', '', 'say');
  g.says.forEach((s, i) => td.append(i ? ', ' : '', el('span', s, s === 'Cân' ? 'ok' : s === 'Yếu quá' ? 'cold' : s === 'Chưa đủ số liệu' ? 'few' : 'hot')));
  return td;
}
/** What one match can tell about the guns. */
export function show(box: HTMLElement, matches: Match[], filter: Filter) {
  dress();
  const { guns } = sums(matches, filter), body = el('div', '', 'gb');
  box.replaceChildren(body);
  if (!guns.length) { body.append(el('p', 'Trận này chưa bắn phát nào.')); return; }
  body.append(table(['Súng', 'Hạ một người', 'Sát thương / phút', 'Trúng', 'Trúng đầu', 'Viên / mạng', 'Mạng'], guns.map((g) => [el('td', g.name), el('td', sec(g.ttk)), el('td', num(g.dmg / (g.ms / 60000))), share(g.shots.hit, g.shots.n, ENOUGH.shots), share(g.shots.head, g.shots.hit), el('td', num(g.all / g.kills, 1)), el('td', num(g.kills))])));
}
