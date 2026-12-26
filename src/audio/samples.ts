import { file } from '../files';

/** The recorded sounds in public/sfx, made by art/sounds.sh: how many takes of each, and the gain that evens it out with the rest. */
const SETS: Record<string, [number, number]> = {
  'step-concrete': [5, 1], 'step-wood': [5, 0.6], 'step-grass': [5, 1], 'step-gravel': [5, 0.55], 'step-metal': [5, 0.8], land: [5, 0.35],
};

interface Set { takes: AudioBuffer[]; gain: number; last: number }

export class Bank {
  private sets = new Map<string, Set>();

  /** Starts fetching every set. A sound whose takes have not arrived, or that the browser cannot decode, is synthesised instead. */
  load(ctx: BaseAudioContext) {
    for (const [name, [n, gain]] of Object.entries(SETS)) {
      const set: Set = { takes: [], gain, last: -1 };
      this.sets.set(name, set);
      for (let i = 0; i < n; i++) {
        file(`sfx/${name}-${i}.webm`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => set.takes.push(b), () => {});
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
    return { buffer: s.takes[i], gain: s.gain };
  }
}
