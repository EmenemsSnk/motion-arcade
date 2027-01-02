import type { Motion } from '../../engine/motion';
import type { Level } from '../level';
import { CRACK, HALF_WIDTH, Item, KICKER, KICKER_W, RAIL, RAIL_H, ROUTES, buildCourse, kick, kicker, kickerSize, mulberry, netted } from './course';

/** half = 180 (lands riding backwards), spin = 360. */
export type Trick = 'flip' | 'spin' | 'half' | 'grab';
export type SimEvent =
  | { type: 'cheese' | 'land' | 'jump' | 'ramp' | 'throw' | 'near' | 'finish' | 'caught' | 'yeti-close' | 'fall' | 'back' }
  | { type: 'crash'; by: Hit }
  | { type: 'trick'; name: Trick; points: number }
  | { type: 'rail' }
  /** How well the jump off a kicker was timed: 0 = ridden straight over, 1 = right at the edge. */
  | { type: 'pop'; timed: number; early: boolean }
  /** The board caught on a log or the head on a branch: a moment later it is a crash, unless the move still comes. */
  | { type: 'trip' }
  | { type: 'railed'; points: number }
  | { type: 'chase' | 'chase-end'; clean: boolean }
  /** The Yeti draws back to strike / the rider got away / the paw landed. */
  | { type: 'warn'; side: Side }
  | { type: 'swiped'; side: Side; lost: number }
  | { type: 'dodge'; side: Side; points: number }
  /** A snowball is on its way / it landed beside the rider. One that hits is a crash. */
  | { type: 'lob' }
  | { type: 'splash'; points: number };

/** What a rider can crash into. A drift is the deep snow beside the piste where there is no net. */
export type Hit = Item['kind'] | 'drift' | 'snowball' | 'net';
/** Where a blow comes from: the left, the right, or over the top. */
export type Side = -1 | 0 | 1;
/** A snowball in the air: it comes down at `d`, `x` just when the rider gets there. `from` is where the rider was when it was thrown. */
export interface Lob { d: number; x: number; from: number; t: number; time: number }
/** The scene where the Yeti runs beside the rider and lashes out. */
export interface Chase {
  phase: 'enter' | 'warn' | 'strike' | 'rest' | 'exit';
  /** Seconds in this phase and its length. */
  t: number; time: number;
  side: Side;
  /** The side he runs on. */
  stand: -1 | 1;
  /** Blows still to come, and what happened so far. */
  left: number; dodged: number; hit: number;
  /** The player has made the right move for this blow. */
  safe: boolean;
  /** The lead the rider has once it is over. */
  lead: number;
  /** Where the rider was when the warning came. */
  x0: number;
}

export type Controls = Pick<Motion, 'lean' | 'crouch' | 'jumps' | 'hops' | 'turn' | 'turns' | 'turnDir' | 'armsUp' | 'armsWide' | 'oneArmUp'>;

/** Added to, or multiplied with, what the route says. */
const LEVEL: Record<Level, { yeti: number; mercy: number; warn: number; rest: number; swipe: number; gap: number }> = {
  easy: { yeti: -0.5, mercy: 0.1, warn: 1.25, rest: 1.5, swipe: 0.5, gap: 8 }, normal: { yeti: 0, mercy: 0, warn: 1, rest: 1, swipe: 1, gap: 0 }, hard: { yeti: 0.25, mercy: -0.06, warn: 0.85, rest: 0.7, swipe: 1.5, gap: -5 },
};
const GRAVITY = 13;
const JUMP = 6.4;
/** What a deep crouch takes off the steering: fast, but only good for a straight line. */
const TUCKED = 7;
/** Seconds of deep crouch the legs can take before the speed it gives fades, and how long they rest afterwards. */
const LEGS = 5, LEGS_REST = 4;
/** In the lesson the Yeti stays back, but he does not wait for ever. */
const PATIENCE = 60;
/** A jump this many seconds behind the edge of a kicker still counts for it. */
const LIP_LATE = 0.3;
const FALL_TIME = 1.7;
const TRICK_TIME = 0.72;
const PRIZE: Record<Trick, number> = { flip: 200, spin: 250, half: 120, grab: 100 };
export const THROW_COST = 5;
/** Nobody gets caught while still learning the moves. */
const LESSON_END = 420;
/** Closer than this he uses his paws, further away he throws snowballs. The distance on the screen is always the real one. */
export const NEAR = 10;
/** How wide a snowball lands, what a miss is worth, how long between two on open snow and how far a hit lets him come. */
export const SPLAT = 1.5; const LOB_POINTS = 100, LOB_LEAD = 4, LAUGH = 6, PAW_REST = 3;
/** Seconds it takes to get out of a net. */
const TANGLE = 1.25;
/** A chase: how long he needs to come alongside, how close he runs, a blow, the breather after it and falling back. */
const ENTER = 1.3, BESIDE = 2.6, STRIKE = 0.45, REST = 0.55, EXIT = 1.2;
/** How long before a blow the right move starts to count. */
const EARLY = 0.5;
const DODGE = 150, DODGE_LEAD = 5, CLEAN = 200;

