import * as THREE from 'three';
import { BLIZZARD, DISC, DRILL, DRUM, FIRE, FOE, ORB, PROJ, SANCTUM, SHIELD, SMOKE, THORNS, WIRE } from '../core/defs';
import { blade } from '../weapons/blades';
import { add, ball, bake, box, cyl, plate, torus } from './geo';
import { bloom } from './growths';
import { face, inkOf } from './sound';
import { drumhead, puffs } from './textures';
import { inkFront } from './waves';
import { driftMat, flames, patchMat, rangeMat, stormMat, type Ground } from './zones';

/** What everything thrown or deployed looks like. things.ts puts these on the field, living.ts moves them. */
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const gun = std({ color: 0x4a5157, metalness: 0.6, roughness: 0.42 });
const dark = std({ color: 0x24282b, roughness: 0.7 });
const yellow = std({ color: 0xe0a91e, roughness: 0.5 });
const olive = std({ color: 0x5a6740, roughness: 0.6, metalness: 0.2 });
const steel = std({ color: 0x8a939a, metalness: 0.55, roughness: 0.5 });
const bronze = std({ color: 0xb8803a, metalness: 0.75, roughness: 0.38 });
const hide = std({ color: 0xe6d3ae, roughness: 0.75 });
const wood = std({ color: 0x8e3a22, roughness: 0.75 });
const down = std({ color: 0xcfe0a8, roughness: 0.7 });
const vine = std({ color: 0x35583a, roughness: 0.6 });
const bark = std({ color: 0x3c2438, roughness: 0.55 });
const thorn = std({ color: 0xc94f7c, roughness: 0.4, metalness: 0.2, emissive: 0x7a1f42, emissiveIntensity: 0.5 });
const ice = std({ color: 0x7cc4ec, roughness: 0.25, flatShading: true, emissive: 0x1c5f90, emissiveIntensity: 0.45 });
const frost = std({ color: 0xe4f6ff, roughness: 0.3, flatShading: true, emissive: 0x4a90b8, emissiveIntensity: 0.3 });
const red = std({ color: 0xb8341f, roughness: 0.45, metalness: 0.25 });
const plume = std({ color: 0x2f6fc0, roughness: 0.55 });
const quill = std({ color: 0xe8f4ff, roughness: 0.5, emissive: 0x5aa8e8, emissiveIntensity: 0.35 });
const rock = std({ color: 0x4a3a34, roughness: 0.95, flatShading: true });
const lava = std({ color: 0x140300, emissive: 0xff5a14, emissiveIntensity: 3.2 });
const hot = std({ color: 0, emissive: 0xff7a2a, emissiveIntensity: 4 });
const lampOf = (() => { const m = new Map<number, THREE.MeshStandardMaterial>(); return (c: number) => m.get(c) ?? (m.set(c, std({ color: 0, emissive: c, emissiveIntensity: 3 })), m.get(c)!); })();

const gem = std({ color: 0xf2a51c, roughness: 0.2, metalness: 0.3, flatShading: true, emissive: 0xc26a08, emissiveIntensity: 0.45 });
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

