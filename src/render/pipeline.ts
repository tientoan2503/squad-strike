import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { ViewModel } from '../weapons/viewmodel';
import type { Quality } from './quality';

/** Draws the world with the first-person gun on top. Low quality draws straight to the screen; the others go through a buffer with a wider range of light. */
export class Pipeline {
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private main: RenderPass;
  private gun: RenderPass;
  private output = new OutputPass();

  constructor(private renderer: THREE.WebGLRenderer, private quality: Quality, private scene: THREE.Scene, private vm: ViewModel) {
    this.main = new RenderPass(scene, vm.camera);
    this.gun = new RenderPass(vm.scene, vm.camera);
    this.gun.clear = false;
    this.gun.clearDepth = true;
    this.build();
  }
  /** Sets up the passes for the chosen quality. Call `resize` afterwards. */
  build() {
    this.composer?.dispose();
    this.bloom?.dispose();
    this.composer = this.bloom = null;
    const { post, bloom } = this.quality.spec;
    if (!post) return;
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: post }));
    this.composer.addPass(this.main);
    this.composer.addPass(this.gun);
    if (bloom) this.composer.addPass((this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.1)));
    this.composer.addPass(this.output);
  }
  draw(cam: THREE.PerspectiveCamera, arms: boolean) {
    if (this.composer) {
      this.main.camera = cam;
      this.gun.enabled = arms;
      this.composer.render();
      return;
    }
    const r = this.renderer;
    r.setRenderTarget(null);
    r.render(this.scene, cam);
    if (!arms) return;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.vm.scene, this.vm.camera);
    r.autoClear = true;
  }
  /** Fits the buffers and every camera to the window. */
  resize(cameras: THREE.PerspectiveCamera[]) {
    const w = innerWidth, h = innerHeight, k = this.quality.scale;
    this.renderer.setPixelRatio(k);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(k);
    this.composer?.setSize(w, h);
    for (const c of [...cameras, this.vm.camera]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }
}
