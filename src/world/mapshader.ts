import * as THREE from 'three';

/** How many waves can run over the map at once. */
export const SWEEPS = 6;
const slots = <T>(n: number, make: () => T) => Array.from({ length: n }, make);
/** What every map material shares: one set of values, changed once per frame. */
export const shared = {
  lightmap: { value: null as THREE.Texture | null },
  range: { value: 6 },
  /** Baked light is shown brighter than life, so players in the shade stay readable. */
  gain: { value: 1 },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  sunCol: { value: new THREE.Color() },
  sunMap: { value: null as THREE.Texture | null },
  sunMat: { value: new THREE.Matrix4() },
  sunTexel: { value: 1 / 4096 },
  moveMap: { value: null as THREE.Texture | null },
  moveMat: { value: new THREE.Matrix4() },
  moveTexel: { value: 1 / 1024 },
  /** Where statues are in their idle: cos t, sin t, cos 2t, sin 2t (shared/shapes.js). */
  sway: { value: new THREE.Vector4(1, 0, 1, 0) },
  skyLow: { value: new THREE.Color() },
  skyMid: { value: new THREE.Color() },
  skyTop: { value: new THREE.Color() },
  skyLum: { value: 0.5 },
  fogColor: { value: new THREE.Color() },
  fogSpan: { value: new THREE.Vector2(60, 300) },
  lampPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  lampCol: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
  /** Where a wave started and how far its front has got. */
  sweepAt: { value: slots(SWEEPS, () => new THREE.Vector4()) },
  /** Which way it runs (x, z), half its width (0: to all sides) and the length of its trail. */
  sweepWay: { value: slots(SWEEPS, () => new THREE.Vector4()) },
  /** Its colour and strength (0: no wave). */
  sweepCol: { value: slots(SWEEPS, () => new THREE.Vector4()) },
};

