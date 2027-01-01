// The panel of the test map, the same for everybody who can be chosen there: who, which gun, switches, and things to do once.
// Used by dev/debug.ts (all who are played in the real game) and dev/robot.ts (Meowchanic, whose page runs without the server).
import { AGENTS, WEAPONS } from '../src/core/defs';
import { load, save } from '../src/core/store';
import { ROSTER } from './roster';

export type Act = 'front' | 'backs' | 'seized' | 'heal' | 'ult' | 'kill' | 'more' | 'less';
export interface Hands {
  who: string; pick: (id: string) => void;
  /** Which gun the list shows, and what happens when another is chosen. Without `arm` there is only the one named. */
  arm?: (id: string) => void; gun?: string;
  act: (what: Act) => void; set: (on: Record<string, boolean>) => void;
  /** What cannot be done here, and why. */
  without?: Record<string, string>;
}
const CSS = `
#dbg { position: fixed; right: 12px; top: 84px; width: 218px; box-sizing: content-box; z-index: 50; padding: 10px 12px; background: rgba(24,36,43,.92); color: #eef0ea; font: 13px/1.4 system-ui, sans-serif; border-radius: 4px; pointer-events: auto; max-height: calc(100vh - 275px); overflow-y: auto; scrollbar-width: thin; scrollbar-color: #5b707a transparent; }
#dbg.shut > :not(header) { display: none; }
#dbg header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
#dbg > label { display: flex; gap: 7px; align-items: center; padding: 1px 0; white-space: nowrap; }
#dbg > label[data-off] { opacity: .5; }
#dbg > label > input { flex: none; width: 14px; height: 14px; margin: 0; }
#dbg button, #dbg select { font: inherit; color: inherit; background: #2b3b44; border: 1px solid #43565f; border-radius: 3px; padding: 3px 7px; cursor: pointer; }
#dbg button:disabled, #dbg select:disabled { opacity: .5; cursor: default; }
#dbg > label.pick { display: grid; grid-template-columns: 64px 1fr; margin-top: 5px; }
#dbg select { width: 100%; min-width: 0; }
#dbg .acts { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0; }
#dbg pre { margin: 6px 0; font: 12px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; }
#dbg a { color: #3ec1ff; }`;
const SWITCHES: [string, string][] = [['god', 'Bất tử'], ['ammo', 'Đạn vô hạn'], ['cd', 'Kỹ năng không hồi'], ['freeze', 'Bot đứng yên'], ['endless', 'Trận không kết thúc'], ['hit', 'Hiện vùng trúng đạn'], ['solid', 'Hiện khối va chạm']];
const ACTS: [Act, string, string?][] = [['front', 'Kéo địch tới (F3)', 'F3'], ['backs', 'Địch quay lưng (F6)', 'F6'], ['seized', 'Bị bot kết liễu'], ['heal', 'Hồi máu (F4)', 'F4'], ['ult', 'Đầy chiêu cuối'], ['kill', 'Hạ hết địch'], ['more', 'Thêm bot'], ['less', 'Bớt bot']];
/** Guns that somebody can be given: all but those an ultimate brings. */
const GUNS = Object.entries(WEAPONS).filter(([id]) => id !== 'beam' && id !== 'blade');

export class Panel {
  readonly el = document.createElement('section');
  readonly on: Record<string, boolean> = {};
  private text = document.createElement('pre'); private who: HTMLSelectElement; private guns: HTMLSelectElement;

  /** still: with everybody else standing still and no end to the match, whatever was chosen last time. */
  constructor(private h: Hands, still: boolean) {
    const { on, el } = this, style = document.createElement('style'), head = document.createElement('header'), shut = document.createElement('button'), acts = document.createElement('div'), back = document.createElement('a'), stats = document.createElement('a');
    for (const k of load('ss.debug').split(',')) if (k) on[k] = true;
    if (still) on.freeze = on.endless = true;
    style.textContent = CSS;
    el.id = 'dbg';
    shut.type = 'button';
    shut.textContent = 'F2';
    shut.onclick = () => { el.classList.toggle('shut'); shut.blur(); };
    head.append('Map test', shut);
    el.append(head);

    this.who = this.select('Nhân vật', (id) => h.pick(id));
    for (const group of new Set(ROSTER.map((e) => e.group))) {
      const g = document.createElement('optgroup');
      g.label = group;
      for (const e of ROSTER) if (e.group === group) g.append(new Option(e.name, e.id));
      this.who.append(g);
    }
    this.guns = this.select('Súng', (id) => h.arm?.(id));
    this.guns.add(new Option(h.arm ? 'Của nhân vật' : h.gun!, ''));
    if (h.arm) for (const [id, w] of GUNS) this.guns.add(new Option(w.name, id)); else this.guns.disabled = true;
    this.now(h.who);

    el.append(this.text);
    for (const [id, name] of SWITCHES) {
      const l = document.createElement('label'), i = document.createElement('input'), why = h.without?.[id];
      Object.assign(i, { type: 'checkbox', checked: !!on[id] || !!why, disabled: !!why, onchange: () => { on[id] = i.checked; save('ss.debug', Object.keys(on).filter((k) => on[k]).join()); h.set(on); i.blur(); } });
      if (why) { l.title = why; l.dataset.off = ''; }
      l.append(i, name);
      el.append(l);
    }
    acts.className = 'acts';
    for (const [id, name] of ACTS) {
      const b = document.createElement('button'), why = h.without?.[id];
      Object.assign(b, { type: 'button', textContent: name, disabled: !!why, title: why ?? '', onclick: () => { h.act(id); b.blur(); } });
      acts.append(b);
    }
    Object.assign(back, { href: '/dev/', textContent: 'Về trang công cụ' });
    Object.assign(stats, { href: '/dev/monitor.html', target: '_blank', textContent: 'Monitor súng' });
    el.append(acts, back, ' · ', stats);
    document.head.append(style);
    document.body.append(el);
    addEventListener('keydown', (e) => {
      const act = ACTS.find((a) => a[2] === e.code)?.[0];
      if ((!act && e.code !== 'F2') || e.altKey || e.ctrlKey || el.hidden) return;
      e.preventDefault();
      if (!e.repeat) { if (act) h.act(act); else shut.click(); }
    });
  }
  private select(name: string, f: (id: string) => void) {
    const l = document.createElement('label'), s = document.createElement('select');
    l.className = 'pick';
    s.onchange = () => { f(s.value); s.blur(); };
    l.append(name, s);
    this.el.append(l);
    return s;
  }
  /** Who is played now; somebody else holds their own gun again. */
  now(id: string) { if (this.who.value !== id && (Object.hasOwn(AGENTS, id) || id === 'robot')) this.who.value = id; }
  own() { this.guns.value = ''; }
  /** Carries out the switches as they are now. */
  apply() { this.h.set(this.on); }
  say(text: string) { this.text.textContent = text; }
}

/** Where somebody stood and looked when another one was chosen on the other page, so that the next one goes on from there. */
export interface Spot { p: number[]; yaw: number; pitch: number }
const SPOT = 'ss.spot';
export const leaveSpot = (s: Spot) => { try { sessionStorage.setItem(SPOT, JSON.stringify(s)); } catch { /* starts at the usual place */ } };
export function takeSpot(): Spot | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SPOT) ?? 'null') as Spot | null;
    sessionStorage.removeItem(SPOT);
    return s && s.p?.length === 3 && [...s.p, s.yaw, s.pitch].every(Number.isFinite) ? s : null;
  } catch { return null; }
}
/** The test map, as one address for everybody. */
export const testMap = (id: string) => `/?try=${id}&map=yard`;
