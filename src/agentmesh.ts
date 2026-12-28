import * as THREE from 'three';
import { file, picture } from './files';
/** Skins made on /dev/skins.html: `use` names the one an agent wears, `list` has them all. */
import SKINS from './skins.json';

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

const swap = (src: string, from: string, to: string) => {
  if (!src.includes(from)) throw new Error(`Shader text not found: ${from}`);
  return src.replaceAll(from, to);
};
const PARS = `
uniform vec3 probeUp, probeSide, probeDown;
uniform float probeGloss;
vec3 probeLight( vec3 n ) { return mix( probeSide, n.y > 0.0 ? probeUp : probeDown, n.y * n.y ); }
`;
/** The stock chunk with the probe in place of the environment's diffuse light, and its reflections scaled. */
const MAPS = `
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

// ---------------------------------------------------------------- character files (made by art/agents.py)

type V3 = [number, number, number];
type Pair = [V3, V3];
/** Rest pose, right side first. */
interface Joints {
  shoulder: Pair; elbow: Pair; wrist: Pair; hip: Pair; knee: Pair; ankle: Pair; toe: Pair;
  waist: V3; neck: V3; top: V3; hand: [Record<'along' | 'palm' | 'across', V3>, Record<'along' | 'palm' | 'across', V3>];
}
type Part = { verts: number } & Record<'p' | 'n' | 'uv' | 'b' | 'w' | 'm' | 'i', [number, number]>;
interface Head { bones: string[]; min: V3; size: V3; near: Part; far: Part; joints: Joints }

export interface Kit {
  id: string; bones: string[]; joints: Joints;
  near: THREE.BufferGeometry; far: THREE.BufferGeometry; arms: THREE.BufferGeometry;
  color: THREE.Texture; detail: THREE.Texture;
}

const kits = new Map<string, Kit>();
const loading = new Map<string, Promise<Kit>>();
export const kitOf = (id: string) => kits.get(id);
export function whenKit(id: string) {
  let p = loading.get(id);
  if (!p) {
    p = load(id).then((k) => { kits.set(id, k); return k; });
    p.catch(() => loading.delete(id)); // a later call may try again
    loading.set(id, p);
  }
  return p;
}

/** Fetches characters. Calling it again for ones already here costs nothing. */
export async function loadAgents(ids: string[], onProgress?: (k: number) => void) {
  let n = 0;
  await Promise.all(ids.map((id) => whenKit(id).then(() => onProgress?.(++n / ids.length))));
}

async function unpack(path: string) {
  const text = atob(((await (await file(path)).json()) as string[]).join('')), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function texture(path: string, space: string) {
  const t = new THREE.Texture(await picture(path));
  t.flipY = false; // the picture arrives already flipped
  t.colorSpace = space;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The picture with an agent's colours: its own, or the one of a skin. */
export const colorsOf = (id: string, skin = (SKINS.use as Record<string, string | undefined>)[id] ?? '') => (skin ? `agents/skins/${id}-${skin}.webp` : `agents/${id}_c.webp`);

async function load(id: string): Promise<Kit> {
  const base = `agents/${id}`;
  const [buf, color, detail] = await Promise.all([unpack(`${base}.json`), texture(colorsOf(id), THREE.SRGBColorSpace), texture(`${base}_n.webp`, THREE.NoColorSpace)]);
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Head;
  const near = geometry(buf, 4 + size, head, head.near);
  return { id, bones: head.bones, joints: head.joints, near, far: geometry(buf, 4 + size, head, head.far), arms: armsOf(near, head.bones), color, detail };
}

function geometry(buf: ArrayBuffer, at: number, h: Head, part: Part) {
  const g = new THREE.BufferGeometry(), n = part.verts, q = new Uint16Array(buf, at + part.p[0], part.p[1]), p = new Float32Array(n * 3);
  for (let i = 0; i < p.length; i++) p[i] = h.min[i % 3] + (q[i] / 65535) * h.size[i % 3];
  // Three bytes per normal are padded to four, the alignment graphics cards want.
  const s = new Int8Array(buf, at + part.n[0], part.n[1]), nor = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = s[i * 3 + k];
  const bytes = (k: 'b' | 'w' | 'm') => new Uint8Array(buf, at + part[k][0], part[k][1]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, at + part.uv[0], part.uv[1]), 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bytes('b'), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(bytes('w'), 4, true));
  g.setAttribute('aux', new THREE.BufferAttribute(bytes('m'), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + part.i[0], part.i[1]), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  return g;
}

/** The same mesh cut down to the arms, with everything above the elbow hung on the upper arm: there is no torso in first person. */
function armsOf(near: THREE.BufferGeometry, bones: string[]) {
  const arm = bones.map((b) => /^(upper|fore|hand|elbow|wrist|shoulder)\d/.test(b)), moved = bones.map((b, i) => (b.startsWith('shoulder') ? bones.indexOf('upper' + b.slice(-1)) : i));
  const ix = near.attributes.skinIndex.array, w = near.attributes.skinWeight.array, src = near.index!.array, x = near.attributes.position.array, out: number[] = [];
  const jx = new Uint8Array(ix.length), jw = new Uint8Array(w.length), on = new Uint8Array(ix.length / 4);
  for (let v = 0; v < on.length; v++) {
    let s = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (arm[ix[k]]) { s += w[k]; jx[k] = moved[ix[k]]; jw[k] = w[k]; } else jx[k] = bones.indexOf(x[v * 3] > 0 ? 'upper1' : 'upper0');
    on[v] = s > 128 ? 1 : 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (!arm[ix[k]]) jw[k] = w[k];
  }
  for (let i = 0; i < src.length; i += 3) if (on[src[i]] && on[src[i + 1]] && on[src[i + 2]]) out.push(src[i], src[i + 1], src[i + 2]);
  const g = new THREE.BufferGeometry();
  for (const k in near.attributes) g.setAttribute(k, near.attributes[k]);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(jx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4, true));
  g.setIndex(out);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  return g;
}

/** The dark inside of a body cut open. It lies a little deeper than it is, so it never shows through thin cloth. */
export function liningMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', `#include <project_vertex>
      gl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + 0.12 / max( length( mvPosition.xyz ), 0.1 ) ), 1.0 );`);
  };
  m.customProgramCacheKey = () => 'lining';
  return m;
}

/** Looks that change while playing. rim: colour and strength of an edge glow, chill: 0..1 cold tint. */
export class Mood {
  readonly u = { team: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, rimK: { value: 0 }, chill: { value: 0 } };
}

const BODY = `
varying vec4 vAux;
uniform vec3 team, rim;
uniform float rimK, chill;
`;
/** self: for the player's own body, whose cloth is kept in front of the legs under it. */
export function bodyMaterial(kit: Kit, light: Light, mood: Mood, self = false) {
  const m = new THREE.MeshStandardMaterial({ map: kit.color, normalMap: kit.detail });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light.u, mood.u);
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aux;\nvarying vec4 vAux;'), '#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;');
    // Moved straight toward the eye: same place on screen, only nearer than what would poke through.
    if (self) s.vertexShader = swap(swap(s.vertexShader, 'attribute vec4 aux;', 'attribute vec4 aux;\nattribute float lift;'), '#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - 0.07 * lift / max( length( mvPosition.xyz ), 0.2 ) ), 1.0 );');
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
  m.customProgramCacheKey = () => (self ? 'agent self' : 'agent');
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

// ---------------------------------------------------------------- skeleton

const HALF = [['spine', 'hips', 'torso'], ['neck', 'torso', 'head'], ...['0', '1'].flatMap((s) => [
  ['shoulder' + s, 'torso', 'upper' + s], ['elbow' + s, 'upper' + s, 'fore' + s], ['wrist' + s, 'fore' + s, 'hand' + s], ['groin' + s, 'hips', 'thigh' + s], ['knee' + s, 'thigh' + s, 'shin' + s]])];
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
const vec = (a: V3) => new THREE.Vector3(...a);

/** Orientation with local +y along `y` and local +z as close to `z` as that allows. */
export function basis(y: THREE.Vector3, z: THREE.Vector3, out: THREE.Quaternion) {
  Y.copy(y).normalize();
  Z.copy(z).addScaledVector(Y, -z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

/** Bones of one character. Bones are flat: each is placed in the space of `root`, there is no parent chain. */
export class Rig {
  bone: Record<string, THREE.Bone> = {};
  skeleton: THREE.Skeleton;
  /** Lengths and offsets of the rest pose. */
  len: { upper: number; fore: number; thigh: number; shin: number };
  rest: Record<string, { p: THREE.Vector3; back: THREE.Quaternion }> = {};
  joints: Joints;
  constructor(kit: Kit, root: THREE.Object3D) {
    const j = (this.joints = kit.joints), q = new THREE.Quaternion(), dist = (a: V3, b: V3) => vec(a).distanceTo(vec(b));
    const at = (n: string, p: V3, r = q.identity()) => { this.rest[n] = { p: vec(p), back: r.clone().invert() }; };
    const limb = (n: string, a: V3, b: V3, z: THREE.Vector3) => at(n, a, basis(vec(b).sub(vec(a)), z, q));
    at('hips', j.waist);
    at('torso', j.waist);
    at('head', j.neck);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, bent = vec(j.elbow[i]).sub(vec(j.shoulder[i]).add(vec(j.wrist[i])).multiplyScalar(0.5));
      // The arm hangs almost straight: lean on where the point of the elbow is.
      bent.normalize().multiplyScalar(0.2).add(new THREE.Vector3(s * 0.3, 0, -1));
      limb('upper' + i, j.shoulder[i], j.elbow[i], bent);
      limb('fore' + i, j.elbow[i], j.wrist[i], bent);
      at('hand' + i, j.wrist[i], basis(vec(j.hand[i].along), vec(j.hand[i].palm).negate(), q));
      const front = new THREE.Vector3(s * 0.2, 0, 1);
      limb('thigh' + i, j.hip[i], j.knee[i], front);
      limb('shin' + i, j.knee[i], j.ankle[i], front);
      at('foot' + i, j.ankle[i], basis(new THREE.Vector3(0, 1, 0), vec(j.toe[i]).sub(vec(j.ankle[i])).setY(0), q));
    }
    const joint: Record<string, V3> = { spine: j.waist, neck: j.neck };
    for (const i of [0, 1]) Object.assign(joint, { ['shoulder' + i]: j.shoulder[i], ['elbow' + i]: j.elbow[i], ['wrist' + i]: j.wrist[i], ['groin' + i]: j.hip[i], ['knee' + i]: j.knee[i] });
    for (const n in joint) at(n, joint[n]);
    const inv: THREE.Matrix4[] = [], one = new THREE.Vector3(1, 1, 1);
    const list = kit.bones.map((n) => {
      const b = (this.bone[n] = new THREE.Bone()), r = this.rest[n];
      b.name = n;
      b.position.copy(r.p);
      b.quaternion.copy(r.back).invert();
      root.add(b);
      inv.push(new THREE.Matrix4().compose(r.p, b.quaternion, one).invert());
      return b;
    });
    this.skeleton = new THREE.Skeleton(list, inv);
    this.len = { upper: dist(j.shoulder[1], j.elbow[1]), fore: dist(j.elbow[1], j.wrist[1]), thigh: dist(j.hip[1], j.knee[1]), shin: dist(j.knee[1], j.ankle[1]) };
  }
  /** Lays a limb bone from a to b with its front turned toward `front`. */
  limb(n: string, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3) {
    const o = this.bone[n];
    basis(T.subVectors(b, a), front, o.quaternion);
    o.position.copy(a);
  }
  /** Spreads the turn of hand `i` along the arm the way a real one does, a part each for the shoulder, elbow and wrist, so that no joint is wrung. */
  share(i: number) {
    const o = this.bone['fore' + i], r = this.rest['fore' + i], h = this.rest['hand' + i];
    const rel = Q1.copy(o.quaternion).multiply(r.back).invert().multiply(Q2.copy(this.bone['hand' + i].quaternion).multiply(h.back));
    // At rest the forearm lies along its own local +y.
    Y.set(0, 1, 0).applyQuaternion(Q2.copy(r.back).invert());
    let t = 2 * Math.atan2(rel.x * Y.x + rel.y * Y.y + rel.z * Y.z, rel.w);
    // Hands turn palm up much further than palm down. Counting from there keeps the arm from flipping over near half a turn.
    const mid = i ? -Math.PI / 2 : Math.PI / 2;
    t -= 2 * Math.PI * Math.round((t - mid) / (2 * Math.PI));
    o.quaternion.multiply(Q2.setFromAxisAngle(Y.set(0, 1, 0), t * 0.6));
    this.bone['upper' + i].quaternion.multiply(Q2.setFromAxisAngle(Y, t * 0.2));
  }
  /** Places the helper bones in the middle of every bend. Call after moving the others. */
  settle(only?: RegExp) {
    for (const [h, a, b] of HALF) {
      if (only && !only.test(h)) continue;
      const A = this.bone[a], B = this.bone[b], H = this.bone[h];
      Q1.copy(A.quaternion).multiply(this.rest[a].back);
      Q2.copy(B.quaternion).multiply(this.rest[b].back);
      H.quaternion.slerpQuaternions(Q1, Q2, 0.5);
      H.position.copy(B.position);
    }
  }
}
const T = new THREE.Vector3();

export function skin(g: THREE.BufferGeometry, m: THREE.Material, rig: Rig) {
  const o = new THREE.SkinnedMesh(g, m);
  o.bind(rig.skeleton, new THREE.Matrix4());
  o.boundingSphere = g.boundingSphere; // the real one would be measured vertex by vertex
  o.castShadow = false;
  o.receiveShadow = true;
  return o;
}
