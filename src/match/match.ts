import * as THREE from 'three';
import { findMantle, mantleAt, wayAhead } from '../../shared/mantle.js';
import { eyeOver, grasp, headOver, overOf, overViewOf, paced, type Over, type OverView, type Way } from '../characters/vault';
import { lineOfSight, moveBody, overlaps, rayBox, rayShield, rayShot, rayWorld, useMap } from '../../shared/map.js';
import { setBeat } from '../../shared/shapes.js';
import { rayPlayer, rayWire } from '../../shared/hit.js';
import { sound } from '../audio';
import { SKILLS, actionOf, label, type Action } from '../core/keys';
import { AGENTS, BLIZZARD, COMBO, CONJURED, DRUM, F, FOE, MOVE, ORB, OWN, PLAYER, PROJ, QUAKE, SHIELD, SLAM, STRIKE, TARGETS, THORNS, ULT, WEAPONS, boost, gunsOnly, handlingOf, nadeCount, skillName, spare, stock } from '../core/defs';
import { load, save } from '../core/store';
import { AURAS, appear, arc, beat, bond, burst, cast, dart, drift, heard, lunge, mend, pulse, raise, rally, reborn, saved, settle, sprawl, swap, taken, tremble } from '../effects/casts';
import { Fx, type Streak } from '../effects/fx';
import type { Hud, Tag } from '../ui/hud';
import type { Blip } from '../ui/minimap';
import type { Msg, Net } from '../net/net';
import { landing, momentum, type Hit } from '../characters/fall';
import { OwnBody } from '../characters/ownbody';
import { Soldier, posesOf } from '../characters/soldier';
import { Things } from '../effects/things';
import { handling } from '../weapons/handling';
import { Grip, recoilOf, spreadOf, type Stance } from '../weapons/gunplay';
import { CASTS, ViewModel } from '../weapons/viewmodel';
import { newProbe, type World } from '../world/world';
import { Drone } from './drone';
import { FOV, SEATS, WATCHING, seat, type Place } from './shoulder';
import { Takedown } from './takedown';
import { within } from '../../shared/execute.js';

export interface Player { id: number; name: string; agent: string; next: string; team: string; bot: boolean; alive: boolean; locked: boolean; k: number; d: number; a: number;
  /** Damage dealt to others, and taken from anyone. */
  o: number; h: number;
}
export interface RoomInfo { code: string; mode: string; map: string; phase: string; host: number; score: { red: number; blue: number }; left: number; limit: number; minutes: number }

/** Others are drawn slightly in the past. The delay grows when updates arrive late. */
const INTERP = { min: 100, max: 350 };
/** Good effects shown above the skills. */
const GOOD = ['adrenaline', 'edge', 'storm', 'warcry', 'pierce', 'bulwark', 'phase', 'feather', 'drum', 'echo', 'heal', 'ward'];
const BAD = ['blind', 'lock', 'snare', 'bound', 'daze', 'dark', 'frail', 'reel', 'charged', 'burn', 'cold', 'slow'];
/** Skills that carry their user somewhere. */
const MOVES = ['dash', 'jet', 'grapple', 'drift'];
const AURA: [number, string][] = [[F.BURN, 'burn'], [F.FRAIL, 'frail'], [F.WARD, 'ward'], [F.CHARGED, 'charged'], [F.COLD, 'cold'], [F.REEL, 'reel'], [F.BOUND, 'bound'], [F.AWAY, 'away']];
/** Why a skill could not be used. */
const NOFIT: Record<string, string> = { drift: 'Hãy ngắm vào một màn sương của bạn', drill: 'Hãy ngắm vào một bức tường ở gần, không quá dày', heal: 'Không ai trong tầm nhìn cần hồi máu' };
/** Why somebody cannot be finished off by hand. */
const NOEXE: Record<string, string> = { far: 'Áp sát sau lưng địch, hoặc địch đang choáng, bị giữ chân', self: 'Phải đứng vững và rảnh tay', fresh: 'Địch vừa hồi sinh', safe: 'Địch vừa thoát, chưa kết liễu lại được', strong: 'Không khống chế được địch lúc này', air: 'Địch đang ở trên không', room: 'Chỗ này quá chật' };
/** Where the camera is meanwhile, and how far it goes around to the side. */
const STAGE = { back: 2, side: 0.2, up: 0.1, around: 1 };
/** What nobody does while they are held: move, crouch, aim, or have the gun at the left shoulder. */
const STILL = F.VAULT | F.LEFT | F.MOVING | F.CROUCH | F.ADS | F.AIR | F.SPRINT | F.SLIDE;
/** What a good effect is called when it is not a skill by itself. */
const EFFECT: Record<string, string> = { heal: 'Đang truyền máu', edge: 'Phát đầu cực mạnh' };
/** The grenade is held in hand like a skill, in a slot of its own. */
const NADE = -1;
/** Falcon's second press: how long after the first, in ms, and what is left of the speed at the end. */
const LUNGE = { window: 2500, rest: 0.35 };
/** Heard along with the bang, so a blast can be told apart by ear. */
const ECHO: Record<string, string> = { bolt: 'storm', bug: 'emp', strike: 'gust', swoop: 'gust', veil: 'dark', ember: 'molotov', rocket: 'molotov', drill: 'molotov' };
/** Short numbers keep messages small. */
const brief = (a: number[]) => a.map((v) => Math.round(v * 1e4) / 1e4);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type V3 = [number, number, number];
const arr = (v: THREE.Vector3) => v.toArray() as V3;
const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

