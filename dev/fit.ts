// Measures the hit zones from the moving figures and stores them in shared/hitbox.json and shared/hitvault.json: for every way to stand or move, for going over things and for finishing somebody off.
import * as THREE from 'three';
import { AGENTS as PLAIN } from '../shared/config.js';
import { FIRST, KILL } from '../shared/execute.js';
import { BOXES, HITS, JOINTS, LIMBS, MOTIONS, NUMBERS, VAULTS, WAYS, useHits, useVaults } from '../shared/hit.js';
import { loadAgents } from '../src/characters/kit';
import { Soldier, posesOf } from '../src/characters/soldier';
import { AGENTS, F } from '../src/core/defs';
import { Duel } from './duel';
import { held } from './hitrange.js';
import { Hurdle, RUN } from './hurdle';
import { NEWCOMERS } from './newcomers.js';
import { poseSum } from './posesum.js';
import { played } from './siuu';

type Numbers = Record<string, number>;
type Sets = Record<string, Numbers>;
interface Book { all: Record<string, unknown>; own: Record<string, unknown> }
/** The poses for going over things; their zones are in a file of their own. */
const OVER = ['vaultLow', 'vaultHigh'];
/** Every pose that decides where a bullet hits. */
export const SHOT = [...MOTIONS, ...OVER];
/** How each motion goes: to the left, to the front, both as a share of the agent's own speed, and flags. Sideways is both ways. */
const GOING: Record<string, [number, number, number][]> = {
  idle: [[0, 0, 0]], ads: [[0, 0, F.ADS]], crouch: [[0, 0, F.CROUCH]], crouchAds: [[0, 0, F.CROUCH | F.ADS]], run: [[0, 1, 0]], back: [[0, -1, 0]], side: [[1, 0, 0], [-1, 0, 0]], sprint: [[0, 1.38, F.SPRINT]],
  aimWalk: [[0, 0.6, F.ADS]], sneak: [[0, 0.55, F.CROUCH]], sneakAds: [[0, 0.55, F.CROUCH | F.ADS]], air: [[0, 0.9, F.AIR]], slide: [[0, 1.6, F.SLIDE]],
};
/** Moments on the way over something and of finishing somebody off, both ends included. */
const MOMENTS = 15, KILLING = 13, CHEERING = 42;
/** Moments of two steps. */
const TREADS = 8;
/** What else the steps of a motion are measured for, besides straight ahead: see STEPS in shared/hit.js. */
const ASIDE = ['aimWalk', 'sneak', 'sneakAds'];
/** Share of the skin of a rod that lies inside it, and the thickest a rod may be: wide trousers and sleeves are no flesh. */
const SKIN = 0.7, THICK: Record<string, number> = { upper: 0.085, fore: 0.07, thigh: 0.115, shin: 0.085, foot: 0.065 };
/** Height of the things whose poses are all low and all high, and how thick both are. */
const THINGS = { low: 0.5, high: 1.1 }, DEEP = 0.6;
/** Share of a part left out at either end, so that a finger, a strap or the farthest swing of a foot does not make the whole zone larger. */
const TRIM = 0.012;
/** More from the top of the chest: its box stands upright around somebody leaning over, and its corner would take the shots at the head. */
const CHEST = 0.08;
/** Metres by which parts that are joined reach into each other, so that no bullet gets through between them. */
const JOINT = 0.03;
/** How far the trunk goes on below the joints of the hips, in metres. */
const CROTCH = 0.16;
/** No trunk is wider or deeper than this, in metres. What sticks out farther is a cloak or something on the back, and stops no bullet. */
const TRUNK: Record<string, (number | undefined)[]> = { chest: [0.46], belly: [0.4, undefined, 0.38] };
const PARTS: [RegExp, string][] = [[/^neck/, 'neck'], [/^(torso|shoulder)/, 'chest'], [/^(spine|hips)/, 'belly'], [/^(groin|thigh)/, 'thigh'], [/^(knee|shin)/, 'shin'], [/^foot/, 'foot'], [/^upper/, 'upper'], [/^(elbow|fore)/, 'fore'], [/^(wrist|hand)/, 'hand']];

