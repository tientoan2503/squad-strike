import * as THREE from 'three';
import type { Probe } from '../characters/light';
import { RESTS, Soldier, stands, type Rest } from '../characters/soldier';
import STANDS from '../stands.json';
import type { World } from './world';

export interface Actor { key: string; agent: string; tint: number; label: string }

const UP = new THREE.Vector3(0, 1, 0), GREY = new THREE.Color();

/** The ways an agent stands: those ticked for it on /dev/, or all of them; '' is the gun held low. A short gun cannot be leaned on. */
function waysOf(s: Soldier): (Rest | '')[] {
  const fits = (['', ...Object.keys(RESTS)] as (Rest | '')[]).filter((r) => r !== 'restGround' || stands(s.weapon));
  const ticked = (STANDS as Record<string, string[] | undefined>)[s.agent], own = ticked && fits.filter((r) => ticked.includes(r || 'rest'));
  return own?.length ? own : fits;
}
const any = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** The line-up on the map's stage: one agent in the menu, the whole room in the lobby, the podium at the end. */
export class Stage {
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
  private cast = new Map<string, { s: Soldier; a: Actor; x: number; z: number; next: number }>();
  private spin = 0;
  private spinTo = 0;
  private look = new THREE.Vector3(0, 1.2, 0);
  private from = new THREE.Vector3(0, 1.25, 6.4);
  private t = 0;
  solo = true;
  /** Where the camera was last set up; a different place or direction means another map has arrived. */
  private at = new THREE.Vector3(NaN, 0, 0);
  private yaw = 0;
  private light: Probe = { up: new THREE.Color(), side: new THREE.Color(), down: new THREE.Color(), sun: 1 };
  private eye = new THREE.Vector3();
  private aim = new THREE.Vector3();

  constructor(private world: World) {}

  rotate(dx: number) { if (this.solo) this.spinTo += dx * 0.01; }

  set(actors: Actor[], layout: 'solo' | 'line' | 'podium') {
    this.solo = layout === 'solo';
    const keep = new Set(actors.map((a) => a.key));
    for (const [k, c] of this.cast) if (!keep.has(k)) { c.s.dispose(); this.cast.delete(k); }
    const n = actors.length, perRow = n > 7 ? Math.ceil(n / 2) : n;
    actors.forEach((a, i) => {
      let c = this.cast.get(a.key);
      if (c && c.a.agent !== a.agent) { c.s.dispose(); c = undefined; }
      if (!c) {
        c = { s: new Soldier(a.agent, a.tint), a, x: 0, z: 0, next: this.t + 5 + Math.random() * 6 };
        c.s.relaxed = 1;
        const ways = waysOf(c.s);
        if (!ways.includes('')) c.s.settle(any(ways));
        this.world.scene.add(c.s.root);
        this.cast.set(a.key, c);
      }
      if (c.a.tint !== a.tint) c.s.setTint(a.tint);
      c.a = a;
      const row = Math.floor(i / perRow), inRow = row ? n - perRow : perRow, k = i % perRow;
      c.x = (k - (inRow - 1) / 2) * 1.12 + (row ? 0.56 : 0);
      c.z = -row * 1.25 - Math.abs(c.x) * 0.04;
      if (layout === 'podium') { c.x = [0, -1.25, 1.25][i]; c.z = [0.5, -0.1, -0.1][i]; }
    });
    const wide = layout === 'solo' ? 6.4 : layout === 'podium' ? 6.8 : Math.max(7.4, 4.8 + perRow * 0.9);
    this.from.set(0, layout === 'solo' ? 1.25 : 1.45, wide);
    this.look.set(0, layout === 'solo' ? 1.2 : 1.5, 0);
    if (!this.solo) this.spin = this.spinTo = 0;
  }
  clear() { for (const c of this.cast.values()) c.s.dispose(); this.cast.clear(); }

  update(dt: number) {
    this.t += dt;
    const s = this.world.stage, yaw = this.world.stageYaw, moved = !this.at.equals(s) || this.yaw !== yaw, k = moved ? 1 : 1 - Math.exp(-5 * dt);
    this.at.copy(s);
    this.yaw = yaw;
    this.spin += (this.spinTo - this.spin) * (1 - Math.exp(-10 * dt));
    for (const c of this.cast.values()) {
      if (this.t > c.next) { c.s.rest = any(waysOf(c.s).filter((r) => r !== c.s.rest)) ?? c.s.rest; c.next = this.t + 8 + Math.random() * 7; }
      const p = c.s.root.position.set(c.x, 0, c.z).applyAxisAngle(UP, yaw).add(s);
      c.s.root.rotation.y = yaw + Math.PI + (this.solo ? -0.3 + this.spin : -c.x * 0.05);
      this.world.probe(p.x, p.y + 1, p.z, this.light);
      // People choose a character here, so skin and clothes keep their own colours even in a tinted room.
      for (const k of [this.light.up, this.light.side, this.light.down]) { const y = k.r * 0.2126 + k.g * 0.7152 + k.b * 0.0722; k.lerp(GREY.setRGB(y * 1.03, y, y * 0.97), 0.7); }
      c.s.setLight(this.light);
      c.s.update(dt, { vx: 0, vz: 0, pitch: 0, flags: 0 });
    }
    this.eye.set(Math.sin(this.t * 0.25) * 0.12, Math.sin(this.t * 0.31) * 0.03, 0).add(this.from).applyAxisAngle(UP, yaw).add(s);
    this.camera.position.lerp(this.eye, k);
    this.camera.lookAt(this.aim.copy(this.look).applyAxisAngle(UP, yaw).add(s));
    this.world.update(this.camera);
  }

  /** Screen positions for name labels. */
  labels() {
    const v = new THREE.Vector3();
    return [...this.cast.values()].map((c) => {
      v.copy(c.s.root.position);
      v.y += c.z < -1 ? 2.2 : 2.02;
      v.project(this.camera);
      return { a: c.a, x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
    });
  }
}
