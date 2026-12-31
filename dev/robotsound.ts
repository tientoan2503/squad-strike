// The sounds of the robot, for /?try=robot. Recordings from freesound.org in robot_sfx, all CC0 (authors in dev/README.md).
// The engine of the game places them and gives them their echo.
import { Engine, type Reach, type V3, type Voice } from '../src/audio/engine';

const FILES: Record<string, string> = { ...import.meta.glob('./robot_sfx/*.ogg', { query: '?url', import: 'default', eager: true }) as Record<string, string>,
  // Two footfalls of the game, for its own feet
  'footL.ogg': '/sfx/land-concrete-0.webm', 'footR.ogg': '/sfx/land-stone-0.webm' };

/**
 * A piece of a recording. from, len: seconds; loud: what its loudest twentieth of a second is brought to (0.1 is a footstep of the game);
 * fade: how much of its end fades out. More than one `from`: any of them, never the same twice in a row.
 */
interface Cut { file: string; from: number | number[]; len: number; loud: number; fade?: number }
const CUTS = {
  tail: { file: 'burst', from: 3.35, len: 0.7, loud: 0.12, fade: 0.8 },
  overheat: { file: 'overheat', from: 0, len: 2.3, loud: 0.16 },
  rocket: { file: 'rocket', from: 0, len: 1.4, loud: 0.34 },
  rumble: { file: 'blast', from: 3, len: 3.4, loud: 0.2, fade: 0.85 },
  debris: { file: 'debris', from: 0, len: 2.6, loud: 0.16, fade: 0.6 },
  footL: { file: 'footL', from: 0, len: 0.34, loud: 0.07, fade: 0.6 },
  footR: { file: 'footR', from: 0, len: 0.34, loud: 0.06, fade: 0.6 },
  stomp: { file: 'step', from: 0, len: 1.5, loud: 0.3 },
  press: { file: 'hydraulic', from: 3.62, len: 0.36, loud: 0.12, fade: 0.4 },
  ease: { file: 'hydraulic', from: 7.42, len: 0.6, loud: 0.1, fade: 0.6 },
  puff: { file: 'steam', from: 0, len: 0.7, loud: 0.14, fade: 0.8 },
  vent: { file: 'steam', from: 9.5, len: 2.6, loud: 0.3, fade: 0.75 },
  shield: { file: 'shield', from: 0, len: 1.4, loud: 0.17 },
  shatter: { file: 'shatter', from: 0, len: 3.4, loud: 0.24 },
  clang: { file: 'clang', from: 0, len: 1.6, loud: 0.2, fade: 0.8 },
  hit: { file: 'clang', from: 0, len: 0.28, loud: 0.12, fade: 0.9 },
  zap: { file: 'sparks', from: [0.4, 1.7, 2.9, 4.6, 5.9, 7.2, 8.4, 9.8, 10.6], len: 0.42, loud: 0.15, fade: 0.5 },
  glass: { file: 'glass', from: 0, len: 0.62, loud: 0.3 },
  lock: { file: 'lock', from: 0, len: 0.75, loud: 0.09, fade: 0.1 },
  warn: { file: 'lock', from: 3.55, len: 0.14, loud: 0.15, fade: 0.25 },
  start: { file: 'motor', from: 0.4, len: 2.4, loud: 0.13, fade: 0.4 },
  down: { file: 'down', from: 0.2, len: 5.4, loud: 0.26 },
} satisfies Record<string, Cut>;
export type Cue = keyof typeof CUTS;

/** What goes on for as long as something lasts. The end of each is blended into its start, so no seam is heard. */
const LOOPS = {
  whine: { file: 'down', from: 0.35, len: 0.95, loud: 0.1 },
  motor: { file: 'motor', from: 4, len: 6, loud: 0.09 },
  fire: { file: 'fire', from: 0.05, len: 2.2, loud: 0.3 },
  hum: { file: 'hum', from: 0, len: 9.8, loud: 0.07 },
  flames: { file: 'flames', from: 0, len: 16, loud: 0.13 },
  alarm: { file: 'alarm', from: 0, len: 2.9, loud: 0.06 },
  servo: { file: 'servo2', from: 0.85, len: 0.65, loud: 0.035 },
  chain: { file: 'chain', from: 6.15, len: 1.1, loud: 0.15 },
} satisfies Record<string, Cut>;
export type Loop = keyof typeof LOOPS;

/** Told to the pilot by the cabin itself, so its hull does not dampen them. */
const CABIN = new Set<Cue>(['overheat', 'lock', 'warn', 'glass']);
/** What reaches the ear, from the pilot's seat and from outside. hull: loudness of the machine and the world, cut: the highest pitch let through (Hz), cabin: loudness of the cabin's own signals. */
const SEAT = { hull: 0.42, cut: 1900, cabin: 0.5 }, OPEN = { hull: 0.75, cut: 18000, cabin: 0.6 };

