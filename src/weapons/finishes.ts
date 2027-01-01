import * as THREE from 'three';
import { GRAIN, REPAINT, after, blockLight, trackSpot, type Patch } from '../render/surface';

/** paint: the colour in the weapon's texture that gets replaced. coat: what it becomes. Weapons not listed keep the colours of their texture. */
interface Finish { paint: number; coat: number }
const FINISHES: Record<string, Finish> = {
  ar: { paint: 0x7a8048, coat: 0x5f7069 },
  ar2: { paint: 0x7a8048, coat: 0x5f7069 },
  smg: { paint: 0xe0b030, coat: 0xb48d45 },
  smg2: { paint: 0xe0b030, coat: 0xc79a3e },
  sniper: { paint: 0x3f7040, coat: 0x4b6b5c },
  lmg: { paint: 0xb0a078, coat: 0xa39578 },
  shotgun: { paint: 0x5c3a90, coat: 0x554b78 },
  pdw: { paint: 0x607080, coat: 0x66788a },
  br: { paint: 0xc04030, coat: 0x95473b },
  dmr: { paint: 0xffffff, coat: 0xa9b3b8 },
  pistol: { paint: 0xb09868, coat: 0x8f8468 },
};

/** A clean painted finish: flat areas of colour, one soft gradient over the length of the gun and light picked out along the edges. */
export function finish(id: string): Patch {
  const f = FINISHES[id], u = { paint: { value: new THREE.Color(f?.paint) }, coat: { value: new THREE.Color(f?.coat) }, coated: { value: f ? 1 : 0 } };
  return {
    key: 'finish',
    apply(s) {
      Object.assign(s.uniforms, u);
      trackSpot(s);
      let t = after(blockLight(s.fragmentShader), 'common', `${GRAIN}${REPAINT}uniform vec3 paint, coat; uniform float coated;`);
      t = after(t, 'map_fragment', `
        float painted = mix( smoothstep( 0.12, 0.3, vivid( diffuseColor.rgb ) ), isPaint( diffuseColor.rgb, paint ), coated ), stroke = grain( vSpot * vec3( 30.0, 30.0, 9.0 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, repaint( diffuseColor.rgb, paint, coat ), painted * coated );
        diffuseColor.rgb *= ( 0.92 + 0.16 * stroke ) * mix( 0.8, 1.08, smoothstep( -0.08, 0.09, vSpot.y ) );
        // The normal map leans away from flat exactly along bevels.
        float bevel = smoothstep( 0.3, 0.7, length( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.7 + 0.025, bevel * 0.8 );`);
      t = after(t, 'roughnessmap_fragment', 'roughnessFactor = mix( max( roughnessFactor, 0.42 ), 0.6, painted );');
      s.fragmentShader = after(t, 'metalnessmap_fragment', 'metalnessFactor *= 0.6 * ( 1.0 - painted );');
    },
  };
}
