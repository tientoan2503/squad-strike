import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../shared/maps.js';
import { overlaps, raySolid, useMap } from '../shared/map.js';
import { placeAt } from '../shared/maps/carve.js';
import { inArea } from '../shared/maps/terrain.js';
import { coverage, findPath } from '../server/bots.js';

for (const map of Object.values(MAPS)) test(`${map.id}: nobody spawns inside something or in mid-air`, () => {
  useMap(map.id);
  for (const s of Object.values(map.spawns).flat()) {
    assert.equal(overlaps(s.x, s.y + 0.01, s.z, 1.75), null, `blocked at ${s.x}, ${s.z}`);
    assert.ok(s.y < 0.01 || overlaps(s.x, s.y - 0.1, s.z, 0.05), `floating at ${s.x}, ${s.z}`);
  }
});

/** Metres of walking between two points for a bot. */
function walk(a, b) {
  let from = [a.x, a.z], sum = 0;
  for (const p of findPath(a, b)) { sum += Math.hypot(p[0] - from[0], p[1] - from[1]); from = p; }
  return sum;
}

for (const map of Object.values(MAPS)) {
  test(`${map.id}: bots reach every named place, on every storey`, () => {
    useMap(map.id);
    const spots = coverage();
    for (const p of map.places.filter((q) => !q.hop)) for (const r of p.r) {
      assert.ok(spots.some((s) => (!p.o || inArea(p, s.x, s.z)) && s.x >= r[0] && s.x <= r[2] && s.z >= r[1] && s.z <= r[3] && s.y > p.y - 0.1), `${p.n} ${r}`);
    }
  });
  if (map.test) continue;
  if (map.even) test(`${map.id}: either team is as far from its den as the other from theirs`, () => {
    useMap(map.id);
    const least = (team, { r, y }) => Math.min(...map.spawns[team].map((s) => walk(s, { x: (r[0] + r[2]) / 2, y, z: (r[1] + r[3]) / 2 }))), [a, b] = map.sites;
    const near = [least('red', a), least('blue', b)], far = [least('red', b), least('blue', a)];
    assert.ok(Math.abs(near[0] - near[1]) < 4 && Math.abs(far[0] - far[1]) < 4, `${near} and ${far}`);
    assert.ok(near[0] > 40 && far[0] < 150, `${near[0]} to ${far[0]} m`);
  });
  else test(`${map.id}: red needs 70 to 140 m to a site, blue is there first`, () => {
    useMap(map.id);
    for (const { n, r, y } of map.sites) {
      const site = { x: (r[0] + r[2]) / 2, y, z: (r[1] + r[3]) / 2 };
      const red = Math.min(...map.spawns.red.map((s) => walk(s, site))), blue = Math.min(...map.spawns.blue.map((s) => walk(s, site)));
      assert.ok(red > 70 && red < 140, `red walks ${red.toFixed()} m to ${n}`);
      assert.ok(blue > 15 && blue < red * 0.65, `blue walks ${blue.toFixed()} m to ${n}`);
    }
  });
}

/** Whether a straight line between two points misses every box. */
function sees(map, a, b) {
  const from = [a.x, a.y + 1.6, a.z], step = [b.x - a.x, b.y - a.y, b.z - a.z], far = Math.hypot(...step), d = step.map((v) => v / far);
  return !map.boxes.some((q) => raySolid(from, d, q) < far);
}

for (const map of Object.values(MAPS).filter((m) => !m.test)) test(`${map.id}: the two bases do not see each other`, () => {
  for (const r of map.spawns.red) for (const b of map.spawns.blue) assert.ok(!sees(map, r, b), `${r.x}, ${r.z} sees ${b.x}, ${b.z}`);
});

for (const map of Object.values(MAPS)) test(`${map.id}: everyone starts with an open view ahead`, () => {
  for (const s of Object.values(map.spawns).flat()) {
    const ahead = { x: s.x - Math.sin(s.yaw) * 5, y: s.y, z: s.z - Math.cos(s.yaw) * 5 };
    assert.ok(sees(map, s, ahead), `faces something at ${s.x}, ${s.z}`);
  }
});
