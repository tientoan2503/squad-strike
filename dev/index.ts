// Character viewer and the way in to the other dev pages. Runs on the dev server only: /dev/
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAPS } from '../shared/maps.js';
import { kitOf, type Rig } from '../src/agentmesh';
import { AGENTS, F, FOE, OWN, WEAPONS } from '../src/defs';
import { loadGuns } from '../src/guns';
import { Soldier, loadAgents, type Stances } from '../src/soldier';
import { hitboxes } from './shapes';
import { tuner } from './tune';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search), view = $('view'), info = $('info');
/** What the viewer needs to see of a soldier's insides. */
interface Inside { rig: Rig | null; near: THREE.SkinnedMesh; far: THREE.SkinnedMesh; body: THREE.Group }
const inside = (s: Soldier) => s as unknown as Inside;

const r = new THREE.WebGLRenderer({ antialias: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setPixelRatio(Math.min(2, devicePixelRatio));
view.prepend(r.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.02, 60), orbit = new OrbitControls(cam, r.domElement);
scene.background = new THREE.Color(0x6d7880);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
scene.environmentIntensity = 0.75;
const sun = new THREE.DirectionalLight(0xffe6c6, 2.4), grid = new THREE.GridHelper(6, 12, 0x2a3338, 0x55616a);
sun.position.set(-2, 4, -3);
scene.add(sun, grid);
cam.position.set(1.4, 1.5, -4.2);
orbit.target.set(0, 0.95, 0);
orbit.enableDamping = true;
orbit.minDistance = 0.3;
orbit.maxDistance = 15;

const boxes = hitboxes(), bones = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7dffb0, depthTest: false, transparent: true, toneMapped: false }));
const PAIRS = [['hips', 'torso'], ['torso', 'head'], ...['0', '1'].flatMap((i) => [['torso', 'upper' + i], ['upper' + i, 'fore' + i], ['fore' + i, 'hand' + i], ['hips', 'thigh' + i], ['thigh' + i, 'shin' + i], ['shin' + i, 'foot' + i]])];
bones.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PAIRS.length * 6), 3));
bones.frustumCulled = false;
bones.renderOrder = 11;
scene.add(boxes.group, bones);

/* ---------- Controls ---------- */

