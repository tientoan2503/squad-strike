// The robot outside breaks as its armour goes, for /?try=robot: burnt holes, sparks, jumping current, smoke, and in the end fire.
// It goes by the same five marks as the glass (GLASS in robotkit.js).
import * as THREE from 'three';
import { NOISE, OUT } from '../src/effects/glsl';
import { Motes } from './motes';
import type { RobotBody } from './robotbody';
import { HARM, breaks } from './robotkit.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a: number, b: number) => a + Math.random() * (b - a);
const GOLD = new THREE.Color(0xff8a12), HOT = new THREE.Color(0xffc46a), ICE = new THREE.Color(0x6fc4ff), COL = new THREE.Color();
type V3 = [number, number, number];
/** Where it breaks: a place in a part (metres of the model, front is -z), the side it is seen from, the mark that opens it, the mark that sets it on fire and how large that fire is. */
interface Plan { in: 'hull' | 'left' | 'right' | 'legL' | 'legR'; at: V3; from: V3; open: number; size: number; burn?: number; fire?: number }
const PLAN: Plan[] = [
  { in: 'hull', at: [0.15, 0.80, 0], from: [0.4, 0.4, 1], open: 1, size: 0.30, burn: 4, fire: 0.6 },
  { in: 'hull', at: [-0.2, 0.72, 0], from: [-0.5, 0.2, -1], open: 2, size: 0.4 },
  { in: 'hull', at: [-0.12, 0.78, 0], from: [-0.2, 0.6, 1], open: 2, size: 0.36, burn: 3, fire: 0.85 },
  { in: 'right', at: [0.14, -0.08, -0.03], from: [0.6, 0.8, 0.8], open: 3, size: 0.24, burn: 4, fire: 0.45 },
  { in: 'hull', at: [0.12, 0.66, 0], from: [0.3, 0.1, -1], open: 3, size: 0.42, burn: 5, fire: 0.45 },
  { in: 'left', at: [-0.07, -0.04, 0.02], from: [-0.6, 0.8, 0.8], open: 3, size: 0.24, burn: 5, fire: 0.5 },
  { in: 'legR', at: [0.23, 0.2, 0.03], from: [0.7, 0.2, 0.7], open: 4, size: 0.2 },
  { in: 'hull', at: [0.02, 0.62, 0], from: [0.1, 0, 1], open: 4, size: 0.3, burn: 4, fire: 0.5 },
  { in: 'hull', at: [0.26, 0.85, 0], from: [0.5, 1, 0], open: 4, size: 0.26, burn: 5, fire: 0.6 },
  { in: 'legL', at: [0.18, 0.36, 0.02], from: [0.6, 0.2, 0.8], open: 4, size: 0.2 },
  { in: 'hull', at: [-0.05, 0.9, 0], from: [0, 1, 0.2], open: 5, size: 0.36, burn: 5, fire: 0.95 },
  { in: 'hull', at: [-0.27, 0.82, 0], from: [-1, 0.6, 0.2], open: 5, size: 0.28, burn: 5, fire: 0.6 },
];
/** A point of the shell that moves with its part. */
interface Spot { node: THREE.Object3D; p: THREE.Vector3; n: THREE.Vector3 }
interface Wound { plan: Plan; at: Spot; ends: Spot[]; grow: number; w: THREE.Vector3; out: THREE.Vector3; next: number; flame: number }
interface Arc { a: Spot; b: Spot; t: number; kink: number; pts: THREE.Vector3[] }
interface Spark { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; wide: number }

const SCARS = 12, SPOTS = PLAN.length + SCARS, BENDS = 8, TONGUES = 9;

