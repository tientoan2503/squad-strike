import * as THREE from 'three';

// Small pictures painted at start-up. The large surface textures are files in public/tex.

let seed = 7;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
}

function toTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

function grain(g: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    d.data[i] += n;
    d.data[i + 1] += n;
    d.data[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}

// Soft stains that wrap around the edges so the texture tiles.
function stains(g: CanvasRenderingContext2D, s: number, n: number, color: string, min: number, max: number) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * s, y = rnd() * s, r = min + rnd() * (max - min);
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
      if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue;
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

/** Builds a normal map from the brightness of a height canvas. */
function normalFrom(height: HTMLCanvasElement, strength: number) {
  const { width: w, height: h } = height;
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const at = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (dx / l * 0.5 + 0.5) * 255;
    out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return toTexture(c, false);
}

export function fabric() {
  const s = 128, [c, g] = canvas(s);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, s, s);
  stains(g, s, 16, 'rgba(90,90,80,0.38)', 14, 34);
  stains(g, s, 10, 'rgba(50,50,44,0.34)', 10, 24);
  for (let i = 0; i < s; i += 2) {
    g.fillStyle = 'rgba(0,0,0,0.05)';
    g.fillRect(0, i, s, 1);
    g.fillRect(i, 0, 1, s);
  }
  grain(g, s, s, 22);
  return toTexture(c);
}

export function softDot() {
  const s = 64, [c, g] = canvas(s);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return toTexture(c);
}

/** Red: a soft round dot. Green: a ragged billow for smoke and flame. */
export function puffs() {
  const n = 128, d = new Uint8Array(n * n * 4), hash = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), i = (y * n + x) * 4;
    let f = 0, a = 0.5, k = 2.6;
    for (let o = 0; o < 5; o++) { f += noise(u * k + 9 + o * 7, v * k + 4) * a; a *= 0.5; k *= 2.1; }
    const dot = Math.max(0, 1 - r), body = Math.max(0, Math.min(1, (1 - r * 1.05) * 1.7 + (f - 0.5) * 2.1));
    d[i] = 255 * dot * dot * (3 - 2 * dot);
    d[i + 1] = 255 * body * Math.min(1, Math.max(0, (1 - r) * 6)) * (0.55 + f * 0.9 > 1 ? 1 : 0.55 + f * 0.9);
    d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function flash() {
  const s = 128, [c, g] = canvas(s);
  g.translate(64, 64);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.4, l = 34 + rnd() * 28;
    g.save();
    g.rotate(a);
    const gr = g.createLinearGradient(0, 0, l, 0);
    gr.addColorStop(0, 'rgba(255,240,190,1)');
    gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -9);
    g.lineTo(l, 0);
    g.lineTo(0, 9);
    g.fill();
    g.restore();
  }
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
  gr.addColorStop(0, 'rgba(255,255,240,1)');
  gr.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = gr;
  g.fillRect(-32, -32, 64, 64);
  return toTexture(c);
}

/** Leaf clusters for the trees, in four quarters: broad, bamboo, palm, needles. Alpha outside the leaves is cut away. */
export function leaves() {
  const s = 1024, h = s / 2, [c, g] = canvas(s);
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${200 * v},${205 * v},${185 * v})`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill();
    g.strokeStyle = `rgba(255,255,235,${0.3 * v})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.95, 0); g.stroke();
    g.restore();
  };
  const quarter = (qx: number, qy: number, fn: () => void) => { g.save(); g.beginPath(); g.rect(qx * h, qy * h, h, h); g.clip(); g.translate(qx * h + h / 2, qy * h + h / 2); fn(); g.restore(); };
  // Canvas rows run downward while v runs upward, so the first pair sits in the lower half.
  quarter(0, 1, () => { for (let i = 0; i < 150; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 185; leaf(Math.cos(a) * r, Math.sin(a) * r, rnd() * 6.3, 52 + rnd() * 26, 17 + rnd() * 6, 0.62 + (i / 150) * 0.5); } });
  quarter(1, 1, () => { for (let i = 0; i < 95; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 150; leaf(Math.cos(a) * r, Math.sin(a) * r, Math.PI / 2 + (rnd() - 0.5) * 2, 80 + rnd() * 34, 8 + rnd() * 3, 0.62 + (i / 95) * 0.5); } });
  quarter(0, 0, () => { for (let i = 0; i < 26; i++) leaf(0, 110, -Math.PI / 2 + (i / 25 - 0.5) * 2.7, 190 + rnd() * 90, 13 + rnd() * 5, 0.65 + rnd() * 0.45); });
  quarter(1, 0, () => {
    for (let b = 0; b < 15; b++) {
      const a = rnd() * 6.3, r = rnd() * 60, x = Math.cos(a) * r, y = Math.sin(a) * r, d = rnd() * 6.3, l = 120 + rnd() * 60, v = 0.6 + (b / 15) * 0.5;
      for (let i = 0; i < 26; i++) for (const k of [-1, 1]) leaf(x + Math.cos(d) * l * (i / 26), y + Math.sin(d) * l * (i / 26), d + k * 0.75, 34, 3.4, v);
    }
  });
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** All sign texts of a map in one picture. spot: corner coordinates and width divided by height. */
export function letters(texts: string[]) {
  const w = 2048, row = 128, [probe] = [canvas(8)[1]], font = `900 ${row * 0.74}px "Big Shoulders Display"`, spot = new Map<string, [number, number, number, number, number]>();
  probe.font = font;
  const at: [string, number, number, number][] = [];
  let x = 0, y = 0;
  for (const t of texts) { const l = Math.ceil(probe.measureText(t).width) + 24; if (x + l > w) { x = 0; y += row; } at.push([t, x, y, l]); x += l; }
  const h = Math.max(row, 2 ** Math.ceil(Math.log2(y + row))), [c, g] = canvas(w, h);
  g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  for (const [t, px, py, l] of at) { g.fillText(t, px + 12, py + row * 0.53); spot.set(t, [px / w, 1 - (py + row) / h, (px + l) / w, 1 - py / h, l / row]); }
  // Worn paint: chips out of the letters
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 700; i++) { g.globalAlpha = 0.2 + rnd() * 0.5; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
  const map = toTexture(c);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  return { map, spot };
}
