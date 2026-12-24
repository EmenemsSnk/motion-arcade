import { describe, expect, it } from 'vitest';
import { Controls, Sim } from '../src/games/yeti-run/sim';

const none: Controls = { lean: 0, crouch: 0, jumps: 0, armsUp: false, armsWide: false, oneArmUp: false };

/** Sees 40 m ahead and reacts `lag` seconds late, like a player behind a camera. */
export function bot(s: Sim, state: { jumps: number; armed?: unknown }, opts = { throws: true }): Controls {
  const c = { ...none, jumps: state.jumps };
  let goal = 0;
  const ahead = s.items.filter((o) => !o.passed && o.d > s.d && o.d < s.d + 34);
  const hard = ahead.filter((o) => o.kind === 'tree' || o.kind === 'rock' || o.kind === 'sheep');
  const near = hard.filter((o) => o.d < (hard[0]?.d ?? 0) + 6);
  let best = 1e9;
  for (let x = -8; x <= 8; x += 0.5) {
    const clear = near.reduce((a, o) => Math.min(a, Math.abs(x - (o.x + o.v * (o.d - s.d) / s.speed))), 9);
    const treat = ahead.find((o) => o.kind === 'cheese' || o.kind === 'ramp');
    const cost = (clear < 2 ? (2 - clear) * 100 : 0) + Math.abs(x - s.x) + (treat ? Math.abs(x - treat.x) * 0.8 : Math.abs(x) * 0.2);
    if (cost < best) { best = cost; goal = x; }
  }
  c.lean = Math.max(-1, Math.min(1, (goal - s.x) * 0.5));
  for (const o of ahead) {
    const eta = (o.d - s.d) / s.speed;
    if (o.kind === 'log' && eta < 0.42 && state.armed !== o) { state.armed = o; c.jumps = ++state.jumps; }
    if (o.kind === 'arch' && eta < 0.5) c.crouch = 1;
  }
  c.armsUp = s.air && s.h > 0.5;
  c.oneArmUp = opts.throws && !s.air && s.cheese >= 5 && s.gap < 25;
  return c;
}

const play = (seed: number, drive: (s: Sim) => Controls) => {
  const s = new Sim(seed);
  while (!s.over && s.t < 300) s.step(1 / 60, drive(s));
  return s;
};

describe('Yeti Run', () => {
  it('every seed can be finished by a decent player', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = { jumps: 0 };
      const s = play(seed, (x) => bot(x, st));
      if (seed < 6) console.log(seed, s.over, 't', s.t.toFixed(0), 'gap', s.gap.toFixed(0), 'crashes', s.crashes, 'cheese', s.cheese, 'tricks', s.tricks, 'total', s.total);
      expect(s.over, `seed ${seed}`).toBe('finish');
      expect(s.crashes, `seed ${seed}`).toBeLessThanOrEqual(2);
    }
  });
  it('standing still loses', () => {
    const s = play(7, () => none);
    console.log('idle', s.over, s.t.toFixed(0), s.d.toFixed(0));
    expect(s.over).toBe('caught');
  });
  it('a throw buys distance and costs cheese', () => {
    const s = new Sim(1);
    s.cheese = 6; s.t = 5;
    const before = s.gap;
    for (let i = 0; i < 100; i++) s.step(1 / 60, { ...none, oneArmUp: true });
    expect(s.cheese).toBe(1); expect(s.gap).toBeGreaterThan(before + 6);
  });
});
