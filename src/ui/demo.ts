import { css } from '../core/dom';
import { FOE, OWN, skillName } from '../core/defs';

/** Looping diagrams of what each skill does, seen from above: you on the left, enemies on the right. */
const W = 330, H = 132, LOOP = 3200, MID = H / 2;
const own = css(OWN), foe = css(FOE), HEAL = '#6fe3a1', FIRE = '#ff8a2a', ICE = '#a9dcf5', FOG = '#cfd8dc';

const span = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const again = (id: string) => `có lại ${skillName(id)}`;

export class Pen {
  constructor(readonly c: CanvasRenderingContext2D, readonly hero: string) {}
  disc(x: number, y: number, r: number, color: string, a = 1) {
    if (r <= 0 || a <= 0) return;
    this.c.globalAlpha = a; this.c.fillStyle = color;
    this.c.beginPath(); this.c.arc(x, y, r, 0, 7); this.c.fill(); this.c.globalAlpha = 1;
  }
  ring(x: number, y: number, r: number, color: string, a = 1, w = 2, from = 0, to = 7) {
    if (r <= 0 || a <= 0) return;
    this.c.globalAlpha = a; this.c.strokeStyle = color; this.c.lineWidth = w;
    this.c.beginPath(); this.c.arc(x, y, r, from, to); this.c.stroke(); this.c.globalAlpha = 1;
  }
  box(x: number, y: number, w: number, h: number, color = '#5b6b72', a = 1) { this.c.globalAlpha = a; this.c.fillStyle = color; this.c.fillRect(x - w / 2, y - h / 2, w, h); this.c.globalAlpha = 1; }
  line(x0: number, y0: number, x1: number, y1: number, color: string, w = 2, a = 1, dash: number[] = []) {
    this.c.globalAlpha = a; this.c.strokeStyle = color; this.c.lineWidth = w; this.c.setLineDash(dash);
    this.c.beginPath(); this.c.moveTo(x0, y0); this.c.lineTo(x1, y1); this.c.stroke(); this.c.setLineDash([]); this.c.globalAlpha = 1;
  }
  text(s: string, x: number, y: number, color: string, a = 1) { this.c.globalAlpha = a; this.c.fillStyle = color; this.c.font = "700 13px 'Be Vietnam Pro', sans-serif"; this.c.textAlign = 'center'; this.c.fillText(s, x, y); this.c.globalAlpha = 1; }
  /** Somebody with a gun and a health bar; `up` lifts them off the ground. */
  body(x: number, y: number, color: string, o: { yaw?: number; hp?: number; a?: number; up?: number } = {}) {
    const { yaw = 0, hp = 1, a = 1, up = 0 } = o, dead = hp <= 0, r = 8 + up * 4;
    if (up) this.disc(x, y, 7, '#000', 0.35 * a);
    y -= up * 22;
    if (!dead) this.line(x, y, x + Math.cos(yaw) * (r + 8), y + Math.sin(yaw) * (r + 8), '#eef0ea', 3, a);
    this.disc(x, y, r, color, dead ? 0.25 * a : a);
    if (dead) { this.line(x - 4, y - 4, x + 4, y + 4, '#eef0ea', 2, a); this.line(x + 4, y - 4, x - 4, y + 4, '#eef0ea', 2, a); return; }
    this.box(x, y - r - 7, 22, 3, '#0c1419', 0.7 * a);
    this.box(x - 11 + 11 * hp, y - r - 7, 22 * hp, 3, '#eef0ea', a);
  }
  me(x: number, y: number, o: Parameters<Pen['body']>[3] = {}) { this.body(x, y, this.hero, o); if ((o.a ?? 1) > 0.5) this.ring(x, y - (o.up ?? 0) * 22, 11 + (o.up ?? 0) * 4, '#eef0ea', 0.9, 1.5); }
  boom(x: number, y: number, r: number, k: number, color = FIRE) { if (k > 0 && k < 1) { this.disc(x, y, r * ease(Math.min(1, k * 2.5)), color, 0.75 * (1 - k)); this.ring(x, y, r * (0.5 + k * 0.5), '#fff', 1 - k); } }
  /** Repeated shots between two points during a stretch of the loop. */
  fire(t: number, a: number, b: number, x0: number, y0: number, x1: number, y1: number, rate = 14, color = '#ffe29a') {
    if (t < a || t > b) return;
    const k = ((t - a) * rate) % 1;
    this.line(mix(x0, x1, k * 0.8), mix(y0, y1, k * 0.8), mix(x0, x1, Math.min(1, k * 0.8 + 0.2)), mix(y0, y1, Math.min(1, k * 0.8 + 0.2)), color);
  }
  puff(x: number, y: number, r: number, k: number, color = FOG, a = 0.85) { for (let i = 0; i < 6; i++) this.disc(x + Math.cos(i * 1.05) * r * 0.45 * k, y + Math.sin(i * 1.05) * r * 0.45 * k, r * 0.62 * k, color, a * 0.6); this.disc(x, y, r * 0.6 * k, color, a); }
  flames(x: number, y: number, r: number, k: number, t: number) { this.disc(x, y, r * k, '#c4381a', 0.45); for (let i = 0; i < 7; i++) this.disc(x + Math.cos(i * 2.4) * r * 0.6 * k, y + Math.sin(i * 2.4) * r * 0.6 * k, r * k * (0.2 + 0.09 * Math.sin(t * 60 + i * 2)), FIRE, 0.85); }
}

type Scene = (p: Pen, t: number) => void;
const X = 52, FX = 255;
const lob = (p: Pen, t: number, a: number, b: number, x: number, y: number, color = '#fff') => { const k = span(t, a, b); if (k > 0 && k < 1) p.disc(mix(X, x, k), mix(MID, y, k) - Math.sin(k * Math.PI) * 26, 4, color); };

/** What the player sees while the key is held: the way of the throw and the ring it will land in. */
const aim = (p: Pen, t: number, a: number, b: number, x: number, y: number, r: number, high = 26, from = X) => {
  if (t < a || t > b) return;
  const k = ease(span(t, a, a + 0.12)), tx = mix(from + 60, x, k);
  for (let i = 1; i < 13; i++) p.disc(mix(from, tx, i / 13), mix(MID, y, i / 13) - Math.sin((i / 13) * Math.PI) * high, 1.6, '#bff6ff', 0.95);
  p.ring(tx, y, r, '#bff6ff', 0.95, 1.5); p.disc(tx, y, 2.5, '#bff6ff');
};
const hawk = (p: Pen, x: number, y: number, t: number, dive = 0) => { const f = Math.sin(t * 90) * 5 * (1 - dive); p.disc(x, y + 12, 5, '#000', 0.25); for (const s of [-1, 1]) { p.line(x, y, x + s * 11 * (1 - dive * 0.6), y - f - dive * 7, p.hero, 4.5); p.line(x + s * 11 * (1 - dive * 0.6), y - f - dive * 7, x + s * 17 * (1 - dive * 0.6), y - dive * 13, '#e8f4ff', 3); } p.disc(x, y, 4, '#e8f4ff'); };
/** Slabs of rock breaking out of the ground. */
const rocks = (p: Pen, x: number, y: number, r: number, k: number) => { if (k <= 0 || k >= 1) return; const h = Math.min(1, k * 6) * (1 - span(k, 0.6, 1)); p.disc(x, y, r, '#1c130c', 0.6 * (1 - k)); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3, u = x + Math.cos(a) * r * 0.55, v = y + Math.sin(a) * r * 0.55; p.line(u, v + 5, u + Math.cos(a) * 4, v + 5 - 20 * h, i % 2 ? '#9a8566' : '#6e5c44', 8, h); } p.ring(x, y, r * Math.min(1, k * 4), FIRE, 1 - k, 3); };

/** The keys of a combo in the corner, each lit while it is being pressed. */
const keys = (p: Pen, t: number, list: [string, number][]) => list.forEach(([k, at], i) => { const on = t >= at && t < at + 0.13, x = 17 + i * 24; p.box(x, 17, 19, 19, on ? '#ffd45e' : '#eef0ea', t < at ? 0.25 : on ? 1 : 0.6); p.text(k, x, 22, '#0c1419'); });
const zap = (p: Pen, t: number, x0: number, y0: number, x1: number, y1: number) => { const x = (x0 + x1) / 2 + Math.sin(t * 90) * 7, y = (y0 + y1) / 2; p.line(x0, y0, x, y, '#ffa850', 2.5); p.line(x, y, x1, y1, '#ffa850', 2.5); };
const sparks = (p: Pen, t: number, x: number, y: number) => { for (let i = 0; i < 3; i++) { const a = t * 30 + i * 2.1; p.line(x + Math.cos(a) * 11, y + Math.sin(a) * 11, x + Math.cos(a + 0.5) * 18, y + Math.sin(a + 0.5) * 18, '#ffd45e', 2); } };

/** Shade's darkness on its way from one point to another. */
const wave = (p: Pen, x0: number, y0: number, x1: number, y1: number, k: number, r: number) => { if (k <= 0 || k >= 1) return; for (let i = 3; i >= 0; i--) p.disc(mix(x0, x1, k) - i * 13, mix(y0, y1, k), r * (1 - i * 0.18), i ? '#2a1458' : '#120a20', 0.85 - i * 0.18); p.ring(mix(x0, x1, k), mix(y0, y1, k), r, '#8b6bd0', 0.9, 2, -1.2, 1.2); };

