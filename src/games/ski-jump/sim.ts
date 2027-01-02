import { L } from '../../ui/i18n';
import type { Level } from '../level';
import type { Motion } from '../../engine/motion';
import { mulberry } from '../yeti-run/course';
import { HILLS, Hill } from './hill';

export type Controls = Pick<Motion, 'lean' | 'crouch' | 'jumps' | 'armsWide' | 'flaps' | 'bank' | 'lunge'> & Partial<Pick<Motion, 'armsUp'>>;
export type Phase = 'gate' | 'run' | 'fly' | 'slide' | 'scores';
export type JumpEvent = 'gate' | 'go' | 'takeoff' | 'early' | 'push' | 'missed' | 'flap' | 'gust' | 'updraft' | 'soar' | 'land' | 'fall' | 'scores' | 'over';
export interface Jump { /** Fell on the in-run: no jump at all. */ short?: boolean; length: number; quality: number; /** 0 = both feet together, 0.5 = just a squat, 1 = the real thing. */ telemark: number; fell: boolean; notes: [number, number, number]; points: number; /** Metres lost or won: crouching, the push, balance, rising air. */ parts: { tuck: number; push: number; balance: number; air: number } }

/** Jumps that count. A contest can open with a trial jump that does not. */
export const ROUNDS = 2;
const GRAVITY = 9.81, PUSH = 2.4;
/** A camera sees the push about this late, so the best moment is shifted by it. */
const LAG = 0.13, WINDOW = 0.5, EARLY = 0.42;
/** Pushing off early: speed of the hop off the track and how fast it is over. */
const SHOVE = 1.6, HOP = 2.4, HOP_G = 13;
/** Rising air: how long it lasts, how long it gives all it has, and how long it goes on lifting whoever caught it. */
export const RISE = 2.4; const FRESH = 1.3, LIFTS = 0.9;

interface Flight { s: number; y: number; vs: number; vy: number; wide: number; airT: number }
/** One step through the air. The V opens by itself in the first half second. */
function glide(f: Flight, hill: Hill, dt: number, calm: number, folded: boolean) {
  f.wide += ((f.airT > 0.12 ? 1 : 0) - f.wide) * Math.min(1, 6 * dt);
  const v2 = f.vs ** 2 + f.vy ** 2, v = Math.sqrt(v2), lift = 0.0037 * hill.shape.lift * (0.7 + 0.3 * f.wide) * calm * (folded ? 0.55 : 1) * v2, drag = 0.0021 * v2;
  f.vs += ((-f.vy / v) * lift - (f.vs / v) * drag) * dt;
  f.vy += ((f.vs / v) * lift - (f.vy / v) * drag - GRAVITY) * dt;
  f.s += f.vs * dt; f.y += f.vy * dt;
}
function carry(hill: Hill, from: Flight) {
  const f = { s: from.s, y: from.y, vs: from.vs, vy: from.vy, wide: from.wide, airT: from.airT };
  for (let i = 0; i < 1500 && (f.y > hill.landing(f.s) || f.airT < 0.2); i++) { f.airT += 1 / 30; glide(f, hill, 1 / 30, 1, false); }
  return hill.measured(f.s);
}
/** The whole flight from the lip. */
const leap = (hill: Hill, speed: number, push: number) => { const a = hill.angleAt(0); return carry(hill, { s: 0.01, y: 0, vs: speed * Math.cos(a), vy: -speed * Math.sin(a) + spring(hill, push), wide: 0, airT: 0 }); };
const best = new Map<Hill, number>();
/** Speed at the lip after a perfect in-run. */
function ideal(hill: Hill) {
  let v = best.get(hill); if (v) return v;
  let s = hill.gate; v = SHOVE; while (s < 0) { v += slideOn(hill, s, v, 1) / 60; s += v * Math.cos(hill.angleAt(s)) / 60; }
  best.set(hill, v); return v;
}
/** Sitting low is fast, a standing body is a brake. A squat to about two thirds is as good as a full one. */
const slideOn = (hill: Hill, s: number, v: number, crouch: number) => GRAVITY * Math.sin(hill.angleAt(s)) * 0.93 - (0.0024 + Math.max(0, 1 - crouch / 0.65) ** 2 * UPRIGHT) * v * v;
const UPRIGHT = 0.006;
/** Speed upwards that a push gives. On the big flying hills a poor one costs more, or it would not matter there. */
const spring = (hill: Hill, push: number) => push * PUSH - (1 - push) * hill.shape.slack;
/** Seconds it takes to straighten up for the push. */
const RISING = 0.3;
/** How good a push is so many seconds before the lip (less than 0: behind it). */
const timed = (before: number) => Math.max(0, 1 - Math.max(0, Math.abs(before) - 0.07) / (before > 0 ? EARLY : WINDOW));
/** Straightening up without a jump is only part of a push. */
const RISEN = 0.7;
/** Jumps this soon after the start do not count: that is still somebody settling into the crouch. */
const SETTLE = 1.5;
/** What a level changes: the wind, how early a push may come before it is a fall, and how good the others are. */
const LEVEL: Record<Level, { wind: number; early: number; rivals: number }> = { easy: { wind: 0.65, early: 1.5, rivals: 0.72 }, normal: { wind: 1, early: 1, rivals: 1 }, hard: { wind: 1.3, early: 0.8, rivals: 1.08 } };
/** Falls on the in-run that a trial jump forgives with another try. */
const TRIES = 3;

