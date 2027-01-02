import { describe, expect, it } from 'vitest';
import { HILLS } from '../src/games/ski-jump/hill';
import { Controls, JumpSim } from '../src/games/ski-jump/sim';

const none: Controls = { lean: 0, crouch: 0, jumps: 0, armsWide: false, flaps: 0, bank: 0, lunge: 0 };
interface Skill { when: number; soar: boolean; balance: boolean; telemark: boolean }

function contest(seed: number, k: Skill | null, hill = HILLS.big) {
  const s = new JumpSim(seed, hill); let jumps = 0, round = -1, pushed = false;
  for (let i = 0; i < 60 * 300 && !s.over; i++) {
    const c = { ...none, jumps };
    if (k) {
      if (s.round !== round) { round = s.round; pushed = false; }
      if (s.phase === 'gate' || (s.phase === 'run' && s.toLip > k.when)) c.crouch = 1;
      if (s.phase === 'run' && s.toLip <= k.when && !pushed) { pushed = true; c.jumps = ++jumps; }
      if (s.phase === 'fly') { if (k.soar && s.updraft > 0 && s.updraft < 0.7) c.jumps = ++jumps; if (k.balance) c.lean = Math.max(-1, Math.min(1, -s.tilt * 2.2)); if (k.telemark && s.toGround < 0.45 && s.t > 1) c.crouch = 1; }
    } else if (s.phase === 'gate') c.crouch = 1;
    s.step(1 / 60, c);
  }
  return s;
}

