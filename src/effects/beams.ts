import * as THREE from 'three';
import { Ribbon } from './ribbon';

/** Lightning that keeps running from somebody's hands to whatever they hit, for as long as they hold the trigger. */
type V3 = [number, number, number];
interface Beam { bands: Ribbon[]; from: () => V3; to: V3; until: number; next: number; lines: V3[][] }

const BOLT = 'float e = 1. - abs(v.x); k = vec4(c * (.6 + e * .95), smoothstep(0., .8, e) * smoothstep(.1, 1.6, v.y));';
/** Half width, how far it strays and colour: a wide glow, the bolt itself, and two thin ones that wander around it. */
const BANDS: [number, number, number][] = [[0.13, 0.1, 0xb84a10], [0.026, 0.1, 0xffe2b4], [0.012, 0.4, 0xff9a3a], [0.01, 0.55, 0xff8020]];
const POINTS = 26, HOLD = 130, FLICKER = 36;

/** A crooked line, tied down at both ends. */
function crooked(a: V3, b: V3, stray: number): V3[] {
  return Array.from({ length: POINTS }, (_, i) => {
    const k = i / (POINTS - 1), w = Math.sin(k * Math.PI) ** 0.5 * stray;
    return a.map((c, j) => c + (b[j] - c) * k + (Math.random() - 0.5) * w * 2) as V3;
  });
}

export class Beams {
  private live = new Map<number, Beam>();
  constructor(private scene: () => THREE.Scene, private now: () => number) {}

  sample() { const g = new THREE.Group(); g.add(new Ribbon(4, BOLT, { blending: THREE.AdditiveBlending }).mesh); return g; }
  /** One more shot by `id`. from: where the lightning leaves their hands, as they move. */
  strike(id: number, from: () => V3, to: V3) {
    let b = this.live.get(id);
    if (!b) {
      b = { bands: BANDS.map(([, , c]) => { const r = new Ribbon(POINTS, BOLT, { blending: THREE.AdditiveBlending }); r.uniforms.c.value.setHex(c); this.scene().add(r.mesh); return r; }), from, to, until: 0, next: 0, lines: [] };
      this.live.set(id, b);
    }
    Object.assign(b, { from, to, until: this.now() + HOLD });
  }
  update(eye: THREE.Vector3) {
    const now = this.now();
    for (const [id, b] of this.live) {
      if (now > b.until) { for (const r of b.bands) r.dispose(); this.live.delete(id); continue; }
      const from = b.from();
      if (now > b.next) { b.next = now + FLICKER; b.lines = BANDS.map(([, stray]) => crooked(from, b.to, stray)); b.lines[0] = b.lines[1]; }
      b.bands.forEach((r, i) => { b.lines[i][0] = from; r.lay(b.lines[i], BANDS[i][0], eye); });
    }
  }
  clear() { for (const b of this.live.values()) for (const r of b.bands) r.dispose(); this.live.clear(); }
}
