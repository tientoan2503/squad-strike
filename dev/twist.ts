// Finds joints that look broken: limbs spun around their own length, bones that jump within one frame, and feet that pass through each other.
import * as THREE from 'three';
import type { Rig } from '../src/characters/rig';
import { AGENTS, F, WEAPONS } from '../src/core/defs';
import { Soldier, type Rest } from '../src/characters/soldier';
import { OwnBody } from '../src/characters/ownbody';
import { Hurdle } from './hurdle';
import { ViewModel, type Cast, type ViewState } from '../src/weapons/viewmodel';

/** bone, the bone it hangs on, what to call it, and how far it may spin around the limb before the mesh wrings, in degrees. */
const JOINTS: [string, string, string, number][] = [
  ['thigh', 'hips', 'Đùi', 65], ['shin', 'thigh', 'Cẳng chân', 25], ['foot', 'shin', 'Bàn chân', 55],
  ['upper', 'torso', 'Bắp tay', 65], ['fore', 'upper', 'Cẳng tay', 80], ['hand', 'fore', 'Cổ tay', 80]];
const TURN: [string, string, string, number][] = [['torso', 'hips', 'Eo', 70], ['head', 'torso', 'Cổ', 70]];
/** Degrees one bone may turn in a sixtieth of a second, and metres between the ankles. */
const JUMP = 45, GAP = 0.1, STEP = 1 / 60, DEG = 180 / Math.PI;
const SIDE = ['phải', 'trái'], NAMES: Record<string, string> = Object.fromEntries([...JOINTS.flatMap(([b, , n]) => [0, 1].map((i) => [b + i, `${n} ${SIDE[i]}`])), ...TURN.map(([b, , n]) => [b, n]), ['hips', 'Hông']]);

export interface Fault { joint: string; text: string; over: number }
const A = new THREE.Quaternion(), B = new THREE.Quaternion(), X = new THREE.Vector3();
/** How bone n is turned away from its rest pose. */
const off = (r: Rig, n: string, out: THREE.Quaternion) => out.copy(r.bone[n].quaternion).multiply(r.rest[n].back);

/** Joints of a rig that are past their limit now. arms: a first-person rig, which has nothing else in place. */
export function faults(r: Rig, arms = false): Fault[] {
  const out: Fault[] = [], add = (n: string, v: number, max: number) => { if (v > max) out.push({ joint: n, text: `${NAMES[n]} xoắn ${Math.round(v)}° (tối đa ${max}°)`, over: v / max }); };
  for (const [bone, on, , max] of arms ? JOINTS.slice(4) : JOINTS) for (const i of [0, 1]) {
    const parent = r.bone[on] ? on : on + i, limb = bone === 'hand' || bone === 'foot' ? parent : bone + i;
    const q = off(r, parent, A).invert().multiply(off(r, bone + i, B));
    X.set(0, 1, 0).applyQuaternion(B.copy(r.rest[limb].back).invert());
    const t = Math.abs(2 * Math.atan2(q.x * X.x + q.y * X.y + q.z * X.z, q.w)) * DEG;
    add(bone + i, t > 180 ? 360 - t : t, max);
  }
  if (!arms) for (const [bone, on, , max] of TURN) add(bone, off(r, on, A).angleTo(off(r, bone, B)) * DEG, max);
  return out;
}

/** Watches one rig from frame to frame and keeps the worst of every fault. */
class Watch {
  worst = new Map<string, Fault>();
  private last: Map<string, THREE.Quaternion> | null = null;
  constructor(private r: Rig, private arms = false) {}
  look(feet: boolean) {
    const { bone } = this.r, keep = (f: Fault) => { if (f.over > (this.worst.get(f.joint + f.text[0])?.over ?? 0)) this.worst.set(f.joint + f.text[0], f); };
    faults(this.r, this.arms).forEach(keep);
    const now = new Map(Object.keys(NAMES).filter((n) => bone[n] && (!this.arms || /^(upper|fore|hand)/.test(n))).map((n) => [n, bone[n].quaternion.clone()]));
    if (this.last) for (const [n, q] of now) {
      const v = q.angleTo(this.last.get(n)!) * DEG;
      if (v > JUMP) keep({ joint: n, text: `Giật: ${NAMES[n]} xoay ${Math.round(v)}° trong 1 khung hình`, over: v / JUMP });
    }
    this.last = now;
    if (!feet) return;
    const a = bone.foot0.position, b = bone.foot1.position, d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (d < GAP) keep({ joint: 'feet', text: `Hai bàn chân chạm nhau, cách ${Math.round(d * 100)} cm`, over: GAP / Math.max(d, 0.01) });
  }
  get list() { return [...this.worst.values()].sort((a, b) => b.over - a.over); }
}

