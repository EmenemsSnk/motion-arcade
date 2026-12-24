import { describe, expect, it } from 'vitest';
import { bot, none } from '../dev/bot';
import { Controls, Sim } from '../src/games/yeti-run/sim';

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
  it('steering over a cliff costs distance but not the run', () => {
    const s = new Sim(3), st = { jumps: 0 };
    while (s.d < 570) s.step(1 / 60, bot(s, st));
    const gap = s.gap;
    while (!s.falls && s.t < 200) s.step(1 / 60, { ...none, lean: -1 });
    expect(s.falls).toBe(1);
    while (s.fallT > 0) s.step(1 / 60, none);
    expect(Math.abs(s.x)).toBeLessThan(5); expect(s.gap).toBeLessThan(gap - 5); expect(s.over).toBeNull();
  });
  it('steering into the forest is a crash', () => {
    const s = new Sim(3);
    while (s.d < 150 && !s.crashes) s.step(1 / 60, { ...none, lean: 1 });
    expect(s.crashes).toBe(1); expect(s.falls).toBe(0);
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
