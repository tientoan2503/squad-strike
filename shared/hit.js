// Where a bullet meets a body. The same shapes decide the hit on the server and the spark on the shooter's screen.
import { F, PLAYER, WIRE } from './config.js';
import { pacing } from './gait.js';
import { highness, wayAhead } from './mantle.js';
import { rayBox } from './map.js';
import data from './hitbox.json' with { type: 'json' };
import vaults from './hitvault.json' with { type: 'json' };

/**
 * The numbers of hitbox.json: for every way to stand or move a full set, `all` for everyone and `own` for the agents with zones of their own.
 * Measured from the moving figures by dev/fit.ts and adjusted by hand on /dev/.
 */
export const HITS = data;
/** Every way to stand or move that has zones of its own, named as in src/pose.json. */
export const MOTIONS = ['idle', 'ads', 'crouch', 'crouchAds', 'run', 'back', 'side', 'sprint', 'aimWalk', 'sneak', 'sneakAds', 'air', 'slide'];
/**
 * The zones that follow the body through one motion from start to end. Written by dev/fit.ts only.
 * For each agent lists of moments, evenly spread, with the numbers in the order of hitbox.json. low and high: the way over low and over high things. kill: finishing somebody off.
 * pace: how much longer than usual the agent takes over things, low and high. from: which poses the zones of each motion belong to.
 */
export const VAULTS = vaults;
/** Boxes, and rounded rods from one joint to the next. L and R: the left and the right of the player. A fore arm ends at the finger tips. */
export const BOXES = ['neck', 'chest', 'belly'], LIMBS = ['upperL', 'upperR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
const BOX = ['Side', 'Up', 'Out', 'Wide', 'Tall', 'Deep'], ROD = ['Side', 'Up', 'Out', 'Side2', 'Up2', 'Out2', 'R'];
/** The numbers in their order: four for the ball of the head, six for a box, seven for a rod: the end nearer to the trunk, the other end, how thick. */
export const NUMBERS = ['headSide', 'headUp', 'headOut', 'headR', ...BOXES.flatMap((b) => BOX.map((s) => b + s)), ...LIMBS.flatMap((b) => ROD.map((s) => b + s))];
const at = (part) => NUMBERS.indexOf(part + 'Side');
/** What a bullet is told to have hit: the left and the right one are the same. The names are those of PARTS in config.js. */
const NAMED = Object.fromEntries([...BOXES, ...LIMBS].map((b) => [b, b.replace(/[LR]$/, '')])), AT = Object.fromEntries([...BOXES, ...LIMBS].map((b) => [b, at(b)]));
const ARMS = LIMBS.filter((b) => /^(upper|fore)/.test(b)), LEGS = LIMBS.filter((b) => !ARMS.includes(b));
/** The joints that go to and fro with the steps, and where their numbers are: one joint ends one rod and begins the next. */
export const JOINTS = ['L', 'R'].flatMap((a) => [['thigh'], ['thigh', 'shin'], ['shin', 'foot'], ['foot'], ['upper'], ['upper', 'fore'], ['fore']].map((l, i) => l.map((b, k) => [b + a, l.length > 1 ? !k : i === 3 || i === 6])));
const JOINED = JOINTS.map((l) => l.map(([b, far]) => AT[b] + (far ? 3 : 0)));
let lists = {};
const listOf = (agent, motion) => (lists[`${agent} ${motion}`] ??= ((set) => NUMBERS.map((n) => set[n]))(HITS.own[agent]?.[motion] ?? HITS.all[motion]));
/** Puts other numbers into use at once. Dev tools only. */
export function useHits(next) {
  Object.assign(HITS, next);
  lists = {};
}
export const useVaults = (next) => { Object.assign(VAULTS, next); };

const mix = (a, b, k) => a + (b - a) * k;
/** How far somebody is into each way to stand or move. dx, dz: the way they go, to their left and to the front. gait, strafe: as in gait.js. steps: where in their steps they are, in radians. */
export const still = () => ({ crouch: 0, slide: 0, ads: 0, sprint: 0, air: 0, speed: 0, dx: 0, dz: 1, gait: 0, strafe: 0, steps: 0 });
/** How fast one gets into them. */
const RATES = [['crouch', F.CROUCH, 12], ['slide', F.SLIDE, 12], ['ads', F.ADS, 12], ['sprint', F.SPRINT, 9], ['air', F.AIR, 12]];
/** Goes on by dt seconds. The figure everybody sees and the zones on the server both go by this, so they change together. vx: to the left, vz: to the front. */
export function follow(m, dt, f, vx, vz) {
  const k = (r) => 1 - Math.exp(-r * dt), speed = Math.hypot(vx, vz);
  for (const [n, bit, r] of RATES) m[n] += ((f & bit ? 1 : 0) - m[n]) * k(r);
  m.speed += (speed - m.speed) * k(12);
  if (speed > 0.3) { m.dx += (vx / speed - m.dx) * k(10); m.dz += (vz / speed - m.dz) * k(10); }
  return m;
}
/** The same from two places dt seconds apart, for an agent looking along yaw. Counts the steps as well. */
export function walked(agent, m, dt, f, a, b, yaw) {
  let vx = (b.x - a.x) / dt, vz = (b.z - a.z) / dt;
  // Whoever is somewhere else at once has not run there.
  if (Math.hypot(b.x - a.x, b.z - a.z) > 5) vx = vz = 0;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const left = -vx * c + vz * s, ahead = -vx * s - vz * c, pace = pacing(follow(m, dt, f, left, ahead), dt, VAULTS[agent]?.gait ?? [0, 0, 0, 0], left, ahead);
  if (m.speed > 0.2) m.steps += dt * pace;
  return m;
}
/** Between two of them. */
export const between = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, mix(a[n], b[n], k)]));