const NEAR: Reach = { ref: 7, range: 90, wet: 0.6 }, FAR: Reach = { ref: 14, range: 200, late: true, wet: 1, cap: ['boom', 10] }, AFTER: Reach = { ...FAR, cap: ['after', 6] };

/** The gain that brings the loudest twentieth of a second of a piece to `loud`, without going over the top. */
function level(b: AudioBuffer, from: number, len: number, loud: number) {
  const x = b.getChannelData(0), w = Math.round(b.sampleRate * 0.05), a = Math.round(from * b.sampleRate), z = Math.min(x.length, a + Math.round(len * b.sampleRate));
  let sum = 0, best = 0, peak = 0;
  for (let i = a; i < z; i++) {
    sum += x[i] ** 2;
    if (i - a >= w) sum -= x[i - w] ** 2;
    best = Math.max(best, sum);
    peak = Math.max(peak, Math.abs(x[i]));
  }
  return best ? Math.min(loud / Math.sqrt(best / w), 1.1 / peak) : 0;
}

export class RobotSound {
  readonly e = new Engine();
  /** The last things heard, for checks. */
  readonly log: string[] = [];
  private hull!: { g: GainNode; f: BiquadFilterNode };
  private cabin!: GainNode;
  private inside = true;
  private files = new Map<string, AudioBuffer>();
  private levels = new Map<string, number>();
  private loops = new Map<Loop, { s: AudioBufferSourceNode; g: GainNode }>();
  private last = new Map<string, number>();
  private due = new Map<string, number>();

