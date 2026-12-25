import * as THREE from 'three';
import { NADE_DT, stepNade, wallBox } from '../../shared/map.js';
import { Light, relight } from '../characters/light';
import { BLIZZARD, DRUM, FIRE, FOE, LOCK, MIRE, OWN, PROJ, SHIELD, SMOKE, WALL } from '../core/defs';
import type { Fx } from './fx';
import { ball, bake, box, cyl, torus } from './geo';
import type { Msg } from '../net/net';
import { puffs } from './textures';
import { newProbe, type World } from '../world/world';

/** Everything players throw or deploy: walls, shields, turrets, mines, smoke, fire and projectiles. */
export interface Ent { id: number; kind: string; by: number; team: string; x: number; y: number; z: number; yaw: number; until: number; skin?: string; obj: THREE.Object3D; born: number; hostile: boolean; light?: Light; box?: { min: number[]; max: number[]; k: string }; beat: number }
interface Shot { id: number; kind: string; p: number[]; v: number[]; at: number; steps: number; obj: THREE.Object3D }
type V3 = [number, number, number];

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const gun = std({ color: 0x4a5157, metalness: 0.6, roughness: 0.42 });
const dark = std({ color: 0x24282b, roughness: 0.7 });
const yellow = std({ color: 0xe0a91e, roughness: 0.5 });
const olive = std({ color: 0x5a6740, roughness: 0.6, metalness: 0.2 });
const steel = std({ color: 0x8a939a, metalness: 0.55, roughness: 0.5 });
const bronze = std({ color: 0xb8803a, metalness: 0.75, roughness: 0.38 });
const hide = std({ color: 0xe6d3ae, roughness: 0.75 });
const ice = std({ color: 0xbfe8ff, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86, emissive: 0x2a6f9a, emissiveIntensity: 0.35 });
const hot = std({ color: 0, emissive: 0xff7a2a, emissiveIntensity: 4 });
const lampOf = (() => { const m = new Map<number, THREE.MeshStandardMaterial>(); return (c: number) => m.get(c) ?? (m.set(c, std({ color: 0, emissive: c, emissiveIntensity: 3 })), m.get(c)!); })();

const orbOf = (c: number) => std({ color: 0x10151a, roughness: 0.15, metalness: 0.4, emissive: c, emissiveIntensity: 0.9 });

