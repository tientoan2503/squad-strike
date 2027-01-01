import { sound } from '../audio';
import { AGENTS, FOE, KILLS, LIMITS, MINUTES, OWN, PROJ, ROLES, SQUAD, TEAMS, ULT, WEAPONS, gunsOnly, type Skill } from '../core/defs';
import { SKILLS, type Action } from '../core/keys';
import { cap, controls } from './controls';
import { demo } from './demo';
import { css, el } from '../core/dom';
import { url } from '../core/files';
import { icon, level } from './icons';
import type { Player, RoomInfo } from '../match/match';
import { LEVELS, type Level } from '../render/quality';
import { MAP_INFO } from '../world/world';
import { MAP_IDS } from '../../shared/maps.js';

export interface RoomRow { code: string; mode: string; map: string; phase: string; n: number; host: string }
export const MODES: Record<string, string> = { tdm: 'Đấu đội', squad: 'Chọn vai 5v5', ffa: 'Hỗn chiến', guns: 'Đấu súng' };
const MODE_DESC: Record<string, (kills: number) => string> = {
  tdm: (n) => `Tự do chọn nhân vật. Đội hạ đủ ${n} địch thắng.`,
  squad: (n) => `Mỗi người một vai, bot lấp chỗ trống. Đội hạ đủ ${n} địch thắng.`,
  ffa: (n) => `Một mình chống tất cả. Hạ đủ ${n} địch thắng.`,
  guns: (n) => `Chỉ dùng súng: không kỹ năng, nội tại hay lựu đạn. Đội hạ đủ ${n} địch thắng.`,
};
const PHASE: Record<string, string> = { lobby: 'Đang chờ', pick: 'Đang chọn vai', play: 'Đang đấu', end: 'Vừa xong' };

export interface Actions {
  pick(id: string): void; rename(n: string): void; map(id: string): void;
  create(mode: string): void; join(code: string): void; practice(mode: string): void;
  send(m: Record<string, unknown> & { t: string }): void; leave(): void; back(): void; resume(): void; full(): void;
  sens(v: number): void; getSens(): number; quality(v: Level | 'auto'): void; getQuality(): Level | 'auto'; fps(on: boolean): void; getFps(): boolean; autoFull(on: boolean): void; getAutoFull(): boolean;
}

const aiming = (s: Skill) => { const far = s.reach ?? PROJ[s.id].reach; return `Cầm ra, bấm chuột trái để dùng${far ? `, tầm ${far} m` : ''}`; };
const IDS = Object.keys(AGENTS);
/** Agents of each role, in roster order. */
const CAST = Object.keys(ROLES).map((role) => [role, IDS.filter((id) => AGENTS[id].role === role)] as const);

export class Ui {
  root = document.getElementById('ui')!;
  private screen = el('div', { class: 'screen' });
  private over = el('div', { class: 'over', hidden: true });
  private plates = el('div', { class: 'plates' });
  private cover = el('div', { class: 'loading', hidden: true });
  private fpsBox = el('div', { class: 'fps', hidden: true });
  private err = el('p', { class: 'err', role: 'alert' });
  private rooms = el('ul', { class: 'rooms' });
  private shareBox?: HTMLElement;
  /** Runs an action that shows the player's name to others, or asks for a name first. */
  private named: (go: () => void) => void = (go) => go();
  private view = '';
  private tab: 'team' | 'agent' = 'team';
  /** Which tile of the agent sheet is open; kept while browsing agents, so kits can be compared. */
  private card = 0;
  mode = 'tdm';
  /** Whether the match behind the menu is fought with guns alone. */
  private plain = false;
  map = MAP_IDS[0];
  agent = 'loi';
  name = '';
  lan: string[] = [];
  /** Playing through a shared page instead of a server. */
  live = false;
  /** A server on the local network reports its addresses; a hosted one reports none. */
  private get onLan() { return !this.live && this.lan.length > 0; }

