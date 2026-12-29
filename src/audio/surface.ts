import { PLAYER } from '../../shared/config.js';
import { BOXES, MAP, clear, topAt } from '../../shared/map.js';

export type Surface = 'concrete' | 'tile' | 'wood' | 'stone' | 'gravel' | 'grass' | 'soft' | 'water' | 'grate' | 'metal' | 'crate';

/** What each paving of the maps sounds like. */
const PAVING: Record<string, Surface> = { sand: 'gravel', soil: 'gravel', cobble: 'stone', fan: 'stone', marble: 'tile', terra: 'tile', patio: 'tile', plank: 'wood', grass: 'grass' };
/** What things people climb onto are made of; whatever is not listed is masonry. */
const THING: Record<string, Surface> = { car: 'metal', bell: 'metal', crate: 'crate', crates: 'crate', stand: 'crate', shelf: 'crate', barrels: 'crate', tarp: 'soft', sacks: 'soft', planter: 'grass', fountain: 'water', crate_low: 'crate', barrel: 'crate', cart: 'crate', awning: 'soft', lantern: 'metal', log: 'wood', stump: 'wood', oak: 'wood', crystal: 'tile' };

type Paved = { k: string; p: number[]; w: number; d: number; m: string };
const paving = (m: string): Surface => PAVING[m] ?? 'stone';
const under = (kind: string, x: number, z: number) => (MAP.decor as Paved[]).find((f) => f.k === kind && Math.abs(x - f.p[0]) <= f.w / 2 && Math.abs(z - f.p[2]) <= f.d / 2);

/** What the feet at this point stand on: the thing or raised ground right under them, else the paving of the street. */
export function surfaceAt(x: number, y: number, z: number): Surface {
  const w = (MAP as { water?: { r: number[]; y: number } }).water;
  if (w && y < w.y - 0.08 && x > w.r[0] && x < w.r[2] && z > w.r[1] && z < w.r[3]) return 'water';
  let top = -1, box: { k: string; m?: string; prop?: string } | null = null;
  for (const b of BOXES) {
    const h = topAt(b, x, z, PLAYER.r);
    if (h > top && h < y + 0.2 && h > y - 0.35 && !clear(b, x, z, 0.3)) { top = h; box = b; }
  }
  if (box?.k === 'ground' || box?.k === 'earth' || box?.k === 'arch') return paving(box.m!);
  // Slopes and stairs collide as boxes without a kind; how they look is in the decor.
  const kind = box?.prop ?? box?.k;
  if (kind) return THING[kind] ?? 'stone';
  const slope = box && under('ramp', x, z);
  if (slope) return paving(slope.m);
  const inside = Math.abs(x) < MAP.half.x && Math.abs(z) < MAP.half.z;
  return paving(under('floor', x, z)?.m ?? (inside ? MAP.ground : MAP.outside ?? MAP.ground));
}
