// In-match test panel. src/main.ts loads it on the dev server only; the switches are carried out by server/debug.js.
// /?try=loi&map=dunes&bots=3 goes straight into a practice match, on Toscana khối unless it says otherwise.
import * as THREE from 'three';
import { BOXES } from '../shared/map.js';
import { AGENTS, WEAPONS, nadeCount } from '../src/core/defs';
import { load, save } from '../src/core/store';
import type { Match, Player, RoomInfo } from '../src/match/match';
import type { Net } from '../src/net/net';
import type { Quality } from '../src/render/quality';
import type { World } from '../src/world/world';
import { MEOWCHANIC } from './meowchanic.js';
import { Range, STAND } from './range';
import { boxLines, hitboxes } from './shapes';

interface Game { match: Match; net: Net; world: World; players: Map<number, Player>; quality: Quality; room: () => RoomInfo; me: () => number; renderer: THREE.WebGLRenderer; MAPS: object }
/** Private parts of the match that the panel reads or tops up. */
interface Inside {
  wid: string; spread(): number; dropFigure(): void; vm: { agent: string };
  p: THREE.Vector3; yaw: number; pitch: number; alive: boolean; ammo: number[]; nades: number; readyAt: number[];
  remotes: Map<number, { x: number; y: number; z: number; yaw: number; f: number; pitch: number; dead: boolean; s: { root: THREE.Object3D } }>;
}

const CSS = `
#dbg { position: fixed; right: 12px; top: 84px; width: 218px; z-index: 50; padding: 10px 12px; background: rgba(24,36,43,.92); color: #eef0ea; font: 13px/1.4 system-ui, sans-serif; border-radius: 4px; pointer-events: auto; max-height: calc(100vh - 200px); overflow-y: auto; }
#dbg.shut > :not(header) { display: none; }
#dbg header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
#dbg label { display: flex; gap: 7px; align-items: center; padding: 1px 0; white-space: nowrap; }
#dbg input { flex: none; width: 14px; height: 14px; margin: 0; }
#dbg button, #dbg select { font: inherit; color: inherit; background: #2b3b44; border: 1px solid #43565f; border-radius: 3px; padding: 3px 7px; cursor: pointer; }
#dbg select { width: 100%; margin: 6px 0; }
#dbg .acts { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0; }
#dbg pre { margin: 6px 0; font: 12px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; }
#dbg a { color: #3ec1ff; }`;
const SWITCHES: [string, string][] = [['god', 'Bất tử'], ['ammo', 'Đạn vô hạn'], ['cd', 'Kỹ năng không hồi'], ['freeze', 'Bot đứng yên'], ['endless', 'Trận không kết thúc'], ['hit', 'Hiện vùng trúng đạn'], ['solid', 'Hiện khối va chạm']];
const SERVER = ['god', 'ammo', 'cd', 'freeze', 'endless'];

