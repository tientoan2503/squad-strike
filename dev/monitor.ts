// The gun monitor as a page: /dev/monitor.html. What it shows comes from dev/monitor.js.
import { MAPS } from '../shared/maps.js';
import { aiPanel, type Asked } from './aipanel';
import { fetchMatches, type Filter, type Match } from './gunboard';
import { report } from './gunreport';
import { labForm } from './labform';
import { picked } from './gunstats.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const MODES: Record<string, string> = { tdm: 'Đấu đội', squad: 'Đội 5 người', ffa: 'Đơn', guns: 'Chỉ đấu súng' };
const maps = MAPS as Record<string, { name: string }>, lists = ['match', 'map', 'mode', 'who'] as const;
let all: Match[] = [];

function options(id: string, first: string, rows: [string, string][]) {
  const s = $<HTMLSelectElement>(id), was = s.value;
  s.replaceChildren(new Option(first, ''), ...rows.map(([v, t]) => new Option(t, v)));
  s.value = rows.some(([v]) => v === was) ? was : '';
}
function draw() {
  const v = (id: string) => $<HTMLSelectElement>(id).value, on = (id: string) => $<HTMLInputElement>(id).checked;
  const some = picked(all as never, { match: v('match'), map: v('map'), mode: v('mode'), test: on('test') }) as unknown as Match[], out = all.filter((m) => m.test).length;
  const mins = some.reduce((n, m) => n + m.ms, 0) / 60000;
  $('note').textContent = `Đang tính ${some.length} trận, ${Math.round(mins)} phút.${out && !on('test') && !v('match') ? ` Bỏ ra ${out} trận thử (map test, bất tử, đạn vô hạn, kỹ năng không hồi hoặc bot đứng yên).` : ''} Tỉ lệ thắng chỉ tính khi hai bên cùng loại (người với người, bot với bot) và cầm súng khác nhau.`;
  const versus = v('versus');
  report($('out'), some, { who: v('who') as Filter['who'], old: on('old') }, versus ? { name: names.get(versus) ?? versus, matches: picked(all as never, { match: versus }) as unknown as Match[] } : null);
  ai?.draw();
}
const asked = (): Asked => { const v = (id: string) => $<HTMLSelectElement>(id).value, on = (id: string) => $<HTMLInputElement>(id).checked; return { match: v('match'), map: v('map'), mode: v('mode'), who: v('who'), test: on('test'), old: on('old') }; };
const WHO: Record<string, string> = { h: 'người chơi', t: 'bot test', b: 'bot thường' }, names = new Map<string, string>();
let ai: ReturnType<typeof aiPanel> | null = null;
async function read() {
  try { all = await fetchMatches(); } catch { $('note').textContent = 'Không đọc được số liệu. Kiểm tra npm run dev còn chạy không rồi bấm Tải lại.'; return; }
  const time = new Intl.DateTimeFormat('vi', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  // The matches of one run of test bots count as one.
  const last = [...new Map([...all].sort((a, b) => a.at - b.at).map((m) => [m.run?.id ?? m.id, m])).values()].reverse();
  const rows = last.map((m): [string, string] => [m.run?.id ?? m.id, m.run ? `${time.format(m.at)}, bot: ${m.run.name}` : `${time.format(m.at)}, ${maps[m.map]?.name ?? m.map}, ${m.people} người ${m.bots} bot${m.test ? ', trận thử' : ''}`]);
  rows.forEach(([id, name]) => names.set(id, name));
  options('match', 'Tất cả', rows);
  options('versus', 'Không so', rows);
  options('map', 'Tất cả', [...new Set(all.map((m) => m.map))].map((id) => [id, maps[id]?.name ?? id]));
  options('mode', 'Tất cả', [...new Set(all.map((m) => m.mode))].map((id) => [id, MODES[id] ?? id]));
  draw();
}
for (const id of [...lists, 'versus', 'old', 'test']) $(id).onchange = draw;
$('again').onclick = () => void read();
labForm(async (run) => { await read(); $<HTMLSelectElement>('match').value = run; $<HTMLSelectElement>('who').value = 't'; draw(); });
void read().then(() => {
  // Nothing of people yet: show the last run of the bots instead of an empty page.
  if (all.length && all.every((m) => m.run)) { $<HTMLSelectElement>('who').value = 't'; $<HTMLSelectElement>('match').selectedIndex = 1; draw(); }
  $<HTMLDetailsElement>('lab-box').open = !all.length;
  ai = aiPanel($('ai'), asked, (f) => [f.match ? names.get(f.match) ?? 'trận đã xoá' : 'tất cả trận', ...(f.map ? [maps[f.map]?.name ?? f.map] : []), ...(f.mode ? [MODES[f.mode] ?? f.mode] : []), WHO[f.who]].join(', '), (f) => { for (const k of lists) $<HTMLSelectElement>(k).value = f[k]; $<HTMLInputElement>('test').checked = f.test; $<HTMLInputElement>('old').checked = f.old; draw(); });
});
