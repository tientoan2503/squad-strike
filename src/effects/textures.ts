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

const hash = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
function pixels(d: Uint8Array, n: number, srgb = false) {
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Red: a soft round dot. Green: a ragged billow for smoke and flame. */
export function puffs() {
  const n = 128, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), i = (y * n + x) * 4;
    let f = 0, a = 0.5, k = 2.6;
    for (let o = 0; o < 5; o++) { f += noise(u * k + 9 + o * 7, v * k + 4) * a; a *= 0.5; k *= 2.1; }
    const dot = Math.max(0, 1 - r), body = Math.max(0, Math.min(1, (1 - r * 1.05) * 1.7 + (f - 0.5) * 2.1));
    d[i] = 255 * dot * dot * (3 - 2 * dot);
    d[i + 1] = 255 * body * Math.min(1, Math.max(0, (1 - r) * 6)) * (0.55 + f * 0.9 > 1 ? 1 : 0.55 + f * 0.9);
    d[i + 3] = 255;
  }
  return pixels(d, n);
}

/** Burning gas at a muzzle: a white core with ragged, uneven tongues. */
export function flash() {
  const n = 128, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = ((x + 0.5) / n) * 2 - 1, v = ((y + 0.5) / n) * 2 - 1, r = Math.hypot(u, v), c = u / (r || 1), s = v / (r || 1);
    // Tongues depend on the angle only; the ragged part on the place.
    const tongue = noise(c * 2.6 + 5, s * 2.6 + 9) ** 2.6, ragged = noise(u * 7 + 3, v * 7) * 0.6 + noise(u * 15, v * 15 + 8) * 0.4;
    const reach = 0.3 + tongue * 0.95, heat = Math.max(0, 1 - r / reach) * (0.55 + ragged * 0.9) * Math.min(1, Math.max(0, 1 - r) * 5);
    const k = Math.min(1, heat * 1.6), i = (y * n + x) * 4;
    d[i] = 255 * Math.min(1, k * 1.5);
    d[i + 1] = 255 * Math.min(1, k * k * 1.25);
    d[i + 2] = 255 * Math.min(1, k ** 3.2);
    d[i + 3] = 255 * Math.min(1, k * 2);
  }
  return pixels(d, n, true);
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

let bronze: THREE.Texture | undefined;
/** The face of a Dong Son drum in white on black: a sun of fourteen rays, bands of combs, circles and saw teeth, and long-billed birds in flight. */
export function drumhead() {
  if (bronze) return bronze;
  const n = 1024, [c, g] = canvas(n), TAU = Math.PI * 2;
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  g.translate(n / 2, n / 2);
  g.scale(n / 2, n / 2);
  g.fillStyle = g.strokeStyle = '#fff';
  const shape = (pts: number[][], line = 0) => { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.lineWidth = line; if (line) g.stroke(); else g.fill(); };
  const circle = (r: number, w: number, x = 0) => { g.lineWidth = w; g.beginPath(); g.arc(x, 0, r, 0, TAU); g.stroke(); };
  const around = (k: number, draw: (i: number) => void) => { for (let i = 0; i < k; i++) { g.save(); g.rotate((i / k) * TAU); draw(i); g.restore(); } };
  g.beginPath(); g.arc(0, 0, 0.06, 0, TAU); g.fill();
  around(14, () => shape([[0.05, -0.014], [0.19, 0], [0.05, 0.014]]));
  for (const [r, w] of [[0.215, 0.007], [0.232, 0.004], [0.39, 0.007], [0.405, 0.004], [0.63, 0.004], [0.645, 0.007], [0.79, 0.004], [0.86, 0.004], [0.95, 0.005], [0.975, 0.013]]) circle(r, w);
  around(48, () => g.fillRect(0.245, -0.003, 0.035, 0.006));
  around(16, () => { circle(0.026, 0.006, 0.335); g.beginPath(); g.arc(0.335, 0, 0.009, 0, TAU); g.fill(); });
  // Drawn flying along +x, then set upright on the band so that all of them circle the sun the same way.
  around(9, () => {
    g.translate(0.515, 0);
    g.rotate(Math.PI / 2);
    g.scale(0.15, 0.15);
    shape([[1.25, 0.02], [0.62, -0.13], [0.5, -0.3], [0.12, -0.42], [0.34, -0.12], [0.28, 0], [0.6, 0.06]], 0.045);
    shape([[0.34, -0.1], [-0.35, -0.12], [-1.05, -0.34], [-0.86, -0.04], [-1.05, 0.26], [-0.35, 0.1], [0.34, 0.06]], 0.045);
    shape([[-0.35, -0.03], [-0.92, -0.18], [-0.78, -0.02], [-0.92, 0.12], [-0.35, 0.02]]);
    shape([[0.2, -0.08], [-0.12, -0.72], [-0.52, -0.62], [-0.28, -0.08]], 0.045);
    shape([[0, -0.14], [-0.16, -0.56], [-0.38, -0.52], [-0.2, -0.14]]);
    shape([[0.2, 0.05], [-0.12, 0.7], [-0.52, 0.6], [-0.28, 0.05]], 0.045);
    shape([[0, 0.12], [-0.16, 0.54], [-0.38, 0.5], [-0.2, 0.12]]);
  });
  around(40, () => shape([[0.66, -0.026], [0.715, 0], [0.66, 0.026]]));
  around(40, (i) => { if (i % 2) circle(0.016, 0.005, 0.752); else g.fillRect(0.736, -0.004, 0.032, 0.008); });
  around(72, () => g.fillRect(0.8, -0.003, 0.05, 0.006));
  around(56, () => shape([[0.94, -0.03], [0.875, 0], [0.94, 0.03]]));
  bronze = toTexture(c, false);
  bronze.wrapS = bronze.wrapT = THREE.ClampToEdgeWrapping;
  return bronze;
}
