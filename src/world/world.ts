import * as THREE from 'three';
import { MAPS } from '../../shared/maps.js';
import type { Probe } from '../characters/light';
import { picture } from '../core/files';
import { loadMapData, type MapData, type Sign } from './mapdata';
import { mapMaterial, shared } from './mapshader';
import { swayAt } from '../../shared/shapes.js';
import { contacts, placeProps, type Placed } from './props';
import { flow, water } from './water';
import type { Quality } from '../render/quality';
import { leaves, letters } from '../effects/textures';

export interface MapInfo {
  id: string; name: string; desc: string; size: string; half: { x: number; z: number };
  light: { sun: { dir: number[]; color: number; power: number }; sky: { horizon: number[]; mid: number[]; top: number[]; glow: number[]; clouds: number; stars: number; ambient: number }; fog: { color: number; near: number; far: number }; exposure: number; gain: number };
  /** Only for trying things: not among the maps to choose from. */
  test?: boolean;
  objects?: Placed[];
  water?: { r: number[]; y: number };
  shot: { from: number[]; to: number[]; fov: number };
  stage: { at: [number, number, number]; yaw: number };
}
export const MAP_INFO = MAPS as unknown as Record<string, MapInfo>;

const PLAIN = new Set(['plain', 'metal', 'glow', 'glass']);
const V = (a: number[]) => new THREE.Vector3(...(a as [number, number, number]));

/** The scenery: one map at a time, its light, sky and shadows. */
export class World {
  scene = new THREE.Scene();
  sun = new THREE.DirectionalLight(0xffffff, 1);
  /** Where the line-up stands in the menu, the lobby and on the end screen. */
  readonly stage = new THREE.Vector3();
  stageYaw = 0;
  id = '';
  info!: MapInfo;
  private group = new THREE.Group();
  private data?: MapData;
  private tex = new Map<string, Promise<THREE.Texture>>();
  private leaf = leaves();
  private sky: THREE.Mesh;
  private cube?: THREE.WebGLCubeRenderTarget;
  private env?: THREE.WebGLRenderTarget;
  private moving: { cam: THREE.OrthographicCamera; rt: THREE.WebGLRenderTarget } | null = null;
  private depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private job = 0;
  private cells: { mesh: THREE.Mesh; at: THREE.Vector3 }[] = [];
  readonly fog: THREE.Fog;

  /** On the lowest quality everything that can be light is. */
  get plain() { return this.q.level === 'low'; }
  constructor(private renderer: THREE.WebGLRenderer, private q: Quality) {
    this.fog = new THREE.Fog(0xffffff, 60, 300);
    this.scene.fog = this.fog;
    this.scene.add(this.group, this.sun, this.sun.target);
    const s = this.sun;
    s.castShadow = true;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // The map never moves, so its shadows are drawn once.
    renderer.shadowMap.autoUpdate = false;
    this.sky = makeSky();
  }

  private texture(name: string, kind: 'c' | 'n') {
    const size = this.q.spec.tex, key = `${name}_${kind}_${size}`;
    let t = this.tex.get(key);
    if (!t) this.tex.set(key, (t = picture(`tex/${name}_${kind}.webp`, size < 1024 ? (name === 'facade' ? size * 2 : size) : 0).then((img) => {
      const x = new THREE.Texture(img as unknown as HTMLImageElement);
      x.flipY = false;
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.anisotropy = this.q.spec.aniso;
      if (kind === 'c') x.colorSpace = THREE.SRGBColorSpace;
      x.needsUpdate = true;
      return x;
    })));
    return t;
  }

  /** Swaps the scenery. onProgress runs from 0 to 1. Returns false when another load overtook this one. */
  async load(id: string, onProgress: (k: number) => void = () => {}) {
    if (id === this.id) return true;
    const job = ++this.job, info = MAP_INFO[id];
    onProgress(0.05);
    const data = await loadMapData(id);
    if (job !== this.job) return false;
    onProgress(0.45);
    this.data = data;
    this.info = info;
    await this.dress((k) => onProgress(0.45 + k * 0.45));
    if (job !== this.job) return false;
    this.id = id;
    this.stage.set(...info.stage.at);
    this.stageYaw = info.stage.yaw;
    this.relight();
    onProgress(1);
    return true;
  }

