// The shooting range of the test map: draws its nine boards, keeps the score and shows damage and spread. Used by dev/debug.ts (everybody in the game) and dev/robot.ts (Tuna Can).
import * as THREE from 'three';
import type { World } from '../src/world/world';
import { BOXES, rayShot, sight, useMap } from '../shared/map.js';
import { DarkRoom } from './darkroom';
import { BOARD, BOARDS, STAND, TOUGH, across, group, harm, landing, solidsOf } from './targets.js';

export interface Gun { name: string; dmg: number; head: number; pellets: number; range: number; rpm: number }
interface Hit { u: number; w: number; points: number; fresh: boolean }
interface Sheet { hits: Hit[]; paint: CanvasRenderingContext2D; map: THREE.CanvasTexture }
export interface Setup { /** Goes to the line. */ stand: () => void; gun: () => Gun; /** Half-angle of the cone right now. */ cone: () => number }

const CSS = `
#range { position: fixed; left: 12px; top: 12px; z-index: 49; width: 226px; box-sizing: border-box; padding: 10px 12px; background: rgba(24,36,43,.92); color: #eef0ea; font: 13px/1.4 system-ui, sans-serif; border-radius: 4px; pointer-events: auto; max-height: calc(100vh - 24px); overflow-y: auto; }
#range button { font: inherit; color: inherit; background: #2b3b44; border: 1px solid #43565f; border-radius: 3px; padding: 3px 6px; min-width: 0; cursor: pointer; }
#range .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin: 0 0 6px; }
#range .acts :last-child { grid-column: 1 / -1; }
#range [aria-pressed=true] { background: #ffd166; color: #18242b; }
#range canvas { display: block; width: 132px; height: 132px; margin: 6px auto; }
#range p { margin: 0 0 5px; font-variant-numeric: tabular-nums; }
#range b { color: #ffd166; font-weight: 600; }
#range table { display: table; table-layout: fixed; width: 100%; margin: 0 0 5px; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
#range th, #range td { width: auto; font: 12px/1.4 system-ui, sans-serif; letter-spacing: 0; text-transform: none; text-align: right; padding: 0 2px; border: 0; background: none; }
#range th { color: #a9b8bd; }
#range tr[data-on] { color: #ffd166; }`;
/** What is left of the light of the boards in the dark room. */
const DIM = 0.4;
const SIDE = 512, PAPER = '#f1ead8', INK = '#24313c', HEART = '#d8452e';
const num = (v: number, n = 1) => v.toLocaleString('vi', { maximumFractionDigits: n }), cm = (v: number) => `${num(v * 100, v < 0.1 ? 1 : 0)} cm`;

function paintBoard({ hits, paint: g }: Sheet) {
  const px = SIDE / 2 / BOARD.r, mid = SIDE / 2;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, SIDE, SIDE);
  for (let p = 1; p <= BOARD.rings; p++) {
    const r = ((BOARD.rings + 1 - p) / BOARD.rings) * mid;
    g.beginPath();
    g.arc(mid, mid, r - 1, 0, 7);
    g.fillStyle = p === 9 ? HEART : p >= 6 ? INK : PAPER;
    g.fill();
    g.strokeStyle = p >= 6 ? PAPER : INK;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = p >= 6 ? PAPER : INK;
    g.font = '600 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (p < 9) for (const s of [-1, 1]) g.fillText(String(p), mid + s * (r - mid / 18), mid);
  }
  for (const h of hits) {
    g.beginPath();
    g.arc(mid + h.u * px, mid - h.w * px, h.fresh ? 13 : 9, 0, 7);
    g.fillStyle = h.fresh ? '#ffd166' : '#5fd0ff';
    g.fill();
    g.strokeStyle = '#0b1424';
    g.lineWidth = 3;
    g.stroke();
  }
}

export class Range {
  readonly el = document.createElement('section');
  private sheets: Sheet[] = [];
  private view: CanvasRenderingContext2D;
  private info = document.createElement('div');
  private rows = document.createElement('table'); private foot = document.createElement('p');
  private room: DarkRoom; private paints: THREE.MeshBasicMaterial[] = []; private lamp = document.createElement('button');
  private on = 0; private missed = 0; private last = 0; private was = ''; private held = '';