  constructor(private act: Actions, private faces: Record<string, string>) { this.root.append(this.plates, this.screen, this.over, this.cover, this.fpsBox); }

  private btn(text: string, fn: () => void, cls = '', props: Record<string, unknown> = {}) {
    return el('button', { type: 'button', class: cls, onclick: () => { sound.unlock(); sound.ui(); fn(); }, ...props }, text);
  }
  private face(id: string) {
    return el('img', { src: this.faces[id], alt: '', draggable: 'false', onerror: (e: Event) => { (e.target as HTMLElement).style.visibility = 'hidden'; } });
  }

  /* ---------- Agents ---------- */

  /** taken: agents that cannot be chosen, with the name of whoever holds the role. */
  private roster(selected: string, pick: (id: string) => void, taken: Record<string, string> = {}, off = false) {
    return el('div', { class: 'roster', role: 'radiogroup', 'aria-label': 'Chọn nhân vật' }, ...CAST.map(([role, ids]) =>
      el('div', { class: `group${taken[role] ? ' taken' : ''}`, role: 'group', 'aria-label': `${ROLES[role].name}: ${ROLES[role].desc}` },
        el('div', { class: 'head' }, icon(role), el('b', {}, ROLES[role].name), el('span', {}, taken[role] || ROLES[role].desc)), ...ids.map((id) =>
        el('button', { type: 'button', role: 'radio', 'data-id': id, 'aria-checked': String(id === selected), disabled: off || !!taken[role], style: `--hero:${css(AGENTS[id].color)}`, onclick: () => { sound.unlock(); sound.ui(); pick(id); } },
          this.face(id), el('b', {}, AGENTS[id].name))))));
  }

  /** The kit as a row of tiles. Only the tile under the pointer (or focus) explains itself, in the box below the row. */
  private sheet(id: string, guns = false) {
    const a = AGENTS[id], w = WEAPONS[a.weapons[0]], dps = Math.round((w.dmg * w.pellets * w.rpm) / 60);
    const meter = (label: string, k: number, text: string) => el('div', { class: 'meter' }, el('span', {}, label), el('i', { style: `--k:${Math.max(0.04, Math.min(1, k)).toFixed(2)}` }), el('span', {}, text));
    const secs = (n: number) => `${n.toLocaleString('vi')} giây`;
    const cards: { id: string; pic: Element; key?: Action; name: string; desc: string; ult: boolean; facts: string[]; steps?: string[] }[] = [
      ...a.skills.map((s, i) => ({ id: s.id, pic: icon(s.id), key: SKILLS[i], name: s.name, desc: s.desc, ult: !!s.ult, facts: [s.ult ? 'Chiêu cuối, tự nạp trong 2 phút' : `Hồi ${secs(s.cd)}`, s.dur > 1 ? `Kéo dài ${secs(s.dur)}` : '', s.aim ? aiming(s) : '', s.ult ? `Hạ địch +${ULT.kill}%, nhặt ngọc +${ULT.orb}%` : ''] })),
      { id: '', pic: icon('passive'), name: a.passive.name, desc: a.passive.desc, ult: false, facts: ['Nội tại, luôn có hiệu lực'] },
      { id: `combo_${id}`, pic: icon('combo'), name: `Nối chiêu: ${a.combo.name}`, desc: a.combo.desc, ult: false, facts: [], steps: a.combo.steps },
    ];
    const detail = el('div', { class: 'detail', role: 'status' });
    const tiles = cards.map((c, i) => el('button', { type: 'button', class: c.ult ? 'ult' : c.steps ? 'combo' : '', 'aria-label': c.name, onpointerenter: () => show(i), onfocus: () => show(i), onclick: () => show(i) }, c.pic, c.key && cap(c.key)));
    const show = (i: number) => {
      this.card = i;
      const c = cards[i];
      tiles.forEach((t, j) => t.setAttribute('aria-pressed', String(i === j)));
      detail.replaceChildren(...(c.id ? [demo(c.id, a.color)] : []), el('b', {}, c.name),
        ...(c.steps ? [el('ol', { class: 'steps' }, ...c.steps.map((s) => el('li', {}, cap(SKILLS[a.skills.findIndex((k) => k.id === s)]), icon(s))))] : []), el('p', {}, c.desc), el('p', { class: 'facts' }, ...c.facts.filter(Boolean).map((f) => el('span', {}, f))));
    };
    if (!guns) show(this.card);
    return el('section', { class: 'sheet', style: `--hero:${css(a.color)}` },
      el('p', { class: 'role' }, icon(a.role), ROLES[a.role].name, level(a.hard)),
      el('h2', {}, a.name),
      ...(guns ? [] : [el('div', { class: 'tiles' }, ...tiles), detail]),
      el('div', { class: 'meters' },
        meter('Máu', a.hp / 195, String(a.hp)), meter('Tốc độ', (a.speed - 3.6) / 1.7, `${a.speed.toLocaleString('vi')} m/s`),
        meter('Hoả lực', Math.sqrt(dps / 270), `${dps}/giây`), meter('Tầm bắn', Math.sqrt(w.range / 220), `${w.range} m`)),
      el('p', { class: 'gun' }, el('b', {}, w.name), el('span', {}, `${w.kind}, ${w.mag} viên`)));
  }
  /** One line with the kit of an agent, for places without room for the full sheet. */
  private brief(id: string, guns = false) {
    const a = AGENTS[id];
    return el('div', { class: 'brief', style: `--hero:${css(a.color)}` }, el('b', {}, a.name), el('span', {}, `${ROLES[a.role].name}, ${a.hp} máu, ${WEAPONS[a.weapons[0]].kind.toLowerCase()}`),
      !guns && el('ul', {}, ...a.skills.map((s, i) => el('li', { title: s.desc }, icon(s.id), cap(SKILLS[i], 'b'), s.name))));
  }

