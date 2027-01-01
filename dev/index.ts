// Character viewer and the way in to the other dev pages. Runs on the dev server only: /dev/
import * as THREE from 'three';
import { MAPS } from '../shared/maps.js';
import { kitOf, loadAgents } from '../src/characters/kit';
import { tryArms, whenSleeves } from '../src/characters/sleeves';
import type { Rig } from '../src/characters/rig';
import { partDamage } from '../shared/config.js';
import { AGENTS, F, FOE, OWN, WEAPONS } from '../src/core/defs';
import { loadGuns, makeGun } from '../src/weapons/guns';
import { TRIALS } from './trialguns.js';
import { testMap } from './panel';
import { CAST, loadTrials, trialName } from './trials';
import { Soldier, stands, type Stances } from '../src/characters/soldier';
import { bodyOf, motionOf, rayPlayer } from '../shared/hit.js';
import { ZONES, zoner, type Zone } from './hits';
import { dragger } from './drag';
import { STEPS, moments } from '../shared/execute.js';
import { Duel } from './duel';
import { finisher } from './finish';
import { loadGuest, type Guest } from './guests';
import { Hurdle } from './hurdle';
import { COLOR, hitboxes } from './shapes';
import { CASTS, ViewModel, type Cast } from '../src/weapons/viewmodel';
import { PLAYER } from '../src/core/defs';
import { OwnBody } from '../src/characters/ownbody';
import { highness } from '../src/characters/vault';
import { FOV, SEATS, WATCHING, seat, type Seat } from '../src/match/shoulder';
import { seatName, seater } from './camera';
import { Look } from './look';
import { picker } from './picker';
import { Player, type Clip } from './player';
import { MEOWCHANIC, roleName } from './meowchanic.js';
import { GUESTS, ROSTER, guestOf, isGuest } from './roster';
import { tuner } from './tune';
import { viewer } from './viewer';
import { STILL, faults, test, type Motion } from './twist';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search), view = $('view'), info = $('info');
/** What the viewer needs to see of a soldier's insides. */
interface Inside { rig: Rig | null; near: THREE.SkinnedMesh; far: THREE.SkinnedMesh; body: THREE.Group }
const inside = (s: Soldier) => s as unknown as Inside;

const { r, scene, cam, orbit, grid } = viewer(view);

const boxes = hitboxes(), bones = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7dffb0, depthTest: false, transparent: true, toneMapped: false }));
const PAIRS = [['hips', 'torso'], ['torso', 'head'], ...['0', '1'].flatMap((i) => [['torso', 'upper' + i], ['upper' + i, 'fore' + i], ['fore' + i, 'hand' + i], ['hips', 'thigh' + i], ['thigh' + i, 'shin' + i], ['shin' + i, 'foot' + i]])];
bones.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PAIRS.length * 6), 3));
bones.frustumCulled = false;
bones.renderOrder = 11;
/** Where the last test shot met the figure. */
const mark = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, toneMapped: false }));
mark.renderOrder = 12;
mark.visible = false;
scene.add(boxes.group, bones, mark);

/* ---------- Controls ---------- */

