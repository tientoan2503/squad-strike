// Changes the colours of a texture while keeping its shading. Colours are compared in OKLab, where equal distances look equally far apart.

/** Everything close to `from` turns into `to`. reach: how far from it still counts, 0.02..0.5. */
export interface Swap { from: string; to: string; reach: number }
/** The whole picture: hue in degrees, strength and brightness as factors. */
export interface Grade { hue: number; sat: number; light: number }
export const PLAIN: Grade = { hue: 0, sat: 1, light: 1 };

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const STEPS = 4096, GAM = Uint8ClampedArray.from({ length: STEPS + 1 }, (_, i) => { const c = i / STEPS; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); });
const gam = (c: number) => GAM[c <= 0 ? 0 : c >= 1 ? STEPS : Math.round(c * STEPS)];

function toLab(r: number, g: number, b: number, out: Float32Array, at: number) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  out[at] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[at + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[at + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}
const labOf = (hex: string) => { const n = parseInt(hex.slice(1), 16), o = new Float32Array(3); toLab(n >> 16, (n >> 8) & 255, n & 255, o, 0); return o; };

/** Holds one picture and paints changed copies of it. */
export class Recolor {
  private lab: Float32Array;
  constructor(private src: ImageData) {
    const d = src.data;
    this.lab = new Float32Array((d.length / 4) * 3);
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) toLab(d[i], d[i + 1], d[i + 2], this.lab, j);
  }
  paint(swaps: Swap[], g: Grade): ImageData {
    const out = new ImageData(new Uint8ClampedArray(this.src.data), this.src.width, this.src.height), d = out.data, lab = this.lab;
    const list = swaps.map((s) => ({ a: labOf(s.from), b: labOf(s.to), reach: s.reach })), all = g.hue !== 0 || g.sat !== 1 || g.light !== 1;
    if (!list.length && !all) return out;
    const cos = Math.cos((g.hue * Math.PI) / 180) * g.sat, sin = Math.sin((g.hue * Math.PI) / 180) * g.sat;
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
      const l0 = lab[j], a0 = lab[j + 1], b0 = lab[j + 2];
      let L = l0, A = a0, B = b0, hit = all;
      for (const { a, b, reach } of list) {
        // Folds of one cloth are darker but have the same tint for their brightness, so that is what gets compared. Skin next to orange cloth has another one.
        const k = a[0] / Math.max(0.15, l0), dist = Math.hypot((l0 - a[0]) * 0.12, a0 * k - a[1], b0 * k - a[2]);
        if (dist >= reach) continue;
        const t = Math.min(1, (reach - dist) / (reach * 0.4)), w = t * t * (3 - 2 * t);
        // The new colour gets the same folds: as much lighter or darker as this spot was, with tint to match.
        const to = Math.max(0, l0 + b[0] - a[0]), was = l0 / Math.max(0.05, a[0]), now = to / Math.max(0.05, b[0]);
        L += w * (to - l0);
        A += w * (b[1] * now - a[1] * was);
        B += w * (b[2] * now - a[2] * was);
        hit = true;
      }
      if (!hit) continue;
      if (all) { const x = A * cos - B * sin; B = A * sin + B * cos; A = x; L *= g.light; }
      const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
      d[i] = gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
      d[i + 1] = gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
      d[i + 2] = gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
    }
    return out;
  }
}
