import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/900';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { sound } from './audio';
import { AGENTS, FOE, LIMITS, OWN, TEAMS } from './defs';
import { url } from './files';
import { Hud } from './hud';
import { LiveLink } from './live';
import { Match, type Player, type RoomInfo } from './match';
import { Net } from './net';
import { LEVELS, Quality } from './quality';
import { MAPS, MAP_IDS } from '../shared/maps.js';
import { loadGuns } from './guns';
import { Soldier, loadAgents } from './soldier';
import { Stage } from './stage';
import { load, save } from './store';
import { Ui } from './ui';
import { MAP_INFO, World } from './world';

const canvas = document.getElementById('view') as HTMLCanvasElement;
/** The artifact build has no server: players connect through the page itself. */
const LIVE = import.meta.env.MODE === 'artifact';
const IDS = Object.keys(AGENTS);

async function boot() {
  const note = document.getElementById('boot'), guns = loadGuns((k) => { if (note) note.textContent = `Đang tải vũ khí ${Math.round(k * 100)}%`; });
  // Lettering is painted onto textures, so the fonts must be in memory first.
  await Promise.all(['900 100px "Big Shoulders Display"', '700 40px "Big Shoulders Display"'].map((f) => document.fonts.load(f, 'Voi Thép Đội Đỏ ừ')));

  const quality = new Quality();
  // Smoothing on the canvas itself only matters at the lowest level, which draws straight to it.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.level === 'low', powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;

  const faces = Object.fromEntries(IDS.map((id) => [id, url(`agents/${id}_face.webp`)]));
  const world = new World(renderer, quality), stage = new Stage(world), net = LIVE ? new Net(() => new LiveLink()) : new Net(), hud = new Hud(faces);

  let me = 0, first = true, wantBots = 0, left = false, ready = false;
  let room: RoomInfo = { code: '', mode: 'tdm', map: MAP_IDS[0], phase: 'none', host: 0, score: { red: 0, blue: 0 }, left: 0, limit: 40 };
  let endAt = 0;
  const players = new Map<number, Player>();
  const list = () => [...players.values()];

  await guns;
  const match = new Match(world, net, hud, (id) => players.get(id), () => me, () => room);
  match.everyone = list;

  const ui = new Ui({
    pick(id) {
      save('ss.agent', id);
      if (room.phase === 'none') { ui.picked(id); showHome(); return; }
      if (room.phase === 'play') ui.picked(id); else ui.agent = id;
      net.send({ t: 'agent', agent: id });
    },
    rename(n) { save('ss.name', n); },
    map(id) { save('ss.map', id); scenery(id); },
    create(mode) { save('ss.mode', mode); join({ mode, map: ui.map }); },
    join(code) { join({ code }); },
    practice(mode) { save('ss.mode', mode); wantBots = mode === 'squad' ? 9 : 7; join({ mode, map: ui.map }); },
    send: (m) => net.send(m),
    leave() { left = true; document.exitPointerLock(); net.leave(); },
    resume() { lock(true); if (load('ss.full') === '1' && !document.fullscreenElement) void full(); },
    autoFull(on) { save('ss.full', on ? '1' : ''); },
    getAutoFull: () => load('ss.full') === '1',
    full,
    sens(v) { match.sens = v; save('ss.sens', String(v)); },
    getSens: () => match.sens,
    quality(v) { quality.choose(v); },
    getQuality: () => (quality.auto ? 'auto' : quality.level),
    fps(on) { save('ss.fps', on ? '1' : ''); ui.showFps(on); },
    getFps: () => load('ss.fps') === '1',
  }, faces);
  const kept = { agent: load('ss.agent'), map: load('ss.map'), mode: load('ss.mode') };
  if (kept.agent in AGENTS) ui.agent = kept.agent;
  if (kept.map in MAP_INFO) ui.map = kept.map;
  if (kept.mode in LIMITS) ui.mode = kept.mode;
  ui.name = load('ss.name');
  ui.live = LIVE;
  ui.showFps(load('ss.fps') === '1');
  match.boardNode = () => ui.board(room, list(), me);
  note?.remove();
  document.getElementById('ui')!.prepend(hud.root);

  const join = (o: { mode?: string; map?: string; code?: string }) => net.send({ t: 'join', name: ui.name, agent: ui.agent, ...o });

  /* ---------- Scenery ---------- */

  let wanted = '';
  /** Brings in a map. The cover shows only when there is nothing to look at, or a match is waiting for it. */
  async function scenery(id: string) {
    if (wanted === id) return;
    wanted = id;
    const show = (k: number) => { if (wanted === id && (!world.id || room.phase === 'play')) ui.loading(id, k); };
    show(0);
    try {
      if (!(await world.load(id, (k) => show(k * 0.9))) || wanted !== id) return;
      warm();
      ui.loading(null);
    } catch (e) {
      console.error(e);
      if (wanted === id) { wanted = ''; ui.failed(() => scenery(id)); }
    }
  }
  /** Draws one of everything once, so nothing has to be prepared in the middle of a fight. */
  function warm() {
    if (!world.id) return;
    const g = match.things.sample(), at = world.stage, s = new Soldier(ui.agent, FOE), cam = stage.camera;
    g.position.copy(at);
    s.root.position.copy(at);
    s.reveal(true);
    g.traverse((o) => { o.frustumCulled = false; });
    world.scene.add(g, s.root);
    if (!cam.position.lengthSq()) stage.update(0.016);
    world.update(cam);
    // Changing the quality comes through here too, and in a match the hands are already those of whoever is playing.
    if (!match.active) match.vm.setAgent(ui.agent);
    draw(cam, true);
    g.removeFromParent();
    s.dispose();
    renderer.info.reset();
  }

  function showHome() {
    match.stop();
    stage.set([{ key: 'me', agent: ui.agent, tint: 0, label: '' }], 'solo');
    if (ready) scenery(ui.map);
  }
  const tintOf = (p: Player) => (p.id === me || (room.mode !== 'ffa' && p.team === players.get(me)?.team) ? OWN : FOE);
  function showLobby() {
    match.stop();
    scenery(room.map);
    const own = players.get(me)!.team;
    stage.set(list().sort((a, b) => Number(b.team === own) - Number(a.team === own)).map((p) => ({ key: `p${p.id}`, agent: p.next, tint: tintOf(p), label: p.name })), 'line');
    ui.lobby(room, list(), me);
  }
  function showDraft() {
    match.stop();
    scenery(room.map);
    stage.set([{ key: 'me', agent: players.get(me)!.next, tint: 0, label: '' }], 'solo');
    ui.draft(room, list(), me);
  }
  const refresh = () => { if (room.phase === 'lobby') showLobby(); if (room.phase === 'pick') showDraft(); };
  function enterMatch() {
    stage.clear();
    ui.play();
    wanted = world.id === room.map ? wanted : '';
    scenery(room.map);
    match.start();
    first = true;
    match.paused = document.pointerLockElement !== canvas;
    if (match.paused) lock();
  }

  /* Pointer lock doubles as the pause switch: no lock, no game input. */
  let pressed = false;
  function lock(click = false) {
    pressed = click;
    sound.unlock();
    const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    p?.catch?.(() => { if (ui.inMatch) openMenu(); });
  }
  document.addEventListener('pointerlockerror', () => { if (ui.inMatch) openMenu(); });
  function openMenu() {
    match.paused = true;
    ui.pause(players.get(me)?.next ?? ui.agent, first, {
      refused: pressed,
      ends: LIVE && room.host === me && list().some((p) => !p.bot && p.id !== me),
      fixed: room.mode === 'squad',
    });
    pressed = false;
  }
  document.addEventListener('pointerlockchange', () => {
    if (!ui.inMatch) return;
    if (document.pointerLockElement === canvas) { match.paused = false; first = pressed = false; ui.unpause(); } else openMenu();
  });
  /** Full screen also lets the game keep Ctrl+W to itself, where the browser allows that. */
  async function full() {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      await document.documentElement.requestFullscreen();
      await (navigator as unknown as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.([...'QWERTASDFGZXCVBN'].map((c) => `Key${c}`).concat('Digit1', 'Digit2', 'Tab', 'F5'));
    } catch { /* not offered here */ }
  }
  // Ctrl is the crouch key, so Ctrl+R and the like must not touch the page from the moment a room is joined, menus included. Browsers never hand over Ctrl+W, T and N outside full screen.
  addEventListener('keydown', (e) => {
    if (room.phase === 'none' || e.target instanceof HTMLInputElement) return;
    const tools = e.shiftKey && ['KeyI', 'KeyJ', 'KeyC'].includes(e.code);
    if (((e.ctrlKey || e.metaKey) && !tools) || (e.code === 'F5' && match.active && !match.paused)) e.preventDefault();
  }, true);
  // Crouching with Ctrl while walking with W is also "close tab" on Windows; ask before leaving a match.
  addEventListener('beforeunload', (e) => { if (match.active) e.preventDefault(); });

  /* ---------- Room events ---------- */

  const applyRoom = (r: RoomInfo) => {
    const was = room.phase;
    room = r;
    match.score = r.score;
    match.endsAt = net.now() + r.left;
    if (r.phase === 'pick' && was !== 'pick') document.exitPointerLock();
    if (r.phase === 'play' && was !== 'play') enterMatch(); else refresh();
  };
  net.on('rooms', (m) => { ui.lan = m.lan; ui.listRooms(m.rooms, m.net); });
  net.on('err', (m) => { wantBots = 0; ui.error(m.msg); sound.deny(); });
  net.on('welcome', (m) => {
    me = m.id;
    players.clear();
    for (const p of m.players as Player[]) players.set(p.id, p);
    applyRoom(m.room);
    for (const e of m.ents) match.things.add({ t: 'ea', e }, e.by !== me && (m.room.mode === 'ffa' || e.team !== players.get(me)!.team));
    if (wantBots) {
      for (let i = 0; i < wantBots; i++) net.send({ t: 'bot', add: true });
      wantBots = 0;
      net.send({ t: 'start' });
    }
  });
  net.on('room', (m) => applyRoom(m.room));
  net.on('pj', (m) => { players.set(m.p.id, m.p); refresh(); });
  net.on('pu', (m) => {
    // Agents shown in a running match change on respawn, not when picked.
    const old = players.get(m.p.id);
    if (old) Object.assign(old, m.p); else players.set(m.p.id, m.p);
    refresh();
  });
  net.on('pl', (m) => { players.delete(m.id); match.forget(m.id); refresh(); });
  net.on('board', (m) => {
    room.score = match.score = m.score;
    for (const [id, k, d, a] of m.ps) { const p = players.get(id); if (p) Object.assign(p, { k, d, a }); }
  });
  net.on('end', (m) => {
    room = m.room;
    endAt = net.now() + room.left;
    match.stop();
    match.paused = true;
    const mine = players.get(me)!, ffa = room.mode === 'ffa', win = ffa ? m.winner === me : m.winner === mine.team;
    ui.end(room, list(), me, m.winner === 'draw' ? 'Hoà' : win ? 'Chiến thắng' : ffa ? `${players.get(m.winner)?.name ?? ''} thắng` : `${TEAMS[m.winner]} thắng`);
    document.exitPointerLock();
    stage.set((m.top as number[]).map((id) => players.get(id)).filter((p): p is Player => !!p).map((p) => ({ key: `p${p.id}`, agent: p.agent, tint: tintOf(p), label: `${p.name}: ${p.k}` })), 'podium');
    sound.fanfare(win);
  });

  let poll = 0;
  net.onOpen = () => {
    room = { ...room, phase: 'none' };
    players.clear();
    left = false;
    stage.clear();
    ui.home();
    showHome();
    net.send({ t: 'rooms' });
    clearInterval(poll);
    poll = window.setInterval(() => { if (room.phase === 'none') net.send({ t: 'rooms' }); }, 2500);
  };
  net.onClose = () => {
    match.stop();
    if (!left) { document.exitPointerLock(); ui.play(); ui.lost(); }
    setTimeout(() => net.connect(), left ? 0 : 1500);
  };

  /* ---------- Drag to rotate ---------- */
  let drag = false;
  canvas.addEventListener('pointerdown', () => { drag = true; });
  addEventListener('pointerup', () => { drag = false; });
  addEventListener('pointermove', (e) => { if (drag && !match.active) stage.rotate(e.movementX); });

  /* ---------- Rendering ---------- */

  let composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null;
  const main = new RenderPass(world.scene, stage.camera), gun = new RenderPass(match.vm.scene, match.vm.camera), output = new OutputPass();
  gun.clear = false;
  gun.clearDepth = true;
  /** Low quality draws straight to the screen; the others go through a buffer with a wider range of light. */
  function pipeline() {
    composer?.dispose();
    bloom?.dispose();
    composer = bloom = null;
    const { post, bloom: glow } = quality.spec;
    if (!post) return;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: post }));
    composer.addPass(main);
    composer.addPass(gun);
    if (glow) composer.addPass((bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.1)));
    composer.addPass(output);
  }
  function draw(cam: THREE.PerspectiveCamera, arms: boolean) {
    if (composer) {
      main.camera = cam;
      gun.enabled = arms;
      composer.render();
      return;
    }
    renderer.setRenderTarget(null);
    renderer.render(world.scene, cam);
    if (!arms) return;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(match.vm.scene, match.vm.camera);
    renderer.autoClear = true;
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(quality.scale);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(quality.scale);
    composer?.setSize(w, h);
    for (const c of [stage.camera, match.camera, match.vm.camera]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }
  quality.onScale = resize;
  quality.onLevel = async () => {
    pipeline();
    resize();
    if (!world.id) return;
    await world.dress();
    world.relight();
    warm();
  };
  addEventListener('resize', resize);
  pipeline();
  resize();

  let last = performance.now(), frames = 0, since = last;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw);
    last = now;
    if (!world.id) return;
    frames++;
    if (now - since > 500) { ui.fps(Math.round((frames * 1000) / (now - since)), `${LEVELS[quality.level].name.toLowerCase()} ${Math.round(quality.scale * 100)}%`); frames = 0; since = now; }
    quality.frame(raw);
    renderer.info.reset();
    if (match.active) {
      match.update(dt);
      draw(match.camera, match.vm.visible);
      return;
    }
    stage.update(dt);
    ui.names(stage.labels());
    if (room.phase === 'end') ui.endCount((endAt - net.now()) / 1000);
    if (room.phase === 'pick') ui.draftCount((match.endsAt - net.now()) / 1000);
    draw(stage.camera, false);
  });
  if (import.meta.env.DEV) {
    const ss = { match, net, stage, world, players, quality, room: () => room, me: () => me, renderer, MAPS };
    Object.assign(window, { ss });
    (await import('../dev/debug')).attach(ss);
  }

  /* ---------- First load: one map and one agent, the rest while the menu is open ---------- */
  await loadAgents([ui.agent], () => {}).catch(() => {});
  ready = true;
  net.connect();
  await scenery(ui.map);
  for (const id of IDS) { await loadAgents([id]).catch((e) => console.warn(String(e))); await new Promise((f) => setTimeout(f, 60)); }
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('ui')!.textContent = 'Trình duyệt không khởi động được đồ hoạ 3D. Hãy dùng Chrome hoặc Edge bản mới và bật tăng tốc phần cứng.';
});