const HAZE = 0xe2f4ff;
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
let map: THREE.Texture;
function smokeMesh() {
  const u = { map: { value: (map ??= puffs()) }, tint: { value: new THREE.Color(HAZE) }, t: { value: 0 }, k: { value: 0 }, a: { value: 1 }, lum: { value: new THREE.Color(0.6, 0.6, 0.6) } }, g = new THREE.Group();
  const wisps = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float t, k; varying vec2 v; varying float up;
      void main(){ vec3 c = seed.xyz * k; c.y += sin(t * .6 + seed.w * 9.) * .12; vec4 p = modelViewMatrix * vec4(c, 1.); float r = seed.w * 6. + t * (fract(seed.w * 7.) - .5) * .3, s = 1. + 3. * k;
        p.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * s; v = uv; up = seed.y / 3.; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; uniform float a, k; uniform vec3 lum, tint; varying vec2 v; varying float up; void main(){ float d = texture2D(map, v).g, o = smoothstep(.2, .34, d) * .9 * a * k; if (o < .01) discard; gl_FragColor = vec4(lum * tint * (.7 + up * .45 + step(.62, d) * .16 + (v.y - .5) * .3), o); ${LIGHTEN} }`,
  })), body = new THREE.Mesh(core, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.FrontSide,
    vertexShader: 'varying vec3 n, e; varying float up; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; up = normal.y; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float a, k; uniform vec3 lum, tint; varying vec3 n, e; varying float up; void main(){ float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(lum * tint * (.92 + up * .2), smoothstep(.12, .62, f) * a * k); ${LIGHTEN} }`,
  }));
  wisps.frustumCulled = false;
  body.scale.set(SMOKE.radius * 0.84, 2.3, SMOKE.radius * 0.84);
  body.position.y = 1.3;
  body.renderOrder = 64;
  wisps.renderOrder = 65;
  g.add(body, wisps);
  g.userData.u = u;
  return g;
}


type V3 = [number, number, number];
/** normal: which way the surface faces something sticks to. to: for a drill, where the fire comes out, seen from the drill. */
export interface Look { color: number; lamp: THREE.Material; hostile: boolean; mine: boolean; yaw: number; span: [number, number]; normal: V3; to: V3 }

/** A circle on the ground in the colour of its side. */
function range(o: THREE.Object3D, color: number, r: number, at: V3 = [0, 0, 0]) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), rangeMat(color, r));
  s.rotation.x = -Math.PI / 2;
  s.position.set(at[0], at[1] + 0.04, at[2]);
  s.renderOrder = 60;
  s.name = 'range';
  o.add(s);
}
function patch(o: THREE.Object3D, r: number, k: Ground) {
  const s = new THREE.Mesh(new THREE.CircleGeometry(r, 40), patchMat(k));
  s.rotation.x = -Math.PI / 2;
  s.position.y = 0.035;
  s.renderOrder = 59;
  s.name = 'patch';
  o.add(s);
}

