// What the skills of the robot do and look like, for /?try=robot. The numbers are in robotkit.js.
import * as THREE from 'three';
import { rayShot } from '../shared/map.js';
import { NOISE, OUT } from '../src/effects/glsl';
import { flames, patchMat } from '../src/effects/zones';
import { FIRE } from '../src/core/defs';
import { floorAt, type Dummies, type Dummy } from './dummies';
import type { Motes } from './motes';
import { KIT, off, row, soak, vent } from './robotkit.js';
import type { RobotSound } from './robotsound';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a: number, b: number) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
const ICE = new THREE.Color(0x189cff), GOLD = new THREE.Color(0xff8a12), RED = new THREE.Color(0xff3c14), STEAM = new THREE.Color(0xeef4fa), COL = new THREE.Color();
export type Skill = 'vent' | 'wall' | 'hook' | 'rain';
export const SKILLS: Skill[] = ['vent', 'wall', 'hook', 'rain'];

/** What the skills need of the robot. */
export interface Robot {
  scene: THREE.Scene; eye: THREE.PerspectiveCamera; me: { p: THREE.Vector3; yaw: number; shake: number }; gun: { heat: number; lock: number }; foes: Dummies;
  fire: Motes; smoke: Motes; haze: Motes; near: Motes; rocket: THREE.Object3D;
  /** The mouth of the left arm in the world. */
  mouth: () => THREE.Vector3;
  /** Knocks the left arm back. */
  kick: (k: number) => void;
  /** Throws the cabin about, with a flash of light at the hull. */
  jar: () => void;
  blast: (p: THREE.Vector3, k: number) => void;
  sound: RobotSound;
}

/** A claw of three prongs that point back, and the links of its chain. */
function claw() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xc9d2da, metalness: 0.75, roughness: 0.32 }), gold = new THREE.MeshStandardMaterial({ color: 0xe0a02c, metalness: 0.5, roughness: 0.4 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
  add(new THREE.LatheGeometry([[0, -0.36], [0.05, -0.22], [0.075, -0.1], [0.06, 0.06], [0.085, 0.09], [0.085, 0.15], [0.03, 0.19]].map(([x, y]) => new THREE.Vector2(x, y)), 18).rotateX(Math.PI / 2), steel);
  add(new THREE.TorusGeometry(0.088, 0.018, 8, 22).translate(0, 0, 0.12), gold);
  for (let i = 0; i < 3; i++) {
    const path = new THREE.CatmullRomCurve3([v(0, 0.04, -0.2), v(0, 0.17, -0.14), v(0, 0.25, 0.0), v(0, 0.24, 0.16)]), n = 14, tube = new THREE.TubeGeometry(path, n, 0.034, 8), p = tube.attributes.position;
    // Each prong runs out to a point
    for (let k = 0; k <= n; k++) { const c = path.getPointAt(k / n), s = 1 - 0.92 * (k / n) ** 1.6; for (let j = 0; j <= 8; j++) { const at = k * 9 + j; p.setXYZ(at, c.x + (p.getX(at) - c.x) * s, c.y + (p.getY(at) - c.y) * s, c.z + (p.getZ(at) - c.z) * s); } }
    tube.computeVertexNormals();
    add(tube, steel).rotation.z = (i * Math.PI * 2) / 3;
  }
  return g;
}
const LINKS = 150, LINK = 0.17;

/** The shield: a bent wall of six-sided cells before the robot, clear in the middle, with waves where it is hit. */
const HIGH = 3, FAR = 2.35;
const wallMat = () => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 }, weak: { value: 0 }, hits: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 9)) } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 u; uniform float t, k, weak; uniform vec3 hits[4]; ${NOISE}
    float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(.5, .8660254)), p.x); }
    void main(){
      vec2 size = vec2(${(FAR * KIT.wall.half * 2).toFixed(2)}, ${HIGH.toFixed(1)}), m = (u - .5) * size, s = vec2(1., 1.7320508), q = m * 3.1;
      vec2 a = mod(q, s) - s * .5, b = mod(q - s * .5, s) - s * .5, c = dot(a, a) < dot(b, b) ? a : b, id = q - c;
      float edge = smoothstep(.43, .49, hex(c)), rnd = n(id * 1.7 + 3.), side = max(abs(u.x - .5), abs(u.y - .5)) * 2., rim = smoothstep(.72, 1., side), line = smoothstep(.965, .985, side);
      float up = smoothstep(0., .12, k * 1.25 - abs(u.x - .5) * 2. * .9 - rnd * .2), wave = 0.;
      for (int i = 0; i < 4; i++) { float d = distance(m, hits[i].xy), age = hits[i].z; wave += (smoothstep(.3, .0, abs(d - age * 4.)) * .8 + smoothstep(.5, .0, d) * .6) * max(0., 1. - age * 2.2); }
      float flick = weak > .5 ? .6 + .4 * step(.35, n(vec2(t * 13., id.x))) : 1.;
      float o = (.035 + edge * (.11 + .4 * rim) + rim * .14 + line * .8 + wave * (.25 + edge * .7) + .06 * step(.82, n(id + t * .7))) * up * flick;
      vec3 col = mix(vec3(.16, .62, 1.5), vec3(1.5, .42, .12), weak) + vec3(.5, .7, .6) * min(1., wave + line * .5);
      gl_FragColor = vec4(col, min(o, .95));${OUT} }`,
});

interface Drop { m: THREE.Group; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; p: THREE.Vector3; t: number }
interface Pool { g: THREE.Group; p: THREE.Vector3; age: number; tick: number; mats: THREE.ShaderMaterial[] }
/** The front of the blast: a thin dome of pressed air, bright at its rim and torn where it runs out. */
const shockMat = () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN, vE, vP; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = -normalize(p.xyz); vP = position; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform float k; varying vec3 vN, vE, vP; ${NOISE}
    void main() { float rim = pow(1. - abs(dot(vN, vE)), 2.2), low = smoothstep(.55, 0., vP.y), torn = smoothstep(k * 1.1 - .35, k * 1.1 + .1, n(vP.xz * 7. + vP.y * 5.));
      float a = (rim * .75 + low * .4) * torn * (1. - k);
      gl_FragColor = vec4(mix(vec3(1.5, .75, .3), vec3(1.1, 1.2, 1.3), smoothstep(0., .4, k)), a); ${OUT} }`,
});
const LOW = 0.78, UP = 13, FALL = 0.42, RING = new THREE.RingGeometry(0.72, 1, 64).rotateX(-Math.PI / 2);