type Stance = keyof Stances;
/** Every stance and movement has numbers of its own. k and side: speed forwards and sideways, as a share of the agent's own. view: what the player sees of their own gun. */
const MOVES: Record<Stance, Motion & { name: string; still?: boolean; body?: Stance[]; swap?: boolean }> = {
  rest: { name: 'Thả lỏng', still: true, relaxed: 1 },
  restShoulder: { name: 'Vác lên vai', still: true, relaxed: 1, rest: 'restShoulder' }, restBack: { name: 'Đeo sau lưng', still: true, relaxed: 1, rest: 'restBack' }, restGround: { name: 'Chống xuống đất', still: true, relaxed: 1, rest: 'restGround' },
  idle: { name: 'Đứng thủ', still: true }, ads: { name: 'Ngắm', still: true, flags: F.ADS },
  crouch: { name: 'Ngồi', still: true, flags: F.CROUCH }, crouchAds: { name: 'Ngồi ngắm', still: true, flags: F.CROUCH | F.ADS },
  run: { name: 'Tiến', k: 1 }, back: { name: 'Lùi', k: -1 }, side: { name: 'Đi ngang', side: 1 }, sprint: { name: 'Chạy nhanh', k: 1.38, flags: F.SPRINT },
  aimWalk: { name: 'Đi ngắm', k: 0.6, flags: F.ADS }, sneak: { name: 'Ngồi đi', k: 0.5, flags: F.CROUCH }, sneakAds: { name: 'Ngồi đi ngắm', k: 0.5, flags: F.CROUCH | F.ADS },
  air: { name: 'Nhảy', flags: F.AIR }, slide: { name: 'Trượt', k: 1.6, flags: F.SLIDE },
  vaultLow: { name: 'Vượt vật thấp', over: [0.5, 0.75] }, vaultHigh: { name: 'Vượt vật cao', over: [1.1, 1.45] },
  change: { name: 'Đổi súng', swap: true },
  fpIdle: { name: 'Cầm súng', view: { speed: 5 } }, fpAds: { name: 'Đưa lên ngắm', view: { ads: 1, speed: 3 } },
  fpSprint: { name: 'Cầm súng chạy nhanh', view: { sprint: 1, speed: 7 } }, fpSlide: { name: 'Cầm súng trượt', view: { slide: 1, speed: 9 } },
  fpVaultLow: { name: 'Vượt vật thấp', view: {}, over: [0.5, 0.75] }, fpVaultHigh: { name: 'Vượt vật cao', view: {}, over: [1.1, 1.45] },
  // Looking down at oneself. body: what the legs can be doing.
  fpBody: { name: 'Nhìn xuống bụng, chân', view: { speed: 5 }, body: ['idle', 'run', 'back', 'side', 'sprint', 'aimWalk', 'crouch', 'sneak', 'air'] }, fpBodySlide: { name: 'Bụng, chân khi trượt', view: { slide: 1, speed: 9 }, body: ['slide'] },
  // The left hand throwing a skill; called after the skill of the agent on show.
  fpQ: { name: 'Q', view: {}, cast: 'fpQ' }, fpE: { name: 'E', view: {}, cast: 'fpE' }, fpC: { name: 'C', view: {}, cast: 'fpC' }, fpX: { name: 'X', view: {}, cast: 'fpX' }, fpG: { name: 'G: Lựu đạn', view: {}, cast: 'fpG' },
};
/** What a stance or movement is called for an agent. */
const title = (id: Stance, who: string) => { const s = AGENTS[who].skills[CASTS.indexOf(id as Cast)]; return s ? `${MOVES[id].name}: ${s.name}` : MOVES[id].name; };
const pitch = $<HTMLInputElement>('pitch');
let agent = q.get('agent') ?? 'loi', move = (q.get('move') ?? 'rest') as Stance, soldier: Soldier | null = null, turn = 0;
/** Somebody who is no soldier (dev/guests.ts), in place of the figure. */
let guest: Guest | null = null;
const first = isGuest(agent) ? agent : '';
if (!Object.hasOwn(AGENTS, agent)) agent = 'loi';
if (!Object.hasOwn(MOVES, move)) move = 'rest';
const on: Record<string, boolean> = { grid: true };
const press = (box: HTMLElement, id: string) => { for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === id)); };
function button(box: HTMLElement, id: string, name: string, f: () => void) {
  const b = document.createElement('button');
  Object.assign(b, { textContent: name, onclick: f });
  b.dataset.id = id;
  box.append(b);
}
function check(box: HTMLElement, id: string, name: string) {
  const l = document.createElement('label'), i = document.createElement('input');
  Object.assign(i, { type: 'checkbox', checked: !!on[id], onchange: () => { on[id] = i.checked; dress(); } });
  l.dataset.id = id;
  l.append(i, name);
  box.append(l);
}
const people = picker($('agents'), ROSTER, (id) => choose(id));
for (const [id, m] of Object.entries(MOVES)) button($(m.cast ? 'casts' : m.view ? 'views' : m.still ? 'stances' : 'moves'), id, m.name, () => act(id as Stance));
/** Shoots the figure on show. The first-person views have no figure, so they go back to standing first. */
/** One figure finishes off another. Seen from outside, standing. */
function execute() {
  if (!soldier) return;
  duel.ready(soldier);
  player.start('execute');
}
function shoot() {
  if (MOVES[move].view) act('idle');
  // Whoever is down already gets up first.
  soldier?.revive();
  player.start('die');
}
/* Five tabs: poses to change, what the player sees, finishing someone off, where bullets hit, and what can only be played. */
type Kind = 'edit' | 'eyes' | 'finish' | 'view' | 'hit';
let kind: Kind = (['eyes', 'finish', 'view', 'hit'] as const).find((k) => k === q.get('tab')) ?? (MOVES[move].view || q.has('cam') ? 'eyes' : 'edit');
/** What someone can be doing while they reload, shoot or are shot: seen from outside, and through their own eyes. */
const DURING: Record<'out' | 'eyes', [Stance, string][]> = {
  out: [['idle', 'đứng thủ'], ['ads', 'ngắm'], ['crouch', 'ngồi'], ['crouchAds', 'ngồi ngắm'], ['run', 'tiến'], ['back', 'lùi'], ['side', 'đi ngang'], ['sprint', 'chạy nhanh'], ['aimWalk', 'đi ngắm'], ['sneak', 'ngồi đi'], ['sneakAds', 'ngồi đi ngắm'], ['air', 'nhảy'], ['slide', 'trượt']],
  eyes: [['fpIdle', 'cầm súng'], ['fpAds', 'đưa lên ngắm'], ['fpSprint', 'chạy nhanh'], ['fpSlide', 'trượt'], ['fpBody', 'nhìn xuống bụng, chân'], ['fpBodySlide', 'trượt, thấy chân']],
};
const side = () => (MOVES[move].view ? 'eyes' : 'out');
/** Plays again whatever is on, in another stance. */
function during(id: Stance) {
  const { clip } = player;
  act(id);
  if (clip === 'die') { if (!MOVES[id].view) shoot(); } else if (clip !== 'loop') player.start(clip);
}
for (const [id, name] of [['out', 'Bên ngoài'], ['eyes', 'Góc nhìn thứ nhất']] as const) button($('from'), id, name, () => { if (side() !== id) during(DURING[id][0][0]); });
$('while').onchange = () => during($<HTMLSelectElement>('while').value as Stance);
for (const [id, name] of [['edit', 'Chỉnh dáng'], ['eyes', 'Góc nhìn'], ['finish', 'Kết liễu'], ['hit', 'Vùng trúng đạn'], ['view', 'Chỉ xem']] as [Kind, string][]) {
  button($('kinds'), id, name, () => { if (kind !== id) show(id); });
  $('kinds').lastElementChild!.setAttribute('role', 'tab');
}
function show(id: Kind) {
  kind = id;
  for (const b of $('kinds').querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.id === id));
  $('toEdit').hidden = id !== 'edit';
  $('toEyes').hidden = id !== 'eyes';
  $('toFinish').hidden = id !== 'finish';
  $('toView').hidden = id !== 'view';
  $('toHit').hidden = id !== 'hit';
  document.body.classList.toggle('viewing', id === 'view');
  document.body.classList.toggle('hitting', id === 'hit');
  document.body.classList.toggle('finishing', id === 'finish');
  // Sliders are of use only on someone who stands up and holds the pose.
  if (player.clip !== 'loop') player.start('loop');
  act(move);
}
/** Whether the figure holds its sidearm, with the long gun at the hip. Stays when moving on to another agent, and through the reload after saving. */
let small = q.has('small');
function holding(on: boolean) {
  small = on;
  gun.value = AGENTS[agent].weapons[on ? 1 : 0];
  gun.onchange!(new Event('change'));
}
/** Keeps the address up to date, so a reload comes back to the same view. */
const note = () => history.replaceState(null, '', `?agent=${agent}&move=${move}${third ? `&cam=${third}` : ''}${kind === 'edit' || kind === 'eyes' ? '' : `&tab=${kind}`}${small ? '&small=1' : ''}${MOVES[move].over ? `&h=${hurdle.tall}&d=${hurdle.deep}` : ''}`);
/** What there is to go over. The sets for low and high things belong together, outside as well as through the eyes. */
const hurdle = new Hurdle(), LOWS: Stance[] = ['vaultLow', 'fpVaultLow'], HIGHS: Stance[] = ['vaultHigh', 'fpVaultHigh'];
scene.add(hurdle.group);
for (const [n, id] of [['tall', 'h'], ['deep', 'd']] as const) {
  const i = $<HTMLInputElement>(n), v = q.has(id) ? Number(q.get(id)) : NaN;
  if (v >= +i.min && v <= +i.max) hurdle[n] = v;
  i.oninput = () => {
    hurdle[n] = +i.value;
    // The sliders on the right are the ones that count most for this height.
    const to = (highness(hurdle.tall) < 0.5 ? LOWS : HIGHS)[MOVES[move].view ? 1 : 0];
    if (to !== move) act(to); else { measure(); note(); }
  };
}
function measure() {
  hurdle.set(agent);
  for (const n of ['tall', 'deep'] as const) { const i = $<HTMLInputElement>(n); i.value = String(hurdle[n]); i.nextElementSibling!.textContent = `${hurdle[n].toFixed(2).replace('.', ',')} m`; }
  $('overNote').textContent = hurdle.note;
  $('overNote').classList.toggle('no', !hurdle.way);
  stale = true;
}
const tune = tuner(Object.fromEntries(Object.entries(CAST).map(([id, a]) => [id, a.name])), Object.keys(MOVES) as Stance[], title);
/** The hit zones a stance or movement uses. */
const zoneOf = (id: Stance) => (id in ZONES ? id : motionOf(MOVES[id].flags ?? 0)) as Zone;
const zone = zoner(Object.fromEntries(Object.entries(CAST).map(([id, a]) => [id, a.name])));
for (const [id, name] of Object.entries(ZONES)) button($('zones'), id, name, () => act(id as Stance));
$<HTMLButtonElement>('fit').onclick = async () => {
  if (!confirm('Đo lại hitbox của mọi nhân vật từ dáng thật? Số kéo tay ở đây sẽ bị thay, trừ chỗ và cỡ của đầu khi đứng.')) return;
  const b = $<HTMLButtonElement>('fit'), name = b.textContent;
  b.disabled = true;
  b.textContent = 'Đang đo…';
  try { await tune.remeasure(); location.reload(); } catch (e) { console.error(e); b.textContent = 'Chưa đo được'; }
  setTimeout(() => { b.textContent = name; b.disabled = false; }, 1500);
};
const grips = dragger(view, r.domElement, cam, zone, () => kind === 'hit' && !guest);
scene.add(grips.group);
const NAMES: Record<string, string> = { head: 'Đầu', neck: 'Cổ', chest: 'Ngực', belly: 'Bụng', upper: 'Cánh tay', fore: 'Cẳng tay', thigh: 'Đùi', shin: 'Cẳng chân', foot: 'Bàn chân' };
for (const [id, name] of Object.entries(NAMES)) {
  const s = document.createElement('span');
  s.textContent = name;
  s.style.setProperty('--c', `#${COLOR[id].toString(16).padStart(6, '0')}`);
  $('legend').append(s);
}
/* ---------- Over the shoulder ---------- */

