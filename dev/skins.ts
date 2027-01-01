// Skins: recolour an agent or give it another picture, keep the result under a name, and choose which one the game shows. /dev/skins.html
import * as THREE from 'three';
import { colorsOf, kitOf, loadAgents } from '../src/characters/kit';
import { armsPicture } from '../src/characters/sleeves';
import { AGENTS, F } from '../src/core/defs';
import { url } from '../src/core/files';
import { loadGuns } from '../src/weapons/guns';
import BOOK from '../src/skins.json';
import { Soldier } from '../src/characters/soldier';
import { picker } from './picker';
import { PLAYERS } from './roster';
import { PLAIN, Recolor, type Swap } from './recolor';
import { viewer } from './viewer';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, btn = (id: string) => $<HTMLButtonElement>(id), field = (id: string) => $<HTMLInputElement>(id);
const SIZE = 1024, q = new URLSearchParams(location.search), book = BOOK as { use: Record<string, string>; list: Record<string, { id: string; name: string }[]> };
const { r, scene, cam, orbit } = viewer($('view'));
const MOVES: Record<string, { k: number; flags: number; relaxed: number }> = { rest: { k: 0, flags: 0, relaxed: 1 }, idle: { k: 0, flags: 0, relaxed: 0 }, run: { k: 1, flags: 0, relaxed: 0 }, crouch: { k: 0, flags: F.CROUCH, relaxed: 0 } };

let agent = q.get('agent') ?? 'loi', skin = '', soldier: Soldier | null = null, base: Recolor | null = null, original: Recolor | null = null;
if (!Object.hasOwn(AGENTS, agent)) agent = 'loi';
let swaps: Swap[] = [], grade = { ...PLAIN }, replaced = false, turn = 0;
const listOf = (id: string) => book.list[id] ?? [], nameOf = (s: string) => (s ? listOf(agent).find((x) => x.id === s)?.name ?? s : 'Gốc');
const dirty = () => !!base && (replaced || swaps.some((s) => s.from !== s.to) || grade.hue !== 0 || grade.sat !== 1 || grade.light !== 1);

/* ---------- Picture ---------- */

const sheet = $<HTMLCanvasElement>('sheet'), pen = sheet.getContext('2d', { willReadFrequently: true })!;
function dataOf(image: ImageBitmap) {
  const c = new OffscreenCanvas(SIZE, SIZE), x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(image, 0, 0, SIZE, SIZE);
  image.close();
  return x.getImageData(0, 0, SIZE, SIZE);
}
let due = false;
/** Puts the current colours on the sheet and on the figure, at most once a frame. */
function paint() {
  if (due) return;
  due = true;
  requestAnimationFrame(() => {
    due = false;
    const kit = kitOf(agent);
    if (!base || !kit) return;
    pen.putImageData(field('plain').checked ? (original ?? base).paint([], PLAIN) : base.paint(swaps, grade), 0, 0);
    kit.color.image = sheet;
    kit.color.flipY = true;
    kit.color.needsUpdate = true;
  });
  tell();
}
async function open(id: string) {
  const mine = agent, reply = await fetch(url(colorsOf(mine, id)), { cache: 'no-cache' });
  if (!reply.ok) throw new Error(`Không mở được ảnh của skin ${nameOf(id)}`);
  const next = new Recolor(dataOf(await createImageBitmap(await reply.blob())));
  if (mine !== agent) return;
  [base, original, skin] = [next, next, id];
  clear();
  list();
}
function clear() {
  swaps = [];
  grade = { ...PLAIN };
  replaced = false;
  base = original;
  field('plain').checked = false;
  rows();
  sliders();
  paint();
}

/* ---------- Panels ---------- */

