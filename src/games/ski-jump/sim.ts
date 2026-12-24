import type { Motion } from '../../engine/motion';
import { mulberry } from '../yeti-run/course';
import { GATE, K, angleAt, landing, measured, surface } from './hill';

export type Controls = Pick<Motion, 'lean' | 'crouch' | 'jumps' | 'armsWide'>;
export type Phase = 'gate' | 'run' | 'fly' | 'slide' | 'scores';
export type JumpEvent = 'go' | 'takeoff' | 'early' | 'missed' | 'gust' | 'land' | 'fall' | 'scores' | 'over';
export interface Jump { length: number; quality: number; telemark: boolean; fell: boolean; notes: [number, number, number]; points: number }

export const ROUNDS = 3;
const GRAVITY = 9.81, PUSH = 2.4;
/** A camera sees the push about this late, so the best moment is shifted by it. */
const LAG = 0.13, WINDOW = 0.5;

export const RIVALS = [
  { name: 'Yeti', skill: 0.93 }, { name: 'Robot RX-9', skill: 0.84 }, { name: 'Babcia Halina', skill: 0.74 }, { name: 'Kosmita', skill: 0.58 }, { name: 'Owca Dolores', skill: 0.4 },
] as const;

/** Rules of the ski jumping contest. No rendering here, so tests can jump too. */
export class JumpSim {
  phase: Phase = 'gate';
  t = 0;
  /** Position forward from the lip, height above the lip, and speeds. */
  s = GATE; y = surface(GATE);
  speed = 0; vs = 0; vy = 0;
  crouch = 0;
  /** Sideways balance in the air, -1..1. 0 is perfect. */
  tilt = 0; private tiltV = 0;
  wind = 0; private nextGust = 0;
  /** 0..1, or null before the push. */
  push: number | null = null;
  wide = 0;
  telemark = 0; private squatAt = -9; private wobble = 0; private airT = 0;
  jumps: Jump[] = [];
  rivals = RIVALS.map((r) => ({ name: r.name as string, points: 0 }));
  over = false;
  events: JumpEvent[] = [];
  private seen = -1; private low = 0;
  private rnd: () => number;

  constructor(seed = 1) { this.rnd = mulberry(seed * 7919); }

  get round() { return this.jumps.length; }
  get last(): Jump | undefined { return this.jumps[this.jumps.length - 1]; }
  get total() { return this.jumps.reduce((a, j) => a + j.points, 0); }
  get height() { return this.y - surface(this.s); }
  /** Seconds to the lip at the present speed. */
  get toLip() { return this.phase === 'run' ? -this.s / Math.max(1, this.speed) : 9; }
  /** Everybody, best first. */
  get table() {
    return [...this.rivals.map((r) => ({ ...r, you: false })), { name: 'Ty', points: this.total, you: true }].sort((a, b) => b.points - a.points);
  }

  step(dt: number, c: Controls) {
    if (this.over) return;
    this.t += dt;
    if (this.seen < 0) this.seen = c.jumps;
    const jumped = c.jumps !== this.seen; this.seen = c.jumps;
    this.crouch = c.crouch;
    this.low = c.crouch > 0.35 ? 0.6 : Math.max(0, this.low - dt);
    const rose = this.low > 0 && c.crouch < 0.18;
    if (rose) this.low = 0;

    if (this.phase === 'gate') {
      if (this.t > 0.8 && c.crouch > 0.35) this.next('run', 'go');
    } else if (this.phase === 'run') this.run(dt, jumped || rose);
    else if (this.phase === 'fly') this.fly(dt, c, jumped || rose);
    else if (this.phase === 'slide') this.slide(dt);
    else { this.coast(dt); if (this.t > 5) this.again(); }
  }

  private next(p: Phase, e: JumpEvent) { this.phase = p; this.t = 0; this.events.push(e); }

  private again() {
    if (this.round >= ROUNDS) { this.over = true; this.events.push('over'); return; }
    this.phase = 'gate'; this.t = 0; this.s = GATE; this.y = surface(GATE);
    this.speed = this.tilt = this.tiltV = this.wide = this.telemark = this.wobble = this.wind = 0; this.push = null; this.low = 0;
  }

