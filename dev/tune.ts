// Sliders for src/pose.json: pick an agent and a stance or movement, change its parts. They write to the very object the game reads, so the figure follows at once.
import data from '../src/pose.json';
import type { Stances } from '../src/soldier';
import first from './pose-first.json';

type Stance = keyof Stances;
/** Movements have a few numbers more than stances: how they step, or where the feet go off the ground. */
type Part = keyof Stances['idle'] | keyof Stances['run'] | keyof Stances['air'];
type Numbers = Record<Part, number>;
/** all: for everyone. own: the stances an agent does its own way, which win over `all`. */
interface Poses { all: Record<Stance, Numbers>; own: Record<string, Partial<Record<Stance, Numbers>>> }
const live = data as unknown as Poses, origin = first as unknown as Poses['all'];
const GROUPS: [string, [Part, string, number, number][]][] = [
  ['Chân', [['feet', 'Dang rộng', 0.03, 0.4], ['stagger', 'Chân trước, chân sau', -0.3, 0.5], ['dip', 'Hạ thấp người, gập gối', -0.02, 0.65], ['hipBack', 'Đẩy hông ra sau', -0.15, 0.35]]],
  ['Bước chân', [['stride', 'Sải chân dài', 0, 2], ['lift', 'Nhấc chân cao', 0, 3], ['bob', 'Người nhún lên xuống', 0, 4], ['sway', 'Lắc hông', 0, 4]]],
  ['Bàn chân', [['footOut', 'Đưa ra trước', -0.5, 0.9], ['footUp', 'Nhấc lên', -0.15, 0.5], ['split', 'Chân trái cao hơn', -0.3, 0.3], ['toe', 'Chúc mũi chân xuống', -1.3, 1.3]]],
  ['Thân', [['lean', 'Ngả trước', -0.4, 1], ['twist', 'Xoay vai', -0.6, 1.3]]],
  ['Súng', [['gunSide', 'Sang phải', -0.15, 0.3], ['gunDrop', 'Hạ xuống', -0.1, 0.4], ['gunOut', 'Đẩy ra trước', 0.05, 0.5], ['gunPitch', 'Chúc nòng xuống', -0.4, 1.3], ['gunTurn', 'Quay nòng sang trái', -0.5, 1.5], ['gunRoll', 'Lật nghiêng súng', -0.8, 0.8]]],
  ['Tay', [['elbowRight', 'Khuỷu phải xoè ra', -1.5, 3], ['elbowLeft', 'Khuỷu trái xoè ra', -1.5, 3]]],
  ['Đầu', [['headTilt', 'Nghiêng sang phải', -0.6, 0.6], ['headNod', 'Cúi xuống', -0.5, 0.7], ['headTurn', 'Quay mặt sang phải', -0.7, 0.7], ['headSide', 'Đưa sang phải', -0.08, 0.08], ['headDrop', 'Rụt cổ', -0.03, 0.06], ['headOut', 'Vươn ra trước', -0.05, 0.08]]],
];

