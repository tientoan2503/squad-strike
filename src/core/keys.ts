import { load, save } from './store';

/** What a key can be bound to, what the menu calls it, and the key it starts with. */
const DEFAULTS = {
  forward: ['Tiến', 'KeyW'], back: ['Lùi', 'KeyS'], left: ['Sang trái', 'KeyA'], right: ['Sang phải', 'KeyD'],
  jump: ['Nhảy', 'Space'], sprint: ['Chạy nhanh', 'ShiftLeft'], crouch: ['Ngồi, trượt', 'ControlLeft'], reload: ['Nạp đạn', 'KeyR'],
  skill1: ['Kỹ năng 1', 'KeyC'], skill2: ['Kỹ năng 2', 'KeyQ'], skill3: ['Kỹ năng 3', 'KeyE'], ult: ['Chiêu cuối', 'KeyX'],
  nade: ['Lựu đạn', 'KeyG'], primary: ['Súng chính', 'Digit1'], sidearm: ['Súng phụ', 'Digit2'], map: ['Bản đồ', 'KeyM'], board: ['Bảng điểm', 'Tab'], view: ['Đổi góc nhìn', 'KeyP'], shoulder: ['Đổi vai', 'CapsLock'], execute: ['Kết liễu', 'KeyV'],
} satisfies Record<string, [string, string]>;
export type Action = keyof typeof DEFAULTS;
export const ACTIONS = Object.keys(DEFAULTS) as Action[];
/** The actions that use the four skills of an agent, in the order of its kit. */
export const SKILLS = ['skill1', 'skill2', 'skill3', 'ult'] as const satisfies readonly Action[];
/** Second keys that work as long as nothing else is bound to them. Z: crouching with Ctrl while walking with W closes the tab on Windows. */
const SPARE: Record<string, Action> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ControlRight: 'crouch', KeyZ: 'crouch', ShiftRight: 'sprint' };
/** Keys that belong to the browser or the system, or that leave the match. */
const RESERVED = /^(Escape|F\d+|Meta.*|OS.*|ContextMenu|Enter|NumpadEnter|Mouse[02]|)$/;
const NAMES: Record<string, string> = {
  Space: 'Space', Control: 'Ctrl', Shift: 'Shift', Alt: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backspace: '⌫',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Mouse1: 'Chuột giữa', Mouse3: 'Chuột 4', Mouse4: 'Chuột 5',
};

const fresh = () => Object.fromEntries(ACTIONS.map((a) => [a, DEFAULTS[a][1]])) as Record<Action, string>;
let bound = fresh();
try {
  const kept = JSON.parse(load('ss.binds') || '{}') as Record<string, unknown>, next = fresh();
  for (const a of ACTIONS) if (typeof kept[a] === 'string' && !RESERVED.test(kept[a])) next[a] = kept[a];
  // A player who has long had something else on the key of a newer action keeps that.
  for (const [n, codes] of [['view', ['KeyP', 'KeyO', 'KeyL']], ['shoulder', ['CapsLock', 'KeyV', 'KeyB', 'KeyN']], ['execute', ['KeyV', 'KeyB', 'KeyN', 'KeyH', 'KeyT']]] as [Action, string[]][]) {
    if (typeof kept[n] !== 'string') next[n] = codes.find((c) => !ACTIONS.some((a) => a !== n && next[a] === c)) ?? next[n];
  }
  if (new Set(Object.values(next)).size === ACTIONS.length) bound = next;
} catch { /* unreadable: keep the defaults */ }

/** The action of a key code, or of a mouse button written as Mouse<n>. */
export const actionOf = (code: string): Action | undefined => ACTIONS.find((a) => bound[a] === code) ?? SPARE[code];
export const title = (a: Action) => DEFAULTS[a][0];
export const label = (a: Action) => { const c = bound[a]; return NAMES[c] ?? NAMES[c.replace(/(Left|Right)$/, '')] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num '); };
export const codes = () => Object.values(bound);

/** Gives an action another key; whatever had that key takes the old one. False when the key cannot be used. */
export function bind(a: Action, code: string) {
  if (RESERVED.test(code)) return false;
  const other = ACTIONS.find((o) => bound[o] === code);
  if (other) bound[other] = bound[a];
  bound[a] = code;
  save('ss.binds', JSON.stringify(bound));
  return true;
}
export function unbind() { bound = fresh(); save('ss.binds', ''); }
