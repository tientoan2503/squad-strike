// The test panel (dev/panel.ts) in a real match. src/main.ts loads it on the dev server only; the switches are carried out by server/debug.js.
// /?try=loi&map=dunes&bots=3 goes straight into a practice match, on Toscana khối unless it says otherwise.
import * as THREE from 'three';
import { BOXES } from '../shared/map.js';
import { AGENTS, WEAPONS, nadeCount } from '../src/core/defs';
import { loadAgents } from '../src/characters/kit';
import { whenSleeves } from '../src/characters/sleeves';
import { load } from '../src/core/store';
import type { Match, Player, RoomInfo } from '../src/match/match';
import type { Net } from '../src/net/net';
import type { Quality } from '../src/render/quality';
import type { World } from '../src/world/world';
import { afterMatch } from './aftermatch';
import { Panel, leaveSpot, takeSpot, testMap } from './panel';
import { Range, STAND } from './range';
import { boxLines, hitboxes } from './shapes';
import { celebrate } from './siuu';
import { onTrial } from './trials';

const SERVER = ['god', 'ammo', 'cd', 'freeze', 'endless'];

interface Game { match: Match; net: Net; world: World; players: Map<number, Player>; quality: Quality; room: () => RoomInfo; me: () => number; renderer: THREE.WebGLRenderer; MAPS: object }
/** Private parts of the match that the panel reads or tops up. */
interface Inside {
  wid: string; ads: number; grip: { held: number }; spread(): number; dropFigure(): void; vm: { agent: string };
  p: THREE.Vector3; yaw: number; pitch: number; alive: boolean; ammo: number[]; nades: number; readyAt: number[];
  remotes: Map<number, { x: number; y: number; z: number; yaw: number; f: number; pitch: number; dead: boolean; s: { root: THREE.Object3D } }>;
}

export function attach(g: Game) {
  afterMatch(g.net, () => (g.room() as RoomInfo & { code: string }).code);
  const m = g.match as unknown as Inside, scene = g.world.scene, q = new URLSearchParams(location.search);
  let trying = q.get('try') ?? '';
  if (trying && !Object.hasOwn(AGENTS, trying)) trying = '';
  /** Those on trial are not among the files the game fetches by itself. */
  const fetched = (id: string) => (onTrial(id) ? Promise.all([loadAgents([id]), whenSleeves(id)]).then(() => {}, (e) => console.error(e)) : Promise.resolve());
  const push = () => g.net.send({ t: 'dbg', set: { ...Object.fromEntries(SERVER.map((k) => [k, !!on[k]])), trial: q.get('gun') ?? '' } });
  const act = (what: string, more = {}) => g.net.send({ t: 'dbg', do: what, ...more });
  const siuu = celebrate(g.match, (at) => act('siuu', { at }));
  const panel = new Panel({
    who: trying, set: push, pick: (id) => { void swap(id); },
    arm: (id) => { arm(id); act('gun', { gun: id }); range?.clear(); },
    act: (what) => { if (what === 'more') g.net.send({ t: 'bot', add: true }); else if (what === 'less') g.net.send({ t: 'bot' }); else act(what); },
  }, !!trying), { on, el: box } = panel;

  // The game asks before leaving a match; here that would stop every reload after a code change.
  addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), { capture: true });

  /* ---------- The shooting range, in the test map only ---------- */
  let range: Range | null = null, spot = q.get('map') === 'yard' ? takeSpot() : null, toLine = q.has('range') || q.has('dark'), own: { id: string; weapons: string[] } | null = null;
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
  const swap = async (id: string) => {
    if (id === 'robot') { if (g.room().map === 'yard' && m.alive) leaveSpot({ p: m.p.toArray(), yaw: m.yaw, pitch: m.pitch }); location.href = testMap(id); return; }
    await fetched(id);
    arm('');
    panel.own();
    act('agent', { agent: id });
    range?.clear();
  };
  const setUp = () => new Range(g.world, { stand, cone: () => m.spread(), gun: () => WEAPONS[m.wid] });
  const send = g.net.send.bind(g.net);
  g.net.send = (msg: Parameters<Net['send']>[0]) => {
    const s = msg as { t: string; o: number[]; d: number[][] };
    if (range && s.t === 'shoot' && g.room().map === 'yard') range.shot(s.o, s.d);
    // For the gun monitor (dev/monitor.js): the server cannot see these two.
    if (s.t === 'shoot') send({ t: 'dbg', do: 'shot', a: +m.ads.toFixed(2), h: +m.grip.held.toFixed(2) });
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
    if (trying) void fetched(trying).then(() => g.net.send({ t: 'join', name: load('ss.name') || 'Dev', agent: trying, mode: q.get('mode') === 'guns' ? 'guns' : 'tdm', map: Object.hasOwn(g.MAPS, map) ? map : 'toscana_blocks' }));
  };

  /* ---------- Every frame ---------- */
  const marks = new Map<number, ReturnType<typeof hitboxes>>();
  let mine: ReturnType<typeof hitboxes> | null = null;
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
    if (!live && own) { arm(''); panel.own(); }
    if (siuu.dead || (!live && siuu.now)) siuu.stop();
    if (!live || !self) return;
    if (there && !range) { range = setUp(); if (q.has('dark')) range.dark(true); }
    if (there && m.alive && (spot || toLine)) {
      if (spot) { act('stand', { at: spot.p }); m.yaw = spot.yaw; m.pitch = spot.pitch; } else stand();
      spot = null;
      toLine = false;
    }
    panel.now(self.agent);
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
    // His own, while he can see himself celebrate.
    if (on.hit && siuu.over) {
      if (!mine) scene.add((mine = hitboxes()).group);
      mine.group.position.copy(m.p);
      mine.group.rotation.y = m.yaw;
      mine.pose(self.agent, { f: 0, over: siuu.over });
    }
    // Not once the camera is back in his head.
    if (mine) mine.group.visible = !!on.hit && !!siuu.over && Math.hypot(g.match.camera.position.x - m.p.x, g.match.camera.position.z - m.p.z) > 0.6;
    const now = performance.now();
    if (now - last < 400) return;
    fps = Math.round((frames * 1000) / (now - last));
    last = now;
    frames = 0;
    if (there) range?.update();
    const i = g.renderer.info, f = (v: number) => v.toFixed(2), deg = (v: number) => Math.round((v * 180) / Math.PI);
    panel.say(`${fps} fps, ping ${Math.round(g.net.ping)} ms\nĐồ hoạ ${g.quality.level}, ${Math.round(g.quality.scale * 100)}%\nLệnh vẽ ${i.render.calls}\nTam giác ${i.render.triangles.toLocaleString('vi')}\nTexture ${i.memory.textures}, geo ${i.memory.geometries}\nVị trí ${f(m.p.x)} ${f(m.p.y)} ${f(m.p.z)}\nHướng ${deg(m.yaw)}°, ngẩng ${deg(m.pitch)}°\nMap ${g.room().map}, bot ${[...g.players.values()].filter((p) => p.bot).length}`);
  };
  frame();
}