/** Rules of Yeti Run. No rendering here, so a bot can play it in tests. */
export class Sim {
  items: Item[];
  t = 0;
  d = 0; x = 0; h = 0;
  vx = 0; vh = 0;
  speed = 9;
  air = false;
  crouch = 0; lean = 0;
  gap: number;
  /** Points from the best single jump, and rails ridden. */
  bestAir = 0; rails = 0; private airPoints = 0;
  cheese = 0; score = 0; tricks = 0; crashes = 0;
  crashT = 0; safeT = 0; boostT = 0; yetiEatT = 0;
  /** Counts down while the rider tumbles into the valley. */
  fallT = 0; falls = 0;
  trick: { name: Trick; p: number; dir: number; time: number; back?: boolean } | null = null;
  /** Riding backwards after a 180. */
  backwards = false;
  /** The rail being ridden. */
  rail: Item | null = null;
  private railT = 0; private offT = 0; private tuckT = 0; private grabbed = false;
  private turnSeen = -1; private turnAgo = 9; private bigAir = false;
  chase: Chase | null = null;
  /** The snowball in the air, and how many more he means to throw. */
  lob: Lob | null = null; private volley = 0; private lobCd = 0; private pawCd = 0; private pelted = false; private fellAt = 0;
  /** Dodged and failed blows in the whole run. */
  dodges = 0; swipes = 0;
  /** Counts down while the rider staggers from a blow. */
  stunT = 0;
  private zone = 0; private rnd: () => number;
  over: 'finish' | 'caught' | null = null;
  events: SimEvent[] = [];
  private combo = 0;
  private armHold = 0;
  private throwCd = 0;
  private jumpSeen = -1; private hopSeen = -1;
  private jumpAgo = 9;
  /** Seconds since the last jump was asked for, used up or not; seconds since the lip of a kicker, its speed upwards, and how well timed the jump was. */
  private askedAgo = 9; private lipAgo = 9; private lipUp = 0; private timed = 0;
  private wasClose = false;
  private from = 0;
  private late: { o: Item; t: number } | null = null;
  /** The kicker being ridden up, the rail just left on purpose, and the crevasse fallen into. */
  private onRamp: Item | null = null; private offRail: Item | null = null; private hopped: Item | null = null; private hole: Item | null = null;
  private told = true;
  private tell(early: boolean) { if (this.told) return; this.told = true; this.events.push({ type: 'pop', timed: this.timed, early }); }
  /** What the rider is stuck on right now. */
  get stuck() { return this.late?.o.kind ?? null; }

  /** What the level changes: the Yeti and how much is forgiven, never the course. */
  private readonly rules;
  constructor(seed = 7, readonly route = ROUTES.forest, readonly level: Level = 'normal') {
    this.items = buildCourse(seed, route); const r = route.shape, k = LEVEL[level];
    this.rules = { yeti: r.yeti + k.yeti, mercy: r.mercy + k.mercy, warn: r.warn * k.warn, rest: r.rest * k.rest, swipe: r.swipe * k.swipe }; this.gap = r.gap + k.gap;
     this.rnd = mulberry(seed * 31 + 5); }

  get progress() { return Math.min(1, this.d / this.route.length); }
  private burn = 0;
  /** 0..1: how much of the speed of a crouch is gone. */
  get tired() { return Math.max(0, this.burn - 0.6) / 0.4; }
  get yetiD() { return this.d - this.gap; }

