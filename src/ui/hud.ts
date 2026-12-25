import { MAPS } from '../../shared/maps.js';
import { AGENTS, FOE, KEYS, OWN, ROLES, WEAPONS } from '../core/defs';
import { css, el } from '../core/dom';
import { icon } from './icons';

export const CAUSES: Record<string, string> = {
  nade: 'Lựu đạn', frag: 'Đạn phóng', rocket: 'Tên lửa', shell: 'Mưa lửa', molotov: 'Lửa', mine: 'Mìn cảm biến', slam: 'Giậm đất', strike: 'Không kích',
  turret: 'Ụ súng', bug: 'Bọ săn', gust: 'Gió giật', feather: 'Phi vũ', mire: 'Đầm lầy', blizzard: 'Bão tuyết', daze: 'Dư chấn',
};
export const causeName = (w: string) => WEAPONS[w]?.name ?? CAUSES[w] ?? w;
export const PART: Record<string, string> = { head: 'đầu', chest: 'ngực', belly: 'bụng', arm: 'tay', leg: 'chân' };
/** What the player suffers from right now, in words. */
const STATES: Record<string, string> = { blind: 'Loá mắt', slow: 'Bị làm chậm', daze: 'Choáng', dark: 'Màn đêm', lock: 'Súng bị khoá' };

export interface Who { id: number; name: string; agent: string; team: string }
export interface Blip { x: number; z: number; foe: boolean }
export interface Tag { x: number; y: number; text: string; foe: boolean; hp: number; dim: boolean }

const S = 200, ZOOM = 3.1, DRAW = 4;

export class Hud {
  root = el('div', { class: 'hud', hidden: true });
  private hp = el('b'); private hpBar = el('i'); private hpMax = el('span'); private arBar = el('i', { class: 'ar' }); private ar = el('em');
  private ammo = el('b'); private mag = el('span'); private gun = el('p'); private nades = el('p', { class: 'nades' });
  private left = el('b'); private right = el('b'); private clock = el('span');
  private feed = el('ul', { class: 'feed' });
  private cross = el('div', { class: 'cross' }, el('i'), el('i'), el('i'), el('i'));
  private jam = el('div', { class: 'jammed', hidden: true }, icon('lockdown'));
  private mark = el('div', { class: 'mark' });
  private pops = el('div', { class: 'pops' });
  private banner = el('div', { class: 'banner', role: 'status' });
  private toast = el('div', { class: 'toast', role: 'status' });
  private hurt = el('div', { class: 'hurt' });
  private veil = el('div', { class: 'veil' });
  private edge = el('div', { class: 'edge' });
  private arcs = el('div', { class: 'arcs' });
  private scope = el('div', { class: 'scope', hidden: true }, el('i'), el('i'));
  private death = el('div', { class: 'death', hidden: true });
  private map = el('canvas', { class: 'map', width: S, height: S });
  private skills = KEYS.map((k) => ({ box: el('div', { class: 'skill' }), fill: el('i'), key: el('kbd', {}, k), pic: el('div', { class: 'pic' }), name: el('span'), cd: el('b') }));
  private states = el('div', { class: 'states' });
  private tags = el('div', { class: 'tags' });
  private tagPool: { box: HTMLElement; name: HTMLElement; bar: HTMLElement }[] = [];
  private board = el('div', { class: 'board', hidden: true });
  private bannerT = 0; private toastT = 0; private markT = 0; private hurtK = 0;
  private plan = document.createElement('canvas');
  private half = { x: 1, z: 1 };
  private seen = new Map<unknown, string>();
  private odd = false;
  /** Whether a player is to be shot at, from this player's side. */
  foe: (id: number) => boolean = () => false;