/** What share each motion has, the way src/characters/soldier.ts mixes the poses. */
function shares(m) {
  const moving = Math.min(1, m.speed / 2.5), run = m.sprint * (1 - m.ads), fore = Math.max(0, m.dz) ** 2, aft = Math.max(0, -m.dz) ** 2;
  const ground = (1 - m.air) * (1 - m.slide), up = ground * (1 - m.crouch) * (1 - run), low = ground * m.crouch, walk = up * (1 - m.ads) * moving;
  return {
    idle: up * (1 - m.ads) * (1 - moving), run: walk * fore, back: walk * aft, side: walk * (1 - fore - aft), ads: up * m.ads * (1 - moving), aimWalk: up * m.ads * moving, sprint: ground * (1 - m.crouch) * run,
    crouch: low * (1 - m.ads) * (1 - moving), sneak: low * (1 - m.ads) * moving, crouchAds: low * m.ads * (1 - moving), sneakAds: low * m.ads * moving, air: m.air * (1 - m.slide), slide: m.slide,
  };
}
/** The motion somebody is in who has been in it for a while, by their flags alone. */
export function motionOf(f) {
  const [sneaks, aims] = [f & F.CROUCH, f & F.ADS];
  return f & F.SLIDE ? 'slide' : f & F.AIR && !(f & F.VAULT) ? 'air' : !(f & F.MOVING) ? (sneaks ? (aims ? 'crouchAds' : 'crouch') : aims ? 'ads' : 'idle')
    : sneaks ? (aims ? 'sneakAds' : 'sneak') : aims ? 'aimWalk' : f & F.SPRINT ? 'sprint' : 'run';
}
/** The way over what is in front of somebody at `from` {x, y, z, yaw}, at the pace of the agent. */
export function vaulting(agent, from) {
  const m = wayAhead(from), [low, high] = VAULTS[agent]?.pace ?? [1, 1];
  return { ...m, time: m.time * mix(low, high, highness(m.top - m.y)) };
}
/** Turns what is `up` above and `out` in front of a point by a: up and back for looking up. */
const tilt = (up, out, a) => [up * Math.cos(a) + out * Math.sin(a), out * Math.cos(a) - up * Math.sin(a)];
/** From the neck to the middle of the head. */
const NECK = { up: 0.13, out: 0.1 };
/** Looking up or down the upper body goes along a little, the head and the arms with the gun nearly all the way, as in src/characters/soldier.ts. */
function lean(n, pitch) {
  const { chest, belly } = AT, waist = [n[belly + 1] + n[belly + 4] * 0.2, n[belly + 2]];
  const about = (i, a, [u, o]) => { const [up, out] = tilt(n[i + 1] - u, n[i + 2] - o, a); n[i + 1] = u + up; n[i + 2] = o + out; };
  const shoulder = [n[chest + 1] + n[chest + 4] * 0.35, n[chest + 2]], neck = [n[1] - NECK.up, n[2] - NECK.out];
  const [su, so] = tilt(shoulder[0] - waist[0], shoulder[1] - waist[1], pitch * 0.35), [nu, no] = tilt(neck[0] - waist[0], neck[1] - waist[1], pitch * 0.35), [hu, ho] = tilt(NECK.up, NECK.out, pitch * 0.85);
  for (const b of ['chest', 'neck']) about(AT[b], pitch * 0.35, waist);
  n[1] = waist[0] + nu + hu;
  n[2] = waist[1] + no + ho;
  for (const b of ARMS) for (const i of [AT[b], AT[b] + 3]) {
    about(i, pitch * 0.9, shoulder);
    n[i + 1] += waist[0] + su - shoulder[0];
    n[i + 2] += waist[1] + so - shoulder[1];
  }
}
/** Puts the joints where they are at one moment of the steps. key: which steps. share: how much of them; high: the same for up and down. */
function tread(n, agent, key, steps, share, high = share) {
  const set = VAULTS[agent]?.steps?.[key];
  if (!set || share < 0.001) return;
  const u = (((steps / (Math.PI * 2)) % 1) + 1) % 1 * set.length, i = Math.floor(u) % set.length, a = set[i], b = set[(i + 1) % set.length], k = u - Math.floor(u);
  // Kept as whole centimetres away from the numbers of the motion.
  JOINED.forEach((ends, j) => { for (let c = 0; c < 3; c++) { const v = mix(a[j * 3 + c], b[j * 3 + c], k) * (c === 1 ? high : share) * 0.01; for (const e of ends) n[e + c] += v; } });
}
/** From straight ahead to straight back, an eighth of a turn apart: on the left, on the right. A run across is a way of its own and not the middle of its neighbours. */
export const WAYS = [['run', 'aheadL', 'side', 'behindL', 'back'], ['run', 'aheadR', 'sideR', 'behindR', 'back']];
/** Walked rather than run, so that the feet go as far each way as the body does. To the left and right with L and R behind the name. */
const AROUND = ['aimWalk', 'sneak', 'sneakAds'];
/** All steps that are measured. */
export const STEPS = [...new Set(WAYS.flat()), 'sprint', ...AROUND.flatMap((m) => [m, m + 'L', m + 'R'])];
/** all: the share of each motion. dx, dz: the way they go. */
function treads(n, agent, all, share, { dx, dz }, steps) {
  const part = (id) => (all[id] ?? 0) * share, ways = WAYS[dx < 0 ? 1 : 0], angle = Math.atan2(Math.abs(dx), dz) / (Math.PI / 4), i = Math.min(3, Math.floor(angle)), walk = part('run') + part('back') + part('side');
  tread(n, agent, ways[i], steps, walk * (1 - angle + i));
  tread(n, agent, ways[i + 1], steps, walk * (angle - i));
  tread(n, agent, 'sprint', steps, part('sprint'));
  for (const id of AROUND) {
    // Backwards is the same way round the other way.
    tread(n, agent, id, dz < 0 ? Math.PI - steps : steps, part(id) * Math.abs(dz), part(id) * dz * dz);
    tread(n, agent, id + (dx < 0 ? 'R' : 'L'), steps, part(id) * Math.abs(dx), part(id) * dx * dx);
  }
}
/** The solid parts of a body made from a list of numbers. x is the player's right, -z where they look. */
function shape(n) {
  const box = (b) => { const i = AT[b], mid = [n[i], n[i + 1], -n[i + 2]]; return [NAMED[b], mid.map((v, k) => v - n[i + 3 + k] / 2), mid.map((v, k) => v + n[i + 3 + k] / 2)]; };
  const rod = (b) => {
    const i = AT[b], p = [n[i], n[i + 1], -n[i + 2]], q = [n[i + 3], n[i + 4], -n[i + 5]], r = n[i + 6];
    // The round end of a thigh would swallow the knee and the calf, so it ends at the knee and not beyond.
    if (NAMED[b] === 'thigh') { const k = Math.min(0.5, (r * 0.8) / (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1)); q.forEach((v, c) => { q[c] = v + (p[c] - v) * k; }); }
    return [NAMED[b], p, q, r, b];
  };
  return { head: { at: [n[0], n[1], -n[2]], r: n[3] }, boxes: BOXES.map(box), legs: LEGS.map(rod), arms: ARMS.map(rod) };
}
/**
 * The zones of an agent at one moment. All of it but f may be left out.
 * f: flags. motion: from `follow`, or the name of one for somebody who does nothing else. pitch: how far they look up.
 * steps: where in their steps they are; motion.steps if left out.
 * over: in a motion with a start and an end: from `crossing`, or kill for finishing somebody off, or as: the name of one that an agent on trial has in VAULTS. That one looks where it wants.
 * @param {string} agent
 * @param {{ f: number, motion?: ReturnType<typeof still> | string, pitch?: number, steps?: number, over?: { k: number, rest: number, high?: number, kill?: boolean, as?: string } | null }} s
 */