/** A tube along a curve that runs out to a point. */
function whip(curve: THREE.Curve<THREE.Vector3>, steps: number, thick: number) {
  const g = new THREE.TubeGeometry(curve, steps, thick, 6), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = Math.floor(i / 7) / steps;
    curve.getPointAt(k, c);
    v.fromBufferAttribute(p, i).sub(c).multiplyScalar(1 - k * 0.8).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
/** Grown once, before the fight: far too many parts to put together while somebody is watching. */
let brambles: THREE.Object3D | undefined;
/** Brambles that sprawl from the middle in arches, thorns all the way along. */
function briar() {
  const g = new THREE.Group(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), VINES = 24, THORNS_EACH = 15;
  for (let i = 0; i < VINES; i++) {
    const a = i * 2.4, far = THORNS.radius * (0.55 + ((i * 7) % 10) * 0.045), bend = (i % 2 ? 1 : -1) * (0.35 + (i % 3) * 0.3), high = 0.22 + ((i * 7) % 5) * 0.11;
    const curve = new THREE.CatmullRomCurve3([0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map((k, n) => {
      const r = 0.15 + far * k, b = a + bend * k * k + (n % 2 ? 0.16 : -0.16) * (1 - k * 0.6);
      return new THREE.Vector3(Math.cos(b) * r, n % 2 ? high * (1.15 - k * 0.7) : 0.02, Math.sin(b) * r);
    }));
    add(g, whip(curve, 30, 0.03 + (i % 3) * 0.006), i % 4 ? vine : bark);
    for (let n = 1; n <= THORNS_EACH; n++) {
      const k = n / (THORNS_EACH + 1), p = curve.getPointAt(k), turn = n * 2.4, long = 0.2 - k * 0.1;
      const out = side.copy(curve.getTangentAt(k)).cross(up).normalize().multiplyScalar(Math.cos(turn)).addScaledVector(up, 0.35 + Math.abs(Math.sin(turn))).normalize();
      add(g, new THREE.ConeGeometry(0.022, long, 4), n % 3 ? bark : thorn, { x: p.x + out.x * long * 0.45, y: p.y + out.y * long * 0.45, z: p.z + out.z * long * 0.45 }).quaternion.setFromUnitVectors(up, out);
    }
  }
  return bake(g);
}

const BUILD: Record<string, (o: THREE.Group, l: Look) => void> = {
  shield(o, { color, hostile, yaw }) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(SHIELD.w, SHIELD.h), shieldMat(color, hostile ? 1 : 0.34)), base = new THREE.Group();
    s.position.y = SHIELD.h / 2;
    s.renderOrder = 63;
    box(base, dark, SHIELD.w, 0.08, 0.16, { y: 0.04 }, 0.02);
    for (const x of [-1, 1]) box(base, gun, 0.12, 0.3, 0.2, { x: x * SHIELD.w / 2, y: 0.15 }, 0.03);
    o.add(s, bake(base));
    o.rotation.y = yaw;
  },
  turret(o, { color, lamp, yaw }) {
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
    o.add(bake(base), bake(head));
    range(o, color, 0.7);
  },
  wire(o, { color, lamp, hostile, yaw, span }) {
    const g = new THREE.Group(), [l, r] = span, y = WIRE.high;
    const line = new THREE.Mesh(new THREE.BoxGeometry(l + r, hostile ? 0.014 : 0.026, hostile ? 0.014 : 0.026), new THREE.MeshBasicMaterial({ color: new THREE.Color(hostile ? FOE : color).multiplyScalar(hostile ? 1.3 : 1.9), transparent: true, depthWrite: false }));
    line.position.set((r - l) / 2, y, 0);
    line.name = 'line';
    for (const [x, k] of [[-l, l], [r, r]]) {
      const s = Math.sign(x);
      // With no wall within reach the end is held by a stake.
      if (k >= WIRE.span) cyl(g, olive, 0.016, 0.022, y + 0.08, { x, y: (y + 0.08) / 2 }, 8);
      box(g, olive, 0.07, 0.17, 0.13, { x: x - s * 0.035, y }, 0.016);
      box(g, hostile ? dark : lamp, 0.03, 0.06, 0.07, { x: x - s * 0.075, y }, 0.006);
    }
    o.add(bake(g), line);
    o.rotation.y = yaw;
  },
  gloom(o, { yaw }) { o.add(inkFront()); o.rotation.y = yaw; },
  drum(o, { hostile }) {
    const g = new THREE.Group(), body = new THREE.Group(), ink = inkOf(hostile);
    // A bulging shoulder, a narrow waist and a flared foot, like the drums of Dong Son.
    add(g, new THREE.LatheGeometry([[0.34, 0], [0.33, 0.05], [0.27, 0.2], [0.25, 0.36], [0.27, 0.42], [0.355, 0.5], [0.37, 0.58], [0.35, 0.66], [0.38, 0.69], [0.38, 0.72], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)), 28), bronze);
    for (const [r, y] of [[0.345, 0.03], [0.272, 0.22], [0.258, 0.34], [0.374, 0.55]]) torus(g, dark, r, 0.008, { y, rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; torus(g, bronze, 0.07, 0.016, { x: Math.cos(a) * 0.31, y: 0.44, z: Math.sin(a) * 0.31, ry: -a }); }
    const head = new THREE.Mesh(new THREE.CircleGeometry(0.37, 40), std({ color: 0x9a6a2c, metalness: 0.6, roughness: 0.4, emissive: ink.tone, emissiveIntensity: 2.4, emissiveMap: drumhead() }));
    head.rotation.x = -Math.PI / 2;
    head.position.y = 0.724;
    body.add(bake(g), head);
    o.add(body, face(ink, DRUM.radius));
  },
  lock(o, { color }) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.78; box(g, gun, 0.07, 1, 0.12, { x: Math.cos(a) * 0.3, y: 0.46, z: Math.sin(a) * 0.3, ry: -a, rz: 0.26 }, 0.02); }
    cyl(g, dark, 0.34, 0.26, 0.12, { y: 0.06 }, 12);
    cyl(g, yellow, 0.2, 0.2, 0.08, { y: 0.95 }, 12);
    const orb = ball(g, orbOf(color), 0.15, { y: 1.18 });
    orb.name = 'lamp';
    orb.userData.keep = true;
    o.add(bake(g));
    range(o, color, 1.2);
  },
  bug(o, { lamp, yaw }) {
    const g = new THREE.Group();
    ball(g, yellow, 0.2, { y: 0.27, s: [0.85, 0.6, 1.2] });
    box(g, dark, 0.2, 0.12, 0.14, { y: 0.25, z: -0.24 }, 0.03);
    box(g, lamp, 0.14, 0.04, 0.02, { y: 0.27, z: -0.315 }, 0.005);
    box(g, lamp, 0.03, 0.02, 0.3, { y: 0.39 }, 0.005);
    o.add(bake(g));
    for (let i = 0; i < 6; i++) {
      const leg = new THREE.Group(), s = i < 3 ? 1 : -1;
      cyl(leg, gun, 0.02, 0.014, 0.24, { x: s * 0.1, y: 0.03, rz: s * -1.1 }, 6);
      cyl(leg, gun, 0.012, 0.02, 0.3, { x: s * 0.23, y: -0.06, rz: s * 0.35 }, 6);
      leg.position.set(s * 0.12, 0.22, ((i % 3) - 1) * 0.17);
      leg.name = `leg${i}`;
      o.add(bake(leg));
    }
    o.rotation.y = yaw;
  },
  owl(o, { color, yaw }) {
    const body = new THREE.Group(), lens = orbOf(color);
    ball(body, olive, 0.2, { y: 0.02, s: [0.9, 1.15, 0.85] });
    ball(body, down, 0.16, { y: -0.02, z: -0.06, s: [0.8, 1, 0.8] });
    ball(body, olive, 0.17, { y: 0.24, s: [1.1, 0.82, 0.95] });
    for (const s of [-1, 1]) {
      torus(body, bronze, 0.072, 0.014, { x: s * 0.075, y: 0.25, z: -0.15 });
      cyl(body, olive, 0.04, 0.005, 0.13, { x: s * 0.12, y: 0.4, rz: s * -0.4 }, 5);
    }
    cyl(body, yellow, 0.026, 0.004, 0.07, { y: 0.19, z: -0.175, rx: -Math.PI / 2 }, 5);
    o.add(bake(body));
    for (const s of [-1, 1]) {
      const eye = ball(o, lens, 0.052, { x: s * 0.075, y: 0.25, z: -0.13 }), wing = new THREE.Group();
      eye.userData.keep = true;
      for (let i = 0; i < 4; i++) box(wing, i % 2 ? down : olive, 0.13, 0.02, 0.32 - i * 0.05, { x: s * (0.09 + i * 0.12), y: 0, z: i * 0.03 }, 0.008);
      wing.position.set(s * 0.15, 0.1, 0.02);
      wing.name = s < 0 ? 'left' : 'right';
      o.add(bake(wing));
    }
    o.scale.setScalar(1.5);
    o.rotation.y = yaw;
  },
  /** A falcon of blue and white, long pointed wings and a fanned tail. */
  hawk(o, { lamp, yaw }) {
    const body = new THREE.Group();
    ball(body, plume, 0.13, { s: [0.85, 0.8, 1.9] });
    ball(body, quill, 0.11, { y: -0.04, z: -0.03, s: [0.8, 0.7, 1.7] });
    ball(body, plume, 0.095, { y: 0.06, z: -0.27, s: [0.95, 0.9, 1.1] });
    cyl(body, yellow, 0.032, 0.004, 0.1, { y: 0.035, z: -0.4, rx: -Math.PI / 2 - 0.3 }, 6);
    for (const s of [-1, 1]) ball(body, lamp, 0.022, { x: s * 0.07, y: 0.085, z: -0.32 });
    for (let i = -2; i < 3; i++) plate(body, i % 2 ? quill : plume, [[-0.03, 0], [0.03, 0], [0.045, 0.34], [0, 0.4], [-0.045, 0.34]], 0.012, { y: 0.01 + Math.abs(i) * 0.006, z: 0.16, rx: Math.PI / 2, rz: i * 0.17 }, 0.002);
    o.add(bake(body));
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      plate(wing, plume, [[0, -0.13], [s * 0.34, -0.2], [s * 0.4, -0.02], [s * 0.3, 0.1], [0, 0.14]], 0.03, { rx: Math.PI / 2 }, 0.006);
      for (let i = 0; i < 6; i++) plate(wing, i % 2 ? plume : quill, [[-0.035, 0], [0.035, 0], [0.03, 0.34 - i * 0.02], [0, 0.42 - i * 0.02], [-0.03, 0.34 - i * 0.02]], 0.012, { x: s * (0.12 + i * 0.07), y: -0.012 - i * 0.002, z: 0.02 - i * 0.025, rx: Math.PI / 2, rz: -s * (0.15 + i * 0.2) }, 0.002);
      box(wing, lamp, 0.26, 0.012, 0.014, { x: s * 0.22, y: 0.02, z: -0.15, ry: s * 0.2 }, 0.003);
      wing.position.set(s * 0.09, 0.05, -0.04);
      wing.name = s < 0 ? 'left' : 'right';
      o.add(bake(wing));
    }
    o.scale.setScalar(1.95);
    o.rotation.y = yaw;
  },
  keg(o, { lamp, yaw }) {
    const g = new THREE.Group();
    cyl(g, wood, 0.36, 0.31, 0.42, { y: 0.66 }, 14);
    cyl(g, wood, 0.31, 0.36, 0.42, { y: 0.24 }, 14);
    for (const [y, r] of [[0.08, 0.325], [0.45, 0.372], [0.82, 0.325]]) torus(g, gun, r, 0.022, { y, rx: Math.PI / 2 });
    cyl(g, dark, 0.27, 0.27, 0.03, { y: 0.875 }, 14);
    cyl(g, hide, 0.012, 0.012, 0.18, { y: 0.96, rz: 0.35 }, 6);
    for (const s of [-1, 1]) { box(g, hot, 0.2, 0.05, 0.02, { y: 0.52, z: s * 0.355 }, 0.005); box(g, hot, 0.1, 0.05, 0.02, { y: 0.6, z: s * 0.35 }, 0.005); }
    torus(g, lamp, 0.28, 0.014, { y: 0.885, rx: Math.PI / 2 });
    o.add(bake(g));
    o.rotation.y = yaw;
  },
  magnet(o, { color, lamp }) {
    const g = new THREE.Group();
    cyl(g, dark, 0.26, 0.32, 0.1, { y: 0.05 }, 12);
    torus(g, bronze, 0.27, 0.05, { y: 0.52 });
    for (const s of [-1, 1]) box(g, lamp, 0.1, 0.16, 0.11, { x: s * 0.2, y: 0.28 }, 0.01);
    g.scale.setScalar(1.6);
    o.add(bake(g));
    range(o, color, PROJ.magnet.radius);
  },
  fire(o) { patch(o, FIRE.radius, 'burn'); o.add(flames()); },
  /** Bites into the wall along +z; the far side shows where the fire will come out. */
  drill(o, { color, to }) {
    const g = new THREE.Group(), bit = new THREE.Group();
    cyl(g, red, 0.15, 0.15, 0.34, { z: -0.36, rx: Math.PI / 2 }, 12);
    cyl(g, dark, 0.11, 0.11, 0.16, { z: -0.6, rx: Math.PI / 2 }, 12);
    for (const z of [-0.5, -0.24]) torus(g, steel, 0.155, 0.02, { z });
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; box(g, steel, 0.05, 0.05, 0.4, { x: Math.cos(a) * 0.24, y: Math.sin(a) * 0.24, z: -0.18, rx: Math.sin(a) * 0.35, ry: -Math.cos(a) * 0.35 }, 0.01); }
    box(g, hot, 0.04, 0.04, 0.24, { y: 0.15, z: -0.36 }, 0.01);
    cyl(bit, steel, 0.1, 0.02, 0.24, { z: -0.06, rx: Math.PI / 2 }, 6);
    for (let i = 0; i < 4; i++) box(bit, hot, 0.2 - i * 0.04, 0.02, 0.02, { z: -0.14 + i * 0.05, rz: i * 0.8 }, 0.004);
    bit.name = 'bit';
    o.add(bake(g), bake(bit));
    range(o, color, DRILL.radius, to);
  },
  /** Clings to a surface with three claws; its rings open while it gathers its charge. */
  disc(o, { normal, lamp }) {
    const g = new THREE.Group(), body = new THREE.Group();
    cyl(body, dark, 0.2, 0.17, 0.07, { y: 0.05 }, 6);
    cyl(body, yellow, 0.21, 0.21, 0.03, { y: 0.075 }, 6);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; box(body, steel, 0.05, 0.05, 0.2, { x: Math.sin(a) * 0.24, y: 0.03, z: Math.cos(a) * 0.24, ry: a, rx: 0.3 }, 0.012); }
    const core = ball(g, lamp, 0.075, { y: 0.12 }), ring = torus(g, lamp, 0.15, 0.014, { y: 0.13, rx: Math.PI / 2 });
    core.name = 'core';
    ring.name = 'ring';
    g.add(bake(body));
    g.position.y = DISC.h / 2;
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...normal));
    o.add(g);
  },
  seed(o, { color, lamp, hostile }) {
    const g = new THREE.Group();
    ball(g, vine, 0.13, { y: 0.1, s: [1, 0.85, 1] });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, t = 0.5 + (i % 3) * 0.35; cyl(g, i % 3 ? vine : thorn, 0.028, 0.002, 0.18, { x: Math.cos(a) * Math.sin(t) * 0.16, y: 0.1 + Math.cos(t) * 0.14, z: Math.sin(a) * Math.sin(t) * 0.16, rz: -Math.cos(a) * t, rx: Math.sin(a) * t }, 5); }
    torus(g, lamp, 0.13, 0.01, { y: 0.1, rx: Math.PI / 2 });
    o.add(bake(g));
    if (!hostile) range(o, color, THORNS.radius);
  },
  thorns(o, { color }) {
    patch(o, THORNS.radius, 'briar');
    const g = (brambles ??= briar()).clone();
    for (const m of g.children) m.userData.shared = true;
    g.name = 'vines';
    o.add(g);
    range(o, color, THORNS.radius);
  },
  /** A spear of ice deep in the ground. The chains are laid out each frame, one for everyone it holds. */
  lance(o, { color, lamp }) {
    const g = new THREE.Group();
    cyl(g, frost, 0.035, 0.08, 1.7, { y: 0.95, rz: 0.1 }, 6);
    cyl(g, ice, 0.1, 0.01, 0.62, { x: -0.115, y: 2.1, rz: 0.1 }, 6);
    for (const s of [-1, 1]) cyl(g, ice, 0.05, 0.005, 0.5, { x: -0.07 + s * 0.17, y: 1.82, rz: 0.1 - s * 0.75 }, 5);
    torus(g, lamp, 0.13, 0.02, { x: -0.03, y: 1.2, rx: Math.PI / 2 });
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.13, h = 0.75 - (i % 4) * 0.13; cyl(g, i % 3 ? ice : frost, 0.11, 0.01, h, { x: Math.cos(a) * r, y: h * 0.42, z: Math.sin(a) * r, rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }, 5); }
    o.add(bake(g));
    range(o, color, PROJ.lance.radius);
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(LINKS, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb8ecff).multiplyScalar(1.5) }));
      c.name = `chain${i}`;
      c.visible = false;
      c.userData.shared = true;
      o.add(c);
    }
  },
  /** A dome of driven snow over frozen ground. */
  blizzard(o, { mine }) {
    patch(o, BLIZZARD.radius, 'snow');
    const dome = new THREE.Mesh(DOME, stormMat(mine ? 0.3 : 1));
    dome.scale.set(BLIZZARD.radius, 7, BLIZZARD.radius);
    dome.renderOrder = 64;
    dome.name = 'dome';
    dome.userData.shared = true;
    o.add(dome);
    const g = new THREE.Group();
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, r = BLIZZARD.radius * (0.93 + ((i * 7) % 5) * 0.012), h = 0.25 + ((i * 31) % 9) * 0.05; cyl(g, i % 3 ? frost : ice, 0.11, 0.01, h, { x: Math.cos(a) * r, y: h * 0.42, z: Math.sin(a) * r, rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35 }, 5); }
    o.add(bake(g));
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.CircleGeometry(BLIZZARD.radius * (1 - i * 0.04), 48), driftMat(i));
      s.rotation.x = -Math.PI / 2;
      s.position.y = 0.16 + i * 0.26;
      s.renderOrder = 61 + i;
      s.name = `drift${i}`;
      o.add(s);
    }
  },
  smoke(o) { o.add(smokeMesh()); },
  /** A lotus as wide as a room, open so far that it hides nobody. */
  sanctum(o, { color }) {
    const flower = bloom();
    flower.scale.set(SANCTUM.radius * 0.72, 0.9, SANCTUM.radius * 0.72);
    o.add(flower);
    range(o, color, SANCTUM.radius);
  },
  /** A small mountain of black rock with fire in its cracks. */
  volcano(o) {
    const g = new THREE.Group(), side: [number, number][] = [[2.5, 0], [2, 0.32], [1.45, 0.75], [0.95, 1.3], [0.62, 1.75], [0.5, 1.72], [0.36, 1.45], [0, 1.4]];
    const cone = add(g, new THREE.LatheGeometry(side.map(([x, y]) => new THREE.Vector2(x, y)), 13), rock).geometry.attributes.position;
    for (let i = 0; i < cone.count; i++) { const k = 1 + Math.sin(cone.getX(i) * 7 + cone.getZ(i) * 9 + cone.getY(i) * 5) * 0.09; cone.setX(i, cone.getX(i) * k); cone.setZ(i, cone.getZ(i) * k); }
    cyl(g, lava, 0.46, 0.4, 0.06, { y: 1.55 }, 12);
    for (let i = 0; i < 7; i++) { const a = i * 0.898 + 0.3, l = 0.9 + (i % 3) * 0.35; box(g, lava, 0.07 + (i % 2) * 0.05, 0.05, l, { x: Math.cos(a) * 1.18, y: 1.06, z: Math.sin(a) * 1.18, ry: Math.PI / 2 - a, rx: 0.78 }, 0.02); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 2.1 + (i % 4) * 0.35; add(g, new THREE.DodecahedronGeometry(0.2 + (i % 3) * 0.1), i % 4 ? rock : lava, { x: Math.cos(a) * r, y: 0.08, z: Math.sin(a) * r, ry: i }); }
    o.add(bake(g));
  },
  /** A cut stone with splinters circling it, above the ring one has to stand in. */
  orb(o) {
    const stone = new THREE.Group(), splinters = new THREE.Group();
    stone.name = 'stone';
    splinters.name = 'splinters';
    add(stone, new THREE.OctahedronGeometry(0.3), gem, { s: [0.78, 1.35, 0.78] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(splinters, new THREE.OctahedronGeometry(0.09), gem, { x: Math.cos(a) * 0.62, y: i % 2 ? 0.12 : -0.12, z: Math.sin(a) * 0.62, s: [0.5, 1.7, 0.5] }); }
    o.add(stone, splinters);
    range(o, 0xffc233, ORB.radius);
  },
};
/** One metre of ice chain, stretched to whatever length is needed. */
const LINKS = (() => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 6; i++) box(g, m, i % 2 ? 0.09 : 0.03, i % 2 ? 0.03 : 0.09, 0.14, { z: (i + 0.5) / 6 }, 0.008);
  return (bake(g).children[0] as THREE.Mesh).geometry;
})();

