import { L } from '../../ui/i18n';
import type { Motion } from '../../engine/motion';
import { mulberry } from '../yeti-run/course';
import { HILLS, Hill } from './hill';

export type Controls = Pick<Motion, 'lean' | 'crouch' | 'jumps' | 'armsWide' | 'flaps' | 'bank' | 'lunge'>;
export type Phase = 'gate' | 'run' | 'fly' | 'slide' | 'scores';
export type JumpEvent = 'go' | 'takeoff' | 'early' | 'touchdown' | 'missed' | 'flap' | 'gust' | 'land' | 'fall' | 'scores' | 'over';
export interface Jump { length: number; quality: number; /** 0 = both feet together, 0.5 = just a squat, 1 = the real thing. */ telemark: number; fell: boolean; notes: [number, number, number]; points: number }

export const ROUNDS = 3;
const GRAVITY = 9.81, PUSH = 2.4;
/** A camera sees the push about this late, so the best moment is shifted by it. */
const LAG = 0.13, WINDOW = 0.5;
/** Pushing off early: speed of the hop off the track and how fast it is over. */
const HOP = 2.6, HOP_G = 6.5;

export const RIVALS = [
  { name: 'Yeti', skill: 0.93 }, { name: 'Robot RX-9', skill: 0.84 }, { get name() { return L('Babcia Halina', 'Grandma Halina'); }, skill: 0.74 }, { get name() { return L('Kosmita', 'The Alien'); }, skill: 0.58 }, { get name() { return L('Owca Dolores', 'Dolores the Sheep'); }, skill: 0.4 },
] as const;

/** Rules of the ski jumping contest. No rendering here, so tests can jump too. */
export class JumpSim {
  phase: Phase = 'gate';
  t = 0;
  /** Position forward from the lip, height above the lip, and speeds. */
  s: number; y: number;
  speed = 0; vs = 0; vy = 0;
  crouch = 0;
  /** Sideways balance in the air, -1..1. 0 is perfect. */
  tilt = 0; private tiltV = 0;
  wind = 0; private nextGust = 0;
  /** 0..1, or null before the push. */
  push: number | null = null;
  /** Height above the track after pushing off too soon, and what the slip costs. */
  hop = 0; private hopV = 0; private slip = 1;
  /** Wing beats in this flight. */
  flaps = 0; private flapSeen = -1;
  wide = 0;
  telemark = 0; private lunge = false; private squatAt = -9; private wobble = 0; private airT = 0;
  jumps: Jump[] = [];
  rivals = RIVALS.map((r) => ({ name: r.name as string, points: 0 }));
  over = false;
  events: JumpEvent[] = [];
  private seen = -1; private low = 0;
  private rnd: () => number;

  constructor(seed = 1, readonly hill: Hill = HILLS.big) {
    this.s = hill.gate; this.y = hill.surface(hill.gate); this.rnd = mulberry(seed * 7919);
  }

  get round() { return this.jumps.length; }
  get last(): Jump | undefined { return this.jumps[this.jumps.length - 1]; }
  get total() { return this.jumps.reduce((a, j) => a + j.points, 0); }
  /** Seconds until the skis touch the snow, at the present rate. */
  get toGround() { const fall = -this.vy - this.vs * Math.tan(this.hill.angleAt(this.s)); return fall > 0.1 ? this.height / fall : 9; }
  get height() { return this.y - this.hill.surface(this.s); }
  /** Seconds to the lip at the present speed. */
  get toLip() { return this.phase === 'run' ? -this.s / Math.max(1, this.speed) : 9; }
  /** Everybody, best first. */
  get table() {
    return [...this.rivals.map((r) => ({ ...r, you: false })), { name: L('Ty', 'You'), points: this.total, you: true }].sort((a, b) => b.points - a.points);
  }