/** Every vertex of a part of the body, in the frame of the player: x to the right, -z to the front. */
function points(s: Soldier) {
  const near = (s as unknown as { near: THREE.SkinnedMesh }).near, { skinIndex: at, skinWeight: by, position } = near.geometry.attributes, out: Record<string, number[][]> = {}, v = new THREE.Vector3();
  s.root.updateMatrixWorld(true);
  const back = s.root.matrixWorld.clone().invert();
  for (let i = 0; i < position.count; i += 5) {
    let most = 0;
    for (let j = 1; j < 4; j++) if (by.getComponent(i, j) > by.getComponent(i, most)) most = j;
    const { name } = near.skeleton.bones[at.getComponent(i, most)], part = PARTS.find(([is]) => is.test(name))?.[1];
    if (!part) continue; // The head is a ball of its own; coat tails stop no bullet.
    near.getVertexPosition(i, v).applyMatrix4(near.matrixWorld).applyMatrix4(back);
    (out[/[01]$/.test(name) && part !== 'chest' ? part + name.at(-1) : part] ??= []).push(v.toArray());
  }
  const bones = near.skeleton.bones, joint = (name: string) => v.setFromMatrixPosition(bones.find((b) => b.name === name)!.matrixWorld).applyMatrix4(back).toArray();
  const middle = (l: number[][]) => [0, 1, 2].map((i) => l.reduce((n, p) => n + p[i], 0) / l.length);
  /** Beyond the last joint it goes on through the middle of what hangs there. */
  const tip = (from: number[], l: number[][], k: number) => { const m = middle(l); return from.map((c, i) => c + (m[i] - c) * k); };
  /** The toes are what is farthest from the ankle; the round end of the rod goes on a little by itself. */
  const toes = (from: number[], l: number[][]) => { const far = (p: number[]) => Math.hypot(...p.map((c, i) => c - from[i])), m = middle([...l].sort((a, b) => far(b) - far(a)).slice(0, Math.ceil(l.length * 0.15))); return from.map((c, i) => c + (m[i] - c) * 0.8); };
  /** The joints of both sides, as in JOINTS. */
  const joints = ['0', '1'].map((i) => { const ankle = joint(`foot${i}`), wrist = joint(`hand${i}`); return [joint(`thigh${i}`), joint(`shin${i}`), ankle, toes(ankle, out[`foot${i}`]), joint(`upper${i}`), joint(`fore${i}`), tip(wrist, out[`hand${i}`], 1.3)]; });
  return { out, back, joints, head: bones.find((b) => b.name === 'head')! };
}

