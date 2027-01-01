// The form that sends test bots into matches, on the page of the gun monitor. Carried out by dev/lab.js.
import { AGENTS } from '../shared/config.js';
import { MAPS } from '../shared/maps.js';
import { GUNS } from './gunstats.js';

interface State { id?: string; name?: string; running?: boolean; done?: number; wrong?: string; stopped?: boolean }
type Named = Record<string, { name: string; sidearm?: boolean }>;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const agents = AGENTS as Named, guns = GUNS as unknown as Named, maps = MAPS as Named, KEEP = 'ss.lab';
const post = (to: string, m: unknown = {}) => fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) });

/** finished: gets the id of a run whose matches are all in. */
export function labForm(finished: (run: string) => void) {
  const form = $<HTMLFormElement>('lab'), say = $('lab-say'), bar = $<HTMLProgressElement>('lab-bar'), go = $<HTMLButtonElement>('lab-go'), halt = $<HTMLButtonElement>('lab-stop');
  const ticks = (box: string, all: Named) => Object.entries(all).map(([id, a]) => {
    const l = document.createElement('label'), i = document.createElement('input');
    Object.assign(i, { type: 'checkbox', value: id, checked: true });
    l.append(i, a.name);
    $(box).append(l);
    return i;
  });
  const who = ticks('lab-agents', agents), what = ticks('lab-guns', guns), map = $<HTMLSelectElement>('lab-map'), own = $<HTMLInputElement>('lab-own'), skills = $<HTMLInputElement>('lab-skills');
  const number = (id: string) => $<HTMLInputElement>(id), chosen = (l: HTMLInputElement[]) => l.filter((i) => i.checked).map((i) => i.value), set = (l: HTMLInputElement[], f: (id: string) => boolean) => l.forEach((i) => { i.checked = f(i.value); });
  map.append(...Object.entries(maps).filter(([id]) => id !== 'yard').map(([id, m]) => new Option(m.name, id)), new Option('Tất cả, mỗi trận một map', '*'));
  map.value = 'toscana_blocks';
  const order = () => ({ agents: chosen(who), guns: own.checked ? [] : chosen(what), maps: map.value === '*' ? Object.keys(maps).filter((id) => id !== 'yard') : [map.value], skills: skills.checked, bots: number('lab-bots').valueAsNumber, minutes: number('lab-minutes').valueAsNumber, matches: number('lab-matches').valueAsNumber });

  try {
    const m = JSON.parse(localStorage.getItem(KEEP) ?? 'null') as ReturnType<typeof order> | null;
    if (m) {
      set(who, (id) => m.agents.includes(id));
      own.checked = !m.guns.length;
      if (m.guns.length) set(what, (id) => m.guns.includes(id));
      map.value = m.maps.length > 1 ? '*' : m.maps[0];
      skills.checked = m.skills;
      for (const k of ['bots', 'minutes', 'matches'] as const) number(`lab-${k}`).value = String(m[k]);
    }
  } catch { /* starts with everything ticked */ }

  let busy = false;
  const look = () => {
    const o = order();
    for (const i of what) i.disabled = own.checked;
    const why = !o.agents.length ? 'Chọn ít nhất một nhân vật.' : !own.checked && !o.guns.length ? 'Chọn ít nhất một súng, hoặc bật "Súng riêng của từng người".' : !form.checkValidity() ? 'Số bot từ 2 đến 12, số phút từ 1 đến 30, số trận từ 1 đến 60.' : '';
    go.disabled = busy || !!why;
    halt.hidden = bar.hidden = !busy;
    if (!busy && why) say.textContent = why;
    else if (!busy && go.dataset.why) say.textContent = '';
    go.dataset.why = why;
    $('lab-count').textContent = `${o.agents.length} nhân vật, ${own.checked ? 'súng riêng' : `${o.guns.length} súng`}`;
  };
  const KINDS: Record<string, () => void> = {
    // Volt has no number that stands out.
    guns: () => { set(who, (id) => id === 'loi'); set(what, (id) => !guns[id].sidearm); own.checked = skills.checked = false; },
    agents: () => { set(who, () => true); set(what, (id) => id === 'ar'); own.checked = skills.checked = false; },
    all: () => { set(who, () => true); set(what, (id) => !guns[id].sidearm); own.checked = skills.checked = false; },
    real: () => { set(who, () => true); own.checked = skills.checked = true; },
  };
  form.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => { b.onclick = () => { KINDS[b.dataset.kind!](); look(); }; });
  form.querySelectorAll<HTMLButtonElement>('[data-none]').forEach((b) => { b.onclick = () => { const l = b.dataset.none === 'who' ? who : what, on = l.some((i) => !i.checked); set(l, () => on); if (l === what) own.checked = false; look(); }; });
  form.oninput = look;

  async function follow() {
    let s: State;
    try { s = await (await fetch('/dev/lab-state')).json() as State; } catch { say.textContent = 'Mất kết nối với bản dev. Kiểm tra npm run dev còn chạy không.'; setTimeout(follow, 2000); return; }
    const was = busy;
    busy = !!s.running;
    look();
    if (busy) { bar.value = s.done ?? 0; say.textContent = `Đang chạy: ${s.name}. Xong ${Math.round(100 * (s.done ?? 0))}%.`; setTimeout(follow, 500); return; }
    if (!was) return;
    say.textContent = s.wrong || (s.stopped ? 'Đã dừng. Các trận đã đánh xong vẫn được tính.' : 'Xong. Kết quả ở ngay bên dưới.');
    finished(s.id!);
  }
  go.onclick = async () => {
    const o = order();
    try { localStorage.setItem(KEEP, JSON.stringify(o)); } catch { /* not kept, then */ }
    go.disabled = true;
    const r = await post('/dev/lab-start', o).catch(() => null);
    if (r?.ok) { busy = true; void follow(); } else { say.textContent = r ? await r.text() : 'Mất kết nối với bản dev.'; go.disabled = false; }
  };
  halt.onclick = () => void post('/dev/lab-stop');
  look();
  void follow();
}
