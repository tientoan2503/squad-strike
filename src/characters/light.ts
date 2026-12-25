import * as THREE from 'three';

/** Diffuse light arriving at one spot: linear and already divided by pi, so a white surface facing up shows exactly `up`. sun: 0..1. */
export interface Probe { up: THREE.Color; side: THREE.Color; down: THREE.Color; sun: number }

/** Shader inputs for one soldier or one pair of arms. Every material dressed with it follows the same light. */
export class Light {
  readonly u = {
    probeUp: { value: new THREE.Color(0.55, 0.55, 0.55) },
    probeSide: { value: new THREE.Color(0.45, 0.45, 0.45) },
    probeDown: { value: new THREE.Color(0.3, 0.3, 0.3) },
    /** How bright reflections of the sky are here compared with open ground. */
    probeGloss: { value: 0.75 },
  };
  set(l: Probe) {
    const u = this.u, s = l.side;
    u.probeUp.value.copy(l.up);
    u.probeSide.value.copy(s);
    u.probeDown.value.copy(l.down);
    u.probeGloss.value = (s.r * 0.2126 + s.g * 0.7152 + s.b * 0.0722) / 0.6;
  }
}

export const swap = (src: string, from: string, to: string) => {
  if (!src.includes(from)) throw new Error(`Shader text not found: ${from}`);
  return src.replaceAll(from, to);
};
/** Declarations that MAPS relies on. */
export const PARS = `
uniform vec3 probeUp, probeSide, probeDown;
uniform float probeGloss;
vec3 probeLight( vec3 n ) { return mix( probeSide, n.y > 0.0 ? probeUp : probeDown, n.y * n.y ); }
`;
/** The stock chunk with the probe in place of the environment's diffuse light, and its reflections scaled. */
export const MAPS = `
#ifdef RE_IndirectDiffuse
  irradiance += PI * probeLight( transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ) );
#endif
` + swap(swap(THREE.ShaderChunk.lights_fragment_maps,
  'irradiance += getIBLIrradiance( geometryNormal );', ''),
  'radiance += iblRadiance;', 'radiance += iblRadiance * probeGloss;');

/** Fine grain, soft smudges and lengthwise scratches, so that large painted faces do not look like plastic blocks. */
const WORN = `
varying vec3 vSpot;
float grain( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec4 a = vec4( 0.0, 57.0, 113.0, 170.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) );
  vec4 lo = mix( fract( sin( a ) * 43758.5453 ), fract( sin( a + 1.0 ) * 43758.5453 ), f.x );
  return mix( mix( lo.x, lo.y, f.y ), mix( lo.z, lo.w, f.y ), f.z );
}
`;
/** A copy of a material that takes its ambient light from `light`. All copies share one shader program, or two: `userData.worn` adds surface wear. */
export function lit<T extends THREE.Material>(mat: T, light: Light): T {
  const m = mat.clone() as T, worn = !!mat.userData.worn;
  if (!(m instanceof THREE.MeshStandardMaterial)) return m;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u);
    s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>' + PARS + (worn ? WORN : '')), '#include <lights_fragment_maps>', MAPS);
    if (!worn) return;
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vSpot;'), '#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    s.fragmentShader = swap(s.fragmentShader, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float smudge = grain( vSpot * 38.0 ) * 0.6 + grain( vSpot * 95.0 ) * 0.4, line = grain( vSpot * vec3( 420.0, 420.0, 16.0 ) );
      float scratch = smoothstep( 0.80, 0.94, line ) * smoothstep( 0.45, 0.75, smudge );
      diffuseColor.rgb = diffuseColor.rgb * ( 0.80 + 0.36 * smudge ) + scratch * 0.045;
      roughnessFactor = clamp( roughnessFactor + ( 0.5 - smudge ) * 0.34 - scratch * 0.15, 0.08, 1.0 );`);
  };
  m.customProgramCacheKey = () => (worn ? 'probe worn' : 'probe');
  return m;
}

/** Gives everything under `root` materials of its own that follow `light`. `made` maps shared materials to those copies. */
export function relight(root: THREE.Object3D, light: Light, made: Map<THREE.Material, THREE.Material>) {
  root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = own(o.material as THREE.Material, light, made); });
}
export function own(mat: THREE.Material, light: Light, made: Map<THREE.Material, THREE.Material>) {
  let m = made.get(mat);
  if (!m) made.set(mat, (m = lit(mat, light)));
  return m;
}
