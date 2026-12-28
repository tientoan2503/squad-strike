import * as THREE from 'three';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
/** An addition to a stock material's shader. Materials with the same key share one program, so anything that differs goes into uniforms. */
export interface Patch { key: string; apply(s: Shader): void }

export const swap = (src: string, from: string, to: string) => {
  if (!src.includes(from)) throw new Error(`Shader text not found: ${from}`);
  return src.replaceAll(from, to);
};
/** Adds code right after a stock shader chunk. */
export const after = (src: string, chunk: string, code: string) => swap(src, `#include <${chunk}>`, `#include <${chunk}>\n${code}`);

/** Passes the resting position to the fragment shader, so patterns stick to a surface that moves. */
export function trackSpot(s: Shader) {
  s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vSpot;'), 'begin_vertex', 'vSpot = position;');
}

/** grain: smooth 0..1 noise. */
export const GRAIN = `
varying vec3 vSpot;
float grain( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec4 a = vec4( 0.0, 57.0, 113.0, 170.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) );
  vec4 lo = mix( fract( sin( a ) * 43758.5453 ), fract( sin( a + 1.0 ) * 43758.5453 ), f.x );
  return mix( mix( lo.x, lo.y, f.y ), mix( lo.z, lo.w, f.y ), f.z );
}
`;
/** isPaint: how much a texel belongs to the area painted in one colour, whatever its shading. Near-white counts as a colour too. */
export const REPAINT = `
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float vivid( vec3 c ) { float hi = max( c.r, max( c.g, c.b ) ); return ( hi - min( c.r, min( c.g, c.b ) ) ) / max( hi, 1e-3 ); }
float isPaint( vec3 c, vec3 from ) {
  if ( vivid( from ) < 0.2 ) return smoothstep( 0.22, 0.45, lum( c ) ) * ( 1.0 - smoothstep( 0.2, 0.45, vivid( c ) ) );
  vec3 a = c - lum( c ), b = from - lum( from );
  return smoothstep( 0.6, 0.9, dot( a, b ) / max( length( a ) * length( b ), 1e-5 ) ) * smoothstep( 0.62, 0.84, vivid( c ) / vivid( from ) );
}
/** The new colour with the light and dark of the old one kept. */
vec3 repaint( vec3 c, vec3 from, vec3 to ) { return to * clamp( lum( c ) / max( lum( from ), 0.02 ), 0.2, 1.35 ); }
`;

/**
 * Lamps light a surface in two soft steps instead of an even falloff, the way a painter blocks in light and shade.
 * For the text of a fragment shader that still includes the stock lighting. soft: GLSL for 0..1, how much of the even falloff to keep.
 */
export const blockLight = (src: string, soft = '0.0') => swap(src, '#include <lights_physical_pars_fragment>', swap(THREE.ShaderChunk.lights_physical_pars_fragment,
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float facing = dot( geometryNormal, directLight.direction ), dotNL = mix( smoothstep( 0.02, 0.26, facing ) * 0.62 + smoothstep( 0.3, 0.95, facing ) * 0.38, smoothstep( 0.0, 0.85, facing ), KEEP );'.replace('KEEP', soft)));

/** Fine grain, soft smudges and lengthwise scratches, so that large painted faces do not look like plastic blocks. */
export const worn: Patch = {
  key: 'worn',
  apply(s) {
    trackSpot(s);
    s.fragmentShader = after(after(s.fragmentShader, 'common', GRAIN), 'roughnessmap_fragment', `
      float smudge = grain( vSpot * 38.0 ) * 0.6 + grain( vSpot * 95.0 ) * 0.4, line = grain( vSpot * vec3( 420.0, 420.0, 16.0 ) );
      float scratch = smoothstep( 0.80, 0.94, line ) * smoothstep( 0.45, 0.75, smudge );
      diffuseColor.rgb = diffuseColor.rgb * ( 0.80 + 0.36 * smudge ) + scratch * 0.045;
      roughnessFactor = clamp( roughnessFactor + ( 0.5 - smudge ) * 0.34 - scratch * 0.15, 0.08, 1.0 );`);
  },
};