export function bodyOf(agent, { f, motion, pitch, steps, over }) {
  const n = new Array(NUMBERS.length).fill(0), add = (list, k) => { for (let i = 0; i < n.length; i++) n[i] += list[i] * k; };
  const rest = over && VAULTS[agent] ? over.rest : 1;
  if (rest > 0) {
    const mixed = motion && typeof motion === 'object' ? motion : null, all = mixed ? shares(mixed) : { [motion ?? motionOf(f)]: 1 };
    // With the gun at the left shoulder everything is the mirror image, but the legs do not trade places for that.
    const left = !!(f & F.LEFT), way = mixed ? { dx: left ? -mixed.dx : mixed.dx, dz: mixed.dz } : { dx: motion === 'side' ? 1 : 0, dz: motion === 'side' ? 0 : motion === 'back' ? -1 : 1 }, turn = (steps ?? mixed?.steps ?? 0) + (left ? Math.PI : 0);
    for (const id of MOTIONS) if (all[id] > 0.001) add(listOf(agent, id), all[id] * rest);
    treads(n, agent, all, rest, way, turn);
  }
  if (rest < 1) {
    const moment = (list, k) => { const u = over.k * (list.length - 1), i = Math.min(list.length - 2, Math.floor(u)); add(list[i], k * (1 - u + i)); add(list[i + 1], k * (u - i)); }, sets = VAULTS[agent];
    if (over.kill || over.as) moment(sets[over.as ?? 'kill'], 1 - rest); else { moment(sets.low, (1 - rest) * (1 - over.high)); moment(sets.high, (1 - rest) * over.high); }
  }
  const look = (pitch ?? 0) * (over?.as ? rest : 1);
  if (look) lean(n, look);
  return shape(n);
}