/** motions: which of SHOT to measure. */
function measure(id: string, motions: string[], duel: Duel) {
  const s = new Soldier(id, 0), own = (HITS.own as Record<string, Sets>)[id] ?? {}, { speed } = AGENTS[id];
  s.setWeapon(AGENTS[id].weapons[0], true);
  const go = ([x, z, flags]: [number, number, number], n: number) => { for (let i = 0; i < n; i++) s.update(1 / 60, { vx: x * speed, vz: z * speed, pitch: 0, flags }); };
  // The ball was set by hand, standing or else crouching; it keeps its place on the head in every other motion.
  const known = own.idle || !own.crouch ? 'idle' : 'crouch', by = own[known] ?? (HITS.all as Sets)[known];
  go(GOING[known][0], 90);
  const ball = new THREE.Vector3(by.headSide, by.headUp, -by.headOut).applyMatrix4(s.root.matrixWorld).applyMatrix4(points(s).head.matrixWorld.clone().invert());
  go(GOING.idle[0], 90);
  const { out: still } = points(s), middle = (l: number[][]) => l.reduce((n, p) => n + p[0], 0) / l.length, left = middle(still.shin0) < middle(still.shin1) ? '0' : '1', right = left === '0' ? '1' : '0';
  /** All joints in the order of JOINTS, x to the right, up, to the front. */
  const chain = ({ joints }: ReturnType<typeof points>) => [left, right].flatMap((i) => joints[+i].map(([x, y, z]) => [x, y, -z]));
  /** Which joints a rod goes between. */
  const ends = (b: string) => [false, true].map((far) => JOINTS.findIndex((l) => l.some(([n, f]) => n === b && f === far)));
  // As thick as it is on somebody standing still: joints bend, limbs do not grow.
  const rest = points(s), thick = Object.fromEntries(LIMBS.map((b) => {
    const kind = b.slice(0, -1), i = b.endsWith('L') ? left : right, [p, q] = ends(b).map((n) => new THREE.Vector3(chain(rest)[n][0], chain(rest)[n][1], -chain(rest)[n][2])), line = new THREE.Line3(p, q), at = new THREE.Vector3(), v = new THREE.Vector3();
    const far = rest.out[kind + i].map((c) => line.closestPointToPoint(v.fromArray(c), true, at).distanceTo(v)).sort((a, c) => a - c);
    return [b, Math.min(THICK[kind], far[Math.floor(far.length * SKIN)])];
  }));
  /** One set of numbers around all the moments given. */
  const around = (seen: ReturnType<typeof points>[]) => {
    const c = new THREE.Vector3(), set: Numbers = {}, sides: Record<string, Record<'x' | 'y' | 'z', { lo: number; hi: number }>> = {};
    for (const { back, head } of seen) c.add(ball.clone().applyMatrix4(head.matrixWorld).applyMatrix4(back).divideScalar(seen.length));
    Object.assign(set, { headSide: c.x, headUp: c.y, headOut: -c.z, headR: by.headR });
    for (const b of BOXES) {
      const all = seen.flatMap(({ out }) => out[b]);
      const [x, y, z] = [0, 1, 2].map((i) => { const l = all.map((p) => p[i]).sort((p, q) => p - q), lo = l[Math.floor(l.length * TRIM)], hi = l[Math.ceil(l.length * (1 - (b === 'chest' && i === 1 ? CHEST : TRIM))) - 1]; const most = TRUNK[b]?.[i], mid = l[l.length >> 1]; return most ? { lo: Math.max(lo, mid - most / 2), hi: Math.min(hi, mid + most / 2) } : { lo, hi }; });
      sides[b] = { x, y, z };
    }
    const { neck, chest, belly } = sides;
    // High shoulders or a hood must not cover the face of somebody more or less upright, and leave a hand's breadth of neck.
    const chin = c.y - by.headR * 0.8;
    if (chin > (chest.y.lo + chest.y.hi) / 2 + 0.08) {
      const top = Math.min(Math.max(neck.y.hi, c.y - by.headR + JOINT / 2), chin);
      chest.y.hi = Math.min(chest.y.hi, top - 0.04);
      neck.y = { lo: chest.y.hi - JOINT / 2, hi: top };
    }
    belly.y.hi = Math.max(belly.y.hi, Math.min(chest.y.lo + JOINT, belly.y.hi + 0.2));
    // Down to between the legs, where neither thigh is, and no farther: skirts and coats hang from the hips.
    const hip = seen.reduce((n, { joints }) => n + (joints[0][0][1] + joints[1][0][1]) / 2, 0) / seen.length;
    belly.y.lo = Math.max(0, Math.min(hip - CROTCH, belly.y.hi - 0.1));
    // Rods from the middle place of every joint; the steps are kept apart.
    const chains = seen.map(chain), mean = JOINTS.map((_, n) => [0, 1, 2].map((i) => chains.reduce((t, l) => t + l[n][i], 0) / chains.length));
    for (const b of LIMBS) { const [p, q] = ends(b).map((n) => mean[n]); Object.assign(set, { [b + 'Side']: p[0], [b + 'Up']: p[1], [b + 'Out']: p[2], [b + 'Side2']: q[0], [b + 'Up2']: q[1], [b + 'Out2']: q[2], [b + 'R']: thick[b] }); }
    for (const b of BOXES) {
      const [x, y, z] = [sides[b].x, sides[b].y, sides[b].z].map(({ lo, hi }) => ({ mid: (lo + hi) / 2, size: hi - lo }));
      Object.assign(set, { [b + 'Side']: x.mid, [b + 'Up']: y.mid, [b + 'Out']: -z.mid, [b + 'Wide']: x.size, [b + 'Tall']: y.size, [b + 'Deep']: z.size });
    }
    return Object.fromEntries(NUMBERS.map((k) => [k, held(k, set[k])]));
  };
  /** Bones move on, so what depends on them has to be taken down at once. */
  const now = () => { const p = points(s); return { ...p, head: { matrixWorld: p.head.matrixWorld.clone() } as THREE.Bone }; };
  const zones: Sets = {}, paths: Record<string, number[][]> = {}, row = (set: Numbers) => NUMBERS.map((k) => Math.round(set[k] * 100) / 100);
  /** Two steps of somebody who has been going that way for a while. */
  const round = (way: [number, number, number]) => { go(way, 90); return Array.from({ length: TREADS }, (_, n) => { s.update(1 / 60, { vx: way[0] * speed, vz: way[1] * speed, pitch: 0, flags: way[2], steps: (n / TREADS) * Math.PI * 2 }); return now(); }); };
  const steps: Record<string, number[][]> = {}, tread = (key: string, seen: ReturnType<typeof points>[], set: Numbers) => {
    steps[key] = seen.map((p) => chain(p).flatMap((at, n) => { const [[b, far]] = JOINTS[n] as [string, boolean][]; return at.map((v, i) => Math.round((v - set[b + ['Side', 'Up', 'Out'][i] + (far ? '2' : '')]) * 100)); }));
  };
  for (const m of motions) if (GOING[m]) {
    const [[, z, flags]] = GOING[m], moving = GOING[m].some(([x, y]) => x || y) && m !== 'air' && m !== 'slide';
    if (!moving) { go(GOING[m][0], 90); zones[m] = around([now()]); continue; }
    const ways = GOING[m].map(round);
    zones[m] = around(ways.flat());
    tread(m, ways[0], zones[m]);
    if (ways[1]) tread(m + 'R', ways[1], zones[m]);
    if (ASIDE.includes(m)) { tread(m + 'L', round([z, 0, flags]), zones[m]); tread(m + 'R', round([-z, 0, flags]), zones[m]); }
  }
  // Running across, from the middle of the two motions it lies between.
  if (['run', 'back', 'side'].some((m) => motions.includes(m))) for (const [list, x] of [[WAYS[0], 1], [WAYS[1], -1]] as const) for (const i of [1, 3]) {
    const [a, b] = [i === 1 ? 'run' : 'back', 'side'].map((m) => zones[m] ?? own[m] ?? (HITS.all as Sets)[m]);
    tread(list[i], round([x * Math.SQRT1_2, i === 1 ? Math.SQRT1_2 : -Math.SQRT1_2, 0]), Object.fromEntries(NUMBERS.map((k) => [k, (a[k] + b[k]) / 2])));
  }
  for (const m of OVER) if (motions.includes(m)) {
    const h = new Hurdle(), high = m === 'vaultHigh';
    h.set(id, THINGS[high ? 'high' : 'low'], DEEP);
    paths[high ? 'high' : 'low'] = Array.from({ length: MOMENTS }, (_, n) => { h.show({ soldier: s, left: false }, RUN + (h.way!.time * n) / (MOMENTS - 1)); return row(around([now()])); });
    h.leave({ soldier: s });
  }
  if (motions.length === SHOT.length || !(VAULTS as Record<string, unknown>)[id]) {
    duel.ready(s);
    paths.kill = Array.from({ length: KILLING }, (_, n) => { duel.show(s, Math.min(KILL - 0.001, (KILL * n) / (KILLING - 1)), 0, FIRST); return row(around([now()])); });
    s.act = null;
  }
  if ((NEWCOMERS as Record<string, { own?: string[] }>)[id]?.own?.includes('siuuu')) { go(GOING.idle[0], 90); paths.siuuu = []; played(s, CHEERING, () => paths.siuuu.push(row(around([now()])))); }
  const { vaultLow, vaultHigh } = posesOf(id);
  s.dispose();
  return { zones, steps, paths: { ...paths, pace: [vaultLow.overTime, vaultHigh.overTime] } };
}