/** The place of the camera being tuned, if any. The figure stands as it does in the game then. */
let third: Seat | null = null, wide = FOV;
const SHOWS: Record<Seat, Stance> = { hip: 'idle', aim: 'ads', watch: 'idle' }, behind = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60), place = { ...SEATS.hip }, tuneSeat = seater();
/** Things of a known size, to see what the figure hides: a crate, a doorway and a wall. */
const props = new THREE.Group();
for (const [w, h, d, x, z] of [[1.3, 1.3, 1.3, 2.4, -5], [0.4, 2.4, 0.4, -2, -6.5], [0.4, 2.4, 0.4, -3.6, -6.5], [6, 3, 0.3, 3.5, -7.8]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.9 }));
  m.position.set(x, h / 2, z);
  m.castShadow = m.receiveShadow = true;
  props.add(m);
}
props.visible = false;
scene.add(props);
/** Looks over the shoulder of the figure. */
const over = (id: Seat) => act(SHOWS[id], id);
for (const id of Object.keys(SHOWS) as Seat[]) button($('thirds'), id, seatName(id), () => over(id));
r.domElement.addEventListener('pointermove', (e) => {
  if (!third || !e.buttons) return;
  turn -= e.movementX * 0.004;
  pitch.value = String(+pitch.value - e.movementY * 0.004);
  stale = true;
});
// Held down, the right button aims, as in the game.
r.domElement.addEventListener('pointerdown', (e) => { if (!third) return; r.domElement.setPointerCapture(e.pointerId); if (e.button === 2 && third === 'hip') over('aim'); });
r.domElement.addEventListener('pointerup', (e) => { if (e.button === 2 && third === 'aim') over('hip'); });
r.domElement.addEventListener('contextmenu', (e) => { if (third) e.preventDefault(); });
/** Whether the gun is at the left shoulder. Hit zones are always tuned on the right one. */
let left = false;
const lefty = () => left && kind !== 'hit';
function change() {
  left = !left;
  $('swap').setAttribute('aria-pressed', String(left));
  // The change itself is the thing to see.
  if (!player.running) player.start(player.clip, player.at);
}
$('swap').onclick = change;
addEventListener('keydown', (e) => { if (e.code === 'CapsLock' && !e.repeat && kind !== 'hit') change(); });
/** Draws what the camera of the game sees with nothing in its way. */
function shoulder(id: Seat, dt: number) {
  const { sight, scope } = WEAPONS[gun.value], k = 1 - Math.exp(-9 * dt), up = +pitch.value * (id === 'watch' ? 0.7 : 1);
  for (const n of ['back', 'side', 'up'] as const) place[n] += (SEATS[id][n] * (n === 'side' && lefty() ? -1 : 1) - place[n]) * k;
  wide += ((id === 'watch' ? WATCHING : id === 'aim' && sight ? sight : FOV) - wide) * k;
  behind.fov = wide;
  behind.aspect = view.clientWidth / view.clientHeight;
  behind.updateProjectionMatrix();
  seat(place, behind.position.set(0, id === 'watch' ? 1.7 : PLAYER.eye, 0), turn, up);
  behind.rotation.set(up, turn, 0, 'YXZ');
  $('seatNote').textContent = id === 'hip' ? 'Giữ chuột phải trên hình để ngắm, thả ra để thôi, như trong game.' : id === 'aim' && scope ? 'Súng này có ống ngắm: trong game góc này chỉ thoáng qua lúc nâng, hạ súng. Chọn súng khác để xem đúng.' : '';
  // The dots to drag hit zones by are sized for the other camera.
  const dots = grips.group.visible;
  grips.group.visible = false;
  r.render(scene, behind);
  grips.group.visible = dots;
}