  constructor(private faces: Record<string, string>) {
    this.skills.forEach((s, i) => { s.box.append(s.fill, s.pic, s.key, s.cd, s.name); if (i === 3) s.box.classList.add('ult'); });
    this.root.style.setProperty('--own', css(OWN));
    this.root.style.setProperty('--foe', css(FOE));
    this.root.append(
      this.veil, this.edge, this.hurt, this.scope, this.tags, this.arcs, this.cross, this.jam, this.mark, this.pops, this.map,
      el('div', { class: 'score' }, this.left, this.clock, this.right),
      this.feed, this.banner, this.toast,
      el('div', { class: 'vitals' }, el('div', { class: 'num' }, this.hp, this.hpMax, this.ar), el('div', { class: 'bar' }, this.hpBar, this.arBar)),
      el('div', { class: 'kitbar' }, this.states, el('div', { class: 'skills' }, ...this.skills.map((s) => s.box))),
      el('div', { class: 'arms' }, el('div', { class: 'num' }, this.ammo, this.mag), this.gun, this.nades),
      this.death, this.board,
    );
  }

  /** Touches the page only when a value differs from last time. */
  private put(key: unknown, v: string, apply: (v: string) => void) { if (this.seen.get(key) !== v) { this.seen.set(key, v); apply(v); } }
  private text(n: HTMLElement, v: string) { this.put(n, v, (x) => { n.textContent = x; }); }
  private colour(id: number) { return this.foe(id) ? 'var(--foe)' : 'var(--own)'; }

