import { cap } from './controls';
import { MAPS } from '../../shared/maps.js';
import { placeAt } from '../../shared/maps/carve.js';
import { PROPS } from '../../shared/props.js';
import { FOE, OWN } from '../core/defs';
import { css, el } from '../core/dom';

export interface Blip { x: number; z: number; foe: boolean; yaw?: number; name?: string }
interface Me { x: number; y: number; z: number; yaw: number }
interface Rect { min: number[]; max: number[]; k: string; on?: number; deck?: number; quad?: number[][] }
interface Plan { name: string; half: { x: number; z: number }; boxes: Rect[]; places: { n: string; r: number[][]; y: number; wet?: number; t?: string; shape?: number[][][] }[]; objects?: { id: string; p: number[]; c?: string }[]; bushes?: Rect[]; sites: { n: string; r: number[] }[] }

const SIZE = 200, ZOOM = 3.1, RIM = SIZE / 2 / ZOOM - 2.8;
/** Pixels per metre of the picture that the radar turns around. */
const DRAW = 6;

/** The round radar in the corner, the name of the place below it, and the whole map on demand. */
export class MapView {
  radar = el('canvas', { class: 'map', width: SIZE, height: SIZE });
  place = el('p', { class: 'place' });
  private title = el('b');
  private sheet = el('canvas');
  full = el('div', { class: 'fullmap', hidden: true }, el('header', {}, this.title, el('span', {}, cap('map', 'b'), ' để đóng')), this.sheet);
  private plan = document.createElement('canvas');
  private back = document.createElement('canvas');
  private info: Plan = Object.values(MAPS)[0] as unknown as Plan;
  private here = '';
  private odd = false;
  /** Where orbs wait to be taken. */
  orbs: { x: number; z: number }[] = [];

  set(id: string) {
    this.info = MAPS[id as keyof typeof MAPS] as unknown as Plan;
    this.title.textContent = this.info.name;
    this.paint(this.plan, DRAW, false);
    this.close();
  }

  toggle() {
    if (!this.full.hidden) { this.close(); return; }
    this.full.hidden = false;
    const { half } = this.info, dpr = Math.min(2, devicePixelRatio), k = Math.min((innerHeight * 0.8) / (half.z * 2), (innerWidth * 0.8) / (half.x * 2));
    this.paint(this.back, k * dpr, true);
    this.sheet.width = this.back.width;
    this.sheet.height = this.back.height;
    this.sheet.style.width = `${half.x * 2 * k}px`;
  }
  close() { this.full.hidden = true; }

