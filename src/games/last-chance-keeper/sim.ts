import { L } from '../../ui/i18n';
import type { Level } from '../level';
import type { Motion, Vec2 } from '../../engine/motion';
import { mulberry } from '../yeti-run/course';

/** Rules of the galactic final. Metres; x to the player's right, y up, z towards the player. The goal line is z = 0. */
export const GOAL = { half: 3.1, height: 2.4 }, PLANE = -0.8, SPOT = -9;
export const SHOTS = 5, NEED = 3;

export interface Vec3 { x: number; y: number; z: number }
export type Who = 'halina' | 'robot' | 'alien' | 'coach';
export interface Rival {
  id: Who; name: string; line: string;
  /** Seconds of flight, first and last shot. */
  flight: [number, number];
  /** Sideways bend in metres. */
  curl: number;
  /** Height of the arc in metres. */
  arc: number;
  /** Seconds from the whistle to the kick. */
  aim: number;
  /** How near a glove has to be to get pulled to the ball: evens out the delay of the camera. */
  help: number;
}
export const RIVALS: Rival[] = [
  { id: 'halina', get name() { return L('Babcia Halina', 'Grandma Halina'); }, get line() { return L('„Łap, wnusiu! Tylko podkręcam.”', '“Catch, sweetie! Just a little spin on it.”'); }, flight: [1.65, 1.4], curl: 1.7, arc: 1, aim: 1.9, help: 0.8 },
  { id: 'robot', name: 'Robot RX-9', get line() { return L('„CEL WYBRANY. PATRZ NA ŚWIATEŁKO.”', '“TARGET LOCKED. WATCH THE LITTLE LIGHT.”'); }, flight: [0.95, 0.74], curl: 0, arc: 0.15, aim: 2.3, help: 0.72 },
  { id: 'alien', get name() { return L('Kosmita', 'The Alien'); }, get line() { return L('„Trzy piłki. Jedna prawdziwa. Pilnuj złotej!”', '“Three balls. One is real. Follow the gold!”'); }, flight: [1.55, 1.35], curl: 0.5, arc: 0.7, aim: 3.4, help: 0.72 },
  { id: 'coach', get name() { return L('Trener', 'The Coach'); }, get line() { return L('„Postawiłem na przeciwników. Nic osobistego.”', '“I bet on the other team. Nothing personal.”'); }, flight: [1.1, 0.88], curl: 1.1, arc: 0.5, aim: 2.1, help: 0.62 },
];

export type Phase = 'opening' | 'intro' | 'aim' | 'flight' | 'after' | 'replay' | 'verdict' | 'over';
export type KeeperEvent = 'opening' | 'intro' | 'whistle' | 'swap' | 'kick' | 'save' | 'goal' | 'replay' | 'won' | 'lost' | 'again' | 'over';
export type Save = 'catch' | 'parry' | 'tips' | 'body';
export type Controls = Pick<Motion, 'handL' | 'handR' | 'chest'>;

export interface Shot {
  target: Vec2; flight: number; curl: number; arc: number;
  /** Where the fakes go. */
  fakes: Vec2[];
  /** Order of the alien's balls on its ring: which place holds the real one before and after each swap. */
  swaps: [number, number][];
  /** The side the coach pretends to aim at. */
  feint: number;
}
export interface Frame { ball: Vec3; left: Vec2; right: Vec2; chest: Vec2 }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** What a level changes: how long the ball flies and how near a glove has to be. */
const LEVEL: Record<Level, { flight: number; help: number }> = { easy: { flight: 1.18, help: 1.15 }, normal: { flight: 1, help: 1 }, hard: { flight: 0.86, help: 0.8 } };
const TAPE = 60;
/** The replay, shot by shot: from and to, in seconds around the touch. It slows right down for the save itself. */
const TAKES = [[-0.75, 0.6], [-0.42, 0.95]], pace = (m: number) => (m > -0.28 && m < 0.12 ? 0.27 : 0.7);
const CATCH = 0.42;
/** Balls that spread out in front of the alien, at fixed places. */
export const RING = [-1.3, 0, 1.3];
const FAKES_GONE = 0.62;

/** Where the player's hand is on the goal plane. Leaning counts extra, so that a real lean becomes a dive. */
export const reach = (hand: Vec2, chest: Vec2): Vec2 => ({
  x: clamp(hand.x * 1.05 + chest.x * 0.95, -GOAL.half - 0.4, GOAL.half + 0.4), y: clamp(1.3 + hand.y * 0.7 + Math.max(0, chest.y) * 0.3, 0.12, GOAL.height + 0.5),
});

