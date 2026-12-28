import { load, save } from '../core/store';

export type Level = 'low' | 'mid' | 'high';
/** scale: most pixels per screen pixel. post: draw through a high-range buffer with this many samples; 0 draws straight to the screen. */
export const LEVELS: Record<Level, { name: string; scale: number; post: number; bloom: boolean; bumps: boolean; tex: number; shadow: number; moving: number; aniso: number }> = {
  low: { name: 'Thấp', scale: 0.85, post: 0, bloom: false, bumps: false, tex: 512, shadow: 2048, moving: 0, aniso: 2 },
  mid: { name: 'Vừa', scale: 1, post: 2, bloom: false, bumps: true, tex: 1024, shadow: 4096, moving: 1024, aniso: 4 },
  high: { name: 'Cao', scale: 1.5, post: 4, bloom: true, bumps: true, tex: 1024, shadow: 4096, moving: 2048, aniso: 8 },
};
const ORDER: Level[] = ['low', 'mid', 'high'];

/** Keeps the picture smooth: first gives up sharpness, then effects. */
export class Quality {
  auto = true;
  level: Level = 'mid';
  /** Extra scaling chosen by the automatic setting. */
  k = 1;
  onLevel = () => {};
  onScale = () => {};
  private slow = 0; private fast = 0; private ceiling = 2; private wait = 3;

  constructor() {
    const s = load('ss.quality');
    if (s in LEVELS) { this.auto = false; this.level = s as Level; } else if (load('ss.auto') in LEVELS) this.level = load('ss.auto') as Level;
  }
  get spec() { return LEVELS[this.level]; }
  get scale() { return Math.min(devicePixelRatio, this.spec.scale) * this.k; }
  choose(s: Level | 'auto') {
    this.auto = s === 'auto';
    save('ss.quality', this.auto ? '' : s);
    this.k = 1;
    this.ceiling = 2;
    if (s !== 'auto') this.level = s;
    this.onLevel();
  }
  private to(i: number) { this.level = ORDER[i]; this.k = 1; this.wait = 3; save('ss.auto', this.level); this.onLevel(); }
  /** Called every frame with the time since the last one, in seconds. calm: nobody is fighting, so a short stutter does no harm. */
  frame(dt: number, calm: boolean) {
    if (dt > 0.25 || (this.wait -= dt) > 0) { this.slow = this.fast = 0; return; }
    this.slow = dt > 1 / 50 ? this.slow + dt : Math.max(0, this.slow - dt * 1.5);
    this.fast = dt < 1 / 56 ? this.fast + dt : Math.max(0, this.fast - dt * 4);
    const i = ORDER.indexOf(this.level);
    if (this.slow > 0.9) {
      this.slow = this.fast = 0;
      this.wait = 0.6;
      if (this.k > 0.75) { this.k = Math.max(0.7, this.k - 0.12); this.onScale(); } else if (this.auto && i > 0) { this.ceiling = i - 1; this.to(i - 1); } else if (this.k > 0.55) { this.k -= 0.08; this.onScale(); }
    } else if (this.fast > 9 && calm) {
      this.fast = 0;
      if (this.k < 1) { this.k = Math.min(1, this.k + 0.1); this.onScale(); } else if (this.auto && i < Math.min(2, this.ceiling)) this.to(i + 1);
    }
  }
}