function tell(text?: string) {
  const d = dirty();
  $('what').textContent = `${AGENTS[agent].name}: ${nameOf(skin)}`;
  btn('add').disabled = !d || !field('name').value.trim();
  btn('over').hidden = !skin;
  btn('over').disabled = !d;
  btn('over').textContent = `Ghi đè skin ${nameOf(skin)}`;
  btn('undo').disabled = !d;
  btn('use').disabled = !base || (book.use[agent] ?? '') === skin;
  btn('drop').disabled = !base || !skin;
  btn('lift').disabled = btn('replace').disabled = btn('download').disabled = btn('uv').disabled = !base;
  $('saved').textContent = text ?? (d ? 'Có thay đổi chưa lưu.' : '');
}
/** False when the person would rather keep what is not saved. */
const leave = () => !dirty() || confirm('Bỏ các thay đổi chưa lưu?');
function list() {
  $('skins').replaceChildren(...[{ id: '', name: 'Gốc' }, ...listOf(agent)].map((s) => {
    const b = document.createElement('button'), used = document.createElement('small');
    b.setAttribute('aria-pressed', String(s.id === skin));
    used.textContent = (book.use[agent] ?? '') === s.id ? 'đang dùng' : '';
    b.append(s.name, used);
    b.onclick = () => { if (s.id !== skin && leave()) go(() => open(s.id)); };
    return b;
  }));
  for (const b of $('agents').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === agent));
  $<HTMLAnchorElement>('try').href = `/?try=${agent}&map=yard`;
  history.replaceState(null, '', `?agent=${agent}&skin=${skin}`);
}
function rows() {
  $('swaps').replaceChildren(...swaps.map((s, n) => {
    const row = document.createElement('div'), reach = document.createElement('input'), away = document.createElement('button');
    row.className = 'swap';
    const color = (key: 'from' | 'to', label: string) => {
      const i = document.createElement('input');
      Object.assign(i, { type: 'color', value: s[key], title: label, oninput: () => { s[key] = i.value; paint(); } });
      i.setAttribute('aria-label', label);
      return i;
    };
    Object.assign(reach, { type: 'range', min: '0.02', max: '0.3', step: '0.005', value: String(s.reach), title: 'Độ lan sang màu gần giống', oninput: () => { s.reach = +reach.value; paint(); } });
    reach.setAttribute('aria-label', 'Độ lan sang màu gần giống');
    Object.assign(away, { textContent: '×', title: 'Bỏ màu này', onclick: () => { swaps.splice(n, 1); rows(); paint(); } });
    away.setAttribute('aria-label', 'Bỏ màu này');
    row.append(color('from', 'Màu cũ'), '→', color('to', 'Màu mới'), reach, away);
    return row;
  }));
}
const KNOBS = ['hue', 'sat', 'light'] as const;
function sliders() { for (const k of KNOBS) field(k).value = String(grade[k]); }
for (const k of KNOBS) field(k).oninput = () => { grade[k] = +field(k).value; paint(); };
field('plain').onchange = () => paint();
field('name').oninput = () => tell();
btn('undo').onclick = () => { if (leave()) clear(); };

/** Runs something that may fail and shows what went wrong. */
async function go(f: () => Promise<unknown>) { try { await f(); } catch (e) { tell(e instanceof Error ? e.message : String(e)); } }

/* ---------- Picking a colour ---------- */

const lifting = (on: boolean) => { document.body.classList.toggle('picking', on); btn('lift').setAttribute('aria-pressed', String(on)); btn('lift').textContent = on ? 'Bấm vào chỗ muốn đổi màu…' : 'Lấy màu trên người'; };
btn('lift').onclick = () => lifting(!document.body.classList.contains('picking'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') lifting(false); });
/** Adds the colour at a spot of the sheet, averaged a little, as it is before any change. */
function take(x: number, y: number) {
  if (!base) return;
  const d = base.paint([], PLAIN).data, sum = [0, 0, 0], at = (v: number) => Math.min(SIZE - 1, Math.max(0, Math.round(v)));
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 3; k++) sum[k] += d[(at(y + j) * SIZE + at(x + i)) * 4 + k] / 9;
  const hex = '#' + sum.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  swaps.push({ from: hex, to: hex, reach: 0.08 });
  lifting(false);
  rows();
  paint();
  $('swaps').querySelector<HTMLInputElement>('.swap:last-child input:nth-of-type(2)')?.focus();
}
let down = [0, 0];
r.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
r.domElement.addEventListener('click', (e) => {
  // A drag turns the camera and is no pick.
  if (!document.body.classList.contains('picking') || !soldier || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const box = r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(), near = (soldier as unknown as { near: THREE.SkinnedMesh }).near;
  ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), cam);
  const uv = ray.intersectObject(near, false)[0]?.uv;
  if (uv) take(uv.x * SIZE, (1 - uv.y) * SIZE);
});
sheet.onclick = (e) => { if (document.body.classList.contains('picking')) { const b = sheet.getBoundingClientRect(); take(((e.clientX - b.left) / b.width) * SIZE, ((e.clientY - b.top) / b.height) * SIZE); } };

/* ---------- Files ---------- */

async function replace(f: File | undefined) {
  if (!f) return;
  const mine = agent;
  let image: ImageBitmap;
  try { image = await createImageBitmap(f); } catch { throw new Error('Không đọc được ảnh này. Dùng PNG, JPG hoặc WebP.'); }
  if (mine !== agent) return;
  const square = image.width === image.height;
  base = new Recolor(dataOf(image));
  replaced = true;
  paint();
  if (!square) tell('Ảnh không vuông nên bị co lại, hoạ tiết có thể méo.');
}
btn('replace').onclick = () => field('file').click();
field('file').onchange = () => { const f = field('file').files?.[0]; field('file').value = ''; go(() => replace(f)); };
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('drop'); go(() => replace(e.dataTransfer?.files[0])); });
function give(c: HTMLCanvasElement, name: string) {
  c.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    Object.assign(a, { href: URL.createObjectURL(b), download: name }).click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
}
btn('download').onclick = () => give(sheet, `${agent}-${skin || 'goc'}.png`);
btn('uv').onclick = () => {
  const g = kitOf(agent)?.near, c = document.createElement('canvas'), x = c.getContext('2d')!;
  if (!g) return;
  c.width = c.height = SIZE * 2;
  x.strokeStyle = '#fff';
  x.beginPath();
  const uv = g.attributes.uv, ix = g.index!, put = (n: number, f: 'moveTo' | 'lineTo') => x[f](uv.getX(ix.getX(n)) * c.width, (1 - uv.getY(ix.getX(n))) * c.height);
  for (let i = 0; i < ix.count; i += 3) { put(i, 'moveTo'); put(i + 1, 'lineTo'); put(i + 2, 'lineTo'); put(i, 'lineTo'); }
  x.stroke();
  give(c, `${agent}-uv.png`);
};