  step(dt: number, c: Controls) {
    if (this.over) return;
    this.t += dt;
    for (const k of ['crashT', 'safeT', 'boostT', 'yetiEatT', 'throwCd', 'stunT', 'lobCd', 'pawCd'] as const) this[k] = Math.max(0, this[k] - dt);
    if (this.jumpSeen < 0) this.jumpSeen = c.jumps;
    if (this.hopSeen < 0) this.hopSeen = c.hops;
    // With a log right ahead any push upwards means a jump: no need to wait and see how high it gets.
    // So it does on a kicker and just behind its edge.
    const climbing = this.climbing, wantsJump = c.jumps !== this.jumpSeen || (c.hops !== this.hopSeen && (climbing || this.lipAgo < LIP_LATE)) || (c.hops !== this.hopSeen && !this.air && (this.late && this.late.o.kind !== 'arch' || this.logIn() < 0.75));
    this.hopSeen = c.hops;
    this.jumpSeen = c.jumps;
    this.jumpAgo = wantsJump ? 0 : this.jumpAgo + dt; this.askedAgo = wantsJump ? 0 : this.askedAgo + dt; this.lipAgo += dt;
    if (this.lipAgo >= LIP_LATE) this.tell(false); // nobody jumped
    if (wantsJump && this.air && this.lipAgo < LIP_LATE) { // the camera is late, so a jump just behind the edge still lifts
      const good = 1 - Math.max(0, this.lipAgo - 0.1) * 3; if (good > this.timed) { this.vh += this.lipUp * (good - this.timed); this.timed = good; } this.jumpAgo = 9; this.tell(false);
    }
    if (this.turnSeen < 0) this.turnSeen = c.turns;
    this.turnAgo = c.turns !== this.turnSeen ? 0 : this.turnAgo + dt;
    this.turnSeen = c.turns;
    const down = this.crashT > 0;
    this.lean = down ? 0 : c.lean;
    this.crouch = down ? 0 : c.crouch;

    if (this.fallT > 0) { this.falling(dt); return; }

    // Speed. Crouching is fast for a while: then the legs burn.
    this.burn = Math.min(1, Math.max(0, this.burn + (this.crouch > 0.35 && !this.air ? dt / LEGS : -dt / LEGS_REST)));
    const { shape } = this.route, base = shape.speed + shape.gain * this.progress;
    const off = Math.abs(this.x) > HALF_WIDTH;
    const target = down ? (this.tangled ? 0 : 4) : base + (this.air ? 0 : this.crouch * 5 * (1 - 0.9 * this.tired)) + (this.boostT > 0 ? 6 : 0) - (off ? 7 : 0);
    const rate = down ? 5 : target > this.speed ? (this.safeT > 0 ? 2.2 : 1.1) : 0.7;
    this.speed += (target - this.speed) * Math.min(1, rate * dt);
    this.d += this.speed * dt;
    // Nobody rides through a log while the game waits to see if the jump was only late.
    if (this.late) this.d = Math.min(this.d, this.late.o.d + 0.25);

    // At the bottom of a crevasse there is nowhere to go.
    if (this.hole) { if (this.crashT > 0.3) this.d = Math.min(this.d, this.hole.d + CRACK / 2); else this.hole = null; }

    // Steering, with a little push to the outside of bends
    const grip = this.air ? 2.6 : 13;
    // A crash slides on, so the trees can throw the rider back.
    this.vx += (this.lean * (12.5 - Math.max(0, this.crouch - 0.3) * TUCKED) - this.vx) * Math.min(1, (down ? 1.5 : grip) * dt);
    this.x += (this.vx - this.route.curvature(this.d) * this.speed * this.speed * 0.45) * dt;
    if (this.chase || this.lob) { // a cushion of snow at the edge, so a big dodge never ends in the trees
      const edge = HALF_WIDTH - 1;
      if (Math.abs(this.x) > edge) { this.x += (Math.sign(this.x) * edge - this.x) * Math.min(1, 8 * dt); if (this.vx * this.x > 0) this.vx = 0; }
    }
    if (this.tangled && !down && this.safeT > 0 && Math.abs(this.x) > HALF_WIDTH - 1) this.x -= Math.sign(this.x) * 5 * dt; // climbs out on the right side
    const side = Math.sign(this.x), out = Math.abs(this.x) - HALF_WIDTH;
    if (out > 1 && this.route.cliff(this.d, side) > 0.5) {
      this.fallT = FALL_TIME; this.falls++; this.crashT = this.boostT = 0; this.trick = null; this.air = false; this.rail = null;
      this.vx = side * Math.min(6, Math.max(4.5, Math.abs(this.vx))); this.events.push({ type: 'fall' });
      return;
    }
    if (out > (netted(this.route, this.d, side) ? 2.1 : 2.6)) { // into the net or the deep snow, and back towards the piste
      const net = netted(this.route, this.d, side); this.x = side * (HALF_WIDTH + (net ? 2.1 : 2.6)); this.vx = -side * 7;
      if (this.safeT === 0) { if (net) this.vx = 0; this.crash(net ? 'net' : 'drift'); }
    }

    if (this.rail) this.grind(dt, c);
    // A turn on the snow is a hop with a 180, even if the hop itself was too small to see.
    // On a kicker both wait for the edge.
    if (climbing && !this.air && this.turnAgo < 0.25) this.turnAgo = 0;
    else if (!this.air && !down && this.turnAgo < 0.25) { this.hopped = this.rail; this.launch(Math.max(4.9, this.jumpAgo < 0.3 ? JUMP : 0)); this.jumpAgo = 9; this.events.push({ type: 'jump' }); }
    // Air. A jump up to 0.25 s before landing still counts.
    if (!this.air && !down && !climbing && this.jumpAgo < 0.25) { this.hopped = this.rail; this.launch(this.leap()); this.events.push({ type: 'jump' }); this.jumpAgo = 9; }
    if (this.air) {
      this.vh -= GRAVITY * dt;
      this.h += this.vh * dt;
      this.runTrick(dt, c);
      const ramp = this.climbing; // coming down on a kicker: on up it from there
      if (ramp && this.vh < 0 && this.h < kicker(ramp.d - this.d, kickerSize(ramp))) { this.air = false; this.h = this.vh = 0; } else if (this.h <= 0) this.land();
    } else if (!this.rail) this.throwCheese(dt, c);

    this.collide(dt);

    if (this.route.shape.free) { if (this.d >= this.route.length) this.end('finish'); return; }
    if (this.chase || this.chaseStarts()) this.runChase(dt, c); else { this.yetiRuns(dt, base); this.snowballs(dt); }

    if (this.gap <= 1.5) { this.gap = 1.5; this.end('caught'); }
    else if (this.d >= this.route.length) { this.score += Math.round(this.gap) * 10; this.end('finish'); }
  }

