import { describe, expect, it } from 'vitest';
import { idleMotion } from '../src/engine/motion';
import { bot, none } from '../src/games/yeti-run/bot';
import { ROUTES } from '../src/games/yeti-run/course';
import { Controls, Sim } from '../src/games/yeti-run/sim';
import { LONGEST, SHORTEST, Tape, advance, highlights } from '../src/games/yeti-run/tape';

/** Rides with uneven picture times, as on a real phone, and keeps the tape. */
function taped(seed: number, drive: (s: Sim, st: { jumps: number }) => Controls, route = ROUTES.forest) {
  const tape = new Tape(seed, route), sim = new Sim(seed, route), st = { jumps: 3 }, { left, right } = idleMotion(), seen: string[] = [];
  for (let i = 0; !sim.over && i < 20000; i++) {
    const dt = 1 / 60 + (i % 7 === 0 ? 0.021 : i % 3 ? 0 : 0.004), c = { ...drive(sim, st), left, right };
    tape.add(dt, c); advance(sim, dt, c); seen.push(...sim.events.splice(0).map((e) => e.type));
  }
  return { tape, sim, seen };
}

describe('clip', () => {
  it('a tape played back gives exactly the same ride', () => {
    for (const seed of [1, 7, 23]) {
      const { tape, sim, seen } = taped(seed, bot), again = tape.log();
      expect(again.sim.total).toBe(sim.total); expect(again.sim.d).toBe(sim.d); expect(again.sim.over).toBe(sim.over); expect(again.log.map((l) => l.e.type)).toEqual(seen);
    }
  });
  it('takes the chase, a trick, a fall and the ending, in order, 10 to 20 seconds', () => {
    for (const route of [ROUTES.forest, ROUTES.meadow, ROUTES.glacier]) for (let seed = 1; seed <= 20; seed++) {
      let skipped: unknown; // misses one log on purpose
      const { tape } = taped(seed, (s, st) => { const c = bot(s, st), log = s.items.find((o) => o.kind === 'log' && o.d > 700); skipped ??= log; return log && s.d > log.d - 25 && s.d < log.d + 6 ? { ...c, jumps: 0, lean: 0 } : c; }, route);
      const { log, end, sim } = tape.log(), cut = highlights(log, end, sim.over!), total = cut.reduce((n, s) => n + s.to - s.from, 0);
      expect(total).toBeGreaterThanOrEqual(SHORTEST); expect(total).toBeLessThanOrEqual(LONGEST);
      expect(new Set(cut.map((s) => s.kind))).toContain('chase'); expect(cut.at(-1)!.kind).toBe('finale'); expect(cut.findIndex((s) => s.kind === 'chase'), `chase early ${seed}`).toBeLessThanOrEqual(1); expect(cut.some((s) => s.kind === 'trick'), `trick ${seed}`).toBe(true);
      if (sim.crashes) expect(cut.some((s) => s.kind === 'fall'), `fall ${seed}`).toBe(true);
      cut.forEach((s, i) => { expect(s.to).toBeGreaterThan(s.from); if (i) expect(s.from).toBeGreaterThanOrEqual(cut[i - 1].to); });
    }
  });
  it('a player who does nothing and gets caught still gets a clip', () => {
    const { tape } = taped(7, () => none), { log, end, sim } = tape.log(); expect(sim.over).toBe('caught');
    const cut = highlights(log, end, 'caught'), total = cut.reduce((n, s) => n + s.to - s.from, 0);
    expect(total).toBeGreaterThanOrEqual(SHORTEST); expect(total).toBeLessThanOrEqual(LONGEST); expect(cut.some((s) => s.kind === 'fall')).toBe(true);
  });
  it('a free ride gives a clip of tricks', () => {
    for (let seed = 1; seed <= 10; seed++) { const { tape } = taped(seed, bot, ROUTES.park), { log, end } = tape.log(), cut = highlights(log, end, 'finish', true), total = cut.reduce((n, s) => n + s.to - s.from, 0); expect(total).toBeGreaterThanOrEqual(SHORTEST); expect(total).toBeLessThanOrEqual(LONGEST); expect(cut.some((s) => s.kind === 'trick')).toBe(true); }
  });
  it('a ride is a small thing to remember', () => { const { tape } = taped(1, bot); expect(tape.length * 19 * 8).toBeLessThan(1.5e6); });
});