  step(dt: number, c: Controls) {
    if (this.over) return;
    this.t += dt;
    if (this.seen < 0) this.seen = c.jumps;
    const jumped = c.jumps !== this.seen; this.seen = c.jumps;
    this.crouch = c.crouch;
    const beat = this.flapSeen >= 0 && c.flaps > this.flapSeen; this.flapSeen = c.flaps;
    this.low = c.crouch > 0.35 ? 0.6 : Math.max(0, this.low - dt);
    const rose = this.low > 0 && c.crouch < 0.18;
    if (rose) this.low = 0;

    if (this.phase === 'gate') {
      if (this.t > 0.8 && c.crouch > 0.35) this.next('run', 'go');
    } else if (this.phase === 'run') this.run(dt, jumped, rose);
    else if (this.phase === 'fly') this.fly(dt, c, jumped || rose, beat);
    else if (this.phase === 'slide') this.slide(dt);
    else { this.coast(dt); if (this.t > 5) this.again(); }
  }

  private next(p: Phase, e: JumpEvent) { this.phase = p; this.t = 0; this.events.push(e); }

  private again() {
    if (this.round >= ROUNDS) { this.over = true; this.events.push('over'); return; }
    this.phase = 'gate'; this.t = 0; this.s = this.hill.gate; this.y = this.hill.surface(this.s);
    this.speed = this.tilt = this.tiltV = this.wide = this.telemark = this.wobble = this.wind = 0; this.hop = this.hopV = this.flaps = 0; this.slip = 1; this.push = null; this.low = 0;
  }

  private run(dt: number, jumped: boolean, rose: boolean) {
    const { hill } = this;
    // Sitting low is faster, standing up brakes.
    const drag = 0.0024 + (1 - Math.min(1, this.crouch * 1.4)) * 0.002;
    this.speed += (GRAVITY * Math.sin(this.hill.angleAt(this.s)) * 0.93 - drag * this.speed ** 2) * dt;
    this.s += this.speed * Math.cos(this.hill.angleAt(this.s)) * dt;
    // Whoever pushes off early leaves the track early. With enough track left they come down again and can retry.
    if (this.hopV || this.hop > 0) {
      this.hopV -= HOP_G * dt; this.hop += this.hopV * dt;
      if (this.hop <= 0) { this.hop = this.hopV = 0; this.push = null; this.slip *= 0.7; this.speed *= 0.95; this.events.push('touchdown'); }
    }
    this.y = hill.surface(this.s) + this.hop;
    if (this.push === null && (jumped || (rose && this.toLip < 1.1))) this.kick(this.toLip);
    if (this.s < 0) return;
    this.s = Math.max(this.s, 0.01); this.y = this.hop;
    const a = hill.angleAt(0);
    this.vs = this.speed * Math.cos(a); this.vy = -this.speed * Math.sin(a) + (this.push ?? 0) * PUSH;
    this.airT = 0; this.squatAt = -9; this.nextGust = 0.7 + this.rnd() * 0.5;
    this.next('fly', 'takeoff');
  }

  private kick(before: number) {
    this.push = Math.max(0, 1 - Math.max(0, Math.abs(before + LAG - 0.13) - 0.07) / WINDOW);
    this.push *= this.slip;
    if (before > 0.09) this.hopV = HOP;
    if (this.push < 0.6) this.events.push('early');
  }

