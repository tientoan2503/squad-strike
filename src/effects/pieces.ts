import * as THREE from 'three';

/** Small solid shapes thrown into the air: they carry an agent's motif where a soft dot would say nothing. */
export type Shape = 'petal' | 'feather' | 'shard' | 'hex' | 'bolt' | 'chip';
type V3 = [number, number, number];

const outline = (pts: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
/** Folds a flat outline along its long axis, so it catches the eye as it turns. */
function fold(g: THREE.BufferGeometry, k: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * k);
  return g;
}
const SHAPES: Record<Shape, () => THREE.BufferGeometry> = {
  petal: () => fold(outline([[0, -0.5], [0.2, -0.22], [0.27, 0.08], [0.17, 0.36], [0, 0.5], [-0.17, 0.36], [-0.27, 0.08], [-0.2, -0.22]]), 0.7),
  feather: () => fold(outline([[0, -0.6], [0.05, -0.36], [0.15, -0.2], [0.11, -0.1], [0.17, 0.08], [0.1, 0.34], [0, 0.6], [-0.09, 0.3], [-0.13, 0], [-0.09, -0.3]]), 0.5),
  shard: () => new THREE.OctahedronGeometry(0.5).scale(0.34, 1, 0.24),
  hex: () => new THREE.CylinderGeometry(0.42, 0.42, 0.1, 6),
  bolt: () => outline([[0.02, 0.55], [-0.2, -0.04], [-0.03, -0.02], [-0.1, -0.55], [0.2, 0.1], [0.04, 0.08], [0.16, 0.55]]),
  chip: () => new THREE.BoxGeometry(0.5, 0.5, 0.12),
};

const MAX = 96;
const AXIS = new THREE.Vector3(), TURN = new THREE.Quaternion(), M = new THREE.Matrix4(), AT = new THREE.Vector3(), SIZE = new THREE.Vector3(), TINT = new THREE.Color();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface Throw {
  n: number; tone: number; size: number; life: number;
  /** Speed outward along the ground and upward. */
  out: number; up: number;
  grav?: number; drag?: number; spin?: number;
  /** Radius of the ring they start from. */
  from?: number;
  /** Throws them one way, `spread` radians to either side, in place of all around. */
  yaw?: number; spread?: number;
  glow?: number;
}
interface Piece { p: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; turn: number; spin: number; age: number; life: number; size: number; grav: number; drag: number; floor: number; r: number; g: number; b: number }

export class Pieces {
  private sets = new Map<Shape, { mesh: THREE.InstancedMesh; list: Piece[] }>();

  constructor(scene: THREE.Scene) {
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      const mesh = new THREE.InstancedMesh(SHAPES[shape](), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), MAX);
      mesh.setColorAt(0, TINT);
      mesh.count = 0;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.sets.set(shape, { mesh, list: [] });
    }
  }

  throw(shape: Shape, at: V3, o: Throw) {
    const { list } = this.sets.get(shape)!, c = new THREE.Color(o.tone);
    for (let i = 0; i < o.n; i++) {
      const a = o.yaw === undefined ? ((i + Math.random() * 0.7) / o.n) * Math.PI * 2 : o.yaw + rnd(-1, 1) * (o.spread ?? 0.4), s = -Math.sin(a), z = -Math.cos(a);
      const r = (o.from ?? 0) * rnd(0.6, 1), v = o.out * rnd(0.5, 1), lum = (o.glow ?? 1) * rnd(0.72, 1.12);
      if (list.length >= MAX) list.shift();
      list.push({
        p: new THREE.Vector3(at[0] + s * r, at[1], at[2] + z * r), v: new THREE.Vector3(s * v, o.up * rnd(0.55, 1), z * v),
        axis: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), turn: rnd(0, 6.3), spin: (o.spin ?? 6) * rnd(0.5, 1), age: 0, life: o.life * rnd(0.7, 1.1),
        size: o.size * rnd(0.65, 1.2), grav: o.grav ?? 5, drag: o.drag ?? 1.2, floor: at[1] - 1.2, r: c.r * lum, g: c.g * lum, b: c.b * lum,
      });
    }
  }

  update(dt: number, eye: THREE.Vector3) {
    for (const set of this.sets.values()) {
      if (!set.list.length) { set.mesh.count = 0; continue; }
      set.list = set.list.filter((q) => (q.age += dt) < q.life);
      set.list.forEach((q, i) => {
        const slow = Math.exp(-q.drag * dt), k = q.age / q.life;
        q.v.multiplyScalar(slow).y -= q.grav * dt;
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < q.floor) { q.p.y = q.floor; q.v.y *= -0.3; }
        q.turn += q.spin * dt;
        TURN.setFromAxisAngle(AXIS.copy(q.axis), q.turn);
        // Right in front of the eye even a small piece would cover the screen.
        const near = Math.min(1, Math.max(0, (q.p.distanceTo(eye) - 1) / 3));
        set.mesh.setMatrixAt(i, M.compose(AT.copy(q.p), TURN, SIZE.setScalar(q.size * near * Math.min(1, k * 12) * (1 - Math.max(0, (k - 0.6) / 0.4) ** 2))));
        set.mesh.setColorAt(i, TINT.setRGB(q.r, q.g, q.b));
      });
      set.mesh.count = set.list.length;
      set.mesh.instanceMatrix.needsUpdate = true;
      set.mesh.instanceColor!.needsUpdate = true;
    }
  }
  clear() { for (const s of this.sets.values()) { s.list = []; s.mesh.count = 0; } }
}
