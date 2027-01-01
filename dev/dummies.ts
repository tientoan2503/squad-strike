// Three figures to try the robot on: they walk to and fro, take damage, are pushed, slowed and burnt, fall and get up again. Only for /?try=robot.
import * as THREE from 'three';
import { rayPlayer } from '../shared/hit.js';
import { lineOfSight, moveBody, rayShot } from '../shared/map.js';
import type { Probe } from '../src/characters/light';
import { Soldier } from '../src/characters/soldier';
import { AGENTS, F } from '../src/core/defs';
import type { World } from '../src/world/world';
import { blastAt } from './robotkit.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TALL = 1.75, WIDE = 0.42, PACE = 2.1, CHEST = 1.15;
export interface Dummy { s: Soldier; agent: string; f: number; /** Which way it looks while it stands still. */ yaw: number; /** Full health: that of the agent it looks like. */ full: number; home: THREE.Vector3; way: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; shove: THREE.Vector3; hp: number; slow: number; burn: number; down: number; turn: number; next: number; probe: Probe; sum: number; fresh: number; bar: Label; pop: Label }

/** A small picture that always faces the camera. */
class Label {
  readonly s: THREE.Sprite;
  private g: CanvasRenderingContext2D; private t: THREE.CanvasTexture; private was = '';
  constructor(private w: number, private h: number, wide: number) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    this.g = c.getContext('2d')!;
    this.t = new THREE.CanvasTexture(c);
    this.t.colorSpace = THREE.SRGBColorSpace;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, depthWrite: false, toneMapped: false }));
    this.s.scale.set(wide, wide * h / w, 1);
    this.s.renderOrder = 70;
  }
  draw(key: string, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (key === this.was) return;
    this.was = key;
    this.g.clearRect(0, 0, this.w, this.h);
    paint(this.g, this.w, this.h);
    this.t.needsUpdate = true;
  }
}

export class Dummies {
  readonly list: Dummy[] = [];
  /** They shoot back while this is on. */
  angry = false;
  /** They neither walk nor shoot. */
  frozen = false;
  constructor(private world: World, spots: { agent: string; at: [number, number, number]; way: [number, number] }[]) {
    for (const o of spots) this.add(o);
  }
  add({ agent, at, way }: { agent: string; at: [number, number, number]; way: [number, number] }) {
    const s = new Soldier(agent, 0), bar = new Label(200, 24, 1), pop = new Label(200, 90, 1), home = v(...at);
    this.world.scene.add(s.root, bar.s, pop.s);
    this.list.push({ s, agent, f: 0, yaw: Math.atan2(-way[0], -way[1]), full: AGENTS[agent].hp, home, way: v(way[0], 0, way[1]).normalize(), p: home.clone(), v: v(), shove: v(), hp: AGENTS[agent].hp, slow: 0, burn: 0, down: 0, turn: 1, next: Math.random(), probe: { up: new THREE.Color(), side: new THREE.Color(), down: new THREE.Color(), sun: 1 } as unknown as Probe, sum: 0, fresh: 9, bar, pop });
  }
  /** Takes the last one away. */
  drop() {
    const d = this.list.pop();
    if (!d) return;
    for (const l of [d.bar.s, d.pop.s]) { l.removeFromParent(); l.material.map?.dispose(); l.material.dispose(); }
    d.s.root.removeFromParent();
    d.s.dispose();
  }
  /** Puts them down in a row round somebody who looks along yaw, `far` metres ahead: facing them, or with their backs turned. */
  fetch(at: THREE.Vector3, yaw: number, far: number, backs: boolean) {
    this.list.forEach((d, i) => {
      const a = yaw + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (backs ? 0.5 : 0.22), way = v(-Math.sin(a), 0, -Math.cos(a)), free = Math.min(far, rayShot([at.x, at.y + 1, at.z], [way.x, 0, way.z], far + 0.6) - 0.6);
      const p = at.clone().addScaledVector(way, Math.max(0.8, free));
      if (d.hp <= 0) d.s.revive();
      p.y = floorAt(p.x, at.y + 1.2, p.z);
      d.p.copy(p);
      d.home.copy(p);
      d.v.set(0, 0, 0);
      d.shove.set(0, 0, 0);
      d.hp = d.full;
      d.yaw = a + (backs ? 0 : Math.PI);
    });
  }
  /** What a bullet meets first, by the same zones as in the game: who, how far away, and which part. */
  aim(o: THREE.Vector3, d: THREE.Vector3, far: number) {
    let best: { who: Dummy; t: number; part: string } | null = null;
    for (const who of this.up) {
      const h = rayPlayer(o.toArray(), d.toArray(), this.zones(who), who.agent);
      if (h && h.dist < Math.min(far, best?.t ?? Infinity)) best = { who, t: h.dist, part: h.part };
    }
    return best;
  }
  zones(d: Dummy) { return { x: d.p.x, y: d.p.y, z: d.p.z, yaw: d.s.root.rotation.y, f: d.f, motion: d.s.motion }; }
  get up() { return this.list.filter((d) => d.hp > 0); }

