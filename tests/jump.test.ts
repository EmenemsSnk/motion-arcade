import { describe, expect, it } from 'vitest';
import { Controls, JumpSim } from '../src/games/ski-jump/sim';

const none: Controls = { lean: 0, crouch: 0, jumps: 0, armsWide: false };
interface Skill { when: number; arms: boolean; balance: boolean; telemark: boolean }

function contest(seed: number, k: Skill | null) {
  const s = new JumpSim(seed); let jumps = 0, round = -1, pushed = false;
  for (let i = 0; i < 60 * 300 && !s.over; i++) {
    const c = { ...none, jumps };
    if (k) {
      if (s.round !== round) { round = s.round; pushed = false; }
      if (s.phase === 'gate' || (s.phase === 'run' && s.toLip > k.when)) c.crouch = 1;
      if (s.phase === 'run' && s.toLip <= k.when && !pushed) { pushed = true; c.jumps = ++jumps; }
      if (s.phase === 'fly') { c.armsWide = k.arms; if (k.balance) c.lean = Math.max(-1, Math.min(1, -s.tilt * 2.2)); if (k.telemark && s.height < 3 && s.t > 1.5) c.crouch = 1; }
    } else if (s.phase === 'gate') c.crouch = 1;
    s.step(1 / 60, c);
  }
  return s;
}

describe('Ski jumping', () => {
  const good = { when: 0.05, arms: true, balance: true, telemark: true };
  it('a good jumper wins, a decent one is in the middle, a passive one comes last', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const a = contest(seed, good), b = contest(seed, { when: 0.32, arms: true, balance: true, telemark: false }), c = contest(seed, null);
      expect(a.over && b.over && c.over).toBe(true);
      expect(a.table.findIndex((r) => r.you)).toBeLessThanOrEqual(1);
      expect(b.total).toBeLessThan(a.total); expect(c.total).toBeLessThan(b.total);
      expect(c.table.findIndex((r) => r.you)).toBe(5);
      expect(Math.max(...a.jumps.map((j) => j.length))).toBeLessThan(150);
    }
  });
  it('a push the camera reports 0.13 s late is as good as a perfect one', () => {
    const run = (late: number) => {
      const s = new JumpSim(2); let j = 0, t = 0;
      while (s.phase === 'gate' || s.phase === 'run' || (s.phase === 'fly' && t < 1)) {
        const lip = s.phase === 'fly' ? -t : s.toLip;
        s.step(1 / 60, { ...none, crouch: s.phase === 'gate' || lip > 0.5 ? 1 : 0.3, jumps: lip <= -late ? (j = 1) : j });
        if (s.phase === 'fly') t += 1 / 60;
      }
      return s.push;
    };
    expect(run(0.13)).toBeGreaterThan(0.95); expect(run(0)).toBeGreaterThan(0.95);
  });
  it('waits at the gate until the player crouches', () => {
    const s = new JumpSim(1);
    for (let i = 0; i < 600; i++) s.step(1 / 60, none);
    expect(s.phase).toBe('gate');
  });
});
