// Typed view of the shared balance tables.
import * as C from '../../shared/config.js';

export interface Weapon {
  name: string; kind: string; dmg: number; head: number; rpm: number; mag: number; reload: number; auto: boolean;
  pellets: number; spread: number; ads: number; adsFov: number; up: number; side: number; climb: number; range: number; scope?: boolean; bolt?: number; sidearm?: boolean; quiet?: boolean;
}
export interface Skill { id: string; name: string; desc: string; cd: number; dur: number; ult?: number; radius?: number; speed?: number; reach?: number; wall?: string }
export interface Agent {
  name: string; role: string; line: string; tip: string; hard: number; hp: number; speed: number; weapons: string[]; color: number;
  skills: Skill[]; passive: { id: string; name: string; desc: string };
}
export const WEAPONS = C.WEAPONS as Record<string, Weapon>;
export const AGENTS = C.AGENTS as unknown as Record<string, Agent>;
export const ROLES = C.ROLES as Record<string, { name: string; desc: string }>;
export const PROJ = C.PROJ as Record<string, { speed: number; up: number; grav: number; fuse: number; impact: boolean; radius: number; dmg: number }>;
export const LIMITS = C.LIMITS as Record<string, number>;
export const boost = C.boost as (ids: Iterable<string>, stat: 'speed' | 'rate' | 'reload') => number;
export const partDamage = C.partDamage as (w: Weapon, part: string) => number;
export { F, MOVE, PLAYER, SHIELD, SMOKE, FIRE, MIRE, BLIZZARD, WALL, DRUM, LOCK, BUG, TURRET, TARGETS, SQUAD, MAX_PLAYERS, nadeCount } from '../../shared/config.js';

/** Colours follow the viewer: your own side is always blue, everyone to shoot at is always red. */
export const OWN = 0x3ec1ff, FOE = 0xff4a3d;
export const KEYS = ['Q', 'E', 'C', 'X'];
export const TEAMS: Record<string, string> = { red: 'Đội Sơn', blue: 'Đội Hải' };
