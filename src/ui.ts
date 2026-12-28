import { sound } from './audio';
import { AGENTS, FOE, KEYS, LIMITS, OWN, ROLES, SQUAD, TEAMS, WEAPONS, partDamage } from './defs';
import { css, el } from './dom';
import { url } from './files';
import { PART } from './hud';
import { icon, level } from './icons';
import type { Player, RoomInfo } from './match';
import { LEVELS, type Level } from './quality';
import { MAP_INFO } from './world';
import { MAP_IDS } from '../shared/maps.js';

export interface RoomRow { code: string; mode: string; map: string; phase: string; n: number; host: string }
export const MODES: Record<string, string> = { tdm: 'Đấu đội', squad: 'Chọn vai 5v5', ffa: 'Hỗn chiến' };
const MODE_DESC: Record<string, string> = {
  tdm: `Hai đội, ai thích nhân vật nào thì chọn nhân vật đó. Đội hạ đủ ${LIMITS.tdm} địch trước thì thắng.`,
  squad: `Hai đội ${SQUAD} người, mỗi người giữ một vai trò khác nhau, chỗ trống có bot lo. Đội hạ đủ ${LIMITS.squad} địch trước thì thắng.`,
  ffa: `Mỗi người một phe, ai hạ đủ ${LIMITS.ffa} địch trước thì thắng.`,
};
const PHASE: Record<string, string> = { lobby: 'Đang chờ', pick: 'Đang chọn vai', play: 'Đang đấu', end: 'Vừa xong' };

export interface Actions {
  pick(id: string): void; rename(n: string): void; map(id: string): void;
  create(mode: string): void; join(code: string): void; practice(mode: string): void;
  send(m: Record<string, unknown> & { t: string }): void; leave(): void; resume(): void; full(): void;
  sens(v: number): void; getSens(): number; quality(v: Level | 'auto'): void; getQuality(): Level | 'auto'; fps(on: boolean): void; getFps(): boolean; autoFull(on: boolean): void; getAutoFull(): boolean;
}

