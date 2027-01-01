import * as THREE from 'three';
import { bottomAt, clear, sight, topAt, type Box } from '../../shared/map.js';
import { faceOf } from '../../shared/shapes.js';
import { Growths } from './growths';
import { Marks } from './marks';
import { Pieces } from './pieces';
import { Rings, row } from './sound';
import { Sweeps } from './sweeps';
import { flash, puffs, softDot } from './textures';

const MAX = 2600;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type V3 = [number, number, number];

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; grav: number; drag: number; r: number; g: number; b: number; a: number; add: number; spin: number }

/** Direction the closest surface faces at a point on the map, no further than `reach` from it. from: the side it is seen from, for thin sheets. sways: the surface moves, so nothing can be left on it. */
export function normalAt(p: V3, reach = 0.03, from?: THREE.Vector3): THREE.Vector3 & { sways?: boolean } {
  const n: THREE.Vector3 & { sways?: boolean } = new THREE.Vector3(0, 1, 0);
  let best = p[1] < reach ? p[1] : reach;
  const { boxes, objects } = sight();
  for (const b of boxes) {
    if (b.cuts || b.ramp?.[0] === 'd') { best = slanted(b, p, best, n); continue; }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const slope = i === 1 && s > 0 ? b.ramp : undefined;
      const off = Math.abs(p[i] - (slope ? topAt(b, p[0], p[2]) : s < 0 ? b.min[i] : b.max[i]));
      if (off >= best || ![0, 1, 2].every((j) => j === i || (p[j] >= b.min[j] - 0.03 && p[j] <= b.max[j] + 0.03))) continue;
      best = off;
      n.set(0, 0, 0).setComponent(i, s);
      if (!slope) continue;
      const j = slope[0] === 'x' ? 0 : 2;
      n.setComponent(j, (slope[1] - slope[2]) / (b.max[j] - b.min[j])).normalize();
    }
  }
  // What moves may have gone on a little since the shot; what stands still comes first.
  type Thing = { own: { w?: unknown } | null };
  const still = objects.filter((b: Thing) => !b.own!.w), swaying = objects.filter((b: Thing) => b.own!.w);
  for (const b of [...still, ...swaying]) {
    const f = faceOf(p, b, b.own!.w && best === reach ? 0.25 : best);
    if (!f) continue;
    best = Math.min(best, f.off);
    n.sways = f.sways;
    n.set(f.n[0], f.n[1], f.n[2]);
    if (from && n.dot(from) < n.x * p[0] + n.y * p[1] + n.z * p[2]) n.negate();
  }
  return n;
}
/** The same for a box with slanting sides or a slanting slope; writes to n and returns how far the face is. */
function slanted(b: Box, p: V3, best: number, n: THREE.Vector3) {
  const under = bottomAt(b, p[0], p[2]), v = b.vault, j = v ? (v[1] - v[0]) / (v[5] - v[4]) : 0;
  if (clear(b, p[0], p[2], 0.03) || p[1] < under - 0.03 || p[1] > topAt(b, p[0], p[2]) + 0.03) return best;
  const face = (off: number, x: number, y: number, z: number) => { if (Math.abs(off) < best) { best = Math.abs(off); n.set(x, y, z).normalize(); } };
  const [, lo, hi, a, c, from, to] = (b.ramp ?? []) as number[], k = b.ramp ? (lo - hi) / (to - from) : 0;
  face(p[1] - topAt(b, p[0], p[2]), k ? a * k : 0, 1, k ? c * k : 0);
  face(p[1] - under, v ? v[2] * j : 0, -1, v ? v[3] * j : 0);
  face(p[0] - b.min[0], -1, 0, 0); face(p[0] - b.max[0], 1, 0, 0);
  face(p[2] - b.min[2], 0, 0, -1); face(p[2] - b.max[2], 0, 0, 1);
  for (const [x, z, d] of b.cuts ?? []) face(x * p[0] + z * p[2] - d, x, 0, z);
  return best;
}

/** The streak of a bullet: from a along d for len metres, `at` being how far its tip has come. */
export interface Streak { m: THREE.Mesh; to: V3; a: THREE.Vector3; d: THREE.Vector3; len: number; at: number }