const look = new Look(view, $('frame'), $('zoom'), $('whole')), eyes = new ViewModel(scene.environment), player = new Player(eyes), duel = new Duel(scene);
const finish = finisher(Object.fromEntries(Object.entries(CAST).map(([id, a]) => [id, a.name])), {
  // Shows the moment the part being changed is over.
  moved: (step) => {
    const times = finish.times();
    let t = 0;
    if (step === 'linger') t = moments(times).view; else for (const s of STEPS) { t += times[s.id as keyof typeof times]; if (s.id === step) break; }
    player.start('execute', Math.max(0, t - 0.001) / duel.length(times), false);
  },
  play: execute,
});
/** The player's own body and eyes, for looking down. */
const own = new OwnBody(), head = new THREE.PerspectiveCamera(74, 1, 0.05, 60);
let doing: Stance = 'run';
own.root.visible = false;
scene.add(own.root);
$('doing').onchange = () => { doing = $<HTMLSelectElement>('doing').value as Stance; stale = true; };
/** Something changed while time may stand still, so blends have to run out at once. */
let stale = false;
// Letting go of the gun, for one, is a blend.
// Time stops where the part of the change being tuned shows.
$('tune').addEventListener('input', (e) => {
  const name = (e.target as HTMLElement).getAttribute('aria-label') ?? '';
  // The long gun has to hang there to see it move.
  if (name.startsWith('Súng chính ở hông') && !small) holding(true);
  if (!MOVES[move].swap || name.startsWith('Thời gian')) return;
  player.start('change', player.moment(agent, name.startsWith('Súng treo') ? 'hung' : name.startsWith('Tay kia') ? 'aside' : 'draw'), false);
});
for (const e of ['input', 'change', 'click']) $('edit').addEventListener(e, () => { stale = true; });
/** Shows a stance or a movement and points the sliders at it. from: seen by this camera behind the shoulder. */
function act(id: Stance, from: Seat | null = null) {
  if (!from !== !third) { turn = 0; pitch.value = '0'; if (from) Object.assign(place, SEATS[from]); }
  third = from;
  props.visible = !!third;
  document.body.classList.toggle('third', !!third);
  press($('thirds'), third ?? '');
  if (third) tuneSeat(third);
  // Skills and the ways to stand in a menu are for the other tab.
  if (kind === 'view' && !DURING[MOVES[id].view ? 'eyes' : 'out'].some(([m]) => m === id)) id = MOVES[id].view ? 'fpIdle' : 'idle';
  // Between the tabs the same thing stays on show.
  for (const pair of [LOWS, HIGHS]) if (!from && pair.includes(id) && (kind === 'edit' || kind === 'eyes')) id = pair[kind === 'eyes' ? 1 : 0];
  if (kind === 'edit' && MOVES[id].view) id = 'idle';
  if (kind === 'eyes' && !MOVES[id].view && !from) id = 'fpIdle';
  if (kind === 'finish') id = 'idle';
  if (kind === 'hit' && !DURING.out.some(([m]) => m === id)) id = 'idle';
  move = id;
  press($('zones'), zoneOf(id));
  $('struck').textContent = '';
  mark.visible = false;
  zone.show(agent, zoneOf(id));
  press($('moves'), id);
  press($('from'), side());
  $('while').replaceChildren(...DURING[side()].map(([m, name]) => new Option(name, m, false, m === id)));
  press($('stances'), third ? '' : id);
  press($('views'), id);
  press($('casts'), id);
  const { cast, body, over: jumps } = MOVES[id];
  document.body.classList.toggle('vaulting', !!jumps);
  if (jumps) {
    turn = 0;
    // A height these numbers have the most to say about.
    if (highness(hurdle.tall) < 0.5 !== LOWS.includes(id)) hurdle.tall = LOWS.includes(id) ? 0.6 : 1.1;
    measure();
  } else if (soldier && hurdle.group.visible) hurdle.leave({ soldier, own });
  hurdle.group.visible = !!jumps;
  if (jumps && !look.down) look.nod = look.home = 0; else if (!jumps) look.home = -1;
  look.down = !!body || !!jumps;
  // Sliding, the player looks ahead.
  if (body) look.nod = body.length > 1 ? -1 : -0.25;
  $('stepping').hidden = !body || body.length < 2;
  if (body && !body.includes(doing)) doing = body.length > 1 ? 'run' : body[0];
  if (body) $('doing').replaceChildren(...body.map((m) => new Option(MOVES[m].name, m, false, m === doing)));
  $('hint').textContent = body || jumps ? 'Kéo lên, xuống để ngẩng, cúi; cuộn để phóng to; chuột phải để dời' : 'Kéo để xoay, cuộn để phóng to, chuột phải để dời';
  if (cast) {
    player.cast = cast;
    // A throw is over in a moment, so it opens with the hand furthest out.
    player.start('throw', 0.5, false);
  } else if (MOVES[id].swap) player.start('change');
  else player.start('loop', player.clip === 'loop' ? player.at : 0, player.clip === 'throw' || player.running);
  stale = true;
  document.body.classList.toggle('fp', !!MOVES[id].view);
  orbit.enabled = !MOVES[id].view && !third;
  $('tip').textContent = third ? 'Kéo để xoay' : 'Kéo để xoay, cuộn để phóng to, chuột phải để dời';
  // A fall takes the cloak off.
  dress();
  tune(agent, id);
  finish.show(agent);
  if (kind === 'finish') execute();
  note();
}
eyes.scene.background = scene.background;
/** Puts the chosen gun in the first-person hands, also one the agent does not carry. */
function arm() {
  const { guns } = eyes as unknown as { guns: Record<string, ReturnType<typeof makeGun>> };
  guns[gun.value] ??= makeGun(gun.value);
  eyes.setWeapon(gun.value);
  stale = true;
}
show(kind);
const gun = $<HTMLSelectElement>('gun');
for (const [id, a] of Object.entries(AGENTS)) $<HTMLSelectElement>('victim').add(new Option(a.name, id));
for (const [id, w] of Object.entries(WEAPONS)) gun.add(new Option(`${w.name} (${w.kind})`, id));
for (const id of Object.keys(TRIALS)) gun.add(new Option(trialName(id), id));
gun.onchange = () => { small = !!WEAPONS[gun.value].sidearm; $('small').setAttribute('aria-pressed', String(small)); soldier?.setWeapon(gun.value, true); arm(); dress(); note(); };
$('small').onclick = () => holding(!small);
for (const [id, name] of [['reload', 'Nạp đạn'], ['fire', 'Bắn'], ['throw', 'Tung skill'], ['change', 'Đổi súng']] as [Clip, string][]) button($('acts'), id, name, () => player.start(id));
button($('acts'), 'die', 'Trúng đạn, lăn ra chết', shoot);
$('shot').onchange = () => { const [x, z] = $<HTMLSelectElement>('shot').value.split(' ').map(Number); player.push = { x, z }; shoot(); };
$('victim').onchange = async () => { await duel.wear($<HTMLSelectElement>('victim').value); if (kind === 'finish') execute(); };
$('again').onclick = execute;
button($('acts'), 'up', 'Về dáng ban đầu', () => { player.start('loop'); dress(); });
$('run').onclick = () => { if (player.at >= 1) player.at = 0; player.running = !player.running; };
$('time').oninput = () => { player.at = +$<HTMLInputElement>('time').value; player.running = false; };
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).closest('button, select, summary, a, input[type=checkbox]')) return;
  e.preventDefault();
  $('run').click();
});
$('acts').querySelector('[data-id=throw]')!.classList.add('in');
$('acts').querySelector('[data-id=change]')!.classList.add('out');
for (const [id, name] of [['hit', 'Vùng trúng đạn'], ['bones', 'Khung xương'], ['wire', 'Khung lưới'], ['far', 'Model nhìn từ xa'], ['grid', 'Lưới sàn'], ['spin', 'Tự xoay']]) check($('shows'), id, name);
for (const [id, name] of [['own', 'Viền đồng đội'], ['foe', 'Viền địch'], ['cloak', 'Tàng hình'], ['power', 'Cường hoá'], ['armor', 'Giáp'], ['slow', 'Bị làm chậm']]) check($('looks'), id, name);
for (const m of Object.values(MAPS) as { id: string; name?: string }[]) {
  $<HTMLSelectElement>('pages').add(new Option(`Bản đồ ${m.name ?? m.id}`, `/dev/maps.html?id=${m.id}`));
}
$('pages').onchange = () => { const to = $<HTMLSelectElement>('pages'), url = to.value; to.value = ''; if (url) location.href = url; };

