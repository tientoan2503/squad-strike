// Sliders for shared/hitbox.json: how large each part of the body is to a bullet. They write to the very object rayPlayer reads, so the outlines and the test shots follow at once.
import { HITS, useHits } from '../shared/hit.js';
import first from './hit-first.json';
import { RANGE as range, held } from './hitrange.js';

export type Zone = keyof typeof first;
type Part = keyof (typeof first)['idle'];
type Numbers = Record<Part, number>;
const RANGE = range as unknown as Record<Part, [number, number]>;
interface Zones { all: Record<Zone, Numbers>; own: Record<string, Partial<Record<Zone, Numbers>>> }
export const ZONES: Record<Zone, string> = {
  idle: 'Đứng', ads: 'Ngắm', crouch: 'Ngồi', crouchAds: 'Ngồi ngắm', run: 'Tiến', back: 'Lùi', side: 'Đi ngang', sprint: 'Chạy nhanh', aimWalk: 'Đi ngắm', sneak: 'Ngồi đi', sneakAds: 'Ngồi đi ngắm', air: 'Nhảy', slide: 'Trượt',
};
const live = HITS as unknown as Zones, origin = first as Zones['all'], all = Object.keys(ZONES) as Zone[];
/** Every part: how its numbers start, its name. */
const PARTS: [string, string][] = [['head', 'Đầu'], ['neck', 'Cổ'], ['chest', 'Ngực'], ['belly', 'Bụng'], ['upperL', 'Cánh tay trái'], ['upperR', 'Cánh tay phải'], ['foreL', 'Cẳng tay trái'], ['foreR', 'Cẳng tay phải'],
  ['thighL', 'Đùi trái'], ['thighR', 'Đùi phải'], ['shinL', 'Cẳng chân trái'], ['shinR', 'Cẳng chân phải'], ['footL', 'Bàn chân trái'], ['footR', 'Bàn chân phải']];
const PLACE = [['Side', 'Sang trái ← → sang phải'], ['Up', 'Hạ xuống ← → nâng lên'], ['Out', 'Ra sau ← → ra trước']], SIZE = [['Wide', 'Rộng'], ['Tall', 'Cao'], ['Deep', 'Dày trước sau']];
/** A rod has two ends: the one nearer to the trunk, and the other. */
const ROD = [...PLACE.map(([k, t]) => [k, `Đầu trên: ${t.toLowerCase()}`]), ...PLACE.map(([k, t]) => [`${k}2`, `Đầu dưới: ${t.toLowerCase()}`]), ['R', 'Mảnh ← → dày']];
export const isRod = (id: string) => /[LR]$/.test(id);
const GROUPS = PARTS.map(([id, name]) => [name, (isRod(id) ? ROD : [...PLACE, ...(id === 'head' ? [['R', 'To, nhỏ']] : SIZE)]).map(([k, label]) => [id + k, label] as [Part, string]), id] as const);

