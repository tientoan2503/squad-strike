import * as THREE from 'three';
import { GRAIN, REPAINT, after, blockLight, swap, trackSpot } from '../render/surface';
import type { Kit } from './kit';
import { MAPS, PARS, type Light } from './light';
import { dress } from './looks';
import type { Sleeves } from './sleeves';

/** Looks that change while playing. rim: colour and strength of an edge glow, chill: 0..1 cold tint. */
export class Mood {
  readonly u = { team: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, rimK: { value: 0 }, chill: { value: 0 } };
}

/** aux, per vertex: metal, glow, team accent, skin or hair. */
const BODY = `
varying vec4 vAux;
varying float vSleeve;
uniform vec3 team, rim, cloth, tone, panel, trim;
uniform vec2 cut;
uniform float rimK, chill;
/** Colour blocking of the outfit: signature colour in the middle, panels on sleeves and flanks, a thin line between. */
vec3 tailored() {
  // Distance to the nearest cut in metres, positive inside a panel.
  float sleeve = ( vSleeve - cut.x ) * 0.27, flank = cut.y * step( vSleeve, 0.05 ) > 0.5 ? abs( vSpot.x ) - 0.085 - 0.3 * smoothstep( 1.0, 1.5, vSpot.y ) : -1.0;
  float d = max( sleeve, flank );
  return mix( mix( tone, panel, smoothstep( -0.0015, 0.0015, d ) ), trim, 1.0 - smoothstep( 0.0025, 0.0045, abs( d ) ) );
}
`;
/** Reads the texture this many levels coarser, which melts small wrinkles and noise into clean areas. */
const PAINTERLY = '1.2';

/** self: for the player's own body, whose cloth is kept in front of the legs under it. */
export function bodyMaterial(kit: Kit, light: Light, mood: Mood, self = false) {
  const m = new THREE.MeshStandardMaterial({ map: kit.color, normalMap: kit.detail }), look = dress(kit.id);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u, mood.u, look);
    trackSpot(s);
    s.vertexShader = after(after(s.vertexShader, 'common', 'attribute vec4 aux;\nattribute float sleeve;\nvarying vec4 vAux;\nvarying float vSleeve;'), 'begin_vertex', 'vAux = aux;\nvSleeve = sleeve;');
    // Moved straight toward the eye: same place on screen, only nearer than what would poke through.
    if (self) s.vertexShader = after(after(s.vertexShader, 'common', 'attribute float lift;'), 'project_vertex', 'gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - 0.07 * lift / max( length( mvPosition.xyz ), 0.2 ) ), 1.0 );');
    let f = after(blockLight(s.fragmentShader, 'vAux.w * 0.75'), 'common', PARS + GRAIN + REPAINT + BODY);
    f = swap(f, '#include <map_fragment>', `float skin = vAux.w, worn = ( 1.0 - skin ) * ( 1.0 - vAux.y ), blur = ${PAINTERLY} * worn * ( 1.0 - vAux.x );
      diffuseColor.rgb = texture2D( map, vMapUv, blur ).rgb;
      float coloured = isPaint( diffuseColor.rgb, cloth ) * worn;
      vec3 plain = mix( vec3( lum( diffuseColor.rgb ) ), diffuseColor.rgb, mix( 1.0, 0.62, worn ) );
      diffuseColor.rgb = mix( plain, repaint( diffuseColor.rgb, cloth, tailored() ), coloured );
      // Wide brush strokes, and a figure that gets darker and cooler toward the feet so the eye goes to the head.
      float stroke = grain( vSpot * vec3( 9.0, 3.5, 9.0 ) );
      diffuseColor.rgb *= mix( 1.0, 0.9 + 0.2 * stroke, worn );
      diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.62, 0.68, 0.8 ), vec3( 1.0 ), smoothstep( 0.0, 1.15, vSpot.y ) ), worn );
      diffuseColor.rgb = mix( diffuseColor.rgb, team * ( 0.35 + 0.65 * dot( diffuseColor.rgb, vec3( 0.333 ) ) ), vAux.z );`);
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( texture2D( normalMap, vNormalMapUv ).b, 0.72, 0.6 * ( 1.0 - vAux.x ) );');
    f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.x;');
    f = swap(f, '#include <normal_fragment_maps>', `vec3 mapN;
      mapN.xy = ( texture2D( normalMap, vNormalMapUv, blur ).xy * 2.0 - 1.0 ) * 0.7;
      mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
      normal = normalize( tbn * mapN );`);
    f = swap(f, '#include <emissivemap_fragment>', `float grazing = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), edge = grazing * grazing * grazing;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.35, 0.62, 0.85 ) * ( 0.25 + dot( diffuseColor.rgb, vec3( 0.5 ) ) ), chill * 0.6 );
      // Light from the sky along the upper contour lifts the figure off the background.
      vec3 contour = probeUp * ( diffuseColor.rgb + 0.08 ) * smoothstep( 0.55, 0.8, grazing ) * smoothstep( -0.3, 0.6, inverseTransformDirection( normal, viewMatrix ).y ) * 0.9;
      totalEmissiveRadiance = diffuseColor.rgb * vAux.y * 2.0 + contour + rim * edge * rimK;`);
    s.fragmentShader = swap(f, '#include <lights_fragment_maps>', MAPS);
  };
  m.customProgramCacheKey = () => (self ? 'agent self' : 'agent');
  return m;
}

