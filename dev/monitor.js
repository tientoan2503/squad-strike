// The gun monitor: counts what every gun does in the matches of the dev server, and keeps it in dev/monitor-log/, one file for each match. Not part of the game: server/debug.js puts it around the methods of a room.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AGENTS, F } from '../shared/config.js';
import { lineOfSight } from '../shared/map.js';
import { SPRAY, bandOf, nthOf, stepOf, version } from './gunstats.js';
import { NUMBERS } from './trialguns.js';

const DIR = fileURLToPath(new URL('./monitor-log/', import.meta.url)), SAVE = 5000;
/** A duel is over when nobody has hit the other for this long. */
const QUIET = 3000;
/** A shot is meant for somebody this close to the middle of the view: radians, and metres on top. */
const NEAR = { turn: 0.07, off: 0.6 };

/** id of a gun as p holds it: a gun on trial goes by its own. */
const idOf = (p, wid) => Object.keys(NUMBERS).find((id) => p.cheat.trial?.[wid] === NUMBERS[id]) ?? wid;
/** People, the bots of the game, which know no recoil, and those of dev/labmatch.mjs, which do. */
const kind = (p) => (p.cheat.lab ? 't' : p.bot ? 'b' : 'h');
/** Adds to the line of a list that begins with the same key. */
function count(map, key, more) {
  const k = key.join('|'), row = map.get(k);
  if (row) more.forEach((v, i) => { row[key.length + i] += v; }); else map.set(k, [...key, ...more]);
}

class Recorder {
  constructor(room, now, store) {
    Object.assign(this, { room, store, began: now, saved: now, last: now, test: false, shots: new Map(), use: new Map(), spray: new Map(), reach: new Map(), parts: new Map(), duels: [], open: new Map(), bursts: new Map(), cur: null });
    this.id = `${new Date(now).toISOString().slice(0, 19).replace(/[T:]/g, '-')}-${room.map}-${room.code}`;
  }
  /** Gun in hand, its numbers as a version, and whose it is. */
  held(p) { const wid = this.room.arms(p)[p.w], w = this.room.numbers(p, wid); return [idOf(p, wid), version(w), kind(p)]; }
  used(p, more) { count(this.use, [...this.held(p), p.agent], more); }
  aims(p) { return p.cheat.told ? p.cheat.told.a > 0.5 : !!(p.f & F.ADS); }
  sit(p) { return !this.aims(p) ? 2 : p.f & F.MOVING ? 1 : 0; }

  /** Every tick of the server. */
  tick(now) {
    const { room } = this, ms = now - this.last;
    this.last = now;
    // Somebody who cannot be hurt or never runs dry, and bots that stand still, would spoil the numbers.
    if (room.map === 'yard' || room.cheat.freeze) this.test = true;
    for (const p of room.players.values()) {
      if (p.cheat.god || p.cheat.ammo || p.cheat.cd) this.test = true;
      if (p.alive && !p.pilot) this.used(p, [ms, 0, 0, 0, 0, 0, 0]);
    }
    if (now - this.saved > SAVE) this.save(now);
  }
  save(now) {
    this.saved = now;
    if (!this.shots.size) return;
    const { room } = this, ps = [...room.players.values()];
    this.store({ id: this.id, at: this.began, ms: now - this.began, map: room.map, mode: room.mode, test: this.test, people: ps.filter((p) => !p.bot).length, bots: ps.filter((p) => p.bot).length, shots: [...this.shots.values()], use: [...this.use.values()], spray: [...this.spray.values()], reach: [...this.reach.values()], parts: [...this.parts.values()], duels: this.duels });
  }

