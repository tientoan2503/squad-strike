// The shout of Số 7, made from scratch: one loud voice and a small crowd with it. No recording of anybody.
const LONG = 1.5;
/** Numbers at moments (s), with straight lines between them. */
const at = (track, t) => {
  let i = 0;
  while (i < track.length - 1 && track[i + 1][0] <= t) i++;
  const a = track[i], b = track[i + 1];
  return b && t > a[0] ? a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]) : a[1];
};
/** From "i" to "u": where the mouth rings (Hz), how wide (Hz) and how loud each ring is. */
const FORMANTS = [
  { f: [[0, 340], [0.34, 350], [0.56, 390]], w: 90, g: [[0, 1], [0.5, 1]] },
  { f: [[0, 2250], [0.3, 2200], [0.56, 860]], w: 130, g: [[0, 1.9], [0.3, 1.8], [0.56, 1.3]] },
  { f: [[0, 3000], [0.3, 2900], [0.56, 2400]], w: 190, g: [[0, 1.6], [0.3, 1.5], [0.56, 0.45]] },
  { f: [[0, 3700], [0.56, 3400]], w: 260, g: [[0, 0.9], [0.3, 0.8], [0.56, 0.25]] },
];
/** Up on the "i", a long fall on the "u". As a share of the pitch of the voice. */
const PITCH = [[0, 0.84], [0.18, 1.08], [0.5, 1.14], [0.85, 1.02], [1.3, 0.78]];
const LOUD = [[0, 0], [0.05, 0.8], [0.3, 0.9], [0.55, 1], [0.95, 0.85], [1.28, 0]];

/** One voice added to `out`. pitch: Hz, late: seconds after the others, size: of the head, 1 is a grown man. */
function voice(out, rate, rnd, { pitch, late, size, gain }) {
  const S = 0.12, rings = FORMANTS.map(() => [0, 0]), coef = FORMANTS.map(() => [0, 0, 0]), hiss = [0, 0];
  let phase = rnd(), last = 0, shake = 0;
  const wobble = 5 + rnd() * 1.5, turn = rnd() * 7;
  for (let n = Math.round(late * rate); n < out.length; n++) {
    const t = n / rate - late, u = t - S * 0.75;
    const noise = rnd() * 2 - 1;
    let y = 0;
    if (t < S + 0.05) {
      // "s": what is left of noise above about 5 kHz
      const h = noise - hiss[0];
      hiss[0] = noise;
      const hh = h - hiss[1];
      hiss[1] = h;
      y += hh * 0.13 * Math.min(1, t / 0.03) * Math.min(1, Math.max(0, (S + 0.05 - t) / 0.06));
    }
    if (u > 0) {
      const loud = at(LOUD, u);
      if (!(n & 31)) {
        shake += (rnd() - 0.5) * 0.008 - shake * 0.06;
        FORMANTS.forEach((o, i) => {
          const w = (2 * Math.PI * at(o.f, u) * size) / rate, r = Math.exp((-Math.PI * o.w) / rate);
          coef[i] = [2 * r * Math.cos(w), r * r, at(o.g, u) * (1 - r) * 2 * Math.sin(w) ** 0.5];
        });
      }
      phase += (pitch * at(PITCH, u) * (1 + shake + 0.012 * Math.sin(u * wobble * 6.28 + turn))) / rate;
      phase -= Math.floor(phase);
      // The throat opens slowly and shuts at once; shouting, it is open for a short time only.
      const open = phase < 0.5 ? Math.sin(Math.PI * phase) ** 2 : phase < 0.62 ? Math.cos((Math.PI / 2) * ((phase - 0.5) / 0.12)) : 0;
      const src = open - last + noise * 0.012;
      last = open;
      rings.forEach((z, i) => {
        const v = src * coef[i][2] + coef[i][0] * z[0] - coef[i][1] * z[1];
        z[1] = z[0];
        z[0] = v;
        y += (i % 2 ? -v : v) * loud * 14;
      });
    }
    out[n] += y * gain;
  }
}

/** The sound at `rate` samples a second, as loud as it gets without going over `peak`. */
export function siuu(rate, peak = 0.9) {
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const out = new Float32Array(Math.round(LONG * rate));
  voice(out, rate, rnd, { pitch: 262, late: 0, size: 1, gain: 1 });
  for (let i = 0; i < 9; i++) voice(out, rate, rnd, { pitch: 190 + rnd() * 120, late: 0.03 + rnd() * 0.11, size: 0.94 + rnd() * 0.16, gain: 0.2 });
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  // Pushed a little, the way a shout overdrives a microphone.
  for (let i = 0; i < out.length; i++) out[i] = (peak * Math.tanh((1.8 * out[i]) / top)) / Math.tanh(1.8);
  return out;
}
