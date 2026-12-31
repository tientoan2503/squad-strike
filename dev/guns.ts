// Weapon viewer. ?guns=ar,smg &at=0.1,0.3 (rig: up to four moments, 0..1) &mode=views (side, three-quarter, first person) | fp (one large first-person picture each) | rig (animation steps) &ads=1 &far=1 (views only: the simple meshes) &agent=loi &w=600 &h=380
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS } from '../src/core/defs';
import { loadGuns, makeGun } from '../src/weapons/guns';
import { loadTrials } from './trials';
import { whenSleeves } from '../src/characters/sleeves';
import { Light, relight } from '../src/characters/light';
import { ViewModel } from '../src/weapons/viewmodel';

const q = new URLSearchParams(location.search), ids = (q.get('guns') || Object.keys(WEAPONS).join()).split(','), mode = q.get('mode') ?? 'views', agent = q.get('agent') ?? 'loi', ads = +(q.get('ads') ?? 0);
const W = +(q.get('w') ?? 600), H = +(q.get('h') ?? 380), cols = mode === 'views' ? 3 : mode === 'rig' ? 4 : +(q.get('cols') ?? 1), rows = mode === 'fp' ? Math.ceil(ids.length / cols) : ids.length;
const r = new THREE.WebGLRenderer({ antialias: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setSize(W * cols, H * rows);
document.body.append(r.domElement);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
await Promise.all([loadGuns(), loadTrials(ids), mode === 'views' ? null : whenSleeves(agent)]);
r.setScissorTest(true);
const show = (n: number, s: THREE.Scene, c: THREE.PerspectiveCamera) => {
  const x = (n % cols) * W, y = H * (rows - 1 - Math.floor(n / cols));
  c.aspect = W / H;
  c.updateProjectionMatrix();
  r.setViewport(x, y, W, H);
  r.setScissor(x, y, W, H);
  r.render(s, c);
};
const still = { sprint: 0, speed: 0, ground: true, lookX: 0, lookY: 0, vy: 0, slide: 0 };
/** A gun with the finish it has in the game. */
function dressed(id: string) { const g = makeGun(id); relight(g.group, new Light(), new Map()); return g; }
function person(g: string) {
  const v = new ViewModel(env);
  v.setAgent(agent);
  (v as unknown as { guns: Record<string, unknown> }).guns[g] ??= dressed(g);
  v.setWeapon(g);
  v.scene.background = new THREE.Color(0x7c868e);
  return v;
}
const run = (v: ViewModel, t: number, a = ads) => { for (let k = 0; k < t / 0.02; k++) v.update(0.02, { ...still, ads: a }); };
ids.forEach((id, row) => {
  if (mode === 'views') {
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.02, 20), g = dressed(id), sun = new THREE.DirectionalLight(0xffe6c6, 2.6), b = new THREE.Box3().setFromObject(g.group), c = b.getCenter(new THREE.Vector3()), L = Math.max(b.max.z - b.min.z, 0.4) * 0.5;
    if (q.has('far')) g.group.traverse((o) => { if (o instanceof THREE.LOD) { o.autoUpdate = false; o.levels.forEach((l, i) => { l.object.visible = i === 1; }); } });
    s.background = new THREE.Color(0x7c868e);
    s.environment = env;
    s.environmentIntensity = 0.75;
    sun.position.set(-2, 4, 1.5);
    s.add(g.group, sun);
    [[-1, 0.08, 0], [-0.62, 0.5, 0.62], [0.75, 0.42, -0.5]].forEach(([x, y, z], i) => { cam.position.set(x, y, z).normalize().multiplyScalar(i ? L * 4.6 : L * 3.9).add(c); cam.lookAt(c); show(row * 3 + i, s, cam); });
    return;
  }
  const v = person(id);
  run(v, 2);
  if (mode === 'fp') { show(row, v.scene, v.camera); return; }
  const ms = (id === 'sniper' ? 1050 : WEAPONS[id].reload * 1000);
  if (id === 'sniper') v.bolt(ms); else v.reload(ms);
  (q.get('at') ?? '0.3,0.52,0.72,0.87').split(',').map(Number).forEach((u, i, all) => { run(v, (ms / 1000) * (u - (all[i - 1] ?? 0)), 0); show(row * 4 + i, v.scene, v.camera); });
});
Object.assign(window, { out: 1 });
