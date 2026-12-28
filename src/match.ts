import * as THREE from 'three';
import { BOXES, lineOfSight, moveBody, overlaps, rayShield, rayWorld, useMap } from '../shared/map.js';
import { rayPlayer } from '../shared/hit.js';
import { sound } from './audio';
import { AGENTS, F, FOE, MOVE, OWN, PLAYER, SHIELD, WEAPONS, boost, nadeCount } from './defs';
import { load } from './store';
import { landing, momentum, type Hit } from './fall';
import { Fx } from './fx';
import type { Hud, Tag } from './hud';
import type { Blip } from './minimap';
import type { Msg, Net } from './net';
import { OwnBody } from './ownbody';
import { Soldier } from './soldier';
import { Things } from './things';
import { CASTS, ViewModel } from './viewmodel';
import { newProbe, type World } from './world';

export interface Player { id: number; name: string; agent: string; next: string; team: string; bot: boolean; alive: boolean; locked: boolean; k: number; d: number; a: number }
export interface RoomInfo { code: string; mode: string; map: string; phase: string; host: number; score: { red: number; blue: number }; left: number; limit: number }

/** Others are drawn slightly in the past. The delay grows when updates arrive late. */
const INTERP = { min: 100, max: 350 };
const FOV = 74;
/** Good effects shown above the skills. */
const GOOD: Record<string, string> = { adrenaline: 'Adrenaline', storm: 'Cuồng lôi', warcry: 'Trống trận', pierce: 'Xuyên phá', bulwark: 'Thành đồng', cloak: 'Tàng hình' };
const BAD = ['blind', 'lock', 'daze', 'dark', 'slow'];
/** Short numbers keep messages small. */
const brief = (a: number[]) => a.map((v) => Math.round(v * 1e4) / 1e4);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type V3 = [number, number, number];
const arr = (v: THREE.Vector3) => v.toArray() as V3;
const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Remote { s: Soldier; x: number; y: number; z: number; yaw: number; pitch: number; f: number; hp: number; walked: number; ground: number; seen: boolean; dead: boolean; vy: number }
type Row = [number, number, number, number, number, number, number, number, number];

