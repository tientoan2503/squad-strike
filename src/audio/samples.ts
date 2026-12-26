import { file } from '../core/files';

/** The recorded sounds in public/sfx, made by art/sounds.sh: how many takes of each, and its gain. */
const SETS: Record<string, [number, number]> = {};
/**
 * Footsteps on each ground: walking takes, running takes where the ground has its own, and one landing. Every take is
 * evened out when it loads (see evenOut), then metal is made a little louder and grass and soft things quieter, as they
 * are, so where someone stands carries over distance.
 */
const GROUND: [string, number, number, number][] = [
  ['concrete', 8, 8, 1], ['tile', 8, 8, 1], ['wood', 8, 8, 1], ['stone', 8, 8, 1], ['metal', 4, 8, 1.25],
  ['gravel', 8, 0, 0.9], ['grass', 8, 0, 0.6], ['soft', 8, 0, 0.7], ['water', 7, 0, 1], ['grate', 8, 0, 1.25], ['crate', 8, 0, 1],
];
for (const [s, walk, run, g] of GROUND) {
  SETS[`step-${s}`] = [walk, g];
  if (run) SETS[`run-${s}`] = [run, g];
  SETS[`land-${s}`] = [1, g];
}
const EVEN = /^(step|run|land)-/;
/** Loudness all footstep takes are brought to: the loudest 50 ms of each, as RMS, unless that would push the peak past PEAK. */
const REF = 0.1, PEAK = 0.7;
// Each gun as heard near the shooter and from mid distance, evened out to the same body loudness.
for (const [w, near, ng, far, fg] of [
  ['ar', 4, 1, 2, 1.3], ['smg', 3, 1.32, 3, 1.33], ['pdw', 4, 1.33, 3, 0.8], ['lmg', 4, 1.2, 3, 0.98], ['br', 2, 1.06, 2, 0.9],
  ['dmr', 2, 1.02, 2, 0.76], ['sniper', 2, 0.94, 2, 0.81], ['shotgun', 2, 0.92, 2, 0.78], ['pistol', 2, 0.85, 2, 0.66], ['turret', 2, 0.76, 2, 1.17],
] as const) {
  SETS[`gun-${w}-near`] = [near, ng];
  SETS[`gun-${w}-far`] = [far, fg];
}

interface Set { takes: AudioBuffer[]; even: number[]; gain: number; last: number }

/** The gain that evens a take out: a splash or a click is mostly peak, and is not raised until that peak would clip. */
function evenOut(b: AudioBuffer) {
  const x = b.getChannelData(0), w = Math.round(b.sampleRate * 0.05);
  let sum = 0, best = 0, peak = 0;
  for (let i = 0; i < x.length; i++) {
    sum += x[i] * x[i];
    if (i >= w) sum -= x[i - w] * x[i - w];
    if (sum > best) best = sum;
    peak = Math.max(peak, Math.abs(x[i]));
  }
  return best ? Math.min(REF / Math.sqrt(best / w), PEAK / peak) : 1;
}

export class Bank {
  private sets = new Map<string, Set>();

  /** Starts fetching every set. A sound whose takes have not arrived, or that the browser cannot decode, is synthesised instead. */
  load(ctx: BaseAudioContext) {
    for (const [name, [n, gain]] of Object.entries(SETS)) {
      const set: Set = { takes: [], even: [], gain, last: -1 };
      this.sets.set(name, set);
      for (let i = 0; i < n; i++) {
        file(`sfx/${name}-${i}.webm`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => {
          set.takes.push(b);
          set.even.push(EVEN.test(name) ? evenOut(b) : 1);
        }, () => {});
      }
    }
  }

  /** A random take, never the same one twice in a row: a repeated sample is what makes footsteps sound mechanical. */
  pick(name: string) {
    const s = this.sets.get(name);
    if (!s?.takes.length) return null;
    let i = Math.floor(Math.random() * s.takes.length);
    if (i === s.last && s.takes.length > 1) i = (i + 1) % s.takes.length;
    s.last = i;
    return { buffer: s.takes[i], gain: s.gain * s.even[i] };
  }
}