/* The ways an agent stands in the menu, lobby and podium. Each tick is saved at once. Fetched, not imported, so that saving does not reload the page. */
const ways: Record<string, string[] | undefined> = await fetch('/src/stands.json', { cache: 'no-store' }).then((r) => r.json());
function standing(text = '') {
  const who = agent, box = $('ways'), long = stands(AGENTS[who].weapons[0]);
  const all = (Object.keys(MOVES) as Stance[]).filter((m) => MOVES[m].relaxed), fits = all.filter((m) => m !== 'restGround' || long);
  const own = fits.filter((m) => ways[who]?.includes(m)), ticked = own.length ? own : fits;
  $('standOf').textContent = `Dáng ${AGENTS[who].name} dùng ở menu, phòng chờ:`;
  $('stood').textContent = text;
  box.replaceChildren(...all.map((m) => {
    const l = document.createElement('label'), i = document.createElement('input'), on = ticked.includes(m);
    // One has to stay.
    Object.assign(i, { type: 'checkbox', checked: on, disabled: !fits.includes(m) || (on && ticked.length === 1) });
    i.dataset.id = m;
    i.onchange = () => { if (i.checked) act(m); save(who, fits.filter((f) => (f === m ? i.checked : ticked.includes(f))), fits.length); };
    l.append(i, MOVES[m].name + (fits.includes(m) ? '' : ' (súng quá ngắn)'));
    return l;
  }));
}
async function save(who: string, list: string[], most: number) {
  const before = ways[who], next = list.length === most ? [] : list;
  const show = (text: string) => { if (agent === who) { const id = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('#ways input')?.dataset.id; standing(text); if (id) $('ways').querySelector<HTMLElement>(`[data-id=${id}]`)?.focus(); } };
  ways[who] = next;
  show('Đang lưu…');
  try {
    const r = await fetch('/dev/save-stand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent: who, stands: next }) });
    if (!r.ok) throw new Error(await r.text());
    show(`Đã lưu cho ${AGENTS[who].name}. Tải lại trang game để thấy.`);
  } catch (e) { ways[who] = before; show(`Chưa lưu được: ${e instanceof Error ? e.message : e}`); }
}

/** Applies every switch to the soldier on show. */
function dress() {
  grid.visible = !!on.grid;
  boxes.group.visible = !guest && (!!on.hit || kind === 'hit');
  stale = true;
  bones.visible = !guest && !!on.bones;
  guest?.zones?.(!!on.hit);
  const s = soldier;
  if (!s) return;
  s.lod(on.far ? 99 : 0);
  s.setTint(on.foe ? FOE : on.own ? OWN : 0);
  s.setCloak(on.cloak ? 2 : 0);
  s.root.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).wireframe = !!on.wire; });
  count();
}
const tris = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof THREE.Mesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return Math.round(n).toLocaleString('vi'); };
function count() {
  const k = kitOf(agent), a = AGENTS[agent], s = soldier;
  if (!k || !s || guest) return;
  const { near, far } = inside(s), size = (t: THREE.Texture) => { const i = t.image as { width: number; height: number }; return `${i.width}×${i.height}`; };
  info.textContent = `${a.name} (${agent})\nMáu ${a.hp}, tốc độ ${a.speed} m/s\nTam giác: gần ${tris(near)}, xa ${tris(far)}\nXương: ${k.bones.length}\nẢnh bề mặt: ${size(k.color)}`;
}
/* ---------- Test shots at the hit zones ---------- */

