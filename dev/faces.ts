// Portraits for the menus, drawn with the characters as they look in the game. Click one to save it, then move it to public/agents, or to dev/cast for a guest (?agent=robot,meo).
// ?agent=loi,bong; to look at faces up close: &size=400 (width in pixels) &fov=7 &yaw=0.25 (turn of the body)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadAgents } from '../src/characters/kit';
import { Soldier } from '../src/characters/soldier';
import { AGENTS } from '../src/core/defs';
import { loadGuns } from '../src/weapons/guns';
import { loadGuest } from './guests';
import { isGuest } from './roster';

const q = new URLSearchParams(location.search), W = +(q.get('size') ?? 256), H = W * 1.25, SHARP = Math.ceil(700 / W), FOV = +(q.get('fov') ?? 12.5), YAW = +(q.get('yaw') ?? 0.25), ids = (q.get('agent') || Object.keys(AGENTS).join()).split(',');
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setSize(W * SHARP, H * SHARP);
await Promise.all([loadGuns(), loadAgents(ids.filter((id) => !isGuest(id)))]);

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 20), grey = (k: number) => new THREE.Color(k, k, k * 1.04);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
scene.environmentIntensity = 0.8;
const lamp = (color: number, power: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
lamp(0xfff0dc, 3.2, 2.2, 3, 3);
lamp(0xbcd4ff, 3.4, -2.5, 2.4, -2.6);

const small = document.createElement('canvas'), g = small.getContext('2d')!;
small.width = W;
small.height = H;
g.imageSmoothingQuality = 'high';
/** Draws what is in the scene and puts the picture on the page. */
function take(id: string) {
  r.render(scene, cam);
  g.clearRect(0, 0, W, H);
  g.drawImage(r.domElement, 0, 0, W, H);
  const a = document.createElement('a'), img = new Image();
  a.download = `${id}_face.webp`;
  a.href = img.src = small.toDataURL('image/webp', 0.86);
  a.append(img);
  document.body.append(a);
}
for (const id of ids) {
  if (isGuest(id)) {
    const { root, face, update } = await loadGuest(id, r);
    for (let i = 0; i < 60; i++) update(0.02);
    root.rotation.y = Math.PI + YAW * 1.6;
    // The robot moves its root as it walks
    update(0);
    scene.add(root);
    const far = face.tall / 2 / Math.tan((FOV / 2) * Math.PI / 180);
    cam.position.copy(face.at).add(new THREE.Vector3(0, far * 0.06, far));
    cam.lookAt(face.at);
    cam.far = 60;
    cam.updateProjectionMatrix();
    take(id);
    scene.remove(root);
    continue;
  }
  const s = new Soldier(id, 0);
  s.relaxed = 1;
  s.setLight({ up: grey(0.85), side: grey(0.6), down: grey(0.35), sun: 1 });
  for (let i = 0; i < 60; i++) s.update(0.02, { vx: 0, vz: 0, pitch: 0, flags: 0 });
  s.root.rotation.y = Math.PI + YAW;
  scene.add(s.root);
  s.root.updateMatrixWorld(true);
  const head = s.headWorld(new THREE.Vector3());
  cam.position.set(head.x, head.y + 0.03, head.z + 2.75);
  cam.lookAt(head.x, head.y - 0.006 * FOV, head.z);
  take(id);
  s.dispose();
}
Object.assign(window, { out: 1 });
