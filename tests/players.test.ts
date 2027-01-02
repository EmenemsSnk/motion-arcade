import { describe, expect, it } from 'vitest';
import { bot, none } from '../src/games/yeti-run/bot';
import { ROUTES } from '../src/games/yeti-run/course';
import { Controls, Sim } from '../src/games/yeti-run/sim';
import { KeeperSim, RIVALS } from '../src/games/last-chance-keeper/sim';
import { HILLS } from '../src/games/ski-jump/hill';
import { type Controls as JumpControls, JumpSim } from '../src/games/ski-jump/sim';

/** Players made of code: no way of playing may win without playing. */
const SEEDS = [1, 2, 3, 4, 5, 6];
type Player = (s: Sim, m: { jumps: number; queue: Controls[] }) => Controls;
const good: Player = (s, m) => bot(s, m), chased = [ROUTES.forest, ROUTES.glacier, ROUTES.meadow];
function ride(route: typeof ROUTES.forest, play: Player) {
  const all = SEEDS.map((seed) => { const s = new Sim(seed, route), m = { jumps: 0, queue: [] as Controls[] }; while (!s.over && s.t < 250) { s.step(1 / 60, play(s, m)); s.events.length = 0; } return s; });
  const mean = (f: (s: Sim) => number) => all.reduce((a, s) => a + f(s), 0) / all.length;
  return { wins: all.filter((s) => s.over === 'finish').length, score: mean((s) => s.total), time: mean((s) => s.t), gap: mean((s) => s.gap) };
}

describe('Yeti Run, played in every wrong way', () => {
  for (const route of chased) {
    it(`${route.id}: doing nothing or holding one key is never enough`, () => {
      expect(ride(route, () => none).wins).toBe(0);
      for (const lean of [-1, 1]) { const r = ride(route, () => ({ ...none, lean })); expect(r.wins).toBe(0); expect(r.time).toBeLessThan(80); }
      const low = ride(route, () => ({ ...none, crouch: 1 })); expect(low.wins).toBeLessThan(route.id === 'meadow' ? 3 : 1);
    });
    it(`${route.id}: late reactions still get down, and crouching or hopping all the way is not the better way`, () => {
      const best = ride(route, good), slow = ride(route, (s, m) => { m.queue.push(bot(s, m)); return m.queue.length > 12 ? m.queue.shift()! : none; });
      expect(best.wins).toBe(SEEDS.length); expect(slow.wins).toBe(SEEDS.length); expect(slow.score).toBeLessThan(best.score);
      const low = ride(route, (s, m) => ({ ...bot(s, m), crouch: 1 })); expect(low.time).toBeGreaterThan(best.time * 0.9); expect(low.score).toBeLessThan(best.score * 1.2);
      const hops = ride(route, (s, m) => ({ ...bot(s, m), jumps: m.jumps = Math.floor(s.t * 2), crouch: 0 })); expect(hops.score).toBeLessThan(best.score * 1.6);
    });
  }
  it('hopping for the same trick on the flat pays less each time', () => {
    const s = new Sim(1, ROUTES.park); s.items = []; const got: number[] = [];
    while (s.t < 12) { s.step(1 / 60, { ...none, jumps: Math.floor(s.t), armsUp: s.air }); for (const e of s.events.splice(0)) if (e.type === 'trick') got.push(e.points); }
    expect(got.slice(0, 4)).toEqual([200, 100, 50, 30]); expect(got[got.length - 1]).toBe(0);
  });
  it('a crouch is fast for a few seconds, then the legs need a rest', () => {
    const s = new Sim(1, ROUTES.park); s.items = []; const run = (t: number, crouch: number) => { for (const end = s.t + t; s.t < end;) s.step(1 / 60, { ...none, crouch }); return s.speed; };
    const up = run(6, 0), low = run(3, 1), tired = run(6, 1); expect(low).toBeGreaterThan(up + 3.5); expect(tired).toBeLessThan(up + 1.5); run(4, 0); expect(s.tired).toBe(0);
  });
});