  private run(dt: number, pushed: boolean) {
    // Sitting low is faster, standing up brakes.
    const drag = 0.0024 + (1 - Math.min(1, this.crouch * 1.4)) * 0.002;
    this.speed += (GRAVITY * Math.sin(angleAt(this.s)) * 0.93 - drag * this.speed ** 2) * dt;
    this.s += this.speed * Math.cos(angleAt(this.s)) * dt;
    this.y = surface(this.s);
    if (pushed && this.push === null && this.toLip < 1.1) this.kick(this.toLip);
    if (this.s < 0) return;
    this.s = Math.max(this.s, 0.01); this.y = 0;
    const a = angleAt(0);
    this.vs = this.speed * Math.cos(a); this.vy = -this.speed * Math.sin(a) + (this.push ?? 0) * PUSH;
    this.airT = 0; this.squatAt = -9; this.nextGust = 0.7 + this.rnd() * 0.5;
    this.next('fly', 'takeoff');
  }

  private kick(before: number) {
    this.push = Math.max(0, 1 - Math.max(0, Math.abs(before + LAG - 0.13) - 0.07) / WINDOW);
    if (this.push < 0.35) this.events.push('early');
  }

  private fly(dt: number, c: Controls, pushed: boolean) {
    this.airT += dt;
    // The camera is late, so a push just after the lip still counts.
    if (this.push === null) {
      if (pushed) { this.push = Math.max(0, 1 - Math.max(0, this.airT - LAG - 0.07) / WINDOW); this.vy += this.push * PUSH; }
      else if (this.airT > 0.6) { this.push = 0; this.events.push('missed'); }
    }
    this.wide += ((c.armsWide ? 1 : 0) - this.wide) * Math.min(1, 7 * dt);

    this.nextGust -= dt;
    if (this.nextGust <= 0) {
      this.wind = (this.rnd() < 0.5 ? -1 : 1) * (0.55 + this.rnd() * 0.45 + this.round * 0.12);
      this.nextGust = 1.1 + this.rnd() * 0.7; this.events.push('gust');
    }
    this.wind *= 1 - Math.min(1, 0.5 * dt);
    this.tiltV += (this.wind * 1.7 + this.tilt * 0.8 + c.lean * 4.6 - this.tiltV * 2.6) * dt;
    this.tilt = Math.max(-1, Math.min(1, this.tilt + this.tiltV * dt));
    if (Math.abs(this.tilt) === 1) this.tiltV = 0;
    this.wobble += Math.abs(this.tilt) * dt;

    if (c.crouch > 0.35) { if (this.squatAt < 0) this.squatAt = this.airT; } else this.squatAt = -9;
    const h = this.y - landing(this.s);
    const calm = 1 - 0.55 * Math.abs(this.tilt), folded = c.crouch > 0.35 ? 0.55 : 1;
    const v2 = this.vs ** 2 + this.vy ** 2, v = Math.sqrt(v2);
    const lift = 0.0037 * (0.6 + 0.4 * this.wide) * calm * folded * v2, drag = 0.0021 * v2;
    this.vs += ((-this.vy / v) * lift - (this.vs / v) * drag) * dt;
    this.vy += ((this.vs / v) * lift - (this.vy / v) * drag - GRAVITY) * dt;
    this.s += this.vs * dt; this.y += this.vy * dt;
    this.telemark = h < 5 && c.crouch > 0.35 ? Math.min(1, this.telemark + 5 * dt) : Math.max(0, this.telemark - 5 * dt);
    if (this.y <= landing(this.s) && this.airT > 0.2) this.touch();
  }

  private touch() {
    this.y = landing(this.s);
    const fell = Math.abs(this.tilt) > 0.72;
    const telemark = !fell && this.squatAt >= 0 && this.airT - this.squatAt < 1.3;
    const length = Math.round(measured(this.s) * 2) / 2;
    const shaky = Math.min(4, (this.wobble / Math.max(1, this.airT)) * 7);
    const notes = [0, 1, 2].map(() => {
      const n = (fell ? 9 : 19.5 - shaky - (telemark ? 0 : 2.5)) + (this.rnd() - 0.5) * 1.4;
      return Math.round(Math.max(5, Math.min(20, n)) * 2) / 2;
    }) as Jump['notes'];
    const points = Math.round(Math.max(0, 60 + (length - K) * 1.2) + notes[0] + notes[1] + notes[2]);
    this.jumps.push({ length, quality: this.push ?? 0, telemark, fell, notes, points });
    this.speed = Math.hypot(this.vs, this.vy);
    this.telemark = telemark ? 1 : 0;
    this.rivals.forEach((r, i) => { r.points += Math.round(38 + RIVALS[i].skill * 88 + (this.rnd() - 0.5) * 22); });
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
    this.s += this.speed * Math.cos(angleAt(this.s)) * dt;
    this.y = surface(this.s);
    const brake = this.last!.fell ? 9 : this.s > 160 ? 11 : 0.5;
    this.speed = Math.max(0, this.speed + (GRAVITY * Math.sin(angleAt(this.s)) * 0.5 - brake) * dt);
  }
}
