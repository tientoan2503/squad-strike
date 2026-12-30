// Plays, pauses and winds the motions on /dev/. Every motion is a function of `at`, so any moment of it can be shown and stays put while sliders move.
import { AGENTS, F, WEAPONS } from '../src/core/defs';
import { FALL, type Fall } from '../src/characters/fall';
import { posesOf, type Pose, type Soldier } from '../src/characters/soldier';
import { stepping, type Cast, type ViewModel, type ViewState } from '../src/weapons/viewmodel';

/** loop: the stance or movement itself. The others run once on top of it. */
export type Clip = 'loop' | 'fire' | 'reload' | 'throw' | 'die' | 'execute' | 'change';
interface Timer { t: number; d: number }
/** The clocks inside a soldier and inside the first-person gun. */
interface Body { phase: number; time: number; kick: number; shot: number; reload: Timer; dead: number; fall: Fall | null; swap: number; paired: boolean; pace: number }
interface Hands { bob: number; kick: number; kickR: number; r: Timer; b: Timer; flT: number; fl: { visible: boolean }; flash: { intensity: number } }

/** Seconds each gun is held between two changes, for a look at it. */
const HOLD = 0.6;
const TURN = Math.PI * 2, BOLT = 1.05, BREATH = 1.7;

export class Player {
  clip: Clip = 'loop';
  /** How much of the clip has passed, 0..1. */
  at = 0;
  running = true;
  /** How fast the figure on show steps, in radians a second. */
  private pace = 0;
  cast: Cast = 'fpQ';
  /** Which way a shot throws the figure, in the figure's own frame: -z is forward. */
  push = { x: 0, z: 1 };
  /** Seconds the fall on show takes. */
  private down = FALL;
  /** Seconds it takes to finish someone off. */
  duel = 0;
  constructor(private eyes: ViewModel) {}

  start(clip: Clip, at = 0, running = true) { [this.clip, this.at, this.running] = [clip, at, running]; }

  /** Length of the clip in seconds. A movement lasts two steps, standing still one breath. */
  length(agent: string, gun: string, speed: number, view?: ViewState) {
    if (this.clip === 'fire') return gun === 'sniper' ? BOLT + 0.1 : 0.5;
    if (this.clip === 'reload') return WEAPONS[gun].reload;
    if (this.clip === 'throw') return posesOf(agent)[this.cast].castTime;
    if (this.clip === 'die') return this.down;
    if (this.clip === 'execute') return this.duel;
    if (this.clip === 'change') return 2 * (posesOf(agent).change.changeTime + HOLD);
    return TURN / (view ? stepping(view.speed) || BREATH : speed > 0.2 ? this.pace || 2.6 + speed * 1.75 : BREATH);
  }

  /** Moves on by dt seconds. Returns true when a clip that does not loop has just ended. */
  step(dt: number, length: number, repeat: boolean) {
    if (!this.running) return false;
    this.at += dt / length;
    if (this.at < 1) return false;
    if (this.clip === 'loop' || repeat) { this.at %= 1; return false; }
    this.at = 1;
    return true;
  }

  /** Sets every clock and updates the figure. They take dt off again themselves, so it is put on here first. */
  body(s: Soldier, dt: number, length: number, p: Pose) {
    const c = s as unknown as Body, t = this.at * length, speed = Math.hypot(p.vx, p.vz);
    if (this.clip === 'loop') {
      if (speed > 0.2) c.phase = this.at * TURN - dt * c.pace;
      else c.time = (this.at * TURN) / BREATH - dt;
    }
    c.kick = this.clip === 'fire' ? Math.max(0, 1 - t * 9) + dt * 9 : 0;
    c.shot = this.clip === 'fire' ? t - dt : 9;
    c.reload = this.clip === 'reload' && this.at < 1 ? { t: t - dt, d: length } : { t: 0, d: 0 };
    if (this.clip === 'change') this.change(s, c, dt, t);
    if (this.clip === 'die') {
      if (c.dead < 0) {
        const { x, z } = this.push, a = s.root.rotation.y, sin = Math.sin(a), cos = Math.cos(a);
        // Up to full speed and all the way into the stance first.
        s.update(1, p);
        // Whoever is jumping has just left the ground.
        s.die({ push: { x: x * cos + z * sin, z: z * cos - x * sin }, v: { ...s.going(), y: p.flags & F.AIR ? 5 : 0 }, reach: 8 });
        this.down = c.fall!.length;
      }
      c.dead = Math.max(0, t - dt);
    } else if (c.dead >= 0) s.revive();
    s.update(dt, p);
    this.pace = c.pace;
  }
  /** The sidearm drawn in place of the long gun. */
  sidearm = '';
  /** To the sidearm, a while with that, back to the long gun, and a while with that. */
  private change(s: Soldier, c: Body, dt: number, t: number) {
    const long = posesOf(s.agent).change.changeTime, back = t - long - HOLD, d = back < 0 ? Math.min(1, t / long) : Math.max(0, 1 - back / long), small = d >= 0.5;
    s.setWeapon(small ? this.sidearm : AGENTS[s.agent].weapons[0], true);
    if (d <= 0 || d >= 1) return;
    c.paired = true;
    c.swap = (small ? d : 1 - d) - dt / long;
  }
  /** Where in the clip a part of the change is best seen: the gun hanging, the other arm out of its way, or the sidearm about to leave the hip. */
  moment(agent: string, part: 'hung' | 'aside' | 'draw') { const long = posesOf(agent).change.changeTime; return (part === 'hung' ? long + HOLD / 2 : long * (part === 'aside' ? 0.4 : 0.64)) / (2 * (long + HOLD)); }
  hands(dt: number, length: number, gun: string, s: ViewState) {
    const { eyes } = this, h = eyes as unknown as Hands, t = this.at * length, shot = this.clip === 'fire';
    if (this.clip === 'loop') h.bob = this.at * TURN - dt * stepping(s.speed);
    h.kick = shot ? (0.55 + WEAPONS[gun].up * 14) * Math.exp(-13 * (t - dt)) : 0;
    h.kickR = 0.6;
    h.r = this.clip === 'reload' && this.at < 1 ? { t: t - dt, d: length } : { t: 0, d: 0 };
    h.b = shot && gun === 'sniper' && t < BOLT ? { t: t - dt, d: BOLT } : { t: 0, d: 0 };
    h.fl.visible = shot && t < 0.04;
    h.flT = 0.04 - t + dt;
    h.flash.intensity = shot ? 1.2 * Math.exp(-30 * (t - dt)) : 0;
    eyes.cast = this.cast;
    eyes.act = this.clip === 'throw' ? 1 - this.at + dt / length : 0;
    eyes.update(dt, s);
  }

  /** Lets blends between stances run out at once, for when time stands still. */
  settle(s: Soldier | null, length: number, gun: string, p: Pose, view?: ViewState) {
    for (let i = 0; i < 60; i++) {
      if (s) this.body(s, 1 / 30, length, p);
      if (view) this.hands(1 / 30, length, gun, view);
    }
  }
}
