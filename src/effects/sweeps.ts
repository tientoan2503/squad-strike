import { SWEEPS, shared } from '../world/mapshader';

/** Waves of sound that run over the map itself: along the ground, up the walls and over whatever stands in the way. */
export interface Sweep {
  at: [number, number, number]; reach: number; speed: number; tone: number;
  /** Metres of finer lines behind the front. */
  trail?: number; glow?: number;
  /** Runs one way in a strip this wide to each side. Left out: it runs to all sides. */
  yaw?: number; half?: number;
}

export class Sweeps {
  private live: (Sweep & { age: number })[] = [];

  run(s: Sweep) {
    this.live.push({ ...s, age: 0 });
    if (this.live.length > SWEEPS) this.live.shift();
  }
  update(dt: number) {
    for (const s of this.live) s.age += dt;
    this.live = this.live.filter((s) => s.age * s.speed < s.reach);
    for (let i = 0; i < SWEEPS; i++) {
      const s = this.live[i], col = shared.sweepCol.value[i];
      if (!s) { col.w = 0; continue; }
      const front = s.age * s.speed, yaw = s.yaw ?? 0, g = s.glow ?? 1.5;
      shared.sweepAt.value[i].set(...s.at, front);
      shared.sweepWay.value[i].set(-Math.sin(yaw), -Math.cos(yaw), s.half ?? 0, s.trail ?? 3);
      col.set(((s.tone >> 16) / 255) ** 2.2 * g, (((s.tone >> 8) & 255) / 255) ** 2.2 * g, ((s.tone & 255) / 255) ** 2.2 * g, Math.min(1, (1 - front / s.reach) * 2.2));
    }
  }
  clear() { this.live = []; this.update(0); }
}
