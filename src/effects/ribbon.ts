import * as THREE from 'three';
import { OUT } from './glsl';

/** A band along any line of points that always turns its flat side to the viewer. The fragment shader sees v.x, -1..1 across it, and v.y, the metres along it. */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private place: THREE.BufferAttribute;
  private at: THREE.BufferAttribute;

  /** paint: sets `vec4 k`, the colour of a spot, from v and the uniforms c (colour) and t (seconds). */
  constructor(private most: number, paint: string, look: THREE.ShaderMaterialParameters = {}) {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < most - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.place = new THREE.BufferAttribute(new Float32Array(most * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.at = new THREE.BufferAttribute(new Float32Array(most * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.place).setAttribute('along', this.at).setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...look,
      vertexShader: 'attribute vec2 along; varying vec2 v; void main(){ v = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 c; uniform float t; void main(){ vec4 k; ${paint} if (k.a < .01) discard; gl_FragColor = k;${OUT}}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 66;
  }
  get uniforms() { return this.mesh.material.uniforms; }

  /** wide: half the width in metres; far away it stays wide enough to be seen. */
  lay(points: ArrayLike<number>[], wide: number, eye: THREE.Vector3) {
    const n = Math.min(this.most, points.length), p = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3();
    let long = 0;
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], q = points[i];
      p.set(q[0], q[1], q[2]);
      way.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      side.copy(eye).sub(p);
      const w = Math.max(wide, side.length() * wide * 0.14);
      side.cross(way).normalize().multiplyScalar(w);
      if (i) long += Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1], q[2] - points[i - 1][2]);
      this.place.setXYZ(i * 2, p.x - side.x, p.y - side.y, p.z - side.z);
      this.place.setXYZ(i * 2 + 1, p.x + side.x, p.y + side.y, p.z + side.z);
      this.at.setXY(i * 2, -1, long);
      this.at.setXY(i * 2 + 1, 1, long);
    }
    this.place.needsUpdate = this.at.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
