// Dots on the hit zones of /dev/: a large one in the middle of every part to move it, small ones on the sides of the chosen part to resize it, or on both ends of a rod to move those.
import * as THREE from 'three';
import { bodyOf } from '../shared/hit.js';
import { held as limit } from './hitrange.js';
import { isRod } from './hits';
import { COLOR } from './shapes';
import type { zoner } from './hits';

type Zoner = ReturnType<typeof zoner>;
/** axis: 0 sideways, 1 up, 2 to the front. end: which side of the part, or 0 for its middle. */
interface Dot { id: string; axis: number; end: number; mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> }
const PLACE = ['Side', 'Up', 'Out'], FAR = ['Side2', 'Up2', 'Out2'], SIZE = ['Wide', 'Tall', 'Deep'], NEAR = 14;

/** view: holds the picture `dom`. group: turned along with the zones. on: whether the dots are in use. */
export function dragger(view: HTMLElement, dom: HTMLCanvasElement, cam: THREE.PerspectiveCamera, zones: Zoner, on: () => boolean) {
  const group = new THREE.Group(), ball = new THREE.SphereGeometry(1, 14, 10), ray = new THREE.Raycaster(), v = () => new THREE.Vector3();
  const dot = (id: string, axis: number, end: number): Dot => {
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: end ? 0xffffff : COLOR[id.replace(/[LR]$/, '')], depthTest: false, transparent: true, fog: false, toneMapped: false }));
    mesh.renderOrder = 13;
    group.add(mesh);
    return { id, axis, end, mesh };
  };
  const mids = zones.parts.map((id) => dot(id, 0, 0)), ends = [0, 1, 2].flatMap((axis) => [1, -1].map((end) => dot('', axis, end))), tips = [1, 2].map((end) => dot('', -1, end));
  let held: Dot | null = null, plane = new THREE.Plane(), grab = v(), start = [0, 0, 0], sizes = [0, 0, 0];

  // The numbers count to the front, the picture counts z to the back.
  const local = (a: number[]) => v().set(a[0], a[1], -a[2]), numbers = (id: string, keys: string[]) => keys.map((k) => zones.get(id, k));
  /** Rods go along with the steps: how far both ends are from their numbers right now. */
  let rods: Record<string, number[][]> = {};
  const ends2 = (id: string) => [PLACE, FAR].map((keys, i) => rods[id]?.[i] ?? numbers(id, keys)), middle = (id: string) => (isRod(id) ? ends2(id)[0].map((v, i) => (v + ends2(id)[1][i]) / 2) : numbers(id, PLACE));
  const extent = (id: string) => (id === 'head' ? [1, 1, 1].map(() => zones.get(id, 'R') * 2) : SIZE.map((k) => zones.get(id, k)));
  /** Which way the camera looks, as the figure sees it. */
  const looking = () => cam.getWorldDirection(v()).applyQuaternion(group.quaternion.clone().invert());
  /** Puts the dots where the parts are, always the same size on screen. */
  function place(body: ReturnType<typeof bodyOf>) {
    group.visible = on();
    if (!group.visible) return;
    rods = Object.fromEntries([...body.legs, ...body.arms].map(([, a, b, , id]) => [id, [a, b].map((p) => { const [x, y, z] = p as number[]; return [x, y, -z]; })]));
    const id = zones.part(), tall = dom.clientHeight || 1, at = v();
    for (const d of mids) d.mesh.position.copy(local(middle(d.id)));
    const rod = isRod(id), mid = middle(id), size = rod ? [0, 0, 0] : extent(id), eye = looking();
    for (const d of tips) { d.id = id; d.mesh.visible = rod; if (rod) d.mesh.position.copy(local(ends2(id)[d.end - 1])); }
    for (const d of ends) {
      d.id = id;
      // Pointing at the eye it would cover the middle, and could not be dragged anyway.
      d.mesh.visible = !rod && Math.abs(eye.getComponent(d.axis)) < 0.92;
      d.mesh.position.copy(local(mid.map((m, i) => (i === d.axis ? m + (d.end * size[i]) / 2 : m))));
    }
    group.updateMatrixWorld(true);
    const px = (2 * Math.tan((cam.fov * Math.PI) / 360)) / tall;
    for (const d of [...mids, ...ends, ...tips]) d.mesh.scale.setScalar(d.mesh.getWorldPosition(at).distanceTo(cam.position) * px * (d.end ? 5 : d.id === id ? 9 : 6));
  }
  const aim = (e: PointerEvent) => {
    const b = dom.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
    return ray.ray;
  };
  /** The dot under the pointer; where the left and right limb cover each other, the one already chosen. */
  function under(e: PointerEvent) {
    if (!on() || e.target !== dom) return null;
    const b = dom.getBoundingClientRect();
    let best: Dot | null = null, least = NEAR;
    for (const d of [...mids, ...ends, ...tips]) {
      if (!d.mesh.visible) continue;
      const p = d.mesh.getWorldPosition(v()).project(cam), far = Math.hypot(((p.x + 1) / 2) * b.width + b.left - e.clientX, ((1 - p.y) / 2) * b.height + b.top - e.clientY) * (!d.end && d.id === zones.part() ? 0.5 : 1);
      if (p.z < 1 && far < least) { least = far; best = d; }
    }
    return best;
  }
  /** Where the pointer is, in the numbers of the zones; null when it points away from the plane. */
  const point = (e: PointerEvent) => { const p = aim(e).intersectPlane(plane, v()); if (!p) return null; group.worldToLocal(p); return [p.x, p.y, -p.z]; };

  // On the box around the picture, so a dot is taken before the camera or a test shot gets the press.
  view.addEventListener('pointerdown', (e) => {
    const d = e.button ? null : under(e);
    if (!d) return;
    e.stopPropagation();
    e.preventDefault();
    held = d;
    if (!d.end) zones.choose(d.id);
    [start, sizes] = isRod(d.id) ? [numbers(d.id, [...PLACE, ...FAR]), []] : [middle(d.id), extent(d.id)];
    // Slides over the plane of the figure most square to the eye: seen from the side a part moves up and to the front, never deeper into the picture. A side dot keeps to its own axis, so that one is ruled out.
    const eye = looking(), n = v();
    const face = [0, 1, 2].filter((i) => !d.end || i !== d.axis).sort((a, b) => Math.abs(eye.getComponent(b)) - Math.abs(eye.getComponent(a)))[0];
    n.setComponent(face, 1).applyQuaternion(group.quaternion);
    plane.setFromNormalAndCoplanarPoint(n, d.mesh.getWorldPosition(v()));
    const p = point(e);
    grab.fromArray(p ?? [0, 0, 0]);
    dom.style.cursor = 'grabbing';
    dom.setPointerCapture(e.pointerId);
  }, true);
  view.addEventListener('pointermove', (e) => {
    if (!held) { if (!e.buttons) dom.style.cursor = under(e) ? 'grab' : ''; return; }
    e.stopPropagation();
    const p = point(e), { id, axis, end } = held;
    if (!p) return;
    const by = p.map((x, i) => x - grab.getComponent(i));
    if (isRod(id)) { zones.set(id, Object.fromEntries([...PLACE, ...FAR].map((k, i) => [k, start[i] + (!end || (end === 1) === i < 3 ? by[i % 3] : 0)]))); return; }
    if (!end) { zones.set(id, Object.fromEntries(PLACE.map((k, i) => [k, start[i] + by[i]]))); return; }
    if (id === 'head') { zones.set(id, { R: sizes[axis] / 2 + end * by[axis] }); return; }
    // The side across stays where it is.
    const size = limit(id + SIZE[axis], sizes[axis] + end * by[axis]);
    zones.set(id, { [SIZE[axis]]: size, [PLACE[axis]]: start[axis] + (end * (size - sizes[axis])) / 2 });
  }, true);
  const drop = (e: PointerEvent) => { if (held) { e.stopPropagation(); held = null; dom.style.cursor = ''; } };
  view.addEventListener('pointerup', drop, true);
  view.addEventListener('pointercancel', drop, true);
  return { group, place };
}
