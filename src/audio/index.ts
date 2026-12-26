import { Engine, type Reach, type V3, type Voice } from './engine';
import { Bank } from './samples';
import { surfaceAt } from './surface';

type Pos = V3 | null;
export type Gait = 'walk' | 'run' | 'jump' | 'land';

const R = {
  shot: { ref: 10, range: 180, late: true, wet: 0.8, cap: ['shot', 24] },
  boom: { ref: 14, range: 200, late: true, wet: 1, cap: ['boom', 8] },
  bang: { ref: 12, range: 120, late: true, wet: 0.8 },
  skill: { ref: 7, range: 70, wet: 0.6, cap: ['skill', 16] },
  mech: { ref: 2.5, range: 24, wet: 0.3, cap: ['mech', 16] },
  beat: { ref: 6, range: 50, wet: 0.5, cap: ['beat', 12] },
  lock: { ref: 14, range: 90, wet: 0.5 },
  incoming: { ref: 20, range: 150, wet: 0.4 },
} satisfies Record<string, Reach>;
/** How far each kind of footstep carries (m), how loud it is, and the pitch range of its takes. */
const GAITS: Record<Gait, { range: number; g: number; rate: [number, number] }> = {
  walk: { range: 28, g: 0.55, rate: [0.9, 1] },
  run: { range: 44, g: 1, rate: [0.98, 1.1] },
  jump: { range: 22, g: 0.6, rate: [1, 1.1] },
  land: { range: 38, g: 1, rate: [0.85, 0.95] },
};

class Sound {
  private e = new Engine();
  private bank = new Bank();
  get volume() { return this.e.volume; }
  get heard() { return this.e.heard; }

  unlock() { if (this.e.unlock()) this.bank.load(this.e.ctx!); }
  setVolume(v: number) { this.e.setVolume(v); }
  listen(p: V3, f: V3) { this.e.listen(p, f); }

  private where(at: Pos, r: Reach, len?: number): Voice | null { return at ? this.e.at(at, r, len) : this.e.own(); }
  private hiss(v: Voice | null, o: Parameters<Engine['hiss']>[1]) { if (v) this.e.hiss(v, o); }
  private tone(v: Voice | null, o: Parameters<Engine['tone']>[1]) { if (v) this.e.tone(v, o); }

