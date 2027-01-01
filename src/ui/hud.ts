import { AGENTS, FOE, OWN, ROLES, ULT, WEAPONS, skillName } from '../core/defs';
import { SKILLS, label } from '../core/keys';
import { cap } from './controls';
import { css, el } from '../core/dom';
import { icon } from './icons';
import { MapView } from './minimap';

export const causeName = (w: string) => WEAPONS[w]?.name ?? ({ nade: 'Lựu đạn', execute: 'Kết liễu', fountain: 'Suối nhà địch', fall: 'Rơi từ trên cao' }[w] ?? skillName(w));
/** What the player suffers from right now, in words. */
const STATES: Record<string, string> = { blind: 'Loá mắt', slow: 'Bị làm chậm', daze: 'Choáng', dark: 'Tối mắt', lock: 'Súng bị khoá', burn: 'Đang cháy', snare: 'Bị giữ chân', bound: 'Bị trói', frail: 'Dễ tổn thương', reel: 'Chao đảo', charged: 'Nhiễm điện', cold: 'Nhiễm lạnh' };

export interface Who { id: number; name: string; agent: string; team: string }
const PART: Record<string, string> = { head: 'đầu', neck: 'cổ', chest: 'ngực', belly: 'bụng', upper: 'cánh tay', fore: 'cẳng tay', thigh: 'đùi', shin: 'cẳng chân', foot: 'bàn chân' };
export interface Tag { x: number; y: number; text: string; foe: boolean; hp: number | null; dim: boolean }

export class Hud {
  root = el('div', { class: 'hud', hidden: true });
  private hp = el('b'); private hpBar = el('i'); private hpMax = el('span'); private arBar = el('i', { class: 'ar' }); private ar = el('em');
  private ammo = el('b'); private mag = el('span'); private gun = el('p'); private nades = el('p', { class: 'nades' });
  private left = el('b'); private right = el('b'); private clock = el('span');
  private feed = el('ul', { class: 'feed' });
  private cross = el('div', { class: 'cross' }, ...Array.from({ length: 4 }, () => el('i')));
  private mark = el('div', { class: 'mark' });
  private pops = el('div', { class: 'pops' });
  /** Marks where a wall close by stops the shot, seen from over the shoulder. */
  private stop = el('div', { class: 'blocked', hidden: true });
  private jam = el('div', { class: 'jammed', hidden: true }, icon('lockdown'));
  private banner = el('div', { class: 'banner', role: 'status' });
  private toast = el('div', { class: 'toast', role: 'status' });
  private aim = el('div', { class: 'aiming', hidden: true }, el('b'), el('span'));
  private close = el('div', { class: 'close', hidden: true });
  private call = el('div', { class: 'herald', role: 'status' });
  private hurt = el('div', { class: 'hurt' });
  private veil = el('div', { class: 'veil' });
  private edge = el('div', { class: 'edge' });
  private arcs = el('div', { class: 'arcs' });
  private scope = el('div', { class: 'scope', hidden: true }, el('i'), el('i'));
  private lens = el('div', { class: 'lens', hidden: true }, el('i'), el('i'), el('i'), el('i'));
  private power = el('b'); private bolt = el('span');
  private watch = el('div', { class: 'watch', hidden: true });
  private death = el('div', { class: 'death', hidden: true });
  map = new MapView();
  private skills = SKILLS.map((k) => ({ box: el('div', { class: 'skill' }), fill: el('i'), key: cap(k), pic: el('div', { class: 'pic' }), name: el('span'), cd: el('b'), more: el('em'), kept: el('u') }));
  private soak = el('div', { class: 'soak', hidden: true }, el('i'), el('span', {}, 'Đang hấp thụ ngọc năng lượng'));
  private states = el('div', { class: 'states' });
  private tags = el('div', { class: 'tags' });
  private tagPool: { box: HTMLElement; name: HTMLElement; bar: HTMLElement }[] = [];
  private board = el('div', { class: 'board', hidden: true });
  /** Hits that landed together, whose numbers stand above each other. */
  private volley = { at: 0, n: 0 };
  private bannerT = 0; private toastT = 0; private callT = 0; private markT = 0; private hurtK = 0;
  private seen = new Map<unknown, string>();
  /** Whether a player is to be shot at, from this player's side. */
  foe: (id: number) => boolean = () => false;