const post = async (body: unknown, to = 'fit') => {
  const r = await fetch(`/dev/save-${to}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await r.text());
};
type Paths = Record<string, { from: Record<string, string>; steps: Record<string, number[][]>; gait?: number[] }>;
/**
 * Brings the hit zones of some motions of some agents in line with the poses in `book`, which are also the ones the figures use right now, and stores them.
 * keep: the zones stay as they are and it is only noted that they are meant to.
 */
export async function fit(book: Book, agents = Object.keys(PLAIN), motions = SHOT, keep = false) {
  const hits = structuredClone(HITS) as unknown as { all: Sets; own: Record<string, Sets> }, paths = structuredClone(VAULTS) as unknown as Paths;
  if (!keep) {
    const duel = new Duel(new THREE.Group());
    await Promise.all([loadAgents(agents), duel.wear('bong')]);
    for (const id of agents) {
      const { zones, steps, paths: next } = measure(id, motions, duel);
      Object.assign((hits.own[id] ??= {}), zones);
      paths[id] = Object.assign(paths[id] ?? { from: {}, steps: {} }, next);
      Object.assign((paths[id].steps ??= {}), steps);
      // Lets the page breathe.
      await new Promise((done) => { setTimeout(done); });
    }
    duel.victim?.dispose();
    // What everybody shares is the middle of them all.
    const ids = Object.keys(hits.own).filter((a) => Object.keys(PLAIN).includes(a));
    if (agents.length === Object.keys(PLAIN).length) for (const m of motions) if (GOING[m]) hits.all[m] = Object.fromEntries(NUMBERS.map((k) => [k, held(k, ids.reduce((n, a) => n + (hits.own[a][m] ?? hits.all[m])[k], 0) / ids.length)]));
  }
  for (const id of agents) for (const m of motions) if (paths[id]) paths[id].from[m] = poseSum(book as Parameters<typeof poseSum>[0], id, m);
  // The server steps at the pace of the figures.
  const poses = book as { all: Record<string, { gait: number }>; own: Record<string, Record<string, { gait: number }>> };
  for (const id in paths) paths[id].gait = ['run', 'back', 'side', 'sprint'].map((m) => (poses.own[id]?.[m] ?? poses.all[m]).gait);
  await post({ hits, paths });
  useHits(hits);
  useVaults(paths);
}
/** Measures those on trial for everything and stores that in dev/hit-trials.json. */
export async function fitTrials(book: Book) {
  const duel = new Duel(new THREE.Group()), ids = Object.keys(NEWCOMERS), hits: Record<string, Sets> = {}, paths: Record<string, unknown> = {}, { all } = book as { all: Record<string, { gait: number }> };
  await Promise.all([loadAgents(ids), duel.wear('bong')]);
  for (const id of ids) {
    const { zones, steps, paths: own } = measure(id, SHOT, duel);
    hits[id] = zones;
    paths[id] = { from: Object.fromEntries(SHOT.map((m) => [m, poseSum(book as Parameters<typeof poseSum>[0], id, m)])), ...own, steps, gait: ['run', 'back', 'side', 'sprint'].map((m) => all[m].gait) };
  }
  duel.victim?.dispose();
  await post({ hits, paths }, 'trials');
}
