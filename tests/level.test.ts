import { describe, expect, it } from 'vitest';
import { LEVELS, recordAt } from '../src/games/level';
import { ROUTES } from '../src/games/yeti-run/course';
import { bot } from '../src/games/yeti-run/bot';
import { Sim } from '../src/games/yeti-run/sim';
import { HILLS } from '../src/games/ski-jump/hill';
import { Controls, JumpSim, RISE } from '../src/games/ski-jump/sim';
import { KeeperSim } from '../src/games/last-chance-keeper/sim';

const none: Controls = { lean: 0, crouch: 0, jumps: 0, armsWide: false, flaps: 0, bank: 0, lunge: 0 }, mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const falling = (l: number[]) => l.slice(1).forEach((v, i) => expect(v).toBeLessThan(l[i]));

describe('levels', () => {
  it('each has its own record, and the normal one keeps the old name', () => { expect(LEVELS.map((l) => recordAt('fly2', l))).toEqual(['fly2-easy', 'fly2', 'fly2-hard']); });
  it('Yeti Run: a good rider still gets down on the hard one, with less of a lead than on the easy one', { timeout: 30000 }, () => {
    const lead = LEVELS.map((level) => mean([1, 2, 3].map((seed) => { const s = new Sim(seed, ROUTES.forest, level), st = { jumps: 0 }; for (let i = 0; i < 60 * 240 && !s.over; i++) s.step(1 / 60, bot(s, st)); expect(s.over, `${level} ${seed}`).toBe('finish'); return s.gap; })));
    falling(lead);
  });
  it('Yeti Run: the course is the same on every level', () => { const c = LEVELS.map((l) => new Sim(5, ROUTES.glacier, l).items); expect(c[0]).toEqual(c[1]); expect(c[2]).toEqual(c[1]); });
  it('Giant Leap: the harder the level, the further the others jump and the later a push has to come', () => {
    for (const hill of Object.values(HILLS)) falling(LEVELS.map((l) => -mean([1, 2, 3, 4, 5, 6].flatMap((seed) => new JumpSim(seed, hill, -1, false, l).rivals.map((r) => r.next!.points)))));
    const early = (level: typeof LEVELS[number], when: number) => { const s = new JumpSim(3, HILLS.big, -1, false, level); let j = 0; while (!s.last) { if (s.phase === 'run' && s.toLip < when) j = 1; s.step(1 / 60, { ...none, jumps: j, crouch: s.phase === 'gate' || (s.phase === 'run' && !j) ? 1 : 0 }); } return !!s.last.short; };
    expect([0.5, 0.33].map((w) => LEVELS.map((l) => early(l, w)))).toEqual([[false, true, true], [false, false, true]]);
  });
  it('Last Chance Keeper: the ball flies faster', () => {
    falling(LEVELS.map((l) => { const s = new KeeperSim(4, true, l), c = { handL: { x: 0, y: 0 }, handR: { x: 0, y: 0 }, chest: { x: 0, y: 0 } }; while (!s.shot) s.step(1 / 60, c); return s.shot.flight; }));
  });
});

describe('rising air', () => {
  /** A perfect push, then `c` while flying; what the rising air gave. */
  const fly = (c: (s: JumpSim) => Partial<Controls>) => { const s = new JumpSim(3, HILLS.mammoth); let j = 0; while (!s.last) { if (s.phase === 'run' && s.toLip < 0.05) j = 1; s.step(1 / 60, { ...none, jumps: j, crouch: s.phase === 'gate' || (s.phase === 'run' && !j) ? 1 : 0, lean: Math.max(-1, Math.min(1, -s.tilt * 2.2)), ...(s.phase === 'fly' ? c(s) : {}) }); } return s.last.parts.air; };
  const waited = (s: JumpSim) => (s.updraft ? RISE - s.updraft : 0);
  it('raising the arms catches it, holding them up all the time does not', () => { expect(fly((s) => ({ armsUp: waited(s) > 0.6 }))).toBeGreaterThan(8); expect(fly(() => ({ armsUp: true }))).toBe(0); });
  it('a second to react costs nothing, two seconds cost some of it', () => {
    const [soon, second, two] = [0.3, 1, 2].map((t) => fly((s) => ({ armsUp: waited(s) > t }))); expect(second).toBeGreaterThan(soon * 0.75); expect(two).toBeGreaterThan(0); expect(two).toBeLessThan(second);
  });
});
