import { describe, expect, it } from 'vitest';
import { bot, none } from '../src/games/yeti-run/bot';
import { HALF_WIDTH, NET, ROUTES } from '../src/games/yeti-run/course';
import { Controls, Sim } from '../src/games/yeti-run/sim';

const play = (seed: number, drive: (s: Sim) => Controls, route = ROUTES.forest) => {
  const s = new Sim(seed, route);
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
  it('the nursery slope forgives a player who reacts half a second late, the forest does not', () => {
    const late = (route: typeof ROUTES.forest) => { let won = 0, crashes = 0; for (let seed = 1; seed <= 40; seed++) {
      const st = { jumps: 0 }, q: Controls[] = [], s = play(seed, (x) => { q.push(bot(x, st, { throws: false })); return q.length > 30 ? q.shift()! : none; }, route);
      won += +(s.over === 'finish'); crashes += s.crashes + s.falls;
    } return { won, crashes: crashes / 40 }; };
    const easy = late(ROUTES.meadow), hard = late(ROUTES.forest);
    console.log('late player', easy, hard);
    expect(easy.won).toBeGreaterThan(36); expect(easy.won).toBeGreaterThan(hard.won + 2); expect(easy.crashes).toBeLessThan(hard.crashes / 5);
  });
  it('the glacier can be finished by a decent player, has crevasses instead of logs and no room for kickers in the caves', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = { jumps: 0 }, s = play(seed, (x) => bot(x, st), ROUTES.glacier);
      if (seed < 4) console.log('glacier', s.over, 't', s.t.toFixed(0), 'gap', s.gap.toFixed(0), 'crashes', s.crashes, 'best', s.bestAir);
      expect(s.over, `seed ${seed}`).toBe('finish'); expect(s.crashes, `seed ${seed}`).toBeLessThanOrEqual(2);
      expect(s.items.some((i) => i.kind === 'crack')).toBe(true); expect(s.items.some((i) => i.kind === 'log')).toBe(false);
      for (const c of ROUTES.glacier.shape.caves!) expect(s.items.some((i) => i.kind === 'ramp' && i.d > c.from - 60 && i.d < c.to)).toBe(false);
    }
  });
  it('the nursery slope has no cliffs, no sheep and can be finished cleanly', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = { jumps: 0 }, s = play(seed, (x) => bot(x, st), ROUTES.meadow);
      expect(s.over, `seed ${seed}`).toBe('finish'); expect(s.crashes, `seed ${seed}`).toBeLessThanOrEqual(1); expect(s.items.some((i) => i.kind === 'sheep')).toBe(false);
    }
  });
  it('near a log a push is enough, and a jump may be early or late; elsewhere a push does nothing', () => {
    const ride = (eta: number, by: 'hops' | 'jumps') => {
      const s = new Sim(1); s.items = [{ kind: 'log', d: 400, x: 0, h: 0, v: 0, seed: 0 }]; s.t = 5; s.d = 370; s.speed = 19; s.step(1 / 60, none);
      let n = 0, late = 0; for (let i = 0; i < 180; i++) { if (s.stuck) late += 1 / 60; if (eta < 0 ? late >= -eta : (400 - s.d) / s.speed <= eta) n = 1; s.step(1 / 60, { ...none, [by]: n }); } return s;
    };
    for (const eta of [1.05, 0.7, 0.3, 0.02, -0.12]) expect(ride(eta, 'jumps').crashes, `jump ${eta}`).toBe(0);
    for (const eta of [0.7, 0.3, 0.02, -0.12]) expect(ride(eta, 'hops').crashes, `push ${eta}`).toBe(0);
    const s = new Sim(1); s.items = []; s.t = 5; for (let i = 0; i < 60; i++) { s.step(1 / 60, { ...none, hops: i > 9 ? 1 : 0 }); expect(s.air).toBe(false); }
  });
  it('nobody rides through a log or a branch: the rider stops at it at once and falls right there', () => {
    for (const route of [ROUTES.forest, ROUTES.meadow]) for (const kind of ['log', 'arch', 'crack'] as const) {
      const s = new Sim(1, route), seen: string[] = []; s.items = [{ kind, d: 400, x: 0, h: 0, v: 0, seed: 0 }]; s.t = 5; s.d = 370; s.speed = 19; let at = 0, tripAt = 0;
      for (let i = 0; i < 240 && !s.crashes; i++) { s.step(1 / 60, none); for (const e of s.events.splice(0)) { seen.push(e.type); if (e.type === 'trip') tripAt = s.t; if (e.type === 'crash') at = s.d; } }
      expect(seen).toEqual(['trip', 'crash']); expect(at).toBeLessThan(400.3); expect(s.t - tripAt).toBeLessThan(0.35);
    }
  });
  it('the free ride has no Yeti and nothing to hit, always something to jump, and ends at the finish', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = { jumps: 0 }, seen = new Set<string>(), s = new Sim(seed, ROUTES.park);
      while (!s.over && s.t < 300) { s.step(1 / 60, bot(s, st)); s.events.splice(0).forEach((e) => seen.add(e.type)); }
      expect(s.over).toBe('finish'); expect(s.crashes + s.falls, `seed ${seed}`).toBe(0); expect(s.tricks).toBeGreaterThan(6); expect(s.bestAir).toBeGreaterThan(0);
      for (const t of ['chase', 'yeti-close', 'throw', 'caught']) expect(seen.has(t)).toBe(false);
      expect(s.items.every((i) => ['ramp', 'rail', 'cheese'].includes(i.kind))).toBe(true);
      if (seed === 1) console.log('park', s.t.toFixed(0), 's, tricks', s.tricks, 'rails', s.rails, 'best', s.bestAir, 'total', s.total);
    }
    const idle = play(3, () => none, ROUTES.park); expect(idle.over).toBe('finish');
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
    while (s.d < 190 && !s.crashes) s.step(1 / 60, { ...none, lean: 1 });
    expect(s.crashes).toBe(1); expect(s.falls).toBe(0);
  });
  it('the net beside the piste holds the rider for a moment, costs distance, and lets go', () => {
    for (const route of Object.values(ROUTES)) for (const side of [-1, 1]) {
      const s = new Sim(1, route), by: string[] = []; s.items = []; s.t = 5; s.d = 60; s.speed = 18; s.step(1 / 60, none); const gap = s.gap;
      let wide = 0, slow = 99; for (let i = 0; i < 400; i++) { s.step(1 / 60, { ...none, lean: s.crashes ? 0 : side }); wide = Math.max(wide, Math.abs(s.x)); if (s.crashes) slow = Math.min(slow, s.speed); for (const e of s.events.splice(0)) if (e.type === 'crash') by.push(e.by); }
      expect(by, route.id).toEqual(['net']); expect(wide).toBeLessThan(NET); expect(slow).toBeLessThan(1); expect(Math.abs(s.x)).toBeLessThan(HALF_WIDTH); expect(s.over).toBeNull(); if (!route.shape.free) expect(s.gap).toBeLessThan(gap - 4);
    }
  });
  it('a turn on the snow is a hop with a 180 that lands backwards', () => {
    const s = new Sim(1); s.t = 5; s.step(1 / 60, none);
    for (let i = 0; i < 90; i++) s.step(1 / 60, { ...none, turns: 1, turn: i < 20 ? 1 : 0 });
    expect(s.tricks).toBe(1); expect(s.backwards).toBe(true); expect(s.air).toBe(false); expect(s.crashes).toBe(0);
  });
  it('turning right round off a jump is a 360', () => {
    const s = new Sim(1); s.t = 5; s.step(1 / 60, none);
    const names: string[] = [];
    for (let i = 0; i < 100; i++) { s.step(1 / 60, { ...none, jumps: 1, turns: i > 5 ? 1 : 0, turn: i > 8 && i < 20 ? 1.9 : 0 }); s.events.splice(0).forEach((e) => e.type === 'trick' && names.push(e.name)); }
    expect(names).toEqual(['spin']); expect(s.backwards).toBe(false);
  });
  it('a rail carries the rider, pays, and lets go at the end', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = new Sim(seed), r = s.items.find((o) => o.kind === 'rail');
      if (!r) continue;
      s.d = r.d - 1; s.x = r.x; s.speed = 19; s.t = 5; s.step(1 / 60, none);
      const got: string[] = [];
      for (let i = 0; i < 90; i++) { s.step(1 / 60, none); s.events.splice(0).forEach((e) => got.push(e.type)); }
      expect(got).toContain('rail'); expect(got).toContain('railed'); expect(s.rail).toBeNull();
      return;
    }
    throw new Error('no rail on any course');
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
