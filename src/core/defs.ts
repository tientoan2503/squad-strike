// Typed view of the shared balance tables.
import * as C from '../../shared/config.js';

export interface Weapon {
  name: string; kind: string; dmg: number; head: number; rpm: number; mag: number; reload: number; auto: boolean;
  pellets: number; spread: number; bloom: number; run: number; up: number; side: number; climb: number; range: number; scope?: { fov: number; spread: number }; sight?: number; bolt?: number; draw?: number; aim?: number; walk?: number; free?: { up: number; side: number }; held?: number; jolt?: number; low?: number; sidearm?: boolean; quiet?: boolean;
}
export interface Skill { id: string; name: string; desc: string; cd: number; dur: number; ult?: boolean; aim?: boolean; radius?: number; speed?: number; reach?: number; again?: string; charges?: number; shots?: number; hold?: number }
export interface Agent {
  name: string; role: string; line: string; combo: { name: string; steps: string[]; desc: string }; hard: number; hp: number; speed: number; weapons: string[]; color: number;
  skills: Skill[]; passive: { id: string; name: string; desc: string };
}
export const WEAPONS = C.WEAPONS as Record<string, Weapon>;
export const AGENTS = C.AGENTS as unknown as Record<string, Agent>;
const SKILLS = new Map(Object.values(AGENTS).flatMap((a) => a.skills).map((s) => [s.id, s.name]));
export const skillName = (id: string) => SKILLS.get(id) ?? id;
export const ROLES = C.ROLES as Record<string, { name: string; desc: string }>;
export const PROJ = C.PROJ as unknown as Record<string, { speed: number; up?: number; reach?: number; bursts?: number; grav: number; fuse: number; impact: boolean; bounces?: number; radius: number; dmg: number }>;
/** Milliseconds a skill may still be waiting and be usable all the same, and how many uses are in store. */
export const spare = C.spare as (s: Skill) => number;
export const stock = C.stock as (s: Skill, ready: number, now: number) => number;
export const LIMITS = C.LIMITS as Record<string, number>;
export const boost = C.boost as (ids: Iterable<string>, stat: 'speed' | 'slide' | 'rate' | 'reload') => number;
export const partDamage = C.partDamage as (w: Weapon, part: string) => number;
export const hipOf = C.hipOf as (w: Weapon) => { spread: number; kick: number };
export const handlingOf = C.handlingOf as (w: Weapon) => { draw: number; aim: number; walk: number };
export { HAWK, SANCTUM, VOLCANO, SLAM, STRIKE, BEATS, F, MOVE, ORB, ULT, PLAYER, SHIELD, SMOKE, FIRE, WIRE, THORNS, SEED, BLIZZARD, DRUM, LOCK, BUG, TURRET, OWL, KEG, MAGNET, DRILL, DISC, GLOOM, QUAKE, COMBO, CONJURED, TARGETS, SQUAD, MAX_PLAYERS, nadeCount, gunsOnly, KILLS, MINUTES } from '../../shared/config.js';

/** Colours follow the viewer: your own side is always blue, everyone to shoot at is always red. */
export const OWN = 0x3ec1ff, FOE = 0xff4a3d;
export const TEAMS: Record<string, string> = { red: 'Đội Sơn', blue: 'Đội Hải' };
