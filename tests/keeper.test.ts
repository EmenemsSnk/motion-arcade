import { describe, expect, it } from 'vitest';
import { Controls, GOAL, KeeperEvent, KeeperSim, RIVALS } from '../src/games/last-chance-keeper/sim';

const rest = (): Controls => ({ handL: { x: -0.8, y: -1.6 }, handR: { x: 0.8, y: -1.6 }, chest: { x: 0, y: 0 } });

/** A person: sees the ball, thinks for `react` seconds, and then moves both hands and the body at a human speed. */
function match(seed: number, react: number, speed = 5) {
  const s = new KeeperSim(seed), c = rest(), events: KeeperEvent[] = []; let n = 0;
  c.handL = { x: -0.5, y: -0.4 }; c.handR = { x: 0.5, y: -0.4 };
  while (s.phase !== 'over' && n++ < 60 * 600) {
    const go = s.phase === 'flight' && s.t > react, aim = go ? s.shot!.target : { x: 0, y: 1 };
    const chest = go ? Math.max(-0.75, Math.min(0.75, aim.x / 3)) : 0, y = (aim.y - 1.3) / 0.7, d = (speed / 60);
    const to = (h: { x: number; y: number }, x: number, y: number) => { const dx = x - h.x, dy = y - h.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, d / l); h.x += dx * k; h.y += dy * k; };
    to(c.chest, chest, 0);
    const hx = (aim.x - c.chest.x * 0.95) / 1.05;
    if (!go || Math.abs(aim.x) < 1.2) { to(c.handL, hx - 0.25, y); to(c.handR, hx + 0.25, y); } else to(aim.x < 0 ? c.handL : c.handR, hx, y);
    s.step(1 / 60, c); events.push(...s.events.splice(0));
  }
  return { s, events };
}

describe('Last Chance Keeper', () => {
  it('a quick player with camera delay beats all four rivals', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { s, events } = match(seed, 0.35);
      expect(s.phase).toBe('over'); expect(s.won).toBe(true); expect(s.tally.length).toBe(4); expect(events.filter((e) => e === 'won').length).toBe(4);
    }
  });
  it('a slow player usually gets stuck later, a sleeping one early', () => {
    const far = (react: number) => { let sum = 0; for (let seed = 1; seed <= 12; seed++) sum += match(seed, react).s.rival; return sum / 12; };
    const slow = far(0.85), asleep = far(9);
    expect(asleep).toBeLessThan(0.5); expect(slow).toBeGreaterThan(asleep); expect(slow).toBeLessThan(2.5);
  });
  it('gives one second chance', () => {
    const { s, events } = match(3, 9);
    expect(events.filter((e) => e === 'again').length).toBe(1); expect(events.at(-1)).toBe('over'); expect(s.won).toBe(false);
  });
  it('every shot is on target and starts and ends where it should', () => {
    const s = new KeeperSim(5), seen: number[] = [];
    let n = 0;
    while (s.phase !== 'over' && n++ < 60 * 600) {
      s.step(1 / 60, rest());
      if (s.phase === 'aim' && s.t === 0) {
        const { target } = s.shot!, end = s.path(1);
        expect(Math.abs(target.x)).toBeLessThan(GOAL.half); expect(target.y).toBeLessThan(GOAL.height); expect(end.x).toBeCloseTo(target.x); expect(end.y).toBeCloseTo(target.y); seen.push(target.x);
      }
    }
    expect(seen.length).toBeGreaterThan(5); expect(Math.min(...seen)).toBeLessThan(0); expect(Math.max(...seen)).toBeGreaterThan(0);
  });
  it('the last rival is the coach', () => expect(RIVALS.map((r) => r.id)).toEqual(['halina', 'robot', 'alien', 'coach']));
});
