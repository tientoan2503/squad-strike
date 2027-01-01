// Something low to go over on /dev/, as high and as thick as the sliders say. The way over comes from the very rule the game uses (shared/mantle.js).
// A figure blends from frame to frame, so any moment is reached by playing everything from the start up to it.
import * as THREE from 'three';
import { MANTLE, MOVE } from '../shared/config.js';
import { BOXES } from '../shared/map.js';
import { crossing, findMantle, mantleAt } from '../shared/mantle.js';
import type { OwnBody } from '../src/characters/ownbody';
import { posesOf, type Soldier } from '../src/characters/soldier';
import { HIGH, LOW, eyeOver, grasp, headOver, highness, overOf, overViewOf, paced, type Way } from '../src/characters/vault';
import { AGENTS, F, PLAYER } from '../src/core/defs';
import type { ViewModel } from '../src/weapons/viewmodel';

/** Seconds of running before and behind it, and of one step of the reckoning. */
export const RUN = 0.4;
const STEP = 1 / 60;
/** Metres before it where the player jumps. */
const JUMP = 0.35;
interface Clocks { phase: number; time: number; kick: number; shot: number; reload: { t: number; d: number }; over: unknown }
export interface Cast { soldier: Soldier; own?: OwnBody; eyes?: ViewModel; head?: THREE.PerspectiveCamera; /** How far the player looks up. */ nod?: number; left: boolean }

