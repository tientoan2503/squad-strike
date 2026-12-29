// Sliders for src/camera.json: where the camera behind the shoulder stands. They write to the very object the picture is drawn from, so it follows at once.
import { SEATS, type Place, type Seat } from '../src/match/shoulder';
import { VIEWS } from './camrange.js';

const ALL = Object.keys(VIEWS.sets) as Seat[], KEEP = 'dev.camera';
export const seatName = (s: Seat) => VIEWS.sets[s];

/** Fills the panel #seats. Returns the function that points it at one of the places. */
export function seater() {
  const $ = (id: string) => document.getElementById(id)!, btn = (id: string) => $(id) as HTMLButtonElement, parts = Object.keys(VIEWS.range) as (keyof Place)[];
  let at: Seat = 'hip', saved = structuredClone(SEATS);
  const changed = (s: Seat) => parts.some((k) => SEATS[s][k] !== saved[s][k]), shown: (() => void)[] = [];
  // Unsaved numbers survive a reload of this tab.
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? '{}');
    for (const s of ALL) for (const k of parts) if (Number.isFinite(kept[s]?.[k])) SEATS[s][k] = kept[s][k];
  } catch { /* an unreadable draft is not worth keeping */ }

  function refresh(text?: string) {
    const open = ALL.filter(changed);
    sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(open.map((s) => [s, SEATS[s]]))));
    for (const f of shown) f();
    for (const s of ALL) $('thirds').querySelector(`[data-id=${s}]`)!.textContent = seatName(s) + (changed(s) ? ' •' : '');
    $('seatWhat').textContent = `Góc nhìn thứ ba: ${seatName(at).toLowerCase()}`;
    btn('seatSave').disabled = !open.length;
    btn('seatUndo').disabled = !changed(at);
    $('seatSaved').textContent = text ?? (open.length ? `Chưa lưu: ${open.map(seatName).join(', ')}.` : '');
  }
  for (const key of parts) {
    const { name, min, max } = VIEWS.range[key], row = document.createElement('div'), title = document.createElement('span'), out = document.createElement('output'), reset = document.createElement('button'), i = document.createElement('input');
    const to = () => (SEATS[at][key] !== saved[at][key] ? saved : VIEWS.first)[at][key];
    row.className = 'tune';
    title.textContent = name;
    Object.assign(i, { type: 'range', min, max, step: 0.01 });
    i.setAttribute('aria-label', name);
    i.oninput = () => { SEATS[at][key] = +i.value; refresh(); };
    reset.textContent = '↺';
    reset.onclick = () => { SEATS[at][key] = to(); refresh(); };
    shown.push(() => {
      const v = SEATS[at][key], moved = v !== saved[at][key], what = `Về ${moved ? 'số đã lưu' : 'số gốc'}: ${to().toFixed(2)}`;
      i.value = String(v);
      out.value = v.toFixed(2);
      row.classList.toggle('moved', moved);
      reset.disabled = to() === v;
      reset.title = what;
      reset.setAttribute('aria-label', `${name}. ${what}`);
    });
    row.append(title, out, reset, i);
    $('seatTune').append(row);
  }
  btn('seatUndo').onclick = () => { Object.assign(SEATS[at], saved[at]); refresh(); };
  btn('seatFirst').onclick = () => { Object.assign(SEATS[at], VIEWS.first[at]); refresh(); };
  btn('seatSave').onclick = async () => {
    const next = structuredClone(SEATS);
    try {
      const r = await fetch('/dev/save-camera', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error(await r.text());
      saved = next;
      refresh('Đã lưu cho mọi nhân vật. Tải lại trang game để thấy.');
    } catch (e) { refresh(`Chưa lưu được: ${e instanceof Error ? e.message : e}`); }
  };
  return (s: Seat) => { at = s; refresh(); };
}
