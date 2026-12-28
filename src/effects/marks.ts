import * as THREE from 'three';

/** Painted shapes that open and fade. Every agent owns one motif, so a skill is known by its shape before its colour. */
export type Motif = 'bolt' | 'ink' | 'scope' | 'wind' | 'plate' | 'trace' | 'flame' | 'crystal' | 'petal' | 'gale' | 'veil' | 'crack' | 'jet' | 'stream' | 'march' | 'shell';
type V3 = [number, number, number];

/**
 * Each motif sets k, how much of the spot is painted, and l, from the deep tone (0) to the bright one (1).
 * r and a: distance from the middle and angle. g: how far the shape has opened. t: its age, 0..1.
 */
const MOTIFS: Record<Motif, string> = {
  bolt: `
    float s = a / TAU * 9. + seed, i = floor(s), x = (fract(s) - .5) * r * TAU / 9.;
    float z = (tri(r * (3. + h1(i) * 2.) + h1(i + 4.)) - .5) * .2 * r, w = .05 * (1. - r) + .008;
    k = cut(w - abs(x - z)) * cut(g * (.5 + .45 * h1(i + 2.)) - r);
    l = 1. - abs(x - z) / w * .6;
    float rim = abs(r - g * .9 - (tri(a / TAU * 23.) - .5) * .09);
    k = max(k, cut(.018 - rim)); l = max(l, cut(.01 - rim));`,
  ink: `
    float arm = sin((a + log(r + .06) * 2.2 + t * 4.) * 4. + n2(u * 4. + seed) * 2.2) - .05 - r * .75;
    k = cut(arm * .3) * cut(g - r) * smoothstep(.02, .12, r);
    l = 1. - smoothstep(.04, .3, arm);`,
  scope: `
    float q = r / max(g, .01), st = a / TAU * 72., big = step(mod(floor(st + .5), 6.), .5), tick = abs(fract(st + .5) - .5) / 72. * TAU * r;
    k = cut(.016 - abs(q - .965)) + cut(.011 + big * .008 - tick) * step(.85 - big * .13, q) * step(q, .93);
    k += cut(.012 - abs(q - .6)) * step(.3, fract(a / TAU * 24.)) + cut(.016 - min(abs(u.x), abs(u.y))) * step(.16, q) * step(q, .5) * up;
    l = .7 + .3 * big;`,
  wind: `
    for (float i = 0.; i < 7.; i++) {
      float q = mod(a - h1(i + seed) * TAU - t * (4. - i * .3), TAU) / (1.1 + h1(i + 9.) * 1.5);
      if (q > 1.) continue;
      float w = .05 * sin(q * 3.1416) * q, m = cut(w - abs(r - g * (.24 + .1 * i + q * .1)));
      if (m > k) { k = m; l = q; }
    }`,
  plate: `
    vec2 p = u * 6.5, R = vec2(1., 1.7320508), H = R * .5, A = mod(p, R) - H, B = mod(p - H, R) - H, c = dot(A, A) < dot(B, B) ? A : B, id = p - c;
    float far = length(id) / 6.5, e = .5 - max(dot(abs(c), vec2(.5, .8660254)), abs(c.x));
    k = cut((e - .05) * .3) * step(far, g * .93) * step(t * 1.3 - .25, h2(id));
    l = max(1. - smoothstep(.05, .14, e), smoothstep(.3, .0, g - far) * .8) + h2(id + 3.) * .25;`,
  trace: `
    vec2 p = u * cells + seed, id = floor(p), q = fract(p) - .5; float v = h2(id);
    float line = v < .38 ? abs(q.y) : v < .76 ? abs(q.x) : min(max(abs(q.x), -q.y), max(abs(q.y), q.x));
    float pad = length(q);
    k = cut((.085 - line) * .3); if (h2(id + 7.) > .6) k = max(k, cut((.2 - pad) * .3) * step(.09, pad));
    k *= cut(g - r) * step(.1, h2(id + 2.)); l = .25 + smoothstep(.3, 0., g - r);`,
  flame: `
    vec2 d = vec2(cos(a), sin(a));
    float e = g * (.42 + .56 * pow(n2(d * 5.2 + seed + t * 1.6 + r * 1.6), .8)) - r;
    k = cut(e) * cut(r - (t - .3) * 1.1 * (.5 + n2(d * 5. + seed)));
    l = smoothstep(.03, .07, e) * .5 + smoothstep(.16, .2, e) * .5;`,
  crystal: `
    float s = a / TAU * 15. + seed, i = floor(s), x = fract(s) - .5, L = g * (.45 + .53 * h1(i)), w = (1. - r / L) * .5;
    k = cut((w - abs(x)) * r) * cut(L - r) * smoothstep(.04, .1, r);
    l = x > (h1(i + 5.) - .5) * .3 * w ? 1. : .35;`,
  petal: `
    for (float i = 0.; i < 2.; i++) {
      float s = a / TAU * 8. + i * .5 + t * .12, x = fract(s) - .5, L = g * (.97 - i * .3), q = r / L, w = .46 * sin(3.1416 * pow(clamp(q, 0., 1.), 1.25));
      float m = cut((w - abs(x)) * r) * step(q, 1.);
      if (m > .01) { k = max(k, m * (.55 + i * .3)); l = max(smoothstep(.1, .03, w - abs(x)), smoothstep(.035, .015, abs(x))) + i * .25; }
    }`,
  veil: `
    float s = a / TAU * 16., i = floor(s), x = abs(fract(s) - .5), y = u.y, top = g * (.45 + .5 * h1(i + seed)) - x * .5;
    k = cut((.34 - x) * .4) * cut(top - y) * cut(y - (t - .55) * 1.6) * (1. - y * .6) * .7;
    l = max(smoothstep(.09, .02, top - y), smoothstep(.24, .32, x));`,
  crack: `
    for (float j = 0.; j < 2.; j++) {
      float n = 7. + j * 6., s = a / TAU * n + j * .5 + seed, i = floor(s) + j * 31., L = g * (.6 + .38 * h1(i)), q = r / L;
      float zig = (tri(r * (3. + h1(i + 7.) * 2.5) + h1(i + 4.)) - .5) * .13 + (tri(r * 11. + h1(i)) - .5) * .035;
      float x = (fract(s) - .5) * r * TAU / n - zig * smoothstep(0., .25, r), w = (.034 - j * .014) * (1.02 - q);
      if (q > 1. || r < j * .3) continue;
      float m = cut(w - abs(x));
      if (m > k) { k = m; l = smoothstep(.75, .15, abs(x) / w) * smoothstep(1., .5, q) * (1. - smoothstep(.15, .7, t)); }
    }`,
  stream: `
    float w = abs(fract(u.y * 7. - t * 2.) - .5) * 2.;
    k = (.45 + .55 * smoothstep(.7, .4, w)) * smoothstep(0., .1, u.y); l = smoothstep(.75, .1, w);`,
  jet: `
    float s = a / TAU * 9. + seed, i = floor(s), x = abs(fract(s) - .5), y = u.y / max(g, .05);
    float lick = (.62 + .38 * h1(i)) * (1. - x * x * 1.6) - n2(vec2(s * 2., u.y * 6. - t * 16.)) * .3;
    k = cut((lick - y) * .3) * smoothstep(t * 1.7 - .95, t * 1.7 - .75, u.y + n2(vec2(s * 2., 3.)) * .2);
    l = smoothstep(.02, .3, lick - y) * smoothstep(1.1, .3, u.y);`,
  gale: `
    for (float j = 0.; j < 2.; j++) {
      float s = u.x * (22. - j * 9.) + u.y * (2.4 + j) + seed + j * .37, i = floor(s) + j * 40., y = fract(u.y * (.8 + .5 * h1(i)) - t * (2.4 + h1(i + 3.) * 1.6) + h1(i + 5.));
      float body = smoothstep(0., .5, y) * smoothstep(1., .82, y), m = smoothstep(.0, .1, (.1 + .26 * h1(i + 9.)) * body - abs(fract(s) - .5)) * step(.35, h1(i + 7.)) * (.9 - j * .35);
      if (m > k) { k = m; l = y; }
    }
    k *= smoothstep(.02, .22, u.y) * smoothstep(1., .55, u.y);`,
  march: `
    float x = abs(fract(u.x * 4.) - .5), w = fract(u.y * 2.4 - t * 3.4 + x * 1.1);
    k = step(w, .34) * step(x, .34) * smoothstep(0., .12, u.y) * (1. - smoothstep(g * .7, g, u.y)); l = smoothstep(.06, .3, w);`,
  shell: `
    vec2 p = vec2(u.x * 30., u.y * 16.) + seed, id = floor(p), q = abs(fract(p) - .5);
    float line = h2(id) < .5 ? q.y : q.x, rim = 1. - abs(dot(normalize(face), normalize(eye)));
    k = max(smoothstep(.6, 1., rim) * .85, step(line, .06) * step(.3, h2(id + 5.)) * (.25 + rim * .7)); l = .2 + rim;`,
};
/** Most marks are flat; some wrap around somebody as a tube, around a place as a ball, open from a hole as a horn, or run between two people as a rope. */
type Form = 'flat' | 'tube' | 'ball' | 'horn' | 'rope';
const FORM: Partial<Record<Motif, Form>> = { veil: 'tube', march: 'tube', shell: 'ball', jet: 'horn', gale: 'horn', stream: 'rope' };
const formOf = (m: Motif): Form => FORM[m] ?? 'flat';
const WRAPPED = 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const VERTEX: Record<Form, string> = {
  flat: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  tube: WRAPPED,
  horn: WRAPPED,
  // Two whole turns pass in one life, so a rope laid again halfway goes on where the last one was.
  rope: 'varying vec2 u; uniform float t, seed; void main(){ u = uv; float y = position.y, s = y * 11. - t * 12.5664 + mod(seed, 2.) * 3.1416, w = sin(y * 3.1416); vec3 p = position * vec3(.2 + .8 * w, 1., .2 + .8 * w); p.xz += vec2(sin(s), cos(s)) * 1.6 * w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
  ball: 'varying vec2 u; varying vec3 face, eye; uniform float g; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position * g, 1.); face = normalMatrix * normal; eye = p.xyz; gl_Position = projectionMatrix * p; }',
};