/** thin: how solid the panel looks. Friendly shields stay clear enough to aim through. */
const shieldMat = (color: number, thin: number) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, k: { value: 0 }, hit: { value: 0 }, thin: { value: thin } },
  transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 c; uniform float t, k, hit, thin; varying vec2 u;
    float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(.5, .8660254)), p.x); }
    void main(){
      vec2 p = u * vec2(${SHIELD.w.toFixed(1)}, ${SHIELD.h.toFixed(1)}) * 4.2, r = vec2(1., 1.7320508), h = r * .5;
      vec2 a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a,a) < dot(b,b) ? a : b;
      float e = smoothstep(.40, .5, hex(g));
      vec2 d = min(u, 1. - u) * vec2(${SHIELD.w.toFixed(1)}, ${SHIELD.h.toFixed(1)});
      float edge = 1. - smoothstep(0., .1, min(d.x, d.y)), sweep = smoothstep(.93, 1., sin(u.y * 9. - t * 3.));
      gl_FragColor = vec4(c * ((.16 + e * .55 + sweep * .25) * thin + edge * 1.8 + hit * .8) * k, 1.);
    }`,
});

/** Flat patches on the ground: mud, snow, scorch marks. */
const patchMat = (kind: 'mud' | 'snow' | 'burn') => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 }, lum: { value: new THREE.Color(0.5, 0.5, 0.5) } }, defines: { [kind.toUpperCase()]: '' },
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 u; uniform float t, k; uniform vec3 lum;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){
      float r = length(u) + (n(u * 5.) - .5) * .22, a = smoothstep(1., .8, r / max(k, .01));
      #ifdef MUD
        float w = n(u * 7. + vec2(t * .15, 0.)) * .6 + n(u * 15. - t * .1) * .4;
        vec3 c = mix(vec3(.09,.075,.035), vec3(.34,.30,.12), w) * lum * 2. + pow(w, 9.) * vec3(.5,.6,.3); a *= .93;
      #endif
      #ifdef SNOW
        vec3 c = vec3(.8,.92,1.) * (.7 + .4 * n(u * 24.)) * (lum + .12) * 1.5; a *= .8;
      #endif
      #ifdef BURN
        vec3 c = vec3(.02,.016,.012) + vec3(1.6,.4,.05) * pow(n(u * 9. + t * .3), 6.) * 2.; a *= .85;
      #endif
      gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const PUFFS = 20;
/** One cloud of smoke: a soft core nobody can see through, with drifting puffs around it, in two draw calls. */
const quad = (() => {
  const g = new THREE.InstancedBufferGeometry(), p = new Float32Array(PUFFS * 4);
  g.index = new THREE.PlaneGeometry(1, 1).index;
  g.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
  g.setAttribute('uv', new THREE.PlaneGeometry(1, 1).attributes.uv);
  for (let i = 0; i < PUFFS; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / PUFFS) * SMOKE.radius * 0.78; p.set([Math.cos(a) * r, 0.7 + ((i * 7) % 10) * 0.25, Math.sin(a) * r, i * 0.61], i * 4); }
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(p, 4));
  g.instanceCount = PUFFS;
  return g;
})();
const core = new THREE.SphereGeometry(1, 24, 16);
const LIGHTEN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
function smokeMesh(map: THREE.Texture) {
  const u = { map: { value: map }, t: { value: 0 }, k: { value: 0 }, a: { value: 1 }, lum: { value: new THREE.Color(0.6, 0.6, 0.6) } }, g = new THREE.Group();
  const puffs = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float t, k; varying vec2 v; varying float up;
      void main(){ vec3 c = seed.xyz * k; c.y += sin(t * .6 + seed.w * 9.) * .12; vec4 p = modelViewMatrix * vec4(c, 1.); float r = seed.w * 6. + t * (fract(seed.w * 7.) - .5) * .3, s = 1. + 3. * k;
        p.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * s; v = uv; up = seed.y / 3.; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; uniform float a, k; uniform vec3 lum; varying vec2 v; varying float up; void main(){ float o = texture2D(map, v).g * .74 * a * k; if (o < .01) discard; gl_FragColor = vec4(lum * (.72 + up * .5), o); ${LIGHTEN} }`,
  })), body = new THREE.Mesh(core, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.FrontSide,
    vertexShader: 'varying vec3 n, e; varying float up; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; up = normal.y; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float a, k; uniform vec3 lum; varying vec3 n, e; varying float up; void main(){ float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(lum * (.92 + up * .2), smoothstep(.12, .62, f) * a * k); ${LIGHTEN} }`,
  }));
  puffs.frustumCulled = false;
  body.scale.set(SMOKE.radius * 0.84, 2.3, SMOKE.radius * 0.84);
  body.position.y = 1.3;
  body.renderOrder = 64;
  puffs.renderOrder = 65;
  g.add(body, puffs);
  g.userData.u = u;
  return g;
}

export class Things {
  ents = new Map<number, Ent>();
  /** Raised walls, for this player's own collision. Kept apart from the room's list, which may live in the same tab. */
  solids: { min: number[]; max: number[]; k: string }[] = [];
  private shots = new Map<number, Shot>();
  private strikes: { g: THREE.Group; until: number }[] = [];
  private blades: { m: THREE.Mesh; from: THREE.Vector3; to: () => THREE.Vector3; t: number; d: number }[] = [];
  private ropes: { m: THREE.Mesh; a: () => THREE.Vector3; b: THREE.Vector3; until: number }[] = [];
  private puff = puffs();
  private probe = newProbe();

  constructor(private world: World, private fx: Fx, private now: () => number) {}
  private get scene() { return this.world.scene; }

  clear() {
    for (const id of [...this.ents.keys()]) this.remove(id, 0);
    for (const s of this.shots.values()) s.obj.removeFromParent();
    this.shots.clear();
    for (const s of this.strikes) s.g.removeFromParent();
    for (const s of [...this.blades, ...this.ropes]) s.m.removeFromParent();
    this.strikes = [];
    this.blades = [];
    this.ropes = [];
    this.solids.length = 0;
  }