  private yetiRuns(dt: number, base: number) {
    let ys = base + this.rules.yeti;
    if (this.gap > 45) ys += (this.gap - 45) * 0.12;
    if (this.yetiEatT > 0) ys = 7;
    if (this.t < 2) ys = this.speed;
    // Out of breath when nearly there: it takes another mistake to be caught.
    if (this.gap < 9 && this.safeT === 0) ys -= 2.5;
    if (this.pelted && this.safeT > 0 && this.gap > LAUGH) ys -= 1; // laughs at his own throw
    const was = this.gap; this.gap += (this.speed - ys) * dt;
    // One fall with him well behind never ends the ride: he gets close, and the next mistake is the last.
    if (this.safeT > 0 && this.fellAt > NEAR) this.gap = Math.max(this.gap, Math.min(was, 5));
    if (this.d < LESSON_END && this.t < PATIENCE) this.gap = Math.max(this.gap, 8);
    const close = this.gap < 12;
    if (close && !this.wasClose) this.events.push({ type: 'yeti-close' });
    this.wasClose = this.gap < 16 && (close || this.wasClose);
  }

  /** Metres ahead without anything that asks for a move of its own. */
  private get clear() {
    const o = this.items.slice(this.from, this.from + 60).find((i) => i.kind !== 'cheese' && i.d > this.d - 1 && !i.passed);
    return Math.min(o ? o.d - this.d : 1e9, this.route.cliffIn(this.d), this.route.length - this.d);
  }
  /** Room for one whole blow, and a moment to look at the slope again. */
  private get room() { return this.clear > this.speed * (this.rules.warn + STRIKE + 1.3); }