const shader = (motif: Motif) => ({
  vertexShader: VERTEX[formOf(motif)],
  fragmentShader: `varying vec2 u; ${formOf(motif) === 'ball' ? 'varying vec3 face, eye;' : ''} uniform float t, g, f, seed, up, cells; uniform vec3 tone, deep;
    const float TAU = 6.2831853;
    float h1(float n){ return fract(sin(n * 91.17 + 3.1) * 43758.5453); }
    float h2(vec2 p){ return fract(sin(dot(floor(p * 8. + .5), vec2(127.1, 311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q); return mix(mix(h2(i), h2(i + vec2(1, 0)), q.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), q.x), q.y); }
    float tri(float x){ return abs(fract(x) * 2. - 1.); }
    float cut(float v){ return smoothstep(0., .012, v); }
    void main(){
      float r = length(u), a = ${formOf(motif) === 'flat' ? 'atan(u.y, u.x) + 3.1415927' : 'u.x * TAU'}, k = 0., l = 0.;
      ${formOf(motif) === 'flat' ? 'if (r > 1.) discard;' : ''}
      ${MOTIFS[motif]}
      k = min(k, 1.) * f; if (k < .01) discard;
      gl_FragColor = vec4(mix(deep, tone, clamp(l, 0., 1.)), k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export interface MarkLook {
  /** Radius of the shape on the ground, of the tube or of the ball. */
  r: number; dur: number; tone: number; deep: number;
  /** Turned to the viewer in place of lying on the ground. */
  face?: boolean;
  /** Which of its variants to draw. Any one when left out. */
  seed?: number;
  /** Height of a tube, or length of a horn or a rope. */
  h?: number;
  /** Which way a horn opens or a rope runs. */
  along?: V3;
  /** How bright the light tone burns. Above about 1.3 it starts to bloom. */
  glow?: number; alpha?: number;
}
interface Live { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; motif: Motif; age: number; o: MarkLook }

const flat = new THREE.PlaneGeometry(2, 2), tube = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), ball = new THREE.SphereGeometry(1, 40, 24), horn = new THREE.CylinderGeometry(1, 0.3, 1, 40, 1, true).translate(0, 0.5, 0), rope = new THREE.CylinderGeometry(1, 1, 1, 8, 36, true).translate(0, 0.5, 0);
const SHAPE: Record<Form, THREE.BufferGeometry> = { flat, tube, ball, horn, rope };
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3();
const toViewer: THREE.Object3D['onBeforeRender'] = function (this: THREE.Object3D, _r, _s, cam) { this.quaternion.copy(cam.quaternion); this.updateMatrixWorld(); };
const still = () => {};
const NOWHERE = new THREE.Vector3(1e6, 0, 1e6);

export class Marks {
  private live: Live[] = [];
  private spare = new Map<Motif, Live['m'][]>();

  constructor(private scene: THREE.Scene) {}

  private make(motif: Motif): Live['m'] {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(SHAPE[formOf(motif)], new THREE.ShaderMaterial({
      ...shader(motif), uniforms: { t: { value: 0 }, g: { value: 0 }, f: { value: 1 }, seed: { value: 0 }, up: { value: 0 }, cells: { value: 15 }, tone: { value: new THREE.Color() }, deep: { value: new THREE.Color() } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5,
    }));
    m.renderOrder = 62;
    return m;
  }
  sample() {
    const g = new THREE.Group();
    for (const motif of Object.keys(MOTIFS) as Motif[]) g.add(this.make(motif));
    return g;
  }

  lay(motif: Motif, at: V3, o: MarkLook) {
    const m = this.spare.get(motif)?.pop() ?? this.make(motif), u = m.material.uniforms, form = formOf(motif), lies = form === 'flat' && !o.face;
    m.position.set(at[0], at[1] + (lies ? 0.06 : 0), at[2]);
    m.scale.set(o.r, form === 'flat' || form === 'ball' ? o.r : o.h ?? 2, o.r);
    if (o.along) m.quaternion.setFromUnitVectors(UP, AHEAD.fromArray(o.along).normalize()); else m.rotation.set(lies ? -Math.PI / 2 : 0, 0, 0);
    m.onBeforeRender = o.face ? toViewer : still;
    u.seed.value = o.seed ?? Math.floor(Math.random() * 40);
    u.up.value = o.face ? 1 : 0;
    // Small circuits get fewer, thicker lines: fine ones vanish at a distance.
    u.cells.value = Math.min(15, Math.max(4, o.r * 1.25));
    u.tone.value.setHex(o.tone).multiplyScalar(o.glow ?? 1.25);
    u.deep.value.setHex(o.deep);
    this.scene.add(m);
    this.live.push({ m, motif, age: 0, o });
    this.pose(this.live[this.live.length - 1], NOWHERE);
  }
  /** Upright shapes thin out close to the eye: whoever casts a skill must still see what is ahead. */
  private pose({ m, motif, age, o }: Live, eye: THREE.Vector3) {
    const near = o.face || formOf(motif) === 'tube' ? Math.min(1, Math.max(0, (Math.hypot(eye.x - m.position.x, eye.z - m.position.z) / o.r - 0.9) / 0.6)) : 1;
    const u = m.material.uniforms, t = Math.min(1, age / o.dur), out = Math.max(0, (t - 0.55) / 0.45);
    u.t.value = t;
    u.g.value = 1 - (1 - Math.min(1, t * 1.7)) ** 3;
    u.f.value = (1 - out * out) * (o.alpha ?? 1) * near;
  }
  private retire(l: Live) {
    l.m.removeFromParent();
    this.spare.set(l.motif, [...(this.spare.get(l.motif) ?? []), l.m]);
  }

  update(dt: number, eye: THREE.Vector3) {
    this.live = this.live.filter((l) => {
      l.age += dt;
      if (l.age >= l.o.dur) { this.retire(l); return false; }
      this.pose(l, eye);
      return true;
    });
  }
  clear() {
    for (const l of this.live) this.retire(l);
    this.live = [];
  }
}