  /** Draws floors, cover and sites at a number of pixels per metre. Higher floors are lighter. */
  private paint(canvas: HTMLCanvasElement, scale: number, named: boolean) {
    const { half, boxes, places, sites } = this.info, g = canvas.getContext('2d')!;
    canvas.width = Math.round(half.x * 2 * scale);
    canvas.height = Math.round(half.z * 2 * scale);
    g.scale(scale, scale);
    g.translate(half.x, half.z);
    const line = named ? 0.35 : 0.6;
    g.fillStyle = '#eef0ea';
    /** Slanted ground comes as outlines, streets as rectangles. */
    const trace = (list: number[][][]) => { g.beginPath(); for (const s of list) { s.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); } };
    g.strokeStyle = g.fillStyle;
    g.lineWidth = line * 2;
    g.lineJoin = 'round';
    for (const p of places) {
      if (p.shape) { trace(p.shape); g.stroke(); } else for (const [a, b, c, d] of p.r) g.fillRect(a - line, b - line, c - a + line * 2, d - b + line * 2);
    }
    const top = Math.max(1, ...places.map((p) => p.y));
    for (const p of places) {
      g.fillStyle = p.t ?? (p.wet ? '#2f6f8f' : `hsl(196 12% ${27 + (20 * p.y) / top}%)`);
      if (p.shape) for (const s of p.shape) { trace([s]); g.fill(); } else for (const [a, b, c, d] of p.r) g.fillRect(a, b, c - a, d - b);
    }
    g.fillStyle = '#4f7a45';
    for (const { min, max } of this.info.bushes ?? []) g.fillRect(min[0], min[2], max[0] - min[0], max[2] - min[2]);
    for (const s of sites) {
      const [a, b, c, d] = s.r;
      g.fillStyle = 'rgba(255,214,102,.30)';
      g.fillRect(a, b, c - a, d - b);
      g.strokeStyle = '#ffd666';
      g.lineWidth = 0.35;
      g.strokeRect(a, b, c - a, d - b);
    }
    for (const b of boxes) {
      if (b.on === undefined) continue;
      g.fillStyle = b.max[1] - b.on > 1.5 ? '#c3cac8' : '#8b9799';
      g.fillRect(b.min[0], b.min[2], b.max[0] - b.min[0], b.max[2] - b.min[2]);
    }
    // Round walls: only what stands higher than the ground beside it.
    for (const { quad, max } of boxes) {
      if (!quad || max[1] < 4.2) continue;
      g.fillStyle = max[1] > 5.2 ? '#c3cac8' : '#8b9799';
      g.beginPath();
      for (const [x, z] of quad) g.lineTo(x, z);
      g.fill();
    }
    // Towers and the hearts of the bases, in the colours of their teams.
    for (const { id, p, c } of this.info.objects ?? []) {
      const r = PROPS[id].mark;
      if (!r) continue;
      g.beginPath();
      g.arc(p[0], p[2], r, 0, 7);
      g.fillStyle = c ?? '#c3cac8';
      g.strokeStyle = '#f4f1e8';
      g.lineWidth = 0.45;
      g.fill();
      g.stroke();
    }
    if (named) this.letter(g);
  }

  /** Writes the name of every place in its largest rectangle, and the letters of the sites. */
  private letter(g: CanvasRenderingContext2D) {
    const face = getComputedStyle(this.place).fontFamily, area = ([a, b, c, d]: number[]) => (c - a) * (d - b), best = new Map<string, number[]>();
    for (const p of this.info.places) for (const r of p.r) if (!best.has(p.n) || area(r) > area(best.get(p.n)!)) best.set(p.n, r);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const write = (text: string, x: number, z: number, size: number, colour: string) => {
      g.font = `800 ${size}px ${face}`;
      g.lineWidth = size * 0.28;
      g.strokeStyle = 'rgba(10,18,24,.85)';
      g.strokeText(text, x, z);
      g.fillStyle = colour;
      g.fillText(text, x, z);
    };
    for (const s of this.info.sites) write(s.n, s.r[0] + 2, s.r[1] + 2.2, 4, '#ffd666');
    const taken: { x: number; z: number; w: number; h: number }[] = [];
    for (const [name, [a, b, c, d]] of best) {
      const x = (a + c) / 2, z = (b + d) / 2, size = 1.9;
      g.font = `800 ${size}px ${face}`;
      const words = name.split(' '), lines = g.measureText(name).width > (c - a) * 1.15 && d - b > size * words.length ? words : [name];
      // A site has its letter in the middle, so its name goes below.
      const under = this.info.sites.some((s) => Math.abs((s.r[0] + s.r[2]) / 2 - x) < 5 && Math.abs((s.r[1] + s.r[3]) / 2 - z) < 3.5) ? 4.2 : 0;
      const w = Math.max(...lines.map((l) => g.measureText(l).width)) / 2, h = (lines.length * size * 1.1) / 2;
      let y = z + under;
      // A bridge lies right above another place, so one of the two names moves down.
      for (const t of taken) if (Math.abs(t.x - x) < t.w + w && Math.abs(t.z - y) < t.h + h) y = t.z + t.h + h + 0.3;
      taken.push({ x, z: y, w, h });
      lines.forEach((l, i) => write(l, x, y + (i - (lines.length - 1) / 2) * size * 1.1, size, '#fff'));
    }
  }

  update(me: Me, blips: Blip[]) {
    if ((this.odd = !this.odd)) return;
    const here = placeAt(this.info, me.x, me.y, me.z);
    if (here !== this.here) this.place.textContent = this.here = here;
    this.turn(me, blips);
    if (!this.full.hidden) this.whole(me, blips);
  }

  private turn(me: Me, blips: Blip[]) {
    const g = this.radar.getContext('2d')!, c = SIZE / 2, { half } = this.info;
    g.clearRect(0, 0, SIZE, SIZE);
    g.save();
    g.beginPath();
    g.arc(c, c, c - 2, 0, 7);
    g.fillStyle = 'rgba(16,24,30,.66)';
    g.fill();
    g.clip();
    g.translate(c, c);
    g.rotate(me.yaw);
    g.scale(ZOOM, ZOOM);
    g.translate(-me.x, -me.z);
    g.globalAlpha = 0.9;
    g.drawImage(this.plan, -half.x, -half.z, half.x * 2, half.z * 2);
    g.globalAlpha = 1;
    for (const p of this.orbs) stone(g, ...rim(me, p), 1.7);
    for (const p of blips) {
      blip(g, ...rim(me, p), p.foe, 1.4);
    }
    g.restore();
    arrow(g, c, c, 0, 7);
  }

  private whole(me: Me, blips: Blip[]) {
    const g = this.sheet.getContext('2d')!, { half } = this.info, k = this.sheet.width / (half.x * 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.sheet.width, this.sheet.height);
    g.drawImage(this.back, 0, 0);
    g.setTransform(k, 0, 0, k, half.x * k, half.z * k);
    const view = g.createRadialGradient(me.x, me.z, 0, me.x, me.z, 16);
    view.addColorStop(0, 'rgba(255,255,255,.5)');
    view.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = view;
    g.beginPath();
    g.moveTo(me.x, me.z);
    g.arc(me.x, me.z, 16, -Math.PI / 2 - me.yaw - 0.65, -Math.PI / 2 - me.yaw + 0.65);
    g.fill();
    for (const p of this.orbs) stone(g, p.x, p.z, 1.6);
    g.textAlign = 'center';
    g.font = `700 1.5px ${getComputedStyle(this.place).fontFamily}`;
    for (const p of blips) {
      blip(g, p.x, p.z, p.foe, 1);
      if (!p.name) continue;
      g.lineWidth = 0.5;
      g.strokeStyle = 'rgba(10,18,24,.85)';
      g.strokeText(p.name, p.x, p.z + 2.6);
      g.fillStyle = css(p.foe ? FOE : OWN);
      g.fillText(p.name, p.x, p.z + 2.6);
    }
    arrow(g, me.x, me.z, -me.yaw, 1.7);
  }
}

