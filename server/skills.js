import { AGENTS, BLIZZARD, BUG, DRUM, FEATHER, FIRE, LOCK, MINE, MIRE, PLAYER, PROJ, SHIELD, STRIKE, TICK_MS, TURRET, WALL } from '../shared/config.js';
import { HALF, landing, lineOfSight, overlaps, rayWorld, wallBox } from '../shared/map.js';
import { dir, findPath } from './bots.js';
import { passive, r2, r3 } from './room.js';

const clampX = (v, m = 1) => Math.max(m - HALF.x, Math.min(HALF.x - m, v));
const clampZ = (v, m = 1) => Math.max(m - HALF.z, Math.min(HALF.z - m, v));
/** Height of the ground (or whatever stands on it) below a point. */
const floorAt = (x, y, z) => r2(Math.max(0, y + 0.1 - rayWorld([x, y + 0.1, z], [0, -1, 0], 40)));
const eyeOf = (q) => [q.x, q.y + PLAYER.eye, q.z];
const chest = (q) => [q.x, q.y + 1.1, q.z];

/** Spot on the ground the player looks at, at most `reach` metres away. */
function aimed(o, d, reach) {
  const r = Math.min(reach, rayWorld(o, d, reach) - 0.3);
  const x = clampX(o[0] + d[0] * r), z = clampZ(o[2] + d[2] * r), y = Math.max(0.1, o[1] + d[1] * r);
  return { x: r2(x), y: floorAt(x, y, z), z: r2(z) };
}
const allies = (room, p) => [...room.players.values()].filter((q) => q === p || !room.hostile(p, q));

function push(room, q, v, now) {
  if (room.has(q, 'bulwark', now)) return;
  q.freeUntil = now + 1100;
  q.freeCap = 12;
  q.budget = Math.max(q.budget, 7);
  room.send(q, { t: 'push', v: v.map(r2) });
}

