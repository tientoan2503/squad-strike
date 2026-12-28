import * as THREE from 'three';
import { after, swap, type Patch } from '../render/surface';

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

/** A copy of a material that takes its ambient light from `light`. A `Patch` in `userData.patch` adds a surface treatment. */
export function lit<T extends THREE.Material>(mat: T, light: Light): T {
  const m = mat.clone() as T, patch = mat.userData.patch as Patch | undefined;
  if (!(m instanceof THREE.MeshStandardMaterial)) return m;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u);
    s.fragmentShader = swap(after(s.fragmentShader, 'common', PARS), '#include <lights_fragment_maps>', MAPS);
    patch?.apply(s);
  };
  m.customProgramCacheKey = () => `probe ${patch?.key ?? ''}`;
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