/** Where to draw something on the radar: what lies outside the circle sticks to its rim. */
function rim(me: Me, p: { x: number; z: number }): [number, number] {
  const dx = p.x - me.x, dz = p.z - me.z, m = Math.min(1, RIM / (Math.hypot(dx, dz) || 1));
  return [me.x + dx * m, me.z + dz * m];
}
/** The diamond that stands for an orb. */
function stone(g: CanvasRenderingContext2D, x: number, z: number, r: number) {
  g.beginPath();
  for (const [a, b] of [[0, -1.3], [0.9, 0], [0, 1.3], [-0.9, 0]]) g.lineTo(x + a * r, z + b * r);
  g.closePath();
  g.fillStyle = '#ffc233';
  g.strokeStyle = 'rgba(10,18,24,.9)';
  g.lineWidth = r * 0.35;
  g.stroke();
  g.fill();
}
/** Mates are dots, enemies diamonds, so that colour is not the only difference. */
function blip(g: CanvasRenderingContext2D, x: number, z: number, foe: boolean, r: number) {
  g.fillStyle = css(foe ? FOE : OWN);
  g.beginPath();
  if (foe) { const q = r * 1.36; g.moveTo(x, z - q); g.lineTo(x + q, z); g.lineTo(x, z + q); g.lineTo(x - q, z); } else g.arc(x, z, r, 0, 7);
  g.fill();
}
function arrow(g: CanvasRenderingContext2D, x: number, z: number, turn: number, r: number) {
  g.save();
  g.translate(x, z);
  g.rotate(turn);
  g.scale(r, r);
  g.fillStyle = '#fff';
  g.strokeStyle = 'rgba(10,18,24,.8)';
  g.lineWidth = 0.22;
  g.beginPath();
  g.moveTo(0, -1);
  g.lineTo(0.72, 0.72);
  g.lineTo(0, 0.3);
  g.lineTo(-0.72, 0.72);
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();
}
