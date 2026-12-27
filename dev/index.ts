// Character viewer and the way in to the other dev pages. Runs on the dev server only: /dev/
import * as THREE from 'three';
import { MAPS } from '../shared/maps.js';
import { kitOf, type Rig } from '../src/agentmesh';
import { AGENTS, F, FOE, OWN, WEAPONS } from '../src/defs';
import { loadGuns } from '../src/guns';
import { Soldier, loadAgents, makeGun, stands, type Stances } from '../src/soldier';
import { hitboxes } from './shapes';
import { CASTS, ViewModel, type Cast } from '../src/viewmodel';
import { Look } from './look';
import { Player, type Clip } from './player';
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
scene.add(boxes.group, bones);

/* ---------- Controls ---------- */

type Stance = keyof Stances;
/** Every stance and movement has numbers of its own. k and side: speed forwards and sideways, as a share of the agent's own. view: what the player sees of their own gun. */
const MOVES: Record<Stance, Motion & { name: string; still?: boolean }> = {
  rest: { name: 'Thả lỏng', still: true, relaxed: 1 },
  restShoulder: { name: 'Vác lên vai', still: true, relaxed: 1, rest: 'restShoulder' }, restBack: { name: 'Đeo sau lưng', still: true, relaxed: 1, rest: 'restBack' }, restGround: { name: 'Chống xuống đất', still: true, relaxed: 1, rest: 'restGround' },
  idle: { name: 'Đứng thủ', still: true }, ads: { name: 'Ngắm', still: true, flags: F.ADS },
  crouch: { name: 'Ngồi', still: true, flags: F.CROUCH }, crouchAds: { name: 'Ngồi ngắm', still: true, flags: F.CROUCH | F.ADS },
  run: { name: 'Tiến', k: 1 }, back: { name: 'Lùi', k: -1 }, side: { name: 'Đi ngang', side: 1 }, sprint: { name: 'Chạy nhanh', k: 1.38, flags: F.SPRINT },
  aimWalk: { name: 'Đi ngắm', k: 0.6, flags: F.ADS }, sneak: { name: 'Ngồi đi', k: 0.5, flags: F.CROUCH }, sneakAds: { name: 'Ngồi đi ngắm', k: 0.5, flags: F.CROUCH | F.ADS },
  air: { name: 'Nhảy', flags: F.AIR }, slide: { name: 'Trượt', k: 1.6, flags: F.SLIDE },
  fpIdle: { name: 'Cầm súng', view: { speed: 5 } }, fpAds: { name: 'Đưa lên ngắm', view: { ads: 1, speed: 3 } },
  fpSprint: { name: 'Cầm súng chạy nhanh', view: { sprint: 1, speed: 7 } }, fpSlide: { name: 'Cầm súng trượt', view: { slide: 1, speed: 9 } },
  // The left hand throwing a skill; called after the skill of the agent on show.
  fpQ: { name: 'Q', view: {}, cast: 'fpQ' }, fpE: { name: 'E', view: {}, cast: 'fpE' }, fpC: { name: 'C', view: {}, cast: 'fpC' }, fpX: { name: 'X', view: {}, cast: 'fpX' }, fpG: { name: 'G: Lựu đạn', view: {}, cast: 'fpG' },
};
/** What a stance or movement is called for an agent. */
const title = (id: Stance, who: string) => { const s = AGENTS[who].skills[CASTS.indexOf(id as Cast)]; return s ? `${MOVES[id].name}: ${s.name}` : MOVES[id].name; };
let agent = q.get('agent') ?? 'loi', move = (q.get('move') ?? 'rest') as Stance, soldier: Soldier | null = null, turn = 0;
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
  l.append(i, name);
  box.append(l);
}
for (const [id, a] of Object.entries(AGENTS)) button($('agents'), id, a.name, () => choose(id));
for (const [id, m] of Object.entries(MOVES)) button($(m.cast ? 'casts' : m.view ? 'views' : m.still ? 'stances' : 'moves'), id, m.name, () => act(id as Stance));
/** Keeps the address up to date, so a reload comes back to the same view. */
const note = () => history.replaceState(null, '', `?agent=${agent}&move=${move}`);
const tune = tuner(Object.fromEntries(Object.entries(AGENTS).map(([id, a]) => [id, a.name])), Object.keys(MOVES) as Stance[], title);
const look = new Look(view, $('frame'), $('zoom'), $('whole')), eyes = new ViewModel(scene.environment), player = new Player(eyes);
/** Something changed while time may stand still, so blends have to run out at once. */
let stale = false;
/** Shows a stance or a movement and points the sliders at it. */
function act(id: Stance) {
  move = id;
  press($('moves'), id);
  press($('stances'), id);
  press($('views'), id);
  press($('casts'), id);
  const { cast } = MOVES[id];
  if (cast) {
    player.cast = cast;
    // A throw is over in a moment, so it opens with the hand furthest out.
    player.start('throw', 0.5, false);
  } else player.start('loop', player.clip === 'loop' ? player.at : 0, player.clip === 'throw' || player.running);
  stale = true;
  document.body.classList.toggle('fp', !!MOVES[id].view);
  orbit.enabled = !MOVES[id].view;
  // A fall takes the cloak off.
  dress();
  tune(agent, id);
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
act(move);
const gun = $<HTMLSelectElement>('gun');
for (const [id, w] of Object.entries(WEAPONS)) gun.add(new Option(`${w.name} (${w.kind})`, id));
gun.onchange = () => { soldier?.setWeapon(gun.value); arm(); dress(); };
for (const [id, name] of [['fire', 'Bắn'], ['reload', 'Nạp đạn'], ['throw', 'Tung skill'], ['die', 'Ngã']] as [Clip, string][]) button($('acts'), id, name, () => player.start(id));
button($('acts'), 'up', 'Đứng dậy', () => { player.start('loop'); dress(); });
$('run').onclick = () => { if (player.at >= 1) player.at = 0; player.running = !player.running; };
$('time').oninput = () => { player.at = +$<HTMLInputElement>('time').value; player.running = false; };
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).closest('button, select, summary, a, input[type=checkbox]')) return;
  e.preventDefault();
  $('run').click();
});
for (const [id, where] of [['throw', 'in'], ['die', 'out'], ['up', 'out']]) $('acts').querySelector(`[data-id=${id}]`)!.classList.add(where);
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
  boxes.group.visible = !!on.hit;
  stale = true;
  bones.visible = !!on.bones;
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
  if (!k || !s) return;
  const { near, far } = inside(s), size = (t: THREE.Texture) => { const i = t.image as { width: number; height: number }; return `${i.width}×${i.height}`; };
  info.textContent = `${a.name} (${agent})\nMáu ${a.hp}, tốc độ ${a.speed} m/s\nTam giác: gần ${tris(near)}, xa ${tris(far)}\nXương: ${k.bones.length}\nẢnh bề mặt: ${size(k.color)}`;
}
/* ---------- Broken joints ---------- */