/** Runs a skill. Returns false when there was no room for it. */
export function startSkill(room, p, s, o, d, now) {
  const ahead = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
  switch (s.id) {
    case 'adrenaline': case 'cloak': case 'storm':
      room.give(p, s.id, s.dur * 1000, now);
      break;
    case 'pierce':
      room.give(p, 'pierce', s.dur * 1000, now);
      room.send(p, { t: 'mark', ids: room.foes(p).map(([q]) => q.id), dur: s.dur * 1000 });
      break;
    case 'bulwark':
      room.give(p, 'bulwark', s.dur * 1000, now);
      room.armorUp(p, s.armor, s.dur * 1000, now);
      p.fx = {};
      room.send(p, { t: 'fx', k: 'clear' });
      break;
    case 'warcry':
      for (const q of allies(room, p)) if (q.alive) room.give(q, 'warcry', s.dur * 1000, now);
      break;
    case 'dash': case 'jet':
      p.freeUntil = now + 700;
      p.freeCap = 12;
      p.budget = Math.max(p.budget, 8);
      break;
    case 'grapple': {
      const r = rayWorld(o, d, s.reach + 1);
      if (r > s.reach || r < 2.5) return false;
      p.freeUntil = now + 2200;
      p.freeCap = r + 8;
      p.budget = r + 6;
      break;
    }
    case 'blink': {
      const at = landing(o, d, s.reach, p.y);
      if (!at) return false;
      const from = [r2(p.x), r2(p.y), r2(p.z)];
      room.place(p, at, now);
      room.cast({ t: 'blink', id: p.id, a: from, b: at.map(r2) });
      break;
    }
    case 'frag': case 'rocket': case 'molotov': case 'smoke': case 'flash': case 'mire': case 'daze':
      room.launch(p, s.id, o, d, now);
      break;
    case 'barrage':
      for (let i = 0; i < s.count; i++) {
        room.timers.push({ at: now + i * s.gap, run: (t) => {
          if (!p.alive) return;
          const j = () => (Math.random() - 0.5) * 0.06, v = dir(p.yaw + j(), p.pitch + j());
          room.launch(p, 'shell', eyeOf(p).map((c, k) => c + v[k] * 0.5), v, t);
        } });
      }
      break;
    case 'scan':
      room.reveal(p, room.foes(p).map(([q]) => q.id), s.dur * 1000);
      break;
    case 'heal':
      for (const q of allies(room, p)) if (q.alive && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) <= s.radius) room.healUp(q, s.amount);
      break;
    case 'aegis':
      for (const q of allies(room, p)) if (q.alive && Math.hypot(q.x - p.x, q.z - p.z) <= s.radius) room.armorUp(q, s.armor, s.dur * 1000, now);
      break;
    case 'revive':
      if (room.mode === 'ffa') { room.healUp(p, 999); room.armorUp(p, 100, 12000, now); break; }
      for (const q of allies(room, p)) {
        if (q.alive) { room.healUp(q, 999); continue; }
        // Stand them around the caster, on ground that has room.
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, r = 1.1 + i * 0.12, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (overlaps(x, p.y + 0.02, z, PLAYER.h) || !lineOfSight(eyeOf(p), [x, p.y + 1, z])) continue;
          room.spawn(q, now, { x: r2(x), y: floorAt(x, p.y + 0.3, z), z: r2(z) });
          break;
        }
      }
      break;
    case 'shield':
      room.deploy(p, 'shield', { x: r2(p.x + ahead.x * SHIELD.dist), y: r2(p.y), z: r2(p.z + ahead.z * SHIELD.dist) }, s.dur, now, { yaw: r3(p.yaw) });
      break;
    case 'bastion': case 'icewall': {
      const r = Math.min(WALL.reach, Math.max(2.2, d[1] < -0.02 ? -o[1] / d[1] * Math.hypot(d[0], d[2]) : WALL.reach));
      for (let k = Math.min(r, rayWorld(o, [ahead.x, 0, ahead.z], r + 0.5) - 0.5); k > 1.1; k -= 0.4) {
        const x = p.x + ahead.x * k, z = p.z + ahead.z * k, y = floorAt(x, p.y + 0.4, z), box = wallBox(x, y, z, p.yaw, WALL);
        if ([...room.players.values()].some((q) => q.alive && q.x + 0.4 > box.min[0] && q.x - 0.4 < box.max[0] && q.z + 0.4 > box.min[2] && q.z - 0.4 < box.max[2] && q.y < box.max[1])) continue;
        room.deploy(p, 'wall', { x: r2(x), y, z: r2(z) }, s.dur, now, { yaw: r3(p.yaw), hp: WALL.hp[s.wall], skin: s.wall, box });
        return true;
      }
      return false;
    }
    case 'mine': {
      const mine = room.ents.filter((e) => e.kind === 'mine' && e.by === p.id);
      if (mine.length >= MINE.max) room.drop(mine[0]);
      room.deploy(p, 'mine', room.spot(p, 0.9), s.dur, now, { hp: 1 });
      break;
    }
    case 'turret': case 'drum': case 'lockdown': {
      const kind = s.id === 'lockdown' ? 'lock' : s.id;
      for (const e of room.ents.filter((e) => e.kind === kind && e.by === p.id)) room.drop(e);
      const hp = { turret: TURRET.hp, drum: DRUM.hp, lock: LOCK.hp }[kind];
      room.deploy(p, kind, room.spot(p, 1.4), s.dur, now, { hp, yaw: r3(p.yaw), next: now + 700 });
      break;
    }
    case 'bug':
      room.deploy(p, 'bug', room.spot(p, 1), s.dur, now, { hp: BUG.hp, yaw: r3(p.yaw), path: [], think: 0 });
      break;
    case 'slam':
      for (const [q] of room.foes(p)) {
        const dx = q.x - p.x, dz = q.z - p.z, h = Math.hypot(dx, dz) || 1;
        if (Math.hypot(dx, q.y - p.y, dz) > s.radius || !lineOfSight([p.x, p.y + 1, p.z], [q.x, q.y + 1, q.z])) continue;
        push(room, q, [dx / h * 6, 6, dz / h * 6], now);
        room.damage(q, p, s.dmg, 'slam', false, now);
      }
      break;
    case 'gust':
      for (const [q] of room.foes(p)) {
        const v = [q.x - o[0], q.y + 1 - o[1], q.z - o[2]], l = Math.hypot(...v) || 1;
        if (l > s.radius || (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l < 0.7 || !lineOfSight(o, chest(q))) continue;
        const k = 14 - l * 0.5;
        push(room, q, [d[0] * k, 5.5, d[2] * k], now);
        room.damage(q, p, s.dmg, 'gust', false, now);
      }
      for (const e of room.ents.filter((e) => e.kind === 'smoke' && room.foreign(p, e))) {
        const v = [e.x - o[0], e.z - o[2]], l = Math.hypot(...v) || 1;
        if (l < s.radius + 3 && (v[0] * d[0] + v[1] * d[2]) / l > 0.5) room.drop(e);
      }
      break;
    case 'emp':
      for (const e of [...room.ents]) {
        if (['shield', 'turret', 'mine', 'bug', 'lock', 'drum'].includes(e.kind) && room.foreign(p, e) && Math.hypot(e.x - p.x, e.z - p.z) <= s.radius) room.drop(e, 1);
      }
      for (const [q] of room.foes(p)) {
        if (Math.hypot(q.x - p.x, q.z - p.z) > s.radius) continue;
        for (const id of ['cloak', 'adrenaline']) if (room.has(q, id, now)) room.endBuff(q, id);
        q.ready = q.ready.map((t) => Math.max(t, now + s.dur * 1000));
        room.send(q, { t: 'jam', cd: q.ready.map((t) => t - now), dur: s.dur * 1000 });
      }
      break;
    case 'dark':
      for (const [q] of room.foes(p)) room.afflict(q, 'dark', s.dur * 1000, now);
      room.give(p, 'cloak', 3000, now);
      break;
    case 'cloud':
      room.deploy(p, 'smoke', aimed(o, d, s.reach), s.dur, now);
      break;
    case 'fogline': case 'firewall': {
      const [first, gap, n, kind] = s.id === 'fogline' ? [5.6, 4.4, 4, 'smoke'] : [2.6, 2.6, 5, 'fire'];
      const free = rayWorld([p.x, p.y + 0.7, p.z], [ahead.x, 0, ahead.z], first + gap * n);
      for (let i = 0; i < n; i++) {
        const r = Math.min(first + gap * i, free - 0.4);
        if (i && r < first + gap * (i - 1)) break;
        const x = clampX(p.x + ahead.x * r), z = clampZ(p.z + ahead.z * r);
        room.timers.push({ at: now + i * 110, run: (t) => room.deploy(p, kind, { x: r2(x), y: floorAt(x, p.y + 0.8, z), z: r2(z) }, s.dur, t) });
      }
      break;
    }
    case 'blizzard':
      room.deploy(p, 'blizzard', aimed(o, d, s.reach), s.dur, now);
      break;
    case 'feather': {
      const seen = room.foes(p).map(([q]) => q).filter((q) => {
        const v = chest(q).map((c, i) => c - o[i]), l = Math.hypot(...v) || 1;
        return l < FEATHER.reach && (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l > 0.62 && room.sees(o, chest(q));
      }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      if (!seen.length) return false;
      for (let i = 0; i < FEATHER.count; i++) {
        const q = seen[i % seen.length], fly = Math.hypot(q.x - o[0], q.z - o[2]) / FEATHER.speed * 1000;
        room.timers.push({ at: now + i * 130, run: () => room.cast({ t: 'feather', to: q.id, by: p.id, p: o.map(r2), dur: Math.round(fly) }) });
        room.timers.push({ at: now + i * 130 + fly, run: (t) => { if (q.alive && lineOfSight(o, chest(q))) room.damage(q, p, FEATHER.dmg, 'feather', false, t); } });
      }
      break;
    }
    case 'strike': {
      const c = aimed(o, d, STRIKE.reach);
      room.cast({ t: 'strike', by: p.id, team: p.team, x: c.x, z: c.z, y: floorAt(c.x, 30, c.z), dur: STRIKE.delay + STRIKE.count * STRIKE.gap });
      for (let i = 0; i < STRIKE.count; i++) {
        const a = Math.random() * 7, k = i ? Math.sqrt(Math.random()) * STRIKE.spread : 0;
        const x = clampX(c.x + Math.cos(a) * k), z = clampZ(c.z + Math.sin(a) * k);
        room.timers.push({ at: now + STRIKE.delay + i * STRIKE.gap, run: (t) => {
          // Shells come from above, so roofs protect whoever is inside.
          const pos = [x, floorAt(x, 30, z) + 0.05, z];
          room.cast({ t: 'boom', id: 0, kind: 'strike', p: pos.map(r2), r: STRIKE.radius });
          room.blast(p, pos, STRIKE.radius, STRIKE.dmg, 'strike', t);
        } });
      }
      break;
    }
  }
  return true;
}

/** A projectile reached its end at `at`. */
export function landed(room, n, at, now) {
  const p = n.owner, c = PROJ[n.kind], ground = () => ({ x: at[0], y: floorAt(at[0], at[1] + 0.1, at[2]), z: at[2] });
  switch (n.kind) {
    case 'molotov': room.deploy(p, 'fire', ground(), 6, now); return;
    case 'smoke': room.deploy(p, 'smoke', ground(), 10, now); return;
    case 'mire': room.deploy(p, 'mire', ground(), 8, now); return;
    case 'flash':
      for (const q of room.players.values()) {
        if (!q.alive || (q !== p && !room.hostile(p, q))) continue;
        const e = eyeOf(q), v = at.map((k, i) => k - e[i]), l = Math.hypot(...v) || 1;
        if (l > c.radius || !room.sees(at, e)) continue;
        const f = dir(q.yaw, q.pitch), dot = (v[0] * f[0] + v[1] * f[1] + v[2] * f[2]) / l;
        const dur = (dot > 0.4 ? 2400 : dot > -0.2 ? 1100 : 300) * (l < 16 ? 1 : 0.7) * (q === p ? 0.5 : 1);
        room.afflict(q, 'blind', Math.round(dur), now);
      }
      return;
    case 'daze':
      for (const [q] of room.foes(p)) {
        if (Math.hypot(q.x - at[0], q.y + 0.9 - at[1], q.z - at[2]) > c.radius || !lineOfSight([at[0], at[1] + 0.15, at[2]], chest(q))) continue;
        room.afflict(q, 'daze', 3000, now);
        room.damage(q, p, c.dmg, 'daze', false, now);
      }
      return;
    default: room.blast(p, n.p, c.radius, c.dmg, n.kind, now);
  }
}

/** Ground areas: how far they reach, what they do each quarter second, and whether the owner is hurt too. */
const ZONES = {
  fire: { r: FIRE.radius, dps: FIRE.dps, name: 'molotov', self: true },
  mire: { r: MIRE.radius, dps: MIRE.dps, slow: true },
  blizzard: { r: BLIZZARD.radius, dps: BLIZZARD.dps, slow: true, tall: 6 },
};

export function stepEnt(room, e, now) {
  const p = e.owner;
  if (now >= e.until) {
    room.drop(e, e.kind === 'lock' ? 2 : 0);
    if (e.kind === 'lock') for (const [q] of room.foes(p)) if (Math.hypot(q.x - e.x, q.z - e.z) < LOCK.radius) room.afflict(q, 'lock', LOCK.dur * 1000, now);
    return;
  }
  const zone = ZONES[e.kind];
  if (zone && now >= (e.next ?? 0)) {
    e.next = now + 250;
    for (const q of [...room.players.values()]) {
      if (!q.alive || (q === p ? !zone.self : !room.hostile(p, q)) || (e.kind === 'fire' && passive(q) === 'bandolier')) continue;
      if (Math.hypot(q.x - e.x, q.z - e.z) > zone.r || q.y - e.y > (zone.tall ?? 1.3) || q.y - e.y < -1.3) continue;
      if (zone.slow) room.afflict(q, 'slow', 600, now);
      room.damage(q, p, zone.dps / 4, zone.name ?? e.kind, false, now);
    }
  }
  if (e.kind === 'drum' && now >= e.next) {
    e.next = now + 500;
    for (const q of allies(room, p)) {
      if (q.alive && q.hp < AGENTS[q.agent].hp && Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) < DRUM.radius) room.healUp(q, DRUM.rate / 2);
    }
  }
  if (e.kind === 'mine' && now > e.at + MINE.arm) {
    if (!room.foes(p).some(([q]) => Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) < MINE.trigger)) return;
    burst(room, e, MINE.radius, MINE.dmg, now);
  }
  if (e.kind === 'turret' && now >= e.next) turret(room, e, now);
  if (e.kind === 'bug') bug(room, e, now);
}

