/** How a weapon moves and flashes in the hands. */
interface Handling {
  /** Size of the muzzle flash. */
  flash: number;
  /** How far the bolt, slide or hammer can travel back. */
  travel: number;
  /** Leaves the hand: it goes forward, not back into the shoulder. */
  thrown?: boolean;
}
const USUAL: Handling = { flash: 0.2, travel: 0.06 };
const OWN: Record<string, Partial<Handling>> = {
  shotgun: { flash: 0.4 },
  sniper: { flash: 0.42 },
  br: { flash: 0.26 },
  lmg: { flash: 0.27 },
  dmr: { flash: 0.24 },
  smg: { flash: 0.13 },
  carbine: { flash: 0.06 },
  drumgun: { flash: 0.22 },
  pistol: { flash: 0.16 },
  mpistol: { flash: 0.17 },
  revolver: { flash: 0.3, travel: 0.012 },
  blade: { flash: 0, travel: 0, thrown: true },
  beam: { flash: 0, travel: 0 },
};
const all = new Map<string, Handling>();
export function handling(id: string) {
  let h = all.get(id);
  if (!h) all.set(id, (h = { ...USUAL, ...OWN[id] }));
  return h;
}