/* ---------- Saving ---------- */

let leaving = false;
addEventListener('beforeunload', (e) => { if (dirty() && !leaving) e.preventDefault(); });
async function send(m: object, reloads = true) {
  leaving = reloads;
  const reply = await fetch('/dev/save-skin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent, ...m }) });
  if (!reply.ok) { leaving = false; throw new Error(await reply.text()); }
}
async function picture() {
  field('plain').checked = false;
  pen.putImageData(base!.paint(swaps, grade), 0, 0);
  return packed(sheet);
}
/** The arms of first person, with the same changes of colour as the body. */
async function arms() {
  let reply = await fetch(url(armsPicture(agent, skin)), { cache: 'no-cache' }), image = reply.ok ? await createImageBitmap(await reply.blob()).catch(() => null) : null;
  // A skin made before arms had pictures starts from the agent's own.
  if (!image) { reply = await fetch(url(armsPicture(agent, '')), { cache: 'no-cache' }); image = await createImageBitmap(await reply.blob()); }
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  c.getContext('2d')!.putImageData(new Recolor(dataOf(image)).paint(swaps, grade), 0, 0);
  return packed(c);
}
async function packed(c: HTMLCanvasElement) {
  const b = await new Promise<Blob | null>((f) => c.toBlob(f, 'image/webp', 0.92));
  if (b?.type !== 'image/webp') throw new Error('Trình duyệt này không lưu được WebP. Dùng Chrome hoặc Edge.');
  const s = await new Promise<string>((f) => { const x = new FileReader(); x.onload = () => f(x.result as string); x.readAsDataURL(b); });
  return s.slice(s.indexOf(',') + 1);
}
// The page reloads by itself after the list has changed. Overwriting a picture leaves the list as it was, so the page is opened again here.
btn('add').onclick = () => go(async () => {
  const name = field('name').value.trim();
  sessionStorage.setItem('dev.skin', JSON.stringify([agent, name]));
  await send({ do: 'save', name, image: await picture(), arm: await arms() });
});
btn('over').onclick = () => go(async () => {
  if (!confirm(`Ghi đè skin ${nameOf(skin)}?`)) return;
  await send({ do: 'save', id: skin, image: await picture(), arm: await arms() }, false);
  await open(skin);
  tell('Đã ghi đè.');
});
btn('use').onclick = () => { if (leave()) go(() => send({ do: 'use', id: skin })); };
btn('drop').onclick = () => { if (confirm(`Xoá skin ${nameOf(skin)}? Không lấy lại được.`)) go(() => send({ do: 'drop', id: skin })); };

/* ---------- Figure ---------- */

const people = picker($('agents'), PLAYERS, (id) => { if (leave()) go(() => choose(id, book.use[id] ?? '')); });
async function choose(id: string, s: string) {
  agent = id;
  people.show(id);
  // Until the new agent is there, nothing of the old one may be changed or saved under the new name.
  base = original = null;
  skin = '';
  lifting(false);
  tell('Đang tải…');
  await loadAgents([id]);
  if (agent !== id) return;
  soldier?.dispose();
  scene.add((soldier = new Soldier(id, 0)).root);
  soldier.relaxed = MOVES[$<HTMLSelectElement>('move').value].relaxed;
  await open(listOf(id).some((x) => x.id === s) ? s : '');
}
let last = performance.now();
await loadGuns();
r.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), m = MOVES[$<HTMLSelectElement>('move').value];
  last = now;
  if (soldier) {
    if (field('spin').checked) turn += dt * 0.6;
    soldier.root.rotation.y = turn;
    soldier.relaxed += (m.relaxed - soldier.relaxed) * (1 - Math.exp(-10 * dt));
    soldier.update(dt, { vx: 0, vz: m.k * AGENTS[agent].speed, pitch: 0, flags: m.flags });
    // Out of the way, so that a click cannot land on the gun instead of the clothes behind it.
    if (document.body.classList.contains('picking')) soldier.gun.group.visible = false;
  }
  orbit.update();
  r.render(scene, cam);
});
// After saving a new skin, come back to it.
let start = q.get('skin') ?? book.use[agent] ?? '';
try {
  const [a, name] = JSON.parse(sessionStorage.getItem('dev.skin') ?? '[]') as string[];
  const made = a === agent && listOf(agent).find((s) => s.name === name);
  if (made) { start = made.id; sessionStorage.removeItem('dev.skin'); }
} catch { /* nothing to come back to */ }
await go(() => choose(agent, start));
