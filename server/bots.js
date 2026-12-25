import { HALF, MAP, overlaps, moveBody } from '../shared/map.js';
import { AGENTS, WEAPONS, PLAYER, F, TICK_MS } from '../shared/config.js';

let W = 0, H = 0, free = new Uint8Array(0), floor = new Float32Array(0), grid = '';
const grids = new Map();
/** Walkable 1 m cells of the map in play and the height one stands at, worked out once per map. */
function useGrid() {
  if (grid === MAP.id) return;
  grid = MAP.id;
  W = HALF.x * 2;
  H = HALF.z * 2;
  if (!grids.has(grid)) {
    free = new Uint8Array(W * H);
    floor = new Float32Array(W * H);
    for (let i = 0; i < free.length; i++) {
      const x = (i % W) - HALF.x + 0.5, z = Math.floor(i / W) - HALF.z + 0.5;
      // Climb from the ground to the first surface with room to stand.
      for (let y = 0, n = 0; y < 3.6 && n < 8; n++) {
        const b = overlaps(x, y, z, 1.7, 0.4);
        if (!b) { free[i] = 1; floor[i] = y; break; }
        y = b.max[1] + 1e-3;
      }
    }
    prune();
    grids.set(grid, { free, floor });
  }
  ({ free, floor } = grids.get(grid));
}
/** Whether a bot can go from one cell to its neighbour: a step up, or a drop. */
const climb = (a, b) => floor[b] - floor[a] < 0.45 && floor[a] - floor[b] < 3.4;
/** Drops places nobody can walk to, so bots never aim for them. */
function prune() {
  const start = cellOf(MAP.spawns.red[0].x, MAP.spawns.red[0].z), seen = new Uint8Array(free.length), q = [start];
  seen[start] = 1;
  for (let i = 0; i < q.length; i++) {
    const x = q[i] % W, z = (q[i] - x) / W;
    for (const [dx, dz] of DIRS.slice(0, 4)) {
      const nx = x + dx, nz = z + dz, n = nz * W + nx;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H || seen[n] || !free[n] || !climb(q[i], n)) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  for (let i = 0; i < free.length; i++) if (!seen[i]) free[i] = 0;
}
/** Share of the map that can be walked, for checks. */
export function coverage() { useGrid(); return { W, H, free, floor }; }
const cellOf = (x, z) => {
  const cx = Math.min(W - 1, Math.max(0, Math.floor(x + HALF.x)));
  const cz = Math.min(H - 1, Math.max(0, Math.floor(z + HALF.z)));
  return cz * W + cx;
};
const centre = (c) => [(c % W) - HALF.x + 0.5, Math.floor(c / W) - HALF.z + 0.5];

function nearestFree(c) {
  if (free[c]) return c;
  const [x, z] = centre(c);
  let best = -1, bd = Infinity;
  for (let i = 0; i < free.length; i++) {
    if (!free[i]) continue;
    const [a, b] = centre(i);
    const d = (a - x) ** 2 + (b - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Breadth-first path over the 1 m grid; the map is small enough that this costs well under a millisecond. */
export function findPath(x0, z0, x1, z1) {
  useGrid();
  const from = nearestFree(cellOf(x0, z0)), to = nearestFree(cellOf(x1, z1));
  const prev = new Int32Array(W * H).fill(-1);
  const q = [from];
  prev[from] = from;
  for (let i = 0; i < q.length && prev[to] < 0; i++) {
    const c = q[i], cx = c % W, cz = (c - cx) / W;
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const n = nz * W + nx;
      if (!free[n] || prev[n] >= 0 || !climb(c, n)) continue;
      if (dx && dz && (!free[cz * W + nx] || !free[nz * W + cx])) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[to] < 0) return [];
  const path = [];
  for (let c = to; c !== from; c = prev[c]) path.push(centre(c));
  return path.reverse();
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rnd = (a, b) => a + Math.random() * (b - a);

export function newBrain() {
  return { path: [], repath: 0, target: null, seenAt: 0, vy: 0, strafe: 1, strafeAt: 0, burst: 0, dashUntil: 0, skillAt: 0, errX: 0, errY: 0 };
}

/** One server tick for a living bot. */
export function thinkBot(room, p, now) {
  const b = p.brain, cls = AGENTS[p.agent], w = WEAPONS[cls.weapons[p.w]];
  const dt = TICK_MS / 1000;
  const eye = [p.x, p.y + PLAYER.eye, p.z];

  const blind = room.under(p, 'blind', now), sight = blind ? 0 : room.under(p, 'dark', now) ? 7 : 60;
  let foe = null, fd = Infinity;
  for (const q of room.players.values()) {
    if (!q.alive || !room.hostile(p, q)) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    const cloaked = q.f & F.CLOAK;
    if (d > (cloaked ? Math.min(5, sight) : sight) || d >= fd) continue;
    if (!room.sees(eye, [q.x, q.y + 1.2, q.z])) continue;
    foe = q; fd = d;
  }
  if (foe && b.target !== foe.id) {
    b.target = foe.id;
    b.seenAt = now;
    b.errX = rnd(-0.18, 0.18);
    b.errY = rnd(-0.05, 0.05);
  }
  if (!foe) b.target = null;

  let mx = 0, mz = 0, wantYaw = p.yaw, wantPitch = 0;
  const ideal = w.range < 12 ? 4 : cls.weapons[0] === 'sniper' ? 30 : 13;
  if (foe) {
    const dx = foe.x - p.x, dz = foe.z - p.z;
    const ty = foe.y + ((foe.f & F.CROUCH) ? 0.8 : 1.2) - eye[1];
    b.errX *= 0.93; b.errY *= 0.93;
    if (Math.random() < 0.12) { b.errX += rnd(-0.05, 0.05); b.errY += rnd(-0.025, 0.025); }
    wantYaw = Math.atan2(-dx, -dz) + b.errX;
    wantPitch = Math.atan2(ty, fd) + b.errY;
    if (now > b.strafeAt) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeAt = now + rnd(500, 1400); }
    const fwd = fd > ideal + 3 ? 0.8 : fd < ideal - 3 ? -0.6 : 0;
    mx = (dx / fd) * fwd - (dz / fd) * b.strafe * 0.6;
    mz = (dz / fd) * fwd + (dx / fd) * b.strafe * 0.6;
    b.path = [];
    b.repath = Math.min(b.repath, now + 300);
  } else {
    if (now > b.repath || !b.path.length) {
      const foes = [...room.players.values()].filter((q) => q.alive && room.hostile(p, q));
      const g = foes.length && Math.random() < 0.75 ? foes[Math.floor(Math.random() * foes.length)] : { x: rnd(4 - HALF.x, HALF.x - 4), z: rnd(4 - HALF.z, HALF.z - 4) };
      b.path = findPath(p.x, p.z, g.x, g.z);
      b.repath = now + rnd(3000, 6000);
    }
    while (b.path.length && Math.hypot(b.path[0][0] - p.x, b.path[0][1] - p.z) < 0.5) b.path.shift();
    if (b.path.length) {
      const dx = b.path[0][0] - p.x, dz = b.path[0][1] - p.z, l = Math.hypot(dx, dz);
      mx = dx / l; mz = dz / l;
      const look = b.path[Math.min(3, b.path.length - 1)];
      wantYaw = Math.atan2(-(look[0] - p.x), -(look[1] - p.z));
    }
  }

  const turn = foe ? 7 * dt : 5 * dt;
  p.yaw += Math.max(-turn, Math.min(turn, wrap(wantYaw - p.yaw)));
  p.pitch += (wantPitch - p.pitch) * 0.35;
  const pace = now < b.dashUntil ? 20 : cls.speed * (foe ? 0.8 : 1.05) * room.boost(p, 'speed', now) * (room.under(p, 'slow', now) || room.under(p, 'daze', now) ? 0.5 : 1);
  const v = { x: mx * pace, y: b.vy - 20 * dt, z: mz * pace };
  const ox = p.x, oz = p.z;
  moveBody(p, v, dt, PLAYER.h);
  b.vy = v.y;
  const moved = Math.hypot(p.x - ox, p.z - oz);
  if (!foe && b.path.length && moved < 0.03) b.repath = 0;
  p.f = (moved > 0.03 ? F.MOVING : 0) | (foe ? F.ADS : 0);

  if (now > b.skillAt) {
    b.skillAt = now + rnd(700, 1600);
    useSkills(room, p, eye, foe, fd, now);
  }
  if (p.ammo[p.w] <= 0) { room.reload(p, now); return; }
  if (!foe) {
    if (p.ammo[p.w] < w.mag * 0.4) room.reload(p, now);
    return;
  }
  if (p.nades > 0 && fd > 9 && fd < 24 && Math.random() < 0.004) room.throwNade(p, eye, lob(p, fd, 17, 18), now);

  const aimed = Math.abs(wrap(wantYaw - p.yaw)) < 0.12;
  if (!aimed || now - b.seenAt < 600 || fd > w.range * 2.5) return;
  if (b.burst <= 0 && Math.random() < 0.8) { if (Math.random() < 0.15) b.burst = Math.ceil(rnd(3, 9)); return; }
  if (now - p.lastShot < 60000 / w.rpm / room.boost(p, 'rate', now)) return;
  b.burst--;
  const spread = w.ads + (room.under(p, 'daze', now) ? 0.1 : 0.028);
  const dirs = [];
  for (let i = 0; i < w.pellets; i++) dirs.push(dir(p.yaw + rnd(-spread, spread), p.pitch + rnd(-spread, spread)));
  room.shoot(p, eye, dirs, now, now);
}

/** Direction that lands a thrown object on the ground about `d` metres away. */
function lob(p, d, speed, grav) {
  return dir(p.yaw, Math.max(-0.2, Math.min(0.7, 0.5 * Math.asin(Math.min(1, (d * grav) / (speed * speed))) - 0.12)));
}

function useSkills(room, p, eye, foe, fd, now) {
  const hurt = p.hp / AGENTS[p.agent].hp, chance = (k) => Math.random() < k;
  const near = (r) => [...room.players.values()].filter((q) => q.alive && room.hostile(p, q) && Math.hypot(q.x - p.x, q.z - p.z) < r).length;
  const want = {
    adrenaline: () => foe && chance(0.7),
    frag: () => foe && fd > 7 && fd < 30 && chance(0.7) && dir(p.yaw, p.pitch + fd * 0.004),
    scan: () => chance(foe ? 0.15 : 0.3),
    mine: () => chance(0.25),
    heal: () => hurt < 0.6,
    smoke: () => foe && hurt < 0.5 && chance(0.6) && lob(p, Math.min(fd * 0.5, 12), 18, 16),
    shield: () => foe && fd > 8 && chance(0.6),
    slam: () => near(4) > 0,
    cloak: () => !foe && chance(0.35),
    dash: () => foe && fd > 6 && fd < 18 && chance(0.6),
    turret: () => foe && fd < 24 && chance(0.7),
    emp: () => near(10) > 0 && chance(0.5),
    molotov: () => foe && fd > 6 && fd < 20 && chance(0.6) && lob(p, fd, 18, 16),
    rocket: () => foe && fd > 7 && chance(0.6),
    jet: () => false,
    strike: () => foe && fd > 12 && chance(0.6),
    flash: () => foe && fd > 6 && fd < 22 && chance(0.5) && dir(p.yaw, p.pitch + 0.12),
    storm: () => foe && fd < 40,
    grapple: () => false,
    pierce: () => foe || chance(0.1),
    mire: () => foe && fd > 6 && fd < 20 && chance(0.5) && lob(p, fd, 19, 16),
    revive: () => (room.mode === 'ffa' ? hurt < 0.35 : [...room.players.values()].filter((q) => !q.alive && !room.hostile(p, q)).length > 1),
    bastion: () => foe && fd > 9 && hurt < 0.7 && chance(0.5),
    bulwark: () => foe && fd < 25 && hurt < 0.8,
    blink: () => foe && fd > 8 && fd < 20 && chance(0.4),
    dark: () => foe && fd < 25,
    bug: () => (foe ? fd < 25 && chance(0.6) : chance(0.08)),
    lockdown: () => near(16) > (room.mode === 'ffa' ? 0 : 1),
    firewall: () => foe && fd < 13 && chance(0.6),
    barrage: () => foe && fd > 8 && fd < 45,
    gust: () => near(9) > 0 && foe && chance(0.7),
    feather: () => foe && fd < 40,
    cloud: () => foe && fd > 14 && hurt < 0.7 && chance(0.5),
    icewall: () => foe && fd > 9 && hurt < 0.55 && chance(0.6),
    fogline: () => !foe && chance(0.05),
    blizzard: () => foe && fd > 6 && fd < 45,
    drum: () => hurt < 0.65,
    aegis: () => foe && chance(0.6),
    daze: () => foe && fd > 6 && fd < 24 && chance(0.6) && dir(p.yaw, p.pitch + fd * 0.007),
    warcry: () => foe && fd < 40,
  };
  AGENTS[p.agent].skills.forEach((s, slot) => {
    if (now < p.ready[slot] || (s.ult && p.ult < s.ult) || !p.alive) return;
    const d = want[s.id]();
    if (!d) return;
    room.skill(p, slot, eye, Array.isArray(d) ? d : dir(p.yaw, p.pitch), now);
    if (s.id === 'dash') p.brain.dashUntil = now + 200;
  });
}

export function dir(yaw, pitch) {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}