/** What the hit zones of the figure go by. While they are being changed only the numbers under the sliders count. */
function state(s: Soldier) {
  const { over } = MOVES[move], f = (MOVES[move].flags ?? 0) | (lefty() ? F.LEFT : 0) | (over ? hurdle.state.f : 0), up = +pitch.value;
  return { f, pitch: up, motion: kind === 'hit' ? zoneOf(move) : s.motion, steps: s.steps, over: over ? hurdle.state.over : s.crossing };
}
/** Fires from the camera through a point of the picture, by the rule the server uses, and tells whether the figure drawn there was hit as well. */
function strike(e: PointerEvent) {
  const s = soldier, b = r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  if (!s) return;
  ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
  const { near } = inside(s), { origin, direction } = ray.ray;
  s.root.updateMatrixWorld(true);
  // Kept from an earlier pose otherwise.
  near.computeBoundingSphere();
  const seen = ray.intersectObject(near, false)[0], hit = rayPlayer(origin.toArray(), direction.toArray(), { x: s.root.position.x, y: s.root.position.y, z: s.root.position.z, yaw: turn, ...state(s) }, agent), w = WEAPONS[gun.value];
  const at = hit ? origin.clone().addScaledVector(direction, hit.dist) : seen?.point;
  mark.visible = !!at;
  if (at) mark.position.copy(at);
  mark.material.color.setHex(hit ? COLOR[hit.part] : 0xffffff);
  const dmg = hit && Math.round(partDamage(w, hit.part));
  $('struck').textContent = hit
    ? `Trúng ${NAMES[hit.part].toLowerCase()}: ${dmg} sát thương mỗi viên, ${w.name}.${seen ? '' : ' Chỗ này không có hình người: vùng đang rộng hơn model.'}`
    : seen ? 'Trượt, dù bắn vào hình người: vùng chưa phủ tới đây.' : 'Trượt.';
}
let pressed: [number, number] | null = null;
r.domElement.addEventListener('pointerdown', (e) => { pressed = e.button ? null : [e.clientX, e.clientY]; });
// A drag turns the camera; only a still click shoots.
r.domElement.addEventListener('pointerup', (e) => { if (kind === 'hit' && !guest && pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < 5) strike(e); pressed = null; });

/* ---------- Broken joints ---------- */

const pause = () => new Promise((f) => setTimeout(f));
/** Plays every stance and movement and lists the ones that break; a click shows it. */
async function scan(ids: string[]) {
  const box = $('found'), keys = ['scan', 'scanAll'].map((n) => $<HTMLButtonElement>(n));
  let bad = 0;
  keys.forEach((b) => { b.disabled = true; });
  box.replaceChildren();
  try {
    await Promise.all([loadAgents(ids), ...ids.map(whenSleeves)]);
    for (const id of ids) for (const m of Object.keys(MOVES) as Stance[]) {
      // The same figure as in the movements.
      if (MOVES[m].body) continue;
      box.dataset.now = $('twist').textContent = `Đang quét ${AGENTS[id].name}: ${title(m, id)}…`;
      await pause();
      const list = test(id, MOVES[m]);
      if (!list.length) continue;
      bad++;
      const b = document.createElement('button'), s = document.createElement('small');
      s.textContent = list.slice(0, 3).map((f) => f.text).join('. ');
      b.append(`${AGENTS[id].name}: ${title(m, id)}`, s);
      // Mending it takes the sliders.
      b.onclick = async () => { show(MOVES[m].view ? 'eyes' : 'edit'); move = m; if (id !== agent) await choose(id); else act(m); };
      box.append(b);
    }
    const p = document.createElement('p');
    p.textContent = bad ? `Có ${bad} chỗ cần xem. Bấm vào để mở.` : 'Không thấy khớp nào bị vặn, giật hay chân xuyên nhau.';
    box.prepend(p);
  } finally { delete box.dataset.now; keys.forEach((b) => { b.disabled = false; }); }
}
$('scan').onclick = () => scan([agent]);
$('scanAll').onclick = () => scan(Object.keys(AGENTS));
/** Keeps an eye on what is on screen. */
setInterval(() => {
  if ($('found').dataset.now || !soldier) return;
  const fp = !!MOVES[move].view, rig = fp ? (eyes as unknown as Inside).rig : inside(soldier).rig, list = rig ? faults(rig, fp) : [];
  $('twist').textContent = list.length ? list.map((f) => f.text).join('. ') : 'Dáng đang xem: các khớp đều ổn.';
  $('twist').classList.toggle('bad', !!list.length);
}, 250);

/** The slimmer arms on trial, next to the pair everybody shares. */
let lady = new URLSearchParams(location.search).get('arms') === 'f';
$('lady').setAttribute('aria-pressed', String(lady));
$('lady').onclick = async () => {
  lady = !lady;
  $('lady').setAttribute('aria-pressed', String(lady));
  tryArms(agent, lady ? 'arms_f' : '');
  const id = agent;
  await whenSleeves(id);
  if (id === agent) { eyes.redress(); act(move, third); }
};