/** For the arms of first person. Their picture is shown as it is painted; where it is half see-through there is bare skin instead of cloth. */
export function armMaterial(arms: Sleeves, light: Light, mood: Mood) {
  const m = new THREE.MeshStandardMaterial({ map: arms.color, normalMap: arms.detail, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u, mood.u);
    let f = after(blockLight(s.fragmentShader, 'bare * 0.75'), 'common', `${PARS}uniform vec3 rim;\nuniform float rimK, chill;\nfloat bare = 0.0;\n`);
    f = swap(f, '#include <map_fragment>', `vec4 painted = texture2D( map, vMapUv );
      diffuseColor.rgb = painted.rgb;
      bare = smoothstep( 0.9, 0.6, painted.a );`);
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( texture2D( normalMap, vNormalMapUv ).b, 0.62, bare );');
    f = swap(f, '#include <normal_fragment_maps>', `vec3 mapN;
      mapN.xy = ( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0 ) * ( 1.0 - bare );
      mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
      normal = normalize( tbn * mapN );`);
    f = swap(f, '#include <emissivemap_fragment>', `float grazing = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), edge = grazing * grazing * grazing;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.35, 0.62, 0.85 ) * ( 0.25 + dot( diffuseColor.rgb, vec3( 0.5 ) ) ), chill * 0.6 );
      vec3 contour = probeUp * ( diffuseColor.rgb + 0.08 ) * smoothstep( 0.55, 0.8, grazing ) * smoothstep( -0.3, 0.6, inverseTransformDirection( normal, viewMatrix ).y ) * 0.9;
      totalEmissiveRadiance = contour + rim * edge * rimK;`);
    s.fragmentShader = swap(f, '#include <lights_fragment_maps>', MAPS);
  };
  m.customProgramCacheKey = () => 'arms';
  return m;
}

/** The dark inside of a body cut open. It lies a little deeper than it is, so it never shows through thin cloth. */
export function liningMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = after(s.vertexShader, 'project_vertex', 'gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + 0.12 / max( length( mvPosition.xyz ), 0.1 ) ), 1.0 );');
  };
  m.customProgramCacheKey = () => 'lining';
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
      gl_Position.xy += push / max( length( push ), 1e-4 ) * gl_Position.w * mix( 0.0013, 0.0034, far ) * vec2( projectionMatrix[0][0] / projectionMatrix[1][1], 1.0 );
      gl_Position.z += 0.0004 * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => 'outline';
  return m;
}
