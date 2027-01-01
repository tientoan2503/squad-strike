import {
  AGENTS, CONJURED, WEAPONS, PLAYER, PROJ, SHIELD, TARGETS, SMOKE, BLIZZARD, COVER, FRAIL, WARD_HP, REGEN, MOVE, F, ROLES, SQUAD, ULT,
  LIMITS, RESPAWN_MS, TURN, KILLS, MINUTES, MATCH_MIN, PICK_MS, TICK_MS, MAX_PLAYERS, boost, falloff, gunsOnly, nadeCount, partDamage, spare,
} from '../shared/config.js';
import { MAPS, MAP_IDS } from '../shared/maps.js';
import { SPAWNS, HALF, NADE_DT, useMap, rayBox, rayShot, rayWorld, rayShield, lineOfSight, overlaps, stepNade } from '../shared/map.js';
import { setBeat } from '../shared/shapes.js';
import { between, nearestOn, rayPlayer, rayWire, still, vaulting, walked, wireEnds } from '../shared/hit.js';
import { crossing } from '../shared/mantle.js';
import { KILL, clock } from '../shared/execute.js';
import { toss } from '../shared/aim.js';
import { newBrain, thinkBot } from './bots.js';
import { broken, stepEnt } from './field.js';
import { againSkill, landed, startSkill } from './skills.js';
import { conducts, exposed, felled, guarded, struck, used } from './combo.js';
import { scald } from './fountain.js';
import { fallen, softly } from './fall.js';
import { aftermath, arc, smoulder, strain } from './status.js';
import { charge, charged, plantOrbs, rewarded } from './charge.js';
import { reign, risen } from './ultimate.js';
import { stop } from './execute.js';

const MAX_REWIND = 500;
const PROTECT_MS = 1500;
const BOT_NAMES = ['Tắc Kè', 'Sói Xám', 'Ba Gai', 'Bão Cát', 'Mũi Khoan', 'Hổ Con', 'Sấm Rền', 'Cá Mập', 'Lửa Rơm', 'Đá Tảng', 'Ớt Hiểm', 'Gió Chướng'];
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export const passive = (p) => (p.plain ? '' : AGENTS[p.agent].passive.id);

/** Handicaps other players can see on somebody. */
const SHOWN = [['slow', F.SLOW], ['daze', F.SLOW | F.STUN], ['snare', F.SLOW | F.STUN], ['blind', F.BLIND], ['burn', F.BURN], ['frail', F.FRAIL], ['charged', F.CHARGED], ['cold', F.COLD], ['reel', F.REEL], ['bound', F.BOUND]];

/** Damage reaches the score table this late at most; kills do at once. */
const BOARD_MS = 1000;

let nextId = 1;
export const newId = () => nextId++;

export class Room {
  /** slack: tolerance for uneven delivery. 1 suits a LAN, 2 the internet. */
  constructor(code, mode, slack = 1, map = MAP_IDS[0]) {
    this.slack = slack;
    this.code = code;
    this.mode = mode;
    this.limit = LIMITS[mode];
    this.minutes = MATCH_MIN;
    this.map = map;
    this.phase = 'lobby';
    this.players = new Map();
    this.shots = []; // projectiles in flight
    this.ents = []; // deployed objects and areas
    this.timers = [];
    this.score = { red: 0, blue: 0 };
    this.endsAt = 0;
    this.boardAt = 0; // when damage done since the last score table is sent out; 0 while there is none
    this.host = 0;
    this.cheat = {}; // set by server/debug.js only: freeze (bots stand still), endless (the match does not end)
    this.now = 0; // time of the last tick
  }