export class Fx {
  private sparks: Spark[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private info = new Float32Array(MAX * 3);
  private mat: THREE.ShaderMaterial;
  private tracers: Streak[] = [];
  private free: THREE.Mesh[] = [];
  private holes: THREE.InstancedMesh;
  private hole = 0;
  private lights: { l: THREE.PointLight; k: number; fade: number }[] = [];
  private flashes: { s: THREE.Sprite; t: number }[] = [];
  private spare: THREE.Sprite[] = [];
  private blobs: THREE.InstancedMesh;
  readonly flashTex = flash();
  readonly marks: Marks;
  readonly pieces: Pieces;
  readonly growths: Growths;
  readonly rings: Rings;
  readonly sweeps = new Sweeps();
  shake = 0;

  constructor(private scene: THREE.Scene) {
    this.marks = new Marks(scene);
    this.pieces = new Pieces(scene);
    this.growths = new Growths(scene);
    this.rings = new Rings(scene);
    const attr = (n: string, a: Float32Array, k: number) => this.geo.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
    attr('position', this.pos, 3);
    attr('tint', this.col, 4);
    attr('info', this.info, 3);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffs() }, scale: { value: 600 } },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 tint; attribute vec3 info; varying vec4 c; varying vec3 k; uniform float scale;
        void main(){ c = tint; k = vec3(info.y, info.z, step(.24, info.x)); vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_PointSize = min(info.x * scale / max(.1,-p.z), 500.); }`,
      fragmentShader: `uniform sampler2D map; varying vec4 c; varying vec3 k;
        void main(){
          vec2 p = gl_PointCoord - .5; float s = sin(k.y), o = cos(k.y);
          vec2 t = texture2D(map, mat2(o, s, -s, o) * p + .5).rg;
          float a = mix(t.r, t.g, k.z) * c.a; if (a < .004) discard;
          gl_FragColor = vec4(c.rgb * a, a * (1. - k.x));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(this.geo, this.mat);
    pts.frustumCulled = false;
    pts.renderOrder = 66;
    scene.add(pts);

    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, 'rgba(8,8,8,1)');
    gr.addColorStop(0.35, 'rgba(20,18,16,.9)');
    gr.addColorStop(1, 'rgba(60,55,50,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 160);
    this.holes.frustumCulled = false;
    this.holes.count = 0;
    this.holes.renderOrder = 61;
    scene.add(this.holes);

    // Soft dark patches that seat people on the ground, sun or no sun.
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot(), color: 0, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 24);
    this.blobs.frustumCulled = false;
    this.blobs.count = 0;
    this.blobs.renderOrder = 60;
    scene.add(this.blobs);

