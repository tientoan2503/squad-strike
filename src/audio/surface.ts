import { BOXES, MAP } from '../../shared/map.js';

export type Surface = 'concrete' | 'tile' | 'wood' | 'stone' | 'gravel' | 'grass' | 'soft' | 'water' | 'grate' | 'metal' | 'crate';

const KIND: Record<string, Surface> = {};
const as = (s: Surface, ks: string) => { for (const k of ks.split(' ')) KIND[k] = s; };
// Hollow steel: containers, vehicles, sheet roofs, machines.
as('metal', 'cont roof sheet shutter van wagon tank machine locker fridge kiosk watertank silo furnace reactor barrels coil roller server console dock skylight bikes');
as('grate', 'catwalk stair stairtop plate rail beams rack');
as('crate', 'crate crates desk table counter shelf stall pallet spool baskets');
as('wood', 'plank');
as('tile', 'check tilefloor tfloor tileroof');
as('stone', 'oldstone stone ruinstone stonelow rock altar stele urn plinth');
as('soft', 'bed tyres');
as('grass', 'grass');
as('gravel', 'ground');
as('water', 'pond');
// The old capital is stone wherever nothing else is said.
const BY_MAP: Record<string, Record<string, Surface>> = { citadel: { stair: 'stone', stairtop: 'stone' } };
const FALLBACK: Record<string, Surface> = { citadel: 'stone' };

type Floor = { x: number; z: number; w: number; d: number; k: string; y?: number };

/** What the feet at this point stand on: the box top or floor cover right under them, else the map's ground. */
export function surfaceAt(x: number, y: number, z: number): Surface {
  const own = BY_MAP[MAP.id] ?? {}, of = (k: string) => own[k] ?? KIND[k] ?? FALLBACK[MAP.id] ?? 'concrete';
  // Covers overlap, a room's tiles inside a hall's plates: the smallest one is the one stood on.
  let cover: Floor | null = null;
  for (const f of MAP.floors as Floor[]) {
    if (Math.abs((f.y ?? 0) - y) < 0.35 && Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2 && (!cover || f.w * f.d < cover.w * cover.d)) cover = f;
  }
  let top = -1, found: Surface | null = null;
  for (const b of BOXES) {
    const h = b.max[1];
    if (h > top && h < y + 0.2 && h > y - 0.35 && x > b.min[0] - 0.3 && x < b.max[0] + 0.3 && z > b.min[2] - 0.3 && z < b.max[2] + 0.3) { top = h; found = of(b.k); }
  }
  // A cover laid on a platform counts; a step or crate rising above the cover is what the feet are on.
  if (cover && (!found || (cover.y ?? 0) > top - 0.05)) return of(cover.k);
  if (found) return found;
  for (const d of MAP.decor as { k: string; p: number[]; r?: number }[]) {
    if (d.k === 'puddle' && y < 0.3 && Math.hypot(x - d.p[0], z - d.p[2]) < (d.r ?? 1)) return 'water';
  }
  const inside = Math.abs(x) < MAP.half.x && Math.abs(z) < MAP.half.z;
  return of(inside ? MAP.ground : MAP.outside ?? MAP.ground);
}
