import * as THREE from 'three';
import { FOE } from '../core/defs';
import { NOISE, OUT } from './glsl';
import { drumhead } from './textures';

/** Tempo's sound made visible: bars that dance like a waveform, the face of a bronze drum, and paving thrown up by a shock. */
type V3 = [number, number, number];
export interface Ink { tone: number; deep: number }
export const SOUND: Ink = { tone: 0xff7cba, deep: 0xb0185f };
const THREAT: Ink = { tone: FOE, deep: 0x7a1410 };
export const inkOf = (hostile: boolean) => (hostile ? THREAT : SOUND);

const WHOLE = 96;
function bars() {
  const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), seed = new Float32Array(WHOLE * 2);
  g.index = box.index;
  g.setAttribute('position', box.attributes.position);
  for (let i = 0; i < WHOLE; i++) seed.set([(i + 0.5) / WHOLE, ((i * 53) % 17) / 17], i * 2);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 2));
  g.instanceCount = WHOLE;
  return g;
}
const all = bars();
type Row = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
/** wide: radius of a ring, or half the width of a row that bows forward along -z. */
export function row(ring: boolean): Row {
  const m = new THREE.Mesh(all, new THREE.ShaderMaterial({
    uniforms: { wide: { value: 1 }, tall: { value: 1 }, t: { value: 0 }, a: { value: 1 }, tone: { value: new THREE.Color() }, deep: { value: new THREE.Color() } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 seed; uniform float wide, tall, t; varying float y, h;
      void main(){
        float s = seed.x * 6.2831853, x = seed.x * 2. - 1.;
        float beat = abs(sin(s * 5. + t * 11.) * .55 + sin(s * 13. - t * 17.) * .3 + sin(s * 2. + t * 5.) * .3);
        h = tall * (.12 + beat * (.6 + .4 * seed.y)); y = position.y;
        ${ring ? 'vec2 way = vec2(cos(s), sin(s)), at = way * wide; float w = wide * .024 + .008;' : 'vec2 way = normalize(vec2(x * .7, -1.)), at = vec2(x * wide, x * x * wide * .45); float w = wide * .011; h *= 1. - x * x * .55;'}
        vec2 side = vec2(-way.y, way.x), p = at + side * position.x * w + way * position.z * .05;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, position.y * h, p.y, 1.);
      }`,
    fragmentShader: `uniform vec3 tone, deep; uniform float a; varying float y, h;
      void main(){
        float tip = smoothstep(.13, .05, (1. - y) * h);
        gl_FragColor = vec4(mix(mix(tone, deep, smoothstep(0., .75, y)), tone * 1.5, tip), a * max(tip, mix(.92, .3, y)));${OUT}}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 63;
  return m;
}

export interface Ring extends Ink { from: number; to: number; tall: number; dur: number }
/** Rings of bars that run outward and sink into the ground. */
export class Rings {
  private live: (Ring & { m: Row; age: number })[] = [];
  private spare: Row[] = [];
  constructor(private scene: THREE.Scene) {}

  open([x, y, z]: V3, o: Ring) {
    const m = this.spare.pop() ?? row(true), u = m.material.uniforms;
    m.position.set(x, y + 0.02, z);
    u.tone.value.setHex(o.tone).multiplyScalar(1.5);
    u.deep.value.setHex(o.deep);
    this.scene.add(m);
    this.live.push({ ...o, m, age: 0 });
  }
  update(dt: number, eye: THREE.Vector3) {
    this.live = this.live.filter((r) => {
      const k = (r.age += dt) / r.dur, u = r.m.material.uniforms, wide = r.from + (r.to - r.from) * (1 - (1 - Math.min(1, k)) ** 1.6);
      if (k >= 1) { this.retire(r.m); return false; }
      u.t.value = r.age;
      u.wide.value = wide;
      u.tall.value = r.tall * Math.min(1, k * 7) * (1 - k) ** 0.8;
      // A ring that has just left the viewer would stand in front of everything.
      u.a.value = Math.min(1, (1 - k) * 2.5) * Math.min(1, Math.max(0, (Math.abs(Math.hypot(eye.x - r.m.position.x, eye.z - r.m.position.z) - wide) - 0.5) / 1.2));
      return true;
    });
  }
  private retire(m: Row) { m.removeFromParent(); this.spare.push(m); }
  clear() { for (const r of this.live) this.retire(r.m); this.live = []; }
}

/** The face of an old bronze drum on the ground around the real one: its bands turn against each other and light up as each beat runs outward. */
export function face({ tone, deep }: Ink, radius: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: drumhead() }, tone: { value: new THREE.Color(tone).multiplyScalar(1.5) }, deep: { value: new THREE.Color(deep) }, t: { value: 0 }, k: { value: 0 }, since: { value: 9 } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D map; uniform vec3 tone, deep; uniform float t, k, since;
      void main(){
        float r = length(u); if (r > k) discard;
        float turn = t * (r < .39 ? .12 : r < .645 ? -.09 : .05), c = cos(turn), s = sin(turn);
        float ink = textureGrad(map, vec2(u.x * c - u.y * s, u.x * s + u.y * c) * .5 + .5, dFdx(u) * .5, dFdy(u) * .5).r;
        float lit = smoothstep(.34, 0., abs(r - since * 1.35 + .1)) * smoothstep(1.1, .3, since);
        float o = ink * (.6 + .4 * lit) + lit * .14;
        if (o < .01) discard;
        gl_FragColor = vec4(mix(deep, tone, clamp(ink * .2 + lit, 0., 1.)), o);${OUT}}`,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.045;
  m.renderOrder = 60;
  m.name = 'face';
  return m;
}

const ACROSS = 6, APART = 0.92;
/** Broken paving under a strip that runs along -z, in order of distance, so a shorter strip draws fewer of them. */
function paving(reach: number) {
  const g = new THREE.InstancedBufferGeometry(), slab = new THREE.CylinderGeometry(0.62, 0.5, 0.34, 5, 1), rows = Math.floor(reach / APART), seed = new Float32Array(rows * ACROSS * 4), rnd = (i: number) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  g.index = slab.index;
  g.setAttribute('position', slab.attributes.position);
  for (let i = 0; i < rows * ACROSS; i++) seed.set([((i % ACROSS) + 0.5 + (rnd(i) - 0.5) * 0.7) / ACROSS * 2 - 1, 1.3 + (Math.floor(i / ACROSS) + rnd(i + 0.5)) * APART, rnd(i + 0.3), rnd(i + 0.7)], i * 4);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = rows * ACROSS;
  return g;
}
/** front: how far the shock has got. Slabs leap as it passes under them and fall back into place. */
export function slabs(reach: number, half: number, tone: number) {
  const m = new THREE.Mesh(paving(reach), new THREE.ShaderMaterial({
    uniforms: { front: { value: -1 }, wide: { value: half * 0.92 }, tone: { value: new THREE.Color(tone).multiplyScalar(1.7) } },
    vertexShader: `attribute vec4 seed; uniform float front, wide; varying vec3 at; varying float low, up;
      void main(){
        float past = front - seed.y, k = smoothstep(-.1, .9, past) * (1. - smoothstep(1.4, 5.5 + seed.z * 2., past)), mid = 1. - seed.x * seed.x * .65;
        float yaw = seed.z * 6.28, lean = (.25 + .5 * seed.w) * k, c = cos(yaw), s = sin(yaw);
        vec3 p = position; p.xz *= .62 + .5 * seed.w; p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
        p = vec3(p.x, p.y * cos(lean) + p.z * sin(lean), p.z * cos(lean) - p.y * sin(lean));
        up = k; low = position.y;
        p += vec3(seed.x * wide, -.2 + k * mid * (.45 + .75 * seed.z), -seed.y);
        at = (modelMatrix * vec4(p, 1.)).xyz; gl_Position = k < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform vec3 tone; varying vec3 at; varying float low, up; ${NOISE}
      void main(){
        vec3 f = normalize(cross(dFdx(at), dFdy(at))); float lit = dot(f, normalize(vec3(.4, .8, .45))) * .5 + .5, top = step(.75, abs(f.y));
        float dab = n(at.xz * 5. + at.y * 3.) * .6 + n(at.xz * vec2(17., 9.)) * .4;
        vec3 c = mix(vec3(.075, .055, .045), mix(vec3(.3, .23, .17), vec3(.62, .52, .4), dab), smoothstep(.25, .9, lit)) * mix(.62, 1., top);
        gl_FragColor = vec4(mix(c, tone * (.6 + .5 * dab), smoothstep(-.03, -.12, low + (dab - .5) * .12) * up * .95), 1.);${OUT}}`,
  }));
  m.frustumCulled = false;
  return m;
}

/** The ground a shock wave crosses. Ahead of it runs a waveform between two bright edges, behind it the ground is torn and cools down. */
export const trackMat = () => new THREE.ShaderMaterial({
  uniforms: { tone: { value: new THREE.Color() }, deep: { value: new THREE.Color() }, t: { value: 0 }, k: { value: 0 }, front: { value: -1 }, a: { value: 1 }, wide: { value: 1 }, far: { value: 1 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5,
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 u; uniform vec3 tone, deep; uniform float t, k, front, a, wide, far; ${NOISE}
    float zig(float y, float f){ return abs(fract(y * f) * 2. - 1.) - .5; }
    void main(){
      vec2 p = vec2((u.x - .5) * wide * 2., u.y * far); if (p.y > k * far) discard;
      float edge = wide - abs(p.x), end = k * far - p.y, o = smoothstep(.13, .08, edge) + smoothstep(1.3, 0., edge) * .22 + smoothstep(.2, .12, end) + smoothstep(2.4, 0., end) * .25, l = 1.;
      if (p.y > front) {
        float loud = .3 + .7 * abs(sin(p.y * .41 + t * 3.) * sin(p.y * .23 - t * 1.7)), w = wide * .62 * loud * sin(p.y * 2.3 - t * 14.);
        o += smoothstep(.1, .04, abs(p.x - w)) + smoothstep(.07, .03, abs(p.x + w * .7)) * .6 + step(abs(p.x), abs(w)) * .12;
      } else {
        float back = front - p.y, hot = smoothstep(9., .5, back), x = p.x + zig(p.y, .31) * 1.1 + zig(p.y, .83) * .5 + zig(p.y, 2.1) * .16;
        float gap = min(abs(x), min(abs(x - 1.1 - zig(p.y, .52) * 1.3), abs(x + 1.2 + zig(p.y + .7, .47) * 1.3)) + .05), open = .15 * (.5 + n(p * 1.7)) * mix(.35, 1., hot);
        float rift = smoothstep(open, open - .06, gap);
        o = o * hot * .6 + rift + smoothstep(.6, 0., gap) * .4 * hot; l = mix(-.4, 1., hot) * smoothstep(open, 0., gap) + (1. - rift) * hot;
      }
      gl_FragColor = vec4(l < 0. ? vec3(.13, .085, .06) : mix(deep, tone, l), min(1., o) * a);${OUT}}`,
});
