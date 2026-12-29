import * as THREE from 'three';
import { NADE_DT, rayWorld, stepNade } from '../../shared/map.js';
import { Light, relight } from '../characters/light';
import { Soldier } from '../characters/soldier';
import { Aiming, type Aim } from './aiming';
import { Beams } from './beams';
import { BLIZZARD, DISC, FOE, LOCK, OWN, PROJ, SMOKE, WIRE } from '../core/defs';
import type { Msg } from '../net/net';
import { newProbe, type World } from '../world/world';
import { vanish } from './casts';
import { normalAt, type Fx } from './fx';
import { live, type Frame } from './living';
import { FLYING, KINDS, build, flying, isShared, thrown } from './models';
import { Quakes } from './waves';

/** Everything players throw or deploy, from the moment the server announces it until it is gone. */
export interface Ent {
  id: number; kind: string; by: number; team: string; x: number; y: number; z: number; yaw: number; until: number; span?: [number, number]; to?: V3; dir?: V3;
  obj: THREE.Object3D; born: number; hostile: boolean; light?: Light; copy?: Soldier;
  /** When the next beat of its sound or its glow is due, in seconds of its age. */
  beat: number;
  /** How far this player has got with taking it in, 0..1. */
  taken?: number;
  /** Put there by this player. */
  mine: boolean;
  /** On its way down onto somebody. */
  dive?: boolean;
}
interface Shot { id: number; kind: string; by: number; fell: boolean; p: number[]; v: number[]; at: number; steps: number; left: number; obj: THREE.Object3D }
type V3 = [number, number, number];
const arr = (v: THREE.Vector3) => v.toArray() as V3;

export class Things {
  ents = new Map<number, Ent>();
  private shots = new Map<number, Shot>();
  private warnings: { g: THREE.Group; until: number }[] = [];
  private blades: { m: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; d: number }[] = [];
  private ropes: { m: THREE.Mesh; a: () => THREE.Vector3; b: THREE.Vector3; until: number }[] = [];
  /** Where everybody tied down by a lance stands, set by the match. */
  tied: Frame['tied'] = () => [];
  private quakes: Quakes;
  private aiming: Aiming;
  private beams: Beams;
  private probe = newProbe();

  constructor(private world: World, private fx: Fx, private now: () => number) {
    this.quakes = new Quakes(() => world.scene, fx, now);
    this.aiming = new Aiming(() => world.scene, now);
    this.beams = new Beams(() => world.scene, now);
  }
  private get scene() { return this.world.scene; }

  clear() {
    for (const id of [...this.ents.keys()]) this.remove(id, 0);
    for (const s of this.shots.values()) s.obj.removeFromParent();
    this.shots.clear();
    for (const s of this.warnings) this.unwarn(s.g);
    for (const s of [...this.blades, ...this.ropes]) s.m.removeFromParent();
    for (const r of this.ropes) r.m.geometry.dispose();
    this.warnings = [];
    this.blades = [];
    this.ropes = [];
    this.quakes.clear();
    this.beams.clear();
    this.aiming.show(null, NOWHERE);
  }

