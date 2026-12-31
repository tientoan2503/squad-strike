// The button in the header that tells who is on show, and the panel of portraits it opens.
import type { Entry } from './roster';

const make = <K extends 'button' | 'div' | 'h2' | 'img' | 'input' | 'p' | 'section' | 'span'>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
/** Without marks and capitals, so that "meo" finds "Mèo". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** A portrait, or the first letter for somebody who has none yet. */
function portrait(e: Entry) {
  const box = make('span', { className: 'face' }), img = make('img', { alt: '', src: e.face });
  img.onerror = () => box.replaceChildren(e.name[0]);
  box.append(img);
  return box;
}

/** Fills `box`. Calls `choose` for a click; the page answers with `show` once it has taken them. */
export function picker(box: HTMLElement, list: Entry[], choose: (id: string) => void) {
  const now = make('button', { type: 'button', className: 'who' }), find = make('input', { type: 'text', placeholder: 'Tìm theo tên', ariaLabel: 'Tìm nhân vật' }), none = make('p', { className: 'quiet', textContent: 'Không có ai tên như vậy.', hidden: true });
  const panel = make('div', { id: 'cast', popover: 'auto' }), cards = new Map<string, HTMLButtonElement>();
  let on = '';
  const pick = (id: string) => { panel.hidePopover(); if (id !== on) choose(id); };
  const groups = [...new Set(list.map((e) => e.group))].map((name) => {
    const row = make('div', { className: 'cards' });
    for (const e of list) if (e.group === name) {
      const b = make('button', { type: 'button', onclick: () => pick(e.id) }, portrait(e), make('span', { textContent: e.name }));
      b.dataset.id = e.id;
      cards.set(e.id, b);
      row.append(b);
    }
    return make('section', {}, make('h2', { textContent: name }), row);
  });
  const all = make('div', { className: 'groups' }, ...groups);
  panel.append(find, none, all);
  const step = (by: number) => { const i = list.findIndex((e) => e.id === on); choose(list[(i + by + list.length) % list.length].id); };
  now.popoverTargetElement = panel;
  now.setAttribute('aria-haspopup', 'dialog');
  box.replaceChildren(make('button', { type: 'button', textContent: '‹', title: 'Người trước', ariaLabel: 'Người trước', onclick: () => step(-1) }), now, make('button', { type: 'button', textContent: '›', title: 'Người sau', ariaLabel: 'Người sau', onclick: () => step(1) }), panel);

  const open = () => [...cards.values()].filter((b) => b.offsetParent);
  function sift() {
    const words = plain(find.value).split(/\s+/).filter(Boolean);
    for (const e of list) { const text = plain(`${e.name} ${e.id} ${e.group} ${e.tags ?? ''}`); cards.get(e.id)!.hidden = !words.every((w) => text.includes(w)); }
    for (const g of groups) g.hidden = !g.querySelector('.cards > :not([hidden])');
    none.hidden = groups.some((g) => !g.hidden);
  }
  find.oninput = sift;
  panel.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    find.value = '';
    sift();
    const at = now.getBoundingClientRect();
    panel.style.top = `${at.bottom + 6}px`;
    panel.style.left = `${Math.max(8, Math.min(at.left, innerWidth - 672))}px`;
  });
  panel.addEventListener('toggle', (e) => { if ((e as ToggleEvent).newState === 'open') find.focus(); });
  panel.addEventListener('keydown', (e) => {
    // The page has keys of its own.
    e.stopPropagation();
    const all = open(), i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && i < 0) { e.preventDefault(); all[0]?.click(); return; }
    if (i < 0 && e.key !== 'ArrowDown') return;
    let to: HTMLElement | undefined;
    if (i < 0) to = all[0]; else if (e.key === 'ArrowRight') to = all[i + 1]; else if (e.key === 'ArrowLeft') to = all[i - 1]; else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      // The nearest one in the next row up or down.
      const way = e.key === 'ArrowDown' ? 1 : -1, a = all[i].getBoundingClientRect(), far = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return (r.top - a.top) * way * 100 + Math.abs(r.left - a.left); };
      to = all.filter((b) => (b.getBoundingClientRect().top - a.top) * way > 4).sort((b, c) => far(b) - far(c))[0] ?? (way < 0 ? find : undefined);
    } else return;
    e.preventDefault();
    to?.focus();
  });
  return {
    show(id: string) {
      const e = list.find((x) => x.id === id);
      if (!e) return;
      on = id;
      now.replaceChildren(portrait(e), make('span', { textContent: e.name }), make('span', { className: 'quiet', textContent: '▾', ariaHidden: 'true' }));
      for (const [k, b] of cards) b.setAttribute('aria-pressed', String(k === id));
    },
  };
}
