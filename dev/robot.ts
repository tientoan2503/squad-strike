// The robot from the seat of its pilot, on trial in the test map: /?try=robot. It begins in the robot; once that is broken the pilot goes on alone. The dev server puts dev/robot.html there (dev/start.mjs). Nothing here is in the game.
// Skills: robotskills.ts and robotkit.js; the glass: robotglass.ts; the damage seen from outside: robotharm.ts; on foot: pilot.ts (own eyes) and robotwalk.ts (from outside); those to shoot at: dummies.ts.
// Models: art/robot.py (the cockpit, the wrench) and art/mech.py (arms and body). In the console: pose({ yaw, pitch, armour, heat, fire: 'l' | 'r' | 'lr', zoom: true, walk: 1 }, seconds) draws one moment.
import '@fontsource/big-shoulders-display/900';
import '@fontsource/tektur/600';
import * as THREE from 'three';
import { moveBody, overlaps, rayShot, useMap } from '../shared/map.js';
import { MOVE, partDamage } from '../shared/config.js';
import { mantleAt } from '../shared/mantle.js';
import { Pipeline } from '../src/render/pipeline';
import { Quality, type Level } from '../src/render/quality';
import { loadTrial, makeGun } from '../src/weapons/guns';
import type { ViewModel } from '../src/weapons/viewmodel';
import { loadAgents } from '../src/characters/kit';
import { whenSleeves } from '../src/characters/sleeves';
import { loadCat } from './robotcat';
import { HP } from './cathit.js';
import { CAT, Walker } from './robotwalk';
import { World, newProbe } from '../src/world/world';
import { Dummies, floorAt, type Dummy } from './dummies';
import { BOXES } from '../shared/map.js';
import { Panel, leaveSpot, takeSpot, testMap } from './panel';
import { Range, STAND } from './range';
import { boxLines, hitboxes } from './shapes';

import { GUN, gun, spread, stray, turnGun } from './minigun.js';
import { Motes } from './motes';
import { Pilot } from './pilot';
import { CALL, FAULT, KIT, WRENCH, breaks, caught, fallAt, leapAt, off } from './robotkit.js';
import { Glass } from './robotglass';
import { Harm } from './robotharm';
import { BRACE, LEAP, dropSpot, fallHurt, leapSpeed, robotHurt, robotWay, squeeze, stuck } from './robotmove.js';
import { ARMS } from './robotrange.js';
import { RobotBody, turnBarrels } from './robotbody';
import { SKILLS, Skills, type Skill } from './robotskills';
import { icon } from '../src/ui/icons';
import { Driver } from './robotseat';
import { RobotSound } from './robotsound';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = new URLSearchParams(location.search);
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, rnd = (a: number, b: number) => a + Math.random() * (b - a);
const FOV = 70, EYE = 2.05, TALL = 2.35, SPEED = 3, STRIDE = 1.25;
/** Heat: above HOT the bullets glow red; at 100 the gun locks (minigun.js). */
/** FUSE: seconds from the last of the armour to the blast. OUT: with this much armour left the pilot is told to get out, and can. */
const HOT = 50, FUSE = 2, LOW = 35, OUT = 5;
/** The rocket: seconds until the next one is ready, metres a second. */
const RELOAD = KIT.rocket.cd, FLY = 30;
/** What a bullet of the minigun does, and one of those who shoot back. */
const BULLET = 14, STING = 2;
/** What a bullet does to the pilot on foot, before the part it hits counts. */
const DART = { dmg: 4, head: 1.5 };
/** The test map: its open strip in the north, between the walls of all heights and the bridge, and three figures to shoot at. */
const GROUND = 'yard', START = { at: [12, 2.4, -14.8], yaw: Math.PI / 2 }, FOES = [['loi', 8, -1.5], ['sen', 11.5, 1.5], ['cuvo', 15, 0]] as const, PILOT = 'meo';
/** Zoomed in: the angle of the world, and of the cockpit, which stays nearly as it is. The mouse slows down with it. */
const ZOOM = 32, ZOOM_IN = 60, CHASE = 50, ZOOM_OUT = 28;
/** Turning: the mouse only says where to look, and the machine turns there. Mouse on foot and in the robot; how far the wish may run ahead, sideways and up. */
const HAND = 0.0019, HEAVY = 0.0012, AHEAD = 0.6, AHEAD_UP = 0.34;
/** How far the two levers lean at most. */
const LEAN = 0.42;
const ICE = new THREE.Color(0x189cff), GOLD = new THREE.Color(0xff8a12), RED = new THREE.Color(0xff3c14);

// ---------------------------------------------------------------- the two scenes: the world, and the cockpit before it

const canvas = $<HTMLCanvasElement>('view'), r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
r.toneMapping = THREE.ACESFilmicToneMapping;
const quality = new Quality();
if (q.get('q')) quality.level = q.get('q') as Level;
const world = new World(r, quality), eye = new THREE.PerspectiveCamera(FOV, 1, 0.05, 900), chase = new THREE.PerspectiveCamera(CHASE, 1, 0.1, 900);
const inside = new THREE.Scene(), seat = new THREE.PerspectiveCamera(FOV, 1, 0.02, 12), sun = new THREE.DirectionalLight(0xffffff, 3);
world.onEnv = (t, k) => { inside.environment = t; inside.environmentIntensity = k; };
Object.assign(sun.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 0.2, far: 7 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.001;
sun.shadow.normalBias = 0.006;
sun.target.position.set(0, -0.15, -0.6);
inside.add(sun, sun.target);
await Promise.all([document.fonts.load('600 60px Tektur', 'NHIỆT GIÁP 0').catch(() => []), ...['robo_pit', 'robo_wrench', 'mech_body', 'mech_leg', 'mech_l', 'mech_r'].map(loadTrial), world.load(GROUND), loadAgents(FOES.map((f) => f[0])), whenSleeves(PILOT)]);
useMap(GROUND);
sun.color.setHex(world.info.light.sun.color);
const SUN = v(...(world.info.light.sun.dir as [number, number, number])).normalize();
const view = new Pipeline(r, quality, world.scene, { scene: inside, camera: seat, setShadows: (on: boolean) => { sun.castShadow = on; } } as unknown as ViewModel);
const size = () => view.resize([eye, chase]);
addEventListener('resize', size);
size();
quality.onLevel = () => { world.relight(); view.build(); size(); };
quality.onScale = size;

// ---------------------------------------------------------------- the robot

const pit = makeGun('robo_pit'), left = makeGun('mech_l'), right = makeGun('mech_r');
const cab = new THREE.Group(), stickR = new THREE.Group();
// Of the two levers only the left one turns about its own foot, so the right one gets a joint here.
stickR.position.copy(pit.sight);
pit.bolt.position.copy(pit.sight).negate();
stickR.add(pit.bolt);
cab.add(pit.group, stickR);
/** Where the arms sit: centimetres, degrees and percent. Kept in dev/robot.json by the sliders. */
type Seat = typeof ARMS.first;
const stored: Seat = await fetch('/dev/robot.json', { cache: 'no-store' }).then((x) => x.json()).catch(() => ARMS.first), at: Seat = { ...ARMS.first, ...stored }, DEG = Math.PI / 180;
interface Arm { g: typeof left; side: 1 | -1; at: THREE.Vector3; kick: number; vk: number }
const arms: Arm[] = [left, right].map((g, i) => ({ g, side: i ? 1 : -1, at: v(), kick: 0, vk: 0 }) as Arm);
inside.add(cab, left.group, right.group);
// The arms are those of the robot outside, a little smaller than there, or they would fill the glass.
// What each adds to the sliders, so that both show well at the first numbers: the left one turns the lamps of its pod to the pilot.
const PLUS = [{ side: 2, up: 11, out: 49, tilt: -1, toe: -5, grow: 1.87 }, { side: 18, up: 19, out: 24, tilt: -2, toe: 5, grow: 1.55 }];
for (const a of arms) a.g.group.traverse((m) => { if (m instanceof THREE.LOD) m.levels[1].distance = 24; });
const rocket = left.bolt.clone();
left.bolt.visible = false;
/** The nine lamps on the back of the pod; they come on one by one while the next rockets are loaded. */
const LAMPS = [[-0.076, 0.012], [-0.084, -0.013], [-0.09, -0.038], [-0.099, 0.019], [-0.107, -0.006], [-0.115, -0.03], [-0.12, 0.026], [-0.128, 0.001], [-0.136, -0.023]];
const lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x22c4ff).multiplyScalar(1.15) }), lampOff = new THREE.MeshBasicMaterial({ color: 0x3a0806 });
const lamps = LAMPS.map(([x, y]) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.0115, 20), lampOn); m.position.set(x, y, -0.0175); left.group.add(m); return m; });

/** The same robot from outside. V changes the view; round is where the camera stands about it: angle, height, metres. */
const shell = new RobotBody(), round = { yaw: 0, up: 0.26, far: 7 };
let outside = false, shown = false;
const harm = new Harm(shell), snd = new RobotSound();
harm.heard = () => snd.play('zap', { rate: 0.8 + Math.random() * 0.5, every: 0.12 });
world.scene.add(shell.root, harm.group, harm.light);
const outer = () => outside && mode !== 'dead';

/** A picture drawn by hand on a plane that shines. */
function screen(w: number, h: number, wide: number, high: number, at: THREE.Vector3, round = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c), m = new THREE.Mesh(round ? new THREE.CircleGeometry(wide / 2, 40) : new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  m.position.copy(at);
  m.rotation.x = -0.45;
  cab.add(m);
  return { g: c.getContext('2d')!, t, m, w, h };
}
const main = screen(960, 352, 0.24, 0.088, v(0, -0.2793, -0.4883)), dials = [-1, 1].map((s) => screen(256, 256, 0.088, 0.088, v(s * 0.212, -0.279, -0.4915), true));

const glass = new Glass(r), pilot = new Pilot(PILOT), here = newProbe();
const cat = await loadCat(), driver = new Driver(cat), walker = new Walker(cat);
world.scene.add(walker.root, walker.smoke.group);
walker.root.visible = false;
shell.hull.add(driver.group);
shell.glaze(glass.front);
cab.add(glass.pane);
inside.add(glass.bits, pilot.root);

const lamp = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 1.6, 1.6)), alarm = new THREE.PointLight(0xff2410, 0, 2.4, 1.2), glowUp = new THREE.PointLight(0x58d8ff, 0.05, 0.9, 1.6);
alarm.position.set(0, 0.1, -0.35);
glowUp.position.set(0, -0.2, -0.4);
inside.add(...lamp, alarm);
cab.add(glowUp);
const blaze = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 14));

const fire = new Motes(900, true), smoke = new Motes(420, false), near = new Motes(320, true), haze = new Motes(160, false);
world.scene.add(fire.points, smoke.points);
inside.add(near.points, haze.points);

// ---------------------------------------------------------------- state

const me = { p: v(), v: v(), yaw: 0, pitch: 0, armour: 100, step: 0, sway: v(), swayV: v(), thud: 0, thudV: 0, shake: 0, land: 0, /** Of the pilot on foot; -1: has fallen. */ hp: HP };
/** call: a new robot is on its way down to the cat. */
type Mode = 'in' | 'fuse' | 'fly' | 'out' | 'call' | 'dead';
/** t: seconds since the call; from, to: the ground under the cat, and where the robot lands; in: the cat is inside; safe: how much longer nothing hurts it. */
const call = { t: 0, from: v(), to: v(), air: 0, in: false, safe: 0 };
let mode: Mode = 'in', left_ = 0, since = 0, load = 0, zoom = 0, turned = 0, clock = 0, rise = 0, flash = 0;
const keys = new Set<string>(), held = { gun: false, zoom: false, rocket: false }, mini = gun();
const drop = () => { held.gun = held.zoom = held.rocket = false; };
interface Bolt { who: Dummy | null; m: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; d: THREE.Vector3; t: number; n: number; hit: boolean; hot: boolean; rocket: boolean }
const bolts: Bolt[] = [], wreck: { m: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3 }[] = [];
const A = v(), B = v(), Q = new THREE.Quaternion(), COL = new THREE.Color();