let asked = '';
async function choose(id: string) {
  asked = id;
  people.show(guestOf(id) ?? id);
  if (isGuest(id)) { await invite(id); return; }
  info.textContent = `Đang tải ${AGENTS[id].name}…`;
  tryArms(id, lady ? 'arms_f' : '');
  try { await Promise.all([loadAgents([id]), whenSleeves(id)]); } catch (e) { console.error(e); if (asked === id) info.textContent = `Không tải được ${id}. Xem console.`; return; }
  if (asked !== id) return;
  if (guest) part();
  soldier?.dispose();
  agent = id;
  gun.value = AGENTS[id].weapons[small ? 1 : 0];
  $('small').setAttribute('aria-pressed', String(small));
  scene.add((soldier = new Soldier(id, 0)).root);
  for (const m of [inside(soldier).near, inside(soldier).far]) m.castShadow = true;
  eyes.setAgent(id);
  own.wear(id);
  arm();
  $<HTMLAnchorElement>('try').href = testMap(id);
  act(move, third);
  dress();
  standing();
}
/** Where the camera was before a guest came. */
const back = { cam: cam.position.clone(), at: orbit.target.clone() };
/** Shows somebody who only stands there to be looked at. The figure waits out of sight. */
async function invite(id: string) {
  const { name, forms } = GUESTS[guestOf(id)!];
  info.textContent = `Đang tải ${name}…`;
  let g: Guest;
  try { g = await loadGuest(id, r); } catch (e) { console.error(e); if (asked === id) info.textContent = `Không tải được ${name}. Xem console.`; return; }
  if (asked !== id) return;
  if (guest) scene.remove(guest.root); else { back.cam.copy(cam.position); back.at.copy(orbit.target); }
  player.start('loop');
  if (soldier) { duel.hide(soldier); soldier.root.visible = false; }
  guest = g;
  third = null;
  turn = 0;
  for (const o of [own.root, hurdle.group, props, grips.group, mark]) o.visible = false;
  document.body.classList.remove('fp', 'third', 'vaulting', 'viewing', 'hitting', 'finishing');
  document.body.classList.add('guest');
  document.body.classList.toggle('zoned', !!g.zones);
  orbit.enabled = true;
  cam.position.copy(g.from);
  orbit.target.copy(g.at);
  scene.add(g.root);
  dress();
  info.textContent = g.info;
  $('guestName').textContent = name;
  $('guestForms').replaceChildren();
  for (const [f, title] of Object.entries(forms)) button($('guestForms'), f, title, () => { if (f !== asked) void choose(f); });
  press($('guestForms'), id);
  $('guestMoves').replaceChildren();
  const go = (m: string) => { g.act(m); press($('guestMoves'), m); };
  for (const [m, title] of g.moves) button($('guestMoves'), m, title, () => go(m));
  go(g.moves[0][0]);
  const to = $<HTMLAnchorElement>('guestPage');
  to.hidden = !g.page;
  if (g.page) Object.assign(to, { href: g.page.url, textContent: g.page.name });
  history.replaceState(null, '', `?agent=${id}`);
}
/** The facts of the one guest there is, as the menu of the game tells them of everybody else. */
{
  const { role: _, line, hard, hp, pilot, speed, skills, passive, combo } = MEOWCHANIC, row = (name: string, text: string) => { const d = document.createElement('p'), b = document.createElement('b'); b.textContent = name; d.append(b, ` ${text}`); return d; };
  $('guestRole').textContent = `${roleName} · độ khó ${hard}/3 · chưa có trong game`;
  $('guestLine').textContent = line;
  $('guestFacts').append(
    row('Máu', `${MEOWCHANIC.robot} ${hp}, mèo ${pilot}`), row('Tốc độ', `${MEOWCHANIC.robot} ${speed} m/s`),
    ...skills.map((s) => row(`${s.key} ${s.name}`, `${s.desc} Hồi ${s.cd} giây.`)),
    row(`Nội tại: ${passive.name}`, passive.desc), row(`Combo: ${combo.name}`, combo.desc));
}
/** The guest leaves, and the page is again about a figure. */
function part() {
  scene.remove(guest!.root);
  guest = null;
  document.body.classList.remove('guest');
  cam.position.copy(back.cam);
  orbit.target.copy(back.at);
  turn = 0;
  show(kind);
}

/* ---------- Drawing ---------- */

