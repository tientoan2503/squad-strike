import * as THREE from 'three';
import { FIRE } from '../core/defs';
import { NOISE, OUT } from './glsl';

/** Looks of the areas skills leave behind: painted ground, tongues of flame and range circles. */
const ground = 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

export type Ground = 'briar' | 'snow' | 'burn';
const PAINT: Record<Ground, string> = {
  briar: `
    float a = atan(u.y, u.x), root = 1.;
    for (float i = 0.; i < 3.; i++) root = min(root, abs(sin(a * (4. + i * 3.) + (n(u * (4. + i * 3.) + i) - .5) * 5.)) * (r + .15));
    c = mix(vec3(.62, .2, .36), vec3(.07, .13, .09), smoothstep(.02, .07, root)); alpha = mix(.95, .42, smoothstep(.03, .1, root)) * smoothstep(1., .7, r / k);`,
  snow: `
    vec2 p = u * 9., i = floor(p); float a1 = 9., a2 = 9.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 q = i + vec2(x, y); float d = length(q + .5 + (vec2(h(q), h(q + 7.)) - .5) * .8 - p); if (d < a1) { a2 = a1; a1 = d; } else a2 = min(a2, d); }
    c = mix(vec3(.62, .82, .95), vec3(.9, .97, 1.), smoothstep(.0, .9, a1)) + vec3(.4) * smoothstep(.07, .02, a2 - a1);
    c = mix(c, vec3(1.15, 1.25, 1.3), smoothstep(.9, .93, r / k)); alpha = .86;`,
  burn: `
    c = vec3(.05, .03, .03) + vec3(1.7, .42, .06) * smoothstep(.62, .72, n(u * 6. + t * .35)); alpha = .88;`,
};
export const patchMat = (kind: Ground) => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 }, lum: { value: new THREE.Color(0.5, 0.5, 0.5) } },
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, vertexShader: ground,
  fragmentShader: `varying vec2 u; uniform float t, k; uniform vec3 lum; ${NOISE}
    void main(){
      float r = length(u) + (n(u * 5.) - .5) * .16, alpha; vec3 c;
      if (r > k) discard;
      ${PAINT[kind]}
      gl_FragColor = vec4(c${kind === 'burn' ? '' : ' * (lum + .15) * 1.5'}, alpha * smoothstep(0., .02, k - r));${OUT}}`,
});

/** One of the sheets of wind-driven snow that lie over a storm, low above the ground: long streaks that circle its middle. */
export const driftMat = (layer: number) => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: ground,
  fragmentShader: `varying vec2 u; uniform float t, k; ${NOISE}
    void main(){
      float r = length(u), a = atan(u.y, u.x) + t * ${(1.5 - layer * 0.25).toFixed(2)} + r * 2.2; if (r > k) discard;
      vec2 p = vec2(a * 3.8197, r * ${(15 + layer * 4).toFixed(1)} + ${layer.toFixed(1)} * 7.);
      p.x = mod(p.x, 24.);
      float streak = mix(n(p * vec2(1., 1.6)), n(vec2(p.x - 24., p.y) * vec2(1., 1.6)), smoothstep(22., 24., p.x));
      float o = smoothstep(.6, .72, streak) * smoothstep(0., .14, r) * smoothstep(1., .8, r / k) * ${(0.62 - layer * 0.13).toFixed(2)};
      if (o < .01) discard;
      gl_FragColor = vec4(mix(vec3(.72, .88, 1.), vec3(1.2, 1.28, 1.32), smoothstep(.66, .85, streak)), o);${OUT}}`,
});