/** Streaks of light with their flat side to the camera: sparks, which fade towards the tail, and current (blue), which does not. */
class Streaks {
  readonly mesh: THREE.Mesh;
  private p: Float32Array; private c: Float32Array; private n = 0;
  constructor(private max: number) {
    const g = new THREE.BufferGeometry(), index: number[] = [], side = new Float32Array(max * 8);
    this.p = new Float32Array(max * 12); this.c = new Float32Array(max * 12);
    for (let i = 0; i < max; i++) { index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); side.set([-1, 1, 1, 1, -1, 0, 1, 0], i * 8); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(this.c, 3));
    g.setAttribute('side', new THREE.BufferAttribute(side, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 tint; attribute vec2 side; varying vec3 c; varying vec2 s; void main(){ c = tint; s = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 c; varying vec2 s; void main(){ float k = mix(1., s.y, step(c.b, c.r)), a = smoothstep(0., .7, 1. - abs(s.x)) * k; gl_FragColor = vec4(mix(c, vec3(max(c.r, max(c.g, c.b))), smoothstep(.6, 1., a) * .55) * a, a * .8);${OUT} }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 65;
  }
  begin() { this.n = 0; }
  add(a: THREE.Vector3, b: THREE.Vector3, wide: number, c: THREE.Color, k: number, cam: THREE.Vector3) {
    if (this.n >= this.max) return;
    const s = v().subVectors(b, a).cross(v().subVectors(cam, a)).normalize().multiplyScalar(wide / 2), i = this.n++ * 12;
    [[a, -1], [a, 1], [b, -1], [b, 1]].forEach(([p, w], j) => { const q = p as THREE.Vector3, z = w as number; this.p.set([q.x + s.x * z, q.y + s.y * z, q.z + s.z * z], i + j * 3); this.c.set([c.r * k, c.g * k, c.b * k], i + j * 3); });
  }
  end() {
    this.mesh.geometry.setDrawRange(0, this.n * 6);
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.tint.needsUpdate = true;
  }
}

/** Flat tongues in three clean tones, as the fires of the game, but each one hangs on its own place. */
function tongues(max: number) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3));
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2));
  g.instanceCount = 0;
  const m = new THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>(g, new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, lean: { value: v() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 root; attribute vec2 seed; uniform float t; uniform vec3 lean; varying vec2 u; varying float s;
      void main(){ float h = seed.x * (.82 + .18 * sin(t * 7. + seed.y * 3.)), y = position.y;
        vec4 p = viewMatrix * vec4(root + (vec3(0., 1., 0.) * y + lean * y * y) * h, 1.); p.x += position.x * h * .5;
        u = uv; s = seed.y; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float t; varying vec2 u; varying float s; ${NOISE}
      void main(){ float y = u.y, x = (u.x - .5) * 2. + (n(vec2(y * 2.6 - t * 2.8, s)) - .5) * 1.2 * y;
        float e = .8 * pow(max(0., 1. - y), .75) * smoothstep(-.08, .22, y) * (.75 + .5 * n(vec2(y * 5. - t * 3.8, s + 9.))) - abs(x);
        if (e < 0.) discard;
        vec3 c = e < .07 ? vec3(.55, .05, .02) : e < .34 ? vec3(1.15, .24, .025) : vec3(1.35, .68, .1);
        gl_FragColor = vec4(c, .94);${OUT}}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 63;
  return m;
}

export class Harm {
  readonly group = new THREE.Group();
  /** Called when sparks fly. */
  heard: () => void = () => {};
  /** Light of the fire and the sparks, also for the ground (strength 0 to about 1). */
  readonly light = new THREE.PointLight(0xffffff, 0, 9, 1.6);
  private wounds: Wound[] = [];
  private shell: Spot[] = [];
  private scars: { s: Spot; size: number }[] = [];
  private arcs: Arc[] = [];
  private sparks: Spark[] = [];
  private streaks = new Streaks(700);
  private flames = tongues(PLAN.length * TONGUES);
  private smoke = new Motes(600, false);
  private glow = new Motes(160, true);
  private lamps: { m: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; c: THREE.Color; e?: THREE.Color }[] = [];
  private u = { holes: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, -999, 0, 0.01)) }, heat: { value: new Float32Array(SPOTS) }, soot: { value: 0 } };
  private level = 0;
  private clock = 0;
  private flash = 0;
  private dim = 0;

  constructor(private body: RobotBody) {
    this.coat();
    this.map();
    this.group.add(this.flames, this.streaks.mesh, this.smoke.points, this.glow.points);
    this.group.visible = false;
  }

  /** The paint of this one robot: burnt round each hole, red hot at its heart. The cockpit keeps the clean one. */
  private coat() {
    const own = new Map<THREE.Material, THREE.Material>(), u = this.u;
    this.body.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const old = o.material as THREE.MeshStandardMaterial;
      let m = own.get(old) as THREE.MeshStandardMaterial | undefined;
      if (!m) {
        own.set(old, (m = old.clone()));
        if (!old.normalMap) this.lamps.push({ m, c: m.color.clone(), e: m.emissive?.clone() });
        else m.onBeforeCompile = (s) => {
          Object.assign(s.uniforms, u);
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOwn;').replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = position; vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vAt, vOwn; uniform vec4 holes[${SPOTS}]; uniform float heat[${SPOTS}]; uniform float soot; ${NOISE}
            float rough3(vec3 p){ return (n(p.xy) + n(p.yz + 7.) + n(p.zx + 13.)) / 3.; }`)
            .replace('#include <map_fragment>', `#include <map_fragment>
            float grit = rough3(vOwn * 42.), fine = rough3(vOwn * 130.), burnt = 0., ember = 0., bare = 0.;
            for (int i = 0; i < ${SPOTS}; i++) {
              float d = distance(vAt, holes[i].xyz) / max(holes[i].w, .001); if (d > 2.2) continue;
              d += (grit - .5) * 1.5 + (fine - .5) * .5;
              burnt = max(burnt, smoothstep(1.35, .55, d)); bare = max(bare, smoothstep(.16, .0, abs(d - .62)) * step(.45, fine));
              ember = max(ember, heat[i] * (smoothstep(.12, -.35, d) * .7 + smoothstep(.05, .0, abs(d - .42)) * .5 * step(.42, fine)));
            }
            burnt = max(burnt, soot * smoothstep(.62, .38, grit));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .011, .012), burnt * .96);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .43, .45), bare * .55);`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, burnt * (1. - bare));')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - burnt;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.9, .3, .025) * ember * (.35 + fine);');
        };
      }
      o.material = m;
    });
  }

  /** Finds the places on the shell itself, so that nothing hangs in the air. */
  private map() {
    const { body } = this, ray = new THREE.Raycaster(), node = { hull: body.hull, left: body.arms[0].group, right: body.arms[1].group, legL: body.feet[0].thigh.parent!, legR: body.feet[1].thigh.parent! };
    ray.layers.enableAll();
    body.root.updateMatrixWorld(true);
    const near = (o: THREE.Object3D) => { const all: THREE.Mesh[] = []; o.traverse((l) => { if (l instanceof THREE.LOD) l.levels[0].object.traverse((m) => { if (m instanceof THREE.Mesh) all.push(m); }); }); return all; };
    const hit = (part: Plan['in'], at: V3, from: V3): Spot | null => {
      const g = node[part], c = g.localToWorld(v(...at)), d = v(...from).normalize(), side = part === 'legL' ? v(-d.x, d.y, d.z) : d;
      ray.set(c.clone().addScaledVector(side, 3), side.clone().negate());
      const meshes = near(g).filter((m) => part !== 'hull' || !body.arms.some((a) => { let o: THREE.Object3D | null = m; while (o && o !== a.group) o = o.parent; return !!o; }));
      const h = ray.intersectObjects(meshes, false)[0];
      if (!h?.face) return null;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.dot(side) < 0) n.negate();
      // It moves with the piece that was hit: a shin, not the whole leg
      const own = part.startsWith('leg') ? h.object.parent!.parent!.parent! : g;
      return { node: own, p: own.worldToLocal(h.point.clone()), n: n.applyQuaternion(own.getWorldQuaternion(new THREE.Quaternion()).invert()) };
    };
    for (const plan of PLAN) {
      const at = hit(plan.in, plan.at, plan.from);
      if (!at) continue;
      const ends: Spot[] = [];
      for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.07 + 0.045 * (i % 3), e = hit(plan.in, [plan.at[0] + Math.cos(a) * r, plan.at[1] + Math.sin(a) * r, plan.at[2] + Math.sin(a * 2) * 0.03], plan.from); if (e) ends.push(e); }
      this.wounds.push({ plan, at, ends, grow: 0, w: v(), out: v(), next: rnd(0.2, 1), flame: 0 });
    }
    // Where shots may strike: all round the hull and on the arms
    for (let i = 0; i < 36; i++) { const a = i * 2.4, s = hit(i % 6 === 4 ? 'left' : i % 6 === 5 ? 'right' : 'hull', i % 6 > 3 ? [i % 6 === 5 ? 0.1 : -0.06, -0.06, -0.05 * (i % 4)] : [Math.sin(a) * 0.12, 0.6 + (i % 5) * 0.06, 0], [Math.sin(a), 0.15, Math.cos(a)]); if (s) this.shell.push(s); }
  }

  private place(s: Spot, p: THREE.Vector3, n?: THREE.Vector3) { p.copy(s.p); s.node.localToWorld(p); n?.copy(s.n).transformDirection(s.node.matrixWorld); return p; }

  /** Bits of glowing metal that fly out and bounce. */
  private spray(p: THREE.Vector3, n: THREE.Vector3, count: number, speed: number) {
    for (let i = 0; i < count && this.sparks.length < 420; i++) this.sparks.push({ p: p.clone(), v: n.clone().multiplyScalar(rnd(0.3, 1)).add(v(rnd(-0.7, 0.7), rnd(-0.1, 0.9), rnd(-0.7, 0.7))).multiplyScalar(speed * rnd(0.4, 1)), t: 0, life: rnd(0.35, 1), wide: rnd(0.009, 0.02) });
    this.glow.add(p.clone().addScaledVector(n, 0.05), v(), 0.09, 0.35 + count * 0.008, 0.6 + count * 0.012, HOT, 2.4);
    this.flash = Math.max(this.flash, Math.min(1, count / 45));
    this.heard();
    this.light.position.copy(p).addScaledVector(n, 0.5);
  }
  /** A shot strikes the side that faces it. */
  hit(from: THREE.Vector3) {
    const p = v(), n = v(), side = this.shell.filter((s) => { this.place(s, p, n); return n.dot(v().subVectors(from, p).normalize()) > 0.35; });
    if (!side.length) return;
    const s = side[Math.floor(Math.random() * side.length)];
    this.place(s, p, n);
    this.spray(p, n, 12, 5);
    this.scars.push({ s, size: rnd(0.09, 0.16) });
    if (this.scars.length > SCARS) this.scars.shift();
  }
  /** Armour from 0 to 100. More of it than before mends the robot. */
  set(armour: number) {
    const to = breaks(armour);
    for (const w of this.wounds) {
      if (w.plan.open > to) w.grow = w.flame = 0;
      else if (w.plan.open > this.level && this.group.visible) {
        this.place(w.at, w.w, w.out);
        this.spray(w.w, w.out, 38, 7.5);
        for (let i = 0; i < 7; i++) this.smoke.add(w.w.clone(), w.out.clone().multiplyScalar(rnd(0.5, 2.4)).add(v(rnd(-0.6, 0.6), rnd(0.2, 1), rnd(-0.6, 0.6))), rnd(0.6, 1.2), 0.25, rnd(0.8, 1.3), COL.setHex(0x2a2625), 0.7, 2);
        this.arc(w); this.arc(w);
      }
    }
    if (armour >= 100) this.scars.length = 0;
    this.level = to;
  }
  private arc(w: Wound) {
    if (this.arcs.length > 9 || !w.ends.length) return;
    this.arcs.push({ a: w.at, b: w.ends[Math.floor(Math.random() * w.ends.length)], t: rnd(0.14, 0.34), kink: 0, pts: Array.from({ length: BENDS + 1 }, () => v()) });
  }

  /** on: somebody sees the robot from outside. end: 0 to 1 over the last seconds before it goes up. floor: the ground it stands on. */
  update(dt: number, on: boolean, end: number, vel: THREE.Vector3, floor: number, eye: THREE.Vector3) {
    this.group.visible = on;
    this.clock += dt;
    this.light.intensity = 0;
    if (!on) { this.sparks.length = this.arcs.length = 0; return; }
    const look = HARM[this.level], { holes, heat, soot } = this.u;
    soot.value += (look.soot - soot.value) * (1 - Math.exp(-dt * 4));

    let n = 0, burning = 0;
    // The smoke blows away from the camera, or it would hide the fight
    const wind = v().subVectors(this.body.root.position, eye).setY(0).normalize();
    const fire = v(), root = this.flames.geometry.attributes.root as THREE.InstancedBufferAttribute, seed = this.flames.geometry.attributes.seed as THREE.InstancedBufferAttribute;
    this.wounds.forEach((w, i) => {
      const open = w.plan.open <= this.level;
      this.place(w.at, w.w, w.out);
      w.grow += ((open ? 1 : 0) - w.grow) * (1 - Math.exp(-dt * 14));
      holes.value[i].set(w.w.x, w.w.y, w.w.z, open ? Math.max(0.01, w.plan.size * w.grow * (1 + 0.1 * (this.level - w.plan.open))) : 0.001);
      heat.value[i] = open ? 0.45 + 0.4 * Math.sin(this.clock * 3 + i * 2) ** 2 + end * 0.7 : 0;
      if (!open) return;
      // Broken wires: a burst of sparks or current that jumps, now here, now there
      if ((w.next -= dt) <= 0) {
        w.next = rnd(0.4, 1.6) * look.wait * (1 - 0.6 * end);
        if (Math.random() < 0.55) this.arc(w);
        this.spray(w.w, w.out, Math.round(rnd(7, 20)), rnd(2.5, 5));
      }
      const alight = w.plan.burn !== undefined && w.plan.burn <= this.level;
      w.flame += ((alight ? 1 : 0) - w.flame) * (1 - Math.exp(-dt * 2.5));
      if (Math.random() < dt * (alight ? look.smoke * 2.8 : look.smoke * 1.4)) {
        const c = COL.setHex(look.tone);
        this.smoke.add(w.w.clone().add(v(rnd(-0.12, 0.12), alight ? 0.35 : 0.05, rnd(-0.12, 0.12))), v(rnd(-0.25, 0.25), rnd(1, 1.9), rnd(-0.25, 0.25)).addScaledVector(vel, 0.25).addScaledVector(wind, 0.9), rnd(1.1, 1.8), alight ? 0.26 : 0.12, alight ? rnd(0.8, 1.25) : 0.6, c, alight ? 0.36 : 0.24, 0.4);
      }
      if (!alight) return;
      const size = 0.78 * w.plan.fire! * w.flame * (1 + 0.16 * (this.level - w.plan.burn!) + 0.45 * end);
      burning += size;
      fire.addScaledVector(w.w, size);
      const across = v(-w.out.z, 0, w.out.x).normalize();
      for (let k = 0; k < TONGUES; k++) {
        // Each one shoots up and dies down in its own time, the tallest in the middle
        const s = ((k * 0.618) % 1) - 0.5, life = (this.clock * (1.1 + 0.13 * k) + k * 0.37 + i * 0.21) % 1, big = size * (1.3 - Math.abs(s) * 1.7) * (0.35 + 0.85 * Math.sin(Math.PI * life ** 0.7)), p = w.w.clone().addScaledVector(across, s * size * 0.55).addScaledVector(w.out, 0.02 + 0.09 * ((k * 0.37) % 1) * size);
        root.setXYZ(n, p.x, p.y - 0.12 * size - 0.03, p.z);
        seed.setXY(n++, big, i * 3.1 + k * 1.7 + 0.35);
      }
      if (Math.random() < dt * 7) this.sparks.push({ p: w.w.clone().add(v(rnd(-0.2, 0.2), 0.3, rnd(-0.2, 0.2))), v: v(rnd(-0.6, 0.6), rnd(3.5, 5.5), rnd(-0.6, 0.6)), t: 0, life: rnd(0.5, 0.9), wide: 0.012 });
    });
    this.flames.geometry.instanceCount = n;
    root.needsUpdate = seed.needsUpdate = true;
    this.flames.material.uniforms.t.value = this.clock;
    (this.flames.material.uniforms.lean.value as THREE.Vector3).set(vel.x, 0, vel.z).multiplyScalar(-0.16);
    for (let i = 0; i < SCARS; i++) { const s = this.scars[i], h = holes.value[PLAN.length + i]; if (!s) { h.set(0, -999, 0, 0.001); continue; } const p = this.place(s.s, v()); h.set(p.x, p.y, p.z, s.size); }

    this.streaks.begin();
    this.sparks = this.sparks.filter((s) => {
      if ((s.t += dt) >= s.life) return false;
      s.v.y -= 9.5 * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < floor + 0.02 && s.v.y < 0) { s.p.y = floor + 0.02; s.v.set(s.v.x * 0.55, -s.v.y * 0.35, s.v.z * 0.55); }
      const k = 1 - s.t / s.life;
      this.streaks.add(s.p, s.p.clone().addScaledVector(s.v, -Math.min(0.05, s.t)), s.wide * (0.5 + k * 0.5), GOLD, 0.5 + 1.5 * k, eye);
      return true;
    });
    const a = v(), b = v(), na = v(), nb = v();
    this.arcs = this.arcs.filter((l) => {
      if ((l.t -= dt) <= 0) return false;
      this.place(l.a, a, na); this.place(l.b, b, nb);
      // The current finds a new way about twenty times a second
      if ((l.kink -= dt) <= 0) { l.kink = 0.05; l.pts.forEach((p, i) => { const k = i / BENDS, e = Math.sin(k * Math.PI); p.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(0.09 * Math.min(1, e * 2)).addScaledVector(na, e * 0.16); }); }
      const at = l.pts.map((p, i) => a.clone().lerp(b, i / BENDS).add(p));
      for (let i = 0; i < BENDS; i++) { this.streaks.add(at[i], at[i + 1], 0.06, ICE, 0.35, eye); this.streaks.add(at[i], at[i + 1], 0.016, ICE, 2.2, eye); }
      this.glow.add(b.clone().addScaledVector(nb, 0.03), v(), 0.05, 0.22, 0.12, ICE, 2);
      return true;
    });
    this.streaks.end();
    this.smoke.update(dt);
    this.glow.update(dt);

    // Its own lamps go out for moments
    if ((this.dim -= dt) < -rnd(0.1, 0.9) * look.wait * 2 && this.level > 1) this.dim = rnd(0.04, 0.22);
    const dark = this.dim > 0 ? 0.08 : 1;
    for (const l of this.lamps) { l.m.color.copy(l.c).multiplyScalar(dark); if (l.e) (l.m as THREE.MeshStandardMaterial).emissive.copy(l.e).multiplyScalar(dark); }

    this.flash *= Math.exp(-dt * 16);
    const flame = Math.min(1.2, burning * 0.4) * (0.75 + 0.25 * Math.sin(this.clock * 23) * Math.sin(this.clock * 9.1)), blue = this.arcs.length > 0 && this.flash < 0.25 && flame < 0.2;
    if (burning > 0.05 && this.flash < 0.3) this.light.position.copy(fire.divideScalar(burning)).add(v(0, 0.45, 0));
    this.light.color.copy(blue ? ICE : GOLD);
    this.light.intensity = Math.max(flame, this.flash, blue ? 0.3 : 0) * 16;
  }
  /** Pixels of something one metre wide, one metre away. */
  scale(k: number) { this.smoke.scale(k); this.glow.scale(k); }
}