  /** Builds one of everything out of sight, so the graphics card prepares it before the fight. */
  sample() {
    const g = new THREE.Group();
    for (const kind of ['shield', 'turret', 'mine', 'drum', 'bug', 'lock', 'fire', 'mire', 'blizzard', 'smoke', 'wall']) for (const skin of kind === 'wall' ? ['steel', 'ice'] : ['']) {
      const o = this.build(kind, OWN, false, 0, skin);
      if (kind !== 'smoke') relight(o, new Light(), new Map());
      g.add(o);
    }
    return g;
  }

  private build(kind: string, color: number, hostile: boolean, yaw: number, skin = '') {
    const obj = new THREE.Group(), lamp = lampOf(color);
    const patch = (r: number, k: 'mud' | 'snow' | 'burn') => {
      const s = new THREE.Mesh(new THREE.CircleGeometry(r, 40), patchMat(k));
      s.rotation.x = -Math.PI / 2;
      s.position.y = 0.035;
      s.renderOrder = 59;
      s.name = 'patch';
      obj.add(s);
    };
    if (kind === 'shield') {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(SHIELD.w, SHIELD.h), shieldMat(color, hostile ? 1 : 0.2)), base = new THREE.Group();
      s.position.y = SHIELD.h / 2;
      s.renderOrder = 63;
      box(base, dark, SHIELD.w, 0.08, 0.16, { y: 0.04 }, 0.02);
      for (const x of [-1, 1]) box(base, gun, 0.12, 0.3, 0.2, { x: x * SHIELD.w / 2, y: 0.15 }, 0.03);
      obj.add(s, bake(base));
      obj.rotation.y = yaw;
    }
    if (kind === 'wall') {
      const g = new THREE.Group(), n = 5, w = WALL.w / n;
      if (skin === 'ice') {
        for (let i = 0; i < 9; i++) {
          const x = (i / 8 - 0.5) * (WALL.w - 0.5), h = WALL.h * (0.82 + ((i * 37) % 10) / 34), c = cyl(g, ice, 0.36, 0.2, h, { x, y: h / 2, z: (i % 2 ? 1 : -1) * 0.06, rz: ((i * 53) % 9 - 4) * 0.014 }, 6);
          c.scale.z = 0.72;
        }
        box(g, ice, WALL.w, WALL.h * 0.9, WALL.t * 0.7, { y: WALL.h * 0.45 }, 0.06);
      } else {
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * w;
          box(g, steel, w - 0.03, WALL.h, WALL.t * 0.72, { x, y: WALL.h / 2 }, 0.04);
          for (const s of [-1, 1]) { box(g, gun, w - 0.24, WALL.h * 0.36, 0.06, { x, y: WALL.h * 0.68, z: s * WALL.t * 0.37 }, 0.02); box(g, gun, w - 0.24, WALL.h * 0.3, 0.06, { x, y: WALL.h * 0.26, z: s * WALL.t * 0.37 }, 0.02); }
        }
        box(g, dark, WALL.w + 0.04, 0.16, WALL.t, { y: 0.08 }, 0.03);
        box(g, yellow, WALL.w + 0.04, 0.1, WALL.t * 0.84, { y: WALL.h - 0.05 }, 0.02);
      }
      for (const s of [-1, 1]) box(g, lamp, WALL.w - 0.3, 0.05, 0.03, { y: WALL.h * 0.47, z: s * WALL.t * 0.46 }, 0.01);
      obj.add(bake(g));
      if (Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw))) obj.rotation.y = Math.PI / 2;
    }
    if (kind === 'turret') {
      const base = new THREE.Group(), head = new THREE.Group();
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; cyl(base, gun, 0.03, 0.022, 0.62, { x: Math.sin(a) * 0.17, y: 0.28, z: Math.cos(a) * 0.17, rx: Math.cos(a) * -0.6, rz: Math.sin(a) * 0.6 }, 8); }
      cyl(base, dark, 0.09, 0.07, 0.24, { y: 0.62 });
      box(head, yellow, 0.26, 0.2, 0.34, {}, 0.04);
      box(head, dark, 0.28, 0.08, 0.2, { y: 0.02, z: 0.02 }, 0.02);
      for (const x of [-0.07, 0.07]) cyl(head, gun, 0.022, 0.022, 0.42, { x, y: -0.02, z: -0.32, rx: Math.PI / 2 }, 10);
      box(head, lamp, 0.16, 0.04, 0.02, { y: 0.07, z: -0.175 }, 0.005);
      box(head, lamp, 0.16, 0.03, 0.02, { y: 0.07, z: 0.175 }, 0.005);
      box(head, olive, 0.12, 0.16, 0.18, { x: 0.18, y: -0.02 }, 0.02);
      head.position.y = 0.93;
      head.rotation.y = yaw;
      head.name = 'head';
      obj.add(bake(base), bake(head));
    }
    if (kind === 'mine') {
      const g = new THREE.Group();
      cyl(g, olive, 0.19, 0.16, 0.06, { y: 0.03 }, 20);
      cyl(g, dark, 0.08, 0.08, 0.05, { y: 0.06 }, 16);
      const l = ball(g, lamp, 0.03, { y: 0.09 });
      l.name = 'lamp';
      l.userData.keep = true;
      obj.add(bake(g));
    }
    if (kind === 'drum') {
      const g = new THREE.Group();
      cyl(g, bronze, 0.3, 0.36, 0.5, { y: 0.42 }, 24);
      cyl(g, hide, 0.35, 0.35, 0.03, { y: 0.685 }, 24);
      for (const y of [0.2, 0.44, 0.66]) torus(g, bronze, y > 0.6 ? 0.365 : y > 0.4 ? 0.335 : 0.31, 0.022, { y, rx: Math.PI / 2 });
      torus(g, lamp, 0.35, 0.014, { y: 0.55, rx: Math.PI / 2 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; cyl(g, dark, 0.03, 0.03, 0.2, { x: Math.cos(a) * 0.26, y: 0.1, z: Math.sin(a) * 0.26 }, 8); }
      obj.add(bake(g));
    }
    if (kind === 'lock') {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.78; box(g, gun, 0.07, 1, 0.12, { x: Math.cos(a) * 0.3, y: 0.46, z: Math.sin(a) * 0.3, ry: -a, rz: 0.26 }, 0.02); }
      cyl(g, dark, 0.34, 0.26, 0.12, { y: 0.06 }, 12);
      cyl(g, yellow, 0.2, 0.2, 0.08, { y: 0.95 }, 12);
      const orb = ball(g, orbOf(color), 0.15, { y: 1.18 });
      orb.name = 'lamp';
      orb.userData.keep = true;
      obj.add(bake(g));
    }
    if (kind === 'bug') {
      const g = new THREE.Group();
      ball(g, yellow, 0.2, { y: 0.27, s: [0.85, 0.6, 1.2] });
      box(g, dark, 0.2, 0.12, 0.14, { y: 0.25, z: -0.24 }, 0.03);
      box(g, lamp, 0.14, 0.04, 0.02, { y: 0.27, z: -0.315 }, 0.005);
      box(g, lamp, 0.03, 0.02, 0.3, { y: 0.39 }, 0.005);
      obj.add(bake(g));
      for (let i = 0; i < 6; i++) {
        const leg = new THREE.Group(), s = i < 3 ? 1 : -1;
        cyl(leg, gun, 0.02, 0.014, 0.24, { x: s * 0.1, y: 0.03, rz: s * -1.1 }, 6);
        cyl(leg, gun, 0.012, 0.02, 0.3, { x: s * 0.23, y: -0.06, rz: s * 0.35 }, 6);
        leg.position.set(s * 0.12, 0.22, ((i % 3) - 1) * 0.17);
        leg.name = `leg${i}`;
        obj.add(bake(leg));
      }
      obj.rotation.y = yaw;
    }
    if (kind === 'fire') patch(FIRE.radius, 'burn');
    if (kind === 'mire') patch(MIRE.radius, 'mud');
    if (kind === 'blizzard') patch(BLIZZARD.radius, 'snow');
    if (kind === 'smoke') obj.add(smokeMesh(this.puff));
    return obj;
  }

  add(m: Msg, hostile: boolean) {
    const e = m.e, obj = this.build(e.kind, hostile ? FOE : OWN, hostile, e.yaw, e.skin), light = new Light();
    if (e.kind !== 'smoke') relight(obj, light, new Map());
    obj.position.set(e.x, e.y, e.z);
    this.scene.add(obj);
    const ent: Ent = { ...e, obj, born: this.now(), hostile, light, beat: 0 };
    if (e.kind === 'wall') { ent.box = wallBox(e.x, e.y, e.z, e.yaw, WALL); this.solids.push(ent.box); }
    this.ents.set(e.id, ent);
    this.shine(ent);
    obj.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.layers.enable(2); });
  }
  private shine(e: Ent) {
    const p = this.world.probe(e.x, e.y + 0.8, e.z, this.probe);
    e.light?.set(p);
    e.obj.traverse((o) => { const u = o.userData.u ?? (o.name === 'patch' && ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms); if (u) u.lum.value.copy(p.side).lerp(p.up, 0.5).multiplyScalar(e.kind === 'smoke' ? 0.6 : 1); });
  }

  /** fx: 0 it ran out, 1 it was destroyed, 2 it went off. */
  remove(id: number, fx: number) {
    const e = this.ents.get(id);
    if (!e) return;
    e.obj.removeFromParent();
    e.obj.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry !== quad && o.geometry !== core) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    if (e.box) { const i = this.solids.indexOf(e.box); if (i >= 0) this.solids.splice(i, 1); }
    this.ents.delete(id);
    if (!fx) return;
    const at: V3 = [e.x, e.y + 0.8, e.z];
    if (e.kind === 'wall') { for (let i = 0; i < 4; i++) this.fx.strike([e.x + (Math.random() - 0.5) * 3, e.y + 1 + Math.random(), e.z + (Math.random() - 0.5) * 3], e.skin === 'ice' ? 0xbfeaff : 0xffc27a, 16); } else this.fx.strike(at, 0x80d0ff, 34);
    this.fx.light(at, 0x80c8ff, 40, 9);
    if (fx === 2) { this.fx.ring([e.x, e.y + 0.4, e.z], e.hostile ? FOE : OWN, LOCK.radius, 0.9); this.fx.ring([e.x, e.y + 1.4, e.z], 0xffffff, LOCK.radius * 0.8, 0.7); }
  }
  /** New places for the things that walk. */
  move(list: number[][]) {
    for (const [id, x, y, z, yaw] of list) { const e = this.ents.get(id); if (e) Object.assign(e, { x, y, z, yaw }); }
  }
  /** Lights a shield up where it was struck. */
  shieldHit() {
    for (const e of this.ents.values()) if (e.kind === 'shield') ((e.obj.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.hit.value = 1;
  }
  aimTurret(id: number, to: number[]) {
    const e = this.ents.get(id), h = e?.obj.getObjectByName('head');
    if (!e || !h) return null;
    h.rotation.y = Math.atan2(-(to[0] - e.x), -(to[2] - e.z));
    return new THREE.Vector3(e.x - Math.sin(h.rotation.y) * 0.55, e.y + 0.92, e.z - Math.cos(h.rotation.y) * 0.55);
  }

  launch(m: Msg) {
    const g = new THREE.Group();
    if (m.kind === 'nade') { ball(g, olive, 0.07, { s: [1, 1.2, 1] }); cyl(g, gun, 0.024, 0.02, 0.05, { y: 0.09 }); }
    else if (m.kind === 'rocket') { cyl(g, olive, 0.06, 0.06, 0.4, { rx: Math.PI / 2 }); cyl(g, hot, 0.065, 0.01, 0.14, { z: -0.27, rx: -Math.PI / 2 }); }
    else if (m.kind === 'molotov') { cyl(g, bronze, 0.05, 0.045, 0.18); ball(g, hot, 0.05, { y: 0.14 }); }
    else if (m.kind === 'smoke' || m.kind === 'flash') { cyl(g, m.kind === 'flash' ? steel : gun, 0.04, 0.04, 0.16); if (m.kind === 'flash') ball(g, lampOf(0xffffff), 0.03, { y: 0.1 }); }
    else if (m.kind === 'mire') ball(g, olive, 0.1, { s: [1, 0.85, 1] });
    else if (m.kind === 'daze') { ball(g, lampOf(0xff6ab0), 0.09); torus(g, gun, 0.13, 0.014); }
    else ball(g, hot, 0.06);
    g.position.set(m.p[0], m.p[1], m.p[2]);
    this.scene.add(g);
    this.shots.set(m.id, { id: m.id, kind: m.kind, p: [...m.p], v: [...m.v], at: this.now(), steps: 0, obj: g });
  }
  land(id: number) {
    const s = this.shots.get(id);
    if (!s) return;
    s.obj.removeFromParent();
    s.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.shots.delete(id);
  }

  /** A homing blade. to is asked every frame, since targets keep moving. */
  blade(from: V3, to: () => THREE.Vector3, ms: number, color: number) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.renderOrder = 64;
    this.scene.add(m);
    this.blades.push({ m, from: new THREE.Vector3(...from), to, t: 0, d: Math.max(0.08, ms / 1000) });
  }
  rope(a: () => THREE.Vector3, b: V3, ms: number, color: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6) }));
    this.scene.add(m);
    this.ropes.push({ m, a, b: new THREE.Vector3(...b), until: this.now() + ms });
  }

  strike(m: Msg, hostile: boolean) {
    const g = new THREE.Group(), tint = new THREE.MeshBasicMaterial({ color: new THREE.Color(hostile ? FOE : OWN).multiplyScalar(2.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.5, 48), tint), dot = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.5, 24), tint);
    ring.rotation.x = dot.rotation.x = -Math.PI / 2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 40, 8, 1, true), tint);
    beam.position.y = 20;
    g.add(ring, dot, beam);
    for (const o of g.children) o.renderOrder = 63;
    g.position.set(m.x, m.y + 0.08, m.z);
    this.scene.add(g);
    this.strikes.push({ g, until: this.now() + m.dur });
  }

  /** How deep a point is inside smoke, 0..1. */
  smokeAt(p: { x: number; y: number; z: number }) {
    let k = 0;
    for (const e of this.ents.values()) {
      if (e.kind !== 'smoke') continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y - 1.3, p.z - e.z), age = (this.now() - e.born) / 1000, left = (e.until - this.now()) / 1000;
      k = Math.max(k, Math.min(1, Math.max(0, (SMOKE.radius * 1.05 - d) / 1.2)) * Math.min(1, age * 1.6) * Math.min(1, Math.max(0, left)));
    }
    return k;
  }
  /** Whether smoke stands between two points. */
  hidden(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a), l = d.lengthSq() || 1;
    for (const e of this.ents.values()) {
      if (e.kind !== 'smoke') continue;
      const c = new THREE.Vector3(e.x, e.y + 1.4, e.z).sub(a), t = Math.max(0, Math.min(1, c.dot(d) / l));
      if (c.addScaledVector(d, -t).length() < SMOKE.radius * 0.8) return true;
    }
    return false;
  }
  /** Inside a snow storm, 0..1. */
  snowAt(p: { x: number; z: number }) {
    let k = 0;
    for (const e of this.ents.values()) if (e.kind === 'blizzard') k = Math.max(k, Math.min(1, Math.max(0, (BLIZZARD.radius - Math.hypot(p.x - e.x, p.z - e.z)) / 2)));
    return k;
  }

  update(dt: number, t: number, onBeat: (kind: string, at: { x: number; y: number; z: number }) => void) {
    const now = this.now(), { fx } = this;
    for (const e of this.ents.values()) {
      const age = (now - e.born) / 1000, left = (e.until - now) / 1000, patch = e.obj.getObjectByName('patch') as THREE.Mesh | undefined;
      if (patch) { const u = (patch.material as THREE.ShaderMaterial).uniforms; u.t.value = t; u.k.value = Math.min(1, age * 3) * Math.min(1, Math.max(0.01, left * 1.5)); }
      if (e.kind === 'shield') {
        const u = ((e.obj.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
        u.t.value = t;
        u.hit.value *= Math.exp(-8 * dt);
        u.k.value = Math.min(1, age * 4) * (left < 1.5 ? 0.55 + 0.45 * Math.sin(t * 26) : 1);
      }
      if (e.kind === 'wall') e.obj.scale.y = 1 - (1 - Math.min(1, age * 4)) ** 3;
      if (e.kind === 'mine') e.obj.getObjectByName('lamp')!.visible = Math.sin(t * 9) > (age < 0.9 ? -0.4 : 0.55);
      if (e.kind === 'lock') {
        const l = e.obj.getObjectByName('lamp')!, hurry = 1 + age * 1.6;
        l.position.y = 1.18 + Math.sin(t * 3) * 0.04;
        l.scale.setScalar(0.85 + 0.35 * Math.abs(Math.sin(age * hurry * 3)));
        if (age > e.beat) { e.beat = age + Math.max(0.16, 0.7 - age * 0.16); onBeat('lock', e); fx.ring([e.x, e.y, e.z], e.hostile ? FOE : OWN, LOCK.radius, 0.7); }
      }
      if (e.kind === 'drum' && age > e.beat) { e.beat = age + 1; onBeat('drum', e); fx.ring([e.x, e.y, e.z], e.hostile ? FOE : 0x4ff0b0, DRUM.radius, 0.9); }
      if (e.kind === 'bug') {
        const o = e.obj.position, k = 1 - Math.exp(-16 * dt), moved = Math.hypot(e.x - o.x, e.z - o.z);
        o.lerp(new THREE.Vector3(e.x, e.y, e.z), k);
        e.obj.rotation.y += Math.atan2(Math.sin(e.yaw - e.obj.rotation.y), Math.cos(e.yaw - e.obj.rotation.y)) * k;
        if (moved > 0.02) for (let i = 0; i < 6; i++) { const l = e.obj.getObjectByName(`leg${i}`)!; l.rotation.y = Math.sin(t * 28 + i * 2.1) * 0.5; l.position.y = 0.22 + Math.max(0, Math.cos(t * 28 + i * 2.1)) * 0.05; }
        this.shine(e);
        if (age > e.beat) { e.beat = age + 0.16; onBeat('bug', e); }
      }
      if (e.kind === 'smoke') { const u = e.obj.children[0].userData.u; u.t.value = t; u.k.value = Math.min(1, age * 1.8); u.a.value = Math.min(1, Math.max(0, left)); e.obj.children[0].children[0].scale.setScalar(1).multiply(BODY).multiplyScalar(Math.min(1, age * 1.8)); }
      if (e.kind === 'mire' && Math.random() < dt * 12) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * MIRE.radius * 0.8; fx.spark({ x: e.x + Math.cos(a) * r, y: e.y + 0.08, z: e.z + Math.sin(a) * r, vy: 0.5, max: 0.7, size: 0.12, grow: 0.2, r: 0.3, g: 0.34, b: 0.12, a: 0.7 }); }
      if (e.kind === 'blizzard') for (let i = 0; i < 190 * dt; i++) {
        const a = Math.random() * 7, r = Math.sqrt(Math.random()) * BLIZZARD.radius;
        fx.spark({ x: e.x + Math.cos(a) * r, y: e.y + 1 + Math.random() * 5, z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 5 - 1, vy: -2.5, vz: Math.cos(a) * 5, max: 0.8, size: 0.07 + Math.random() * 0.06, r: 1.5, g: 1.8, b: 2.1, a: 0.85, add: 0.4 });
        if (i % 6 === 0) fx.spark({ x: e.x + Math.cos(a) * r, y: e.y + Math.random() * 3, z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 3, vz: Math.cos(a) * 3, max: 0.9, size: 1.6, grow: 1, r: 0.75, g: 0.86, b: 0.95, a: 0.16 });
      }
      if (e.kind === 'fire') {
        for (let i = 0; i < 90 * dt; i++) {
          const a = Math.random() * 7, r = Math.sqrt(Math.random()) * FIRE.radius;
          fx.spark({ x: e.x + Math.cos(a) * r, y: e.y + 0.1, z: e.z + Math.sin(a) * r, vy: 1.4 + Math.random() * 1.8, max: 0.35 + Math.random() * 0.45, size: 0.7, grow: -0.7, r: 1.9, g: 0.5, b: 0.07, a: 0.75 * Math.min(1, left + 0.2), add: 0.85 });
        }
        if (Math.random() < dt * 9) fx.spark({ x: e.x, y: e.y + 1, z: e.z, vy: 1.5, max: 1.5, size: 0.9, grow: 1, r: 0.1, g: 0.1, b: 0.1, a: 0.35 });
        if (Math.random() < dt * 14) fx.light([e.x, e.y + 0.8, e.z], 0xff7a28, 22, 5);
      }
    }
    for (const s of this.shots.values()) {
      const c = PROJ[s.kind], due = Math.floor((now - s.at) / 1000 / NADE_DT);
      let n = 0;
      while (s.steps < due && n++ < 30) {
        const hit = stepNade(s as unknown as { p: number[]; v: number[] }, c.grav);
        s.steps++;
        // Impact rounds wait at the point of contact for the server's explosion.
        if (hit && c.impact) { s.steps = Infinity; break; }
      }
      s.obj.position.set(s.p[0], s.p[1], s.p[2]);
      if (s.kind === 'rocket') s.obj.lookAt(s.p[0] + s.v[0], s.p[1] + s.v[1], s.p[2] + s.v[2]);
      else { s.obj.rotation.x += dt * 9; s.obj.rotation.z += dt * 5; }
      const [count, size, life, r, g, b, add] = TRAIL[s.kind] ?? [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < count; i++) fx.spark({ x: s.p[0], y: s.p[1], z: s.p[2], vx: Math.random() - 0.5, vy: Math.random() * 0.6, vz: Math.random() - 0.5, max: life, size, grow: 0.8, r, g, b, a: 0.45, add });
    }
    this.strikes = this.strikes.filter((s) => {
      s.g.children[1].scale.setScalar(1 + ((t * 2) % 1) * 7);
      s.g.rotation.y += dt;
      if (now < s.until) return true;
      s.g.removeFromParent();
      return false;
    });
    this.blades = this.blades.filter((b) => {
      b.t += dt / b.d;
      const to = b.to(), k = Math.min(1, b.t), arc = Math.sin(k * Math.PI) * 0.6;
      if (b.t >= 1) { b.m.removeFromParent(); b.m.geometry.dispose(); fx.strike(to.toArray() as V3, 0x9fd0ff, 12); return false; }
      b.m.position.copy(b.from).lerp(to, k);
      b.m.position.y += arc;
      b.m.lookAt(to);
      fx.spark({ x: b.m.position.x, y: b.m.position.y, z: b.m.position.z, max: 0.22, size: 0.16, r: 0.5, g: 1.2, b: 2.4, a: 0.7, add: 1 });
      return true;
    });
    this.ropes = this.ropes.filter((r) => {
      if (now > r.until) { r.m.removeFromParent(); r.m.geometry.dispose(); return false; }
      const a = r.a(), l = a.distanceTo(r.b);
      r.m.position.copy(a).lerp(r.b, 0.5);
      r.m.lookAt(r.b);
      r.m.scale.z = Math.max(0.01, l);
      return true;
    });
  }
}
const BODY = new THREE.Vector3(SMOKE.radius * 0.84, 2.3, SMOKE.radius * 0.84);
/** Sparks per frame, size, life, colour and glow of what flies. */
const TRAIL: Record<string, number[]> = {
  rocket: [3, 0.36, 0.5, 2, 0.9, 0.35, 0.7], shell: [2, 0.26, 0.4, 2, 0.8, 0.3, 0.7], frag: [2, 0.12, 0.3, 2, 0.9, 0.35, 0.7], molotov: [2, 0.2, 0.4, 2, 0.9, 0.35, 0.7],
  smoke: [1, 0.2, 0.4, 0.7, 0.7, 0.7, 0], mire: [1, 0.18, 0.4, 0.3, 0.34, 0.12, 0], flash: [1, 0.12, 0.3, 2, 2, 2.2, 1], daze: [2, 0.16, 0.35, 2.2, 0.7, 1.4, 1],
};