const rate = $<HTMLInputElement>('rate');
/** Shows how far the motion has come. */
function clock(long: number) {
  const bar = $<HTMLInputElement>('time'), text = player.running ? 'Dừng' : 'Phát', sec = (x: number) => x.toFixed(2).replace('.', ',');
  bar.value = String(player.at);
  $('at').textContent = `${sec(player.at * long)} / ${sec(long)} giây`;
  if ($('run').textContent === text && $('acts').dataset.now === player.clip) return;
  $('run').textContent = text;
  $('acts').dataset.now = player.clip;
  press($('acts'), player.clip);
}
/** Where on the floor the camera has followed the figure to. */
const followed = new THREE.Vector3();
let last = performance.now();
/** Draws what the player sees looking down: the floor and their own body, with the gun on top. */
function below(t: number, long: number, settle: boolean, sight: typeof STILL) {
  const m = MOVES[doing], s = own.soldier!, v = AGENTS[agent].speed, flags = (m.flags ?? 0) | (lefty() ? F.LEFT : 0), low = flags & (F.CROUCH | F.SLIDE), pose = { vx: (m.side ?? 0) * v, vz: (m.k ?? 0) * v, pitch: 0, flags };
  if (settle) player.settle(s, long, gun.value, pose);
  player.body(s, t, long, pose);
  head.position.set(0, low ? PLAYER.eyeCrouch : PLAYER.eye, 0);
  head.rotation.set(look.nod, 0, 0);
  own.settle(settle ? 9 : t, head.position, 0, 0, look.nod, !!(flags & F.SLIDE));
  layers(() => player.hands(t, long, gun.value, { ...sight, heading: s.heading }));
}
/** The world as the player's own camera sees it, and over it the gun, once `hands` has moved it. */
function layers(hands: () => void) {
  look.crop(head);
  soldier!.root.visible = false;
  const was = [boxes.group.visible, bones.visible, grips.group.visible];
  boxes.group.visible = bones.visible = grips.group.visible = false;
  r.render(scene, head);
  own.root.visible = false;
  soldier!.root.visible = true;
  [boxes.group.visible, bones.visible, grips.group.visible] = was;
  const { background } = eyes.scene;
  eyes.scene.background = null;
  r.autoClear = false;
  r.clearDepth();
  hands();
  look.apply(eyes.camera);
  r.render(eyes.scene, eyes.camera);
  r.autoClear = true;
  eyes.scene.background = background;
}
/** Looks through the eyes of the figure that has just taken up the gun again, t seconds ago. */
function again(s: Soldier, t: number) {
  head.aspect = view.clientWidth / view.clientHeight;
  head.fov = 74;
  head.updateProjectionMatrix();
  head.position.copy(s.root.position).setY(PLAYER.eye);
  head.rotation.set(0, turn, 0, 'YXZ');
  s.root.visible = false;
  r.render(scene, head);
  s.root.visible = true;
  const { background } = eyes.scene, hands = eyes as unknown as { swap: number };
  eyes.scene.background = null;
  r.autoClear = false;
  r.clearDepth();
  player.hands(0, player.duel, gun.value, STILL);
  // Coming up, like after changing guns.
  hands.swap = Math.min(1, 0.5 + t * 3.2);
  eyes.update(0, STILL);
  eyes.camera.aspect = head.aspect;
  eyes.camera.clearViewOffset();
  eyes.camera.updateProjectionMatrix();
  r.render(eyes.scene, eyes.camera);
  hands.swap = 1;
  r.autoClear = true;
  eyes.scene.background = background;
}
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), s = soldier, m = MOVES[move];
  last = now;
  if (guest) {
    if (on.spin) turn += dt * 0.6;
    guest.root.rotation.y = turn;
    guest.update(dt * +rate.value);
    orbit.update();
    r.render(scene, cam);
    return;
  }
  const v = AGENTS[agent].speed, flags = (m.flags ?? 0) | (on.power ? F.POWER : 0) | (on.armor ? F.ARMOR : 0) | (on.slow ? F.SLOW : 0) | (lefty() ? F.LEFT : 0);
  const pose = { vx: (m.side ?? 0) * v, vz: (m.k ?? 0) * v, pitch: +pitch.value, flags }, sight = m.view && { ...STILL, ...m.view, left: lefty() };
  const span = () => (m.over ? hurdle.length : player.length(agent, gun.value, Math.hypot(pose.vx, pose.vz), sight)), t = player.running ? dt * +rate.value : 0;
  player.duel = duel.length(finish.times());
  if (player.step(t, span(), $<HTMLInputElement>('repeat').checked || !!m.swap)) {
    if (m.cast) player.start('throw', 0.5, false); else if (player.clip === 'die' || player.clip === 'execute') player.running = false; else player.start('loop');
  }
  const long = span();
  player.sidearm = WEAPONS[gun.value].sidearm ? gun.value : AGENTS[agent].weapons[1];
  if (s && player.clip !== 'change') s.setWeapon(gun.value, true);
  const dueling = player.clip === 'execute' && !!duel.victim;
  if (!dueling) duel.hide(s);
  if (m.over && stale) hurdle.set(agent);
  if (stale && !player.running && !dueling && !m.over) {
    if (s) [s.relaxed, s.rest] = [m.relaxed ?? 0, m.rest ?? ''];
    player.settle(s, long, gun.value, pose, sight);
  }
  const settle = stale && !player.running;
  stale = false;
  clock(long);
  if (s) {
    if (on.spin && !m.over) turn += dt * 0.6;
    s.rest = m.rest ?? '';
    s.root.rotation.y = boxes.group.rotation.y = grips.group.rotation.y = turn;
    s.relaxed += ((m.relaxed ?? 0) - s.relaxed) * (1 - Math.exp(-10 * t));
    if (m.over) hurdle.show({ soldier: s, own, eyes, head, nod: look.nod, left: lefty() }, player.at * long); else if (dueling) duel.show(s, player.at * long, turn, finish.times()); else player.body(s, t, long, pose);
    boxes.pose(agent, state(s));
    boxes.group.position.copy(s.root.position);
    // The camera goes along with whoever falls, and back again.
    const mid = s.middle(new THREE.Vector3()).setY(0), to = player.clip === 'die' ? mid : m.over ? s.root.position.clone().setY(0) : new THREE.Vector3(), by = to.clone().sub(followed);
    followed.copy(to);
    cam.position.add(by);
    orbit.target.add(by);
    const { rig, body } = inside(s);
    if (on.bones && rig) {
      const p = bones.geometry.attributes.position, a = new THREE.Vector3();
      s.root.updateMatrixWorld(true);
      PAIRS.forEach((pair, i) => pair.forEach((n, j) => { body.localToWorld(a.copy(rig.bone[n].position)); p.setXYZ(i * 2 + j, a.x, a.y, a.z); }));
      p.needsUpdate = true;
    }
  }
  if (sight && m.over) { layers(() => {}); return; }
  if (sight && m.body && own.soldier) { below(t, long, settle, sight); return; }
  if (sight) {
    player.hands(t, long, gun.value, sight);
    look.apply(eyes.camera);
    r.render(eyes.scene, eyes.camera);
    return;
  }
  if (dueling && s) {
    const { view: from, done } = moments(finish.times()), at = player.at * long, through = at >= from && $<HTMLInputElement>('through').checked;
    $('seen').textContent = at < from ? 'Đang ở góc nhìn thứ ba.' : `Đã về góc nhìn thứ nhất${at < done ? ', súng đang nâng lên' : ', bắn được'}.`;
    if (through) { again(s, at - from); return; }
  }
  if (third) { shoulder(third, dt); return; }
  orbit.update();
  if (soldier) grips.place(bodyOf(agent, state(soldier)));
  r.render(scene, cam);
}
await Promise.all([loadGuns(), loadTrials()]);
await duel.wear('bong');
$<HTMLSelectElement>('victim').value = 'bong';
await choose(agent);
if (first) await choose(first); else if (Object.hasOwn(SEATS, q.get('cam') ?? '')) over(q.get('cam') as Seat);
r.setAnimationLoop(frame);
Object.assign(window, { dev: { r, scene, cam, orbit, soldier: () => soldier, guest: () => guest, eyes, player, duel, own, look, head, hurdle, frame } });