/**
 * s: {x, y, z, yaw} and what bodyOf wants. Returns {dist, part} or null.
 * With the gun at the left shoulder everything is the mirror image.
 * The body turns with the player, so side-on it is a narrower target. Arms only count when nothing behind them is hit.
 */
export function rayPlayer(o, d, s, agent) {
  const dx = o[0] - s.x, dy = o[1] - s.y, dz = o[2] - s.z, along = -(dx * d[0] + dy * d[1] + dz * d[2]);
  // Far from the line of fire, which is almost always.
  const px = dx + d[0] * along, py = dy + d[1] * along, pz = dz + d[2] * along;
  if (along < -2.5 || px * px + pz * pz > 6.5 || py > 3 || py < -2) return null;
  const c = Math.cos(-(s.yaw ?? 0)), n = Math.sin(-(s.yaw ?? 0)), b = bodyOf(agent, s);
  const O = [dx * c + dz * n, dy, -dx * n + dz * c], D = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c];
  if (s.f & F.LEFT) { O[0] = -O[0]; D[0] = -D[0]; }
  let dist = raySphere(O, D, b.head.at, b.head.r), part = 'head';
  const box = ([name, min, max]) => { const t = rayBox(O, D, min, max); if (t < dist) { dist = t; part = name; } };
  const rod = ([name, p, q, r]) => { const t = rayRod(O, D, p, q, r); if (t < dist) { dist = t; part = name; } };
  b.boxes.forEach(box);
  b.legs.forEach(rod);
  if (dist === Infinity) b.arms.forEach(rod);
  return dist === Infinity ? null : { dist, part };
}

