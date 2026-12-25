import * as THREE from 'three';
import type { Kit } from './kit';
import { MAPS, PARS, swap, type Light } from './light';

/** Looks that change while playing. rim: colour and strength of an edge glow, chill: 0..1 cold tint. */
export class Mood {
  readonly u = { team: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, rimK: { value: 0 }, chill: { value: 0 } };
}

const BODY = `
varying vec4 vAux;
uniform vec3 team, rim;
uniform float rimK, chill;
`;
export function bodyMaterial(kit: Kit, light: Light, mood: Mood) {
  const m = new THREE.MeshStandardMaterial({ map: kit.color, normalMap: kit.detail });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u, mood.u);
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aux;\nvarying vec4 vAux;'), '#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;');
    let f = swap(s.fragmentShader, '#include <common>', '#include <common>' + PARS + BODY);
    f = swap(f, '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, team * ( 0.35 + 0.65 * dot( diffuseColor.rgb, vec3( 0.333 ) ) ), vAux.z );');
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = texture2D( normalMap, vNormalMapUv ).b;');
    f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.x;');
    f = swap(f, '#include <normal_fragment_maps>', `vec3 mapN;
      mapN.xy = texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0;
      mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
      normal = normalize( tbn * mapN );`);
    f = swap(f, '#include <emissivemap_fragment>', `float edge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.35, 0.62, 0.85 ) * ( 0.25 + dot( diffuseColor.rgb, vec3( 0.5 ) ) ), chill * 0.6 );
      totalEmissiveRadiance = diffuseColor.rgb * vAux.y * 2.4 + rim * edge * rimK;`);
    s.fragmentShader = swap(f, '#include <lights_fragment_maps>', MAPS);
  };
  m.customProgramCacheKey = () => 'agent';
  return m;
}

/** A line of even thickness on screen: the back of the mesh pushed outward. */
export function outlineMaterial() {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, toneMapped: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', `#include <project_vertex>
      // Moved straight away from the eye: same place on screen, but folds and the coarser mesh no longer show it inside the figure.
      gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + 0.09 / max( length( mvPosition.xyz ), 0.1 ) ), 1.0 );
      // Normals of a back-side material arrive turned inward.
      vec2 push = ( projectionMatrix * vec4( normalize( - transformedNormal ), 0.0 ) ).xy;
      float far = clamp( gl_Position.w / 9.0, 0.0, 1.0 );
      gl_Position.xy += push / max( length( push ), 1e-4 ) * gl_Position.w * mix( 0.0028, 0.0060, far ) * vec2( projectionMatrix[0][0] / projectionMatrix[1][1], 1.0 );
      gl_Position.z += 0.0004 * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => 'outline';
  return m;
}