export class KeeperSim {
  phase: Phase = 'opening';
  /** Seconds in this phase. */
  t = 0;
  rival = 0;
  /** One entry per shot against the current rival. */
  results: boolean[] = [];
  /** Saves against each rival. */
  tally: number[] = [];
  shot: Shot | null = null;
  ball: Vec3 = { x: 0, y: 0.2, z: SPOT };
  private v: Vec3 = { x: 0, y: 0, z: 0 };
  left: Vec2 = { x: -0.8, y: 0.2 }; right: Vec2 = { x: 0.8, y: 0.2 }; chest: Vec2 = { x: 0, y: 1.3 };
  /** How the last shot was stopped, and by which glove. */
  save: Save | null = null; by: 'left' | 'right' | null = null;
  score = 0; streak = 0; bestStreak = 0; caught = 0;
  /** A second chance: the referee likes sausages. */
  bribe = 1;
  won = false;
  tape: Frame[] = [];
  /** Frame of the tape in which the ball met the gloves. */
  private met = 0;
  /** In the replay: seconds before (negative) or after the ball met the gloves, and which shot is on. */
  moment = 0; take = 0;
  events: KeeperEvent[] = ['opening'];
  private rnd: () => number;
  /** How far the help had moved the gloves at the save; lets go of them gently. */
  private held = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
  private touched = false; private swapped = 0;
  /** How far each glove was from where the ball is going when it was kicked. */
  private from = { left: 0, right: 0 };

  constructor(seed = 1, private quick = false, readonly level: Level = 'normal') { this.rnd = mulberry(seed * 6007 + 11); }

  get who(): Rival { return RIVALS[this.rival]; }
  get saved() { return this.results.filter(Boolean).length; }
  get missed() { return this.results.length - this.saved; }
  /** 0..1 on the way to the gloves. */
  get progress() { return this.phase === 'flight' ? this.t / this.shot!.flight : 0; }
  /** The robot's lamp is on. It gives less and less time. */
  get lamp() { return this.who.id === 'robot' && this.phase === 'aim' && this.t > 0.8 + this.results.length * 0.12; }
  /** Place of the real ball on the alien's ring. */
  slot(swaps = this.swapped) { let at = 1; this.shot?.swaps.slice(0, swaps).forEach(([a, b]) => { at = at === a ? b : at === b ? a : at; }); return at; }
  /** 0..1 through swap number `swapped`, and which places are changing. */
  get swap(): { k: number; a: number; b: number } | null {
    const s = this.shot; if (this.who.id !== 'alien' || this.phase !== 'aim' || !s) return null;
    const u = (this.t - 1.2) / this.swapTime, i = Math.floor(u);
    return u < 0 || i >= s.swaps.length ? null : { k: u - i, a: s.swaps[i][0], b: s.swaps[i][1] };
  }
  private get swapTime() { return 0.52 - this.results.length * 0.03; }
  /** Fakes flicker and are gone before they arrive. */
  get fakes() { return this.who.id === 'alien' && this.phase === 'flight' && this.progress < FAKES_GONE; }

  private go(p: Phase, ...e: KeeperEvent[]) { this.phase = p; this.t = 0; this.events.push(...e); }

