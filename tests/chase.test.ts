import { describe, expect, it } from 'vitest';
import { bot, none } from '../src/games/yeti-run/bot';
import { HALF_WIDTH, ROUTES } from '../src/games/yeti-run/course';
import { Controls, NEAR, Sim, SimEvent } from '../src/games/yeti-run/sim';

/** Rides with a bot and lets `override` change what it does. */
function ride(seed: number, route: typeof ROUTES.forest, override: (s: Sim, c: Controls) => Controls = (_, c) => c, watch: (s: Sim, e: SimEvent[]) => void = () => {}) {
  const s = new Sim(seed, route), st = { jumps: 0 };
  while (!s.over && s.t < 300) { s.step(1 / 60, override(s, bot(s, st, { throws: false }))); watch(s, s.events.splice(0)); }
  return s;
}
/** Alone on the slope before the first chase, with the Yeti `gap` metres behind. */
const before = (route = ROUTES.forest, gap = 9) => { const s = new Sim(1, route); s.items = []; s.t = 5; s.d = route.shape.chases[0].from + 1; s.speed = 20; s.gap = gap; s.step(1 / 60, none); return s; };
/** Plays one whole chase with a player who does `move` once each blow is `when` seconds away. */
function chase(move: (s: Sim) => Partial<Controls>, when = 0.5, route = ROUTES.forest) {
  const s = before(route), got: SimEvent[] = [];
  for (let i = 0; i < 900 && !s.over && !(got.some((e) => e.type === 'chase-end') && !s.chase); i++) {
    const k = s.chase, soon = !!k && (k.phase === 'strike' || (k.phase === 'warn' && k.time - k.t <= when));
    s.step(1 / 60, { ...none, ...(soon ? move(s) : {}) }); got.push(...s.events.splice(0));
  }
  return { s, got, n: (t: string) => got.filter((e) => e.type === t).length };
}
/** One snowball, with a player who starts to lean after `react` seconds. */
function snowball(react: number, route = ROUTES.forest) {
  const s = before(route, 30); while (!s.lob) s.step(1 / 60, none);
  const side = s.lob.x > 0 ? -1 : 1, at = s.t, gap = s.gap; while (s.lob) s.step(1 / 60, { ...none, lean: s.t - at > react && Math.abs(s.x - s.lob.x) < 2.5 ? side : 0 });
  return { s, gap, flew: s.t - at };
}
const right = (s: Sim): Partial<Controls> => (s.chase!.side ? { lean: -s.chase!.side } : { crouch: 1 });
const wrong = (s: Sim): Partial<Controls> => (s.chase!.side ? { lean: s.chase!.side } : {});
const ROUTE3 = [ROUTES.forest, ROUTES.meadow, ROUTES.glacier];