export function attach(g: Game) {
  const m = g.match as unknown as Inside, scene = g.world.scene, on: Record<string, boolean> = {};
  const q = new URLSearchParams(location.search);
  for (const k of load('ss.debug').split(',')) if (k) on[k] = true;
  let trying = q.get('try') ?? '';
  if (trying && !Object.hasOwn(AGENTS, trying)) trying = '';
  if (trying) on.freeze = on.endless = true;

  const style = document.createElement('style'), box = document.createElement('section'), head = document.createElement('header'), acts = document.createElement('div'), pick = document.createElement('select'), text = document.createElement('pre'), shut = document.createElement('button'), back = document.createElement('a');
  style.textContent = CSS;
  box.id = 'dbg';
  acts.className = 'acts';
  pick.setAttribute('aria-label', 'Đổi nhân vật ngay');
  shut.textContent = 'F2';
  Object.assign(back, { href: '/dev/', textContent: 'Về trang công cụ' });
  head.append('Debug', shut);
  box.append(head);
  const toggle = () => { box.classList.toggle('shut'); };
  shut.onclick = toggle;

  const push = () => g.net.send({ t: 'dbg', set: Object.fromEntries(SERVER.map((k) => [k, !!on[k]])) });
  const act = (what: string, more = {}) => g.net.send({ t: 'dbg', do: what, ...more });
  for (const [id, name] of SWITCHES) {
    const l = document.createElement('label'), i = document.createElement('input');
    Object.assign(i, { type: 'checkbox', checked: !!on[id], onchange: () => { on[id] = i.checked; save('ss.debug', Object.keys(on).filter((k) => on[k]).join()); push(); i.blur(); } });
    l.append(i, name);
    box.append(l);
  }
  const button = (name: string, f: () => void) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => { f(); b.blur(); }; acts.append(b); };
  button('Kéo địch tới (F3)', () => act('front'));
  button('Địch quay lưng (F6)', () => act('backs'));
  button('Bị bot kết liễu', () => act('seized'));
  button('Hồi máu (F4)', () => act('heal'));
  button('Đầy chiêu cuối', () => act('ult'));
  button('Hạ hết địch', () => act('kill'));
  button('Thêm bot', () => g.net.send({ t: 'bot', add: true }));
  button('Bớt bot', () => g.net.send({ t: 'bot' }));
  pick.add(new Option('Đổi nhân vật ngay…', ''));
  for (const [id, a] of Object.entries(AGENTS)) pick.add(new Option(a.name, id));
  pick.onchange = () => { if (pick.value) swap(pick.value); pick.value = ''; pick.blur(); };
  head.after(text);
  box.append(acts, pick, back);
  document.head.append(style);
  document.body.append(box);
  addEventListener('keydown', (e) => {
    const f = { F2: toggle, F3: () => act('front'), F4: () => act('heal'), F6: () => act('backs') }[e.code];
    if (!f || e.altKey || e.ctrlKey) return;
    e.preventDefault();
    if (!e.repeat) f();
  });

  // The game asks before leaving a match; here that would stop every reload after a code change.
  addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), { capture: true });

  /* ---------- The shooting range, in the test map only ---------- */
  let range: Range | null = null, toLine = q.has('range'), own: { id: string; weapons: string[] } | null = null;
  /** Everything here asks AGENTS which guns somebody carries, so another gun is put in there for as long as it is held. */
  const arm = (gun: string) => {
    if (own) { AGENTS[own.id].weapons = own.weapons; own = null; }
    const a = g.players.get(g.me())?.agent;
    if (!a) return;
    if (gun) { own = { id: a, weapons: AGENTS[a].weapons }; AGENTS[a].weapons = [gun, own.weapons[1]]; }
    m.vm.agent = '';
    m.dropFigure();
  };
  const stand = () => { act('stand'); m.yaw = STAND.yaw; m.pitch = 0; };
  const swap = (id: string) => {
    if (id === 'robot') { location.href = '/?try=robot&range'; return; }
    arm('');
    range?.gun('');
    act('agent', { agent: id });
  };
  const setUp = () => new Range(scene, {
    stand, cone: () => m.spread(), gun: () => WEAPONS[m.wid],
    who: { list: [...Object.entries(AGENTS).map(([id, a]) => [id, a.name] as [string, string]), ['robot', MEOWCHANIC.name]], now: () => g.players.get(g.me())?.agent ?? '', pick: swap },
    guns: { list: [['', 'Của nhân vật'], ...Object.entries(WEAPONS).filter(([id]) => id !== 'beam' && id !== 'blade').map(([id, w]) => [id, w.name] as [string, string])], pick: (id) => { arm(id); act('gun', { gun: id }); } },
  });
  const send = g.net.send.bind(g.net);
  g.net.send = (msg: Parameters<Net['send']>[0]) => {
    const s = msg as { t: string; o: number[]; d: number[][] };
    if (range && s.t === 'shoot' && g.room().map === 'yard') range.shot(s.o, s.d);
    return send(msg);
  };

  /* ---------- Straight into a practice match ---------- */
  g.net.on('welcome', () => {
    push();
    if (!trying) return;
    trying = '';
    const n = Math.max(0, Math.min(11, Number(q.get('bots') ?? 3) || 0));
    for (let i = 0; i < n; i++) g.net.send({ t: 'bot', add: true });
    g.net.send({ t: 'start' });
  });
  const open = g.net.onOpen;
  g.net.onOpen = () => {
    open();
    const map = q.get('map') ?? '';
    if (trying) g.net.send({ t: 'join', name: load('ss.name') || 'Dev', agent: trying, mode: q.get('mode') === 'guns' ? 'guns' : 'tdm', map: Object.hasOwn(g.MAPS, map) ? map : 'toscana_blocks' });
  };

  /* ---------- Every frame ---------- */
  const marks = new Map<number, ReturnType<typeof hitboxes>>();
  let walls: THREE.LineSegments | null = null, drawn: unknown = null, last = performance.now(), frames = 0, fps = 0;
  const drop = (id: number) => {
    marks.get(id)?.group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    marks.get(id)?.group.removeFromParent();
    marks.delete(id);
  };
  const frame = () => {
    requestAnimationFrame(frame);
    const live = g.match.active, self = g.players.get(g.me());
    box.hidden = !live;
    frames++;
    for (const id of [...marks.keys()]) if (!live || !on.hit || !m.remotes.has(id)) drop(id);
    const list = live && on.solid ? BOXES : null;
    if (list !== drawn) {
      walls?.geometry.dispose();
      walls?.removeFromParent();
      walls = list && boxLines((list as { min: number[]; max: number[] }[]).map((b) => ({ min: b.min, max: b.max, color: 0x7dffb0 })));
      if (walls) scene.add(walls);
      drawn = list;
    }
    const there = live && !!self && g.room().map === 'yard';
    if (range) range.el.hidden = !there;
    if (!live && own) { arm(''); range?.gun(''); }
    if (!live || !self) return;
    if (there && !range) range = setUp();
    if (there && toLine && m.alive) { toLine = false; stand(); }
    if (m.alive) {
      if (on.ammo) { m.ammo = AGENTS[self.agent].weapons.map((w) => WEAPONS[w].mag); m.nades = nadeCount(self.agent); }
      if (on.cd) m.readyAt = [0, 0, 0, 0];
    }
    if (on.hit) for (const [id, o] of m.remotes) {
      let b = marks.get(id);
      if (!b) { marks.set(id, (b = hitboxes())); scene.add(b.group); }
      b.group.visible = !o.dead && o.s.root.visible;
      b.group.position.set(o.x, o.y, o.z);
      b.group.rotation.y = o.yaw;
      b.pose((o.s as unknown as { agent: string }).agent, o);
    }
    const now = performance.now();
    if (now - last < 400) return;
    fps = Math.round((frames * 1000) / (now - last));
    last = now;
    frames = 0;
    if (there) range?.update();
    const i = g.renderer.info, f = (v: number) => v.toFixed(2), deg = (v: number) => Math.round((v * 180) / Math.PI);
    text.textContent = `${fps} fps, ping ${Math.round(g.net.ping)} ms\nĐồ hoạ ${g.quality.level}, ${Math.round(g.quality.scale * 100)}%\nLệnh vẽ ${i.render.calls}\nTam giác ${i.render.triangles.toLocaleString('vi')}\nTexture ${i.memory.textures}, geo ${i.memory.geometries}\nVị trí ${f(m.p.x)} ${f(m.p.y)} ${f(m.p.z)}\nHướng ${deg(m.yaw)}°, ngẩng ${deg(m.pitch)}°\nMap ${g.room().map}, bot ${[...g.players.values()].filter((p) => p.bot).length}`;
  };
  frame();
}