  /** Browsers let sound start with the first click or key. */
  async unlock() {
    if (!this.e.unlock()) return;
    const c = this.e.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    f.connect(g).connect(this.e.own(0.25)!.to);
    this.hull = { g, f };
    this.cabin = c.createGain();
    this.cabin.connect(this.e.own(0.1)!.to);
    this.seat(this.inside);
    await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      const b = await fetch(url).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).catch(() => null);
      if (b) this.files.set(path.replace(/^.*\/|\.ogg$/g, ''), b);
    }));
    for (const k of Object.keys(LOOPS) as Loop[]) this.begin(k);
  }
  /** Quiet while the page is not looked at: no picture, no new sound, and the loops would go on. */
  rest(on: boolean) { const { ctx } = this.e; if (ctx) void (on ? ctx.suspend() : ctx.resume()); }

  /** Whether the ear is inside the robot. */
  seat(inside: boolean) {
    this.inside = inside;
    if (!this.hull) return;
    const t = this.e.ctx!.currentTime, k = inside ? SEAT : OPEN;
    this.hull.g.gain.setTargetAtTime(k.hull, t, 0.05);
    this.hull.f.frequency.setTargetAtTime(k.cut, t, 0.05);
    this.cabin.gain.setTargetAtTime(k.cabin, t, 0.05);
  }
  /** Where a sound of the robot itself goes. */
  private own(cabin = false): Voice | null { const { ctx } = this.e; return ctx && this.hull ? { to: cabin ? this.cabin : this.hull.f, t: ctx.currentTime, d: 0 } : null; }
  /** Somewhere in the world, through the hull for whoever sits in it. */
  private out(at: V3, r: Reach, len: number): Voice | null {
    const v = this.e.at(at, r, len);
    if (!v || !this.inside) return v;
    const s = this.e.sub(v, 2600);
    s.gain.value = 0.55;
    return s;
  }

  private begin(k: Loop) {
    const c = this.e.ctx!, { file, from, len, loud } = LOOPS[k], b = this.files.get(file);
    if (!b) return;
    const n = Math.round(len * b.sampleRate), a = Math.round(from * b.sampleRate), mix = Math.round(Math.min(0.15, len / 5) * b.sampleRate), out = c.createBuffer(1, n - mix, b.sampleRate), x = b.getChannelData(0), y = out.getChannelData(0);
    for (let i = 0; i < y.length; i++) { const q = i / mix; y[i] = q < 1 ? x[a + i] * Math.sqrt(q) + (x[a + n - mix + i] ?? 0) * Math.sqrt(1 - q) : x[a + i]; }
    const s = c.createBufferSource(), g = c.createGain(), v = this.own(k === 'alarm')!, set = level(out, 0, out.duration, loud), even = c.createGain();
    s.buffer = out;
    s.loop = true;
    g.gain.value = 0;
    even.gain.value = set;
    s.connect(even).connect(g).connect(v.to);
    s.start();
    this.loops.set(k, { s, g });
  }
  /** Sets how loud (1 is its own level) and how fast something that goes on is. slow: seconds it takes to get there. */
  keep(k: Loop, gain: number, rate = 1, slow = 0.05) {
    const l = this.loops.get(k), t = this.e.ctx?.currentTime ?? 0;
    l?.g.gain.setTargetAtTime(gain, t, slow);
    l?.s.playbackRate.setTargetAtTime(rate, t, 0.03);
  }

  /** at: where it happens; without it, in the robot itself. every: not again within so many seconds. */
  play(k: Cue, o: { at?: V3; gain?: number; rate?: number; far?: boolean; delay?: number; every?: number } = {}) {
    const c = this.e.ctx, cut: Cut = CUTS[k], b = this.files.get(cut.file);
    if (!c || !b) return;
    if (o.every) { if (c.currentTime < (this.due.get(k) ?? 0)) return; this.due.set(k, c.currentTime + o.every); }
    const v = o.at ? this.out(o.at, o.far ? AFTER : NEAR, 1) : this.own(CABIN.has(k));
    if (!v) return;
    let from = cut.from as number;
    if (Array.isArray(cut.from)) {
      let i = Math.floor(Math.random() * cut.from.length);
      if (i === this.last.get(k)) i = (i + 1) % cut.from.length;
      this.last.set(k, i);
      from = cut.from[i];
    }
    const id = `${k}${from}`, set = this.levels.get(id) ?? level(b, from, cut.len, cut.loud);
    this.levels.set(id, set);
    const s = c.createBufferSource(), g = c.createGain(), rate = (o.rate ?? 1) * (0.97 + Math.random() * 0.06), t = v.t + (o.delay ?? 0), len = cut.len / rate, loud = set * (o.gain ?? 1), fade = len * (cut.fade ?? 0.2);
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + 0.004);
    g.gain.setValueAtTime(loud, t + len - fade);
    g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(g).connect(v.to);
    s.start(t, from, cut.len + 0.05);
    this.log.push(k);
    if (this.log.length > 60) this.log.shift();
  }

  /** One foot comes down: a deep, short thud and no more, for this is heard two times a second. k: how hard. */
  foot(left: boolean, k: number) {
    this.play(left ? 'footL' : 'footR', { rate: 0.55, gain: k });
    const v = this.own();
    if (v) this.e.tone(v, { f: left ? 62 : 56, f2: 34, g: 0.2 * k, d: 0.13, a: 0.012 });
  }
  /** One round of the minigun: the recording rattles on faster than the tracers fly, and this gives each of them its knock. */
  round() { const v = this.own(); if (v) { this.e.tone(v, { f: 150, f2: 52, g: 0.34, d: 0.07, type: 'triangle' }); this.e.hiss(v, { f: 3400, f2: 500, g: 0.16, d: 0.045 }); } }
  /** A blast of this size: 1 a grenade, 7 the whole robot. */
  boom(at: V3, size: number) {
    const v = this.out(at, FAR, 1), k = Math.min(1.5, 0.6 + size / 10);
    if (!v) return;
    this.log.push('boom');
    this.e.hiss(v, { f: 2600, f2: 60, g: 1.2 * k, d: 0.7 + 0.1 * size });
    this.e.tone(v, { f: 100, f2: 25, g: 1.5 * k, d: 0.5 + 0.06 * size });
    this.e.hiss(v, { f: 5000, f2: 900, g: 0.6 * k, d: 0.12 });
    this.play('rumble', { at, far: true, gain: k, rate: 1.15 - 0.05 * size });
    if (size >= 5) this.play('debris', { at, far: true, delay: 0.15, rate: 0.85 });
  }
  /** The pressure let out in one blow: a crack, a deep thump that is felt more than heard, plates that ring, and only then the steam. */
  burst() {
    const v = this.own();
    if (!v) return;
    // The hull takes the top off whatever is heard from the seat, so there the blow itself is stronger
    const k = this.inside ? 1 : 0.7;
    this.e.hiss(v, { f: 6500, f2: 700, g: 0.7 * k, d: 0.09 });
    this.e.hiss(v, { f: 1900, f2: 70, g: 0.95 * k, d: 0.75 });
    this.e.tone(v, { f: 120, f2: 27, g: 1.05 * k, d: 0.65 });
    this.e.tone(v, { f: 240, f2: 48, g: 0.45 * k, d: 0.16, type: 'triangle' });
    this.play('stomp', { gain: 1.3, rate: 0.75 });
    this.play('rumble', { gain: 1.4 * k, rate: 1.2 });
    this.play('clang', { gain: 0.7, rate: 0.55, delay: 0.03 });
    this.play('vent', { gain: 0.8, rate: 0.8, delay: 0.1 });
  }
  /** A shot of those on foot. */
  shot(at: V3) { const v = this.out(at, { ref: 10, range: 120, late: true, wet: 0.7, cap: ['shot', 10] }, 0.2); if (v) { this.e.hiss(v, { f: 5000, f2: 400, g: 0.4, d: 0.09 }); this.e.tone(v, { f: 300, f2: 70, g: 0.35, d: 0.08, type: 'triangle' }); } }
  /** Air: the wrench swung, a rocket coming down, the shield going out. */
  rush(f: number, f2: number, d: number, g = 0.3, at?: V3) { const v = at ? this.out(at, NEAR, d) : this.own(); if (v) this.e.hiss(v, { f, f2, g, d, a: d * 0.3, type: 'bandpass', q: 1.5 }); }
}