const VERT = `
attribute vec2 oct; attribute vec4 tint;
#ifdef BAKED
attribute vec2 luv; centroid varying vec2 vL;
#else
attribute vec3 light; centroid varying vec3 vLight;
#endif
uniform float range, uvK; uniform mat4 sunMat;
#ifdef SWAYS
attribute vec4 swayX, swayY, swayZ; uniform vec4 sway;
#endif
varying vec2 vUv2; centroid varying vec4 vTint; varying vec3 vN, vP; varying vec4 vSun;
#ifdef MOVING
uniform mat4 moveMat; varying vec4 vMove;
#endif
void main(){
  vec3 n = vec3(oct.x, 1. - abs(oct.x) - abs(oct.y), oct.y);
  if (n.y < 0.) n.xz = (1. - abs(n.zx)) * vec2(n.x < 0. ? -1. : 1., n.z < 0. ? -1. : 1.);
  vN = normalize(n);
  // The drawn shadows stand still, so a statue looks up its own at the place it breathes around.
  vec4 w = modelMatrix * vec4(position, 1.), s = vec4(w.xyz + vN * .05, 1.);
#ifdef SWAYS
  w.xyz += vec3(dot(swayX, sway), dot(swayY, sway), dot(swayZ, sway));
#endif
  vP = w.xyz;
  vUv2 = uv * uvK;
  vTint = vec4(pow(tint.rgb, vec3(2.2)), tint.a);
#ifdef BAKED
  vL = luv;
#else
  vLight = pow(light, vec3(2.2)) * range;
#endif
  vSun = sunMat * s;
#ifdef MOVING
  vMove = moveMat * s;
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
precision highp sampler2DShadow;
varying vec2 vUv2; centroid varying vec4 vTint; varying vec3 vN, vP; varying vec4 vSun;
#ifdef BAKED
centroid varying vec2 vL; uniform sampler2D lightmap;
#else
centroid varying vec3 vLight;
#endif
uniform float range, gain, sunTexel, skyLum, metal, bumpK;
uniform sampler2DShadow sunMap;
#ifdef MOVING
uniform sampler2DShadow moveMap; uniform float moveTexel; varying vec4 vMove;
#endif
uniform vec3 sunDir, sunCol, skyLow, skyMid, skyTop, fogColor; uniform vec2 fogSpan;
uniform vec4 lampPos[4]; uniform vec3 lampCol[4];
uniform vec4 sweepAt[SWEEPS], sweepWay[SWEEPS], sweepCol[SWEEPS];
#ifdef MAPPED
uniform sampler2D map;
#endif
#ifdef BUMPS
uniform sampler2D bumps;
#endif
#include <common>
// Dim corners are raised more than bright ones, like eyes getting used to a room.
float lift(float l){ return pow(max(l, .004) * 2.5, -.32); }
float sunAt(vec2 o){ return texture(sunMap, vec3(vSun.xy + o * sunTexel, vSun.z - .0007)); }
vec3 mirror(vec3 r, float rough){
  float y = r.y; vec3 up = mix(mix(skyLow, skyMid, smoothstep(0., .35, y)), skyTop, smoothstep(.3, 1., y));
  vec3 c = mix(skyLow * .32, up, smoothstep(-.12 - rough * .5, .06 + rough * .5, y));
  return mix(c, skyMid * .8, rough * .6);
}
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
// The front of a wave is a line with the spikes of a waveform behind it, then rings that thin out.
vec3 swept(vec3 c){
  for (int i = 0; i < SWEEPS; i++) {
    float power = sweepCol[i].a; if (power <= 0.) continue;
    vec3 d = vP - sweepAt[i].xyz; vec4 way = sweepWay[i]; float s, x;
    if (way.z > 0.) {
      s = dot(d.xz, way.xy); x = dot(d.xz, vec2(-way.y, way.x)) * 1.6;
      power *= smoothstep(way.z, way.z - .3, abs(x) / 1.6) * smoothstep(3.2, 1., abs(d.y));
    } else { s = length(d); x = atan(d.z, d.x) * 9.; }
    float b = sweepAt[i].w - s, q = b / way.w; if (b < 0. || q > 1.) continue;
    float spike = .2 + 1.1 * abs(sin(x * 3.1) * .6 + sin(x * 7.3 + 1.) * .4) * min(1., s * .3), fade = (1. - q) * (1. - q);
    // The tail only stains what it passes over; the lines themselves are light.
    vec3 hue = sweepCol[i].rgb;
    c = mix(c, (c * 1.6 + .05) * hue, fade * .75 * power);
    c = mix(c, hue * .8, (smoothstep(spike, spike * .55, b) * .55 + smoothstep(.72, .97, sin(sqrt(q) * 26.)) * fade * .5) * power);
    c = mix(c, hue + .55, smoothstep(.1, .05, b) * power);
  }
  return c;
}
void main(){
  vec4 a = vec4(vTint.rgb, 1.); float rough = vTint.a;
#ifdef MAPPED
  vec4 t = texture2D(map, vUv2);
  #ifdef CUT
    if (t.a < .42) discard;
  #endif
  #ifdef PRINTED
    if (t.a < .5) discard;
    t.a = 1.;
  #endif
  #ifdef MASKED
    // Grey parts of the picture take the map's colour; coloured parts keep their own.
    float hi = max(t.r, max(t.g, t.b)), own = smoothstep(.10, .24, (hi - min(t.r, min(t.g, t.b))) / max(hi, .001));
    a.rgb = mix(a.rgb, vec3(1.), own);
  #endif
  a *= t;
  #if defined(BUMPS) && !defined(PRINTED)
    // The same strokes again, ten times as large, so that a repeating image does not show on long walls and floors.
    a.rgb *= mix(1., clamp(lum(texture2D(map, vUv2 * .093 + .37).rgb) / max(lum(texture2D(map, vUv2, 12.).rgb), .02), .7, 1.35), .75);
  #endif
#endif
#ifdef GLOWS
  vec3 c = a.rgb * 2.6;
#else
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  #ifdef CUT
    if (!gl_FrontFacing) N = normalize(N + V * .4);
  #endif
  #ifdef BUMPS
    vec3 q = texture2D(bumps, vUv2).xyz; rough = q.z; vec2 b = (q.xy * 2. - 1.) * bumpK;
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vUv2), uy = dFdy(vUv2);
    vec3 r1 = cross(dy, N), r2 = cross(N, dx); vec3 T = r1 * ux.x + r2 * uy.x, B = r1 * ux.y + r2 * uy.y;
    float m = inversesqrt(max(max(dot(T,T), dot(B,B)), 1e-12));
    N = normalize(N + (T * b.x + B * b.y) * m);
  #endif
  #ifdef BAKED
    vec3 base = pow(texture2D(lightmap, vL).rgb, vec3(2.2)) * range;
  #else
    vec3 base = vLight;
  #endif
  base *= gain * lift(lum(base));
  // The baked light has no direction of its own; lean it a little toward the sky so bumps still read.
  #ifdef BUMPS
    base *= 1. + (dot(N, vec3(0., .55, 0.) + sunDir * .35) - dot(vN, vec3(0., .55, 0.) + sunDir * .35)) * .9;
  #endif
  // Walls are painted a little darker toward the floor, which sets people off against them.
  base *= mix(1., mix(.80, 1.06, smoothstep(0., 3.2, vP.y)), 1. - abs(vN.y));
  float nl = dot(N, sunDir), lit = 0.;
  #ifdef CUT
    nl = nl * .5 + .5;
  #endif
  if (nl > 0. && dot(vN, sunDir) > -.05) {
    vec3 e = abs(vSun.xyz - .5);
    if (max(e.x, max(e.y, e.z)) < .5) {
      #ifdef SOFT
        lit = (sunAt(vec2(-.7, -1.3)) + sunAt(vec2(1.3, -.7)) + sunAt(vec2(.7, 1.3)) + sunAt(vec2(-1.3, .7))) * .25;
      #else
        lit = sunAt(vec2(0.));
      #endif
    } else lit = 1.;
    #ifdef MOVING
      vec3 g = abs(vMove.xyz - .5);
      if (lit > 0. && max(g.x, max(g.y, g.z)) < .49) lit *= .25 * (texture(moveMap, vec3(vMove.xy + vec2(-.8, -1.2) * moveTexel, vMove.z - .002)) + texture(moveMap, vec3(vMove.xy + vec2(1.2, -.8) * moveTexel, vMove.z - .002)) + texture(moveMap, vec3(vMove.xy + vec2(.8, 1.2) * moveTexel, vMove.z - .002)) + texture(moveMap, vec3(vMove.xy + vec2(-1.2, .8) * moveTexel, vMove.z - .002)));
    #endif
    nl *= lit;
  } else nl = 0.;
  // The edge of a shadow glows warm.
  vec3 sun = sunCol * RECIPROCAL_PI * nl * mix(vec3(1.25, .92, .72), vec3(1.), lit);
  vec3 lamps = vec3(0.);
  for (int i = 0; i < 4; i++) {
    if (lampCol[i].r + lampCol[i].g + lampCol[i].b <= 0.) continue;
    vec3 d = lampPos[i].xyz - vP; float l2 = dot(d, d), k = max(0., 1. - l2 / (lampPos[i].w * lampPos[i].w));
    if (k > 0.) lamps += lampCol[i] * (k * k * (dot(N, d) * inversesqrt(l2) * .7 + .3) / (l2 + .25)) * RECIPROCAL_PI;
  }
  lamps = max(lamps, 0.);
  vec3 c = a.rgb * (1. - metal) * (base + sun + lamps);
  // Reflections: the sky, dimmed where little light arrives, and the sun itself
  float nv = max(dot(N, V), 0.), occ = min(1.3, dot(base, vec3(.2126, .7152, .0722)) / (skyLum * gain));
  vec3 f0 = mix(vec3(.04), a.rgb, metal), F = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - nv, 5.);
  // A face seen edge-on is a hair-thin strip: without this its reflection sparkles.
  F *= smoothstep(0., .07, dot(vN, V));
  c += F * mirror(reflect(-V, N), rough) * occ * mix(1., .55, rough);
  if (nl > 0.) {
    vec3 H = normalize(sunDir + V); float al = rough * rough + .003, nh = max(dot(N, H), 0.), dn = nh * nh * (al * al - 1.) + 1.;
    c += min(vec3(9.), sunCol * nl * F * (al * al / (PI * dn * dn)) * .3);
  }
#endif
#ifdef CLEAR
  float al2 = .16 + .5 * pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vP))), 3.);
  a.a = al2;
#endif
  c = swept(c);
  float fd = length(cameraPosition - vP);
  c = mix(c, fogColor, clamp((fd - fogSpan.x) / (fogSpan.y - fogSpan.x), 0., 1.));
  gl_FragColor = vec4(c, a.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const METAL: Record<string, number> = { metal: 0.9, paint: 0.1 };
export interface Look { baked?: boolean; map?: THREE.Texture | null; bumps?: THREE.Texture | null; moving: boolean; soft: boolean }

export function mapMaterial(kind: string, o: Look) {
  const defines: Record<string, string> = { SWEEPS: String(SWEEPS) };
  if (o.baked) defines.BAKED = '';
  if (o.map) defines.MAPPED = '';
  if (o.bumps) defines.BUMPS = '';
  if (o.moving) defines.MOVING = '';
  if (o.soft) defines.SOFT = '';
  if (kind === 'zellige' || kind === 'oldpaint') defines.MASKED = '';
  if (kind === 'glow') defines.GLOWS = '';
  if (kind === 'leaf') defines.CUT = '';
  if (kind === 'glass') defines.CLEAR = '';
  // One picture with many different things on it, for maps built from blocks (art/atlas.py).
  if (kind === 'facade' || kind === 'statue') defines.PRINTED = '';
  if (kind === 'statue') defines.SWAYS = '';
  const see = kind === 'glass' || kind === 'sign';
  const m = new THREE.ShaderMaterial({
    name: `map-${kind}`, defines, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { ...shared, map: { value: o.map ?? null }, bumps: { value: o.bumps ?? null }, metal: { value: METAL[kind] ?? 0 }, bumpK: { value: 1 }, uvK: { value: kind === 'sign' ? 1 : kind === 'statue' ? 1 / 8192 : 1 / 512 } },
    transparent: see, depthWrite: !see, side: kind === 'leaf' ? THREE.DoubleSide : THREE.FrontSide,
    ...(kind === 'sign' ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}),
  });
  m.shadowSide = THREE.DoubleSide;
  return m;
}
