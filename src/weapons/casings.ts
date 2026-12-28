import * as THREE from 'three';

const POOL = 14, GRAVITY = 9.8, LIFE = 0.7;
const brass = new THREE.MeshStandardMaterial({ color: 0xb08d4a, metalness: 1, roughness: 0.32 });
const plastic = new THREE.MeshStandardMaterial({ color: 0x8c2a22, metalness: 0, roughness: 0.55 });
/** Radius and length of the spent case, and where it leaves the gun. Weapons not listed keep their cases until the bolt is worked or the cylinder emptied and show none. */
const CASES: Record<string, { r: number; l: number; mat: THREE.MeshStandardMaterial; port: [number, number, number] }> = {
  ar: { r: 0.0048, l: 0.044, mat: brass, port: [0.034, 0.075, -0.03] },
  br: { r: 0.0055, l: 0.05, mat: brass, port: [0.034, 0.075, -0.03] },
  dmr: { r: 0.0058, l: 0.052, mat: brass, port: [0.034, 0.075, -0.03] },
  lmg: { r: 0.0055, l: 0.05, mat: brass, port: [0.045, 0.05, -0.04] },
  smg: { r: 0.0048, l: 0.02, mat: brass, port: [0.032, 0.075, -0.06] },
  pdw: { r: 0.0042, l: 0.026, mat: brass, port: [0.032, 0.055, -0.06] },
  carbine: { r: 0.0048, l: 0.04, mat: brass, port: [0.034, 0.075, -0.03] },
  drumgun: { r: 0.0056, l: 0.024, mat: brass, port: [0.034, 0.072, -0.04] },
  mpistol: { r: 0.0046, l: 0.019, mat: brass, port: [0.024, 0.08, -0.06] },
  pistol: { r: 0.0048, l: 0.02, mat: brass, port: [0.02, 0.085, -0.06] },
  shotgun: { r: 0.0095, l: 0.058, mat: plastic, port: [0.034, 0.055, -0.08] },
};

/** Spent cases thrown out of the player's own gun. */
export class Casings {
  readonly group = new THREE.Group();
  private items = Array.from({ length: POOL }, () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), brass);
    m.visible = m.frustumCulled = false;
    this.group.add(m);
    return { m, v: new THREE.Vector3(), spin: new THREE.Vector3(), left: 0 };
  });
  private n = 0;

  /** gun: the weapon's group in the first-person scene. */
  eject(weapon: string, gun: THREE.Object3D) {
    const c = CASES[weapon];
    if (!c) return;
    const it = this.items[this.n++ % POOL], some = () => Math.random() - 0.5;
    it.m.material = c.mat;
    it.m.scale.set(c.r, c.l, c.r);
    gun.localToWorld(it.m.position.set(...c.port));
    it.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1).transformDirection(gun.matrixWorld));
    it.v.set(1.5 + some() * 0.6, 1.1 + some() * 0.5, 0.35 + some() * 0.4);
    it.spin.set(some() * 26, some() * 14, some() * 26);
    it.left = LIFE;
    it.m.visible = true;
  }
  /** Shows them all while the graphics card is being prepared, or only those in flight. */
  show(all: boolean) { for (const it of this.items) it.m.visible = all || it.left > 0; }
  update(dt: number) {
    for (const it of this.items) {
      if (it.left <= 0) continue;
      it.left -= dt;
      it.v.y -= GRAVITY * dt;
      it.m.position.addScaledVector(it.v, dt);
      it.m.rotation.x += it.spin.x * dt;
      it.m.rotation.z += it.spin.z * dt;
      it.m.visible = it.left > 0;
    }
  }
}