  shot(w: string, at: Pos) {
    // body pitch, crack brightness, tail length, loudness
    const [f, hi, tail, g] = ({
      ar: [150, 5200, 0.2, 0.8], smg: [190, 6000, 0.12, 0.6], sniper: [85, 4200, 0.75, 1.3], lmg: [125, 4300, 0.2, 0.85],
      shotgun: [95, 3300, 0.42, 1.2], pdw: [210, 7000, 0.13, 0.62], br: [112, 4400, 0.3, 0.98], dmr: [122, 5400, 0.42, 1],
      pistol: [205, 5600, 0.13, 0.68], turret: [260, 7600, 0.08, 0.35],
    } as Record<string, number[]>)[w] ?? [150, 5000, 0.2, 0.7];
    const d = at ? this.e.at(at, R.shot, tail + 0.1) : this.e.own(0.45), k = at ? 1 : 0.62, j = 0.94 + Math.random() * 0.12;
    this.hiss(d, { f: hi * j, f2: 500, g: g * k, d: 0.06 });
    this.hiss(d, { f: 1500 * j, f2: 120, g: g * k * 0.55, d: tail });
    this.tone(d, { f: f * 2.3 * j, f2: f * 0.5, g: g * k * 0.95, d: 0.09 + tail * 0.12, type: 'triangle' });
  }
  boom(at: Pos, k = 1) {
    const d = this.where(at, R.boom, 1.2);
    this.hiss(d, { f: 2600, f2: 60, g: 1.7 * k, d: 1.1 });
    this.tone(d, { f: 105, f2: 26, g: 1.8 * k, d: 0.7 });
    this.hiss(d, { f: 5000, f2: 900, g: 0.7 * k, d: 0.12 });
  }
  /** A footstep of someone standing at this point: what it sounds like follows what they stand on. */
  step(at: V3, gait: Gait, own = false) {
    const o = GAITS[gait];
    const v = own ? this.e.own(0.08) : this.e.at({ x: at.x, y: at.y + 0.3, z: at.z }, { ref: 3, range: o.range, wet: 0.5, cap: ['step', 12] }, 0.5);
    if (!v) return;
    const g = o.g * (own ? 0.2 : 1), rate = () => o.rate[0] + Math.random() * (o.rate[1] - o.rate[0]);
    const take = this.bank.pick(`step-${surfaceAt(at.x, at.y, at.z)}`);
    if (take) this.e.play(v, take.buffer, take.gain * g * (0.85 + Math.random() * 0.3), rate());
    else this.e.hiss(v, { f: 700 + Math.random() * 350, f2: 160, g: 0.2 * g, d: 0.07, a: 0.004 });
    const thud = gait === 'land' && this.bank.pick('land');
    if (thud) this.e.play(v, thud.buffer, thud.gain * g, rate());
  }
  hit(head: boolean, kill: boolean) {
    const v = this.e.flat();
    this.tone(v, { f: head ? 1900 : 1150, f2: head ? 1500 : 850, g: 0.2, d: 0.05, type: 'square' });
    if (kill) { this.tone(v, { f: 620, f2: 640, g: 0.3, d: 0.1, type: 'triangle', at: 0.05 }); this.tone(v, { f: 930, f2: 940, g: 0.3, d: 0.2, type: 'triangle', at: 0.12 }); }
  }
  hurt() { const v = this.e.flat(); this.hiss(v, { f: 900, f2: 200, g: 0.5, d: 0.12 }); this.tone(v, { f: 130, f2: 60, g: 0.5, d: 0.12 }); }
  click(at: Pos = null, f = 2200, delay = 0) { this.hiss(this.where(at, R.mech, delay + 0.1), { f, q: 5, type: 'bandpass', g: 0.5, d: 0.035, at: delay }); }
  reload(at: Pos, ms: number) {
    const s = ms / 1000;
    this.click(at, 1500, s * 0.15);
    this.click(at, 1100, s * 0.58);
    this.click(at, 2600, s * 0.82);
    this.click(at, 1900, s * 0.88);
  }
  ui(up = true) { this.tone(this.e.flat(), { f: up ? 440 : 330, f2: up ? 520 : 280, g: 0.1, d: 0.06, type: 'triangle' }); }
  ready() { const v = this.e.flat(); this.tone(v, { f: 700, g: 0.09, d: 0.08 }); this.tone(v, { f: 1050, g: 0.09, d: 0.12, at: 0.07 }); }
  deny() { this.tone(this.e.flat(), { f: 170, f2: 150, g: 0.14, d: 0.1, type: 'square' }); }

