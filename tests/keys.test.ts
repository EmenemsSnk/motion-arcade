import { describe, expect, it } from 'vitest';
import { MotionTracker } from '../src/engine/motion';
import { Puppet, puppetLandmarks } from '../src/engine/keyboardPose';
import { KeyGloves } from '../src/games/last-chance-keeper/keys';
import { KeeperSim } from '../src/games/last-chance-keeper/sim';
import { HILLS } from '../src/games/ski-jump/hill';
import { JumpSim } from '../src/games/ski-jump/sim';
import { ROUTES } from '../src/games/yeti-run/course';
import { Sim } from '../src/games/yeti-run/sim';
import { bot } from '../src/games/yeti-run/bot';

type Key = 'left' | 'right' | 'up' | 'down' | 'space' | 'q' | 'e';
/** Somebody at the keyboard: keys make a skeleton 30 times a second, and the game sees only what the tracker makes of it. */
class Player {
  readonly tracker = new MotionTracker(); private held = new Set<Key>(); private b: Puppet = { lean: 0, crouch: 0, hop: 0, up: 0, wide: 0, one: 0, turn: 0, lunge: 0 }; private hopT = 9; private t = 0; private next = 0;
  constructor() { for (let i = 0; i < 120; i++) this.tick([]); }
  press() { if (this.hopT > 0.5) this.hopT = 0; }
  /** One sixtieth of a second. */
  tick(keys: Key[]) {
    if (keys.includes('space') && !this.held.has('space')) this.hopT = 0;
    this.held = new Set(keys); this.t += 1 / 60; if (this.t < this.next) return this.tracker.motion; this.next += 1 / 30;
    const on = (k: Key) => +this.held.has(k), ease = (k: keyof Puppet, v: number) => { this.b[k] = (this.b[k] ?? 0) + (v - (this.b[k] ?? 0)) * 0.45; };
    ease('lean', on('right') - on('left')); ease('crouch', on('down')); ease('up', on('up')); ease('wide', on('e')); ease('one', on('q'));
    this.hopT += 1 / 30; this.b.hop = this.hopT < 0.45 ? Math.sin(this.hopT / 0.45 * Math.PI) : 0;
    this.tracker.update(puppetLandmarks(this.b), 4 / 3, this.t); return this.tracker.motion;
  }
}

function contest(hill: typeof HILLS[keyof typeof HILLS], seed: number, skilled = true) {
  const s = new JumpSim(seed, hill), p = new Player(); let soars = 0, flips = 0, round = -1, pushed = false, n = 0;
  while (!s.over && n++ < 60 * 400) {
    const keys: Key[] = []; if (s.round !== round) { round = s.round; pushed = false; }
    if (s.phase === 'gate' || (s.phase === 'run' && !pushed)) keys.push('down');
    if (s.phase === 'run' && s.toLip < (skilled ? 0.14 : 0.45)) { pushed = true; keys.push('space'); }
    if (s.phase === 'fly') { if (Math.abs(s.tilt) > 0.18) keys.push(s.tilt > 0 ? 'left' : 'right'); if (skilled && s.updraft > 0.05) keys.push('space'); if (s.toGround < 0.6 && s.t > 1) keys.push('down'); }
    s.step(1 / 60, p.tick(keys)); s.events.splice(0).forEach((e) => { if (e === 'soar') soars++; });
    if (Math.abs(s.tilt) > 2) flips++;
  }
  return { s, soars, flips };
}

describe('the games with a keyboard, from key to result', () => {
  for (const [name, far] of [['big', 125], ['mammoth', 205], ['giant', 400]] as const) it(`ski jumping, ${name}`, () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { s, soars } = contest(HILLS[name], seed), log = `${name} ${seed}: ${s.jumps.map((j) => j.length.toFixed(0) + (j.fell ? 'F' : '')).join(' ')} soars ${soars}`;
      expect(s.over, log).toBe(true); expect(s.jumps.every((j) => !j.fell), log).toBe(true); expect(soars, log).toBeGreaterThan(1); expect(Math.max(...s.jumps.map((j) => j.length)), log).toBeGreaterThan(far);
    }
  });
  it('in goal, where the arrows lead the gloves: a quick player wins, one who never moves is out at once', () => {
    const play = (seed: number, react: number) => {
      const s = new KeeperSim(seed), g = new KeyGloves(); let n = 0;
      while (s.phase !== 'over' && n++ < 60 * 700) {
        const held = new Set<string>(), a = s.shot?.target;
        if (a && s.phase === 'flight' && s.t > react) { if (Math.abs(a.x - g.x) > 0.15) held.add(a.x > g.x ? 'ArrowRight' : 'ArrowLeft'); if (Math.abs(a.y - g.y) > 0.15) held.add(a.y > g.y ? 'ArrowUp' : 'ArrowDown'); }
        s.step(1 / 60, g.step(1 / 60, held, s));
      }
      expect(s.phase).toBe('over'); return s;
    };
    let won = 0, late = 0, still = 0; for (let seed = 1; seed <= 10; seed++) { won += +play(seed, 0.3).won; late += play(seed, 0.6).rival / 10; still += play(seed, 99).rival / 10; }
    expect(won, `won ${won}, late ${late}, still ${still}`).toBeGreaterThan(7); expect(late).toBeLessThan(3); expect(still).toBeLessThan(0.6);
  });
  for (const id of Object.keys(ROUTES) as (keyof typeof ROUTES)[]) it(`Yeti Run, ${id}`, () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = new Sim(seed, ROUTES[id]), p = new Player(), st = { jumps: 0 }; let n = 0, seen = 0, crashes = 0;
      while (!s.over && n++ < 60 * 400) {
        const c = bot(s, st, { throws: false }), keys: Key[] = []; if (c.lean > 0.25) keys.push('right'); if (c.lean < -0.25) keys.push('left'); if (c.crouch > 0.5) keys.push('down'); if (c.armsUp) keys.push('up'); if (c.armsWide) keys.push('e');
        if (st.jumps !== seen) { seen = st.jumps; p.press(); }
        s.step(1 / 60, p.tick(keys)); s.events.splice(0).forEach((e) => { if (String(e) === 'crash') crashes++; });
      }
      expect(s.over, `${id} ${seed}`).toBe('finish'); expect(crashes).toBeLessThan(2);
    }
  });
});