/** The wall of a snow storm. thin: how solid it looks; only whoever called the storm looks through it, everybody else sees it from the inside as well. */
export const stormMat = (thin: number) => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, k: { value: 0 } }, transparent: true, depthWrite: false, side: thin < 1 ? THREE.FrontSide : THREE.DoubleSide,
  // Gusts push the wall in and out, so it never looks like a clean ball.
  vertexShader: `varying vec3 p; uniform float t; void main(){ p = position; float a = atan(p.z, p.x);
    float gust = sin(a * 3. - t * 1.7 + p.y * 4.) * .035 + sin(a * 7. - t * 3.1 - p.y * 7.) * .02 + sin(a * 13. - t * 4.3) * .009;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(1. + gust, 1. + gust * 1.6, 1. + gust), 1.); }`,
  fragmentShader: `varying vec3 p; uniform float t, k; ${NOISE}
    // Noise wrapped around the wall: x cells in a full circle, y cells from the ground to the top.
    float round_(vec2 c, float a, float y, float lean, float turn){
      float x = fract(a + turn - y * lean) * c.x;
      return mix(n(vec2(x, y * c.y)), n(vec2(x - c.x, y * c.y)), smoothstep(c.x - 2., c.x, x));
    }
    void main(){
      float a = atan(p.z, p.x) / 6.2831853, y = p.y;
      float bank = round_(vec2(9., 4.), a, y, .35, t * .1), veil = round_(vec2(14., 17.), a, y, .3, t * .19), streak = round_(vec2(26., 46.), a, y, .25, t * .34);
      float lit = bank * .55 + veil * .45, line = smoothstep(.6, .84, streak) * (.45 + bank);
      vec3 c = mix(vec3(.36, .52, .72), vec3(.86, .93, 1.), smoothstep(.25, .72, lit)); c = mix(c, vec3(1.12, 1.18, 1.24), line * .8);
      float o = ${thin < 1 ? `${thin.toFixed(2)} * (.35 + lit * .8 + line)` : '1.'} * smoothstep(1.04, .84, y + (veil - .5) * .35) * k;
      if (o < .01) discard;
      gl_FragColor = vec4(c, min(o, 1.));${OUT}}`,
});

/** A broken circle around something deployed, in the colour of its side. */
export const rangeMat = (color: number, radius: number) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, k: { value: 0 } },
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: ground,
  fragmentShader: `varying vec2 u; uniform float t, k; uniform vec3 c;
    void main(){
      float r = length(u) * ${radius.toFixed(2)}, R = ${radius.toFixed(2)} * k, w = .05, a = atan(u.y, u.x) + t * .25;
      float ring = smoothstep(w, w * .6, abs(r - R + w)) * step(.22, fract(a / 6.2831853 * ${Math.max(6, Math.round(radius * 5))}.));
      float o = max(ring * .9, step(r, R - w) * .09); if (o < .01) discard;
      gl_FragColor = vec4(c * 1.2, o);${OUT}}`,
});

/** place: where tongue i of n stands (x, z), and how tall it is. */
function tongues(n: number, place: (i: number) => [number, number, number]) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), p = new Float32Array(n * 4);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  for (let i = 0; i < n; i++) p.set([...place(i), i * 1.7], i * 4);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(p, 4));
  g.instanceCount = n;
  return g;
}
const uneven = (i: number) => 0.7 + ((i * 37) % 10) / 22;
const pool = tongues(34, (i) => { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 34); return [Math.cos(a) * r * FIRE.radius * 0.92, Math.sin(a) * r * FIRE.radius * 0.92, (1.75 - r * 0.85) * uneven(i)]; });
/** Flames as flat tongues in three clean tones. The geometry is shared: never dispose of it. */
export function flames() {
  const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(pool, new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform float t, k; varying vec2 v; varying float s;
      void main(){
        vec4 p = modelViewMatrix * vec4(seed.x * k, 0., seed.y * k, 1.); float h = seed.z * k * (.82 + .18 * sin(t * 6. + seed.w * 3.));
        p.xyz += (viewMatrix * vec4(0., 1., 0., 0.)).xyz * position.y * h; p.x += position.x * h * .72;
        v = uv; s = seed.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float t; varying vec2 v; varying float s; ${NOISE}
      void main(){
        float y = v.y, x = (v.x - .5) * 2. + (n(vec2(y * 2.6 - t * 2.4, s)) - .5) * 1.1 * y;
        float e = .8 * pow(max(0., 1. - y), .75) * smoothstep(-.08, .22, y) * (.75 + .5 * n(vec2(y * 5. - t * 3.4, s + 9.))) - abs(x);
        if (e < 0.) discard;
        vec3 c = e < .1 ? vec3(.62, .07, .03) : e < .3 ? vec3(1.5, .42, .05) : vec3(1.9, 1.15, .28);
        gl_FragColor = vec4(c, .94);${OUT}}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 63;
  m.name = 'flames';
  m.userData.shared = true;
  return m;
}
