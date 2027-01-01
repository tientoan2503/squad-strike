// The dark room of the test map: closes the lane of the shooting range in, so that muzzle fire, streaks and hits stand out. Put up and taken down by dev/range.ts.
import * as THREE from 'three';
import type { Probe } from '../src/characters/light';
import type { World } from '../src/world/world';
import { BOXES, sight } from '../shared/map.js';
import { ROOM, sidesOf } from './targets.js';

/** What little light there is on people and guns in there: enough to see the gun. */
const GLIMMER: [number, number, number] = [0.24, 0.26, 0.31];
/** How much of the sky still shows in what shines. */
const SKY = 0.06;
const WALL = 0x59636e, FLOOR = 0x454d55;

export class DarkRoom {
  on = false;
  /** Is the camera in there? */
  private within = false;
  private group = new THREE.Group();
  private solid = sidesOf() as object[];

  constructor(private world: World) {
    const [x0, x1] = ROOM.x, [z0, z1] = ROOM.z, [y0, y1] = ROOM.y, w = x1 - x0, d = z1 - z0, h = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
    // Lit by the fire of guns only, with a trace of its own so that walls and floor can be told apart
    const paint = (color: number) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: color === WALL ? 0.13 : 0.08, side: THREE.DoubleSide, polygonOffset: color === FLOOR, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const wall = paint(WALL), floor = paint(FLOOR);
    const side = (a: number, b: number, mat: THREE.Material, at: [number, number, number], rx: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), mat);
      m.position.set(...at);
      m.rotation.set(rx, ry, 0);
      m.castShadow = mat === wall;
      this.group.add(m);
    };
    side(w, d, floor, [x, y0 + 0.004, z], -Math.PI / 2, 0);
    side(w, d, wall, [x, y1, z], Math.PI / 2, 0);
    side(w, h, wall, [x, y, z0], 0, 0);
    side(w, h, wall, [x, y, z1], 0, Math.PI);
    side(d, h, wall, [x0, y, z], 0, Math.PI / 2);
    side(d, h, wall, [x1, y, z], 0, -Math.PI / 2);

    const inside = (px: number, py: number, pz: number) => this.on && px > x0 && px < x1 && pz > z0 && pz < z1 && py < y1;
    const update = world.update.bind(world), { scene } = world, map = (world as unknown as { group: THREE.Group }).group;
    world.update = (cam, lamps) => {
      update(cam, lamps);
      const e = cam.matrixWorld.elements, now = inside(e[12], e[13], e[14]);
      // Its edges would stick out of the walls, and the sky shines on everything that is not a wall
      map.visible = !now;
      if (now === this.within) return;
      this.within = now;
      const k = now ? SKY : world.info.light.sky.ambient;
      scene.environmentIntensity = k;
      world.sun.intensity = now ? 0 : world.info.light.sun.power;
      world.onEnv(scene.environment!, k);
      world.shadows();
    };
    const probe = world.probe.bind(world);
    world.probe = (px: number, py: number, pz: number, out: Probe, raw = false) => {
      probe(px, py, pz, out, raw);
      if (!raw && inside(px, py, pz)) for (const c of [out.up, out.side, out.down]) c.setRGB(...GLIMMER);
      return out;
    };
  }

  set(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    // Only in this page, like the boards: whoever plays on the map elsewhere knows nothing of it
    for (const list of new Set([BOXES as object[], sight().boxes as object[]])) {
      if (on) list.push(...this.solid);
      else for (const b of this.solid) list.splice(list.indexOf(b), 1);
    }
    if (on) this.world.scene.add(this.group); else this.group.removeFromParent();
    // The ceiling keeps the sun out
    this.world.shadows();
  }
}
