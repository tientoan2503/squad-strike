// The ones of dev/roster.ts that are no soldiers: the robot and its pilot. Shown on /dev/ as they are, with a few movements of their own.
import * as THREE from 'three';
import type { Probe } from '../src/characters/light';
import { loadTrial } from '../src/weapons/guns';
import { RobotBody, type Moves } from './robotbody';
import { loadCat } from './robotcat';
import { Glass } from './robotglass';
import { WRENCH } from './robotkit.js';
import { Driver } from './robotseat';
import { CAT, Walker } from './robotwalk';

export interface Guest {
  root: THREE.Group;
  /** The movements to choose from; the first is on at the start. */
  moves: [id: string, name: string][];
  act(id: string): void;
  update(dt: number): void;
  /** What the camera turns around, and from where it looks at first. */
  at: THREE.Vector3; from: THREE.Vector3;
  /** What the portrait shows: its middle and height in metres. */
  face: { at: THREE.Vector3; tall: number };
  info: string;
  /** Draws where bullets hit, for those who have that. */
  zones?(on: boolean): void;
  /** Where to try them for real. */
  page?: { url: string; name: string };
}

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), grey = (k: number) => new THREE.Color(k, k, k * 1.04);
/** The light of these pages, for whoever is painted by the light of the place they stand in. */
const HERE: Probe = { up: grey(0.85), side: grey(0.6), down: grey(0.35), sun: 1 };
const tris = (o: THREE.Object3D) => { let n = 0; o.traverseVisible((m) => { if (m instanceof THREE.Mesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return Math.round(n).toLocaleString('vi'); };
const shade = (o: THREE.Object3D) => o.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = !m.material.transparent; });
/** As in dev/robot.ts: metres a second, metres a step, and how much shorter a step to the side is. */
const SPEED = 3, STRIDE = 1.25, ASIDE = 0.45;

async function robot(r: THREE.WebGLRenderer): Promise<Guest> {
  const [cat] = await Promise.all([loadCat(), ...['mech_body', 'mech_leg', 'mech_l', 'mech_r'].map(loadTrial)]);
  const root = new THREE.Group(), body = new RobotBody(), driver = new Driver(cat);
  body.hull.add(driver.group);
  body.glaze(new Glass(r).front);
  body.show(true);
  shade(body.root);
  root.add(body.root);
  const me: Moves = { p: v(), v: v(), yaw: 0, pitch: 0, turn: 0, step: 0, pace: 0, run: 0, thud: 0, lookYaw: 0, lookPitch: 0, air: false, squat: 0, brace: 0, tilt: 0, climb: null };
  let id = 'stand', t = 0, spin = 0, angle = 0, dip = 0;
  const WAYS: Record<string, [ahead: number, across: number, turn: number]> = { walk: [1, 0, 0], back: [-1, 0, 0], side: [0, 1, 0], turn: [0, 0, 1] };
  const ease = (from: number, to: number, dt: number, k: number) => from + (to - from) * (1 - Math.exp(-dt * k));
  return {
    root, at: v(0, 1.45, 0), from: v(3.2, 2.3, -7.4), face: { at: v(0, 1.95, 0), tall: 2.75 },
    moves: [['stand', 'Đứng'], ['walk', 'Tiến'], ['back', 'Lùi'], ['side', 'Đi ngang'], ['turn', 'Xoay tại chỗ'], ['jump', 'Nhảy'], ['brace', 'Trụ chân'], ['fire', 'Quay nòng']],
    act(to) { id = to; t = 0; },
    update(dt) {
      t += dt;
      const [ahead, across, turn] = WAYS[id] ?? [0, 0, 0], aside = Math.abs(across), speed = SPEED * (1 - ASIDE * aside);
      // Afterwards it turns back to the front
      me.turn = ease(me.turn, turn || THREE.MathUtils.clamp(-Math.atan2(Math.sin(me.yaw), Math.cos(me.yaw)) * 2, -1, 1), dt, 4);
      if (!turn && Math.abs(me.turn) < 0.01) me.turn = 0;
      me.yaw += me.turn * dt;
      const c = Math.cos(me.yaw), s = Math.sin(me.yaw);
      me.v.lerp(v(-s * ahead + c * across, 0, -c * ahead - s * across).multiplyScalar(speed), 1 - Math.exp(-dt * 4.5));
      const now = Math.hypot(me.v.x, me.v.z);
      me.pace = Math.max(now / (STRIDE * (1 - ASIDE * aside)), Math.abs(me.turn) * 1.7);
      if (me.pace < 0.05) me.pace = 0;
      me.step += me.pace * dt;
      me.run = Math.min(1, now / speed);
      me.p.addScaledVector(me.v, dt);
      // Down for a moment, up, and a heavy landing; then a rest, and again
      const k = id === 'jump' ? t % 2.4 : 0, UP = 0.3, LONG = 0.82, air = k > UP && k < UP + LONG, f = (k - UP) / LONG, was = me.air;
      me.p.y = air ? 0.85 * 4 * f * (1 - f) : 0;
      me.air = air;
      me.squat = ease(me.squat, id === 'jump' && k <= UP ? 1 : 0, dt, 16);
      if (was && !air) dip = 1;
      dip = Math.max(0, dip - dt * 2.2);
      me.thud = -0.1 * Math.sin(dip * Math.PI) * dip;
      me.brace = ease(me.brace, id === 'brace' ? 1 : 0, dt, 8);
      spin = ease(spin, id === 'fire' ? 1 : 0, dt, 2.5);
      angle += spin * 26 * dt;
      body.spin(angle);
      const kick = spin > 0.9 ? 0.05 + 0.05 * Math.abs(Math.sin(t * 40)) : 0;
      body.update(me, dt, [0, kick], 0);
      driver.update(true, HERE, 0, me.turn * 0.4, me.thud);
      // It walks on the spot, like everybody on this page
      root.position.set(-me.p.x, 0, -me.p.z).applyAxisAngle(v(0, 1, 0), root.rotation.y);
    },
    info: `Tuna Can, robot của Meowchanic (robot)\nCao 3 m, chạy ${SPEED} m/s\nTam giác: ${tris(body.root)}\n"Le Epic Mech" của Jungle Jim, CC-BY-4.0`,
    page: { url: '/?try=robot&map=yard', name: 'Vào map test' },
  };
}

async function meo(): Promise<Guest> {
  const [cat] = await Promise.all([loadCat(), loadTrial('robo_wrench')]);
  const root = new THREE.Group(), walker = new Walker(cat), seated = new THREE.Group(), driver = new Driver(cat), stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.2, 40), new THREE.MeshStandardMaterial({ color: 0x3a464d, roughness: 0.8 }));
  // As large as in the robot. Its legs are left out there, so it gets something to sit in
  driver.group.scale.setScalar(3);
  driver.group.position.set(-0.015, 0.15 - 0.655 * 3, 0.12);
  stand.position.y = 0.1;
  shade(driver.group);
  shade(stand);
  seated.add(stand, driver.group);
  root.add(walker.root, walker.smoke.group, seated);
  const go = v(), WAYS: Record<string, [ahead: number, across: number]> = { run: [CAT.speed, 0], walk: [1.6, 0], back: [-2.6, 0], side: [0, 3] };
  let id = 'stand', t = 0, blow = 1, hit = 1;
  seated.visible = false;
  return {
    root, at: v(0, 0.42, 0), from: v(0.75, 0.85, -2.1), face: { at: v(0, 0.52, 0), tall: 0.72 },
    moves: [['stand', 'Đứng'], ['walk', 'Đi'], ['run', 'Chạy'], ['back', 'Lùi'], ['side', 'Đi ngang'], ['jump', 'Nhảy'], ['hit', 'Phang cờ lê'], ['runHit', 'Vừa chạy vừa phang'], ['call', 'Gọi Tuna Can'], ['seat', 'Ngồi lái']],
    act(to) { id = to; t = 0; hit = 1; walker.root.visible = to !== 'seat'; walker.smoke.group.visible = !(seated.visible = to === 'seat'); },
    zones: (on) => walker.outline(on),
    update(dt) {
      t += dt;
      if (id === 'seat') { driver.update(true, HERE, Math.sin(t * 1.7) * 0.03, Math.sin(t * 0.7) * 0.3, Math.sin(t * 1.7) * 0.006); return; }
      const [ahead, across] = WAYS[id === 'runHit' ? 'run' : id] ?? [0, 0], k = id === 'jump' || id === 'call' ? t % 1.3 : 0, LONG = 0.55, air = k > 0.1 && k < 0.1 + LONG, f = (k - 0.1) / LONG;
      go.lerp(v(across, 0, -ahead), 1 - Math.exp(-dt * 12));
      hit = Math.min(1, hit + dt / WRENCH.every);
      if (id === 'hit' || id === 'runHit') if (hit >= 1 && t > 0.25) { hit = 0; blow = 1 - blow; t = 0; }
      walker.root.position.y = air ? 0.55 * 4 * f * (1 - f) : 0;
      walker.update(dt, HERE, { v: go, yaw: 0, pitch: 0, air, t: hit, blow, raise: id === 'call' ? THREE.MathUtils.smoothstep(k, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(k, 0.65, 0.85)) : 0 });
      walker.smoke.update(dt, go.clone().negate());
    },
    info: `Meowchanic (meo)\nCao ${CAT.tall.toLocaleString('vi')} m, người thường 1,75 m\nChạy ${CAT.speed.toLocaleString('vi', { maximumFractionDigits: 1 })} m/s, hơn người thường 15%\nTam giác: ${tris(walker.root)}\nTừ "Cat with jet pack" của Muru, CC-BY-4.0`,
    page: { url: '/?try=robot&map=yard', name: 'Vào map test' },
  };
}

const MAKE: Record<string, (r: THREE.WebGLRenderer) => Promise<Guest>> = { robot, meo };
const here = new Map<string, Promise<Guest>>();
/** Fetches somebody once and keeps them. */
export function loadGuest(id: string, r: THREE.WebGLRenderer) {
  if (!here.has(id)) here.set(id, MAKE[id](r).catch((e) => { here.delete(id); throw e; }));
  return here.get(id)!;
}