describe('Ski jumping', () => {
  const good = { when: 0.05, soar: true, balance: true, telemark: true };
  it('a good jumper wins, a decent one is in the middle, a passive one comes last', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const a = contest(seed, good), b = contest(seed, { when: 0.32, soar: false, balance: true, telemark: false }), c = contest(seed, null);
      expect(a.over && b.over && c.over).toBe(true);
      expect(a.table.findIndex((r) => r.you)).toBeLessThanOrEqual(1);
      expect(b.total).toBeLessThan(a.total); expect(c.total).toBeLessThan(b.total);
      expect(c.table.findIndex((r) => r.you)).toBe(5);
      expect(Math.max(...a.jumps.map((j) => j.length))).toBeLessThan(150);
    }
  });
  it('the flying hill carries a good jumper past 200 m, and the order stays the same', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const a = contest(seed, good, HILLS.mammoth), b = contest(seed, { when: 0.32, soar: false, balance: true, telemark: false }, HILLS.mammoth), c = contest(seed, null, HILLS.mammoth);
      const best = Math.max(...a.jumps.map((j) => j.length));
      expect(best).toBeGreaterThan(200); expect(best).toBeLessThan(262);
      expect(a.table.findIndex((r) => r.you)).toBeLessThanOrEqual(1);
      expect(b.total).toBeLessThan(a.total); expect(c.total).toBeLessThan(b.total); expect(c.table.findIndex((r) => r.you)).toBe(5);
    }
  });
  it('the giant hill lets a good jumper reach 500 m, and the order stays the same', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const a = contest(seed, good, HILLS.giant), b = contest(seed, { when: 0.32, soar: false, balance: true, telemark: false }, HILLS.giant), c = contest(seed, null, HILLS.giant), best = Math.max(...a.jumps.map((j) => j.length));
      expect(best).toBeGreaterThan(490); expect(best).toBeLessThan(600);
      expect(a.table.findIndex((r) => r.you)).toBeLessThanOrEqual(1);
      expect(b.total).toBeLessThan(a.total); expect(c.total).toBeLessThan(b.total); expect(c.table.findIndex((r) => r.you)).toBe(5);
    }
  });
  it('an early push leaves the track early; much too early comes down again and allows a second try', () => {
    const go = (when: number) => {
      const s = new JumpSim(3), got: string[] = []; let j = 0, top = 0;
      while (s.phase === 'gate' || s.phase === 'run') {
        if (s.phase === 'run' && s.toLip < when) j = 1;
        s.step(1 / 60, { ...none, crouch: j ? 0 : 1, jumps: j }); if (s.phase === 'run') top = Math.max(top, s.hop); got.push(...s.events.splice(0));
      }
      return { top, got, push: s.push };
    };
    expect(go(0.05).top).toBe(0);
    const early = go(0.4); expect(early.top).toBeGreaterThan(0.3); expect(early.got).toContain('early'); expect(early.got).not.toContain('touchdown');
    const far = go(1.6); expect(far.got).toContain('touchdown'); expect(far.push).toBeNull();
  });
  it('flapping steadies a jumper the wind has tipped', () => {
    const fly = (flap: boolean) => {
      const s = new JumpSim(5); let t = 0, worst = 0, j = 0, n = 0;
      while (!s.jumps.length) {
        const c = { ...none, armsWide: true, crouch: s.phase === 'gate' ? 1 : s.phase === 'run' && s.toLip > 0.05 ? 1 : 0, jumps: j, flaps: n };
        if (s.phase === 'run' && s.toLip <= 0.05) c.jumps = j = 1;
        if (s.phase === 'fly') { t += 1 / 60; if (flap && Math.floor(t * 2.5) > n) n++; worst = Math.max(worst, Math.abs(s.tilt)); }
        s.step(1 / 60, c);
      }
      return { worst, fell: s.jumps[0].fell, length: s.jumps[0].length };
    };
    expect(fly(true).worst).toBeLessThan(fly(false).worst * 0.8); expect(fly(true).fell).toBe(false);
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
  it('arms up or wide change nothing: the V opens by itself', () => {
    const fly = (armsWide: boolean) => { const s = new JumpSim(4, HILLS.giant); let j = 0; while (!s.jumps.length) { if (s.phase === 'run' && s.toLip < 0.05) j = 1; s.step(1 / 60, { ...none, crouch: s.phase === 'gate' || (s.phase === 'run' && !j) ? 1 : 0, jumps: j, armsWide }); } return s.jumps[0].length; };
    expect(fly(true)).toBe(fly(false));
  });
  it('a jump in rising air carries further, and the verdict adds up', () => {
    for (const hill of Object.values(HILLS)) {
      const go = (soar: boolean) => contest(3, { ...good, soar }, hill).jumps, a = go(true), b = go(false);
      a.forEach((j, i) => { expect(j.length).toBeGreaterThan(b[i].length + 3); expect(j.parts.air).toBeGreaterThan(3); expect(b[i].parts.air).toBe(0); });
      for (const j of [...a, ...b]) { expect(j.parts.tuck).toBeLessThanOrEqual(1); expect(j.parts.push).toBeLessThanOrEqual(0); expect(j.parts.balance).toBeLessThanOrEqual(0); }
    }
  });
  it('a calm hand with late, short corrections keeps the jumper on his feet', () => {
    for (const hill of Object.values(HILLS)) for (let seed = 1; seed <= 8; seed++) {
      const s = new JumpSim(seed, hill), q: number[] = []; let j = 0, r = -1, done = false;
      for (let i = 0; i < 60 * 300 && !s.over; i++) {
        if (r !== s.round) { r = s.round; done = false; } if (s.phase === 'run' && s.toLip < 0.15 && !done) { done = true; j++; }
        q.push(s.phase === 'fly' ? s.tilt : 0); const seen = q[q.length - 19] ?? 0; // what was seen 0.3 s ago
        s.step(1 / 60, { ...none, jumps: j, crouch: s.phase === 'gate' || s.phase === 'run' ? 1 : 0, lean: Math.abs(seen) > 0.2 ? -Math.sign(seen) * 0.6 : 0 });
      }
      expect(s.jumps.map((k) => k.fell), `${hill.shape.id} ${seed}`).toEqual([false, false]);
    }
  });
  it('the trial jump does not count: no points for anybody, and two jumps follow', () => {
    const s = new JumpSim(2, HILLS.big, -1, true), next = s.rivals.map((r) => r.next); let scores = 0;
    for (let i = 0; i < 60 * 200 && !s.over; i++) {
      s.step(1 / 60, { ...none, crouch: s.phase === 'gate' || s.phase === 'run' ? 1 : 0, lean: Math.max(-1, Math.min(1, -s.tilt * 2)) });
      for (const e of s.events.splice(0)) if (e === 'scores' && !scores++) { expect(s.trial).toBe(true); expect(s.last!.length).toBeGreaterThan(40); expect(s.total).toBe(0); expect(s.rivals.every((r) => r.points === 0)).toBe(true); } else if (e === 'gate' && scores === 1) { expect(s.trial).toBe(false); expect(s.round).toBe(0); expect(s.rivals.map((r) => r.next)).toEqual(next); }
    }
    expect(scores).toBe(3); expect(s.jumps.length).toBe(2); expect(s.over).toBe(true);
  });
  it('the rivals really jump: what can be watched is what goes on the board', () => {
    const s = new JumpSim(6, HILLS.mammoth), r = s.rival(2); while (!r.jumps.length) r.step(1 / 60);
    expect(r.jumps[0]).toEqual(s.rivals[2].next); expect(r.jumps[0].length).toBeGreaterThan(100);
  });
  it('the jump key also sets off from the bar', () => {
    const s = new JumpSim(1); for (let i = 0; i < 90; i++) s.step(1 / 60, none); s.step(1 / 60, { ...none, jumps: 1 });
    expect(s.phase).toBe('run');
  });
  it('waits at the gate until the player crouches', () => {
    const s = new JumpSim(1);
    for (let i = 0; i < 600; i++) s.step(1 / 60, none);
    expect(s.phase).toBe('gate');
  });
});
