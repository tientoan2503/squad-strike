import { HALF, MAP, bottomAt, overlaps, moveBody, topAt } from '../shared/map.js';
import { AGENTS, DRILL, ORB, PLAYER, PROJ, QUAKE, F, TICK_MS, handlingOf, spare } from '../shared/config.js';
import { steer } from './drone.js';
import { hurting } from './mend.js';
import { behind, chest, flat } from './space.js';
import { strain } from './status.js';
import { forbidden } from './fountain.js';
import { charged, mayTake } from './charge.js';

const TALL = 1.7, STEP_UP = 0.45, DROP = 3.4, STOREYS = 2;
let W = 0, H = 0, AREA = 0, grid = '';
/** Per cell and storey: whether one can stand there, on what height, and how high the ceiling hangs. */
let free = new Uint8Array(0), floor = new Float32Array(0), lid = new Float32Array(0);
const grids = new Map();
/** Walkable 1 m cells of the map in play, worked out once per map. A bridge gives a cell a second storey. */
function useGrid() {
  if (grid === MAP.id) return;
  grid = MAP.id;
  W = HALF.x * 2;
  H = HALF.z * 2;
  AREA = W * H;
  if (!grids.has(grid)) {
    free = new Uint8Array(AREA * STOREYS);
    floor = new Float32Array(AREA * STOREYS);
    lid = new Float32Array(AREA * STOREYS).fill(Infinity);
    const top = Math.max(2, ...(MAP.places ?? []).map((p) => p.y)) + 0.1;
    for (let i = 0; i < AREA; i++) {
      const [x, z] = centre(i);
      let y = 0, storey = 0;
      // Climb from the ground from one surface to the next and keep those with room to stand.
      for (let n = 0; y < top && n < 12 && storey < STOREYS; n++) {
        let b = overlaps(x, y, z, TALL, 0.4);
        if (!b) {
          const c = i + AREA * storey++;
          free[c] = 1;
          floor[c] = y;
          b = overlaps(x, y, z, 8, 0.4);
          if (!b) break;
          lid[c] = bottomAt(b, x, z, 0.4);
        }
        y = topAt(b, x, z, 0.4) + 1e-3;
      }
    }
    prune();
    grids.set(grid, { free, floor, lid });
  }
  ({ free, floor, lid } = grids.get(grid));
}
/** The cell a bot ends up in when it walks from `c` towards a neighbour: up a step, level or down a drop. -1 if it cannot. */
function step(c, dx, dz) {
  const i = c % AREA, x = (i % W) + dx, z = Math.floor(i / W) + dz;
  if (x < 0 || z < 0 || x >= W || z >= H) return -1;
  for (let n = z * W + x + AREA * (STOREYS - 1); n >= 0; n -= AREA) {
    if (free[n] && floor[n] - floor[c] < STEP_UP && floor[c] - floor[n] < DROP && floor[c] + TALL <= lid[n]) return n;
  }
  return -1;
}
/** Drops places nobody can walk to, so bots never aim for them. */
function prune() {
  // The middle of a cell may be blocked by something beside the one who starts in it.
  const cells = MAP.spawns.red.map(cellOf), start = cells.find((c) => free[c]) ?? cells[0], seen = new Uint8Array(free.length), q = [start];
  seen[start] = 1;
  for (let i = 0; i < q.length; i++) {
    for (const [dx, dz] of DIRS.slice(0, 4)) {
      const n = step(q[i], dx, dz);
      if (n < 0 || seen[n]) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  for (let i = 0; i < free.length; i++) if (!seen[i]) free[i] = 0;
}
/** Every spot bots can walk to, for checks. */
export function coverage() {
  useGrid();
  const spots = [];
  free.forEach((ok, c) => { if (ok) { const [x, z] = centre(c); spots.push({ x, y: floor[c], z }); } });
  return spots;
}
const centre = (c) => [((c % AREA) % W) - HALF.x + 0.5, Math.floor((c % AREA) / W) - HALF.z + 0.5];
/** The cell someone stands in; without a height, the lowest storey there. */
function cellOf({ x, y = 0, z }) {
  const cx = Math.min(W - 1, Math.max(0, Math.floor(x + HALF.x)));
  const cz = Math.min(H - 1, Math.max(0, Math.floor(z + HALF.z)));
  let c = cz * W + cx;
  for (let n = c + AREA; n < free.length; n += AREA) if (free[n] && floor[n] < y + STEP_UP) c = n;
  return c;
}

/** The closest place to a point where someone can stand. */
export function spotNear(p) {
  useGrid();
  const c = nearestFree(p), [x, z] = centre(c);
  return { x, y: floor[c], z };
}

/** The walkable cell closest to a point. Height counts double, so a low wall does not hand over to the floor beyond it. */
function nearestFree(p) {
  const c = cellOf(p);
  if (free[c]) return c;
  let best = -1, bd = Infinity;
  for (let i = 0; i < free.length; i++) {
    if (!free[i]) continue;
    const [a, b] = centre(i);
    const d = (a - p.x) ** 2 + (b - p.z) ** 2 + 4 * (floor[i] - (p.y ?? floor[i])) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Breadth-first path between two points { x, y, z }; the map is small enough that this costs well under a millisecond. */
export function findPath(a, b) {
  useGrid();
  const from = nearestFree(a), to = nearestFree(b);
  const prev = new Int32Array(free.length).fill(-1);
  const q = [from];
  prev[from] = from;
  for (let i = 0; i < q.length && prev[to] < 0; i++) {
    const c = q[i];
    for (const [dx, dz] of DIRS) {
      const n = step(c, dx, dz);
      if (n < 0 || prev[n] >= 0) continue;
      if (dx && dz && (step(c, dx, 0) < 0 || step(c, 0, dz) < 0)) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[to] < 0) return [];
  const path = [];
  for (let c = to; c !== from; c = prev[c]) path.push(centre(c));
  return path.reverse();
}

/** Next step [dx, dz] of something that runs along the ground from e to q. It thinks again about the way now and then. */
export function chase(e, q, speed, now) {
  if (now > (e.think ?? 0)) {
    e.think = now + 450;
    e.path = findPath(e, q);
    if (e.path.length > 1) e.path.shift();
  }
  while (e.path.length && Math.hypot(e.path[0][0] - e.x, e.path[0][1] - e.z) < 0.35) e.path.shift();
  const to = e.path[0] ?? [q.x, q.z], dx = to[0] - e.x, dz = to[1] - e.z, l = Math.hypot(dx, dz), k = l < 0.05 ? 0 : Math.min(1, speed * TICK_MS / 1000 / l);
  return [dx * k, dz * k];
}

/** How far away bots notice an orb. */
const SCENT = 34;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rnd = (a, b) => a + Math.random() * (b - a);

export function newBrain() {
  return { path: [], repath: 0, target: null, seenAt: 0, vy: 0, strafe: 1, strafeAt: 0, burst: 0, dashUntil: 0, skillAt: 0, errX: 0, errY: 0, offX: 0, offY: 0, spin: 0, lost: null };
}

/** Whether a thicket hides someone: they crouch in it and are not close by, or they stand in it far away. */
export function hidden(eye, q) {
  return Math.hypot(q.x - eye[0], q.z - eye[2]) > (q.f & (F.CROUCH | F.SLIDE) ? 4 : 14) && !!MAP.bushes?.some(({ min, max }) => q.x > min[0] && q.x < max[0] && q.z > min[2] && q.z < max[2] && Math.abs(q.y - min[1]) < 0.8);
}

/** One server tick for a living bot. */
export function thinkBot(room, p, now) {
  if (p.pilot) { steer(room, p, now); return; }
  const b = p.brain, cls = AGENTS[p.agent], w = room.numbers(p, room.wid(p, now)), loaded = room.special(p, now) || room.has(p, 'storm', now), away = room.has(p, 'phase', now) || room.has(p, 'heal', now);
  const dt = TICK_MS / 1000;
  const eye = [p.x, p.y + PLAYER.eye, p.z];

  const blind = room.under(p, 'blind', now), sight = blind ? 0 : room.under(p, 'dark', now) ? 7 : 60;
  let foe = null, fd = Infinity;
  for (const [q] of room.foes(p)) {
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > sight || d >= fd || !room.sees(eye, [q.x, q.y + 1.2, q.z], p) || hidden(eye, q)) continue;
    foe = q; fd = d;
  }
  // Bots fall for copies, and know what to do with a keg next to an enemy.
  for (const e of room.ents) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    const bait = e.kind === 'decoy' && room.foreign(p, e) && d < fd;
    const bomb = e.kind === 'keg' && d > 6 && room.foes(p).some(([q]) => Math.hypot(q.x - e.x, q.z - e.z) < 4);
    if ((bait || bomb) && d < sight && room.sees(eye, [e.x, e.y + 0.8, e.z])) { foe = { id: -e.id, x: e.x, y: e.y - (bomb ? 0.7 : 0), z: e.z, f: 0 }; fd = d; }
  }
  if (foe && b.target !== foe.id) {
    b.target = foe.id;
    b.seenAt = now;
    b.errX = b.offX = rnd(-0.18, 0.18);
    b.errY = b.offY = rnd(-0.05, 0.05);
  }
  if (!foe) b.target = null;
  // Someone who slips behind a corner is still aimed at for a moment, or the gun would go up and down all the time.
  if (foe) b.lost = { x: foe.x, z: foe.z, until: now + 700 }; else if (b.lost && now > b.lost.until) b.lost = null;

  let mx = 0, mz = 0, wantYaw = p.yaw, wantPitch = 0;
  const ideal = w.range < 12 ? 4 : room.arms(p)[0] === 'sniper' ? 30 : 13;
  if (foe) {
    const dx = foe.x - p.x, dz = foe.z - p.z;
    const ty = foe.y + ((foe.f & F.CROUCH) ? 0.8 : 1.2) - eye[1];
    // The hand drifts from one error to the next; it does not jump, which everyone watching would see.
    b.offX *= 0.93; b.offY *= 0.93;
    if (Math.random() < 0.12) { b.offX += rnd(-0.05, 0.05); b.offY += rnd(-0.025, 0.025); }
    b.errX += (b.offX - b.errX) * 0.25; b.errY += (b.offY - b.errY) * 0.25;
    wantYaw = Math.atan2(-dx, -dz) + b.errX;
    wantPitch = Math.atan2(ty, fd) + b.errY;
    if (now > b.strafeAt) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeAt = now + rnd(500, 1400); }
    const fwd = fd > ideal + 3 ? 0.8 : fd < ideal - 3 ? -0.6 : 0;
    mx = (dx / fd) * fwd - (dz / fd) * b.strafe * 0.6;
    mz = (dz / fd) * fwd + (dx / fd) * b.strafe * 0.6;
    b.path = [];
    b.lane = null;
    b.repath = Math.min(b.repath, now + 300);
  } else {
    const orb = mayTake(room, p, now) && room.ents.find((e) => e.kind === 'orb' && flat(e, p) < SCENT), there = orb && flat(orb, p) < ORB.radius * 0.6;
    if (!there && (now > b.repath || !b.path.length)) {
      const foes = [...room.players.values()].filter((q) => q.alive && room.hostile(p, q) && !forbidden(room, p, q.x, q.z));
      // On a map with lanes everyone first walks down one of them, so that the fight spreads over all of the ground.
      if (b.lane === undefined) b.lane = MAP.lanes ? MAP.lanes[Math.floor(Math.random() * MAP.lanes.length)] : null;
      if (b.lane && flat(b.lane, p) < 8) b.lane = null;
      const g = orb && Math.random() < 0.7 ? orb : b.lane ? b.lane : foes.length && Math.random() < 0.75 ? foes[Math.floor(Math.random() * foes.length)] : { x: rnd(4 - HALF.x, HALF.x - 4), z: rnd(4 - HALF.z, HALF.z - 4) };
      b.path = findPath(p, g);
      b.repath = now + rnd(3000, 6000);
    }
    while (b.path.length && Math.hypot(b.path[0][0] - p.x, b.path[0][1] - p.z) < 0.5) b.path.shift();
    if (b.path.length && !there) {
      const dx = b.path[0][0] - p.x, dz = b.path[0][1] - p.z, l = Math.hypot(dx, dz);
      mx = dx / l; mz = dz / l;
      const look = b.path[Math.min(3, b.path.length - 1)];
      wantYaw = Math.atan2(-(look[0] - p.x), -(look[1] - p.z));
    }
  }

  if (b.lost && !foe && Math.hypot(b.lost.x - p.x, b.lost.z - p.z) > 1) wantYaw = Math.atan2(p.x - b.lost.x, p.z - b.lost.z);

  // Turning gathers speed and slows down again.
  const turn = foe ? 7 * dt : 5 * dt;
  b.spin += (Math.max(-turn, Math.min(turn, wrap(wantYaw - p.yaw) * 0.6)) - b.spin) * 0.6;
  p.yaw += b.spin;
  p.pitch += (wantPitch - p.pitch) * 0.35;
  const pace = now < b.dashUntil ? 20 : cls.speed * handlingOf(w).walk * (foe ? 0.8 : 1.05) * room.boost(p, 'speed', now) * (room.under(p, 'snare', now) ? 0 : room.under(p, 'slow', now) || room.under(p, 'daze', now) ? 0.5 : 1);
  const v = { x: mx * pace, y: b.vy - 20 * dt, z: mz * pace };
  const ox = p.x, oz = p.z;
  const ground = moveBody(p, v, dt, PLAYER.h);
  b.vy = v.y;
  if (strain(room, p, p.x, p.z, now) || (forbidden(room, p) && !forbidden(room, p, ox, oz))) Object.assign(p, { x: ox, z: oz });
  const moved = Math.hypot(p.x - ox, p.z - oz);
  if (!foe && b.path.length && moved < 0.03) b.repath = 0;
  p.f = (moved > 0.03 ? F.MOVING : 0) | (foe || b.lost ? F.ADS : 0) | (ground ? 0 : F.AIR);

  if (!room.guns && now > b.skillAt) {
    b.skillAt = now + rnd(700, 1600);
    useSkills(room, p, eye, foe, fd, now);
  }
  if (away || (!loaded && p.ammo[p.w] <= 0)) { room.reload(p, now); return; }
  if (!foe) {
    if (p.ammo[p.w] < w.mag * 0.4) room.reload(p, now);
    return;
  }
  if (p.nades > 0 && fd > 9 && fd < PROJ.nade.reach && Math.random() < 0.004) room.throwNade(p, eye, towards(p, foe, 0.1), now);

  const aimed = Math.abs(wrap(wantYaw - p.yaw)) < 0.12;
  if (!aimed || now - b.seenAt < 600 || fd > w.range * 2.5) return;
  if (b.burst <= 0 && Math.random() < 0.8) { if (Math.random() < 0.15) b.burst = Math.ceil(rnd(3, 9)); return; }
  if (now - p.lastShot < 60000 / w.rpm / room.boost(p, 'rate', now)) return;
  b.burst--;
  const spread = (w.scope?.spread ?? w.spread) + (room.under(p, 'daze', now) || b.vy > 0.5 ? 0.1 : 0.028);
  const dirs = [];
  for (let i = 0; i < w.pellets; i++) dirs.push(dir(p.yaw + rnd(-spread, spread), p.pitch + rnd(-spread, spread)));
  room.shoot(p, eye, dirs, now, now);
}

/** Direction from a player's eyes to something, `high` above the ground it stands on, if there is such a thing. */
function towards(p, e, high = 1.3) {
  return e && dir(Math.atan2(-(e.x - p.x), -(e.z - p.z)), Math.atan2(e.y + high - p.y - PLAYER.eye, Math.hypot(e.x - p.x, e.z - p.z)));
}

/** Which way to bore so that the fire comes out next to an enemy on the other side of the wall. */
function bore(room, p, eye) {
  for (const [q] of room.foes(p)) {
    const v = chest(q).map((c, i) => c - eye[i]), l = Math.hypot(...v), hole = l < 18 && behind(eye, v.map((c) => c / l), DRILL.reach, DRILL.thick, DRILL.out);
    if (hole && Math.hypot(hole.to[0] - q.x, hole.to[2] - q.z) < DRILL.radius) return v.map((c) => c / l);
  }
  return null;
}

function useSkills(room, p, eye, foe, fd, now) {
  const hurt = p.hp / AGENTS[p.agent].hp, chance = (k) => Math.random() < k;
  // Where something has to be thrown or called down to land at the feet of the enemy.
  const feet = (from, to, k) => foe && fd > from && fd < to && chance(k) && towards(p, foe, 0.1);
  const near = (r) => [...room.players.values()].filter((q) => q.alive && room.hostile(p, q) && Math.hypot(q.x - p.x, q.z - p.z) < r).length;
  const want = {
    adrenaline: () => foe && chance(0.7),
    bolt: () => foe && fd > 4 && fd < 28 && chance(0.7),
    owl: () => !foe && chance(0.2),
    wire: () => !foe && chance(0.25) && dir(p.yaw, -0.5),
    heal: () => (foe ? hurt < 0.35 : hurting(room, p, 14).some((q) => q.hp / AGENTS[q.agent].hp < 0.75)),
    ward: () => foe && hurt < 0.5,
    shield: () => foe && fd > 8 && chance(0.6),
    slam: () => feet(0, 26, room.has(p, 'bulwark', now) ? 1 : 0.6),
    gloom: () => foe && fd < 26 && chance(0.7),
    phase: () => foe && fd > 7 && fd < 30,
    dash: () => foe && fd > 6 && fd < 18 && chance(0.6),
    turret: () => foe && fd < 24 && chance(0.7) && dir(p.yaw, -0.7),
    disc: () => foe && fd < 24 && chance(0.5) && dir(p.yaw, p.pitch - 0.05),
    molotov: () => feet(6, 26, 0.6),
    keg: () => feet(7, 19, 0.5) || (!foe && chance(0.06) && dir(p.yaw, -0.4)),
    jet: () => foe && fd > 8 && fd < 45 && hurt > 0.4 && chance(room.has(p, 'feather', now) ? 1 : 0.35),
    hawk: () => (foe ? fd > 10 && chance(0.5) && towards(p, foe) : chance(0.35) && dir(p.yaw, 0.05)),
    strike: () => room.foes(p).some(([q]) => room.under(q, 'seen', now) && flat(p, q) < 60) ? chance(0.8) && dir(p.yaw, -0.1) : feet(12, 60, 0.4),
    flash: () => feet(6, 26, 0.5),
    storm: () => foe && fd < 40,
    grapple: () => false,
    pierce: () => foe && fd > 8,
    thorns: () => feet(6, 26, 0.5),
    revive: () => (foe ? hurt < 0.45 : [...room.players.values()].filter((q) => !q.alive && !room.hostile(p, q)).length > 1) && dir(p.yaw, -0.6),
    magnet: () => feet(5, 26, 0.5),
    bulwark: () => foe && fd < 25 && hurt < 0.8,
    decoy: () => foe && fd > 6 && fd < 30 && chance(0.7),
    bug: () => (foe ? fd < 25 && chance(0.6) : chance(0.08)),
    lockdown: () => near(16) > (room.mode === 'ffa' ? 0 : 1) && dir(p.yaw, -0.5),
    drill: () => !foe && chance(0.6) && bore(room, p, eye),
    rocket: () => feet(7, 40, 1),
    feather: () => foe && fd < 34,
    cloud: () => hurt < 0.7 && feet(14, 55, 0.5),
    lance: () => foe && fd > 4 && fd < 22 && chance(0.6),
    drift: () => foe && hurt < 0.6 && towards(p, room.ents.find((e) => e.kind === 'smoke' && e.by === p.id && Math.hypot(e.x - p.x, e.z - p.z) < 40)),
    blizzard: () => feet(6, 50, 1),
    drum: () => foe && chance(0.5) && dir(p.yaw, -0.7),
    quake: () => foe && fd < 30 && chance(0.7),
    echo: () => !foe && chance(0.3),
    warcry: () => foe && fd < 40,
  };
  AGENTS[p.agent].skills.forEach((s, slot) => {
    if (now < p.ready[slot] - spare(s) || (s.ult && !charged(p)) || !p.alive) return;
    const d = want[s.id]();
    if (!d) return;
    const held = s.hold ? Math.min(1, (fd + 3 - QUAKE.near) / (QUAKE.far - QUAKE.near)) : 1;
    room.skill(p, slot, eye, Array.isArray(d) ? d : dir(p.yaw, p.pitch), now, held);
    if (s.id === 'dash') p.brain.dashUntil = now + 200;
    if (s.id === 'jet' && p.wing > now) p.brain.vy = s.speed;
  });
  again(room, p, eye, foe, fd, now);
}
/** Second presses. */
function again(room, p, eye, foe, fd, now) {
  const press = (id) => room.skill(p, AGENTS[p.agent].skills.findIndex((s) => s.id === id), eye, dir(p.yaw, p.pitch), now), mine = (kind) => room.ents.find((e) => e.kind === kind && e.by === p.id);
  const beside = (e, r) => room.foes(p).some(([q]) => Math.hypot(q.x - e.x, q.z - e.z) < r);
  if (room.has(p, 'phase', now) && foe && fd < 5) press('phase');
  // Shade trades places with her copy once it has come close to somebody who is still far from her.
  const copy = foe && fd > 9 && mine('decoy'), seed = mine('seed'), bird = foe && mine('hawk');
  if (bird && now > bird.at + 900 && beside(bird, 14)) press('hawk');
  if (p.wing > now && foe && fd > 12 && Math.random() < 0.5) { press('jet'); p.brain.dashUntil = now + 450; }
  if (copy && !copy.spent && beside(copy, 7)) press('decoy');
  if (seed && beside(seed, 4)) press('thorns');
}

export function dir(yaw, pitch) {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}
