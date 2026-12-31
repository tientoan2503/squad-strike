// The armoured glass before the pilot of /?try=robot. Hits leave small stars; at every mark of GLASS (robotkit.js) a large break is added, and in the end pieces fall out.
import * as THREE from 'three';
import { OUT } from '../src/effects/glsl';
import { GLASS, breaks } from './robotkit.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a: number, b: number) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
/** The pane between the posts of the canopy (art/robot.py): half its width, how far ahead and how high, from the sill up. */
const ROWS = [[0.497, 0.672, -0.262], [0.548, 0.655, -0.12], [0.582, 0.634, 0.02], [0.548, 0.582, 0.18], [0.497, 0.525, 0.335]];
/** Where the large breaks sit when nobody in sight has fired, and how far each reaches. Metres on the pane, the aim at 0, 0. */
const SPOTS = [[0.27, 0.17, 0.25], [-0.31, 0.05, 0.36], [0.22, -0.15, 0.44], [-0.12, 0.23, 0.58], [0.05, -0.02, 0.85]];
const N = GLASS.length, CHIPS = 12, BITS = 48;
/** How much of the light outside the glass keeps back. */
const TINT = 0.26;
/** Nothing breaks closer to the aim than this. */
const CLEAR = 0.13;

/** One large break as a picture. Red: bright edges, green: dark edges beside them, blue: how each splinter catches the light. */
function star(seed: number, reach: number, size = 1024) {
  /** Lines are as fine in a large break as in a small one. */
  const fine = Math.max(0.5, 0.3 / reach);
  let s = seed * 7919 + 17;
  const rand = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };
  const c = document.createElement('canvas'), g = c.getContext('2d')!, h = size / 2;
  c.width = c.height = size;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  // Rays from the middle, bent a little at every ring
  const n = 15 + (seed % 3) * 2, rings = [0, 0.045, 0.09, 0.15, 0.225, 0.32, 0.44, 0.58, 0.74, 0.96], rays = Array.from({ length: n }, (_, i) => {
    let a = ((i + rand(-0.32, 0.32)) / n) * Math.PI * 2;
    const long = rand() < 0.4 ? rand(0.85, 1) : rand(0.42, 0.8);
    return { long, at: rings.map((q, k) => { a += rand(-0.05, 0.05) * (k > 1 ? 1 : 0); const e = q * rand(0.88, 1.1); return [h + Math.cos(a) * e * h, h + Math.sin(a) * e * h]; }) };
  });
  const line = (p: number[][], wide: number, k: number) => {
    const w = wide * fine;
    for (const [dx, col] of [[0, `rgba(255,0,0,${k})`], [w * 0.9 + 1, `rgba(0,255,0,${k * 0.8})`]] as const) {
      g.strokeStyle = col; g.lineWidth = w;
      g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dx) : g.moveTo(x + dx, y + dx))); g.stroke();
    }
  };
  rays.forEach((r, i) => {
    const next = rays[(i + 1) % n];
    for (let k = 0; k < rings.length - 1; k++) {
      const q = rings[k + 1], fade = 1 - q * 0.75, both = q <= Math.min(r.long, next.long);
      if (both) {
        g.fillStyle = `rgba(0,0,${Math.round(rand(20, 255))},${fade})`;
        g.beginPath(); g.moveTo(...(r.at[k] as [number, number])); g.lineTo(...(r.at[k + 1] as [number, number])); g.lineTo(...(next.at[k + 1] as [number, number])); g.lineTo(...(next.at[k] as [number, number])); g.fill();
        // The rings: whole near the middle, broken further out
        if (rand() < 1.1 - q * 1.7) {
          const m = [(r.at[k + 1][0] + next.at[k + 1][0]) / 2 + rand(-9, 9), (r.at[k + 1][1] + next.at[k + 1][1]) / 2 + rand(-9, 9)];
          line([r.at[k + 1], m, next.at[k + 1]], 1.2 + 1.6 * fade, 0.35 + 0.5 * fade);
        }
        // Splinters run across from ray to ray
        if (rand() < 0.42) line(rand() < 0.5 ? [r.at[k], next.at[k + 1]] : [next.at[k], r.at[k + 1]], 1.3, 0.35 + 0.4 * fade);
      }
      if (q <= r.long) line([r.at[k], r.at[k + 1]], 1.2 + 2.6 * fade * fade, 0.45 + 0.55 * fade);
    }
  });
  // Where it was hit the glass is crushed white
  for (let i = 0; i < 260; i++) {
    const a = rand(0, 7), d = rand() ** 1.7 * 0.085 * h, l = rand(2, 9), b = rand(0, 7), x = h + Math.cos(a) * d, y = h + Math.sin(a) * d;
    line([[x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]], rand(1, 2.6), rand(0.2, 0.7));
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

interface Bit { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; life: number; size: number }

export class Glass {
  readonly pane: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The same glass for the canopy of the robot seen from outside: it breaks in the same places. */
  readonly front: THREE.ShaderMaterial;
  /** Pieces that fall, in the frame of the pilot's head. */
  readonly bits: THREE.InstancedMesh;
  /** Breaks that are there now. */
  count = 0;
  private stars = GLASS.map((_, i) => star(i + 1, SPOTS[i][2]));
  private at = GLASS.map(() => new THREE.Vector4(0, 0, 1, 0));
  private grown = GLASS.map(() => 0);
  private turn = GLASS.map((_, i) => i * 1.9);
  private chips = Array.from({ length: CHIPS }, () => new THREE.Vector4(0, 0, 0, 0));
  private next = 0;
  private hole = 0;
  private falls: Bit[] = [];

  constructor(renderer: THREE.WebGLRenderer) {
    const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [], index: number[] = [], across = 8;
    for (const [w, ahead, up] of ROWS) for (let i = 0; i <= across; i++) {
      const u = (i / across) * 2 - 1;
      // It bows forward in the middle, like the sill it stands on
      pos.push(u * w, up, -(ahead + 0.035 * (1 - u * u)));
      uv.push(u * w, up);
    }
    for (let k = 0; k < ROWS.length - 1; k++) for (let i = 0; i < across; i++) { const a = k * (across + 1) + i, b = a + across + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const uniforms: Record<string, THREE.IUniform> = { at: { value: this.at }, turn: { value: this.turn }, chips: { value: this.chips }, hole: { value: new THREE.Vector3() }, look: { value: 0 }, lum: { value: 1 }, tint: { value: TINT } };
    this.stars.forEach((t, i) => { uniforms[`s${i}`] = { value: t }; renderer.initTexture(t); });
    this.pane = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // On the canopy the picture lies as it does before the pilot: its panes are about a fifth as large there
      vertexShader: `varying vec2 p; varying vec3 nor, to;
        void main(){ p = uv; vec4 q = modelViewMatrix * vec4(position, 1.); nor = normalMatrix * normal; to = -q.xyz;
          #ifdef FRONT
          p = (position.xy - vec2(.005, .762)) * 5.;
          #endif
          gl_Position = projectionMatrix * q; }`,
      fragmentShader: `varying vec2 p; varying vec3 nor, to; uniform vec4 at[${N}], chips[${CHIPS}]; uniform float turn[${N}], look, lum, tint; uniform vec3 hole; ${this.stars.map((_, i) => `uniform sampler2D s${i};`).join(' ')}
        float hash(float x){ return fract(sin(x * 91.7) * 4371.3); }
        /* at: middle, reach, how far it has run. */
        vec3 crack(sampler2D s, vec4 a, float w){
          vec2 d = (p - a.xy) / a.z; float r = length(d); vec2 q = mat2(cos(w), sin(w), -sin(w), cos(w)) * d * .5 + .5;
          #ifdef FRONT
          vec3 c = texture2D(s, q, -1.2).rgb; vec2 w1 = vec2(.0045 / a.z, 0.);
          c.r = max(c.r, .85 * max(max(texture2D(s, q + w1.xy, -1.2).r, texture2D(s, q - w1.xy, -1.2).r), max(texture2D(s, q + w1.yx, -1.2).r, texture2D(s, q - w1.yx, -1.2).r)));
          #else
          vec3 c = texture2D(s, q).rgb;
          #endif
          return r >= 1. || a.w <= 0. ? vec3(0.) : c * smoothstep(a.w, a.w - .12, r) * smoothstep(1., .8, r); }
        void main(){
          vec3 c = vec3(0.), one; float glint = 0.;
          ${this.stars.map((_, i) => `one = crack(s${i}, at[${i}], turn[${i}]); c = max(c, one); glint += one.b * pow(.5 + .5 * sin(one.b * 37. + look * 7. + ${i}.), 10.);`).join('\n          ')}
          for (int i = 0; i < ${CHIPS}; i++) {
            vec2 d = p - chips[i].xy; float R = chips[i].z, r = length(d) / max(R, 1e-4); if (R <= 0. || r > 1.) continue;
            float a = atan(d.y, d.x) / 6.2831853 + .5, n = 9., k = floor(a * n), ray = abs(fract(a * n) - .3 - .4 * hash(k + chips[i].w)), len = .35 + .65 * hash(k * 3.1 + chips[i].w);
            float l = smoothstep(.05 / r, .0, ray) * step(r, len) * (1. - r * .6), core = smoothstep(.26, .12, r), ring = smoothstep(.05, .0, abs(r - .34)) * .5;
            c.r = max(c.r, max(l, max(core * (.65 + .35 * hash(floor(a * 23.) + floor(r * 30.))), ring))); c.g = max(c.g, smoothstep(.42, .2, r) * .5); }
          #ifdef FRONT
          // Seen from metres away the lines have to be stronger, and round each break the glass is crazed and white
          float milk = 0.;
          for (int i = 0; i < ${N}; i++) { float r = length(p - at[i].xy) / at[i].z; milk = max(milk, min(at[i].w, 1.) * smoothstep(.62, .0, r)); }
          c.r = clamp(pow(c.r, .6) * 1.7, 0., 1.); c.g *= 1.5; c.b = min(1., c.b * (1. + 2.5 * milk) + milk * .5); glint *= 2.;
          #endif
          // Thin where the aim is, or nobody could shoot
          float k = mix(.4, 1., smoothstep(.05, .17, length(p)));
          #ifdef FRONT
          k = 1.;
          #endif
          float shine = smoothstep(.0, .05, sin((p.x * 1.0 + p.y * .7) * 6. + look * 1.2) - .93) * .06;
          // The glass itself is thick and tinted: the world looks a shade darker through it
          vec3 col = vec3(.015, .045, .06); float o = tint;
          col = mix(col, vec3(.62, .86, 1.) * lum, shine / (shine + o)); o = 1. - (1. - o) * (1. - shine);
          #ifdef FRONT
          // From outside the sky lies on it, most where it is seen from the side
          float side = pow(1. - abs(dot(normalize(nor), normalize(to))), 3.), sky = .07 + .5 * side;
          col = mix(col, mix(vec3(.42, .62, .78), vec3(.8, .92, 1.), side) * lum, sky / (sky + o * (1. - sky))); o = 1. - (1. - o) * (1. - sky);
          #endif
          float dark = c.g * .5 * k, lit = clamp(c.r * 1.15, 0., 1.) * .92 * k, face = (c.b * .07 + min(glint, 1.) * .14) * k;
          #ifdef FRONT
          face = clamp(face * 1.4 + milk * .34, 0., .75);
          #endif
          col = mix(col, vec3(.86, .95, 1.) * lum, face / (face + o * .6 + .001)); o = 1. - (1. - o) * (1. - face);
          col = mix(col, vec3(.02, .05, .08), dark / max(dark + o, .001)); o = 1. - (1. - o) * (1. - dark);
          col = mix(col, vec3(1.05, 1.12, 1.15) * lum, lit); o = max(o, lit);
          if (hole.z > 0.) {
            vec2 d = p - hole.xy; float a = atan(d.y, d.x) / 6.2831853 * 11. + 5.5, f = fract(a), e = hole.z * mix(.62 + .55 * hash(floor(a)), .62 + .55 * hash(mod(floor(a) + 1., 11.)), f), r = length(d);
            if (r < e) discard;
            float rim = smoothstep(.009, .003, r - e); col = mix(col, vec3(.75, 1., 1.05) * lum, rim); o = max(o, rim * .9); }
          gl_FragColor = vec4(col, o);${OUT} }`,
    }));
    this.front = this.pane.material.clone();
    this.front.defines = { FRONT: '' };
    this.front.uniforms = { ...uniforms, tint: { value: 0.16 }, lum: { value: 1 } };
    this.pane.renderOrder = 4;
    this.pane.frustumCulled = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.55, -0.25, 0, 0.1, 0.6, 0], 3));
    this.bits = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ color: 0xd2f0ff, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }), BITS);
    this.bits.frustumCulled = false;
    this.bits.count = 0;
    this.bits.renderOrder = 5;
  }

  /** Where a line of sight (x to the right, y up, -z ahead) meets the pane, or null when it misses it. */
  static meet(d: THREE.Vector3) {
    if (d.z > -0.2) return null;
    const x = (d.x / -d.z) * 0.63, y = (d.y / -d.z) * 0.63;
    return Math.abs(x) < 0.52 && y > -0.25 && y < 0.32 ? new THREE.Vector2(x, y) : null;
  }
  private clear(p: THREE.Vector2) { const l = p.length(); return l < CLEAR ? (l < 0.01 ? p.set(CLEAR, CLEAR * 0.5) : p.multiplyScalar(CLEAR / l)) : p; }

  /** One hit from the front: a small star. */
  chip(spot: THREE.Vector2) {
    const p = this.clear(spot.clone());
    this.chips[(this.next = (this.next + 1) % CHIPS)].set(p.x, p.y, rnd(0.022, 0.042), rnd(0, 90));
    this.fall(p, 3, 0.4);
  }
  /** Makes the glass go with the armour. spot: where the last hit came through; without one the breaks sit where they always do. */
  set(armour: number, spot: THREE.Vector2 | null = null) {
    const want = breaks(armour);
    while (this.count < want) {
      const i = this.count++, [x, y, reach] = SPOTS[i], p = i < N - 1 && spot ? this.clear(spot.clone().add(new THREE.Vector2(rnd(-0.05, 0.05), rnd(-0.05, 0.05)))) : new THREE.Vector2(x, y);
      this.at[i].set(p.x, p.y, reach, 0);
      this.grown[i] = 0;
      if (spot) this.turn[i] = rnd(0, 6);
      this.fall(p, 5 + i * 4, 1);
    }
    if (this.count > want) {
      for (let i = want; i < N; i++) this.at[i].w = 0;
      this.count = want;
      if (!want) for (const c of this.chips) c.z = 0;
    }
  }
  private fall(p: THREE.Vector2, n: number, k: number) {
    for (let i = 0; i < n; i++) {
      if (this.falls.length >= BITS) this.falls.shift();
      this.falls.push({ p: v(p.x + rnd(-0.05, 0.05), p.y + rnd(-0.05, 0.05), -0.6), v: v(rnd(-0.5, 0.5), rnd(-0.1, 0.7), rnd(0.2, 1)).multiplyScalar(k), r: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), w: v(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), life: rnd(0.5, 1), size: rnd(0.008, 0.026) * (0.6 + k * 0.6) });
    }
  }
  /** All that is left flies apart, as when the pilot is thrown out. */
  burst() { for (let i = 0; i < 6; i++) this.fall(new THREE.Vector2(rnd(-0.4, 0.4), rnd(-0.2, 0.25)), 8, 1.6); }

  /** look: the way the robot faces, for the light on the splinters; lum: how bright it is here. */
  update(dt: number, look: number, lum: number) {
    const u = this.pane.material.uniforms;
    u.look.value = look;
    u.lum.value = lum;
    this.front.uniforms.lum.value = lum;
    // It runs out in a tenth of a second, then creeps on
    for (let i = 0; i < this.count; i++) { const g = (this.grown[i] += dt); this.at[i].w = Math.min(1.13, g * 8 < 0.8 ? g * 8 : 0.8 + (g - 0.1) * 0.12); }
    // From the fourth break on there is a hole, in the end a large one
    const big = this.count >= N ? 0.105 : this.count === N - 1 ? 0.045 : 0;
    this.hole += (big - this.hole) * (big ? 1 - Math.exp(-dt * 14) : 1);
    u.hole.value.set(this.at[3].x, this.at[3].y, this.hole);
    this.falls = this.falls.filter((b) => (b.life -= dt) > 0);
    this.falls.forEach((b, i) => {
      b.v.y -= 4.5 * dt;
      b.p.addScaledVector(b.v, dt);
      b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
      this.bits.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(b.r), S.setScalar(b.size * clamp(b.life * 5, 0, 1))));
    });
    this.bits.count = this.falls.length;
    this.bits.instanceMatrix.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = v();