/** Half a ball, for storms. Shared by all of them. */
const DOME = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);

export const KINDS = Object.keys(BUILD);
export function build(kind: string, look: Omit<Look, 'lamp'>) {
  const o = new THREE.Group();
  BUILD[kind]?.(o, { ...look, lamp: lampOf(look.color) });
  return o;
}

const THROWN: Record<string, (g: THREE.Group) => void> = {
  nade(g) { ball(g, olive, 0.07, { s: [1, 1.2, 1] }); cyl(g, gun, 0.024, 0.02, 0.05, { y: 0.09 }); },
  molotov(g) { cyl(g, bronze, 0.05, 0.045, 0.18); ball(g, hot, 0.05, { y: 0.14 }); },
  flash(g) { cyl(g, steel, 0.04, 0.04, 0.16); ball(g, lampOf(0xffffff), 0.03, { y: 0.1 }); },
  magnet(g) { torus(g, bronze, 0.13, 0.03); for (const s of [-1, 1]) box(g, steel, 0.06, 0.08, 0.06, { x: s * 0.11, y: -0.1 }, 0.01); },
  thorns(g) { ball(g, vine, 0.1); for (let i = 0; i < 6; i++) cyl(g, thorn, 0.02, 0.002, 0.14, { x: Math.cos(i) * 0.1, y: ((i % 3) - 1) * 0.08, z: Math.sin(i) * 0.1, rz: -Math.cos(i) * 1.3, rx: Math.sin(i) * 1.3 }, 5); },
  disc(g) { cyl(g, yellow, 0.2, 0.2, 0.03, {}, 6); cyl(g, dark, 0.15, 0.12, 0.06, {}, 6); torus(g, lampOf(0xffd84a), 0.19, 0.012, { rx: Math.PI / 2 }); },
  lance(g) { cyl(g, frost, 0.05, 0.11, 1.2, { rx: Math.PI / 2 }, 6); cyl(g, ice, 0.12, 0.005, 0.55, { z: 0.85, rx: Math.PI / 2 }, 6); for (let i = 0; i < 3; i++) box(g, ice, 0.36, 0.02, 0.22, { z: -0.5, rz: i * Math.PI / 3 }, 0.006); },
  keg(g) { cyl(g, wood, 0.22, 0.22, 0.5, {}, 12); for (const y of [-0.2, 0, 0.2]) torus(g, gun, 0.225, 0.016, { y, rx: Math.PI / 2 }); box(g, hot, 0.12, 0.05, 0.02, { z: 0.22 }, 0.005); },
  ember(g) { add(g, new THREE.DodecahedronGeometry(0.2), rock); add(g, new THREE.DodecahedronGeometry(0.17), lava, { ry: 0.6, rx: 0.5, s: [1.15, 0.9, 1.15] }); },
  bolt(g) { ball(g, lampOf(0xffc060), 0.09, { s: [0.7, 0.7, 2.6] }); ball(g, lampOf(0xffffff), 0.05, { s: [0.7, 0.7, 3.6] }); },
  rocket(g) {
    cyl(g, red, 0.11, 0.11, 0.62, { rx: Math.PI / 2 });
    cyl(g, steel, 0.11, 0.01, 0.26, { z: 0.44, rx: Math.PI / 2 });
    torus(g, yellow, 0.112, 0.016, { z: 0.24 });
    for (let i = 0; i < 4; i++) box(g, dark, 0.3, 0.02, 0.2, { z: -0.24, rz: i * Math.PI / 4 }, 0.006);
    ball(g, hot, 0.1, { z: -0.36, s: [0.9, 0.9, 1.8] });
  },
};
export const FLYING = Object.keys(THROWN);
export function thrown(kind: string) { const g = new THREE.Group(); THROWN[kind]?.(g); return g; }
let model: THREE.Object3D | null = null;
/** A blade in flight, larger than in the hand so that it can be followed. */
export function flying() { const m = (model ??= blade()).clone(); m.scale.setScalar(2.1); return m; }
/** Geometry that every cloud of smoke uses. */
export const isShared = (g: THREE.BufferGeometry) => g === quad || g === core;
