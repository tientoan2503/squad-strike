// Round specks of light or smoke, drawn in one go. Only for pages of /dev/.
import * as THREE from 'three';
import { OUT } from '../src/effects/glsl';

const VERT = `attribute vec4 tint; attribute float wide; uniform float k; varying vec4 vC;
void main() { vC = tint; vec4 p = modelViewMatrix * vec4(position, 1.); float z = max(.05, -p.z);
  // Drawn half its width nearer, or the wall it sits on would cut it in two.
  p.xyz *= 1. - min(.5, wide * .5 / z); gl_Position = projectionMatrix * p; gl_PointSize = min(wide * k / z, 900.); }`;
const FRAG = (lit: boolean) => `varying vec4 vC;
void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1. || vC.a <= 0.) discard;
  float a = ${lit ? 'pow(1. - d, 1.6)' : 'smoothstep(1., .15, d)'} * vC.a;
  gl_FragColor = ${lit ? 'vec4(mix(vC.rgb, vec3(max(vC.r, max(vC.g, vC.b))), smoothstep(.4, 0., d) * .55) * a, min(1., a * .9))' : 'vec4(vC.rgb, a)'}; ${OUT} }`;

/** Light that also hides a little of what is behind it keeps its colour before a sunlit wall. */
const LIT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

export class Motes {
  readonly points: THREE.Points;
  private p: Float32Array; private c: Float32Array; private w: Float32Array;
  private v: Float32Array; private life: Float32Array; private all: Float32Array; private a: Float32Array; private b: Float32Array; private s: Float32Array; private drag: Float32Array;
  private next = 0;
  private mat: THREE.ShaderMaterial;

  constructor(private n: number, lit: boolean) {
    const f = (k: number) => new Float32Array(n * k);
    this.p = f(3); this.c = f(4); this.w = f(1); this.v = f(3); this.life = f(1); this.all = f(1); this.a = f(1); this.b = f(1); this.s = f(1); this.drag = f(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(this.c, 4));
    g.setAttribute('wide', new THREE.BufferAttribute(this.w, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG(lit), transparent: true, depthWrite: false, ...(lit ? LIT : {}) });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = lit ? 6 : 5;
  }
  /** Pixels of something one metre wide, one metre away. */
  scale(k: number) { this.mat.uniforms.k.value = k; }
  /** life in seconds; a, b: width at the start and the end; s: strength; drag: how fast it slows down. */
  add(p: THREE.Vector3, v: THREE.Vector3, life: number, a: number, b: number, c: THREE.Color, s = 1, drag = 0) {
    const i = (this.next = (this.next + 1) % this.n);
    p.toArray(this.p, i * 3); v.toArray(this.v, i * 3); c.toArray(this.c, i * 4);
    this.life[i] = this.all[i] = life; this.a[i] = a; this.b[i] = b; this.s[i] = s; this.drag[i] = drag;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.all[i] === 0) continue;
      if ((this.life[i] -= dt) <= 0) { this.all[i] = 0; this.c[i * 4 + 3] = 0; this.w[i] = 0; continue; }
      const t = 1 - this.life[i] / this.all[i], slow = Math.exp(-this.drag[i] * dt);
      for (let k = 0; k < 3; k++) { this.v[i * 3 + k] *= slow; this.p[i * 3 + k] += this.v[i * 3 + k] * dt; }
      this.w[i] = this.a[i] + (this.b[i] - this.a[i]) * Math.sqrt(t);
      this.c[i * 4 + 3] = this.s[i] * Math.min(1, t * 30) * (1 - t);
    }
    for (const k of ['position', 'tint', 'wide']) this.points.geometry.attributes[k].needsUpdate = true;
  }
}
