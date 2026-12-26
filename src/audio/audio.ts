import { load, save } from '../core/store';
/** Every sound is synthesised, so there are no audio files to load. */
type Pos = { x: number; y: number; z: number } | null;

class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  volume = Number(load('ss.vol') || 0.7);

  /** Browsers only start audio after a click or key press. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v: number) {
    this.volume = v;
    save('ss.vol', String(v));
    if (this.ctx) this.out.gain.value = v;
  }
  listen(p: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upY.value = 1; l.upX.value = 0; l.upZ.value = 0;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  private dest(at: Pos, ref = 6): AudioNode {
    if (!at) return this.out;
    const p = this.ctx!.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.3;
    p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z;
    p.connect(this.out);
    return p;
  }
  private hiss(to: AudioNode, o: { f: number; f2?: number; q?: number; type?: BiquadFilterType; g: number; d: number; a?: number; at?: number }) {
    const c = this.ctx!, t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    fl.type = o.type ?? 'lowpass';
    fl.Q.value = o.q ?? 0.7;
    fl.frequency.setValueAtTime(o.f, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2 ?? o.f), t + o.d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + (o.a ?? 0.001));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a ?? 0.001) + o.d);
    s.connect(fl).connect(g).connect(to);
    s.start(t, Math.random() * 1.5);
    s.stop(t + o.d + (o.a ?? 0) + 0.05);
  }
  private tone(to: AudioNode, o: { f: number; f2?: number; type?: OscillatorType; g: number; d: number; a?: number; at?: number }) {
    const c = this.ctx!, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain();
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2 ?? o.f), t + o.d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + (o.a ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a ?? 0.002) + o.d);
    s.connect(g).connect(to);
    s.start(t);
    s.stop(t + o.d + (o.a ?? 0) + 0.05);
  }

  shot(w: string, at: Pos) {
    if (!this.ctx) return;
    if (w === 'blade') { const d = this.dest(at, 6); this.hiss(d, { f: 5600, f2: 1800, g: at ? 0.7 : 0.45, d: 0.16, a: 0.008, type: 'bandpass', q: 3 }); this.tone(d, { f: 2600, f2: 3300, g: 0.12, d: 0.2, a: 0.004 }); return; }
    if (w === 'beam') { this.skill('arc', at); return; }
    // body pitch, crack brightness, tail length, loudness
    const [f, hi, tail, g] = ({
      ar: [150, 5200, 0.2, 0.8], smg: [190, 6000, 0.12, 0.6], sniper: [85, 4200, 0.75, 1.3], lmg: [125, 4300, 0.2, 0.85],
      shotgun: [95, 3300, 0.42, 1.2], pdw: [210, 7000, 0.13, 0.62], br: [112, 4400, 0.3, 0.98], dmr: [122, 5400, 0.42, 1],
      carbine: [170, 2300, 0.09, 0.42], drumgun: [140, 4600, 0.16, 0.74], revolver: [98, 4300, 0.45, 1.05], mpistol: [225, 6400, 0.09, 0.56],
      pistol: [205, 5600, 0.13, 0.68], turret: [260, 7600, 0.08, 0.35],
    } as Record<string, number[]>)[w] ?? [150, 5000, 0.2, 0.7];
    const d = this.dest(at, 9), k = at ? 1 : 0.62, j = 0.94 + Math.random() * 0.12;
    this.hiss(d, { f: hi * j, f2: 500, g: g * k, d: 0.06 });
    this.hiss(d, { f: 1500 * j, f2: 120, g: g * k * 0.55, d: tail });
    this.tone(d, { f: f * 2.3 * j, f2: f * 0.5, g: g * k * 0.95, d: 0.09 + tail * 0.12, type: 'triangle' });
  }
  boom(at: Pos, k = 1) {
    if (!this.ctx) return;
    const d = this.dest(at, 14);
    this.hiss(d, { f: 2600, f2: 60, g: 1.7 * k, d: 1.1 });
    this.tone(d, { f: 105, f2: 26, g: 1.8 * k, d: 0.7 });
    this.hiss(d, { f: 5000, f2: 900, g: 0.7 * k, d: 0.12 });
  }
  step(at: Pos, k = 1) {
    if (!this.ctx) return;
    this.hiss(this.dest(at, 3), { f: 700 + Math.random() * 350, f2: 160, g: 0.2 * k, d: 0.07, a: 0.004 });
  }
  hit(head: boolean, kill: boolean) {
    if (!this.ctx) return;
    this.tone(this.out, { f: head ? 1900 : 1150, f2: head ? 1500 : 850, g: 0.2, d: 0.05, type: 'square' });
    if (kill) { this.tone(this.out, { f: 620, f2: 640, g: 0.3, d: 0.1, type: 'triangle', at: 0.05 }); this.tone(this.out, { f: 930, f2: 940, g: 0.3, d: 0.2, type: 'triangle', at: 0.12 }); }
  }
  hurt() { if (this.ctx) { this.hiss(this.out, { f: 900, f2: 200, g: 0.5, d: 0.12 }); this.tone(this.out, { f: 130, f2: 60, g: 0.5, d: 0.12 }); } }
  click(at: Pos = null, f = 2200, delay = 0) { if (this.ctx) this.hiss(this.dest(at, 3), { f, q: 5, type: 'bandpass', g: 0.5, d: 0.035, at: delay }); }
  reload(at: Pos, ms: number) {
    const s = ms / 1000;
    this.click(at, 1500, s * 0.15);
    this.click(at, 1100, s * 0.58);
    this.click(at, 2600, s * 0.82);
    this.click(at, 1900, s * 0.88);
  }
  ui(up = true) { if (this.ctx) this.tone(this.out, { f: up ? 440 : 330, f2: up ? 520 : 280, g: 0.1, d: 0.06, type: 'triangle' }); }
  ready() { if (this.ctx) { this.tone(this.out, { f: 700, g: 0.09, d: 0.08 }); this.tone(this.out, { f: 1050, g: 0.09, d: 0.12, at: 0.07 }); } }
  deny() { if (this.ctx) this.tone(this.out, { f: 170, f2: 150, g: 0.14, d: 0.1, type: 'square' }); }

  skill(id: string, at: Pos) {
    if (!this.ctx) return;
    const d = this.dest(at, 8);
    switch (id) {
      case 'adrenaline': this.hiss(d, { f: 300, f2: 3800, g: 0.4, d: 0.35, a: 0.1 }); this.tone(d, { f: 90, f2: 200, g: 0.6, d: 0.3 }); break;
      case 'owl': [0, 0.26].forEach((at, i) => this.tone(d, { f: i ? 470 : 560, f2: i ? 390 : 480, g: 0.5, d: i ? 0.42 : 0.18, a: 0.04, at })); this.hiss(d, { f: 900, f2: 2400, g: 0.3, d: 0.3, a: 0.08, type: 'bandpass' }); break;
      case 'snare': this.click(at, 1200); this.tone(d, { f: 520, f2: 140, g: 0.6, d: 0.2, type: 'square' }); this.click(at, 2600, 0.09); break;
      case 'arc': this.hiss(d, { f: 6200, f2: 1500, g: 0.35, d: 0.09, type: 'bandpass', q: 2 }); break;
      case 'heal': [520, 660, 880].forEach((f, i) => this.tone(d, { f, g: 0.32, d: 0.4, a: 0.03, at: i * 0.08 })); break;
      case 'shield': this.tone(d, { f: 110, f2: 460, g: 0.55, d: 0.45, type: 'sawtooth', a: 0.05 }); break;
      case 'slam': this.boom(at, 0.8); break;
      case 'gloom': this.tone(d, { f: 150, f2: 46, g: 0.9, d: 1, type: 'sawtooth', a: 0.08 }); this.hiss(d, { f: 500, f2: 1900, g: 0.6, d: 0.9, a: 0.25, type: 'bandpass', q: 1.6 }); break;
      case 'phase': this.hiss(d, { f: 6000, f2: 300, g: 0.45, d: 0.8, a: 0.05, type: 'bandpass', q: 3 }); this.tone(d, { f: 420, f2: 90, g: 0.5, d: 0.7, a: 0.04 }); break;
      case 'appear': this.hiss(d, { f: 300, f2: 5200, g: 0.6, d: 0.45, a: 0.2, type: 'bandpass', q: 3 }); this.tone(d, { f: 90, f2: 380, g: 0.5, d: 0.4, a: 0.1 }); break;
      case 'dash': this.hiss(d, { f: 700, f2: 4200, g: 0.7, d: 0.2, a: 0.03, type: 'bandpass' }); break;
      case 'jet': this.hiss(d, { f: 2400, f2: 260, g: 1, d: 1, a: 0.03 }); break;
      case 'disc': case 'emp': this.tone(d, { f: 1900, f2: 45, g: 0.8, d: 0.6, type: 'sawtooth' }); this.hiss(d, { f: 7000, f2: 300, g: 0.5, d: 0.4 }); break;
      case 'bolt': this.hiss(d, { f: 7200, f2: 1300, g: 0.8, d: 0.22, type: 'bandpass', q: 1.5 }); this.tone(d, { f: 1500, f2: 130, g: 0.6, d: 0.2, type: 'sawtooth' }); break;
      case 'keg': this.tone(d, { f: 120, f2: 62, g: 0.9, d: 0.2 }); this.click(at, 700); this.hiss(d, { f: 3200, f2: 5200, g: 0.25, d: 0.6, a: 0.1, at: 0.12 }); break;
      case 'turret': case 'wire': this.click(at, 900); this.click(at, 1700, 0.12); this.tone(d, { f: 800, f2: 1300, g: 0.2, d: 0.15, at: 0.25 }); break;
      case 'strike': this.tone(d, { f: 900, g: 0.25, d: 0.1, type: 'square' }); this.tone(d, { f: 900, g: 0.25, d: 0.1, type: 'square', at: 0.16 }); break;
      case 'rocket': this.hiss(d, { f: 900, f2: 3400, g: 1.3, d: 0.9, a: 0.03 }); this.tone(d, { f: 160, f2: 48, g: 1.1, d: 0.5 }); break;
      case 'storm': case 'pierce': this.tone(d, { f: 110, f2: 440, g: 0.5, d: 0.5, type: 'sawtooth', a: 0.03 }); this.tone(d, { f: 880, f2: 1760, g: 0.22, d: 0.45, a: 0.05, at: 0.12 }); break;
      case 'drift': case 'decoy': this.hiss(d, { f: 300, f2: 6000, g: 0.6, d: 0.16, a: 0.02, type: 'bandpass', q: 2 }); this.tone(d, { f: 1400, f2: 180, g: 0.4, d: 0.22, at: 0.08 }); break;
      case 'dark': this.tone(d, { f: 180, f2: 38, g: 0.9, d: 1.3, type: 'sawtooth', a: 0.1 }); this.hiss(d, { f: 900, f2: 120, g: 0.6, d: 1.2, a: 0.2 }); break;
      case 'grapple': this.click(at, 2400); this.hiss(d, { f: 1800, f2: 5200, g: 0.45, d: 0.32, a: 0.02, type: 'bandpass', q: 2 }); break;
      case 'revive': [262, 330, 392, 523, 659].forEach((f, i) => this.tone(d, { f, g: 0.34, d: 0.9, a: 0.05, at: i * 0.09, type: 'triangle' })); break;
      case 'magnet': this.tone(d, { f: 70, f2: 260, g: 0.8, d: 0.7, type: 'sawtooth', a: 0.25 }); break;
      case 'yank': this.boom(at, 0.35); this.tone(d, { f: 300, f2: 60, g: 0.8, d: 0.3, type: 'square' }); break;
      case 'ward': [660, 880, 1320].forEach((f, i) => this.tone(d, { f, g: 0.24, d: 0.6, a: 0.06, at: i * 0.1 })); break;
      case 'bulwark': this.tone(d, { f: 140, f2: 280, g: 0.7, d: 0.6, type: 'triangle', a: 0.04 }); this.click(at, 700, 0.2); break;
      case 'bug': for (const i of [0, 1, 2, 3]) this.tone(d, { f: 1800 + i * 240, f2: 1500, g: 0.2, d: 0.05, type: 'square', at: i * 0.07 }); break;
      case 'lockdown': this.tone(d, { f: 300, f2: 900, g: 0.4, d: 0.9, type: 'sawtooth', a: 0.2 }); break;
      case 'drill': case 'molotov': this.hiss(d, { f: 500, f2: 2600, g: 0.8, d: 0.7, a: 0.08 }); break;
      case 'gust': this.hiss(d, { f: 400, f2: 3200, g: 1, d: 0.55, a: 0.08, type: 'bandpass', q: 0.9 }); break;
      case 'feather': [0, 1, 2, 3, 4].forEach((i) => this.tone(d, { f: 1500 + i * 260, f2: 1900 + i * 260, g: 0.14, d: 0.3, a: 0.01, at: i * 0.06 })); this.hiss(d, { f: 5200, f2: 2600, g: 0.35, d: 0.4, a: 0.02, type: 'bandpass', q: 4 }); break;
      case 'cloud': this.hiss(d, { f: 2200, f2: 700, g: 0.45, d: 0.9, a: 0.12 }); break;
      case 'lance': this.hiss(d, { f: 7000, f2: 2400, g: 0.6, d: 0.5, type: 'highpass' }); [1900, 2500, 3100].forEach((f, i) => this.tone(d, { f, g: 0.16, d: 0.25, at: i * 0.05 })); break;
      case 'blizzard': this.hiss(d, { f: 700, f2: 1900, g: 0.9, d: 1.8, a: 0.4, type: 'bandpass', q: 1.4 }); break;
      case 'drum': this.tone(d, { f: 130, f2: 62, g: 0.9, d: 0.5 }); this.hiss(d, { f: 700, f2: 160, g: 0.3, d: 0.08 }); break;
      case 'quake': this.tone(d, { f: 62, f2: 120, g: 1, d: 0.5, type: 'triangle', a: 0.1 }); this.hiss(d, { f: 160, f2: 620, g: 0.7, d: 0.5, a: 0.2 }); break;
      case 'echo': case 'pulse': this.tone(d, { f: 540, f2: 500, g: id === 'echo' ? 0.4 : 0.22, d: 0.7, a: 0.01 }); this.tone(d, { f: 540, f2: 500, g: 0.12, d: 0.5, a: 0.01, at: 0.26 }); break;
      case 'daze': this.tone(d, { f: 240, f2: 90, g: 0.7, d: 0.6, type: 'triangle' }); this.tone(d, { f: 247, f2: 85, g: 0.7, d: 0.6, type: 'triangle' }); break;
      case 'warcry': this.tone(d, { f: 196, f2: 200, g: 0.6, d: 0.45, type: 'sawtooth', a: 0.04 }); this.tone(d, { f: 294, f2: 300, g: 0.6, d: 0.7, type: 'sawtooth', a: 0.04, at: 0.35 }); for (const i of [0, 1, 2]) this.tone(d, { f: 120, f2: 55, g: 0.9, d: 0.3, at: i * 0.18 }); break;
      case 'thorns': this.hiss(d, { f: 600, f2: 130, g: 0.7, d: 0.4 }); break;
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
    if (!this.ctx) return;
    const d = this.dest(at, 7);
    if (kind === 'drum') { this.tone(d, { f: 118, f2: 58, g: 0.7, d: 0.35 }); this.hiss(d, { f: 600, f2: 160, g: 0.2, d: 0.06 }); }
    if (kind === 'lock' || kind === 'disc') this.tone(this.dest(at, 14), { f: 1250, g: 0.3, d: 0.07, type: 'square' });
    if (kind === 'bug' || kind === 'drill') this.click(at, 3200 + Math.random() * 900);
    if (kind === 'decoy') this.step(at, 1.1);
    if (kind === 'quake') { this.boom(at, 0.55); this.tone(this.dest(at, 14), { f: 170, f2: 44, g: 1, d: 0.35 }); }
    if (kind === 'owl') this.tone(this.dest(at, 12), { f: 1500, f2: 1300, g: 0.25, d: 0.16 });
  }
  /** Flash and ringing ears. */
  bang(at: Pos) { if (this.ctx) { const d = this.dest(at, 12); this.hiss(d, { f: 9000, f2: 1200, g: 1.4, d: 0.18 }); this.tone(d, { f: 220, f2: 60, g: 0.9, d: 0.16 }); } }
  ringing(s: number) { if (this.ctx) this.tone(this.out, { f: 3100, f2: 2950, g: 0.09, d: s, a: 0.02 }); }
  full() { if (this.ctx) [523, 784, 1047].forEach((f, i) => this.tone(this.out, { f, g: 0.14, d: 0.3, type: 'triangle', at: i * 0.09 })); }
  incoming(at: Pos) { if (this.ctx) this.tone(this.dest(at, 20), { f: 1700, f2: 380, g: 0.4, d: 1.2, a: 0.2 }); }
  fanfare(win: boolean) {
    if (!this.ctx) return;
    (win ? [392, 494, 587, 784] : [392, 349, 311, 262]).forEach((f, i) => { this.tone(this.out, { f, g: 0.24, d: 0.5, a: 0.02, type: 'triangle', at: i * 0.16 }); this.tone(this.out, { f: f / 2, g: 0.18, d: 0.5, a: 0.02, type: 'sawtooth', at: i * 0.16 }); });
  }
}
export const sound = new Sound();