  step(dt: number, c: Controls) {
    this.t += dt;
    this.left = reach(c.handL, c.chest); this.right = reach(c.handR, c.chest);
    this.chest = { x: clamp(c.chest.x * 1.5, -2.4, 2.4), y: clamp(1.3 + c.chest.y * 0.55, 0.6, 2) };
    switch (this.phase) {
      case 'opening': if (this.t > (this.quick ? 0.1 : 5)) this.go('intro', 'intro'); break;
      case 'intro': if (this.t > 3) this.aim(); break;
      case 'aim': {
        const s = this.shot!, n = clamp(Math.floor((this.t - 1.2) / this.swapTime), 0, s.swaps.length);
        if (n > this.swapped) { this.swapped = n; this.events.push('swap'); }
        this.ball = { x: this.who.id === 'alien' ? RING[this.slot()] : 0, y: this.who.id === 'alien' ? 1.2 : 0.2, z: SPOT };
        if (this.t > this.who.aim) { const g = this.shot!.target; this.from = { left: Math.hypot(this.left.x - g.x, this.left.y - g.y), right: Math.hypot(this.right.x - g.x, this.right.y - g.y) }; this.touched = false; this.tape = []; this.go('flight', 'kick'); }
        break;
      }
      case 'flight': this.fly(dt); break;
      case 'after':
        for (const g of ['left', 'right'] as const) { const k = this.save ? Math.exp(-this.t * (this.save === 'catch' ? 1.5 : 5)) : 0; this[g].x += this.held[g].x * k; this[g].y += this.held[g].y * k; }
        this.roll(dt); this.record();
        if (this.t > 1.5) {
          // Slow motion for the special ones only, otherwise the match would drag on.
          if (this.save && (this.save === 'tips' || (this.save === 'catch' && this.saved === NEED) || (this.rival === 3 && this.saved === NEED))) { this.take = 0; this.moment = TAKES[0][0]; this.go('replay', 'replay'); }
          else this.next();
        }
        break;
      case 'replay':
        this.moment += dt * pace(this.moment);
        if (this.moment > TAKES[this.take][1]) { if (this.take < TAKES.length - 1) this.moment = TAKES[++this.take][0]; else this.next(); }
        break;
      case 'verdict': if (this.t > 2.8) {
        if (this.saved >= NEED) {
          if (this.rival === RIVALS.length - 1) { this.won = true; this.go('over', 'over'); }
          else { this.rival++; this.results = []; this.go('intro', 'intro'); }
        } else if (this.bribe > 0) { this.bribe--; this.results = []; this.tally.pop(); this.go('intro', 'intro'); }
        else this.go('over', 'over');
      }
    }
  }

  /** Past the opening or the slow motion. */
  skip() { if (this.phase === 'opening') this.go('intro', 'intro'); else if (this.phase === 'replay') this.next(); }

  private get help() { return Math.max(CATCH, this.who.help * LEVEL[this.level].help); }
  private aim() {
    const r = this.who, n = this.results.length, u = n / (SHOTS - 1), side = this.rnd() < 0.5 ? -1 : 1;
    // Closer to the corners with every shot and every rival.
    const wide = clamp(0.75 + this.rnd() * 0.7 + u * 0.75 + this.rival * 0.18, 0.7, GOAL.half - 0.3), target = { x: side * wide, y: 0.35 + this.rnd() * (1.55 + 0.12 * this.rival) };
    const swaps: [number, number][] = [];
    if (r.id === 'alien') for (let i = 0; i < 2 + (n > 2 ? 1 : 0); i++) { const a = Math.floor(this.rnd() * 3); swaps.push([a, (a + 1 + Math.floor(this.rnd() * 2)) % 3]); }
    this.shot = {
      target, flight: (r.flight[0] + (r.flight[1] - r.flight[0]) * u) * LEVEL[this.level].flight, curl: r.curl * (this.rnd() < 0.5 ? -1 : 1) * (0.6 + 0.4 * this.rnd()), arc: r.arc,
      fakes: r.id === 'alien' ? [{ x: -target.x * (0.6 + this.rnd() * 0.5), y: 0.5 + this.rnd() * 1.4 }, { x: (this.rnd() - 0.5) * 1.4, y: 0.5 + this.rnd() * 1.4 }] : [],
      swaps, feint: r.id === 'coach' ? -side : 0,
    };
    this.save = this.by = null; this.swapped = 0; this.go('aim', 'whistle');
  }

  /** The way of the ball, u = 0 at the kick, 1 at the gloves. */
  path(u: number, target = this.shot!.target, from = this.who.id === 'alien' ? RING[this.slot()] : 0): Vec3 {
    const s = this.shot!, y0 = this.who.id === 'alien' ? 1.2 : 0.2, bend = 4 * u * (1 - u);
    return { x: from + (target.x - from) * u + s.curl * (u < 1 ? bend : bend * 0.3), y: Math.max(0.15, y0 + (target.y - y0) * u + s.arc * (u < 1 ? bend : 0)), z: SPOT + (PLANE - SPOT) * u };
  }