/** Everything that happens between "start" and the end screen. */
export class Match {
  fx: Fx;
  things: Things;
  vm: ViewModel;
  /** The player's own belly and legs. */
  own = new OwnBody();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 900);
  sens = Number(load('ss.sens') || 1);
  active = false;
  /** Set while a menu covers the game, so keys and mouse are ignored. */
  paused = true;
  endsAt = 0;
  score = { red: 0, blue: 0 };

  private remotes = new Map<number, Remote>();
  private snaps: { now: number; ps: Map<number, Row> }[] = [];
  private interp = INTERP.min; private late = 0;
  private keys = new Set<string>();
  private fireHeld = false;
  private firePressed = false;
  private aimHeld = false;

  private p = V(); private v = V();
  private yaw = 0; private pitch = 0;
  /** How far recoil has thrown the view, where it is heading, and how many shots into the burst we are. */
  private rec = { x: 0, y: 0 }; private recTo = { x: 0, y: 0 }; private burst = 0; private sway = 0;
  private eye = PLAYER.eye;
  /** How far the camera still trails behind a step the feet have taken. */
  private stepLag = 0;
  private ads = 0; private sprint = 0; private crouched = false; private ground = true;
  private slideT = 0; private dashT = 0; private hoverT = 0;
  private pull: { to: THREE.Vector3; until: number; stuck: number } | null = null;
  private walked = 0;
  private seq = 0; private sentAt = 0;
  private hp = 100; private armor = 0; private alive = false; private feet = 0;
  private slot = 0; private ammo = [0, 0]; private nades = 0; private reloadAt = 0; private boltAt = 0;
  private nextShot = 0; private heat = 0;
  private readyAt = [0, 0, 0, 0]; private asked = [0, 0, 0, 0]; private rang = [true, true, true, true];
  private charge = 0;
  private buffs = new Map<string, number>();
  private ills = new Map<string, { until: number; dur: number }>();
  private marks = new Map<number, number>();
  private pings = new Map<number, number>();
  private killer = 0; private respawnAt = 0; private diedAt = 0;
  private lookX = 0; private lookY = 0;
  private time = 0; private gloom = 0;
  private corpse: Soldier | null = null;
  private light = newProbe(); private mine = newProbe(); private sunny = 1;
  private aimed = { id: 0, until: 0 };

  constructor(private world: World, private net: Net, private hud: Hud, private who: (id: number) => Player | undefined, private me: () => number, private room: () => RoomInfo) {
    this.fx = new Fx(world.scene);
    this.things = new Things(world, this.fx, () => net.now());
    this.vm = new ViewModel(world.scene.environment);
    this.own.root.visible = false;
    world.scene.add(this.own.root);
    world.onEnv = (t, k) => { this.vm.scene.environment = t; this.vm.scene.environmentIntensity = k; };
    hud.foe = (id) => this.hostile(id);
    this.listen();
    this.bind();
  }

  private get self() { return this.who(this.me())!; }
  private get agent() { return AGENTS[this.self.agent]; }
  private get wid() { return this.agent.weapons[this.slot]; }
  hostile(id: number) { return id !== this.me() && (this.room().mode === 'ffa' || this.who(id)?.team !== this.who(this.me())?.team); }
  private has(id: string) { return (this.buffs.get(id) ?? 0) > this.net.now(); }
  private ill(id: string) { return (this.ills.get(id)?.until ?? 0) > this.net.now(); }
  private boost(stat: 'speed' | 'rate' | 'reload') { return boost([...this.buffs.keys()].filter((id) => this.has(id)), stat); }
  private eyePos() { return V(this.p.x, this.p.y + this.eye, this.p.z); }
  private get aimPitch() { return Math.max(-1.52, Math.min(1.52, this.pitch + this.rec.y)); }
  private get aimYaw() { return this.yaw + this.rec.x; }
  private forward() { return V(0, 0, -1).applyEuler(new THREE.Euler(this.aimPitch, this.aimYaw, 0, 'YXZ')); }

  start() {
    this.stop();
    this.active = true;
    useMap(this.room().map, this.things.solids);
    this.hud.map.set(this.room().map);
    this.hud.reset();
    this.hud.show(true);
  }
  stop() {
    this.active = false;
    this.alive = false;
    this.own.root.visible = false;
    for (const r of this.remotes.values()) r.s.dispose();
    this.remotes.clear();
    this.dropCorpse();
    this.snaps = [];
    this.marks.clear();
    this.pings.clear();
    this.buffs.clear();
    this.ills.clear();
    this.things.clear();
    this.fx.clear();
    this.hud.show(false);
    this.keys.clear();
    this.fireHeld = this.aimHeld = false;
    this.pull = null;
    if (this.world.info) this.weather(null);
  }
  private dropCorpse() { this.corpse?.dispose(); this.corpse = null; }
  forget(id: number) { this.remotes.get(id)?.s.dispose(); this.remotes.delete(id); }

  /* ---------- Input ---------- */

  private bind() {
    const canvas = document.getElementById('view')!;
    addEventListener('keydown', (e) => {
      if (!this.active || this.paused) return;
      // Ctrl is the crouch key, so browser shortcuts such as Ctrl+S or Ctrl+D must not fire while playing.
      if (e.ctrlKey || ['Tab', 'Space', 'F1', 'Quote', 'Slash', 'ControlLeft', 'AltLeft'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyM') this.hud.map.toggle();
      if (!this.alive) return;
      const skill = ['KeyQ', 'KeyE', 'KeyC', 'KeyX'].indexOf(e.code);
      if (skill >= 0) this.useSkill(skill);
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyG') this.throwNade();
      if (e.code === 'Digit1') this.switchTo(0);
      if (e.code === 'Digit2') this.switchTo(1);
      if (CROUCH.includes(e.code)) this.trySlide();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fireHeld = this.aimHeld = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.paused) return;
      if (e.button === 0) { this.fireHeld = true; this.firePressed = true; }
      if (e.button === 2) this.aimHeld = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.fireHeld = false;
      if (e.button === 2) this.aimHeld = false;
    });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('wheel', (e) => {
      if (!this.active || this.paused) return;
      e.preventDefault(); // Ctrl with the wheel would zoom the page.
      if (this.alive && Math.abs(e.deltaY) > 3) this.switchTo(1 - this.slot);
    }, { passive: false });
    addEventListener('mousemove', (e) => {
      if (!this.active || this.paused || document.pointerLockElement !== canvas) return;
      // Some browsers report a huge jump right after locking the pointer.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.look(e.movementX, e.movementY);
    });
  }
  look(dx: number, dy: number) {
    const k = 0.0021 * this.sens * Math.pow(this.camera.fov / FOV, 1.05);
    this.yaw -= dx * k;
    let down = dy * k;
    if (down > 0 && this.recTo.y > 0) {
      // Pulling down first cancels what the gun has pushed up, so the view does not dive once it settles.
      const eaten = Math.min(this.recTo.y, down);
      this.recTo.y -= eaten;
      this.rec.y -= eaten;
      down -= eaten;
    }
    this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch - down));
    this.lookX += dx * k;
    this.lookY += dy * k;
  }

  private switchTo(i: number) {
    if (i === this.slot) return;
    this.slot = i;
    this.reloadAt = this.boltAt = 0;
    this.burst = 0;
    this.vm.setWeapon(this.wid);
    sound.click(null, 1300);
  }
  private reload() {
    const w = WEAPONS[this.wid];
    if (this.reloadAt || this.ammo[this.slot] >= w.mag) return;
    const ms = w.reload * 1000 * this.boost('reload') * (this.agent.passive.id === 'quick' ? 0.7 : 1);
    this.reloadAt = performance.now() + ms;
    this.boltAt = 0;
    this.sync(true);
    this.net.send({ t: 'reload' });
    this.vm.reload(ms);
    sound.reload(null, ms, this.wid);
  }
  private locked() {
    if (!this.ill('lock')) return false;
    sound.deny();
    this.hud.note('Đang bị khoá, chưa dùng được');
    return true;
  }
  private throwNade() {
    if (this.nades <= 0) { sound.deny(); this.hud.note('Hết lựu đạn'); return; }
    if (this.locked()) return;
    this.nades--;
    this.sync(true);
    this.net.send({ t: 'nade', o: brief(arr(this.eyePos())), d: brief(arr(this.forward())) });
    this.vm.gesture('fpG');
    sound.click(null, 900);
  }
  private trySlide() {
    if (this.ground && this.sprint > 0.5 && !this.ill('slow') && Math.hypot(this.v.x, this.v.z) > 5) { this.slideT = MOVE.slideTime; sound.skill('dash', null); }
  }
  private useSkill(i: number) {
    const now = this.net.now(), s = this.agent.skills[i], eye = this.eyePos(), dir = this.forward();
    if (s.ult && this.charge < s.ult) { sound.deny(); this.hud.note(`Chiêu cuối mới nạp ${Math.floor(this.charge)}%`); return; }
    if (now < this.readyAt[i]) { sound.deny(); return; }
    if (this.locked()) return;
    let anchor = 0;
    if (s.id === 'grapple') {
      anchor = rayWorld(arr(eye), arr(dir), s.reach! + 1);
      if (anchor > s.reach! || anchor < 2.5) { sound.deny(); this.hud.note(anchor < 2.5 ? 'Quá gần để bắn móc' : 'Ngoài tầm móc'); return; }
    }
    this.readyAt[i] = now + (s.ult ? 1000 : s.cd * 1000);
    if (s.ult) this.charge = 0;
    this.asked[i] = now;
    this.rang[i] = false;
    this.sync(true);
    this.net.send({ t: 'skill', i, o: brief(arr(eye)), d: brief(arr(dir)) });
    this.vm.gesture(CASTS[i]);
    // Movement skills run at once; waiting for the server would feel sluggish.
    if (s.id === 'dash') {
      const d = this.wish();
      if (!d.lengthSq()) d.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.v.copy(d.normalize().multiplyScalar(s.speed!));
      this.dashT = s.dur;
    }
    if (s.id === 'jet') { this.v.y = s.speed!; this.hoverT = s.dur; this.ground = false; }
    if (s.id === 'grapple') {
      const at = eye.clone().addScaledVector(dir, anchor);
      this.pull = { to: at.clone().addScaledVector(dir, -0.45).add(V(0, -0.25, 0)), until: performance.now() + (anchor / s.speed!) * 1000 + 450, stuck: 0 };
      this.things.rope(() => this.eyePos().add(V(Math.cos(this.yaw) * 0.25, -0.35, -Math.sin(this.yaw) * 0.25)), arr(at), (anchor / s.speed!) * 1000 + 250, this.agent.color);
      this.fx.strike(arr(at), 0xffe0a0, 14);
    }
  }

  /* ---------- Server messages ---------- */

  private listen() {
    const on = (t: string, f: (m: Msg) => void) => this.net.on(t, (m) => { if (this.active) f(m); });
    on('spawn', (m) => (m.id === this.me() ? this.spawnSelf(m) : this.spawnRemote(m)));
    on('fix', (m) => { this.seq = m.seq; this.p.set(m.x, m.y, m.z); this.v.set(0, 0, 0); this.pull = null; });
    on('push', (m) => { this.v.fromArray(m.v); this.ground = false; this.pull = null; this.fx.shake = 0.8; });
    on('snap', (m) => {
      this.snaps.push({ now: m.now, ps: new Map((m.ps as Row[]).map((r) => [r[0], r])) });
      if (this.snaps.length > 30) this.snaps.shift();
      this.late = Math.max(this.net.now() - m.now, this.late - 1.5);
      if (m.es) this.things.move(m.es);
    });
    on('hp', (m) => {
      this.hp = m.hp;
      this.armor = m.ar ?? 0;
      if (m.heal) { this.hud.healed(); return; }
      if (!m.dmg) return;
      const to = Math.atan2(-(m.x - this.p.x), -(m.z - this.p.z));
      this.hud.damaged(this.aimYaw - to, m.dmg);
      this.fx.shake = Math.max(this.fx.shake, Math.min(0.5, m.dmg / 90));
      sound.hurt();
    });
    on('ult', (m) => {
      if (m.v >= 100 && this.charge < 100 && this.alive) { sound.full(); this.hud.note(`${this.agent.skills[3].name} đã sẵn sàng, bấm X`); }
      this.charge = m.v;
    });
    on('hm', (m) => { this.hud.hit(!!m.head, !!m.kill, m.dmg, m.part); sound.hit(!!m.head, !!m.kill); });
    on('shot', (m) => {
      const r = this.remotes.get(m.id);
      if (!r) return;
      r.s.fire();
      const from = r.s.muzzleWorld(V());
      this.fx.muzzle(from, m.w === 'shotgun' || m.w === 'sniper' ? 0.8 : 0.5);
      sound.shot(m.w, from);
      if (WEAPONS[m.w]?.bolt) sound.bolt(from, WEAPONS[m.w].bolt!);
      for (const e of m.e) this.impact(from, e, m.x ? 0x9f7bff : undefined);
      if (this.hostile(m.id) && AGENTS[r.s.agent].passive.id !== 'silent') this.pings.set(m.id, performance.now() + 1500);
    });
    on('tshot', (m) => {
      const from = this.things.aimTurret(m.id, m.e);
      if (!from) return;
      this.fx.muzzle(from, 0.35);
      sound.shot('turret', from);
      this.impact(from, m.e);
    });
    on('rl', (m) => { const r = this.remotes.get(m.id); if (r) { r.s.startReload(m.d); sound.reload(r.s.root.position, m.d, r.s.weapon); } });
    on('proj', (m) => { this.things.launch(m); if (m.kind === 'shell') sound.skill('shell', { x: m.p[0], y: m.p[1], z: m.p[2] }); });
    on('boom', (m) => this.onBoom(m));
    on('ea', (m) => this.addThing(m));
    on('er', (m) => { const e = this.things.ents.get(m.id); if (m.fx === 2 && e) sound.skill('emp', e); this.things.remove(m.id, m.fx ?? 0); });
    on('strike', (m) => {
      const foe = m.by !== this.me() && this.hostile(m.by);
      this.things.strike(m, foe);
      sound.incoming({ x: m.x, y: 12, z: m.z });
      if ((foe || m.by === this.me()) && this.p.distanceTo(V(m.x, m.y, m.z)) < 9) this.hud.say('Chạy ngay!', 'Pháo sắp rơi vào chỗ bạn');
    });
    on('skill', (m) => this.onSkill(m));
    on('buff', (m) => { if (m.id === this.me()) this.buffs.set(m.k, this.net.now() + m.dur); });
    on('buffend', (m) => { if (m.id === this.me()) this.buffs.delete(m.k); });
    on('fx', (m) => {
      if (m.k === 'clear') { this.ills.clear(); return; }
      this.ills.set(m.k, { until: this.net.now() + m.dur, dur: m.dur });
      if (m.k === 'blind') sound.ringing(m.dur / 1000);
      if (m.k === 'daze') { this.fx.shake = 1; sound.skill('daze', null); }
      if (m.k === 'dark') sound.skill('dark', null);
      if (m.k === 'lock') { sound.skill('emp', null); this.hud.say('Súng bị khoá', 'Tìm chỗ nấp cho tới khi hết hiệu lực'); }
    });
    on('nofit', (m) => {
      this.asked[m.slot] = this.readyAt[m.slot] = 0;
      this.pull = null;
      const s = this.agent.skills[m.slot];
      if (s.ult) this.charge = 100;
      sound.deny();
      this.hud.note(s.id === 'feather' ? 'Không thấy địch nào phía trước' : 'Chỗ này không đủ khoảng trống');
    });
    on('blink', (m) => {
      const color = AGENTS[this.who(m.id)?.agent ?? 'bong'].color;
      for (const p of [m.a, m.b] as V3[]) { this.fx.puff([p[0], p[1] + 1, p[2]], color, 34, 4, 0.16, 0.6); this.fx.light([p[0], p[1] + 1, p[2]], color, 30, 7); }
    });
    on('feather', (m) => {
      const to = () => { if (m.to === this.me()) return this.eyePos().add(V(0, -0.4, 0)); const r = this.remotes.get(m.to); return r ? V(r.x, r.y + 1.1, r.z) : V(...(m.p as V3)); };
      this.things.blade(m.p, to, m.dur, 0x7fc4ff);
    });
    on('jam', (m) => {
      const now = this.net.now();
      this.readyAt = m.cd.map((c: number) => now + c);
      this.rang = this.readyAt.map((t) => t <= now);
      this.hud.say('Kỹ năng bị khoá', 'Dính xung điện của địch');
      sound.skill('emp', null);
    });
    on('mark', (m) => {
      const until = this.net.now() + m.dur;
      for (const id of m.ids) this.marks.set(id, Math.max(until, this.marks.get(id) ?? 0));
    });
    on('kill', (m) => this.onKill(m));
  }

  addThing(m: Msg) {
    this.things.add(m, m.e.by !== this.me() && (this.room().mode === 'ffa' || m.e.team !== this.self.team));
    if (m.e.kind === 'wall') { sound.skill(m.e.skin === 'ice' ? 'icewall' : 'bastion', m.e); this.fx.puff([m.e.x, m.e.y + 0.3, m.e.z], m.e.skin === 'ice' ? 0xbfe8ff : 0xb09a7a, 26, 3, 0.3, 0.8); }
  }

  private onBoom(m: Msg) {
    const at = { x: m.p[0], y: m.p[1], z: m.p[2] }, p = m.p as V3;
    this.things.land(m.id);
    switch (m.kind) {
      case 'molotov': sound.skill('molotov', at); sound.boom(at, 0.35); break;
      case 'smoke': sound.skill('smoke', at); break;
      case 'mire': sound.skill('mire', at); this.fx.puff(p, 0x6f7a2a, 24, 3, 0.2, 0.7); break;
      case 'flash': sound.bang(at); this.fx.puff(p, 0xffffff, 40, 9, 0.16, 0.35); this.fx.light(p, 0xffffff, 260, 9); break;
      case 'daze': sound.skill('daze', at); this.fx.ring(p, 0xff6ab0, m.r, 0.5); this.fx.ring([p[0], p[1] + 0.8, p[2]], 0xff6ab0, m.r * 0.8, 0.6); this.fx.puff(p, 0xff6ab0, 30, 6, 0.14, 0.5); break;
      default: this.fx.explode(p, m.r, this.camera.position); sound.boom(at, m.r / 6);
    }
  }

  private onSkill(m: Msg) {
    const mine = m.id === this.me(), at = m.p as V3, pos = mine ? null : { x: at[0], y: at[1] + 1, z: at[2] }, { fx } = this;
    const up = (h: number): V3 => [at[0], at[1] + h, at[2]], color = AGENTS[this.who(m.id)?.agent ?? 'loi'].color;
    if (mine) this.asked[m.slot] = 0;
    sound.skill(m.skill, pos);
    const near = Math.max(0, 1 - this.p.distanceTo(V(...at)) / 14);
    const dust = (n: number, speed: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, r = rnd(0.5, 2); fx.spark({ x: at[0] + Math.cos(a) * r, y: at[1] + 0.1, z: at[2] + Math.sin(a) * r, vx: Math.cos(a) * speed, vy: rnd(1, 4), vz: Math.sin(a) * speed, max: 0.9, size: 0.5, grow: 1.4, drag: 3, r: 0.42, g: 0.39, b: 0.34, a: 0.5 }); } };
    const rise = (n: number, r0: number, c: THREE.Color) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, r = Math.random() * r0; fx.spark({ x: at[0] + Math.cos(a) * r, y: at[1] + 0.1, z: at[2] + Math.sin(a) * r, vy: rnd(1, 2.6), max: 0.9, size: 0.09, r: c.r * 2.6, g: c.g * 2.6, b: c.b * 2.6, add: 1 }); } };
    switch (m.skill) {
      case 'scan': fx.ring(at, 0x46ffb0, 40, 1.1); break;
      case 'heal': fx.ring(at, 0x35f0d8, 8, 0.8); rise(40, 7, new THREE.Color(0.15, 1, 0.8)); break;
      case 'revive': fx.ring(at, 0x9dffd8, 9, 1); fx.ring(up(0.8), 0xffffff, 6, 0.8); rise(90, 4, new THREE.Color(0.5, 1, 0.7)); fx.light(up(1.5), 0x9dffd8, 90, 3); break;
      case 'aegis': fx.ring(at, 0x9fd0ff, 14, 0.8); fx.ring(up(0.9), 0x9fd0ff, 14, 0.7); break;
      case 'warcry': fx.ring(at, 0xffb040, 16, 0.9); fx.ring(up(1), 0xffb040, 12, 0.6); fx.light(up(1.4), 0xffa030, 60, 4); break;
      case 'emp': fx.ring(at, 0x57d2ff, 12, 0.5); fx.ring(up(0.8), 0x57d2ff, 12, 0.7); fx.light(up(1.4), 0x60c8ff, 120, 6); break;
      case 'dark': fx.ring(at, 0x6a3aff, 30, 1.2); fx.puff(up(1), 0x5a2ad0, 60, 9, 0.3, 0.9); break;
      case 'storm': case 'pierce': case 'bulwark': fx.ring(at, color, 4, 0.6); fx.puff(up(1), color, 40, 5, 0.14, 0.6); fx.light(up(1.4), color, 70, 5); break;
      case 'slam': fx.ring(at, 0xffa050, 5, 0.4); dust(46, 6); fx.shake = Math.max(fx.shake, near); break;
      case 'gust': {
        const r = this.remotes.get(m.id), yaw = mine ? this.aimYaw : r?.yaw ?? 0;
        for (let i = 0; i < 50; i++) { const a = yaw + rnd(-0.6, 0.6), v = rnd(12, 24); fx.spark({ x: at[0], y: at[1] + rnd(0.4, 1.8), z: at[2], vx: -Math.sin(a) * v, vy: rnd(-1, 2), vz: -Math.cos(a) * v, max: rnd(0.3, 0.6), size: 0.5, grow: 1.5, drag: 1.5, r: 0.8, g: 0.86, b: 0.9, a: 0.28 }); }
        break;
      }
      case 'jet': case 'dash': for (let i = 0; i < 24; i++) fx.spark({ x: at[0], y: at[1] + (m.skill === 'jet' ? 0.6 : 1), z: at[2], vx: rnd(-1.5, 1.5), vy: m.skill === 'jet' ? -2 : 0.5, vz: rnd(-1.5, 1.5), max: 0.7, size: 0.35, grow: 1.4, r: 0.6, g: 0.62, b: 0.66, a: 0.4 }); break;
      case 'adrenaline': if (!mine) fx.ring(at, color, 2, 0.4); break;
      case 'grapple': {
        const r = this.remotes.get(m.id);
        if (!r) break;
        const d = V(0, 0, -1).applyEuler(new THREE.Euler(r.pitch, r.yaw, 0, 'YXZ')), o = V(at[0], at[1] + 1.5, at[2]), l = Math.min(24, rayWorld(arr(o), arr(d), 25));
        this.things.rope(() => V(r.x, r.y + 1.2, r.z), arr(o.addScaledVector(d, l)), l * 50 + 200, color);
      }
    }
  }

  private onKill(m: Msg) {
    const k = this.who(m.k), v = this.who(m.v), me = this.me();
    this.hud.kill(k, v, m.w, m.head, me);
    const shooter = m.k === m.v ? undefined : m.k === me ? this.p : this.remotes.get(m.k), from: V3 | null = shooter ? [shooter.x, shooter.y, shooter.z] : null;
    if (m.v === me) {
      this.alive = false;
      this.killer = m.k;
      this.diedAt = performance.now();
      this.respawnAt = this.diedAt + m.respawn;
      this.buffs.clear();
      this.ills.clear();
      this.pull = null;
      this.hud.died(m.k === me ? null : k ?? null, m.w, m.hp, m.head);
      this.hud.scoped(false);
      this.dropCorpse();
      this.corpse = new Soldier(this.self.agent, OWN, this.wid);
      this.corpse.root.position.copy(this.p);
      this.corpse.root.rotation.y = this.yaw;
      this.corpse.setLight(this.world.probe(this.p.x, this.p.y + 1, this.p.z, this.light));
      // A long step, so that it is all the way in the stance the player was in.
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), { x, y, z } = this.v;
      this.corpse.update(1, { vz: -x * s - z * c, vx: -x * c + z * s, pitch: this.pitch, flags: this.flags() });
      this.corpse.die(this.hitOf(arr(this.p), from, { x, y: this.ground ? 0 : y, z }));
      this.world.scene.add(this.corpse.root);
      return;
    }
    const r = this.remotes.get(m.v);
    if (r) { r.dead = true; r.s.die(this.hitOf([r.x, r.y, r.z], from, { ...r.s.going(), y: r.f & F.AIR ? r.vy : 0 })); }
    if (m.k !== me) return;
    const multi = ['', '', 'Hạ đôi', 'Hạ ba', 'Hạ bốn', 'Hạ năm'][Math.min(5, m.multi)];
    const streak = m.streak >= 5 && m.streak % 5 === 0 ? `Chuỗi ${m.streak}` : '';
    this.hud.say(multi || streak || (m.head ? 'Trúng đầu' : 'Đã hạ'), m.ended >= 3 ? `Chặn chuỗi ${m.ended} của ${v?.name}` : v?.name ?? '');
  }

  /** What a body falling at `at`, moving at `v`, meets: the way the shot from `by` throws it, how far it can go, on which side there is room to lie, and how deep the floor is. */
  private hitOf(at: V3, by: V3 | null, v: { x: number; y: number; z: number }): Hit {
    useMap(this.room().map, this.things.solids);
    const a = Math.random() * Math.PI * 2, x = by ? at[0] - by[0] : 0, z = by ? at[2] - by[2] : 0, l = Math.hypot(x, z), push = l > 0.1 ? { x: x / l, z: z / l } : { x: Math.sin(a), z: Math.cos(a) };
    const way = momentum(push, v), speed = way.length();
    if (speed > 0.01) way.divideScalar(speed); else way.set(push.x, 0, push.z);
    const floor = (d: number) => rayWorld([at[0] + way.x * d, at[1] + 0.3, at[2] + way.z * d], [0, -1, 0], 40) - 0.3, most = Math.min(8, rayWorld([at[0], at[1] + 0.35, at[2]], [way.x, 0, way.z], 9) - 0.25);
    // Someone in the air comes down further on.
    let drop = Math.max(0, floor(0)), reach = 0;
    const fly = drop > 0.02 || v.y > 0 ? Math.min(Math.max(0, most), speed * landing(drop, v.y)) : 0;
    if (fly) drop = Math.max(0, floor(fly));
    // Nothing higher on the way there, and from there on not over an edge, where it would hang in the air.
    while (reach + 0.2 <= most) { const deep = floor(reach + 0.2) - drop; if (deep < -0.2 || (reach + 0.2 > fly && deep > 0.2)) break; reach += 0.2; }
    if (reach < fly - 0.2) drop = Math.max(0, floor(reach));
    const free = (h: number) => rayWorld([at[0], at[1] + 0.35, at[2]], [way.z * h, 0, -way.x * h], 1.6), left = free(1), right = free(-1);
    return { push, v, reach, drop, hand: Math.abs(left - right) < 0.1 ? 0 : left > right ? 1 : -1 };
  }

  private spawnSelf(m: Msg) {
    this.p.set(m.x, m.y, m.z);
    this.v.set(0, 0, 0);
    Object.assign(this, { yaw: m.yaw, pitch: 0, hp: m.hp, armor: 0, seq: m.seq, alive: true, slot: 0, reloadAt: 0, boltAt: 0, heat: 0, burst: 0, ads: 0, eye: PLAYER.eye, slideT: 0, dashT: 0, hoverT: 0, crouched: false, pull: null });
    this.rec = { x: 0, y: 0 };
    this.recTo = { x: 0, y: 0 };
    const now = this.net.now();
    this.readyAt = m.cd.map((c: number) => now + c);
    this.rang = m.cd.map((c: number) => c <= 0);
    this.charge = m.ult ?? 0;
    this.buffs.clear();
    this.ills.clear();
    this.self.agent = m.agent;
    this.ammo = this.agent.weapons.map((w) => WEAPONS[w].mag);
    this.nades = nadeCount(m.agent);
    this.vm.setAgent(m.agent);
    this.own.wear(m.agent);
    this.hud.agent(m.agent);
    this.hud.alive();
    this.dropCorpse();
  }
  private spawnRemote(m: Msg) {
    const p = this.who(m.id);
    if (!p) return;
    p.agent = m.agent;
    let r = this.remotes.get(m.id);
    if (r && r.s.agent !== m.agent) { this.forget(m.id); r = undefined; }
    if (!r) {
      r = { s: new Soldier(m.agent, this.hostile(m.id) ? FOE : OWN), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: 0, hp: m.hp, walked: 0, ground: 0, seen: false, dead: false, vy: 0 };
      this.world.scene.add(r.s.root);
      this.remotes.set(m.id, r);
    }
    r.s.revive();
    Object.assign(r, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, hp: m.hp, dead: false, seen: false });
    r.s.root.position.set(m.x, m.y, m.z);
    this.marks.delete(m.id);
  }

  private impact(from: THREE.Vector3, e: number[], color?: number) {
    const p: V3 = [e[0], e[1], e[2]];
    this.fx.tracer(from, p, color);
    if (e[3] === 0) this.fx.impact(p, from);
    else if (e[3] === 2) { this.fx.strike(p, 0x90d8ff, 6); this.things.shieldHit(); }
    else this.fx.strike(p, e[3] === 3 ? 0x9fd8ff : 0xffb070, 7);
  }

  /* ---------- Per frame ---------- */

  update(dt: number) {
    this.time += dt;
    // A room hosted in this tab shares the collision module; claim it back for this player's view.
    useMap(this.room().map, this.things.solids);
    const now = this.net.now();
    const lag = Math.min(INTERP.max, Math.max(INTERP.min, this.late + 60));
    this.interp += Math.max(-dt * 40, Math.min(dt * 250, lag - this.interp));
    if (this.alive) { this.move(dt); this.shootLoop(dt); this.sync(false); } else if (this.corpse) this.corpse.update(dt, { vx: 0, vz: 0, pitch: 0, flags: 0 });
    this.updateRemotes(dt, now - this.interp);
    this.things.update(dt, this.time, (kind, at) => sound.beat(kind, at));
    this.fx.update(dt);
    this.placeCamera(dt);
    this.shades();
    this.world.update(this.camera, this.fx.lamps);
    this.drawHud(dt, now);
    this.lookX = this.lookY = 0;
    this.firePressed = false;
  }
  private shades() {
    const list = [];
    for (const r of this.remotes.values()) if (!r.dead && r.seen && !(r.f & F.CLOAK) && r.s.root.visible) list.push({ x: r.x, y: r.y, z: r.z, g: r.ground });
    this.fx.shade(list);
  }

  private wish() {
    const k = this.keys, f = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown')), r = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return V(-s * f + c * r, 0, -c * f - s * r);
  }

  private move(dt: number) {
    const w = this.wish(), moving = w.lengthSq() > 0, t = performance.now(), slowed = this.ill('slow') || this.ill('daze');
    if (moving) w.normalize();
    const forward = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const reloading = this.reloadAt > 0;
    this.slideT = slowed ? 0 : Math.max(0, this.slideT - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    this.hoverT = Math.max(0, this.hoverT - dt);

    const wantCrouch = CROUCH.some((c) => this.keys.has(c)) || this.slideT > 0;
    if (wantCrouch) this.crouched = true;
    else if (this.crouched && !overlaps(this.p.x, this.p.y + 0.01, this.p.z, PLAYER.h)) this.crouched = false;

    // Working the bolt takes the sight off the eye.
    const aiming = this.aimHeld && !reloading && t >= this.boltAt && this.vm.ready && this.dashT <= 0 && !this.pull;
    this.ads += ((aiming ? 1 : 0) - this.ads) * (1 - Math.exp(-(WEAPONS[this.wid].scope ? 11 : 16) * dt));
    const sprinting = this.keys.has('ShiftLeft') && forward && moving && !slowed && !aiming && !this.crouched && !this.fireHeld && !reloading;
    this.sprint += ((sprinting ? 1 : 0) - this.sprint) * (1 - Math.exp(-12 * dt));

    if (this.pull) this.reel(dt);
    else if (this.dashT <= 0) {
      const top = this.agent.speed * this.boost('speed') * (slowed ? MOVE.slow : 1) * (sprinting ? MOVE.sprint : this.crouched ? MOVE.crouch : 1 - (1 - MOVE.ads) * this.ads) * (this.keys.has('KeyS') && !forward ? 0.85 : 1);
      if (this.slideT > 0) {
        const s = Math.hypot(this.v.x, this.v.z) || 1, to = MOVE.slide * (0.45 + 0.55 * (this.slideT / MOVE.slideTime));
        this.v.x *= to / s;
        this.v.z *= to / s;
      } else {
        const k = 1 - Math.exp(-(this.ground ? 13 : moving ? 3 : 0.4) * dt);
        this.v.x += (w.x * top - this.v.x) * k;
        this.v.z += (w.z * top - this.v.z) * k;
      }
      if (this.keys.has('Space') && this.ground && !(this.crouched && this.slideT <= 0)) { this.v.y = MOVE.jump * (slowed ? 0.8 : 1); this.ground = false; this.slideT = 0; sound.step(null, 1.2); }
      this.v.y -= MOVE.grav * (this.hoverT > 0 && this.v.y < 1 ? 0.28 : 1) * dt;
    } else this.v.y = 0;
    if (this.hoverT > 0) for (const s of [-1, 1]) this.fx.spark({ x: this.p.x + s * 0.15, y: this.p.y + 0.9, z: this.p.z, vy: -5, max: 0.2, size: 0.2, r: 1, g: 2, b: 3, a: 0.5, add: 1 });

    const fallV = this.v.y, was = this.ground;
    const y0 = this.p.y;
    this.ground = moveBody(this.p, this.v, dt, this.crouched ? PLAYER.hCrouch : PLAYER.h) as boolean;
    const rise = this.p.y - y0;
    this.stepLag = (this.stepLag + (was && this.ground && Math.abs(rise) < 0.46 ? rise : 0)) * Math.exp(-14 * dt);
    if (this.ground && !was && fallV < -5) { sound.step(null, 2); this.fx.shake = Math.max(this.fx.shake, 0.12); }
    this.eye += ((this.crouched ? PLAYER.eyeCrouch : PLAYER.eye) - this.eye) * (1 - Math.exp(-15 * dt));

    const speed = Math.hypot(this.v.x, this.v.z);
    if (this.ground && this.slideT <= 0) this.walked += speed * dt;
    if (this.walked > (sprinting ? 2.4 : 1.9)) { this.walked = 0; if (!this.crouched) sound.step(null, 0.5); }
    // A skill the server never confirmed did not happen; give it back.
    const now = this.net.now();
    this.asked.forEach((a, i) => { if (a && now - a > 700 + this.net.ping * 2) { this.asked[i] = 0; this.readyAt[i] = 0; } });
    this.readyAt.forEach((r, i) => { if (i < 3 && !this.rang[i] && now >= r) { this.rang[i] = true; sound.ready(); } });
  }
  /** Being drawn along the hook's rope. */
  private reel(dt: number) {
    const g = this.pull!, d = g.to.clone().sub(this.p), l = d.length(), speed = this.agent.skills.find((s) => s.id === 'grapple')?.speed ?? 20;
    const slow = Math.hypot(this.v.x, this.v.y, this.v.z) < speed * 0.45;
    g.stuck = slow ? g.stuck + dt : 0;
    if (l < 0.9 || performance.now() > g.until || g.stuck > 0.16) {
      // A hop at the end carries the player over the edge they aimed at.
      const f = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.pull = null;
      this.v.set(f.x * 5, 6.6, f.z * 5);
      this.ground = false;
      return;
    }
    this.v.copy(d.multiplyScalar(Math.min(speed, l / dt) / l));
    this.ground = false;
  }

  private flags() {
    const moving = Math.hypot(this.v.x, this.v.z) > 0.4;
    return (moving ? F.MOVING : 0) | (this.crouched && this.slideT <= 0 ? F.CROUCH : 0) | (this.ads > 0.5 ? F.ADS : 0) | (this.ground ? 0 : F.AIR) | (this.sprint > 0.5 ? F.SPRINT : 0) | (this.slideT > 0 ? F.SLIDE : 0);
  }
  private sync(force: boolean) {
    const t = performance.now();
    if (!force && t - this.sentAt < 33) return;
    this.sentAt = t;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    this.net.send({ t: 'st', s: this.seq, x: r(this.p.x), y: r(this.p.y), z: r(this.p.z), yaw: r(this.aimYaw), pitch: r(this.aimPitch), f: this.flags(), w: this.slot });
  }

  private spread() {
    const w = WEAPONS[this.wid], air = !this.ground && this.agent.passive.id !== 'steady';
    const base = w.spread * (this.crouched ? 0.72 : 1) * (Math.hypot(this.v.x, this.v.z) > 2 ? 1.35 : 1) * (1 + this.heat * 0.9);
    return (base + (w.ads * (1 + this.heat * 0.5) - base) * this.ads) * (air ? 2 : 1) * (this.ill('daze') ? 2 : 1);
  }

  /** Recoil: the first shots of a burst climb, later ones wander sideways. It fades once the trigger is released. */
  private kick() {
    const w = WEAPONS[this.wid], n = this.burst++, calm = (1 - this.ads * 0.28) * (this.crouched ? 0.72 : 1) * (this.has('bulwark') ? 0.5 : 1);
    if (n < 1) this.sway = Math.random() < 0.5 ? 1 : -1;
    const up = w.up * (n < w.climb ? 1 - (n / w.climb) * 0.35 : 0.16);
    const side = w.side * (n < w.climb * 0.5 ? rnd(-0.6, 0.6) : Math.sin((n - w.climb * 0.5) * 0.62) * this.sway * 1.25 + rnd(-0.35, 0.35));
    this.recTo.y += up * calm;
    this.recTo.x += side * calm;
  }
  private settle(dt: number) {
    const w = WEAPONS[this.wid], idle = performance.now() > this.nextShot + 40;
    if (idle) {
      const k = Math.exp(-(w.bolt ? 4.5 : 7.5) * dt);
      this.recTo.x *= k;
      this.recTo.y *= k;
      this.burst = Math.max(0, this.burst - dt * 16);
    }
    const k = 1 - Math.exp(-30 * dt);
    this.rec.x += (this.recTo.x - this.rec.x) * k;
    this.rec.y += (this.recTo.y - this.rec.y) * k;
  }

  private shootLoop(dt: number) {
    const t = performance.now(), w = WEAPONS[this.wid];
    this.heat = Math.max(0, this.heat - dt * 3.2);
    this.settle(dt);
    if (this.reloadAt && t >= this.reloadAt) { this.reloadAt = 0; this.ammo[this.slot] = w.mag; }
    const want = w.auto ? this.fireHeld : this.firePressed;
    if (!want || this.reloadAt || !this.vm.ready || this.dashT > 0 || this.pull || t < this.nextShot || t < this.boltAt || this.sprint > 0.55) return;
    if (this.ill('lock')) { if (this.firePressed) this.locked(); return; }
    if (this.ammo[this.slot] <= 0) { if (this.firePressed) sound.click(null, 3000); this.reload(); return; }
    const gap = 60000 / w.rpm / this.boost('rate');
    this.nextShot = Math.max(t, this.nextShot + gap > t ? this.nextShot : t) + gap;
    if (!this.has('storm')) this.ammo[this.slot]--;

    const eye = this.eyePos(), fwd = this.forward(), sp = this.spread(), dirs: number[][] = [], pierce = this.has('pierce');
    const right = V().crossVectors(fwd, V(0, 1, 0)).normalize(), up = V().crossVectors(right, fwd);
    for (let i = 0; i < w.pellets; i++) {
      const a = Math.random() * 7, r = Math.sqrt(Math.random()) * sp;
      dirs.push(fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize().toArray());
    }
    this.sync(true);
    this.net.send({ t: 'shoot', o: brief(arr(eye)), d: dirs.map(brief), at: Math.round(this.net.now() - this.interp) });

    this.vm.fire();
    sound.shot(this.wid, null);
    this.buffs.delete('cloak');
    this.heat = Math.min(1, this.heat + 0.16);
    this.kick();
    this.fx.shake = Math.max(this.fx.shake, Math.min(0.55, w.up * 6));
    if (w.bolt) {
      const ms = w.bolt / this.boost('rate');
      this.boltAt = t + 130 + ms;
      setTimeout(() => { if (this.alive && WEAPONS[this.wid]?.bolt && !this.reloadAt) { this.vm.bolt(ms); sound.bolt(null, ms); } }, 130);
    }

    const muzzle = this.ads > 0.7 ? eye.clone().addScaledVector(fwd, 0.6).addScaledVector(up, -0.06) : this.vm.muzzleWorld(this.camera);
    this.fx.light(arr(muzzle), 0xffb060, 12, 26);
    for (const d of dirs) this.impact(muzzle, this.trace(eye, d, pierce), pierce ? 0x9f7bff : undefined);
    if (this.ammo[this.slot] === 0) setTimeout(() => { if (this.alive && this.ammo[this.slot] === 0) this.reload(); }, 250);
  }

  /** Local guess of where a bullet ends, for instant feedback. The server decides the real hits. */
  private trace(o: THREE.Vector3, d: number[], pierce = false): number[] {
    const oa = arr(o);
    let dist = pierce ? 220 : rayWorld(oa, d), kind = pierce ? 4 : 0;
    if (!pierce) for (const e of this.things.ents.values()) {
      if (e.kind !== 'shield' || !e.hostile) continue;
      const s = rayShield(oa, d, e, SHIELD);
      if (s < dist) { dist = s; kind = 2; }
    }
    for (const [id, r] of this.remotes) {
      if (r.dead || !r.seen || !this.hostile(id)) continue;
      const h = rayPlayer(oa, d, r, r.s.agent);
      if (h && h.dist < dist) { dist = h.dist; kind = 1; }
    }
    return [o.x + d[0] * dist, o.y + d[1] * dist, o.z + d[2] * dist, kind];
  }

  private updateRemotes(dt: number, t: number) {
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i].now > t) i--;
    const a = this.snaps[i], b = this.snaps[i + 1] ?? a, now = this.net.now(), cam = this.camera.position;
    for (const [id, r] of this.remotes) {
      if (r.dead) { r.s.update(dt, { vx: 0, vz: 0, pitch: 0, flags: 0 }); r.s.reveal(false); continue; }
      const pa = a?.ps.get(id), pb = b?.ps.get(id) ?? pa;
      if (!pa || !pb) { r.s.update(dt, { vx: 0, vz: 0, pitch: 0, flags: 0 }); continue; }
      let k = b.now > a.now ? Math.min(1, Math.max(0, (t - a.now) / (b.now - a.now))) : 1;
      // Someone who teleported must not be seen sliding across the map.
      if (Math.hypot(pb[1] - pa[1], pb[3] - pa[3]) > 5) k = k < 0.5 ? 0 : 1;
      const ox = r.x, oz = r.z, L = (j: number) => pa[j] + (pb[j] - pa[j]) * k;
      r.x = L(1); r.y = L(2); r.z = L(3);
      r.vy = (pb[2] - pa[2]) / (Math.max(1, b.now - a.now) / 1000);
      r.yaw = lerpAngle(pa[4], pb[4], k);
      r.pitch = L(5);
      r.f = pb[6];
      r.hp = pb[8];
      const dist = Math.hypot(r.x - cam.x, r.y - cam.y, r.z - cam.z), shown = (this.marks.get(id) ?? 0) > now;
      const span = Math.max(1, b.now - a.now) / 1000, vx = (pb[1] - pa[1]) / span, vz = (pb[3] - pa[3]) / span;
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
      r.s.root.position.set(r.x, r.y, r.z);
      r.s.root.rotation.y = r.yaw;
      // The outline ignores fog, so whoever stands beyond the darkness is not drawn at all.
      r.s.root.visible = shown || dist < 60 - this.gloom * 51;
      r.s.lod(dist * (this.camera.fov / FOV));
      r.s.setLight(this.world.probe(r.x, r.y + 1.1, r.z, this.light));
      r.s.setWeapon(AGENTS[r.s.agent].weapons[pb[7]]);
      r.s.setCloak(r.f & F.CLOAK ? (this.hostile(id) ? 1 : 2) : 0);
      r.s.reveal(shown);
      r.s.update(dt, { vz: -vx * s - vz * c, vx: -vx * c + vz * s, pitch: r.pitch, flags: r.f });
      const moved = Math.hypot(r.x - ox, r.z - oz);
      if (moved > 0.004 || !r.seen || r.f & F.AIR) r.ground = r.y + 0.3 - rayWorld([r.x, r.y + 0.3, r.z], [0, -1, 0], 20);
      if (r.seen && !(r.f & (F.AIR | F.CROUCH | F.SLIDE)) && AGENTS[r.s.agent].passive.id !== 'silent') {
        r.walked += Math.min(1, moved);
        if (r.walked > 2) { r.walked = 0; sound.step(r.s.root.position, 1.1); }
      }
      r.seen = true;
    }
  }

  private placeCamera(dt: number) {
    const cam = this.camera, w = WEAPONS[this.wid], scoped = this.alive && !!w.scope && this.ads > 0.86, now = this.net.now();
    let fov = FOV;
    if (this.alive) {
      const bob = this.ground ? Math.min(1, Math.hypot(this.v.x, this.v.z) / 6) * (1 - this.ads) : 0, dizzy = this.ill('daze') ? Math.min(1, (this.ills.get('daze')!.until - now) / 800) : 0;
      cam.position.set(this.p.x, this.p.y + this.eye - this.stepLag + Math.sin(this.walked * 3.3) * 0.012 * bob, this.p.z);
      cam.rotation.set(this.aimPitch + Math.sin(this.time * 5.1) * 0.03 * dizzy, this.aimYaw + Math.sin(this.time * 3.7) * 0.045 * dizzy, (this.slideT > 0 ? 0.05 : 0) + Math.sin(this.time * 2.9) * 0.09 * dizzy, 'YXZ');
      const a = w.scope ? (scoped ? 1 : this.ads * 0.35) : this.ads, quick = this.boost('speed') > 1;
      fov = FOV + (w.adsFov - FOV) * a + this.sprint * 5 + (this.dashT > 0 || this.pull ? 14 : 0) + (quick ? 5 : 0) + dizzy * 8;
      this.vm.visible = !scoped;
      this.vm.cloak(this.has('cloak'));
      // Sunlight on the arms: is the way from the eyes to the sun free?
      const { dir, power } = this.world.info.light.sun, l = Math.hypot(...dir), eye = arr(cam.position);
      this.sunny += ((rayWorld(eye, dir.map((c) => c / l), 90) > 89 ? 1 : 0) - this.sunny) * (1 - Math.exp(-9 * dt));
      this.world.probe(this.p.x, this.p.y + 1.2, this.p.z, this.mine);
      this.mine.sun = this.sunny * Math.min(1.1, power / 4.4);
      this.vm.setLight(this.mine);
      this.vm.update(dt, { ads: this.ads, sprint: this.sprint, speed: Math.hypot(this.v.x, this.v.z), ground: this.ground, lookX: this.lookX, lookY: this.lookY, vy: this.v.y, slide: this.slideT > 0 ? 1 : 0 });
      const { x, z } = this.v, sin = Math.sin(this.aimYaw), cos = Math.cos(this.aimYaw);
      const flags = this.flags() | (this.has('storm') || this.has('warcry') ? F.POWER : 0) | (this.armor > 0 ? F.ARMOR : 0) | (this.ill('slow') ? F.SLOW : 0);
      this.own.look(this.mine, this.world.plain, this.has('cloak'));
      this.own.update(dt, cam.position, this.p.y, this.aimYaw, this.aimPitch, { vz: -x * sin - z * cos, vx: -x * cos + z * sin, flags });
      if (scoped) this.own.root.visible = false;
    } else {
      this.vm.visible = false;
      this.own.root.visible = false;
      this.killCam();
      fov = 58;
    }
    this.hud.scoped(scoped);
    const snap = scoped || cam.fov < 32;
    cam.fov = snap ? fov : cam.fov + (fov - cam.fov) * (1 - Math.exp(-16 * dt));
    cam.updateProjectionMatrix();
    this.fx.resize(innerHeight, cam.fov);
    const s = this.fx.shake * 0.03 * (cam.fov / FOV);
    if (s > 0.0005) { cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s; cam.rotation.z += (Math.random() - 0.5) * s; }
    this.gloom += ((this.alive && this.ill('dark') ? 1 : 0) - this.gloom) * (1 - Math.exp(-5 * dt));
    this.weather(cam.position);
    cam.updateMatrixWorld();
    sound.listen(cam.position, cam.getWorldDirection(V()));
  }

  /** Fog and overlays: the map's own haze, plus smoke, snow, darkness and flashes around this player. */
  private weather(at: THREE.Vector3 | null) {
    const { fog, info, scene } = this.world, f = info.light.fog, smoke = at ? this.things.smokeAt(at) : 0, snow = at ? this.things.snowAt(at) : 0, dark = at ? this.gloom : 0;
    fog.color.setHex(f.color);
    fog.near = f.near;
    fog.far = f.far;
    const mix = (k: number, near: number, far: number, c: number, lum = 1) => { if (k < 0.01) return; fog.near += (near - fog.near) * k; fog.far += (far - fog.far) * k; fog.color.lerp(TINT.setHex(c).multiplyScalar(lum), k); };
    const lum = Math.min(1, (this.mine.side.r + this.mine.side.g + this.mine.side.b) / 1.4 + 0.15);
    mix(snow, 1, 20, 0xdfeaf4, lum);
    mix(dark, 1.5, 9, 0x04040a);
    mix(smoke, 0, 2.6, 0xb4b6b8, lum);
    scene.backgroundIntensity = 1 - dark * 0.985;
    const now = this.net.now(), b = this.ills.get('blind'), blind = b && at ? Math.min(1, Math.max(0, (b.until - now) / (b.dur * 0.55))) : 0;
    const g = Math.round(180 * lum);
    this.hud.cover(blind > 0.02 ? '255,255,255' : smoke > 0.02 ? `${g},${g},${g + 3}` : '223,234,244', blind > 0.02 ? blind : smoke > 0.02 ? smoke * 0.9 : snow * 0.16);
  }

  /** Shows the body falling, then the face of whoever did it. */
  private killCam() {
    const cam = this.camera, since = (performance.now() - this.diedAt) / 1000, r = this.remotes.get(this.killer);
    let at: THREE.Vector3, from: THREE.Vector3;
    if (since > 2 && r && !r.dead) {
      at = V(r.x, r.y + (r.f & F.CROUCH ? 1.05 : 1.5), r.z);
      const a = r.yaw + 0.35 + Math.sin(since * 0.7) * 0.15;
      from = V(at.x - Math.sin(a) * 2.1, at.y + 0.12, at.z - Math.cos(a) * 2.1);
    } else {
      at = this.corpse ? this.corpse.middle(V()) : V(this.p.x, this.p.y, this.p.z);
      at.y = Math.max(at.y, this.p.y) * 0.5 + (this.p.y + 0.7) * 0.5;
      from = V(this.p.x + Math.sin(this.yaw) * 3.2, this.p.y + 2.3, this.p.z + Math.cos(this.yaw) * 3.2);
    }
    // Pull the camera in front of walls.
    const d = from.clone().sub(at), l = d.length();
    d.divideScalar(l);
    from.copy(at).addScaledVector(d, Math.max(0.6, Math.min(l, rayWorld(arr(at), arr(d), l) - 0.25)));
    cam.position.copy(from);
    cam.lookAt(at);
  }

  private drawHud(dt: number, now: number) {
    const { hud } = this, me = this.me(), room = this.room(), ffa = room.mode === 'ffa', t = performance.now();
    if (!this.who(me)) return;
    hud.update(dt);
    hud.health(this.alive ? this.hp : 0, this.agent.hp, this.alive ? this.armor : 0);
    hud.weapon(this.wid, this.ammo[this.slot], this.reloadAt > 0, t < this.boltAt, this.has('storm'), this.nades);
    const locked = this.alive && this.ill('lock');
    this.agent.skills.forEach((s, i) => hud.skill(i, (this.readyAt[i] - now) / 1000, s.cd, this.has(s.id), locked, this.charge));
    const left = (x: number) => (x - now) / 1000;
    hud.effects(this.alive ? BAD.filter((k) => this.ill(k)).map((k) => [k, left(this.ills.get(k)!.until)]) : [], [...this.buffs].filter(([k]) => GOOD[k] && this.has(k)).map(([k, u]) => [GOOD[k], left(u)]));
    if (ffa) hud.score(this.self.k, Math.max(0, ...[...this.everyone()].filter((p) => p.id !== me).map((p) => p.k)), this.endsAt - now);
    else { const own = this.self.team as 'red' | 'blue'; hud.score(this.score[own], this.score[own === 'red' ? 'blue' : 'red'], this.endsAt - now); }
    if (!this.alive) hud.respawnIn((this.respawnAt - t) / 1000);
    const px = (Math.tan(this.spread()) * innerHeight) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));

    /* Name tags: friends always, enemies while they are being aimed at. */
    const tags: Tag[] = [], cam = this.camera, eye = arr(cam.position), fwd = cam.getWorldDirection(V());
    let on: '' | 'foe' | 'own' = '';
    for (const [id, r] of this.remotes) {
      const p = this.who(id);
      if (!p || r.dead || !r.seen) continue;
      const foe = this.hostile(id), chest = V(r.x, r.y + 1.2, r.z), to = chest.clone().sub(cam.position), dist = to.length();
      const clear = lineOfSight(eye, [r.x, r.y + 1.3, r.z]);
      if (this.alive && clear && !(r.f & F.CLOAK && foe) && to.normalize().dot(fwd) > Math.cos(Math.atan(0.42 / dist)) && !this.things.hidden(cam.position, chest) && !(this.gloom > 0.5 && dist > 8)) {
        on = foe ? 'foe' : on || 'own';
        if (foe) this.aimed = { id, until: t + 900 };
      }
      if (foe && (this.aimed.id !== id || t > this.aimed.until || !clear)) continue;
      const s = V(r.x, r.y + (r.f & (F.CROUCH | F.SLIDE) ? 1.55 : 2.06), r.z).project(cam);
      if (s.z < 1) tags.push({ x: (s.x * 0.5 + 0.5) * innerWidth, y: (0.5 - s.y * 0.5) * innerHeight, text: p.name, foe, hp: r.hp / AGENTS[r.s.agent].hp, dim: !clear });
    }
    hud.labels(this.alive ? tags : []);
    hud.crosshair(px, this.alive && this.ads < 0.6 && this.sprint < 0.5, on, locked);

    /* Radar */
    const blips: Blip[] = [];
    for (const [id, r] of this.remotes) {
      if (r.dead || !r.seen) continue;
      const foe = this.hostile(id);
      if (!foe || (this.marks.get(id) ?? 0) > now || (this.pings.get(id) ?? 0) > t) blips.push({ x: r.x, z: r.z, foe, name: foe ? undefined : this.who(id)?.name });
    }
    hud.map.update({ x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.aimYaw }, blips);
    if (this.keys.has('Tab') !== this.boardUp || (this.boardUp && t > this.boardAt)) {
      this.boardUp = this.keys.has('Tab');
      this.boardAt = t + 500;
      hud.scoreboard(this.boardUp ? this.boardNode : null);
    }
  }
  private boardUp = false; private boardAt = 0;
  everyone: () => Iterable<Player> = () => [];
  boardNode: () => HTMLElement = () => document.createElement('div');
}
const CROUCH = ['ControlLeft', 'ControlRight', 'KeyZ'];
const TINT = new THREE.Color();