  private chaseStarts() {
    const z = this.route.shape.chases[this.zone], inside = !!z && this.d >= z.from;
    if (z && this.d > z.to) { this.zone++; return false; }
    if (this.gap > NEAR) { // too far for his paws
      if (inside && !this.volley && !this.lob) { this.volley = z.attacks; this.lobCd = 0; this.zone++; }
      return false;
    }
    if (this.lob || this.pawCd || this.d < LESSON_END || this.safeT || this.crashT || this.fallT || this.rail || this.yetiEatT || this.clear < this.speed * (ENTER + this.rules.warn + STRIKE + 1.3)) return false;
    if (inside) this.zone++;
    this.volley = 0;
    this.chase = { phase: 'enter', t: 0, time: ENTER, side: 0, stand: this.x > 0 ? -1 : 1, left: inside ? z.attacks : 1, dodged: 0, hit: 0, safe: false, lead: this.gap, x0: 0 };
    this.events.push({ type: 'chase', clean: false });
    return true;
  }

  /** He makes up the last few metres to strike: `gap` is where he is now, `lead` what the rider keeps when he drops back. */
  private runChase(dt: number, c: Controls) {
    const k = this.chase!;
    const next = (phase: Chase['phase'], time: number) => { k.phase = phase; k.time = time; k.t = 0; };
    k.t += dt;
    const goal = k.phase === 'exit' ? k.lead : k.phase === 'strike' ? BESIDE - 0.6 : BESIDE;
    this.gap += (goal - this.gap) * Math.min(1, (k.phase === 'enter' ? 3.2 : k.phase === 'exit' ? 2.6 : 8) * dt);
    if (this.yetiEatT > 0 && k.phase !== 'exit') { // bribed
      k.lead += DODGE_LEAD * 2; next('exit', EXIT); this.events.push({ type: 'chase-end', clean: false }); return;
    }
    const striking = k.phase === 'strike' || (k.phase === 'warn' && k.t > k.time - EARLY);
    if (k.side === 0 ? striking && c.crouch >= 0.3 : (striking && c.lean * -k.side > 0.3) || (k.phase === 'warn' || k.phase === 'strike') && (this.x - k.x0) * -k.side > 2.5) k.safe = true;
    if (k.phase === 'strike') {
      // The camera is late, so the move may be too.
      if (k.t >= this.rules.mercy) this.blow(k);
      if (k.t >= k.time) next('rest', REST);
    } else if (k.t < k.time) return;
    else if (k.phase === 'warn') { next('strike', STRIKE); this.judged = false; }
    else if (k.phase === 'exit') { this.gap = k.lead; this.chase = null; this.pawCd = PAW_REST; this.wasClose = this.gap < 16; }
    else if (k.left > 0 && this.room) {
      k.left--; k.safe = false; k.x0 = this.x;
      // Always leaves the wider side of the piste to escape to. The first chase teaches both: one from the side, then one over the top.
      const wide = this.x < -2.5 ? -1 : this.x > 2.5 ? 1 : this.rnd() < 0.5 ? -1 : 1;
      k.side = k.dodged + k.hit > 0 && k.side !== 0 && (this.zone === 1 || this.rnd() < 0.7) ? 0 : wide;
      if (k.side) k.stand = k.side;
      next('warn', this.rules.warn); this.events.push({ type: 'warn', side: k.side });
    } else {
      const clean = k.hit === 0 && k.dodged > 1;
      if (clean) { this.score += CLEAN; k.lead += DODGE_LEAD; }
      next('exit', EXIT); this.events.push({ type: 'chase-end', clean });
    }
  }
  /** From further off he throws snow. Where it will land is marked from the moment it leaves his hand, and the slope is clear there. */
  private snowballs(dt: number) {
    const b = this.lob, { warn } = this.rules;
    if (b) {
      b.t += dt;
      const there = this.d >= b.d; if (!there && b.t < b.time + 0.8) return;
      this.lob = null; this.lobCd = this.volley ? 0.45 : this.rules.rest;
      if (there && Math.abs(this.x - b.x) < SPLAT && this.h < 1.2 && !this.rail && this.safeT === 0) { this.pelted = true; this.crash('snowball'); return; }
      const points = there && this.crashT === 0 ? LOB_POINTS : 0; this.score += points; if (points) { this.gap += LOB_LEAD; this.dodges++; }
      this.events.push({ type: 'splash', points }); return;
    }
    if (this.gap <= NEAR || this.d < LESSON_END || this.lobCd || this.crashT || this.safeT || this.fallT || this.air || this.rail || this.yetiEatT || this.late) return;
    const time = warn + 0.2, len = this.speed * time;
    if (this.clear < len + this.speed * warn * 0.85) { if (this.volley && this.d > (this.route.shape.chases[this.zone - 1]?.to ?? 0)) this.volley = 0; return; }
    this.volley = Math.max(0, this.volley - 1); this.pelted = false;
    this.lob = { d: this.d + len, x: Math.max(1 - HALF_WIDTH, Math.min(HALF_WIDTH - 1, this.x)), from: this.d, t: 0, time }; this.events.push({ type: 'lob' });
  }
  private judged = false;
  /** How long this fall lasts, and whether it is in a net. */
  crashTime = 0.9; private tangled = false;
  private blow(k: Chase) {
    if (this.judged) return;
    this.judged = true;
    if (k.safe) {
      k.dodged++; this.dodges++; k.lead += DODGE_LEAD; const points = DODGE * k.dodged; this.score += points;
      this.events.push({ type: 'dodge', side: k.side, points });
    } else {
      const had = k.lead;
      k.hit++; this.swipes++; k.lead = Math.max(0, k.lead - this.rules.swipe); this.stunT = 0.8; this.speed = Math.max(10, this.speed - 4); this.boostT = 0; this.combo = 0;
      if (!this.air) this.vx = -k.side * 3;
      this.events.push({ type: 'swiped', side: k.side, lost: Math.round(had - k.lead) });
      if (k.lead <= 1.5) { this.gap = 1.5; this.end('caught'); } // he was that close, and that was the last of it
    }
  }