/** agents, names: what to call the agents and stances. Returns the function that points the sliders at an agent and a stance. */
export function tuner(agents: Record<string, string>, names: Record<Stance, string>) {
  const $ = (id: string) => document.getElementById(id)!, btn = (id: string) => $(id) as HTMLButtonElement;
  const all = Object.keys(names) as Stance[], partsOf = (s: Stance) => Object.keys(live.all[s]) as Part[], shown: (() => void)[] = [];
  let saved = structuredClone(live), who = Object.keys(agents)[0], at: Stance = 'idle';

  const of = (p: Poses, a = who, s = at): Numbers => p.own[a]?.[s] ?? p.all[s];
  const same = (a: Numbers, b: Numbers) => (Object.keys(a) as Part[]).every((k) => a[k] === b[k]);
  /** The numbers of `from` that stance `s` has too. */
  const fitting = (from: Partial<Numbers>, s = at) => Object.fromEntries(partsOf(s).filter((k) => Number.isFinite(from[k])).map((k) => [k, from[k]])) as Partial<Numbers>;
  const changed = (s: Stance = at, a = who) => !same(of(live, a, s), of(saved, a, s));
  /** Unsaved numbers live in `own` of the agent being changed, so nobody else moves. Back at the saved numbers, that copy goes away. */
  function change(set: Partial<Numbers>, a = who, s = at) {
    const next = { ...of(live, a, s), ...set }, mine = (live.own[a] ??= {});
    if (!same(next, of(saved, a, s))) mine[s] = next;
    else if (saved.own[a]?.[s]) mine[s] = { ...saved.own[a][s] };
    else delete mine[s];
  }
  // Unsaved numbers survive a reload of this tab.
  const KEEP = 'dev.poses';
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? '{}');
    for (const a in agents) for (const s of all) if (kept[a]?.[s]) change(fitting(kept[a][s], s), a, s);
  } catch { /* an unreadable draft is not worth keeping */ }
  const keep = () => sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(Object.keys(agents).map((a) => [a, Object.fromEntries(all.filter((s) => changed(s, a)).map((s) => [s, of(live, a, s)]))]))));

  /** Where the reset button of one number leads: the saved value, or from there the one the game first shipped with. */
  const back = (k: Part) => (of(live)[k] !== of(saved)[k] ? of(saved) : origin[at])[k];
  function refresh(text?: string) {
    keep();
    for (const f of shown) f();
    const open = all.filter((s) => changed(s)), own = !!saved.own[who]?.[at], name = agents[who], stance = names[at];
    for (const s of all) document.querySelector(`#stances [data-id=${s}], #moves [data-id=${s}]`)!.textContent = names[s] + (open.includes(s) ? ' •' : '');
    for (const a in agents) $('agents').querySelector(`[data-id=${a}]`)!.textContent = agents[a] + (all.some((s) => changed(s, a)) ? ' •' : '');
    $('what').textContent = `Chỉnh ${stance}`;
    $('whose').textContent = `${name} đang dùng số ${own ? 'riêng' : 'chung'} cho ${stance}.`;
    btn('mine').disabled = !open.length;
    btn('mine').textContent = `Chỉ ${name}`;
    btn('everyone').disabled = !open.length && !own;
    btn('common').disabled = !own;
    btn('undo').disabled = !changed();
    btn('undo').textContent = `Bỏ mọi thay đổi của ${stance}`;
    btn('first').textContent = `Đưa cả ${stance} về số gốc`;
    $('saved').textContent = text ?? (open.length ? `${name} chưa lưu: ${open.map((s) => names[s]).join(', ')}.` : '');
  }

  for (const [name, rows] of GROUPS) {
    const box = document.createElement('details'), head = document.createElement('summary');
    head.textContent = name;
    box.open = name === 'Chân';
    box.append(head);
    shown.push(() => { box.hidden = !rows.some(([k]) => k in live.all[at]); });
    for (const [key, label, min, max] of rows) {
      const row = document.createElement('div'), title = document.createElement('span'), reset = document.createElement('button'), out = document.createElement('output'), i = document.createElement('input');
      row.className = 'tune';
      title.textContent = label;
      Object.assign(i, { type: 'range', min, max, step: 0.005 });
      i.setAttribute('aria-label', `${name}: ${label}`);
      i.oninput = () => { change({ [key]: +i.value }); refresh(); };
      reset.textContent = '↺';
      reset.onclick = () => { change({ [key]: back(key) }); refresh(); };
      shown.push(() => {
        row.hidden = !(key in live.all[at]);
        if (row.hidden) return;
        const v = of(live)[key], moved = v !== of(saved)[key], to = back(key), what = `Về ${moved ? 'số đã lưu' : 'số gốc'}: ${to.toFixed(3)}`;
        i.value = String(v);
        out.value = v.toFixed(3);
        row.classList.toggle('moved', moved);
        reset.disabled = to === v;
        reset.title = what;
        reset.setAttribute('aria-label', `${label}. ${what}`);
      });
      row.append(title, out, reset, i);
      box.append(row);
    }
    $('tune').append(box);
  }
  const copy = document.createElement('select'), line = document.createElement('p');
  copy.setAttribute('aria-label', 'Chép số từ chỗ khác');
  copy.onchange = () => { const [a, s] = copy.value.split(' '); if (a) change(fitting(of(live, a, s as Stance))); refresh(); copy.value = ''; };
  line.append(copy);
  $('tune').append(line);

  const sure = (what: string) => !changed() || confirm(`${what}? Số chưa lưu của ${agents[who]} ở ${names[at]} sẽ mất.`);
  btn('undo').onclick = () => { if (sure('Bỏ mọi thay đổi')) { change(of(saved)); refresh(); } };
  btn('first').onclick = () => { if (sure('Đưa tất cả về số gốc')) { change(origin[at]); refresh(); } };

  /** Stores `next`, then shows `text`. `done`: stances of the current agent that are settled by it; other unsaved numbers stay as they are. */
  async function store(next: Poses, done: Stance[], text: string) {
    try {
      // The page reloads by itself once the file has changed.
      const r = await fetch('/dev/save-pose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error(await r.text());
      const drafts = Object.keys(agents).flatMap((a) => all.filter((s) => changed(s, a) && !(a === who && done.includes(s))).map((s) => [a, s, { ...of(live, a, s) }] as const));
      saved = next;
      Object.assign(live, structuredClone(next));
      for (const [a, s, set] of drafts) change(set, a, s);
      refresh(text);
    } catch (e) { refresh(`Chưa lưu được: ${e instanceof Error ? e.message : e}`); }
  }
  btn('mine').onclick = () => {
    const next = structuredClone(saved), done = all.filter((s) => changed(s)), mine = (next.own[who] ??= {});
    for (const s of done) if (same(of(live, who, s), next.all[s])) delete mine[s]; else mine[s] = { ...of(live, who, s) };
    store(next, done, `Đã lưu riêng cho ${agents[who]}. Tải lại trang game để thấy.`);
  };
  btn('everyone').onclick = () => {
    const next = structuredClone(saved), done = all.filter((s) => changed(s) || (s === at && saved.own[who]?.[s]));
    for (const s of done) { next.all[s] = { ...of(live, who, s) }; delete next.own[who]?.[s]; }
    const others = Object.keys(next.own).filter((a) => done.some((s) => next.own[a][s])).map((a) => agents[a]);
    store(next, done, `Đã lưu số chung.${others.length ? ` ${others.join(', ')} vẫn dùng số riêng.` : ''} Tải lại trang game để thấy.`);
  };
  btn('common').onclick = () => {
    if (!confirm(`Bỏ số riêng của ${agents[who]} ở ${names[at]} và dùng số chung?`)) return;
    const next = structuredClone(saved);
    delete next.own[who]?.[at];
    store(next, [at], `${agents[who]} đã dùng lại số chung.`);
  };

  return (a: string, s: Stance) => {
    [who, at] = [a, s];
    copy.replaceChildren(new Option('Chép số từ chỗ khác…', ''),
      ...all.filter((o) => o !== s).map((o) => new Option(names[o], `${a} ${o}`)),
      ...Object.keys(agents).filter((o) => o !== a && live.own[o]?.[s]).map((o) => new Option(`${names[s]} của ${agents[o]}`, `${o} ${s}`)));
    refresh();
  };
}
