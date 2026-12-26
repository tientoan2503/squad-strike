import * as THREE from 'three';

const plain = new THREE.MeshBasicMaterial(), spot = new THREE.WebGLRenderTarget(1, 1);

/** Puts the shapes and pictures of something on the graphics card ahead of time, so that the first sight of it does not stop the game. */
export function preload(renderer: THREE.WebGLRenderer, o: THREE.Object3D) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), old = renderer.getRenderTarget();
  scene.overrideMaterial = plain;
  scene.add(o);
  cam.layers.enableAll();
  o.traverse((m) => {
    if (m instanceof THREE.LOD) m.autoUpdate = false;
    m.visible = true;
    m.frustumCulled = false;
    if (m instanceof THREE.Mesh) for (const mat of [m.material].flat()) for (const v of Object.values(mat)) if (v instanceof THREE.Texture) renderer.initTexture(v);
  });
  renderer.setRenderTarget(spot);
  renderer.render(scene, cam);
  renderer.setRenderTarget(old);
  o.removeFromParent();
}