  /* ---------- Modes and maps ---------- */

  private modes(selected: string, pick: (m: string) => void, enabled = true) {
    return el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Chế độ chơi' }, ...Object.keys(MODES).map((m) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(m === selected), disabled: !enabled, onclick: () => { sound.ui(); pick(m); } }, MODES[m])));
  }
  /** What ends the match. The host goes up and down through the choices, the others read them. */
  private rules(room: RoomInfo, host: boolean) {
    const row = (text: string, key: 'limit' | 'minutes', all: number[]) => {
      const at = all.indexOf(room[key]), to = (d: number) => () => this.act.send({ t: 'rules', [key]: all[at + d] });
      return el('div', { class: 'bots' }, el('span', {}, text), host && this.btn('Giảm', to(-1), '', { disabled: at <= 0, 'aria-label': `Giảm: ${text}` }), host && this.btn('Tăng', to(1), '', { disabled: at >= all.length - 1, 'aria-label': `Tăng: ${text}` }));
    };
    return [el('h3', {}, 'Kết thúc trận khi'), row(`Đủ ${room.limit} mạng`, 'limit', KILLS), row(`Hết ${room.minutes} phút`, 'minutes', MINUTES)];
  }
  private maps(selected: string, pick: (m: string) => void, enabled = true) {
    const m = MAP_INFO[selected];
    return el('div', { class: 'maps' },
      el('div', { class: 'big', style: `background-image:url(${url(`maps/${selected}_card.webp`)})` }, el('b', {}, m.name)),
      enabled && el('div', { class: 'thumbs', role: 'radiogroup', 'aria-label': 'Bản đồ' }, ...Object.values(MAP_INFO).filter((x) => !x.test || x.id === selected).map((x) =>
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(x.id === selected), 'aria-label': x.name, title: x.name, style: `background-image:url(${url(`maps/${x.id}_card.webp`)})`, onclick: () => { sound.ui(); pick(x.id); } }))),
      el('p', { class: 'hint' }, m.desc));
  }
  /** The two pickers with their descriptions; on the home screen they redraw themselves. */
  private setup() {
    const box = el('div', { class: 'setup' });
    const draw = () => box.replaceChildren(
      this.modes(this.mode, (m) => { this.mode = m; draw(); this.screen.querySelector('.sheet')?.replaceWith(this.sheet(this.agent, gunsOnly(m))); }), el('p', { class: 'hint' }, MODE_DESC[this.mode](LIMITS[this.mode])),
      this.maps(this.map, (m) => { this.map = m; draw(); this.act.map(m); }));
    draw();
    return box;
  }

  /* ---------- Home ---------- */

  home() {
    this.view = 'home';
    this.tab = 'team';
    this.over.hidden = true;
    this.plates.replaceChildren();
    this.err.textContent = '';
    const name = el('input', { id: 'name', maxlength: 16, autocomplete: 'off', spellcheck: 'false', placeholder: 'Nhập tên của bạn', 'aria-describedby': 'nameless' });
    name.value = this.name;
    const namer = el('div', { class: 'namer' }, el('label', { for: 'name' }, icon('pen'), 'Tên của bạn'), name, el('p', { id: 'nameless', role: 'alert' }));
    const check = (text = '') => { namer.classList.toggle('empty', !name.value.trim()); namer.lastElementChild!.textContent = text; };
    check();
    name.addEventListener('input', () => { this.name = name.value; this.act.rename(name.value); check(); });
    this.named = (go: () => void) => { if (name.value.trim()) go(); else { check('Nhập tên để đồng đội nhận ra bạn'); name.focus(); } };
    const code = el('input', { id: 'code', maxlength: 4, autocomplete: 'off', spellcheck: 'false', placeholder: 'Mã phòng', 'aria-label': 'Mã phòng' });
    const join = el('form', { class: 'join', onsubmit: (e: Event) => { e.preventDefault(); sound.unlock(); if (code.value.trim().length === 4) this.named(() => this.act.join(code.value)); else this.error('Mã phòng gồm 4 chữ cái.'); } },
      code, el('button', { type: 'submit' }, 'Vào phòng'));
    this.screen.className = 'screen home';
    this.screen.replaceChildren(
      el('header', {}, el('h1', {}, 'Squad Strike')), namer,
      this.sheet(this.agent, gunsOnly(this.mode)),
      el('section', { class: 'play' },
        el('h3', {}, 'Tạo trận mới'), this.setup(),
        this.btn('Tạo phòng', () => this.named(() => this.act.create(this.mode)), 'main'),
        this.btn('Đấu thử với bot', () => this.act.practice(this.mode)),
        el('h3', {}, 'Vào phòng có sẵn'), join, this.err, this.rooms),
      this.roster(this.agent, (id) => { this.act.pick(id); }),
    );
  }
  /** Refreshes only the parts that depend on the chosen agent, so typed text stays put. */
  picked(id: string) {
    this.agent = id;
    this.screen.querySelector('.sheet')?.replaceWith(this.sheet(id, gunsOnly(this.mode)));
    this.over.querySelector('.brief')?.replaceWith(this.brief(id, this.plain));
    for (const b of document.querySelectorAll<HTMLElement>('.roster button')) b.setAttribute('aria-checked', String(b.dataset.id === id));
  }
  error(t: string) { this.err.textContent = t; }
  listRooms(list: RoomRow[], net = 'on') {
    const rows = list.map((r) => el('li', {}, el('button', { type: 'button', onclick: () => { sound.unlock(); sound.ui(); this.named(() => this.act.join(r.code)); } },
      el('b', {}, r.code), el('span', {}, `${MODES[r.mode]}, ${MAP_INFO[r.map]?.name ?? ''}, ${r.n} người, chủ phòng ${r.host}`), el('em', {}, PHASE[r.phase] ?? ''))));
    this.rooms.replaceChildren(...(rows.length ? rows : [el('li', { class: 'none' }, net === 'wait' ? 'Đang kết nối với những người đang mở trang này.' : net === 'off' ? 'Chưa kết nối được với người khác. Bạn vẫn đấu được với bot.' : this.onLan ? 'Chưa có phòng nào trong mạng LAN. Tạo phòng rồi gửi mã cho mọi người.' : 'Chưa ai tạo phòng. Tạo phòng rồi gửi mã cho mọi người.')]));
  }

  /* ---------- Lobby ---------- */

  private person(p: Player, me: number, host: number, note = '') {
    return el('li', { class: p.id === me ? 'me' : '' }, this.face(p.next), el('div', {}, el('b', {}, p.name), el('span', {}, `${AGENTS[p.next].name}${p.id === host ? ', chủ phòng' : p.bot ? ', bot' : ''}${note}`)));
  }
  /** Colour of a team as seen by this player. */
  private side(team: string, own: string) { return css(team === own || team === 'none' ? OWN : FOE); }

  lobby(room: RoomInfo, players: Player[], me: number) {
    const again = this.view === 'lobby', scrolls = again ? [...this.screen.querySelectorAll('section')].map((s) => s.scrollTop) : [];
    this.view = 'lobby';
    this.over.hidden = true;
    const host = room.host === me, self = players.find((p) => p.id === me)!, teams = room.mode !== 'ffa', squad = room.mode === 'squad';
    const col = (t: string) => {
      const list = players.filter((p) => p.team === t);
      return el('div', { class: 'team', style: `--team:${this.side(t, self.team)}` }, el('h3', {}, teams ? TEAMS[t] : 'Người chơi', el('span', {}, String(list.length))), el('ul', {}, ...list.map((p) => this.person(p, me, room.host))),
        teams && self.team !== t && this.btn(`Sang ${TEAMS[t]}`, () => this.act.send({ t: 'team', team: t })));
    };
    const address = (/^(localhost|127\.)/.test(location.hostname) && this.lan[0]) || location.origin;
    const bots = players.filter((p) => p.bot).length, enough = squad || players.length > 1, cap = squad ? SQUAD * 2 : 12;
    if (this.live) this.shareBox ??= document.createElement('claude-share');
    const tab = (id: 'team' | 'agent', text: string) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => { sound.ui(); this.tab = id; this.lobby(room, players, me); } }, text);
    this.screen.className = 'screen lobby';
    this.screen.replaceChildren(
      el('div', { class: 'left' },
        el('div', { class: 'tabs', role: 'tablist' }, tab('team', 'Đội hình'), tab('agent', 'Nhân vật')),
        this.tab === 'team' ? el('section', { class: 'teams' }, ...(teams ? [col(self.team), col(self.team === 'red' ? 'blue' : 'red')] : [col('none')])) : this.sheet(self.next, gunsOnly(room.mode))),
      el('section', { class: 'play' },
        el('h3', {}, 'Mời đồng đội'),
        el('p', { class: 'hint' }, this.onLan ? 'Cùng mạng LAN: mở địa chỉ, nhập mã phòng.' : 'Gửi link trang này kèm mã phòng.'),
        el('div', { class: 'share' }, this.live ? this.shareBox : el('b', {}, address), el('b', { class: 'code' }, room.code)),
        this.live && host && el('p', { class: 'hint' }, 'Trận chạy trên máy bạn, hãy giữ tab này mở.'),
        el('h3', {}, 'Trận đấu'),
        this.modes(room.mode, (m) => this.act.send({ t: 'mode', mode: m }), host), el('p', { class: 'hint' }, MODE_DESC[room.mode](room.limit)),
        ...this.rules(room, host),
        this.maps(room.map, (m) => this.act.send({ t: 'map', map: m }), host),
        host && el('div', { class: 'bots' }, el('span', {}, `Bot: ${bots}`), this.btn('Bớt', () => this.act.send({ t: 'bot' }), '', { disabled: !bots }), this.btn('Thêm', () => this.act.send({ t: 'bot', add: true }), '', { disabled: players.length >= cap })),
        host ? this.btn(squad ? 'Vào chọn vai' : 'Bắt đầu', () => this.act.send({ t: 'start' }), 'main', { disabled: !enough }) : el('p', { class: 'wait' }, `Chờ ${players.find((p) => p.id === room.host)?.name ?? 'chủ phòng'} bắt đầu trận`),
        host && !enough && el('p', { class: 'hint' }, 'Cần ít nhất 2 người hoặc thêm bot.'),
        this.btn('Rời phòng', () => this.act.leave())),
      this.roster(self.next, (id) => { this.tab = 'agent'; this.act.pick(id); if (id === self.next) this.lobby(room, players, me); }),
    );
    this.screen.querySelectorAll('section').forEach((s, i) => { s.scrollTop = scrolls[i] ?? 0; });
  }

  /* ---------- Squad selection ---------- */

  draft(room: RoomInfo, players: Player[], me: number) {
    this.view = 'draft';
    this.over.hidden = true;
    const self = players.find((p) => p.id === me)!, squad = players.filter((p) => p.team === self.team), mine = AGENTS[self.next].role;
    const taken: Record<string, string> = {};
    for (const p of squad) if (p.locked && p.id !== me) taken[AGENTS[p.next].role] = p.name;
    this.screen.className = 'screen draft';
    this.screen.replaceChildren(
      el('div', { class: 'left' },
        el('section', { class: 'team', style: `--team:${css(OWN)}` }, el('h3', {}, 'Đội của bạn'), el('ul', { class: 'roles' }, ...Object.entries(ROLES).map(([role, r]) => {
          const p = squad.find((q) => q.locked && AGENTS[q.next].role === role) ?? squad.find((q) => q.id === me && mine === role) ?? squad.find((q) => !q.bot && !q.locked && AGENTS[q.next].role === role);
          return el('li', { class: p?.id === me ? 'me' : p?.locked ? '' : 'open' }, p ? this.face(p.next) : el('span', { class: 'gap' }, icon(role)),
            el('div', {}, el('b', {}, r.name), el('span', {}, p ? `${p.name}, ${AGENTS[p.next].name}${p.locked ? '' : ' (đang xem)'}` : r.desc)));
        })))),
      el('div', { class: 'timer' }, el('b', { id: 'left' }, ''), el('span', {}, `${MAP_INFO[room.map].name}, ${MODES[room.mode]}`)),
      this.sheet(self.next),
      el('div', { class: 'locker' }, self.locked ? el('p', { class: 'wait' }, `Bạn giữ vai ${ROLES[mine].name.toLowerCase()} với ${AGENTS[self.next].name}. Chờ đồng đội chọn xong.`) : this.btn(`Chốt ${AGENTS[self.next].name}`, () => this.act.send({ t: 'lock' }), 'main')),
      this.roster(self.next, (id) => this.act.pick(id), taken, self.locked),
    );
  }
  draftCount(s: number) { const n = document.getElementById('left'), t = String(Math.max(0, Math.ceil(s))); if (n && n.textContent !== t) { n.textContent = t; if (s < 6) sound.ui(); } }

  names(list: { a: { label: string; tint: number }; x: number; y: number }[]) {
    const namer = this.view === 'home' && list[0] ? this.screen.querySelector<HTMLElement>('.namer') : null;
    if (namer) namer.style.transform = `translate(${list[0].x.toFixed(1)}px, ${list[0].y.toFixed(1)}px) translate(-50%, -100%)`;
    while (this.plates.children.length < list.length) this.plates.append(el('span'));
    [...this.plates.children].forEach((n, i) => {
      const l = list[i], e = n as HTMLElement, hide = !l || !l.a.label;
      if (e.hidden !== hide) e.hidden = hide;
      if (hide) return;
      if (e.textContent !== l.a.label) e.textContent = l.a.label;
      e.style.color = css(l.a.tint);
      e.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  /* ---------- Scores ---------- */

  board(room: RoomInfo, players: Player[], me: number) {
    const own = players.find((p) => p.id === me)?.team ?? 'red', sorted = [...players].sort((a, b) => b.k - a.k || a.d - b.d);
    const table = (list: Player[], team: string) => el('table', { style: `--team:${this.side(team, own)}` },
      el('thead', {}, el('tr', {}, el('th', {}, team === 'none' ? 'Người chơi' : `${TEAMS[team]}: ${room.score[team as 'red' | 'blue']}`), el('th', {}, 'Hạ'), el('th', {}, 'Chết'), el('th', {}, 'Hỗ trợ'), el('th', { title: 'Sát thương gây ra' }, 'Sát thương'), el('th', { title: 'Sát thương gánh chịu' }, 'Gánh chịu'))),
      el('tbody', {}, ...list.map((p) => el('tr', { class: p.id === me ? 'me' : '' }, el('td', {}, this.face(p.agent), p.name, el('span', {}, ` ${AGENTS[p.agent].name}`)), el('td', {}, String(p.k)), el('td', {}, String(p.d)), el('td', {}, String(p.a)), el('td', {}, p.o.toLocaleString('vi')), el('td', {}, p.h.toLocaleString('vi'))))));
    return el('div', { class: 'tables' }, ...(room.mode === 'ffa' ? [table(sorted, 'none')] : [own, own === 'red' ? 'blue' : 'red'].map((t) => table(sorted.filter((p) => p.team === t), t))));
  }

  end(room: RoomInfo, players: Player[], me: number, title: string) {
    this.view = 'end';
    this.over.hidden = true;
    this.screen.className = 'screen end';
    this.screen.replaceChildren(el('h2', { class: 'result' }, title), this.board(room, players, me), this.btn('Về phòng chờ', () => this.act.back(), 'main'));
  }

  /* ---------- In-match menu ---------- */

  play() { this.view = 'match'; this.over.hidden = true; this.screen.className = 'screen'; this.screen.replaceChildren(); this.plates.replaceChildren(); }
  get inMatch() { return this.view === 'match'; }

  pause(next: string, first: boolean, { refused = false, ends = false, fixed = false, guns = false, team = '', said = '' } = {}) {
    this.plain = guns;
    const slider = (label: string, min: number, max: number, val: number, fn: (v: number) => void, show: (v: number) => string) => {
      const out = el('output', {}, show(val)), i = el('input', { type: 'range', min, max, step: 0.05 });
      i.value = String(val);
      i.addEventListener('input', () => { fn(Number(i.value)); out.textContent = show(Number(i.value)); });
      return el('label', {}, el('span', {}, label), i, out);
    };
    const looks = el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Chất lượng hình' });
    const drawLooks = () => looks.replaceChildren(...(['auto', 'low', 'mid', 'high'] as const).map((q) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(q === this.act.getQuality()), onclick: () => { sound.ui(); this.act.quality(q); drawLooks(); } }, q === 'auto' ? 'Tự động' : LEVELS[q].name)));
    drawLooks();
    const fps = el('input', { type: 'checkbox' });
    fps.checked = this.act.getFps();
    fps.addEventListener('change', () => this.act.fps(fps.checked));
    const wide = el('input', { type: 'checkbox' });
    wide.checked = this.act.getAutoFull();
    wide.addEventListener('change', () => this.act.autoFull(wide.checked));
    this.over.hidden = false;
    this.over.replaceChildren(el('div', { class: 'menu' },
      el('div', { class: 'cols' },
        el('section', {}, el('h2', {}, first ? 'Vào trận' : 'Tạm dừng'),
          this.btn(first ? 'Bấm để vào trận' : 'Chơi tiếp', () => this.act.resume(), 'main'),
          refused && el('p', { class: 'err', role: 'alert' }, 'Trình duyệt chưa cho khoá chuột. Chờ một giây rồi bấm lại.'),
          team && el('div', { class: 'sides' }, el('span', {}, `Bạn ở ${TEAMS[team]}`), this.btn(`Đổi sang ${TEAMS[team === 'red' ? 'blue' : 'red']}`, () => this.act.send({ t: 'team', team: team === 'red' ? 'blue' : 'red' }))),
          said && el('p', { class: 'hint', role: 'status' }, said),
          slider('Độ nhạy chuột', 0.2, 3, this.act.getSens(), (v) => this.act.sens(v), (v) => v.toFixed(2)),
          slider('Âm lượng', 0, 1, sound.volume, (v) => sound.setVolume(v), (v) => `${Math.round(v * 100)}%`),
          el('div', { class: 'field' }, el('span', {}, 'Hình ảnh'), looks),
          el('label', { class: 'check' }, fps, 'Hiện số khung hình mỗi giây'),
          el('label', { class: 'check' }, wide, 'Tự vào toàn màn hình khi chơi, để Ctrl + W không đóng tab'),
          el('div', { class: 'pair' }, this.btn('Toàn màn hình', () => this.act.full()), this.btn(ends ? 'Rời và kết thúc trận của mọi người' : 'Rời trận', () => this.act.leave()))),
        controls()),
      ...(fixed ? [el('p', { class: 'hint' }, 'Ở chế độ chọn vai, nhân vật giữ nguyên tới hết trận.'), this.brief(next)]
        : [el('h3', {}, 'Đổi nhân vật, áp dụng ở lần hồi sinh kế tiếp'), this.roster(next, (id) => this.act.pick(id)), this.brief(next, guns)])));
  }
  unpause() { this.over.hidden = true; }
  lost() {
    this.over.hidden = false;
    this.over.replaceChildren(el('div', { class: 'menu small' }, el('h2', {}, this.live ? 'Mất kết nối với chủ phòng' : 'Mất kết nối máy chủ'), el('p', { class: 'hint' }, this.live ? 'Chủ phòng đã rời đi hoặc mạng bị gián đoạn. Đang quay lại màn hình chính.' : 'Kiểm tra máy chạy server còn bật không. Game đang tự kết nối lại.')));
  }

  /* ---------- Loading and frame rate ---------- */

  /** Covers everything while a map arrives. null takes the cover away. */
  loading(map: string | null, k = 0) {
    if (map === null) { this.cover.hidden = true; return; }
    const m = MAP_INFO[map];
    if (this.cover.hidden || this.cover.dataset.map !== map) {
      this.cover.hidden = false;
      this.cover.dataset.map = map;
      this.cover.style.backgroundImage = `url(${url(`maps/${map}_card.webp`)})`;
      this.cover.replaceChildren(el('div', {}, el('h2', {}, m.name), el('p', {}, m.desc), el('i')));
    }
    this.cover.style.setProperty('--k', k.toFixed(3));
  }
  failed(retry: () => void) {
    this.cover.hidden = false;
    this.cover.dataset.map = '';
    this.cover.replaceChildren(el('div', {}, el('h2', {}, 'Chưa tải xong dữ liệu'), el('p', {}, 'Kết nối bị gián đoạn khi tải bản đồ hoặc nhân vật.'), this.btn('Tải lại', retry, 'main')));
  }
  showFps(on: boolean) { this.fpsBox.hidden = !on; }
  fps(n: number, note: string) { if (!this.fpsBox.hidden) this.fpsBox.textContent = `${n} hình/giây, ${note}`; }
}
