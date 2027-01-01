// Sliders for src/pose.json: pick an agent and a stance or movement, change its parts. They write to the very object the game reads, so the figure follows at once.
import { POSES as data } from '../src/characters/soldier';
import type { Stances } from '../src/characters/soldier';
import { SHOT, fit, fitTrials } from './fit';
import first from './pose-first.json';

type Stance = keyof Stances;
/** Movements have a few numbers more than stances: how they step, or where the feet go off the ground. */
type Part = keyof Stances['idle'] | keyof Stances['run'] | keyof Stances['air'] | keyof Stances['fpSprint'] | keyof Stances['fpQ'] | keyof Stances['restBack'] | keyof Stances['fpBody'] | keyof Stances['change'] | keyof Stances['vaultHigh'] | keyof Stances['fpVaultHigh'];
type Numbers = Record<Part, number>;
/** all: for everyone. own: the stances an agent does its own way, which win over `all`. */
interface Poses { all: Record<Stance, Numbers>; own: Record<string, Partial<Record<Stance, Numbers>>> }
const live = data as unknown as Poses, origin = first as unknown as Poses['all'];
const GROUPS: [string, [Part, string, number, number][]][] = [
  ['Chân', [['feet', 'Dang rộng', 0.03, 0.4], ['stagger', 'Chân trước, chân sau', -0.3, 0.5], ['dip', 'Hạ thấp người, gập gối', -0.02, 0.65], ['hipBack', 'Đẩy hông ra sau', -0.15, 0.35]]],
  ['Bước chân', [['stride', 'Sải chân dài', 0, 2], ['lift', 'Nhấc chân cao', 0, 3], ['bob', 'Người nhún lên xuống', 0, 4], ['sway', 'Lắc hông', 0, 4], ['turn', 'Xoay hông theo hướng đi', 0, 1.5], ['gait', 'Đi nhanh ← → chạy thật', 0, 1]]],
  ['Bàn chân', [['footOut', 'Đưa ra trước', -0.5, 0.9], ['footUp', 'Nhấc lên', -0.15, 0.5], ['split', 'Chân trái cao hơn', -0.3, 0.3], ['toe', 'Chúc mũi chân xuống', -1.3, 1.3]]],
  ['Thân', [['lean', 'Ngả trước', -0.4, 1], ['twist', 'Xoay vai', -0.6, 1.3]]],
  ['Súng', [['gunSide', 'Sang phải', -0.15, 0.3], ['gunDrop', 'Hạ xuống', -0.1, 0.4], ['gunOut', 'Đẩy ra trước', 0.05, 0.5], ['gunPitch', 'Dựng nòng ← → chúc nòng', -1.55, 1.3], ['gunTurn', 'Quay nòng sang trái', -0.5, 1.5], ['gunRoll', 'Lật nghiêng súng', -0.8, 0.8]]],
  ['Một tay, hai tay', [['oneHand', 'Cầm hai tay ← → một tay', 0, 1], ['armSwing', 'Tay trái vung mạnh', 0, 1.5], ['armBend', 'Tay trái gập khuỷu', 1, 2], ['armUp', 'Tay trái đưa lên cao', -0.15, 0.15], ['armOut', 'Tay trái xoè ra ngoài', -0.1, 0.5]]],
  ['Khuỷu tay', [['elbowRight', 'Khuỷu phải xoè ra', -1.5, 3], ['elbowLeft', 'Khuỷu trái xoè ra', -1.5, 3]]],
  ['Súng chính ở hông', [['hangSide', 'Ra ngoài thêm', -0.3, 0.3], ['hangUp', 'Nâng lên thêm', -0.4, 0.4], ['hangOut', 'Ra trước thêm', -0.5, 0.5], ['hangTip', 'Nòng ra trước ← → ra sau', -1.6, 1.6], ['hangLean', 'Nòng xoè ra ngoài', -0.8, 0.8], ['hangTurn', 'Xoay quanh nòng', -3, 3]]],
  ['Đầu', [['headTilt', 'Nghiêng sang phải', -0.6, 0.6], ['headNod', 'Cúi xuống', -0.5, 0.7], ['headTurn', 'Quay mặt sang phải', -0.7, 0.7], ['headSide', 'Đưa sang phải', -0.08, 0.08], ['headDrop', 'Rụt cổ', -0.03, 0.06], ['headOut', 'Vươn ra trước', -0.05, 0.08]]],
  ['Chỗ để súng', [['holdSide', 'Sang phải', -0.4, 0.6], ['holdUp', 'Nâng lên', -0.7, 0.4], ['holdOut', 'Ra trước', -0.5, 0.6], ['holdPitch', 'Dựng nòng ← → chúc nòng', -3, 3], ['holdTilt', 'Nghiêng cả súng', -1.6, 1.6], ['holdRoll', 'Xoay quanh nòng', -3, 3]]],
  ['Tay phải', [['rightSide', 'Ra ngoài', -0.4, 0.5], ['rightUp', 'Nâng lên', -0.6, 0.4], ['rightOut', 'Ra trước', -0.4, 0.5], ['rightPitch', 'Hất bàn tay lên', -1.5, 3], ['rightTurn', 'Xoay cổ tay', -3, 3], ['rightRoll', 'Xoè ra ngoài', -1.5, 1.5]]],
  ['Tay trái', [['leftSide', 'Ra ngoài', -0.4, 0.5], ['leftUp', 'Nâng lên', -0.6, 0.4], ['leftOut', 'Ra trước', -0.4, 0.5], ['leftPitch', 'Hất bàn tay lên', -1.5, 3], ['leftTurn', 'Xoay cổ tay', -3, 3], ['leftRoll', 'Xoè ra ngoài', -1.5, 1.5]]],
  ['Người', [['overTime', 'Nhanh ← → chậm', 0.8, 2], ['overHips', 'Hông cao hơn mặt vật', 0.3, 0.9], ['overLean', 'Ngả trước', 0, 1.3], ['overTip', 'Nghiêng về tay chống', -0.3, 0.9], ['overTwist', 'Xoay vai', -0.6, 1]]],
  ['Tay chống', [['overHand', 'Giữ súng ← → chống tay', 0, 1], ['overPalmIn', 'Chống sâu vào', 0, 0.5], ['overPalmSide', 'Chống ra ngoài', 0, 0.5]]],
  ['Chân qua trước', [['overLeadUp', 'Nhấc cao', -0.7, 0], ['overLeadOut', 'Đưa ra ngoài', -0.1, 0.6], ['overLeadFront', 'Vươn ra trước', -0.2, 0.8]]],
  ['Chân qua sau', [['overTrailUp', 'Nhấc cao', -0.7, 0], ['overTrailOut', 'Đưa ra ngoài', -0.1, 0.6], ['overTrailFront', 'Ra sau ← → ra trước', -0.7, 0.4]]],
  ['Súng khi vượt', [['overGunPitch', 'Dựng nòng ← → chúc nòng', -1.55, 1], ['overGunSide', 'Sang phải', -0.15, 0.4], ['overGunDrop', 'Hạ xuống', -0.2, 0.4], ['overGunOut', 'Đẩy ra trước', 0.05, 0.5], ['overGunTurn', 'Quay nòng ra ngoài ← → vào trong', -1.5, 1.5], ['overGunRoll', 'Lật nghiêng súng', -0.8, 0.8]]],
  ['Mắt', [['overEye', 'Mắt cao hơn mặt vật', 0.5, 1.6], ['overNod', 'Cúi xuống', -0.2, 0.6], ['overHeadTip', 'Nghiêng đầu', -0.3, 0.4]]],
  ['Tay chống', [['overGripIn', 'Bám sâu vào mặt vật', 0, 0.4], ['overGripSide', 'Bám lệch ra ngoài', 0, 0.45], ['overGripUntil', 'Buông tay sớm ← → muộn', 0.5, 0.85]]],
  ['Súng nhường chỗ', [['overViewDrop', 'Hạ xuống', -0.15, 0.3], ['overViewSide', 'Sang phải', -0.15, 0.25], ['overViewBack', 'Kéo về', -0.15, 0.25], ['overViewPitch', 'Hất nòng lên', -0.6, 1.2], ['overViewTurn', 'Quay nòng ra ngoài', -0.6, 1.2], ['overViewRoll', 'Nghiêng sang phải', -0.6, 1]]],
  ['Thời gian', [['changeTime', 'Cả động tác, giây', 0.2, 1.5]]],
  ['Súng treo ở hông', [['hungSide', 'Ra ngoài', 0.05, 0.45], ['hungUp', 'Nâng lên', -0.4, 0.4], ['hungOut', 'Ra trước', -0.4, 0.4], ['hungTip', 'Nòng ra trước ← → ra sau', -1.2, 1.6], ['hungLean', 'Nòng xoè ra ngoài', -0.6, 0.8], ['hungTurn', 'Xoay quanh nòng', -3, 3]]],
  ['Tay kia né súng', [['asideOut', 'Vòng ra ngoài', 0, 0.6], ['asideUp', 'Nâng tay lên', -0.1, 0.6], ['asideFront', 'Đưa ra trước', 0, 0.5], ['asideElbow', 'Nâng khuỷu', -1, 1.5]]],
  ['Chỗ rút súng lục', [['drawSide', 'Ra ngoài', 0, 0.45], ['drawUp', 'Nâng lên', -0.3, 0.4], ['drawOut', 'Ra trước', -0.3, 0.4], ['drawTip', 'Nòng ra sau ← → ra trước', -0.8, 1.5]]],
  ['Bụng và chân', [['bodyOut', 'Đẩy người ra trước', -0.5, 0.6], ['bodyUp', 'Nâng lên', -0.4, 0.4], ['bodyLean', 'Ngả người ra sau', -0.5, 1]]],
  ['Vị trí súng', [['viewSide', 'Sang phải', -0.1, 0.4], ['viewDrop', 'Hạ xuống', -0.2, 0.6], ['viewOut', 'Đẩy ra xa', 0.1, 0.8], ['viewPitch', 'Dựng nòng ← → chúc nòng', -1.55, 0.9], ['viewTurn', 'Quay nòng sang trái', -0.8, 1.2], ['viewRoll', 'Nghiêng sang trái', -1, 1], ['viewBob', 'Nhún khi đi', 0, 4]]],
  ['Cánh tay', [['viewElbowRight', 'Khuỷu phải xoè ra', -1, 3], ['viewElbowLeft', 'Khuỷu trái xoè ra', -1, 3], ['viewShoulder', 'Vai hạ thấp', 0.1, 0.7]]],
  ['Tay tung', [['castSide', 'Sang phải', -0.5, 0.4], ['castUp', 'Đưa lên cao', -0.4, 0.3], ['castOut', 'Vươn ra xa', 0.2, 0.9], ['castReach', 'Rời khỏi súng', 0, 1], ['castTime', 'Thời gian cả động tác, giây', 0.15, 1.5]]],
  ['Bàn tay', [['castPitch', 'Ngửa bàn tay lên', -1.5, 1.5], ['castTurn', 'Quay sang trái', -1.5, 1.5], ['castRoll', 'Lật nghiêng', -1.5, 1.5], ['castElbow', 'Khuỷu xoè ra', -1, 3]]],
  ['Súng khi tung', [['castGunDrop', 'Hạ xuống', -0.2, 0.5], ['castGunPitch', 'Dựng nòng ← → chúc nòng', -1.55, 0.9], ['castGunTurn', 'Quay nòng sang trái', -1.2, 1.2], ['castGunRoll', 'Nghiêng sang trái', -1.2, 1.2]]],
];

