// Shows how one figure finishes off another on /dev/, at any moment of it.
import * as THREE from 'three';
import { loadAgents } from '../src/characters/kit';
import { clock, moments, type Times } from '../shared/execute.js';
import { NEAR, approach } from '../src/characters/execute';
import { FALL, type Fall } from '../src/characters/fall';
import { Soldier, type Pose } from '../src/characters/soldier';

interface Clocks { dead: number; fall: Fall | null }
const STAND: Pose = { vx: 0, vz: 0, pitch: 0, flags: 0 };

export class Duel {
  victim: Soldier | null = null;
  private killer: Soldier | null = null;
  private down = FALL;
  private wanted = '';
  constructor(private scene: THREE.Object3D) {}
  /** Until the victim lies still. */
  length(times: Times) { const { free, done } = moments(times); return Math.max(done, free + this.down) + 0.15; }

  async wear(id: string) {
    this.wanted = id;
    await loadAgents([id]);
    if (this.wanted !== id) return;
    this.victim?.dispose();
    this.victim = new Soldier(id, 0);
    this.victim.root.visible = false;
    this.victim.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.castShadow = true; });
    this.scene.add(this.victim.root);
    this.killer = null;
  }
  /** Both as they are t seconds into it, looking along yaw. */
  show(killer: Soldier, t: number, yaw: number, times: Times) {
    const v = this.victim, { free, done } = moments(times);
    if (!v) return;
    if (this.killer !== killer) { this.killer = killer; v.revive(); }
    v.root.visible = true;
    const put = (s: Soldier, far: number) => { s.root.position.set(-Math.sin(yaw) * far, 0, -Math.cos(yaw) * far); s.root.rotation.y = yaw; };
    put(v, NEAR / 2);
    put(killer, -NEAR / 2 - approach(clock(t, times)));
    const c = v as unknown as Clocks;
    if (t < free || !v.act) {
      v.revive();
      v.execute('victim', killer, times);
      for (const s of [v, killer]) { s.relaxed = 0; s.rest = ''; }
    }
    v.act!.t = Math.min(t, free);
    if (t >= free && c.dead < 0) {
      v.update(0, STAND);
      // The arm that lets go gives a push forward.
      v.die({ push: { x: -Math.sin(yaw) * 0.6, z: -Math.cos(yaw) * 0.6 }, v: { x: 0, z: 0 }, crouch: 0.5, reach: 4 });
      this.down = c.fall!.length;
    }
    if (c.dead >= 0) c.dead = Math.max(0, t - free);
    v.update(0, STAND);
    if (t < done) { killer.execute('killer', v, times); killer.act!.t = t; } else killer.act = null;
    killer.update(0, STAND);
  }
  hide(killer: Soldier | null) {
    if (!this.victim?.root.visible) return;
    this.victim.revive();
    this.victim.root.visible = false;
    if (killer) { killer.act = null; killer.root.position.set(0, 0, 0); }
  }
  /** Runs every blend out, for both to stand still in the plain stance. */
  ready(killer: Soldier) { for (const s of [this.victim, killer]) if (s) { s.revive(); for (let i = 0; i < 60; i++) s.update(1 / 30, STAND); } }
}
