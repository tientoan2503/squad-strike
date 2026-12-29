// Somebody being finished off in a match: both figures follow what the server said when it began, not the usual stream of places.
import { clock, moments, type Times } from '../../shared/execute.js';
import type { Msg } from '../net/net';

type V3 = [number, number, number];
const ease = (t: number, a: number, b: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const turned = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Takedown {
  /** Seconds since it began. */
  t = 0;
  /** The knife has done its work; the body stands until it is let go of. */
  dead = false;
  readonly k: number;
  readonly v: number;
  readonly times: Times;
  readonly when: ReturnType<typeof moments>;
  /** now: the time by the clock of the server, in ms. */
  constructor(private m: Msg, private began: number) { this.k = m.k; this.v = m.v; this.times = m.tm; this.when = moments(m.tm); }

  /** Follows the clock and not the frames, or a slow machine would still be at it when the server is done. */
  run(now: number) { this.t = Math.max(0, now - this.began) / 1000; }
  has(id: number) { return id === this.k || id === this.v; }
  /** Whether it still says where this one stands. The killer is free again once the hand is back on the gun. */
  holds(id: number) { return id === this.v || (id === this.k && this.t < this.when.view); }
  get yaw(): number { return this.m.yaw; }
  /** Where one of the two stands now, and which way they face. */
  spot(id: number): { p: V3; yaw: number } {
    const { m } = this, c = clock(this.t, this.times), k = ease(c, 0, 0.2);
    if (id === this.v) return { p: m.at, yaw: turned(m.vy, m.yaw, ease(c, 0.04, 0.24)) };
    return { p: (m.from as V3).map((a, i) => a + (m.stand[i] - a) * k) as V3, yaw: turned(m.ky, m.yaw, k) };
  }
  /** Between the two, for the camera to look at. */
  get middle(): V3 { return [0, 1, 2].map((i) => (this.m.at[i] + this.m.stand[i]) / 2) as V3; }
}