  /** Builds the meshes for the loaded map at the current quality. */
  async dress(onProgress: (k: number) => void = () => {}) {
    const data = this.data;
    if (!data) return;
    const { spec } = this.q, own = newProbe(), range = data.head.range;
    const things = (await placeProps(this.info.objects ?? [], this.info.water ? this.skylit() : (x, y, z, out) => this.probe(x, y, z, out, true), (v) => Math.min(1, v / range) ** (1 / data.head.gamma), own)).map(({ m, geo }) => ({ g: { m, flat: 0, s: 1 }, geo }));
    const all = [...data.parts, ...things], names = [...new Set(all.map((p) => p.g.m))].filter((m) => !PLAIN.has(m) && m !== 'leaf');
    let n = 0;
    const got = new Map<string, [THREE.Texture, THREE.Texture | null]>();
    await Promise.all(names.map(async (m) => {
      got.set(m, await Promise.all([this.texture(m, 'c'), spec.bumps && m !== 'statue' ? this.texture(m, 'n') : null]) as [THREE.Texture, THREE.Texture | null]);
      onProgress(++n / names.length);
    }));
    if (data !== this.data) return;
    this.strip();
    const lm = new THREE.Texture(data.light as unknown as HTMLImageElement);
    lm.flipY = false;
    lm.generateMipmaps = false;
    lm.minFilter = THREE.LinearFilter;
    lm.needsUpdate = true;
    shared.lightmap.value = lm;
    shared.range.value = data.head.range;
    const look = { moving: spec.moving > 0, soft: spec.bumps };
    const mats = new Map<string, THREE.ShaderMaterial>(), leafShade = leafDepth(this.leaf);
    for (const { g, geo } of all) {
      const t = got.get(g.m), key = g.m + g.flat;
      if (!mats.has(key)) mats.set(key, mapMaterial(g.m, { ...look, baked: !!g.flat, map: g.m === 'leaf' ? this.leaf : t?.[0], bumps: t?.[1] }));
      const mesh = new THREE.Mesh(geo, mats.get(key)!);
      mesh.scale.setScalar(1 / g.s);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.updateMatrixWorld();
      const near = g.s !== 64;
      mesh.castShadow = near && g.m !== 'glow' && g.m !== 'glass';
      if (g.m === 'leaf') mesh.customDepthMaterial = leafShade;
      // Railings and wheels are pictures with holes; their shadows need the holes too.
      if (g.m === 'facade' && !g.flat) mesh.customDepthMaterial = leafDepth(t![0]);
      if (near && g.m !== 'glass') this.cells.push({ mesh, at: geo.boundingSphere!.center.clone().divideScalar(g.s) });
      mesh.renderOrder = g.m === 'glass' ? 0 : 40;
      this.group.add(mesh);
    }
    if (this.info.objects?.length) this.group.add(contacts(this.info.objects));
    if (this.info.water) this.group.add(water(this.info.water, this.plain));
    this.group.add(this.signs(data.head.signs, look));
  }
  private strip() {
    this.cells = [];
    for (const m of [...this.group.children] as THREE.Mesh[]) {
      (m.material as THREE.Material).dispose();
      m.geometry.dispose();
      m.removeFromParent();
    }
    shared.lightmap.value?.dispose();
  }