    // A fixed set of lights: adding lights at run time would force every shader to recompile.
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 16, 1.6);
      scene.add(l);
      this.lights.push({ l, k: 0, fade: 10 });
    }
  }

  /** Lights of shots and explosions, for the map's own shader. */
  get lamps() { return this.lights.map((x) => x.l); }
  /** feet: positions with the height of the ground below them. */
  shade(feet: { x: number; y: number; z: number; g: number }[]) {
    const m = this.blobs.instanceMatrix.array as Float32Array;
    let n = 0;
    for (const f of feet) {
      const k = Math.max(0, 1 - (f.y - f.g) / 3) * 1.15;
      if (k <= 0 || n >= 24) continue;
      m.fill(0, n * 16, n * 16 + 16);
      m[n * 16] = m[n * 16 + 5] = m[n * 16 + 10] = k;
      m[n * 16 + 12] = f.x; m[n * 16 + 13] = f.g + 0.02; m[n * 16 + 14] = f.z; m[n * 16 + 15] = 1;
      n++;
    }
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
  }
  resize(h: number, fov: number) { this.mat.uniforms.scale.value = h / (2 * Math.tan((fov * Math.PI) / 360)); }

  clear() {
    this.marks.clear();
    this.pieces.clear();
    this.growths.clear();
    this.rings.clear();
    this.sweeps.clear();
    this.sparks = [];
    this.holes.count = 0;
    this.hole = 0;
    for (const t of this.tracers) this.retire(t.m);
    this.tracers = [];
    this.blobs.count = 0;
    this.geo.setDrawRange(0, 0);
    for (const s of this.lights) s.l.intensity = 0;
    for (const f of this.flashes) { f.s.removeFromParent(); this.spare.push(f.s); }
    this.flashes = [];
    this.shake = 0;
  }

  spark(o: Partial<Spark>) {
    if (this.sparks.length >= MAX) this.sparks.shift();
    this.sparks.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 0.5, size: 0.1, grow: 0, grav: 0, drag: 0, r: 1, g: 1, b: 1, a: 1, add: 0, spin: Math.random() * 6.3, ...o });
  }
  light(p: V3, color: number, power: number, fade = 10) {
    const s = this.lights.reduce((a, b) => (b.l.intensity < a.l.intensity ? b : a));
    s.l.position.set(...p);
    s.l.color.setHex(color);
    s.l.intensity = power;
    s.fade = fade;
  }

  tracer(from: THREE.Vector3, to: V3, color = 0xffd890): Streak | undefined {
    if (from.distanceTo(new THREE.Vector3(...to)) < 1.5) return;
    const m = this.free.pop() ?? new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    (m.material as THREE.MeshBasicMaterial).color.setHex(color).multiplyScalar(2.2);
    m.renderOrder = 64;
    this.scene.add(m);
    const t: Streak = { m, to, a: new THREE.Vector3(), d: new THREE.Vector3(), len: 0, at: 0 };
    this.lead(t, from);
    this.tracers.push(t);
    return t;
  }
  /** Lets a streak come from somewhere else, and end where it did. */
  lead(t: Streak, from: THREE.Vector3) {
    t.a.copy(from);
    t.len = t.d.set(...t.to).sub(from).length() || 1e-3;
    t.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.d.divideScalar(t.len));
    this.stretch(t);
  }
  private stretch({ m, a, d, len, at }: Streak) {
    const tail = Math.min(len, Math.max(0, at - 7)), head = Math.min(len, at);
    m.scale.z = Math.max(0.05, head - tail);
    m.position.copy(a).addScaledVector(d, (head + tail) / 2);
  }
  private retire(m: THREE.Mesh) { m.removeFromParent(); this.free.push(m); }

  impact(p: V3, from: THREE.Vector3) {
    const n = normalAt(p, 0.03, from), q = new THREE.Object3D();
    q.position.set(...p).addScaledVector(n, 0.012);
    q.lookAt(q.position.clone().add(n));
    q.rotateZ(Math.random() * 6);
    q.updateMatrix();
    // A hole on something that moves would soon hang in the air.
    if (!n.sways) {
      this.holes.setMatrixAt(this.hole % 160, q.matrix);
      this.holes.instanceMatrix.needsUpdate = true;
      this.holes.count = Math.min(160, ++this.hole);
    }
    const near = from.distanceTo(q.position) < 40 ? 1 : 0.5;
    for (let i = 0; i < 5 * near; i++) this.spark({ x: p[0], y: p[1], z: p[2], vx: n.x * rnd(0.6, 2) + rnd(-0.6, 0.6), vy: n.y * rnd(0.6, 2) + rnd(-0.2, 0.9), vz: n.z * rnd(0.6, 2) + rnd(-0.6, 0.6), max: rnd(0.3, 0.7), size: 0.12, grow: 0.7, drag: 3, r: 0.62, g: 0.58, b: 0.52, a: 0.5 });
    for (let i = 0; i < 4 * near; i++) this.spark({ x: p[0], y: p[1], z: p[2], vx: n.x * 3 + rnd(-2.5, 2.5), vy: n.y * 3 + rnd(-0.5, 3), vz: n.z * 3 + rnd(-2.5, 2.5), max: rnd(0.12, 0.3), size: 0.035, grav: 12, r: 3, g: 1.9, b: 0.8, add: 1 });
  }
  /** Sparks where armour or energy is struck. */
  strike(p: V3, color = 0xffc070, n = 8) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) this.spark({ x: p[0], y: p[1], z: p[2], vx: rnd(-3, 3), vy: rnd(-1, 3.5), vz: rnd(-3, 3), max: rnd(0.12, 0.34), size: 0.05, grav: 9, r: c.r * 3, g: c.g * 3, b: c.b * 3, add: 1 });
  }
  private flash() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2.4, 2, 1.5) }));
    s.renderOrder = 63;
    return s;
  }
  /** One of each kind of effect, so the graphics card prepares them before the fight. */
  sample() { return new THREE.Group().add(this.flash(), this.marks.sample(), this.growths.sample(), row(true)); }
  muzzle(p: THREE.Vector3, size = 0.5) {
    const s = this.spare.pop() ?? this.flash();
    s.material.rotation = Math.random() * 6;
    s.position.copy(p);
    s.scale.setScalar(size * rnd(0.8, 1.2));
    this.scene.add(s);
    this.flashes.push({ s, t: 0 });
    this.light([p.x, p.y, p.z], 0xffb060, 14, 26);
  }
  /** Thin smoke leaving a barrel along `dir`. */
  wisp(p: THREE.Vector3, dir: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      const v = rnd(0.5, 1.6);
      this.spark({ x: p.x, y: p.y, z: p.z, vx: dir.x * v + rnd(-0.15, 0.15), vy: dir.y * v + rnd(0.1, 0.45), vz: dir.z * v + rnd(-0.15, 0.15), max: rnd(0.35, 0.8), size: 0.16, grow: 0.4, drag: 3, r: 0.5, g: 0.5, b: 0.5, a: 0.045 });
    }
  }
  /** Earth thrown up from the ground. */
  dust(p: V3, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, r = rnd(0.5, 2);
      this.spark({ x: p[0] + Math.cos(a) * r, y: p[1] + 0.1, z: p[2] + Math.sin(a) * r, vx: Math.cos(a) * speed, vy: rnd(1, 4), vz: Math.sin(a) * speed, max: 0.9, size: 0.5, grow: 1.4, drag: 3, r: 0.42, g: 0.39, b: 0.34, a: 0.5 });
    }
  }
  smoke(p: V3, n: number, k: number, lum = 0.18) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, s = rnd(0.5, 4) * k;
      this.spark({ x: p[0], y: p[1] + 0.3, z: p[2], vx: Math.cos(a) * s, vy: rnd(0.6, 3.4) * k, vz: Math.sin(a) * s, max: rnd(0.8, 1.6), size: rnd(0.8, 1.6) * k, grow: 1.2, drag: 2.4, r: lum, g: lum, b: lum, a: 0.5 });
    }
  }
  /** Shakes the view of anyone near a blast. */
  jolt(p: V3, r: number, eye: THREE.Vector3) { this.shake = Math.max(this.shake, Math.max(0, 1 - Math.hypot(eye.x - p[0], eye.y - p[1], eye.z - p[2]) / 26) * 0.26 * r); }

  update(dt: number, eye: THREE.Vector3) {
    this.marks.update(dt, eye);
    this.pieces.update(dt, eye);
    this.growths.update(dt, eye);
    this.rings.update(dt, eye);
    this.sweeps.update(dt);
    let n = 0;
    const keep: Spark[] = [];
    for (const s of this.sparks) {
      s.life += dt;
      if (s.life >= s.max) continue;
      const dr = Math.exp(-s.drag * dt);
      s.vx *= dr; s.vz *= dr; s.vy = s.vy * dr - s.grav * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < 0.02 && s.grav) { s.y = 0.02; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; }
      s.size += s.grow * dt;
      const k = 1 - s.life / s.max, i = n++;
      this.pos.set([s.x, s.y, s.z], i * 3);
      this.col.set([s.r, s.g, s.b, s.a * Math.min(1, k * 1.6) * Math.min(1, s.life * 30)], i * 4);
      this.info.set([s.size, s.add, s.spin + s.life * (s.spin > 3 ? 0.7 : -0.7)], i * 3);
      keep.push(s);
    }
    this.sparks = keep;
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'tint', 'info']) {
      const a = this.geo.attributes[k] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = n > 0;
    }

    this.tracers = this.tracers.filter((t) => {
      t.at += dt * 260;
      if (t.at - 7 >= t.len) { this.retire(t.m); return false; }
      this.stretch(t);
      return true;
    });
    for (const s of this.lights) s.l.intensity *= Math.exp(-s.fade * dt);
    this.flashes = this.flashes.filter((f) => {
      f.t += dt;
      if (f.t < 0.045) return true;
      f.s.removeFromParent();
      this.spare.push(f.s);
      return false;
    });
    this.shake *= Math.exp(-5.5 * dt);
  }
}