export const RIVALS = [
  { name: 'Yeti', skill: 0.9 }, { name: 'Robot RX-9', skill: 0.76 }, { get name() { return L('Babcia Halina', 'Grandma Halina'); }, skill: 0.62 }, { get name() { return L('Kosmita', 'The Alien'); }, skill: 0.38 }, { get name() { return L('Owca Dolores', 'Dolores the Sheep'); }, skill: 0.08 },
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
  /** Height above the track after pushing off too soon. Whoever comes down on the track again falls. */
  hop = 0; private hopV = 0;
  /** What straightening up has given, until a real jump follows. */
  private risen = 0; private tries = 0;
  /** Wing beats in this flight. */
  flaps = 0; private flapSeen = -1;
  wide = 0;
  /** Seconds left to catch the rising air, 0 when there is none. */
  updraft = 0; private raised = false; private nextLift = 0; private lifting = 0; private lift = 0;
  /** 0..1 while the air that was caught still carries. */
  get carried() { return this.lifting / LIFTS; }
  telemark = 0; private lunge = false; private squatAt = -9; private wobble = 0; airT = 0;
  jumps: Jump[] = [];
  /** The jump just made, the trial one included. */
  last: Jump | undefined;
  /** What the others have jumped so far. `next` is their jump in this round. */
  rivals = RIVALS.map((r) => ({ name: r.name as string, points: 0, next: null as Jump | null }));
  over = false;
  events: JumpEvent[] = [];
  private seen = -1; private low = 0; private sunk = 0; private sunkT = 0;
  private rnd: () => number;

  /** @param turn for somebody else's jump: which round it is. Such a contest has one jump and no rivals. */
  constructor(readonly seed = 1, readonly hill: Hill = HILLS.big, private turn = -1, public trial = false, readonly level: Level = 'normal') {
    this.s = hill.gate; this.y = hill.surface(hill.gate); this.rnd = mulberry(seed * 7919); if (turn < 0) this.others();
  }

  /** The trial jump ended on the in-run, and there is another try. */
  get retry() { return this.trial && !!this.last?.short && this.tries < TRIES - 1; }
  get round() { return this.turn < 0 ? this.jumps.length : this.turn; }
  /** Everybody else's jumps are real ones too, made by the same rules. */
  private others() { this.rivals.forEach((r, i) => { const s = this.rival(i); while (!s.jumps.length) s.step(1 / 60); r.next = s.jumps[0]; }); }
  /** That jump, to be watched. */
  rival(i: number) { return new RivalJump(this.seed * 131 + this.round * 17 + i * 5, this.hill, this.round, Math.min(0.97, RIVALS[i].skill * LEVEL[this.level].rivals)); }
  /** Who is worth watching before this jump: whoever leads. */
  get star() { const r = this.rivals; return this.round === 0 ? 1 : r.indexOf([...r].sort((a, b) => b.points - a.points)[0]); }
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
      if (this.t > 0.8 && (c.crouch > 0.35 || jumped)) { this.speed = SHOVE; this.next('run', 'go'); } // hands off the bar
    } else if (this.phase === 'run') this.run(dt, jumped, rose);
    else if (this.phase === 'fly') this.fly(dt, c, jumped, rose, beat);
    else if (this.phase === 'slide') this.slide(dt);
    else { this.coast(dt); if (this.t > 7) this.again(); }
  }

  /** Jumps made while somebody else was on the hill do not count. */
  meet(jumps: number) { this.seen = jumps; }
  /** Enough of the marks. */
  hurry() { if (this.phase === 'scores') this.t = 9; }
  private next(p: Phase, e: JumpEvent) { this.phase = p; this.t = 0; this.events.push(e); }

  private again() {
    if (this.retry) this.tries++; else if (this.trial) this.trial = false; else if (this.round < ROUNDS) this.others();
    if (this.round >= ROUNDS) { this.over = true; this.events.push('over'); return; }
    this.next('gate', 'gate');
    this.s = this.hill.gate; this.y = this.hill.surface(this.s);
    this.speed = this.tilt = this.tiltV = this.wide = this.telemark = this.wobble = this.wind = 0; this.hop = this.hopV = this.flaps = this.drop = this.risen = 0; this.push = null; this.low = this.sunk = 0;
  }

  private run(dt: number, jumped: boolean, rose: boolean) {
    const { hill } = this;
    // Straightening up is part of the push, so it brakes only when the jumper goes on standing.
    if (this.crouch >= this.sunk) { this.sunk = this.crouch; this.sunkT = 0; } else if ((this.sunkT += dt) > RISING) this.sunk = Math.max(this.crouch, this.sunk - 8 * dt);
    this.speed += slideOn(hill, this.s, this.speed, this.sunk) * dt;
    this.s += this.speed * Math.cos(this.hill.angleAt(this.s)) * dt;
    // Whoever pushes off early leaves the track early. With enough track left the skis come down on it again, and catch.
    if (this.hopV || this.hop > 0) {
      this.hopV -= HOP_G * dt; this.hop += this.hopV * dt;
      if (this.hop <= 0 && this.s < 0) { this.crash(); return; }
    }
    this.y = hill.surface(this.s) + this.hop;
    if (rose) this.risen = RISEN * timed(this.toLip);
    if (this.push === null && jumped && this.t > SETTLE) this.kick(this.toLip);
    if (this.s < 0) return;
    this.s = Math.max(this.s, 0.01); this.y = this.hop;
    const a = hill.angleAt(0);
    this.vs = this.speed * Math.cos(a); this.vy = -this.speed * Math.sin(a) + spring(this.hill, this.push ?? this.risen);
    this.airT = 0; this.squatAt = -9; this.nextGust = 1 + this.rnd() * 0.5; this.nextLift = 1.5 + this.rnd() * 0.7; this.updraft = this.soared = this.lifting = 0; this.lunge = false;
    this.next('fly', 'takeoff'); if (this.push !== null) this.pushed();
  }

  private kick(before: number) {
    this.push = timed(before);
    // On the easy level the hop is a longer one, so it still reaches the edge from further away.
    if (before > 0.09) this.hopV = HOP * LEVEL[this.level].early;
    if (this.push < 0.6) this.events.push('early');
  }

  private pushed() { this.weigh(); this.events.push('push'); }
  /** The skis catch on the track: down the in-run, over the edge and on to the snow below. */
  private crash() {
    this.hop = this.hopV = 0; this.y = this.hill.surface(this.s); this.push = 0; this.speed *= 0.6;
    this.last = { short: true, length: 0, quality: 0, telemark: 0, fell: true, notes: [0, 0, 0], points: 0, parts: { tuck: 0, push: 0, balance: 0, air: 0 } };
    this.record(); this.next('slide', 'fall');
  }
  private record() { if (this.trial) return; this.jumps.push(this.last!); this.rivals.forEach((r) => { r.points += r.next?.points ?? 0; }); }

  private fly(dt: number, c: Controls, jumped: boolean, rose: boolean, beat: boolean) {
    const { hill } = this; let pushed = jumped || rose;
    this.airT += dt;
    // The camera is late, so a push just after the lip still counts.
    if (this.push === null) {
      const good = timed(Math.max(0, this.airT - LAG)), lift = (v: number) => { this.vy += spring(this.hill, Math.max(v, this.risen)) - spring(this.hill, this.risen); return Math.max(v, this.risen); };
      if (jumped) { this.push = lift(good); this.pushed(); pushed = false; } // straightening up comes first when a body jumps, so the jump adds what is missing
      else if (rose) { this.risen = lift(RISEN * good); pushed = false; }
      else if (this.airT > 0.6) { this.push = this.risen; if (this.risen) this.pushed(); else { this.weigh(); this.events.push('missed'); } }
    }

    this.nextGust -= dt;
    if (this.nextGust <= 0) {
      this.wind = (this.rnd() < 0.5 ? -1 : 1) * (0.5 + this.rnd() * 0.35 + this.round * 0.15) * (this.trial ? 0.6 : 1) * LEVEL[this.level].wind;
      this.nextGust = 1.5 + this.rnd() * 0.9; this.events.push('gust');
    }
    this.wind *= 1 - Math.min(1, 0.6 * dt);
    // The skis steady themselves a little, so a calm hand is enough and a short lean is a short correction.
    this.tiltV += (this.wind * 3.1 - this.tilt * 0.5 + Math.max(-1, Math.min(1, c.lean + c.bank * 0.6)) * 9 - this.tiltV * 5) * dt;
    this.tilt = Math.max(-1, Math.min(1, this.tilt + this.tiltV * dt));
    if (Math.abs(this.tilt) === 1) this.tiltV = 0;

    // Warm air rising off the hill: whoever reacts is carried further.
    this.updraft = Math.max(0, this.updraft - dt); this.nextLift -= dt;
    if (this.nextLift <= 0 && this.toGround > 1.5) { this.updraft = RISE; this.nextLift = RISE + 1 + this.rnd() * 0.9; this.events.push('updraft'); }
    // Reaching up catches it: a jump, a flap or raised arms. It then carries smoothly, like a hand from below.
    if (this.lifting > 0) { const k = Math.min(dt, this.lifting); this.lifting -= k; this.vy += this.lift * k / LIFTS; }
    const reached = !!c.armsUp && !this.raised; this.raised = !!c.armsUp; // arms held up all the time catch nothing
    if ((pushed || beat || reached) && this.updraft > 0) {
      const late = RISE - this.updraft - FRESH; this.lift = hill.shape.soar * (1 - 0.45 * Math.max(0, late) / (RISE - FRESH)); this.lifting = LIFTS; this.updraft = 0;
      this.gained = carry(hill, { s: this.s, y: this.y, vs: this.vs, vy: this.vy + this.lift, wide: this.wide, airT: this.airT }) - this.forecast(); this.soared += this.gained; this.events.push('soar');
    } else if (beat && this.airT > 0.3) { this.tilt *= 0.68; this.tiltV *= 0.35; this.flaps++; this.events.push('flap'); } // waving the arms steadies, the judges frown
    this.wobble += Math.abs(this.tilt) * dt;

    const down = c.crouch > 0.35 || c.lunge > 0.5;
    if (down) { if (this.squatAt < 0) this.squatAt = this.airT; } else this.squatAt = -9;
    const h = this.y - hill.landing(this.s);
    this.lunge ||= c.lunge > 0.5;
    glide(this, hill, dt, 1 - hill.shape.tip * Math.abs(this.tilt), down);
    this.telemark = h < 5 && down ? Math.min(1, this.telemark + 5 * dt) : Math.max(0, this.telemark - 5 * dt);
    if (this.y <= hill.landing(this.s) && this.airT > 0.2) this.touch();
  }

  /** How long the jump will be if nothing more goes wrong or right. */
  forecast() { return this.phase === 'fly' ? carry(this.hill, this) : 0; }
  /** What the in-run and the push have given, for the verdict afterwards. */
  private weigh() { const { hill } = this; this.start = { best: leap(hill, ideal(hill), 1), fast: leap(hill, this.speed, 1), real: leap(hill, this.speed, this.push ?? 0) }; }
  private start = { best: 0, fast: 0, real: 0 }; private soared = 0;
  /** Metres the last rising air brought. */
  gained = 0;

  private touch() {
    const { hill } = this, { base, meter } = hill.shape;
    this.y = hill.landing(this.s);
    const fell = Math.abs(this.tilt) > 0.72;
    const telemark = fell || this.squatAt < 0 || this.airT - this.squatAt > 1.5 ? 0 : this.lunge || this.airT - this.squatAt < 0.75 ? 1 : 0.5;
    const length = Math.round(hill.measured(this.s) * 2) / 2;
    const shaky = Math.min(4, (this.wobble / Math.max(1, this.airT)) * 7);
    const notes = [0, 1, 2].map(() => {
      const n = (fell ? 9 : 19.5 - shaky - (1 - telemark) * 2.5 - Math.max(0, this.flaps - 3) * 0.2) + (this.rnd() - 0.5) * 1.4;
      return Math.round(Math.max(5, Math.min(20, n)) * 2) / 2;
    }) as Jump['notes'];
    const points = Math.round(Math.max(0, base + (length - hill.k) * meter) + notes[0] + notes[1] + notes[2]);
    if (this.push === null) { this.push = 0; this.weigh(); }
    const { best, fast, real } = this.start, parts = { tuck: fast - best, push: real - fast, air: this.soared, balance: Math.min(0, length - real - this.soared) };
    this.last = { length, quality: this.push, telemark, fell, notes, points, parts };
    this.record();
    this.speed = Math.hypot(this.vs, this.vy);
    this.telemark = telemark;
    this.next('slide', fell ? 'fall' : 'land');
  }

  private slide(dt: number) {
    this.coast(dt);
    if (this.t > 1) this.telemark = Math.max(0, this.telemark - 2 * dt);
    if (this.t > (this.last!.fell ? 3.8 : 2.8)) this.next('scores', 'scores');
  }

  private drop = 0;
  /** Down the hill and to a stop on the flat. */
  private coast(dt: number) {
    this.tilt *= 1 - Math.min(1, 5 * dt);
    this.s += this.speed * Math.cos(this.hill.angleAt(this.s)) * dt;
    const snow = this.hill.surface(this.s); this.drop = this.y > snow + 0.05 && this.s > 0 ? this.drop - GRAVITY * dt : -this.speed * Math.sin(this.hill.angleAt(this.s));
    this.y = this.s > 0 ? Math.max(snow, this.y + this.drop * dt) : snow;
    const brake = this.last!.fell ? 9.5 : this.s > this.hill.shape.out[0] + 56 ? 11 : 0.5;
    this.speed = Math.max(0, this.speed + (GRAVITY * Math.sin(this.hill.angleAt(this.s)) * 0.5 - brake) * dt);
  }
}