/** agents: their names. all: every stance and movement. title: what one of them is called for an agent. Returns the function that points the sliders at an agent and a stance. */
export function tuner(agents: Record<string, string>, all: Stance[], title: (s: Stance, a: string) => string) {
  const $ = (id: string) => document.getElementById(id)!, btn = (id: string) => $(id) as HTMLButtonElement;
  const partsOf = (s: Stance) => Object.keys(live.all[s]) as Part[], shown: (() => void)[] = [];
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
    const open = all.filter((s) => changed(s)), own = !!saved.own[who]?.[at], name = agents[who], stance = title(at, who);
    for (const s of all) document.querySelector<HTMLElement>(`#pick [data-id=${s}]`)!.textContent = title(s, who) + (open.includes(s) ? ' •' : '');
    for (const a in agents) $('agents').querySelector(`[data-id=${a}]`)!.classList.toggle('unsaved', all.some((s) => changed(s, a)));
    $('what').textContent = `${name}: ${stance}`;
    $('whose').textContent = own ? 'Đang dùng số riêng' : 'Đang dùng số chung';
    btn('mine').disabled = !open.length;
    btn('mine').textContent = `Chỉ ${name}`;
    btn('everyone').disabled = !open.length && !own;
    btn('common').disabled = !own;
    btn('undo').disabled = !changed();
    btn('undo').textContent = `Bỏ mọi thay đổi của ${stance}`;
    btn('first').textContent = `Đưa cả ${stance} về số gốc`;
    $('saved').textContent = text ?? (open.length ? `${name} chưa lưu: ${open.map((s) => title(s, who)).join(', ')}.` : '');
  }

  /* One part of the body at a time. The chosen one stays when moving on to another stance that has it. */
  let part = '';
  const has = (rows: (typeof GROUPS)[number][1]) => rows.some(([k]) => k in live.all[at]);
  shown.push(() => { if (!GROUPS.some(([n, rows]) => n === part && has(rows))) part = GROUPS.find(([, rows]) => has(rows))![0]; });
  for (const [name, rows] of GROUPS) {
    const box = document.createElement('div'), tab = document.createElement('button');
    tab.setAttribute('role', 'tab');
    tab.onclick = () => { part = name; refresh(); };
    $('tabs').append(tab);
    shown.push(() => {
      tab.hidden = !has(rows);
      box.hidden = part !== name;
      tab.setAttribute('aria-selected', String(part === name));
      tab.textContent = name + (rows.some(([k]) => of(live)[k] !== of(saved)[k]) ? ' •' : '');
    });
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
        // With both hands on the gun there is no free arm to pose, and the other way round.
        const one = of(live).oneHand ?? 0;
        row.hidden = !(key in live.all[at]) || (key.startsWith('arm') && !one) || (key === 'elbowLeft' && one === 1);
        if (row.hidden) return;
        // Walking straight there is nothing to turn.
        if (key === 'turn') title.textContent = at === 'side' ? label : 'Xoay hông (chỉ thấy khi đi chéo)';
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
  const copy = $('copy') as HTMLSelectElement;
  copy.onchange = () => { const [a, s] = copy.value.split(' '); if (a) change(fitting(of(live, a, s as Stance))); refresh(); copy.value = ''; };

  const sure = (what: string) => !changed() || confirm(`${what}? Số chưa lưu của ${agents[who]} ở ${title(at, who)} sẽ mất.`);
  btn('undo').onclick = () => { if (sure('Bỏ mọi thay đổi')) { change(of(saved)); refresh(); } };
  btn('first').onclick = () => { if (sure('Đưa tất cả về số gốc')) { change(origin[at]); refresh(); } };

  /** Measures the hit zones on figures in the poses of `p`, without drafts of anything else. */
  async function measured(p: Poses, ...how: [string[]?, string[]?, boolean?]) {
    const drafts = structuredClone(live), use = (q: Poses) => { Object.assign(live.all, structuredClone(q.all)); for (const a in agents) live.own[a] = structuredClone(q.own[a] ?? {}); };
    use(p);
    try { await fit(p, ...how); } finally { use(drafts); }
  }

  /** Stores `next`, then shows `text`. `done`: stances of the current agent that are settled by it; other unsaved numbers stay as they are. */
  async function store(next: Poses, done: Stance[], text: string) {
    // Zones that bullets hit follow the poses only when somebody says so.
    const moved = done.filter((s) => SHOT.includes(s)), whose = Object.keys(agents).filter((a) => moved.some((s) => !same(of(saved, a, s), of(next, a, s))));
    let zones: string | null = null;
    if (whose.length) {
      const ask = $('askFit') as HTMLDialogElement;
      $('askFitWhat').textContent = `Bạn vừa sửa ${moved.map((s) => title(s, who)).join(', ')} của ${whose.length > 3 ? `${whose.length} nhân vật` : whose.map((a) => agents[a]).join(', ')}. Cập nhật thì chỗ trúng đạn được đo lại theo dáng mới; số kéo tay của các động tác này sẽ bị thay.`;
      ask.returnValue = 'stop';
      ask.showModal();
      await new Promise((end) => { ask.addEventListener('close', end, { once: true }); });
      zones = ask.returnValue;
      if (zones === 'stop' || !zones) { refresh('Chưa lưu.'); return; }
    }
    try {
      if (zones) {
        await measured(next, whose, moved, zones === 'no');
      }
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
    if (!confirm(`Bỏ số riêng của ${agents[who]} ở ${title(at, who)} và dùng số chung?`)) return;
    const next = structuredClone(saved);
    delete next.own[who]?.[at];
    store(next, [at], `${agents[who]} đã dùng lại số chung.`);
  };

  const show = (a: string, s: Stance) => {
    [who, at] = [a, s];
    copy.replaceChildren(new Option('Chép số từ chỗ khác…', ''),
      ...all.filter((o) => o !== s && partsOf(o).some((k) => k in live.all[s])).map((o) => new Option(title(o, a), `${a} ${o}`)),
      ...Object.keys(agents).filter((o) => o !== a && live.own[o]?.[s]).map((o) => new Option(`${title(s, o)} của ${agents[o]}`, `${o} ${s}`)));
    refresh();
  };
  /** remeasure: all hit zones, from the poses that are stored. */
  return Object.assign(show, { remeasure: async () => { await fitTrials(saved); await measured(saved); } });
}