  private fly(dt: number, c: Controls, pushed: boolean, beat: boolean) {
    const { hill } = this;
    this.airT += dt;
    // The camera is late, so a push just after the lip still counts.
    if (this.push === null) {
      if (pushed) { this.push = this.slip * Math.max(0, 1 - Math.max(0, this.airT - LAG - 0.07) / WINDOW); this.vy += this.push * PUSH; }
      else if (this.airT > 0.6) { this.push = 0; this.events.push('missed'); }
    }
    this.wide += ((c.armsWide ? 1 : 0) - this.wide) * Math.min(1, 14 * dt);

    this.nextGust -= dt;
    if (this.nextGust <= 0) {
      this.wind = (this.rnd() < 0.5 ? -1 : 1) * (0.55 + this.rnd() * 0.45 + this.round * 0.12);
      this.nextGust = 1.1 + this.rnd() * 0.7; this.events.push('gust');
    }
    this.wind *= 1 - Math.min(1, 0.5 * dt);
    this.tiltV += (this.wind * 2.6 + this.tilt * 0.8 + Math.max(-1, Math.min(1, c.lean + c.bank * 0.6)) * 8.5 - this.tiltV * 4.4) * dt;
    this.tilt = Math.max(-1, Math.min(1, this.tilt + this.tiltV * dt));
    if (Math.abs(this.tilt) === 1) this.tiltV = 0;
    // Flapping steadies the jumper and carries a little, less with every beat. Judges frown at it.
    if (beat && this.airT > 0.3) {
      this.vy += 0.42 * 0.86 ** this.flaps; this.flaps++;
      this.tilt *= 0.68; this.tiltV *= 0.35; this.events.push('flap');
    }
    this.wobble += Math.abs(this.tilt) * dt;

    const down = c.crouch > 0.35 || c.lunge > 0.5;
    if (down) { if (this.squatAt < 0) this.squatAt = this.airT; } else this.squatAt = -9;
    const h = this.y - hill.landing(this.s);
    this.lunge = c.lunge > 0.5 || (c.armsWide && down);
    const calm = 1 - 0.55 * Math.abs(this.tilt), folded = down ? 0.55 : 1;
    const v2 = this.vs ** 2 + this.vy ** 2, v = Math.sqrt(v2);
    const lift = 0.0037 * hill.shape.lift * (0.6 + 0.4 * this.wide) * calm * folded * v2, drag = 0.0021 * v2;
    this.vs += ((-this.vy / v) * lift - (this.vs / v) * drag) * dt;
    this.vy += ((this.vs / v) * lift - (this.vy / v) * drag - GRAVITY) * dt;
    this.s += this.vs * dt; this.y += this.vy * dt;
    this.telemark = h < 5 && down ? Math.min(1, this.telemark + 5 * dt) : Math.max(0, this.telemark - 5 * dt);
    if (this.y <= hill.landing(this.s) && this.airT > 0.2) this.touch();
  }

  private touch() {
    const { hill } = this, { base, meter } = hill.shape;
    this.y = hill.landing(this.s);
    const fell = Math.abs(this.tilt) > 0.72;
    const telemark = fell || this.squatAt < 0 || this.airT - this.squatAt > 1.5 ? 0 : this.lunge ? 1 : 0.5;
    const length = Math.round(hill.measured(this.s) * 2) / 2;
    const shaky = Math.min(4, (this.wobble / Math.max(1, this.airT)) * 7);
    const notes = [0, 1, 2].map(() => {
      const n = (fell ? 9 : 19.5 - shaky - (1 - telemark) * 2.5 - Math.max(0, this.flaps - 3) * 0.2) + (this.rnd() - 0.5) * 1.4;
      return Math.round(Math.max(5, Math.min(20, n)) * 2) / 2;
    }) as Jump['notes'];
    const points = Math.round(Math.max(0, base + (length - hill.k) * meter) + notes[0] + notes[1] + notes[2]);
    this.jumps.push({ length, quality: this.push ?? 0, telemark, fell, notes, points });
    this.speed = Math.hypot(this.vs, this.vy);
    this.telemark = telemark;
    this.rivals.forEach((r, i) => { r.points += Math.round(base - 22 + RIVALS[i].skill * 88 + (this.rnd() - 0.5) * 22); });
    this.next('slide', fell ? 'fall' : 'land');
  }

  private slide(dt: number) {
    this.coast(dt);
    if (this.t > 1) this.telemark = Math.max(0, this.telemark - 2 * dt);
    if (this.t > 2.6) this.next('scores', 'scores');
  }

  /** Down the hill and to a stop on the flat. */
  private coast(dt: number) {
    this.tilt *= 1 - Math.min(1, 5 * dt);
    this.s += this.speed * Math.cos(this.hill.angleAt(this.s)) * dt;
    this.y = this.hill.surface(this.s);
    const brake = this.last!.fell ? 9 : this.s > this.hill.shape.out[0] + 56 ? 11 : 0.5;
    this.speed = Math.max(0, this.speed + (GRAVITY * Math.sin(this.hill.angleAt(this.s)) * 0.5 - brake) * dt);
  }
}
