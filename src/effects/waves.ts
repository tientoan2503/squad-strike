import * as THREE from 'three';
import { GLOOM, QUAKE } from '../core/defs';
import type { Msg } from '../net/net';
import type { Fx } from './fx';
import { NOISE, OUT } from './glsl';
import { SOUND, inkOf, row, slabs, trackMat, type Ink } from './sound';

/** Things that roll across the field and straight through its walls: Shade's tide of darkness and Tempo's shock wave. */
type V3 = [number, number, number];

const tideMat = () => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 } }, transparent: true, side: THREE.DoubleSide,
  // The outline of a breaking wave: a long back that rises to a crest, curls over and hangs above whoever stands before it.
  vertexShader: `uniform float t, k; varying vec2 u; varying float lip; ${NOISE}
    void main(){
      u = uv; float x = position.x, v = uv.y, w = 1. - v, side = x * x * x * x;
      float swell = k * (1. - side * .7) * (.86 + .22 * n(vec2(x * 2.2 + 5., t * 1.6)));
      lip = v + (n(vec2(x * 9., t * 2.2)) - .5) * .22;
      vec2 a = vec2(3., 0.), b = vec2(1.1, .1), c = vec2(.5, 1.42), d = vec2(-1.5, .62);
      vec2 p = a * w * w * w + b * 3. * w * w * v + c * 3. * w * v * v + d * v * v * v;
      p.x += x * x * 1.3 + (n(vec2(x * 7., t * 3.)) - .5) * .5 * v;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(x * ${GLOOM.half.toFixed(2)}, max(0., p.y * ${(GLOOM.tall * 0.92).toFixed(2)} * swell), p.x, 1.);
    }`,
  fragmentShader: `uniform float t, k; varying vec2 u; varying float lip; ${NOISE}
    void main(){
      if (lip > .97) discard;
      // Water torn into strands: each one runs up the back and over the crest at its own pace.
      float bend = u.x * 20. + n(vec2(u.x * 11., 3.)) * 7. + n(vec2(u.x * 6., u.y * 3. - t * 1.6)) * 4., i = floor(bend), x = abs(fract(bend) - .5) * 2.;
      float run = n(vec2(i * 3.7, u.y * 4.5 - t * (2.2 + h(vec2(i, 2.)) * 2.4))), strand = smoothstep(.62, .5, x + (1. - run) * 1.25);
      vec3 c = mix(vec3(.018, .008, .05), vec3(.075, .034, .2), smoothstep(.5, .6, n(vec2(bend * .35, u.y * 4. - t * 2.4))));
      c = mix(c, mix(vec3(.2, .1, .56), vec3(.5, .3, 1.15), smoothstep(.5, .8, run)), strand);
      c *= mix(.6, 1.3, u.y) * (.8 + .4 * n(vec2(bend * 1.7, u.y * 13. - t * 5.)));
      c = mix(c, vec3(1.05, .82, 1.8), smoothstep(.925, .94, lip + strand * .035));
      float a = smoothstep(0., .12, u.y - n(vec2(u.x * 14., t)) * .12) * smoothstep(0., .03, u.x) * smoothstep(1., .97, u.x);
      if (a * k < .02) discard;
      gl_FragColor = vec4(c, a * k * .96);${OUT}}`,
});
const sheet = new THREE.PlaneGeometry(2, 1, 40, 26);

/** The front of the darkness, rolling along -z of its group: one breaking wave with a lower one on its heels. */
export function inkFront() {
  const g = new THREE.Group();
  for (const [back, size] of [[0, 1], [2.1, 0.72]]) {
    const m = new THREE.Mesh(sheet, tideMat());
    m.position.z = back;
    m.scale.setScalar(size);
    m.renderOrder = 64;
    m.frustumCulled = false;
    m.userData.shared = true;
    g.add(m);
  }
  return g;
}
/** Where the darkness has got to, seconds after it set out. */
export const inkAt = (e: { x: number; z: number; yaw: number }, s: number) => { const d = Math.min(GLOOM.reach, s * GLOOM.speed); return [e.x - Math.sin(e.yaw) * d, e.z - Math.cos(e.yaw) * d]; };

type Track = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
interface Quake extends Ink { track: Track; crest: ReturnType<typeof row>; slabs: ReturnType<typeof slabs>; from: V3; yaw: number; half: number; reach: number; born: number; done: number }
/** Metres between two places where the ground jumps, and seconds until the torn ground is gone. */
const STEP = 3, COOL = 1.4;
const unit = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
const ahead = (q: { from: V3; yaw: number }, d: number): V3 => [q.from[0] - Math.sin(q.yaw) * d, q.from[1], q.from[2] - Math.cos(q.yaw) * d];

/** Tempo's shock wave: a waveform on the ground shows where it will pass, then a row of dancing bars rolls over it and throws up the paving. */
export class Quakes {
  private live: Quake[] = [];
  private sight: Track | null = null;
  constructor(private scene: () => THREE.Scene, private fx: Fx, private now: () => number) {}