  constructor(private faces: Record<string, string>) {
    this.skills.forEach((s, i) => { s.box.append(s.fill, s.pic, s.key, s.cd, s.name, s.more, s.kept); if (i === 3) s.box.classList.add('ult'); });
    this.root.style.setProperty('--own', css(OWN));
    this.root.style.setProperty('--foe', css(FOE));
    this.lens.append(el('p', {}, el('em', {}, skillName('owl')), this.power, this.bolt, el('span', {}, 'WASD, Space, Shift: bay · ', cap('skill3', 'b'), ': quay về')));
    this.root.append(
      this.veil, this.edge, this.hurt, this.scope, this.lens, this.tags, this.arcs, this.cross, this.stop, this.jam, this.mark, this.pops, this.map.radar, this.map.place,
      el('div', { class: 'score' }, this.left, this.clock, this.right),
      this.feed, this.call, this.banner, this.toast, this.aim, this.close, this.soak,
      el('div', { class: 'vitals' }, el('div', { class: 'num' }, this.hp, this.hpMax, this.ar), el('div', { class: 'bar' }, this.hpBar, this.arBar)),
      el('div', { class: 'kitbar' }, this.states, el('div', { class: 'skills' }, ...this.skills.map((s) => s.box))),
      el('div', { class: 'arms' }, el('div', { class: 'num' }, this.ammo, this.mag), this.gun, this.nades),
      this.map.full, this.watch, this.death, this.board,
    );
  }

  /** Touches the page only when a value differs from last time. */
  private put(key: unknown, v: string, apply: (v: string) => void) { if (this.seen.get(key) !== v) { this.seen.set(key, v); apply(v); } }
  private text(n: HTMLElement, v: string) { this.put(n, v, (x) => { n.textContent = x; }); }
  private colour(id: number) { return this.foe(id) ? 'var(--foe)' : 'var(--own)'; }

