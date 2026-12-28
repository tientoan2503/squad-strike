import { sound } from '../audio';
import { el } from '../core/dom';
import { ACTIONS, bind, label, title, unbind, type Action } from '../core/keys';

/** The key of an action, kept up to date wherever it is shown. */
export const cap = (a: Action, tag: 'kbd' | 'b' = 'kbd') => el(tag, { 'data-key': a }, label(a));
const refresh = () => document.querySelectorAll<HTMLElement>('[data-key]').forEach((n) => { n.textContent = label(n.dataset.key as Action); });

const FIXED: [string, string][] = [
  ['Chuột trái', 'Bắn, dùng thứ đang cầm'], ['Chuột phải', 'Giữ để ngắm; cất thứ đang cầm'], ['Phím kỹ năng', 'Cầm ra, bấm lại để cất'], ['Cuộn chuột', 'Đổi súng'],
];
const ASK = 'Bấm vào một phím để đổi. Dùng được cả nút bên của chuột.';

/** Every action with its key; a click on a key waits for the new one. */
export function controls() {
  const hint = el('p', { class: 'hint', role: 'status' }, ASK);
  let stop: (() => void) | null = null;
  const listen = (a: Action, b: HTMLElement) => {
    stop?.();
    const take = (e: Event, code: string) => {
      e.preventDefault();
      e.stopPropagation();
      if (code !== 'Escape' && !bind(a, code)) { hint.textContent = 'Phím này trình duyệt đang dùng, hãy chọn phím khác.'; sound.deny(); return; }
      stop?.();
      sound.ui();
    };
    const key = (e: KeyboardEvent) => take(e, e.code), press = (e: MouseEvent) => { if (e.button === 0) stop?.(); else if (e.button !== 2) take(e, `Mouse${e.button}`); };
    stop = () => { removeEventListener('keydown', key, true); removeEventListener('mousedown', press, true); b.classList.remove('wait'); hint.textContent = ASK; stop = null; refresh(); };
    b.classList.add('wait');
    b.textContent = '…';
    hint.textContent = `Bấm phím mới cho "${title(a)}". Esc để giữ phím cũ.`;
    addEventListener('keydown', key, true);
    addEventListener('mousedown', press, true);
  };
  return el('section', { class: 'controls' },
    el('header', {}, el('h3', {}, 'Phím'), el('button', { type: 'button', onclick: () => { stop?.(); unbind(); refresh(); sound.ui(); } }, 'Về mặc định')),
    el('div', { class: 'binds' }, ...ACTIONS.map((a) => {
      const b: HTMLElement = el('button', { type: 'button', 'data-key': a, 'aria-label': `Đổi phím ${title(a)}`, onclick: () => listen(a, b) }, label(a));
      return el('div', {}, el('span', {}, title(a)), b);
    })),
    hint,
    el('dl', { class: 'keys' }, ...FIXED.flatMap(([k, d]) => [el('dt', {}, k), el('dd', {}, d)])));
}