export class Hurdle {
  tall = 1.1;
  deep = 0.6;
  group = new THREE.Group();
  /** Null if the game does not let anybody over it. */
  way: Way | null = null;
  private box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.9 }));
  private agent = '';
  /** How far the figures have been taken; below 0: they have to start again. */
  private t = -1;
  private eye = PLAYER.eye;
  private z = 0;
  constructor() {
    this.box.castShadow = this.box.receiveShadow = true;
    this.group.add(this.box);
    this.group.visible = false;
  }

  private get speed() { return AGENTS[this.agent].speed; }
  private get start() { return this.deep / 2 + PLAYER.r + JUMP; }
  /** Works out the way again. Call after any change. */
  set(agent: string, tall = this.tall, deep = this.deep) {
    Object.assign(this, { agent, tall, deep, t: -1 });
    this.box.scale.set(2.4, tall, deep);
    this.box.position.set(0, tall / 2, 0);
    const map = BOXES.splice(0, BOXES.length, { min: [-1.2, 0, -deep / 2], max: [1.2, tall, deep / 2], k: '' } as never);
    const free = findMantle({ x: 0, y: 0, z: this.start }, { x: 0, z: -1 });
    BOXES.splice(0, BOXES.length, ...map);
    this.way = free && paced(posesOf(agent), free);
  }
  /** What the hit zones go by at this moment, as the server would. */
  get state() { const over = this.way && crossing(this.way, this.t - RUN), q = this.at(Math.max(0, this.t)); return { f: q.over ? F.VAULT | F.AIR | F.CROUCH : q.air ? F.AIR : 0, over }; }
  /** Seconds of falling behind it. */
  private get fall() { return Math.sqrt((2 * this.way!.top) / MOVE.grav); }
  /** Whether it is so thick that people end up on top of it. */
  private get onto() { return !!this.way && this.way.far < this.start + this.deep / 2 + PLAYER.r - 0.01; }
  get length() { return this.way ? RUN + this.way.time + (this.onto ? 0 : this.fall) + RUN : RUN * 2; }
  /** The share of the whole at which the legs are right over it. */
  get middle() { return this.way ? (RUN + this.way.time * 0.55) / this.length : 1; }
  /** What the sliders for low and for high things have to say about it. */
  get note() {
    const k = Math.round(highness(this.tall) * 100), m = (v: number) => `${String(v).replace('.', ',')} m`;
    if (!this.way) return this.tall > MANTLE.max ? `Cao quá ${m(MANTLE.max)}: không vượt, bị chặn lại.` : 'Thấp: bước qua được, không cần vượt.';
    return (this.onto ? 'Dày: trèo lên đứng trên mặt. ' : '') + (k <= 0 ? 'Dùng số của Vật thấp.' : k >= 100 ? 'Dùng số của Vật cao.' : `Pha ${100 - k}% số Vật thấp, ${k}% số Vật cao (pha từ ${m(LOW)} tới ${m(HIGH)}).`);
  }

  private at(t: number) {
    const { way, speed, start } = this, c = t - RUN;
    if (c < 0 || !way) return { y: 0, z: way ? start - c * speed : Math.max(this.deep / 2 + PLAYER.r, start - c * speed), over: false, air: false };
    if (c < way.time) { const q = mantleAt(way, c); return { y: q.y, z: q.z, over: true, air: true }; }
    // On top they stop before the far edge.
    const s = c - way.time, z = way.z - way.far - s * speed, low = this.onto ? this.tall : 0, y = Math.max(low, way.top - (MOVE.grav * s * s) / 2);
    return { y, z: this.onto ? Math.max(z, -this.deep / 2) : z, over: false, air: y > low };
  }
  private step(c: Cast, dt: number) {
    const was = this.t - RUN;
    this.t += dt;
    const { way } = this, q = this.at(this.t), on = this.t - RUN, vz = Math.max(0, (this.z - q.z) / dt), { soldier: s, own, eyes, head, nod = 0 } = c;
    this.z = q.z;
    const flags = (c.left ? F.LEFT : 0) | (q.over ? F.VAULT | F.AIR | F.CROUCH : q.air ? F.AIR : 0) | (vz > 0.4 ? F.MOVING : 0);
    if (way && was < 0 && on >= 0) { s.vault(way); own?.soldier?.vault(way); }
    s.root.position.set(0, q.y, q.z);
    s.update(dt, { vx: 0, vz, pitch: 0, flags });
    if (!own?.soldier || !eyes || !head) return;
    const poses = posesOf(this.agent), climbing = q.over && way, set = climbing && overOf(poses, way), view = climbing && overViewOf(poses, way);
    this.eye = climbing && view ? eyeOver(view, way, on, this.eye, dt) : this.eye + (PLAYER.eye - this.eye) * (1 - Math.exp(-15 * dt));
    const { steps, heading } = own.soldier, look = climbing && view ? headOver(view, way, on) : { nod: 0, tip: 0 }, hand = c.left ? -1 : 1;
    head.position.set(0, q.y + this.eye, q.z);
    head.rotation.set(nod + look.nod, 0, look.tip * hand, 'YXZ');
    own.soldier.root.position.set(0, q.y, q.z);
    eyes.update(dt, { ads: 0, sprint: 0, speed: vz, ground: !q.air, lookX: 0, lookY: 0, vy: 0, slide: 0, left: c.left, steps, heading, vault: climbing && view && set ? grasp(set, view, way, on, hand, head, eyes.camera.fov) : undefined });
    own.update(dt, head.position, q.y, 0, nod, { vx: 0, vz, flags });
  }
  /** Takes everybody to t seconds from the start. */
  show(c: Cast, t: number) {
    if (this.t < 0 || t < this.t - 1e-4) {
      for (const s of [c.soldier, c.own?.soldier]) if (s) {
        s.revive();
        [s.relaxed, s.rest] = [0, ''];
        Object.assign(s as unknown as Clocks, { phase: 0, time: 0, kick: 0, shot: 9, reload: { t: 0, d: 0 }, over: null });
      }
      if (c.eyes) c.eyes.act = 0;
      // Already at full speed when it begins.
      this.eye = PLAYER.eye;
      this.t = 0;
      const { way } = this, lead = 60;
      for (let i = 0; i < lead; i++) { this.t = -(lead - i) * STEP; this.z = this.start - (this.t - RUN) * this.speed; this.step(c, STEP); }
      this.t = 0;
      if (!way) this.z = this.at(0).z;
    }
    for (let n = 0; t - this.t > 1e-5 && n < 600; n++) this.step(c, Math.min(STEP, t - this.t));
  }
  /** Lets go of the figures. */
  leave(c: Pick<Cast, 'soldier' | 'own'>) {
    this.group.visible = false;
    this.t = -1;
    for (const s of [c.soldier, c.own?.soldier]) if (s) { (s as unknown as Clocks).over = null; s.root.position.set(0, 0, 0); }
  }
}
