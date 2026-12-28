// Map viewer: /dev/maps.html?id=toscana_blocks&q=mid. Fly around, switch between a map and its version made of blocks, see the triangles.
// In the console: view([x,y,z],[x,y,z],fov) draws one picture from there and returns what it cost.
import '@fontsource/big-shoulders-display/900';
import * as THREE from 'three';
import { MAPS } from '../shared/maps.js';
import { Quality, type Level } from '../src/render/quality';
import { World } from '../src/world/world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const p = new URLSearchParams(location.search), r = new THREE.WebGLRenderer({ antialias: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(r.domElement);
await document.fonts.load('900 100px "Big Shoulders Display"', 'Đội');
const q = new Quality(); q.level = (p.get('q') ?? 'mid') as Level;
const w = new World(r, q), cam = new THREE.PerspectiveCamera(74, 1, 0.05, 900), maps = MAPS as Record<string, { id: string; name: string }>;
const BLOCKS = '_blocks', keys = new Set<string>(), fly = new THREE.Vector3();
let yaw = 0, pitch = 0, wire = false, busy = false, still = false;

const size = () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
addEventListener('resize', size);
size();

function draw() { cam.updateMatrixWorld(); w.update(cam); r.render(w.scene, cam); return r.info.render; }
function look(a: number[], b: number[], fov = 74) {
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.position.set(a[0], a[1], a[2]);
  cam.lookAt(b[0], b[1], b[2]);
  const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
  yaw = e.y; pitch = e.x;
}
const view = (a: number[], b: number[], fov?: number) => { still = true; look(a, b, fov); draw(); return draw(); };

function mesh() {
  let n = 0;
  w.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material as THREE.Material).name?.startsWith('map-')) return;
    n += (m.geometry.index?.count ?? 0) / 3;
    (m.material as THREE.ShaderMaterial).wireframe = wire;
  });
  $('all').textContent = Math.round(n).toLocaleString('vi');
}
async function open(id: string) {
  if (busy) return;
  busy = true;
  const first = !w.id, plain = id.replace(BLOCKS, '');
  await w.load(id);
  if (first) look(w.info.shot.from, w.info.shot.to, w.info.shot.fov);
  $<HTMLSelectElement>('map').value = plain;
  $('pair').hidden = !maps[plain + BLOCKS];
  $('full').setAttribute('aria-pressed', String(id === plain));
  $('flat').setAttribute('aria-pressed', String(id !== plain));
  history.replaceState(null, '', `?id=${id}&q=${q.level}`);
  mesh();
  busy = false;
}
for (const m of Object.values(maps)) if (!m.id.endsWith(BLOCKS)) $<HTMLSelectElement>('map').add(new Option(m.name, m.id));
$('map').onchange = async () => { await open($<HTMLSelectElement>('map').value); look(w.info.shot.from, w.info.shot.to, w.info.shot.fov); $('map').blur(); };
$('full').onclick = () => open(w.id.replace(BLOCKS, ''));
$('flat').onclick = () => open(w.id.replace(BLOCKS, '') + BLOCKS);
$('wire').onclick = () => { wire = !wire; $('wire').setAttribute('aria-pressed', String(wire)); mesh(); };

addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey) keys.add(e.code); still = false; });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
r.domElement.addEventListener('pointerdown', (e) => { r.domElement.setPointerCapture(e.pointerId); still = false; });
r.domElement.addEventListener('pointermove', (e) => {
  if (!r.domElement.hasPointerCapture(e.pointerId)) return;
  yaw += e.movementX * 0.004;
  pitch = Math.max(-1.55, Math.min(1.55, pitch + e.movementY * 0.004));
});

await open(maps[p.get('id') ?? ''] ? p.get('id')! : 'dunes');
let last = performance.now(), told = 0;
r.setAnimationLoop((t) => {
  const dt = Math.min(0.1, (t - last) / 1000), on = (a: string, b: string) => +keys.has(a) - +keys.has(b);
  last = t;
  if (still || busy) return;
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
  cam.position.addScaledVector(fly.set(on('KeyD', 'KeyA'), on('KeyE', 'KeyQ'), on('KeyS', 'KeyW')).applyEuler(cam.rotation), dt * (keys.has('ShiftLeft') ? 22 : 7));
  const { triangles, calls } = draw();
  if (t - told > 250) { told = t; $('tris').textContent = triangles.toLocaleString('vi'); $('calls').textContent = String(calls); }
});
Object.assign(window, { view, open, w, r, cam, ready: true });