export class Skills {
  /** Seconds until each can be used again. */
  readonly wait: Record<Skill, number> = { vent: 0, wall: 0, hook: 0, rain: 0 };
  readonly wall = { left: 0, hp: 0 };
  private bent: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private hit = 0;
  private open = 0;
  private claw = claw();
  private chain: THREE.InstancedMesh;
  /** t: metres out so far. */
  private line: { d: THREE.Vector3; t: number; n: number; at: THREE.Vector3; who: Dummy | null; phase: 'out' | 'hold' | 'back'; time: number } | null = null;
  private drops: Drop[] = [];
  private pools: Pool[] = [];
  private salvo = 0;
  private puff = 9;
  private wave = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));

  private shock = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), shockMat());

  constructor(private r: Robot) {
    this.shock.visible = false;
    this.shock.renderOrder = 7;
    this.bent = new THREE.Mesh(new THREE.CylinderGeometry(FAR, FAR, HIGH, 40, 1, true, Math.PI - KIT.wall.half, KIT.wall.half * 2), wallMat());
    this.bent.renderOrder = 64;
    this.bent.visible = this.claw.visible = false;
    this.chain = new THREE.InstancedMesh(new THREE.TorusGeometry(0.062, 0.017, 6, 14).scale(1, 1.55, 1).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.7, roughness: 0.4 }), LINKS);
    this.chain.frustumCulled = false;
    this.chain.count = 0;
    this.wave.visible = false;
    r.scene.add(this.wave, this.shock, this.bent, this.claw, this.chain);
  }
  /** Everything ready, nothing left standing. */
  reset() {
    for (const s of SKILLS) this.wait[s] = 0;
    this.stop();
    for (const d of this.drops) this.r.scene.remove(d.m, d.ring);
    for (const p of this.pools) this.douse(p);
    this.drops = [];
    this.pools = [];
  }
  /** The robot is gone: what hangs on it goes too, what has been fired goes on. */
  stop() { this.wall.left = this.wall.hp = 0; this.line = null; this.salvo = 0; }
  private douse(p: Pool) { this.r.scene.remove(p.g); for (const m of p.mats) m.dispose(); }

  use(s: Skill) {
    if (this.wait[s] > 0) return false;
    this.wait[s] = KIT[s].cd;
    this[s === 'wall' ? 'raise' : s === 'vent' ? 'steam' : s === 'hook' ? 'fling' : 'call']();
    return true;
  }
  private steam() {
    const { me, smoke, haze, fire, foes, gun } = this.r, k = KIT.vent, mid = me.p.clone().add(v(0, 1, 0));
    vent(gun);
    this.r.sound.burst();
    this.r.jar();
    // Fire at the seams for a moment, sparks low over the ground, and the dust that the blow lifts off it
    for (let i = 0; i < 70; i++) { const a = rnd(0, Math.PI * 2), d = v(Math.sin(a), rnd(-0.02, 0.35), Math.cos(a)); fire.add(mid.clone().addScaledVector(d, 0.9), d.multiplyScalar(rnd(14, 30)), rnd(0.2, 0.5), rnd(0.1, 0.24), 0.03, i % 3 ? GOLD : RED, 3, 3); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; fire.add(mid.clone().add(v(Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8)), v(Math.sin(a) * 9, 0.5, Math.cos(a) * 9), 0.2, 1, 2.2, GOLD, 1.6, 3); }
    for (let i = 0; i < 54; i++) { const a = (i / 54) * Math.PI * 2 + rnd(-0.06, 0.06); smoke.add(me.p.clone().add(v(Math.sin(a) * 1.4, 0.15, Math.cos(a) * 1.4)), v(Math.sin(a), rnd(0.02, 0.16), Math.cos(a)).multiplyScalar(rnd(15, 22)), rnd(0.9, 1.6), 0.6, rnd(1.6, 2.6), COL.setHex(0xb99a78), 0.6, 2.7); }
    for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2 + rnd(-0.05, 0.05), d = v(Math.sin(a), rnd(-0.02, 0.22), Math.cos(a)); smoke.add(mid.clone().addScaledVector(d, 1.1).setY(me.p.y + rnd(0.3, 1.3)), d.multiplyScalar(rnd(11, 19)), rnd(0.7, 1.3), 0.7, rnd(1.8, 2.8), STEAM, 0.85, 2.6); }
    // Jets from the seams of the hull, and a wave that shows how far it reaches
    for (let i = 0; i < 40; i++) { const a = (i % 5) * 1.257 + me.yaw + rnd(-0.12, 0.12); smoke.add(me.p.clone().add(v(Math.sin(a) * 0.8, rnd(1.2, 2), Math.cos(a) * 0.8)), v(Math.sin(a) * 6, rnd(2, 6), Math.cos(a) * 6), rnd(0.5, 1), 0.3, 1.3, STEAM, 0.8, 2.2); }
    this.puff = 0;
    for (let i = 0; i < 44; i++) { const s = Math.random() < 0.5 ? -1 : 1; haze.add(v(s * rnd(0.3, 0.6), rnd(-0.3, -0.2), -0.6), v(-s * rnd(-0.3, 0.3), rnd(0.6, 1.5), rnd(-0.1, 0.1)), rnd(0.4, 0.9), 0.06, 0.34, STEAM, 0.34, 1.6); }
    foes.blast(mid, k.reach, k.dmg, k.push);
  }
  private raise() { Object.assign(this.wall, { left: KIT.wall.dur, hp: KIT.wall.hp }); this.open = 0; this.r.sound.play('shield'); }
  /** What gets through of a shot from a place. */
  guard(dmg: number, from: THREE.Vector3) {
    const { me } = this.r, had = this.wall.left > 0, rest = soak(this.wall, dmg, off(me.p, me.yaw, from));
    if (had && rest === 0) {
      this.r.sound.play('hit', { rate: 2.1, every: 0.08 });
      const a = Math.atan2(-(from.x - me.p.x), -(from.z - me.p.z)) - me.yaw, h = (this.bent.material.uniforms.hits.value as THREE.Vector3[])[(this.hit = (this.hit + 1) % 4)];
      h.set(-Math.atan2(Math.sin(a), Math.cos(a)) * FAR, rnd(-0.1, 0.7), 0);
      if (this.wall.left <= 0) this.shatter();
    }
    return rest;
  }
  private shatter() {
    this.r.sound.play('shatter');
    const { me, fire } = this.r;
    for (let i = 0; i < 70; i++) { const a = me.yaw + rnd(-1, 1) * KIT.wall.half, d = v(-Math.sin(a), 0, -Math.cos(a)); fire.add(me.p.clone().addScaledVector(d, FAR).setY(me.p.y + rnd(0.2, HIGH)), d.multiplyScalar(rnd(0.5, 3)).setY(rnd(-1, 2)), rnd(0.25, 0.7), 0.22, 0.03, i % 3 ? ICE : RED, 2.6, 2); }
  }
  private fling() {
    const { eye, foes } = this.r, o = eye.position, d = eye.getWorldDirection(v()), far = Math.min(KIT.hook.reach, rayShot([o.x, o.y, o.z], [d.x, d.y, d.z], KIT.hook.reach)), hit = foes.ray(o, d, far), from = this.r.mouth(), to = o.clone().addScaledVector(d, hit ? hit.t : far - 0.15), line = to.sub(from);
    this.line = { d: line.clone().normalize(), t: 0, n: line.length(), at: from, who: null, phase: 'out', time: 0 };
    this.r.kick(6);
    this.r.sound.play('press', { rate: 1.4 });
    this.r.sound.play('hit', { rate: 0.9 });
    this.r.me.shake = Math.max(this.r.me.shake, 0.5);
  }
  private call() { this.salvo = 1e-6; this.r.sound.play('lock'); this.r.sound.play('rocket', { delay: 0.25 }); }
  /** The chain runs: 1 out, 0.8 back in, 0 not at all. */
  get running() { return this.line ? (this.line.phase === 'out' ? 1 : this.line.phase === 'back' ? 0.8 : 0) : 0; }

  /** seated: somebody is still in the robot. */
  update(dt: number, seated: boolean) {
    for (const s of SKILLS) this.wait[s] = Math.max(0, this.wait[s] - dt);
    if (!seated) this.stop();
    this.spread(dt);
    this.shield(dt);
    this.haul(dt);
    this.rockets(dt);
    this.burn(dt);
  }
  private spread(dt: number) {
    this.puff += dt;
    const q = clamp(this.puff / 0.5, 0, 1), reach = KIT.vent.reach * (1 - (1 - q) ** 2.2);
    this.wave.visible = q < 1;
    this.wave.position.copy(this.r.me.p).add(v(0, 0.07, 0));
    this.wave.scale.setScalar(Math.max(0.1, reach));
    this.wave.material.opacity = 0.75 * (1 - q) ** 1.5;
    this.shock.visible = q < 1;
    this.shock.position.copy(this.r.me.p);
    this.shock.scale.set(Math.max(0.1, reach), Math.max(0.1, reach * 0.62), Math.max(0.1, reach));
    this.shock.material.uniforms.k.value = q;
  }
  private shield(dt: number) {
    const { me } = this.r, w = this.wall, u = this.bent.material.uniforms;
    if (w.left > 0 && (w.left -= dt) <= 0) { w.left = w.hp = 0; this.r.sound.rush(1800, 200, 0.5, 0.25); }
    this.open = clamp(this.open + (w.left > 0.25 ? dt * 3.6 : -dt * 5), 0, 1);
    this.bent.visible = this.open > 0;
    u.k.value = this.open;
    u.t.value += dt;
    u.weak.value += ((w.hp < KIT.wall.hp * 0.35 ? 1 : 0) - u.weak.value) * (1 - Math.exp(-dt * 8));
    for (const h of u.hits.value as THREE.Vector3[]) h.z += dt;
    this.bent.position.copy(me.p).add(v(0, HIGH / 2, 0));
    this.bent.rotation.y = me.yaw;
  }
  private haul(dt: number) {
    const l = this.line, { hook } = KIT;
    this.claw.visible = !!l;
    if (!l) { this.chain.count = 0; return; }
    const from = this.r.mouth();
    l.time += dt;
    if (l.phase === 'out') {
      const was = l.at.clone(), step = Math.min(hook.speed * dt, l.n - l.t);
      l.t += step;
      l.at.addScaledVector(l.d, step);
      const hit = this.r.foes.ray(was.addScaledVector(l.d, -0.3), l.d, step + 0.6, hook.wide);
      if (hit) {
        l.who = hit.who;
        const back = from.clone().sub(l.at).setY(0).normalize().multiplyScalar(hook.yank).setY(2.2);
        l.who.slow = hook.slow;
        this.r.foes.hurt(l.who, hook.dmg, back);
        for (let i = 0; i < 16; i++) this.r.fire.add(l.at.clone(), v(rnd(-1, 1), rnd(-0.4, 1.2), rnd(-1, 1)).multiplyScalar(rnd(2, 5)), rnd(0.15, 0.4), 0.18, 0.03, i % 3 ? GOLD : ICE, 3, 3);
        this.r.kick(-5);
        this.r.sound.play('clang', { at: l.at });
      }
      if (hit || l.t >= l.n - 1e-6) { l.phase = 'hold'; l.time = 0; if (!hit) for (let i = 0; i < 8; i++) this.r.fire.add(l.at.clone(), v(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).multiplyScalar(3), rnd(0.15, 0.3), 0.14, 0.02, GOLD, 3, 3); }
    } else if (l.phase === 'hold') {
      if (l.who) l.at.lerp(v(l.who.p.x, l.who.p.y + 1.15, l.who.p.z), 1 - Math.exp(-dt * 30));
      if (l.time > (l.who ? 0.45 : 0.12) || (l.who && l.who.hp <= 0)) l.phase = 'back';
    } else {
      const to = from.clone().sub(l.at), n = to.length(), step = 42 * dt;
      if (n <= step + 0.4) { this.line = null; this.claw.visible = false; this.chain.count = 0; return; }
      l.at.addScaledVector(to.divideScalar(n), step);
    }
    // The links hang a little while nothing pulls
    const way = l.at.clone().sub(from), n = way.length(), count = Math.min(LINKS, Math.floor(n / LINK)), sag = l.phase === 'hold' ? 0.02 : 0.25 * Math.min(1, n / 10);
    way.normalize();
    this.claw.position.copy(l.at);
    this.claw.lookAt(l.at.clone().add(way));
    this.claw.rotateY(Math.PI);
    const q = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), way), half = new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), Math.PI / 2), m = new THREE.Matrix4(), one = v(1, 1, 1);
    for (let i = 0; i < count; i++) { const k = (i + 0.5) / count; m.compose(from.clone().addScaledVector(way, k * n).add(v(0, -sag * 4 * k * (1 - k), 0)), i % 2 ? q : q.clone().multiply(half), one); this.chain.setMatrixAt(i, m); }
    this.chain.count = count;
    this.chain.instanceMatrix.needsUpdate = true;
  }
  private rockets(dt: number) {
    const { me, scene, rocket, fire, smoke, near } = this.r, k = KIT.rain;
    if (this.salvo > 0) {
      const was = this.salvo;
      this.salvo += dt;
      // They leave the pod one after the other, straight up
      for (let i = 0; i < k.count; i++) if (was <= 0.02 + i * 0.07 && this.salvo > 0.02 + i * 0.07) {
        const at = this.r.mouth();
        this.r.kick(3.2);
        me.shake = Math.max(me.shake, 0.55);
        for (let j = 0; j < 14; j++) fire.add(at.clone().add(v(0, j * 0.45, 0)), v(rnd(-0.4, 0.4), rnd(9, 14), rnd(-0.4, 0.4)), rnd(0.12, 0.3), 0.4, 0.08, j % 3 ? GOLD : RED, 1.8);
        for (let j = 0; j < 4; j++) smoke.add(at.clone().add(v(0, j * 0.7, 0)), v(rnd(-0.5, 0.5), rnd(1, 3), rnd(-0.5, 0.5)), rnd(0.7, 1.2), 0.3, 0.9, COL.setHex(0xe6e8ec), 0.4, 1.6);
        for (let j = 0; j < 8; j++) near.add(v(-0.45, 0.02, -0.95), v(rnd(-0.3, 0.3), rnd(0.8, 2), rnd(-0.3, 0.1)), rnd(0.1, 0.25), 0.07, 0.01, GOLD, 2.4, 3);
      }
      if (was < 0.35 && this.salvo >= 0.35) {
        const d = v(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), free = rayShot([me.p.x, me.p.y + 0.7, me.p.z], [d.x, 0, d.z], 40);
        row(free).forEach((far, i) => {
          const p = me.p.clone().addScaledVector(d, far).add(v(-d.z, 0, d.x).multiplyScalar(i % 2 ? 0.45 : -0.45)), m = new THREE.Group(), body = rocket.clone();
          p.y = floorAt(p.x, me.p.y + 1.6, p.z);
          body.visible = true;
          m.add(body);
          m.scale.setScalar(6);
          m.rotation.x = -Math.PI / 2;
          m.visible = false;
          const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.5, 0.12), transparent: true, depthWrite: false, toneMapped: false }));
          ring.position.copy(p).add(v(0, 0.05, 0));
          scene.add(m, ring);
          this.drops.push({ m, ring, p, t: -0.35 - i * k.beat });
        });
      }
      if (this.salvo > 0.8) this.salvo = 0;
    }
    this.drops = this.drops.filter((d) => {
      d.t += dt;
      const q = clamp(d.t / FALL, 0, 1), near = clamp((d.t + 0.5) / (FALL + 0.5), 0, 1);
      d.ring.scale.setScalar(k.radius * (1.25 - 0.45 * near));
      d.ring.material.opacity = near * 0.85;
      if (d.t <= 0) return true;
      if (!d.m.visible) this.r.sound.rush(3200, 700, FALL, 0.35, d.p);
      d.m.visible = true;
      d.m.position.copy(d.p).add(v(0, UP * (1 - q), 0));
      for (let j = 0; j < 3; j++) fire.add(d.m.position.clone().add(v(0, 0.5 + rnd(0, 0.6), 0)), v(rnd(-0.4, 0.4), rnd(1, 4), rnd(-0.4, 0.4)), rnd(0.1, 0.25), 0.4, 0.06, j ? GOLD : RED, 1.8);
      if (q < 1) return true;
      scene.remove(d.m, d.ring);
      d.ring.material.dispose();
      const at = d.p.clone().add(v(0, 0.35, 0));
      this.r.blast(at, 4);
      this.r.foes.blast(at, k.radius, k.dmg, 6);
      me.shake = Math.max(me.shake, clamp(1.1 - me.p.distanceTo(d.p) / 26, 0, 1));
      this.light(d.p);
      return false;
    });
  }
  private light(p: THREE.Vector3) {
    const g = new THREE.Group(), floor = new THREE.Mesh(new THREE.CircleGeometry(FIRE.radius, 40).rotateX(-Math.PI / 2), patchMat('burn')), tongues = flames();
    floor.position.y = 0.035;
    floor.renderOrder = 59;
    g.add(floor, tongues);
    g.position.copy(p);
    g.scale.setScalar(KIT.rain.fire / FIRE.radius);
    // Their height goes by how far they are open, not by scale: lower than those of the game, or nobody could see past eight fires
    tongues.scale.setScalar(1 / LOW);
    this.r.scene.add(g);
    this.pools.push({ g, p: p.clone(), age: 0, tick: 0, mats: [floor.material as THREE.ShaderMaterial, tongues.material] });
  }
  private burn(dt: number) {
    const k = KIT.rain;
    this.pools = this.pools.filter((p) => {
      p.age += dt;
      if (p.age >= k.burn) { this.douse(p); return false; }
      const size = Math.min(1, p.age * 4, (k.burn - p.age) * 1.6);
      p.mats.forEach((m, i) => { m.uniforms.t.value = p.age + p.p.x; m.uniforms.k.value = size * (i ? LOW : 1); });
      if (Math.random() < dt * 5) this.r.fire.add(p.p.clone().add(v(rnd(-1, 1), 0.4, rnd(-1, 1))), v(rnd(-0.3, 0.3), rnd(1.4, 2.6), rnd(-0.3, 0.3)), rnd(0.5, 0.9), 0.09, 0.02, GOLD, 2.6);
      return true;
    });
    // Whoever stands in more than one fire burns once
    for (const d of this.r.foes.up) {
      if (!this.pools.some((p) => Math.hypot(p.p.x - d.p.x, p.p.z - d.p.z) < k.fire + 0.3 && Math.abs(p.p.y - d.p.y) < 1)) continue;
      if (d.burn <= 0) { d.burn = 0.5; this.r.foes.hurt(d, k.dps / 2); }
    }
  }
}
