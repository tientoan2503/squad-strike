import * as THREE from 'three';
import type { Joints, V3 } from './kit';

/** Strongest change for each part, reached at slim = 1. Girth is measured across the limb. */
const LEG = 1.06, GIRTH = { upper: 0.86, fore: 0.9, thigh: 0.85, shin: 0.84 }, WAIST = 0.83, CHEST = 0.93, HIPS = 0.92, DEPTH = 0.92;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Draws a character out toward stylised proportions: longer legs, narrow waist, thin limbs. The head and total height stay.
 * Returns the matching joints and a function that reshapes a mesh in place. Meshes also get `sleeve`, the place along the arm: 0 shoulder, 1 elbow, 2 wrist.
 */
export function physique(j: Joints, bones: string[], slim: number) {
  const to = (k: number) => lerp(1, k, slim), hip = j.hip[0][1], neck = j.neck[1], raised = hip * to(LEG);
  const height = (y: number) => (y < hip ? y * to(LEG) : y < neck ? raised + ((y - hip) * (neck - raised)) / (neck - hip) : y);
  const width = (y: number) => (y < j.waist[1] ? lerp(to(HIPS), to(WAIST), ease(hip, j.waist[1] + 0.05, y)) : lerp(to(WAIST), to(CHEST), ease(j.waist[1] + 0.05, j.shoulder[0][1] - 0.08, y)));
  const trunk = ([x, y, z]: V3): V3 => {
    // Back to the original size at the collar, where torso, neck and head share the same cloth.
    const k = ease(j.shoulder[0][1] - 0.02, neck - 0.01, y);
    return [x * lerp(width(y), 1, k), height(y), z * lerp(to(DEPTH), 1, k)];
  };
  const shift = (at: V3) => { const t = trunk(at); return [t[0] - at[0], t[2] - at[2]]; };

  /** Narrows around the line from a to b and follows the joint that carries the limb. */
  const limb = (a: V3, b: V3, girth: number, carried: number[]) => (p: V3): V3 => {
    const k = Math.min(1, Math.max(0, (p[1] - a[1]) / (b[1] - a[1] || 1))), x = lerp(a[0], b[0], k), z = lerp(a[2], b[2], k);
    return [x + (p[0] - x) * to(girth) + carried[0], height(p[1]), z + (p[2] - z) * to(girth) + carried[1]];
  };
  const move: Record<string, (p: V3) => V3> = { hips: trunk, spine: trunk, torso: trunk, neck: trunk, head: (p) => p };
  for (const i of [0, 1]) {
    const arm = shift(j.shoulder[i]), leg = shift(j.hip[i]), whole = (by: number[]) => (p: V3): V3 => [p[0] + by[0], height(p[1]), p[2] + by[1]];
    const upper = limb(j.shoulder[i], j.elbow[i], GIRTH.upper, arm), fore = limb(j.elbow[i], j.wrist[i], GIRTH.fore, arm), thigh = limb(j.hip[i], j.knee[i], GIRTH.thigh, leg), shin = limb(j.knee[i], j.ankle[i], GIRTH.shin, leg);
    Object.assign(move, {
      ['shoulder' + i]: upper, ['upper' + i]: upper, ['elbow' + i]: fore, ['fore' + i]: fore, ['wrist' + i]: whole(arm), ['hand' + i]: whole(arm),
      ['groin' + i]: thigh, ['thigh' + i]: thigh, ['knee' + i]: shin, ['shin' + i]: shin, ['foot' + i]: whole(leg),
    });
  }
  const by = bones.map((b) => move[b]), arm = bones.map((b) => /^(upper|elbow|fore|wrist|hand)\d/.test(b));
  const along = ([x, y]: V3) => { const i = x > 0 ? 1 : 0, s = j.shoulder[i][1], e = j.elbow[i][1], w = j.wrist[i][1]; return Math.max(0, y > e ? (s - y) / (s - e) : 1 + (e - y) / (e - w)); };
  const pair = (n: string, ps: [V3, V3]): [V3, V3] => [move[n + 0](ps[0]), move[n + 1](ps[1])];
  const joints: Joints = {
    ...j, waist: trunk(j.waist), shoulder: pair('wrist', j.shoulder), elbow: pair('wrist', j.elbow), wrist: pair('wrist', j.wrist),
    hip: pair('foot', j.hip), knee: pair('foot', j.knee), ankle: pair('foot', j.ankle), toe: pair('foot', j.toe),
  };
  const reshape = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position.array, b = g.attributes.skinIndex.array, w = g.attributes.skinWeight.array, sleeve = new Float32Array(p.length / 3);
    for (let v = 0; v < p.length / 3; v++) {
      const at: V3 = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
      let x = 0, y = 0, z = 0, sum = 0, onArm = 0;
      for (let k = v * 4; k < v * 4 + 4; k++) {
        if (!w[k]) continue;
        const q = by[b[k]](at);
        x += q[0] * w[k]; y += q[1] * w[k]; z += q[2] * w[k]; sum += w[k];
        if (arm[b[k]]) onArm += w[k];
      }
      p[v * 3] = x / sum; p[v * 3 + 1] = y / sum; p[v * 3 + 2] = z / sum;
      sleeve[v] = (along(at) * onArm) / sum;
    }
    g.setAttribute('sleeve', new THREE.BufferAttribute(sleeve, 1));
  };
  return { joints, reshape };
}