/** Where the pilot wants to look, how fast the robot is turning there, and its top speed (radians a second). */
const aim = { yaw: 0, pitch: 0, wy: 0, wp: 0, top: 110 * Math.PI / 180 };
/** Jumping: wind counts down while the knees bend, rest after coming down; way is what the robot is climbing over, t how long it has been; jet: how long the nozzles still burn. */
const leap = { ground: true, wind: 0, rest: 0, squat: 0, jet: 0, /** 0 to 1: how firmly the feet are braced. */ brace: 0, t: 0, tilt: 0, way: null as ReturnType<typeof robotWay>, floor: 0, /** The highest it has been since it left the ground. */ peak: 0, note: '', told: 0 };
const settle = () => Object.assign(aim, { yaw: me.yaw, pitch: me.pitch, wy: 0, wp: 0 });
/** A motor: gathers speed evenly, holds its top speed, brakes in time to stop on the spot. */
function motor(gap: number, w: number, top: number, dt: number) {
  const pull = top * 3.2, far = Math.abs(gap), want = Math.sign(gap) * Math.min(top, Math.sqrt(2 * pull * 0.8 * far), far * 9);
  return w + clamp(want - w, -pull * dt, pull * dt);
}
function start() {
  me.p.set(START.at[0], START.at[1], START.at[2]);
  me.yaw = START.yaw;
  settle();
}
/** Three who walk across before the robot. */
const foes = new Dummies(world, FOES.map(([agent, far, side]) => {
  const s = Math.sin(START.yaw), c = Math.cos(START.yaw);
  return { agent, at: [START.at[0] - s * far + c * side, START.at[1], START.at[2] - c * far - s * side], way: [c, -s] };
}));
function fresh() {
  Object.assign(me, { armour: 100, shake: 0 });
  Object.assign(mini, gun());
  load = 0;
  skills.reset();
  snd.play('start');
  glass.set(100);
  harm.set(100);
  pilot.root.visible = walker.root.visible = false;
  me.hp = HP;
  earned = false;
  mode = 'in';
  Object.assign(leap, { wind: 0, rest: 0, squat: 0, jet: 0, brace: 0, tilt: 0, way: null, told: 0 });
  settle();
  rise = since = 0;
  for (const w of wreck) world.scene.remove(w.m);
  wreck.length = 0;
  cab.visible = left.group.visible = right.group.visible = true;
}
/** On foot: whether somebody has fallen to the wrench since the last robot was lost. Only then is there a new one. */
let earned = false;
/** Without the robot: the pilot stands where the robot would. */
function onFoot() {
  fresh();
  call.safe = 0;
  start();
  me.v.set(0, 0, 0);
  mode = 'out';
  pilot.draw();
}
/** The cat calls for its new robot: straight down from the sky, on top of it. */
function summon() {
  const floor = floorAt(me.p.x, me.p.y + 0.3, me.p.z), to = dropSpot({ x: me.p.x, y: floor, z: me.p.z }, me.yaw, TALL, CALL.from);
  if (!to) { leap.note = 'VƯỚNG TRẦN<small>Ra chỗ trống rồi gọi</small>'; leap.told = 1.8; snd.play('zap', { gain: 0.5, every: 0.3 }); return; }
  call.from.set(me.p.x, floor, me.p.z);
  call.to.set(to.x, to.y, to.z);
  Object.assign(call, { t: 0, air: me.p.y - floor, in: false, safe: CALL.time });
  earned = false;
  mode = 'call';
  since = rise = 0;
  shown = false;
  snd.play('clang', { rate: 1.9, gain: 0.7 });
  snd.rush(2600, 260, CALL.land, 0.7);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, d = v(Math.sin(a), 0, Math.cos(a)); walker.smoke.pop(me.p.clone().addScaledVector(d, 0.14).add(v(0, 0.06, 0)), d.multiplyScalar(1.6), 0.075); }
}
/** Its feet hit the ground: the cat is at the levers. */
function arrive() {
  me.p.copy(call.to);
  me.v.set(0, 0, 0);
  fresh();
  rise = CALL.land / CALL.time;
  leap.squat = 1;
  leap.rest = 0.25;
  leap.ground = true;
  leap.floor = leap.peak = me.p.y;
  me.thudV -= 3.6;
  me.shake = 1;
  jolt(12);
  snd.play('stomp', { gain: 1.3, rate: 0.8 });
  snd.play('clang', { rate: 0.7, gain: 0.7 });
  foes.blast(me.p.clone().add(v(0, 0.4, 0)), CALL.radius, CALL.dmg, CALL.push);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, d = v(Math.sin(a), 0, Math.cos(a)); walker.smoke.pop(me.p.clone().addScaledVector(d, 1.1).add(v(0, 0.14, 0)), d.multiplyScalar(rnd(3.5, 5.5)), rnd(0.15, 0.24)); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, d = v(Math.sin(a), 0, Math.cos(a)); smoke.add(me.p.clone().addScaledVector(d, 0.8).add(v(0, 0.12, 0)), d.multiplyScalar(rnd(3, 7)).setY(rnd(0.1, 0.8)), rnd(0.5, 1), 0.3, rnd(1, 1.8), COL.setHex(0xb99a78), 0.4, 2.6); }
}
/** A new life: in the robot, where it all began. */
const again = () => { start(); fresh(); };
/** from: where the shot came from. The shield stops it, or the glass shows where it hit. */
function hurt(n: number, from?: THREE.Vector3) {
  if (mode !== 'in' || call.safe > 0 || (from && panel.on.god)) return;
  if (from && !(n = skills.guard(n, from))) return;
  me.armour = Math.max(0, me.armour - n);
  const spot = from ? Glass.meet(eye.worldToLocal(from.clone()).normalize()) : null;
  if (spot) glass.chip(spot);
  const broken = breaks(me.armour) - breaks(me.armour + n);
  glass.set(me.armour, spot);
  snd.play('hit', { rate: from ? 1.5 : 0.8, every: 0.06 });
  if (broken) snd.play('glass', { rate: 0.8 }); else if (spot) snd.play('glass', { gain: 0.35, rate: 1.7, every: 0.1 });
  if (from) harm.hit(from);
  harm.set(me.armour);
  me.shake = Math.min(1, me.shake + n / 30);
  for (let i = 0; i < 14; i++) near.add(v(rnd(-0.5, 0.5), -0.26, -0.55), v(rnd(-0.6, 0.6), rnd(0.2, 1.1), rnd(-0.1, 0.4)), rnd(0.2, 0.6), 0.02, 0.005, GOLD, 3, 2);
  if (!me.armour) { mode = 'fuse'; left_ = FUSE; }
}

/** How much of the walk goes to the side, 0 to 1. Such steps are shorter and slower, or the legs would meet. */
const aside = () => Math.abs(me.v.x * Math.cos(me.yaw) - me.v.z * Math.sin(me.yaw)) / Math.max(Math.hypot(me.v.x, me.v.z), 0.5);

/** Point of the cockpit scene in the world: the same place on the screen, also when the world is zoomed in and the cockpit is not. */
const half = (fov: number) => Math.tan(fov * Math.PI / 360);
const out = (p: THREE.Vector3) => { const k = half(eye.fov) / half(seat.fov); return eye.localToWorld(p.set(p.x * k, p.y * k, p.z)); };
/** The mouth of an arm in the world, from the arm that is seen. low: the lower barrels, which take turns with the upper ones. */
const mouthOf = (i: number) => (outer() ? shell.mouth(i, !!i && low) : out(muzzle(arms[i], !!i && low)));
let low = false;
/** The front of an arm in the cockpit scene: the pod, or the upper or lower barrels. */
const muzzle = (a: Arm, under = false) => a.g.group.localToWorld((under ? a.g.sight : a.g.muzzle).clone());

function blast(p: THREE.Vector3, k: number, hot: boolean) {
  const c = hot ? GOLD : ICE;
  for (let i = 0; i < 26 * k; i++) fire.add(p.clone(), v(rnd(-1, 1), rnd(-0.4, 1.2), rnd(-1, 1)).multiplyScalar(rnd(2, 9) * Math.sqrt(k)), rnd(0.15, 0.5) * Math.sqrt(k), rnd(0.08, 0.3) * k ** 0.5, 0.02, c, 3, 3);
  fire.add(p.clone(), v(), 0.14, 1.1 * k ** 0.6, 1.9 * k ** 0.6, c, 5);
  for (let i = 0; i < 5 * k; i++) smoke.add(p.clone(), v(rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1)).multiplyScalar(k ** 0.5), rnd(0.6, 1.5), 0.3 * k ** 0.5, 1.4 * k ** 0.5, COL.setHex(0x6b6660), 0.35, 1.5);
  blaze[1].position.copy(p).add(A.set(0, 0.4, 0));
  blaze[1].color.copy(c);
  blaze[1].intensity = 30 * k;
}

const TRACER = new THREE.CylinderGeometry(0.05, 0.02, 2.6, 6).rotateX(-Math.PI / 2), SHINE = [GOLD, RED].map((c) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(4) }));
/** How far bullets stray right now: more on the move, most in the air. */
const strays = () => spread(zoom, leap.brace, leap.ground ? Math.min(1, Math.hypot(me.v.x, me.v.z) / SPEED) : 1);
/** Sends something from the mouth of an arm to whatever the pilot looks at. */
function send(from: THREE.Vector3, m: THREE.Object3D, rocket: boolean, hot: boolean) {
  // On the way over something the guns point up, and so the shots go up
  const off_ = stray(strays());
  const d = eye.getWorldDirection(v()).applyAxisAngle(A.set(1, 0, 0).applyQuaternion(eye.quaternion), leap.tilt + (rocket ? 0 : off_[1])).applyAxisAngle(A.set(0, 1, 0).applyQuaternion(eye.quaternion), rocket ? 0 : off_[0]), o = eye.position, wall = rayShot([o.x, o.y, o.z], [d.x, d.y, d.z], 120), who = rocket ? foes.ray(o, d, wall) : foes.aim(o, d, wall), far = who ? who.t : wall, to = o.clone().addScaledVector(d, far), line = to.clone().sub(from), n = line.length();
  if (!rocket) range.shot([o.x, o.y, o.z], [[d.x, d.y, d.z]]);
  m.position.copy(from);
  world.scene.add(m);
  m.lookAt(from.clone().sub(line));
  bolts.push({ who: who?.who ?? null, m, from, to, d: line.normalize(), t: 0, n, hit: far < 119, hot, rocket });
}

function shoot(a: Arm) {
  const hot = mini.heat >= HOT, c = hot ? RED : GOLD, tip = muzzle(a, (low = !low));
  const m = new THREE.Mesh(TRACER, SHINE[+hot]);
  const from = mouthOf(1);
  send(from.clone(), m, false, hot);
  if (outer()) { fire.add(from.clone(), v(), 0.07, 0.5, 0.75, c, 3.4); for (let i = 0; i < 4; i++) fire.add(from.clone(), eye.getWorldDirection(v()).multiplyScalar(rnd(2, 6)).add(v(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))), rnd(0.06, 0.14), 0.16, 0.03, c, 3); }
  snd.round();
  a.vk += 2.3 - 1.2 * leap.brace;
  me.shake = Math.min(1, Math.max(me.shake, 0.2 - 0.12 * leap.brace));
  lamp[1].intensity = 1.3;
  lamp[1].color.copy(c);
  // The flash: a white heart, a ragged star round it
  near.add(tip.clone(), v(0, 0, -0.4), 0.085, 0.24, 0.32, c, 3.2);
  for (let i = 0; i < 5; i++) { const w = rnd(0, 7); near.add(tip.clone(), v(Math.cos(w) * 1.5, Math.sin(w) * 1.5, rnd(-2.6, -0.8)), rnd(0.06, 0.11), 0.10, 0.02, c, 2.4); }
  if (Math.random() < 0.4) haze.add(tip.clone(), v(rnd(-0.05, 0.05), rnd(0.15, 0.3), -0.1), rnd(0.4, 0.7), 0.04, 0.16, COL.setHex(0xd8dde4), 0.14, 2);
  blaze[0].position.copy(from);
  blaze[0].color.copy(c);
  blaze[0].intensity = 9;
}

