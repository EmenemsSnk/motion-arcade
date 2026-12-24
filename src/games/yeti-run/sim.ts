import type { Motion } from '../../engine/motion';
import { HALF_WIDTH, Item, LENGTH, buildCourse, cliff, curvature } from './course';

export type SimEvent =
  | { type: 'cheese' | 'land' | 'jump' | 'ramp' | 'throw' | 'near' | 'finish' | 'caught' | 'yeti-close' | 'fall' | 'back' }
  | { type: 'crash'; by: Item['kind'] }
  | { type: 'trick'; name: 'flip' | 'spin'; points: number };

export type Controls = Pick<Motion, 'lean' | 'crouch' | 'jumps' | 'armsUp' | 'armsWide' | 'oneArmUp'>;

const GRAVITY = 13;
const JUMP = 6.4;
const FALL_TIME = 1.7;
const TRICK_TIME = 0.72;
export const THROW_COST = 5;
/** Nobody gets caught while still learning the moves. */
const LESSON_END = 420;

/** Rules of Yeti Run. No rendering here, so a bot can play it in tests. */
export class Sim {
  items: Item[];
  t = 0;
  d = 0; x = 0; h = 0;
  vx = 0; vh = 0;
  speed = 9;
  air = false;
  crouch = 0; lean = 0;
  gap = 30;
  cheese = 0; score = 0; tricks = 0; crashes = 0;
  crashT = 0; safeT = 0; boostT = 0; yetiEatT = 0;
  /** Counts down while the rider tumbles into the valley. */
  fallT = 0; falls = 0;
  trick: { name: 'flip' | 'spin'; p: number } | null = null;
  over: 'finish' | 'caught' | null = null;
  events: SimEvent[] = [];
  private combo = 0;
  private armHold = 0;
  private throwCd = 0;
  private jumpSeen = -1;
  private jumpAgo = 9;
  private wasClose = false;
  private from = 0;

  constructor(seed = 7) { this.items = buildCourse(seed); }

  get progress() { return Math.min(1, this.d / LENGTH); }
  get yetiD() { return this.d - this.gap; }

  step(dt: number, c: Controls) {
    if (this.over) return;
    this.t += dt;
    for (const k of ['crashT', 'safeT', 'boostT', 'yetiEatT', 'throwCd'] as const) this[k] = Math.max(0, this[k] - dt);
    if (this.jumpSeen < 0) this.jumpSeen = c.jumps;
    const wantsJump = c.jumps !== this.jumpSeen;
    this.jumpSeen = c.jumps;
    this.jumpAgo = wantsJump ? 0 : this.jumpAgo + dt;
    const down = this.crashT > 0;
    this.lean = down ? 0 : c.lean;
    this.crouch = down ? 0 : c.crouch;

    if (this.fallT > 0) { this.falling(dt); return; }

    // Speed
    const base = 18.5 + 3.5 * this.progress;
    const off = Math.abs(this.x) > HALF_WIDTH;
    const target = down ? 4 : base + (this.air ? 0 : this.crouch * 5) + (this.boostT > 0 ? 6 : 0) - (off ? 7 : 0);
    const rate = down ? 5 : target > this.speed ? (this.safeT > 0 ? 2.2 : 1.1) : 0.7;
    this.speed += (target - this.speed) * Math.min(1, rate * dt);
    this.d += this.speed * dt;

    // Steering, with a little push to the outside of bends
    const grip = this.air ? 1.6 : 6.5;
    // A crash slides on, so the trees can throw the rider back.
    this.vx += (this.lean * (11.5 - this.crouch * 2.5) - this.vx) * Math.min(1, (down ? 1.5 : grip) * dt);
    this.x += (this.vx - curvature(this.d) * this.speed * this.speed * 0.45) * dt;
    const side = Math.sign(this.x), out = Math.abs(this.x) - HALF_WIDTH;
    if (out > 1 && cliff(this.d, side) > 0.5) {
      this.fallT = FALL_TIME; this.falls++; this.crashT = this.boostT = 0; this.trick = null; this.air = false;
      this.vx = side * Math.min(6, Math.max(4.5, Math.abs(this.vx))); this.events.push({ type: 'fall' });
      return;
    }
    if (out > 2.6) { // into the trees, which throw the rider back towards the piste
      this.x = side * (HALF_WIDTH + 2.6); this.vx = -side * 7;
      if (this.safeT === 0) this.crash({ kind: 'tree', d: this.d, x: this.x, h: 0, v: 0, seed: 0 });
    }

    // Air. A jump up to 0.25 s before landing still counts.
    if (!this.air && !down && this.jumpAgo < 0.25) { this.launch(JUMP); this.events.push({ type: 'jump' }); this.jumpAgo = 9; }
    if (this.air) {
      this.vh -= GRAVITY * dt;
      this.h += this.vh * dt;
      this.runTrick(dt, c);
      if (this.h <= 0) this.land();
    } else this.throwCheese(dt, c);

    this.collide(dt);

    // The Yeti
    let ys = base + 0.9;
    if (this.gap > 45) ys += (this.gap - 45) * 0.12;
    if (this.yetiEatT > 0) ys = 7;
    if (this.t < 2) ys = this.speed;
    // Out of breath when nearly there: it takes another mistake to be caught.
    if (this.gap < 9 && this.safeT === 0) ys -= 2.5;
    this.gap += (this.speed - ys) * dt;
    if (this.d < LESSON_END) this.gap = Math.max(this.gap, 8);
    const close = this.gap < 12;
    if (close && !this.wasClose) this.events.push({ type: 'yeti-close' });
    this.wasClose = this.gap < 16 && (close || this.wasClose);

    if (this.gap <= 1.5) { this.gap = 1.5; this.end('caught'); }
    else if (this.d >= LENGTH) { this.score += Math.round(this.gap) * 10; this.end('finish'); }
  }