export interface Motion { k?: number; side?: number; flags?: number; relaxed?: number; rest?: Rest; view?: Partial<ViewState>; cast?: Cast; /** Goes over something: heights to try. */ over?: number[] }
export const STILL: ViewState = { ads: 0, sprint: 0, speed: 0, ground: true, lookX: 0, lookY: 0, vy: 0, slide: 0 };

/** Plays one motion of an agent from a standstill, in both directions if it goes sideways, and returns what broke. The agent must be loaded. */
export function test(agent: string, m: Motion): Fault[] {
  const guns = AGENTS[agent].weapons, found: Fault[] = [];
  if (m.over) {
    const hurdle = new Hurdle(), head = new THREE.PerspectiveCamera(74, 1, 0.05, 60), own = new OwnBody();
    own.wear(agent);
    for (const gun of guns) for (const tall of m.over) for (const deep of [0.2, 0.6, 1.3]) for (const left of [false, true]) {
      const soldier = new Soldier(agent, 0, { weapon: gun }), eyes = new ViewModel(null);
      eyes.setAgent(agent);
      eyes.setWeapon(gun);
      hurdle.set(agent, tall, deep);
      const cast = { soldier, own, eyes, head, left };
      hurdle.show(cast, 0);
      const w = new Watch((((m.view ? eyes : soldier) as unknown) as { rig: Rig }).rig, !!m.view);
      for (let t = 0; t < hurdle.length; t += STEP) { hurdle.show(cast, t); w.look(!m.view); }
      found.push(...w.list.map((f) => ({ ...f, text: `${f.text}, vật cao ${tall} m dày ${deep} m${left ? ', vai trái' : ''}, ${WEAPONS[gun].name}` })));
      hurdle.leave(cast);
      soldier.dispose();
    }
    own.soldier?.dispose();
    return worst(found);
  }
  for (const gun of guns) {
    if (m.view) {
      const v = new ViewModel(null);
      v.setAgent(agent);
      v.setWeapon(gun);
      for (let i = 0; i < 60; i++) v.update(STEP, STILL);
      const w = new Watch((v as unknown as { rig: Rig }).rig, true);
      // Into the hold, then a reload, a throw and, for bolt guns, the bolt.
      for (let i = 0; i < 370; i++) {
        const t = Math.min(1, i / 12), s = { ...STILL, ...m.view, ads: (m.view.ads ?? 0) * t, sprint: (m.view.sprint ?? 0) * t };
        if (i === 0 && !m.cast) v.reload(WEAPONS[gun].reload * 1000);
        if (i === 250) v.gesture(m.cast);
        if (i === 300 && gun === 'sniper') v.bolt(1050);
        v.update(STEP, s);
        w.look(false);
      }
      found.push(...w.list.map((f) => ({ ...f, text: `${f.text}, cầm ${WEAPONS[gun].name}` })));
      v.setAgent(agent);
      continue;
    }
    for (const dir of m.side ? [1, -1] : [1]) for (const pitch of [0, 0.7, -0.7]) {
      const s = new Soldier(agent, 0, { weapon: gun }), rig = (s as unknown as { rig: Rig }).rig, speed = AGENTS[agent].speed, w = new Watch(rig);
      for (let i = 0; i < 40; i++) s.update(STEP, { vx: 0, vz: 0, pitch, flags: 0 });
      s.rest = m.rest ?? '';
      for (let i = 0; i < 110; i++) {
        s.relaxed += ((m.relaxed ?? 0) - s.relaxed) * 0.15;
        s.update(STEP, { vx: (m.side ?? 0) * speed * dir, vz: (m.k ?? 0) * speed, pitch, flags: m.flags ?? 0 });
        w.look(!((m.flags ?? 0) & (F.AIR | F.SLIDE)));
      }
      // And back out of a resting pose, into the plain one.
      if (m.rest) { s.rest = ''; for (let i = 0; i < 60; i++) { s.update(STEP, { vx: 0, vz: 0, pitch, flags: 0 }); w.look(true); } }
      found.push(...w.list);
      // Nobody sprints while reloading.
      if (!m.relaxed && !((m.flags ?? 0) & F.SPRINT)) {
        const r = new Watch(rig);
        s.startReload(WEAPONS[gun].reload * 1000);
        for (let i = 0; i < WEAPONS[gun].reload / STEP + 3; i++) { s.update(STEP, { vx: (m.side ?? 0) * speed * dir, vz: (m.k ?? 0) * speed, pitch, flags: m.flags ?? 0 }); r.look(false); }
        found.push(...r.list.map((f) => ({ ...f, text: `${f.text}, lúc nạp ${WEAPONS[gun].name}` })));
      }
      s.dispose();
    }
  }
  return worst(found);
}
/** The worst of every kind. */
function worst(found: Fault[]) {
  const best = new Map<string, Fault>();
  for (const f of found) { const id = f.joint + f.text.startsWith('Giật'); if (f.over > (best.get(id)?.over ?? 0)) best.set(id, f); }
  return [...best.values()].sort((a, b) => b.over - a.over);
}