  private signs(list: Sign[], look: { moving: boolean; soft: boolean }) {
    const { map, spot } = letters([...new Set(list.map((s) => s.t))]), n = list.length;
    const pos = new Float32Array(n * 12), oct = new Float32Array(n * 8), uv = new Float32Array(n * 8), tint = new Float32Array(n * 16), light = new Float32Array(n * 12), ix: number[] = [];
    const p = newProbe(), g = this.info.light.gain, c = new THREE.Color(), gamma = (v: number) => (Math.min(1, v / shared.range.value)) ** (1 / 2.2);
    list.forEach((s, i) => {
      const [u0, v0, u1, v1, ratio] = spot.get(s.t)!, h = s.s * 1.25, w = h * ratio, co = Math.cos(s.ry), si = Math.sin(s.ry);
      this.probe(s.p[0] + si * 0.8, s.p[1], s.p[2] + co * 0.8, p);
      c.setHex(s.c, THREE.LinearSRGBColorSpace);
      const k = s.neon ? 5 : 1;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], j) => {
        const q = i * 4 + j;
        // A little in front of the wall, whose plaster is 12 mm thick.
        pos.set([s.p[0] + (x * w / 2) * co + si * 0.03, s.p[1] + y * h / 2, s.p[2] - (x * w / 2) * si + co * 0.03], q * 3);
        oct.set([si / (Math.abs(si) + Math.abs(co)), co / (Math.abs(si) + Math.abs(co))], q * 2);
        uv.set([x < 0 ? u0 : u1, y < 0 ? v0 : v1], q * 2);
        tint.set([c.r, c.g, c.b, s.flat ? 0.9 : 0.5], q * 4);
        light.set([gamma(p.side.r / g + (k - 1)), gamma(p.side.g / g + (k - 1)), gamma(p.side.b / g + (k - 1))], q * 3);
      });
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const geo = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', pos, 3], ['oct', oct, 2], ['uv', uv, 2], ['tint', tint, 4], ['light', light, 3]] as const) geo.setAttribute(k, new THREE.BufferAttribute(a, s));
    geo.setIndex(ix);
    const m = new THREE.Mesh(geo, mapMaterial('sign', { ...look, map }));
    m.frustumCulled = false;
    m.renderOrder = 41;
    return m;
  }

  /** Sun, sky, fog, reflections and the shadow map for the current map. */
  relight() {
    const { sun, sky, fog, exposure, gain } = this.info.light, { spec } = this.q, dir = V(sun.dir).normalize(), r = this.renderer;
    const s = this.sun, far = Math.hypot(this.info.half.x, this.info.half.z) + 3;
    s.color.setHex(sun.color);
    s.intensity = sun.power;
    s.position.copy(dir).multiplyScalar(110);
    s.target.position.set(0, 0, 0);
    s.updateMatrixWorld();
    s.target.updateMatrixWorld();
    // Fit the shadow camera to the map as the sun sees it.
    const cam = s.shadow.camera, look = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert(), b = new THREE.Box3();
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, 13]) b.expandByPoint(new THREE.Vector3(x * (this.info.half.x + 1.5), y, z * (this.info.half.z + 1.5)).applyMatrix4(look));
    Object.assign(cam, { left: b.min.x, right: b.max.x, bottom: b.min.y, top: b.max.y, near: 110 - far - 12, far: 110 + far + 12 });
    cam.updateProjectionMatrix();
    if (s.shadow.mapSize.x !== spec.shadow) { s.shadow.mapSize.set(spec.shadow, spec.shadow); s.shadow.map?.dispose(); s.shadow.map = null; }
    r.shadowMap.needsUpdate = true;
    r.toneMappingExposure = exposure;
    shared.gain.value = gain;

    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.horizon.value.set(...sky.horizon); u.mid.value.set(...sky.mid); u.high.value.set(...sky.top); u.glow.value.set(...sky.glow);
    u.clouds.value = sky.clouds; u.stars.value = sky.stars; u.sun.value.copy(dir); u.disc.value.setHex(sun.color).multiplyScalar(sun.power * 3);
    // Paint the sky once; afterwards it costs one texture read per pixel.
    this.cube?.dispose();
    this.cube = new THREE.WebGLCubeRenderTarget(spec.tex < 1024 ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: false });
    const room = new THREE.Scene(), eye = new THREE.CubeCamera(1, 1000, this.cube), tone = r.toneMapping;
    room.add(this.sky);
    r.toneMapping = THREE.NoToneMapping;
    eye.update(r, room);
    r.toneMapping = tone;
    this.scene.background = this.cube.texture;
    const pm = new THREE.PMREMGenerator(r);
    this.env?.dispose();
    this.env = pm.fromCubemap(this.cube.texture);
    pm.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = sky.ambient;
    this.onEnv(this.env.texture, sky.ambient);

    const c = (v: number[]) => new THREE.Color(v[0], v[1], v[2]).multiplyScalar(sky.ambient);
    shared.sunDir.value.copy(dir);
    shared.sunCol.value.copy(s.color).multiplyScalar(sun.power);
    shared.skyLow.value.copy(c(sky.horizon)); shared.skyMid.value.copy(c(sky.mid)); shared.skyTop.value.copy(c(sky.top));
    const l = shared.skyMid.value;
    shared.skyLum.value = Math.max(0.12, l.r * 0.21 + l.g * 0.72 + l.b * 0.07);
    this.fog.color.setHex(fog.color);
    this.fog.near = fog.near;
    this.fog.far = fog.far;
    this.setMoving(spec.moving);
  }
  /** Draws the shadows of the map anew: something that stands still came or went. */
  shadows() { this.renderer.shadowMap.needsUpdate = true; }
  /** Told whenever the reflections change, so the first-person arms can follow. */
  onEnv = (_t: THREE.Texture, _k: number) => {};

  private setMoving(size: number) {
    if ((this.moving?.rt.width ?? 0) === size) return;
    this.moving?.rt.dispose();
    this.moving = null;
    if (!size) return;
    const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) });
    Object.assign(rt.depthTexture!, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const cam = new THREE.OrthographicCamera(-24, 24, 24, -24, 1, 90);
    cam.layers.set(2);
    this.moving = { cam, rt };
    shared.moveMap.value = rt.depthTexture;
    shared.moveTexel.value = 1 / size;
  }

  /** The moment by the clock of the server that the next picture shows; 0: no match is on. */
  moment = 0;
  /** Call once per frame before drawing. lamps: the short-lived lights of shots and explosions. */
  update(cam: THREE.Camera, lamps: THREE.PointLight[] = []) {
    if (this.info?.water) flow();
    shared.sway.value.fromArray(swayAt(this.moment || Date.now()));
    this.moment = 0;
    const f = this.fog, e = cam.matrixWorld.elements;
    // Nearest squares first: what they hide need not be shaded.
    for (const c of this.cells) c.mesh.renderOrder = 1 + Math.round(Math.hypot(c.at.x - e[12], c.at.z - e[14]) / 4);
    shared.fogColor.value.copy(f.color);
    shared.fogSpan.value.set(f.near, f.far);
    lamps.forEach((l, i) => { shared.lampPos.value[i].set(l.position.x, l.position.y, l.position.z, l.distance || 16); shared.lampCol.value[i].copy(l.color).multiplyScalar(l.intensity > 0.15 ? l.intensity : 0); });
    const sh = this.sun.shadow;
    if (sh.map) { shared.sunMap.value = sh.map.depthTexture; shared.sunMat.value.copy(sh.matrix); shared.sunTexel.value = 1 / sh.mapSize.x; }
    if (this.moving) this.drawMoving(cam);
  }
  private drawMoving(eye: THREE.Camera) {
    const { cam, rt } = this.moving!, dir = shared.sunDir.value, r = this.renderer, e = eye.matrixWorld.elements;
    // Centre the small map a little ahead of the camera, in whole texels so edges do not crawl.
    const c = new THREE.Vector3(e[12] - e[8] * 15, 0, e[14] - e[10] * 15), step = 48 / rt.width;
    cam.position.copy(dir).multiplyScalar(45);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const local = c.applyMatrix4(cam.matrixWorldInverse);
    local.set(Math.round(local.x / step) * step, Math.round(local.y / step) * step, 0).applyMatrix4(new THREE.Matrix4().extractRotation(cam.matrixWorld));
    cam.position.add(local);
    cam.updateMatrixWorld();
    shared.moveMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const { scene } = this, bg = scene.background, old = r.getRenderTarget();
    scene.overrideMaterial = this.depth;
    scene.background = null;
    this.group.visible = false;
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(old);
    this.group.visible = true;
    scene.overrideMaterial = null;
    scene.background = bg;
  }

  /** Baked light around a point, blended from the grid of samples. raw: as baked, before it is made brighter for the eye. */
  /** Light for loose things where trees stand on top of the rock: no probe reaches up there, so high up it is that of the most open spot. */
  private skylit() {
    const { head: { probe: g }, probes } = this.data!, first = g.x * g.z * 9 * (g.y.length - 1), top = g.y[g.y.length - 1] + 3.5, all: number[] = [];
    for (let i = first; i < first + g.x * g.z * 9; i += 9) all.push(i);
    const at = all.sort((a, b) => probes[a + 1] - probes[b + 1])[Math.floor(all.length * 0.95)];
    return (x: number, y: number, z: number, out: Probe) => {
      if (y < top) return this.probe(x, y, z, out, true);
      out.up.fromArray(probes, at); out.side.fromArray(probes, at + 3); out.down.fromArray(probes, at + 6);
      return out;
    };
  }
  probe(x: number, y: number, z: number, out: Probe, raw = false) {
    const d = this.data;
    if (!d) return out;
    const g = d.head.probe, px = Math.max(0, Math.min(g.x - 1.001, (x - g.x0) / g.step)), pz = Math.max(0, Math.min(g.z - 1.001, (z - g.z0) / g.step));
    const py = Math.max(0, Math.min(1, (y - g.y[0]) / (g.y[1] - g.y[0]))), ix = Math.floor(px), iz = Math.floor(pz), fx = px - ix, fz = pz - iz, a = SUM.fill(0), gain = this.info.light.gain;
    for (let l = 0; l < 2; l++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const w = (l ? py : 1 - py) * (j ? fz : 1 - fz) * (i ? fx : 1 - fx);
      if (w < 0.001) continue;
      const at = ((l * g.z + iz + j) * g.x + ix + i) * 9;
      for (let k = 0; k < 9; k++) a[k] += d.probes[at + k] * w;
    }
    const k = raw ? 1 : gain * lift(a[3] * 0.2126 + a[4] * 0.7152 + a[5] * 0.0722);
    for (let i = 0; i < 9; i++) a[i] *= k;
    out.up.setRGB(a[0], a[1], a[2]); out.side.setRGB(a[3], a[4], a[5]); out.down.setRGB(a[6], a[7], a[8]);
    return out;
  }
}
const SUM = new Float32Array(9);
/** Same curve as in the map shader. */
const lift = (l: number) => (Math.max(l, 0.004) * 2.5) ** -0.32;
export const newProbe = (): Probe => ({ up: new THREE.Color(), side: new THREE.Color(), down: new THREE.Color(), sun: 1 });

