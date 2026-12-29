import * as THREE from 'three';
import { NOISE } from '../effects/glsl';
import { shared } from './mapshader';

const time = { value: 0 };
/** Moves the ripples; call once per frame. */
export const flow = () => { time.value = performance.now() / 1000; };

/** One flat sheet of water. The ground hides whatever of it lies too deep in the banks. plain: no sky in it and no sparkle. */
export function water({ r: [x0, z0, x1, z1], y }: { r: number[]; y: number }, plain: boolean) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const { skyLow, skyMid, sunDir, sunCol, fogColor, fogSpan, sunMap, sunMat } = shared;
  const mat = new THREE.ShaderMaterial({
    name: 'map-water', transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: plain ? { PLAIN: '' } : {},
    uniforms: { t: time, skyLow, skyMid, sunDir, sunCol, fogColor, fogSpan, sunMap, sunMat },
    vertexShader: 'uniform mat4 sunMat; varying vec3 vP; varying vec4 vS; void main(){ vP = position; vS = sunMat * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp sampler2DShadow; varying vec3 vP; varying vec4 vS; uniform float t; uniform vec3 skyLow, skyMid, sunDir, sunCol, fogColor; uniform vec2 fogSpan; uniform sampler2DShadow sunMap; ${NOISE}
      float wave(vec2 p){ return n(p * .9 + vec2(0., t * .55)) * .6 + n(p * 2.1 - vec2(t * .3, -t * .8)) * .4; }
      void main(){
        vec3 V = cameraPosition - vP; float d = length(V); V /= d;
        float w = wave(vP.xz), e = .12;
        vec3 N = normalize(vec3(w - wave(vP.xz + vec2(e, 0.)), .55, w - wave(vP.xz + vec2(0., e))));
        float lit = texture(sunMap, vec3(vS.xy, vS.z - .0007)) * .75 + .25, F = .04 + .7 * pow(1. - max(abs(dot(N, V)), 0.), 4.);
        vec3 c = mix(vec3(.05, .19, .20), vec3(.12, .36, .33), w) * (skyMid + .35) * (.55 + .6 * lit);
        // Thin bright lines run with the stream, painted rather than real.
        c += vec3(.5, .62, .58) * smoothstep(.035, .0, abs(w - .56)) * .4 * lit * smoothstep(45., 8., d);
        float a = .62;
        #ifndef PLAIN
          c = mix(c, mix(skyLow, skyMid, clamp(reflect(-V, N).y, 0., 1.)), F);
          c += sunCol * .5 * pow(max(dot(N, normalize(sunDir + V)), 0.), 220.) * lit;
        #endif
        a = mix(a, .95, F);
        c = mix(c, fogColor, clamp((d - fogSpan.x) / (fogSpan.y - fogSpan.x), 0., 1.));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 42;
  return m;
}
