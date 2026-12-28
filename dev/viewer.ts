// The 3D view shared by the dev pages: light, floor and a camera to turn around the figure.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function viewer(view: HTMLElement) {
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  view.prepend(r.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.02, 60), orbit = new OrbitControls(cam, r.domElement);
  scene.background = new THREE.Color(0x6d7880);
  scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight(0xffe6c6, 2.4), grid = new THREE.GridHelper(16, 32, 0x2a3338, 0x55616a);
  sun.position.set(-2, 4, -3);
  // Without a shadow nobody can tell whether a figure touches the floor.
  r.shadowMap.enabled = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 20 });
  sun.position.multiplyScalar(1.8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  floor.receiveShadow = true;
  scene.add(sun, grid, floor);
  cam.position.set(1.4, 1.5, -4.2);
  orbit.target.set(0, 0.95, 0);
  orbit.enableDamping = true;
  orbit.minDistance = 0.3;
  orbit.maxDistance = 15;
  const fit = () => {
    const w = view.clientWidth, h = view.clientHeight;
    r.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(view);
  fit();
  return { r, scene, cam, orbit, grid };
}