/** A ring of sound: bars of uneven length that stand on a circle and shrink as it opens. */
const sound = (p: Pen, x: number, y: number, r: number, k: number, n = 32) => {
  if (k <= 0 || k >= 1) return;
  p.ring(x, y, r * k, p.hero, 0.8 * (1 - k), 1.5);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, h = 3 + 13 * Math.abs(Math.sin(i * 2.3 + k * 9)) * (1 - k); p.line(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, x + Math.cos(a) * (r * k + h), y + Math.sin(a) * (r * k + h), '#ff9ccb', 2.5, 1 - k * 0.8); }
};

/** One for every skill, and one for the way each kit works together. */
export const SCENES: Record<string, Scene> = {
  combo_loi(p, t) {
    const x = mix(X, 135, ease(span(t, 0.52, 0.64))), hot = t > 0.24, dead = t > 0.84, a = span(t, 0.34, 0.4), b = span(t, 0.4, 0.46);
    lob(p, t, 0.08, 0.24, 215, MID); p.boom(215, MID, 100, span(t, 0.24, 0.36), '#fff'); p.box(170, 6, 120, 12, '#6e7d83');
    if (a > 0 && b < 1) p.disc(b > 0 ? mix(170, FX, b) : mix(X, 170, a), b > 0 ? mix(14, 44, b) : mix(MID, 14, a), 4, '#ffd45e'); p.boom(170, 14, 26, span(t, 0.4, 0.54), '#ffa850'); p.boom(FX, 44, 34, span(t, 0.46, 0.6), '#ffa850');
    p.body(FX, 44, foe, { yaw: Math.PI, hp: dead ? 0 : 1 - 0.3 * span(t, 0.46, 0.48) - 0.6 * span(t, 0.66, 0.84) }); p.body(FX + 18, 104, foe, { yaw: Math.PI, hp: 1 - 0.6 * span(t, 0.66, 0.84) }); if (hot) { if (!dead) sparks(p, t, FX, 44); sparks(p, t, FX + 18, 104); }
    if (t > 0.52 && t < 0.66) for (let i = 1; i < 5; i++) p.disc(x - i * 9, MID, 8 - i, p.hero, 0.35 - i * 0.07); p.me(x, MID); p.fire(t, 0.66, 0.84, x, MID, FX, 44, 26); if (t > 0.66 && !dead && (t * 16) % 1 < 0.6) zap(p, t, FX, 44, FX + 18, 104);
    if (dead) p.text(again('adrenaline'), 130, 116, '#ffd45e'); keys(p, t, [['C', 0.06], ['Q', 0.32], ['E', 0.52], ['E', 0.87]]); },
  combo_bong(p, t) {
    const go = t > 0.5, run = mix(X, 200, span(t, 0.24, 0.5)), leap = ease(span(t, 0.62, 0.7)), dead = t > 0.86, w = span(t, 0.05, 0.24), dark = t > 0.22 && !dead; p.box(130, 74, 96, 12); wave(p, X, 80, 290, 60, w, 24);
    if (dark) { p.disc(FX + 10, 44, 25, '#120a20', 0.8); p.ring(FX + 10, 44, 25, '#8b6bd0', 0.9, 2); } p.body(FX + 10, 44, foe, { yaw: dead ? 0 : mix(Math.PI * 0.75, Math.PI * 1.2, span(t, 0.74, 0.8)), hp: dead ? 0 : 1 - span(t, 0.72, 0.86) });
    if (t > 0.24) p.body(go ? X + 60 * span(t, 0.5, 0.8) : run, go ? 104 : 44, p.hero, { a: 0.55 }); p.me(go ? mix(200, 292, leap) : X, go ? mix(44, 84, leap) : 104, { yaw: t > 0.68 ? -2.2 : 0 }); if (go) { p.boom(200, 44, 24, span(t, 0.5, 0.66), p.hero); p.boom(X, 104, 24, span(t, 0.5, 0.66), p.hero); } p.fire(t, 0.72, 0.86, 288, 78, FX + 14, 50, 14);
    if (t > 0.48 && t < 0.66) p.text('đổi chỗ', 130, 60, '#c9b0ff'); if (dead) p.text(again('dash'), 130, 60, '#ffd45e'); keys(p, t, [['E', 0.04], ['C', 0.24], ['C', 0.48], ['Q', 0.62]]); },
  combo_cuvo(p, t) {
    const x = mix(325, 208, span(t, 0.1, 0.28)), held = t > 0.28, dead = t > 0.68, k = ease(span(t, 0.36, 0.5)), g = ease(span(t, 0.8, 0.93)); p.box(100, 28, 66, 40, '#6e7d83'); p.box(208, 56, 16, 12, '#6e7d83'); p.box(208, 124, 16, 14, '#6e7d83');
    if (!held) p.line(208, 62, 208, 118, '#b4e860', 1.5, 0.9); p.boom(208, 90, 26, span(t, 0.28, 0.42), '#b4e860');
    p.body(x, 90, foe, { yaw: Math.PI, hp: dead ? 0 : 1 }); if (held && !dead) { p.ring(x, 90, 14, '#b4e860', 1, 3); p.ring(x, 90, 18, '#ffd45e', 0.9, 1.5); } if (t > 0.36) { const ox = mix(X, 165, k), oy = mix(100, 48, k), f = Math.sin(t * 90) * 5; p.line(ox - 11, oy - f, ox, oy, p.hero, 4); p.line(ox, oy, ox + 11, oy - f, p.hero, 4); p.disc(ox, oy, 4, '#d8dee0'); }
    if (t > 0.62 && t < 0.69) p.line(X + 14, 100, x - 10, 91, '#fff', 3); if (g > 0 && g < 1) p.line(mix(X, 100, g), mix(100, 38, g), 100, 30, '#eef0ea', 2); p.me(mix(X, 100, g), mix(100, 50, g), { up: g }); if (dead && t < 0.84) p.text(again('grapple'), 118, 124, '#ffd45e'); keys(p, t, [['Q', 0.04], ['E', 0.34], ['C', 0.8]]); },
  combo_ung(p, t) {
    const fly = ease(span(t, 0.08, 0.3)), hx = mix(X, FX - 6, fly), seen = t > 0.26, hit = t > 0.56, up = Math.sin(span(t, 0.56, 0.96) * Math.PI), rise = ease(span(t, 0.62, 0.7)), rush = ease(span(t, 0.72, 0.84)), dead = t > 0.9; p.box(168, 86, 34, 78); if (!hit) hawk(p, hx, mix(80, 26, fly), t);
    [[FX, 46], [FX + 26, 98]].forEach(([x, y], i) => { p.body(x, y, foe, { yaw: Math.PI, up: up * 1.3, a: seen ? 1 : 0.16, hp: i || !dead ? 0.95 - 0.55 * span(t, 0.56, 0.6) - (i ? 0 : 0.4 * span(t, 0.84, 0.9)) : 0 }); if (seen && !hit) p.ring(x, y, 15, '#ffd45e', 1, 2); p.boom(x, y, 30, span(t, 0.56 + i * 0.03, 0.74 + i * 0.03)); });
    for (let i = 0; i < 2; i++) { const k = span(t, 0.42, 0.56); if (k > 0 && k < 1) { const x = mix(X, FX + i * 26, k), y = mix(70, i ? 98 : 46, k) - Math.sin(k * Math.PI) * 46; p.line(x - 9, y - 2, x, y, '#eef0ea', 4); } }
    const x = mix(X, 205, rush); p.me(x, mix(92, 58, rush), { up: rise * (1 - 0.6 * span(t, 0.86, 0.98)) }); if (rush > 0 && rush < 1) for (let i = -1; i < 2; i++) p.line(x - 40, 76 + i * 9, x - 16, 70 + i * 7, '#dff1ff', 2.5, 0.8); p.fire(t, 0.82, 0.9, x + 12, 40, FX - 8, 34, 26);
    if (dead) p.text(again('jet'), 128, 118, '#ffd45e'); else if (hit && t < 0.72) p.text('bắn đau hơn 25%', 128, 124, ICE); keys(p, t, [['E', 0.05], ['C', 0.36], ['Q', 0.6], ['Q', 0.72]]); },
  combo_voithep(p, t) {
    const k = ease(span(t, 0.46, 0.58)), hit = t > 0.76, up = Math.sin(span(t, 0.76, 0.97) * Math.PI), sh = t > 0.06 && t < 0.98; if (sh) p.box(X + 26, MID, 5, 62, '#8fd4ff', 0.9); p.me(X, MID);
    if (t < 0.46) { p.fire(t, 0.1, 0.34, 226, 34, X + 30, 52, 20, foe); p.fire(t, 0.12, 0.34, 258, 100, X + 30, 84, 20, foe); } lob(p, t, 0.32, 0.4, 215, MID, '#ffd27a'); if (t > 0.4 && t < 0.6) { p.disc(215, MID, 6, '#d8dee0'); p.ring(215, MID, 60, p.hero, 0.7, 1.5); } aim(p, t, 0.58, 0.7, 215, MID, 34, 0);
    if (t > 0.7 && !hit) for (let i = 0; i < 6; i++) { const a = i * 1.047; p.line(215, MID, 215 + Math.cos(a) * 30, MID + Math.sin(a) * 30, FIRE, 2, 0.8); }
    [[240, 34], [272, 100], [180, 112]].forEach(([x, y]) => p.body(mix(x, 215 + (x - 215) * 0.4, k), mix(y, MID + (y - MID) * 0.45, k), foe, { yaw: Math.PI, up: up * 1.4, hp: 1 - 0.8 * span(t, 0.76, 0.8) })); rocks(p, 215, MID, 36, span(t, 0.76, 0.98)); if (hit) p.text('gấp đôi', 120, 122, '#ffd45e'); keys(p, t, [['Q', 0.05], ['C', 0.32], ['E', 0.58]]); },
  combo_role(p, t) {
    const f = span(t, 0.05, 0.14), boomed = span(t, 0.28, 0.42), k = span(t, 0.42, 0.58), x = mix(X, FX - 6, k), y = mix(84, 44, k), hit = t > 0.58, dead = t > 0.9; p.box(206, 24, 12, 44); if (f > 0 && f < 1) p.line(mix(X, 199, f) - 7, mix(84, 26, f), mix(X, 199, f) + 7, mix(84, 26, f), '#ffd84a', 4); if (f === 1 && t < 0.3) p.box(199, 26, 5, 14, '#ffd84a'); if (boomed > 0) { p.ring(199, 26, 92 * boomed, '#ffe066', 1 - boomed, 4); p.disc(199, 26, 92 * boomed, '#ffd84a', 0.2 * (1 - boomed)); }
    p.me(X, 84); p.body(118, 108, '#d8dee0', { yaw: hit ? -0.42 : 0 }); p.ring(118, 108, 11, p.hero, 1, 2); if (k > 0 && k < 1) { p.disc(x, y, 5, '#d8dee0'); p.disc(x, y, 2, p.hero); } p.boom(FX, 44, 30, span(t, 0.58, 0.72), '#ffd84a'); p.body(FX + 8, 44, foe, { yaw: Math.PI, hp: dead ? 0 : hit ? 0.8 - 0.8 * span(t, 0.6, 0.9) : 1 }); p.body(FX - 40, 112, foe, { yaw: Math.PI });
    if (hit && !dead) p.ring(FX + 8, 44, 15, '#ffd84a', 1, 2); p.fire(t, 0.6, 0.9, 132, 102, FX, 48, 34); if (t < 0.56) p.fire(t, 0.1, 0.55, 132, 108, FX - 54, 112, 12); if (t > 0.36 && t < 0.54) p.text(again('bug'), 112, 52, '#ffd45e'); if (hit) p.text('bắn nhanh gấp đôi', 120, 52, '#ffe066'); keys(p, t, [['E', 0.04], ['C', 0.42]]); },
  combo_hoaho(p, t) {
    const set = t > 0.34, heat = span(t, 0.34, 0.5), out = ease(span(t, 0.52, 0.64)), blown = t > 0.52, w = ease(span(t, 0.7, 0.78)); p.box(150, 40, 30, 78); if (t > 0.06 && !blown) { p.box(206, 44, 15, 19, '#8e3a22'); p.box(206, 44, 15, 3, '#d8dee0'); } if (set && t < 0.76) { p.box(130, 44, 11, 10, '#b8341f'); p.line(136, 44, 136 + 28 * heat, 44, FIRE, 4); } if (blown) for (let i = 0; i < 4; i++) p.disc(172 + i * 13 * Math.min(1, out * 3), 44, 9 + i * 2, FIRE, 0.8 * (1 - out));
    p.body(250, 34, foe, { yaw: Math.PI, hp: blown ? 0 : 1 }); p.body(mix(234, 252, out), 84, foe, { yaw: Math.PI, hp: blown ? 0.2 : 1 }); p.boom(206, 44, 66, span(t, 0.53, 0.76)); const m = mix(X, 96, ease(span(t, 0.78, 0.88))); lob(p, t, 0.6, 0.7, 96, 100, FIRE); if (w) p.flames(96, 100, 26, w, t); p.me(m, mix(60, 98, span(t, 0.78, 0.88)), { hp: 0.35 + 0.55 * span(t, 0.86, 1) }); if (t > 0.86) p.text('+máu', 146, 122, HEAL); keys(p, t, [['E', 0.04], ['C', 0.32], ['Q', 0.6]]); },
  combo_suong(p, t) {
    const k = ease(span(t, 0.08, 0.22)), f = span(t, 0.36, 0.46), ice = t > 0.46, go = t > 0.62, dead = t > 0.9; if (k) p.puff(222, 58, 42, k, '#dfe9ee', 0.55); if (f > 0 && !ice) p.line(mix(X, 214, f) - 20, mix(88, 60, f) + 3, mix(X, 214, f), mix(88, 60, f), '#fff', 4); p.body(232, 62, foe, { yaw: Math.PI, hp: dead ? 0 : 1 - span(t, 0.68, 0.9) });
    if (ice) { p.ring(210, 60, 40, ICE, 0.9, 1.5); p.line(210, 60, 206, 40, '#cdeefc', 5); p.line(210, 58, 232, 62, '#fff', 2.5, 1, [4, 3]); } if (k === 1 && !ice) p.text('lạnh', 232, 112, ICE); if (ice && !dead) { p.box(232, 62, 24, 24, '#cdeefc', 0.5); p.ring(232, 62, 13, '#fff', 1, 1.5); p.text('đóng băng', 226, 116, ICE); } p.boom(X, 88, 24, span(t, 0.62, 0.78), ICE); p.boom(196, 40, 24, span(t, 0.62, 0.78), ICE); if (go) p.me(196, 40, { yaw: 0.6 }); else p.me(X, 88); p.fire(t, 0.68, 0.9, 200, 44, 226, 58, 22); keys(p, t, [['Q', 0.05], ['E', 0.34], ['C', 0.62]]); },
  combo_sen(p, t) {
    const k = ease(span(t, 0.22, 0.3)), g = span(t, 0.3, 0.6), h = span(t, 0.62, 0.78), w = t > 0.82; lob(p, t, 0.05, 0.16, 235, MID, '#c94f7c'); for (let i = 0; i < 12 && k; i++) { const c = i * 2.4, r = 46 * k; p.line(235 + Math.cos(c) * 5, MID + Math.sin(c) * 5, 235 + Math.cos(c + 0.5) * r, MID + Math.sin(c + 0.5) * r, '#3d6a4a', 4); p.disc(235 + Math.cos(c + 0.5) * r, MID + Math.sin(c + 0.5) * r, 2.5, '#ff8ab8'); } p.body(mix(238, 286, g), 48, foe, { yaw: 0, hp: 1 - 0.6 * g }); if (g > 0 && g < 1) for (let i = 0; i < 5; i++) { const q = (t * 3 + i / 5) % 1; p.disc(mix(225, X, q), mix(60, 92, q), 3, '#ff8ab8', 1 - q * 0.6); }
    p.me(X, 92); p.ring(X, 92, 17, '#0c1419', 0.7, 4); p.ring(X, 92, 17, '#ffd45e', 1, 4, -1.57, -1.57 + 6.28 * Math.min(1, t < 0.62 ? 0.15 + g * 0.85 : 0.1 + (t - 0.62) * 0.3)); if (h > 0 && h < 1) for (let i = 0; i < 7; i++) { const q = (t * 6 + i / 7) % 1; p.disc(mix(X, 128, q), mix(92, 50, q) - Math.sin(q * 3.14) * 8, 3, i % 3 ? HEAL : '#ffd9ea'); } p.body(128, 50, own, { hp: 0.3 + 0.7 * h }); if (w) for (let i = 0; i < 6; i++) p.disc(128 + Math.cos(t * 8 + i * 1.05) * 17, 50 + Math.sin(t * 8 + i * 1.05) * 17, 4, '#ffd9ea', 0.9); if (g > 0 && t < 0.62) p.text('Q hồi nhanh', 128, 122, '#ffd45e'); keys(p, t, [['C', 0.04], ['C', 0.2], ['Q', 0.62], ['E', 0.8]]); },
  combo_cong(p, t) {
    const on = t > 0.08, b = (t * 4) % 1, ping = span(t, 0.28, 0.42), heard = t > 0.34, w = span(t, 0.56, 0.68), hit = t > 0.64, rush = ease(span(t, 0.72, 0.86)); p.box(178, 66, 14, 96); if (on) { p.disc(76, 104, 9, p.hero); p.ring(76, 104, 9, '#eef0ea', 1, 3); p.ring(76, 104, 46 * b, p.hero, 1 - b, 3); }
    p.ring(X, 66, 230 * ping, p.hero, 1 - ping, 3); if (t > 0.5 && t < 0.72) { p.line(X, 36, 310, 36, p.hero, 1.5, 0.6, [6, 4]); p.line(X, 96, 310, 96, p.hero, 1.5, 0.6, [6, 4]); } if (w > 0 && w < 1) p.line(mix(X, 310, w), 36, mix(X, 310, w), 96, '#ffd9ea', 6);
    [[232, 48], [274, 82]].forEach(([x, y], i) => { p.body(x + (hit ? Math.sin(t * 30) * 4 : 0), y, foe, { yaw: Math.PI + (hit ? Math.sin(t * 25 + i) * 0.9 : 0), a: heard ? 1 : 0.14, hp: 1 - 0.85 * span(t, 0.84, 0.98) }); if (heard && !hit) p.ring(x, y, 15, '#ffd45e', 1, 2); if (hit) for (let j = 0; j < 3; j++) p.disc(x + Math.cos(t * 20 + j * 2.1) * 15, y - 4 + Math.sin(t * 20 + j * 2.1) * 6, 2, '#ffd45e'); });
    p.me(X, 66); p.body(mix(106, 196, rush), mix(40, 14, Math.sin(rush * Math.PI)) + 20 * rush, own); p.fire(t, 0.86, 0.98, 200, 56, 228, 50, 30); keys(p, t, [['Q', 0.04], ['C', 0.28], ['E', 0.5]]); },
  bolt(p, t) {
    const a = span(t, 0.14, 0.3), b = span(t, 0.3, 0.46), hit = t > 0.46, x = 236, y = 88; p.box(150, 14, 130, 14, '#6e7d83'); p.box(184, 100, 14, 58); p.me(X, 84); if (a > 0 && b < 1) { const [bx, by] = b > 0 ? [mix(150, x, b), mix(24, y, b)] : [mix(X, 150, a), mix(84, 24, a)]; p.disc(bx, by, 5, '#ffd45e'); p.line(bx, by, bx - 14 * (b > 0 ? 0.8 : 0.85), by + (b > 0 ? -10 : 9), '#ffa850', 3); }
    p.boom(150, 24, 34, span(t, 0.3, 0.52), '#ffa850'); p.body(x, y, foe, { yaw: Math.PI, hp: hit ? 0.7 : 1 }); p.body(x + 34, 48, foe, { yaw: Math.PI, hp: hit ? 0.8 : 1 }); p.boom(x, y, 44, span(t, 0.46, 0.74), '#ffa850'); if (hit) { sparks(p, t, x, y); sparks(p, t, x + 34, 48); p.text('nhiễm điện', x + 26, 122, '#ffd45e'); } },
  adrenaline(p, t) {
    p.text('thường', 40, 28, '#b3bfc1'); p.text(skillName('adrenaline'), 50, 124, HEAL); p.body(90 + 90 * span(t, 0.1, 0.9), 40, own); const slide = span(t, 0.45, 0.8), x = 90 + 90 * span(t, 0.1, 0.45) + 125 * (1 - (1 - slide) ** 2);
    if (slide > 0) p.line(180, 90, x, 90, p.hero, 9, 0.35); for (let i = 1; i < 5; i++) p.disc(x - i * 9, 90, 8 - i, p.hero, 0.35 - i * 0.07); p.me(x, 90); if (slide > 0) p.text('trượt xa', 244, 116, p.hero); },
  flash(p, t) { p.box(120, MID, 12, 74); const on = span(t, 0.4, 0.95); p.me(X, MID); lob(p, t, 0.12, 0.38, 185, MID); p.body(FX, 40, foe, { yaw: t > 0.4 ? 2.4 + Math.sin(t * 40) * 0.3 : 2.8 }); p.body(FX, 98, foe, { yaw: 0 });
    p.boom(185, MID, 120, span(t, 0.38, 0.6), '#fff'); if (on > 0 && on < 1) { p.disc(FX, 40, 13, '#fff', 0.9); p.text('loá', FX + 32, 45, '#fff'); p.text('quay lưng', FX + 32, 124, '#b3bfc1'); } },
  storm(p, t) {
    const x = mix(X, 130, span(t, 0.1, 0.9)), y = MID + Math.sin(t * 9) * 16, on = t > 0.14 && t < 0.94, a = t > 0.5, b = t > 0.88, to = a ? [FX + 14, 98] : [FX, 38], all = [[FX, 38], [FX + 14, 98]];
    all.forEach(([u, v], i) => p.body(u, v, foe, { yaw: Math.PI, hp: (i ? b : a) ? 0 : i ? 1 - 0.3 * span(t, 0.16, 0.5) - 0.65 * span(t, 0.5, 0.88) : 1 - 0.95 * span(t, 0.16, 0.5) }));
    if (on) { const n = 7; let u = x + 14, v = y; for (let i = 1; i <= n; i++) { const k = i / n, w = i < n ? Math.sin(t * 160 + i * 2.7) * 7 : 0, nx = mix(x + 14, to[0], k), ny = mix(y, to[1], k) + w; p.line(u, v, nx, ny, '#ff8a30', 6, 0.55); p.line(u, v, nx, ny, '#fff0d8', 2.5); u = nx; v = ny; } if (!a && (t * 14) % 1 < 0.55) zap(p, t, FX, 38, FX + 14, 98); sparks(p, t, to[0], to[1]); }
    p.ring(x, y, 17 + Math.sin(t * 50), '#f0b429', 1, 3); p.me(x, y); if (t > 0.5 && t < 0.72) p.text('hạ địch: +3 giây', 130, 24, '#ffd45e'); },
  owl(p, t) {
    const a = ease(span(t, 0.08, 0.34)), b = ease(span(t, 0.4, 0.62)), back = t > 0.9, x = mix(mix(X + 14, 150, a), 226, b), y = mix(mix(MID, 24, a), 66, b), hit = t > 0.72, blink = hit ? ((t - 0.72) * 14) % 1 : 1, f = Math.sin(t * 90) * 5;
    p.box(180, 92, 14, 74); p.me(X, MID, { a: 0.95 }); if (!back) { p.ring(X, MID, 17, p.hero, 0.9, 1.5, t * 9, t * 9 + 4); p.line(X, MID, x, y, p.hero, 1, 0.35, [3, 6]); }
    p.body(272, 98, foe, { yaw: Math.PI, a: hit ? 1 : t > 0.5 ? 0.8 : 0.12 }); if (t > 0.66 && t < 0.72) { const k = span(t, 0.66, 0.72); p.line(mix(x, 272, k) - 9, mix(y, 98, k) - 7, mix(x, 272, k), mix(y, 98, k), '#d6ff7a', 3); }
    if (hit) { p.ring(272, 98, 14 + 14 * blink, '#ffd45e', 1 - blink, 2.5); p.ring(272, 98, 14, '#ffd45e'); p.text('lộ 3 lần', 254, 36, '#ffd45e'); } if (t < 0.6) p.text('tự lái', x - 4, y + 30, '#d6ff7a');
    if (!back) { p.line(x - 13, y - f, x, y, p.hero, 4); p.line(x, y, x + 13, y - f, p.hero, 4); p.disc(x, y, 5, '#d8dee0'); } },
  wire(p, t) { const x = mix(320, 170, span(t, 0.28, 0.55)), hit = t > 0.55, held = hit && t < 0.95, k = ease(span(t, 0.1, 0.2)); p.me(X, MID); p.box(165, 16, 16, 34); p.box(165, 116, 16, 34); if (!hit) p.line(165, 33, 165, 33 + 66 * k, '#b4e860', 2, 1); p.body(x + (held ? Math.sin(t * 70) * 1.5 : 0), MID, foe, { yaw: Math.PI }); p.boom(165, MID, 26, span(t, 0.55, 0.72), '#b4e860'); if (held) { p.ring(x, MID, 14, '#b4e860', 1, 3); p.ring(x, MID, 19, '#ffd45e', 1, 1.5); p.text('giữ chân, lộ diện', x + 78, MID + 5, '#c8f08a'); } },
  grapple(p, t) { const k = ease(span(t, 0.32, 0.6)), x = mix(X, 235, k); p.box(262, MID, 90, 76, '#6e7d83'); p.text('mái nhà', 278, MID + 30, '#18242b'); const s = span(t, 0.12, 0.3); if (s > 0 && k < 1) p.line(x, MID - k * 22, mix(X, 230, s), MID - s * 18, '#eef0ea', 2); p.me(x, MID, { up: k }); },
  pierce(p, t) {
    const at = [0.3, 0.52, 0.74], n = at.filter((a) => t > a).length, on = t > 0.12; for (const x of [140, 188]) p.box(x, MID, 18, 116); p.me(X, MID); if (on && t < 0.24) p.ring(X, MID, 290 * span(t, 0.12, 0.24), '#c4f45e', 0.7, 2);
    [[FX, 40], [FX + 26, 66], [FX, 94]].forEach(([x, y], i) => { const dead = t > at[i], k = span(t, at[i], at[i] + 0.14); p.body(x, y, foe, { yaw: Math.PI + Math.sin(t * 8 + i) * 0.4, hp: dead ? 0 : 1, a: on ? 1 : 0.14 }); if (on && !dead) p.ring(x, y, 14, '#c4f45e', 1, 2); if (dead) p.line(X + 18, MID, 325, mix(MID, y, 273 / (x - X)), '#c9b0ff', 4, 1 - k); });
    for (let i = 0; i < 3; i++) p.box(X - 12 + i * 12, 108, 7, 14, i < 3 - n ? '#ffd45e' : '#5b6b72'); if (on && t < 0.5) p.text('thấy địch sau tường', 236, 126, '#c4f45e'); },
  heal(p, t) {
    const on = t > 0.14 && t < 0.78, k = span(t, 0.14, 0.78), hold = Math.min(1, k); p.me(X, MID, { hp: mix(0.5, 0.78, k) }); [[176, 34], [214, 102]].forEach(([x, y], n) => { p.body(x, y, own, { hp: mix(0.2, 1, k) }); if (on) for (let i = 0; i < 9; i++) { const q = (t * 5 + i / 9) % 1; p.disc(mix(X, x, q), mix(MID, y, q) - Math.sin(q * 3.14) * 12 * (n ? -1 : 1), 3, i % 3 ? HEAL : '#ffd9ea', 0.95); } });
    p.box(X, 112, 54, 5, '#0c1419', 0.7); p.box(X - 27 + 27 * hold, 112, 54 * hold, 5, HEAL); p.text(on ? 'giữ Q' : t < 0.14 ? '' : 'thả', X, 30, on ? '#ffd45e' : '#eef0ea'); },
  ward(p, t) { const on = t > 0.2, saved = t > 0.62, hp = saved ? 0.35 : 1 - span(t, 0.32, 0.62); p.me(X, 98); if (on && !saved) { p.line(X, 98, 150, 48, HEAL, 1.5, 1 - span(t, 0.2, 0.35), [4, 4]); for (let i = 0; i < 6; i++) p.disc(150 + Math.cos(t * 6 + i * 1.05) * 17, 48 + Math.sin(t * 6 + i * 1.05) * 17, 4, '#ffd9ea', 0.9); } p.body(150, 48, own, { hp: Math.max(0.03, hp) }); p.boom(150, 48, 36, span(t, 0.62, 0.9), '#ffd9ea'); if (saved) p.text('sống sót', 150, 92, HEAL); p.body(FX + 10, 48, foe, { yaw: Math.PI }); p.fire(t, 0.28, 0.62, FX - 4, 48, 162, 48, 18, foe); },
  thorns(p, t) {
    const go = t > 0.42, k = ease(span(t, 0.42, 0.5)), run = span(t, 0.5, 0.9), a = mix(320, 226, span(t, 0.2, 0.42)); lob(p, t, 0.06, 0.2, 226, MID, '#c94f7c'); if (t > 0.2 && !go) { p.disc(226, MID, 5, '#2c4a34'); p.disc(226, MID, 2, '#ff8ab8'); } p.me(X, MID);
    for (let i = 0; i < 14 && k; i++) { const c = i * 2.4, r = 56 * k; p.line(226 + Math.cos(c) * 6, MID + Math.sin(c) * 6, 226 + Math.cos(c + 0.5) * r * 0.55, MID + Math.sin(c + 0.5) * r * 0.55, '#3d6a4a', 4); p.line(226 + Math.cos(c + 0.5) * r * 0.55, MID + Math.sin(c + 0.5) * r * 0.55, 226 + Math.cos(c + 0.2) * r, MID + Math.sin(c + 0.2) * r, '#3d6a4a', 3); p.line(226 + Math.cos(c + 0.5) * r * 0.55, MID + Math.sin(c + 0.5) * r * 0.55, 226 + Math.cos(c + 0.9) * r * 0.62, MID + Math.sin(c + 0.9) * r * 0.62, '#ff8ab8', 2); }
    p.body(go ? mix(a, 300, run) : a, 46, foe, { yaw: go ? 0 : Math.PI, hp: 1 - 0.75 * run }); p.body(200, 92, foe, { yaw: Math.PI }); if (k === 1) { p.text('chạy: đau', 286, 20, '#ff8ab8'); p.text('đứng yên: không sao', 206, 124, '#eef0ea'); } keys(p, t, [['C', 0.04], ['C', 0.4]]); },
  revive(p, t) {
    const o = ease(span(t, 0.3, 0.42)), up = t > 0.44, blow = span(t, 0.62, 0.72), again = t > 0.72, end = 1 - span(t, 0.94, 1); p.me(X, MID); aim(p, t, 0.06, 0.28, 190, MID, 58);
    if (o) { for (let i = 0; i < 12; i++) { const a = i * 0.5236 + t; p.disc(190 + Math.cos(a) * 42 * o, MID + Math.sin(a) * 42 * o, 13 * o, i % 2 ? '#ffb6d6' : '#a8ffe4', 0.5 * end); } p.ring(190, MID, 58 * o, HEAL, end, 2); }
    p.body(172, 44, own, { hp: up ? 1 : 0 }); p.body(212, 92, own, { hp: again ? 1 : 0.8 * (1 - blow) }); p.fire(t, 0.56, 0.72, 316, 40, 218, 88, 22, foe); p.body(322, 36, foe, { yaw: 2.6 }); if (again && t < 0.88) p.boom(212, 92, 26, span(t, 0.72, 0.88), HEAL); if (up && t < 0.6) p.text('đứng dậy', 104, 30, HEAL); if (again) p.text('không gục', 262, 122, HEAL); },
  shield(p, t) { const on = t > 0.15; p.me(X, MID); p.body(FX, 44, foe, { yaw: Math.PI, hp: 1 - 0.7 * span(t, 0.5, 0.95) }); if (on) p.ring(X, MID, 50, '#8fd4ff', 0.95, 5, -0.9, 0.9); p.fire(t, 0.15, 0.5, FX - 14, 48, on ? X + 52 : X, MID, 16, foe); p.fire(t, 0.5, 0.95, X + 14, MID, FX, 44); p.body(26, 104, own); },
  slam(p, t) {
    const hit = t > 0.52, up = Math.sin(span(t, 0.52, 0.86) * Math.PI); p.me(X, MID); aim(p, t, 0.06, 0.34, 236, MID, 40, 0); if (t > 0.34 && !hit) for (let i = 0; i < 7; i++) { const a = i * 0.9; p.line(236, MID, 236 + Math.cos(a) * 36 * span(t, 0.34, 0.5), MID + Math.sin(a) * 36 * span(t, 0.34, 0.5), FIRE, 2.5, 0.9); }
    rocks(p, 236, MID, 40, span(t, 0.52, 0.95)); [[222, 44], [256, 80]].forEach(([x, y]) => p.body(x, y, foe, { yaw: Math.PI, hp: 1 - 0.4 * span(t, 0.52, 0.56), up: up * 1.7 })); if (up > 0.4) p.text('hất tung', 140, 26, ICE); },
  magnet(p, t) {
    const k = ease(span(t, 0.5, 0.68)), on = t > 0.3; p.me(X, MID); lob(p, t, 0.1, 0.3, 210, MID, '#ffd27a');
    if (on) { p.ring(210, MID, 60, p.hero, 0.6, 1.5); p.disc(210, MID, 6, '#d8dee0'); p.ring(210, MID, 10, p.hero, 1, 3); const c = (t * 5) % 1; if (t < 0.68) p.ring(210, MID, 60 * (1 - c), p.hero, c, 2); }
    [[160, 26], [272, 40], [246, 116]].forEach(([x, y]) => p.body(mix(x, 210 + (x - 210) * 0.32, k), mix(y, MID + (y - MID) * 0.38, k), foe, { yaw: Math.PI })); },
  bulwark(p, t) {
    const on = t > 0.1, x = X; p.me(x, MID); p.body(30, 24, own); p.box(150, MID, 14, 24, t > 0.62 ? '#33404a' : '#aab6ba', t > 0.62 ? 0.3 : 1); if (on) { p.ring(x, MID, 19, '#8fd4ff', 1, 5); p.disc(x, MID, 46, p.hero, 0.14); }
    p.fire(t, 0.12, 0.4, FX, 40, x + 18, MID - 6, 18, foe); aim(p, t, 0.3, 0.48, 270, MID, 30, 0); for (let i = 0; i < 5; i++) rocks(p, 96 + i * 44, MID + (i % 2 ? 4 : -4), 27, span(t, 0.52 + i * 0.045, 0.86 + i * 0.045));
    [[232, 50, 0.65], [276, 84, 0.7]].forEach(([u, v, a]) => p.body(u, v, foe, { yaw: Math.PI, hp: 1 - 0.6 * span(t, a, a + 0.04), up: Math.sin(span(t, a, a + 0.28) * Math.PI) * 1.6 })); p.text(t < 0.5 ? '200 giáp' : 'xé đất cả một đường', t < 0.5 ? 130 : 200, 122, '#ffd27a'); },
  gloom(p, t) { const k = span(t, 0.12, 0.42), fade = 1 - span(t, 0.92, 1); p.box(150, MID, 18, 100); p.me(X, MID); wave(p, X + 6, MID, 330, MID, k, 34); [[222, 48, 0.3], [272, 86, 0.36]].forEach(([x, y, a]) => { const on = span(t, a, a + 0.05) * fade; p.disc(x, y, 27, '#120a20', 0.88 * on); p.ring(x, y, 27, '#8b6bd0', on, 2); p.body(x, y, foe, { yaw: Math.PI + Math.sin(t * 16 + x) * 0.8 * on }); }); if (t > 0.42) p.text('chỉ thấy vài mét', 250, 126, '#c9b0ff', fade); },
  dash(p, t) { const k = ease(span(t, 0.3, 0.42)), y = mix(100, 34, k), x = mix(90, 200, k); p.box(150, 112, 14, 40); if (k > 0) p.line(90, 100, x, y, p.hero, 8, 0.5 * (1 - span(t, 0.45, 0.7))); p.fire(t, 0.1, 0.55, FX + 30, 100, 100, 100, 14, foe); p.body(FX + 42, 100, foe, { yaw: Math.PI }); p.me(x, y); },
  decoy(p, t) {
    const x = mix(X, 205, span(t, 0.12, 0.62)), shot = t > 0.62, k = span(t, 0.62, 0.72); p.box(120, 98, 80, 14); p.me(mix(X, 150, span(t, 0.3, 0.95)), 122 - 8);
    if (!shot && t > 0.12) p.body(x, 48, p.hero, { a: 0.75 }); p.boom(205, 48, 30, span(t, 0.62, 0.85), p.hero); p.fire(t, 0.45, 0.62, FX + 20, 48, x + 10, 48, 20, foe);
    if (shot) { p.disc(FX + 34, 48, 26, '#120a20', 0.88 * k); p.ring(FX + 34, 48, 26, '#8b6bd0', k, 2); p.text('tối mắt', FX + 34, 92, '#c9b0ff'); } p.body(FX + 34, 48, foe, { yaw: Math.PI + (shot ? Math.sin(t * 20) * 0.7 : 0) }); },
  phase(p, t) {
    const on = t > 0.1 && t < 0.58, k = span(t, 0.14, 0.56), x = mix(X, 246, k), y = mix(96, 104, k) - Math.sin(k * 3.14) * 66, w = span(t, 0.58, 0.72), dark = t > 0.62; if (w > 0 && w < 1) { p.disc(246, 104, 96 * w, '#1a0f33', 0.6 * (1 - w)); p.ring(246, 104, 96 * w, '#8b6bd0', 1 - w, 4); }
    [[212, 42], [288, 60]].forEach(([u, v], i) => { if (dark) { p.disc(u, v, 21, '#120a20', 0.85); p.ring(u, v, 21, '#8b6bd0', 0.9, 2); } p.body(u, v, foe, { yaw: Math.PI + 0.5 * Math.sin(t * 13 + i), hp: i ? 1 : 1 - 0.95 * span(t, 0.78, 0.8) }); });
    if (on) { p.disc(x, y, 16, '#1a0f33', 0.55); p.ring(x, y, 16, '#8b6bd0', 0.7, 1.5); } p.fire(t, 0.08, 0.36, 198, 46, X - 20, 98, 14, foe); p.me(x, y, { a: on ? 0.35 : 1, yaw: t > 0.62 ? -2 : 0 }); if (t > 0.77 && t < 0.82) p.line(240, 92, 214, 48, '#fff', 4); if (on) p.text('không gì chạm tới', 120, 124, '#c9b0ff'); else if (t > 0.8) p.text('phát đầu cực mạnh', 110, 30, '#c9b0ff'); },
  turret(p, t) { p.me(X, 100); if (t > 0.15) { p.box(110, MID, 16, 16, '#aab6ba'); p.line(110, MID, 128, MID - 3, p.hero, 5); } const seen = span(t, 0.3, 0.45); p.body(mix(320, FX, seen), 46, foe, { yaw: Math.PI, hp: 1 - span(t, 0.45, 0.95) * 0.9 }); p.fire(t, 0.45, 0.95, 128, MID - 3, FX, 46, 22); },
  disc(p, t) {
    const f = span(t, 0.08, 0.22), on = t > 0.22, wind = span(t, 0.22, 0.52), k = span(t, 0.52, 0.72), off = t > 0.6; p.box(190, 38, 16, 76); p.me(X, 104);
    if (f > 0 && !on) { const x = mix(X, 180, f), y = mix(104, 44, f), a = t * 60; p.line(x - Math.cos(a) * 7, y - Math.sin(a) * 7, x + Math.cos(a) * 7, y + Math.sin(a) * 7, '#ffd84a', 4); }
    if (on && t < 0.54) { p.box(180, 44, 5, 15, '#ffd84a'); p.ring(180, 44, 26 * ((wind * 4) % 1), '#ffe066', 0.7); } if (k > 0) { p.disc(180, 44, 125 * k, '#ffd84a', 0.28 * (1 - k)); p.ring(180, 44, 125 * k, '#ffe066', 1 - k, 5); }
    if (!off) { p.box(246, 30, 16, 16, '#aab6ba'); p.line(246, 30, 230, 34, foe, 4); } p.boom(246, 30, 22, span(t, 0.6, 0.78), '#ffe066'); p.body(272, 92, foe, { yaw: Math.PI }); if (off) { p.ring(272, 92, 15, '#ffe066', 1, 3); p.line(262, 102, 282, 82, '#ffe066', 3); p.text('khoá kỹ năng', 262, 124, '#ffe066'); } },
  bug(p, t) { p.box(150, 98, 14, 68); const k = span(t, 0.1, 0.48), x = k < 0.5 ? mix(X, 150, k * 2) : mix(150, 226, k * 2 - 1), y = k < 0.5 ? mix(MID, 32, k * 2) : mix(32, 80, k * 2 - 1), hit = t > 0.48; p.me(X, MID); p.body(X, 112, own); p.body(FX - 10, 88, foe, { yaw: Math.PI, hp: hit ? 0.75 - 0.75 * span(t, 0.58, 0.92) : 1 }); if (k > 0 && k < 1) { p.disc(x, y, 5, '#d8dee0'); p.disc(x, y, 2, p.hero); } p.boom(FX - 18, 84, 30, span(t, 0.48, 0.72), '#ffd84a'); if (hit) { p.ring(FX - 10, 88, 15, '#ffd84a', 1, 2); p.text('đau hơn 25%', FX - 6, 122, '#ffe066'); } },
  lockdown(p, t) {
    const k = span(t, 0.2, 0.62), on = k === 1; p.me(X, MID); aim(p, t, 0.03, 0.18, 150, MID, 14, 14); if (t > 0.18) { p.box(150, MID, 14, 14, '#aab6ba'); p.ring(150, MID, 130, p.hero, 0.4, 1); p.ring(150, MID, 130, p.hero, 1, 4, -1.57, -1.57 + 6.28 * k); }
    p.box(206, 110, 15, 15, on ? '#33404a' : foe, on ? 0.6 : 1); if (!on) p.fire(t, 0.1, 0.6, 200, 106, X + 14, MID + 4, 14, foe); else p.line(198, 118, 214, 102, '#ffe066', 3);
    [[230, 36], [262, 92]].forEach(([x, y]) => { p.body(x, y, foe, { yaw: Math.PI }); if (on) { p.ring(x, y, 14, '#ffe066', 1, 3); p.line(x - 9, y + 9, x + 9, y - 9, '#ffe066', 3); } }); if (on) p.text('khoá súng, kỹ năng, máy móc', 106, 24, '#ffe066'); },
  molotov(p, t) { p.me(X, MID); lob(p, t, 0.1, 0.32, 210, MID, FIRE); const k = ease(span(t, 0.32, 0.42)); if (k) p.flames(210, MID, 42, k, t); p.body(mix(225, 300, span(t, 0.42, 0.65)), MID, foe, { hp: 1 - 0.5 * k, yaw: 0 }); },
  keg(p, t) {
    const hit = t > 0.68, x = mix(326, 232, span(t, 0.3, 0.62)); p.me(X, MID); aim(p, t, 0.03, 0.18, 214, MID, 52); lob(p, t, 0.18, 0.32, 214, MID, '#8e3a22'); if (t > 0.32 && !hit) { p.box(214, MID, 15, 19, '#8e3a22'); p.box(214, MID, 15, 3, '#d8dee0'); }
    p.body(x, 40, foe, { yaw: Math.PI, hp: hit ? 0.12 : 1 }); p.body(x + 18, 94, foe, { yaw: Math.PI, hp: hit ? 0.2 : 1 }); p.fire(t, 0.6, 0.68, X + 14, MID, 208, MID, 12); p.boom(214, MID, 64, span(t, 0.68, 0.98)); },
  drill(p, t) {
    const on = t > 0.12, heat = span(t, 0.12, 0.36), hits = [0.36, 0.54, 0.72], n = hits.filter((a) => t > a).length; p.box(172, MID, 38, 118); p.me(X + 40, MID);
    if (on) { p.box(148, MID, 12, 11, '#b8341f'); p.line(154, MID, 154 + 36 * heat, MID, FIRE, 4); if (heat < 1) for (let i = 0; i < 4; i++) p.disc(140 - ((t * 400 + i * 9) % 20), MID + Math.sin(t * 70 + i * 2) * 9, 2, '#ffd45e'); p.disc(192, MID, 4 + 5 * heat, FIRE, 0.8); }
    for (const a of hits) { const k = span(t, a, a + 0.16); if (k > 0 && k < 1) for (let i = 0; i < 6; i++) p.disc(198 + (18 + i * 15) * ease(Math.min(1, k * 2.4)), MID + Math.sin(i * 3 + t * 30) * (4 + i * 3), 8 + i * 2.6, i % 2 ? FIRE : '#ffc45a', 0.9 * (1 - k)); }
    p.body(236, 48, foe, { yaw: Math.PI, hp: 1 - n * 0.34 }); const out = span(t, 0.38, 0.6); p.body(mix(250, 312, out), 92, foe, { yaw: n ? 0 : Math.PI, hp: n ? 0.6 : 1 }); },
  rocket(p, t) {
    const k = span(t, 0.16, 0.3), hit = t > 0.3, x = mix(X + 14, 232, k), on = ease(span(t, 0.36, 0.46)) * (1 - span(t, 0.94, 1)); p.me(X, MID); aim(p, t, 0.02, 0.16, 232, MID, 40, 0); if (k > 0 && !hit) { p.line(x - 30, MID, x - 8, MID, FIRE, 6, 0.7); p.box(x, MID, 16, 8, '#b8341f'); p.disc(x + 9, MID, 4, '#eef0ea'); }
    [[214, 42], [262, 84]].forEach(([a, b]) => p.body(a, b, foe, { yaw: Math.PI, hp: hit ? 0 : 1 })); p.body(mix(306, 322, span(t, 0.4, 0.7)), 34, foe, { yaw: 0, hp: 1 - 0.7 * span(t, 0.62, 0.66) }); p.boom(232, MID, 78, span(t, 0.3, 0.52));
    if (on) { for (let i = 0; i < 8; i++) { const a = i * 0.785; p.line(232 + Math.cos(a) * 22 * on, MID + Math.sin(a) * 18 * on, 232, MID, '#4a3a34', 13); } p.disc(232, MID, 9 * on, FIRE); p.disc(232, MID, 5 * on, '#ffe29a'); }
    for (let i = 0; i < 9; i++) { const a = 0.44 + i * 0.05, q = span(t, a, a + 0.14), c = i * 2.1, u = i === 3 ? 316 : 232 + Math.cos(c) * 66, v = i === 3 ? 34 : MID + Math.sin(c) * 48; if (q > 0 && q < 1) p.disc(mix(232, u, q), mix(MID, v, q) - Math.sin(q * 3.14) * 34, 4.5, FIRE); p.boom(u, v, 20, span(t, a + 0.14, a + 0.24)); } },
  jet(p, t) {
    const rise = ease(span(t, 0.1, 0.28)), go = ease(span(t, 0.44, 0.58)), x = mix(X, 262, go), up = rise * 1.15 * (1 - ease(span(t, 0.62, 0.86))), y = mix(88, 60, go); p.box(150, 92, 26, 74, '#6e7d83'); const gone = span(t, 0.5, 0.62); if (gone < 1) p.puff(196, 50, 30, 1, FOG, 0.85 * (1 - gone));
    p.boom(X, 88, 26, span(t, 0.1, 0.34), '#c8ecff'); p.line(x + 14, y - up * 22, x + 46, y - up * 22 - 5, '#bff6ff', 1.5, t > 0.28 && t < 0.44 ? 0.9 : 0, [4, 4]); if (go > 0 && go < 1) for (let i = -2; i < 3; i++) p.line(x - 70, y - 24 + i * 7, x - 18, y - 24 + i * 6, '#dff1ff', 3, 0.8);
    p.me(x, y, { up }); if (t > 0.3 && t < 0.58) p.text('bấm lại: lao tới', 100, 122, '#ffd45e'); else if (t > 0.6) p.text('gió thổi tan khói địch', 190, 122, ICE); },
  strike(p, t) {
    const from = [0.42, 0.52, 0.62], foes = [[218, 48], [262, 92]], move = span(t, 0.2, 0.9) * 26; p.me(X, MID); aim(p, t, 0.03, 0.22, 240, MID, 22, 0);
    foes.forEach(([x, y], i) => { const hits = from.map((a, n) => (n % 2 === i ? span(t, a + 0.12, a + 0.32) : 0)), u = Math.max(...hits.map((k) => Math.sin(k * Math.PI))); p.body(x + move * (i ? 1 : -1) * 0.6, y, foe, { yaw: Math.PI, up: u * 1.5, hp: 1 - 0.4 * hits.filter((k) => k > 0).length }); if (t < 0.6) p.ring(x + move * (i ? 1 : -1) * 0.6, y, 15, '#ffd45e', 1, 2); });
    from.forEach((a, n) => { const [x, y] = foes[n % 2], u = x + move * (n % 2 ? 1 : -1) * 0.6, k = span(t, a, a + 0.12); if (k > 0 && k < 1) { const v = mix(-20, y, k); p.line(u, v - 16, u, v, '#eef0ea', 4); p.line(u, v - 28, u, v - 16, ICE, 3, 0.7); } p.boom(u, y, 32, span(t, a + 0.12, a + 0.32)); }); if (t < 0.42) p.text('nhắm kẻ đang lộ', 130, 122, '#ffd45e'); else if (t > 0.6) p.text('hất tung', 140, 24, ICE); },
  hawk(p, t) {
    const a = ease(span(t, 0.08, 0.36)), b = ease(span(t, 0.36, 0.62)), d = span(t, 0.68, 0.76), hit = t > 0.76, up = Math.sin(span(t, 0.76, 0.98) * Math.PI), x = mix(mix(X, 190, a), 262, b), y = mix(mix(MID, 26, a), 58, b); p.box(150, 82, 22, 92); p.me(X, MID); p.line(X + 16, mix(MID, y, 0.06), x, y, '#bff6ff', 1, hit ? 0 : 0.45, [3, 5]);
    [[246, 36], [270, 92]].forEach(([u, v], i) => { const seen = t > (i ? 0.5 : 0.34); p.body(u, v, foe, { yaw: Math.PI, a: seen ? 1 : 0.15, up: up * 1.6, hp: hit ? 0.6 : 1 }); if (seen) p.ring(u, v - up * 30, 15, '#ffd45e', 1, 2); });
    if (!hit) { p.ring(x, y + 8, 42, p.hero, 0.45, 1.5); hawk(p, x, mix(y, 62, d), t, d > 0 ? 1 : 0); } p.boom(260, 62, 46, span(t, 0.76, 0.96), '#c8ecff'); p.text(t < 0.66 ? 'bay theo tâm ngắm' : 'bấm lại: bổ nhào', 104, 122, t < 0.66 ? ICE : '#ffd45e'); },
  feather(p, t) {
    const at = [0.14, 0.26, 0.56, 0.68], foes = [[210, 34], [FX + 20, 92]], hits = at.map((a) => t > a + 0.08), rush = ease(span(t, 0.42, 0.52)), x = mix(X, 150, rush), y = mix(MID, 78, rush), n = t > 0.34 ? (t > 0.68 ? 3 : t > 0.56 ? 4 : 5) : t > 0.26 ? 3 : t > 0.14 ? 4 : 5; p.me(x, y, { up: Math.sin(span(t, 0.38, 0.66) * Math.PI) * 0.7 });
    if (rush > 0 && rush < 1) for (let i = -1; i < 2; i++) p.line(x - 44, y - 12 + i * 8, x - 16, y - 12 + i * 7, '#dff1ff', 2.5, 0.8); foes.forEach(([u, v], i) => p.body(u, v, foe, { yaw: Math.PI, hp: hits[i * 2 + 1] ? 0 : hits[i * 2] ? 0.5 : 1 }));
    at.forEach((a, i) => { const k = span(t, a, a + 0.08), [u, v] = foes[i >> 1], ox = i > 1 ? 150 : X; if (k > 0 && k < 1) p.line(mix(ox, u, k) - 14, mix(MID, v, k) - 14 * (v - MID) / (u - ox), mix(ox, u, k), mix(MID, v, k), '#dff1ff', 3); });
    for (let i = 0; i < 5; i++) p.line(X - 26 + i * 13, 116, X - 22 + i * 13, 102, i < n ? '#dff1ff' : '#5b6b72', 4); if (t > 0.34 && t < 0.56) p.text('đủ dao, có lại Tung cánh', 196, 122, '#ffd45e'); },
  cloud(p, t) { const a = ease(span(t, 0.16, 0.32)), b = ease(span(t, 0.5, 0.66)); p.me(X, MID); p.box(184, MID, 14, 22); p.body(FX + 34, 34, foe, { yaw: Math.PI }); p.body(FX + 34, 98, foe, { yaw: Math.PI }); if (t > 0.06 && a < 1) p.ring(196, 34, 28, ICE, 0.7, 1.5); if (t > 0.42 && b < 1) p.ring(196, 98, 28, ICE, 0.7, 1.5); if (a) p.puff(196, 34, 36, a, '#dfe9ee'); if (b) p.puff(196, 98, 36, b, '#dfe9ee'); for (let i = 0; i < 2; i++) p.disc(X - 8 + i * 16, 110, 5, i < (t > 0.5 ? 0 : t > 0.16 ? 1 : 2) ? '#eef0ea' : '#5b6b72'); },
  lance(p, t) {
    const f = span(t, 0.08, 0.3), down = t > 0.3, r = 46 * ease(span(t, 0.3, 0.38)), pull = Math.sin(t * 26) * 3, x = mix(X + 12, 220, f); p.me(X, MID); if (f > 0 && !down) { p.line(x - 26, MID, x, MID, '#cdeefc', 5); p.line(x, MID, x + 10, MID, '#fff', 3); }
    const foes: [number, number][] = [[206, 34], [254, 92]]; if (down) { p.disc(220, MID, r, ICE, 0.18); p.ring(220, MID, r, ICE, 1, 2); p.disc(220, MID, 7, '#cdeefc'); p.line(220, MID, 214, MID - 22, '#cdeefc', 5); } foes.forEach(([a, b], i) => { const s = down ? pull * (i ? 1 : -1) : 0; if (down) p.line(220, MID, a + s, b, '#fff', 2.5, 1, [4, 3]); p.body(a + s, b, foe, { yaw: Math.PI, hp: down ? 0.85 : 1 }); });
    if (down) p.text('bị trói', 292, 34, ICE); keys(p, t, [['E', 0.05], ['E', 0.28]]); },
  drift(p, t) { const go = t > 0.46, k = ease(span(t, 0.08, 0.26)); p.box(150, 100, 14, 64); if (k) p.puff(236, 42, 34, k, '#dfe9ee', 0.8); if (!go && t > 0.26) p.line(X, MID, 222, 45, ICE, 1.5, 0.8, [5, 4]); p.boom(X, MID, 26, span(t, 0.46, 0.7), ICE); p.boom(236, 42, 26, span(t, 0.46, 0.7), ICE); p.body(FX + 40, 100, foe, { yaw: Math.PI, hp: 1 - 0.9 * span(t, 0.62, 0.92) }); p.fire(t, 0.62, 0.92, 240, 52, FX + 36, 94, 20); if (go) p.me(236, 42, { yaw: 1 }); else p.me(X, MID); },
  blizzard(p, t) {
    const k = ease(span(t, 0.24, 0.38)), foes = [[204, 50], [246, 92]]; p.me(X, MID); aim(p, t, 0.03, 0.22, 225, MID, 60, 30); foes.forEach(([x, y], i) => p.body(x + Math.sin(t * 5 + i) * 6, y, foe, { yaw: Math.PI + Math.sin(t * 12 + i * 2) * (k ? 1 : 0), hp: 1 - (i ? 0.5 : 0.95) * span(t, 0.5, 0.92) }));
    p.disc(225, MID, 64 * k, '#d6e8f6', 0.66); for (let i = 0; i < 34 && k; i++) { const a = i * 2.4 + t * 11, r = 62 * k * Math.sqrt(i / 34); p.line(225 + Math.cos(a) * r, MID + Math.sin(a) * r, 225 + Math.cos(a - 0.22) * r, MID + Math.sin(a - 0.22) * r, '#fff', 2, 0.9); } p.ring(225, MID, 64 * k, ICE, 1, 3);
    if (k === 1) { foes.forEach(([x, y], i) => p.ring(x + Math.sin(t * 5 + i) * 6, y, 13, p.hero, 1, 2.5)); p.fire(t, 0.5, 0.92, X + 14, MID, 204, 52, 20); p.text('chỉ bạn nhìn xuyên', 92, 24, ICE); } },
  drum(p, t) { const on = t > 0.12, b = ((t - 0.12) * 4) % 1; if (on) { p.disc(110, MID, 9, p.hero); p.ring(110, MID, 9, '#eef0ea', 1, 3); p.ring(110, MID, 58, p.hero, 0.45, 1.5); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + t; p.line(110 + Math.cos(a) * 13, MID + Math.sin(a) * 13, 110 + Math.cos(a) * 24, MID + Math.sin(a) * 24, p.hero, 2, 0.7); } sound(p, 110, MID, 52, b); } p.me(80, MID); p.body(130, 34, own); p.body(130, 112, own, { a: 0.95 }); p.body(FX + 20, 34, foe, { yaw: Math.PI, hp: 1 - 0.95 * span(t, 0.2, 0.8) }); p.body(FX + 20, 98, foe, { yaw: Math.PI, hp: 1 - 0.95 * span(t, 0.2, 0.8) }); p.fire(t, 0.2, 0.9, 146, 34, FX + 6, 34, 32, '#ffd45e'); p.fire(t, 0.2, 0.9, 146, 112, FX + 6, 98, 32, '#ffd45e'); if (on) p.text('bắn nhanh hơn', 214, 70, '#ffd45e'); },
  quake(p, t) {
    const hold = span(t, 0.08, 0.42), len = mix(70, 262, hold), aim = t < 0.42, k = span(t, 0.42, 0.62), fade = 1 - span(t, 0.6, 0.72); p.box(150, MID, 18, 110); p.me(X, MID);
    if (t > 0.08 && fade > 0) { p.box(X + len / 2, MID, len, 62, p.hero, 0.18 * fade); for (const s of [-1, 1]) p.line(X, MID + 31 * s, X + len, MID + 31 * s, p.hero, 2, fade); p.line(X + len, MID - 31, X + len, MID + 31, p.hero, 3, fade); for (let x = 0; x < len; x += 4) { const y = (v: number) => MID + Math.sin(v * 0.16 - t * 60) * 20 * Math.abs(Math.sin(v * 0.03 + t * 8)); p.line(X + x, y(x), X + x + 4, y(x + 4), '#ff9ccb', 2, fade * (k > 0 ? 0.35 : 0.9)); } } if (aim) { p.box(X, 112, 54, 5, '#0c1419', 0.7); p.box(X - 27 + 27 * hold, 112, 54 * hold, 5, p.hero); p.text('giữ E', X, 30, '#ffd45e'); }
    if (k > 0 && k < 1) for (let i = -7; i < 8; i++) { const x = X + 262 * k - i * i * 0.35, h = 6 + 20 * Math.abs(Math.sin(i * 1.9 + t * 70)); p.line(x - h, MID + i * 4.2, x, MID + i * 4.2, '#ffb3d6', 3); } [[218, 52, 0.53], [270, 84, 0.58]].forEach(([x, y, a]) => { const on = t > a; p.body(x + (on ? Math.sin(t * 30) * 4 : 0), y, foe, { yaw: Math.PI + (on ? Math.sin(t * 25) * 0.9 : 0) }); if (on) for (let i = 0; i < 3; i++) p.disc(x + Math.cos(t * 20 + i * 2.1) * 15, y - 4 + Math.sin(t * 20 + i * 2.1) * 6, 2, '#ffd45e'); }); if (t > 0.62) p.text('choáng', 246, 122, '#ffd45e'); },
  echo(p, t) {
    const x = mix(300, 210, span(t, 0.1, 0.95)); p.box(140, MID, 16, 116); p.me(X, MID); for (const a of [0.08, 0.32, 0.56]) { const k = span(t, a, a + 0.26); sound(p, X, MID, 270, k, 72); } const lit = t > 0.26; p.body(x, 42, foe, { yaw: Math.PI, a: lit ? 1 : 0.12 }); if (lit) { p.ring(x, 42, 15, '#ffd45e'); p.text('đang chạy', x, 74, '#ffd45e'); } p.body(FX, 100, foe, { yaw: Math.PI, a: 0.14 }); p.text('đứng yên', FX, 128, '#8d9aa0'); },
  warcry(p, t) {
    const on = t > 0.1, at = [0.14, 0.38, 0.62], g = ease(span(t, 0.3, 0.9)) * 60; p.box(168, MID, 14, 84); at.forEach((a, i) => { sound(p, X, MID, [130, 200, 290][i], span(t, a, a + 0.26), 40 + i * 8); });
    [[X, MID], [X - 18, 34], [X - 18, 100]].forEach(([x, y], i) => { const a = x + g; if (i) p.body(a, y, own); else p.me(a, y); if (on) p.ring(a, y, 16, '#9fd8ff', 1, 3); });
    [[214, 40], [270, 92]].forEach(([x, y], i) => { const a = at[i + 1] + 0.14, hit = t > a, push = 26 * ease(span(t, a, a + 0.12)); p.body(x + push, y, foe, { yaw: Math.PI + (hit ? Math.sin(t * 28 + i) * 0.9 : 0), hp: 1 - 0.8 * span(t, 0.76, 0.98) }); if (hit) for (let j = 0; j < 3; j++) p.disc(x + push + Math.cos(t * 22 + j * 2.1) * 13, y - 14 + Math.sin(t * 22 + j * 2.1) * 4, 2, '#ffd45e'); });
    p.fire(t, 0.74, 0.98, X + g, 34, 244, 42, 34, '#ffd45e'); p.fire(t, 0.74, 0.98, X + g, 100, 296, 94, 34, '#ffd45e'); if (on) p.text(t < 0.5 ? '+50 giáp' : 'choáng xuyên tường', t < 0.5 ? 104 : 236, 125, t < 0.5 ? '#9fd8ff' : '#ff9ccb'); },
};

let last = '', since = 0;
/** Rebuilding the page keeps the loop running; choosing another skill starts it from the beginning. */
export function demo(id: string, color: number) {
  const n = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1), scene = SCENES[id];
  n.className = 'demo'; n.width = W * k; n.height = H * k; n.setAttribute('aria-hidden', 'true');
  if (last !== id) { last = id; since = performance.now(); }
  const c = n.getContext('2d')!, pen = new Pen(c, css(color)), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.scale(k, k);
  const draw = (t: number) => {
    c.fillStyle = '#26343b'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(238,240,234,.05)';
    for (let x = 0; x < W; x += 22) c.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 22) c.fillRect(0, y, W, 1);
    scene(pen, t);
  };
  const frame = () => { if (!n.isConnected) return; draw(((performance.now() - since) % LOOP) / LOOP); requestAnimationFrame(frame); };
  draw(still ? 0.55 : 0);
  if (!still) requestAnimationFrame(frame);
  return n;
}