type Stance = keyof Stances;
/** Every stance and movement has numbers of its own. k and side: speed forwards and sideways, as a share of the agent's own. */
const MOVES: Record<Stance, { name: string; still?: boolean; k?: number; side?: number; flags?: number; relaxed?: number }> = {
  rest: { name: 'Thả lỏng', still: true, relaxed: 1 }, idle: { name: 'Đứng thủ', still: true }, ads: { name: 'Ngắm', still: true, flags: F.ADS },
  crouch: { name: 'Ngồi', still: true, flags: F.CROUCH }, crouchAds: { name: 'Ngồi ngắm', still: true, flags: F.CROUCH | F.ADS },
  run: { name: 'Tiến', k: 1 }, back: { name: 'Lùi', k: -1 }, side: { name: 'Đi ngang', side: 1 }, sprint: { name: 'Chạy nhanh', k: 1.38, flags: F.SPRINT },
  aimWalk: { name: 'Đi ngắm', k: 0.6, flags: F.ADS }, sneak: { name: 'Ngồi đi', k: 0.5, flags: F.CROUCH }, sneakAds: { name: 'Ngồi đi ngắm', k: 0.5, flags: F.CROUCH | F.ADS },
  air: { name: 'Nhảy', flags: F.AIR }, slide: { name: 'Trượt', k: 1.6, flags: F.SLIDE },
};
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
for (const [id, m] of Object.entries(MOVES)) button($(m.still ? 'stances' : 'moves'), id, m.name, () => act(id as Stance));
/** Keeps the address up to date, so a reload comes back to the same view. */
const note = () => history.replaceState(null, '', `?agent=${agent}&move=${move}`);
const tune = tuner(Object.fromEntries(Object.entries(AGENTS).map(([id, a]) => [id, a.name])), Object.fromEntries(Object.entries(MOVES).map(([id, m]) => [id, m.name])) as Record<Stance, string>);
/** Shows a stance or a movement and points the sliders at it. */
function act(id: Stance) {
  move = id;
  press($('moves'), id);
  press($('stances'), id);
  tune(agent, id);
  note();
}
act(move);
const gun = $<HTMLSelectElement>('gun');
for (const [id, w] of Object.entries(WEAPONS)) gun.add(new Option(`${w.name} (${w.kind})`, id));
gun.onchange = () => { soldier?.setWeapon(gun.value); dress(); };
button($('acts'), 'fire', 'Bắn', () => soldier?.fire());
button($('acts'), 'reload', 'Nạp đạn', () => soldier?.startReload(WEAPONS[gun.value].reload * 1000));
button($('acts'), 'die', 'Ngã', () => soldier?.die());
button($('acts'), 'up', 'Đứng dậy', () => { soldier?.revive(); dress(); });
for (const [id, name] of [['hit', 'Vùng trúng đạn'], ['bones', 'Khung xương'], ['wire', 'Khung lưới'], ['far', 'Model nhìn từ xa'], ['grid', 'Lưới sàn'], ['spin', 'Tự xoay']]) check($('shows'), id, name);
for (const [id, name] of [['own', 'Viền đồng đội'], ['foe', 'Viền địch'], ['cloak', 'Tàng hình'], ['power', 'Cường hoá'], ['armor', 'Giáp'], ['slow', 'Bị làm chậm']]) check($('looks'), id, name);
for (const m of Object.values(MAPS) as { id: string; name?: string }[]) {
  const a = document.createElement('a');
  Object.assign(a, { className: 'go', textContent: m.name ?? m.id, href: `/dev/maps.html?id=${m.id}` });
  $('maps').append(a);
}

/** Applies every switch to the soldier on show. */
function dress() {
  grid.visible = !!on.grid;
  boxes.group.visible = !!on.hit;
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
  $<HTMLAnchorElement>('try').href = `/?try=${id}`;
  act(move);
  dress();
}

/* ---------- Drawing ---------- */

function fit() {
  const w = view.clientWidth, h = view.clientHeight;
  r.setSize(w, h);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
new ResizeObserver(fit).observe(view);
fit();
const pitch = $<HTMLInputElement>('pitch'), rate = $<HTMLInputElement>('rate');
let last = performance.now();
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), s = soldier, m = MOVES[move];
  last = now;
  if (s) {
    const v = AGENTS[agent].speed, flags = (m.flags ?? 0) | (on.power ? F.POWER : 0) | (on.armor ? F.ARMOR : 0) | (on.slow ? F.SLOW : 0);
    if (on.spin) turn += dt * 0.6;
    s.root.rotation.y = boxes.group.rotation.y = turn;
    s.relaxed += ((m.relaxed ?? 0) - s.relaxed) * (1 - Math.exp(-10 * dt));
    s.update(dt * +rate.value, { vx: (m.side ?? 0) * v, vz: (m.k ?? 0) * v, pitch: +pitch.value, flags });
    boxes.pose(!!(flags & (F.CROUCH | F.SLIDE)));
    const { rig, body } = inside(s);
    if (on.bones && rig) {
      const p = bones.geometry.attributes.position, a = new THREE.Vector3();
      s.root.updateMatrixWorld(true);
      PAIRS.forEach((pair, i) => pair.forEach((n, j) => { body.localToWorld(a.copy(rig.bone[n].position)); p.setXYZ(i * 2 + j, a.x, a.y, a.z); }));
      p.needsUpdate = true;
    }
  }
  orbit.update();
  r.render(scene, cam);
}
await loadGuns();
await choose(agent);
r.setAnimationLoop(frame);
Object.assign(window, { dev: { scene, cam, orbit, soldier: () => soldier } });
