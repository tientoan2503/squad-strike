import { sound } from '../audio';
import { el } from '../core/dom';
import { load, save } from '../core/store';

const SHAPES = { plus: 'Dấu cộng', dot: 'Chấm', both: 'Cộng và chấm', tee: 'Chữ T', ring: 'Vòng tròn', target: 'Vòng và chấm' };
const COLOURS = { white: ['#ffffff', 'Trắng'], green: ['#4dff6a', 'Xanh lá'], cyan: ['#3ff0ff', 'Xanh ngọc'], yellow: ['#ffee3d', 'Vàng'], pink: ['#ff6df0', 'Hồng'] };
/** Pixels. Every thickness is even, so that the lines stay sharp around the middle of the screen. */
const SIZES = { small: { name: 'Nhỏ', len: 5, thick: 2, hole: 2, dot: 4, ring: 14 }, mid: { name: 'Vừa', len: 7, thick: 2, hole: 3, dot: 4, ring: 20 }, large: { name: 'Lớn', len: 12, thick: 4, hole: 5, dot: 8, ring: 30 } };

interface Look { shape: keyof typeof SHAPES; colour: keyof typeof COLOURS; size: keyof typeof SIZES; spread: boolean }
const DEFAULT: Look = { shape: 'plus', colour: 'white', size: 'mid', spread: true };
const look: Look = remembered();

function remembered(): Look {
  try {
    const was = JSON.parse(load('ss.cross') || '{}');
    return {
      shape: was.shape in SHAPES ? was.shape : DEFAULT.shape, colour: was.colour in COLOURS ? was.colour : DEFAULT.colour,
      size: was.size in SIZES ? was.size : DEFAULT.size, spread: was.spread !== false,
    };
  } catch { return { ...DEFAULT }; }
}

function dress(n: HTMLElement, l: Look) {
  const s = SIZES[l.size];
  n.dataset.shape = l.shape;
  n.dataset.spread = String(l.spread);
  for (const [k, v] of Object.entries({ '--paint': COLOURS[l.colour][0], '--len': `${s.len}px`, '--thick': `${s.thick}px`, '--hole': `${s.hole}px`, '--dot': `${s.dot}px`, '--ring': `${s.ring}px` })) n.style.setProperty(k, v);
  return n;
}
/** Four lines that stand still, four that show how far a shot may stray, a ring and a dot. */
const draw = (l: Look) => dress(el('div', { class: 'cross' }, ...Array.from({ length: 8 }, () => el('i')), el('u'), el('b')), l);

/** The crosshair in the middle of the screen, which follows every change made in the menu. */
export function crosshair() { const n = draw(look); n.dataset.live = ''; return n; }

function set(change: Partial<Look>) {
  Object.assign(look, change);
  save('ss.cross', JSON.stringify(look));
  document.querySelectorAll<HTMLElement>('.cross[data-live]').forEach((n) => dress(n, look));
  sound.ui();
}

/** The part of the menu where the crosshair is chosen. */
export function crosshairPicker() {
  const box = el('section', { class: 'sights' });
  const row = <K extends keyof Look>(key: K, name: string, all: Look[K][], face: (v: Look[K]) => HTMLElement | string, title: (v: Look[K]) => string) =>
    el('div', { class: key, role: 'radiogroup', 'aria-label': name }, ...all.map((v) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(look[key] === v), 'aria-label': title(v), title: title(v), onclick: () => { set({ [key]: v } as Partial<Look>); render(); } }, face(v))));
  const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
  const render = () => {
    const spread = el('input', { type: 'checkbox' });
    spread.checked = look.spread;
    spread.addEventListener('change', () => set({ spread: spread.checked }));
    box.replaceChildren(
      el('header', {}, el('h3', {}, 'Tâm ngắm'), el('label', { class: 'check' }, spread, 'Vạch báo đạn lệch')),
      row('shape', 'Kiểu tâm', keys(SHAPES), (v) => draw({ ...look, shape: v }), (v) => SHAPES[v]),
      el('div', { class: 'line' },
        row('colour', 'Màu tâm', keys(COLOURS), (v) => el('i', { style: `background:${COLOURS[v][0]}` }), (v) => COLOURS[v][1]),
        row('size', 'Cỡ tâm', keys(SIZES), (v) => SIZES[v].name, (v) => SIZES[v].name)));
  };
  render();
  return box;
}