const HELP: [string, string][] = [
  ['W A S D', 'Di chuyển'], ['Shift', 'Chạy nhanh'], ['Space', 'Nhảy'], ['Ctrl hoặc Z', 'Ngồi, trượt khi đang chạy'],
  ['Chuột trái', 'Bắn'], ['Chuột phải', 'Ngắm'], ['R', 'Nạp đạn'], ['1, 2, cuộn', 'Đổi súng'],
  ['Q, E, C', 'Kỹ năng'], ['X', 'Chiêu cuối'], ['G', 'Lựu đạn'], ['M', 'Xem bản đồ'], ['Tab', 'Bảng điểm'], ['Esc', 'Menu'],
];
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
  private view = '';
  private tab: 'team' | 'agent' = 'team';
  mode = 'tdm';
  map = MAP_IDS[0];
  agent = 'loi';
  name = '';
  lan: string[] = [];
  /** Playing through a shared page instead of a server. */
  live = false;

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
      el('div', { class: `group${taken[role] ? ' taken' : ''}` }, el('p', {}, ROLES[role].name, taken[role] && el('span', {}, ` ${taken[role]}`)), ...ids.map((id) =>
        el('button', { type: 'button', role: 'radio', 'data-id': id, 'aria-checked': String(id === selected), disabled: off || !!taken[role], style: `--hero:${css(AGENTS[id].color)}`, onclick: () => { sound.unlock(); sound.ui(); pick(id); } },
          this.face(id), el('b', {}, AGENTS[id].name))))));
  }

  private sheet(id: string) {
    const a = AGENTS[id], w = WEAPONS[a.weapons[0]], dps = Math.round((w.dmg * w.pellets * w.rpm) / 60);
    const meter = (label: string, k: number, text: string) => el('div', { class: 'meter' }, el('span', {}, label), el('i', { style: `--k:${Math.max(0.04, Math.min(1, k)).toFixed(2)}` }), el('span', {}, text));
    const skill = (s: (typeof a.skills)[0], i: number) => el('li', { class: s.ult ? 'ult' : '' },
      el('div', { class: 'pic' }, icon(s.id), el('kbd', {}, KEYS[i])),
      el('div', {}, el('b', {}, s.name, el('span', {}, s.ult ? ' chiêu cuối' : ` hồi ${s.cd} giây`)), el('p', {}, s.desc)));
    return el('section', { class: 'sheet', style: `--hero:${css(a.color)}` },
      el('h2', {}, a.name),
      el('p', { class: 'role' }, ROLES[a.role].name, level(a.hard)),
      el('p', { class: 'line' }, a.line),
      el('ul', { class: 'kit' }, ...a.skills.map(skill)),
      el('p', { class: 'passive' }, el('b', {}, `Nội tại: ${a.passive.name}. `), a.passive.desc),
      el('div', { class: 'meters' },
        meter('Máu', a.hp / 195, String(a.hp)), meter('Tốc độ', (a.speed - 4) / 1.9, `${a.speed.toLocaleString('vi')} m/s`),
        meter('Hoả lực', Math.sqrt(dps / 270), `${dps}/giây`), meter('Tầm bắn', Math.sqrt(w.range / 220), `${w.range} m`)),
      el('p', { class: 'gun' }, `${w.kind} ${w.name}. ${w.mag} viên, nạp ${w.reload.toLocaleString('vi')} giây.${w.bolt ? ' Phải lên đạn sau mỗi phát.' : ''}`),
      el('dl', { class: 'parts', title: 'Sát thương mỗi viên trúng từng bộ phận' }, ...Object.entries(PART).map(([part, label]) => el('div', {}, el('dt', {}, label), el('dd', {}, String(Math.round(partDamage(w, part))))))),
      el('p', { class: 'tip' }, a.tip));
  }
  /** One line with the kit of an agent, for places without room for the full sheet. */
  private brief(id: string) {
    const a = AGENTS[id];
    return el('div', { class: 'brief', style: `--hero:${css(a.color)}` }, el('b', {}, a.name), el('span', {}, `${ROLES[a.role].name}, ${a.hp} máu, ${WEAPONS[a.weapons[0]].kind.toLowerCase()}`),
      el('ul', {}, ...a.skills.map((s, i) => el('li', { title: s.desc }, icon(s.id), `${KEYS[i]} ${s.name}`))));
  }

  /* ---------- Modes and maps ---------- */

  private modes(selected: string, pick: (m: string) => void, enabled = true) {
    return el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Chế độ chơi' }, ...Object.keys(MODES).map((m) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(m === selected), disabled: !enabled, onclick: () => { sound.ui(); pick(m); } }, MODES[m])));
  }
  private maps(selected: string, pick: (m: string) => void, enabled = true) {
    const m = MAP_INFO[selected];
    return el('div', { class: 'maps' },
      el('div', { class: 'big', style: `background-image:url(${url(`maps/${selected}_card.webp`)})` }, el('b', {}, m.name)),
      enabled && el('div', { class: 'thumbs', role: 'radiogroup', 'aria-label': 'Bản đồ' }, ...Object.values(MAP_INFO).filter((x) => x.id in MAP_INFO).map((x) =>
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(x.id === selected), 'aria-label': x.name, title: x.name, style: `background-image:url(${url(`maps/${x.id}_card.webp`)})`, onclick: () => { sound.ui(); pick(x.id); } }))),
      el('p', { class: 'hint' }, m.desc));
  }
  /** The two pickers with their descriptions; on the home screen they redraw themselves. */
  private setup() {
    const box = el('div', { class: 'setup' });
    const draw = () => box.replaceChildren(
      this.modes(this.mode, (m) => { this.mode = m; draw(); }), el('p', { class: 'hint' }, MODE_DESC[this.mode]),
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
    const name = el('input', { id: 'name', maxlength: 16, autocomplete: 'off', spellcheck: 'false', placeholder: 'Tên của bạn' });
    name.value = this.name;
    name.addEventListener('input', () => { this.name = name.value; this.act.rename(name.value); });
    const code = el('input', { id: 'code', maxlength: 4, autocomplete: 'off', spellcheck: 'false', placeholder: 'Mã phòng', 'aria-label': 'Mã phòng' });
    const join = el('form', { class: 'join', onsubmit: (e: Event) => { e.preventDefault(); sound.unlock(); if (code.value.trim().length === 4) this.act.join(code.value); else this.error('Mã phòng gồm 4 chữ cái.'); } },
      code, el('button', { type: 'submit' }, 'Vào phòng'));
    this.screen.className = 'screen home';
    this.screen.replaceChildren(
      el('header', {}, el('h1', {}, 'Squad Strike'), el('label', { for: 'name' }, 'Tên hiển thị'), name),
      this.sheet(this.agent),
      el('section', { class: 'play' },
        el('h3', {}, 'Tạo trận mới'), this.setup(),
        this.btn('Tạo phòng', () => this.act.create(this.mode), 'main'),
        this.btn('Đấu thử với bot', () => this.act.practice(this.mode)),
        el('h3', {}, 'Vào phòng có sẵn'), join, this.err, this.rooms),
      this.roster(this.agent, (id) => { this.act.pick(id); }),
    );
  }
  /** Refreshes only the parts that depend on the chosen agent, so typed text stays put. */
  picked(id: string) {
    this.agent = id;
    this.screen.querySelector('.sheet')?.replaceWith(this.sheet(id));
    this.over.querySelector('.brief')?.replaceWith(this.brief(id));
    for (const b of document.querySelectorAll<HTMLElement>('.roster button')) b.setAttribute('aria-checked', String(b.dataset.id === id));
  }
  error(t: string) { this.err.textContent = t; }
  listRooms(list: RoomRow[], net = 'on') {
    const rows = list.map((r) => el('li', {}, el('button', { type: 'button', onclick: () => { sound.unlock(); sound.ui(); this.act.join(r.code); } },
      el('b', {}, r.code), el('span', {}, `${MODES[r.mode]}, ${MAP_INFO[r.map]?.name ?? ''}, ${r.n} người, chủ phòng ${r.host}`), el('em', {}, PHASE[r.phase] ?? ''))));
    this.rooms.replaceChildren(...(rows.length ? rows : [el('li', { class: 'none' }, net === 'wait' ? 'Đang kết nối với những người đang mở trang này.' : net === 'off' ? 'Chưa kết nối được với người khác. Bạn vẫn đấu được với bot.' : this.live ? 'Chưa ai tạo phòng. Tạo phòng rồi gửi mã cho mọi người.' : 'Chưa có phòng nào trong mạng LAN. Tạo phòng rồi gửi mã cho mọi người.')]));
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
        this.tab === 'team' ? el('section', { class: 'teams' }, ...(teams ? [col(self.team), col(self.team === 'red' ? 'blue' : 'red')] : [col('none')])) : this.sheet(self.next)),
      el('section', { class: 'play' },
        el('h3', {}, 'Mời đồng đội'),
        el('p', { class: 'hint' }, this.live ? 'Gửi link trang này cho đồng đội. Họ mở trang rồi nhập mã phòng:' : 'Mở địa chỉ này trên máy cùng mạng LAN, rồi nhập mã phòng:'),
        el('div', { class: 'share' }, this.live ? this.shareBox : el('b', {}, address), el('b', { class: 'code' }, room.code)),
        this.live && host && el('p', { class: 'hint' }, 'Trận đấu chạy trên máy bạn. Giữ tab này mở và hiện trên màn hình.'),
        el('h3', {}, 'Trận đấu'),
        this.modes(room.mode, (m) => this.act.send({ t: 'mode', mode: m }), host), el('p', { class: 'hint' }, MODE_DESC[room.mode]),
        this.maps(room.map, (m) => this.act.send({ t: 'map', map: m }), host),
        host && el('div', { class: 'bots' }, el('span', {}, `Bot: ${bots}`), this.btn('Bớt', () => this.act.send({ t: 'bot' }), '', { disabled: !bots }), this.btn('Thêm', () => this.act.send({ t: 'bot', add: true }), '', { disabled: players.length >= cap })),
        host ? this.btn(squad ? 'Vào chọn vai' : 'Bắt đầu', () => this.act.send({ t: 'start' }), 'main', { disabled: !enough }) : el('p', { class: 'wait' }, `Chờ ${players.find((p) => p.id === room.host)?.name ?? 'chủ phòng'} bắt đầu trận`),
        host && !enough && el('p', { class: 'hint' }, 'Cần ít nhất 2 người. Thêm bot hoặc chờ đồng đội vào.'),
        this.btn('Rời phòng', () => this.act.leave())),
      this.roster(self.next, (id) => this.act.pick(id)),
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
          return el('li', { class: p?.id === me ? 'me' : p?.locked ? '' : 'open' }, p ? this.face(p.next) : el('span', { class: 'gap' }),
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
      el('thead', {}, el('tr', {}, el('th', {}, team === 'none' ? 'Người chơi' : `${TEAMS[team]}: ${room.score[team as 'red' | 'blue']}`), el('th', {}, 'Hạ'), el('th', {}, 'Chết'), el('th', {}, 'Hỗ trợ'))),
      el('tbody', {}, ...list.map((p) => el('tr', { class: p.id === me ? 'me' : '' }, el('td', {}, this.face(p.agent), p.name, el('span', {}, ` ${AGENTS[p.agent].name}`)), el('td', {}, String(p.k)), el('td', {}, String(p.d)), el('td', {}, String(p.a))))));
    return el('div', { class: 'tables' }, ...(room.mode === 'ffa' ? [table(sorted, 'none')] : [own, own === 'red' ? 'blue' : 'red'].map((t) => table(sorted.filter((p) => p.team === t), t))));
  }

  end(room: RoomInfo, players: Player[], me: number, title: string) {
    this.view = 'end';
    this.over.hidden = true;
    this.screen.className = 'screen end';
    this.screen.replaceChildren(el('h2', { class: 'result' }, title), this.board(room, players, me), el('p', { class: 'wait' }, el('span', { id: 'back' }, 'Sắp quay lại phòng chờ')));
  }
  endCount(s: number) { const n = document.getElementById('back'), t = `Quay lại phòng chờ sau ${Math.max(0, Math.ceil(s))} giây`; if (n && n.textContent !== t) n.textContent = t; }

  /* ---------- In-match menu ---------- */

  play() { this.view = 'match'; this.over.hidden = true; this.screen.className = 'screen'; this.screen.replaceChildren(); this.plates.replaceChildren(); }
  get inMatch() { return this.view === 'match'; }

  pause(next: string, first: boolean, { refused = false, ends = false, fixed = false } = {}) {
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
          slider('Độ nhạy chuột', 0.2, 3, this.act.getSens(), (v) => this.act.sens(v), (v) => v.toFixed(2)),
          slider('Âm lượng', 0, 1, sound.volume, (v) => sound.setVolume(v), (v) => `${Math.round(v * 100)}%`),
          el('div', { class: 'field' }, el('span', {}, 'Hình ảnh'), looks),
          el('label', { class: 'check' }, fps, 'Hiện số khung hình mỗi giây'),
          el('label', { class: 'check' }, wide, 'Tự vào toàn màn hình khi chơi, để Ctrl + W không đóng tab'),
          el('div', { class: 'pair' }, this.btn('Toàn màn hình', () => this.act.full()), this.btn(ends ? 'Rời và kết thúc trận của mọi người' : 'Rời trận', () => this.act.leave()))),
        el('dl', { class: 'keys' }, ...HELP.flatMap(([k, d]) => [el('dt', {}, k), el('dd', {}, d)]))),
      ...(fixed ? [el('p', { class: 'hint' }, 'Ở chế độ chọn vai, nhân vật giữ nguyên tới hết trận.'), this.brief(next)]
        : [el('h3', {}, 'Đổi nhân vật, áp dụng ở lần hồi sinh kế tiếp'), this.roster(next, (id) => this.act.pick(id)), this.brief(next)])));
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
