import { MAP, lineOfSight, rayWorld } from '../../shared/map.js';
import { load, save } from '../core/store';

export type V3 = { x: number; y: number; z: number };
/** Where one sound plays: the node to feed, the moment it starts, and how far away it is (0 for the player's own). */
export interface Voice { to: AudioNode; t: number; d: number }
/**
 * How a kind of sound carries: full loudness within ref metres, then falling as 1/distance, faded out by range.
 * late: it arrives at the speed of sound. wet: how much of it the room echoes. cap: a group and how many of it may play at once.
 */
export interface Reach { ref: number; range: number; late?: boolean; wet?: number; cap?: [string, number] }

const SPEED_OF_SOUND = 343;
/** Per map: how long its echo lasts (s), how dark the echo's tail turns (Hz), how loud the echo is. */
const ROOMS: Record<string, [number, number, number]> = {
  dunes: [1.1, 3400, 0.42], toscana: [1.4, 3000, 0.5], medina: [1.4, 3200, 0.52], lagoon: [1.3, 3600, 0.48], cloister: [1.8, 2800, 0.55], rift: [1.2, 3000, 0.42],
};
export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export class Engine {
  ctx: AudioContext | null = null;
  noise!: AudioBuffer;
  volume = Number(load('ss.vol') || 0.7);
  /** Where the listener's ears are, for distance and walls. */
  readonly ear = { x: 0, y: 1.6, z: 0 };
  /** What the last placed sound went through, for the sound lab: distance, loudness from distance, how walled off, filter cutoff. */
  readonly heard = { d: 0, near: 0, shut: 0, cut: 0 };
  private out!: GainNode;
  private room!: ConvolverNode;
  private echo!: GainNode;
  private roomOf = '';
  private nextRoof = 0;
  private playing = new Map<string, number[]>();

  /** Browsers only start audio after a click or key press. True the first time, when the context is made. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return false; }
    const c = (this.ctx = new AudioContext());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 6;
    comp.ratio.value = 5;
    // The compressor reacts in milliseconds; this catches the first crack of a close rifle that would clip before it does.
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -2;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.1;
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(comp).connect(limit).connect(c.destination);
    this.room = c.createConvolver();
    this.echo = c.createGain();
    this.room.connect(this.echo).connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  setVolume(v: number) {
    this.volume = v;
    save('ss.vol', String(v));
    if (this.ctx) this.out.gain.value = v;
  }
  listen(p: V3, f: V3) {
    const c = this.ctx;
    if (!c) return;
    this.ear.x = p.x; this.ear.y = p.y; this.ear.z = p.z;
    const l = c.listener;
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
    const [len, dark, loud] = ROOMS[MAP.id] ?? ROOMS.dunes;
    if (MAP.id !== this.roomOf) { this.roomOf = MAP.id; this.room.buffer = impulse(c, len, dark); }
    if (c.currentTime > this.nextRoof) {
      // Under a roof the echo builds up; in the open most of it flies away.
      this.nextRoof = c.currentTime + 0.25;
      const roofed = rayWorld([p.x, p.y, p.z], [0, 1, 0], 25) < 25;
      this.echo.gain.setTargetAtTime(loud * (roofed ? 1 : 0.4), c.currentTime, 0.3);
    }
  }

  /** A sound heard from where it happens, or null when it is out of earshot or its group already has enough voices. */
  at(p: V3, r: Reach, len = 0.5): Voice | null {
    const c = this.ctx;
    if (!c) return null;
    const d = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z);
    const near = (r.ref / Math.max(r.ref, d)) * (1 - smooth((d - 0.6 * r.range) / (0.4 * r.range)));
    if (near < 0.003 || !this.admit(r.cap, len)) return null;
    const shut = d > 1.5 ? this.occlusion(p) : 0;
    // Air takes the highs off far sounds, walls far more of them.
    const air = Math.max(1200, 20000 * Math.exp(-d / 38)), cut = Math.exp(Math.log(air) * (1 - shut) + Math.log(800) * shut);
    Object.assign(this.heard, { d, near, shut, cut });
    const f = c.createBiquadFilter(), dry = c.createGain(), send = c.createGain(), pan = c.createPanner();
    f.frequency.value = cut;
    f.Q.value = 0;
    dry.gain.value = near * (1 - 0.5 * shut);
    // The echo fades slower than the sound itself, so the farther away, the more it sounds like the room.
    send.gain.value = (r.wet ?? 0.5) * Math.sqrt(near) * (1 - 0.3 * shut);
    // Ears can place a near sound in front, behind or above; a far one only left or right, which costs far less to render.
    pan.panningModel = d < 40 ? 'HRTF' : 'equalpower';
    pan.rolloffFactor = 0;
    if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; } else pan.setPosition(p.x, p.y, p.z);
    f.connect(dry).connect(pan).connect(this.out);
    f.connect(send).connect(this.room);
    return { to: f, t: c.currentTime + (r.late ? d / SPEED_OF_SOUND : 0), d };
  }
  /** A sound the player makes: in both ears, and echoed by the room like any other. */
  own(wet = 0.3): Voice | null {
    const c = this.ctx;
    if (!c) return null;
    const g = c.createGain(), send = c.createGain();
    send.gain.value = wet;
    g.connect(this.out);
    g.connect(send).connect(this.room);
    return { to: g, t: c.currentTime, d: 0 };
  }
  /** Interface sounds: no place, no echo. */
  flat(): Voice | null { return this.ctx && { to: this.out, t: this.ctx.currentTime, d: 0 }; }
  /** A voice behind its own volume control, so a later sound can cut it short. cut: highest frequency let through. */
  sub(v: Voice, cut = 0) {
    const g = this.ctx!.createGain();
    if (cut) {
      const f = this.ctx!.createBiquadFilter();
      f.frequency.value = cut;
      g.connect(f).connect(v.to);
    } else g.connect(v.to);
    return { ...v, to: g, gain: g.gain };
  }

  play(v: Voice, buffer: AudioBuffer, gain: number, rate = 1) {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g).connect(v.to);
    s.start(v.t);
    return s;
  }
  hiss(v: Voice, o: { f: number; f2?: number; q?: number; type?: BiquadFilterType; g: number; d: number; a?: number; at?: number }) {
    const c = this.ctx!, t = v.t + (o.at ?? 0), s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    fl.type = o.type ?? 'lowpass';
    fl.Q.value = o.q ?? 0.7;
    fl.frequency.setValueAtTime(o.f, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2 ?? o.f), t + o.d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + (o.a ?? 0.001));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a ?? 0.001) + o.d);
    s.connect(fl).connect(g).connect(v.to);
    s.start(t, Math.random() * 1.5);
    s.stop(t + o.d + (o.a ?? 0) + 0.05);
  }
  tone(v: Voice, o: { f: number; f2?: number; type?: OscillatorType; g: number; d: number; a?: number; at?: number }) {
    const c = this.ctx!, t = v.t + (o.at ?? 0), s = c.createOscillator(), g = c.createGain();
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2 ?? o.f), t + o.d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + (o.a ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.a ?? 0.002) + o.d);
    s.connect(g).connect(v.to);
    s.start(t);
    s.stop(t + o.d + (o.a ?? 0) + 0.05);
  }

  private admit(cap: Reach['cap'], len: number) {
    if (!cap) return true;
    const now = this.ctx!.currentTime, ends = (this.playing.get(cap[0]) ?? []).filter((e) => e > now);
    this.playing.set(cap[0], ends);
    if (ends.length >= cap[1]) return false;
    ends.push(now + len);
    return true;
  }
  /**
   * How much of the way from the sound to the ear is walled off, 0 to 1. One ray goes straight and three go round
   * the sides and over the top, so a sound round a corner or behind low cover is only partly muffled.
   */
  private occlusion(p: V3) {
    const e = [this.ear.x, this.ear.y, this.ear.z], dx = p.x - e[0], dz = p.z - e[2], h = Math.hypot(dx, dz) || 1;
    const sx = (-dz / h) * 0.8, sz = (dx / h) * 0.8;
    let shut = 0;
    for (const [ox, oy, oz] of [[0, 0, 0], [sx, 0, sz], [-sx, 0, -sz], [0, 1, 0]]) if (!lineOfSight(e, [p.x + ox, p.y + oy, p.z + oz])) shut++;
    return shut / 4;
  }
}

/** A room's echo, made up: a few early reflections, then noise that fades and darkens over len seconds. */
function impulse(c: BaseAudioContext, len: number, dark: number) {
  const sr = c.sampleRate, n = Math.ceil(sr * len), b = c.createBuffer(2, n, sr), pre = Math.round(sr * 0.012);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr, fc = dark + (11000 - dark) * Math.exp((-5 * t) / len), a = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      lp += a * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.exp((-6.9 * t) / len);
    }
    // Different in each ear, so the echo surrounds the listener instead of sitting in the middle.
    for (let k = 0; k < 8; k++) {
      const i = pre + Math.floor(sr * (0.004 + Math.random() * 0.07));
      d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - k * 0.04);
    }
  }
  return b;
}