  constructor(world: World, private o: Setup) {
    useMap('yard');
    const seen = sight().boxes as object[], post = new THREE.MeshBasicMaterial({ color: 0x6b5236 }), all = new THREE.Group();
    for (const b of BOARDS) {
      // Only in this page: the map itself, and whoever plays on it elsewhere, knows nothing of the boards
      const solid = solidsOf(b);
      (BOXES as object[]).push(...solid);
      if (seen !== (BOXES as object[])) seen.push(...solid);
      const c = document.createElement('canvas');
      c.width = c.height = SIDE;
      const map = new THREE.CanvasTexture(c), sheet: Sheet = { hits: [], paint: c.getContext('2d')!, map };
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      paintBoard(sheet);
      this.sheets.push(sheet);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.r * 2, BOARD.r * 2), new THREE.MeshBasicMaterial({ map }));
      this.paints.push(front.material);
      front.position.set(b.x - 0.004, b.y, b.z);
      front.rotation.y = -Math.PI / 2;
      for (const s of solid) {
        const size = s.max.map((v, i) => v - s.min[i]), m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), post);
        m.position.set(s.min[0] + size[0] / 2, s.min[1] + size[1] / 2, s.min[2] + size[2] / 2);
        all.add(m);
      }
      all.add(front, this.sign(b));
    }
    world.scene.add(all);
    this.paints.push(post);
    this.room = new DarkRoom(world);

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.el.id = 'range';
    this.el.setAttribute('aria-label', 'Trường bắn');
    const acts = document.createElement('div'), c = document.createElement('canvas');
    acts.className = 'acts';
    for (const [name, f] of [['Ra vạch (F7)', () => o.stand()], ['Xoá điểm (F8)', () => this.clear()]] as const) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { f(); b.blur(); }; acts.append(b); }
    Object.assign(this.lamp, { type: 'button', textContent: 'Phòng tối (F9)', onclick: () => { this.dark(!this.room.on); this.lamp.blur(); } });
    this.lamp.setAttribute('aria-pressed', 'false');
    acts.append(this.lamp);
    c.width = c.height = 264;
    this.view = c.getContext('2d')!;
    this.el.append(acts, c, this.info, this.rows, this.foot);
    document.body.append(this.el);
    addEventListener('keydown', (e) => {
      if (this.el.hidden || !['F7', 'F8', 'F9'].includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) { if (e.code === 'F7') o.stand(); else if (e.code === 'F8') this.clear(); else this.lamp.click(); }
    });
    this.update(true);
  }

  /** Puts the dark room up around the lane, with the shooter inside, or takes it away again. */
  dark(on: boolean) {
    // The boards are lit from within; at full strength they would blind
    for (const m of this.paints) m.color.multiplyScalar(on === this.room.on ? 1 : on ? DIM : 1 / DIM);
    this.room.set(on);
    this.lamp.setAttribute('aria-pressed', String(on));
    if (on) this.o.stand();
  }
  /** Its number and distance above a board, the larger the further away it stands. */
  private sign(b: (typeof BOARDS)[number]) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 256; c.height = 80;
    g.font = '700 60px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.lineJoin = 'round';
    g.strokeStyle = '#0b1424';
    g.fillStyle = '#fff';
    const text = b.far < 40 ? `${b.n} · ${b.far} m` : String(b.n);
    g.strokeText(text, 128, 42);
    g.fillText(text, 128, 42);
    const map = new THREE.CanvasTexture(c), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false })), h = Math.max(0.2, b.far * 0.013);
    map.colorSpace = THREE.SRGBColorSpace;
    s.scale.set(h * 3.2, h, 1);
    s.position.set(b.x, b.y + BOARD.r + h * 0.6, b.z);
    return s;
  }

  clear() {
    for (const s of this.sheets) { if (!s.hits.length) continue; s.hits = []; paintBoard(s); s.map.needsUpdate = true; }
    this.on = this.missed = this.last = 0;
    this.update(true);
  }
  /** One pull of the trigger: every bullet from o along its own way. */
  shot(o: number[], dirs: number[][]) {
    const g = this.o.gun(), touched = new Set<Sheet>();
    let sum = 0, first = 0;
    for (const raw of dirs) {
      const l = Math.hypot(...raw) || 1, d = raw.map((x) => x / l), h = landing(o, d, rayShot(o, d));
      if (!h) { this.missed++; continue; }
      const s = this.sheets[h.n - 1];
      if (!touched.has(s)) for (const old of s.hits) old.fresh = false;
      s.hits.push({ u: h.u, w: h.w, points: h.points, fresh: true });
      touched.add(s);
      first ||= h.n;
      sum += harm(g, h.far).body;
    }
    for (const s of touched) { paintBoard(s); s.map.needsUpdate = true; }
    if (first) { this.on = first; this.last = Math.round(sum); }
    this.update(true);
  }

  /** Every now and then, for the spread of the moment. */
  update(all = false) {
    const g = this.o.gun();
    // Another gun, another table
    if (g.name !== this.held) { this.held = g.name; all = true; }
    const cone = this.o.cone(), b = BOARDS[(this.on || 4) - 1], s = this.sheets[b.n - 1];
    const { bodyKill, headKill } = harm(g, b.far), mean = s.hits.length ? s.hits.reduce((n, h) => n + h.points, 0) / s.hits.length : 0;
    const kill = (k: { shots: number; secs: number }) => `<b>${k.shots}</b> phát (${num(k.secs, 2)} giây)`;
    const text = `<p>Bia <b>${b.n}</b>, ${b.far} m: ${s.hits.length ? `<b>${s.hits.at(-1)!.points}</b> điểm, TB <b>${num(mean)}</b>` : 'chưa có vết đạn'}</p>`
      + `<p>Toả tâm lúc này <b>${num((cone * 180) / Math.PI, 2)}°</b>, rộng <b>${cm(across(cone, b.far))}</b> ở ${b.far} m</p>`
      + `<p>Cụm đạn đã bắn rộng <b>${s.hits.length > 1 ? cm(group(s.hits)) : '–'}</b></p>`
      + `<p>Phát vừa rồi <b>${this.last || '–'}</b> dame thân<br>Hạ ${TOUGH} máu: thân ${kill(bodyKill)}, đầu ${kill(headKill)}</p>`;
    if (text !== this.was) this.info.innerHTML = this.was = text;
    if (!all) return;
    this.view.drawImage(s.paint.canvas, 0, 0, 264, 264);
    this.rows.innerHTML = `<tr><th>Bia</th><th>m</th><th>Thân</th><th>Đầu</th><th>Viên</th><th>Điểm</th></tr>${BOARDS.map((x, i) => {
      const h = harm(g, x.far), { hits } = this.sheets[i];
      return `<tr${x.n === this.on ? ' data-on' : ''}><td>${x.n}</td><td>${x.far}</td><td>${num(h.body)}</td><td>${num(h.head)}</td><td>${hits.length || ''}</td><td>${hits.length ? num(hits.reduce((n, p) => n + p.points, 0) / hits.length) : ''}</td></tr>`;
    }).join('')}`;
    this.foot.textContent = `${g.pellets > 1 ? `Dame mỗi viên, một phát ${g.pellets} viên. ` : ''}Trượt ${this.missed} viên`;
  }
}
export { STAND };