  /** Starts from further down the slope: for the test entries. */
  skipTo(d: number, cheese = 0, gap = this.gap) {
    this.gap = gap;     this.d = d; this.t = 5; this.cheese = cheese; this.speed = this.route.shape.speed + this.route.shape.gain * this.progress;
    for (const o of this.items) if (o.d < d) o.passed = true;
    while (this.route.shape.chases[this.zone] && this.route.shape.chases[this.zone].to < d) this.zone++;
  }

  /** Seconds to the next log. */
  private logIn() {
    const o = this.items.slice(this.from, this.from + 40).find((i) => (i.kind === 'log' || i.kind === 'crack') && !i.passed);
    return o && o.d >= this.d ? (o.d - this.d) / this.speed : 9;
  }

  /** The kicker under the board or right below it. */
  private get climbing(): Item | null {
    const o = this.onRamp; return o && !o.passed && !this.crashT && Math.abs(this.x - o.x) < KICKER_W * kickerSize(o) ? o : null;
  }

  /** A jump made a bit too early goes a bit higher, just enough to clear the log. */
  private leap() {
    const t = this.logIn();
    return t < 1.12 ? Math.max(JUMP, Math.min(7.95, (0.9 + (GRAVITY / 2) * t * t) / t * +(t > 0.6))) : JUMP;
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

  /** Whether this jump is off something or over something, and how often each trick was done without. */
  private staged = false; private stale: Partial<Record<Trick, number>> = {};
  private launch(v: number) { this.staged = v > 8 || !!this.rail || this.logIn() < 1.1; this.air = true; this.rail = null; this.vh = v; this.bigAir = v > 8; this.grabbed = false; this.tuckT = 0; this.h = Math.max(this.h, 0.01); this.combo = this.airPoints = 0; }

  private land() {
    this.h = 0; this.vh = 0; this.air = false; this.trick = null;
    this.events.push({ type: 'land' });
  }

  private grind(dt: number, c: Controls) {
    const r = this.rail!;
    this.x += (r.x - this.x) * Math.min(1, 12 * dt); this.vx = 0; this.h = RAIL_H; this.railT += dt;
    this.offT = Math.abs(c.lean) > 0.75 ? this.offT + dt : 0;
    const end = this.d >= r.d + RAIL;
    if (!end && this.offT < 0.25) return;
    const points = Math.round(Math.min(1, (this.d - r.d) / RAIL) * 15) * 10;
    this.score += points; this.events.push({ type: 'railed', points });
    this.rails++; if (!end) { this.offRail = r; this.vx = Math.sign(c.lean) * 5.5; }
    this.launch(end ? 5.4 : 2);
  }

  private timeLeft() { return (this.vh + Math.sqrt(this.vh * this.vh + 2 * GRAVITY * Math.max(0, this.h))) / GRAVITY; }

  private runTrick(dt: number, c: Controls) {
    if (this.trick) {
      const k = this.trick;
      // Going on past the back and round to the front again makes it a 360.
      if (c.turn > 1.45) k.back = true;
      if (k.name === 'half' && k.back && c.turn < 0.6 && this.timeLeft() > (1 - k.p / 2) * TRICK_TIME) { k.name = 'spin'; k.p /= 2; k.time = TRICK_TIME; }
      k.p += dt / k.time;
      if (k.p >= 1) {
        this.combo++; this.tricks++;
        if (k.name === 'half') this.backwards = !this.backwards;
        // Off a kicker, a rail or over an obstacle a trick always pays; hopping on the spot for it pays less each time.
        const worn = this.staged ? 1 : 0.5 ** (this.stale[k.name] = (this.stale[k.name] ?? -1) + 1), points = Math.round(PRIZE[k.name] * this.combo * worn / 10) * 10;
        this.score += points; if (worn >= 0.5) this.boostT = 1.6; this.airPoints += points; this.bestAir = Math.max(this.bestAir, this.airPoints);
        this.events.push({ type: 'trick', name: this.trick.name, points });
        this.trick = null;
      }
      return;
    }
    const left = this.timeLeft();
    this.tuckT = c.crouch > 0.5 ? this.tuckT + dt : 0;
    if (this.turnAgo < 0.35 && left > 0.3) {
      this.turnAgo = 9; this.trick = { name: 'half', p: 0, dir: c.turnDir, time: Math.min(0.55, left - 0.05) };
    } else if (this.bigAir && !this.grabbed && this.tuckT > 0.15 && left > 0.55) {
      this.grabbed = true; this.trick = { name: 'grab', p: 0, dir: 1, time: 0.5 };
    } else if ((c.armsUp || c.armsWide) && left > TRICK_TIME + 0.03) {
      // Only starts when it can finish, so a trick never ends in a crash.
      this.trick = { name: c.armsUp ? 'flip' : 'spin', p: 0, dir: 1, time: TRICK_TIME };
    }
  }

  private throwCheese(dt: number, c: Controls) {
    this.armHold = c.oneArmUp || c.armsUp ? this.armHold + dt : 0;
    if (this.armHold > 0.25 && !this.route.shape.free && this.cheese >= THROW_COST && this.throwCd === 0 && this.crashT === 0) {
      this.cheese -= THROW_COST; this.throwCd = 2.5; this.yetiEatT = 1.3;
      this.events.push({ type: 'throw' });
    }
  }

  private collide(dt: number) {
    if (this.late) {
      const { o } = this.late; this.late.t -= dt;
      if (o.kind === 'arch' ? this.crouch >= 0.3 : this.air) this.late = null;
      else if (this.late.t <= 0) { this.late = null; if (this.safeT === 0) this.crash(o.kind, o); }
    }
    while (this.from < this.items.length && this.items[this.from].d < this.d - RAIL - 3) this.from++;
    for (let i = this.from; i < this.items.length; i++) {
      const o = this.items[i];
      if (o.d > this.d + 90) break;
      if (o.kind === 'sheep' && o.d - this.d < 80) {
        o.x += o.v * dt;
        if (Math.abs(o.x) > HALF_WIDTH - 1.5) o.v = -Math.sign(o.x) * Math.abs(o.v);
      }
      const dd = this.d - o.d, dx = Math.abs(this.x - o.x);
      if (o.kind === 'rail' && dd > 0) this.beside(o, dd, dx);
      if (o.passed) continue;
      if (o.kind === 'ramp' && dd < 0) this.climb(o, dd, dx);
      if (o.kind === 'cheese') {
        if (Math.abs(dd) < 1.2 && dx < 1.5 && Math.abs(o.h - this.h) < 1.7) {
          o.passed = o.hit = true; this.cheese++; this.score += 10; this.events.push({ type: 'cheese' });
        } else if (dd > 2) o.passed = true;
        continue;
      }
      if (dd < 0) continue;
      if (o.kind === 'crack') { // open for a few metres, so coming down in the middle of it is no good either
        if (dd > CRACK) o.passed = true;
        else if (!this.air && this.safeT === 0) { o.passed = true; this.late = { o, t: this.rules.mercy }; this.events.push({ type: 'trip' }); }
        continue;
      }
      o.passed = true;
      if (o.kind === 'ramp') {
        if (this.onRamp === o && dx < KICKER_W * kickerSize(o) && this.h < kicker(0, kickerSize(o)) + 0.6 && this.crashT === 0) {
          // Jumped a little early is nearly as good, and even far too early is no worse than riding straight over.
          const { free } = this.route.shape, early = this.askedAgo; this.timed = early > 1 ? 0 : Math.max(0.2, Math.min(1, 1 - (early - 0.12) * 1.6));
          if (this.air) this.h = Math.max(0, this.h - kicker(0, kickerSize(o)));
          this.launch(kick(o.v, !!free, this.timed)); this.lipAgo = 0; this.lipUp = kick(o.v, !!free, 1) - kick(o.v, !!free, 0); this.jumpAgo = 9; this.events.push({ type: 'ramp' }); this.told = false; if (early <= 1) this.tell(this.timed < 0.8);
        }
        continue;
      }
      if (o.kind === 'rail') {
        if (this.rail !== o && dx < 1.3 && this.h < 1.7 && this.crashT === 0) this.mount(o);
        continue;
      }
      const hit = o.kind === 'log' ? this.h < 0.55 && !(this.air && this.vh > 0) // already on the way up counts
        : o.kind === 'arch' ? this.crouch < 0.3 && this.h < 2.6
        : o.kind === 'sheep' ? dx < 1.15 && this.h < 1.1
        : o.kind === 'rock' ? dx < 1.35 && this.h < 1.1
        : dx < 1.05 && this.h < 3.5;
      if (hit && this.safeT === 0 && (o.kind === 'log' ? !this.air : o.kind === 'arch' && !this.air)) { this.late = { o, t: this.rules.mercy }; this.events.push({ type: 'trip' }); }
      else if (hit && this.safeT === 0) this.crash(o.kind, o);
      else if (!hit && dx < 2 && (o.kind === 'tree' || o.kind === 'rock') && this.crashT === 0) {
        this.score += 50; this.events.push({ type: 'near' });
      }
    }
  }

  private mount(o: Item) {
    this.rail = o; this.offRail = null; this.railT = this.offT = 0; this.air = false; this.trick = null; this.vh = 0; this.h = RAIL_H; this.events.push({ type: 'rail' });
  }
  /** Next to a rail: it can be jumped onto from the side, but riding into it ends in the snow. */
  private beside(o: Item, dd: number, dx: number) {
    if (this.rail || dd > RAIL || dx > 1.3) return;
    const side = Math.sign(this.x - o.x) || 1, left = RAIL - dd;
    if (this.offRail === o) { if (dx < 0.5 && this.h < 0.4) { this.x = o.x + side * 0.55; this.vx = side * 2.5; } return; } // just hopped off it: down beside it, not in it
    if (this.crashT === 0 && left > 1.5 && (dd < 1.5 ? dx < 1 && this.h < 1.7 : this.air && dx < 1.15 && this.h > 0.35 && this.h < 1.75 && (this.hopped !== o || this.vh < 0))) { this.mount(o); return; }
    if (dx > 0.5 || this.h > RAIL_H) return;
    this.x = o.x + side * 0.55; this.vx = side * 2.5;
    if (this.safeT === 0) this.crash('rail', o);
  }
  /** A kicker is ridden up from its foot. Its sides are walls of snow: they turn the board away. */
  private climb(o: Item, dd: number, dx: number) {
    const k = kickerSize(o), wide = KICKER_W * k;
    if (dd < -KICKER * k || this.onRamp === o || dx >= wide) return;
    if (this.air || dd < -KICKER * k * 0.45) { this.onRamp = o; return; }
    this.x = o.x + (Math.sign(this.x - o.x) || 1) * wide; this.vx = 0;
  }

  private crash(by: Hit, o?: Item) {
    if (o) o.hit = true;
    if (by !== 'snowball') this.pelted = false;
    this.hole = by === 'crack' ? o! : null; this.crashes++;
    if (this.safeT === 0) this.fellAt = this.gap;
    this.tangled = by === 'net'; this.crashTime = this.tangled ? TANGLE : 0.9;
    this.crashT = this.crashTime; this.safeT = 2.4; this.boostT = 0; this.trick = null;
    this.speed = Math.min(this.speed, this.tangled ? 3 : 8);
    this.rail = null;
    if (this.air) this.vh = Math.min(this.vh, 0);
    this.events.push({ type: 'crash', by });
  }
}