/** Somebody else's jump: the same rules, played with a given skill from 0 to 1. */
export class RivalJump extends JumpSim {
  private dice; private when; private balance; private lands; private c = { lean: 0, crouch: 0, jumps: 0, armsWide: false, flaps: 0, bank: 0, lunge: 0 }; private catches = false; private was = 0;
  constructor(seed: number, hill: Hill, round: number, skill: number) {
    super(seed, hill, round); this.dice = mulberry(seed + 99); const miss = (1 - skill) * (0.25 + this.dice() * 0.75);
    this.when = 0.02 + miss * 0.3; this.balance = 0.5 + skill * 1.6; this.lands = this.dice() < skill + 0.1; this.skill = skill;
  }
  private skill;
  override step(dt: number) {
    const { c } = this, p = this.phase;
    c.crouch = p === 'gate' ? 1 : p === 'run' && this.toLip > this.when ? 0.3 + this.skill * 0.32 : 0; c.lean = 0;
    if (p === 'run' && this.toLip <= this.when && !c.jumps) c.jumps = 1;
    if (p === 'fly') {
      c.lean = Math.max(-1, Math.min(1, -this.tilt * this.balance));
      if (this.updraft > this.was) this.catches = this.dice() < this.skill * 0.9; this.was = this.updraft;
      if (this.catches && this.updraft > 0 && this.updraft < RISE - 0.5) { c.jumps++; this.catches = false; }
      if (this.lands && this.toGround < 0.5) c.crouch = 1;
    }
    super.step(dt, c);
  }
}