  get humans() { return [...this.players.values()].filter((p) => !p.bot); }
  hostile(a, b) { return a !== b && (this.mode === 'ffa' || a.team !== b.team); }
  allies(p) { return [...this.players.values()].filter((q) => !this.hostile(p, q)); }
  /** Selects this room's map. Call before anything that touches collision. */
  enter() { useMap(this.map); setBeat(this.now); }
  get guns() { return gunsOnly(this.mode); }
  get room5() { return this.mode === 'squad'; }
  get cap() { return this.room5 ? SQUAD * 2 : MAX_PLAYERS; }
  /** Whether an entity belongs to the enemies of p. */
  foreign(p, e) { return this.mode === 'ffa' ? e.by !== p.id : e.team !== p.team; }
  send(p, msg) { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  cast(msg, except) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p.ws && p !== except && p.ws.readyState === 1) p.ws.send(s);
  }

  info(p) {
    return { id: p.id, name: p.name, agent: p.agent, next: p.next, team: p.team, bot: p.bot, alive: p.alive, locked: p.locked, k: p.kills, d: p.deaths, a: p.assists, o: Math.round(p.dealt), h: Math.round(p.taken) };
  }
  state(now) {
    return {
      code: this.code, mode: this.mode, map: this.map, phase: this.phase, host: this.host,
      score: this.score, left: Math.max(0, this.endsAt - now), limit: this.limit, minutes: this.minutes,
    };
  }
  pushState() { this.cast({ t: 'room', room: this.state(Date.now()) }); }

  pickTeam() {
    if (this.mode === 'ffa') return 'none';
    let red = 0, blue = 0;
    for (const p of this.players.values()) p.team === 'red' ? red++ : blue++;
    return red <= blue ? 'red' : 'blue';
  }

  add({ ws = null, name, agent, bot = false }) {
    // Someone joining a running squad match takes over a bot, role and all.
    const bots = [...this.players.values()].filter((q) => q.bot);
    const seat = !bot && this.room5 && this.phase !== 'lobby' && bots[0];
    if (seat) { this.remove(seat, true); agent = seat.next; }
    if (this.players.size >= this.cap) return null;
    const p = {
      id: nextId++, ws, bot, name, agent, next: agent, team: seat ? seat.team : this.pickTeam(), locked: false,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: 0, w: 0, seq: 0,
      hp: 0, alive: false, respawnAt: 0, protectUntil: 0, hurtAt: 0,
      ammo: [0, 0], reloadUntil: 0, lastShot: 0, nades: 0, lastSt: 0, budget: 0,
      ready: [0, 0, 0, 0], buffs: {}, fx: {}, loaded: 0, armor: 0, armorUntil: 0, ult: 0, ultSent: 0, freeUntil: 0, freeCap: 12,
      kills: 0, deaths: 0, assists: 0, dealt: 0, taken: 0, streak: 0, multi: 0, lastKill: 0,
      hurtBy: new Map(), hist: [], motion: { ...still(), steps: Math.random() * 6 }, vault: null, over: null, brain: bot ? newBrain() : null,
      cheat: {}, // set by server/debug.js only: god, ammo, cd, arms (other guns than those of the agent), trial (numbers of a gun on trial, by the id of the one it stands in for), over (a motion on trial, for the hit zones), safe (nothing hurts them, themselves included)
    };
    this.players.set(p.id, p);
    if (!bot && !this.players.has(this.host)) this.host = p.id;
    const now = Date.now();
    this.send(p, {
      t: 'welcome', id: p.id, now, room: this.state(now),
      players: [...this.players.values()].map((q) => this.info(q)), ents: this.ents.map(pub),
    });
    this.cast({ t: 'pj', p: this.info(p) }, p);
    if (this.phase === 'play') {
      for (const q of this.players.values()) if (q.alive) this.send(p, this.spawnMsg(q, now));
      this.spawn(p, now);
    }
    return p;
  }

  /** swap: someone else is about to take this seat. */
  remove(p, swap = false) {
    if (!this.players.delete(p.id)) return;
    stop(this, p);
    if (this.host === p.id) this.host = this.humans[0]?.id ?? 0;
    for (const e of [...this.ents]) if (e.by === p.id) this.drop(e);
    this.cast({ t: 'pl', id: p.id });
    this.pushState();
    // A squad stays complete: a bot steps in with the same agent.
    if (!swap && !p.bot && this.room5 && this.phase !== 'lobby' && this.humans.length) {
      const b = this.addBot(p.next);
      if (b) { b.team = p.team; b.locked = true; this.cast({ t: 'pu', p: this.info(b) }); }
    }
  }

  addBot(agent) {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const names = BOT_NAMES.filter((n) => !used.has(n));
    // Prefer agents nobody plays yet, so matches show the whole roster.
    const taken = new Set([...this.players.values()].map((p) => p.agent));
    const all = Object.keys(AGENTS), fresh = all.filter((a) => !taken.has(a)), pool = fresh.length ? fresh : all;
    return this.add({
      name: names[Math.floor(Math.random() * names.length)] ?? 'Bot', bot: true,
      agent: agent ?? pool[Math.floor(Math.random() * pool.length)],
    });
  }
  removeBot() {
    const bot = [...this.players.values()].reverse().find((p) => p.bot);
    if (bot) this.remove(bot);
  }

  setTeam(p, team, now = Date.now()) {
    if (this.phase === 'play') { this.turn(p, team, now); return; }
    if (this.mode === 'ffa' || this.phase !== 'lobby' || !['red', 'blue'].includes(team) || p.team === team) return;
    if (this.room5) {
      // A full squad makes room by trading places with a bot.
      const there = [...this.players.values()].filter((q) => q.team === team), bot = there.find((q) => q.bot);
      if (there.length >= SQUAD) {
        if (!bot) return;
        bot.team = p.team;
        this.cast({ t: 'pu', p: this.info(bot) });
      }
    }
    p.team = team;
    this.cast({ t: 'pu', p: this.info(p) });
  }
  /** Changes sides in a running match. A bot goes the other way unless the other team is the smaller one, so the sides stay even. */
  turn(p, team, now) {
    if (this.mode === 'ffa' || !['red', 'blue'].includes(team) || p.team === team) return;
    const no = (why) => this.send(p, { t: 'stay', why }), all = [...this.players.values()], there = all.filter((q) => q.team === team), role = (q) => AGENTS[q.next].role;
    if (now < (p.turnAt ?? 0)) return no(`Vừa đổi đội xong, chờ ${Math.ceil((p.turnAt - now) / 1000)} giây nữa.`);
    if (p.alive && (p.exe || now - p.hurtAt < TURN.calm)) return no('Đang giao tranh, 5 giây không trúng đòn mới đổi đội được.');
    // Each role is there once in a full squad, so only the bot with the same one can trade places.
    const trade = this.room5 || there.length >= all.length - there.length, bot = trade && there.find((q) => q.bot && (!this.room5 || role(q) === role(p)));
    if (trade && !bot) return no(this.room5 ? 'Bên kia đã có người chơi giữ vai của bạn.' : 'Bên kia đủ người rồi, không có bot nào để đổi chỗ.');
    p.turnAt = now + TURN.again;
    const from = p.team, both = bot ? [p, bot] : [p];
    for (const q of both) {
      // Nothing of theirs stays behind to work for the other side.
      stop(this, q);
      for (const e of [...this.ents]) if (e.owner === q) this.drop(e);
      for (const n of this.shots.filter((s) => s.owner === q)) { this.shots.splice(this.shots.indexOf(n), 1); this.cast({ t: 'gone', id: n.id }); }
      for (const o of all) o.hurtBy.delete(q.id);
      q.team = q === p ? team : from;
      q.streak = 0;
      this.cast({ t: 'pu', p: this.info(q) });
    }
    // What stands in the match changes its colours for whoever changed sides.
    this.send(p, { t: 'ents', ents: this.ents.map(pub) });
    // Whoever is dead waits as before and comes back on the new side.
    for (const q of both) if (q.alive) this.spawn(q, now);
    this.pushBoard();
  }
  setMode(mode) {
    if (this.phase !== 'lobby' || !Object.hasOwn(LIMITS, mode) || mode === this.mode) return;
    if (mode === 'squad') {
      if (this.humans.length > SQUAD * 2) return;
      while (this.players.size > SQUAD * 2) this.removeBot();
    }
    // A number of kills the host chose stays; one nobody touched becomes that of the new mode.
    if (this.limit === LIMITS[this.mode]) this.limit = LIMITS[mode];
    this.mode = mode;
    let i = 0;
    for (const p of this.players.values()) p.team = mode === 'ffa' ? 'none' : i++ % 2 ? 'blue' : 'red';
    for (const p of this.players.values()) this.cast({ t: 'pu', p: this.info(p) });
    this.pushState();
  }
  /** What ends the match: kills, minutes, or both at once. */
  setRules({ limit, minutes }) {
    if (this.phase !== 'lobby') return;
    if (KILLS.includes(limit)) this.limit = limit;
    if (MINUTES.includes(minutes)) this.minutes = minutes;
    this.pushState();
  }
  setMap(map) {
    if (this.phase !== 'lobby' || !Object.hasOwn(MAPS, map)) return;
    this.map = map;
    this.pushState();
  }
  setAgent(p, agent) {
    if (!Object.hasOwn(AGENTS, agent)) return;
    if (this.room5) {
      if (this.phase === 'play' || (this.phase === 'pick' && (p.locked || this.holder(p, agent)))) return;
    }
    p.next = agent;
    if (this.phase !== 'play') p.agent = agent; // During a match it applies on the next respawn.
    this.cast({ t: 'pu', p: this.info(p) });
  }
  /** During squad selection: the teammate who locked the role this agent belongs to. */
  holder(p, agent) {
    const { role } = AGENTS[agent];
    return [...this.players.values()].find((q) => q !== p && q.team === p.team && q.locked && AGENTS[q.next].role === role);
  }
  lock(p) {
    if (this.phase !== 'pick' || p.locked || this.holder(p, p.next)) return;
    p.locked = true;
    p.agent = p.next;
    this.cast({ t: 'pu', p: this.info(p) });
    // Anyone still hovering over the role just taken is moved to one that is free.
    for (const q of this.players.values()) if (q.team === p.team && !q.locked && this.holder(q, q.next)) this.assign(q);
    if (this.humans.every((q) => q.locked)) this.endsAt = Math.min(this.endsAt, Date.now() + 2500);
  }
  /** Gives p an agent whose role nobody on the team has locked. */
  assign(p) {
    const open = Object.keys(AGENTS).filter((a) => !this.holder(p, a));
    if (!open.length) return;
    p.next = p.agent = open.includes(p.next) ? p.next : open[Math.floor(Math.random() * open.length)];
    this.cast({ t: 'pu', p: this.info(p) });
  }

  start() {
    if (this.phase !== 'lobby') return;
    if (!this.room5) { this.play(Date.now()); return; }
    // Fill both squads, then let everyone choose a role.
    const count = (t) => [...this.players.values()].filter((p) => p.team === t).length;
    for (const [t, o] of [['red', 'blue'], ['blue', 'red']]) {
      while (count(t) > SQUAD) { const p = [...this.players.values()].reverse().find((q) => q.team === t); p.team = o; }
    }
    while (this.players.size < SQUAD * 2 && this.addBot());
    this.phase = 'pick';
    this.endsAt = Date.now() + PICK_MS;
    for (const p of this.players.values()) { p.locked = false; this.cast({ t: 'pu', p: this.info(p) }); }
    this.pushState();
  }
  /** Closes the selection: whoever has not decided gets a free role, people before bots. */
  settle(now) {
    for (const p of [...this.players.values()].sort((a, b) => Number(a.bot) - Number(b.bot))) {
      if (p.locked) continue;
      this.assign(p);
      p.locked = true;
    }
    this.play(now);
  }

  play(now) {
    this.phase = 'play';
    this.endsAt = now + this.minutes * 60000;
    this.score = { red: 0, blue: 0 };
    this.clear();
    for (const p of this.players.values()) {
      p.kills = p.deaths = p.assists = p.dealt = p.taken = p.streak = p.multi = p.lastKill = p.ult = p.ultSent = 0;
      p.ready = [0, 0, 0, 0];
      p.alive = false;
    }
    this.pushState();
    if (!this.guns) plantOrbs(this, now);
    for (const p of this.players.values()) this.spawn(p, now);
    this.pushBoard();
  }
  clear() {
    this.shots = [];
    this.ents = [];
    this.timers = [];
    for (const p of this.players.values()) p.exe = null;
  }

  pushBoard() {
    this.cast({ t: 'board', score: this.score, ps: [...this.players.values()].map((p) => [p.id, p.kills, p.deaths, p.assists, Math.round(p.dealt), Math.round(p.taken)]) });
    this.boardAt = 0;
  }

  spawnMsg(p, now) {
    return {
      t: 'spawn', id: p.id, seq: p.seq, agent: p.agent, x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: p.hp,
      cd: p.ready.map((r) => Math.max(0, r - now)), ult: Math.floor(p.ult),
    };
  }

  /** at: stand here instead of at one of the map's starting points. */
  spawn(p, now, at = null) {
    const others = [...this.players.values()].filter((q) => q.alive && q !== p);
    let best = null, bs = -Infinity;
    for (const s of SPAWNS[p.team]) {
      let d = 40;
      for (const q of others) {
        const dist = Math.hypot(q.x - s.x, q.z - s.z);
        if (this.hostile(p, q)) d = Math.min(d, dist);
        else if (dist < 1.5) d -= 50;
      }
      d += Math.random() * 6;
      if (d > bs) { bs = d; best = s; }
    }
    if (at) best = { ...at, yaw: p.yaw };
    if (p.agent !== p.next) { p.ready = [0, 0, 0, 0]; p.ult = p.ultSent = p.ult / 2; }
    p.agent = p.next;
    const a = AGENTS[p.agent];
    Object.assign(p, {
      x: best.x, y: best.y, z: best.z, yaw: best.yaw, pitch: 0, f: 0, w: 0, seq: p.seq + 1,
      hp: a.hp, alive: true, protectUntil: now + PROTECT_MS, hurtAt: 0,
      ammo: this.arms(p).map((w) => this.numbers(p, w).mag), reloadUntil: 0, nades: this.guns ? 0 : nadeCount(p.agent), plain: this.guns,
      buffs: {}, fx: {}, pilot: null, wing: 0, veiled: false, mending: 0, loaded: 0, armor: 0, armorUntil: 0, freeUntil: 0, lastSt: now, budget: 2, hist: [], motion: { ...still(), steps: Math.random() * 6 }, vault: null, over: null, streak: 0, exe: null, exeSafe: 0,
    });
    p.hurtBy.clear();
    softly(p);
    if (p.brain) p.brain = newBrain();
    this.cast({ ...this.spawnMsg(p, now), raised: at ? 1 : 0 });
  }

  has(p, id, now) { return p.buffs[id] > now; }
  /** Combined effect of running skills on one stat. */
  boost(p, stat, now) { return boost(Object.keys(p.buffs).filter((id) => p.buffs[id] > now), stat); }
  give(p, id, dur, now) {
    p.buffs[id] = now + dur;
    this.cast({ t: 'buff', id: p.id, k: id, dur });
  }
  /** Fills the hands with the shots an ultimate brings. */
  load(p, id) {
    p.loaded = AGENTS[p.agent].skills.find((s) => s.id === id).shots;
    p.reloadUntil = 0;
    this.send(p, { t: 'load', n: p.loaded });
  }
  /** The ultimate whose shots p has in hand instead of those of the gun. */
  special(p, now) { return ['pierce', 'feather'].find((id) => this.has(p, id, now)); }
  /** What p shoots with right now. */
  wid(p, now) { return this.conjured(p, now) ?? this.arms(p)[p.w]; }
  /** The guns p carries. */
  arms(p) { return p.cheat.arms ?? AGENTS[p.agent].weapons; }
  conjured(p, now) { const { id } = AGENTS[p.agent].skills[3]; return this.has(p, id, now) ? CONJURED[id] : undefined; }
  endBuff(p, id) {
    delete p.buffs[id];
    this.cast({ t: 'buffend', id: p.id, k: id });
  }
  /** Puts a handicap on a player: blind, slow, snare, daze, burn, frail, charged, cold, reel, bound, dark or lock. Returns whether it took. */
  afflict(q, k, dur, now) {
    if (this.has(q, 'phase', now) || (k !== 'lock' && this.has(q, 'bulwark', now))) return false;
    if ((k === 'slow' || k === 'cold') && passive(q) === 'cold' || (k === 'burn' && passive(q) === 'bandolier')) return false;
    if (now < q.protectUntil) return false;
    const until = now + dur;
    if ((q.fx[k] ?? 0) >= until) return true;
    // Areas renew their effect every moment; tell the player only when it matters.
    const news = (q.fx[k] ?? 0) < now + 250 || dur > 1500;
    q.fx[k] = until;
    if (news) this.send(q, { t: 'fx', k, dur });
    return true;
  }
  under(q, k, now) { return q.fx[k] > now; }
  /** Rids someone of every handicap. */
  cleanse(q) { q.fx = {}; this.send(q, { t: 'fx', k: 'clear' }); }

  /** Accepts a client position when it is reachable; otherwise pulls the client back. */
  move(p, m, now) {
    if (!p.alive || p.exe || m.s !== p.seq) return;
    const { x, y, z, yaw, pitch } = m;
    if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
    // Budget covers sprint and slide; dashes and blasts open a short window of free movement.
    const top = Math.max(MOVE.slide * this.boost(p, 'slide', now), AGENTS[p.agent].speed * MOVE.sprint * this.boost(p, 'speed', now));
    const cap = now < p.freeUntil ? p.freeCap : 3.5 * this.slack;
    p.budget = Math.min(cap, p.budget + top * 1.15 * Math.max(0, now - p.lastSt) / 1000);
    p.lastSt = now;
    const dist = Math.hypot(x - p.x, z - p.z);
    const h = m.f & (F.CROUCH | F.SLIDE) ? PLAYER.hCrouch : PLAYER.h;
    const bad = dist > p.budget || y < -0.1 || y > 16 || Math.abs(x) > HALF.x || Math.abs(z) > HALF.z
      || overlaps(x, y + 0.01, z, h - 0.02, PLAYER.r - 0.02) || strain(this, p, x, z, now) > 0.8;
    if (bad) {
      p.seq++;
      this.send(p, { t: 'fix', seq: p.seq, x: p.x, y: p.y, z: p.z });
      return;
    }
    p.budget -= dist;
    p.x = x; p.y = y; p.z = z;
    p.yaw = yaw; p.pitch = Math.max(-1.55, Math.min(1.55, pitch));
    p.f = m.f & (F.MOVING | F.CROUCH | F.ADS | F.AIR | F.SPRINT | F.SLIDE | F.LEFT | F.VAULT);
    if ((m.w === 0 || m.w === 1) && m.w !== p.w) { p.w = m.w; p.reloadUntil = 0; }
    fallen(this, p, now);
  }

  gun(p) { return this.numbers(p, this.arms(p)[p.w]); }
  /** What a gun does in the hands of p. */
  numbers(p, wid) { return p.cheat.trial?.[wid] ?? WEAPONS[wid]; }

  reload(p, now) {
    if (!p.alive || p.exe || this.special(p, now)) return;
    this.settleReload(p, now);
    const w = this.gun(p);
    if (p.reloadUntil || p.ammo[p.w] >= w.mag) return;
    const k = this.boost(p, 'reload', now) * (passive(p) === 'quick' ? 0.7 : 1);
    // Slightly shorter than the client animation so the first shot after a reload is never refused.
    p.reloadUntil = now + w.reload * 1000 * k - (p.bot ? 0 : 80 * this.slack);
    this.cast({ t: 'rl', id: p.id, d: Math.round(w.reload * 1000 * k) }, p);
  }
  settleReload(p, now) {
    if (p.reloadUntil && now >= p.reloadUntil) {
      p.ammo[p.w] = this.gun(p).mag;
      p.reloadUntil = 0;
    }
  }

  poseAt(q, t) {
    const h = q.hist;
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1], b = h[i];
      if (a.t <= t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t || 1);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: b.yaw, f: b.f, pitch: a.pitch + (b.pitch - a.pitch) * k, motion: between(a.motion, b.motion, k), over: b.vault ? crossing(b.vault.way, (t - b.vault.at) / 1000) : b.over && a.over?.as === b.over.as ? { ...b.over, k: a.over.k + (b.over.k - a.over.k) * k, rest: a.over.rest + (b.over.rest - a.over.rest) * k } : b.over };
      }
    }
    return h.length && t < h[0].t ? h[0] : q;
  }

  /** Nearest thing a bullet from p meets. targets: [player, pose] pairs. pierce: go through everything solid. */
  trace(p, o, d, targets, pierce = false) {
    const r = { dist: pierce ? 220 : rayShot(o, d), kind: 0, hit: null, part: '', ent: null };
    for (const e of this.ents) {
      // Everybody's bullets set off a keg.
      const own = !this.foreign(p, e) && e.kind !== 'keg';
      if (own) continue;
      const t = TARGETS[e.kind];
      if (e.kind === 'wire') {
        const td = rayWire(o, d, e);
        if (td < r.dist) Object.assign(r, { dist: td, kind: 3, ent: e });
      } else if (e.kind === 'shield' && !pierce) {
        const sd = rayShield(o, d, e, SHIELD);
        if (sd < r.dist) Object.assign(r, { dist: sd, kind: 2, ent: null, guard: e.owner });
      } else if (t) {
        const td = rayBox(o, d, [e.x - t.r, e.y, e.z - t.r], [e.x + t.r, e.y + t.h, e.z + t.r]);
        // Bullets that hit a decoy must look like bullets that hit a player.
        if (td < r.dist) Object.assign(r, { dist: td, kind: e.kind === 'decoy' ? 1 : 3, ent: e });
      }
    }
    for (const [q, s] of targets) {
      const h = rayPlayer(o, d, s, q.agent);
      if (h && h.dist < r.dist) Object.assign(r, { dist: h.dist, kind: 1, hit: q, part: h.part, ent: null });
    }
    return r;
  }
  /** Enemies of p that anything can happen to. */
  foes(p, at) {
    const list = [];
    for (const q of this.players.values()) if (q.alive && this.hostile(p, q) && !this.has(q, 'phase', this.now)) {
      const s = at ? this.poseAt(q, at) : q, { exe } = q;
      // Finishing somebody off is told at once and shown by the clock, not with the delay of all other movement.
      list.push([q, exe?.killer === q ? { ...s, over: { kill: true, k: clock((this.now - exe.at) / 1000, exe.times) / KILL, rest: 0 } } : s]);
    }
    return list;
  }

  /** The moment of the past somebody was looking at when they fired. */
  rewind(t, now) { return Math.max(now - MAX_REWIND, Math.min(now, Number.isFinite(t) ? t : now)); }
  /** Whether p has no hands free for a gun or a grenade. */
  busy(p, now) { return !!p.pilot || !!p.exe || ['phase', 'heal'].some((id) => this.has(p, id, now)); }

  /** all: throws every blade left in one go. */
  shoot(p, o, dirs, t, now, all = false) {
    if (this.phase !== 'play' || !p.alive || this.under(p, 'lock', now) || this.busy(p, now)) return;
    const wid = this.wid(p, now), w = this.numbers(p, wid), special = this.special(p, now), beam = wid === 'beam';
    this.settleReload(p, now);
    const gap = 60000 / w.rpm / this.boost(p, 'rate', now);
    if (special ? p.loaded <= 0 : !beam && (p.reloadUntil || p.ammo[p.w] <= 0)) return;
    // Shots may arrive bunched up by the network, so allow some credit instead of a hard gap.
    const credit = 120 * this.slack;
    if (now < p.lastShot + gap - credit) return;
    all &&= special === 'feather';
    if (!Array.isArray(dirs) || dirs.length !== (all ? p.loaded : w.pellets) || !this.validEye(p, o) || !dirs.every(isVec)) return;
    p.lastShot = Math.max(p.lastShot + gap, now - credit);
    if (special) p.loaded -= all ? p.loaded : 1;
    else if (!beam) p.ammo[p.w]--;
    p.protectUntil = 0;
    const pierce = special === 'pierce';

    // Blades thrown all at once do not come back with a kill.
    if (all) this.endBuff(p, special);

    // Statues, too, are where the shooter saw them.
    setBeat(this.rewind(t, now));
    const targets = this.foes(p, this.rewind(t, now)), ends = [], sum = new Map(), ents = new Map(), stopped = new Map();
    for (const raw of dirs) {
      const l = Math.hypot(...raw) || 1, d = raw.map((v) => v / l);
      const r = this.trace(p, o, d, targets, pierce);
      ends.push([...o.map((v, i) => r2(v + d[i] * r.dist)), r.kind]);
      const far = pierce ? 1 : falloff(w, r.dist);
      if (r.kind === 2) stopped.set(r.guard, (stopped.get(r.guard) ?? 0) + w.dmg * far);
      if (r.ent) ents.set(r.ent, (ents.get(r.ent) ?? 0) + w.dmg * far);
      if (r.hit) {
        // Pellets of one shot may land on several parts; the one that took most gives the shot its name.
        const e = sum.get(r.hit) ?? { dmg: 0, most: 0, part: '' }, dmg = partDamage(w, r.part) * far;
        e.dmg += dmg;
        e[r.part] = (e[r.part] ?? 0) + dmg;
        if (e[r.part] > e.most) { e.most = e[r.part]; e.part = r.part; }
        sum.set(r.hit, e);
      }
    }
    setBeat(now);
    this.cast({ t: 'shot', id: p.id, w: wid, e: ends, ...(pierce && { x: 1 }) }, p);
    for (const [e, dmg] of ents) this.hurtEnt(e, dmg, p, now);
    for (const [q, dmg] of stopped) guarded(this, q, dmg, now);
    for (const [q, e] of sum) {
      const leaps = conducts(this, p, q, now);
      if (beam) struck(this, p, q, 'storm', now);
      this.damage(q, p, Math.round(e.dmg), wid, e.part === 'head', now, e.part);
      if (passive(p) === 'mark') this.reveal(p, [q.id], 2500, now);
      if (leaps) arc(this, p, q, e.dmg, now);
    }
    if (sum.size && this.has(p, 'edge', now)) this.endBuff(p, 'edge');
    // A kill may have filled the hands again.
    if (special && !all && p.loaded <= 0) this.endBuff(p, special);
  }

  validEye(p, o) { return isVec(o) && Math.hypot(o[0] - p.x, o[1] - (p.y + 1.35), o[2] - p.z) < 2.2; }

  reveal(p, ids, dur, now) {
    for (const id of ids) { const q = this.players.get(id); if (q?.alive) q.fx.seen = Math.max(q.fx.seen ?? 0, now + dur); }
    for (const q of this.players.values()) if (q === p || !this.hostile(p, q)) this.send(q, { t: 'mark', ids, dur });
  }

  /** part: where a bullet landed; blasts and skills have none. */
  damage(q, by, dmg, wid, head, now, part) {
    if (!q.alive || this.phase !== 'play' || dmg <= 0 || q.cheat.god || (q.cheat.safe && by === q) || this.has(q, 'phase', now)) return;
    // Nobody else can take away, or spoil, what is about to happen to them.
    if (q.exe?.victim === q && wid !== 'execute') { if (WEAPONS[wid]) this.send(by, { t: 'hm', dmg: 0 }); return; }
    if (now < q.protectUntil && by !== q) { this.send(by, { t: 'hm', dmg: 0 }); return; }
    if (by !== q && wid !== 'execute') {
      const covered = this.allies(q).some((m) => m !== q && this.has(m, 'bulwark', now) && Math.hypot(m.x - q.x, m.z - q.z) < COVER.radius);
      const k = (this.under(q, 'frail', now) ? FRAIL : 1) * (covered ? COVER.k : 1) * exposed(this, by, q, wid, now);
      if (k !== 1) dmg = Math.round(dmg * k);
    }
    if (now > q.armorUntil) q.armor = 0;
    const soaked = Math.min(q.armor, dmg);
    // What was really lost counts: no more than the health that was left, whatever the shot could have done.
    const lost = soaked + Math.min(q.hp, dmg - soaked);
    q.taken += lost;
    if (by !== q) by.dealt += lost;
    this.boardAt ||= now + BOARD_MS;
    q.armor -= soaked;
    q.hp = Math.max(0, q.hp - dmg + soaked);
    q.hurtAt = now;
    if (q.hp <= 0 && this.has(q, 'ward', now)) {
      q.hp = WARD_HP;
      this.endBuff(q, 'ward');
      this.cast({ t: 'saved', p: [q.x, q.y, q.z].map(r2) });
    }
    if (q.hp <= 0) risen(this, q, now);
    const dead = q.hp <= 0;
    if (by !== q) {
      q.hurtBy.set(by.id, now);
      this.send(by, { t: 'hm', dmg, head, kill: dead, ...(part && { part }) });
    }
    this.send(q, { t: 'hp', hp: Math.ceil(q.hp), ar: Math.ceil(q.armor), x: r2(by.x), z: r2(by.z), dmg });
    if (dead) this.kill(q, by, wid, head, now);
  }

  kill(q, by, wid, head, now) {
    if (by !== q) felled(this, by, q, now);
    q.alive = false;
    stop(this, q);
    if (q.pilot) this.drop(q.pilot, 1);
    q.deaths++;
    q.buffs = {};
    q.fx = {};
    q.armor = 0;
    q.respawnAt = now + RESPAWN_MS;
    const ended = q.streak;
    q.streak = 0;
    if (by === q) q.kills = Math.max(0, q.kills - 1);
    else {
      by.kills++;
      by.streak++;
      by.multi = now - by.lastKill < 4500 ? by.multi + 1 : 1;
      by.lastKill = now;
      if (this.mode !== 'ffa') this.score[by.team]++;
      rewarded(this, by);
      if (by.alive && passive(by) === 'rush') this.healUp(by, 50);
    }
    for (const [id, at] of q.hurtBy) {
      const a = this.players.get(id);
      if (a && a !== by && now - at < 10000) a.assists++;
    }
    this.cast({
      t: 'kill', k: by.id, v: q.id, w: wid, head, respawn: RESPAWN_MS,
      multi: by === q ? 0 : by.multi, streak: by === q ? 0 : by.streak, ended,
    });
    this.pushBoard();
    const top = this.mode === 'ffa' ? by.kills : Math.max(this.score.red, this.score.blue);
    if (top >= this.limit) this.finish(now);
  }

  healUp(q, amount) {
    q.hp = Math.min(AGENTS[q.agent].hp, q.hp + amount);
    this.send(q, { t: 'hp', hp: Math.ceil(q.hp), ar: Math.ceil(q.armor), heal: amount });
  }
  armorUp(q, amount, dur, now) {
    q.armor = Math.max(q.armor, amount);
    q.armorUntil = now + dur;
    this.send(q, { t: 'hp', hp: Math.ceil(q.hp), ar: Math.ceil(q.armor), heal: amount });
  }
  /** Moves a player at once and tells their machine. No chain follows them there. */
  place(p, at, now) {
    stop(this, p);
    if (this.under(p, 'bound', now)) { p.fx.bound = 0; this.send(p, { t: 'fx', k: 'bound', dur: 0 }); }
    [p.x, p.y, p.z] = at.map(r3);
    p.seq++;
    p.budget = 2;
    p.lastSt = now;
    p.hist = [];
    p.vault = p.over = null;
    softly(p);
    this.send(p, { t: 'fix', seq: p.seq, x: p.x, y: p.y, z: p.z });
  }

  /* ---------- Explosives and deployables ---------- */

  /** how: speed and fuse, for things nobody threw by hand. */
  launch(p, kind, o, d, now, how = toss(kind, o, d)) {
    const c = PROJ[kind], n = { id: nextId++, kind, owner: p, p: o.map(r3), v: how.v.map(r3), fuse: how.fuse, at: now, steps: 0, r: c.radius, left: c.bounces ?? 0 };
    this.cast({ t: 'proj', id: n.id, kind, by: p.id, p: n.p, v: n.v });
    this.shots.push(n);
  }
  /** Lets something that flies straight fall to the ground where it is. */
  plunge(n) {
    n.fell = true;
    n.p = n.p.map(r3);
    n.v = [0, -PROJ[n.kind].falls, 0];
    this.cast({ t: 'proj', id: n.id, kind: n.kind, by: n.owner.id, p: n.p, v: n.v, fell: 1 });
  }
  throwNade(p, o, d, now) {
    if (this.phase !== 'play' || !p.alive || p.nades <= 0 || this.under(p, 'lock', now) || this.busy(p, now) || !this.validEye(p, o) || !isVec(d)) return;
    p.nades--;
    p.protectUntil = 0;
    this.launch(p, 'nade', o, d, now);
  }

  stepShot(n, now) {
    const c = PROJ[n.kind], due = Math.floor((now - n.at) / 1000 / NADE_DT), last = Math.round(n.fuse / NADE_DT);
    let done = false;
    while (n.steps < due && !done) {
      // The fuse ends on a step, not on a server tick, so that it goes off where the thrower was shown.
      if (n.steps >= last && !n.fell) { if (!c.falls) { done = true; break; } this.plunge(n); }
      const from = [...n.p], way = [...n.v];
      const touched = stepNade(n, c.grav, !!c.bounces);
      n.steps++;
      if (!c.impact) continue;
      if (touched && n.left > 0) {
        n.left--;
        this.cast({ t: 'boom', id: 0, kind: n.kind, p: n.p.map(r2), r: n.r });
        landed(this, n, n.p.map(r2), now);
        continue;
      }
      if (c.sticks || n.fell) {
        done = touched;
        // One step covers half a metre: go on to the very surface.
        if (done) { const l = Math.hypot(...way), v = way.map((k) => k / l), far = Math.max(0, rayWorld(from, v, 2) - 0.04); n.p = from.map((k, i) => k + v[i] * far); }
        continue;
      }
      done = touched || this.foes(n.owner).some(([q]) => Math.hypot(q.x - n.p[0], q.z - n.p[2]) < 0.55 && n.p[1] > q.y - 0.1 && n.p[1] < q.y + 1.85);
      const mv = n.p.map((v, i) => v - from[i]), len = Math.hypot(...mv);
      if (!done && len > 0) {
        done = this.ents.some((e) => e.kind === 'shield' && this.foreign(n.owner, e) && rayShield(from, mv.map((v) => v / len), e, SHIELD) <= len);
      }
      if (done && c.falls) { done = false; this.plunge(n); }
    }
    if (!done) return;
    this.shots.splice(this.shots.indexOf(n), 1);
    const at = n.p.map(r2);
    this.cast({ t: 'boom', id: n.id, kind: n.kind, p: at, r: n.r });
    landed(this, n, at, now);
  }

  blast(by, p, radius, dmg, kind, now) {
    const o = [p[0], p[1] + 0.15, p[2]];
    for (const q of [...this.players.values()]) {
      if (!q.alive || (q !== by && !this.hostile(by, q))) continue;
      const c = [q.x, q.y + 0.9, q.z], d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
      if (d > radius || !lineOfSight(o, c)) continue;
      const k = (1 - (d / radius) * 0.8) * (passive(q) === 'plate' ? 0.6 : 1) * (q === by ? 0.5 : 1);
      this.damage(q, by, Math.round(dmg * k), kind, false, now);
      if (q !== by && q.alive) aftermath(this, q, by, p, kind, now);
    }
    for (const e of [...this.ents]) {
      if (!('hp' in e) || (!this.foreign(by, e) && e.kind !== 'keg')) continue;
      const c = e.kind === 'wire' ? nearestOn(...wireEnds(e), p) : [e.x, e.y + 0.3, e.z];
      if (Math.hypot(...c.map((v, i) => v - p[i])) < radius) this.hurtEnt(e, dmg, by, now);
    }
  }

  deploy(p, kind, at, dur, now, extra = {}) {
    const e = { id: nextId++, kind, by: p.id, owner: p, team: p.team, ...at, at: now, until: now + dur * 1000, ...extra };
    this.ents.push(e);
    this.cast({ t: 'ea', e: pub(e) });
    return e;
  }
  drop(e, fx = 0) {
    const i = this.ents.indexOf(e);
    if (i < 0) return;
    this.ents.splice(i, 1);
    if (e.owner.pilot === e) e.owner.pilot = null;
    this.cast({ t: 'er', id: e.id, fx });
  }
  hurtEnt(e, dmg, by, now) {
    if (!('hp' in e) || !this.ents.includes(e)) return;
    e.hp -= dmg;
    // A decoy has to answer like a player would.
    this.send(by, { t: 'hm', dmg: Math.round(dmg), kill: e.hp <= 0, ...(e.kind === 'decoy' && { part: 'chest' }) });
    if (e.hp <= 0) broken(this, e, by, now);
  }

  /** Spot in front of the player where a deployable fits, standing on whatever is below. */
  spot(p, dist) {
    for (let d = dist; d >= 0; d -= 0.4) {
      const x = p.x - Math.sin(p.yaw) * d, z = p.z - Math.cos(p.yaw) * d;
      if (Math.abs(x) > HALF.x - 0.4 || Math.abs(z) > HALF.z - 0.4 || overlaps(x, p.y + 0.05, z, 1, 0.3)) continue;
      return { x: r2(x), y: r2(p.y + 0.3 - rayWorld([x, p.y + 0.3, z], [0, -1, 0], 20)), z: r2(z) };
    }
    return { x: r2(p.x), y: r2(p.y), z: r2(p.z) };
  }

  /** k: for skills that gather strength, how long the key was held, 0..1. */
  skill(p, slot, o, d, now, k = 1) {
    if (this.guns || this.phase !== 'play' || !p.alive || p.exe || ![0, 1, 2, 3].includes(slot) || this.under(p, 'lock', now)) return;
    const s = AGENTS[p.agent].skills[slot];
    if (!this.validEye(p, o) || !isVec(d)) return;
    const l = Math.hypot(...d) || 1, way = d.map((v) => v / l);
    if (againSkill(this, p, s, o, way, now) || p.pilot || now < p.ready[slot] - spare(s) || (s.ult && !charged(p))) return;
    // A skill that found nowhere to go costs nothing.
    if (!startSkill(this, p, s, o, way, Number.isFinite(k) ? Math.max(0, Math.min(1, k)) : 1, now)) { this.send(p, { t: 'nofit', slot }); return; }
    if (s.ult) charge(this, p, -ULT.full);
    p.ready[slot] = Math.max(now, p.ready[slot]) + (s.ult ? 1000 : s.cd * 1000);
    p.protectUntil = 0;
    this.cast({ t: 'skill', id: p.id, slot, skill: s.id, dur: s.dur * 1000, p: [r2(p.x), r2(p.y), r2(p.z)] });
    used(this, p, s, now);
  }

  /** Smoke and snow storms hide whatever is behind them from bots and turrets. by: whoever looks, whose own storm does not hinder them. */
  inSmoke(a, b, by) {
    const d = b.map((v, i) => v - a[i]), len = Math.hypot(...d) || 1;
    return this.ents.some((e) => {
      if (e.kind !== 'smoke' && (e.kind !== 'blizzard' || e.owner === by)) return false;
      const c = [e.x - a[0], e.y + 1.4 - a[1], e.z - a[2]];
      const t = Math.max(0, Math.min(1, (c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / (len * len)));
      return Math.hypot(c[0] - d[0] * t, c[1] - d[1] * t, c[2] - d[2] * t) < (e.kind === 'smoke' ? SMOKE.radius : BLIZZARD.radius) * 0.85;
    });
  }
  sees(a, b, by) { return lineOfSight(a, b) && !this.inSmoke(a, b, by); }

  finish(now) {
    if (this.phase !== 'play' || this.cheat.endless) return;
    this.phase = 'end';
    this.endsAt = now;
    this.pushBoard();
    this.clear();
    const ps = [...this.players.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const { red, blue } = this.score;
    const winner = this.mode === 'ffa' ? ps[0]?.id : red === blue ? 'draw' : red > blue ? 'red' : 'blue';
    this.cast({ t: 'end', winner, top: ps.slice(0, 3).map((p) => p.id), room: this.state(now) });
  }

  tick(now) {
    this.now = now;
    this.enter();
    if (this.phase === 'pick' && now >= this.endsAt) this.settle(now);
    // The room opens again at once. Everyone looks at the result for as long as they like, on their own screen.
    if (this.phase === 'end') {
      this.phase = 'lobby';
      for (const p of this.players.values()) {
        p.alive = p.locked = false;
        p.agent = p.next;
        this.cast({ t: 'pu', p: this.info(p) });
      }
      this.pushState();
    }
    if (this.phase !== 'play') return;
    if (this.boardAt && now >= this.boardAt) this.pushBoard();
    if (now >= this.endsAt) {
      if (!this.cheat.endless) { this.finish(now); return; }
      this.endsAt = now + this.minutes * 60000;
      this.pushState();
    }
    for (const p of [...this.players.values()]) {
      if (!p.alive) { if (now >= p.respawnAt) this.spawn(p, now); continue; }
      if (p.brain) { this.settleReload(p, now); if (!this.cheat.freeze && !p.exe) { thinkBot(this, p, now); if (p.alive) fallen(this, p, now); } }
      if (!p.alive) continue;
      smoulder(this, p, now);
      if (p.alive) scald(this, p, now);
      if (!p.alive) continue;
      reign(this, p, now);
      this.regen(p, now);
      charge(this, p, ULT.second * TICK_MS / 1000);
    }
    for (const n of [...this.shots]) this.stepShot(n, now);
    for (const e of [...this.ents]) stepEnt(this, e, now);
    const due = this.timers.filter((t) => t.at <= now);
    this.timers = this.timers.filter((t) => t.at > now);
    for (const t of due) t.run(now);
    if (this.phase !== 'play') return; // Something above may have ended the match.

    const ps = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const power = ['storm', 'pierce', 'feather', 'warcry', 'bulwark'].some((k) => this.has(p, k, now));
      p.f = (p.f & (127 | F.LEFT | F.VAULT) & ~F.CLOAK) | (this.has(p, 'phase', now) ? F.CLOAK : 0) | (p.pilot ? F.AWAY : 0) | (this.conjured(p, now) ? F.CONJURED : 0) | (this.has(p, 'ward', now) ? F.WARD : 0) | (power ? F.POWER : 0) | (p.armor > 0 && now < p.armorUntil ? F.ARMOR : 0)
        | SHOWN.reduce((f, [k, bit]) => (this.under(p, k, now) ? f | bit : f), 0);
      // Going over something began with the last place they were seen at without it, just as on the screens of the others.
      const last = p.hist.at(-1);
      if (p.f & F.VAULT && !(last?.f & F.VAULT)) p.vault = { at: last?.t ?? now, way: vaulting(p.agent, { ...(last ?? p), yaw: p.yaw }) };
      p.over = p.cheat.over ?? (p.vault && crossing(p.vault.way, (now - p.vault.at) / 1000));
      if (!p.over || p.cheat.over) p.vault = null;
      // What the hit zones go by. A new one each time: the past keeps its own.
      p.motion = last ? walked(p.agent, { ...p.motion }, (now - last.t) / 1000, p.f, last, p, p.yaw) : { ...p.motion };
      p.hist.push({ t: now, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, f: p.f, motion: p.motion, vault: p.vault, over: p.over });
      if (p.hist.length > 20) p.hist.shift();
      ps.push([p.id, r2(p.x), r2(p.y), r2(p.z), r3(p.yaw), r3(p.pitch), p.f, p.w, r2(p.motion.steps), Math.ceil(p.hp)]);
    }
    // Only things that move on their own need a place in every snapshot.
    const es = this.ents.filter((e) => ['bug', 'decoy', 'owl', 'hawk'].includes(e.kind)).map((e) => [e.id, r2(e.x), r2(e.y), r2(e.z), r3(e.yaw)]);
    const things = es.length && { es }, blank = ps.map((p) => p.slice(0, 9));
    // Nobody is told how much health an enemy has left, not even their browser.
    const seenBy = (team) => JSON.stringify({ t: 'snap', now, ps: this.mode === 'ffa' ? blank : ps.map((p, i) => (this.players.get(p[0]).team === team ? p : blank[i])), ...things }), views = new Map();
    for (const p of this.players.values()) {
      if (p.ws?.readyState !== 1) continue;
      if (!views.has(p.team)) views.set(p.team, seenBy(p.team));
      p.ws.send(views.get(p.team));
    }
  }

  regen(p, now) {
    const max = AGENTS[p.agent].hp, fast = passive(p) === 'regen';
    if (p.hp >= max || now - p.hurtAt < (fast ? REGEN.fastDelay : REGEN.delay)) return;
    const before = Math.ceil(p.hp);
    p.hp = Math.min(max, p.hp + (fast ? REGEN.fastRate : REGEN.rate) * TICK_MS / 1000);
    if (Math.ceil(p.hp) !== before) this.send(p, { t: 'hp', hp: Math.ceil(p.hp), ar: Math.ceil(p.armor) });
  }
}

/** What clients may know about an entity. */
function pub(e) {
  return { id: e.id, kind: e.kind, by: e.by, team: e.team, x: e.x, y: e.y, z: e.z, yaw: e.yaw ?? 0, until: e.until, ...(e.span && { span: e.span }), ...(e.to && { to: e.to, dir: e.dir }) };
}