  private fly(dt: number) {
    const s = this.shot!, u = this.progress; this.ball = this.path(u);
    const left = s.flight - this.t, near = Math.hypot(this.left.x - s.target.x, this.left.y - s.target.y) < Math.hypot(this.right.x - s.target.x, this.right.y - s.target.y);
    // Help is for hands that go for the ball. Ones just held out have to be in its way.
    // The closer glove, and the other one too if it is close enough for a catch, are drawn to the ball.
    const pull = clamp(1 - left / 0.3, 0, 1), aimed = (g: Vec2, from: number) => {
      const dx = s.target.x - g.x, dy = s.target.y - g.y, d = Math.hypot(dx, dy), help = CATCH + (this.help - CATCH) * clamp((from - d) / 0.3, 0, 1); if (d > help || d < 0.02) return d;
      const k = pull * 0.7; g.x += dx * k; g.y += dy * k; return d;
    };
    const l0 = { ...this.left }, r0 = { ...this.right }, dl = aimed(this.left, this.from.left), dr = aimed(this.right, this.from.right);
    this.held = { left: { x: this.left.x - l0.x, y: this.left.y - l0.y }, right: { x: this.right.x - r0.x, y: this.right.y - r0.y } };
    this.record();
    if (this.ball.z < PLANE - 0.25) return;
    const at = (g: Vec2) => Math.hypot(g.x - this.ball.x, g.y - this.ball.y), best = Math.min(at(this.left), at(this.right));
    if (!this.touched && best < CATCH) {
      this.touched = true; this.by = near ? 'left' : 'right';
      const both = Math.max(at(this.left), at(this.right)) < 0.55;
      this.stop(both ? 'catch' : Math.min(dl, dr) > this.help * 0.72 ? 'tips' : 'parry');
    } else if (!this.touched && this.ball.z > -0.45 && Math.abs(this.ball.x - this.chest.x) < 0.38 && this.ball.y < this.chest.y + 0.35) { this.touched = true; this.stop('body'); }
    else if (this.ball.z > 0.05) {
      const speed = (PLANE - SPOT) / s.flight; this.v = { x: 0, y: 0, z: speed * 0.5 };
      this.results.push(false); this.streak = 0; this.go('after', 'goal');
    }
  }

  private stop(kind: Save) {
    this.save = kind; this.results.push(true); this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak); if (kind === 'catch') this.caught++;
    this.met = this.tape.length; this.score += (kind === 'catch' ? 150 : kind === 'tips' ? 130 : kind === 'body' ? 80 : 100) + (this.streak - 1) * 20 + this.rival * 20;
    const out = Math.sign(this.ball.x) || 1; this.v = kind === 'body' ? { x: 0.5, y: 2.5, z: -4 } : { x: out * (kind === 'tips' ? 5 : 3), y: 3.4, z: kind === 'tips' ? -1.5 : -5 };
    this.go('after', 'save');
  }

  /** The ball after the save or in the net. */
  private roll(dt: number) {
    const b = this.ball, v = this.v;
    if (this.save === 'catch') { b.x += ((this.left.x + this.right.x) / 2 - b.x) * Math.min(1, dt * 14); b.y += ((this.left.y + this.right.y) / 2 - b.y) * Math.min(1, dt * 14); b.z = PLANE; return; }
    v.y -= 9.8 * dt; b.x += v.x * dt; b.y += v.y * dt; b.z += v.z * dt;
    if (b.y < 0.15) { b.y = 0.15; v.y = Math.abs(v.y) * 0.5; v.x *= 0.8; v.z *= 0.8; }
    if (!this.save && b.z > 1.5) { b.z = 1.5; v.z = -0.6; v.x *= 0.3; }
  }

  private record() { this.tape.push({ ball: { ...this.ball }, left: { ...this.left }, right: { ...this.right }, chest: { ...this.chest } }); }

  private next() {
    const done = this.results.length === SHOTS || this.missed > SHOTS - NEED;
    if (!done) { this.aim(); return; }
    this.tally.push(this.saved);
    const ok = this.saved >= NEED; if (ok) this.score += 200;
    this.go('verdict', ok ? 'won' : this.bribe > 0 ? 'again' : 'lost');
  }

  /** Where the ball met the gloves. */
  get met3(): Vec3 { return this.tape[Math.min(this.met, this.tape.length) - 1]?.ball ?? this.ball; }
  /** What the tape shows at that moment. */
  frame(): Frame | null {
    if (!this.tape.length) return null;
    return this.tape[clamp(this.met + Math.floor(this.moment * TAPE), 0, this.tape.length - 1)];
  }
}
