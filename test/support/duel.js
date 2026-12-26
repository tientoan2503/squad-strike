import assert from 'node:assert/strict';
import { Room } from '../../server/room.js';
import { dir } from '../../server/bots.js';
import { AGENTS, PLAYER, ULT, WEAPONS } from '../../shared/config.js';
import { MAPS } from '../../shared/maps.js';

/** A flat yard with one thin wall far from the action, so results do not depend on level design. */
const half = { x: 60, z: 40 }, wall = { min: [30, 0, -6], max: [30.4, 6, 6], k: 'conc' };
const red = [{ x: -50, y: 0, z: 0, yaw: 0 }], blue = [{ x: 50, y: 0, z: 0, yaw: 0 }];
MAPS.flat = { id: 'flat', half, boxes: [wall], spawns: { red, blue, none: [...red, ...blue] } };

/** Silent clients on the flat map, driven by a fake clock. The first two face each other. */
export function duel(t, a, b = 'loi', gap = 6, extra = []) {
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const room = new Room('TEST', 'tdm', 1, 'flat'), log = [];
  room.enter();
  const ws = (who) => ({ readyState: 1, send: (s) => log.push({ to: who, ...JSON.parse(s) }) });
  const p = room.add({ ws: ws('a'), name: 'A', agent: a }), q = room.add({ ws: ws('b'), name: 'B', agent: b });
  const more = extra.map((agent, i) => room.add({ ws: ws(`c${i}`), name: `C${i}`, agent }));
  room.start();
  const place = (x, o, z = 0) => Object.assign(x, { x: o, y: 0, z, protectUntil: 0, hist: [] });
  place(p, -10); place(q, -10 + gap);
  more.forEach((m, i) => place(m, -30 - i, 20));
  p.yaw = -Math.PI / 2; q.yaw = Math.PI / 2;
  const run = (ms) => { for (const end = now + ms; now < end;) { now += 50; room.tick(now); } };
  const eye = (x) => [x.x, x.y + PLAYER.eye, x.z];
  const slot = (x, id) => AGENTS[x.agent].skills.findIndex((s) => s.id === id);
  const use = (x, id, pitch = 0, k = 1) => { const i = slot(x, id); assert.ok(i >= 0, id); if (AGENTS[x.agent].skills[i].ult) x.ult = ULT.full; room.skill(x, i, eye(x), dir(x.yaw, pitch), now, k); };
  const fire = (x, pitch = -0.08) => { const w = WEAPONS[AGENTS[x.agent].weapons[x.w]]; room.shoot(x, eye(x), Array.from({ length: w.pellets }, () => dir(x.yaw, pitch)), now, now); now += 60000 / w.rpm; };
  const got = (type, to) => log.filter((m) => m.t === type && (!to || m.to === to));
  return { room, p, q, more, run, use, fire, got, place, now: () => now };
}
/** Pitch at which someone standing looks at the ground this many metres ahead. */
export const down = (metres) => -Math.atan2(PLAYER.eye, metres);
export const full = (p) => AGENTS[p.agent].hp;