  show(on: boolean) { this.root.hidden = !on; }
  agent(id: string) {
    const a = AGENTS[id];
    this.root.style.setProperty('--hero', css(a.color));
    a.skills.forEach((s, i) => { this.skills[i].name.textContent = s.name; this.skills[i].name.classList.toggle('long', s.name.length > 13); this.skills[i].pic.replaceChildren(icon(s.id)); });
  }
  health(hp: number, max: number, armor: number) {
    this.text(this.hp, String(Math.max(0, hp)));
    this.text(this.hpMax, `/${max}`);
    this.text(this.ar, armor > 0 ? `+${armor} giáp` : '');
    this.put(this.hpBar, `${Math.max(0, Math.min(1, hp / max)).toFixed(3)}`, (v) => { this.hpBar.style.transform = `scaleX(${v})`; });
    this.put(this.arBar, `${Math.max(0, Math.min(1, armor / max)).toFixed(3)}`, (v) => { this.arBar.style.transform = `scaleX(${v})`; });
    this.put('low', String(hp > 0 && hp / max < 0.35), (v) => this.root.classList.toggle('low', v === 'true'));
  }
  weapon(id: string, ammo: number, reloading: boolean, bolting: boolean, free: boolean, nades: number) {
    const w = WEAPONS[id];
    this.text(this.ammo, reloading ? '–' : free ? '∞' : String(ammo));
    this.text(this.mag, `/${w.mag}`);
    this.text(this.gun, reloading ? 'Đang nạp đạn' : ammo === 0 ? 'Hết đạn, bấm R' : bolting ? 'Đang lên đạn' : w.name);
    this.text(this.nades, nades ? `${nades} lựu đạn` : 'Hết lựu đạn');
    this.put('ammo', String(!reloading && !free && ammo <= w.mag * 0.25), (v) => this.ammo.parentElement!.classList.toggle('empty', v === 'true'));
  }
  /** left: seconds until ready. For the ultimate, charge runs from 0 to 100 instead. */
  skill(i: number, left: number, cd: number, active: boolean, off: boolean, charge = 0) {
    const s = this.skills[i], ult = i === 3, ready = ult ? charge >= 100 : left <= 0;
    this.put(s.fill, (ult ? charge / 100 : left > 0 ? 1 - Math.min(1, left / cd) : 1).toFixed(2), (v) => { s.fill.style.transform = `scaleY(${v})`; });
    this.text(s.cd, ready ? '' : ult ? `${Math.floor(charge)}%` : String(Math.ceil(left)));
    this.put(s.box, `skill${ult ? ' ult' : ''}${ready ? ' ready' : ''}${active ? ' active' : ''}${off ? ' off' : ''}`, (v) => { s.box.className = v; });
  }
  score(a: number, b: number, ms: number) {
    this.text(this.left, String(a));
    this.text(this.right, String(b));
    const t = Math.max(0, Math.ceil(ms / 1000));
    this.text(this.clock, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  }
  crosshair(gap: number, visible: boolean, on: '' | 'foe' | 'own', locked: boolean) {
    this.put(this.cross, `${gap.toFixed(0)}px`, (v) => { this.cross.style.setProperty('--g', v); });
    this.put('cross', `cross ${on}${visible && !locked ? '' : ' off'}`, (v) => { this.cross.className = v; });
    this.put(this.jam, String(!locked), (v) => { this.jam.hidden = v === 'true'; });
  }
  scoped(on: boolean) { this.put(this.scope, String(!on), (v) => { this.scope.hidden = v === 'true'; }); }
  /** A flat colour over the view: smoke around the head, a flash in the eyes. */
  cover(rgb: string, a: number) { this.put(this.veil, a < 0.004 ? '' : `rgba(${rgb},${a.toFixed(3)})`, (v) => { this.veil.style.background = v; }); }
  /** names of handicaps and good effects now on the player, with seconds left. */
  effects(bad: [string, number][], good: [string, number][]) {
    this.put(this.edge, `edge ${bad.map(([k]) => k).join(' ')}`, (v) => { this.edge.className = v; });
    const list = [...bad.map(([k, s]) => ['bad', STATES[k], s] as const), ...good.map(([n, s]) => ['good', n, s] as const)];
    this.put(this.states, list.map(([c, n, s]) => `${c}${n}${Math.ceil(s)}`).join(), () => this.states.replaceChildren(...list.map(([c, n, s]) => el('span', { class: c }, `${n} ${Math.ceil(s)}`))));
  }
  /** part: where the bullet landed, for shots that hit a body. */
  hit(head: boolean, kill: boolean, dmg: number, part = '') {
    const blocked = dmg === 0;
    if (dmg > 0) {
      const n = el('span', { class: part, style: `--x:${(Math.random() * 26 + 22).toFixed(0)}px` }, String(dmg), part && el('i', {}, PART[part]));
      this.pops.append(n);
      if (this.pops.children.length > 6) this.pops.firstChild!.remove();
      setTimeout(() => n.remove(), 750);
    }
    this.mark.className = `mark on${head ? ' head' : ''}${kill ? ' kill' : ''}${blocked ? ' blocked' : ''}`;
    this.markT = kill ? 0.35 : 0.14;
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
  note(text: string) { this.toast.textContent = text; this.toast.classList.add('on'); this.toastT = 1.8; }
  kill(k: Who | undefined, v: Who | undefined, w: string, head: boolean, me: number) {
    if (!v) return;
    const name = (p: Who) => el('b', { style: `color:${this.colour(p.id)}` }, p.name);
    const own = k?.id === me || v.id === me;
    this.feed.prepend(el('li', { class: own ? 'own' : '' }, k && k.id !== v.id && name(k), el('span', {}, k?.id === v.id ? 'tự hạ mình' : `${causeName(w)}${head ? ', trúng đầu' : ''}`), name(v)));
    while (this.feed.children.length > 5) this.feed.lastChild!.remove();
    const li = this.feed.firstChild as HTMLElement;
    setTimeout(() => li.remove(), 6000);
  }
  died(k: Who | null, w: string, hp: number, head: boolean) {
    this.death.hidden = false;
    this.death.replaceChildren(
      ...(!k ? [el('p', {}, 'Bạn tự hạ chính mình')] : [
        el('img', { src: this.faces[k.agent], alt: '', style: `background:${css(AGENTS[k.agent].color)}` }),
        el('div', {}, el('p', {}, 'Bị hạ bởi'), el('h2', { style: 'color:var(--foe)' }, k.name),
          el('p', {}, `${AGENTS[k.agent].name}, ${ROLES[AGENTS[k.agent].role].name.toLowerCase()}, dùng ${causeName(w)}${head ? ', trúng đầu' : ''}. Còn ${hp} máu.`)),
      ]),
      el('strong'),
    );
  }
  respawnIn(s: number) { const n = this.death.querySelector('strong'); if (n) this.text(n, `Hồi sinh sau ${Math.max(0, Math.ceil(s))}`); }
  alive() { this.death.hidden = true; this.hurtK = 0; }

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
      this.put(t.bar, l.hp.toFixed(2), (v) => t.bar.style.setProperty('--k', v));
    });
  }

  /** Draws the walls once; the radar then only turns this picture. */
  setMap(id: string) {
    const m = MAPS[id as keyof typeof MAPS] as unknown as { half: { x: number; z: number }; boxes: { min: number[]; max: number[]; k: string }[] };
    this.half = m.half;
    this.plan.width = m.half.x * 2 * DRAW;
    this.plan.height = m.half.z * 2 * DRAW;
    const g = this.plan.getContext('2d')!;
    g.scale(DRAW, DRAW);
    g.translate(m.half.x, m.half.z);
    g.fillStyle = 'rgba(150,164,168,.28)';
    g.fillRect(-m.half.x, -m.half.z, m.half.x * 2, m.half.z * 2);
    for (const b of m.boxes) {
      if (b.min[1] > 1.4 || !b.k) continue;
      g.fillStyle = b.max[1] > 1.9 ? 'rgba(232,236,230,.78)' : 'rgba(232,236,230,.36)';
      g.fillRect(b.min[0], b.min[2], b.max[0] - b.min[0], b.max[2] - b.min[2]);
    }
  }
  radar(x: number, z: number, yaw: number, blips: Blip[]) {
    if ((this.odd = !this.odd)) return;
    const g = this.map.getContext('2d')!, c = S / 2;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.arc(c, c, c - 2, 0, 7);
    g.fillStyle = 'rgba(16,24,30,.66)';
    g.fill();
    g.clip();
    g.translate(c, c);
    g.rotate(yaw);
    g.scale(ZOOM, ZOOM);
    g.translate(-x, -z);
    g.drawImage(this.plan, -this.half.x, -this.half.z, this.half.x * 2, this.half.z * 2);
    for (const p of blips) {
      // Blips outside the circle stick to its rim.
      const dx = p.x - x, dz = p.z - z, m = Math.min(1, 29.5 / (Math.hypot(dx, dz) || 1));
      g.fillStyle = css(p.foe ? FOE : OWN);
      g.beginPath();
      if (p.foe) { const q = 1.9, X = x + dx * m, Z = z + dz * m; g.moveTo(X, Z - q); g.lineTo(X + q, Z); g.lineTo(X, Z + q); g.lineTo(X - q, Z); } else g.arc(x + dx * m, z + dz * m, 1.4, 0, 7);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(c, c - 7);
    g.lineTo(c + 5, c + 5);
    g.lineTo(c, c + 2);
    g.lineTo(c - 5, c + 5);
    g.fill();
  }

  scoreboard(node: (() => HTMLElement) | null) {
    this.board.hidden = !node;
    if (node) this.board.replaceChildren(node());
  }

  update(dt: number) {
    if ((this.bannerT -= dt) <= 0) this.banner.classList.remove('on');
    if ((this.toastT -= dt) <= 0) this.toast.classList.remove('on');
    if ((this.markT -= dt) <= 0 && this.mark.className !== 'mark') this.mark.className = 'mark';
    this.hurtK = Math.max(0, this.hurtK - dt * 1.4);
    this.put(this.hurt, this.hurtK.toFixed(2), (v) => { this.hurt.style.opacity = v; });
  }
  reset() {
    this.feed.replaceChildren();
    this.arcs.replaceChildren();
    this.death.hidden = true;
    this.scoreboard(null);
    this.banner.classList.remove('on');
    this.scoped(false);
    this.cover('0,0,0', 0);
    this.effects([], []);
    this.root.classList.remove('low');
  }
}