/** Gloves held around a point, the body leaning after them. */
const gloves = (x: number, y: number, apart = 0.24) => { const c = x * 0.4, h = (d: number) => ({ x: (x + d - c * 0.95) / 1.05, y: (y - 1.3) / 0.7 }); return { handL: h(-apart), handR: h(apart), chest: { x: c, y: 0 } }; };
type Keeper = (s: KeeperSim, m: { x: number; y: number }) => { x: number; y: number };
/** Shots stopped by each rival's turn, for a keeper whose hands go where `goal` says at so many metres a second. */
function keep(goal: Keeper, speed = 6, apart = 0.24) {
  return RIVALS.map((_, r) => {
    let shots = 0, saves = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const s = new KeeperSim(seed, true), m = { x: 0, y: 1.1 }; s.phase = 'intro' as typeof s.phase; s.rival = r; let seen = 0;
      while (s.rival === r && s.bribe === 1 && s.phase !== 'over') {
        const g = goal(s, m), dx = g.x - m.x, dy = g.y - m.y, d = Math.hypot(dx, dy), q = d ? Math.min(1, speed / 60 / d) : 0; m.x += dx * q; m.y += dy * q;
        s.step(1 / 60, gloves(m.x, m.y, apart)); if (s.results.length > seen) { seen = s.results.length; shots++; saves += +!!s.save; }
      }
    }
    return saves / shots;
  });
}
const HOME = { x: 0, y: 1.1 }, after = (lag: number, first: Keeper = () => HOME): Keeper => (s, m) => (s.phase !== 'flight' ? HOME : s.t < lag ? first(s, m) : s.shot!.target);

describe('Last Chance Keeper, played in every wrong way', () => {
  it('nobody gets through by standing still, holding one side or spreading the arms', () => {
    for (const still of [keep(() => HOME), keep(() => ({ x: 0, y: 0.3 })), keep(() => ({ x: 2, y: 1.1 })), keep(() => ({ x: -2, y: 1.1 })), keep(() => HOME, 6, 1.7)]) expect(still[3]).toBeLessThan(0.4), expect(Math.max(...still)).toBeLessThan(0.55);
  });
  it('whoever goes for the ball with the delay of a camera stops nearly everything', () => { for (const k of keep(after(0.35), 4)) expect(k).toBeGreaterThan(0.95); });
  it('the tricks matter: following the wrong ball or falling for the feint costs goals', () => {
    const fair = keep(after(0.35), 3.5), fakes = keep((s, m) => (s.fakes && s.t > 0.35 ? s.shot!.fakes[0] : after(0.35)(s, m)), 3.5), feint = keep(after(0.35, (s) => (s.shot!.feint ? { x: s.shot!.feint * 2, y: 1.1 } : HOME)), 3.5);
    expect(fakes[2]).toBeLessThan(fair[2] - 0.25); expect(feint[3]).toBeLessThan(fair[3] - 0.25);
  });
});

/** One key after another, without looking. */
function leap(hill: typeof HILLS.big, play: (s: JumpSim, t: number) => Partial<JumpControls>) {
  const s = new JumpSim(4, hill); for (let t = 0; !s.over && t < 400; t += 1 / 60) { s.step(1 / 60, { lean: 0, crouch: 0, jumps: 0, armsWide: false, flaps: 0, bank: 0, lunge: 0, ...play(s, t) }); s.events.length = 0; }
  return { place: s.over ? s.table.findIndex((r) => r.you) + 1 : 7, jumps: s.jumps };
}
describe('Giant Leap, played in every wrong way', () => {
  for (const hill of Object.values(HILLS)) it(`${hill.shape.id}: no key pressed or held blindly brings a good place`, () => {
    expect(leap(hill, () => ({})).jumps.length).toBe(0); // never leaves the bar
    expect(leap(hill, () => ({ crouch: 1 })).place).toBeGreaterThan(4);
    for (const side of [-1, 1]) expect(leap(hill, () => ({ crouch: 1, lean: side })).place).toBe(6);
    const mash = leap(hill, (s, t) => ({ crouch: s.phase === 'gate' ? 1 : 0, jumps: Math.floor(t * 4) })); expect(mash.place).toBe(6); expect(mash.jumps.every((j) => j.short)).toBe(true);
  });
});