  /** Builds one of everything out of sight, so the graphics card prepares it before the fight. */
  sample() {
    const g = new THREE.Group();
    for (const kind of KINDS) {
      const o = build(kind, { color: OWN, hostile: false, mine: false, yaw: 0, span: [WIRE.span, WIRE.span], normal: [0, 1, 0], to: [0, 0, 0] });
      if (kind !== 'smoke') relight(o, new Light(), new Map());
      g.add(o);
    }
    // The caster sees through their own storm, which takes another shader.
    g.add(build('blizzard', { color: OWN, hostile: false, mine: true, yaw: 0, span: [WIRE.span, WIRE.span], normal: [0, 1, 0], to: [0, 0, 0] }));
    for (const m of [warnMat(OWN), ropeMat(OWN)]) g.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m));
    g.add(this.fx.sample(), this.quakes.sample(), this.aiming.sample(), this.beams.sample(), ...FLYING.map(thrown));
    return g;
  }

  add(m: Msg, hostile: boolean, mine: boolean, agent = '') {
    // A copy is the real thing in every detail, down to the outline enemies wear.
    const e = m.e, tint = hostile ? FOE : OWN, copy = e.kind === 'decoy' ? new Soldier(agent, tint, { outlined: hostile }) : undefined;
    const obj = copy?.root ?? build(e.kind, { color: tint, hostile, mine, yaw: e.yaw, span: e.span, normal: arr(normalAt([e.x, e.y + DISC.h / 2, e.z], 0.2)), to: [0, 0, 0], ...this.bore(e) }), light = new Light();
    if (!copy && e.kind !== 'smoke') relight(obj, light, new Map());
    obj.position.set(e.x, e.y, e.z);
    this.scene.add(obj);
    const ent: Ent = { ...e, obj, copy, born: this.now(), hostile, mine, light, beat: 0 };
    if (e.dir) obj.rotation.y = Math.atan2(e.dir[0], e.dir[2]);
    this.ents.set(e.id, ent);
    this.shine(ent);
    if (!copy) obj.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.layers.enable(2); });
  }
  /** Where the fire of a drill comes out, as seen from the drill, on the ground there. */
  private bore({ x, y, z, to, dir }: Msg['e']): { to?: V3 } {
    return to ? { to: [0, to[1] - y + 0.3 - rayWorld([to[0], to[1] + 0.3, to[2]], [0, -1, 0], 6), (to[0] - x) * dir[0] + (to[2] - z) * dir[2]] } : {};
  }
  private shine = (e: Ent) => {
    const p = this.world.probe(e.x, e.y + 0.8, e.z, this.probe);
    e.light?.set(p);
    e.copy?.setLight(p);
    e.obj.traverse((o) => { const u = o.userData.u ?? (o.name === 'patch' && ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms); if (u) u.lum.value.copy(p.side).lerp(p.up, 0.5).multiplyScalar(e.kind === 'smoke' ? 0.6 : 1); });
  };

  /** fx: 0 it ran out, 1 it was destroyed, 2 it went off. */
  remove(id: number, fx: number) {
    const e = this.ents.get(id);
    if (!e) return;
    if (e.copy) { this.ents.delete(id); e.copy.dispose(); vanish(this.fx, [e.x, e.y, e.z], fx > 0); return; }
    e.obj.removeFromParent();
    e.obj.traverse((o) => { if (!(o instanceof THREE.Mesh) || isShared(o.geometry)) return; if (!o.userData.shared) o.geometry.dispose(); (o.material as THREE.Material).dispose(); });
    this.ents.delete(id);
    if (!fx) return;
    const at: V3 = [e.x, e.y + (LOW.includes(e.kind) ? 0.2 : 0.8), e.z];
    this.fx.strike(at, 0x80d0ff, 34);
    this.fx.light(at, 0x80c8ff, 40, 9);
    if (fx === 2) { const look = { tone: e.hostile ? FOE : OWN, deep: 0xb87a10, glow: 1.6 }; this.fx.marks.lay('trace', [e.x, e.y, e.z], { ...look, r: LOCK.radius, dur: 1.5 }); this.fx.marks.lay('trace', [e.x, e.y + 1.4, e.z], { ...look, r: 3, dur: 0.8, face: true }); }
  }
  /** Puts something elsewhere at once instead of letting it slide there. */
  hop(id: number, [x, y, z]: V3) {
    const e = this.ents.get(id);
    if (e) { Object.assign(e, { x, y, z }); e.obj.position.set(x, y, z); }
  }
  /** New places for the things that walk. */
  move(list: number[][]) {
    for (const [id, x, y, z, yaw] of list) { const e = this.ents.get(id); if (e) Object.assign(e, { x, y, z, yaw }); }
  }
  /** Lights a shield up where it was struck. */
  shieldHit() {
    for (const e of this.ents.values()) if (e.kind === 'shield') ((e.obj.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.hit.value = 1;
  }
  aimTurret(id: number, to: number[]) {
    const e = this.ents.get(id), h = e?.obj.getObjectByName('head');
    if (!e || !h) return null;
    h.rotation.y = Math.atan2(-(to[0] - e.x), -(to[2] - e.z));
    return new THREE.Vector3(e.x - Math.sin(h.rotation.y) * 0.55, e.y + 0.92, e.z - Math.cos(h.rotation.y) * 0.55);
  }

  launch(m: Msg) {
    this.land(m.id); // The wind may have turned one that was already flying.
    const g = thrown(m.kind);
    g.position.set(m.p[0], m.p[1], m.p[2]);
    this.scene.add(g);
    this.shots.set(m.id, { id: m.id, kind: m.kind, by: m.by, fell: !!m.fell, p: [...m.p], v: [...m.v], at: this.now(), steps: 0, left: PROJ[m.kind].bounces ?? 0, obj: g });
  }
  land(id: number) {
    const s = this.shots.get(id);
    if (!s) return;
    s.obj.removeFromParent();
    s.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.shots.delete(id);
  }

  /** A blade on its way to where the bullet maths says it lands. */
  blade(from: V3, to: V3) {
    const m = flying(), a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    m.position.copy(a);
    m.lookAt(b);
    // Blades point along -z, lookAt turns +z.
    m.rotateY(Math.PI);
    this.scene.add(m);
    this.blades.push({ m, from: a, to: b, t: 0, d: Math.max(0.05, a.distanceTo(b) / 95) });
  }
  quake(m: Msg, hostile: boolean) { this.quakes.add(m, hostile); }
  /** Shows where something would come down if the key were let go now. null: nothing is being aimed. */
  target(a: Aim | null, eye = NOWHERE) { return this.aiming.show(a, eye); }
  /** Lightning from somebody's hands to where it strikes. */
  beam(id: number, from: () => V3, to: V3) { this.beams.strike(id, from, to); }
  /** The ground a shock wave would cross if the key were let go now. null: nothing is being aimed. */
  aim(from: V3 | null, yaw = 0, half = 0, reach = 0) { this.quakes.aim(from, yaw, half, reach); }
  /** Whether something by this player can take a second press of the skill. */
  waits(skill: string, by: number) {
    if (skill === 'lance') return [...this.shots.values()].some((s) => s.kind === skill && s.by === by && !s.fell);
    const kind = skill === 'thorns' ? 'seed' : skill;
    return [...this.ents.values()].some((e) => e.kind === kind && e.by === by && !e.dive);
  }
  rope(a: () => THREE.Vector3, b: V3, ms: number, color: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1), ropeMat(color));
    this.scene.add(m);
    this.ropes.push({ m, a, b: new THREE.Vector3(...b), until: this.now() + ms });
  }

  /** Marks the ground something is about to come down on, or to burst out of. sky: it comes from above. */
  warn([x, y, z]: V3, r: number, dur: number, hostile: boolean, sky: boolean) {
    const g = new THREE.Group(), tint = warnMat(hostile ? FOE : OWN);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.13, r, 64), tint), pulse = new THREE.Mesh(new THREE.RingGeometry(r - 0.16, r, 64), tint);
    ring.rotation.x = pulse.rotation.x = -Math.PI / 2;
    pulse.name = 'pulse';
    g.add(ring, pulse);
    if (sky) { const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 40, 8, 1, true), tint); beam.position.y = 20; g.add(beam); }
    for (let i = 0; i < 4; i++) {
      const arrow = new THREE.Mesh(new THREE.CircleGeometry(r * 0.065, 3), tint), a = (i * Math.PI) / 2;
      arrow.rotation.set(-Math.PI / 2, 0, a + Math.PI);
      arrow.position.set(Math.cos(a) * r * 0.86, 0, -Math.sin(a) * r * 0.86);
      g.add(arrow);
    }
    for (const o of g.children) o.renderOrder = 63;
    g.position.set(x, y + 0.08, z);
    this.scene.add(g);
    this.warnings.push({ g, until: this.now() + dur });
  }
  private unwarn(g: THREE.Group) { g.removeFromParent(); for (const o of g.children) (o as THREE.Mesh).geometry.dispose(); }

  /** How deep a point is inside smoke, 0..1. */
  smokeAt(p: { x: number; y: number; z: number }) {
    let k = 0;
    for (const e of this.ents.values()) {
      if (e.kind !== 'smoke') continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y - 1.3, p.z - e.z), age = (this.now() - e.born) / 1000, left = (e.until - this.now()) / 1000;
      k = Math.max(k, Math.min(1, Math.max(0, (SMOKE.radius * 1.05 - d) / 1.2)) * Math.min(1, age * 1.6) * Math.min(1, Math.max(0, left)));
    }
    return k;
  }
  /** Whether smoke or somebody else's storm stands between two points. */
  hidden(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a), l = d.lengthSq() || 1;
    for (const e of this.ents.values()) {
      if (e.kind !== 'smoke' && (e.kind !== 'blizzard' || e.mine)) continue;
      const c = new THREE.Vector3(e.x, e.y + 1.4, e.z).sub(a), t = Math.max(0, Math.min(1, c.dot(d) / l));
      if (c.addScaledVector(d, -t).length() < (e.kind === 'smoke' ? SMOKE.radius * 0.8 : BLIZZARD.radius * 0.98)) return true;
    }
    return false;
  }
  /** How deep a point is inside a snow storm, 0..1, and whether this player called it. */
  snowAt(p: { x: number; y: number; z: number }) {
    let k = 0, mine = true;
    for (const e of this.ents.values()) {
      if (e.kind !== 'blizzard' || p.y - e.y > 7) continue;
      const age = (this.now() - e.born) / 1000, left = (e.until - this.now()) / 1000, d = Math.min(1, Math.max(0, (BLIZZARD.radius - Math.hypot(p.x - e.x, p.z - e.z)) / 1.5)) * Math.min(1, age * 1.4) * Math.min(1, Math.max(0, left));
      if (d > k) { k = d; mine = e.mine; }
    }
    return { k, mine };
  }

  update(dt: number, t: number, eye: THREE.Vector3, onBeat: Frame['onBeat']) {
    const now = this.now(), { fx } = this, f: Frame = { dt, t, eye, fx, onBeat, tied: this.tied, shine: this.shine };
    this.beams.update(eye);
    this.quakes.update(eye, (at) => onBeat('quake', at));
    for (const e of this.ents.values()) live(e, f, now);
    for (const s of this.shots.values()) {
      const c = PROJ[s.kind], due = Math.floor((now - s.at) / 1000 / NADE_DT);
      let n = 0;
      while (s.steps < due && n++ < 30) {
        const hit = stepNade(s as unknown as { p: number[]; v: number[] }, c.grav, !!c.bounces);
        s.steps++;
        // Impact rounds wait at the point of contact for the server's explosion.
        if (hit && c.impact && s.left-- <= 0) { s.steps = Infinity; break; }
      }
      s.obj.position.set(s.p[0], s.p[1], s.p[2]);
      if (s.kind === 'disc') { s.obj.rotation.set(0.2, t * 26, 0.12); continue; }
      if (STRAIGHT.includes(s.kind)) s.obj.lookAt(s.p[0] + s.v[0], s.p[1] + s.v[1], s.p[2] + s.v[2]);
      else { s.obj.rotation.x += dt * 9; s.obj.rotation.z += dt * 5; }
      if (s.kind === 'bolt') fx.pieces.throw('bolt', s.p as V3, { n: 1, tone: 0xffb45a, size: 0.42, life: 0.3, out: 1.2, up: 0.6, grav: 0, glow: 2 });
      if (s.kind === 'rocket') { fx.light(s.p as V3, 0xff8a30, 20, 12); fx.spark({ x: s.p[0], y: s.p[1], z: s.p[2], max: 1.1, size: 0.55, grow: 1.6, r: 0.5, g: 0.47, b: 0.45, a: 0.4 }); }
      const [count, size, life, r, g, b, add] = TRAIL[s.kind] ?? [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < count; i++) fx.spark({ x: s.p[0], y: s.p[1], z: s.p[2], vx: Math.random() - 0.5, vy: Math.random() * 0.6, vz: Math.random() - 0.5, max: life, size, grow: 0.8, r, g, b, a: 0.45, add });
    }
    this.warnings = this.warnings.filter((s) => {
      s.g.getObjectByName('pulse')!.scale.setScalar(1 - ((t * 2) % 1) * 0.92);
      s.g.rotation.y += dt;
      if (now < s.until) return true;
      this.unwarn(s.g);
      return false;
    });
    this.blades = this.blades.filter((b) => {
      b.t += dt / b.d;
      b.m.position.copy(b.from).lerp(b.to, Math.min(1, b.t));
      const { x, y, z } = b.m.position;
      fx.spark({ x, y, z, max: 0.2, size: 0.13, r: 0.5, g: 1.2, b: 2.4, a: 0.7, add: 1 });
      if (b.t < 1) return true;
      b.m.removeFromParent();
      return false;
    });
    this.ropes = this.ropes.filter((r) => {
      if (now > r.until) { r.m.removeFromParent(); r.m.geometry.dispose(); return false; }
      const a = r.a(), l = a.distanceTo(r.b);
      r.m.position.copy(a).lerp(r.b, 0.5);
      r.m.lookAt(r.b);
      r.m.scale.z = Math.max(0.01, l);
      return true;
    });
  }
}
const warnMat = (tint: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(1.35), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
const ropeMat = (tint: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(1.6) });
/** What lies close to the ground. */
const LOW = ['seed', 'disc', 'bug', 'hawk'];
const NOWHERE = new THREE.Vector3();
/** What flies nose first in place of tumbling. */
const STRAIGHT = ['bolt', 'rocket', 'lance'];
/** Sparks per frame, size, life, colour and glow of what flies. */
const TRAIL: Record<string, number[]> = {
  bolt: [2, 0.14, 0.25, 2.4, 1.2, 0.4, 1], rocket: [4, 0.42, 0.45, 2.6, 1, 0.25, 0.8], molotov: [2, 0.2, 0.4, 2, 0.9, 0.35, 0.7],
  magnet: [1, 0.14, 0.35, 1.6, 1.1, 0.5, 0.8], thorns: [1, 0.16, 0.4, 0.5, 0.2, 0.3, 0], lance: [2, 0.16, 0.4, 1.2, 1.9, 2.4, 0.9], flash: [1, 0.12, 0.3, 2, 2, 2.2, 1],
  ember: [2, 0.17, 0.4, 2.2, 0.7, 0.15, 0.8], keg: [1, 0.08, 0.35, 3, 1.4, 0.3, 1],
};