  /** Over the edge. The Yeti stops to laugh, so it costs a good part of the lead but not the run. */
  private falling(dt: number) {
    const side = Math.sign(this.x);
    this.fallT -= dt; this.h = 0; this.speed += (5 - this.speed) * Math.min(1, 3 * dt);
    this.d += this.speed * dt; this.x += this.vx * dt;
    this.gap = Math.max(Math.min(this.gap, 6), this.gap - 7 * dt);
    if (this.fallT > 0) return;
    this.fallT = 0; this.x = side * 3.5; this.vx = 0; this.h = 2.6; this.vh = 0; this.air = true; this.speed = 13; this.safeT = 3;
    while (this.from < this.items.length && this.items[this.from].d < this.d) this.items[this.from++].passed = true;
    this.events.push({ type: 'back' });
  }

  /** Points shown to the player: distance plus everything earned. */
  get total() { return Math.floor(this.d) + this.score; }

  private end(how: 'finish' | 'caught') { this.over = how; this.events.push({ type: how }); }

  private launch(v: number) { this.air = true; this.vh = v; this.h = Math.max(this.h, 0.01); this.combo = 0; }

  private land() {
    this.h = 0; this.vh = 0; this.air = false; this.trick = null;
    this.events.push({ type: 'land' });
  }

  private timeLeft() { return (this.vh + Math.sqrt(this.vh * this.vh + 2 * GRAVITY * Math.max(0, this.h))) / GRAVITY; }

  private runTrick(dt: number, c: Controls) {
    if (this.trick) {
      this.trick.p += dt / TRICK_TIME;
      if (this.trick.p >= 1) {
        this.combo++; this.tricks++;
        const points = 200 * this.combo;
        this.score += points; this.boostT = 1.6;
        this.events.push({ type: 'trick', name: this.trick.name, points });
        this.trick = null;
      }
    } else if ((c.armsUp || c.armsWide) && this.timeLeft() > TRICK_TIME + 0.03) {
      // Only starts when it can finish, so a trick never ends in a crash.
      this.trick = { name: c.armsUp ? 'flip' : 'spin', p: 0 };
    }
  }

  private throwCheese(dt: number, c: Controls) {
    this.armHold = c.oneArmUp || c.armsUp ? this.armHold + dt : 0;
    if (this.armHold > 0.25 && this.cheese >= THROW_COST && this.throwCd === 0 && this.crashT === 0) {
      this.cheese -= THROW_COST; this.throwCd = 2.5; this.yetiEatT = 1.3;
      this.events.push({ type: 'throw' });
    }
  }

  private collide(dt: number) {
    while (this.from < this.items.length && this.items[this.from].d < this.d - 12) this.from++;
    for (let i = this.from; i < this.items.length; i++) {
      const o = this.items[i];
      if (o.d > this.d + 90) break;
      if (o.kind === 'sheep' && o.d - this.d < 80) {
        o.x += o.v * dt;
        if (Math.abs(o.x) > 7) o.v = -Math.sign(o.x) * Math.abs(o.v);
      }
      if (o.passed) continue;
      const dd = this.d - o.d, dx = Math.abs(this.x - o.x);
      if (o.kind === 'cheese') {
        if (Math.abs(dd) < 1.2 && dx < 1.5 && Math.abs(o.h - this.h) < 1.7) {
          o.passed = o.hit = true; this.cheese++; this.score += 10; this.events.push({ type: 'cheese' });
        } else if (dd > 2) o.passed = true;
        continue;
      }
      if (dd < 0) continue;
      o.passed = true;
      if (o.kind === 'ramp') {
        if (dx < 1.9 && this.h < 0.6 && this.crashT === 0) {
          this.launch(this.jumpAgo < 0.4 ? 11 : 9.6); this.jumpAgo = 9; this.events.push({ type: 'ramp' });
        }
        continue;
      }
      const hit = o.kind === 'log' ? this.h < 0.55
        : o.kind === 'arch' ? this.crouch < 0.3 && this.h < 2.6
        : o.kind === 'sheep' ? dx < 1.15 && this.h < 1.1
        : o.kind === 'rock' ? dx < 1.35 && this.h < 1.1
        : dx < 1.05 && this.h < 3.5;
      if (hit && this.safeT === 0) this.crash(o);
      else if (!hit && dx < 2 && (o.kind === 'tree' || o.kind === 'rock') && this.crashT === 0) {
        this.score += 50; this.events.push({ type: 'near' });
      }
    }
  }

  private crash(o: Item) {
    o.hit = true; this.crashes++;
    this.crashT = 0.9; this.safeT = 2.4; this.boostT = 0; this.trick = null;
    this.speed = Math.min(this.speed, 8);
    if (this.air) this.vh = Math.min(this.vh, 0);
    this.events.push({ type: 'crash', by: o.kind });
  }
}
