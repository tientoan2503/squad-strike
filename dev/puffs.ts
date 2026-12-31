// Smoke as in a cartoon: small round clouds with an ink line round them that pop up, float off and shrink to nothing. Under the feet of the pilot on foot.
import * as THREE from 'three';

const MOST = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface Puff { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; size: number }

export class Puffs {
  readonly group = new THREE.Group();
  private list: Puff[] = [];
  private meshes: THREE.InstancedMesh[];
  constructor() {
    const ball = new THREE.IcosahedronGeometry(1, 3), n = ball.attributes.normal, c = new Float32Array(n.count * 3), low = new THREE.Color(0xc9b591), high = new THREE.Color(0xfff6e2), C = new THREE.Color();
    // Two flat tones, light above
    for (let i = 0; i < n.count; i++) C.lerpColors(low, high, THREE.MathUtils.smoothstep(n.getY(i) + 0.25 * n.getX(i), -0.32, -0.12)).toArray(c, i * 3);
    ball.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.meshes = [new THREE.MeshBasicMaterial({ vertexColors: true }), new THREE.MeshBasicMaterial({ color: 0x6b553c, side: THREE.BackSide })].map((m) => {
      const o = new THREE.InstancedMesh(ball, m, MOST);
      o.frustumCulled = false;
      o.count = 0;
      this.group.add(o);
      return o;
    });
  }
  /** One cloud of a few balls. way: metres a second it is thrown. */
  pop(at: THREE.Vector3, way: THREE.Vector3, size: number) {
    for (let i = 0; i < 3 && this.list.length < MOST; i++) {
      const k = i ? rnd(0.45, 0.75) : 1;
      this.list.push({ p: at.clone().add(new THREE.Vector3(rnd(-1, 1), i ? rnd(0, 0.7) : 0.2, rnd(-1, 1)).multiplyScalar(size * 0.9)), v: way.clone().multiplyScalar(rnd(0.7, 1.2)).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(0.15, 0.5), rnd(-0.3, 0.3))), t: 0, life: rnd(0.32, 0.55), size: size * k });
    }
  }
  /** drift: how the ground moves under somebody who runs on the spot. */
  update(dt: number, drift?: THREE.Vector3) {
    this.list = this.list.filter((f) => (f.t += dt) < f.life);
    this.list.forEach((f, i) => {
      f.v.multiplyScalar(Math.exp(-dt * 3));
      f.p.addScaledVector(f.v, dt);
      if (drift) f.p.addScaledVector(drift, dt);
      const k = f.t / f.life, r = f.size * (k < 0.25 ? 0.4 + 0.6 * Math.sin((k / 0.25) * Math.PI / 2) : 1 - ((k - 0.25) / 0.75) ** 2);
      this.meshes[0].setMatrixAt(i, M.compose(f.p, Q, S.setScalar(r)));
      this.meshes[1].setMatrixAt(i, M.compose(f.p, Q, S.setScalar(r + 0.012 * Math.min(1, r * 14))));
    });
    for (const m of this.meshes) { m.count = this.list.length; m.instanceMatrix.needsUpdate = true; }
  }
}