  private track({ tone, deep }: Ink): Track {
    const m = new THREE.Mesh(unit, trackMat()), u = m.material.uniforms;
    m.renderOrder = 61;
    u.tone.value.setHex(tone).multiplyScalar(1.6);
    u.deep.value.setHex(deep);
    return m;
  }
  private lie(m: Track, from: V3, yaw: number, half: number, reach: number) {
    m.position.set(from[0], from[1] + 0.09, from[2]);
    m.rotation.y = yaw;
    m.scale.set(half * 2, 1, reach);
    m.material.uniforms.wide.value = half;
    m.material.uniforms.far.value = reach;
  }
  /** One of each part, so the graphics card prepares them before the fight. */
  sample() { return new THREE.Group().add(this.track(SOUND), row(false), slabs(QUAKE.near, QUAKE.half, SOUND.tone)); }
  /** Shows where a wave would go while its key is held. null: no longer. */
  aim(from: V3 | null, yaw: number, half: number, reach: number) {
    if (!from) { this.sight?.removeFromParent(); return; }
    const m = (this.sight ??= this.track(SOUND)), u = m.material.uniforms;
    u.k.value = 1;
    u.a.value = 0.8;
    u.t.value = this.now() / 1000 % 100;
    this.lie(m, from, yaw, half, reach);
    this.scene().add(m);
  }
  add(m: Msg, hostile: boolean) {
    const ink = inkOf(hostile), q: Quake = { track: this.track(ink), crest: row(false), slabs: slabs(m.reach, m.half, ink.tone), from: m.p, yaw: m.yaw, half: m.half, reach: m.reach, born: this.now(), done: 0, ...ink }, u = q.crest.material.uniforms;
    this.lie(q.track, m.p, m.yaw, m.half, m.reach);
    u.wide.value = m.half;
    u.tone.value.setHex(ink.tone).multiplyScalar(1.6);
    u.deep.value.setHex(ink.deep);
    q.slabs.position.fromArray(m.p);
    q.slabs.rotation.y = q.crest.rotation.y = m.yaw;
    this.scene().add(q.track, q.crest, q.slabs);
    this.live.push(q);
  }
  update(eye: THREE.Vector3, onRoll: (at: { x: number; y: number; z: number }) => void) {
    this.live = this.live.filter((q) => {
      const s = (this.now() - q.born - QUAKE.delay) / 1000, front = s * QUAKE.speed, over = s - q.reach / QUAKE.speed, u = q.track.material.uniforms, c = q.crest.material.uniforms;
      u.t.value = c.t.value = this.now() / 1000 % 100;
      u.k.value = Math.min(1, (this.now() - q.born) / (QUAKE.delay * 0.6));
      u.front.value = q.slabs.material.uniforms.front.value = front;
      u.a.value = Math.min(1, Math.max(0, 1 - over / COOL) * 2);
      q.crest.position.fromArray(ahead(q, Math.min(q.reach, Math.max(0, front))));
      // The bars shiver on the spot before they set off.
      c.tall.value = s < 0 ? 0.5 * (1 + s / (QUAKE.delay / 1000)) : over > 0 ? QUAKE.tall * 0.8 * Math.max(0, 1 - over * 5) : QUAKE.tall * Math.min(0.8, 0.2 + front * 0.12);
      c.a.value = Math.min(1, Math.max(0, 1 - over * 5));
      const steps = Math.ceil(q.reach / STEP);
      for (; q.done < steps && front > q.done * (q.reach / steps); q.done++) this.jump(q, ahead(q, (q.done + 0.5) * (q.reach / steps)), eye, onRoll);
      if (over < COOL) return true;
      this.drop(q);
      return false;
    });
  }
  private jump(q: Quake, at: V3, eye: THREE.Vector3, onRoll: (at: { x: number; y: number; z: number }) => void) {
    const { fx } = this;
    if (!q.done) fx.sweeps.run({ at: q.from, yaw: q.yaw, half: q.half + 0.6, reach: q.reach + 2, speed: QUAKE.speed, tone: q.tone, trail: 7, glow: 1.8 });
    fx.pieces.throw('chip', [at[0], at[1] + 0.2, at[2]], { n: 10, tone: 0x8f7a62, size: 0.3, life: 0.9, out: 3, up: 7.5, grav: 18, from: q.half * 0.8 });
    fx.pieces.throw('chip', [at[0], at[1] + 0.2, at[2]], { n: 6, tone: q.tone, size: 0.13, life: 0.7, out: 2, up: 9, grav: 14, from: q.half * 0.8, glow: 1.7 });
    fx.dust(at, 7, 2.4);
    fx.light([at[0], at[1] + 0.9, at[2]], q.tone, 34, 7);
    fx.shake = Math.max(fx.shake, 0.75 * (1 - Math.hypot(eye.x - at[0], eye.z - at[2]) / 9));
    if (q.done % 2 === 0) onRoll({ x: at[0], y: at[1], z: at[2] });
  }
  private drop(q: Quake) { for (const m of [q.track, q.crest, q.slabs]) { m.removeFromParent(); m.material.dispose(); } q.slabs.geometry.dispose(); }
  clear() { for (const q of this.live) this.drop(q); this.live = []; this.sight?.removeFromParent(); }
}