  /** Around Room.shoot. */
  shoot(p, o, dirs, t, now, go) {
    const { room } = this, special = !!room.special(p, now) || !!room.conjured(p, now), ammo = p.ammo[p.w], loading = p.reloadUntil, dmg = p.dealt;
    if (special) { go(); return; }
    const mine = this.held(p), who = p.alive && Array.isArray(dirs) && dirs.length ? this.target(p, o, dirs, t, now) : null, gap = 60000 / room.gun(p).rpm;
    this.cur = { p, hit: 0, head: 0, far: null };
    go();
    const { cur } = this;
    this.cur = null;
    // A reload that was just over fills the gun first.
    if (p.ammo[p.w] !== (loading && !p.reloadUntil ? room.gun(p).mag : ammo) - 1) return; // refused
    const b = this.bursts.get(p), nth = b && now - b.at < gap + 200 && b.gun === mine[0] ? b.n + 1 : 0, far = cur.far ?? who;
    this.bursts.set(p, { at: now, n: nth, gun: mine[0] });
    const pose = p.f & F.AIR ? 3 : p.f & F.CROUCH ? 2 : p.f & F.MOVING ? 1 : 0;
    count(this.shots, [...mine, far === null ? -1 : bandOf(far), this.sit(p), pose, p.cheat.told ? +(p.cheat.told.h > 0.5) : -1, nthOf(nth)], [1, cur.hit, cur.head]);
    if (far !== null) {
      count(this.spray, [...mine, +(this.sit(p) < 2), Math.min(nth, SPRAY - 1)], [1, cur.hit]);
      count(this.reach, [...mine, stepOf(far)], [1, cur.hit, p.dealt - dmg]);
    }
    this.used(p, [0, 0, 0, 0, 0, 0, p.dealt - dmg]);
  }
  /** How far away the enemy is whom a shot is meant for, or null. */
  target(p, o, dirs, t, now) {
    if (!Array.isArray(o) || !dirs.every((d) => Array.isArray(d) && d.length === 3)) return null;
    const mid = [0, 1, 2].map((i) => dirs.reduce((n, d) => n + d[i], 0)), l = Math.hypot(...mid) || 1;
    let best = null, least = Infinity;
    for (const [, s] of this.room.foes(p, this.room.rewind(t, now))) {
      const c = [s.x, s.y + 1.1, s.z], v = c.map((k, i) => k - o[i]), d = Math.hypot(...v), off = Math.acos(Math.max(-1, Math.min(1, v.reduce((n, k, i) => n + k * mid[i], 0) / l / (d || 1))));
      if (off < least && off < NEAR.turn + NEAR.off / Math.max(d, 1) && (lineOfSight(o, c) || lineOfSight(o, [s.x, s.y + 1.6, s.z]))) { least = off; best = d; }
    }
    return best;
  }
  /** Around Room.damage. */
  damage(q, by, head, now, go, part) {
    const { cur } = this;
    if (!cur || cur.p !== by || by === q || !q.alive) { go(); return; }
    const key = by.id < q.id ? `${by.id}-${q.id}` : `${q.id}-${by.id}`, far = Math.hypot(q.x - by.x, q.y - by.y, q.z - by.z), was = this.open.get(key), dmg = by.dealt;
    const d = was && now - was.at < QUIET ? was : { far, first: new Map() }, before = d.first.get(by.id);
    d.at = now;
    // Whoever was hurt already says nothing about how long a gun takes.
    if (before === undefined) d.first.set(by.id, { at: now, whole: q.hp >= AGENTS[q.agent].hp });
    this.open.set(key, d);
    cur.hit = 1;
    cur.head ||= +!!head;
    cur.far ??= far;
    go();
    count(this.parts, [...this.held(by), part], [1, by.dealt - dmg]);
    // Nothing came of it: somebody who cannot be hurt at the moment.
    if (by.dealt === dmg && before === undefined) { d.first.delete(by.id); if (!d.first.size) this.open.delete(key); }
  }
  /** Before Room.kill. */
  kill(q, by, now) {
    const key = by.id < q.id ? `${by.id}-${q.id}` : `${q.id}-${by.id}`, d = this.open.get(key);
    this.used(q, [0, 0, 1, +(q.reloadUntil > now), 0, 0, 0]);
    if (by !== q && this.cur?.p === by) {
      this.used(by, [0, 1, 0, 0, 0, 0, 0]);
      if (d) this.duels.push([bandOf(d.far), ...this.held(by), this.sit(by), ...this.held(q), this.sit(q), d.first.get(by.id)?.whole ? Math.round(now - d.first.get(by.id).at) : -1, by.agent, q.agent, stepOf(d.far)]);
    }
    for (const k of [...this.open.keys()]) if (k.split('-').includes(String(q.id))) this.open.delete(k);
    this.bursts.delete(q);
  }
  /** Around Room.reload. */
  reload(p, go) {
    const was = p.reloadUntil, left = p.ammo[p.w] / this.room.gun(p).mag;
    go();
    if (p.reloadUntil && !was) this.used(p, [0, 0, 0, 0, 1, left, 0]);
  }
}

export const write = (r) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFile(`${DIR}${r.id}.json`, JSON.stringify(r), (e) => { if (e) console.error('Monitor súng không ghi được:', e.message); }); };
const watched = new WeakMap();
/** Before every tick of a room. store: takes the record of a match, as it stands by now; the one given first stays. */
export function watch(room, now, store = write) {
  let w = watched.get(room);
  if (!w) {
    watched.set(room, (w = { rec: null, store }));
    const { shoot, damage, kill, reload } = room;
    room.shoot = (p, o, dirs, t, at, all) => { const go = () => shoot.call(room, p, o, dirs, t, at, all); if (w.rec) w.rec.shoot(p, o, dirs, t, at, go); else go(); };
    room.damage = (q, by, dmg, wid, head, at, part) => { const go = () => damage.call(room, q, by, dmg, wid, head, at, part); if (w.rec && part) w.rec.damage(q, by, head, at, go, part); else go(); };
    room.kill = (q, by, wid, head, at) => { w.rec?.kill(q, by, at); kill.call(room, q, by, wid, head, at); };
    room.reload = (p, at) => { const go = () => reload.call(room, p, at); if (w.rec && p.alive) w.rec.reload(p, go); else go(); };
  }
  if (room.phase === 'play') (w.rec ??= new Recorder(room, now, w.store)).tick(now);
  else if (w.rec) { w.rec.save(now); w.rec = null; }
}
/** What a player's own machine says right before a shot: how far the eye is at the sight, and how much the gun is held down. */
export const told = (p, m) => { const k = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0); p.cheat.told = { a: k(m.a), h: k(m.h) }; };

/** All matches so far. */
export function readMatches() {
  const list = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : [], all = [];
  for (const f of list) try { all.push(JSON.parse(fs.readFileSync(DIR + f, 'utf8'))); } catch { /* being written right now */ }
  return all;
}
export const matches = (req, res) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(readMatches())); };