interface Remote { s: Soldier; x: number; y: number; z: number; yaw: number; pitch: number; f: number; hp: number; walked: number; air: number; ground: number; seen: boolean; dead: boolean; vy: number; /** Going over something, for the hit zones. */ motion?: Soldier['motion']; over: Soldier['crossing'] }
type Row = [number, number, number, number, number, number, number, number, number, number];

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
  alive = false;
  /** Set while a menu covers the game, so keys and mouse are ignored. */
  paused = true;
  endsAt = 0;
  score = { red: 0, blue: 0 };

  private remotes = new Map<number, Remote>();
  private snaps: { now: number; ps: Map<number, Row> }[] = [];
  private interp = INTERP.min; private late = 0;
  private keys = new Set<Action>();
  private fireHeld = false;
  private firePressed = false;
  /** The sight or the scope stays at the eye for as long as the right button is down. */
  private aimHeld = false;

  private p = V(); private v = V();
  private yaw = 0; private pitch = 0;
  /** How far recoil has thrown the view, where it is heading, and how many shots into the burst we are. */
  /** What the last shots have yet to throw the view, in radians. */ private thrown = { x: 0, y: 0 }; private burst = 0; /** Shots since the trigger was pulled. */ private pulls = 0; private sway = 0; private grip = new Grip();
  private eye = PLAYER.eye;
  /** How far the camera still trails behind a step the feet have taken. */
  private stepLag = 0;
  private ads = 0; private sprint = 0; private crouched = false; private ground = true;
  private slideT = 0; private dashT = 0; private sprinting = false;
  /** Falcon: until when the second press works, and whether he is shooting along. */
  private wing = 0; private soaring = false;
  /** On the way over something low, and for how many seconds already. */
  private climb: { way: Way; t: number; set: Over; view: OverView; eye: number } | null = null;
  private pull: { to: THREE.Vector3; until: number; stuck: number } | null = null;
  /** Metres since the last footstep was heard. */
  private strode = 0;
  private seq = 0; private sentAt = 0;
  private hp = 100; private armor = 0;
  private slot = 0; private ammo = [0, 0]; private nades = 0; private reloadAt = 0; private boltAt = 0;
  private nextShot = 0; private firedAt = 0;
  /** When the trigger was last pulled without a shot leaving the gun yet. */
  private pulledAt = 0;
  private readyAt = [0, 0, 0, 0]; private asked = [0, 0, 0, 0]; private rang = [true, true, true, true];
  private charge = 0;
  private buffs = new Map<string, number>();
  /** Whether the second use of a skill that has one is spent. */
  private repeated = false;
  /** Shots left of an ultimate that puts its own in the hands. */
  private loaded = 0;
  private ills = new Map<string, { until: number; dur: number }>();
  private marks = new Map<number, number>();
  private pings = new Map<number, number>();
  /** Who a dead player is looking at: 0 for nobody. */
  private watched = 0; private respawnAt = 0; private diedAt = 0;
  private lookX = 0; private lookY = 0;
  /** Whether the player looks over their own shoulder, and the figure they then see. */
  private third = load('ss.view') === '3'; private figure: Soldier | null = null;
  /** Whether the last picture was seen through a scope. */
  private glass = false;
  /** Streaks of the bullets fired in this frame. */
  private fresh: Streak[] = [];
  /** Size of the flash the shot of this frame gives the figure seen from outside, 0 for none. */
  private flare = 0;
  /** How far the camera is behind and beside whoever it follows; walls push it in at once, and it comes back slowly. */
  private arm = { back: 0, side: 0, up: 0 };
  /** The shoulder the player wants the gun at, and with it the camera: 1 right, -1 left. */
  private hand = 1;
  /** Whether a dead player looks over the other shoulder than the one the team mate has the gun at. */
  private across = 1;
  /** The team mate being watched as the camera sees them: the same way, without the shaking of their hands. */
  private seen = { id: 0, p: V(), yaw: 0, pitch: 0 };
  private time = 0; private gloom = 0; private shade = 0;
  /** How blind somebody else's snow storm makes the player, 0..1. */
  private snowed = 0;
  private corpse: Soldier | null = null;
  /** Everybody being finished off right now. */
  private takedowns: Takedown[] = [];
  /** From which side a dead player sees their own body, turned away from where they looked: whoever held them stands in the way. */
  private aside = 0;
  /** How far the camera has gone around to the side, 0..1. */
  private stage = 0;
  /** The owl while it is being steered, and the player's own body left standing meanwhile. */
  private drone: Drone | null = null; private shell: Soldier | null = null;
  /** The skill whose key is down: being aimed, gathering strength since `at`, or running for as long as it stays down. */
  private held: { i: number; since: number } | null = null;
  private light = newProbe(); private mine = newProbe(); private sunny = 1;
  private aimed = { id: 0, until: 0 };

  constructor(private world: World, private net: Net, private hud: Hud, private who: (id: number) => Player | undefined, private me: () => number, private room: () => RoomInfo) {
    this.fx = new Fx(world.scene);
    this.things = new Things(world, this.fx, () => net.now());
    this.vm = new ViewModel(world.scene.environment);
    this.things.tied = () => [...this.remotes.values()].filter((r) => !r.dead && r.f & F.BOUND).map((r) => [r.x, r.y, r.z] as V3).concat(this.alive && this.ill('bound') ? [arr(this.p)] : []);
    this.own.root.visible = false;
    world.scene.add(this.own.root);
    world.onEnv = (t, k) => { this.vm.scene.environment = t; this.vm.scene.environmentIntensity = k; };
    hud.foe = (id) => this.hostile(id);
    this.listen();
    this.bind();
  }

  private get self() { return this.who(this.me())!; }
  private get agent() { return AGENTS[this.self.agent]; }
  private get wid() { return this.conjured ?? this.agent.weapons[this.slot]; }
  /** The weapon a running ultimate has put in the hands. */
  /** Whether this match is fought with guns alone. */
  private get guns() { return gunsOnly(this.room().mode); }
  private trait(agent = this.self.agent) { return this.guns ? '' : AGENTS[agent].passive.id; }
  private get conjured() { const { id } = this.agent.skills[3]; return this.has(id) ? CONJURED[id as keyof typeof CONJURED] : undefined; }
  /** The ultimate whose shots are in hand instead of those of the gun. */
  private get special() { return this.agent.skills.find((s) => s.shots && this.has(s.id)); }
  hostile(id: number) { return id !== this.me() && (this.room().mode === 'ffa' || this.who(id)?.team !== this.who(this.me())?.team); }
  private hostileTo(a: number, b: number) { return a !== b && (this.room().mode === 'ffa' || this.who(a)?.team !== this.who(b)?.team); }
  private has(id: string) { return (this.buffs.get(id) ?? 0) > this.net.now(); }
  private ill(id: string) { return (this.ills.get(id)?.until ?? 0) > this.net.now(); }
  private boost(stat: 'speed' | 'slide' | 'rate' | 'reload') { return boost([...this.buffs.keys()].filter((id) => this.has(id)), stat); }
  private eyePos() { return V(this.p.x, this.p.y + this.eye, this.p.z); }
  /** The takedown this player is held by. */
  private get caught() { return this.takedowns.find((x) => x.holds(this.me())); }
  private get outside() { return (this.third || !!this.caught) && this.alive && !this.drone; }
  /** The way shots and skills go: along the view, or from the eyes to what the crosshair of the camera behind the shoulder is on. */
  private forward() {
    const d = V(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    if (!this.outside || this.arm.back < 0.05) return d;
    const eye = this.eyePos(), cam = this.shoulder();
    // What is beside or behind the player does not count.
    const from = cam.addScaledVector(d, Math.max(0, eye.clone().sub(cam).dot(d))), [x, y, z] = this.trace(from, arr(d));
    const to = V(x, y, z).sub(from), far = Math.max(1.5, to.length());
    return from.addScaledVector(d, far).sub(eye).normalize();
  }
  /** Where the camera behind the shoulder is. */
  private shoulder() { return this.seat(this.eyePos().setY(this.p.y + this.eye - this.stepLag), this.yaw, this.pitch); }
  private seat(at: THREE.Vector3, yaw: number, pitch: number) { return seat(this.arm, at, yaw, pitch); }
  /** Moves the camera out to its place, as far as the walls let it. */
  private reachOut(at: THREE.Vector3, yaw: number, pitch: number, { back, side, up }: Place, dt: number, haste = 7) {
    const o = arr(at), c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch), ease = 1 - Math.exp(-haste * dt), { arm } = this;
    arm.side += (side - arm.side) * ease;
    // Changing shoulders the camera passes behind the head, so the wall that counts is the one on the side where it is.
    const w = Math.sign(arm.side) || 1, free = Math.max(0, rayWorld(o, [c * w, 0, -s * w], Math.abs(arm.side) + 0.3) - 0.25);
    if (arm.side * w > free) arm.side = free * w;
    arm.up = Math.min(arm.up + (up - arm.up) * ease, Math.max(0, rayWorld(o, [0, 1, 0], 2) - 0.25));
    let most = back;
    // Four corners, so that no wall cuts into the picture.
    for (const [u, v] of [[-0.16, -0.1], [0.16, -0.1], [-0.16, 0.14], [0.16, 0.14]]) most = Math.min(most, rayWorld([o[0] + c * (arm.side + u), o[1] + arm.up + v, o[2] - s * (arm.side + u)], [s * h, -Math.sin(pitch), c * h], back + 0.3) - 0.2);
    arm.back = Math.min(Math.max(0, most), arm.back + (back - arm.back) * ease);
  }
  private over(p: Place, k: number): Place { return { ...p, side: p.side * k }; }
  private turnView() {
    this.third = !this.third;
    save('ss.view', this.third ? '3' : '');
    this.arm = { back: 0, side: 0, up: 0 };
    this.hud.note(`Góc nhìn thứ ${this.third ? 'ba' : 'nhất'}, bấm ${label('view')} để đổi`);
  }
  private muzzle() { return this.outside && this.figure?.root.visible ? this.figure.muzzleWorld(V()) : this.vm.muzzleWorld(this.camera); }

  /** Where a shot starts and which way it goes. Going over something the gun is held aside, and shots follow its barrel instead of the crosshair. */
  private line() {
    const o = this.eyePos(), d = this.forward(), k = handling(this.wid).thrown ? 0 : Math.min(1, this.vm.astray * 1.25);
    if (k < 0.02) return { o, d };
    const at = this.muzzle(), way = this.outside && this.figure?.root.visible ? this.figure.barrelWorld(V()) : this.vm.barrelWorld(this.camera);
    // Not from the other side of a wall the barrel sticks into.
    const out = at.sub(o), far = out.length();
    if (rayWorld(arr(o), arr(out.clone().normalize()), far) >= far) o.addScaledVector(out, k);
    return { o, d: d.lerp(way, k).normalize() };
  }

  start() {
    this.stop();
    this.active = true;
    useMap(this.room().map);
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
    this.dropFigure();
    this.back();
    this.letGo();
    this.snaps = [];
    this.takedowns = [];
    this.marks.clear();
    this.pings.clear();
    this.buffs.clear();
    this.ills.clear();
    this.things.clear();
    this.fx.clear();
    this.hud.show(false);
    this.keys.clear();
    this.fireHeld = this.aimHeld = false;
    this.pull = this.climb = null;
    if (this.world.info) this.weather(null);
  }
  private dropFigure() { this.figure?.dispose(); this.figure = null; }
  private dropCorpse() { this.corpse?.dispose(); this.corpse = null; }
  /** Somebody changed sides: everyone whose colours that touches is dressed again. */
  turned(id: number) {
    const mine = id === this.me();
    for (const [k, r] of [...this.remotes]) {
      if (!mine && k !== id) continue;
      if (r.dead) { this.forget(k); continue; }
      const foe = this.hostile(k), old = r.s;
      r.s = new Soldier(old.agent, foe ? FOE : OWN, { outlined: foe, weapon: old.weapon });
      r.s.root.position.copy(old.root.position);
      r.s.root.visible = old.root.visible;
      this.world.scene.add(r.s.root);
      old.dispose();
    }
    if (mine) { this.marks.clear(); this.pings.clear(); this.watched = 0; } else { this.marks.delete(id); this.pings.delete(id); }
  }
  forget(id: number) { this.remotes.get(id)?.s.dispose(); this.remotes.delete(id); }

  /* ---------- Input ---------- */

  private bind() {
    const canvas = document.getElementById('view')!;
    addEventListener('keydown', (e) => {
      if (!this.active || this.paused) return;
      const a = actionOf(e.code);
      // Ctrl is the crouch key, so browser shortcuts such as Ctrl+S or Ctrl+D must not fire while playing.
      if (a || e.ctrlKey || ['F1', 'Quote', 'Slash', 'AltLeft'].includes(e.code)) e.preventDefault();
      if (a && !e.repeat) this.act(a);
    });
    // Macs report every second press of Caps Lock only as a key coming up.
    const mac = /mac/i.test(navigator.platform);
    addEventListener('keyup', (e) => { const a = actionOf(e.code); if (a && mac && e.code === 'CapsLock' && this.active && !this.paused) this.act(a); this.rest(a); });
    addEventListener('blur', () => { this.keys.clear(); this.fireHeld = this.aimHeld = false; this.letGo(); });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.paused) return;
      if (e.button !== 0 && e.button !== 2) { const a = actionOf(`Mouse${e.button}`); e.preventDefault(); if (a) this.act(a); return; }
      if (this.held) { if (e.button === 0) this.wield(); else if (this.readying) this.letGo(); return; }
      if (!this.alive) { if (e.button === 0) this.watchNext(); return; }
      if (e.button === 0) { this.fireHeld = true; this.firePressed = true; }
      if (e.button === 2) { this.aimHeld = true; this.throwAll(); }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.fireHeld = false; if (this.held?.since) this.release(); }
      if (e.button === 2) this.aimHeld = false;
      // The side buttons would leave the page.
      if (this.active && e.button > 2) e.preventDefault();
      this.rest(actionOf(`Mouse${e.button}`));
    });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('wheel', (e) => {
      if (!this.active || this.paused) return;
      e.preventDefault(); // Ctrl with the wheel would zoom the page.
      if (this.alive && !this.drone && Math.abs(e.deltaY) > 3) this.switchTo(1 - this.slot);
    }, { passive: false });
    addEventListener('mousemove', (e) => {
      if (!this.active || this.paused || document.pointerLockElement !== canvas) return;
      // Some browsers report a huge jump right after locking the pointer.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.look(e.movementX, e.movementY);
    });
  }
  /** A key goes down. */
  private act(a: Action) {
    this.keys.add(a);
    if (a === 'map') this.hud.map.toggle();
    if (!this.alive) { if (a === 'shoulder') this.across = -this.across; return; }
    if (this.caught) return;
    if (a === 'execute') this.finishOff();
    if (a === 'shoulder' && !this.drone) { this.hand = -this.hand; sound.click(null, 1100); }
    if (a === 'view' && !this.drone) this.turnView();
    const skill = SKILLS.indexOf(a as (typeof SKILLS)[number]);
    if (skill >= 0) this.press(skill);
    if (this.drone) return;
    if (a === 'reload') this.reload();
    if (a === 'nade') this.takeNade();
    if (a === 'primary') this.switchTo(0);
    if (a === 'sidearm') this.switchTo(1);
    if (a === 'crouch') this.trySlide();
  }
  /** A key comes up again. */
  private rest(a: Action | undefined) {
    if (!a) return;
    this.keys.delete(a);
  }
  private tilt(by: number) { this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch + by)); }
  look(dx: number, dy: number) {
    const half = (fov: number) => Math.tan((fov * Math.PI) / 360), k = (0.0021 * this.sens * half(this.camera.fov)) / half(FOV);
    this.yaw -= dx * k;
    this.tilt(-dy * k);
    this.grip.pull(dy * k);
    this.lookX += dx * k;
    this.lookY += dy * k;
  }

  private switchTo(i: number) {
    if (this.caught) return;
    if (this.readying) this.letGo();
    if (i === this.slot || this.conjured) return;
    this.slot = i;
    this.reloadAt = this.boltAt = 0;
    this.burst = 0;
    this.vm.setWeapon(this.wid);
    sound.click(null, 1300);
  }
  private reload() {
    const w = WEAPONS[this.wid];
    if (this.reloadAt || this.special || this.conjured || this.ammo[this.slot] >= w.mag) return;
    const ms = w.reload * 1000 * this.boost('reload') * (this.trait() === 'quick' ? 0.7 : 1);
    this.reloadAt = performance.now() + ms;
    this.boltAt = 0;
    this.sync(true);
    this.net.send({ t: 'reload' });
    this.vm.reload(ms);
    this.figure?.startReload(ms);
    sound.reload(null, ms, this.wid);
  }
  private locked() {
    if (!this.ill('lock')) return false;
    sound.deny();
    this.hud.note('Đang bị khoá, chưa dùng được');
    return true;
  }
  /** In the shadows, or with a skill in hand, nothing can be shot or thrown. */
  private away() {
    const why = this.has('phase') ? `Đang ở trong bóng, bấm ${label('ult')} để hiện hình` : this.held || this.has('heal') ? 'Đang bận tay' : '';
    if (!why) return false;
    sound.deny();
    this.hud.note(why);
    return true;
  }
  private takeNade() {
    if (this.guns) { sound.deny(); this.hud.note('Chế độ Đấu súng không có lựu đạn'); return; }
    if (this.held?.i === NADE) { this.letGo(); return; }
    if (this.nades <= 0) { sound.deny(); this.hud.note('Hết lựu đạn'); return; }
    if (this.readying) this.letGo();
    if (this.locked() || this.away()) return;
    this.held = { i: NADE, since: 0 };
    sound.click(null, 1500);
  }
  private throwNade() {
    this.nades--;
    this.sync(true);
    this.net.send({ t: 'nade', o: brief(arr(this.eyePos())), d: brief(this.sight('nade')) });
    this.vm.gesture('fpG');
    sound.click(null, 900);
  }
  private trySlide() {
    if (this.ground && this.sprint > 0.5 && !this.ill('slow') && Math.hypot(this.v.x, this.v.z) > 5) { this.slideT = MOVE.slideTime; sound.skill('dash', null); }
  }
  /** What pressing a skill again would do right now, if anything. */
  private repeat(i: number) {
    const s = this.agent.skills[i];
    if (!s.again || !this.alive) return '';
    const out = s.id === 'owl' ? !!this.drone : s.id === 'jet' ? !this.ground && this.net.now() < this.wing : !this.repeated && this.things.waits(s.id, this.me());
    return out || this.has(s.id) ? s.again : '';
  }
  private ask(i: number, k = 1, d = arr(this.forward())) { this.net.send({ t: 'skill', i, o: brief(arr(this.eyePos())), d: brief(d), k: Math.round(k * 100) / 100 }); }
  /** A skill key goes down. It takes in hand what has to be aimed or held, or puts it away again; the rest runs at once. */
  private press(i: number) {
    if (this.guns) { sound.deny(); this.hud.note('Chế độ Đấu súng không dùng kỹ năng'); return; }
    const now = this.net.now(), s = this.agent.skills[i];
    if (this.held && !this.readying) return;
    if (this.held?.i === i) { this.letGo(); return; }
    this.letGo();
    if (this.locked()) return;
    if (this.repeat(i)) { if (s.id === 'jet' && !this.lunge(s.reach!)) return; this.ask(i); if (!this.drone) this.vm.gesture(CASTS[i]); return; }
    if (this.drone) { sound.deny(); return; }
    if (now < this.readyAt[i] - spare(s) || (s.ult && this.charge < ULT.full)) {
      sound.deny();
      if (s.ult) this.hud.note(`Chiêu cuối mới nạp ${this.charge}%`);
      return;
    }
    if (s.aim || s.hold !== undefined) { this.held = { i, since: 0 }; sound.click(null, 1500); } else this.useSkill(i);
  }
  /** Whether the thing in hand has not been used yet. Only a skill that runs for as long as the button is down stays in hand while it does. */
  private get readying() { return !!this.held && !(this.held.since && this.agent.skills[this.held.i].hold === 0); }
  /** How much strength the held button has gathered, 0..1. */
  private get gathered() { const { held } = this, s = held && this.agent.skills[held.i]; return s?.hold ? (held!.since ? Math.min(1, (performance.now() - held!.since) / (s.hold * 1000)) : 0) : 1; }
  /** The left button goes down with something in hand. */
  private wield() {
    const held = this.held!, hold = this.agent.skills[held.i]?.hold;
    if (hold === undefined) { this.letGo(); if (held.i === NADE) this.throwNade(); else this.useSkill(held.i); return; }
    held.since = performance.now();
    if (!hold) { this.hud.aiming(''); this.useSkill(held.i); }
  }
  /** The button comes up again after holding it: strength is let loose, what was running stops. */
  private release() {
    const { i } = this.held!, k = this.gathered, ready = this.readying;
    this.letGo();
    if (ready) this.useSkill(i, k); else this.ask(i);
  }
  private letGo() { this.held = null; this.things.aim(null); this.things.target(null); this.hud.aiming(''); }
  /** Shows what the thing in hand would do now. */
  private preview() {
    if (!this.held || !this.readying) return;
    const s = this.agent.skills[this.held.i] as (typeof this.agent.skills)[number] | undefined;
    if (s?.hold === 0) { this.hud.aiming(s.name, 'Giữ chuột trái', 'truyền máu'); return; }
    if (!s?.hold) {
      // Rounded like the message to the server, so both work out the very same throw.
      const o = brief(arr(this.eyePos())) as V3, id = s?.id ?? 'nade', d = brief(this.sight(id)) as V3;
      const end = this.things.target({ id, o, d, yaw: this.yaw, reach: s?.reach, prey: id === 'strike' ? this.prey(s!.reach!) : undefined, gap: id === 'slam' && this.has('bulwark') ? SLAM.gap : undefined }, this.eyePos());
      this.hud.aiming(`${s?.name ?? 'Lựu đạn'} · ${Math.round(Math.hypot(end![0] - o[0], end![2] - o[2]))} m`, 'Chuột trái', s ? 'dùng' : 'ném');
      return;
    }
    this.hud.aiming(s.name, 'Giữ chuột trái', 'lấy đà, thả ra để dùng');
    const drum = [...this.things.ents.values()].some((e) => e.kind === 'drum' && e.by === this.me() && this.p.distanceTo(V(e.x, e.y, e.z)) < DRUM.radius);
    this.things.aim(arr(this.p), this.yaw, QUAKE.half * (drum ? COMBO.reach : 1), QUAKE.near + (QUAKE.far - QUAKE.near) * this.gathered);
  }
  /** The way something is sent. With an enemy in the crosshair it comes down at their feet and not on the ground far behind them; what flies straight goes straight. */
  private sight(id: string): V3 {
    const c = PROJ[id], o = this.eyePos(), d = this.forward(), flat = Math.hypot(d.x, d.z);
    let near = rayWorld(arr(o), arr(d), 90), to = d;
    if (!c || (c.reach && !c.bursts)) for (const [who, r] of this.remotes) {
      if (r.dead || !r.seen || r.f & F.CLOAK || !this.hostile(who)) continue;
      const x = r.x - o.x, z = r.z - o.z, l = (x * d.x + z * d.z) / flat ** 2, high = o.y + d.y * l - r.y;
      if (l <= 0 || l >= near || Math.abs(x * d.z - z * d.x) / flat > 0.55 || high < -0.2 || high > 2.1 || this.things.hidden(o, V(r.x, r.y + 1, r.z))) continue;
      near = l;
      to = V(x, r.y + 0.05 - o.y, z).normalize();
    }
    return arr(to);
  }
  /** Where the enemies stand that missiles would go after: those whose place is known, the ones next to the crosshair first. */
  private prey(reach: number) {
    const now = this.net.now(), f = this.forward(), o = this.eyePos(), known = [...this.marks].filter(([id, until]) => until > now && this.hostile(id)).map(([id]) => this.where(id)).filter((p) => p && this.p.distanceTo(V(...p)) < reach) as V3[];
    const off = (p: V3) => V(...p).add(V(0, 1, 0)).sub(o).angleTo(f);
    return known.sort((a, b) => off(a) - off(b)).slice(0, STRIKE.count);
  }
  /** Shoots off along the crosshair, up or down as well. */
  private lunge(reach: number) {
    if (this.ill('snare')) { sound.deny(); this.hud.note('Đang bị trói chân'); return false; }
    const jet = this.agent.skills.find((s) => s.id === 'jet')!;
    this.wing = 0;
    this.v.copy(this.forward().multiplyScalar(reach / jet.dur));
    this.dashT = jet.dur;
    this.soaring = true;
    this.sync(true);
    return true;
  }
  private useSkill(i: number, k = 1) {
    const now = this.net.now(), s = this.agent.skills[i], eye = this.eyePos(), dir = this.forward();
    if (this.ill('snare') && MOVES.includes(s.id)) { sound.deny(); this.hud.note('Đang bị trói chân'); return; }
    let anchor = 0;
    if (s.id === 'grapple') {
      anchor = rayShot(arr(eye), arr(dir), s.reach! + 1);
      if (anchor > s.reach! || anchor < 2.5) { sound.deny(); this.hud.note(anchor < 2.5 ? 'Quá gần để bắn móc' : 'Ngoài tầm móc'); return; }
    }
    this.readyAt[i] = Math.max(now, this.readyAt[i]) + (s.ult ? 1000 : s.cd * 1000);
    if (s.ult) this.charge = 0;
    this.asked[i] = now;
    if (s.again) this.repeated = false;
    this.rang[i] = false;
    this.sync(true);
    this.ask(i, k, s.aim ? this.sight(s.id) : undefined);
    this.vm.gesture(CASTS[i]);
    // Movement skills run at once; waiting for the server would feel sluggish.
    if (s.id === 'dash') {
      const d = this.wish();
      if (!d.lengthSq()) d.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.v.copy(d.normalize().multiplyScalar(s.speed!));
      this.dashT = s.dur;
    }
    if (s.id === 'jet') { this.v.y = s.speed!; this.ground = false; this.wing = now + LUNGE.window; }
    if (s.id === 'grapple') {
      const at = eye.clone().addScaledVector(dir, anchor);
      this.pull = { to: at.clone().addScaledVector(dir, -0.45).add(V(0, -0.25, 0)), until: performance.now() + (anchor / s.speed!) * 1000 + 450, stuck: 0 };
      this.things.rope(() => this.eyePos().add(V(Math.cos(this.yaw) * 0.25, -0.35, -Math.sin(this.yaw) * 0.25)), arr(at), (anchor / s.speed!) * 1000 + 250, this.agent.color);
      this.fx.strike(arr(at), 0xffe0a0, 14);
    }
  }

  /** The enemy within reach of the knife, by number, or minus the number of a copy; 0 for nobody. */
  private prone() {
    if (!this.alive || this.caught || this.drone || this.busy || this.has('phase') || !this.ground || this.slideT > 0 || this.dashT > 0 || this.pull || ['daze', 'snare', 'bound'].some((k) => this.ill(k))) return 0;
    const me = { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.yaw }, chest: V3 = [me.x, me.y + 1.1, me.z];
    let near = Infinity, found = 0;
    const weigh = (id: number, q: { x: number; y: number; z: number; yaw: number }, stunned: boolean) => {
      const l = Math.hypot(q.x - me.x, q.z - me.z);
      if (l < near && within(me, q, stunned) && lineOfSight(chest, [q.x, q.y + 1.1, q.z])) { near = l; found = id; }
    };
    for (const [id, r] of this.remotes) if (!r.dead && r.seen && this.hostile(id) && !(r.f & (F.CLOAK | F.AIR)) && !this.takedowns.some((x) => x.has(id))) weigh(id, r, !!(r.f & F.STUN));
    // A copy has to be as tempting as the real one.
    for (const e of this.things.ents.values()) if (e.kind === 'decoy' && e.hostile) weigh(-e.id, e, false);
    return found;
  }
  private finishOff() {
    const id = this.prone();
    if (!id) { sound.deny(); this.hud.note(NOEXE.far); return; }
    this.sync(true);
    this.net.send({ t: 'exe', id, at: Math.round(this.net.now() - this.interp) });
  }
  /** The figure of somebody, also of the player. */
  private body(id: number) { return id === this.me() ? this.shape() : this.remotes.get(id)?.s; }
  private seize(m: Msg) {
    const x = new Takedown(m, this.net.now()), k = this.body(m.k), v = this.body(m.v), me = this.me();
    if (!k || !v) return;
    this.takedowns = this.takedowns.filter((o) => !o.has(m.k) && !o.has(m.v));
    this.takedowns.push(x);
    k.execute('killer', v, x.times);
    v.execute('victim', k, x.times);
    sound.click(m.k === me ? null : { x: m.stand[0], y: m.stand[1] + 1, z: m.stand[2] }, 1700, x.times.lower);
    if (!x.has(me)) return;
    this.letGo();
    if (this.drone) this.back();
    Object.assign(this, { ads: 0, sprint: 0, sprinting: false, slideT: 0, dashT: 0, soaring: false, crouched: false, reloadAt: 0, boltAt: 0, stage: 0.4 });
    this.arm = { back: 1.6, side: 0.1, up: 0.1 };
    this.v.set(0, 0, 0);
    if (m.v === me) { this.yaw = m.yaw; this.pitch = 0; this.hud.say('Bị khống chế', `${this.who(m.k)?.name} đang kết liễu bạn`); }
  }
  /** Runs the takedowns on, lets bodies drop, and gives the player their eyes back. */
  private stepTakedowns(dt: number) {
    const me = this.me();
    for (const x of [...this.takedowns]) {
      const held = x.k === me && x.holds(me);
      x.run(this.net.now());
      for (const id of [x.k, x.v]) { const act = (id === me ? this.figure ?? this.corpse : this.remotes.get(id)?.s)?.act; if (act) act.t = Math.max(0, x.t - dt); }
      if (held && !x.holds(me) && this.alive) {
        this.pitch = Math.max(-0.4, Math.min(0.4, this.pitch));
        this.vm.raise();
        this.nextShot = performance.now() + (x.when.done - x.when.view) * 1000;
        if (!this.third) this.arm = { back: 0, side: 0, up: 0 };
      }
      if (x.dead && x.t >= x.when.free) { this.drop(x); x.dead = false; }
      if (x.t > Math.max(x.when.done, x.when.free) + 0.5) this.takedowns.splice(this.takedowns.indexOf(x), 1);
    }
  }
  /** The arm around the neck lets go. */
  private drop(x: Takedown) {
    const s = x.v === this.me() ? this.corpse : this.remotes.get(x.v)?.s, { p } = x.spot(x.v), sin = Math.sin(x.yaw), cos = Math.cos(x.yaw);
    const hit = this.hitOf(p, [p[0] + sin, p[1], p[2] + cos], { x: 0, y: 0, z: 0 });
    s?.die({ ...hit, push: { x: -sin * 0.6, z: -cos * 0.6 }, crouch: 0.5 });
  }

  /* ---------- Server messages ---------- */

  private listen() {
    const on = (t: string, f: (m: Msg) => void) => this.net.on(t, (m) => { if (this.active) f(m); });
    on('spawn', (m) => { if (m.id === this.me()) this.spawnSelf(m); else this.spawnRemote(m); if (m.raised) reborn(this.fx, [m.x, m.y, m.z]); });
    on('fix', (m) => { this.seq = m.seq; this.p.set(m.x, m.y, m.z); this.v.set(0, 0, 0); this.pull = this.climb = null; });
    on('push', (m) => { this.v.fromArray(m.v); this.ground = false; this.pull = this.climb = null; this.fx.shake = 0.8; });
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
      this.hud.damaged(this.yaw - to, m.dmg);
      this.fx.shake = Math.max(this.fx.shake, Math.min(0.5, m.dmg / 90));
      sound.hurt();
    });
    on('gone', (m) => this.things.land(m.id));
    on('ents', (m) => { this.things.clear(); for (const e of m.ents) this.things.add({ t: 'ea', e }, e.by !== this.me() && e.team !== this.self.team, e.by === this.me(), this.who(e.by)?.agent); });
    on('ult', (m) => {
      if (m.v >= ULT.full && this.charge < ULT.full && this.alive) { sound.full(); this.hud.note(`${this.agent.skills[3].name} đã sẵn sàng, bấm ${label('ult')}`); }
      this.charge = m.v;
    });
    on('hm', (m) => this.hud.hit(!!m.head, !!m.kill, m.dmg, m.part));
    on('shot', (m) => {
      const r = this.remotes.get(m.id);
      if (!r) return;
      r.s.fire();
      const from = r.s.muzzleWorld(V());
      if (handling(m.w).flash) this.fx.muzzle(from, handling(m.w).flash * 2);
      sound.shot(m.w, from, m.id);
      const hands = () => arr(r.s.muzzleWorld(V()));
      if (WEAPONS[m.w]?.bolt) sound.bolt(from, WEAPONS[m.w].bolt!);
      for (const e of m.e) this.impact(from, e, m.x ? 0x9f7bff : undefined, m.w, m.id, hands);
      if (this.hostile(m.id) && this.trait(r.s.agent) !== 'silent') this.pings.set(m.id, performance.now() + 1500);
    });
    on('tshot', (m) => {
      const from = this.things.aimTurret(m.id, m.e);
      if (!from) return;
      this.fx.muzzle(from, 0.35);
      sound.shot('turret', from, `turret${m.id}`);
      this.impact(from, m.e);
    });
    on('rl', (m) => { const r = this.remotes.get(m.id); if (r) { r.s.startReload(m.d); sound.reload(r.s.root.position, m.d, r.s.weapon); } });
    on('proj', (m) => this.things.launch(m));
    on('boom', (m) => this.onBoom(m));
    on('ea', (m) => this.addThing(m));
    on('back', (m) => this.drone?.p.set(m.x, m.y, m.z));
    on('dart', (m) => { dart(this.fx, m.a, m.b, !!m.hit); sound.skill('snare', { x: m.b[0], y: m.b[1], z: m.b[2] }); if (m.id === this.me()) this.hud.note(m.hit ? `Đã đánh dấu ${this.who(m.hit)?.name}` : 'Phi tiêu trượt'); });
    on('mend', (m) => { const a = this.where(m.id); for (const id of m.to) { const b = this.where(id); if (a && b) { mend(this.fx, a, b); if (id === m.id || id === this.me()) sound.skill('heal', { x: b[0], y: b[1], z: b[2] }); } } });
    on('er', (m) => { if (m.id === this.drone?.id) this.back(); const e = this.things.ents.get(m.id); if (m.fx === 2 && e) sound.skill('emp', e); this.things.remove(m.id, m.fx ?? 0); });
    on('strike', (m) => {
      const foe = m.by !== this.me() && this.hostile(m.by);
      this.things.warn([m.x, m.y, m.z], STRIKE.radius, m.dur, foe, true);
      sound.incoming({ x: m.x, y: 12, z: m.z });
      if (foe || m.by === this.me()) this.flee(m.x, m.y, m.z, STRIKE.radius + 1.5, 'Tên lửa sắp rơi vào chỗ bạn');
    });
    on('rift', (m) => {
      const foe = m.by !== this.me() && this.hostile(m.by);
      this.things.warn(m.p, m.r, m.dur, foe, false);
      tremble(this.fx, m.p, m.r, m.dur / 1000);
      sound.beat('quake', { x: m.p[0], y: m.p[1], z: m.p[2] });
      if (foe) this.flee(m.p[0], m.p[1], m.p[2], m.r, 'Đất dưới chân sắp nứt');
    });
    on('lunge', (m) => { lunge(this.fx, m.p, m.d); sound.skill('gust', m.id === this.me() ? null : { x: m.p[0], y: m.p[1], z: m.p[2] }); });
    on('swoop', (m) => { const e = this.things.ents.get(m.id); if (e) { e.dive = true; sound.skill('owl', e); } });
    on('beat', (m) => {
      beat(this.fx, m.p, m.r, m.n);
      sound.skill('drum', { x: m.p[0], y: m.p[1], z: m.p[2] });
      this.jolt(m.p, m.r, 0.5 + m.n * 0.2);
    });
    on('risen', (m) => { saved(this.fx, m.p); sound.skill('revive', { x: m.p[0], y: m.p[1], z: m.p[2] }); if (m.id === this.me()) this.hud.say('Hồi sinh', `${skillName('revive')} đã cứu bạn`); });
    on('orb', (m) => { taken(this.fx, m.p, this.where(m.id)); if (m.id === this.me()) this.hud.note(`+${ULT.orb}% chiêu cuối`); });
    on('skill', (m) => this.onSkill(m));
    on('buff', (m) => {
      if (m.id !== this.me()) return;
      this.buffs.set(m.k, this.net.now() + m.dur);
      if (this.conjured && this.reloadAt) { this.reloadAt = 0; this.ammo[this.slot] = this.full(); }
    });
    on('buffend', (m) => { if (m.id === this.me()) this.buffs.delete(m.k); });
    on('load', (m) => { this.loaded = m.n; this.reloadAt = 0; });
    on('quake', (m) => this.things.quake(m, m.by !== this.me() && this.hostile(m.by)));
    on('pulse', (m) => {
      const foe = m.id !== this.me() && this.hostile(m.id);
      // Enemies hear it, but the ring would show them where she is.
      if (!foe) pulse(this.fx, m.p, m.reach);
      sound.skill('pulse', { x: m.p[0], y: m.p[1], z: m.p[2] });
    });
    on('fx', (m) => {
      if (m.k === 'clear') { this.ills.clear(); return; }
      this.ills.set(m.k, { until: this.net.now() + m.dur, dur: m.dur });
      if (m.k === 'lock' && this.readying) this.letGo();
      if (m.k === 'blind') sound.ringing(m.dur / 1000);
      if (m.k === 'daze') { this.fx.shake = 1; sound.skill('daze', null); }
      if (m.k === 'dark') sound.skill('dark', null);
      if (m.k === 'snare' || (m.k === 'bound' && m.dur)) sound.skill('snare', null);
      if (m.k === 'lock') { sound.skill('emp', null); this.hud.say('Súng bị khoá', 'Tìm chỗ nấp cho tới khi hết hiệu lực'); }
    });
    on('nofit', (m) => {
      this.letGo();
      this.asked[m.slot] = this.readyAt[m.slot] = 0;
      this.pull = this.climb = null;
      const s = this.agent.skills[m.slot];
      if (s.ult) this.charge = ULT.full;
      sound.deny();
      this.hud.note(NOFIT[s.id] ?? 'Chỗ này không đủ khoảng trống');
    });
    on('blink', (m) => {
      if (!m.ent) { drift(this.fx, m.a, m.b); return; }
      swap(this.fx, m.a, m.b);
      this.things.hop(m.ent, m.a);
      for (const [x, y, z] of [m.a, m.b]) sound.skill('dash', { x, y, z });
      if (m.id === this.me()) this.repeated = true;
    });
    on('arc', (m) => { arc(this.fx, m.a, m.b); sound.skill('arc', { x: m.b[0], y: m.b[1], z: m.b[2] }); });
    on('bond', (m) => {
      bond(this.fx, m.a, m.b);
      const me = this.me();
      if (m.id !== m.to && m.id === me) this.hud.note(`${skillName('ward')} theo ${this.who(m.to)?.name}`);
      else if (m.id !== m.to && m.to === me) this.hud.note(`${this.who(m.id)?.name} gắn ${skillName('ward')} cho bạn`);
    });
    on('saved', (m) => { saved(this.fx, m.p); sound.skill('heal', { x: m.p[0], y: m.p[1], z: m.p[2] }); });
    on('cd', (m) => { const now = this.net.now(); this.readyAt = m.cd.map((c: number) => now + c); for (const i of m.hot ?? []) this.hud.linked(i); });
    on('jam', (m) => {
      const now = this.net.now();
      this.readyAt = m.cd.map((c: number) => now + c);
      this.rang = this.readyAt.map((t) => t <= now);
      this.hud.say('Kỹ năng bị khoá', 'Dính xung điện của địch');
      sound.skill('emp', null);
    });
    on('mark', (m) => {
      const until = this.net.now() + m.dur;
      for (const id of m.ids) { this.marks.set(id, Math.max(until, this.marks.get(id) ?? 0)); const at = m.heard && this.where(id); if (at) heard(this.fx, at); }
    });
    on('kill', (m) => this.onKill(m));
    on('exe', (m) => this.seize(m));
    on('exeno', (m) => { sound.deny(); this.hud.note(NOEXE[m.why] ?? NOEXE.far); });
    on('exehit', (m) => { this.fx.strike(m.p, 0xff5a3c, 16); sound.click({ x: m.p[0], y: m.p[1], z: m.p[2] }, 520); if (this.takedowns.some((x) => x.v === m.v && x.has(this.me()))) this.fx.shake = Math.max(this.fx.shake, 0.35); });
    on('exeend', (m) => {
      const x = this.takedowns.find((o) => o.k === m.k && o.v === m.v);
      if (!x) return;
      this.takedowns.splice(this.takedowns.indexOf(x), 1);
      for (const id of [m.k, m.v]) (id === this.me() ? this.figure : this.remotes.get(id)?.s)?.act?.cancel();
      if (x.holds(this.me())) { this.arm = { back: 0, side: 0, up: 0 }; this.vm.raise(); }
    });
  }

  /** A warning, but not one for every missile of a volley. */
  private flee(x: number, y: number, z: number, near: number, why: string) {
    const t = performance.now();
    if (t < this.warned || !this.alive || this.p.distanceTo(V(x, y, z)) > near) return;
    this.warned = t + 2500;
    this.hud.say('Chạy ngay!', why);
  }
  private warned = 0;
  private jolt(p: V3, reach: number, k: number) { this.fx.shake = Math.max(this.fx.shake, k * (1 - this.p.distanceTo(V(...p)) / reach)); }
  /** Rounds a full magazine of the gun itself holds. */
  private full() { return WEAPONS[this.agent.weapons[this.slot]].mag; }

  /** Where somebody stands, if they are in sight of this machine at all. */
  private where(id: number): V3 | null { if (id === this.me()) return this.alive ? arr(this.p) : null; const r = this.remotes.get(id); return r && !r.dead ? [r.x, r.y, r.z] : null; }
  addThing(m: Msg) {
    this.things.add(m, m.e.by !== this.me() && (this.room().mode === 'ffa' || m.e.team !== this.self.team), m.e.by === this.me(), this.who(m.e.by)?.agent);
    if (m.e.kind === 'owl' && m.e.by === this.me() && this.alive) this.board(m.e);
    if (m.e.kind === 'thorns') { sprawl(this.fx, [m.e.x, m.e.y, m.e.z], THORNS.radius); sound.skill('thorns', m.e); }
    if (m.e.kind === 'smoke') settle(this.fx, [m.e.x, m.e.y, m.e.z]);
    if (m.e.kind === 'blizzard') raise(this.fx, [m.e.x, m.e.y, m.e.z], BLIZZARD.radius);
  }

  private onBoom(m: Msg) {
    const at = { x: m.p[0], y: m.p[1], z: m.p[2] }, p = m.p as V3;
    this.things.land(m.id);
    switch (m.kind) {
      case 'molotov': sound.skill('molotov', at); sound.boom(at, 0.35); break;
      case 'thorns': case 'magnet': case 'yank': sound.skill(m.kind, at); break;
      case 'lance': sound.skill('lance', at); break;
      case 'disc': sound.skill('emp', at); break;
      case 'wire': sound.skill('snare', at); break;
      case 'flash': sound.bang(at); break;
      case 'veil': break;
      case 'keg': if (m.r) sound.boom(at, m.r / 6); else sound.click(at, 700); break;
      default: sound.boom(at, m.r / 6);
    }
    if (ECHO[m.kind]) sound.skill(ECHO[m.kind], at);
    burst(this.fx, m.kind, p, m.r, this.camera.position, m.d);
  }

  private onSkill(m: Msg) {
    const mine = m.id === this.me(), at = m.p as V3, pos = mine ? null : { x: at[0], y: at[1] + 1, z: at[2] }, { fx } = this;
    if (mine) this.asked[m.slot] = 0;
    if (m.slot === 3) this.hud.herald(this.who(m.id), m.skill);
    // The blow of these comes later, where it lands.
    if (m.skill !== 'slam') sound.skill(m.skill, pos);
    const r = this.remotes.get(m.id);
    // A ring opening at your own feet on every small boost would only be in the way.
    if (!mine || m.skill !== 'adrenaline') cast(fx, m.skill, { at, yaw: mine ? this.yaw : r?.yaw ?? 0 });
    if (m.skill === 'warcry') for (const q of this.everyone()) { const p = q.id === m.id || !this.hostileTo(q.id, m.id) ? this.where(q.id) : null; if (p) rally(fx, p); }
    if (m.skill === 'grapple' && r) {
      const d = V(0, 0, -1).applyEuler(new THREE.Euler(r.pitch, r.yaw, 0, 'YXZ')), o = V(at[0], at[1] + 1.5, at[2]), l = Math.min(24, rayWorld(arr(o), arr(d), 25));
      this.things.rope(() => V(r.x, r.y + 1.2, r.z), arr(o.addScaledVector(d, l)), l * 50 + 200, AGENTS[r.s.agent].color);
    }
  }

  private onKill(m: Msg) {
    const k = this.who(m.k), v = this.who(m.v), me = this.me();
    this.hud.kill(k, v, m.w, m.head, me);
    const shooter = m.k === m.v ? undefined : m.k === me ? this.p : this.remotes.get(m.k), from: V3 | null = shooter ? [shooter.x, shooter.y, shooter.z] : null;
    // Somebody finished off by hand goes down when they are let go of.
    const held = m.w === 'execute' ? this.takedowns.find((x) => x.v === m.v) : undefined, figure = held && this.shape();
    if (held) held.dead = true;
    if (m.v === me) {
      this.alive = false;
      this.aside = held ? STAGE.around : 0;
      this.watched = 0;
      this.across = 1;
      this.diedAt = performance.now();
      this.respawnAt = this.diedAt + m.respawn;
      this.buffs.clear();
      this.ills.clear();
      this.pull = this.climb = null;
      this.back();
      this.letGo();
      this.hud.died(m.k === me ? null : k ?? null, m.w, m.head);
      this.hud.scoped(false);
      this.dropCorpse();
      if (figure) { this.corpse = figure; this.figure = null; return; }
      this.corpse = new Soldier(this.self.agent, OWN, { weapon: this.wid });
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
    if (r && held) r.dead = true;
    else if (r) { r.dead = true; r.s.die(this.hitOf([r.x, r.y, r.z], from, { ...r.s.going(), y: r.f & F.AIR ? r.vy : 0 })); }
    if (m.k !== me) return;
    const multi = ['', '', 'Hạ đôi', 'Hạ ba', 'Hạ bốn', 'Hạ năm'][Math.min(5, m.multi)];
    const streak = m.streak >= 5 && m.streak % 5 === 0 ? `Chuỗi ${m.streak}` : '';
    this.hud.say(multi || streak || (m.head ? 'Trúng đầu' : 'Đã hạ'), m.ended >= 3 ? `Chặn chuỗi ${m.ended} của ${v?.name}` : v?.name ?? '');
  }

  /** What a body falling at `at`, moving at `v`, meets: the way the shot from `by` throws it, how far it can go, on which side there is room to lie, and how deep the floor is. */
  private hitOf(at: V3, by: V3 | null, v: { x: number; y: number; z: number }): Hit {
    useMap(this.room().map);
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
    Object.assign(this, { yaw: m.yaw, pitch: 0, hp: m.hp, armor: 0, seq: m.seq, alive: true, slot: 0, loaded: 0, reloadAt: 0, boltAt: 0, burst: 0, ads: 0, eye: PLAYER.eye, slideT: 0, dashT: 0, wing: 0, soaring: false, crouched: false, pull: null });
    this.thrown = { x: 0, y: 0 };
    const now = this.net.now();
    this.readyAt = m.cd.map((c: number) => now + c);
    this.rang = m.cd.map((c: number) => c <= 0);
    this.charge = m.ult ?? 0;
    this.buffs.clear();
    this.ills.clear();
    this.self.agent = m.agent;
    this.ammo = this.agent.weapons.map((w) => WEAPONS[w].mag);
    this.nades = this.guns ? 0 : nadeCount(m.agent);
    this.vm.setAgent(m.agent);
    this.own.wear(m.agent);
    this.hud.agent(m.agent, this.guns);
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
      const foe = this.hostile(m.id);
      r = { s: new Soldier(m.agent, foe ? FOE : OWN, { outlined: foe }), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: 0, hp: m.hp, walked: 0, air: 0, ground: 0, seen: false, dead: false, vy: 0, over: null };
      this.world.scene.add(r.s.root);
      this.remotes.set(m.id, r);
    }
    r.s.revive();
    Object.assign(r, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, hp: m.hp, dead: false, seen: false });
    r.s.root.position.set(m.x, m.y, m.z);
    this.marks.delete(m.id);
  }

  /** hands: where the weapon of `by` is from now on, for lightning that stays tied to it. */
  private impact(from: THREE.Vector3, e: number[], color?: number, w = '', by = this.me(), hands: () => V3 = () => arr(this.muzzle())) {
    const p: V3 = [e[0], e[1], e[2]];
    let streak: Streak | undefined;
    if (w === 'beam') this.things.beam(by, hands, p); else if (w === 'blade') this.things.blade(arr(from), p); else streak = this.fx.tracer(from, p, color);
    if (e[3] === 0) this.fx.impact(p, from);
    else if (e[3] === 2) { this.fx.strike(p, 0x90d8ff, 6); this.things.shieldHit(); }
    else if (e[3] === 1 || e[3] === 3) this.fx.strike(p, e[3] === 3 ? 0x9fd8ff : 0xffb070, 7);
    return streak;
  }

  /* ---------- Per frame ---------- */

  update(dt: number) {
    this.time += dt;
    // A room hosted in this tab shares the collision module; claim it back for this player's view.
    useMap(this.room().map);
    const now = this.net.now();
    const lag = Math.min(INTERP.max, Math.max(INTERP.min, this.late + 60));
    this.interp += Math.max(-dt * 40, Math.min(dt * 250, lag - this.interp));
    setBeat(now - this.interp);
    this.stepTakedowns(dt);
    if (this.alive && this.caught) { this.v.set(0, 0, 0); this.settle(dt); } else if (this.alive) { this.move(dt); if (this.drone) this.pilot(dt); else this.shootLoop(dt); this.preview(); this.sync(false); } else if (this.corpse) this.corpse.update(dt, { vx: 0, vz: 0, pitch: 0, flags: 0 });
    this.updateRemotes(dt, now - this.interp);
    if (this.alive && this.vm.held !== this.wid) this.vm.setWeapon(this.wid);
    this.things.update(dt, this.time, this.camera.position, (kind, at) => sound.beat(kind, at));
    this.fx.update(dt, this.camera.position);
    this.placeCamera(dt);
    // The shot has thrown the gun up by now, and the picture about to be drawn shows it there.
    if (this.fresh.length || this.flare) {
      const at = this.muzzle();
      for (const t of this.fresh) this.fx.lead(t, at);
      if (this.flare) this.fx.muzzle(at, this.flare);
      this.fresh = [];
      this.flare = 0;
    }
    this.shades();
    this.world.moment = now - this.interp;
    this.world.update(this.camera, this.fx.lamps);
    this.drawHud(dt, now);
    this.lookX = this.lookY = 0;
    this.firePressed = false;
  }
  private shades() {
    const list = [];
    for (const r of this.remotes.values()) if (!r.dead && r.seen && !(r.f & F.CLOAK) && r.s.root.visible) list.push({ x: r.x, y: r.y, z: r.z, g: r.ground });
    const { figure } = this;
    if (figure?.root.visible && this.outside && !this.has('phase')) { const { x, y, z } = this.p; list.push({ x, y, z, g: y + 0.3 - rayWorld([x, y + 0.3, z], [0, -1, 0], 20) }); }
    this.fx.shade(list);
  }

  private wish(k = this.keys) {
    const f = Number(k.has('forward')) - Number(k.has('back')), r = Number(k.has('right')) - Number(k.has('left'));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return V(-s * f + c * r, 0, -c * f - s * r);
  }

  private move(dt: number) {
    // While the owl is out the keys steer it, and the body only comes to a halt.
    const keys = this.drone ? NO_KEYS : this.keys, w = this.wish(keys), moving = w.lengthSq() > 0, t = performance.now(), held = this.ill('snare'), slowed = held || this.ill('slow') || this.ill('daze');
    if (moving) w.normalize();
    const forward = keys.has('forward');
    const reloading = this.reloadAt > 0;
    this.slideT = slowed ? 0 : Math.max(0, this.slideT - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    if (this.climb && !held && this.dashT <= 0 && !this.pull && !this.caught) { this.clamber(dt); return; }
    this.climb = null;
    if (this.soaring && this.dashT <= 0) { this.soaring = false; this.v.multiplyScalar(LUNGE.rest); }

    // Falcon hangs on his jets for as long as the key is held.
    const gliding = this.trait() === 'steady' && !this.ground && this.v.y < 0 && keys.has('jump');
    const wantCrouch = keys.has('crouch') || this.slideT > 0;
    if (wantCrouch) this.crouched = true;
    else if (this.crouched && !overlaps(this.p.x, this.p.y + 0.01, this.p.z, PLAYER.h)) this.crouched = false;

    const gun = WEAPONS[this.wid];
    // Working the bolt or changing guns takes the sight off the eye only until that is done. So does reloading a gun with a scope, which would hide it all.
    const aiming = this.aimHeld && !!(gun.scope || gun.sight) && !this.busy && !(reloading && gun.scope) && t >= this.boltAt && this.vm.ready && this.dashT <= 0 && !this.pull;
    this.ads += ((aiming ? 1 : 0) - this.ads) * (1 - Math.exp(-Math.LN10 / handlingOf(gun).aim * dt));
    // The trigger does not end a sprint: whoever wants to shoot lets go of the key, aims or slides. Only a skill in the hand does.
    const sprinting = this.sprinting = keys.has('sprint') && forward && moving && !slowed && !aiming && !this.crouched && !(this.fireHeld && this.held) && !reloading;
    this.sprint += ((sprinting ? 1 : 0) - this.sprint) * (1 - Math.exp(-12 * dt));

    if (this.pull) this.reel(dt);
    else if (this.dashT <= 0) {
      const top = this.agent.speed * handlingOf(gun).walk * this.boost('speed') * (held ? 0 : slowed ? MOVE.slow : 1) * (sprinting ? MOVE.sprint : this.crouched ? MOVE.crouch : 1 - (1 - MOVE.aimed) * this.ads) * (keys.has('back') && !forward ? 0.85 : 1);
      if (this.slideT > 0) {
        const s = Math.hypot(this.v.x, this.v.z) || 1, to = MOVE.slide * (0.45 + 0.55 * (this.slideT / MOVE.slideTime)) * this.boost('slide');
        this.v.x *= to / s;
        this.v.z *= to / s;
      } else {
        const k = 1 - Math.exp(-(this.ground ? 13 : moving ? 3 : 0.4) * dt);
        this.v.x += (w.x * top - this.v.x) * k;
        this.v.z += (w.z * top - this.v.z) * k;
      }
      // Jumping at something low while pushing ahead goes over it.
      if (keys.has('jump') && forward && moving && this.ground && !held && !(this.crouched && this.slideT <= 0)) {
        const free = findMantle(this.p, w);
        if (free) { const poses = posesOf(this.self.agent), way = paced(poses, free); this.climb = { way, t: 0, set: overOf(poses, way), view: overViewOf(poses, way), eye: this.eye }; this.figure?.vault(way); this.own.soldier?.vault(way); this.slideT = 0; this.tread('jump'); this.clamber(dt); return; }
      }
      if (keys.has('jump') && this.ground && !held && !(this.crouched && this.slideT <= 0)) { this.v.y = MOVE.jump * (slowed ? 0.8 : 1); this.ground = false; this.slideT = 0; this.tread('jump'); }
      this.v.y -= MOVE.grav * dt;
      if (gliding) this.v.y = Math.max(this.v.y, -MOVE.glide);
    } else if (!this.soaring) this.v.y = 0;
    if (gliding) for (const s of [-1, 1]) this.fx.spark({ x: this.p.x + s * 0.15, y: this.p.y + 0.9, z: this.p.z, vy: -5, max: 0.2, size: 0.2, r: 1, g: 2, b: 3, a: 0.5, add: 1 });

    const fallV = this.v.y, was = this.ground;
    const y0 = this.p.y;
    this.ground = moveBody(this.p, this.v, dt, this.crouched ? PLAYER.hCrouch : PLAYER.h) as boolean;
    const rise = this.p.y - y0;
    this.chained();
    this.stepLag = (this.stepLag + (was && this.ground && Math.abs(rise) < 0.46 ? rise : 0)) * Math.exp(-14 * dt);
    if (this.ground && !was && fallV < -5) { this.tread('land'); this.fx.shake = Math.max(this.fx.shake, 0.12); }
    this.eye += ((this.crouched ? PLAYER.eyeCrouch : PLAYER.eye) - this.eye) * (1 - Math.exp(-15 * dt));

    const speed = Math.hypot(this.v.x, this.v.z);
    // Heard when others hear it, too: not while crouching or sliding.
    if (this.ground && this.slideT <= 0 && !this.crouched) {
      const run = this.sprint > 0.5;
      this.strode += speed * dt;
      if (this.strode > stride(run)) this.tread(run ? 'run' : 'walk');
    }
    // A skill the server never confirmed did not happen; give it back.
    const now = this.net.now();
    this.asked.forEach((a, i) => { if (a && now - a > 700 + this.net.ping * 2) { this.asked[i] = 0; this.readyAt[i] = 0; } });
    this.readyAt.forEach((r, i) => { if (i < 3 && !this.rang[i] && now >= r - spare(this.agent.skills[i])) { this.rang[i] = true; sound.ready(); } });
  }
  /** The player's own feet, unless they are of the silent kind. */
  private tread(gait: 'walk' | 'run' | 'jump' | 'land') {
    this.strode = 0;
    if (this.trait() !== 'silent') sound.step(this.p, gait, true);
  }
  /** Chains of ice let nobody get further from the lance than they are long. */
  private chained() {
    if (!this.ill('bound')) return;
    for (const e of this.things.ents.values()) {
      const x = this.p.x - e.x, z = this.p.z - e.z, l = Math.hypot(x, z), r = PROJ.lance.radius;
      if (e.kind !== 'lance' || !e.hostile || l <= r || l > r + 3) continue;
      const out = (this.v.x * x + this.v.z * z) / l, at = [e.x + x / l * r, e.z + z / l * r];
      if (out > 0) { this.v.x -= x / l * out; this.v.z -= z / l * out; }
      if (!overlaps(at[0], this.p.y + 0.02, at[1], PLAYER.hCrouch)) { this.p.x = at[0]; this.p.z = at[1]; }
      return;
    }
  }
  /** The free hand on the thing that is being climbed over, for the first-person arms, whose camera sees less far to the side than the one of the world. */
  private reaching() {
    if (!this.climb) return undefined;
    const { way, t, set, view } = this.climb;
    return grasp(set, view, way, t, this.hand < 0 ? -1 : 1, this.camera, this.vm.camera.fov);
  }
  /** Goes on along the way over something low. The hands are busy, so the gun waits. */
  private clamber(dt: number) {
    const c = this.climb!, { way } = c, done = (c.t += dt) >= way.time, q = mantleAt(way, c.t), k = (r: number) => 1 - Math.exp(-r * dt);
    this.v.set((q.x - this.p.x) / dt, 0, (q.z - this.p.z) / dt);
    this.p.set(q.x, q.y, q.z);
    this.ground = this.sprinting = false;
    this.crouched = true;
    this.stepLag *= Math.exp(-14 * dt);
    // Behind the shoulder the camera only rises with the body, evenly; the eyes themselves duck.
    this.eye = this.outside ? c.eye + (PLAYER.eyeCrouch - c.eye) * THREE.MathUtils.smoothstep(c.t / way.time, 0, 0.5) : eyeOver(c.view, way, c.t, this.eye, dt);
    this.ads -= this.ads * k(16);
    this.sprint -= this.sprint * k(12);
    if (!done) return;
    this.climb = null;
    // Runs on behind it.
    const on = this.agent.speed;
    this.v.set(way.dx * on, 0, way.dz * on);
  }
  /** Being drawn along the hook's rope. */
  private reel(dt: number) {
    const g = this.pull!, d = g.to.clone().sub(this.p), l = d.length(), speed = this.agent.skills.find((s) => s.id === 'grapple')?.speed ?? 20;
    const slow = Math.hypot(this.v.x, this.v.y, this.v.z) < speed * 0.45;
    g.stuck = slow ? g.stuck + dt : 0;
    if (l < 0.9 || performance.now() > g.until || g.stuck > 0.16) {
      // A hop at the end carries the player over the edge they aimed at.
      const f = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.pull = this.climb = null;
      this.v.set(f.x * 5, 6.6, f.z * 5);
      this.ground = false;
      return;
    }
    this.v.copy(d.multiplyScalar(Math.min(speed, l / dt) / l));
    this.ground = false;
  }

  private flags() {
    const moving = Math.hypot(this.v.x, this.v.z) > 0.4;
    return (moving ? F.MOVING : 0) | (this.climb ? F.VAULT : 0) | (this.vm.side.to < 0 ? F.LEFT : 0) | (this.crouched && this.slideT <= 0 ? F.CROUCH : 0) | (this.ads > 0.5 || performance.now() - this.firedAt < READY ? F.ADS : 0) | (this.ground ? 0 : F.AIR) | (this.sprint > 0.5 ? F.SPRINT : 0) | (this.slideT > 0 ? F.SLIDE : 0);
  }
  private sync(force: boolean) {
    const t = performance.now();
    if (!force && t - this.sentAt < 33) return;
    this.sentAt = t;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    const { drone } = this, body = drone?.rest ?? { yaw: this.yaw, pitch: this.pitch };
    this.net.send({ t: 'st', s: this.seq, x: r(this.p.x), y: r(this.p.y), z: r(this.p.z), yaw: r(body.yaw), pitch: r(body.pitch), f: this.flags(), w: this.slot });
    if (drone) this.net.send({ t: 'fly', x: r(drone.p.x), y: r(drone.p.y), z: r(drone.p.z), yaw: r(this.yaw), pitch: r(this.pitch) });
  }

  private stance(): Stance {
    const air = !this.ground, sure = air && this.trait() === 'steady';
    return {
      speed: sure ? 0 : Math.hypot(this.v.x, this.v.z) / this.agent.speed, crouched: this.crouched && !air, air: air && !sure, aimed: this.ads, burst: this.burst, dazed: this.ill('daze'),
    };
  }
  private spread() { return spreadOf(WEAPONS[this.wid], this.stance()); }

  /** Recoil throws the view, and there it stays: only the mouse brings it back. */
  private kick() {
    // Every pull of the trigger kicks afresh: carrying on with the last one's swing would bring the view back by itself.
    const n = this.pulls++, calm = this.has('bulwark') ? 0.5 : 1;
    this.burst++;
    if (n < 1) this.sway = Math.random() < 0.5 ? 1 : -1;
    const { up, side } = recoilOf(WEAPONS[this.wid], n, this.stance(), this.sway, this.grip.held);
    this.grip.rise(up * calm);
    this.thrown.y += up * calm;
    this.thrown.x += side * calm;
  }
  private settle(dt: number) {
    const w = WEAPONS[this.wid], t = performance.now();
    if (!this.fireHeld) this.pulls = 0;
    this.grip.step(dt);
    // A late frame in the middle of a burst is not the end of it.
    const spraying = w.auto && this.fireHeld && !this.reloadAt && !this.sprinting && t - this.firedAt < 600;
    if (!spraying && t > this.nextShot + 40) this.burst = Math.max(0, this.burst - dt * 16);
    // Not all at once, so that the view does not jump.
    const k = 1 - Math.exp(-30 * dt), { thrown } = this;
    this.yaw += thrown.x * k;
    this.tilt(thrown.y * k);
    thrown.x -= thrown.x * k;
    thrown.y -= thrown.y * k;
  }

  /** Hands that hold a skill hold no gun. */
  private get busy() { return !!this.drone || !!this.held || this.has('heal'); }
  /** Every blade left at once. A kill does not bring these back. */
  private throwAll() {
    if (!this.alive || this.special?.id !== 'feather' || !this.vm.ready || this.locked()) return;
    const eye = this.eyePos(), fwd = this.forward(), right = V().crossVectors(fwd, V(0, 1, 0)).normalize(), up = V().crossVectors(right, fwd);
    const dirs = Array.from({ length: this.loaded }, (_, i) => { const k = i - (this.loaded - 1) / 2; return fwd.clone().addScaledVector(right, k * 0.02).addScaledVector(up, (Math.abs(k) - 1) * -0.012).normalize().toArray(); });
    this.sync(true);
    this.net.send({ t: 'shoot', o: brief(arr(eye)), d: dirs.map(brief), at: Math.round(this.net.now() - this.interp), all: 1 });
    this.loaded = 0;
    this.vm.fire();
    this.figure?.fire();
    sound.shot('blade', null);
    this.fx.shake = Math.max(this.fx.shake, 0.3);
    const from = this.muzzle();
    for (const d of dirs) this.impact(from, this.trace(eye, d), undefined, 'blade');
  }

  /* ---------- The owl ---------- */

  /** The player's eyes leave their body, which others and the owl itself can still see. */
  private board(m: Msg['e']) {
    this.drone = new Drone(m.id, [m.x, m.y, m.z], { yaw: this.yaw, pitch: this.pitch }, m.until);
    this.thrown = { x: 0, y: 0 };
    this.reloadAt = this.reloadAt && performance.now() + 1;
    this.shell = new Soldier(this.self.agent, OWN, { weapon: this.wid });
    this.world.scene.add(this.shell.root);
    this.hud.drone(true);
    this.things.ents.get(m.id)!.obj.visible = false;
  }
  private back() {
    if (this.drone) { this.yaw = this.drone.rest.yaw; this.pitch = this.drone.rest.pitch; }
    this.drone = null;
    this.shell?.dispose();
    this.shell = null;
    this.hud.drone(false);
  }
  private pilot(dt: number) {
    const d = this.drone!, k = this.keys, f = this.forward(), ahead = Number(k.has('forward')) - Number(k.has('back')), side = Number(k.has('right')) - Number(k.has('left'));
    const lift = Number(k.has('jump')) - Number(k.has('sprint') || k.has('crouch'));
    d.update(dt, f.multiplyScalar(ahead).add(V(Math.cos(this.yaw) * side, lift, -Math.sin(this.yaw) * side)), this.lookX);
    if (this.shell) {
      this.shell.root.position.copy(this.p);
      this.shell.root.rotation.y = d.rest.yaw;
      this.shell.setLight(this.world.probe(this.p.x, this.p.y + 1, this.p.z, this.light));
      this.shell.update(dt, { vx: 0, vz: 0, pitch: -0.25, flags: 0 });
      if (Math.random() < dt * 60) AURAS.away(this.fx, arr(this.p), dt);
    }
    if (!this.firePressed || !d.dart) return;
    d.dart = false;
    this.net.send({ t: 'dart', d: brief(arr(this.forward())), at: Math.round(this.net.now() - this.interp) });
    sound.shot('blade', null);
  }

  private shootLoop(dt: number) {
    const t = performance.now(), w = WEAPONS[this.wid], { special, conjured } = this;
    this.settle(dt);
    if (this.reloadAt && t >= this.reloadAt) { this.reloadAt = 0; this.ammo[this.slot] = this.full(); }
    // A click that comes while the gun is still on its way up from sprinting counts once it is there.
    if (this.firePressed) this.pulledAt = t;
    const want = (w.auto && this.fireHeld) || t - this.pulledAt < 160;
    if (!want || this.reloadAt || !this.vm.ready || this.dashT > 0 || this.pull || t < this.nextShot || t < this.boltAt) return;
    // No shots while sprinting, nor until the gun is up again after it. A slide is the exception, from its first moment.
    if (this.slideT <= 0 && (this.sprinting || this.sprint > 0.55)) return;
    if (this.ill('lock')) { if (this.firePressed) this.locked(); return; }
    if (this.has('phase') || this.busy) { if (this.firePressed) this.away(); return; }
    if (special) { if (this.loaded <= 0) return; } else if (!conjured && this.ammo[this.slot] <= 0) { if (this.firePressed) sound.click(null, 3000); this.reload(); return; }
    const gap = 60000 / w.rpm / this.boost('rate');
    // While the trigger stays down the beat goes on from when the shot was due, not from the frame that got round to it, or every gun would fire slower than its numbers say.
    this.nextShot = (w.auto && this.fireHeld && t - this.nextShot < Math.min(gap, 50) ? this.nextShot : t) + gap;
    if (special) this.loaded--;
    else if (!conjured) this.ammo[this.slot]--;

    const { o: eye, d: fwd } = this.line(), sp = this.spread(), dirs: number[][] = [], pierce = special?.id === 'pierce';
    const right = V().crossVectors(fwd, V(0, 1, 0)).normalize(), up = V().crossVectors(right, fwd);
    for (let i = 0; i < w.pellets; i++) {
      const a = Math.random() * 7, r = Math.sqrt(Math.random()) * sp;
      dirs.push(fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize().toArray());
    }
    this.sync(true);
    this.net.send({ t: 'shoot', o: brief(arr(eye)), d: dirs.map(brief), at: Math.round(this.net.now() - this.interp) });

    this.vm.fire();
    this.figure?.fire();
    sound.shot(this.wid, null);
    this.firedAt = t;
    this.pulledAt = 0;
    this.kick();
    this.fx.shake = Math.max(this.fx.shake, Math.min(0.55, w.up * 6));
    if (w.bolt) {
      const ms = w.bolt / this.boost('rate');
      this.boltAt = t + 130 + ms;
      setTimeout(() => { if (this.alive && WEAPONS[this.wid]?.bolt && !this.reloadAt) { this.vm.bolt(ms); sound.bolt(null, ms); } }, 130);
    }

    // Through a scope there is no gun to be seen, so the streak comes from just below the eye.
    const muzzle = this.glass ? eye.clone().addScaledVector(fwd, 0.6).addScaledVector(up, -0.06) : this.muzzle();
    if (this.outside && handling(this.wid).flash) this.flare = handling(this.wid).flash * 2;
    else if (handling(this.wid).flash) { this.fx.light(arr(muzzle), 0xffb060, 12, 26); this.fx.wisp(muzzle, fwd); }
    for (const d of dirs) {
      const streak = this.impact(muzzle, this.trace(eye, d, pierce), pierce ? 0x9f7bff : undefined, this.wid);
      if (streak && !this.glass) this.fresh.push(streak);
    }
    if (!conjured && this.ammo[this.slot] === 0) setTimeout(() => { if (this.alive && this.ammo[this.slot] === 0) this.reload(); }, 250);
  }

  /** Local guess of where a bullet ends, for instant feedback. The server decides the real hits. */
  private trace(o: THREE.Vector3, d: number[], pierce = false): number[] {
    const oa = arr(o);
    // The same moment as in the message to the server.
    setBeat(this.net.now() - this.interp);
    let dist = pierce ? 220 : rayShot(oa, d), kind = pierce ? 4 : 0;
    if (!pierce) for (const e of this.things.ents.values()) {
      const t = TARGETS[e.kind as keyof typeof TARGETS];
      if (t && (e.hostile || e.kind === 'keg')) {
        const far = rayBox(oa, d, [e.x - t.r, e.y, e.z - t.r], [e.x + t.r, e.y + t.h, e.z + t.r]);
        if (far < dist) { dist = far; kind = e.kind === 'decoy' ? 1 : 3; }
      }
      if (e.kind === 'wire' && e.hostile) { const far = rayWire(oa, d, e as Parameters<typeof rayWire>[2]); if (far < dist) { dist = far; kind = 3; } }
      if (e.kind !== 'shield' || !e.hostile) continue;
      const s = rayShield(oa, d, e, SHIELD);
      if (s < dist) { dist = s; kind = 2; }
    }
    for (const [id, r] of this.remotes) {
      if (r.dead || !r.seen || r.f & F.CLOAK || !this.hostile(id)) continue;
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
      if (r.f & F.CLOAK && !(pb[6] & F.CLOAK)) { appear(this.fx, [r.x, r.y, r.z]); sound.skill('appear', r); }
      const x = this.takedowns.find((o) => o.holds(id));
      if (x) { const at = x.spot(id); [r.x, r.y, r.z] = at.p; r.yaw = at.yaw; r.pitch = r.vy = 0; }
      const before = r.f;
      r.f = x ? pb[6] & ~STILL : pb[6];
      if (r.f & F.VAULT && !(before & F.VAULT)) r.s.vault(paced(posesOf(r.s.agent), wayAhead(r)));
      r.hp = pb[9] ?? 0;
      const dist = Math.hypot(r.x - cam.x, r.y - cam.y, r.z - cam.z), shown = (this.marks.get(id) ?? 0) > now;
      const span = x ? Infinity : Math.max(1, b.now - a.now) / 1000, vx = (pb[1] - pa[1]) / span, vz = (pb[3] - pa[3]) / span;
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
      r.s.root.position.set(r.x, r.y, r.z);
      r.s.root.rotation.y = r.yaw;
      // The outline ignores fog, so whoever stands beyond the darkness is not drawn at all.
      const foe = this.hostile(id), unseen = r.f & F.CLOAK && foe;
      r.s.root.visible = shown || dist < (unseen ? 6 : Math.min(60 - this.gloom * 53, 60 - this.snowed * 53));
      r.s.lod(dist * (this.camera.fov / FOV));
      r.s.setLight(this.world.probe(r.x, r.y + 1.1, r.z, this.light));
      const { skills, weapons } = AGENTS[r.s.agent];
      r.s.setWeapon(r.f & F.CONJURED ? CONJURED[skills[3].id as keyof typeof CONJURED] : weapons[pb[7]]);
      r.s.setCloak(r.f & F.CLOAK ? (foe ? 1 : 2) : 0);
      r.s.reveal(shown);
      r.s.update(dt, { vz: -vx * s - vz * c, vx: -vx * c + vz * s, pitch: r.pitch, flags: r.f, steps: L(8) });
      r.motion = r.s.motion;
      r.over = r.s.crossing;
      for (const [bit, k] of AURA) if (r.f & bit) AURAS[k](this.fx, [r.x, r.y, r.z], dt);
      const moved = Math.hypot(r.x - ox, r.z - oz);
      if (moved > 0.004 || !r.seen || r.f & F.AIR) r.ground = r.y + 0.3 - rayWorld([r.x, r.y + 0.3, r.z], [0, -1, 0], 20);
      const feet = r.seen && this.trait(r.s.agent) !== 'silent';
      if (r.f & F.AIR) {
        if (!r.air && feet && pb[2] - pa[2] > 0.02) sound.step(r.s.root.position, 'jump');
        r.air += dt;
      } else {
        if (r.air > 0.35 && feet) sound.step(r.s.root.position, 'land');
        r.air = 0;
      }
      if (feet && !(r.f & (F.AIR | F.CROUCH | F.SLIDE))) {
        r.walked += Math.min(1, moved);
        if (r.walked > stride(!!(r.f & F.SPRINT))) { r.walked = 0; sound.step(r.s.root.position, r.f & F.SPRINT ? 'run' : 'walk'); }
      }
      r.seen = true;
    }
  }

  private placeCamera(dt: number) {
    const cam = this.camera, w = WEAPONS[this.wid], scoped = this.alive && !!w.scope && this.ads > 0.86, now = this.net.now();
    let fov = FOV;
    if (this.alive) {
      const bob = this.ground ? Math.min(1, Math.hypot(this.v.x, this.v.z) / 6) * (1 - this.ads) : 0, dizzy = this.ill('daze') ? Math.min(1, (this.ills.get('daze')!.until - now) / 800) : 0;
      // The eyes and the gun go up and down with the legs that are seen: highest between two steps, lowest on the ground.
      const { steps, heading } = (this.outside ? this.figure : this.own.soldier) ?? {};
      cam.position.set(this.p.x, this.p.y + this.eye - this.stepLag + Math.cos((steps ?? 0) * 2) * 0.012 * bob, this.p.z);
      // The head tips toward the hand and nods as the legs pass. Seen from outside only the figure does: the view stays where the mouse points.
      const { nod, tip } = this.climb && !this.outside ? headOver(this.climb.view, this.climb.way, this.climb.t) : { nod: 0, tip: 0 };
      cam.rotation.set(this.pitch + nod + Math.sin(this.time * 5.1) * 0.03 * dizzy, this.yaw + Math.sin(this.time * 3.7) * 0.045 * dizzy, (this.slideT > 0 ? 0.05 : 0) + tip * this.hand + Math.sin(this.time * 2.9) * 0.09 * dizzy, 'YXZ');
      const a = scoped ? 1 : this.ads * (w.sight ? 1 : 0.35), quick = this.boost('speed') > 1;
      fov = FOV + ((w.scope?.fov ?? w.sight ?? FOV) - FOV) * a + this.sprint * 5 + (this.dashT > 0 || this.pull ? 14 : 0) + (quick ? 5 : 0) + dizzy * 8;
      this.vm.visible = !scoped && !this.drone;
      this.vm.cloak(this.has('phase'));
      this.vm.count(this.loaded);
      // Sunlight on the arms: is the way from the eyes to the sun free?
      const { dir, power } = this.world.info.light.sun, l = Math.hypot(...dir), eye = arr(cam.position);
      this.sunny += ((rayWorld(eye, dir.map((c) => c / l), 90) > 89 ? 1 : 0) - this.sunny) * (1 - Math.exp(-9 * dt));
      this.world.probe(this.p.x, this.p.y + 1.2, this.p.z, this.mine);
      this.mine.sun = this.sunny * Math.min(1.1, power / 4.4);
      this.vm.setLight(this.mine);
      this.vm.update(dt, { ads: this.ads, sprint: this.sprint, speed: Math.hypot(this.v.x, this.v.z), ground: this.ground, lookX: this.lookX, lookY: this.lookY, vy: this.v.y, slide: this.slideT > 0 ? 1 : 0, stowed: !!this.held, left: this.hand < 0, steps, heading, vault: this.reaching() });
      const { x, z } = this.v, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const flags = this.flags() | (['storm', 'pierce', 'feather', 'warcry', 'bulwark'].some((k) => this.has(k)) ? F.POWER : 0) | (this.armor > 0 ? F.ARMOR : 0) | (this.ill('slow') ? F.SLOW : 0);
      this.own.look(this.mine, this.world.plain, this.has('phase'));
      this.own.update(dt, cam.position, this.p.y, this.yaw, this.pitch, { vz: -x * sin - z * cos, vx: -x * cos + z * sin, flags });
      if (scoped || this.drone) this.own.root.visible = false;
      if (this.outside) {
        // Through a scope one looks from the eyes. It is a cut both ways: a camera on its way there would pass through the head.
        const { hip, aim } = SEATS, mix = (n: keyof Place) => hip[n] + (aim[n] - hip[n]) * this.ads;
        const place = { back: mix('back'), side: mix('side'), up: mix('up') };
        const { caught } = this;
        if (caught) this.film(caught, dt);
        else {
          this.reachOut(cam.position, this.yaw, this.pitch, this.over(place, this.vm.side.to), dt, this.glass && !scoped ? 1e6 : undefined);
          if (scoped) this.arm = { back: 0, side: 0, up: 0 };
          this.seat(cam.position, this.yaw, this.pitch);
        }
        this.own.root.visible = false;
        this.pose(dt, { vz: -x * sin - z * cos, vx: -x * cos + z * sin, flags }, !caught && (scoped || this.arm.back < Math.min(0.75, place.back * 0.65)));
        // With a wall at the back there is no room for the figure, but the gun is still to be seen.
        this.vm.visible = !scoped && !this.figure!.root.visible;
      } else if (this.figure) this.dropFigure();
      if (this.drone) {
        cam.position.copy(this.drone.eye());
        cam.rotation.set(this.pitch, this.yaw, this.drone.roll, 'YXZ');
        fov = 84;
      }
    } else {
      this.vm.visible = false;
      this.own.root.visible = false;
      this.dropFigure();
      this.deathCam(dt);
      fov = WATCHING;
    }
    this.hud.scoped(scoped);
    this.glass = scoped;
    const snap = scoped || cam.fov < 32;
    cam.fov = snap ? fov : cam.fov + (fov - cam.fov) * (1 - Math.exp(-16 * dt));
    cam.updateProjectionMatrix();
    this.fx.resize(innerHeight, cam.fov);
    const s = this.fx.shake * 0.03 * (cam.fov / FOV);
    if (s > 0.0005) { cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s; cam.rotation.z += (Math.random() - 0.5) * s; }
    this.gloom += ((this.alive && this.ill('dark') ? 1 : 0) - this.gloom) * (1 - Math.exp(-5 * dt));
    this.shade += ((this.alive && this.has('phase') ? 1 : 0) - this.shade) * (1 - Math.exp(-7 * dt));
    this.weather(cam.position);
    cam.updateMatrixWorld();
    sound.listen(cam.position, cam.getWorldDirection(V()));
  }

  /** Shows a takedown the player is part of, from the side and a little further off. The mouse still turns the view. */
  private film(x: Takedown, dt: number) {
    const cam = this.camera, [px, py, pz] = x.middle;
    this.stage += (1 - this.stage) * (1 - Math.exp(-7 * dt));
    const yaw = this.yaw + STAGE.around * this.stage, pitch = Math.max(-0.5, Math.min(0.35, this.pitch)) - 0.12 * this.stage;
    cam.position.set(px, py + 1.4, pz);
    this.reachOut(cam.position, yaw, pitch, STAGE, dt, 12);
    this.seat(cam.position, yaw, pitch);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  /** The player's own figure, made if there is none yet. */
  private shape() {
    if (this.figure && this.figure.agent !== this.self.agent) this.dropFigure();
    if (!this.figure) { this.figure = new Soldier(this.self.agent, OWN, { weapon: this.wid }); this.world.scene.add(this.figure.root); }
    return this.figure;
  }
  /** The player's own figure, as the camera behind the shoulder sees it. away: too close to be anything but in the way. */
  private pose(dt: number, how: { vx: number; vz: number; flags: number }, away: boolean) {
    const f = this.shape(), spot = this.caught?.spot(this.me());
    if (spot) { f.root.position.set(...spot.p); f.root.rotation.y = spot.yaw; how = { vx: 0, vz: 0, flags: how.flags & ~STILL }; }
    else { f.root.position.set(this.p.x, this.p.y - this.stepLag, this.p.z); f.root.rotation.y = this.yaw; }
    f.root.visible = !away;
    f.setWeapon(this.wid);
    f.setCloak(this.has('phase') ? 2 : 0);
    f.setLight(this.world.probe(this.p.x, this.p.y + 1.1, this.p.z, this.light));
    f.update(dt, { ...how, pitch: spot ? 0 : this.pitch });
  }

  /** Fog and overlays: the map's own haze, plus smoke, snow, darkness and flashes around this player. */
  private weather(at: THREE.Vector3 | null) {
    const { fog, info, scene } = this.world, f = info.light.fog, smoke = at ? Math.max(this.things.smokeAt(at), this.outside ? this.things.smokeAt(this.eyePos()) : 0) : 0, storm = at ? this.things.snowAt(at) : { k: 0, mine: true }, snow = storm.k, dark = at ? this.gloom : 0, away = at ? this.shade : 0;
    fog.color.setHex(f.color);
    fog.near = f.near;
    fog.far = f.far;
    const mix = (k: number, near: number, far: number, c: number, lum = 1) => { if (k < 0.01) return; fog.near += (near - fog.near) * k; fog.far += (far - fog.far) * k; fog.color.lerp(TINT.setHex(c).multiplyScalar(lum), k); };
    const lum = Math.min(1, (this.mine.side.r + this.mine.side.g + this.mine.side.b) / 1.4 + 0.15);
    this.snowed = storm.mine ? 0 : snow;
    if (storm.mine) mix(snow, 10, 80, 0xdfeaf4, lum); else mix(snow, 0.4, 6.5, 0xcfdfee, lum);
    mix(away, 6, 46, 0x2a1a52, 0.8);
    mix(dark, 1, 7.5, 0x04040a);
    mix(smoke, 0, 2.6, 0xb4b6b8, lum);
    scene.backgroundIntensity = (1 - dark * 0.985) * (1 - away * 0.75);
    const now = this.net.now(), b = this.ills.get('blind'), blind = b && at ? Math.min(1, Math.max(0, (b.until - now) / (b.dur * 0.55))) : 0;
    const g = Math.round(180 * lum);
    this.hud.cover(blind > 0.02 ? '255,255,255' : away > 0.02 ? '46,24,96' : smoke > 0.02 ? `${g},${g},${g + 3}` : '223,234,244', blind > 0.02 ? blind : away > 0.02 ? away * 0.2 : smoke > 0.02 ? smoke * 0.9 : snow * (storm.mine ? 0.08 : 0.22));
  }

  /** Team mates who are still standing. */
  private mates() { return [...this.remotes].filter(([id, r]) => !r.dead && r.seen && !this.hostile(id)).map(([id]) => id); }
  private watchNext() { const list = this.mates(); this.watched = list[(list.indexOf(this.watched) + 1) % list.length] ?? 0; }

  /** Shows the body falling, then looks over the shoulder of a team mate. Never at an enemy. */
  private deathCam(dt: number) {
    const cam = this.camera, held = this.takedowns.find((x) => x.v === this.me());
    if (held) { this.film(held, dt); return; }
    let r = this.remotes.get(this.watched);
    if ((!r || r.dead) && performance.now() - this.diedAt > 2000) { this.watchNext(); r = this.remotes.get(this.watched); }
    let at: THREE.Vector3, from: THREE.Vector3;
    if (r && !r.dead) {
      // The camera follows calmly: aim comes from the network in steps, and hands are never quite still.
      const { seen } = this, shoulder = this.over(SEATS.watch, (r.f & F.LEFT ? -1 : 1) * this.across), k = (v: number) => 1 - Math.exp(-v * dt), to = V(r.x, r.y + (r.f & (F.CROUCH | F.SLIDE) ? 1.25 : 1.7), r.z);
      if (seen.id !== this.watched || seen.p.distanceTo(to) > 4) { Object.assign(seen, { id: this.watched, yaw: r.yaw, pitch: r.pitch }); seen.p.copy(to); this.arm = shoulder; }
      seen.p.set(seen.p.x + (to.x - seen.p.x) * k(16), seen.p.y + (to.y - seen.p.y) * k(9), seen.p.z + (to.z - seen.p.z) * k(16));
      seen.yaw = lerpAngle(seen.yaw, r.yaw, k(6));
      seen.pitch += (r.pitch * 0.7 - seen.pitch) * k(5);
      this.reachOut(seen.p, seen.yaw, seen.pitch, shoulder, dt);
      cam.position.copy(seen.p);
      this.seat(cam.position, seen.yaw, seen.pitch);
      cam.rotation.set(seen.pitch, seen.yaw, 0, 'YXZ');
      return;
    } else {
      this.seen.id = 0;
      at = this.corpse ? this.corpse.middle(V()) : V(this.p.x, this.p.y, this.p.z);
      at.y = Math.max(at.y, this.p.y) * 0.5 + (this.p.y + 0.7) * 0.5;
      from = V(this.p.x + Math.sin(this.yaw + this.aside) * 3.2, this.p.y + 2.3, this.p.z + Math.cos(this.yaw + this.aside) * 3.2);
    }
    // Pull the camera in front of walls.
    const d = from.clone().sub(at), l = d.length();
    d.divideScalar(l);
    from.copy(at).addScaledVector(d, Math.max(0.6, Math.min(l, rayWorld(arr(at), arr(d), l) - 0.25)));
    cam.position.copy(from);
    cam.lookAt(at);
  }

  /** Where on the screen a wall right in front of the player stops the bullet that the crosshair promises further on. */
  private shielded() {
    if (this.arm.back < 0.05) return null;
    const eye = this.eyePos(), hit = V(...(this.trace(eye, arr(this.forward())).slice(0, 3) as V3)), cam = this.camera, s = hit.clone().project(cam), x = s.x * innerWidth / 2, y = -s.y * innerHeight / 2;
    return s.z < 1 && Math.hypot(x, y) > 14 ? { x, y } : null;
  }

  /** Standing by an orb takes it in; the server decides when it is done, this only shows how far it has got. */
  private absorb(now: number) {
    let most = 0;
    for (const e of this.things.ents.values()) {
      if (e.kind !== 'orb') continue;
      const near = this.alive && !this.drone && !this.has('phase') && this.charge < ULT.full && this.p.distanceTo(V(e.x, e.y, e.z)) < ORB.radius;
      if (!near) this.soaking.delete(e.id); else if (!this.soaking.has(e.id)) this.soaking.set(e.id, now);
      most = Math.max(most, (e.taken = near ? Math.min(1, (now - this.soaking.get(e.id)!) / ORB.hold) : 0));
    }
    this.hud.absorbing(most);
  }
  private soaking = new Map<number, number>();

  /** Where the lines of the crosshair stand, as an angle: it follows the spread a little softened. */
  private gape = 0;
  private drawHud(dt: number, now: number) {
    const { hud } = this, me = this.me(), room = this.room(), ffa = room.mode === 'ffa', t = performance.now();
    if (!this.who(me)) return;
    hud.update(dt);
    hud.health(this.alive ? this.hp : 0, this.agent.hp, this.alive ? this.armor : 0);
    const { special } = this;
    hud.weapon(this.wid, special ? this.loaded : this.ammo[this.slot], special?.shots ?? WEAPONS[this.wid].mag, this.reloadAt > 0, t < this.boltAt, !!this.conjured && !special, this.nades);
    this.absorb(now);
    const locked = this.alive && this.ill('lock');
    this.agent.skills.forEach((s, i) => {
      const wait = this.readyAt[i] - spare(s) - now;
      if (s.ult) hud.ultimate(this.charge, this.has(s.id), locked, this.repeat(i));
      else hud.skill(i, wait / 1000, s.cd, this.has(s.id), locked, wait > 0 ? this.repeat(i) : '', s.charges ? stock(s, this.readyAt[i], now) : 0);
    });
    const left = (x: number) => (x - now) / 1000;
    hud.inHand(this.held?.i ?? -1);
    hud.closeIn(!!this.prone());
    hud.effects(this.alive ? BAD.filter((k) => this.ill(k)).map((k) => [k, left(this.ills.get(k)!.until)]) : [], [...this.buffs].filter(([k]) => GOOD.includes(k) && this.has(k)).map(([k, u]) => [EFFECT[k] ?? skillName(k), left(u)]));
    if (ffa) hud.score(this.self.k, Math.max(0, ...[...this.everyone()].filter((p) => p.id !== me).map((p) => p.k)), this.endsAt - now);
    else { const own = this.self.team as 'red' | 'blue'; hud.score(this.score[own], this.score[own === 'red' ? 'blue' : 'red'], this.endsAt - now); }
    if (!this.alive) hud.watching(this.who(this.watched)?.name ?? '', this.mates().length > 1);
    if (!this.alive) hud.respawnIn((this.respawnAt - t) / 1000);

    /* Name tags: friends always, enemies while they are being aimed at. */
    const tags: Tag[] = [], cam = this.camera, eye = arr(cam.position), fwd = cam.getWorldDirection(V());
    let on: '' | 'foe' | 'own' = '';
    for (const [id, r] of this.remotes) {
      const p = this.who(id);
      if (!p || r.dead || !r.seen) continue;
      const foe = this.hostile(id), chest = V(r.x, r.y + 1.2, r.z), to = chest.clone().sub(cam.position), dist = to.length();
      const clear = lineOfSight(eye, [r.x, r.y + 1.3, r.z]);
      if (this.alive && clear && !(r.f & F.CLOAK && foe) && to.normalize().dot(fwd) > Math.cos(Math.atan(0.42 / dist)) && !this.things.hidden(cam.position, chest) && !(this.gloom > 0.5 && dist > 7)) {
        on = foe ? 'foe' : on || 'own';
        if (foe) this.aimed = { id, until: t + 900 };
      }
      if (foe && (this.aimed.id !== id || t > this.aimed.until || !clear || r.f & F.CLOAK)) continue;
      const s = V(r.x, r.y + (r.f & (F.CROUCH | F.SLIDE) ? 1.55 : 2.06), r.z).project(cam);
      if (s.z < 1) tags.push({ x: (s.x * 0.5 + 0.5) * innerWidth, y: (0.5 - s.y * 0.5) * innerHeight, text: p.name, foe, hp: foe ? null : r.hp / AGENTS[r.s.agent].hp, dim: !clear });
    }
    hud.labels(this.alive ? tags : []);
    if (this.drone) hud.flight(Math.max(0, this.drone.until - now) / 1000, this.drone.dart);
    // Aiming, the gun's own sight shows the way. A rifle that has to be worked by hand has nothing else.
    // Over the shoulder there is only the crosshair, up to the moment a scope is at the eye.
    const gun = WEAPONS[this.wid], cross = this.outside ? !(gun.scope && this.ads > 0.86) : this.ads < 0.6 && !(gun.bolt && !this.drone);
    const astray = this.vm.astray > 0.3 || (this.outside && !!this.climb);
    this.gape += (this.spread() - this.gape) * (1 - Math.exp(-35 * dt));
    hud.crosshair(this.alive && cross && !this.caught && !astray, on, locked, this.gape * (innerHeight / 2) / Math.tan((cam.fov * Math.PI) / 360));
    hud.blocked(this.outside && cross && !this.caught && !astray ? this.shielded() : null);

    /* Radar */
    const blips: Blip[] = [];
    for (const [id, r] of this.remotes) {
      if (r.dead || !r.seen) continue;
      const foe = this.hostile(id);
      if (!foe || (this.marks.get(id) ?? 0) > now || (this.pings.get(id) ?? 0) > t) blips.push({ x: r.x, z: r.z, foe, name: foe ? undefined : this.who(id)?.name });
    }
    hud.map.orbs = [...this.things.ents.values()].filter((e) => e.kind === 'orb');
    const at = this.alive ? undefined : this.remotes.get(this.watched);
    hud.map.update(at ?? { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.yaw }, blips);
    if (this.keys.has('board') !== this.boardUp || (this.boardUp && t > this.boardAt)) {
      this.boardUp = this.keys.has('board');
      this.boardAt = t + 500;
      hud.scoreboard(this.boardUp ? this.boardNode : null);
    }
  }
  private boardUp = false; private boardAt = 0;
  everyone: () => Iterable<Player> = () => [];
  boardNode: () => HTMLElement = () => document.createElement('div');
}
/** Metres from one footstep to the next. */
const stride = (run: boolean) => (run ? 2.4 : 1.9);
const NO_KEYS = new Set<Action>();
/** Milliseconds the gun stays at the shoulder after a shot, as others see it. */
const READY = 1200;
const TINT = new THREE.Color();
