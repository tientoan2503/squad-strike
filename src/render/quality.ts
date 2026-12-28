import { load, save } from '../core/store';

export type Level = 'low' | 'mid' | 'high';
/** scale: most pixels per screen pixel. post: draw through a high-range buffer with this many samples; 0 draws straight to the screen. */
export const LEVELS: Record<Level, { name: string; scale: number; post: number; bloom: boolean; bumps: boolean; tex: number; shadow: number; moving: number; aniso: number }> = {
  low: { name: 'Thấp', scale: 0.85, post: 0, bloom: false, bumps: false, tex: 512, shadow: 2048, moving: 0, aniso: 2 },
  mid: { name: 'Vừa', scale: 1, post: 2, bloom: false, bumps: true, tex: 1024, shadow: 4096, moving: 1024, aniso: 4 },
  high: { name: 'Cao', scale: 1.5, post: 4, bloom: true, bumps: true, tex: 1024, shadow: 4096, moving: 2048, aniso: 8 },
};
const ORDER: Level[] = ['low', 'mid', 'high'];

/**
 * Keeps the picture smooth: first gives up sharpness, then effects.
 * Changing the level rebuilds the map and stops the game for a moment, so that waits until nobody is fighting.
 */
export class Quality {
  auto = true;
  level: Level = 'mid';
  /** Extra scaling chosen by the automatic setting. */
  k = 1;
  onLevel = () => {};
  onScale = () => {};
  private slow = 0; private fast = 0; private wait = 3;
  /** The highest level this machine has not yet proved too slow for. */
  private ceiling = 2;
  /** The level turned out too slow in a fight; go down at the next quiet moment. */
  private heavy = false;

  constructor() {
    const s = load('ss.quality'), top = ORDER.indexOf(load('ss.top') as Level);
    if (s in LEVELS) { this.auto = false; this.level = s as Level; } else if (load('ss.auto') in LEVELS) this.level = load('ss.auto') as Level;
    if (top >= 0) this.ceiling = top;
  }
  get spec() { return LEVELS[this.level]; }
  get scale() { return Math.min(devicePixelRatio, this.spec.scale) * this.k; }
  choose(s: Level | 'auto') {
    this.auto = s === 'auto';
    save('ss.quality', this.auto ? '' : s);
    save('ss.top', '');
    this.k = 1;
    this.ceiling = 2;
    this.heavy = false;
    if (s !== 'auto') this.level = s;
    this.onLevel();
  }
  private to(i: number) {
    this.level = ORDER[i];
    this.k = 1;
    this.heavy = false;
    this.slow = this.fast = 0;
    this.wait = 3;
    save('ss.auto', this.level);
    this.onLevel();
  }
  private sharpness(k: number) { this.k = k; this.onScale(); }
  /**
   * Called every frame with the time since the last one, in seconds.
   * mood: 'fight' while the player is alive, 'dead' until they are back, 'menu' outside a match.
   */
  frame(dt: number, mood: 'fight' | 'dead' | 'menu') {
    const i = ORDER.indexOf(this.level);
    if (this.heavy && mood !== 'fight') {
      this.ceiling = i - 1;
      save('ss.top', ORDER[i - 1]);
      this.to(i - 1);
      return;
    }
    if (dt > 0.25 || (this.wait -= dt) > 0) { this.slow = this.fast = 0; return; }
    this.slow = dt > 1 / 50 ? this.slow + dt : Math.max(0, this.slow - dt * 1.5);
    this.fast = dt < 1 / 56 ? this.fast + dt : Math.max(0, this.fast - dt * 4);
    if (this.slow > 0.9) {
      this.slow = this.fast = 0;
      this.wait = 0.6;
      // A machine that struggles here has nothing to spare for a higher level.
      if (mood !== 'menu') this.ceiling = Math.min(this.ceiling, i);
      if (this.k > 0.75) this.sharpness(Math.max(0.7, this.k - 0.12));
      else {
        this.heavy = this.auto && i > 0;
        if (this.k > 0.55) this.sharpness(this.k - 0.08);
      }
    } else if (this.fast > 9 && mood === 'menu') {
      // Never during a match: what was too slow in one fight would be again in the next, and the picture would go back and forth.
      this.fast = 0;
      if (this.k < 1) this.sharpness(Math.min(1, this.k + 0.1)); else if (this.auto && i < this.ceiling) this.to(i + 1);
    }
  }
}