function burst(room, e, radius, dmg, now) {
  const at = [e.x, e.y + 0.15, e.z];
  room.drop(e);
  room.cast({ t: 'boom', id: 0, kind: e.kind, p: at.map(r2), r: radius });
  if (e.kind === 'bug') for (const [q] of room.foes(e.owner)) if (Math.hypot(q.x - e.x, q.z - e.z) < radius) room.afflict(q, 'slow', 2500, now);
  room.blast(e.owner, at, radius, dmg, e.kind, now);
}

function turret(room, e, now) {
  const p = e.owner, o = [e.x, e.y + 0.95, e.z];
  let foe = null, fd = TURRET.range;
  for (const [q] of room.foes(p)) {
    const d = Math.hypot(q.x - e.x, q.z - e.z);
    if (d < fd && !room.has(q, 'cloak', now) && room.sees(o, chest(q))) { foe = q; fd = d; }
  }
  e.next = now + (foe ? TURRET.every : 200);
  if (!foe) return;
  const j = () => (Math.random() - 0.5) * 0.05;
  const yaw = Math.atan2(-(foe.x - e.x), -(foe.z - e.z)), pitch = Math.atan2(foe.y + 1.1 - o[1], fd);
  const r = room.trace(p, o, dir(yaw + j(), pitch + j()), room.foes(p)), v = dir(yaw, pitch);
  room.cast({ t: 'tshot', id: e.id, e: [...o.map((c, i) => r2(c + v[i] * r.dist)), r.kind] });
  if (r.ent) room.hurtEnt(r.ent, TURRET.dmg, p);
  if (r.hit) room.damage(r.hit, p, TURRET.dmg, 'turret', false, now);
}

/** The hunting robot: runs along the ground to the closest enemy it can reach. */
function bug(room, e, now) {
  const foes = room.foes(e.owner).map(([q]) => q).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z));
  const q = foes[0];
  if (!q) return;
  if (Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) < BUG.trigger && now > e.at + 400) { burst(room, e, BUG.radius, BUG.dmg, now); return; }
  if (now > e.think) {
    e.think = now + 450;
    e.path = findPath(e.x, e.z, q.x, q.z);
    if (e.path.length > 1) e.path.shift();
  }
  while (e.path.length && Math.hypot(e.path[0][0] - e.x, e.path[0][1] - e.z) < 0.35) e.path.shift();
  const to = e.path[0] ?? [q.x, q.z], dx = to[0] - e.x, dz = to[1] - e.z, l = Math.hypot(dx, dz);
  if (l < 0.05) return;
  const k = Math.min(1, (BUG.speed * TICK_MS / 1000) / l), x = e.x + dx * k, z = e.z + dz * k;
  if (overlaps(x, e.y + 0.4, z, 0.3, 0.18)) { e.think = 0; return; }
  e.x = x;
  e.z = z;
  e.y = floorAt(x, e.y + 0.45, z);
  e.yaw = Math.atan2(-dx, -dz);
}
