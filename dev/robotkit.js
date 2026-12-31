// The skills of the robot: numbers, and the rules that need no picture. Shared by dev/robotskills.ts and its test.
// Seconds, metres and points of health. The keys are those of the game; the rocket is on the key of the grenade.
export const KIT = {
  vent: { key: 'KeyC', name: 'Bộc Phá', icon: 'quake', cd: 12, reach: 7, cool: 50, push: 14, dmg: 50 },
  wall: { key: 'KeyQ', name: 'Thành Lũy', icon: 'shield', cd: 16, dur: 5, hp: 250, /** Radians to either side of straight ahead. */ half: 0.95 },
  hook: { key: 'KeyE', name: 'Đoạt Hồn', icon: 'grapple', cd: 10, reach: 24, speed: 48, /** The claw catches whoever is this close to its way. */ wide: 0.75, dmg: 30, slow: 2.5, yank: 14 },
  rain: { key: 'KeyX', name: 'Hỏa Vũ', icon: 'strike', cd: 25, count: 8, from: 5, gap: 1.9, beat: 0.13, radius: 2.8, dmg: 70, burn: 6, fire: 1.7, dps: 25 },
  rocket: { key: 'KeyG', name: 'Rocket', icon: 'rocket', cd: 6, radius: 3.4, dmg: 90 },
};
/** The wrench of the pilot. every: seconds from one blow to the next, at: how far into it the blow lands. dmg: about 80 percent of the health of a person (135 to 175), so anybody falls at the second blow. */
export const WRENCH = { every: 0.55, at: 0.2, reach: 2.4, half: 0.75, dmg: 120, push: 6 };

/**
 * A new robot comes down from the sky and catches the cat, who jumps up to it. time: seconds in all, land: when its feet hit the ground; from: metres it falls; leap: how high the cat jumps; seat: how high above its feet the cat goes in.
 * Nothing hurts the cat or the robot until the time is over. Whoever stands under it takes dmg and is thrown (push) out of the radius.
 */
export const CALL = { time: 0.9, land: 0.6, from: 14, leap: 2.2, seat: 1.2, dmg: 60, radius: 3, push: 11 };
const part = (t) => Math.min(1, Math.max(0, t / CALL.land));
/** How high the feet of the robot are, t seconds after the call: its nozzles brake it a little. */
export const fallAt = (t) => CALL.from * (1 - part(t)) ** 1.3;
/** How high the cat is: up fast, and there it waits. */
export const leapAt = (t) => CALL.leap * (1 - (1 - Math.min(1, part(t) / 0.75)) ** 2);
/** When the robot swallows it. */
export const caught = (t) => fallAt(t) + CALL.seat <= leapAt(t);

/** Steam takes heat off the gun, but a gun that is locked stays locked. */
export function vent(gun) { if (!(gun.lock > 0)) gun.heat = Math.max(0, gun.heat - KIT.vent.cool); }

/** The angle from the way somebody faces (yaw 0 is -z) to a point, 0 to pi. */
export function off(at, yaw, to) {
  const a = Math.atan2(-(to.x - at.x), -(to.z - at.z)) - yaw;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}

/** What gets past the shield of a hit from somewhere. wall: { left, hp }. The hit that breaks it does not get through. */
export function soak(wall, dmg, angle) {
  if (wall.left <= 0 || wall.hp <= 0 || angle > KIT.wall.half) return dmg;
  wall.hp = Math.max(0, wall.hp - dmg);
  if (!wall.hp) wall.left = 0;
  return 0;
}

/** How far from the robot the rockets of the rain come down, with this much free way ahead. */
export function row(free) {
  const { count, from, gap } = KIT.rain, out = [];
  for (let i = 0; i < count; i++) { const d = from + i * gap; if (d <= free - 0.6) out.push(d); }
  // With a wall close by the first one still falls, in front of it.
  return out.length ? out : [Math.max(2, free - 0.8)];
}

/** Damage of a blast: full in the middle half, half of it at the edge. */
export function blastAt(dmg, radius, d) { return d >= radius ? 0 : Math.round(dmg * (1 - 0.5 * Math.max(0, d / radius * 2 - 1))); }

/** The glass in front of the pilot: every time the armour comes down to one of these it breaks further. The last one is the end of the robot. */
export const GLASS = [80, 60, 40, 20, 0];
/** How many of the breaks the glass has with this much armour. */
export const breaks = (armour) => GLASS.filter((n) => armour <= n).length;
/** Seconds between two faults of the screen on the console, on average, for each number of breaks; 0 is never. */
export const FAULT = [0, 0, 6, 3, 1.4, 0.7];

/** How the robot looks from outside after each of those breaks. wait: how long from one burst of sparks to the next (1 is about a second); smoke: puffs a second from each hole; tone: its colour; soot: how much of the paint is black. */
export const HARM = [
  { wait: 1, smoke: 0, tone: 0x8a8684, soot: 0 },
  { wait: 1.3, smoke: 3, tone: 0x8a8684, soot: 0.05 },
  { wait: 1.1, smoke: 5, tone: 0x5c5856, soot: 0.15 },
  { wait: 1, smoke: 6, tone: 0x2e2a29, soot: 0.3 },
  { wait: 0.85, smoke: 7, tone: 0x1c1a1a, soot: 0.5 },
  { wait: 0.6, smoke: 8, tone: 0x141212, soot: 0.7 },
];