function launch(a: Arm) {
  const body = new THREE.Group(), m = rocket.clone(), hot = mini.heat >= HOT, mouth = muzzle(a);
  m.visible = true;
  body.add(m);
  body.scale.setScalar(5);
  const from = mouthOf(0);
  send(from.clone(), body, true, hot);
  if (outer()) for (let i = 0; i < 12; i++) smoke.add(from.clone(), v(rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1)), rnd(0.5, 1.1), 0.25, 0.9, COL.setHex(0xe6e8ec), 0.4, 2.5);
  load = RELOAD;
  snd.play('rocket');
  snd.rush(700, 180, 0.35, 0.6);
  a.vk += 13;
  me.shake = 1;
  me.thudV -= 0.7;
  lamp[0].color.copy(GOLD);
  lamp[0].intensity = 3;
  for (let i = 0; i < 26; i++) near.add(mouth.clone(), v(rnd(-1, 1), rnd(-1, 1), rnd(-1.6, 0.6)), rnd(0.1, 0.35), rnd(0.05, 0.12), 0.01, GOLD, 2.4, 4);
  for (let i = 0; i < 16; i++) haze.add(mouth.clone(), v(rnd(-0.6, 0.6), rnd(-0.2, 0.6), rnd(-0.6, 0.3)), rnd(0.6, 1.3), 0.08, 0.30, COL.setHex(0xe6e8ec), 0.4, 2.5);
}

/** Where a bullet lands. */
function ping(p: THREE.Vector3, hot: boolean) {
  const c = hot ? RED : GOLD;
  fire.add(p.clone(), v(), 0.18, 1.1, 1.5, c, 4);
  for (let i = 0; i < 7; i++) fire.add(p.clone(), v(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).multiplyScalar(rnd(2, 5)), rnd(0.2, 0.45), 0.3, 0.08, c, 4, 3);
  smoke.add(p.clone(), v(rnd(-0.3, 0.3), rnd(0.2, 0.6), rnd(-0.3, 0.3)), rnd(0.7, 1.1), 0.35, 1.1, COL.setHex(0x5c5044), 0.75, 1.5);
}

const skills = new Skills({ scene: world.scene, eye, me, gun: mini, foes, fire, smoke, near, haze, rocket, mouth: () => mouthOf(0).clone(), kick: (k) => { arms[0].vk += k; }, jar: () => { me.shake = 1; me.thudV -= 3.4; jolt(8); flash = Math.max(flash, 0.32); blaze[1].position.copy(me.p).add(A.set(0, 1.4, 0)); blaze[1].color.copy(GOLD); blaze[1].intensity = 90; }, blast: (p, k) => { blast(p, k, true); snd.boom(p, k); }, sound: snd });
/** Those who shoot back: a streak of light that is there at once. */
function shotAt(from: THREE.Vector3) {
  if (mode === 'out') {
    // At the middle of the cat, and more or less past it: only what meets one of its zones counts
    const way = me.p.clone().add(v(rnd(-0.35, 0.35), rnd(0.1, 0.85), rnd(-0.35, 0.35))).sub(from).normalize(), wall = rayShot([from.x, from.y, from.z], [way.x, way.y, way.z], 60), hit = walker.hit(from, way, wall), n = hit?.t ?? wall;
    snd.shot(from);
    for (let i = 0; i < 9; i++) fire.add(from.clone().addScaledVector(way, (i / 8) * n), way.clone().multiplyScalar(6), 0.07, 0.09, 0.05, GOLD, 3);
    fire.add(from.clone(), v(), 0.06, 0.4, 0.6, GOLD, 3);
    if (!hit || panel.on.god) return;
    me.hp = Math.max(0, me.hp - partDamage(DART as never, hit.part as never));
    fire.add(from.clone().addScaledVector(way, n), v(), 0.1, 0.12, 0.3, RED, 3);
    me.shake = Math.min(1, me.shake + 0.3);
    snd.play('hit', { rate: 1.6, gain: 0.6, every: 0.06 });
    if (!me.hp) { mode = 'dead'; me.hp = -1; pilot.root.visible = walker.root.visible = false; walker.smoke.pop(me.p.clone().add(v(0, 0.3, 0)), v(0, 0.6, 0), 0.22); }
    return;
  }
  const to = me.p.clone().add(v(rnd(-0.4, 0.4), rnd(1.4, 2.2), rnd(-0.4, 0.4))), way = to.clone().sub(from), shielded = skills.wall.left > 0 && off(me.p, me.yaw, from) < KIT.wall.half, n = way.length() - (shielded ? 2.3 : 1);
  way.normalize();
  snd.shot(from);
  for (let i = 0; i < 9; i++) fire.add(from.clone().addScaledVector(way, (i / 8) * n), way.clone().multiplyScalar(6), 0.07, 0.09, 0.05, GOLD, 3);
  fire.add(from.clone(), v(), 0.06, 0.4, 0.6, GOLD, 3);
  hurt(STING, from);
}

/** The robot goes up where it stands; its parts fly. */
function boom() {
  const p = me.p.clone().add(v(0, 1.2, 0));
  foes.blast(p, 7, 180, 12);
  blast(p, 7, true);
  snd.boom(p, 7);
  snd.play('down', { delay: 0.7, rate: 0.7 });
  for (let i = 0; i < 70; i++) fire.add(p.clone(), v(rnd(-1, 1), rnd(0, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(4, 17)), rnd(0.5, 1.2), rnd(0.5, 1.5), 0.1, COL.setHex([0x4fd8ff, 0xffb43a, 0xff5a28][i % 3]), 2.4, 2.4);
  for (const [g, x] of [[pit.group, 0], [left.group, -1], [right.group, 1]] as const) {
    const m = g.clone();
    m.visible = true;
    m.position.copy(p).add(A.set(x * 0.7, 0, 0).applyAxisAngle(B.set(0, 1, 0), me.yaw));
    m.rotation.set(rnd(-1, 1), rnd(-3, 3), rnd(-1, 1));
    m.scale.multiplyScalar(1.3);
    world.scene.add(m);
    wreck.push({ m, v: v(rnd(-3, 3) + x * 4, rnd(4, 8), rnd(-4, 4)), w: v(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)) });
  }
}
/** It is time to get out. */
const doomed = () => mode === 'fuse' || (mode === 'in' && me.armour <= OUT);
function eject() {
  if (!doomed()) return;
  mode = 'fly';
  me.armour = 0;
  since = 0;
  glass.burst();
  snd.play('glass', { gain: 1.2, rate: 0.7 });
  snd.play('puff', { rate: 0.8 });
  snd.rush(500, 2600, 0.5, 0.6);
  // Out to the rear, but not onto the roof of a house that stands there
  const back = v(Math.sin(me.yaw), 0, Math.cos(me.yaw)), open = (far: number) => floorAt(me.p.x + back.x * far, me.p.y + 9, me.p.z + back.z * far) < me.p.y + 0.6;
  let far = 0;
  while (far < 7.5 && open(far + 1.2)) far += 0.5;
  me.v.copy(back).multiplyScalar(far / 1.38).setY(13.5);
}

// ---------------------------------------------------------------- pictures: the screen on the console, the two dials, and the rings round the aim

const [LO, HI] = [2.42, 0.72], tone = (h: number) => (mini.lock > 0 || h >= 80 ? LED.red : h >= HOT ? LED.gold : LED.ice);
/** A short stroke of light at each step from one angle to another, and only the first `on` of the n. */
const ring = (n: number, a0: number, a1: number, on = n) => { const w = ((a1 - a0) / n) * 0.34, p = (a: number) => `${(50 * Math.sin(a)).toFixed(2)} ${(-50 * Math.cos(a)).toFixed(2)}`; return Array.from({ length: on }, (_, i) => { const a = mix(a0, a1, (i + 0.5) / n); return `M${p(a - w)}L${p(a + w)}`; }).join(''); };
/** The same along a line. */
const bar = (n: number, x0: number, y0: number, x1: number, y1: number, on = n) => Array.from({ length: on }, (_, i) => { const p = (q: number) => `${mix(x0, x1, q / n).toFixed(2)} ${mix(y0, y1, q / n).toFixed(2)}`; return `M${p(i + 0.14)}L${p(i + 0.86)}`; }).join('');
/** How many of n strokes are lit for 0 to 1; one is lit as soon as there is anything. */
const lit = (k: number, n: number) => (k <= 0.004 ? 0 : Math.max(1, Math.round(clamp(k, 0, 1) * n)));
const RING = 24, BAR = 6, LOAD = 12;
$('beds').setAttribute('d', ring(RING, -LO, -HI) + ring(RING, LO, HI));
$('bars').setAttribute('d', bar(BAR, -15, 9, -15, -9) + bar(BAR, 15, 9, 15, -9) + bar(LOAD, -22, 36, 22, 36));
const LED = { ice: '#4fdcff', gold: '#ffb52e', red: '#ff3d22', green: '#4dff86', dim: '#4a76ab' };

