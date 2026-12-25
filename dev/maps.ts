// Map viewer for checking the art: /dev/maps.html?id=depot&q=mid, then view([x,y,z],[x,y,z],fov) in the console.
import '@fontsource/big-shoulders-display/900';
import * as THREE from 'three';
import { Quality, type Level } from '../src/render/quality';
import { World } from '../src/world/world';
const p = new URLSearchParams(location.search), r = new THREE.WebGLRenderer({ antialias: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setSize(innerWidth, innerHeight);
document.body.append(r.domElement);
await document.fonts.load('900 100px "Big Shoulders Display"', 'Đội');
const q = new Quality(); q.level = (p.get('q') ?? 'mid') as Level;
const w = new World(r, q), cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 900), t = performance.now();
await w.load(p.get('id') ?? 'depot');
const took = performance.now() - t;
const view = (a: number[], b: number[], fov = 74) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(a[0], a[1], a[2]); cam.lookAt(b[0], b[1], b[2]); cam.updateMatrixWorld(); w.update(cam); r.render(w.scene, cam); w.update(cam); r.render(w.scene, cam); return r.info.render; };
view(w.info.shot.from, w.info.shot.to, w.info.shot.fov);
Object.assign(window, { view, w, r, cam, took, ready: true });
