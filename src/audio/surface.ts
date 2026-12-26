import { BOXES, MAP } from '../../shared/map.js';

export type Surface = 'concrete' | 'wood' | 'grass' | 'gravel' | 'metal';

const KIND: Record<string, Surface> = {};
const as = (s: Surface, ks: string) => { for (const k of ks.split(' ')) KIND[k] = s; };
as('metal', 'cont catwalk stair stairtop plate sheet roof machine locker tank rail barrels wagon coil roller server console fridge van kiosk watertank silo furnace reactor dock');
as('wood', 'crate crates desk plank table counter shelf bed stall pallet');
as('grass', 'grass');
as('gravel', 'ground');
// The old capital is stone throughout, its stairs included.
const BY_MAP: Record<string, Record<string, Surface>> = { citadel: { stair: 'concrete', stairtop: 'concrete' } };

/** What the feet at this point stand on: the box top or floor cover right under them, else the map's ground. */
export function surfaceAt(x: number, y: number, z: number): Surface {
  const own = BY_MAP[MAP.id] ?? {}, of = (k: string) => own[k] ?? KIND[k] ?? 'concrete';
  let top = -1, found: Surface | null = null;
  for (const b of BOXES) {
    const h = b.max[1];
    if (h > top && h < y + 0.2 && h > y - 0.35 && x > b.min[0] - 0.3 && x < b.max[0] + 0.3 && z > b.min[2] - 0.3 && z < b.max[2] + 0.3) { top = h; found = of(b.k); }
  }
  if (found) return found;
  for (const f of MAP.floors as { x: number; z: number; w: number; d: number; k: string; y?: number }[]) {
    if (Math.abs((f.y ?? 0) - y) < 0.35 && Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2) return of(f.k);
  }
  const inside = Math.abs(x) < MAP.half.x && Math.abs(z) < MAP.half.z;
  return of(inside ? MAP.ground : MAP.outside ?? MAP.ground);
}