  show(on: boolean) { this.root.hidden = !on; }
  /** guns: a match with guns alone, where skills and grenades have no place on screen. */
  agent(id: string, guns = false) {
    const a = AGENTS[id];
    this.root.classList.toggle('guns', guns);
    this.root.style.setProperty('--hero', css(a.color));
    a.skills.forEach((s, i) => { this.skills[i].name.textContent = s.name; this.skills[i].name.classList.toggle('long', s.name.length > 10); this.skills[i].pic.replaceChildren(icon(s.id)); });
  }
  health(hp: number, max: number, armor: number) {
    this.text(this.hp, String(Math.max(0, hp)));
    this.text(this.hpMax, `/${max}`);
    this.text(this.ar, armor > 0 ? `+${armor} giáp` : '');
    this.put(this.hpBar, `${Math.max(0, Math.min(1, hp / max)).toFixed(3)}`, (v) => { this.hpBar.style.transform = `scaleX(${v})`; });
    this.put(this.arBar, `${Math.max(0, Math.min(1, armor / max)).toFixed(3)}`, (v) => { this.arBar.style.transform = `scaleX(${v})`; });
    this.put('low', String(hp > 0 && hp / max < 0.35), (v) => this.root.classList.toggle('low', v === 'true'));
  }
  weapon(id: string, ammo: number, mag: number, reloading: boolean, bolting: boolean, free: boolean, nades: number) {
    const w = WEAPONS[id];
    this.text(this.ammo, reloading ? '–' : free ? '∞' : String(ammo));
    this.text(this.mag, free ? '' : `/${mag}`);
    this.text(this.gun, reloading ? 'Đang nạp đạn' : ammo === 0 ? `Hết đạn, bấm ${label('reload')}` : bolting ? 'Đang lên đạn' : w.name);
    this.text(this.nades, nades ? `${nades} lựu đạn` : 'Hết lựu đạn');
    this.put('ammo', String(!reloading && !free && ammo <= mag * 0.25), (v) => this.ammo.parentElement!.classList.toggle('empty', v === 'true'));
  }
  /** left: seconds until ready. again: what a second press would do now. kept: uses in store, for skills that keep more than one. */
  skill(i: number, left: number, cd: number, active: boolean, off: boolean, again = '', kept = 0) {
    this.tile(i, left > 0 ? 1 - Math.min(1, left / cd) : 1, left > 0 ? String(Math.ceil(left)) : '', active, off, again, kept);
  }
  /** charge: percent. */
  ultimate(charge: number, active: boolean, off: boolean, again: string) { this.tile(3, charge / ULT.full, charge < ULT.full ? `${charge}%` : '', active, off, again); }
  /** full: 0..1, usable at 1. */
  private tile(i: number, full: number, label: string, active: boolean, off: boolean, again: string, kept = 0) {
    const s = this.skills[i], ready = full >= 1;
    this.put(s.fill, full.toFixed(2), (v) => { s.fill.style.transform = `scaleY(${v})`; });
    this.text(s.cd, label);
    this.put(s.box, `skill${i === 3 ? ' ult' : ''}${ready ? ' ready' : ''}${active ? ' active' : ''}${off ? ' off' : ''}${again ? ' again' : ''}`, (v) => { s.box.className = v; });
    this.text(s.more, again);
    this.text(s.kept, kept > 0 ? String(kept) : '');
  }
  /** k: how far taking in an orb has got, 0..1. 0 hides the bar. */
  absorbing(k: number) {
    this.put('soak', k.toFixed(2), (v) => { this.soak.hidden = k <= 0; this.soak.style.setProperty('--k', v); });
  }
  /** A combo brought this skill back: let it catch the eye. */
  linked(i: number) { this.skills[i].box.animate([{ transform: 'scale(1.32)', filter: 'brightness(2.2)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
  score(a: number, b: number, ms: number) {
    this.text(this.left, String(a));
    this.text(this.right, String(b));
    const t = Math.max(0, Math.ceil(ms / 1000));
    this.text(this.clock, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  }
  /** wide: how far from the middle the next shot may land, in pixels; the lines stand that far apart. */
  crosshair(visible: boolean, on: '' | 'foe' | 'own', locked: boolean, wide = 0) {
    this.put('gap', Math.max(3, wide).toFixed(1), (v) => { this.cross.style.setProperty('--gap', `${v}px`); });
    this.put('cross', `cross ${on}${visible && !locked ? '' : ' off'}`, (v) => { this.cross.className = v; });
    this.put(this.jam, String(!locked), (v) => { this.jam.hidden = v === 'true'; });
  }
  blocked(at: { x: number; y: number } | null) {
    this.stop.hidden = !at;
    if (at) this.stop.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }
  /** part: where the bullet landed, for shots that hit a body. */
  hit(head: boolean, kill: boolean, dmg: number, part = '') {
    const blocked = dmg === 0;
    if (dmg > 0) {
      const t = performance.now();
      this.volley = { at: t, n: t - this.volley.at < 60 ? this.volley.n + 1 : 0 };
      const n = el('span', { class: part, style: `--x:${(Math.random() * 26 + 22).toFixed(0)}px; --y:${-30 - 26 * this.volley.n}px` }, String(dmg), part && el('i', {}, PART[part]));
      this.pops.append(n);
      if (this.pops.children.length > 6) this.pops.firstChild!.remove();
      setTimeout(() => n.remove(), 750);
    }
    this.mark.className = `mark on${head ? ' head' : ''}${kill ? ' kill' : ''}${blocked ? ' blocked' : ''}`;
    this.markT = kill ? 0.35 : 0.14;
  }
  scoped(on: boolean) { this.put(this.scope, String(!on), (v) => { this.scope.hidden = v === 'true'; }); }
  /** Looking through the owl's eyes instead of one's own. */
  drone(on: boolean) { this.lens.hidden = !on; this.root.classList.toggle('flying', on); }
  /** left: seconds of flight. */
  flight(left: number, dart: boolean) {
    this.text(this.power, left.toFixed(1));
    this.put('dart', String(dart), () => { this.bolt.classList.toggle('used', !dart); this.bolt.textContent = dart ? 'Chuột trái: bắn phi tiêu' : 'Đã bắn phi tiêu'; });
  }
  /** A flat colour over the view: smoke around the head, a flash in the eyes. */
  cover(rgb: string, a: number) { this.put(this.veil, a < 0.004 ? '' : `rgba(${rgb},${a.toFixed(3)})`, (v) => { this.veil.style.background = v; }); }
  /** names of handicaps and good effects now on the player, with seconds left. */
  effects(bad: [string, number][], good: [string, number][]) {
    this.put(this.edge, `edge ${bad.map(([k]) => k).join(' ')}`, (v) => { this.edge.className = v; });
    const list = [...bad.map(([k, s]) => ['bad', STATES[k], s] as const), ...good.map(([n, s]) => ['good', n, s] as const)];
    this.put(this.states, list.map(([c, n, s]) => `${c}${n}${Math.ceil(s)}`).join(), () => this.states.replaceChildren(...list.map(([c, n, s]) => el('span', { class: c }, `${n} ${Math.ceil(s)}`))));
  }
  damaged(angle: number, dmg: number) {
    this.hurtK = Math.min(1, this.hurtK + dmg / 70);
    const a = el('i', { style: `--a:${angle}rad` });
    this.arcs.append(a);
    setTimeout(() => a.remove(), 900);
  }
  healed() { this.root.classList.remove('heal'); void this.root.offsetWidth; this.root.classList.add('heal'); }
  say(text: string, sub = '') {
    this.banner.replaceChildren(el('b', {}, text), sub && el('span', {}, sub));
    this.banner.classList.remove('on');
    void this.banner.offsetWidth;
    this.banner.classList.add('on');
    this.bannerT = 2.2;
  }
  /** Tells everybody that an ultimate has been used, and by whom. */
  herald(p: Who | undefined, skill: string) {
    if (!p) return;
    this.call.replaceChildren(el('img', { src: this.faces[p.agent], alt: '' }), el('div', {}, el('b', {}, skillName(skill)), el('span', {}, p.name)), icon(skill));
    this.call.style.setProperty('--side', this.colour(p.id));
    this.call.classList.remove('on');
    void this.call.offsetWidth;
    this.call.classList.add('on');
    this.callT = 3.2;
  }
  /** What is in hand and how far it would land. '': nothing is being aimed. */
  /** what: the thing in hand. button, does: how it is used. */
  aiming(what: string, button = '', does = '') {
    this.put('aim', what, (v) => { this.aim.hidden = !v; this.aim.firstChild!.textContent = v; });
    this.put('use', button + does, () => (this.aim.lastChild as HTMLElement).replaceChildren(el('kbd', {}, button), ` ${does}`, el('kbd', {}, 'Chuột phải'), ' cất đi'));
  }
  /** Somebody can be finished off by hand right now. */
  closeIn(on: boolean) { this.put('close', on ? label('execute') : '', (v) => { this.close.hidden = !v; if (v) this.close.replaceChildren(el('kbd', {}, v), 'Kết liễu'); }); }
  inHand(i: number) { this.put('hand', String(i), () => this.skills.forEach((s, k) => s.box.classList.toggle('held', k === i))); }
  note(text: string) { this.toast.textContent = text; this.toast.classList.add('on'); this.toastT = 1.8; }
  kill(k: Who | undefined, v: Who | undefined, w: string, head: boolean, me: number) {
    if (!v) return;
    const name = (p: Who) => el('b', { style: `color:${this.colour(p.id)}` }, p.name);
    const own = k?.id === me || v.id === me;
    this.feed.prepend(el('li', { class: own ? 'own' : '' }, k && k.id !== v.id && name(k), el('span', {}, k?.id === v.id ? (w === 'fall' ? 'rơi từ trên cao' : 'tự hạ mình') : `${causeName(w)}${head ? ', trúng đầu' : ''}`), name(v)));
    while (this.feed.children.length > 5) this.feed.lastChild!.remove();
    const li = this.feed.firstChild as HTMLElement;
    setTimeout(() => li.remove(), 6000);
  }
  died(k: Who | null, w: string, head: boolean) {
    this.death.hidden = false;
    this.death.replaceChildren(
      ...(!k ? [el('p', {}, w === 'fall' ? 'Bạn rơi từ trên cao xuống' : 'Bạn tự hạ chính mình')] : [
        el('img', { src: this.faces[k.agent], alt: '', style: `background:${css(AGENTS[k.agent].color)}` }),
        el('div', {}, el('p', {}, 'Bị hạ bởi'), el('h2', { style: 'color:var(--foe)' }, k.name),
          el('p', {}, `${AGENTS[k.agent].name}, ${ROLES[AGENTS[k.agent].role].name.toLowerCase()}, dùng ${causeName(w)}${head ? ', trúng đầu' : ''}.`)),
      ]),
      el('strong'),
    );
  }
  /** name: the team mate a dead player follows. more: whether there is another one to turn to. */
  watching(name: string, more: boolean) {
    this.put(this.watch, `${name}${more}`, () => { this.watch.hidden = !name; this.watch.replaceChildren('Đang theo dõi ', el('b', {}, name), more ? el('span', {}, el('kbd', {}, 'Chuột trái'), ' người khác') : ''); });
  }
  respawnIn(s: number) { const n = this.death.querySelector('strong'); if (n) this.text(n, `Hồi sinh sau ${Math.max(0, Math.ceil(s))}`); }
  alive() { this.death.hidden = true; this.watching('', false); this.hurtK = 0; }

  labels(list: Tag[]) {
    while (this.tagPool.length < list.length) {
      const name = el('span'), bar = el('i'), box = el('div', {}, name, bar);
      this.tagPool.push({ box, name, bar });
      this.tags.append(box);
    }
    this.tagPool.forEach((t, i) => {
      const l = list[i];
      if (!l) { this.put(t.box, 'x', () => { t.box.hidden = true; }); return; }
      this.put(t.box, `${l.foe ? 'foe' : 'own'}${l.dim ? ' dim' : ''}`, (v) => { t.box.hidden = false; t.box.className = v; });
      t.box.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -100%)`;
      this.text(t.name, l.text);
      this.put(t.bar, l.hp?.toFixed(2) ?? '', (v) => { t.bar.hidden = !v; t.bar.style.setProperty('--k', v); });
    });
  }

  scoreboard(node: (() => HTMLElement) | null) {
    this.board.hidden = !node;
    if (node) this.board.replaceChildren(node());
  }

  update(dt: number) {
    if ((this.bannerT -= dt) <= 0) this.banner.classList.remove('on');
    if ((this.toastT -= dt) <= 0) this.toast.classList.remove('on');
    if ((this.callT -= dt) <= 0) this.call.classList.remove('on');
    if ((this.markT -= dt) <= 0 && this.mark.className !== 'mark') this.mark.className = 'mark';
    this.hurtK = Math.max(0, this.hurtK - dt * 1.4);
    this.put(this.hurt, this.hurtK.toFixed(2), (v) => { this.hurt.style.opacity = v; });
  }
  reset() {
    this.feed.replaceChildren();
    this.arcs.replaceChildren();
    this.death.hidden = true;
    this.scoreboard(null);
    this.map.close();
    this.banner.classList.remove('on');
    this.scoped(false);
    this.cover('0,0,0', 0);
    this.effects([], []);
    this.root.classList.remove('low');
  }
}