/** Letters that shine, on a canvas. */
function glow(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, c: string, most?: number) {
  g.font = `600 ${size}px Tektur, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = g.shadowColor = c;
  g.shadowBlur = size * 0.28;
  g.fillText(text, x, y, most);
  g.shadowBlur = 0;
}
/** A line drawing of the game (src/ui/icons.ts) that shines. */
function picture(g: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, c: string) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 24, size / 24);
  Object.assign(g, { lineWidth: 1.7, lineCap: 'round', lineJoin: 'round', strokeStyle: c, fillStyle: c, shadowColor: c, shadowBlur: 14 });
  for (const e of icon(id).children) { const p = new Path2D(e.getAttribute('d')!); if (e.classList.contains('full')) g.fill(p); else g.stroke(p); }
  g.restore();
}
/** One size for the names of all skills: the largest at which the longest still fits its tile. */
const letters = (() => { const { g, w } = main; g.font = '600 100px Tektur, sans-serif'; return Math.min(46, Math.floor(((w / SKILLS.length - 14) * 100) / Math.max(...SKILLS.map((s) => g.measureText(KIT[s].name.toUpperCase()).width)))); })();
/** How a skill stands: at work, seconds to wait, and how full its tile is. */
const state = (s: Skill) => { const wait = skills.wait[s], on = s === 'wall' && skills.wall.left > 0; return { on, wait, k: on ? skills.wall.hp / KIT.wall.hp : 1 - wait / KIT[s].cd }; };
/** The hands of the two dials hang on springs: 0 to 1 round the dial, and how fast they swing. */
const hands = [{ at: 0, v: 0 }, { at: 1, v: 0 }];
function swing(dt: number) {
  hands.forEach((h, i) => {
    const want = (i ? me.armour : mini.heat) / 100 + (!i && mini.heat > HOT ? 0.02 * Math.sin(clock * 50) : 0) + (me.armour < LOW ? 0.03 * Math.sin(clock * 37 + i) : 0);
    h.v += ((want - h.at) * 900 - h.v * 9) * dt;
    h.at = clamp(h.at + h.v * dt, -0.04, 1.04);
    if (h.at <= -0.04 || h.at >= 1.04) h.v *= -0.4;
  });
}
/** A blow to the cabin throws both hands about. */
const jolt = (k: number) => hands.forEach((h, i) => { h.v += k * (i ? -1 : 1) * rnd(0.85, 1.15); });

/** What damage does to the screen on the console: its glass cracks a little further at every break, and the picture fails for a moment, more and more often. */
const worn = (() => {
  /** Where it is struck at the 2nd, 3rd, 4th and 5th break: x, y, how far the cracks run. In corners and between the skills, to leave the numbers alone. */
  const HITS = [[905, 40, 250], [30, 330, 330], [478, 20, 300], [735, 345, 380]], W = main.w, H = main.h;
  let seed = 7;
  const r = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  const layers = HITS.map(([x, y, far]) => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = W; c.height = H;
    // The liquid runs out of the panel round the blow, and columns of it stay lit in one colour
    for (let i = 0; i < 7; i++) { const a = r(0, 6.3), d = r(0, far * 0.09), s = r(0.05, 0.13) * far, u = x + Math.cos(a) * d, w = y + Math.sin(a) * d, f = g.createRadialGradient(u, w, s * 0.55, u, w, s); f.addColorStop(0, '#010103'); f.addColorStop(0.8, '#14082ccc'); f.addColorStop(1, '#3a1a7000'); g.fillStyle = f; g.fillRect(u - s, w - s, s * 2, s * 2); }
    for (let i = 0; i < 2; i++) { g.fillStyle = ['#ff3df0', '#37ffd0', '#ffffff'][Math.floor(r(0, 3))] + '80'; g.fillRect(Math.round(x + r(-0.22, 0.22) * far), 0, 2, H); }
    // Cracks out from the blow, with rings between them
    const N = 11, rays = Array.from({ length: N }, (_, i) => { let a = ((i + r(-0.3, 0.3)) / N) * Math.PI * 2, u = x, w = y; const pts = [[u, w]], long = far * r(0.45, 1); for (let k = 0; k < 7; k++) { a += r(-0.22, 0.22); u += (Math.cos(a) * long) / 7; w += (Math.sin(a) * long) / 7; pts.push([u, w]); } return pts; });
    const line = (pts: number[][], wide: number, light: number) => { for (const [off, col] of [[1.6, '#000000'], [0, '#e8f6ff']] as const) { g.strokeStyle = col; g.globalAlpha = light; g.lineWidth = wide; g.beginPath(); pts.forEach(([u, w], i) => (i ? g.lineTo(u + off, w + off) : g.moveTo(u + off, w + off))); g.stroke(); } g.globalAlpha = 1; };
    for (const p of rays) { line(p.slice(0, 4), 3, 0.9); line(p.slice(3), 1.8, 0.7); }
    for (const k of [1, 2, 4]) rays.forEach((p, i) => { if (r(0, 1) < 0.7) line([p[k], rays[(i + 1) % N][k]], 1.6, 0.6); });
    return c;
  });
  const old = document.createElement('canvas');
  old.width = W; old.height = H;
  let from = -9, till = -9, next = 0, level = 0, dark = 0;
  return {
    /** How often it has failed, for checks. */
    count: 0,
    paint(g: CanvasRenderingContext2D, w: number, h: number, n: number, urgent: boolean) {
      const every = FAULT[n];
      if (clock < from) { from = till = -9; next = clock + every; }
      // A new break shows at once
      if (n > level) next = clock; else if (n < level) { till = -9; next = clock + every * rnd(0.4, 1.6); }
      level = n;
      if (!every) return;
      if (clock >= next && clock >= till) {
        from = clock;
        till = clock + rnd(0.12, 0.2 + 0.09 * n);
        next = till + every * rnd(0.4, 1.6);
        dark = !urgent && Math.random() < 0.12 * n ? clock + Math.min(0.12, till - clock) : 0;
        this.count++;
      }
      if (clock < till) {
        // Strips of the picture slip aside in split colours, snow and bright bars run over it; a hard fault blacks it out first
        const o = old.getContext('2d')!, k = urgent ? 0.35 : 1;
        o.clearRect(0, 0, w, h);
        o.drawImage(g.canvas, 0, 0);
        g.fillStyle = '#05080f';
        g.fillRect(0, 0, w, h);
        if (clock >= dark) {
          for (let y = 0; y < h;) {
            const tall = rnd(8, 60), by = Math.random() < 0.55 ? rnd(-90, 90) * k : rnd(-5, 5);
            g.globalAlpha = rnd(0.55, 1);
            g.drawImage(old, 0, y, w, tall, by, y, w, tall);
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = 0.4;
            g.drawImage(old, 0, y, w, tall, by + rnd(8, 22) * k, y, w, tall);
            g.globalCompositeOperation = 'source-over';
            y += tall;
          }
          for (let i = 0; i < 5; i++) { g.globalAlpha = rnd(0.12, 0.5) * k; g.fillStyle = ['#4fdcff', '#ff3df0', '#eaf6ff'][i % 3]; g.fillRect(0, rnd(0, h), w, rnd(2, 14)); }
          g.fillStyle = '#eaf6ff';
          for (let i = 0; i < 260 * k; i++) { g.globalAlpha = rnd(0.1, 0.6); g.fillRect(rnd(0, w), rnd(0, h), rnd(3, 16), 3); }
        }
        g.globalAlpha = 1;
      }
      for (let i = 0; i < n - 1; i++) g.drawImage(layers[i], 0, 0);
    },
  };
})();

function paint() {
  const { t, w, h } = main, g = slot.getContext('2d')!, bad = mode === 'fuse', blink = Math.sin(clock * 14) > 0, low = me.armour < LOW;
  g.clearRect(0, 0, w, h);
  if (bad) glow(g, left_.toFixed(1), w / 2, h / 2 + 10, 270, blink ? LED.red : LED.gold);
  else {
    // The skills side by side: key, picture or the seconds to wait, name, and strokes of light that fill up
    const wide = w / SKILLS.length, N = 10;
    SKILLS.forEach((s, i) => {
      const x = i * wide, mid = x + wide / 2, { on, wait, k } = state(s), c = on ? LED.gold : wait > 0 ? LED.dim : LED.ice;
      glow(g, KIT[s].key.slice(3), x + 34, 40, 50, wait > 0 && !on ? LED.dim : LED.gold);
      if (on || wait > 0) glow(g, on ? skills.wall.left.toFixed(1) : String(Math.ceil(wait)), mid + 12, 142, 136, on ? LED.gold : LED.red, wide - 60);
      else picture(g, KIT[s].icon, mid + 8, 134, 140, c);
      glow(g, KIT[s].name.toUpperCase(), mid, 260, letters, c);
      const step = (wide - 36) / N, sure = Math.round(N * clamp(k, 0, 1));
      for (let n = 0; n < N; n++) { const u = x + 18 + n * step; g.fillStyle = c; g.globalAlpha = n < sure ? 1 : 0.16; g.beginPath(); g.moveTo(u + 6, 308); g.lineTo(u + step, 308); g.lineTo(u + step - 6, 328); g.lineTo(u, 328); g.fill(); }
      g.globalAlpha = 1;
    });
  }
  // On the console the same stands on black glass, with the rows of the panel
  const m = main.g;
  m.fillStyle = '#05080f';
  m.fillRect(0, 0, w, h);
  m.drawImage(slot, 0, 0);
  worn.paint(m, w, h, breaks(me.armour), bad);
  m.fillStyle = '#0000002e';
  for (let y = 0; y < h; y += 6) m.fillRect(0, y, w, 2);
  t.needsUpdate = true;
  dials.forEach((d, i) => {
    const c = d.g, a0 = Math.PI * 0.75, span = Math.PI * 1.5, val = i ? me.armour : mini.heat, bad = i ? low : val >= 80 || mini.lock > 0;
    c.fillStyle = '#05080f';
    c.fillRect(0, 0, 256, 256);
    // Strokes of light all round, lit as far as the value goes
    const N = 27, sure = lit(val / 100, N);
    c.lineWidth = 17;
    for (let n = 0; n < N; n++) {
      const q = n / (N - 1), at = a0 + (span * n) / N;
      c.strokeStyle = c.shadowColor = i ? (q * 100 < LOW ? LED.red : LED.green) : q >= 0.8 ? LED.red : q * 100 >= HOT ? LED.gold : LED.ice;
      c.globalAlpha = n < sure ? 1 : 0.17;
      c.shadowBlur = n < sure ? 9 : 0;
      c.beginPath(); c.arc(128, 128, 110, at + 0.03, at + span / N - 0.03); c.stroke();
    }
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    // The hand runs round the number and does not cross it
    const a = a0 + span * clamp(hands[i].at, -0.04, 1.04), at = (r: number, off = 0) => [128 + Math.cos(a) * r - Math.sin(a) * off, 128 + Math.sin(a) * r + Math.cos(a) * off] as const;
    c.fillStyle = '#ffb43a';
    c.beginPath(); c.moveTo(...at(74, 8)); c.lineTo(...at(102, 2)); c.lineTo(...at(102, -2)); c.lineTo(...at(74, -8)); c.fill();
    glow(c, `${Math.round(val)}%`, 128, 126, 62, bad ? LED.red : i ? LED.green : val >= HOT ? LED.gold : LED.ice, 136);
    glow(c, i ? 'GIÁP' : 'NHIỆT', 128, 208, 31, '#cfe6ff');
    d.t.needsUpdate = true;
  });

  const seated = mode === 'in' || mode === 'fuse';
  $('aim').toggleAttribute('hidden', !seated);
  const draw = (id: string, d: string, c?: string) => { const e = $(id); if (e.getAttribute('d') !== d) e.setAttribute('d', d); if (c) e.setAttribute('stroke', c); };
  const hot = tone(mini.heat), sound = me.armour < LOW ? LED.red : LED.green, ready = load <= 0, spun = lit(mini.speed, BAR);
  draw('heat', ring(RING, -LO, -HI, lit(mini.heat / 100, RING)), hot);
  draw('armour', ring(RING, LO, HI, lit(me.armour / 100, RING)), sound);
  // How fast the barrels turn, beside the aim: full means it fires
  draw('spin', bar(BAR, -15, 9, -15, -9, spun) + bar(BAR, 15, 9, 15, -9, spun), mini.lock > 0 ? LED.red : LED.gold);
  draw('load', bar(LOAD, -22, 36, 22, 36, lit(1 - load / RELOAD, LOAD)), ready ? LED.gold : LED.ice);
  const print = (id: string, text: string, c: string) => { const e = $(id); if (e.textContent !== text) e.textContent = text; e.setAttribute('fill', c); };
  print('loadN', ready ? 'G ROCKET' : `ROCKET ${load.toFixed(1)}`, ready ? LED.gold : LED.ice);
  print('heatN', String(Math.round(mini.heat)), hot);
  print('armourN', String(Math.round(me.armour)), sound);
  slots();
  $('dots').style.opacity = leap.way ? '0' : '';
  $('aim').style.opacity = me.armour < LOW && Math.sin(clock * 31) * Math.sin(clock * 7.3) > 0.72 ? '.35' : '1';
  const text = bad ? `SẮP NỔ ${left_.toFixed(1)}<small><kbd>F</kbd> Nhảy ra</small>` : doomed() ? `${Math.sin(clock * 11) > -0.4 ? 'THOÁT NGAY' : '<i>THOÁT NGAY</i>'}<small>Giáp còn ${Math.ceil(me.armour)}% &nbsp; <kbd>F</kbd> Nhảy ra</small>` : mode === 'out' && leap.told > 0 ? leap.note : mode === 'out' && earned ? 'TUNA CAN SẴN SÀNG<small><kbd>R</kbd> Gọi robot mới</small>' : mode === 'out' && since < 4.5 ? 'CẬN CHIẾN<small>Đập chết một địch để có Tuna Can mới &nbsp; <kbd>Chuột trái</kbd> Đập cờ lê</small>' : mode === 'dead' ? 'MÈO GỤC RỒI<small><kbd>R</kbd> Chơi lại</small>' : leap.told > 0 ? leap.note : mini.lock > 0 ? `QUÁ NHIỆT ${mini.lock.toFixed(1)}<small>Minigun khoá, rocket vẫn bắn được</small>` : '';
  const [big, small] = text.split('<small>'), say = text && `<b>${big}</b>${small ? `<small>${small}` : ''}`;
  if ($('say').innerHTML !== say) $('say').innerHTML = say;
  $('red').style.opacity = String(doomed() ? (bad ? 0.55 : 0.35) + 0.35 * Math.sin(clock * 14) : seated && low ? 0.22 + 0.12 * Math.sin(clock * 6) : 0);
  $('life').hidden = mode !== 'out';
  $('life').textContent = `MEOWCHANIC ${Math.ceil(Math.max(0, me.hp))}`;
  $('life').toggleAttribute('data-low', me.hp < 35);
  $('white').style.opacity = String(clamp(flash, 0, 1));
  for (const [id, x] of [['Armour', me.armour], ['Heat', mini.heat]] as const) {
    const e = $<HTMLInputElement>(`set${id}`);
    if (document.activeElement !== e) e.value = String(x);
    $(`out${id}`).textContent = String(Math.round(x));
  }
}

/** What the board shows, without a ground: from outside it hangs in the corner and the world is seen through it. */
const slot = document.createElement('canvas');
slot.width = main.w; slot.height = main.h;
$('slots').append(slot);
function slots() {
  $('slots').toggleAttribute('hidden', !outer() || mode === 'out' || mode === 'fly' || mode === 'call');
}
/** Down on the ground again, from this many metres. */
function land(drop: number) {
  if (drop < 0.25) return;
  const hard = Math.min(1, drop / 5), dmg = robotHurt(drop);
  me.thudV -= 1.4 + 2.6 * hard;
  jolt(4 + 9 * hard);
  me.shake = Math.min(1, me.shake + 0.35 + hard);
  me.v.x *= 0.35; me.v.z *= 0.35;
  leap.rest = LEAP.rest * (1 + hard);
  snd.play('stomp', { gain: 0.6 + 0.6 * hard, rate: 1 - 0.2 * hard });
  if (dmg) snd.play('clang', { rate: 0.8 });
  for (let i = 0, n = 14 + 34 * hard; i < n; i++) { const a = (i / n) * Math.PI * 2, d = v(Math.sin(a), 0, Math.cos(a)); smoke.add(me.p.clone().addScaledVector(d, 0.6).add(v(0, 0.12, 0)), d.multiplyScalar(rnd(1.5, 3 + 5 * hard)).setY(rnd(0.1, 0.7)), rnd(0.5, 1.1), 0.3, rnd(0.8, 1.2 + hard), COL.setHex(0xb99a78), 0.45, 2.6); }
  if (!dmg) return;
  leap.note = `RƠI ${drop.toFixed(1)} m<small>−${dmg} giáp</small>`;
  leap.told = 1.8;
  hurt(dmg);
}
/** The feet are braced: a stamp, and dust round each of them. */
function stamp() {
  me.thudV -= 1.5;
  snd.play('stomp', { gain: 0.8 });
  me.shake = Math.max(me.shake, 0.4);
  for (const f of shell.feet) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; smoke.add(f.at.clone().add(v(Math.sin(a) * 0.3, 0.1, Math.cos(a) * 0.3)), v(Math.sin(a), rnd(0.1, 0.4), Math.cos(a)).multiplyScalar(rnd(1, 2)), rnd(0.4, 0.8), 0.2, 0.7, COL.setHex(0xb99a78), 0.4, 2.6); }
}
/** Fire from the two nozzles under its back, which lift so much weight. */
const NOZZLES = [v(-0.09, 0.54, 0.195), v(0.098, 0.54, 0.195)];
function jets(dt: number) {
  if ((leap.jet -= dt) <= 0) return;
  me.shake = Math.max(me.shake, 0.3);
  if (!outer()) return;
  for (const n of NOZZLES) for (let i = 0; i < 3; i++) {
    const p = shell.hull.localToWorld(n.clone()), d = v(0, -0.8, 0.6).applyAxisAngle(B.set(0, 1, 0), me.yaw);
    fire.add(p.clone().addScaledVector(d, rnd(0, 0.3)), d.clone().multiplyScalar(rnd(4, 8)).add(v(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5))).add(me.v), rnd(0.1, 0.22), 0.42, 0.08, i ? GOLD : ICE, 2);
    if (i === 0 && Math.random() < 0.6) smoke.add(p.addScaledVector(d, 0.8), d.multiplyScalar(2), rnd(0.5, 1), 0.3, 1, COL.setHex(0xe4e2de), 0.3, 1.5);
  }
}
/** Uses a skill while somebody sits in the robot. */
function cast(s: Skill) { if ((mode === 'in' || mode === 'fuse') && rise > 0.9) skills.use(s); }

/** The wrench: the nearest one before the pilot. */
function smash() {
  const near_ = foes.up.map((d) => ({ d, n: Math.hypot(d.p.x - me.p.x, d.p.z - me.p.z) })).filter(({ d, n }) => n < WRENCH.reach && Math.abs(d.p.y - me.p.y) < 1.5 && off(me.p, me.yaw, d.p) < WRENCH.half && foes.sees(eye.position, d)).sort((a, b) => a.n - b.n)[0];
  if (!near_) return;
  const { d } = near_, way = v(d.p.x - me.p.x, 0, d.p.z - me.p.z).normalize(), at = v(d.p.x, d.p.y + 1.3, d.p.z).addScaledVector(way, -0.35);
  if (foes.hurt(d, WRENCH.dmg, way.multiplyScalar(WRENCH.push).setY(1.5)) && !earned) { earned = true; snd.play('start', { gain: 0.7 }); }
  pilot.bite();
  snd.play('clang', { rate: 1.6, gain: 0.8 });
  me.shake = Math.max(me.shake, 0.55);
  fire.add(at.clone(), v(), 0.09, 0.45, 0.7, GOLD, 3);
  for (let i = 0; i < 14; i++) fire.add(at.clone(), v(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).multiplyScalar(rnd(1.5, 5)), rnd(0.15, 0.4), 0.09, 0.02, i % 3 ? GOLD : RED, 3, 3);
}

// ---------------------------------------------------------------- every frame

let gripped = false, swung = 0, fired = 0;
/** What goes on for as long as something lasts: the barrels, the fire of the gun, the shield, the chain, flames and the alarm. */
function noises(dt: number, seated: boolean, firing: boolean, turning: number, speed: number) {
  const cam = outer() ? chase : eye, on = seated ? 1 : 0, worn = breaks(me.armour), { speed: spin } = mini;
  snd.e.listen(cam.position, cam.getWorldDirection(A));
  snd.seat(seated && !outer());
  snd.keep('whine', on * Math.min(1, spin * 1.6), 0.35 + 0.95 * spin);
  snd.keep('motor', on * (0.1 + 0.5 * spin + 0.05 * Math.min(1, speed / SPEED)), 0.7 + 0.75 * spin + 0.02 * speed, 0.2);
  // The rattle stops with the last round, and leaves its tail
  if (firing) fired = 0.11; else if (fired > 0 && (fired -= dt) <= 0) snd.play('tail');
  snd.keep('fire', on && fired > 0 ? 1 : 0, 1, fired > 0 ? 0.008 : 0.025);
  // The joints: a soft hum that swells with each step, so it is one machine that walks and not a row of knocks
  const pace = leap.ground ? Math.min(1, speed / SPEED) : 0, swell = pace * (0.35 + 0.65 * Math.abs(Math.sin(me.step * Math.PI)));
  snd.keep('servo', on * Math.max(turning, swell, leap.brace * Math.min(1, Math.abs(aim.wy) / aim.top * 2)), 0.52 + 0.15 * turning + 0.1 * swell, 0.08);
  snd.keep('hum', skills.wall.left > 0 ? 1 : 0, skills.wall.hp < KIT.wall.hp * 0.35 ? 1.3 : 1);
  snd.keep('chain', skills.running, 1.3);
  snd.keep('flames', seated && worn > 2 ? (worn - 2) * (outer() ? 0.45 : 0.25) : 0, 1, 0.3);
  snd.keep('alarm', mode === 'fuse' ? 1.5 : seated && me.armour < LOW ? 0.7 : 0, mode === 'fuse' ? 1.3 : 1);
  // Get out: beeps, and hardly a gap between them in the last two seconds
  if (doomed()) snd.play('warn', { rate: mode === 'fuse' ? 1.35 : 1, every: mode === 'fuse' ? 0.17 : 0.42 });
}
function step(dt: number) {
  clock += dt;
  since += dt;
  call.safe = Math.max(0, call.safe - dt);
  if (mode === 'call' && (call.t += dt) >= CALL.land) arrive();
  const calling = mode === 'call', from = { x: me.p.x, y: me.p.y, z: me.p.z, yaw: me.yaw };
  const seated = mode === 'in' || mode === 'fuse', on = (a: string, b: string) => +keys.has(a) - +keys.has(b);
  if (mode !== 'call') rise = Math.min(1, rise + dt / 0.9);

  if (seated) {
    const before = Math.abs(aim.wy);
    const top = aim.top * (1 - (1 - BRACE.turn) * leap.brace);
    aim.wy = motor(aim.yaw - me.yaw, aim.wy, top, dt);
    aim.wp = motor(aim.pitch - me.pitch, aim.wp, top * 0.6, dt);
    me.yaw += aim.wy * dt;
    me.pitch = clamp(me.pitch + aim.wp * dt, -1.1, 1.1);
    // The brakes bite: a small knock through the cabin
    if (before > aim.top * 0.35 && Math.abs(aim.wy) <= aim.top * 0.35) { me.thudV -= 0.35; me.shake = Math.min(1, me.shake + 0.1); }
  }
  // With its feet braced it turns at the hips
  const turning = seated ? Math.min(1, Math.abs(aim.wy) / aim.top) * (1 - leap.brace) : 0;

  // Walking: slow to start and to stop, for so much weight
  const f = v(on('KeyD', 'KeyA'), 0, on('KeyS', 'KeyW')), foot = mode === 'out';
  if (f.lengthSq()) f.normalize().applyAxisAngle(A.set(0, 1, 0), me.yaw);
  // Jumping: straight up, or over what it walks against. Knees first, then the nozzles
  if (!seated) Object.assign(leap, { way: null, wind: 0, tilt: 0, squat: 0, jet: 0, brace: 0 });
  leap.rest = Math.max(0, leap.rest - dt);
  leap.told -= dt;
  // Bracing: the feet go down with a stamp, and it takes a moment to get them loose again
  const firm = leap.brace >= 1, down = seated && keys.has('ShiftLeft') && leap.ground && rise > 0.9 && !leap.way && leap.wind <= 0;
  leap.brace = leap.ground ? clamp(leap.brace + (down ? dt / BRACE.in : -dt / BRACE.out), 0, 1) : 0;
  if (!firm && leap.brace >= 1) stamp();
  if (down && !gripped) snd.play('press', { rate: 0.8 });
  if (!down && gripped) snd.play('ease');
  gripped = down;
  if (down || leap.brace > 0) f.set(0, 0, 0);
  if (seated && keys.has('Space') && leap.brace <= 0 && !down && leap.ground && rise > 0.9 && !leap.way && leap.wind <= 0 && leap.rest <= 0) {
    leap.way = f.lengthSq() ? robotWay(me.p, { x: f.x, z: f.z }, TALL) : null;
    leap.t = 0;
    if (leap.way) { leap.jet = leap.way.time * 0.5; me.thudV -= 0.8; } else leap.wind = LEAP.wind;
    snd.play('press');
  }
  let up_ = false;
  if (leap.wind > 0 && (leap.wind -= dt) <= 0) { up_ = true; snd.play('puff'); snd.rush(420, 1500, 0.4, 0.5); me.v.y = leapSpeed; leap.jet = 0.3; me.thudV += 0.9; me.shake = Math.max(me.shake, 0.5); }
  leap.squat = mix(leap.squat, leap.wind > 0 || (seated && call.safe > 0.12) ? 1 : 0, 1 - Math.exp(-dt * 16));
  if (mode !== 'fly' && mode !== 'dead' && !calling) {
    const k = 1 - Math.exp(-dt * (foot ? 12 : leap.ground ? 4.5 : 1.2)), s = foot ? CAT.speed * (keys.has('ShiftLeft') && keys.has('KeyW') ? MOVE.sprint : 1) : SPEED * (1 - 0.45 * aside()) * (1 - (1 - MOVE.aimed) * zoom); // aiming slows it as much as it slows a person
    me.v.x = mix(me.v.x, f.x * s, k);
    me.v.z = mix(me.v.z, f.z * s, k);
  } else if (mode === 'dead' || calling) me.v.set(0, 0, 0);
  if (foot && leap.ground && keys.has('Space')) { me.v.y = MOVE.jump; snd.rush(500, 1100, 0.12, 0.25); }
  me.v.y -= MOVE.grav * dt;
  const p = { x: me.p.x, y: me.p.y, z: me.p.z }, u = { x: me.v.x, y: me.v.y, z: me.v.z };
  let ground = leap.way ? false : calling ? true : moveBody(p, u, dt, foot || mode === 'fly' ? CAT.tall : TALL);
  const { way } = leap;
  if (way) {
    // The first foot comes down on top with a knock
    const last = leap.t / way.time, k = (leap.t += dt) / way.time, q = mantleAt(way, leap.t), on = SPEED * 0.8;
    if (last < 0.4 && k >= 0.4) { snd.foot(true, 1.6); me.thudV -= 1.3; me.shake = Math.max(me.shake, 0.45); }
    me.p.set(q.x, q.y, q.z);
    me.v.set(way.dx * on, 0, way.dz * on);
    leap.tilt = 0.3 * Math.sin(Math.min(1, k) * Math.PI);
    if (k >= 1) { leap.way = null; leap.tilt = 0; }
    ground = false;
  } else {
    // Arms and shoulders are wider than its feet
    if (seated) { const yaw = squeeze(p, u, me.yaw, from, TALL); if (yaw !== me.yaw) { me.yaw = yaw; aim.wy = 0; } }
    me.p.set(p.x, p.y, p.z);
    me.v.set(u.x, ground ? Math.max(0, u.y) : u.y, u.z);
    if (seated && ground && !leap.ground) land(leap.peak - me.p.y);
  }
  if (up_) ground = false;
  leap.ground = ground;
  if (ground) leap.floor = me.p.y;
  leap.peak = ground ? me.p.y : Math.max(leap.peak, me.p.y);
  // The robot in the sky, the cat on its way up to it
  const drop = calling ? fallAt(call.t) : 0, up2 = calling ? Math.max(leapAt(call.t), call.air * (1 - call.t / CALL.land)) : 0, near2 = calling ? clamp(call.t / CALL.land, 0, 1) : 0;
  if (calling) {
    me.p.lerpVectors(call.from, call.to, THREE.MathUtils.smoothstep(near2, 0, 0.8));
    leap.jet = near2 > 0.35 ? 0.1 : 0;
    if (!call.in && caught(call.t)) {
      call.in = true;
      snd.play('press', { rate: 1.5 });
      walker.smoke.pop(me.p.clone().add(v(0, up2 + 0.3, 0)), v(0, 1, 0), 0.2);
    }
    rise = CALL.land / CALL.time * THREE.MathUtils.smoothstep(near2, 0.8, 1);
  }
  jets(dt);
  const speed = Math.hypot(me.v.x, me.v.z), was = Math.floor(me.step), go = Math.max(clamp(speed / SPEED, 0, 1), turning * 0.5);
  if (seated && ground) me.step += Math.max(speed / (STRIDE * (1 - 0.45 * aside())), turning * 1.7) * dt; // it turns on the spot by stepping
  if (seated && Math.floor(me.step) !== was) { snd.foot(!(was % 2), speed > 0.5 ? 0.5 + 0.5 * go : 0.35); me.thudV -= 1.15 * go; me.shake = Math.min(1, me.shake + 0.1 * go); }
  // A foot comes down: the cabin drops and springs back
  me.thudV += (-me.thud * 190 - me.thudV * 15) * dt;
  me.thud += me.thudV * dt;
  me.shake *= Math.exp(-dt * 6);
  swing(dt);

  // The cabin turns a little after the eyes do
  const target = v(clamp(aim.wy * 0.03, -0.075, 0.075), clamp(aim.wp * 0.03, -0.05, 0.05), 0);
  me.swayV.addScaledVector(target.sub(me.sway), dt * 110).multiplyScalar(Math.exp(-dt * 13));
  me.sway.addScaledVector(me.swayV, dt);

  // The gun runs up, fires and gets hot; the rocket has a clock of its own
  const free = seated && rise > 0.9, shots = turnGun(mini, free && held.gun, dt, free && held.zoom, leap.brace >= 1), firing = shots > 0 || (mini.speed >= 1 && held.gun && mini.lock <= 0), was_ = load;
  if (mini.lock === GUN.lock) { me.shake = 1; snd.play('overheat'); }
  load = Math.max(0, load - dt);

  // Zoom
  zoom = mix(zoom, seated && held.zoom ? 1 : 0, 1 - Math.exp(-dt * 14));
  for (const [c, a, b] of [[eye, FOV, ZOOM], [seat, FOV, ZOOM_IN], [chase, CHASE, ZOOM_OUT]] as const) { c.fov = mix(a, b, zoom); c.updateProjectionMatrix(); }

  // Where the eyes are
  const stepUp = ground ? Math.sin((me.step % 1) * Math.PI) : 0, roll = Math.sin(me.step * Math.PI) * 0.016 * go * +ground + (leap.way ? 0.035 * Math.sin((leap.t / leap.way.time) * Math.PI * 2) : 0), j = me.shake * 0.02;
  if (mode === 'fly') {
    me.pitch = mix(me.pitch, me.v.y > -4 ? -1.05 : -0.25, 1 - Math.exp(-dt * 5));
    if (since > 0.42 && since - dt <= 0.42) { boom(); flash = 0.85; me.shake = 1; }
    if (ground && since > 0.8) { mode = 'out'; since = 0; me.thudV = -1.6; pilot.draw(); }
  }
  if (mode === 'fuse' && (left_ -= dt) <= 0) eject(); // broken: with or without F the cat is thrown out as it goes up
  flash = Math.max(0, flash - dt * 1.5);
  const tall = seated ? EYE : mode === 'out' ? CAT.eye : mode === 'dead' ? 0.2 : mix(EYE, CAT.eye, clamp(since, 0, 1));
  // Called: from the eyes of the cat up to those in the cabin, with a look at what comes down
  const reach = THREE.MathUtils.smoothstep(near2, 0.7, 0.95), high = calling ? mix(up2 + CAT.eye, drop + EYE, reach) : tall, gaze = calling ? 0.95 * Math.sin(Math.min(1, near2 / 0.9) * Math.PI) : 0;
  eye.position.copy(me.p).add(A.set(0, high + stepUp * 0.05 * go + me.thud * 0.8 - leap.squat * 0.22 - leap.brace * 0.14, 0));
  eye.rotation.set(Math.min(1.35, me.pitch + gaze) + me.thud * 0.12 + rnd(-j, j), me.yaw + rnd(-j, j), roll + rnd(-j, j) * 0.6, 'YXZ');
  eye.updateMatrixWorld();

  // The cabin about the pilot
  const idle = Math.sin(clock * 38) * 0.0006 + Math.sin(clock * 83) * 0.0011 * turning + (me.armour < LOW ? Math.sin(clock * 61) * 0.0013 : 0), gone = mode === 'fly' ? clamp(since / 0.3, 0, 1) ** 2 : 0, up = 1 - (1 - rise) ** 3;
  cab.position.set(me.sway.x * 0.22 - roll * 0.7, me.sway.y * 0.2 - stepUp * 0.010 * go - me.thud * 0.35 + idle - gone * 1.6 - (1 - up) * 0.75, me.thud * 0.12);
  cab.rotation.set(me.sway.y * 0.5 - me.thud * 0.10 + rnd(-j, j) * 0.4, me.sway.x * 0.75, -roll * 1.1 + me.sway.x * 0.35 + rnd(-j, j) * 0.4);
  cab.visible = left.group.visible = right.group.visible = seated || (mode === 'fly' && since < 0.42) || (calling && near2 > 0.8);

  // The pilot's hands: the blue lever is W A S D, the red one is the mouse, and it dips while a button is down
  const bend = (gap: number) => Math.sign(gap) * Math.min(1, Math.abs(gap) / 0.3) ** 0.6, grip = 1 - Math.exp(-dt * 16);
  const push = (l: THREE.Object3D, ahead: number, side: number) => { l.rotation.x = mix(l.rotation.x, -ahead * LEAN, grip); l.rotation.z = mix(l.rotation.z, -side * LEAN, grip); };
  const ahead = on('KeyW', 'KeyS'), side = on('KeyD', 'KeyA'), both = ahead && side ? Math.SQRT1_2 : 1;
  // To jump the pilot hauls the blue lever back
  push(pit.mag, seated ? (leap.wind > 0 || leap.jet > 0.05 ? -1 : ahead * both) : 0, seated ? side * both : 0);
  push(stickR, seated ? bend(aim.pitch - me.pitch) : 0, seated ? -bend(aim.yaw - me.yaw) : 0);
  stickR.position.y = mix(stickR.position.y, pit.sight.y - (held.gun || held.zoom ? 0.012 : 0), 1 - Math.exp(-dt * 30));

  // The arms: heavy, a beat behind the cabin. The gun hangs while it is too hot, and trembles as it runs up
  const limp = mini.lock > 0 ? Math.min(1, mini.lock * 2, (GUN.lock - mini.lock) * 4) : 0, hum = mini.speed * 0.0016 * Math.sin(clock * 97);
  arms.forEach((a, i) => {
    a.g.group.scale.setScalar(PLUS[i].grow * at.size / 100);
    const s = a.side, plus = PLUS[i], busy = !!i && firing, phase = Math.sin((me.step + (i ? 0.5 : 0)) * Math.PI);
    a.vk += (-a.kick * 150 - a.vk * 17) * dt;
    a.kick += a.vk * dt;
    const droop = i ? limp : 0;
    A.set(s * (at.side + plus.side) / 100 + me.sway.x * 0.5, (at.up + plus.up) / 100 + me.sway.y * 0.42 - me.thud * 0.75 + phase * 0.013 * go - gone * 1.4 - (1 - up) * 0.9 - droop * 0.05 + (i ? hum : 0), -(at.out + plus.out) / 100 + a.kick * 0.22 + phase * 0.02 * go - (busy ? 0.03 : 0));
    a.g.group.position.copy(A);
    a.g.group.rotation.set((at.tilt + plus.tilt) * DEG + a.kick * 0.20 + leap.tilt * 0.6 + me.sway.y * 1.1 - droop * 0.26 + rnd(-j, j) * 0.5, s * (at.toe + plus.toe) * DEG + me.sway.x * 1.3, s * -0.06 + roll);
    a.g.group.updateMatrixWorld();
    lamp[i].position.copy(muzzle(a));
    lamp[i].intensity *= Math.exp(-dt * 13);
    blaze[i].intensity *= Math.exp(-dt * (i ? 7 : 12));
  });
  turned -= dt * mini.speed * 34;
  turnBarrels(right, turned);
  for (let n = 0; n < shots; n++) shoot(arms[1]);
  if (free && held.rocket && load <= 0) launch(arms[0]);
  // The rockets draw back into the pod, and come out again in the last moments; the lamps behind them count
  const come = clamp(1 - (load - 0.1) / 0.5, 0, 1), full = 1 - load / RELOAD;
  left.mag.position.z = (1 - come * come * (3 - 2 * come)) * 0.045;
  lamps.forEach((m, i) => { m.material = load <= 0 || full * 9 > i + 1 ? lampOn : lampOff; });
  if (was_ > 0.12 && load <= 0.12) { snd.play('hit', { rate: 0.7, gain: 0.8 }); arms[0].vk -= 2.4; for (let i = 0; i < 10; i++) near.add(muzzle(arms[0]), v(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.4, 0.2)), rnd(0.1, 0.25), 0.02, 0.005, ICE, 2.4, 3); }

  // The robot from outside does what the cockpit does
  shell.root.visible = seated || calling;
  if (calling) {
    const show = outer() || near2 < 0.8;
    if (show !== shown) { shown = show; shell.show(show); }
    shell.update({ p: me.p.clone().add(A.set(0, drop, 0)), v: me.v, yaw: me.yaw, pitch: 0, turn: 0, step: me.step, pace: 0, run: 0, air: true, squat: 0, brace: 0, tilt: 0, climb: null, thud: 0, lookYaw: 0, lookPitch: 0 }, dt, [0, 0], 0);
  }
  if (seated) {
    const show = outer(), pace = Math.max(speed / (STRIDE * (1 - 0.45 * aside())), turning * 1.7);
    if (show !== shown) { shown = show; shell.show(show); }
    shell.update({ p: me.p, v: me.v, yaw: me.yaw, pitch: me.pitch, turn: aim.wy, step: me.step, pace: ground ? pace : 0, run: ground ? clamp(speed / SPEED / (1 - 0.45 * aside()), 0, 1) : 0, air: !ground, squat: leap.squat, brace: leap.brace, tilt: leap.tilt, climb: leap.way && { k: leap.t / leap.way.time, on: onto(leap.way) }, thud: me.thud, lookYaw: aim.yaw - me.yaw, lookPitch: aim.pitch - me.pitch }, dt, arms.map((a) => a.kick), limp);
    shell.spin(turned);
    shell.arms[0].mag.position.z = left.mag.position.z;
    if (show && mini.lock > 0 && Math.random() < dt * 22) smoke.add(shell.root.localToWorld(v()).add(v(Math.sin(me.yaw) * 0.7 + rnd(-0.4, 0.4), 2.3, Math.cos(me.yaw) * 0.7 + rnd(-0.4, 0.4))), v(rnd(-0.2, 0.2), rnd(0.8, 1.6), rnd(-0.2, 0.2)), rnd(0.8, 1.5), 0.25, 1, COL.setHex(0xf2f5fa), 0.5, 0.6);
  }
  harm.update(dt, seated && outer(), mode === 'fuse' ? 1 - left_ / FUSE : 0, me.v, leap.floor, chase.position);
  if (harm.light.intensity > blaze[0].intensity) { blaze[0].position.copy(harm.light.position); blaze[0].color.copy(harm.light.color); blaze[0].intensity = harm.light.intensity * 0.6; }

  // What leaks out of a hot or broken robot
  if (seated && mini.lock > 0 && Math.random() < dt * 40) haze.add(right.group.localToWorld(v(rnd(-0.05, 0.05), 0.05, -rnd(0.02, 0.18))), v(rnd(-0.15, 0.15), rnd(0.5, 1), 0.1), rnd(0.4, 0.9), 0.05, 0.3, COL.setHex(0xf2f5fa), 0.3, 1);
  if (seated && me.armour < LOW) {
    const bad = 1 - me.armour / LOW;
    if (!outer() && Math.random() < dt * (0.7 + 1.6 * bad)) snd.play('zap', { gain: 0.7, rate: 0.8 + Math.random() * 0.5 });
    if (Math.random() < dt * (10 + 26 * bad)) { const s = Math.random() < 0.5 ? -1 : 1; haze.add(v(s * rnd(0.26, 0.62), -0.27, -0.6), v(-s * rnd(0, 0.06), rnd(0.22, 0.5), 0.04), rnd(0.9, 1.6), 0.05, 0.2, COL.setHex(0x161414), 0.8, 0.3); }
    if (Math.random() < dt * (1.6 + 5 * bad)) { const o = v(rnd(-0.6, 0.6), rnd(-0.28, 0.2), -0.55); for (let i = 0; i < 24; i++) near.add(o.clone(), v(rnd(-0.8, 0.8), rnd(-0.1, 1), rnd(-0.1, 0.4)), rnd(0.2, 0.6), 0.02, 0.005, GOLD, 3, 2); }
  }
  alarm.intensity = seated ? (doomed() ? 1.6 * (0.5 + 0.5 * Math.sin(clock * 14)) : me.armour < LOW ? 0.5 * (0.5 + 0.5 * Math.sin(clock * 6)) : 0) : 0;

  // Those on foot, the skills, the glass, and the wrench
  const alone = mode === 'out' || mode === 'fly' || (calling && !call.in), raise = calling ? Math.min(1, call.t / 0.12) : 0;
  foes.update(dt, outer() ? chase : eye, mode === 'in' || mode === 'out' || calling ? A.copy(me.p).add(B.set(0, mode === 'in' ? 1.6 : 0.45, 0)).clone() : null, shotAt);
  skills.update(dt, seated);
  world.probe(me.p.x, me.p.y + 1.4, me.p.z, here);
  glass.pane.visible = seated || (calling && near2 > 0.8);
  driver.update((seated && outer()) || (calling && call.in), here, me.pitch, aim.yaw - me.yaw, me.thud);
  glass.update(dt, me.yaw + me.pitch, clamp(0.45 + 0.6 * here.side.g + 0.15 * here.sun, 0.35, 1.05));
  if (mode === 'out' && held.gun) { if (!swung) snd.rush(500, 2400, 0.2, 0.35); pilot.strike(); swung = WRENCH.every; }
  swung = Math.max(0, swung - dt);
  noises(dt, seated, firing, turning, speed);
  if (pilot.update(dt, here, mode === 'out' ? speed : 0, me.sway, mode === 'out' && speed > 3 && on('KeyW', 'KeyS') > 0, raise)) smash();
  if (calling) pilot.root.visible = near2 < 0.75;
  walker.root.visible = alone;
  if (alone) {
    walker.root.position.copy(me.p).y += up2;
    walker.show(outer());
    walker.update(dt, here, { v: me.v, yaw: me.yaw, pitch: me.pitch, air: !ground || calling, t: calling ? 1 : pilot.t, blow: pilot.blow, raise });
  }
  walker.smoke.update(dt);

  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i], last = b.t;
    // A rocket gathers speed; a bullet is there almost at once
    b.t += dt * (b.rocket ? FLY * Math.min(1, 0.35 + b.t / 9) : 150);
    b.m.position.copy(b.from).addScaledVector(b.d, Math.min(b.t, b.n));
    if (b.rocket) {
      b.m.children[0].rotation.z -= dt * 5;
      const tail = b.m.position.clone().addScaledVector(b.d, -0.3);
      for (let k = 0; k < 3; k++) fire.add(tail.clone().addScaledVector(b.d, -rnd(0, 0.4)), b.d.clone().multiplyScalar(-rnd(2, 5)).add(A.set(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4))), rnd(0.08, 0.2), 0.3, 0.05, k ? GOLD : RED, 1.6);
      smoke.add(tail.clone(), v(rnd(-0.25, 0.25), rnd(0, 0.4), rnd(-0.25, 0.25)), rnd(0.8, 1.4), 0.2, 0.75, COL.setHex(0xe4e2de), 0.42, 1);
      blaze[0].position.copy(tail);
      blaze[0].color.copy(GOLD);
      blaze[0].intensity = Math.max(blaze[0].intensity, 9);
    }
    // Somebody walked into the way of a rocket
    const met = b.rocket ? foes.ray(A.copy(b.from).addScaledVector(b.d, last), b.d, Math.min(b.t, b.n) - last + 0.2) : null;
    if (met) { b.n = Math.min(b.n, last + met.t); b.t = b.n; b.hit = true; b.to.copy(b.from).addScaledVector(b.d, b.n); }
    if (b.t < b.n) continue;
    world.scene.remove(b.m);
    bolts.splice(i, 1);
    if (!b.hit) continue;
    const end = b.to.clone().addScaledVector(b.d, b.rocket ? -0.3 : -0.12);
    if (!b.rocket) { ping(end.clone(), b.hot); if (b.who) foes.hurt(b.who, BULLET, b.d.clone().setY(0).multiplyScalar(0.5)); continue; }
    blast(end.clone(), b.hot ? 7 : 5, true);
    snd.boom(end, 5);
    foes.blast(end.clone(), KIT.rocket.radius, KIT.rocket.dmg, 9);
    for (let k = 0; k < 9; k++) fire.add(end.clone().add(B.set(rnd(-0.7, 0.7), rnd(-0.5, 0.8), rnd(-0.7, 0.7))), v(rnd(-1, 1), rnd(0.4, 2), rnd(-1, 1)), rnd(0.25, 0.55), 1, rnd(1.6, 2.6), k % 3 ? GOLD : RED, 1.5, 1);
    me.shake = Math.max(me.shake, clamp(1.2 - b.n / 28, 0, 1));
  }
  for (const w of wreck) {
    w.v.y -= 16 * dt;
    w.m.position.addScaledVector(w.v, dt);
    w.m.rotation.x += w.w.x * dt; w.m.rotation.z += w.w.z * dt;
    if (w.m.position.y < me.p.y + 0.25 && w.v.y < 0 && w.m.position.y > me.p.y - 1) { w.v.set(w.v.x * 0.4, -w.v.y * 0.25, w.v.z * 0.4); w.w.multiplyScalar(0.3); }
  }
  for (const m of [fire, smoke, near, haze]) m.update(dt);
}

/** Where the first foot goes on top of a thing: on the middle of something thin, near the edge of something thick. */
const onto = (w: NonNullable<typeof leap.way>) => { const d = w.edge + 0.32 + clamp((w.far - w.edge) / 2 - 0.32, 0.05, 0.3); return v(w.x + w.dx * d, w.top, w.z + w.dz * d); };

/** Puts the outside camera behind the robot, or wherever it was dragged to, never behind a wall. */
function follow() {
  // The cat is small, so the camera comes down to it
  // and backs away again while a robot comes down
  const large = mode === 'out' || mode === 'fly' ? 0 : mode === 'call' ? THREE.MathUtils.smoothstep(call.t / CALL.land, 0, 0.8) : 1, k = mix(0.4, 1, large), at = me.p.clone().add(v(0, mix(0.75, 1.75, large), 0)), a = me.yaw + round.yaw, up = clamp(round.up - me.pitch * 0.6, -0.12, 1.3), d = v(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up));
  // Behind the robot the view goes past its right shoulder, so that the aim is free
  const over = Math.max(0, Math.cos(round.yaw)) ** 4 * Math.min(1, round.far / 5) * mix(0.18, 1, large), right = v(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(2.6 * over);
  const way = d.multiplyScalar(round.far * k).add(right), long = way.length();
  way.normalize();
  const free = clamp((rayShot([at.x, at.y, at.z], [way.x, way.y, way.z], long + 0.4) - 0.35) / long, 0.25, 1);
  chase.position.copy(at).addScaledVector(way, long * free);
  chase.lookAt(at.add(right.multiplyScalar(free)).add(v(0, 0.7 * over, 0)));
  chase.updateMatrixWorld();
}
/** Where the shots go, on the screen of the outside camera. */
function mark() {
  const s = $('aim').style;
  if (!outer()) { s.translate = ''; $('aim').removeAttribute('data-out'); return; }
  const d = eye.getWorldDirection(v()), o = eye.position, p = o.clone().addScaledVector(d, rayShot([o.x, o.y, o.z], [d.x, d.y, d.z], 120)).project(chase);
  s.translate = `${(p.x * innerWidth / 2).toFixed(1)}px ${(-p.y * innerHeight / 2).toFixed(1)}px`;
  if (p.z > 1 || Math.cos(round.yaw) < 0.4) $('aim').setAttribute('data-out', 'hide'); else $('aim').setAttribute('data-out', '');
}

let inked = 0;
function draw() {
  const show = outer(), cam = show ? chase : eye;
  if (show) follow();
  mark();
  // The small ring runs ahead to where the pilot looks; the robot's own aim follows it
  const px = innerHeight / 2 / half(cam.fov) * 120 / ($('aim').clientWidth || 1), gx = -Math.tan(aim.yaw - me.yaw) * px, gy = -Math.tan(aim.pitch - me.pitch) * px;
  $('goal').setAttribute('transform', `translate(${gx.toFixed(2)} ${gy.toFixed(2)})`);
  $('goal').style.opacity = String(clamp((Math.hypot(gx, gy) - 3) / 6, 0, 1));
  // The broken ring is where bullets may stray to; it closes as the feet are braced
  $('wide').setAttribute('r', (Math.tan(strays()) * px * (show ? 2 : 1)).toFixed(2));
  $('firm').style.opacity = String(leap.brace);
  if (clock - inked > 0.04 || clock < inked || still) { inked = clock; paint(); }
  sun.position.copy(SUN).applyQuaternion(Q.copy(eye.quaternion).invert()).multiplyScalar(3).add(sun.target.position);
  inside.environmentRotation.setFromQuaternion(Q);
  for (const [m, c] of [[fire, cam], [smoke, cam], [near, seat], [haze, seat]] as const) m.scale(r.domElement.height / (2 * half(c.fov)));
  harm.scale(r.domElement.height / (2 * half(cam.fov)));
  world.update(cam, blaze);
  view.draw(cam, !show);
}

// ---------------------------------------------------------------- hands on

const locked = () => document.pointerLockElement === canvas;
const grab = () => { round.yaw = 0; round.up = 0.26; Promise.resolve(canvas.requestPointerLock()).catch(() => {}); };
/** Outside, dragging walks the camera round the robot; a plain click takes the controls. */
let drag = -1;
canvas.addEventListener('mousemove', (e) => {
  if (drag < 0 || locked()) return;
  drag += Math.abs(e.movementX) + Math.abs(e.movementY);
  round.yaw -= e.movementX * 0.007;
  round.up = clamp(round.up + e.movementY * 0.005, -0.1, 1.3);
});
addEventListener('mouseup', () => { if (drag >= 0 && drag < 5 && !locked()) grab(); drag = -1; });
canvas.addEventListener('wheel', (e) => { if (outer()) round.far = clamp(round.far * Math.exp(e.deltaY * 0.001), 2.6, 11); }, { passive: true });
const flip = () => { outside = !outside; $('viewBy').textContent = outside ? 'Nhìn từ trong' : 'Nhìn từ ngoài'; };
$('viewBy').onclick = flip;
canvas.addEventListener('mousedown', (e) => { if (!locked()) { if (outer()) drag = 0; else grab(); return; } if (e.button === 0) held.gun = true; if (e.button === 2) held.zoom = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) held.gun = false; if (e.button === 2) held.zoom = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  if (!locked()) { drop(); keys.clear(); } });
function steer(x: number, y: number) {
  if (mode === 'in' || mode === 'fuse') {
    // Zoomed in, the picture under the mouse keeps its pace
    const k = HEAVY * half(eye.fov) / half(FOV);
    aim.yaw = clamp(aim.yaw - x * k, me.yaw - AHEAD, me.yaw + AHEAD);
    aim.pitch = clamp(clamp(aim.pitch - y * k, me.pitch - AHEAD_UP, me.pitch + AHEAD_UP), -1.1, 1.1);
    return;
  }
  me.yaw -= x * HAND;
  me.pitch = clamp(me.pitch - y * HAND, -1.1, 1.1);
}
addEventListener('mousemove', (e) => {
  if (!locked() || mode === 'fly') return;
  // Chrome now and then reports one huge jump
  if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
  steer(e.movementX, e.movementY);
});
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.repeat) return;
  keys.add(e.code);
  if ((e.code === 'Space' || e.code === 'ShiftLeft') && locked()) e.preventDefault();
  if (e.code === 'KeyV') flip();
  if (e.code === KIT.rocket.key && locked()) held.rocket = true;
  if (locked()) for (const s of SKILLS) if (e.code === KIT[s].key) cast(s);
  if (e.code === 'KeyF') eject();
  if (e.code === 'KeyR' && (mode === 'out' || mode === 'dead')) { if (mode === 'out' && !earned) { since = 0; snd.play('zap', { gain: 0.5, every: 0.3 }); } else if (mode === 'out') summon(); else again(); }
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === KIT.rocket.key) held.rocket = false; });
addEventListener('blur', () => { keys.clear(); drop(); });
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => void snd.unlock());
document.addEventListener('visibilitychange', () => snd.rest(document.hidden));
{
  const e = $<HTMLInputElement>('setSound'), show = () => { $('outSound').textContent = String(Math.round(snd.e.volume * 100)); };
  e.value = String(snd.e.volume * 100);
  e.oninput = () => { snd.e.setVolume(+e.value / 100); show(); };
  show();
}
$<HTMLInputElement>('setArmour').oninput = (e) => { if (mode === 'in') { me.armour = Math.max(1, +(e.target as HTMLInputElement).value); glass.set(me.armour); harm.set(me.armour); } };
$<HTMLInputElement>('setHeat').oninput = (e) => { mini.lock = 0; mini.calm = 1.5; mini.heat = +(e.target as HTMLInputElement).value; };
$<HTMLInputElement>('setTurn').oninput = (e) => { const n = +(e.target as HTMLInputElement).value; aim.top = n * Math.PI / 180; $('outTurn').textContent = String(n); };
$('onFoot').onclick = () => { onFoot(); if (!outside) flip(); };
$('hurt').onclick = () => { if (mode !== 'in') fresh(); hurt(Math.max(0, me.armour - 22)); };
$('blow').onclick = () => { if (mode !== 'in') fresh(); hurt(100); };
for (const b of document.querySelectorAll<HTMLButtonElement>('#own button')) b.addEventListener('click', () => b.blur());

// The sliders for the arms: seen at once, kept only with the button
const kept = { ...at }, rows = Object.entries(ARMS.range) as [keyof Seat, { name: string; min: number; max: number }][];
$('sliders').innerHTML = rows.map(([k, o]) => `<label class="wide"><span>${o.name}</span><output id="at_${k}"></output><input id="in_${k}" type="range" min="${o.min}" max="${o.max}" step="1"></label>`).join('');
function show(note = '') {
  for (const [k] of rows) { $<HTMLInputElement>(`in_${k}`).value = String(at[k]); $(`at_${k}`).textContent = String(at[k]); }
  const same = rows.every(([k]) => at[k] === kept[k]);
  $<HTMLButtonElement>('keep').disabled = same;
  $('note').textContent = note || (same ? 'Đã lưu' : 'Chưa lưu');
}
for (const [k] of rows) $(`in_${k}`).oninput = (e) => { at[k] = +(e.target as HTMLInputElement).value; show(); };
$('back').onclick = () => { Object.assign(at, ARMS.first); show(); };
$('keep').onclick = async () => {
  const next = { ...at };
  try {
    const x = await fetch('/dev/save-robot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
    if (!x.ok) { show(x.status === 404 ? 'Chưa lưu được: chạy lại npm run dev' : `Chưa lưu được: ${await x.text()}`); return; }
    Object.assign(kept, next);
    show();
  } catch { show('Chưa lưu được: mất kết nối'); }
};
show();

// Letting it fall from a height
$<HTMLInputElement>('setDrop').oninput = () => {
  const drop = +$<HTMLInputElement>('setDrop').value;
  $('outDrop').textContent = drop.toLocaleString('vi');
  $('dropNote').textContent = robotHurt(drop) ? `Người thường mất ${fallHurt(drop)}, robot mất ${robotHurt(drop)}` : `Dưới ${LEAP.hurts.toLocaleString('vi')} m không ai mất máu`;
};
function dropIt() {
  if (mode !== 'in') fresh();
  const far = +$<HTMLInputElement>('setDrop').value;
  if (overlaps(me.p.x, me.p.y + 0.01, me.p.z, far + TALL)) { leap.note = 'VƯỚNG TRẦN<small>Ra chỗ trống rồi thả</small>'; leap.told = 1.8; return; }
  leap.peak = me.p.y += far;
  me.v.set(0, 0, 0);
  leap.way = null;
  leap.ground = false;
}
$('dropIt').onclick = dropIt;
$('setDrop').dispatchEvent(new Event('input'));

// The shooting range: the same boards as for everybody else, who are chosen here too
const line = () => { if (mode !== 'in') fresh(); me.p.set(STAND.at[0], STAND.at[1], STAND.at[2]); me.v.set(0, 0, 0); me.yaw = STAND.yaw; me.pitch = 0; settle(); leap.way = null; leap.floor = leap.peak = me.p.y; };
const range = new Range(world, { stand: line, cone: strays, gun: () => ({ name: 'Minigun', dmg: BULLET, head: 1, pellets: 1, range: Infinity, rpm: 60 / GUN.every }) });

/* ---------- The panel of the test map ---------- */
const marks: ReturnType<typeof hitboxes>[] = [];
let walls: THREE.LineSegments | null = null, frames = 0, told = performance.now();
const ready = () => { for (const s of SKILLS) skills.wait[s] = 0; };
/** Another figure beside the last one, walking to and fro like the rest. */
const more = () => {
  if (foes.list.length > 10) return;
  const [agent] = FOES[foes.list.length % FOES.length], n = foes.list.length + 1, a = me.yaw + (n % 2 ? 0.3 : -0.3), at = me.p.clone().add(v(-Math.sin(a) * 6, 0, -Math.cos(a) * 6));
  if (rayShot([me.p.x, me.p.y + 1, me.p.z], [-Math.sin(a), 0, -Math.cos(a)], 6.6) < 6.5) at.copy(me.p);
  foes.add({ agent, at: [at.x, me.p.y, at.z], way: [Math.cos(me.yaw), -Math.sin(me.yaw)] });
  foes.list.at(-1)!.yaw = a + Math.PI;
};
const panel: Panel = new Panel({
  who: 'robot', gun: 'Minigun, cờ lê',
  pick: (id) => { if (id !== 'robot') { leaveSpot({ p: me.p.toArray(), yaw: me.yaw, pitch: me.pitch }); location.href = testMap(id); } },
  set: (on) => {
    foes.frozen = !!on.freeze;
    foes.angry = !on.freeze;
    walker.outline(!!on.hit);
    walls?.geometry.dispose();
    walls?.removeFromParent();
    walls = on.solid ? boxLines((BOXES as { min: number[]; max: number[] }[]).map((b) => ({ min: b.min, max: b.max, color: 0x7dffb0 }))) : null;
    if (walls) world.scene.add(walls);
  },
  act: (what) => ({
    front: () => foes.fetch(me.p, me.yaw, 7, false), backs: () => foes.fetch(me.p, me.yaw, 3, true), seized: () => {},
    heal: () => { if (mode === 'out') me.hp = HP; else if (mode === 'in') { me.armour = 100; glass.set(100); harm.set(100); } else if (mode === 'dead') again(); },
    ult: ready, kill: () => { for (const d of foes.up) foes.hurt(d, 9999); }, more, less: () => foes.drop(),
  })[what](),
  without: { endless: 'Chơi một mình với Meowchanic thì trận vốn không kết thúc', seized: 'Meowchanic chưa có động tác bị kết liễu' },
}, true);
panel.el.lastElementChild!.before($('own'));
/** What the switches do from moment to moment. */
function switches() {
  const { on } = panel;
  if (on.ammo) { load = 0; mini.heat = mini.lock = 0; }
  if (on.cd) { ready(); earned = true; }
  while (marks.length > (on.hit ? foes.list.length : 0)) marks.pop()!.group.removeFromParent();
  if (on.hit) foes.list.forEach((d, i) => {
    if (!marks[i]) world.scene.add((marks[i] = hitboxes()).group);
    const { group, pose } = marks[i], z = foes.zones(d);
    group.visible = d.hp > 0;
    group.position.copy(d.p);
    group.rotation.y = z.yaw;
    pose(d.agent, z);
  });
  frames++;
  const now = performance.now();
  if (now - told < 400) return;
  const i = r.info, f = (n: number) => n.toFixed(2), deg = (n: number) => Math.round((n * 180) / Math.PI);
  panel.say(`${Math.round((frames * 1000) / (now - told))} fps, chạy trên máy này\nĐồ hoạ ${quality.level}, ${Math.round(quality.scale * 100)}%\nLệnh vẽ ${i.render.calls}\nTam giác ${i.render.triangles.toLocaleString('vi')}\nTexture ${i.memory.textures}, geo ${i.memory.geometries}\nVị trí ${f(me.p.x)} ${f(me.p.y)} ${f(me.p.z)}\nHướng ${deg(me.yaw)}°, ngẩng ${deg(me.pitch)}°\nMap yard, bot ${foes.list.length}`);
  told = now;
  frames = 0;
  range.update();
}
panel.apply();

let still = false, last = performance.now();
start();
{
  // On from where the last one stood, if the robot has room there
  const spot = takeSpot(), at = spot && dropSpot({ x: spot.p[0], y: spot.p[1], z: spot.p[2] }, spot.yaw, TALL, 0);
  if (at) { me.p.set(at.x, at.y, at.z); me.yaw = spot!.yaw; me.pitch = spot!.pitch; settle(); leap.floor = leap.peak = at.y; } else if (q.has('range')) line();
  if (q.has('dark')) range.dark(true);
}
r.setAnimationLoop((t) => {
  const dt = clamp((t - last) / 1000, 0.001, 0.05);
  last = t;
  if (still) return;
  step(dt);
  switches();
  draw();
});
/** One moment, for pictures and checks: sets things, runs the given seconds, draws. */
const pose = (o: Partial<Record<'yaw' | 'pitch' | 'armour' | 'heat', number>> & { at?: number[]; fire?: string; zoom?: boolean; walk?: number; keys?: string[]; turn?: number; hit?: boolean; press?: 'blow' | 'eject' | 'fresh' | 'foot' | 'call'; skill?: Skill; angry?: boolean; out?: boolean; round?: [number, number, number] } = {}, secs = 1) => {
  still = true;
  if (o.out !== undefined && o.out !== outside) flip();
  if (o.round) [round.yaw, round.up, round.far] = o.round;
  if (o.press === 'fresh') fresh();
  if (o.press === 'blow') hurt(100);
  if (o.press === 'eject') eject();
  if (o.press === 'foot') onFoot();
  if (o.press === 'call') summon();
  if (o.at) me.p.set(o.at[0], o.at[1], o.at[2]);
  for (const k of ['yaw', 'pitch', 'armour'] as const) if (o[k] !== undefined) me[k] = o[k]!;
  if (o.armour !== undefined) { glass.set(me.armour); harm.set(me.armour); }
  if (o.angry !== undefined) { foes.angry = o.angry; foes.frozen = !o.angry; }
  if (o.heat !== undefined) { mini.heat = o.heat; mini.lock = 0; }
  if (o.yaw !== undefined || o.pitch !== undefined) settle();
  held.rocket = !!o.fire?.includes('l'); held.gun = !!o.hit || !!o.fire?.includes('r'); held.zoom = !!o.zoom;
  if (o.yaw !== undefined || o.pitch !== undefined) step(1 / 60);
  if (o.skill) cast(o.skill);
  keys.clear();
  for (const k of o.keys ?? (o.walk ? ['KeyW'] : [])) keys.add(k);
  for (let s = 0; s < secs; s += 1 / 60) { switches(); if (o.turn) steer(o.turn / 60 / HEAVY, 0); step(1 / 60); }
  drop();
  draw();
  return { mode, at: me.p.toArray(), hp: me.hp, earned, heat: mini.heat, armour: me.armour };
};
Object.assign(window, { panel, leap, worn, walker, call, summon, onFoot, hands, paint, squeeze, stuck, moveBody, dropIt, pose, foes, skills, glass, harm, snd, pilot, me, mini, held, step, eye, shell, aim, steer, play: () => { still = false; }, r, ready: true });
