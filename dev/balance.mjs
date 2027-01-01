// One score for every gun, out of everything that is known about it, so that new numbers can be compared before anybody plays with them: node dev/balance.mjs
// The score is the share of duels it wins against the main guns of the game, 50 being the middle: the same thing that can be counted in a real match.
// Try numbers without touching the game: node dev/balance.mjs smg.dmg=22 br.free.up=0.6
// A gun that does not exist yet starts as a copy of another: node dev/balance.mjs neu=ar neu.dmg=30
// What each number of one gun is worth: node dev/balance.mjs yeuto=ar
import { WEAPONS, handlingOf } from '../shared/config.js';
import { FIGHTS, POSES, times } from './hand.js';
import { NUMBERS } from './trialguns.js';

/** Share of the duels a wins, both lists sorted. */
function beats(a, b) {
  let won = 0, lo = 0, hi = 0;
  for (const t of a) { while (lo < b.length && b[lo] < t) lo++; while (hi < b.length && b[hi] <= t) hi++; won += b.length - hi + (hi - lo) / 2; }
  return won / a.length / b.length;
}
const SPOTS = FIGHTS.flatMap(({ d, share, poses }, at) => Object.entries(poses).map(([p, k]) => ({ at, d, share, k, pose: POSES[p] })));
const whole = (w) => ({ ...handlingOf(w), ...w }), run = (w) => SPOTS.map((s) => times(w, s.d, s.pose));
/** Percent of the duels won at each distance, and all in all. */
function score(mine, field) {
  const far = FIGHTS.map(() => 0);
  SPOTS.forEach((s, i) => { far[s.at] += s.k * 100 * field.reduce((n, f) => n + beats(mine[i], f[i]), 0) / field.length; });
  return { far, all: far.reduce((n, v, i) => n + v * FIGHTS[i].share, 0) };
}

const guns = Object.fromEntries(Object.entries({ ...WEAPONS, ...NUMBERS }).filter(([, w]) => w.reload).map(([id, w]) => [id, whole(w)]));
// Numbers that are tried out change a gun, not the field it is measured against.
const field = Object.values(WEAPONS).filter((w) => w.reload && !w.sidearm).map((w) => run(whole(w)));
let ask = '';
for (const arg of process.argv.slice(2)) {
  const [, copy, from] = arg.match(/^(\w+)=([a-z]\w*)$/) ?? [];
  if (copy === 'yeuto' && guns[from]) { ask = from; continue; }
  if (guns[from] && !guns[copy]) { guns[copy] = { ...structuredClone(guns[from]), name: copy }; continue; }
  const [, id, path, value] = arg.match(/^(\w+)\.([\w.]+)=([\d.]+)$/) ?? [], keys = path?.split('.') ?? [], key = keys.pop();
  if (guns[id]) guns[id] = structuredClone(guns[id]);
  const at = keys.reduce((o, k) => o?.[k], guns[id]);
  if (typeof at?.[key] !== 'number') throw new Error(`Không hiểu "${arg}". Viết như: smg.dmg=22`);
  at[key] = +value;
}
const col = (v) => v.toFixed(0).padStart(6);
if (ask) {
  const w = guns[ask], base = score(run(w), field).all, rows = [];
  const walk = (o, path) => { for (const [k, v] of Object.entries(o)) { if (typeof v === 'object') walk(v, [...path, k]); else if (typeof v === 'number') rows.push([...path, k]); } };
  walk(w, []);
  const change = (path, by) => { const n = structuredClone(w), at = path.slice(0, -1).reduce((o, k) => o[k], n), key = path.at(-1); at[key] *= by; if (['mag', 'pellets'].includes(key)) at[key] = Math.max(1, Math.round(at[key])); return score(run(n), field).all - base; };
  const list = rows.map((p) => [p.join('.'), change(p, 0.8), change(p, 1.2)]);
  for (const k of ['quiet', 'auto']) list.push([k + (w[k] ? ' (bỏ)' : ' (thêm)'), score(run({ ...w, [k]: !w[k] }), field).all - base]);
  list.sort((a, b) => Math.max(...b.slice(1).map(Math.abs)) - Math.max(...a.slice(1).map(Math.abs)));
  console.log(`${w.name}: ${base.toFixed(1)} điểm. Mỗi số đổi 20% thì điểm đổi bao nhiêu:\n${'yếu tố'.padEnd(18)}   giảm    tăng`);
  for (const [name, ...v] of list) console.log(name.padEnd(18), ...v.map((n) => ((n > 0 ? '+' : '') + n.toFixed(1)).padStart(7)));
} else {
  console.log('súng'.padEnd(20), ...FIGHTS.map((f) => `${f.d}m`.padStart(6)), '   ĐIỂM');
  const list = Object.values(guns).map((w) => ({ w, s: score(run(w), field) })).sort((a, b) => !!a.w.sidearm - !!b.w.sidearm || b.s.all - a.s.all);
  for (const { w, s } of list) console.log(w.name.padEnd(20), ...s.far.map(col), s.all.toFixed(1).padStart(7), w.sidearm ? ' súng phụ' : '');
}
