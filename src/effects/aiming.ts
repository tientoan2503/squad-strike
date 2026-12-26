import * as THREE from 'three';
import { SPAN, aimed, flight, floorAt } from '../../shared/aim.js';
import { PROJ, WIRE } from '../core/defs';
import { OUT } from './glsl';
import { Ribbon } from './ribbon';

/** Shows where something will come down for as long as its key is held: the way it flies, and the ground it will cover. */
type V3 = [number, number, number];
export interface Aim {
  id: string; o: V3; d: V3; yaw: number; reach?: number;
  /** Places it will strike instead of the one that is looked at. */
  prey?: V3[];
  /** The ground tears open along the whole way, one patch every so many metres. */
  gap?: number;
}

const TONE = new THREE.Color(0x9ff0ff), WARM = new THREE.Color(0xffd45a);
const flatMat = (paint: string) => new THREE.ShaderMaterial({
  uniforms: { c: { value: TONE.clone() }, t: { value: 0 }, r: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6,
  vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 u; uniform vec3 c; uniform float t, r; void main(){ float o = 0., b = 1.; ${paint} if (o < .01) discard; gl_FragColor = vec4(mix(vec3(.01, .07, .1), c * 1.5, b), o);${OUT}}`,
});
/** A clean circle with four marks turning inside it and a dot in the middle. The dark rim keeps it readable on pale ground. */
const RING = `float l = length(u) * r, w = .05 + r * .008, a = atan(u.y, u.x) + t * .5;
  float d = abs(l - r + w * 2.), core = smoothstep(w, w * .6, d), rim = smoothstep(w * 2., w * 1.4, d);
  core = max(core, step(abs(l - r * .84), r * .05) * step(.86, cos(a * 4.)));
  core = max(core, smoothstep(.16, .12, l));
  o = max(core, max(rim * .6, step(l, r) * .08)); b = max(core, 1. - rim);`;
const BAR = 'o = step(.3, fract(u.x * 9.)) * .95;';
const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export class Aiming {
  private path = new Ribbon(260, `float d = fract(v.y * .8 - t * 2.4), e = 1. - abs(v.x);
    k = vec4(mix(vec3(.01, .07, .1), c * 1.7, smoothstep(.3, .55, e)), mix(.6, 1., smoothstep(.3, .55, e)) * smoothstep(0., .2, e) * mix(.35, 1., step(.4, d)) * smoothstep(.4, 1.8, v.y));`);
  private rings: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private bar = new THREE.Mesh(plane, flatMat(BAR));
  /** Seen through walls, for places the thrower cannot see. */
  private dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: TONE.clone().multiplyScalar(1.5), depthTest: false, transparent: true, opacity: 0.9 }));
  private group = new THREE.Group();

  constructor(private scene: () => THREE.Scene, private now: () => number) {
    this.dot.renderOrder = 67;
    this.group.add(this.path.mesh, this.bar, this.dot);
  }
  /** One of each part, so that the graphics card has them ready. */
  sample() { this.ring(0); return new THREE.Group().add(this.path.mesh.clone(), this.bar.clone(), this.rings[0].clone(), this.dot.clone()); }

  private ring(i: number) {
    const m = (this.rings[i] ??= new THREE.Mesh(plane, flatMat(RING)));
    m.renderOrder = 65;
    if (!m.parent) this.group.add(m);
    return m;
  }
  /** Returns the point it leads to. null hides everything. */
  show(a: Aim | null, eye: THREE.Vector3): V3 | null {
    if (!a) { this.group.removeFromParent(); return null; }
    const t = (this.now() / 1000) % 1000, flies = !!PROJ[a.id], spots: V3[] = [];
    let end: V3;
    if (flies) {
      const f = flight(a.id, a.o, a.d);
      end = f.stops[0] as V3;
      // Starts beside the hand, so the band does not run straight into the eyes.
      const s = Math.sin(a.yaw), c = Math.cos(a.yaw), n = Math.min(12, f.path.length);
      const path = f.path.map(([x, y, z], i) => { const k = Math.max(0, 1 - i / n) ** 2; return [x + c * 0.22 * k, y - 0.24 * k, z - s * 0.22 * k]; });
      this.path.lay(path, 0.045, eye);
      this.path.uniforms.t.value = t;
      this.path.uniforms.c.value.copy(TONE);
      for (const [x, y, z] of f.stops) spots.push([x, floorAt(x, y + 0.1, z), z]);
    } else {
      const at = aimed(a.o, a.d, a.reach!, a.id);
      end = [at.x, at.y, at.z];
      if (a.gap) {
        const l = Math.hypot(at.x - a.o[0], at.z - a.o[2]), steps = Math.max(1, Math.ceil(l / a.gap));
        for (let i = 1; i <= steps; i++) { const k = i / steps, x = a.o[0] + (at.x - a.o[0]) * k, z = a.o[2] + (at.z - a.o[2]) * k; spots.push([x, floorAt(x, a.o[1] + (at.y - a.o[1]) * k, z), z]); }
      } else spots.push(...(a.prey?.length ? a.prey : [end]));
    }
    this.path.mesh.visible = flies;
    this.dot.position.set(...(a.prey?.[0] ?? end));
    this.dot.position.y += 0.18;
    this.dot.scale.setScalar(Math.max(1, eye.distanceTo(this.dot.position) * 0.07));
    this.dot.rotation.y = t * 2;
    const wire = a.id === 'wire', r = (SPAN as Record<string, number>)[a.id] ?? 1;
    this.bar.visible = wire;
    if (wire) {
      this.bar.position.set(end[0], end[1] + WIRE.high, end[2]);
      this.bar.rotation.y = a.yaw;
      this.bar.scale.set(WIRE.span * 2, 1, 0.09);
    }
    spots.forEach(([x, y, z], i) => {
      const m = this.ring(i), u = m.material.uniforms;
      m.position.set(x, y + 0.06 + i * 0.002, z);
      m.scale.set(r * 2, 1, r * 2);
      u.r.value = r;
      u.t.value = t;
      u.c.value.copy(a.prey?.length ? WARM : TONE);
    });
    this.rings.forEach((m, i) => { m.visible = !wire && i < spots.length; });
    if (this.group.parent !== this.scene()) this.scene().add(this.group);
    return end;
  }
}