  skill(id: string, at: Pos) {
    const d = this.where(at, R.skill, 1);
    if (!d) return;
    switch (id) {
      case 'adrenaline': this.hiss(d, { f: 300, f2: 3800, g: 0.4, d: 0.35, a: 0.1 }); this.tone(d, { f: 90, f2: 200, g: 0.6, d: 0.3 }); break;
      case 'scan': for (const i of [0, 1, 2]) this.tone(d, { f: 1500, f2: 1300, g: 0.35, d: 0.28, at: i * 0.2 }); break;
      case 'heal': [520, 660, 880].forEach((f, i) => this.tone(d, { f, g: 0.32, d: 0.4, a: 0.03, at: i * 0.08 })); break;
      case 'shield': this.tone(d, { f: 110, f2: 460, g: 0.55, d: 0.45, type: 'sawtooth', a: 0.05 }); break;
      case 'slam': this.boom(at, 0.8); break;
      case 'cloak': this.hiss(d, { f: 6000, f2: 400, g: 0.35, d: 0.6, a: 0.05, type: 'bandpass', q: 3 }); break;
      case 'dash': this.hiss(d, { f: 700, f2: 4200, g: 0.7, d: 0.2, a: 0.03, type: 'bandpass' }); break;
      case 'jet': this.hiss(d, { f: 2400, f2: 260, g: 1, d: 1, a: 0.03 }); break;
      case 'emp': this.tone(d, { f: 1900, f2: 45, g: 0.8, d: 0.6, type: 'sawtooth' }); this.hiss(d, { f: 7000, f2: 300, g: 0.5, d: 0.4 }); break;
      case 'rocket': case 'frag': this.hiss(d, { f: 1700, f2: 260, g: 1.1, d: 0.5 }); this.tone(d, { f: 170, f2: 60, g: 0.9, d: 0.2 }); break;
      case 'turret': case 'mine': this.click(at, 900); this.click(at, 1700, 0.12); this.tone(d, { f: 800, f2: 1300, g: 0.2, d: 0.15, at: 0.25 }); break;
      case 'strike': this.tone(d, { f: 900, g: 0.25, d: 0.1, type: 'square' }); this.tone(d, { f: 900, g: 0.25, d: 0.1, type: 'square', at: 0.16 }); break;
      case 'shell': this.hiss(d, { f: 1500, f2: 240, g: 0.8, d: 0.25 }); this.tone(d, { f: 150, f2: 55, g: 0.7, d: 0.14 }); break;
      case 'storm': case 'pierce': this.tone(d, { f: 110, f2: 440, g: 0.5, d: 0.5, type: 'sawtooth', a: 0.03 }); this.tone(d, { f: 880, f2: 1760, g: 0.22, d: 0.45, a: 0.05, at: 0.12 }); break;
      case 'blink': this.hiss(d, { f: 300, f2: 6000, g: 0.6, d: 0.16, a: 0.02, type: 'bandpass', q: 2 }); this.tone(d, { f: 1400, f2: 180, g: 0.4, d: 0.22, at: 0.08 }); break;
      case 'dark': this.tone(d, { f: 180, f2: 38, g: 0.9, d: 1.3, type: 'sawtooth', a: 0.1 }); this.hiss(d, { f: 900, f2: 120, g: 0.6, d: 1.2, a: 0.2 }); break;
      case 'grapple': this.click(at, 2400); this.hiss(d, { f: 1800, f2: 5200, g: 0.45, d: 0.32, a: 0.02, type: 'bandpass', q: 2 }); break;
      case 'revive': [262, 330, 392, 523, 659].forEach((f, i) => this.tone(d, { f, g: 0.34, d: 0.9, a: 0.05, at: i * 0.09, type: 'triangle' })); break;
      case 'bastion': this.boom(at, 0.35); this.tone(d, { f: 95, f2: 70, g: 0.8, d: 0.4, type: 'square' }); break;
      case 'bulwark': this.tone(d, { f: 140, f2: 280, g: 0.7, d: 0.6, type: 'triangle', a: 0.04 }); this.click(at, 700, 0.2); break;
      case 'bug': for (const i of [0, 1, 2, 3]) this.tone(d, { f: 1800 + i * 240, f2: 1500, g: 0.2, d: 0.05, type: 'square', at: i * 0.07 }); break;
      case 'lockdown': this.tone(d, { f: 300, f2: 900, g: 0.4, d: 0.9, type: 'sawtooth', a: 0.2 }); break;
      case 'firewall': case 'molotov': this.hiss(d, { f: 500, f2: 2600, g: 0.8, d: 0.7, a: 0.08 }); break;
      case 'barrage': this.tone(d, { f: 420, f2: 300, g: 0.35, d: 0.3, type: 'square' }); break;
      case 'gust': this.hiss(d, { f: 400, f2: 3200, g: 1, d: 0.55, a: 0.08, type: 'bandpass', q: 0.9 }); break;
      case 'feather': [0, 1, 2, 3, 4].forEach((i) => this.hiss(d, { f: 5200, f2: 2600, g: 0.4, d: 0.16, a: 0.01, at: i * 0.13, type: 'bandpass', q: 4 })); break;
      case 'cloud': case 'fogline': case 'smoke': this.hiss(d, { f: 2200, f2: 700, g: 0.45, d: 0.9, a: 0.12 }); break;
      case 'icewall': this.hiss(d, { f: 7000, f2: 2400, g: 0.6, d: 0.5, type: 'highpass' }); [1900, 2500, 3100].forEach((f, i) => this.tone(d, { f, g: 0.16, d: 0.25, at: i * 0.05 })); break;
      case 'blizzard': this.hiss(d, { f: 700, f2: 1900, g: 0.9, d: 1.8, a: 0.4, type: 'bandpass', q: 1.4 }); break;
      case 'drum': this.tone(d, { f: 130, f2: 62, g: 0.9, d: 0.5 }); this.hiss(d, { f: 700, f2: 160, g: 0.3, d: 0.08 }); break;
      case 'aegis': [330, 495].forEach((f, i) => this.tone(d, { f, g: 0.4, d: 0.7, a: 0.03, at: i * 0.1 })); break;
      case 'daze': this.tone(d, { f: 240, f2: 90, g: 0.7, d: 0.6, type: 'triangle' }); this.tone(d, { f: 247, f2: 85, g: 0.7, d: 0.6, type: 'triangle' }); break;
      case 'warcry': this.tone(d, { f: 196, f2: 200, g: 0.6, d: 0.45, type: 'sawtooth', a: 0.04 }); this.tone(d, { f: 294, f2: 300, g: 0.6, d: 0.7, type: 'sawtooth', a: 0.04, at: 0.35 }); for (const i of [0, 1, 2]) this.tone(d, { f: 120, f2: 55, g: 0.9, d: 0.3, at: i * 0.18 }); break;
      case 'mire': this.hiss(d, { f: 600, f2: 130, g: 0.7, d: 0.4 }); break;
      default: this.hiss(d, { f: 900, f2: 300, g: 0.35, d: 0.18, type: 'bandpass' });
    }
  }
  /** The bolt of the sniper rifle: up, back, forward, down. */
  bolt(at: Pos, ms: number) {
    const s = ms / 1000;
    [[0.18, 1500], [0.34, 1050], [0.6, 1900], [0.76, 2500]].forEach(([k, f]) => this.click(at, f, s * k));
  }
  /** One beat of something standing on the field. */
  beat(kind: string, at: Pos) {
    if (kind === 'drum') { const d = this.where(at, R.beat); this.tone(d, { f: 118, f2: 58, g: 0.7, d: 0.35 }); this.hiss(d, { f: 600, f2: 160, g: 0.2, d: 0.06 }); }
    if (kind === 'lock') this.tone(this.where(at, R.lock, 0.1), { f: 1250, g: 0.3, d: 0.07, type: 'square' });
    if (kind === 'bug') this.click(at, 3200 + Math.random() * 900);
  }
  /** Flash and ringing ears. */
  bang(at: Pos) { const d = this.where(at, R.bang, 0.2); this.hiss(d, { f: 9000, f2: 1200, g: 1.4, d: 0.18 }); this.tone(d, { f: 220, f2: 60, g: 0.9, d: 0.16 }); }
  ringing(s: number) { this.tone(this.e.flat(), { f: 3100, f2: 2950, g: 0.09, d: s, a: 0.02 }); }
  full() { const v = this.e.flat(); [523, 784, 1047].forEach((f, i) => this.tone(v, { f, g: 0.14, d: 0.3, type: 'triangle', at: i * 0.09 })); }
  incoming(at: Pos) { this.tone(this.where(at, R.incoming, 1.4), { f: 1700, f2: 380, g: 0.4, d: 1.2, a: 0.2 }); }
  fanfare(win: boolean) {
    const v = this.e.flat();
    (win ? [392, 494, 587, 784] : [392, 349, 311, 262]).forEach((f, i) => { this.tone(v, { f, g: 0.24, d: 0.5, a: 0.02, type: 'triangle', at: i * 0.16 }); this.tone(v, { f: f / 2, g: 0.18, d: 0.5, a: 0.02, type: 'sawtooth', at: i * 0.16 }); });
  }
}
export const sound = new Sound();
