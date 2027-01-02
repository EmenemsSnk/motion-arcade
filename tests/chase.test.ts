import { describe, expect, it } from 'vitest';
import { bot, none } from '../src/games/yeti-run/bot';
import { HALF_WIDTH, ROUTES } from '../src/games/yeti-run/course';
import { Controls, Sim, SimEvent } from '../src/games/yeti-run/sim';

/** Rides with a bot and lets `override` change what it does. */
function ride(seed: number, route: typeof ROUTES.forest, override: (s: Sim, c: Controls) => Controls = (_, c) => c, watch: (s: Sim, e: SimEvent[]) => void = () => {}) {
  const s = new Sim(seed, route), st = { jumps: 0 };
  while (!s.over && s.t < 300) { s.step(1 / 60, override(s, bot(s, st, { throws: false }))); watch(s, s.events.splice(0)); }
  return s;
}
/** Just before the first chase, alone on the slope. */
const before = (route = ROUTES.forest) => { const s = new Sim(1, route); s.items = []; s.t = 5; s.d = route.shape.chases[0].from - 5; s.speed = 20; s.step(1 / 60, none); return s; };
/** Plays one whole chase with a player who does `move` once each blow is `when` seconds away. */
function chase(move: (s: Sim) => Partial<Controls>, when = 0.5, route = ROUTES.forest) {
  const s = before(route), got: SimEvent[] = []; let warned = -1, hitAt = 0;
  for (let i = 0; i < 900 && !(got.some((e) => e.type === 'chase-end') && !s.chase); i++) {
    const k = s.chase, soon = !!k && (k.phase === 'strike' || (k.phase === 'warn' && k.time - k.t <= when));
    s.step(1 / 60, { ...none, ...(soon ? move(s) : {}) });
    for (const e of s.events.splice(0)) { got.push(e); if (e.type === 'warn') warned = s.t; if (e.type === 'dodge' || e.type === 'swiped') hitAt = Math.max(hitAt, warned < 0 ? 0 : s.t - warned); }
  }
  return { s, got, hitAt, n: (t: string) => got.filter((e) => e.type === t).length };
}
const right = (s: Sim): Partial<Controls> => (s.chase!.side ? { lean: -s.chase!.side } : { crouch: 1 });
const wrong = (s: Sim): Partial<Controls> => (s.chase!.side ? { lean: s.chase!.side } : {});

describe('chase', () => {
  for (const route of [ROUTES.forest, ROUTES.meadow, ROUTES.glacier]) {
    it(`${route.id}: happens several times on every course, always with time to react and nothing in the way`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        let scenes = 0, blows = 0, warnAt = 0; const sides = new Set<number>();
        ride(seed, route, undefined, (s, events) => {
          for (const e of events) {
            if (e.type === 'chase') scenes++;
            if (e.type === 'warn') { warnAt = s.t; blows++; sides.add(e.side); }
            if (e.type === 'dodge' || e.type === 'swiped') expect(s.t - warnAt).toBeGreaterThan(route.id === 'meadow' ? 1.7 : 1.2);
          }
          if (s.chase?.phase === 'warn' || s.chase?.phase === 'strike') {
            const o = s.items.find((i) => i.kind !== 'cheese' && i.d > s.d - 1 && i.d < s.d + s.speed * 0.9);
            expect(o, `seed ${seed} at ${s.d.toFixed(0)}`).toBeUndefined(); expect(s.route.cliffIn(s.d)).toBeGreaterThan(s.speed * 0.9);
          }
        });
        expect(scenes, `seed ${seed}`).toBe(3); expect(blows).toBeGreaterThanOrEqual(6); expect(sides.has(0) && sides.size > 1).toBe(true);
      }
    });
  }
  it('the easy route warns earlier', () => expect(ROUTES.meadow.shape.warn).toBeGreaterThan(ROUTES.forest.shape.warn + 0.3));
  it('leaning away or ducking pays and adds to the lead', () => {
    const { s, n } = chase(right);
    expect(n('dodge')).toBe(2); expect(n('swiped')).toBe(0); expect(s.dodges).toBe(2); expect(s.gap).toBeGreaterThan(ROUTES.forest.shape.gap + 10); expect(s.score).toBeGreaterThanOrEqual(150 + 300 + 200);
  });
  it('a move that comes 0.15 s after the blow still counts, a much later one does not', () => {
    expect(chase(right, -0.15).n('swiped')).toBe(0);
    expect(chase((s) => (s.chase!.phase === 'strike' && s.chase!.t > 0.3 ? right(s) : {})).n('dodge')).toBe(0);
  });
  it('a player who moves as soon as the warning shows and stands up again has dodged a side blow', () => {
    const { got } = chase((s) => (s.chase!.side && s.chase!.t < 0.5 ? right(s) : {}), 9);
    expect(got.find((e) => e.type === 'dodge' || e.type === 'swiped')!.type).toBe('dodge');
  });
  it('leaning into the paw or doing nothing costs lead but never the run', () => {
    for (const f of [wrong, () => ({})]) for (const lead of [30, 7, 2]) {
      const s = before(); s.gap = lead; let min = 99;
      for (let i = 0; i < 600; i++) { s.step(1 / 60, { ...none, ...(s.chase?.phase === 'strike' ? f(s) : {}) }); if (s.chase) { min = Math.min(min, s.gap); expect(s.over).toBeNull(); } if (s.swipes && !s.chase) break; }
      expect(s.swipes).toBe(2); expect(s.crashes).toBe(0); if (lead === 30) expect(s.gap).toBeLessThan(18); expect(s.gap).toBeGreaterThan(5);
    }
  });
  it('a wild dodge stays on the piste', () => {
    const s = before(); let wide = 0;
    while (!s.chase) s.step(1 / 60, none);
    while (s.chase) { s.step(1 / 60, { ...none, lean: 1 }); wide = Math.max(wide, Math.abs(s.x)); }
    expect(wide).toBeLessThan(HALF_WIDTH + 1); expect(s.crashes + s.falls).toBe(0);
  });
  it('cheese thrown during a chase ends it', () => {
    const { s, n } = chase(() => ({}), 0); expect(n('chase-end')).toBe(1); expect(s.swipes).toBe(2);
    const b = before(); b.cheese = 5; while (!b.chase) b.step(1 / 60, none);
    for (let i = 0; i < 60; i++) b.step(1 / 60, { ...none, oneArmUp: true });
    expect(b.cheese).toBe(0); expect(b.chase?.phase ?? 'exit').toBe('exit'); expect(b.swipes).toBe(0);
  });
});