function raySphere(o, d, c, r) {
  const m = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
  const b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2];
  const q = m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - r * r;
  const disc = b * b - q;
  if (disc < 0 || (q > 0 && b > 0)) return Infinity;
  return Math.max(0, -b - Math.sqrt(disc));
}

/** A rod from a to b, r thick on every side and round at both ends. */
function rayRod(o, d, a, b, r) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const uu = dot(u, u), ud = dot(u, d), um = dot(u, m), A = uu - ud * ud;
  if (A > 1e-9) {
    const B = uu * dot(m, d) - um * ud, C = uu * dot(m, m) - um * um - r * r * uu, h = B * B - A * C;
    if (h < 0) return Infinity;
    const t = (-B - Math.sqrt(h)) / A, y = um + t * ud;
    if (t >= 0 && y > 0 && y < uu) return t;
  }
  return Math.min(raySphere(o, d, a, r), raySphere(o, d, b, r));
}

const WIRE_R = 0.06;
/** Both ends of a trip wire {x, y, z, yaw, span: [left, right]}. */
export function wireEnds(e) {
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), at = (k) => [e.x + c * k, e.y + WIRE.high, e.z - s * k];
  return [at(-e.span[0]), at(e.span[1])];
}
/** Point of the segment ab closest to p. */
export function nearestOn(a, b, p) {
  const v = b.map((c, i) => c - a[i]), l = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1;
  const k = Math.max(0, Math.min(1, v.reduce((sum, c, i) => sum + c * (p[i] - a[i]), 0) / l));
  return a.map((c, i) => c + v[i] * k);
}
/** Distance along a ray to a trip wire, or Infinity. */
export function rayWire(o, d, e) {
  const [a, b] = wireEnds(e), v = b.map((c, i) => c - a[i]), w = o.map((c, i) => c - a[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const vv = dot(v, v), dv = dot(d, v), wv = dot(w, v), det = vv - dv * dv;
  const k = det < 1e-6 ? 0 : Math.max(0, Math.min(1, (wv - dot(d, w) * dv) / det)), on = a.map((c, i) => c + v[i] * k), t = dot(on.map((c, i) => c - o[i]), d);
  return t > 0 && Math.hypot(...on.map((c, i) => o[i] + d[i] * t - c)) < WIRE_R ? t : Infinity;
}
