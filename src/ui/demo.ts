import { css } from '../core/dom';
import { FOE, OWN } from '../core/defs';

/** Looping diagrams of what each skill does, seen from above: you on the left, enemies on the right. */
const W = 330, H = 132, LOOP = 3200, MID = H / 2;
const own = css(OWN), foe = css(FOE), HEAL = '#6fe3a1', FIRE = '#ff8a2a', ICE = '#a9dcf5', FOG = '#cfd8dc';

const span = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

class Pen {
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

export const SCENES: Record<string, Scene> = {
  frag(p, t) { p.me(X, MID); p.body(FX, MID, foe, { yaw: Math.PI, hp: t > 0.42 ? 0.35 : 1 }); const k = span(t, 0.18, 0.42); if (k > 0 && k < 1) p.disc(mix(X, FX, k), MID, 4, '#fff'); p.boom(FX, MID, 38, span(t, 0.42, 0.75)); },
  adrenaline(p, t) {
    p.text('thường', 40, 28, '#b3bfc1'); p.text('Adrenaline', 50, 124, HEAL);
    p.body(90 + 90 * span(t, 0.1, 0.9), 40, own); const x = 90 + 200 * span(t, 0.1, 0.9);
    for (let i = 1; i < 5; i++) p.disc(x - i * 9, 90, 8 - i, p.hero, 0.35 - i * 0.07); p.me(x, 90); },
  flash(p, t) { p.box(120, MID, 12, 74); const on = span(t, 0.4, 0.95); p.me(X, MID); lob(p, t, 0.12, 0.38, 185, MID); p.body(FX, 40, foe, { yaw: t > 0.4 ? 2.4 + Math.sin(t * 40) * 0.3 : 2.8 }); p.body(FX, 98, foe, { yaw: 0 });
    p.boom(185, MID, 120, span(t, 0.38, 0.6), '#fff'); if (on > 0 && on < 1) { p.disc(FX, 40, 13, '#fff', 0.9); p.text('loá', FX + 32, 45, '#fff'); p.text('quay lưng', FX + 32, 124, '#b3bfc1'); } },
  storm(p, t) { const n = [0.3, 0.52, 0.74]; p.ring(X, MID, 17 + Math.sin(t * 50), '#f0b429', 1, 3); p.me(X, MID, { hp: t < 0.3 ? 0.35 : 1 });
    [28, MID, 104].forEach((y, i) => { p.body(FX, y, foe, { yaw: Math.PI, hp: 1 - span(t, n[i] - 0.18, n[i]) }); p.fire(t, n[i] - 0.18, n[i], X, MID, FX, y, 34, '#ffd45e'); }); if (t > 0.3) p.text('đầy máu', X, 112, HEAL, 1 - span(t, 0.6, 0.8)); },
  scan(p, t) { const r = 260 * span(t, 0.12, 0.55); p.me(X, MID); p.ring(X, MID, r, p.hero, 1 - span(t, 0.45, 0.6), 3);
    p.box(180, MID, 14, 108); [[230, 34], [275, 92]].forEach(([x, y]) => { const s = r > x - X; p.body(x, y, foe, { yaw: Math.PI, a: s ? 1 : 0.12 }); if (s) p.ring(x, y, 16, '#ffd45e', 1, 2); }); p.body(X, 108, own); },
  mine(p, t) { const x = mix(320, 178, span(t, 0.3, 0.62)), hit = t > 0.62; p.me(X, MID); p.box(165, 20, 14, 40); p.box(165, 112, 14, 40); if (t > 0.12 && !hit) { p.disc(165, MID, 5, '#d8dee0'); p.disc(165, MID, 2, foe, Math.sin(t * 60) > 0 ? 1 : 0.2); p.ring(165, MID, 26, foe, 0.35, 1); } p.body(x, MID, foe, { yaw: Math.PI, hp: hit ? 0.3 : 1 }); p.boom(165, MID, 36, span(t, 0.62, 0.92)); },
  grapple(p, t) { const k = ease(span(t, 0.32, 0.6)), x = mix(X, 235, k); p.box(262, MID, 90, 76, '#6e7d83'); p.text('mái nhà', 278, MID + 30, '#18242b'); const s = span(t, 0.12, 0.3); if (s > 0 && k < 1) p.line(x, MID - k * 22, mix(X, 230, s), MID - s * 18, '#eef0ea', 2); p.me(x, MID, { up: k }); },
  pierce(p, t) { p.box(165, MID, 26, 116); const on = t > 0.12, hit = t > 0.5; p.me(X, MID); p.body(FX, MID, foe, { yaw: Math.PI, hp: hit ? 0 : 1, a: on ? 1 : 0.1 }); if (on && !hit) p.ring(FX, MID, 15, '#ffd45e'); if (hit) p.line(X + 18, MID, 325, MID, '#ffd45e', 4, 1 - span(t, 0.5, 0.75)); },
  heal(p, t) { const k = span(t, 0.2, 0.42), hp = mix(0.3, 0.9, k); p.ring(130, MID, 90 * k, HEAL, 1 - span(t, 0.4, 0.6), 3); p.me(130, MID, { hp }); p.body(80, 34, own, { hp }); p.body(185, 98, own, { hp }); if (k === 1) p.text('+80', 160, 50 - span(t, 0.42, 0.8) * 16, HEAL, 1 - span(t, 0.7, 0.9)); },
  smoke(p, t) { p.me(X, MID); p.body(FX, MID, foe, { yaw: Math.PI }); lob(p, t, 0.1, 0.3, 160, MID); const k = ease(span(t, 0.3, 0.5)); if (k < 0.5) p.line(FX - 18, MID, X + 14, MID, foe, 1, 0.8, [4, 4]); else p.line(FX - 18, MID, 200, MID, foe, 1, 0.8, [4, 4]); if (k) p.puff(160, MID, 48, k); },
  mire(p, t) { const k = ease(span(t, 0.28, 0.42)), x = t < 0.4 ? 270 : mix(230, 185, span(t, 0.4, 1)); p.me(X, MID); lob(p, t, 0.1, 0.28, 200, MID); p.disc(200, MID, 50 * k, '#5d6b3a', 0.8); p.ring(200, MID, 50 * k, '#93a35c'); p.body(mix(300, x, span(t, 0.2, 0.42)), MID, foe, { yaw: Math.PI, hp: 1 - 0.55 * span(t, 0.42, 1) }); if (t > 0.45) p.text('chậm', 200, 34, '#dbe5b0'); },
  revive(p, t) { const k = span(t, 0.3, 0.5); p.me(130, MID, { hp: 1 }); p.ring(130, MID, 95 * k, HEAL, 1 - span(t, 0.5, 0.7), 4); p.body(80, 36, own, { hp: k === 1 ? 1 : 0 }); p.body(190, 96, own, { hp: k === 1 ? 1 : 0.2 }); if (k === 1) p.text('hồi sinh', 80, 66, HEAL); },
  shield(p, t) { const on = t > 0.15; p.me(X, MID); p.body(FX, 44, foe, { yaw: Math.PI, hp: 1 - 0.7 * span(t, 0.5, 0.95) }); if (on) p.ring(X, MID, 50, '#8fd4ff', 0.95, 5, -0.9, 0.9); p.fire(t, 0.15, 0.5, FX - 14, 48, on ? X + 52 : X, MID, 16, foe); p.fire(t, 0.5, 0.95, X + 14, MID, FX, 44); p.body(26, 104, own); },
  slam(p, t) { const k = span(t, 0.3, 0.55), up = Math.sin(span(t, 0.1, 0.3) * Math.PI); p.ring(150, MID, 80 * k, FIRE, 1 - k, 5); p.me(150, MID, { up }); [[-1, -0.4], [1, -0.5], [0.7, 0.7]].forEach(([a, b]) => p.body(150 + a * mix(36, 100, ease(k)), MID + b * mix(36, 70, ease(k)), foe, { hp: 1 - 0.4 * k, up: Math.sin(k * Math.PI) * 0.8 })); },
  bastion(p, t) { const k = ease(span(t, 0.2, 0.36)); p.me(X, MID); p.box(130, MID, 14, 96 * k, '#aab6ba'); p.box(130, MID, 4, 96 * k, p.hero); p.body(FX, MID, foe, { yaw: Math.PI }); p.fire(t, 0.4, 0.95, FX - 14, MID, 140, MID, 16, foe); },
  bulwark(p, t) { const on = t > 0.18; p.me(X + 60 * span(t, 0.3, 0.95), MID); if (on) { p.ring(X + 60 * span(t, 0.3, 0.95), MID, 19, '#8fd4ff', 1, 5); p.text('+220 giáp', 90, 28, '#9fd8ff'); } p.body(FX, 36, foe, { yaw: 2.9 }); p.body(FX, 100, foe, { yaw: -2.9 }); p.fire(t, 0.25, 0.95, FX - 14, 40, 110, MID - 8, 16, foe); p.fire(t, 0.3, 0.95, FX - 14, 96, 110, MID + 8, 14, foe); },
  cloak(p, t) { const shot = t > 0.72, a = shot ? 1 : mix(1, 0.2, span(t, 0.1, 0.22)), x = mix(X, 185, span(t, 0.2, 0.7)); p.me(x, 90, { a, yaw: shot ? -0.6 : 0 }); p.body(FX, 40, foe, { yaw: Math.PI + Math.sin(t * 8) * 0.5, hp: 1 - 0.8 * span(t, 0.72, 0.9) }); p.fire(t, 0.72, 0.9, x, 90, FX, 40, 20); if (shot) p.text('lộ diện', x, 124, '#ffb3a6'); },
  dash(p, t) { const k = ease(span(t, 0.3, 0.42)), y = mix(100, 34, k), x = mix(90, 200, k); p.box(150, 112, 14, 40); if (k > 0) p.line(90, 100, x, y, p.hero, 8, 0.5 * (1 - span(t, 0.45, 0.7))); p.fire(t, 0.1, 0.55, FX + 30, 100, 100, 100, 14, foe); p.body(FX + 42, 100, foe, { yaw: Math.PI }); p.me(x, y); },
  blink(p, t) { const go = t > 0.4; p.box(150, 90, 14, 84); if (!go) { p.line(X, MID, 215, 36, p.hero, 1.5, 0.8, [5, 4]); p.ring(215, 36, 12, p.hero, 0.6 + 0.4 * Math.sin(t * 40)); } p.boom(X, MID, 24, span(t, 0.4, 0.62), p.hero); p.boom(215, 36, 24, span(t, 0.4, 0.62), p.hero); p.body(FX + 20, 104, foe, { yaw: Math.PI }); if (go) p.me(215, 36, { yaw: 0.8 }); else p.me(X, MID); },
  dark(p, t) { const k = span(t, 0.2, 0.4); p.me(mix(X, 165, span(t, 0.4, 0.95)), MID); [[FX, 34], [FX + 22, 98]].forEach(([x, y]) => { p.disc(x, y, 34, '#120a20', 0.85 * k); p.ring(x, y, 34, '#8b6bd0', k, 2); p.body(x, y, foe, { yaw: Math.PI + Math.sin(t * 12) * k }); }); },
  turret(p, t) { p.me(X, 100); if (t > 0.15) { p.box(110, MID, 16, 16, '#aab6ba'); p.line(110, MID, 128, MID - 3, p.hero, 5); } const seen = span(t, 0.3, 0.45); p.body(mix(320, FX, seen), 46, foe, { yaw: Math.PI, hp: 1 - span(t, 0.45, 0.95) * 0.9 }); p.fire(t, 0.45, 0.95, 128, MID - 3, FX, 46, 22); },
  emp(p, t) { const k = span(t, 0.22, 0.5); p.me(X, MID); p.ring(X, MID, 240 * k, '#ffe066', 1 - k, 5); const hit = X + 240 * k > 205; if (!hit) p.box(205, 40, 16, 16, '#aab6ba'); p.boom(205, 40, 22, span(t, 0.38, 0.6), '#ffe066'); p.body(FX, 90, foe, { yaw: Math.PI }); if (hit) p.text('khoá kỹ năng', FX, 122, '#ffe066'); },
  bug(p, t) { p.box(160, 98, 14, 68); const k = span(t, 0.15, 0.6), x = k < 0.5 ? mix(X, 160, k * 2) : mix(160, 240, k * 2 - 1), y = k < 0.5 ? mix(MID, 32, k * 2) : mix(32, 88, k * 2 - 1); p.me(X, MID); p.body(FX, 98, foe, { yaw: Math.PI, hp: t > 0.6 ? 0.3 : 1 }); if (k > 0 && k < 1) { p.disc(x, y, 5, '#d8dee0'); p.disc(x, y, 2, p.hero); } p.boom(FX - 8, 92, 34, span(t, 0.6, 0.9)); },
  lockdown(p, t) { const k = span(t, 0.15, 0.6); p.me(X, MID); p.box(150, MID, 14, 14, '#aab6ba'); p.ring(150, MID, 130, p.hero, 0.4, 1); p.ring(150, MID, 130, p.hero, 1, 4, -1.57, -1.57 + 6.28 * k); [[230, 36], [250, 96]].forEach(([x, y]) => { p.body(x, y, foe, { yaw: Math.PI }); if (k === 1) { p.ring(x, y, 14, '#ffe066', 1, 3); p.line(x - 9, y + 9, x + 9, y - 9, '#ffe066', 3); } }); if (k === 1) p.text('khoá súng', 150, 40, '#ffe066'); },
  molotov(p, t) { p.me(X, MID); lob(p, t, 0.1, 0.32, 210, MID, FIRE); const k = ease(span(t, 0.32, 0.42)); if (k) p.flames(210, MID, 42, k, t); p.body(mix(225, 300, span(t, 0.42, 0.65)), MID, foe, { hp: 1 - 0.5 * k, yaw: 0 }); },
  rocket(p, t) { const k = span(t, 0.18, 0.5), x = mix(X, 240, k * k); p.me(X, MID); if (k > 0 && k < 1) { p.line(X, MID, x, MID, '#d8dee0', 5, 0.35); p.disc(x, MID, 5, FIRE); } [[240, 50], [268, 90]].forEach(([a, b]) => p.body(a, b, foe, { yaw: Math.PI, hp: k === 1 ? 0.15 : 1 })); p.boom(248, MID, 58, span(t, 0.5, 0.85)); },
  firewall(p, t) { p.me(X, MID); for (let i = 0; i < 5; i++) { const k = ease(span(t, 0.18 + i * 0.06, 0.28 + i * 0.06)); if (k) p.flames(105 + i * 38, MID, 22, k, t + i); } p.body(FX, 26, foe, { yaw: Math.PI }); p.body(220, 108, foe, { yaw: Math.PI }); },
  barrage(p, t) { p.me(X, MID); [[FX, 34], [FX + 20, 70], [230, 100]].forEach(([x, y]) => p.body(x, y, foe, { yaw: Math.PI, hp: 1 - 0.95 * span(t, 0.3, 0.85) })); for (let i = 0; i < 8; i++) { const a = 0.1 + i * 0.08, x = 215 + (i * 37) % 70, y = 28 + (i * 53) % 80; lob(p, t, a, a + 0.16, x, y, FIRE); p.boom(x, y, 26, span(t, a + 0.16, a + 0.36)); } },
  jet(p, t) { const u = t < 0.3 ? ease(span(t, 0.1, 0.3)) : 1 - ease(span(t, 0.4, 0.92)); p.box(160, MID, 40, 60, '#6e7d83'); p.boom(X, MID, 24, span(t, 0.1, 0.35), '#d8dee0'); p.body(FX + 36, 104, foe, { yaw: 3.6 }); p.me(mix(X, 250, span(t, 0.14, 0.92)), MID, { up: Math.max(0, u) }); },
  strike(p, t) { p.me(X, MID); const on = t < 0.5; if (t > 0.1 && on) { p.ring(230, MID, 48, foe, 0.6 + 0.4 * Math.sin(t * 50), 2); p.line(X, MID, 230, MID, foe, 1, 0.5, [4, 4]); } [[215, 48], [252, 84]].forEach(([x, y]) => p.body(x, y, foe, { yaw: Math.PI, hp: 1 - 0.95 * span(t, 0.5, 0.8) })); for (let i = 0; i < 6; i++) p.boom(230 + Math.cos(i * 2.2) * 30, MID + Math.sin(i * 2.2) * 28, 30, span(t, 0.48 + i * 0.05, 0.68 + i * 0.05)); },
  gust(p, t) { const k = ease(span(t, 0.25, 0.5)); p.me(X, MID); if (k < 1) p.puff(140, MID, 34, 1, FOG, 0.85 * (1 - k)); for (let i = -2; i < 3; i++) if (k > 0 && k < 1) p.line(X + 20 + 150 * k, MID + i * 14 * (0.5 + k), X + 60 + 170 * k, MID + i * 16 * (0.5 + k), '#dff1ff', 3, 1 - k); p.body(mix(195, 305, k), 46, foe, { yaw: Math.PI, up: Math.sin(k * Math.PI) * 0.7 }); p.body(mix(190, 290, k), 92, foe, { yaw: Math.PI, up: Math.sin(k * Math.PI) * 0.7 }); },
  feather(p, t) { const f = [[FX, 30], [FX + 24, 100]]; p.me(X, MID); f.forEach(([x, y]) => p.body(x, y, foe, { yaw: Math.PI, hp: 1 - span(t, 0.45, 0.75) })); for (let i = 0; i < 5; i++) { const k = span(t, 0.15 + i * 0.07, 0.45 + i * 0.07), [x, y] = f[i % 2]; if (k > 0 && k < 1) { const a = mix(X, x, k), b = mix(MID, y, k * k) + Math.sin(k * Math.PI) * (i - 2) * 10; p.line(a - 12, b, a, b, '#dff1ff', 3); } } },
  cloud(p, t) { p.me(X, MID); const k = ease(span(t, 0.25, 0.45)); p.box(200, 14, 14, 28); p.box(200, 118, 14, 28); if (t > 0.08 && k < 1) p.ring(200, MID, 38, ICE, 0.7, 1.5); p.body(FX + 20, MID, foe, { yaw: Math.PI }); if (k) p.puff(200, MID, 46, k, '#dfe9ee'); p.body(X + 20, 108, own); },
  icewall(p, t) { p.me(X, MID); const k = span(t, 0.18, 0.4); for (let i = 0; i < 6; i++) if (k * 6 > i) p.box(150, 16 + i * 20, 16, 18, i % 2 ? ICE : '#cdeefc', 0.95); const x = mix(310, 176, span(t, 0.35, 0.65)); p.body(x, MID, foe, { yaw: Math.PI }); },
  fogline(p, t) { const k = span(t, 0.15, 0.45); for (let i = 0; i < 4; i++) if (k * 4 > i) p.puff(95 + i * 50, MID, 26, Math.min(1, k * 4 - i), '#dfe9ee', 0.75); const x = mix(X, 270, span(t, 0.5, 0.98)); p.body(FX + 10, 18, foe, { yaw: 2.2 }); p.me(x, MID, { a: 0.85 }); p.body(x - 26, MID + 6, own, { a: 0.85 }); },
  blizzard(p, t) { p.me(X, MID); const k = ease(span(t, 0.2, 0.36)); p.disc(225, MID, 62 * k, ICE, 0.3); p.ring(225, MID, 62 * k, ICE); for (let i = 0; i < 26 && k; i++) { const a = i * 2.4 + t * 9, r = 58 * k * Math.sqrt(i / 26); p.disc(225 + Math.cos(a) * r, MID + Math.sin(a) * r, 1.8, '#fff'); } p.body(mix(212, 200, t), 48, foe, { yaw: Math.PI, hp: 1 - 0.7 * span(t, 0.36, 1) }); p.body(mix(250, 240, t), 88, foe, { yaw: Math.PI, hp: 1 - 0.7 * span(t, 0.36, 1) }); if (k === 1) p.text('chậm', 300, 24, ICE); },
  drum(p, t) { const on = t > 0.15, hp = mix(0.3, 0.95, span(t, 0.2, 0.95)); if (on) { p.disc(150, MID, 9, p.hero); p.ring(150, MID, 9, '#eef0ea', 1, 3); const b = ((t - 0.15) * 4) % 1; p.ring(150, MID, 80 * b, HEAL, 1 - b, 3); } p.me(90, MID, { hp }); p.body(170, 28, own, { hp }); p.body(205, 96, own, { hp }); },
  aegis(p, t) { const k = span(t, 0.2, 0.4); p.ring(130, MID, 90 * k, '#9fd8ff', 1 - span(t, 0.4, 0.6), 3); const all = [[130, MID], [80, 36], [185, 96]]; all.forEach(([x, y], i) => { if (i) p.body(x, y, own, { hp: 0.7 }); else p.me(x, y, { hp: 0.7 }); if (k === 1) p.ring(x, y, 16, '#9fd8ff', 1, 4); }); if (k === 1) p.text('+60 giáp', 240, 40, '#9fd8ff'); },
  daze(p, t) { const k = span(t, 0.2, 0.42); p.me(X, MID); p.ring(X, MID, 210 * k, p.hero, 1 - k, 6, -0.5, 0.5); const on = k === 1 && t < 0.95; [[215, 44], [240, 92]].forEach(([x, y]) => { p.body(x + (on ? Math.sin(t * 30) * 4 : 0), y, foe, { yaw: Math.PI + (on ? Math.sin(t * 25) * 0.9 : 0) }); if (on) for (let i = 0; i < 3; i++) p.disc(x + Math.cos(t * 20 + i * 2.1) * 15, y - 4 + Math.sin(t * 20 + i * 2.1) * 6, 2, '#ffd45e'); }); },
  warcry(p, t) { const k = span(t, 0.12, 0.3), g = ease(span(t, 0.3, 0.7)); p.ring(X, MID, 90 * k, '#f0b429', 1 - k, 4); [[X, MID], [X - 14, 34], [X - 14, 100]].forEach(([x, y], i) => { const a = x + 100 * g; if (k === 1) for (let j = 1; j < 4; j++) p.disc(a - j * 8, y, 7 - j, '#f0b429', 0.4 - j * 0.1); if (i) p.body(a, y, own); else p.me(a, y); p.fire(t, 0.6, 0.98, a + 14, y, FX + 14, y, 26); }); [34, MID, 100].forEach((y) => p.body(FX + 20, y, foe, { yaw: Math.PI, hp: 1 - span(t, 0.62, 0.96) })); },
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
