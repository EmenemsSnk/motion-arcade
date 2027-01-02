import { describe, expect, it } from 'vitest';
import { none } from '../src/games/yeti-run/bot';
import { bot } from '../src/games/yeti-run/bot';
import { CRACK, Item, KICKER, KICKER_W, RAIL, RAIL_H, ROUTES, kickerSize, mulberry } from '../src/games/yeti-run/course';
import { Controls, Sim } from '../src/games/yeti-run/sim';

/** A rider alone on the slope with one thing in front of them. */
function meet(kind: Item['kind'], x: number, drive: (s: Sim) => Partial<Controls>, v = 0, route = ROUTES.forest) {
  const s = new Sim(1, route), seen: string[] = []; s.items = [{ kind, d: 400, x: 0, h: 0, v, seed: 0 }]; s.t = 5; s.d = 380; s.x = x; s.speed = 19; s.step(1 / 60, none);
  for (let i = 0; i < 150; i++) { s.step(1 / 60, { ...none, ...drive(s) }); for (const e of s.events.splice(0)) seen.push(e.type === 'crash' ? 'crash ' + e.by : e.type); }
  return { s, seen };
}
/** Steers to a line beside the rail, then across it. */
const across = (s: Sim): Partial<Controls> => ({ lean: s.d < 403 ? 0 : -0.8 });

describe('Nothing on the slope is made of air', () => {
  it('riding into a rail from the side is a fall', () => {
    const { s, seen } = meet('rail', 3.2, across);
    expect(seen).toContain('crash rail'); expect(seen).not.toContain('rail'); expect(s.crashes).toBe(1);
  });
  it('a jump from the side lands on it, and so does riding on from the front', () => {
    for (const from of [1.4, 1.8, 2.2, 2.6]) { let n = 0; const { seen } = meet('rail', 4, (s) => ({ lean: s.d < 398 || s.rail ? 0 : -0.9, jumps: n ||= +(s.x < from && s.d > 400) })); expect(seen, `jump ${from} m away`).toContain('rail'); expect(seen.some((e) => e.startsWith('crash'))).toBe(false); }
    const front = meet('rail', 0.8, () => ({})); expect(front.seen).toEqual(['rail', 'railed']);
  });
  it('a hop on a rail comes down on it again', () => {
    const { seen, s } = meet('rail', 0, (q) => ({ jumps: q.d > 402 ? 1 : 0 })); expect(seen.slice(0, 2)).toEqual(['rail', 'jump']); expect(s.crashes).toBe(0);
  });
  it('leaning off a rail does not end in a fall against it', () => {
    for (const lean of [-1, 1]) { const { s, seen } = meet('rail', 0, (q) => ({ lean: q.rail ? lean : 0 })); expect(seen).toContain('railed'); expect(s.crashes).toBe(0); }
  });
  it('a kicker throws only those who ride up it, and its walls turn the board away', () => {
    for (const v of [0, 1.5]) {
      expect(meet('ramp', 0, () => ({}), v, ROUTES.park).seen).toContain('ramp');
      const s = new Sim(1, ROUTES.park), wide = KICKER_W * kickerSize({ v }); s.items = [{ kind: 'ramp', d: 400, x: 0, h: 0, v, seed: 0 }]; s.t = 5; s.d = 400 - KICKER * kickerSize({ v }) * 0.4; s.x = wide + 0.4; s.speed = 16; s.step(1 / 60, none);
      for (let i = 0; i < 60; i++) { s.step(1 / 60, { ...none, lean: -1 }); if (s.d < 400) expect(Math.abs(s.x)).toBeGreaterThan(wide - 0.05); }
      expect(s.events.some((e) => e.type === 'ramp')).toBe(false);
    }
  });
  it('a crevasse has to be jumped: no riding over it, no landing in it', () => {
    expect(meet('crack', 0, () => ({})).seen.slice(0, 2)).toEqual(['trip', 'crash crack']);
    expect(meet('crack', 0, (s) => ({ jumps: s.d > 393 ? 1 : 0 })).seen).not.toContain('crash crack');
    const s = new Sim(1); s.items = [{ kind: 'crack', d: 400, x: 0, h: 0, v: 0, seed: 0 }]; s.t = 5; s.d = 399.9; s.air = true; s.h = 0.15; s.vh = -3; s.speed = 18; for (let i = 0; i < 40; i++) s.step(1 / 60, none);
    expect(s.crashes).toBe(1); expect(s.d).toBeLessThan(400 + CRACK);
  });
  it('whatever the player does, nobody is ever inside a rail or floating over a crevasse', () => {
    for (const route of Object.values(ROUTES)) for (let seed = 1; seed <= 16; seed++) {
      const s = new Sim(seed, route), rnd = mulberry(seed), st = { jumps: 0 }; let c: Controls = { ...none }, next = 0, jumps = 0;
      while (!s.over && s.t < 200) {
        if (s.t > next) { next = s.t + 0.2 + rnd() * 0.8; if (rnd() < 0.35) jumps++; c = { ...none, lean: rnd() * 2.4 - 1.2, crouch: rnd() < 0.3 ? 1 : 0, jumps, armsUp: rnd() < 0.3, turns: 0 }; }
        s.step(1 / 60, seed % 2 ? { ...c, jumps } : { ...bot(s, st), lean: c.lean });
        const where = `${route.id} ${seed} at ${s.d.toFixed(1)}`, must = (ok: boolean, what: string) => { if (!ok) throw new Error(`${what}, ${where}`); }; // `expect` is slow
        must([s.d, s.x, s.h, s.vh, s.speed, s.gap].every(Number.isFinite), 'not a number'); must(s.h >= 0 && s.h < 13, 'height');
        if (s.fallT > 0) continue;
        for (const o of s.items) {
          if (o.kind === 'rail' && s.d > o.d + 0.3 && s.d < o.d + RAIL && !s.rail && Math.abs(s.x - o.x) < 0.45) must(s.h > 0.3, 'inside a rail');
          if (o.kind === 'crack' && !o.passed && s.d > o.d + 0.5 && s.d < o.d + CRACK && s.safeT === 0) must(s.air, 'riding on air');
        }
        if (s.rail) must(s.h === RAIL_H, 'above the rail');
      }
      expect(s.over, `${route.id} ${seed}`).not.toBeNull();
    }
  });
});