  /** The first one on a line, no further than far: who, and how far away. wide: how close to their middle counts. */
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number, wide = WIDE): { who: Dummy; t: number } | null {
    let best: { who: Dummy; t: number } | null = null;
    const flat = Math.hypot(d.x, d.z) || 1e-6;
    for (const who of this.up) {
      const dx = who.p.x - o.x, dz = who.p.z - o.z, along = (dx * d.x + dz * d.z) / flat, side = Math.abs(dx * d.z - dz * d.x) / flat;
      if (along < 0 || side > wide) continue;
      const t = (along - Math.sqrt(wide * wide - side * side)) / flat, y = o.y + d.y * t - who.p.y;
      if (t > 0 && t < far && y > 0 && y < TALL && (!best || t < best.t)) best = { who, t };
    }
    return best;
  }
  /** Gives true if this was the end of them. */
  hurt(who: Dummy, dmg: number, push?: THREE.Vector3) {
    if (who.hp <= 0) return false;
    if (push) { who.shove.add(push); if (push.y > 0) who.v.y = Math.max(who.v.y, push.y); }
    if (dmg <= 0) return false;
    who.sum = who.fresh > 0.7 ? dmg : who.sum + dmg;
    who.fresh = 0;
    who.hp -= dmg;
    if (who.hp > 0) return false;
    who.hp = 0;
    who.down = 3.2;
    who.slow = who.burn = 0;
    const p = push ?? who.shove, l = Math.hypot(p.x, p.z) || 1;
    who.s.die({ push: { x: p.x / l, z: p.z / l }, reach: 8 });
    return true;
  }
  /** Everyone within the radius with nothing solid between. push: metres a second away from the middle. */
  blast(p: THREE.Vector3, radius: number, dmg: number, push = 0) {
    let n = 0;
    for (const who of this.up) {
      const to = v(who.p.x, who.p.y + CHEST, who.p.z), d = to.distanceTo(p);
      if (d >= radius || !lineOfSight([p.x, p.y + 0.2, p.z], [to.x, to.y, to.z])) continue;
      const way = to.clone().sub(p).setY(0).normalize().multiplyScalar(push * (1 - 0.4 * d / radius)).setY(push * 0.35);
      this.hurt(who, blastAt(dmg, radius, d), way);
      n++;
    }
    return n;
  }

  /** shoot: called when one of them fires at the robot. */
  update(dt: number, cam: THREE.Camera, target: THREE.Vector3 | null, shoot: (from: THREE.Vector3) => void) {
    for (const d of this.list) {
      const { s } = d;
      d.fresh += dt;
      if (d.hp <= 0) {
        if ((d.down -= dt) <= 0) { s.revive(); d.p.copy(d.home); d.v.set(0, 0, 0); d.shove.set(0, 0, 0); d.hp = d.full; }
      } else {
        d.slow = Math.max(0, d.slow - dt);
        if (d.burn > 0) { d.burn -= dt; }
      }
      const alive = d.hp > 0, angry = alive && this.angry && !this.frozen && !!target, pace = angry || !alive || this.frozen ? 0 : PACE * (d.slow > 0 ? 0.3 : 1), far = d.p.clone().sub(d.home).dot(d.way);
      if (far > 2.6) d.turn = -1; else if (far < -2.6) d.turn = 1;
      d.shove.multiplyScalar(Math.exp(-dt * 3.2));
      d.v.y -= 20 * dt;
      // A push carries them off; afterwards they walk back to their beat
      const back = d.home.clone().sub(d.p).setY(0), aside = back.addScaledVector(d.way, -back.dot(d.way)), walk = d.way.clone().multiplyScalar(d.turn);
      if (aside.length() > 0.4) walk.add(aside.normalize()).normalize();
      const p = { x: d.p.x, y: d.p.y, z: d.p.z }, u = { x: walk.x * pace + d.shove.x, y: d.v.y, z: walk.z * pace + d.shove.z }, was = { x: p.x, z: p.z }, ground = moveBody(p, u, dt, TALL);
      if (alive && !angry && Math.hypot(p.x - was.x, p.z - was.z) < pace * dt * 0.3) d.turn *= -1;
      d.p.set(p.x, p.y, p.z);
      d.v.y = ground ? Math.max(0, u.y) : u.y;
      if (alive) s.root.position.copy(d.p);
      // They face the robot when they shoot, otherwise the way they go
      const yaw = angry ? Math.atan2(-(target!.x - d.p.x), -(target!.z - d.p.z)) : this.frozen ? d.yaw : Math.atan2(-walk.x, -walk.z), a = yaw - s.root.rotation.y;
      if (alive) s.root.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 8));
      this.world.probe(d.p.x, d.p.y + 1, d.p.z, d.probe);
      s.setLight(d.probe);
      s.lod(cam.position.distanceTo(d.p));
      s.update(dt, { vx: walk.x * pace, vz: walk.z * pace, pitch: 0, flags: d.f = (pace ? F.MOVING : 0) | (d.slow > 0 ? F.SLOW : 0) | (d.burn > 0 ? F.BURN : 0) | (ground ? 0 : F.AIR) });
      if (angry && (d.next -= dt) <= 0) {
        d.next = 0.5 + Math.random() * 0.4;
        const from = d.p.clone().add(v(-Math.sin(yaw) * 0.7, 1.4, -Math.cos(yaw) * 0.7));
        s.fire();
        if (lineOfSight([from.x, from.y, from.z], [target!.x, target!.y, target!.z])) shoot(from);
      }

      // Close by the signs would fill the picture
      const near = Math.min(1, cam.position.distanceTo(d.p) / 6);
      d.bar.s.scale.set(near, near * 0.12, 1);
      d.pop.s.scale.set(near, near * 0.45, 1);
      d.bar.s.visible = alive && (d.hp < d.full || d.slow > 0);
      d.bar.s.position.copy(d.p).add(v(0, 2.02, 0));
      d.bar.draw(`${Math.ceil(d.hp)}${d.slow > 0}`, (g, w, h) => {
        g.fillStyle = '#0b1424d0'; g.fillRect(0, 0, w, h);
        g.fillStyle = d.slow > 0 ? '#6fe3ff' : '#ffc64a'; g.fillRect(4, 4, (w - 8) * d.hp / d.full, h - 8);
      });
      d.pop.s.visible = d.fresh < 0.9;
      d.pop.s.position.copy(d.p).add(v(0, 2.25 + d.fresh * 0.35, 0));
      d.pop.s.material.opacity = Math.min(1, (0.9 - d.fresh) * 4);
      d.pop.draw(String(Math.round(d.sum)), (g, w, h) => {
        g.font = '900 78px "Big Shoulders Display"'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#0b1424'; g.strokeText(String(Math.round(d.sum)), w / 2, h / 2 + 4);
        g.fillStyle = '#ffffff'; g.fillText(String(Math.round(d.sum)), w / 2, h / 2 + 4);
      });
    }
  }
  /** Whether nothing solid stands between a point and one of them. */
  sees(o: THREE.Vector3, who: Dummy) { return lineOfSight([o.x, o.y, o.z], [who.p.x, who.p.y + CHEST, who.p.z]); }
}

/** The ground under a point, looking down from a little above it. */
export const floorAt = (x: number, y: number, z: number) => y - rayShot([x, y, z], [0, -1, 0], 12);