function leafDepth(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { map: { value: map } },
    vertexShader: 'varying vec2 u; void main(){ u = uv / 512.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 u; void main(){ if (texture2D(map, u).a < .4) discard; gl_FragColor = vec4(1.); }',
  });
}

function makeSky() {
  const c = () => ({ value: new THREE.Color() });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { horizon: c(), mid: c(), high: c(), glow: c(), disc: c(), sun: { value: new THREE.Vector3() }, clouds: { value: 0 }, stars: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 horizon, mid, high, glow, disc, sun; uniform float clouds, stars;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.), k = max(dot(v, sun), 0.);
        vec3 c = mix(horizon, mid, smoothstep(0., .32, y)); c = mix(c, high, smoothstep(.25, .95, y));
        c += glow * (pow(k, 6.) * .28 + pow(k, 40.) * .3) + disc * smoothstep(.9994, .9998, k);
        if (stars > 0.) { vec3 g = floor(v * 190.); float s = h3(g); c += stars * vec3(.8,.9,1.) * step(.9965, s) * smoothstep(.05,.4,y) * (.3 + h3(g + 7.)) * smoothstep(.55,.1,length(fract(v * 190.) - .5)); }
        vec2 p = v.xz / (y + .18) * 1.1; float f = fbm(p + 3.), soft = fbm(p * 2.3 + 9.);
        // Clouds in three flat tones with crisp edges, as if cut in with a wide brush.
        float cl = smoothstep(.52, .56, f * .8 + soft * .24) * smoothstep(.015, .2, y) * .85;
        float edge = clamp((f - fbm(p + 3. + sun.xz * .16)) * 4. + .5, 0., 1.); edge = (smoothstep(.36, .42, edge) + smoothstep(.56, .62, edge)) * .5;
        vec3 cc = mix(mix(mid, horizon, .5) * .82, horizon * .55 + glow * .62, edge) + glow * pow(k, 5.) * .35;
        c = mix(c, cc, cl * clouds);
        if (v.y < 0.) c = mix(horizon, horizon * .4, smoothstep(0., .25, -v.y));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), mat);
}