const pause = () => new Promise((f) => setTimeout(f));
/** Plays every stance and movement and lists the ones that break; a click shows it. */
async function scan(ids: string[]) {
  const box = $('found'), keys = ['scan', 'scanAll'].map((n) => $<HTMLButtonElement>(n));
  let bad = 0;
  keys.forEach((b) => { b.disabled = true; });
  box.replaceChildren();
  try {
    await loadAgents(ids);
    for (const id of ids) for (const m of Object.keys(MOVES) as Stance[]) {
      box.dataset.now = $('twist').textContent = `Đang quét ${AGENTS[id].name}: ${title(m, id)}…`;
      await pause();
      const list = test(id, MOVES[m]);
      if (!list.length) continue;
      bad++;
      const b = document.createElement('button'), s = document.createElement('small');
      s.textContent = list.slice(0, 3).map((f) => f.text).join('. ');
      b.append(`${AGENTS[id].name}: ${title(m, id)}`, s);
      b.onclick = async () => { move = m; if (id !== agent) await choose(id); else act(m); };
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

let asked = '';
async function choose(id: string) {
  asked = id;
  press($('agents'), id);
  info.textContent = `Đang tải ${AGENTS[id].name}…`;
  try { await loadAgents([id]); } catch (e) { console.error(e); if (asked === id) info.textContent = `Không tải được ${id}. Xem console.`; return; }
  if (asked !== id) return;
  soldier?.dispose();
  agent = id;
  gun.value = AGENTS[id].weapons[0];
  scene.add((soldier = new Soldier(id, 0)).root);
  eyes.setAgent(id);
  arm();
  $<HTMLAnchorElement>('try').href = `/?try=${id}`;
  act(move);
  dress();
  standing();
}

/* ---------- Drawing ---------- */

const pitch = $<HTMLInputElement>('pitch'), rate = $<HTMLInputElement>('rate');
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
let last = performance.now();
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), s = soldier, m = MOVES[move];
  last = now;
  const v = AGENTS[agent].speed, flags = (m.flags ?? 0) | (on.power ? F.POWER : 0) | (on.armor ? F.ARMOR : 0) | (on.slow ? F.SLOW : 0);
  const pose = { vx: (m.side ?? 0) * v, vz: (m.k ?? 0) * v, pitch: +pitch.value, flags }, sight = m.view && { ...STILL, ...m.view };
  const span = () => player.length(agent, gun.value, Math.hypot(pose.vx, pose.vz), sight), t = player.running ? dt * +rate.value : 0;
  if (player.step(t, span(), $<HTMLInputElement>('repeat').checked)) {
    if (m.cast) player.start('throw', 0.5, false); else if (player.clip === 'die') player.running = false; else player.start('loop');
  }
  const long = span();
  if (stale && !player.running) {
    if (s) [s.relaxed, s.rest] = [m.relaxed ?? 0, m.rest ?? ''];
    player.settle(s, long, gun.value, pose, sight);
  }
  stale = false;
  clock(long);
  if (s) {
    if (on.spin) turn += dt * 0.6;
    s.rest = m.rest ?? '';
    s.root.rotation.y = boxes.group.rotation.y = turn;
    s.relaxed += ((m.relaxed ?? 0) - s.relaxed) * (1 - Math.exp(-10 * t));
    player.body(s, t, long, pose);
    boxes.pose(!!(flags & (F.CROUCH | F.SLIDE)));
    const { rig, body } = inside(s);
    if (on.bones && rig) {
      const p = bones.geometry.attributes.position, a = new THREE.Vector3();
      s.root.updateMatrixWorld(true);
      PAIRS.forEach((pair, i) => pair.forEach((n, j) => { body.localToWorld(a.copy(rig.bone[n].position)); p.setXYZ(i * 2 + j, a.x, a.y, a.z); }));
      p.needsUpdate = true;
    }
  }
  if (sight) {
    player.hands(t, long, gun.value, sight);
    look.apply(eyes.camera);
    r.render(eyes.scene, eyes.camera);
    return;
  }
  orbit.update();
  r.render(scene, cam);
}
await loadGuns();
await choose(agent);
r.setAnimationLoop(frame);
Object.assign(window, { dev: { scene, cam, orbit, soldier: () => soldier, eyes, player } });
