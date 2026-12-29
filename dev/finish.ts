// Sliders for shared/execute.json: how long each part of finishing someone off takes. They write to the very object the motion reads, so it follows at once.
import { ACTIONS, EXECUTIONS, FIRST, LINGER, STEPS, timesOf, useTimes, type Executions, type Times } from '../shared/execute.js';

type Step = keyof Times;
const PARTS = [...STEPS, LINGER] as { id: Step; name: string; min: number; max: number }[], KEEP = 'dev.execute', SAID = 'dev.execute.said';
const ALL = Object.keys(ACTIONS);
const same = (a: Times, b: Times) => PARTS.every(({ id }) => a[id] === b[id]);

/** Fills the panel #finish. moved: a slider is being dragged; play: it was let go of, or the action changed. */
export function finisher(agents: Record<string, string>, on: { moved: (step: Step) => void; play: () => void }) {
  const $ = (id: string) => document.getElementById(id)!, btn = (id: string) => $(id) as HTMLButtonElement, pick = $('action') as HTMLSelectElement, shown: (() => void)[] = [];
  let saved = structuredClone(EXECUTIONS), who = Object.keys(agents)[0], at = ALL[0];
  for (const [id, name] of Object.entries(ACTIONS)) pick.add(new Option(`Hành động ${id}: ${name}`, id));
  pick.onchange = () => { at = pick.value; refresh(); on.play(); };

  const of = (e: Executions, a = who, act = at): Times => e.own[a]?.[act] ?? e.all[act];
  const changed = (a = who, act = at) => !same(of(EXECUTIONS, a, act), of(saved, a, act));
  /** Unsaved numbers live in `own` of the agent being changed. Back at the saved ones, that copy goes away. */
  function change(set: Partial<Times>, a = who, act = at) {
    const next = { ...of(EXECUTIONS, a, act), ...set }, mine = (EXECUTIONS.own[a] ??= {});
    if (!same(next, of(saved, a, act))) mine[act] = next;
    else if (saved.own[a]?.[act]) mine[act] = { ...saved.own[a][act] };
    else delete mine[act];
  }
  let said = sessionStorage.getItem(SAID) ?? undefined, opened = false;
  sessionStorage.removeItem(SAID);
  // Unsaved numbers survive a reload of this tab.
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? '{}');
    for (const a in agents) for (const act of ALL) {
      const set = kept[a]?.[act];
      if (set) change(Object.fromEntries(PARTS.filter(({ id, min, max }) => set[id] >= min && set[id] <= max).map(({ id }) => [id, set[id]])), a, act);
    }
  } catch { /* an unreadable draft is not worth keeping */ }

  const back = (k: Step) => (of(EXECUTIONS)[k] !== of(saved)[k] ? of(saved) : FIRST)[k], sec = (x: number) => x.toFixed(2).replace('.', ',');
  function refresh(text?: string) {
    sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(Object.keys(agents).map((a) => [a, Object.fromEntries(ALL.filter((act) => changed(a, act)).map((act) => [act, of(EXECUTIONS, a, act)]))]))));
    for (const f of shown) f();
    const own = !!saved.own[who]?.[at], name = agents[who], now = of(EXECUTIONS), whole = STEPS.reduce((n, s) => n + now[s.id as Step], 0);
    $('actionWhat').textContent = `${name}: hành động ${at}`;
    $('actionWhose').textContent = `${own ? 'Đang dùng số riêng' : 'Đang dùng số chung'}. Cả động tác ${sec(whole)} giây.`;
    btn('actionMine').textContent = `Chỉ ${name}`;
    btn('actionMine').disabled = !changed();
    btn('actionAll').disabled = !changed() && !own;
    btn('actionCommon').disabled = !own;
    btn('actionUndo').disabled = !changed();
    btn('actionFirst').disabled = same(now, FIRST);
    const rest = Object.keys(agents).filter((a) => a !== who && ALL.some((act) => changed(a, act))).map((a) => agents[a]);
    $('actionSaved').textContent = text ?? [changed() ? `${name} chưa lưu.` : '', rest.length ? `Còn chưa lưu: ${rest.join(', ')}.` : ''].filter(Boolean).join(' ');
  }

  for (const { id, name, min, max } of PARTS) {
    const row = document.createElement('div'), title = document.createElement('span'), out = document.createElement('output'), reset = document.createElement('button'), i = document.createElement('input');
    row.className = 'tune';
    title.textContent = name;
    Object.assign(i, { type: 'range', min, max, step: 0.01 });
    i.setAttribute('aria-label', `${name}, giây`);
    i.oninput = () => { change({ [id]: +i.value }); refresh(); on.moved(id); };
    i.onchange = on.play;
    reset.textContent = '↺';
    reset.onclick = () => { change({ [id]: back(id) }); refresh(); on.play(); };
    shown.push(() => {
      const v = of(EXECUTIONS)[id], moved = v !== of(saved)[id], to = back(id), what = `Về ${moved ? 'số đã lưu' : 'số gốc'}: ${sec(to)}`;
      i.value = String(v);
      out.value = sec(v);
      row.classList.toggle('moved', moved);
      reset.disabled = to === v;
      reset.title = what;
      reset.setAttribute('aria-label', `${name}. ${what}`);
    });
    row.append(title, out, reset, i);
    $('actionTune').append(row);
  }

  /** Stores `next`, then shows `text`. Unsaved numbers of others stay as they are. */
  async function store(next: Executions, text: string) {
    // The page reloads by itself once the file has changed, maybe before the answer is here; the next page then says it.
    sessionStorage.setItem(SAID, text);
    const drafts = Object.keys(agents).flatMap((a) => ALL.filter((act) => changed(a, act) && !(a === who && act === at)).map((act) => [a, act, { ...of(EXECUTIONS, a, act) }] as const));
    const kept = sessionStorage.getItem(KEEP)!;
    sessionStorage.setItem(KEEP, JSON.stringify(drafts.reduce<Record<string, Record<string, Times>>>((o, [a, act, set]) => { (o[a] ??= {})[act] = set; return o; }, {})));
    try {
      const r = await fetch('/dev/save-execute', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error(await r.text());
      saved = next;
      useTimes(structuredClone(next));
      for (const [a, act, set] of drafts) change(set, a, act);
      refresh(text);
    } catch (e) { sessionStorage.removeItem(SAID); sessionStorage.setItem(KEEP, kept); refresh(`Chưa lưu được: ${e instanceof Error ? e.message : e}`); }
  }
  btn('actionMine').onclick = () => {
    const next = structuredClone(saved), now = of(EXECUTIONS), mine = (next.own[who] ??= {});
    if (same(now, next.all[at])) delete mine[at]; else mine[at] = { ...now };
    store(next, `Đã lưu riêng cho ${agents[who]}.`);
  };
  btn('actionAll').onclick = () => {
    const next = structuredClone(saved);
    next.all[at] = { ...of(EXECUTIONS) };
    // For everyone means just that: nobody keeps times of their own.
    const gone = Object.keys(next.own).filter((a) => next.own[a][at] && a !== who).map((a) => agents[a]);
    if (gone.length && !confirm(`${gone.join(', ')} đang có số riêng. Thay luôn bằng số này?`)) return;
    for (const a in next.own) delete next.own[a][at];
    store(next, 'Đã lưu cho tất cả nhân vật.');
  };
  btn('actionCommon').onclick = () => {
    if (!confirm(`Bỏ số riêng của ${agents[who]} và dùng số chung?`)) return;
    const next = structuredClone(saved);
    delete next.own[who]?.[at];
    store(next, `${agents[who]} đã dùng lại số chung.`);
  };
  btn('actionUndo').onclick = () => { change(of(saved)); refresh(); on.play(); };
  btn('actionFirst').onclick = () => { change(FIRST); refresh(); on.play(); };

  return {
    show: (a: string) => { if (opened && a !== who) said = undefined; opened = true; who = a; refresh(said); },
    /** The times of the agent and the action on show. */
    times: () => timesOf(who, at),
  };
}