describe('from far away: snowballs', () => {
  for (const route of ROUTE3) it(`${route.id}: several on every course, always with time to react and nothing in the way`, () => {
    for (let seed = 1; seed <= 40; seed++) {
      let n = 0, at = 0;
      ride(seed, route, undefined, (s, events) => {
        for (const e of events) { if (e.type === 'lob') { n++; at = s.t; expect(s.gap).toBeGreaterThan(NEAR); } if (e.type === 'splash') expect(s.t - at).toBeGreaterThan(route.id === 'meadow' ? 1.6 : 1.1); }
        if (s.lob) { const o = s.items.find((i) => i.kind !== 'cheese' && !i.passed && i.d > s.d && i.d < s.lob!.d + s.speed * 0.8); expect(o, `seed ${seed} at ${s.d.toFixed(0)}`).toBeUndefined(); }
      });
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(5);
    }
  });
  it('a player who reacts in half a second gets away and gains ground', () => { for (const r of ROUTE3) { const { s, gap } = snowball(0.5, r); expect(s.crashes, r.id).toBe(0); expect(s.dodges).toBe(1); expect(s.gap).toBeGreaterThan(gap); } });
  it('one that hits knocks the rider over and costs distance, never the ride', () => {
    for (const r of ROUTE3) { const { s, gap } = snowball(99, r); expect(s.crashes, r.id).toBe(1); for (let i = 0; i < 150; i++) { s.step(1 / 60, none); s.events.length = 0; } expect(s.gap).toBeLessThan(gap - 4); expect(s.over).toBeNull(); }
  });
});
describe('close up: paws', () => {
  it('he never closes in from far away: the distance only ever changes as fast as he can run', () => {
    for (const route of ROUTE3) for (let seed = 1; seed <= 5; seed++) { let was = route.shape.gap; ride(seed, route, undefined, (s) => { if (!s.crashT && !s.safeT) if (was - s.gap > 0.5) throw new Error(`${route.id} ${seed} at ${s.d.toFixed(0)}: ${(was - s.gap).toFixed(1)} m at once`); if (s.chase?.phase === 'enter' && s.chase.t < 0.05) expect(s.gap).toBeLessThanOrEqual(NEAR); was = s.gap; }); }
  });
  it('the easy route warns earlier', () => expect(ROUTES.meadow.shape.warn).toBeGreaterThan(ROUTES.forest.shape.warn + 0.3));
  it('leaning away or ducking pays and adds to the lead', () => {
    const { s, n } = chase(right); expect(n('dodge')).toBe(2); expect(n('swiped')).toBe(0); expect(s.gap).toBeGreaterThan(18); expect(s.score).toBeGreaterThanOrEqual(150 + 300 + 200);
  });
  it('a move that comes 0.15 s after the blow still counts, a much later one does not', () => {
    expect(chase(right, -0.15).n('swiped')).toBe(0);
    expect(chase((s) => (s.chase!.phase === 'strike' && s.chase!.t > 0.3 ? right(s) : {})).n('dodge')).toBe(0);
  });
  it('a player who moves as soon as the warning shows and stands up again has dodged a side blow', () => {
    const { got } = chase((s) => (s.chase!.side && s.chase!.t < 0.5 ? right(s) : {}), 9);
    expect(got.find((e) => e.type === 'dodge' || e.type === 'swiped')!.type).toBe('dodge');
  });
  it('a blow costs real distance, and two in a row from close up are the end', () => {
    for (const f of [wrong, () => ({})]) { const { s, n } = chase(f, 0); expect(n('swiped')).toBeGreaterThanOrEqual(1); expect(s.crashes).toBe(0); expect(s.over === 'caught' || s.gap < 9 - ROUTES.forest.shape.swipe + 1).toBe(true); }
    const s = before(ROUTES.forest, 4); while (!s.swipes) s.step(1 / 60, none); expect(s.over).toBe('caught');
  });
  it('a wild dodge stays on the piste', () => {
    const s = before(); let wide = 0;
    while (!s.chase) s.step(1 / 60, none);
    while (s.chase && !s.over) { s.step(1 / 60, { ...none, lean: 1 }); wide = Math.max(wide, Math.abs(s.x)); }
    expect(wide).toBeLessThan(HALF_WIDTH + 1); expect(s.crashes + s.falls).toBe(0);
  });
  it('cheese thrown during a chase ends it', () => {
    const b = before(); b.cheese = 5; while (!b.chase) b.step(1 / 60, none);
    for (let i = 0; i < 60; i++) b.step(1 / 60, { ...none, oneArmUp: true });
    expect(b.cheese).toBe(0); expect(b.chase?.phase ?? 'exit').toBe('exit'); expect(b.swipes).toBe(0);
  });
});
it('one fall with the Yeti well behind never ends the ride', () => {
  const s = before(ROUTES.forest, 16); s.items = [{ kind: 'log', d: s.d + 20, x: 0, h: 0, v: 0, seed: 0 }]; (s as unknown as { lobCd: number }).lobCd = 99;
  while (!s.crashes) s.step(1 / 60, none); while (s.safeT) s.step(1 / 60, none); expect(s.over).toBeNull(); expect(s.gap).toBeLessThan(8);
});