/** agents: their names. Returns ways to point the sliders at something and to read and set the numbers from elsewhere. */
export function zoner(agents: Record<string, string>) {
  const $ = (id: string) => document.getElementById(id)!, btn = (id: string) => $(id) as HTMLButtonElement, shown: (() => void)[] = [];
  let saved = structuredClone(live), who = Object.keys(agents)[0], at: Zone = 'idle', part = PARTS[0][0];

  const of = (z: Zones, a = who, s = at): Numbers => z.own[a]?.[s] ?? z.all[s];
  const same = (a: Numbers, b: Numbers) => (Object.keys(RANGE) as Part[]).every((k) => a[k] === b[k]);
  const changed = (s: Zone = at, a = who) => !same(of(live, a, s), of(saved, a, s));
  /** Unsaved numbers live in `own` of the agent being changed. Back at the saved numbers, that copy goes away. */
  function change(set: Partial<Numbers>, a = who, s = at) {
    const next = { ...of(live, a, s), ...set }, mine = (live.own[a] ??= {});
    if (!same(next, of(saved, a, s))) mine[s] = next;
    else if (saved.own[a]?.[s]) mine[s] = { ...saved.own[a][s] };
    else delete mine[s];
    useHits(live);
  }
  // Unsaved numbers survive a reload of this tab.
  const KEEP = 'dev.hits', SAID = 'dev.hits.said';
  let said = sessionStorage.getItem(SAID) ?? undefined, opened = false;
  sessionStorage.removeItem(SAID);
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? '{}');
    for (const a in agents) for (const s of all) {
      const set = kept[a]?.[s];
      if (set) change(Object.fromEntries((Object.keys(RANGE) as Part[]).filter((k) => Number.isFinite(set[k])).map((k) => [k, set[k]])), a, s);
    }
  } catch { /* an unreadable draft is not worth keeping */ }

  /** Where the reset button of one number leads: the saved value, or from there the one the game first shipped with. */
  const back = (k: Part) => (of(live)[k] !== of(saved)[k] ? of(saved) : origin[at])[k];
  function refresh(text?: string) {
    sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(Object.keys(agents).map((a) => [a, Object.fromEntries(all.filter((s) => changed(s, a)).map((s) => [s, of(live, a, s)]))]))));
    for (const f of shown) f();
    const open = all.filter((s) => changed(s)), own = !!saved.own[who]?.[at], name = agents[who];
    for (const s of all) $('zones').querySelector(`[data-id=${s}]`)!.textContent = ZONES[s] + (open.includes(s) ? ' •' : '');
    $('zoneWhat').textContent = `${name}: vùng trúng đạn khi ${ZONES[at].toLowerCase()}`;
    $('zoneWhose').textContent = own ? 'Đang dùng số riêng' : 'Đang dùng số chung';
    btn('zoneMine').disabled = !open.length;
    btn('zoneMine').textContent = `Chỉ ${name}`;
    btn('zoneAll').disabled = !open.length && !own;
    btn('zoneCommon').disabled = !own;
    btn('zoneUndo').disabled = !changed();
    btn('zoneFirst').disabled = same(of(live), origin[at]);
    const rest = Object.keys(agents).filter((a) => a !== who && all.some((s) => changed(s, a))).map((a) => agents[a]);
    $('zoneSaved').textContent = text ?? [open.length ? `${name} chưa lưu: ${open.map((s) => ZONES[s]).join('; ')}.` : '', rest.length ? `Còn chưa lưu: ${rest.join(', ')}.` : ''].filter(Boolean).join(' ');
  }

  for (const [name, rows, id] of GROUPS) {
    const box = document.createElement('div'), tab = document.createElement('button');
    tab.setAttribute('role', 'tab');
    tab.onclick = () => { part = id; refresh(); };
    $('zoneTabs').append(tab);
    shown.push(() => {
      box.hidden = part !== id;
      tab.setAttribute('aria-selected', String(part === id));
      tab.textContent = name + (rows.some(([k]) => of(live)[k] !== of(saved)[k]) ? ' •' : '');
    });
    for (const [key, label] of rows) {
      const row = document.createElement('div'), title = document.createElement('span'), reset = document.createElement('button'), out = document.createElement('output'), i = document.createElement('input'), [min, max] = RANGE[key];
      row.className = 'tune';
      title.textContent = label;
      Object.assign(i, { type: 'range', min, max, step: 0.005 });
      i.setAttribute('aria-label', `${name}: ${label}`);
      i.oninput = () => { change({ [key]: held(key, +i.value) }); refresh(); };
      reset.textContent = '↺';
      reset.onclick = () => { change({ [key]: back(key) }); refresh(); };
      shown.push(() => {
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
    const limb = /^(upper|fore|thigh|shin|foot)([LR])/.exec(rows[0][0]);
    if (limb) {
      const [, kind, from] = limb, to = from === 'L' ? 'R' : 'L', twin = document.createElement('button');
      twin.textContent = `Chép sang ${name.replace(/trái|phải/, (s) => (s === 'trái' ? 'phải' : 'trái')).toLowerCase()}`;
      twin.className = 'twin';
      twin.onclick = () => {
        const set: Partial<Numbers> = {};
        // The other side is a mirror image.
        for (const [k] of rows) set[k.replace(kind + from, kind + to) as Part] = /Side2?$/.test(k) ? -of(live)[k] : of(live)[k];
        change(set);
        refresh();
      };
      box.append(twin);
    }
    $('zoneTune').append(box);
  }

  btn('zoneUndo').onclick = () => { change(of(saved)); refresh(); };
  btn('zoneFirst').onclick = () => { if (!changed() || confirm('Đưa tất cả về số gốc? Số chưa lưu ở đây sẽ mất.')) { change(origin[at]); refresh(); } };

  /** Stores `next`, then shows `text`. `done`: stances of the current agent that are settled by it; other unsaved numbers stay as they are. */
  async function store(next: Zones, done: Zone[], text: string) {
    // The page reloads by itself once the file has changed, maybe before the answer is here; the next page then says it.
    sessionStorage.setItem(SAID, text);
    try {
      const r = await fetch('/dev/save-hit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error(await r.text());
      const drafts = Object.keys(agents).flatMap((a) => all.filter((s) => changed(s, a) && !(a === who && done.includes(s))).map((s) => [a, s, { ...of(live, a, s) }] as const));
      saved = next;
      useHits(structuredClone(next));
      for (const [a, s, set] of drafts) change(set, a, s);
      refresh(text);
      sessionStorage.removeItem(SAID);
    } catch (e) { sessionStorage.removeItem(SAID); refresh(`Chưa lưu được: ${e instanceof Error ? e.message : e}`); }
  }
  btn('zoneMine').onclick = () => {
    const next = structuredClone(saved), done = all.filter((s) => changed(s)), mine = (next.own[who] ??= {});
    for (const s of done) if (same(of(live, who, s), next.all[s])) delete mine[s]; else mine[s] = { ...of(live, who, s) };
    store(next, done, `Đã lưu riêng cho ${agents[who]}.`);
  };
  btn('zoneAll').onclick = () => {
    const next = structuredClone(saved), done = all.filter((s) => changed(s) || (s === at && saved.own[who]?.[s]));
    for (const s of done) { next.all[s] = { ...of(live, who, s) }; delete next.own[who]?.[s]; }
    const others = Object.keys(next.own).filter((a) => done.some((s) => next.own[a][s])).map((a) => agents[a]);
    store(next, done, `Đã lưu số chung.${others.length ? ` ${others.join(', ')} vẫn dùng số riêng.` : ''}`);
  };
  btn('zoneCommon').onclick = () => {
    if (!confirm(`Bỏ số riêng của ${agents[who]} khi ${ZONES[at].toLowerCase()} và dùng số chung?`)) return;
    const next = structuredClone(saved);
    delete next.own[who]?.[at];
    store(next, [at], `${agents[who]} đã dùng lại số chung.`);
  };

  return {
    /** Points the sliders at an agent and a stance. */
    show: (a: string, s: Zone) => { if (opened && (a !== who || s !== at)) said = undefined; opened = true; [who, at] = [a, s]; refresh(said); },
    /** The part chosen, and all parts. */
    part: () => part,
    parts: PARTS.map(([id]) => id),
    choose: (id: string) => { part = id; refresh(); },
    /** One number of a part, and setting some of them; `rest` is what comes after the name of the part. */
    get: (id: string, rest: string) => of(live)[(id + rest) as Part],
    set: (id: string, to: Record<string, number>) => { change(Object.fromEntries(Object.entries(to).map(([k, v]) => [id + k, held(id + k, v)]))); refresh(); },
  };
}
