import * as THREE from 'three';

/** Solid shapes that push out of the ground, stand for a moment and are gone: Lotus's flower, Mammoth's rocks. One draw call each. */
export type Growth = 'lotus' | 'rocks';
type V3 = [number, number, number];
/** One ring of parts: how many, how far out they stand or lean, how large they are. */
type Ring = [number, number, number];

const HEAD = 'attribute vec4 seed; uniform float open; varying vec2 q; varying vec3 at;';
const BODY = 'float s = sin(seed.x), c = cos(seed.x); p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);';
const KINDS: Record<Growth, { part: () => THREE.BufferGeometry; rings: Ring[]; vertex: string; fragment: string }> = {
  lotus: {
    part: () => new THREE.PlaneGeometry(1, 1, 8, 12).translate(0, 0.5, 0),
    rings: [[5, 0.4, 0.62], [8, 0.85, 0.85], [11, 1.25, 1]],
    vertex: `
      float y = position.y, w = .3 * pow(sin(3.1416 * pow(y * .97 + .01, .66)), .75) * seed.z, x = position.x * 2. * w;
      float bend = seed.y * open * (.55 + .45 * y), up = seed.z * y;
      vec3 p = vec3(x, up * cos(bend) + position.x * position.x * .35 * w, .06 + up * sin(bend) - position.x * position.x * .3) * (.2 + .8 * open);`,
    fragment: `
      vec3 k = mix(vec3(.1, .5, .44), vec3(.86, .36, .6), smoothstep(.08, .6, q.y));
      k = mix(k, vec3(1.15, .78, .95), smoothstep(.55, 1., q.y));
      k += vec3(.35, .3, .33) * (smoothstep(.8, .97, abs(q.x)) + smoothstep(.06, .02, abs(q.x)) * .5 * (1. - q.y));`,
  },
  rocks: {
    part: () => new THREE.CylinderGeometry(0.16, 0.6, 1, 5, 2).translate(0, 0.5, 0),
    rings: [[5, 2, 0.75], [8, 3.4, 1], [11, 4.8, 0.7]],
    vertex: `
      float k = clamp(open * 1.9 - seed.y * .17, 0., 1.), lean = .55 + .25 * seed.w;
      vec3 p = position * vec3(.95, 1.05, .5);
      p.xz += vec2(sin(seed.w * 40. + p.y * 5.), cos(seed.w * 23. + p.y * 4.)) * .16 * p.y + sin(position.zx * 9. + seed.x * 5.) * .09;
      p *= seed.z * (.65 + .6 * seed.w);
      p = vec3(p.x, p.y * cos(lean) - p.z * sin(lean), p.z * cos(lean) + p.y * sin(lean));
      p.y -= ((1. - k) * 1.3 + .22) * seed.z; p.z += seed.y;`,
    fragment: `
      vec3 n = normalize(cross(dFdx(at), dFdy(at)));
      float lit = dot(n, normalize(vec3(.4, .8, .45))) * .5 + .5;
      vec3 k = mix(vec3(.1, .065, .04), vec3(.47, .33, .19), smoothstep(.25, .9, lit));
      k = mix(k * .55, k, smoothstep(0., .5, q.y));`,
  },
};

const geometries = new Map<Growth, THREE.InstancedBufferGeometry>();
function geometry(kind: Growth) {
  const old = geometries.get(kind);
  if (old) return old;
  const { part, rings } = KINDS[kind], p = part(), g = new THREE.InstancedBufferGeometry(), seed: number[] = [];
  g.index = p.index;
  g.setAttribute('position', p.attributes.position);
  rings.forEach(([n, out, size], r) => { for (let i = 0; i < n; i++) seed.push(((i + r * 0.5) / n) * Math.PI * 2, out, size, ((i * 37 + r * 11) % 10) / 10); });
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  g.instanceCount = seed.length / 4;
  geometries.set(kind, g);
  return g;
}
type Plant = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
function plant(kind: Growth): Plant {
  const m = new THREE.Mesh(geometry(kind), new THREE.ShaderMaterial({
    uniforms: { open: { value: 0 }, a: { value: 1 } }, transparent: true, side: THREE.DoubleSide,
    vertexShader: `${HEAD} void main(){ ${KINDS[kind].vertex} ${BODY} q = vec2(position.x * 2., position.y); at = (modelMatrix * vec4(p, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float a; varying vec2 q; varying vec3 at; void main(){ ${KINDS[kind].fragment} gl_FragColor = vec4(k, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 61;
  return m;
}

/** A flower that stays until its owner takes it away: uniforms open (above 1 it lies flat) and a. */
export function bloom() { const m = plant('lotus'); m.name = 'bloom'; m.userData.shared = true; return m; }

export class Growths {
  private live: { m: Plant; kind: Growth; age: number; dur: number; size: number }[] = [];
  constructor(private scene: THREE.Scene) {}

  sample() { const g = new THREE.Group(); for (const k of Object.keys(KINDS) as Growth[]) g.add(plant(k)); return g; }
  grow(kind: Growth, [x, y, z]: V3, size: number, dur: number) {
    const m = plant(kind);
    m.position.set(x, y, z);
    m.rotation.y = Math.random() * 6;
    m.scale.setScalar(size);
    this.scene.add(m);
    this.live.push({ m, kind, age: 0, dur, size });
  }
  update(dt: number, eye: THREE.Vector3) {
    this.live = this.live.filter((b) => {
      const k = (b.age += dt) / b.dur, u = b.m.material.uniforms, lotus = b.kind === 'lotus';
      if (k >= 1) { this.drop(b.m); return false; }
      u.open.value = 1 - (1 - Math.min(1, k * (lotus ? 2.2 : 5))) ** 3;
      // A flower around the viewer's own head would hide everything ahead.
      u.a.value = Math.min(1, (1 - k) * 3) * (lotus ? Math.min(1, Math.max(0, eye.distanceTo(b.m.position) / b.size - 1.1)) : 1);
      if (lotus) b.m.rotation.y += dt * 0.35; else b.m.position.y -= dt * Math.max(0, k - 0.7) * 3;
      return true;
    });
  }
  private drop(m: Plant) { m.removeFromParent(); m.material.dispose(); }
  clear() { for (const b of this.live) this.drop(b.m); this.live = []; }
}
